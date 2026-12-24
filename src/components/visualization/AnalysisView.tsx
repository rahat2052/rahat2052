"use client";

/**
 * Analysis view — equations, quantities, pH, observations, warnings,
 * assumptions, sources. Reads only from SimulationResult; contains no
 * chemistry logic of its own.
 */
import type { GraphSeries, SimulationResult } from "@/domain/types";
import { useI18n, useL } from "@/i18n/I18nProvider";
import {
  engineLabelBn,
  limitationBn,
  methodBn,
  reactionTypeBn,
  validationStatusBn,
} from "@/i18n/engine-text";
import { reactionWhy } from "./why";
import { particleRows } from "./particles";

function fmt(v: number): string {
  if (v === 0) return "0";
  const abs = Math.abs(v);
  if (abs < 1e-4 || abs >= 1e6) return v.toExponential(3);
  return String(Math.round(v * 1e6) / 1e6);
}

/** Reactions that followed the headline one in the same mixture. */
export function FurtherReactions({ results }: { results: SimulationResult[] }) {
  const L = useL();
  return (
    <section className="panel p-4" aria-labelledby="further-h" data-testid="further-reactions">
      <h3 id="further-h" className="label mb-2">
        {L("Then, in the same mixture", "এরপর একই মিশ্রণে")}
      </h3>
      <ul className="space-y-3 text-sm">
        {results.map((r, i) => (
          <li key={i}>
            <p className="font-mono font-semibold text-accent break-words">{r.balancedEquation}</p>
            <p className="mt-0.5 font-mono text-xs text-text-muted">
              {r.products.map((p) => `${p.formula}: ${fmt(p.moles)} mol`).join(" · ")}
            </p>
            <ul className="mt-1 space-y-0.5 text-text-muted">
              {r.observations.map((o, j) => (
                <li key={j}>{describeObservation(o, L)}</li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function AnalysisView({ result }: { result: SimulationResult | null }) {
  const { t } = useI18n();
  const L = useL();

  if (!result) {
    return (
      <div className="panel p-6 text-center text-text-muted">{t("lab.noResult")}</div>
    );
  }

  const notModeled = result.validationStatus === "not-modeled";
  const why = reactionWhy(result);
  const particles = particleRows(result);

  return (
    <div className="space-y-4" aria-live="polite">
      {/* Validation banner */}
      <div
        className={`panel p-4 border-l-4 ${
          notModeled
            ? "border-l-caution"
            : result.validationStatus === "validated"
              ? "border-l-success"
              : "border-l-accent"
        }`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="label !mb-0">{t("analysis.validation")}:</span>
          <span
            className={`badge ${
              notModeled ? "badge-caution" : result.validationStatus === "validated" ? "badge-success" : "badge-accent"
            }`}
          >
            {notModeled
              ? t("analysis.notModeled")
              : L(result.validationStatus, validationStatusBn(result.validationStatus))}
          </span>
          <span className="text-xs text-text-faint font-mono">
            {result.modelProvenance.engine} · {result.modelProvenance.modelVersion}
          </span>
        </div>
        {notModeled && (
          <p className="mt-2 text-sm text-text-muted">
            {L(
              "This combination is outside the curated reaction set. The engine does not guess outcomes — see warnings below.",
              "এই সমন্বয়টি সুনির্ধারিত বিক্রিয়া তালিকার বাইরে। ইঞ্জিন ফলাফল অনুমান করে না — নিচের সতর্কতা দেখুন।",
            )}
          </p>
        )}
      </div>

      {/* Balanced equation */}
      {result.balancedEquation && (
        <section className="panel p-4" aria-labelledby="balanced-h">
          <h3 id="balanced-h" className="label">
            {t("analysis.balanced")}
          </h3>
          <p className="text-lg sm:text-xl font-mono font-bold text-accent break-words">
            {result.balancedEquation}
          </p>
          {result.reactionType && (
            <p className="mt-2 text-sm text-text-muted">
              <span className="label inline !mb-0">{t("analysis.reactionType")}:</span>{" "}
              <span className="font-medium">
                {L(result.reactionType, reactionTypeBn(result.reactionType))}
              </span>
            </p>
          )}
        </section>
      )}

      {result.followedBy && result.followedBy.length > 0 && (
        <FurtherReactions results={result.followedBy} />
      )}

      {/* Why this happened — bilingual reading of the engine's own match (Phase-5) */}
      {why && (
        <section className="panel p-4" aria-labelledby="why-h" data-testid="analysis-why">
          <h3 id="why-h" className="label">
            {L("Why this happened", "কেন এই বিক্রিয়া হলো")}
          </h3>
          <p className="mt-1 text-sm text-text-muted">{L(why.en, why.bn)}</p>
          <p className="mt-2 text-xs text-text-faint">{L(why.sourceEn, why.sourceBn)}</p>
        </section>
      )}

      {/* Key results grid */}
      <div className="grid gap-4 sm:grid-cols-2">
        {result.ph && (
          <section className="panel p-4" aria-labelledby="ph-h">
            <h3 id="ph-h" className="label">
              {t("analysis.ph")}
            </h3>
            <p className="text-3xl font-black font-mono">{result.ph.value.toFixed(2)}</p>
            <p className="mt-1 text-xs text-text-muted">
              {L(result.ph.method, methodBn(result.ph.method))}
            </p>
          </section>
        )}
        {result.temperatureC && (
          <section className="panel p-4" aria-labelledby="temp-h">
            <h3 id="temp-h" className="label">
              {t("analysis.temperature")}
            </h3>
            <p className="text-3xl font-black font-mono">{result.temperatureC.value.toFixed(1)} °C</p>
            <p className="mt-1 text-xs text-text-muted">
              {L(result.temperatureC.method, methodBn(result.temperatureC.method))}
            </p>
          </section>
        )}
        {result.limitingReagent && (
          <section className="panel p-4" aria-labelledby="lr-h">
            <h3 id="lr-h" className="label">
              {t("analysis.limiting")}
            </h3>
            <p className="text-2xl font-black font-mono">{result.limitingReagent.formula}</p>
            <p className="mt-1 text-xs text-text-muted font-mono">
              n = {fmt(result.limitingReagent.moles)} mol
            </p>
          </section>
        )}
      </div>

      {/* Calculated quantities */}
      {result.calculated.length > 0 && (
        <section className="panel p-4 overflow-x-auto" aria-labelledby="calc-h">
          <h3 id="calc-h" className="label mb-3">
            {t("analysis.calculated")}
          </h3>
          <table className="w-full text-sm min-w-[420px]">
            <thead>
              <tr className="text-left text-text-faint border-b border-border">
                <th className="py-1.5 pr-3 font-semibold">{L("Quantity", "রাশি")}</th>
                <th className="py-1.5 pr-3 font-semibold">{L("Value", "মান")}</th>
                <th className="py-1.5 font-semibold">{L("Derivation", "উদ্ভব")}</th>
              </tr>
            </thead>
            <tbody>
              {result.calculated.map((c, i) => (
                <tr key={i} className="border-b border-border/50 last:border-0">
                  <td className="py-2 pr-3 text-text-muted">
                    {L(c.label, engineLabelBn(c.label))}
                  </td>
                  <td className="py-2 pr-3 font-mono font-semibold whitespace-nowrap">
                    {fmt(c.quantity.value)} {c.quantity.unit}
                  </td>
                  <td className="py-2 text-xs text-text-faint font-mono">{c.derivation}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* Products / unreacted */}
      {(result.products.length > 0 || result.unreacted.length > 0) && (
        <div className="grid gap-4 sm:grid-cols-2">
          <section className="panel p-4" aria-labelledby="prod-h">
            <h3 id="prod-h" className="label mb-2">
              {t("analysis.products")}
            </h3>
            <ul className="space-y-1.5 text-sm">
              {result.products.map((p, i) => (
                <li key={i} className="flex justify-between gap-3">
                  <span className="font-mono">
                    {p.formula}
                    <span className="text-text-faint text-xs"> ({p.phase})</span>
                  </span>
                  <span className="font-mono text-accent">{fmt(p.moles)} mol</span>
                </li>
              ))}
            </ul>
          </section>
          {result.unreacted.length > 0 && (
            <section className="panel p-4" aria-labelledby="un-h">
              <h3 id="un-h" className="label mb-2">
                {t("analysis.unreacted")}
              </h3>
              <ul className="space-y-1.5 text-sm">
                {result.unreacted.map((p, i) => (
                  <li key={i} className="flex justify-between gap-3">
                    <span className="font-mono">{p.formula}</span>
                    <span className="font-mono text-caution">{fmt(p.moles)} mol</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {/* Observations */}
      {/* Particle mini-view — schematic dots from engine species only (Phase-6 follow-up). */}
      {particles.length > 0 && (
        <section className="panel p-4" aria-labelledby="particles-h" data-testid="particle-view" data-species={particles.length}>
          <h3 id="particles-h" className="label">
            {L("Particle view (schematic)", "কণাদৃশ্য (স্কিমেটিক)")}
          </h3>
          <p className="mt-1 text-[10px] text-text-faint">
            {L(
              "One dot ≈ scaled engine moles — schematic, not a literal count. Dots come from the engine's own species.",
              "একটি বিন্দু ≈ স্কেল করা ইঞ্জিন মোল — স্কিমেটিক, প্রকৃত কণার সংখ্যা নয়। বিন্দুগুলো ইঞ্জিনের নিজের জাত থেকে এসেছে।",
            )}
          </p>
          <ul className="mt-2 flex flex-col gap-1.5">
            {particles.map((r) => (
              <li
                key={`${r.formula}|${r.phase}`}
                className="flex items-center gap-2"
                data-testid="particle-species"
                data-phase={r.phase}
                data-dots={r.dots}
              >
                <span className="font-mono text-xs text-text w-20 shrink-0">{r.formula}</span>
                <span className="flex flex-wrap gap-[3px] max-w-[190px]" aria-hidden="true">
                  {Array.from({ length: r.dots }, (_, i) => (
                    <span
                      key={i}
                      className={`inline-block w-1.5 h-1.5 rounded-full ${
                        r.phase === "s"
                          ? "bg-amber-300"
                          : r.phase === "aq"
                            ? "bg-sky-300"
                            : r.phase === "l"
                              ? "bg-teal-300"
                              : "bg-slate-400"
                      }`}
                    />
                  ))}
                </span>
                <span className="text-[10px] text-text-faint shrink-0">
                  {L(
                    r.phase === "s"
                      ? "solid"
                      : r.phase === "aq"
                        ? "aqueous"
                        : r.phase === "l"
                          ? "liquid"
                          : "gas",
                    r.phase === "s"
                      ? "কঠিন"
                      : r.phase === "aq"
                        ? "জলীয়"
                        : r.phase === "l"
                          ? "তরল"
                          : "গ্যাস",
                  )}
                </span>
                <span className="text-[10px] text-text-faint font-mono ml-auto">
                  {r.moles.toFixed(4)} mol
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {result.observations.length > 0 && (
        <section className="panel p-4" aria-labelledby="obs-h">
          <h3 id="obs-h" className="label mb-2">
            {t("analysis.observations")}
          </h3>
          <ul className="space-y-2 text-sm">
            {result.observations.map((o, i) => (
              <li key={i} className="flex gap-2 items-start">
                <span aria-hidden className="mt-1 h-1.5 w-1.5 rounded-full bg-accent shrink-0" />
                <span className="text-text-muted">{describeObservation(o, L)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Warnings */}
      {result.warnings.length > 0 && (
        <section className="panel p-4 border-l-4 border-l-caution" aria-labelledby="warn-h">
          <h3 id="warn-h" className="label mb-2">
            {t("analysis.warnings")}
          </h3>
          <ul className="space-y-2 text-sm">
            {result.warnings.map((w, i) => (
              <li key={i} className="flex gap-2 items-start">
                <span
                  className={`badge shrink-0 ${
                    w.severity === "danger"
                      ? "badge-danger"
                      : w.severity === "caution"
                        ? "badge-caution"
                        : "badge-muted"
                  }`}
                >
                  {w.severity}
                </span>
                <span className="text-text-muted">{L(w.message, w.messageBn ?? w.message)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Limitations */}
      {result.limitations.length > 0 && (
        <section className="panel p-4" aria-labelledby="lim-h">
          <h3 id="lim-h" className="label mb-2">
            {t("analysis.limitations")}
          </h3>
          <ul className="space-y-1.5 text-sm text-text-muted list-disc pl-5">
            {result.limitations.map((l, i) => (
              <li key={i}>{L(l, limitationBn(l))}</li>
            ))}
          </ul>
        </section>
      )}

      {/* Graph (simple bar visualization of graphSeries) */}
      {result.graphSeries.length > 0 && result.graphSeries[0].points.length > 0 && (
        <section className="panel p-4" aria-labelledby="graph-h">
          <h3 id="graph-h" className="label mb-3">
            {t("analysis.graph")} — {result.graphSeries[0].label}
          </h3>
          <MolesBarChart series={result.graphSeries[0]} />
        </section>
      )}
    </div>
  );
}

/** Render digit characters as Unicode subscripts (H2 → H₂). */
function subDigits(formula: string): string {
  return formula.replace(/[0-9]/g, (d) => "₀₁₂₃₄₅₆₇₈₉"[Number(d)]);
}

function describeObservation(
  o: { key: string; params?: Record<string, number | string> },
  L: (en: string, bn: string) => string,
): string {
  const p = o.params ?? {};
  switch (o.key) {
    case "temperature-rise":
      return L(
        `Solution temperature rises to ${p.temperatureC ?? "—"} °C (exothermic reaction; adiabatic model).`,
        `দ্রবণের তাপমাত্রা ${p.temperatureC ?? "—"} °C-এ ওঠে (উত্তাপজনক বিক্রিয়া; অ্যাডিয়াবেটিক মডেল)।`,
      );
    case "precipitate-white":
      return L(
        `White precipitate forms: ${p.massG ?? "—"} g ${p.formula ?? ""} (${p.moles ?? "—"} mol, stoichiometric).`.replace("  ", " "),
        `সাদা অবক্ষেপ তৈরি হয়: ${p.massG ?? "—"} g ${p.formula ?? ""} (${p.moles ?? "—"} mol, স্টোয়িচিওমেট্রিক)।`,
      );
    case "precipitate-blue":
      return L(
        `Blue precipitate forms: ${p.massG ?? "—"} g ${p.formula ?? ""} (${p.moles ?? "—"} mol, stoichiometric).`,
        `নীল অবক্ষেপ তৈরি হয়: ${p.massG ?? "—"} g ${p.formula ?? ""} (${p.moles ?? "—"} mol, স্টোয়িচিওমেট্রিক)।`,
      );
    case "precipitate-brown":
      return L(
        `Brown precipitate forms: ${p.massG ?? "—"} g ${p.formula ?? ""} (${p.moles ?? "—"} mol, stoichiometric).`,
        `বাদামি অবক্ষেপ তৈরি হয়: ${p.massG ?? "—"} g ${p.formula ?? ""} (${p.moles ?? "—"} mol, স্টোয়িচিওমেট্রিক)।`,
      );
    case "precipitate-yellow":
      return L(
        `Yellow precipitate forms: ${p.massG ?? "—"} g ${p.formula ?? ""} (${p.moles ?? "—"} mol, stoichiometric).`,
        `হলুদ অবক্ষেপ তৈরি হয়: ${p.massG ?? "—"} g ${p.formula ?? ""} (${p.moles ?? "—"} mol, স্টোয়িচিওমেট্রিক)।`,
      );
    case "precipitate-green":
      return L(
        `Green precipitate forms: ${p.massG ?? "—"} g ${p.formula ?? ""} (${p.moles ?? "—"} mol, stoichiometric).`,
        `সবুজ অবক্ষেপ তৈরি হয়: ${p.massG ?? "—"} g ${p.formula ?? ""} (${p.moles ?? "—"} mol, স্টোয়িচিওমেট্রিক)।`,
      );
    case "gas-evolved":
      return L(
        `Colourless gas bubbles evolve (${subDigits(String(p.formula ?? "H2"))}, ${p.moles ?? "—"} mol produced).`,
        `রঙহীন গ্যাসের বুদবুদ উৎপন্ন হয় (${subDigits(String(p.formula ?? "H2"))}, ${p.moles ?? "—"} mol উৎপাদিত)।`,
      );
    case "color-unchanged":
      return L(
        "Solution remains colourless — all dissolved species are colourless at these concentrations.",
        "দ্রবণ রঙহীন থাকে — এই ঘনত্বে দ্রবিত সব উপাদান রঙহীন।",
      );
    case "solid-dissolved":
      return L(
        `Solid ${p.limiting ?? "reactant"} dissolves completely as it reacts.`,
        `বিক্রিয়ার সঙ্গে সঙ্গে কঠিন ${p.limiting ?? "বিকারক"} সম্পূর্ণ দ্রবীভূত হয়।`,
      );
    case "solution-warm":
      return L(
        "Solution feels warm to the touch (exothermic reaction).",
        "দ্রবণ স্পর্শে উষ্ণ বোধায় (উত্তাপজনক বিক্রিয়া)।",
      );
    case "color-change":
      return L(
        "The solution changes color (acid–base indicator or reaction data).",
        "দ্রবণের রং বদলায় (অ্যাসিড-ক্ষার ইঙ্গিতকারী বা বিক্রিয়ার তথ্য)।",
      );
    default:
      return o.key;
  }
}

/** Bar chart of the amounts left after the reaction, one bar per species. */
function MolesBarChart({ series }: { series: GraphSeries }) {
  const max = Math.max(...series.points.map((p) => p.y), 1e-9);
  const nameOf = (i: number) => series.points[i].label ?? `#${i + 1}`;
  return (
    <div
      role="img"
      aria-label={`${series.label}: ${series.points.map((p, i) => `${nameOf(i)} = ${fmt(p.y)} mol`).join(", ")}`}
    >
      <div className="flex h-40 gap-3 px-2">
        {series.points.map((p, i) => (
          <div key={i} className="flex h-full min-w-0 flex-1 flex-col items-center gap-1">
            <span className="w-full truncate text-center font-mono text-[10px] text-text-muted">
              {p.y < 0.001 && p.y > 0 ? p.y.toExponential(1) : p.y.toFixed(4)}
            </span>
            {/* The bar's percentage height needs a box of known height. */}
            <div className="flex min-h-0 w-full flex-1 items-end justify-center">
              <div
                className="w-full max-w-[46px] rounded-t bg-accent/70 transition-all duration-500"
                style={{ height: `${(p.y / max) * 100}%`, minHeight: p.y > 0 ? 2 : 0 }}
                data-testid="moles-bar"
              />
            </div>
            <span className="w-full truncate text-center font-mono text-[10px] text-text-faint">
              {nameOf(i)}
            </span>
          </div>
        ))}
      </div>
      <p className="mt-2 text-center text-xs text-text-faint">
        {series.yLabel} — {series.label}
      </p>
    </div>
  );
}
