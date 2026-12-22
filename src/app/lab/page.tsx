"use client";

/**
 * Universal Virtual Science Lab — ONE persistent open-ended 2D workbench.
 *
 * Place equipment, add chemicals with real quantities, transfer/combine,
 * heat/cool; the centralized chemistry engine computes outcomes from the
 * actual contents of each container (never from predefined scripts).
 * Predefined experiments live in the Experiment Library as tutorials.
 *
 * Phase-6: experiment history tracking — every engine result is recorded
 * in a session history and displayed in the Analysis panel's History tab.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CompoundRecord, EquipmentId, ExperimentTemplate, SimulationResult } from "@/domain/types";
import { ChemistryEngine } from "@/engines/chemistry/chemistry-engine";
import { isContainer } from "@/data/equipment";
import { useI18n, type Locale } from "@/i18n/I18nProvider";
import { useWorkspace, buildWorkspaceInput, liquidVolumeMl } from "@/state/workspace-store";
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
import { deriveVisuals } from "@/components/lab/visuals";
import { createHistoryEntry } from "@/components/lab/ExperimentHistory";
import type { HistoryEntry } from "@/components/lab/ExperimentHistory";
import type { AddSubstancePayload } from "@/state/workspace-store";

type Sheet = "palette" | "properties" | "analysis" | null;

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
  const selectedId = useWorkspace((s) => s.selectedId);
  const canUndo = useWorkspace((s) => s.past.length > 0);
  const canRedo = useWorkspace((s) => s.future.length > 0);
  const addEquipment = useWorkspace((s) => s.addEquipment);
  const select = useWorkspace((s) => s.select);
  const moveItem = useWorkspace((s) => s.moveItem);
  const addSubstanceStore = useWorkspace((s) => s.addSubstance);
  const transfer = useWorkspace((s) => s.transfer);
  const setTemperature = useWorkspace((s) => s.setTemperature);
  const adjustTemperature = useWorkspace((s) => s.adjustTemperature);
  const filterStore = useWorkspace((s) => s.filter);
  const deliverStore = useWorkspace((s) => s.deliverTitrant);
  const resetTitrationStore = useWorkspace((s) => s.resetTitration);
  const titrationLogs = useWorkspace((s) => s.titration);
  const clearContents = useWorkspace((s) => s.clearContents);
  const removeItem = useWorkspace((s) => s.removeItem);
  const clearWorkspace = useWorkspace((s) => s.clearWorkspace);
  const undo = useWorkspace((s) => s.undo);
  const redo = useWorkspace((s) => s.redo);
  const loadWorkspace = useWorkspace((s) => s.loadWorkspace);
  const tutorialSeed = useWorkspace((s) => s.tutorialSeed);
  const getSnapshot = useWorkspace((s) => s.getSnapshot);

  // Phase-7 bug fix: a palette pick is adopted by the properties panel
  // exactly once, keyed by a nonce. The previous id-equality guard was
  // re-armed by every dropdown change, so a stale palette pick clobbered
  // the user's manual chemical choice.
  const pickNonce = useRef(0);
  const [pendingPick, setPendingPick] = useState<{ c: CompoundRecord; n: number } | null>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [pourSourceId, setPourSourceId] = useState<string | null>(null);
  const [pourNotice, setPourNotice] = useState<string | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [openOpen, setOpenOpen] = useState(false);
  const [saveName, setSaveName] = useState("");
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [savedList, setSavedList] = useState<Awaited<ReturnType<typeof listSavedExperiments>>>([]);
  const [openMsg, setOpenMsg] = useState<string | null>(null);
  const [guidedExperimentId, setGuidedExperimentId] = useState<string | null>(null);
  const [guideStepIndex, setGuideStepIndex] = useState(0);
  const [guideDismissed, setGuideDismissed] = useState(false);

  useEffect(() => {
    const requestedPanel = consumeRequestedLabPanel();
    const requestedGuide = consumeRequestedLabGuide();
    if (!requestedPanel && !requestedGuide) return;
    const frame = window.requestAnimationFrame(() => {
      if (requestedPanel) setSheet(requestedPanel);
      if (requestedGuide) {
        setGuidedExperimentId(requestedGuide);
        setGuideStepIndex(0);
        setGuideDismissed(false);
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const guidedExperiment = useMemo(
    () => EXPERIMENTS.find((experiment) => experiment.id === guidedExperimentId) ?? null,
    [guidedExperimentId],
  );

  /** Phase-6 experiment history: recorded every engine result this session. */
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  /** Track which container+result combos we already recorded (avoid duplicates). */
  const recordedRef = useRef<Set<string>>(new Set());

  const selected = useMemo(
    () => items.find((i) => i.instanceId === selectedId) ?? null,
    [items, selectedId],
  );

  /** Engine analysis for every container — centralized deterministic engine reads actual contents. */
  const analyses = useMemo(() => {
    // ChemistryEngine.simulateFromContainer reads LabItem.contents directly
    // (not hardcoded scripts). Phase-7: per-container try/catch so one
    // corrupt container must never crash the bench — it simply shows no
    // analysis (engine validation covers normal data).
    const out: Record<string, SimulationResult> = {};
    for (const item of items) {
      if (!isContainer(item.equipmentId)) continue;
      if (item.contents.length === 0) continue;
      try {
        out[item.instanceId] = ChemistryEngine.simulateFromContainer(item);
      } catch {
        /* skip corrupt container */
      }
    }
    return out;
  }, [items]);

  const selectedAnalysis = selected ? analyses[selected.instanceId] ?? null : null;

  const tryReaction = useCallback(() => {
    const template = EXPERIMENTS.find((experiment) => experiment.id === "exp-hcl-naoh");
    if (!template || !seedWorkspaceForMixing(template)) return;
    setPendingPick(null);
    setPourSourceId(null);
    setPourNotice(null);
    // Keep the next step visible: the user must pour the seeded reactants to
    // trigger a real engine analysis, especially on mobile where panels are sheets.
    setSheet("properties");
  }, []);

  /** Phase-6: record history entries for new analysis results. */
  useEffect(() => {
    for (const [containerId, result] of Object.entries(analyses)) {
      if (!result) continue;
      // Only record results with a matched reaction or explicit status
      if (result.validationStatus === "not-modeled" && !result.balancedEquation) continue;
      const item = items.find((i) => i.instanceId === containerId);
      if (!item) continue;
      // De-duplication key: containerId + balancedEquation + pH (to detect changes)
      const key = `${containerId}|${result.balancedEquation ?? "none"}|${result.ph?.value ?? "none"}|${result.validationStatus}`;
      if (recordedRef.current.has(key)) continue;
      recordedRef.current.add(key);
      const entry = createHistoryEntry(
        containerId,
        item.label ?? item.equipmentId,
        result,
      );
      setHistory((prev) => [...prev, entry]);
    }
  }, [analyses, items]);

  /** Visuals per bench item — engine numbers only (Phase 3). */
  const visuals = useMemo(() => deriveVisuals(items, analyses), [items, analyses]);

  const otherContainers = useMemo(
    () => items.filter((i) => i.instanceId !== selectedId && isContainer(i.equipmentId)),
    [items, selectedId],
  );

  const containerSelected = !!selected && isContainer(selected.equipmentId);

  const beginBenchPour = useCallback(() => {
    if (!selected || !containerSelected || liquidVolumeMl(selected) <= 1e-6) return;
    setPourNotice(null);
    setPourSourceId(selected.instanceId);
    setSheet(null);
  }, [selected, containerSelected]);

  const completeBenchPour = useCallback(
    (targetId: string) => {
      if (!pourSourceId) return;
      const sourceId = pourSourceId;
      const result = transfer(sourceId, targetId);
      setPourSourceId(null);
      if (result.ok) {
        select(targetId);
        setPendingPick(null);
        setPourNotice(null);
        setSheet("analysis");
      } else {
        select(sourceId);
        setPourNotice(result.error ?? L("Could not pour into that vessel.", "ওই পাত্রে ঢালা যায়নি।"));
        setSheet("properties");
      }
    },
    [pourSourceId, transfer, select, L],
  );

  /* ---------------- save / open ---------------- */
  const doSave = useCallback(async () => {
    const name = saveName.trim() || L("Workbench session", "ওয়ার্কবেঞ্চ সেশন");
    const now = new Date().toISOString();
    // Phase-7 audit fix: the saved `input`/`result` must come from a real
    // container — the selected one if it has contents, otherwise the first
    // populated container — and the engine result is stored so My
    // Experiments badges and printable reports are never hollow.
    const primary =
      (selected && selected.contents.length > 0 ? selected : null) ??
      items.find((i) => isContainer(i.equipmentId) && i.contents.length > 0) ??
      null;
    const input = primary
      ? buildWorkspaceInput(primary)
      : { substances: [], temperatureC: 25, totalVolumeMl: 0, modelVersion: "chem-sim/1.0.0" };
    let result: SimulationResult | undefined;
    if (input.substances.length > 0) {
      try {
        result = ChemistryEngine.simulate(input);
      } catch {
        result = undefined; // save still succeeds; report falls back honestly
      }
    }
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
  }, [saveName, selected, items, getSnapshot, L]);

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

  /* ---------------- panel wrappers (mobile sheets) ---------------- */
  const sheetClasses = (which: Sheet) =>
    sheet === which
      ? "fixed inset-x-0 bottom-0 z-40 max-h-[72vh] overflow-hidden p-2 pb-16 animate-[slideUp_.2s_ease-out] lg:static lg:z-auto lg:max-h-none lg:p-0 lg:pb-0 lg:animate-none lg:flex lg:flex-col lg:min-h-0"
      : "hidden lg:flex lg:flex-col lg:min-h-0";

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
              chem-sim/1.0.0 · 2D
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
                onClick={clearWorkspace}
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
          {saveMsg && (
            <p
              className="w-full text-right sm:text-left text-xs text-emerald-300"
              role="status"
              data-testid="save-status"
            >
              {saveMsg}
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
            onPickChemical={(rec) => {
              pickNonce.current += 1;
              setPendingPick({ c: rec, n: pickNonce.current });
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
              pourSourceId={pourSourceId}
              onSelect={select}
              onMove={moveItem}
              onPourTarget={completeBenchPour}
              onTryReaction={tryReaction}
            />
            {pourSourceId && (
              <div className="absolute left-1/2 top-3 z-30 flex max-w-[calc(100%-1rem)] -translate-x-1/2 items-center gap-3 rounded-xl border border-accent/40 bg-bg-panel/95 px-3 py-2 shadow-lg">
                <span className="text-xs text-text">
                  {L("Tap the receiving vessel to pour and analyze the mixture.", "ঢেলে মিশ্রণ বিশ্লেষণ করতে গ্রহণকারী পাত্রে ট্যাপ করুন।")}
                </span>
                <button
                  className="btn btn-ghost px-2 py-1 text-xs"
                  onClick={() => {
                    setPourSourceId(null);
                    setSheet("properties");
                  }}
                  data-testid="cancel-bench-pour"
                >
                  {L("Cancel", "বাতিল")}
                </button>
              </div>
            )}
            {pourNotice && (
              <div
                role="alert"
                className="absolute bottom-3 left-1/2 z-30 flex max-w-[calc(100%-1rem)] -translate-x-1/2 items-center gap-3 rounded-xl border border-rose-500/40 bg-bg-panel/95 px-3 py-2 text-xs text-rose-200 shadow-lg"
              >
                {pourNotice}
                <button
                  className="btn btn-ghost px-2 py-1 text-xs"
                  onClick={() => setPourNotice(null)}
                  aria-label={L("Dismiss", "বন্ধ করুন")}
                >
                  ×
                </button>
              </div>
            )}
          </div>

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
              analysis={selectedAnalysis}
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
            analysis={selectedAnalysis}
            otherContainers={otherContainers}
            pendingPick={pendingPick}
            onAddSubstance={(payload: AddSubstancePayload) => {
              if (!selected) return { ok: false, error: "Select a container first." };
              return addSubstanceStore(selected.instanceId, payload);
            }}
            onTransfer={(toId) => {
              if (!selected) return { ok: false, error: "Nothing selected." };
              const result = transfer(selected.instanceId, toId);
              setPourSourceId(null);
              setPourNotice(null);
              if (result.ok) {
                // Follow the mixture, not the emptied source vessel. This makes
                // the reaction analysis visible immediately after the pour.
                select(toId);
                setPendingPick(null);
                setSheet("analysis");
              }
              return result;
            }}
            onBeginPour={beginBenchPour}
            onSetTemperature={(c) => selected && setTemperature(selected.instanceId, c)}
            onAdjustTemperature={(d) => selected && adjustTemperature(selected.instanceId, d)}
            onAdjustTemperatureFor={(instanceId, d) => adjustTemperature(instanceId, d)}
            onFilter={(sourceId, targetId) => filterStore(sourceId, targetId)}
            onDeliver={(fromId, toId, mL) => deliverStore(fromId, toId, mL)}
            onResetTitration={(flaskId) => resetTitrationStore(flaskId)}
            onClearContents={() => selected && clearContents(selected.instanceId)}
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
