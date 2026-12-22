"use client";

/**
 * Bottom analysis panel: live status chips (volume / temperature / pH /
 * validation) plus the full engine analysis (observations, calculated
 * quantities, warnings, limitations) via AnalysisView.
 */
import type { LabItem, SimulationResult, TitrationLog } from "@/domain/types";
import { useL } from "@/i18n/I18nProvider";
import { AnalysisView } from "@/components/visualization/AnalysisView";
import { liquidVolumeMl } from "@/state/workspace-store";
import { PhStrip } from "./PhStrip";
import { TitrationCurve } from "./TitrationCurve";

export interface AnalysisPanelProps {
  item: LabItem | null;
  analysis: SimulationResult | null;
  /** Titration log for this flask (Phase 4 curve graph). */
  titration?: TitrationLog | null;
  /** True while the engine is re-running (kept for API symmetry). */
  computing?: boolean;
  /** Optional close action when rendered as a mobile bottom sheet. */
  onClose?: () => void;
}

const STATUS_STYLE: Record<string, string> = {
  validated: "bg-emerald-500/15 text-emerald-300",
  "educational-approximation": "bg-amber-500/15 text-amber-300",
  "no-reaction": "bg-sky-500/15 text-sky-300",
  "not-modeled": "bg-rose-500/15 text-rose-300",
};

export function AnalysisPanel({ item, analysis, titration, onClose }: AnalysisPanelProps) {
  const L = useL();
  const mobileHeader = onClose ? (
    <div className="lab-sheet-header lg:hidden">
      <span className="lab-sheet-handle" aria-hidden="true" />
      <div className="min-w-0">
        <p className="lab-sheet-eyebrow">{L("LIVE READOUT", "সরাসরি রিডিং")}</p>
        <h2 className="truncate text-base font-bold text-text">{L("Analysis", "বিশ্লেষণ")}</h2>
        {item?.label && <p className="truncate text-xs text-text-muted">{item.label}</p>}
      </div>
      <button
        type="button"
        className="lab-sheet-close"
        onClick={onClose}
        aria-label={L("Close analysis", "বিশ্লেষণ বন্ধ করুন")}
        data-testid="close-analysis-sheet"
      >
        ×
      </button>
    </div>
  ) : null;
  if (!item) {
    return (
      <div className="panel p-4">
        {mobileHeader}
        <h2 className={`label mb-2 ${onClose ? "hidden lg:block" : ""}`}>{L("Analysis", "বিশ্লেষণ")}</h2>
        <p className="text-sm text-text-faint">
          {L(
            "Select a container to see live observations and calculated results.",
            "পর্যবেক্ষণ ও গণনাফল দেখতে একটি পাত্র নির্বাচন করুন।",
          )}
        </p>
      </div>
    );
  }

  const vol = liquidVolumeMl(item);
  const status = analysis?.validationStatus ?? "not-modeled";

  return (
    <div className="flex flex-col gap-3" data-testid="analysis-panel">
      {mobileHeader}
      <div
        className="flex flex-wrap items-center gap-2"
        aria-label={L("Live readings", "সরাসরি রিডিং")}
      >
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
            ? L("no reaction — properties only", "কোনো বিক্রিয়া নেশুধু বৈশিষ্ট্য")
            : status === "not-modeled"
              ? L("not modeled", "মডেল করা হয়নি")
              : status === "educational-approximation"
                ? L("educational approximation", "শিক্ষামূলক আনুমানিক")
                : L("validated", "যাচাইকৃত")}
        </span>
      </div>

      {analysis?.ph && (
        <div className="pt-0.5">
          <PhStrip ph={analysis.ph.value} />
        </div>
      )}

      {titration && titration.points.length >= 2 && (
        <TitrationCurve points={titration.points} />
      )}

      <AnalysisView result={analysis} />
    </div>
  );
}
