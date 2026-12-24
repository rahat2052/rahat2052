"use client";

/**
 * Phase-6 experiment result panel — a comprehensive, cohesive summary
 * of the engine's simulation result. Combines the balanced equation,
 * key physical quantities (pH, temperature, color), observations,
 * products, and validation status into a single panel.
 *
 * All data is derived from SimulationResult — nothing is invented.
 */
import type { SimulationResult } from "@/domain/types";
import { useI18n, useL } from "@/i18n/I18nProvider";
import { ReactionEquation } from "./ReactionEquation";
import { ObservationPanel } from "./ObservationPanel";
import { MolecularViz, hasMolecularViz } from "./MolecularViz";
import { FurtherReactions } from "@/components/visualization/AnalysisView";
import { reactionWhy } from "@/components/visualization/why";

function fmt(v: number): string {
  if (v === 0) return "0";
  const abs = Math.abs(v);
  if (abs < 1e-4 || abs >= 1e6) return v.toExponential(3);
  return String(Math.round(v * 1e6) / 1e6);
}

export interface ExperimentResultPanelProps {
  result: SimulationResult | null;
}

/**
 * Comprehensive experiment result display. Shows the equation,
 * key quantities, observations, and molecular visualizations where
 * supported — all from the engine's own result.
 */
export function ExperimentResultPanel({ result }: ExperimentResultPanelProps) {
  const { locale } = useI18n();
  const L = useL();

  if (!result) {
    return (
      <div className="panel p-6 text-center text-text-muted" data-testid="result-panel-empty">
        <p>{L("No result yet.", "এখনো কোনো ফলাফল নেই।")}</p>
        <p className="text-xs text-text-faint mt-1">
          {L(
            "Add chemicals to a container and combine them to see results.",
            "ফলাফল দেখতে একটি পাত্রে রসায়ন যোগ করুন এবং সেগুলো মিলিত করুন।",
          )}
        </p>
      </div>
    );
  }

  const why = reactionWhy(result);

  // Collect all unique formulas from products + unreacted for molecular viz.
  const allFormulas = [
    ...new Set([
      ...result.products.map((p) => p.formula),
      ...result.unreacted.map((u) => u.formula),
    ]),
  ];
  const vizFormulas = allFormulas.filter((f) => hasMolecularViz(f));

  return (
    <div className="flex flex-col gap-3" data-testid="experiment-result-panel">
      {/* Reaction equation */}
      <ReactionEquation result={result} />

      {/* The lists below describe the end state, after these too. */}
      {result.followedBy && result.followedBy.length > 0 && (
        <FurtherReactions results={result.followedBy} />
      )}

      {/* Why block */}
      {why && (
        <section className="panel p-4 border-l-4 border-l-accent/60" data-testid="result-why">
          <h3 className="label">
            {L("Why this happened", "কেন এই বিক্রিয়া হলো")}
          </h3>
          <p className="mt-1 text-sm text-text-muted">
            {locale === "bn" ? why.bn : why.en}
          </p>
          <p className="mt-1.5 text-[10px] text-text-faint">
            {locale === "bn" ? why.sourceBn : why.sourceEn}
          </p>
        </section>
      )}

      {/* Key quantities grid — pH, temperature, limiting reagent. Color is shown in the live readings strip above. */}
      <div className="grid gap-3 sm:grid-cols-3" data-testid="result-quantities">
        {result.ph && (
          <div className="panel p-3 text-center">
            <p className="text-[10px] uppercase tracking-wider text-text-faint mb-1">
              {L("pH", "pH")}
            </p>
            <p className="text-2xl font-black font-mono text-sky-300">
              {result.ph.value.toFixed(2)}
            </p>
            <p className="text-[10px] text-text-faint mt-0.5">{result.ph.method}</p>
          </div>
        )}
        {result.temperatureC && (
          <div className="panel p-3 text-center">
            <p className="text-[10px] uppercase tracking-wider text-text-faint mb-1">
              {L("Temperature", "তাপমাত্রা")}
            </p>
            <p className="text-2xl font-black font-mono text-amber-300">
              {result.temperatureC.value.toFixed(1)} °C
            </p>
            <p className="text-[10px] text-text-faint mt-0.5">{result.temperatureC.method}</p>
          </div>
        )}
        {result.limitingReagent && (
          <div className="panel p-3 text-center">
            <p className="text-[10px] uppercase tracking-wider text-text-faint mb-1">
              {L("Limiting Reagent", "সীমান্ত বিকারক")}
            </p>
            <p className="text-xl font-black font-mono text-accent">
              {result.limitingReagent.formula}
            </p>
            <p className="text-[10px] text-text-faint font-mono mt-0.5">
              {fmt(result.limitingReagent.moles)} mol
            </p>
          </div>
        )}
      </div>

      {/* Molecular visualization (only for supported formulas) */}
      {vizFormulas.length > 0 && (
        <section className="panel p-4" data-testid="result-molecular">
          <h3 className="label mb-2">
            {L("Molecular Structures", "আণবিক গঠন")}
            <span className="ml-2 text-[10px] text-text-faint font-normal">
              {L("(schematic, not to scale)", "(স্কিমেটিক, স্কেল অনুযায়ী নয়)")}
            </span>
          </h3>
          <div className="flex flex-wrap gap-4 items-center justify-center">
            {vizFormulas.map((f) => (
              <MolecularViz key={f} formula={f} compact />
            ))}
          </div>
        </section>
      )}

      {/* Observation panel */}
      <ObservationPanel result={result} />

      {/* Products & Unreacted */}
      {(result.products.length > 0 || result.unreacted.length > 0) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {result.products.length > 0 && (
            <section className="panel p-3" data-testid="result-products">
              <h3 className="label mb-2 text-sm">{L("Products", "উৎপাদ")}</h3>
              <ul className="space-y-1">
                {result.products.map((p, i) => (
                  <li key={i} className="flex justify-between text-sm">
                    <span className="font-mono">
                      {p.formula}
                      <span className="text-text-faint text-xs ml-1">({p.phase})</span>
                    </span>
                    <span className="font-mono text-emerald-300 text-xs">
                      {fmt(p.moles)} mol
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {result.unreacted.length > 0 && (
            <section className="panel p-3" data-testid="result-unreacted">
              <h3 className="label mb-2 text-sm">{L("Unreacted", "অবিক্রিত")}</h3>
              <ul className="space-y-1">
                {result.unreacted.map((p, i) => (
                  <li key={i} className="flex justify-between text-sm">
                    <span className="font-mono">{p.formula}</span>
                    <span className="font-mono text-amber-300 text-xs">
                      {fmt(p.moles)} mol
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {/* Calculated quantities */}
      {result.calculated.length > 0 && (
        <section className="panel p-3 overflow-x-auto" data-testid="result-calculated">
          <h3 className="label mb-2 text-sm">{L("Calculations", "গণনা")}</h3>
          <table className="w-full text-xs min-w-[360px]">
            <thead>
              <tr className="text-left text-text-faint border-b border-border">
                <th className="py-1 pr-2 font-semibold">{L("Quantity", "রাশি")}</th>
                <th className="py-1 pr-2 font-semibold">{L("Value", "মান")}</th>
                <th className="py-1 font-semibold">{L("Derivation", "উদ্ভব")}</th>
              </tr>
            </thead>
            <tbody>
              {result.calculated.map((c, i) => (
                <tr key={i} className="border-b border-border/30 last:border-0">
                  <td className="py-1.5 pr-2 text-text-muted">{c.label}</td>
                  <td className="py-1.5 pr-2 font-mono font-semibold whitespace-nowrap">
                    {fmt(c.quantity.value)} {c.quantity.unit}
                  </td>
                  <td className="py-1.5 text-text-faint font-mono">{c.derivation}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* Warnings */}
      {result.warnings.length > 0 && (
        <section className="panel p-3 border-l-4 border-l-caution" data-testid="result-warnings">
          <h3 className="label mb-2 text-sm">{L("Warnings", "সতর্কতা")}</h3>
          <ul className="space-y-1.5 text-xs">
            {result.warnings.map((w, i) => (
              <li key={i} className="flex gap-2 items-start">
                <span
                  className={`rounded px-1.5 py-0.5 shrink-0 text-[10px] font-medium ${
                    w.severity === "danger"
                      ? "bg-rose-500/20 text-rose-300"
                      : w.severity === "caution"
                        ? "bg-amber-500/20 text-amber-300"
                        : "bg-slate-500/20 text-slate-300"
                  }`}
                >
                  {w.severity}
                </span>
                <span className="text-text-muted">
                  {locale === "bn" && w.messageBn ? w.messageBn : w.message}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Limitations */}
      {result.limitations.length > 0 && (
        <section className="panel p-3" data-testid="result-limitations">
          <h3 className="label mb-2 text-sm">{L("Limitations", "সীমাবদ্ধতা")}</h3>
          <ul className="space-y-1 text-xs text-text-muted list-disc pl-4">
            {result.limitations.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
