"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useI18n } from "@/i18n/I18nProvider";
import { EXPERIMENTS } from "@/data/experiments";
import { useLabStore } from "@/state/lab-store";
import { requestLabGuideOnEntry, requestLabPanelOnEntry, seedWorkspaceFromTemplate } from "@/state/tutorial-seed";

const DIFFICULTY_BADGE: Record<string, string> = {
  beginner: "badge-success",
  intermediate: "badge-accent",
  advanced: "badge-caution",
};

export default function ExperimentsPage() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const startFromTemplate = useLabStore((s) => s.startFromTemplate);

  return (
    <div className="space-y-5 pb-6">
      <div>
        <h1 className="text-2xl font-black">{t("nav.experiments")}</h1>
        <p className="text-sm text-text-muted mt-1">
          {locale === "bn"
            ? "ছয়টি মডেল করা বিক্রিয়া পরিবারের জন্য সাতটি গাইডেড বীজ — প্রতিটি পরীক্ষার বিস্তারিত পাতায় অবস্থা ও সীমাবদ্ধতা দেখুন।"
            : "Seven guided seeds cover six modeled reaction families; each detail page states the seed status and model limits."}
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {EXPERIMENTS.map((exp) => (
          <article key={exp.id} className="panel p-5 flex flex-col gap-3">
            <div className="flex items-start justify-between gap-2">
              <h2 className="font-bold text-lg leading-snug">
                {(locale === "bn" && exp.titleBn) || exp.title}
              </h2>
              <span className={`badge shrink-0 ${DIFFICULTY_BADGE[exp.difficulty] ?? "badge-muted"}`}>
                {exp.difficulty}
              </span>
            </div>

            <p className="text-sm text-text-muted leading-relaxed">
              {(locale === "bn" && exp.learningObjectiveBn) || exp.learningObjective}
            </p>

            <div className="flex flex-wrap gap-1.5">
              {exp.requiredChemicals.map((c) => (
                <span key={c} className="badge badge-muted font-mono">
                  {c}
                </span>
              ))}
            </div>

            <p className="text-xs text-text-faint">
              {exp.steps.length} steps · {exp.quiz.length} quiz questions ·{" "}
              {exp.expectedObservations.length} expected observations
            </p>

            <div className="mt-auto flex gap-2 pt-1">
              <Link href={`/experiments/${exp.id}`} className="btn btn-secondary flex-1">
                Details
              </Link>
              <button
                type="button"
                className="btn btn-primary flex-1"
                onClick={() => {
                  startFromTemplate(exp.id, "guided");
                  seedWorkspaceFromTemplate(exp);
                  requestLabGuideOnEntry(exp.id);
                  requestLabPanelOnEntry("analysis");
                  router.push("/lab");
                }}
              >
                {t("lab.start")}
              </button>
            </div>
          </article>
        ))}
      </div>

      {/* Honest stubs */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="panel p-5 border-dashed">
          <div className="flex items-center justify-between">
            <h2 className="font-bold">Physics</h2>
            <span className="badge badge-muted">{t("nav.comingLater")}</span>
          </div>
          <p className="mt-2 text-sm text-text-muted">{t("lab.notSupported")}</p>
        </div>
        <div className="panel p-5 border-dashed">
          <div className="flex items-center justify-between">
            <h2 className="font-bold">Biology</h2>
            <span className="badge badge-muted">{t("nav.comingLater")}</span>
          </div>
          <p className="mt-2 text-sm text-text-muted">{t("lab.notSupported")}</p>
        </div>
      </div>
    </div>
  );
}
