"use client";

/**
 * Phase-6 experiment history — a panel that records every simulation
 * result computed during the session. Each entry links back to the
 * container that produced it, with a timestamp, key observations,
 * and a summary of the result. History is derived from the engine
 * results passed in — nothing is invented.
 */
import type { SimulationResult } from "@/domain/types";
import { useL, type Locale } from "@/i18n/I18nProvider";

export interface HistoryEntry {
  /** Unique id for this entry. */
  id: string;
  /** Container instanceId this result came from. */
  containerId: string;
  /** Container label (for display). */
  containerLabel: string;
  containerLabelBn: string;
  /** ISO timestamp. */
  timestamp: string;
  /** The engine result at that moment. */
  result: SimulationResult;
  /** Brief summary (generated from the result). */
  summary: string;
  summaryBn: string;
}

/** Subscript digits. */
function subscript(formula: string): string {
  return formula.replace(/(\d)/g, (d) => "₀₁₂₃₄₅₆₇₈₉"[Number(d)]);
}

/**
 * Generate a brief summary from a simulation result.
 */
function summarizeResult(result: SimulationResult, locale: Locale): string {
  const L = (en: string, bn: string) => (locale === "bn" ? bn : en);
  if (result.validationStatus === "no-reaction") return L("No reaction", "কোনো বিক্রিয়া নেই");
  if (result.validationStatus === "not-modeled") return L("Not modeled", "মডেল করা হয়নি");

  const parts: string[] = [];

  // Equation
  if (result.balancedEquation) {
    parts.push(result.balancedEquation);
  }

  // Key observations
  const obsNames: string[] = [];
  for (const o of result.observations) {
    if (o.key.startsWith("precipitate-")) {
      const mass = o.params?.massG === undefined ? "" : ` ${o.params.massG} g`;
      obsNames.push(L("precipitate", "অবক্ষেপ") + mass);
    } else if (o.key === "gas-evolved") {
      const moles = o.params?.moles === undefined ? "" : ` ${o.params.moles} mol`;
      obsNames.push(`${L("gas", "গ্যাস")}: ${subscript(String(o.params?.formula ?? "?"))}${moles}`);
    } else if (o.key === "temperature-rise" || o.key === "solution-warm") obsNames.push(L("exothermic", "তাপ উৎপন্ন"));
    else if (o.key === "color-change") obsNames.push(L("color change", "রং পরিবর্তন"));
    else if (o.key === "solid-dissolved") obsNames.push(L("dissolved", "দ্রবীভূত"));
  }
  if (obsNames.length > 0) {
    parts.push(obsNames.join(", "));
  }

  // pH
  if (result.ph) {
    parts.push(`pH ${result.ph.value.toFixed(1)}`);
  }

  return parts.join(" · ");
}

export interface ExperimentHistoryProps {
  entries: HistoryEntry[];
  /** Jump to a container by selecting its history entry. */
  onSelectContainer?: (containerId: string) => void;
}

/**
 * Experiment history panel — shows a chronological list of every
 * simulation result computed during the session. Each entry shows
 * the container, time, and a brief summary.
 */
export function ExperimentHistory({ entries, onSelectContainer }: ExperimentHistoryProps) {
  const L = useL();

  if (entries.length === 0) {
    return (
      <div className="panel p-4 text-center text-text-faint text-sm" data-testid="experiment-history-empty">
        <p>
          {L(
            "No experiments recorded yet. Run a reaction to see history.",
            "এখনো কোনো পরীক্ষা রেকর্ড হয়নি। ইতিহাস দেখতে একটি বিক্রিয়া চালান।",
          )}
        </p>
      </div>
    );
  }

  return (
    <section className="panel p-3" aria-labelledby="history-h" data-testid="experiment-history">
      <h3 id="history-h" className="label mb-2">
        {L("Experiment History", "পরীক্ষার ইতিহাস")}
        <span className="ml-2 rounded-full bg-accent/15 text-accent px-2 py-0.5 text-[10px] font-mono">
          {entries.length}
        </span>
      </h3>
      <ul className="space-y-1.5 max-h-64 overflow-y-auto">
        {[...entries].reverse().map((entry) => {
          const time = new Date(entry.timestamp);
          const timeStr = `${time.getHours().toString().padStart(2, "0")}:${time.getMinutes().toString().padStart(2, "0")}:${time.getSeconds().toString().padStart(2, "0")}`;
          const status = entry.result.validationStatus;

          return (
            <li key={entry.id}>
              <button
                className="w-full text-left rounded-lg bg-bg/40 border border-border/50 p-2 hover:border-accent/40 transition-colors"
                onClick={() => onSelectContainer?.(entry.containerId)}
                data-testid={`history-entry-${entry.id}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-text truncate">
                    {L(entry.containerLabel, entry.containerLabelBn)}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
                        status === "validated"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : status === "educational-approximation"
                            ? "bg-amber-500/15 text-amber-300"
                            : status === "no-reaction"
                              ? "bg-sky-500/15 text-sky-300"
                              : "bg-rose-500/15 text-rose-300"
                      }`}
                    >
                      {status === "validated"
                        ? "✓"
                        : status === "no-reaction"
                          ? "∅"
                          : status === "not-modeled"
                            ? "?"
                            : "~"}
                    </span>
                    <span className="text-[10px] text-text-faint font-mono">{timeStr}</span>
                  </div>
                </div>
                <p className="text-[11px] text-text-faint mt-0.5 break-words font-mono">
                  {L(entry.summary, entry.summaryBn)}
                </p>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * Identity of a result in the history. Product amounts are part of it: pouring
 * another portion gives more precipitate at the same equation and pH.
 */
export function historyKey(containerId: string, result: SimulationResult): string {
  return [
    containerId,
    result.balancedEquation ?? "none",
    result.ph?.value ?? "none",
    result.validationStatus,
    ...result.products.map((p) => p.moles),
  ].join("|");
}

/** Create a history entry from a simulation result. */
export function createHistoryEntry(
  containerId: string,
  containerLabel: string,
  result: SimulationResult,
  containerLabelBn = containerLabel,
): HistoryEntry {
  return {
    id: `hist-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    containerId,
    containerLabel,
    containerLabelBn,
    timestamp: new Date().toISOString(),
    result,
    summary: summarizeResult(result, "en"),
    summaryBn: summarizeResult(result, "bn"),
  };
}
