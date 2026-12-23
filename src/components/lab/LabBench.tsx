"use client";

/**
 * Central workbench: absolutely positioned, draggable equipment on a
 * bench surface. Selection, drag-to-move, and pour-target highlighting
 * are all driven by workspace state.
 */
import { useRef } from "react";
import type { LabItem } from "@/domain/types";
import { EQUIPMENT_BY_ID, isContainer } from "@/data/equipment";
import { VesselGlyph } from "./VesselGlyph";
import type { VesselVisual } from "./visuals";
import { useI18n, useL } from "@/i18n/I18nProvider";
import { itemName } from "./names";

export interface LabBenchProps {
  items: LabItem[];
  selectedId: string | null;
  /** Visual state per item derived from contents + engine analysis. */
  visuals: Record<string, VesselVisual>;
  /** When set, other containers are highlighted as pour targets. */
  pourSourceId: string | null;
  onSelect: (id: string) => void;
  onMove: (id: string, x: number, y: number) => void;
  onPourTarget: (id: string) => void;
  onTryReaction: () => void;
}

export function LabBench({
  items,
  selectedId,
  visuals,
  pourSourceId,
  onSelect,
  onMove,
  onPourTarget,
  onTryReaction,
}: LabBenchProps) {
  const L = useL();
  const { locale } = useI18n();
  const benchRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; dx: number; dy: number; moved: boolean } | null>(null);

  const canReceive = (item: LabItem) =>
    pourSourceId !== null && pourSourceId !== item.instanceId && isContainer(item.equipmentId);

  /** Click, tap or Enter: receive the pour when one is pending, else select. */
  const activate = (item: LabItem) =>
    canReceive(item) ? onPourTarget(item.instanceId) : onSelect(item.instanceId);

  const onPointerDown = (e: React.PointerEvent, item: LabItem) => {
    if (canReceive(item)) return; // the click that follows completes the pour
    const rect = benchRef.current?.getBoundingClientRect();
    if (!rect) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      id: item.instanceId,
      dx: (e.clientX - rect.left) / rect.width - item.x / 100,
      dy: (e.clientY - rect.top) / rect.height - item.y / 100,
      moved: false,
    };
    onSelect(item.instanceId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    const rect = benchRef.current?.getBoundingClientRect();
    if (!d || !rect) return;
    const x = ((e.clientX - rect.left) / rect.width - d.dx) * 100;
    const y = ((e.clientY - rect.top) / rect.height - d.dy) * 100;
    if (!d.moved) {
      const item = items.find((i) => i.instanceId === d.id);
      if (!item) return;
      if (Math.abs(x - item.x) < 1 && Math.abs(y - item.y) < 1) return;
    }
    onMove(d.id, Math.max(1, Math.min(94, x)), Math.max(4, Math.min(90, y)));
    d.moved = true;
  };

  const endDrag = () => {
    drag.current = null;
  };

  return (
    <div
      ref={benchRef}
      className="lab-bench-surface relative w-full h-full min-h-[380px] rounded-xl border border-border overflow-hidden select-none"
      role="application"
      aria-label="Laboratory workbench"
      data-testid="lab-bench"
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      {/* bench edge highlight */}
      <div className="absolute left-0 right-0 pointer-events-none" style={{ top: "62%" }}>
        <div className="h-px bg-sky-500/30" />
      </div>

      {items.length === 0 && (
        <div className="absolute inset-0 z-10 flex items-center justify-center p-3 sm:p-5">
          <div className="lab-empty-state">
            <div className="lab-empty-icon" aria-hidden="true">
              <svg viewBox="0 0 32 32" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 4h8M14 4v9L7 25a2 2 0 0 0 1.7 3h14.6a2 2 0 0 0 1.7-3l-7-12V4" />
                <path d="M10 22h12M12 18h8" />
                <circle cx="15" cy="20" r=".7" fill="currentColor" stroke="none" />
                <circle cx="19" cy="24" r=".7" fill="currentColor" stroke="none" />
              </svg>
            </div>
            <div>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.17em] text-accent/90">
                {L("Ready when you are", "আপনার জন্য প্রস্তুত")}
              </p>
              <h2 className="text-lg font-bold tracking-tight text-text">
                {L("The bench is empty", "বেঞ্চ খালি")}
              </h2>
              <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-text-muted">
                {L(
                  "Start with two ready-to-mix solutions, or build your own setup from the equipment panel.",
                  "দুটি প্রস্তুত দ্রবণ দিয়ে শুরু করুন, অথবা সরঞ্জাম প্যানেল থেকে নিজের সেটআপ তৈরি করুন।",
                )}
              </p>
            </div>
            <div className="lab-empty-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={onTryReaction}
                data-testid="empty-try-reaction"
              >
                <span aria-hidden="true">⚗</span>
                {L("Start a guided reaction", "নির্দেশিত বিক্রিয়া শুরু করুন")}
              </button>
            </div>
            <p className="text-xs text-text-faint">
              {L("Or choose glassware from Equipment on the left.", "অথবা বাঁ পাশের সরঞ্জাম থেকে কাচের পাত্র বেছে নিন।")}
            </p>
          </div>
        </div>
      )}

      {items.map((item) => {
        const eq = EQUIPMENT_BY_ID[item.equipmentId];
        const label = itemName(item, locale);
        const v = visuals[item.instanceId] ?? {
          volumeMl: 0,
          color: "rgba(148, 197, 233, 0.45)",
          solidG: 0,
          bubbling: false,
          gasMoles: 0,
          precipitateColor: null,
          precipitateG: 0,
          exothermic: false,
          phValue: null,
          phStripColor: null,
          reactionGlow: 0,
          status: "not-modeled",
          reactionType: null,
          balancedEquation: null,
          solutionOpacity: 0.45,
          engineTempC: null,
        };
        const selected = item.instanceId === selectedId;
        const isPourSource = item.instanceId === pourSourceId;
        return (
          <div
            key={item.instanceId}
            className={`absolute w-[74px] sm:w-[116px] touch-none cursor-grab active:cursor-grabbing${
              item.temperatureC >= 60
                ? " lab-hot"
                : item.temperatureC > 26 || v.exothermic
                  ? " lab-warm"
                  : ""
            }`}
            style={{
              left: `${item.x}%`,
              top: `${item.y}%`,
              transform: "translate(-50%, -30%)",
              zIndex: selected ? 20 : isPourSource ? 15 : 10,
            }}
            onPointerDown={(e) => onPointerDown(e, item)}
            onClick={() => activate(item)}
            data-testid={`bench-item-${item.equipmentId}`}
          >
            {(isPourSource || canReceive(item)) && (
              <div
                className="absolute -top-5 left-0 right-0 text-center text-[10px] font-medium text-amber-300"
                data-testid={isPourSource ? "pour-source" : "pour-target"}
              >
                {isPourSource ? L("pouring from", "এখান থেকে") : L("pour here", "এখানে ঢালুন")}
              </div>
            )}
            <svg
              viewBox="0 0 120 160"
              className="block w-full h-auto"
              aria-hidden="true"
            >
              <VesselGlyph
                equipmentId={item.equipmentId}
                capacityMl={eq?.capacityMl ?? null}
                volumeMl={v.volumeMl}
                color={v.color}
                solidG={v.solidG}
                selected={selected}
                temperatureC={item.temperatureC}
                gasMoles={v.gasMoles}
                precipitateColor={v.precipitateColor}
                precipitateG={v.precipitateG}
                exothermic={v.exothermic}
                label={label}
                phStripColor={v.phStripColor ?? null}
                reactionGlow={v.reactionGlow}
              />
            </svg>
            {/* Phase-7 a11y: transparent overlay button carries the accessible
                name (glyph readings stay decorative) and gives native keyboard
                activation; its clicks reach the handler of the item around it. */}
            <button
              type="button"
              className="absolute inset-0 cursor-[inherit] rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
              aria-label={`${label}, ${Math.round(v.volumeMl)} mL, ${Math.round(
                item.temperatureC,
              )} °C${selected ? ", selected" : ""}`}
            />
            <div
              className={`min-h-[2.5em] text-[10px] leading-tight text-center line-clamp-2 ${selected ? "text-sky-300" : "text-text-faint"}`}
              title={label}
            >
              {label}
            </div>
          </div>
        );
      })}
    </div>
  );
}
