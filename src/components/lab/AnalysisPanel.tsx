"use client";

/**
 * Phase-6 analysis panel — tabbed interface with:
 * - Overview: the full ExperimentResultPanel (equation, quantities, observations, molecular viz)
 * - Analysis: the detailed engine analysis (calculated quantities, graph, warnings, limitations)
 * - History: the session experiment history
 *
 * All data comes from the engine's SimulationResult — no invented chemistry.
 */
import { useState } from "react";
import type { LabItem, TitrationLog } from "@/domain/types";
import type { ReactionFrame } from "@/engines/bench/progress";
import { useI18n, useL } from "@/i18n/I18nProvider";
import type { ContainerView } from "@/state/container-view";
import { AnalysisView } from "@/components/visualization/AnalysisView";
import { liquidVolumeMl } from "@/engines/bench/contents";
import { formatC, formatMl } from "@/engines/bench/format";
import { itemName } from "@/engines/bench/names";
import { PhStrip } from "./PhStrip";
import { TitrationCurve } from "./TitrationCurve";
import { ExperimentResultPanel } from "./ExperimentResultPanel";
import { ExperimentHistory } from "./ExperimentHistory";
import type { HistoryEntry } from "./ExperimentHistory";

type Tab = "overview" | "analysis" | "history";

export interface AnalysisPanelProps {
  item: LabItem | null;
  /** What the engine says about this container. */
  view: ContainerView | null;
  /** Titration log for this flask (Phase 4 curve graph). */
  titration?: TitrationLog | null;
  /**
   * The reaction being played out in this container right now (display only,
   * see engines/bench/progress). Its temperature and volume are shown instead
   * of the settled ones so the readout moves with the bench.
   */
  frame?: ReactionFrame | null;
  /** Optional close action when rendered as a mobile bottom sheet. */
  onClose?: () => void;
  /** Session experiment history (Phase-6). */
  history?: HistoryEntry[];
  /** Callback to jump to a container from history (Phase-6). */
  onSelectContainer?: (containerId: string) => void;
}

const STATUS_STYLE: Record<string, string> = {
  validated: "bg-emerald-500/15 text-emerald-300",
  "educational-approximation": "bg-amber-500/15 text-amber-300",
  "no-reaction": "bg-sky-500/15 text-sky-300",
  "not-modeled": "bg-rose-500/15 text-rose-300",
};

