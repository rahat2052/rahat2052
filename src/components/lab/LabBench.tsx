"use client";

/**
 * Central workbench: absolutely positioned, draggable equipment on a
 * bench surface. Selection, drag-to-move, and pour-target highlighting
 * are all driven by workspace state.
 */
import { useRef, useState } from "react";
import type { LabItem } from "@/domain/types";
import { EQUIPMENT_BY_ID, isContainer } from "@/data/equipment";
import { VesselGlyph } from "./VesselGlyph";
import type { VesselVisual } from "./visuals";
import { useI18n, useL } from "@/i18n/I18nProvider";
import { formatC, formatMl } from "@/engines/bench/format";
import { itemName } from "@/engines/bench/names";

export interface LabBenchProps {
  items: LabItem[];
  selectedId: string | null;
  /** Visual state per item derived from contents + engine analysis. */
  visuals: Record<string, VesselVisual>;
  /**
   * Temperature to show while a reaction is being played out (see
   * engines/bench/progress); falls back to the container's settled reading.
   */
  temperatures?: Record<string, number>;
  /** When set, choosing another container pours into it. */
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
  temperatures,
  pourSourceId,
  onSelect,
  onMove,
  onPourTarget,
  onTryReaction,
}: LabBenchProps) {
  const L = useL();
  const { locale } = useI18n();
  const benchRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number; moved: boolean } | null>(null);

  const isPourTarget = (item: LabItem) =>
    pourSourceId !== null && pourSourceId !== item.instanceId && isContainer(item.equipmentId);

  /** Click, tap, Enter or Space. */
  const choose = (item: LabItem) =>
    isPourTarget(item) ? onPourTarget(item.instanceId) : onSelect(item.instanceId);

  const onPointerDown = (e: React.PointerEvent, item: LabItem) => {
    if (isPourTarget(item)) return; // poured into on click, not dragged
    const rect = benchRef.current?.getBoundingClientRect();
    if (!rect) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({
      id: item.instanceId,
      dx: (e.clientX - rect.left) / rect.width - item.x / 100,
      dy: (e.clientY - rect.top) / rect.height - item.y / 100,
      moved: false,
    });
    onSelect(item.instanceId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag) return;
    const rect = benchRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = ((e.clientX - rect.left) / rect.width - drag.dx) * 100;
    const y = ((e.clientY - rect.top) / rect.height - drag.dy) * 100;
    if (!drag.moved) {
      const item = items.find((i) => i.instanceId === drag.id);
      if (!item) return;
      if (Math.abs(x - item.x) < 1 && Math.abs(y - item.y) < 1) return;
      setDrag({ ...drag, moved: true });
    }
    onMove(drag.id, Math.max(1, Math.min(94, x)), Math.max(4, Math.min(90, y)));
  };

  const endDrag = () => setDrag(null);

  return (
    <div
      ref={benchRef}
      className="lab-bench-surface @container relative w-full h-full min-h-[420px] lg:min-h-[520px] rounded-xl border border-border overflow-hidden select-none touch-none"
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
        // A reaction in progress shows its own rising temperature, not the final one.
        const temperatureC = temperatures?.[item.instanceId] ?? item.temperatureC;
        const name = itemName(item, locale);
        return (
          <div
            key={item.instanceId}
            className={`absolute cursor-grab active:cursor-grabbing${
              temperatureC >= 60
                ? " lab-hot"
                : temperatureC > 26 || v.exothermic
                  ? " lab-warm"
                  : ""
            }`}
            style={{
              left: `${item.x}%`,
              top: `${item.y}%`,
              transform: "translate(-50%, -30%)",
              // Four stand side by side, so on a narrow bench they are drawn smaller.
              width: "min(116px, 21cqw)",
              zIndex: selected ? 20 : isPourSource ? 15 : 10,
            }}
            onPointerDown={(e) => onPointerDown(e, item)}
            onClick={() => choose(item)}
            data-testid={`bench-item-${item.equipmentId}`}
          >
            {isPourSource && (
              <div className="absolute -top-6 left-0 right-0 text-center text-[10px] font-medium text-amber-300">
                {L("tap destination", "গন্তব্য ট্যাপ করুন")}
              </div>
            )}
            <svg
              viewBox="0 -5 120 160"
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
                temperatureC={temperatureC}
                gasMoles={v.gasMoles}
                precipitateColor={v.precipitateColor}
                precipitateG={v.precipitateG}
                exothermic={v.exothermic}
                label={name}
                phStripColor={v.phStripColor ?? null}
                reactionGlow={v.reactionGlow}
              />
            </svg>
            {/* Phase-7 a11y: transparent overlay button carries the accessible
                name (glyph readings stay decorative) and gives native keyboard
                activation. Its clicks, like those on the drawing, reach the
                wrapper above. */}
            <button
              type="button"
              className="absolute inset-0 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
              aria-label={`${name}, ${formatMl(v.volumeMl)} mL, ${formatC(temperatureC)} °C${
                selected ? L(", selected", ", নির্বাচিত") : ""
              }`}
            />
            <div
              className={`text-[10px] leading-[1.15] text-center line-clamp-3 break-words ${selected ? "text-sky-300" : "text-text-faint"}`}
              title={name}
            >
              {name}
            </div>
          </div>
        );
      })}
    </div>
  );
}
