"use client";

/**
 * Plays a reaction out on the bench.
 *
 * The store settles the chemistry at once (deterministic, undoable, saved) and
 * hands over the two engine answers of the latest reaction. This hook only keeps
 * time: it ticks while a change is inside its display window and reports the
 * frame for each container. Nothing here writes to the bench, the notebook or a
 * saved experiment.
 *
 * `prefers-reduced-motion` turns the whole thing off, and the bench then shows
 * the engine's result directly, exactly as before.
 */
import { useEffect, useMemo, useState } from "react";
import { progressAt, type ReactionFrame, type ReactionStep } from "@/engines/bench/progress";

/** Render at ~16 fps: smooth enough for rising bubbles, cheap on a phone. */
const TICK_MS = 60;

export interface RunningReactions {
  /** Active frames per container; a container appears only while it is reacting. */
  frames: Record<string, ReactionFrame>;
  /** Some container is still reacting (drives the panel strip). */
  active: boolean;
}

function motionAllowed(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
  try {
    return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return true;
  }
}

/**
 * @param steps  reactions the store has just settled, per container
 */
export function useReactionProgress(steps: Record<string, ReactionStep>): RunningReactions {
  /**
   * The clock is read in the timer callback, never during render: a server
   * prerender would otherwise bake its own timestamp into the HTML.
   */
  const [now, setNow] = useState<number | null>(null);
  const still = !motionAllowed();

  const running = useMemo(() => {
    if (still) return [] as Array<[string, ReactionStep]>;
    return Object.entries(steps).filter(
      ([, step]) => now === null || now - step.startedAt < step.durationMs,
    );
  }, [steps, now, still]);

  const active = running.length > 0;

  // Tick only while something is playing; the update happens in the timer
  // callback, never during render or synchronously in this effect.
  useEffect(() => {
    if (!active || typeof window === "undefined") return;
    const timer = window.setInterval(() => setNow(Date.now()), TICK_MS);
    return () => window.clearInterval(timer);
  }, [active]);

  const frames = useMemo(() => {
    const out: Record<string, ReactionFrame> = {};
    for (const [id, step] of running) {
      const frame = progressAt(step, now ?? step.startedAt);
      if (!frame.done) out[id] = frame;
    }
    return out;
  }, [running, now]);

  return { frames, active };
}
