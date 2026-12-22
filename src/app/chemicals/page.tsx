"use client";

/**
 * Chemical Explorer — curated compound inventory with safety data,
 * molar masses (computed by the engine), solubility, and sources.
 */
import { useMemo, useState } from "react";
import Link from "next/link";
import { COMPOUNDS, categoryOf, searchCompounds } from "@/data/compounds";
import { molarMassValue } from "@/engines/chemistry/molar-mass";
import { useI18n } from "@/i18n/I18nProvider";
import type { CompoundRecord } from "@/domain/types";

const CATEGORY_BN: Record<string, string> = {
  acid: "অ্যাসিড",
  base: "ভিত্তি",
  salt: "লবণ",
  metal: "ধাতু",
  indicator: "ইঙ্গিতকারী",
  solvent: "দ্রাবক",
  reagent: "বিকারক",
  oxide: "অক্সাইড",
  organic: "অর্গানিক",
  other: "অন্যান্য",
};

const PHASE_BN: Record<string, string> = {
  solid: "ঘন",
  liquid: "তরল",
  gas: "গ্যাস",
  unknown: "অজানা",
};

const HAZARD_BADGE: Record<string, string> = {
  corrosive: "badge-danger",
  toxic: "badge-danger",
  flammable: "badge-caution",
  oxidizer: "badge-caution",
  irritant: "badge-accent",
  "health-hazard": "badge-danger",
  "environmental-hazard": "badge-caution",
  "none-known": "badge-muted",
};

