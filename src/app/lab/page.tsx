"use client";

/**
 * Virtual Lab workspace — three synchronized views (Laboratory /
 * Molecules / Analysis) driven by one versioned LabState + one
 * SimulationResult from the Chemistry Engine. No chemistry logic here.
 */
import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useLabStore, type BenchEquipment } from "@/state/lab-store";
import { EXPERIMENTS, EXPERIMENT_BY_ID } from "@/data/experiments";
import { EQUIPMENT, EQUIPMENT_BY_ID } from "@/data/equipment";
import { COMPOUNDS, COMPOUND_BY_ID } from "@/data/compounds";
import { useI18n, type TranslationKey } from "@/i18n/I18nProvider";
import {
  LaboratoryScene,
  type BenchVisualEquipment,
  type BenchVisualSubstance,
} from "@/components/laboratory/LaboratoryScene";
import { AnalysisView } from "@/components/visualization/AnalysisView";
import { MolecularView } from "@/components/visualization/MolecularView";
import { createLabReport, createSavedExperiment } from "@/services/reports";
import { saveExperiment } from "@/services/storage";
import type { EquipmentId, SubstancePhase } from "@/domain/types";

type ViewMode = "laboratory" | "molecular" | "analysis";

const PHASE_COLOR: Record<SubstancePhase, string> = {
  solid: "#cbd5e1",
  liquid: "#38bdf8",
  aqueous: "#7dd3fc",
  gas: "#a7f3d0",
};

/** Approximate display volume (mL) of a bench substance for the 2D scene. */
function substanceVolumeMl(c: BenchEquipment["contents"][number]): number {
  if (c.phase === "solid" || c.phase === "gas") return 0;
  const { value, unit } = c.amount;
  if (unit === "mL") return value;
  if (unit === "L") return value * 1000;
  if (unit === "mol" || unit === "mmol") {
    const moles = unit === "mmol" ? value / 1000 : value;
    const concM = c.concentration?.unit === "mM" ? c.concentration.value / 1000 : c.concentration?.value;
    if (concM && concM > 0) return (moles / concM) * 1000;
    return 0;
  }
  return 0;
}

