"use client";

/**
 * Universal Virtual Science Lab — ONE persistent open-ended 2D workbench.
 *
 * Place equipment, add chemicals with real quantities, then pour, combine,
 * stir, measure, heat and cool. Every operation goes through the bench model
 * (`operate`) and is written in the notebook; the chemistry engine computes
 * outcomes from the actual contents of each container (never from scripts).
 * Predefined experiments live in the Experiment Library as tutorials.
 *
 * Phase-6: experiment history tracking — every engine result is recorded
 * in a session history and displayed in the Analysis panel's History tab.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  CompoundRecord,
  EquipmentId,
  ExperimentTemplate,
  LabOperation,
  SimulationResult,
} from "@/domain/types";
import { itemNames } from "@/engines/bench/names";
import { MODEL_VERSION } from "@/engines/chemistry/simulate";
import { isContainer } from "@/data/equipment";
import { useI18n, type Locale } from "@/i18n/I18nProvider";
import { decodeWorkspace, workspaceShareUrl } from "@/engines/bench/share";
import { containerView, type ContainerView } from "@/state/container-view";
import { useWorkspace, type ActionResult } from "@/state/workspace-store";
import { EXPERIMENTS } from "@/data/experiments";
import {
  consumeRequestedLabGuide,
  consumeRequestedLabPanel,
  seedWorkspaceForMixing,
} from "@/state/tutorial-seed";
import {
  listSavedExperiments,
  saveExperiment,
  newId,
} from "@/services/storage";
import { LabBench } from "@/components/lab/LabBench";
import { PalettePanel } from "@/components/lab/PalettePanel";
import { PropertiesPanel } from "@/components/lab/PropertiesPanel";
import { AnalysisPanel } from "@/components/lab/AnalysisPanel";
import { OperationLog } from "@/components/lab/OperationLog";
import { deriveVisuals, withReactionFrames } from "@/components/lab/visuals";
import { useReactionProgress } from "@/components/lab/use-reaction-progress";
import { createHistoryEntry, historyKey } from "@/components/lab/ExperimentHistory";
import type { HistoryEntry } from "@/components/lab/ExperimentHistory";

type Sheet = "palette" | "properties" | "analysis" | null;
type GuideVariant = "template" | "quick-mix";

/** The prefilled two-beaker quick start needs instructions for that setup,
 * not the library tutorial's single-beaker procedure. */
const QUICK_MIX_STEPS: ExperimentTemplate["steps"] = [
  {
    instruction:
      "Two beakers are ready: Beaker A contains 50 mL of 0.1 M HCl; Beaker B contains 50 mL of 0.1 M NaOH. They have not been mixed yet.",
    instructionBn:
      "দুটি বিকার প্রস্তুত: বিকার A-তে ৫০ মি.লি. ০.১ M HCl এবং বিকার B-তে ৫০ মি.লি. ০.১ M NaOH আছে। এখনো এগুলো মেশানো হয়নি।",
  },
  {
    instruction:
      "Open Lab controls and choose Mix reactants to pour Beaker A into Beaker B. You can also choose Pour and tap Beaker B on the bench.",
    instructionBn:
      "ল্যাব নিয়ন্ত্রণ খুলে বিকার A-এর দ্রবণ বিকার B-তে ঢালতে বিকারক মেশান নির্বাচন করুন। চাইলে ঢালুন নির্বাচন করে বেঞ্চে বিকার B-তে ট্যাপ করুন।",
  },
  {
    instruction:
      "Read the live analysis: equal moles of strong acid and base neutralize, so the final mixture is near pH 7.00. Check the balanced equation and calculated result.",
    instructionBn:
      "সরাসরি বিশ্লেষণ দেখুন: শক্ত অম্ল ও ক্ষারের সমান মোল নিউট্রালাইজ হয়, তাই চূড়ান্ত মিশ্রণের pH প্রায় ৭.০০। সুষম সমীকরণ ও গণনাফল যাচাই করুন।",
  },
];

type GuidedExperimentCardProps = {
  experiment: ExperimentTemplate;
  locale: Locale;
  stepIndex: number;
  compact?: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onOpenControls: () => void;
  onDismiss: () => void;
};

