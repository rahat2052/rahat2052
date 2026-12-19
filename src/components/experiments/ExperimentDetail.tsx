"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useI18n } from "@/i18n/I18nProvider";
import { EXPERIMENT_BY_ID } from "@/data/experiments";
import { COMPOUND_BY_ID } from "@/data/compounds";
import { EQUIPMENT_BY_ID } from "@/data/equipment";
import { useLabStore } from "@/state/lab-store";
import { useWorkspace } from "@/state/workspace-store";
import type { LabContent, LabItem } from "@/domain/types";

export function ExperimentDetail({ id }: { id: string }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const startFromTemplate = useLabStore((s) => s.startFromTemplate);
  const quizAnswers = useLabStore((s) => s.quizAnswers);
  const answerQuiz = useLabStore((s) => s.answerQuiz);
  const exp = EXPERIMENT_BY_ID[id];

  /**
   * Tutorial start → seed the OPEN-ENDED workbench with the template's
   * equipment and validated starter contents. The template guides, the
   * workbench computes: outcomes still come from actual container contents.
   */
  const seedWorkspace = () => {
    if (!exp?.defaultInput || exp.defaultInput.length === 0) return;
    const substances = exp.defaultInput;
    const totalMl = exp.defaultTotalVolumeMl ?? 0;
    const aqueousCount = Math.max(1, substances.filter((s) => s.phase !== "solid").length);
    const contents: LabContent[] = substances.map((s) => {
      const conc = s.concentration?.unit === "M" ? s.concentration.value : undefined;
      const moles = s.amount.unit === "mol" ? s.amount.value : 0;
      return {
        compoundId: s.compoundId,
        amount: { value: s.amount.value, unit: s.amount.unit },
        concentration: s.concentration,
        phase: s.phase,
        volumeMl:
          s.phase === "solid"
            ? 0
            : conc && moles > 0
              ? (moles / conc) * 1000
              : totalMl / aqueousCount,
      };
    });
    const items: LabItem[] = exp.requiredEquipment.map((equipmentId, i) => ({
      instanceId: `tut-${exp.id}-${i}`,
      equipmentId: equipmentId as LabItem["equipmentId"],
      x: 14 + (i % 4) * 22,
      y: 34 + Math.floor(i / 4) * 34,
      contents: i === 0 ? contents : [],
      temperatureC: 25,
      label: EQUIPMENT_BY_ID[equipmentId]?.name ?? equipmentId,
    }));
    useWorkspace.getState().loadWorkspace({ version: 1, items });
    useWorkspace.getState().select(items[0]?.instanceId ?? null);
  };

  if (!exp) {
    return (
      <div className="panel p-6 text-center space-y-3">
        <p className="text-text-muted">Experiment “{id}” not found.</p>
        <Link href="/experiments" className="btn btn-secondary">
          {t("nav.experiments")}
        </Link>
      </div>
    );
  }

  const bn = locale === "bn";

  return (
    <div className="space-y-5 pb-6 max-w-3xl">
      <Link href="/experiments" className="text-sm text-accent hover:underline">
        ← {t("nav.experiments")}
      </Link>

      <header className="space-y-2">
        <h1 className="text-2xl font-black">{(bn && exp.titleBn) || exp.title}</h1>
        <div className="flex flex-wrap gap-2">
          <span className="badge badge-accent">{exp.difficulty}</span>
          <span className="badge badge-muted">{exp.discipline}</span>
          <span className="badge badge-success">validated</span>
        </div>
      </header>

      <section className="panel p-4">
        <h2 className="label">Learning objective</h2>
        <p className="text-sm text-text-muted mt-1">
          {(bn && exp.learningObjectiveBn) || exp.learningObjective}
        </p>
      </section>

      <section className="panel p-4">
        <h2 className="label">Chemicals & equipment</h2>
        <div className="mt-2 grid gap-4 sm:grid-cols-2">
          <ul className="space-y-1.5 text-sm">
            {exp.requiredChemicals.map((c) => {
              const rec = COMPOUND_BY_ID[c];
              const amt = exp.defaultAmounts[c];
              return (
                <li key={c} className="flex justify-between gap-2">
                  <span className="font-mono">{rec?.formula ?? c}</span>
                  <span className="text-text-muted">
                    {amt ? `${amt.value} ${amt.unit}` : "—"}
                    {rec?.molarMassGmol ? ` · ${rec.molarMassGmol} g/mol` : ""}
                  </span>
                </li>
              );
            })}
          </ul>
          <ul className="space-y-1.5 text-sm text-text-muted">
            {exp.requiredEquipment.map((e) => (
              <li key={e}>• {EQUIPMENT_BY_ID[e]?.name ?? e}</li>
            ))}
          </ul>
        </div>
        <p className="mt-3 text-xs text-text-faint">
          Supported conditions: {exp.supportedConditions.join(" · ")}
        </p>
      </section>

      <section className="panel p-4">
        <h2 className="label">{t("lab.guide")}</h2>
        <ol className="mt-2 space-y-2 text-sm text-text-muted list-decimal pl-5">
          {exp.steps.map((s, i) => (
            <li key={i}>
              {(bn && s.instructionBn) || s.instruction}
              {s.expected && (
                <span className="block text-xs text-text-faint mt-0.5">→ {s.expected}</span>
              )}
            </li>
          ))}
        </ol>
      </section>

      <section className="panel p-4">
        <h2 className="label">Expected observations</h2>
        <ul className="mt-2 space-y-1.5 text-sm text-text-muted list-disc pl-5">
          {exp.expectedObservations.map((o, i) => (
            <li key={i}>{(bn && exp.expectedObservationsBn?.[i]) || o}</li>
          ))}
        </ul>
      </section>

      <section className="panel p-4">
        <h2 className="label">Explanation</h2>
        <p className="text-sm text-text-muted mt-1">
          {(bn && exp.explanationBn) || exp.explanation}
        </p>
      </section>

      <section className="panel p-4 border-l-4 border-l-caution">
        <h2 className="label">Safety (virtual)</h2>
        <p className="text-sm text-text-muted mt-1">
          {(bn && exp.safetyNoteBn) || exp.safetyNote}
        </p>
        <ul className="mt-2 space-y-1 text-xs text-text-faint list-disc pl-5">
          {exp.modelLimitations.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      </section>

      <section className="panel p-4">
        <h2 className="label">{t("lab.quiz")} ({exp.quiz.length})</h2>
        <ol className="mt-2 space-y-4 text-sm">
          {exp.quiz.map((q, i) => {
            const chosen = quizAnswers[i];
            const answered = chosen !== undefined;
            return (
              <li key={i}>
                <p className="font-medium">
                  {i + 1}. {(bn && q.questionBn) || q.question}
                </p>
                <ul className="mt-1.5 space-y-1 pl-5 list-none">
                  {q.options.map((o, oi) => {
                    const isChosen = chosen === oi;
                    const isCorrect = answered && oi === q.answerIndex;
                    return (
                      <li key={oi}>
                        <button
                          type="button"
                          disabled={answered}
                          onClick={() => answerQuiz(i, oi)}
                          className={`w-full text-left rounded-md border px-2.5 py-1.5 transition-colors ${
                            isCorrect
                              ? "border-emerald-500/70 bg-emerald-500/10 text-emerald-200"
                              : isChosen
                                ? "border-rose-500/70 bg-rose-500/10 text-rose-200"
                                : "border-border bg-bg/60 text-text-muted hover:border-accent/60"
                          } disabled:cursor-default`}
                          data-testid={`quiz-${i}-option-${oi}`}
                        >
                          {(bn && q.optionsBn?.[oi]) || o}
                          {isCorrect ? " ✓" : isChosen ? " ✗" : ""}
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {answered && (
                  <p
                    className="mt-1.5 text-xs text-text-muted bg-bg/60 border border-border rounded-md px-2.5 py-1.5"
                    data-testid={`quiz-${i}-feedback`}
                  >
                    {chosen === q.answerIndex
                      ? bn
                        ? "সঠিক! "
                        : "Correct! "
                      : bn
                        ? "সঠিক নয়। "
                        : "Not quite. "}
                    {(bn && q.explanationBn) || q.explanation}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      </section>

      <section className="panel p-4">
        <h2 className="label">{t("analysis.sources")}</h2>
        <ul className="mt-2 space-y-1 text-xs text-text-faint font-mono">
          {exp.sources.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ul>
      </section>

      <button
        type="button"
        className="btn btn-primary w-full"
        onClick={() => {
          startFromTemplate(exp.id, "guided");
          seedWorkspace();
          router.push("/lab");
        }}
      >
        {t("lab.start")}
      </button>
    </div>
  );
}