export default function LabPage() {
  const { t, locale } = useI18n();
  const router = useRouter();

  const templateId = useLabStore((s) => s.templateId);
  const mode = useLabStore((s) => s.mode);
  const view = useLabStore((s) => s.view);
  const equipment = useLabStore((s) => s.equipment);
  const selectedInstanceId = useLabStore((s) => s.selectedInstanceId);
  const temperatureC = useLabStore((s) => s.temperatureC);
  const totalVolumeMl = useLabStore((s) => s.totalVolumeMl);
  const result = useLabStore((s) => s.result);
  const log = useLabStore((s) => s.log);
  const quizAnswers = useLabStore((s) => s.quizAnswers);

  const startFromTemplate = useLabStore((s) => s.startFromTemplate);
  const resetSession = useLabStore((s) => s.resetSession);
  const setMode = useLabStore((s) => s.setMode);
  const setView = useLabStore((s) => s.setView);
  const setTemperature = useLabStore((s) => s.setTemperature);
  const setTotalVolume = useLabStore((s) => s.setTotalVolume);
  const setSubstanceAmount = useLabStore((s) => s.setSubstanceAmount);
  const addSubstance = useLabStore((s) => s.addSubstance);
  const addEquipment = useLabStore((s) => s.addEquipment);
  const removeEquipment = useLabStore((s) => s.removeEquipment);
  const selectEquipment = useLabStore((s) => s.selectEquipment);
  const clearContents = useLabStore((s) => s.clearContents);
  const runExperiment = useLabStore((s) => s.runExperiment);
  const answerQuiz = useLabStore((s) => s.answerQuiz);

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);

  const template = templateId ? EXPERIMENT_BY_ID[templateId] : undefined;

  const handleTemplateChange = useCallback(
    (id: string) => {
      setError(null);
      setSavedId(null);
      if (id) startFromTemplate(id, mode);
      else resetSession();
    },
    [startFromTemplate, resetSession, mode],
  );

  const handleRun = useCallback(() => {
    setError(null);
    setSavedId(null);
    try {
      runExperiment();
      setView("analysis");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [runExperiment, setView]);

  const handleSave = useCallback(async () => {
    if (!result) return;
    setSaving(true);
    setError(null);
    try {
      const saved = createSavedExperiment({
        result,
        templateId: templateId ?? undefined,
        templateTitle: template?.title ?? result.balancedEquation ?? "Free experiment",
        locale,
        notes: log.slice(-10).map((l) => l.message),
      });
      await saveExperiment(saved);
      setSavedId(saved.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }, [result, templateId, template, locale, log]);

  const handleReport = useCallback(async () => {
    if (!result) return;
    setSaving(true);
    setError(null);
    try {
      const saved = createSavedExperiment({
        result,
        templateId: templateId ?? undefined,
        templateTitle: template?.title ?? result.balancedEquation ?? "Free experiment",
        locale,
        notes: log.slice(-10).map((l) => l.message),
      });
      await saveExperiment(saved);
      // Report page reads the saved record and builds the printable report.
      createLabReport(saved, locale);
      router.push(`/report/${saved.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }, [result, templateId, template, locale, log, router]);

  /* Visual equipment derived from state + result (engine facts only). */
  const visualEquipment: BenchVisualEquipment[] = useMemo(() => {
    const bubbling = result?.observations.some((o) => o.key === "gas-evolved") ?? false;
    const precipitate = result?.observations.some((o) => o.key === "precipitate-white") ?? false;
    return equipment.map((inst) => {
      const eq = EQUIPMENT_BY_ID[inst.equipmentId];
      const contents: BenchVisualSubstance[] = inst.contents.map((c) => {
        const record = COMPOUND_BY_ID[c.compoundId];
        return {
          compoundId: c.compoundId,
          formula: record?.formula ?? c.compoundId,
          color: PHASE_COLOR[c.phase],
          phase: c.phase,
          volumeMl: substanceVolumeMl(c),
          solidMassG: c.phase === "solid" && c.amount.unit === "g" ? c.amount.value : undefined,
        };
      });
      const selected = inst.instanceId === selectedInstanceId;
      return {
        instanceId: inst.instanceId,
        equipmentId: inst.equipmentId,
        label: eq?.name ?? inst.equipmentId,
        capacityMl: eq?.capacityMl ?? null,
        contents,
        selected,
        temperatureC,
        bubbling: bubbling && selected,
        precipitate: precipitate && selected,
      };
    });
  }, [equipment, selectedInstanceId, result, temperatureC]);

  const tabs: Array<{ id: ViewMode; key: TranslationKey }> = [
    { id: "laboratory", key: "lab.viewLaboratory" },
    { id: "molecular", key: "lab.viewMolecular" },
    { id: "analysis", key: "lab.viewAnalysis" },
  ];

  const selectedVessel = equipment.find((e) => e.instanceId === selectedInstanceId);

  return (
    <div className="space-y-4 pb-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black">{t("lab.title")}</h1>
          <p className="text-sm text-text-muted mt-1">{t("lab.synchronizedViews")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={handleRun} className="btn btn-primary">
            {t("lab.run")}
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!result || saving}
            className="btn btn-secondary"
          >
            {saving ? t("common.saving") : t("lab.save")}
          </button>
          <button
            type="button"
            onClick={handleReport}
            disabled={!result || saving}
            className="btn btn-secondary"
          >
            {t("common.generateReport")}
          </button>
          <button type="button" onClick={resetSession} className="btn btn-ghost">
            {t("lab.reset")}
          </button>
        </div>
      </div>

      {savedId && (
        <p className="text-sm text-success panel p-3" role="status">
          {t("lab.savedAs")} <span className="font-mono">{savedId}</span>{" "}
          <button
            type="button"
            className="underline ml-2"
            onClick={() => router.push("/my-experiments")}
          >
            {t("nav.myExperiments")} →
          </button>
        </p>
      )}
      {error && (
        <p className="text-sm text-danger panel p-3" role="alert">
          {error}
        </p>
      )}

      {/* Controls */}
      <div className="panel p-4 flex flex-wrap gap-4 items-end">
        <label className="flex flex-col gap-1 text-sm min-w-[240px] flex-1">
          <span className="label !mb-0">{t("lab.chooseExperiment")}</span>
          <select
            className="input"
            value={templateId ?? ""}
            onChange={(e) => handleTemplateChange(e.target.value)}
          >
            <option value="">{t("lab.pleaseChoose")}</option>
            {EXPERIMENTS.map((e) => (
              <option key={e.id} value={e.id}>
                {locale === "bn" && e.titleBn ? e.titleBn : e.title}
              </option>
            ))}
          </select>
        </label>

        <div className="flex gap-2" role="group" aria-label={t("lab.mode")}>
          {(
            [
              ["guided", "lab.modeGuided"],
              ["free", "lab.modeFree"],
              ["challenge", "lab.modeChallenge"],
            ] as const
          ).map(([m, key]) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              aria-pressed={mode === m}
              className={mode === m ? "btn btn-primary !min-h-9" : "btn btn-ghost !min-h-9"}
            >
              {t(key)}
            </button>
          ))}
        </div>

        <label className="flex flex-col gap-1 text-sm">
          <span className="label !mb-0">{t("lab.temperature")} (°C)</span>
          <input
            type="number"
            className="input w-28"
            min={0}
            max={100}
            value={temperatureC}
            onChange={(e) => setTemperature(Number(e.target.value))}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="label !mb-0">{t("lab.totalVolume")} (mL)</span>
          <input
            type="number"
            className="input w-28"
            min={0}
            value={totalVolumeMl}
            onChange={(e) => setTotalVolume(Number(e.target.value))}
          />
        </label>

        {template && (
          <p className="text-xs text-text-muted max-w-sm">
            <span className="badge badge-accent mr-1">{t("lab.template")}</span>
            {template.difficulty}
          </p>
        )}
      </div>

      {/* View tabs */}
      <div role="tablist" aria-label={t("lab.results")} className="flex gap-1 border-b border-border">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={view === tab.id}
            onClick={() => setView(tab.id)}
            className={`px-4 py-2.5 text-sm font-semibold border-b-2 -mb-px transition-colors ${
              view === tab.id
                ? "border-accent text-accent"
                : "border-transparent text-text-muted hover:text-text"
            }`}
          >
            {t(tab.key)}
          </button>
        ))}
      </div>

      {/* Workspace grid */}
      <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
        {/* Left: inventory + equipment */}
        <aside className="space-y-4" aria-label={t("lab.inventory")}>
          {/* Bench contents / add substance */}
          <div className="panel p-4">
            <h2 className="label">{t("lab.inventory")}</h2>

            {selectedVessel ? (
              <div className="mt-2 space-y-3">
                <p className="text-xs text-text-muted">
                  {t("lab.selected")}:{" "}
                  <span className="font-semibold">
                    {EQUIPMENT_BY_ID[selectedVessel.equipmentId]?.name}
                  </span>
                </p>

                {selectedVessel.contents.length > 0 && (
                  <ul className="space-y-2">
                    {selectedVessel.contents.map((c) => {
                      const record = COMPOUND_BY_ID[c.compoundId];
                      return (
                        <li
                          key={c.compoundId}
                          className="rounded-md bg-bg-input border border-border p-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-sm font-semibold">
                              {record?.formula ?? c.compoundId}
                            </span>
                            <span className={`badge ${c.phase === "solid" ? "badge-muted" : "badge-accent"}`}>
                              {c.phase}
                            </span>
                          </div>
                          <label className="mt-2 flex items-center gap-2 text-xs">
                            <span className="text-text-muted">{t("lab.amount")}:</span>
                            <input
                              type="number"
                              className="input !min-h-8 !py-1 w-24 text-xs"
                              min={0}
                              step={c.amount.unit === "mol" ? 0.001 : 0.1}
                              value={c.amount.value}
                              onChange={(e) =>
                                setSubstanceAmount(
                                  selectedVessel.instanceId,
                                  c.compoundId,
                                  Number(e.target.value),
                                )
                              }
                            />
                            <span className="text-text-faint">{c.amount.unit}</span>
                          </label>
                          {c.concentration && (
                            <p className="mt-1 text-[11px] text-text-faint">
                              {t("lab.concentration")}: {c.concentration.value}{" "}
                              {c.concentration.unit}
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}

                {selectedVessel.contents.length === 0 && (
                  <p className="text-sm text-text-faint">{t("lab.emptyHint")}</p>
                )}

                <AddSubstanceForm
                  onAdd={(substance) =>
                    addSubstance(selectedVessel.instanceId, substance)
                  }
                />

                {selectedVessel.contents.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-ghost w-full !min-h-9"
                    onClick={() => clearContents(selectedVessel.instanceId)}
                  >
                    {t("lab.remove")} contents
                  </button>
                )}
              </div>
            ) : (
              <p className="mt-2 text-sm text-text-faint">{t("lab.noSelection")}</p>
            )}
          </div>

          {/* Equipment */}
          <div className="panel p-4">
            <h2 className="label">{t("lab.equipment")}</h2>
            <ul className="mt-2 space-y-1.5">
              {equipment.map((inst) => {
                const eq = EQUIPMENT_BY_ID[inst.equipmentId];
                const isSel = inst.instanceId === selectedInstanceId;
                return (
                  <li
                    key={inst.instanceId}
                    className={`flex items-center gap-2 rounded-md border p-2 text-sm ${
                      isSel ? "border-accent bg-accent/10" : "border-border bg-bg-input"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => selectEquipment(inst.instanceId)}
                      className="flex-1 text-left font-medium hover:text-accent"
                      aria-pressed={isSel}
                    >
                      {eq?.name ?? inst.equipmentId}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeEquipment(inst.instanceId)}
                      className="text-text-faint hover:text-danger text-xs"
                      aria-label={`Remove ${eq?.name ?? inst.equipmentId}`}
                    >
                      ✕
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="mt-3 flex gap-2">
              <select
                className="input flex-1"
                value=""
                onChange={(e) => {
                  if (e.target.value) addEquipment(e.target.value as EquipmentId);
                }}
              >
                <option value="">{t("lab.place")}</option>
                {EQUIPMENT.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </aside>

        {/* Center: active view */}
        <section aria-live="polite" className="min-w-0">
          <div className="panel p-4 min-h-[420px]">
            {view === "laboratory" && (
              <LaboratoryScene equipment={visualEquipment} onSelect={selectEquipment} text={t} />
            )}
            {view === "molecular" && <MolecularView result={result} />}
            {view === "analysis" && <AnalysisView result={result} />}
          </div>

          {/* Guided steps */}
          {mode !== "free" && template && (
            <div className="panel p-4 mt-4">
              <h2 className="label">{t("lab.guide")}</h2>
              <ol className="mt-2 space-y-2 text-sm text-text-muted list-decimal pl-5">
                {template.steps.map((s, i) => (
                  <li key={i}>
                    {(locale === "bn" && s.instructionBn) || s.instruction}
                    {s.expected && (
                      <span className="block text-xs text-text-faint mt-0.5">
                        → {s.expected}
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* Challenge quiz */}
          {mode === "challenge" && template && (
            <div className="panel p-4 mt-4">
              <h2 className="label">{t("lab.quiz")}</h2>
              <ul className="mt-3 space-y-5">
                {template.quiz.map((q, qi) => {
                  const chosen = quizAnswers[String(qi)];
                  const answered = chosen !== undefined;
                  return (
                    <li key={qi}>
                      <p className="text-sm font-medium">
                        {qi + 1}. {(locale === "bn" && q.questionBn) || q.question}
                      </p>
                      <div className="mt-2 grid gap-1.5">
                        {q.options.map((opt, oi) => {
                          const isChosen = chosen === oi;
                          const isCorrect = oi === q.answerIndex;
                          let cls = "border-border bg-bg-input";
                          if (answered && isCorrect) cls = "border-success bg-success/10";
                          else if (answered && isChosen && !isCorrect)
                            cls = "border-danger bg-danger/10";
                          else if (isChosen) cls = "border-accent bg-accent/10";
                          return (
                            <button
                              key={oi}
                              type="button"
                              onClick={() => answerQuiz(qi, oi)}
                              className={`rounded-md border px-3 py-2 text-left text-sm transition-colors ${cls}`}
                            >
                              {(locale === "bn" && q.optionsBn?.[oi]) || opt}
                              {answered && isCorrect && " ✓"}
                            </button>
                          );
                        })}
                      </div>
                      {answered && (
                        <p className="mt-1.5 text-xs text-text-muted">
                          {chosen === q.answerIndex ? "✓ " : "✗ "}
                          {(locale === "bn" && q.explanationBn) || q.explanation}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* Log */}
          <div className="panel p-4 mt-4" aria-label={t("lab.log")}>
            <h2 className="label mb-2">{t("lab.log")}</h2>
            {log.length === 0 ? (
              <p className="text-sm text-text-faint">{t("lab.empty")}</p>
            ) : (
              <ul className="space-y-1 text-xs font-mono max-h-48 overflow-y-auto">
                {log.map((entry, i) => (
                  <li key={i} className="text-text-muted">
                    [{entry.at.slice(11, 19)}] {entry.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      <p className="text-xs text-text-faint border-l-2 border-border pl-3">
        {t("app.virtualBanner")}
      </p>
    </div>
  );
}

/* ---------------- add-substance form (free / guided tweaks) ---------------- */

function AddSubstanceForm({
  onAdd,
}: {
  onAdd: (s: {
    compoundId: string;
    amount: { value: number; unit: "mol" | "g" | "mL" };
    concentration?: { value: number; unit: "M" | "mM" };
    phase: SubstancePhase;
  }) => boolean;
}) {
  const { t } = useI18n();
  const [compoundId, setCompoundId] = useState("");
  const [value, setValue] = useState(0.01);
  const [unit, setUnit] = useState<"mol" | "g" | "mL">("mol");
  const [conc, setConc] = useState<number>(0.1);
  const [msg, setMsg] = useState<string | null>(null);

  const record = compoundId ? COMPOUND_BY_ID[compoundId] : undefined;
  const phase: SubstancePhase =
    unit === "g" ? "solid" : record?.phase === "gas" ? "gas" : "aqueous";

  return (
    <div className="rounded-lg border border-dashed border-border p-3 space-y-2">
      <p className="label !mb-1">{t("lab.addSubstance")}</p>
      <select className="input" value={compoundId} onChange={(e) => setCompoundId(e.target.value)}>
        <option value="">{t("lab.pleaseChoose")}</option>
        {COMPOUNDS.map((c) => (
          <option key={c.id} value={c.id}>
            {c.formula} — {c.name}
          </option>
        ))}
      </select>
      <div className="flex gap-2">
        <input
          type="number"
          className="input flex-1"
          min={0}
          step="any"
          value={value}
          onChange={(e) => setValue(Number(e.target.value))}
          aria-label={t("lab.amount")}
        />
        <select
          className="input w-24"
          value={unit}
          onChange={(e) => setUnit(e.target.value as "mol" | "g" | "mL")}
          aria-label="unit"
        >
          <option value="mol">mol</option>
          <option value="g">g</option>
          <option value="mL">mL</option>
        </select>
      </div>
      {unit !== "g" && (
        <div className="flex gap-2 items-center">
          <span className="text-xs text-text-muted shrink-0">
            {t("lab.concentration")} (M)
          </span>
          <input
            type="number"
            className="input flex-1"
            min={0}
            step="any"
            value={conc}
            onChange={(e) => setConc(Number(e.target.value))}
          />
        </div>
      )}
      <button
        type="button"
        className="btn btn-secondary w-full !min-h-9"
        disabled={!compoundId}
        onClick={() => {
          if (!compoundId) return;
          const ok = onAdd({
            compoundId,
            amount: { value, unit },
            concentration: unit !== "g" && conc > 0 ? { value: conc, unit: "M" } : undefined,
            phase,
          });
          setMsg(ok ? null : t("lab.capacityFull"));
        }}
      >
        + {t("lab.add")}
      </button>
      {msg && <p className="text-xs text-caution">{msg}</p>}
      <p className="text-[11px] text-text-faint">{t("lab.freeHint")}</p>
    </div>
  );
}
