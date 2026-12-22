"use client";

import Link from "next/link";
import { useI18n } from "@/i18n/I18nProvider";
import { EXPERIMENTS } from "@/data/experiments";
import { COMPOUNDS } from "@/data/compounds";

const STEPS = [
  { n: 1, titleKey: "home.step1", bodyKey: "home.step1Body" },
  { n: 2, titleKey: "home.step2", bodyKey: "home.step2Body" },
  { n: 3, titleKey: "home.step3", bodyKey: "home.step3Body" },
  { n: 4, titleKey: "home.step4", bodyKey: "home.step4Body" },
] as const;

function WorkbenchPreview() {
  const { locale } = useI18n();
  const L = (en: string, bn: string) => (locale === "bn" ? bn : en);

  return (
    <div className="home-workbench-preview" aria-hidden="true">
      <div className="home-preview-head">
        <span className="home-preview-status">
          <span className="home-preview-status-dot" />
          {L("WORKBENCH PREVIEW", "ওয়ার্কবেঞ্চের নমুনা")}
        </span>
        <span className="home-preview-mode">{L("2D · LIVE ENGINE", "2D · লাইভ ইঞ্জিন")}</span>
      </div>

      <div className="home-preview-stage">
        <span className="home-preview-stage-label">{L("OPEN BENCH", "ওপেন বেঞ্চ")}</span>
        <div className="home-preview-bench-lip" />

        <div className="home-preview-vessel home-preview-vessel-input">
          <span className="home-preview-vessel-tag">01 · {L("ADD", "যোগ")}</span>
          <svg viewBox="0 0 100 110" fill="none" aria-hidden="true">
            <path d="M25 16h50M31 16v73a7 7 0 0 0 7 7h24a7 7 0 0 0 7-7V16" stroke="currentColor" strokeWidth="2.4" />
            <path d="M32 72h36v17a5 5 0 0 1-5 5H37a5 5 0 0 1-5-5V72Z" fill="rgba(98,183,208,.22)" />
            <path d="M32 72h36M70 20l5 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity=".7" />
            <path d="M42 48h10M42 58h10" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" opacity=".45" />
          </svg>
        </div>

        <div className="home-preview-transfer">
          <span className="home-preview-transfer-icon">→</span>
          <span>{L("POUR", "ঢালুন")}</span>
        </div>

        <div className="home-preview-vessel home-preview-vessel-mix">
          <span className="home-preview-vessel-tag">02 · {L("MIX", "মেশান")}</span>
          <svg viewBox="0 0 100 110" fill="none" aria-hidden="true">
            <defs>
              <linearGradient id="home-preview-liquid" x1="30" y1="60" x2="70" y2="94" gradientUnits="userSpaceOnUse">
                <stop stopColor="#42d8d7" stopOpacity=".54" />
                <stop offset="1" stopColor="#3b82f6" stopOpacity=".22" />
              </linearGradient>
            </defs>
            <path d="M25 16h50M31 16v73a7 7 0 0 0 7 7h24a7 7 0 0 0 7-7V16" stroke="currentColor" strokeWidth="2.4" />
            <path d="M32 61h36v28a5 5 0 0 1-5 5H37a5 5 0 0 1-5-5V61Z" fill="url(#home-preview-liquid)" />
            <path d="M32 61h36M70 20l5 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity=".8" />
            <circle cx="44" cy="55" r="2.2" fill="#b6ffff" className="home-preview-bubble home-preview-bubble-one" />
            <circle cx="56" cy="48" r="1.7" fill="#b6ffff" className="home-preview-bubble home-preview-bubble-two" />
          </svg>
        </div>
        <div className="home-preview-orbit home-preview-orbit-one" />
        <div className="home-preview-orbit home-preview-orbit-two" />
      </div>

      <div className="home-preview-footer">
        <div>
          <span className="home-preview-footer-title">{L("Actual contents → computed results", "প্রকৃত উপাদান → গণনাকৃত ফলাফল")}</span>
          <span className="home-preview-footer-note">{L("No preset outcome. You make the mixture.", "আগে থেকে নির্ধারিত ফল নয়—মিশ্রণটি আপনিই তৈরি করেন।")}</span>
        </div>
        <div className="home-preview-steps">
          <span><b>01</b> {L("ADD", "যোগ")}</span>
          <span><b>02</b> {L("POUR", "ঢালুন")}</span>
          <span><b>03</b> {L("ANALYZE", "বিশ্লেষণ")}</span>
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  const { t, locale } = useI18n();

  return (
    <div className="space-y-10 pb-6">
      {/* Hero */}
      <section className="relative grid items-center gap-8 overflow-hidden rounded-2xl border border-border bg-gradient-to-br from-bg-panel via-bg-elevated to-bg-panel p-6 sm:p-8 lg:grid-cols-[1.05fr_0.95fr] lg:p-10">
        <div
          aria-hidden
          className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-accent/10 blur-3xl"
        />
        <div className="relative z-10 max-w-2xl">
          <span className="badge badge-accent">
            {locale === "bn" ? "রসায়ন · প্রাথমিক সংস্করণ" : "Chemistry · MVP live"}
          </span>
          <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl lg:text-[3.35rem] lg:leading-[1.03]">
            {t("home.heroTitle")}
          </h1>
          <p className="mt-4 text-base leading-relaxed text-text-muted sm:text-lg">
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
          <div className="home-hero-stats" aria-label={locale === "bn" ? "ল্যাবের পরিসংখ্যান" : "Lab overview"}>
            <span><b>{COMPOUNDS.length}</b> {locale === "bn" ? "রাসায়নিক" : "curated chemicals"}</span>
            <span><b>{EXPERIMENTS.length}</b> {locale === "bn" ? "গাইডেড সেটআপ" : "guided setups"}</span>
            <span><b>1</b> {locale === "bn" ? "স্বচ্ছ ইঞ্জিন" : "transparent engine"}</span>
          </div>
        </div>
        <div className="relative z-10">
          <WorkbenchPreview />
        </div>
      </section>

      {/* How it works */}
      <section aria-labelledby="how-title">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="section-eyebrow">{locale === "bn" ? "শুরু করার সহজ ধাপ" : "A SIMPLE WORKFLOW"}</p>
            <h2 id="how-title" className="mt-1 text-xl font-bold">
              {t("home.howTitle")}
            </h2>
          </div>
          <Link href="/lab" className="text-sm font-semibold text-accent hover:underline">
            {t("home.ctaLab")} <span aria-hidden="true">→</span>
          </Link>
        </div>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s) => (
            <li key={s.n} className="panel home-step-card p-4">
              <span
                aria-hidden
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-accent/15 text-accent font-bold text-sm"
              >
                {String(s.n).padStart(2, "0")}
              </span>
              <h3 className="mt-3 font-semibold text-sm">{t(s.titleKey)}</h3>
              <p className="mt-1.5 text-sm text-text-muted leading-relaxed">{t(s.bodyKey)}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Disciplines */}
      <section aria-labelledby="disc-title">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="section-eyebrow">{locale === "bn" ? "এখন কী আছে" : "WHAT'S AVAILABLE"}</p>
            <h2 id="disc-title" className="mt-1 text-xl font-bold">
              {t("home.disciplinesTitle")}
            </h2>
          </div>
          <Link href="/experiments" className="text-sm font-semibold text-accent hover:underline">
            {t("home.ctaExperiments")} <span aria-hidden="true">→</span>
          </Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <article className="panel home-discipline-card p-5 border-l-4 border-l-success">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold">{locale === "bn" ? "রসায়ন" : "Chemistry"}</h3>
              <span className="badge badge-success">{t("home.chemistryStatus")}</span>
            </div>
            <p className="mt-2 text-sm text-text-muted">
              {locale === "bn"
                ? `যাচাইকৃত রসায়ন, ${COMPOUNDS.length} রাসায়নিক, পর্যায় সারণি ও ${EXPERIMENTS.length} গাইডেড সেটআপ।`
                : `${COMPOUNDS.length} chemicals, the periodic table, and ${EXPERIMENTS.length} guided setups backed by the chemistry engine.`}
            </p>
            <ul className="mt-3 space-y-1.5 text-sm">
              {EXPERIMENTS.map((e) => (
                <li key={e.id}>
                  <Link href={`/experiments/${e.id}`} className="text-accent hover:underline">
                    {(locale === "bn" && e.titleBn) || e.title}
                  </Link>
                </li>
              ))}
            </ul>
          </article>
          <article className="panel home-discipline-card p-5 opacity-75">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold">{locale === "bn" ? "পদার্থবিজ্ঞান" : "Physics"}</h3>
              <span className="badge badge-muted">{t("home.physicsStatus")}</span>
            </div>
            <p className="mt-2 text-sm text-text-muted">
              {locale === "bn"
                ? "গতিবিদ্যা, বলবিদ্যা, তরঙ্গ, আলোকবিজ্ঞান, বিদ্যুৎ, তাপগতিবিদ্যা ও তরলবিজ্ঞানের জন্য জায়গা রাখা হয়েছে। চালানো যায় এমন ইঞ্জিন এখনো নেই—কিছুই কল্পনা করে দেখানো হয় না।"
                : "Extension points reserved for kinematics, mechanics, waves, optics, electricity, thermodynamics, and fluids. No runnable engine yet — nothing is faked."}
            </p>
          </article>
          <article className="panel home-discipline-card p-5 opacity-75">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold">{locale === "bn" ? "জীববিজ্ঞান" : "Biology"}</h3>
              <span className="badge badge-muted">{t("home.biologyStatus")}</span>
            </div>
            <p className="mt-2 text-sm text-text-muted">
              {locale === "bn"
                ? "কোষ, জিনতত্ত্ব, ডিএনএ, শারীরস্থান ও পরিবেশবিদ্যার বিষয় অন্তর্ভুক্ত করার পরিকল্পনা আছে। এগুলো শিক্ষামূলক দৃশ্যায়ন হবে, নির্ধারক সিমুলেশন নয়।"
                : "Extension points reserved for cells, genetics, DNA, anatomy, and ecology. Planned as educational visualizations — not deterministic simulations."}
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
          <span className="badge badge-caution">{locale === "bn" ? "নিরাপত্তা" : "Safety"}</span>
          {t("home.safetyTitle")}
        </h2>
        <p className="mt-2 text-sm text-text-muted leading-relaxed">{t("home.safetyBody")}</p>
      </section>
    </div>
  );
}
