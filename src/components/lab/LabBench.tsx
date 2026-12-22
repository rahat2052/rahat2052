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
  /** `continuing` is false for the first move of a drag, true afterwards. */
  onMove: (id: string, x: number, y: number, continuing: boolean) => void;
  onPourTarget: (id: string) => void;
}

export function LabBench({
  items,
  selectedId,
  visuals,
  pourSourceId,
  onSelect,
  onMove,
  onPourTarget,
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
    onMove(d.id, Math.max(1, Math.min(94, x)), Math.max(4, Math.min(90, y)), d.moved);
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
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 gap-2 pointer-events-none">
          {/* decorative glassware silhouettes (2D, state-free ambience) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 240 72"
            className="w-52 h-16 mb-1 text-sky-400/25"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          >
            <rect x="16" y="14" width="46" height="50" rx="5" />
            <path d="M16 26 h46" strokeOpacity="0.5" />
            <path d="M112 14 v18 l-18 32 h56 l-18 -32 v-18 z" />
            <rect x="186" y="10" width="20" height="54" rx="10" />
            <path d="M186 24 h20" strokeOpacity="0.5" />
          </svg>
          <p className="font-medium text-text-muted">
            {L("The bench is empty", "বেঞ্চ খালি")}
          </p>
          <p className="text-sm text-text-faint max-w-sm">
            {L(
              "Add equipment from the panel on the left, then select a container to add chemicals.",
              "বাঁ প্যানেল থেকে যন্ত্রপাতি রাখুন, তারপর রসায়ন যোগের জন্য একটি পাত্র নির্বাচন করুন।",
            )}
          </p>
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
              role="button"
              tabIndex={0}
              aria-label={`${label}, ${Math.round(v.volumeMl)} mL${
                selected ? ", selected" : ""
              }`}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  activate(item);
                }
              }}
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
