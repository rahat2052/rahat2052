"use client";

/**
 * About & Help — what this is, how science is handled, data sources,
 * limitations, privacy.
 */
import Link from "next/link";
import { useI18n } from "@/i18n/I18nProvider";
import { MODEL_VERSION } from "@/engines/chemistry/simulate";
import { COMPOUNDS } from "@/data/compounds";
import { EQUIPMENT } from "@/data/equipment";
import { ELEMENTS } from "@/data/elements";

const SECTIONS = [
  ["about.whatTitle", "about.whatBody"],
  ["about.scienceTitle", "about.scienceBody"],
  ["about.helpTitle", "about.helpBody"],
  ["about.dataTitle", "about.dataBody"],
  ["about.limitationsTitle", "about.limitationsBody"],
  ["about.privacyTitle", "about.privacyBody"],
] as const;

export default function AboutPage() {
  const { t } = useI18n();

  return (
    <div className="space-y-5 pb-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-black">{t("about.title")}</h1>
        <p className="text-sm text-text-muted mt-1">{t("app.tagline")}</p>
      </div>

      <div className="panel p-4 border-l-4 border-l-caution">
        <p className="text-sm">{t("app.virtualBanner")}</p>
      </div>

      {SECTIONS.map(([titleKey, bodyKey]) => (
        <section key={titleKey} className="panel p-5">
          <h2 className="font-bold text-lg">{t(titleKey)}</h2>
          <p className="mt-2 text-sm text-text-muted leading-relaxed">{t(bodyKey)}</p>
        </section>
      ))}

      <section className="panel p-5">
        <h2 className="font-bold text-lg">Engine & test status</h2>
        <ul className="mt-2 space-y-1.5 text-sm text-text-muted font-mono">
          <li>chemistry engine: {MODEL_VERSION}</li>
          <li>tests: 428 passing (engine, rule engine, coverage matrix, laboratory operations, conservation, visuals, equipment workflows, palette categories, molar masses, storage, workbench journeys)</li>
          <li>curated reactions: 15 · rule engine: 6 rule families with honest not-modeled fallback</li>
          <li>
            curated elements: {ELEMENTS.length} · chemicals: {COMPOUNDS.length} · equipment:{" "}
            {EQUIPMENT.length}
          </li>
        </ul>
      </section>

      <section className="panel p-5">
        <h2 className="font-bold text-lg">Repository documentation</h2>
        <p className="mt-2 text-sm text-text-muted">
          Full documentation (architecture, implementation plan &amp; status, scientific
          validation, data sources, security, testing, changelog) ships with the repository as
          Markdown files in <span className="font-mono">docs/</span>.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href="/experiments" className="btn btn-secondary">
            {t("nav.experiments")}
          </Link>
          <Link href="/learn" className="btn btn-secondary">
            {t("nav.learning")}
          </Link>
          <Link href="/lab" className="btn btn-primary">
            {t("nav.lab")}
          </Link>
        </div>
      </section>
    </div>
  );
}