function GuidedExperimentCard({
  experiment,
  locale,
  stepIndex,
  compact = false,
  onPrevious,
  onNext,
  onOpenControls,
  onDismiss,
}: GuidedExperimentCardProps) {
  const L = (en: string, bn: string) => (locale === "bn" ? bn : en);
  const step = experiment.steps[stepIndex];
  const testId = compact ? "guide" : "guide-desktop";

  return (
    <section
      className={`panel border-accent/35 bg-gradient-to-r from-accent/[0.07] to-bg-panel ${compact ? "p-3" : "p-4 sm:p-5"}`}
      data-testid={compact ? "guided-experiment-guide" : "guided-experiment-guide-desktop"}
      aria-label={L("Guided experiment", "নির্দেশিত পরীক্ষণ")}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="section-eyebrow">
            {L("GUIDED EXPERIMENT", "নির্দেশিত পরীক্ষণ")} · {L("Step", "ধাপ")} {stepIndex + 1}/{experiment.steps.length}
          </p>
          <h2 className="mt-1 text-lg font-bold leading-snug">
            {(locale === "bn" && experiment.titleBn) || experiment.title}
          </h2>
          {!compact && (
            <p className="mt-1 text-sm leading-relaxed text-text-muted">
              {(locale === "bn" && experiment.learningObjectiveBn) || experiment.learningObjective}
            </p>
          )}
        </div>
        <button
          type="button"
          className="btn btn-secondary !min-h-8 !px-2.5 !py-1.5 text-xs"
          onClick={onDismiss}
          data-testid={`${testId}-dismiss`}
        >
          {L("Hide guide", "নির্দেশনা লুকান")}
        </button>
      </div>

      <div className={`mt-3 rounded-xl border border-border bg-bg/45 ${compact ? "p-2.5" : "p-3"}`} aria-live="polite">
        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-accent">
          {L("Step", "ধাপ")} {stepIndex + 1}
        </p>
        <p className={`mt-1 font-medium leading-relaxed text-text ${compact ? "text-xs" : "text-sm"}`}>
          {(locale === "bn" && step?.instructionBn) || step?.instruction}
        </p>
        {!compact && step?.expected && (
          <p className="mt-1.5 text-xs leading-relaxed text-text-faint">
            <span className="font-semibold">{L("Expected:", "প্রত্যাশিত:")}</span>{" "}
            {step.expected}
          </p>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={stepIndex === 0}
            onClick={onPrevious}
            data-testid={`${testId}-previous`}
          >
            {L("Previous", "আগের ধাপ")}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onOpenControls}
            data-testid={`${testId}-open-controls`}
          >
            {L("Lab controls", "ল্যাব নিয়ন্ত্রণ")}
          </button>
        </div>
        {stepIndex < experiment.steps.length - 1 ? (
          <button
            type="button"
            className="btn btn-primary"
            onClick={onNext}
            data-testid={`${testId}-next`}
          >
            {L("Next instruction", "পরের নির্দেশনা")} <span aria-hidden="true">→</span>
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary"
            onClick={onDismiss}
            data-testid={`${testId}-next`}
          >
            {L("Finish guide", "নির্দেশনা শেষ")}
          </button>
        )}
      </div>
    </section>
  );
}

export default function LabPage() {
  const { t, locale } = useI18n();
  const L = useCallback((en: string, bn: string) => (locale === "bn" ? bn : en), [locale]);

  const items = useWorkspace((s) => s.items);
  /** Reactions the store has just settled, waiting to be played out on the bench. */
  const pendingReactions = useWorkspace((s) => s.progress);
  const selectedId = useWorkspace((s) => s.selectedId);
  const canUndo = useWorkspace((s) => s.past.length > 0);
  const canRedo = useWorkspace((s) => s.future.length > 0);
  const addEquipment = useWorkspace((s) => s.addEquipment);
  const select = useWorkspace((s) => s.select);
  const moveItem = useWorkspace((s) => s.moveItem);
  const operate = useWorkspace((s) => s.operate);
  const repeatOperation = useWorkspace((s) => s.repeatOperation);
  const operationLog = useWorkspace((s) => s.log);
  const resetTitration = useWorkspace((s) => s.resetTitration);
  const titrationLogs = useWorkspace((s) => s.titration);
  const removeItem = useWorkspace((s) => s.removeItem);
  const clearWorkspace = useWorkspace((s) => s.clearWorkspace);
  const undo = useWorkspace((s) => s.undo);
  const redo = useWorkspace((s) => s.redo);
  const loadWorkspace = useWorkspace((s) => s.loadWorkspace);
  const tutorialSeed = useWorkspace((s) => s.tutorialSeed);
  const getSnapshot = useWorkspace((s) => s.getSnapshot);

  /** Latest chemical picked in the palette, and how many were picked so far. */
  const [pick, setPick] = useState<{ chemical: CompoundRecord; n: number } | null>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  /** A pour waiting for its receiving container to be tapped on the bench. */
  const [pour, setPour] = useState<{ fromId: string; volumeMl?: number } | null>(null);
  /** Result of the latest action, and the item whose panel shows it. */
  const [message, setMessage] = useState<{ itemId: string; result: ActionResult } | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [openOpen, setOpenOpen] = useState(false);
  const [saveName, setSaveName] = useState("");
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [shareMsg, setShareMsg] = useState<string | null>(null);
  const [savedList, setSavedList] = useState<Awaited<ReturnType<typeof listSavedExperiments>>>([]);
  const [openMsg, setOpenMsg] = useState<string | null>(null);
  const [guidedExperimentId, setGuidedExperimentId] = useState<string | null>(null);
  const [guideVariant, setGuideVariant] = useState<GuideVariant>("template");
  const [guideStepIndex, setGuideStepIndex] = useState(0);
  const [guideDismissed, setGuideDismissed] = useState(false);

  /* Share links: apply on mount AND on hashchange — pasting a link into an
     already-open lab tab is a fragment-only (same-document) navigation that
     never remounts the page. The hash the share button just wrote for THIS
     bench is skipped so clicking "Copy link" cannot reload the workspace. */
  const lastSharedHashRef = useRef<string | null>(null);
  useEffect(() => {
    const applyShare = () => {
      const hash = window.location.hash;
      if (!hash || hash === lastSharedHashRef.current) return;
      const shared = decodeWorkspace(hash);
      if (shared && shared.items.length > 0) loadWorkspace(shared);
    };
    applyShare();
    window.addEventListener("hashchange", applyShare);
    return () => window.removeEventListener("hashchange", applyShare);
  }, [loadWorkspace]);

  useEffect(() => {
    const requestedPanel = consumeRequestedLabPanel();
    const requestedGuide = consumeRequestedLabGuide();
    if (!requestedPanel && !requestedGuide) return;
    const frame = window.requestAnimationFrame(() => {
      if (requestedPanel) setSheet(requestedPanel);
      if (requestedGuide) {
        setGuidedExperimentId(requestedGuide);
        setGuideVariant("template");
        setGuideStepIndex(0);
        setGuideDismissed(false);
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const guidedExperiment = useMemo(() => {
    const experiment = EXPERIMENTS.find((candidate) => candidate.id === guidedExperimentId) ?? null;
    if (!experiment || guideVariant !== "quick-mix") return experiment;
    return { ...experiment, steps: QUICK_MIX_STEPS };
  }, [guidedExperimentId, guideVariant]);

  /** Phase-6 experiment history: recorded every engine result this session. */
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  /** Track which container+result combos we already recorded (avoid duplicates). */
  const recordedRef = useRef<Set<string>>(new Set());

  const selected = useMemo(
    () => items.find((i) => i.instanceId === selectedId) ?? null,
    [items, selectedId],
  );

  /** Per container: its latest reaction, and the engine's reading of what is in it now. */
  const views = useMemo(() => {
    const out: Record<string, ContainerView> = {};
    for (const item of items) {
      if (!isContainer(item.equipmentId)) continue;
      try {
        const view = containerView(item);
        if (view) out[item.instanceId] = view;
      } catch {
        // Phase-7: one corrupt container must never crash the bench; it shows no analysis.
      }
    }
    return out;
  }, [items]);

  const selectedView = selected ? views[selected.instanceId] ?? null : null;

  const tryReaction = useCallback(() => {
    const template = EXPERIMENTS.find((experiment) => experiment.id === "exp-hcl-naoh");
    if (!template || !seedWorkspaceForMixing(template)) return;
    setPour(null);
    setGuidedExperimentId(template.id);
    setGuideVariant("quick-mix");
    setGuideStepIndex(0);
    setGuideDismissed(false);
    // Show the matching quick-mix instructions and current readout immediately.
    // The guide opens Lab controls for the actual pour, including on phones.
    setSheet("analysis");
  }, []);

  const clearBench = () => {
    clearWorkspace();
    setPour(null);
    setMessage(null);
    setSheet(null);
    if (guideVariant === "quick-mix") {
      // These instructions describe the seeded vessels; don't leave them stale
      // after the user explicitly clears that setup.
      setGuidedExperimentId(null);
      setGuideVariant("template");
      setGuideStepIndex(0);
      setGuideDismissed(false);
    }
  };

  /** Phase-6: record history entries for new analysis results. */
  useEffect(() => {
    for (const [containerId, { result, unmixed }] of Object.entries(views)) {
      if (unmixed) continue; // only a prediction so far
      // Only record results with a matched reaction or explicit status
      if (result.validationStatus === "not-modeled" && !result.balancedEquation) continue;
      const item = items.find((i) => i.instanceId === containerId);
      if (!item) continue;
      const key = historyKey(containerId, result);
      if (recordedRef.current.has(key)) continue;
      recordedRef.current.add(key);
      const name = itemNames(item);
      const entry = createHistoryEntry(containerId, name.en, result, name.bn);
      setHistory((prev) => [...prev, entry]);
    }
  }, [views, items]);

  /**
   * Reactions are settled by the engine at once; these frames play the change
   * out over a couple of seconds (display only — see engines/bench/progress).
   */
  const { frames } = useReactionProgress(pendingReactions);

  /** Visuals per bench item — engine numbers only (Phase 3), plus the played frame. */
  const visuals = useMemo(() => {
    // A set-up that has not reacted yet shows its reagents, not the outcome.
    const entries = Object.entries(views).filter(([, view]) => !view.unmixed);
    const settled = deriveVisuals(
      items,
      Object.fromEntries(entries.map(([id, view]) => [id, view.result])),
      Object.fromEntries(entries.map(([id, view]) => [id, view.live])),
    );
    return withReactionFrames(settled, frames);
  }, [items, views, frames]);

  /** Temperature shown on the bench and in the readings while a reaction plays. */
  const temperatures = useMemo(() => {
    const out: Record<string, number> = {};
    for (const [id, frame] of Object.entries(frames)) out[id] = frame.temperatureC;
    return out;
  }, [frames]);

  const otherContainers = useMemo(
    () => items.filter((i) => i.instanceId !== selectedId && isContainer(i.equipmentId)),
    [items, selectedId],
  );

  const containerSelected = !!selected && isContainer(selected.equipmentId);

  /* ---------------- operations ---------------- */
  const perform = (op: LabOperation, session?: string): ActionResult => {
    const result = operate(op, session);
    if (
      result.ok &&
      guideVariant === "quick-mix" &&
      guidedExperimentId === "exp-hcl-naoh" &&
      op.kind === "transfer"
    ) {
      // The user completed the central action; surface the result-reading step.
      setGuideStepIndex((index) => Math.max(index, 2));
    }
    if (result.ok && (op.kind === "transfer" || op.kind === "combine")) {
      // Follow the mixture, not the emptied source, so its analysis is in view.
      select(op.toId);
      setSheet("analysis");
      setMessage({ itemId: op.toId, result });
    } else if (selectedId && !(result.ok && session)) {
      setMessage({ itemId: selectedId, result });
    }
    return result;
  };

  const pourSource = pour ? (items.find((i) => i.instanceId === pour.fromId) ?? null) : null;
  const pourInto = (toId: string) => {
    if (!pour) return;
    setPour(null);
    const result = perform({ kind: "transfer", ...pour, toId });
    if (result.ok) return;
    // Refused: back to the source, where the reason is shown.
    select(pour.fromId);
    setMessage({ itemId: pour.fromId, result });
    setSheet("properties");
  };

  // Gone once the bench moves on, so an undone pour is not reported as done.
  const lastOperation = operationLog.at(-1)?.n ?? 0;
  const shownResult =
    message && message.itemId === selectedId && message.result.line === lastOperation ? message.result : null;

  /* ---------------- save / open ---------------- */
  const doSave = useCallback(async () => {
    const name = saveName.trim() || L("Workbench session", "ওয়ার্কবেঞ্চ সেশন");
    const now = new Date().toISOString();
    // Phase-7 audit fix: the saved `input`/`result` must come from a real
    // container — the selected one if it has contents, otherwise the first
    // populated container — and the engine result is stored so My
    // Experiments badges and printable reports are never hollow.
    const subject = selectedView ?? items.map((i) => views[i.instanceId]).find(Boolean);
    const result: SimulationResult | undefined = subject?.result;
    const input =
      result?.input ?? { substances: [], temperatureC: 25, totalVolumeMl: 0, modelVersion: MODEL_VERSION };
    await saveExperiment({
      id: newId("ws"),
      name,
      createdAt: now,
      updatedAt: now,
      input,
      result,
      workspace: getSnapshot(),
      notes: [],
    });
    setSaveMsg(L("Saved locally.", "স্থানীয়ভাবে সংরক্ষিত হয়েছে।"));
    setSaveName("");
    setSaveOpen(false); // close the dialog; the status line stays in the toolbar
  }, [saveName, selectedView, items, views, getSnapshot, L]);

  const refreshSaved = useCallback(async () => {
    const list = await listSavedExperiments();
    setSavedList(list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
  }, []);

  const doOpen = useCallback(
    async (id: string) => {
      const exp = savedList.find((s) => s.id === id);
      if (!exp) return;
      if (exp.workspace && exp.workspace.items) {
        loadWorkspace(exp.workspace);
        setOpenMsg(null);
        setOpenOpen(false);
        return;
      }
      // Legacy template save: rebuild a single beaker from its input.
      const contents = exp.input.substances.map((s) => {
        const conc = s.concentration?.unit === "M" ? s.concentration.value : undefined;
        const moles = s.amount.unit === "mol" ? s.amount.value : undefined;
        return {
          compoundId: s.compoundId,
          amount: s.amount,
          concentration: s.concentration,
          phase: s.phase,
          volumeMl: conc && moles ? (moles / conc) * 1000 : s.phase !== "solid" ? (exp.input.totalVolumeMl ?? 0) / Math.max(1, exp.input.substances.length) : 0,
        };
      });
      loadWorkspace({
        version: 1,
        items: [
          {
            instanceId: newId("item"),
            equipmentId: "beaker",
            x: 40,
            y: 45,
            contents,
            temperatureC: exp.input.temperatureC,
            label: exp.name,
          },
        ],
      });
      setOpenOpen(false);
    },
    [savedList, loadWorkspace],
  );

  /* ---------------- side panels: columns on desktop, sheets on phones ----------------
     Both are bounded and flex, so the panel inside scrolls and its result line and
     buttons stay on screen. `lg:` rules win over the sheet, whatever `sheet` says. */
  const sheetClasses = (which: Sheet) =>
    `${
      sheet === which
        ? "fixed inset-x-0 bottom-0 z-40 flex max-h-[72vh] p-2 pb-16 animate-[slideUp_.2s_ease-out] lg:animate-none"
        : "hidden"
    } flex-col lg:flex lg:sticky lg:inset-auto lg:top-[4.5rem] lg:z-auto lg:self-start lg:max-h-[calc(100vh-10rem)] lg:p-0`;

  return (
    <div className="lab-page-shell mx-auto max-w-[1500px] px-3 sm:px-4 py-5 flex flex-col gap-4 min-h-[calc(100vh-8rem)]">
      {/* Command header: clear context, then the actions for this workspace. */}
      <header className="lab-command-header">
        <div className="lab-command-intro min-w-0">
          <span className="lab-intro-kicker">{L("Open chemistry workbench", "উন্মুক্ত রসায়ন ওয়ার্কবেঞ্চ")}</span>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl sm:text-[1.75rem] leading-tight font-bold tracking-tight text-text">
              {t("lab.title")}
            </h1>
            <span
              className="lab-engine-badge"
              title={L(
                "Deterministic engine — every number is computed, never guessed",
                "নির্দিষ্ট ইঞ্জিন — প্রতিটি সংখ্যা গণনা করা, অনুমান নয়",
              )}
            >
              <span aria-hidden="true" className="text-[0.9rem]">◉</span>
              {MODEL_VERSION} · 2D
            </span>
          </div>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-text-muted">
            {L(
              "Add chemicals to vessels, then pour one into another to mix. The receiving vessel's analysis updates immediately; unsupported combinations are labeled honestly.",
              "পাত্রে রাসায়নিক দিন, তারপর মেশাতে একটি পাত্রের দ্রবণ অন্য পাত্রে ঢালুন। গ্রহণকারী পাত্রের বিশ্লেষণ সঙ্গে সঙ্গে আপডেট হবে; অসমর্থিত সংমিশ্রণ স্পষ্টভাবে জানানো হবে।",
            )}
          </p>
        </div>

        <div className="lab-command-actions">
          <div className="lab-action-group lab-history-actions">
            <button
              onClick={undo}
              disabled={!canUndo}
              className="btn lab-icon-button"
              aria-label={L("Undo", "পূর্বাবস্থা")}
              title={L("Undo", "পূর্বাবস্থা")}
              data-testid="undo-btn"
            >
              ↶
            </button>
            <button
              onClick={redo}
              disabled={!canRedo}
              className="btn lab-icon-button"
              aria-label={L("Redo", "পুনরাবৃত্তি")}
              title={L("Redo", "পুনরাবৃত্তি")}
              data-testid="redo-btn"
            >
              ↷
            </button>
          </div>
          <span className="lab-action-divider" aria-hidden="true" />
          <div className="lab-action-group lab-workflow-actions">
            {items.length === 0 ? (
              <>
                <button
                  onClick={tutorialSeed}
                  className="btn btn-secondary"
                  data-testid="clear-lab"
                >
                  {L("Quick start", "দ্রুত শুরু")}
                </button>
                <button
                  onClick={tryReaction}
                  className="btn btn-primary"
                  data-testid="try-reaction"
                  title={L("Set up HCl + NaOH in separate beakers so you can pour and see the result.", "HCl + NaOH আলাদা বিকারে রাখুন, ঢেলে ফলাফল দেখুন।")}
                >
                  <span aria-hidden="true">⚗</span>
                  {L("Try a reaction", "বিক্রিয়া চেষ্টা করুন")}
                </button>
              </>
            ) : (
              <button
                onClick={clearBench}
                className="btn btn-secondary"
                data-testid="clear-lab"
              >
                {L("Clear bench", "বেঞ্চ পরিষ্কার")}
              </button>
            )}
          </div>
          <span className="lab-action-divider" aria-hidden="true" />
          <div className="lab-action-group lab-file-actions">
            <button
              onClick={async () => {
                const url = workspaceShareUrl(window.location.origin, window.location.pathname, getSnapshot());
                if (!url) {
                  setShareMsg(L("Bench is too large to put in a link.", "লিংকে রাখতে বেঞ্চটি বড়।"));
                  return;
                }
                window.location.hash = url.slice(url.indexOf("#"));
                lastSharedHashRef.current = window.location.hash;
                try {
                  await navigator.clipboard.writeText(url);
                  setShareMsg(L("Link copied.", "লিংক কপি হয়েছে।"));
                } catch {
                  setShareMsg(url);
                }
              }}
              className="btn btn-secondary"
              data-testid="share-lab"
              disabled={items.length === 0}
            >
              {L("Copy link", "লিংক কপি")}
            </button>
            <button
              onClick={() => { setSaveMsg(null); setSaveOpen(true); }}
              className="btn btn-primary"
              data-testid="save-lab"
            >
              {t("common.save")}
            </button>
            <button
              onClick={() => {
                setOpenMsg(null);
                setOpenOpen(true);
                void refreshSaved();
              }}
              className="btn btn-secondary"
              data-testid="open-lab"
            >
              {t("common.open")}
            </button>
          </div>
          {(saveMsg || shareMsg) && (
            <p
              className="w-full text-right sm:text-left text-xs text-emerald-300 break-all"
              role="status"
              data-testid="save-status"
            >
              {saveMsg ?? shareMsg}
            </p>
          )}
        </div>
      </header>

      {guidedExperiment && !guideDismissed && (
        <div className="hidden lg:block">
          <GuidedExperimentCard
            experiment={guidedExperiment}
            locale={locale}
            stepIndex={guideStepIndex}
            onPrevious={() => setGuideStepIndex((index) => Math.max(0, index - 1))}
            onNext={() => setGuideStepIndex((index) => Math.min(guidedExperiment.steps.length - 1, index + 1))}
            onOpenControls={() => setSheet("properties")}
            onDismiss={() => setGuideDismissed(true)}
          />
        </div>
      )}

      {/* Mobile panel switcher */}
      <div className="lab-mobile-panel-switcher lg:hidden" role="group" aria-label="Panels">
        {(
          [
            ["palette", L("Inventory", "তালিকা")],
            ["properties", L("Properties", "বৈশিষ্ট্য")],
            ["analysis", L("Analysis", "বিশ্লেষণ")],
          ] as Array<[Sheet, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setSheet(sheet === key ? null : key)}
            className={`btn flex-1 ${sheet === key ? "btn-primary" : ""}`}
            data-testid={`sheet-${key}`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* main grid */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)_320px] gap-3 min-h-0">
        {/* left palette */}
        <div className={sheetClasses("palette")}>
          <PalettePanel
            onAddEquipment={(id: EquipmentId) => addEquipment(id)}
            onPickChemical={(chemical) => {
              setPick({ chemical, n: (pick?.n ?? 0) + 1 });
              if (!containerSelected) {
                // Auto-select first container for smoother flow.
                const first = items.find((i) => isContainer(i.equipmentId));
                if (first) select(first.instanceId);
              }
              setSheet("properties");
            }}
            containerSelected={containerSelected}
            onClose={() => setSheet(null)}
          />
        </div>

        {/* bench */}
        <div className="flex flex-col gap-3 min-h-0">
          <div className="relative flex-1 min-h-[420px] lg:min-h-[520px]">
            <LabBench
              items={items}
              selectedId={selectedId}
              visuals={visuals}
              temperatures={temperatures}
              pourSourceId={pourSource?.instanceId ?? null}
              onSelect={select}
              onMove={moveItem}
              onPourTarget={pourInto}
              onTryReaction={tryReaction}
            />
            {pourSource && (
              <div className="absolute left-1/2 top-3 z-30 flex max-w-[calc(100%-1rem)] -translate-x-1/2 items-center gap-3 rounded-xl border border-accent/40 bg-bg-panel/95 px-3 py-2 shadow-lg">
                <span className="text-xs text-text">
                  {L("Tap the receiving vessel to pour and analyze the mixture.", "ঢেলে মিশ্রণ বিশ্লেষণ করতে গ্রহণকারী পাত্রে ট্যাপ করুন।")}
                </span>
                <button
                  className="btn btn-ghost px-2 py-1 text-xs"
                  onClick={() => {
                    setPour(null);
                    setSheet("properties");
                  }}
                  data-testid="cancel-bench-pour"
                >
                  {L("Cancel", "বাতিল")}
                </button>
              </div>
            )}
          </div>

          <OperationLog log={operationLog} onRepeat={repeatOperation} />

          {/* analysis — bottom panel (desktop) / sheet (mobile) */}
          <div
            className={
              sheet === "analysis"
                ? "fixed inset-x-0 bottom-0 z-40 max-h-[75vh] overflow-y-auto bg-surface border-t border-border p-3 pb-16 lg:static lg:z-auto lg:max-h-none lg:overflow-visible lg:bg-transparent lg:border-0 lg:p-0 lg:pb-0"
                : "hidden lg:block"
            }
            data-testid="analysis-wrap"
          >
            {guidedExperiment && !guideDismissed && (
              <div className="mb-3 lg:hidden">
                <GuidedExperimentCard
                  experiment={guidedExperiment}
                  locale={locale}
                  stepIndex={guideStepIndex}
                  compact
                  onPrevious={() => setGuideStepIndex((index) => Math.max(0, index - 1))}
                  onNext={() => setGuideStepIndex((index) => Math.min(guidedExperiment.steps.length - 1, index + 1))}
                  onOpenControls={() => setSheet("properties")}
                  onDismiss={() => setGuideDismissed(true)}
                />
              </div>
            )}
            <AnalysisPanel
              item={selected}
              view={selectedView}
              frame={selected ? frames[selected.instanceId] ?? null : null}
              titration={selected ? titrationLogs[selected.instanceId] ?? null : null}
              onClose={() => setSheet(null)}
              history={history}
              onSelectContainer={(containerId) => select(containerId)}
            />
          </div>
        </div>

        {/* right properties */}
        <div className={sheetClasses("properties")} data-testid="properties-column">
          <PropertiesPanel
            item={selected}
            view={selectedView}
            otherContainers={otherContainers}
            pick={pick}
            result={shownResult}
            temperatureC={selected ? temperatures[selected.instanceId] : undefined}
            onPerform={perform}
            onRepeat={() => {
              const result = repeatOperation();
              if (selectedId) setMessage({ itemId: selectedId, result });
            }}
            onBeginPour={(volumeMl) => {
              if (!selected) return;
              setPour({ fromId: selected.instanceId, volumeMl });
              setSheet(null);
            }}
            onResetTitration={resetTitration}
            onRemove={() => selected && removeItem(selected.instanceId)}
            onClose={() => setSheet(null)}
            onShowGuide={guidedExperiment && !guideDismissed ? () => setSheet("analysis") : undefined}
          />
        </div>
      </div>

      {/* sheet close bar */}
      {sheet && (
        <button
          onClick={() => setSheet(null)}
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          aria-label={L("Close panel", "প্যানেল বন্ধ")}
        />
      )}

      {/* save dialog */}
      {saveOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label={L("Save session", "সেশন সংরক্ষণ")}>
          <div className="panel p-5 w-full max-w-sm flex flex-col gap-3">
            <h2 className="font-semibold text-text">{t("common.save")}</h2>
            <label className="label" htmlFor="save-name">
              {L("Session name", "সেশনের নাম")}
            </label>
            <input
              id="save-name"
              className="input"
              value={saveName}
              onChange={(e) => setSaveName(e.target.value)}
              placeholder={L("My workbench", "আমার ওয়ার্কবেঞ্চ")}
              data-testid="save-name"
            />
            {saveMsg && <p className="text-xs text-emerald-300" role="status">{saveMsg}</p>}
            <div className="flex gap-2 justify-end">
              <button className="btn" onClick={() => setSaveOpen(false)}>
                {t("common.cancel")}
              </button>
              <button className="btn btn-primary" onClick={() => void doSave()} data-testid="save-confirm">
                {t("common.save")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* open dialog */}
      {openOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label={L("Open session", "সেশন খোলা")}>
          <div className="panel p-5 w-full max-w-md flex flex-col gap-3 max-h-[80vh] overflow-y-auto">
            <h2 className="font-semibold text-text">{t("common.open")}</h2>
            {openMsg && <p className="text-xs text-rose-300" role="alert">{openMsg}</p>}
            {savedList.length === 0 && (
              <p className="text-sm text-text-faint">{L("No saved sessions yet.", "কোনো সংরক্ষিত সেশন নেই।")}</p>
            )}
            <ul className="flex flex-col gap-2">
              {savedList.map((s) => (
                <li key={s.id}>
                  <button
                    className="w-full rounded-lg border border-border bg-bg/60 px-3 py-2 text-left hover:border-accent/60"
                    onClick={() => void doOpen(s.id)}
                    data-testid={`saved-${s.id}`}
                  >
                    <span className="block text-sm text-text">{s.name}</span>
                    <span className="block text-[11px] text-text-faint">
                      {new Date(s.updatedAt).toLocaleString()} ·{" "}
                      {s.workspace
                        ? L(`${s.workspace.items.length} items`, `${s.workspace.items.length} টি আইটেম`)
                        : L("template input", "টেমপ্লেট ইনপুট")}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex justify-end">
              <button className="btn" onClick={() => setOpenOpen(false)}>
                {t("common.cancel")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
