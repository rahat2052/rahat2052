"use client";

/**
 * Bottom analysis panel: live status chips (volume / temperature / pH /
 * validation) plus the full engine analysis (observations, calculated
 * quantities, warnings, limitations) via AnalysisView.
 */
import type { LabItem, SimulationResult } from "@/domain/types";
import { AnalysisView } from "@/components/visualization/AnalysisView";
import { liquidVolumeMl } from "@/state/workspace-store";

export interface AnalysisPanelProps {
  item: LabItem | null;
  analysis: SimulationResult | null;
  /** True while the engine is re-running (kept for API symmetry). */
  computing?: boolean;
}

const STATUS_STYLE: Record<string, string> = {
  validated: "bg-emerald-500/15 text-emerald-300",
  "educational-approximation": "bg-amber-500/15 text-amber-300",
  "no-reaction": "bg-sky-500/15 text-sky-300",
  "not-modeled": "bg-rose-500/15 text-rose-300",
};

export function AnalysisPanel({ item, analysis }: AnalysisPanelProps) {
  if (!item) {
    return (
      <div className="panel p-4">
        <h2 className="label mb-2">Analysis</h2>
        <p className="text-sm text-text-faint">
          Select a container to see live observations and calculated results.
        </p>
      </div>
    );
  }

  const vol = liquidVolumeMl(item);
  const status = analysis?.validationStatus ?? "not-modeled";

  return (
    <div className="flex flex-col gap-3" data-testid="analysis-panel">
      <div className="flex flex-wrap items-center gap-2" aria-label="Live readings">
        <span className="rounded-full bg-bg/70 border border-border px-2.5 py-1 text-[11px] font-mono text-text-muted">
          V = {Math.round(vol * 10) / 10} mL
        </span>
        <span className="rounded-full bg-bg/70 border border-border px-2.5 py-1 text-[11px] font-mono text-amber-300">
          T = {item.temperatureC} °C
        </span>
        <span className="rounded-full bg-bg/70 border border-border px-2.5 py-1 text-[11px] font-mono text-sky-300" data-testid="analysis-ph">
          pH = {analysis?.ph ? analysis.ph.value.toFixed(2) : "—"}
        </span>
        {analysis?.solutionColor && (
          <span className="rounded-full bg-bg/70 border border-border px-2.5 py-1 text-[11px] flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block w-3 h-3 rounded-full border border-white/20"
              style={{ background: analysis.solutionColor.hex }}
            />
            <span className="text-text-muted">{analysis.solutionColor.name}</span>
          </span>
        )}
        <span
          className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${STATUS_STYLE[status] ?? STATUS_STYLE["not-modeled"]}`}
          data-testid="analysis-status"
        >
          {status === "no-reaction"
            ? "no reaction — properties only"
            : status === "not-modeled"
              ? "not modeled"
              : status === "educational-approximation"
                ? "educational approximation"
                : "validated"}
        </span>
      </div>

      <AnalysisView result={analysis} />
    </div>
  );
}