export default function ChemicalsPage() {
  const { t, locale } = useI18n();
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [category, setCategory] = useState<string>("all");

  const categories = useMemo(() => {
    const set = new Set(COMPOUNDS.map(categoryOf));
    return ["all", ...Array.from(set).sort()];
  }, []);
  const catLabel = (c: string) => (locale === "bn" ? CATEGORY_BN[c] ?? c : c);
  const phaseLabel = (ph: string) => (locale === "bn" ? PHASE_BN[ph] ?? ph : ph);

  const results = useMemo(() => {
    const q = query.trim();
    const base = q ? searchCompounds(q) : COMPOUNDS;
    return category === "all" ? base : base.filter((c) => categoryOf(c) === category);
  }, [query, category]);

  const selected: CompoundRecord | undefined =
    results.find((c) => c.id === selectedId) ?? COMPOUNDS.find((c) => c.id === selectedId);

  return (
    <div className="space-y-4 pb-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black">{t("chemicals.title")}</h1>
          <p className="text-sm text-text-muted mt-1">
            {COMPOUNDS.length} curated chemicals with safety data and sources
          </p>
        </div>
        <input
          type="search"
          className="input w-full sm:w-72"
          placeholder={t("chemicals.search")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={t("chemicals.search")}
        />
      </div>

      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t("chemicals.category")}>
        <span className="label mr-1">{t("chemicals.category")}</span>
        {categories.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCategory(c)}
            aria-pressed={category === c}
            className={`px-2.5 py-1 rounded-full text-xs border transition-colors ${
              category === c
                ? "border-accent bg-accent/15 text-accent"
                : "border-border text-text-muted hover:text-text"
            }`}
            data-testid={`chemicals-cat-${c}`}
          >
            {c === "all" ? t("chemicals.allCategories") : catLabel(c)}
          </button>
        ))}
      </div>

      {results.length === 0 && (
        <p className="panel p-6 text-center text-text-muted">{t("chemicals.noResults")}</p>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        {/* List */}
        <ul className="space-y-2.5" aria-label={t("chemicals.title")}>
          {results.map((c) => {
            const isSel = selected?.id === c.id;
            return (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(isSel ? null : c.id)}
                  aria-expanded={isSel}
                  className={`w-full text-left panel p-4 transition-colors ${
                    isSel ? "border-accent bg-accent/5" : "hover:border-border-strong"
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <span className="font-mono text-lg font-bold">{c.formula}</span>
                    <span className="text-sm text-text-muted">
                      {locale === "bn" && c.nameBn ? c.nameBn : c.name}
                    </span>
                    {c.molarMassGmol && (
                      <span className="badge badge-muted font-mono">
                        {c.molarMassGmol} g/mol
                      </span>
                    )}
                    <span className="badge badge-muted capitalize">{phaseLabel(c.phase)}</span>
                    <span className="badge badge-muted">{catLabel(categoryOf(c))}</span>
                    {c.densityGcm3 != null && (
                      <span className="badge badge-muted font-mono">{c.densityGcm3} g/cm³</span>
                    )}
                    {c.acidBase && c.acidBase !== "neutral" && (
                      <span className="badge badge-accent">{c.acidBase}</span>
                    )}
                    <span className="ml-auto flex gap-1">
                      {(c.ghsPictograms ?? [])
                        .filter((g) => g !== "none-known")
                        .slice(0, 4)
                        .map((g) => (
                        <span
                          key={g}
                          className="badge badge-danger"
                          title={g}
                          aria-label={g}
                        >
                          {g.slice(0, 3)}
                        </span>
                      ))}
                    </span>
                  </div>
                  {isSel && (
                    <div className="mt-3 border-t border-border pt-3 space-y-3 text-sm">
                      {/* Computed molar mass via engine (formula parser) */}
                      <div>
                        <span className="label">{t("chemicals.molarMass")}</span>
                        <p className="font-mono mt-0.5">
                          {(() => {
                            try {
                              return `${molarMassValue(c.formula).toFixed(4)} g/mol (computed from formula)`;
                            } catch {
                              return "— (formula not parseable)";
                            }
                          })()}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <span className="label">{t("chemicals.category")}</span>
                          <p className="mt-0.5">{catLabel(categoryOf(c))}</p>
                        </div>
                        <div>
                          <span className="label">{t("chemicals.phase")}</span>
                          <p className="mt-0.5">{phaseLabel(c.phase)}</p>
                        </div>
                        <div>
                          <span className="label">{t("chemicals.density")}</span>
                          <p className="mt-0.5 font-mono">
                            {c.densityGcm3 != null
                              ? `${c.densityGcm3} g/cm³`
                              : t("periodic.unavailable")}
                          </p>
                        </div>
                      </div>

                      <div>
                        <span className="label">{t("chemicals.solubility")}</span>
                        <p className="mt-0.5">
                          {c.solubilityG100g !== null && c.solubilityG100g !== undefined
                            ? `${c.solubilityG100g} g / 100 g water (≈25 °C)`
                            : t("periodic.unavailable")}
                        </p>
                      </div>

                      <div>
                        <span className="label">{t("chemicals.hazards")}</span>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {c.safety.hazardClasses.map((h) => (
                            <span key={h} className={`badge ${HAZARD_BADGE[h] ?? "badge-muted"}`}>
                              {h}
                            </span>
                          ))}
                        </div>
                        <ul className="mt-1.5 space-y-0.5 text-xs text-text-muted list-disc pl-4">
                          {c.safety.hazardStatements.map((h, i) => (
                            <li key={i}>{h}</li>
                          ))}
                        </ul>
                        {c.safety.incompatibilities.length > 0 && (
                          <p className="mt-1.5 text-xs text-caution">
                            Incompatible with: {c.safety.incompatibilities.join(", ")}
                          </p>
                        )}
                        {c.safety.virtualOnly && (
                          <p className="mt-1.5 text-xs text-text-faint">
                            Virtual-only: this app never gives real synthesis instructions.
                          </p>
                        )}
                      </div>

                      <div>
                        <span className="label">{t("chemicals.usedIn")}</span>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {c.usedInExperiments.length > 0 ? (
                            c.usedInExperiments.map((eid) => (
                              <Link
                                key={eid}
                                href={`/experiments/${eid}`}
                                className="badge badge-accent hover:underline"
                              >
                                {eid}
                              </Link>
                            ))
                          ) : (
                            <span className="text-xs text-text-faint">—</span>
                          )}
                        </div>
                      </div>

                      <div>
                        <span className="label">{t("analysis.sources")}</span>
                        <p className="mt-0.5 text-xs text-text-faint font-mono">
                          {c.sources.join(" · ")} · data: {c.dataStatus}
                        </p>
                      </div>

                      {c.ka !== undefined && (
                        <p className="text-xs font-mono text-text-muted">Ka = {c.ka}</p>
                      )}
                      {c.kb !== undefined && (
                        <p className="text-xs font-mono text-text-muted">Kb = {c.kb}</p>
                      )}
                    </div>
                  )}
                </button>
              </li>
            );
          })}
        </ul>

        {/* Safety reminder */}
        <aside className="space-y-4">
          <div className="panel p-4 border-l-4 border-l-caution">
            <h2 className="label">{t("home.safetyTitle")}</h2>
            <p className="text-sm text-text-muted mt-1">{t("home.safetyBody")}</p>
          </div>
          <div className="panel p-4">
            <h2 className="label">{t("about.dataTitle")}</h2>
            <p className="text-sm text-text-muted mt-1">{t("about.dataBody")}</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
