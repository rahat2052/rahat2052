"use client";

import Link from "next/link";
import { useI18n } from "@/i18n/I18nProvider";
import { EXPERIMENTS } from "@/data/experiments";
import { COMPOUNDS } from "@/data/compounds";
import { EQUIPMENT } from "@/data/equipment";
import { REACTIONS } from "@/data/reactions";

const STEPS = [
  { n: 1, titleKey: "home.step1", bodyKey: "home.step1Body" },
  { n: 2, titleKey: "home.step2", bodyKey: "home.step2Body" },
  { n: 3, titleKey: "home.step3", bodyKey: "home.step3Body" },
  { n: 4, titleKey: "home.step4", bodyKey: "home.step4Body" },
] as const;

export default function HomePage() {
  const { t, locale } = useI18n();
  const isBn = locale === "bn";

  return (
    <div className="space-y-10 pb-6">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-2xl border border-border bg-gradient-to-br from-bg-panel via-bg-elevated to-bg-panel p-6 sm:p-10">
        <div
          aria-hidden
          className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-accent/10 blur-3xl"
        />
        <div className="relative max-w-2xl">
          <span className="badge badge-accent">Chemistry · MVP live</span>
          <h1 className="mt-3 text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight">
            {t("home.heroTitle")}
          </h1>
          <p className="mt-4 text-text-muted text-base sm:text-lg leading-relaxed">
            {t("home.heroBody")}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/lab" className="btn btn-primary">
              {t("home.ctaLab")}
            </Link>
            <Link href="/experiments" className="btn btn-secondary">
              {t("home.ctaExperiments")}
            </Link>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section aria-labelledby="how-title">
        <h2 id="how-title" className="text-xl font-bold mb-4">
          {t("home.howTitle")}
        </h2>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s) => (
            <li key={s.n} className="panel p-4">
              <span
                aria-hidden
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-accent/15 text-accent font-bold text-sm"
              >
                {s.n}
              </span>
              <h3 className="mt-3 font-semibold text-sm">{t(s.titleKey)}</h3>
              <p className="mt-1.5 text-sm text-text-muted leading-relaxed">{t(s.bodyKey)}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Disciplines */}
      <section aria-labelledby="disc-title">
        <h2 id="disc-title" className="text-xl font-bold mb-4">
          {t("home.disciplinesTitle")}
        </h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <article className="panel p-5 border-l-4 border-l-success">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold">Chemistry</h3>
              <span className="badge badge-success">{t("home.chemistryStatus")}</span>
            </div>
            <p className="mt-2 text-sm text-text-muted">
              {isBn
                ? `${EXPERIMENTS.length} টিউটোরিয়াল পরীক্ষণ, ${REACTIONS.length} যাচাইকৃত প্রতিক্রিয়া, ১১৮ মৌলের পর্যায় সারণি, ${COMPOUNDS.length} রসায়নিক, ${EQUIPMENT.length} ল্যাব সরঞ্জাম, ৭ বৈজ্ঞানিক ক্যালকুলেটর।`
                : `${EXPERIMENTS.length} tutorial experiments, ${REACTIONS.length} validated reactions, periodic table with 118 elements, ${COMPOUNDS.length} chemicals in the explorer, ${EQUIPMENT.length} lab pieces, 7 scientific calculators.`}
            </p>
            <ul className="mt-3 space-y-1.5 text-sm">
              {EXPERIMENTS.map((e) => (
                <li key={e.id}>
                  <Link href={`/experiments/${e.id}`} className="text-accent hover:underline">
                    {e.title}
                  </Link>
                </li>
              ))}
            </ul>
          </article>
          <article className="panel p-5 opacity-70">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold">Physics</h3>
              <span className="badge badge-muted">{t("home.physicsStatus")}</span>
            </div>
            <p className="mt-2 text-sm text-text-muted">
              Extension points reserved for kinematics, mechanics, waves, optics, electricity,
              thermodynamics, and fluids. No runnable engine yet — nothing is faked.
            </p>
          </article>
          <article className="panel p-5 opacity-70">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold">Biology</h3>
              <span className="badge badge-muted">{t("home.biologyStatus")}</span>
            </div>
            <p className="mt-2 text-sm text-text-muted">
              Extension points reserved for cells, genetics, DNA, anatomy, and ecology. Planned as
              educational visualizations — not deterministic simulations.
            </p>
          </article>
        </div>
      </section>

      {/* Safety */}
      <section
        aria-labelledby="safety-title"
        className="panel p-5 border-l-4 border-l-caution"
      >
        <h2 id="safety-title" className="font-bold flex items-center gap-2">
          <span className="badge badge-caution">Safety</span>
          {t("home.safetyTitle")}
        </h2>
        <p className="mt-2 text-sm text-text-muted leading-relaxed">{t("home.safetyBody")}</p>
      </section>
    </div>
  );
}
