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
import { useL } from "@/i18n/I18nProvider";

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
  const benchRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number; moved: boolean } | null>(null);

  const onPointerDown = (e: React.PointerEvent, item: LabItem) => {
    if (pourSourceId && pourSourceId !== item.instanceId && isContainer(item.equipmentId)) {
      onPourTarget(item.instanceId);
      return;
    }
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
      className="lab-bench-surface relative w-full h-full min-h-[420px] lg:min-h-[520px] rounded-xl border border-border overflow-hidden select-none touch-none"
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
            className={`absolute cursor-grab active:cursor-grabbing${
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
              width: 116,
              zIndex: selected ? 20 : isPourSource ? 15 : 10,
            }}
            onPointerDown={(e) => onPointerDown(e, item)}
            data-testid={`bench-item-${item.equipmentId}`}
          >
            {isPourSource && (
              <div className="absolute -top-6 left-0 right-0 text-center text-[10px] font-medium text-amber-300">
                {L("tap destination", "গন্তব্য ট্যাপ করুন")}
              </div>
            )}
            <svg
              viewBox="0 0 120 160"
              width={116}
              height={155}
              aria-hidden="true"
              onClick={() => onSelect(item.instanceId)}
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
                label={item.label ?? eq?.name ?? item.equipmentId}
                phStripColor={v.phStripColor ?? null}
                reactionGlow={v.reactionGlow}
              />
            </svg>
            {/* Phase-7 a11y: transparent overlay button carries the accessible
                name (glyph readings stay decorative) and gives native keyboard
                activation; svg clicks still select for tests and taps. */}
            <button
              type="button"
              className="absolute inset-0 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
              aria-label={`${item.label ?? eq?.name ?? item.equipmentId}, ${Math.round(
                v.volumeMl,
              )} mL, ${Math.round(item.temperatureC)} °C${selected ? ", selected" : ""}`}
              onClick={() => onSelect(item.instanceId)}
            />
            <div
              className={`text-[10px] text-center truncate ${selected ? "text-sky-300" : "text-text-faint"}`}
              title={item.label}
            >
              {item.label ?? eq?.name}
            </div>
          </div>
        );
      })}
    </div>
  );
}
