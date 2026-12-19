"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useI18n } from "@/i18n/I18nProvider";
import { EXPERIMENT_BY_ID } from "@/data/experiments";
import { COMPOUND_BY_ID } from "@/data/compounds";
import { EQUIPMENT_BY_ID } from "@/data/equipment";
import { useLabStore } from "@/state/lab-store";

export function ExperimentDetail({ id }: { id: string }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const startFromTemplate = useLabStore((s) => s.startFromTemplate);
  const exp = EXPERIMENT_BY_ID[id];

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
        <ol className="mt-2 space-y-3 text-sm">
          {exp.quiz.map((q, i) => (
            <li key={i}>
              <p className="font-medium">
                {i + 1}. {(bn && q.questionBn) || q.question}
              </p>
              <ul className="mt-1 space-y-0.5 text-text-muted pl-5 list-disc">
                {q.options.map((o, oi) => (
                  <li key={oi}>{(bn && q.optionsBn?.[oi]) || o}</li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-xs text-text-faint">
          Answers are revealed in the lab&rsquo;s Challenge mode after you choose.
        </p>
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
          router.push("/lab");
        }}
      >
        {t("lab.start")}
      </button>
    </div>
  );
}