export function AnalysisPanel({
  item,
  view,
  titration,
  frame = null,
  onClose,
  history,
  onSelectContainer,
}: AnalysisPanelProps) {
  const L = useL();
  const { locale } = useI18n();
  const [tab, setTab] = useState<Tab>("overview");
  const mobileHeader = onClose ? (
    <div className="lab-sheet-header lg:hidden">
      <span className="lab-sheet-handle" aria-hidden="true" />
      <div className="min-w-0">
        <p className="lab-sheet-eyebrow">{L("LIVE READOUT", "সরাসরি রিডিং")}</p>
        <h2 className="truncate text-base font-bold text-text">{L("Analysis", "বিশ্লেষণ")}</h2>
        {item && <p className="truncate text-xs text-text-muted">{itemName(item, locale)}</p>}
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

  // While a reaction plays out the readings follow its frame; the report below
  // is still the engine's own result for this mixture.
  const temperatureC = frame ? frame.temperatureC : item.temperatureC;
  const vol = frame ? frame.volumeMl : liquidVolumeMl(item);
  const result = view?.result ?? null;
  const status = result?.validationStatus;
  // Readings describe the container as it is now; the report below describes
  // the reaction that led here.
  const live = view?.unmixed ? view.result : view?.live;

  const tabs: Array<{ key: Tab; label: string }> = [
    { key: "overview", label: L("Overview", "সংক্ষিপ্তসার") },
    { key: "analysis", label: L("Analysis", "বিশ্লেষণ") },
    { key: "history", label: L("History", "ইতিহাস") },
  ];

  return (
    <div className="flex flex-col gap-3" data-testid="analysis-panel">
      {mobileHeader}
      <h2 className={`label !mb-0 ${onClose ? "hidden lg:block" : ""}`}>
        {L("Results", "ফলাফল")}
        <span className="text-text"> · {itemName(item, locale)}</span>
      </h2>
      {/* Live readings strip */}
      <div
        className="flex flex-wrap items-center gap-2"
        aria-label={L("Live readings", "সরাসরি রিডিং")}
      >
        <span className="rounded-full bg-bg/70 border border-border px-2.5 py-1 text-[11px] font-mono text-text-muted">
          V = {formatMl(vol)} mL
        </span>
        <span className="rounded-full bg-bg/70 border border-border px-2.5 py-1 text-[11px] font-mono text-amber-300">
          T = {formatC(temperatureC)} °C
        </span>
        <span className="rounded-full bg-bg/70 border border-border px-2.5 py-1 text-[11px] font-mono text-sky-300" data-testid="analysis-ph">
          pH = {live?.ph ? live.ph.value.toFixed(2) : "—"}
        </span>
        {live?.solutionColor && (
          <span className="rounded-full bg-bg/70 border border-border px-2.5 py-1 text-[11px] flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block w-3 h-3 rounded-full border border-white/20"
              style={{ background: live.solutionColor.hex }}
            />
            <span className="text-text-muted">{live.solutionColor.name}</span>
          </span>
        )}
        <span
          className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
            status ? STATUS_STYLE[status] : "bg-bg/70 border border-border text-text-muted"
          }`}
          data-testid="analysis-status"
        >
          {!status
            ? L("empty", "খালি")
            : status === "no-reaction"
            ? L("no reaction — properties only", "কোনো বিক্রিয়া নেই — শুধু বৈশিষ্ট্য")
            : status === "not-modeled"
              ? L("not modeled", "মডেল করা হয়নি")
              : status === "educational-approximation"
                ? L("educational approximation", "শিক্ষামূলক আনুমানিক")
                : L("validated", "যাচাইকৃত")}
        </span>
      </div>

      {frame && !frame.done && (
        <div
          className="rounded-md border border-accent/30 bg-accent/[0.06] px-3 py-2"
          data-testid="reaction-progress"
          data-reaction-progress={Math.round(frame.progress * 100)}
          aria-live="polite"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium text-accent">
            <span>{L("Reaction in progress…", "বিক্রিয়া চলছে…")}</span>
            <span className="font-mono text-amber-300">
              T = {formatC(temperatureC)} °C
            </span>
          </div>
          <div
            className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-bg/70"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(frame.progress * 100)}
            aria-label={L("Reaction progress", "বিক্রিয়ার অগ্রগতি")}
          >
            <div
              className="lab-reaction-bar h-full rounded-full bg-accent"
              style={{ width: `${Math.round(frame.progress * 100)}%` }}
            />
          </div>
          <p className="mt-1 text-[10px] leading-relaxed text-text-faint">
            {L(
              "Shown at a display pace: this release models no reaction rate, so these seconds are not a measurement. The results below are the engine's.",
              "প্রদর্শনের গতিতে দেখানো হচ্ছে: এই সংস্করণে বিক্রিয়ার হার মডেল করা হয় না, তাই এই সেকেন্ডগুলো কোনো মাপ নয়। নিচের ফলাফলগুলো ইঞ্জিনের।",
            )}
          </p>
        </div>
      )}

      {live?.ph && (
        <div className="pt-0.5">
          <PhStrip ph={live.ph.value} />
        </div>
      )}

      {titration && titration.points.length >= 2 && (
        <TitrationCurve points={titration.points} />
      )}

      {/* Tab navigation (Phase-6) */}
      <div className="flex gap-1 border-b border-border" role="tablist" data-testid="analysis-tabs">
        {tabs.map(({ key, label }) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`px-3 py-1.5 text-xs font-medium rounded-t transition-colors ${
              tab === key
                ? "bg-surface text-accent border-b-2 border-accent"
                : "text-text-faint hover:text-text-muted"
            }`}
            data-testid={`tab-${key}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab !== "history" && view?.unmixed && (
        <p
          className="rounded-md bg-amber-500/10 px-3 py-2 text-xs text-amber-300"
          data-testid="analysis-unmixed"
        >
          {L(
            "These reagents are not mixed yet. The results show what happens when you mix them.",
            "এই বিকারকগুলো এখনও মেশানো হয়নি। মেশালে কী হবে, ফলাফলে তা দেখানো হয়েছে।",
          )}
        </p>
      )}
      {tab !== "history" && view?.changedSince && (
        <p
          className="rounded-md bg-sky-500/10 px-3 py-2 text-xs text-sky-300"
          data-testid="analysis-changed"
        >
          {L(
            "The container was changed after this reaction. The readings above are current; the report below is from the reaction itself.",
            "এই বিক্রিয়ার পরে পাত্রটি পরিবর্তিত হয়েছে। উপরের রিডিং বর্তমান অবস্থার; নিচের প্রতিবেদনটি বিক্রিয়ার সময়কার।",
          )}
        </p>
      )}

      {/* Tab content */}
      {tab === "overview" && <ExperimentResultPanel result={result} />}
      {tab === "analysis" && <AnalysisView result={result} />}
      {tab === "history" && (
        <ExperimentHistory
          entries={history ?? []}
          onSelectContainer={onSelectContainer}
        />
      )}
    </div>
  );
}
