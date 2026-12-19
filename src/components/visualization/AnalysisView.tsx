"use client";

/**
 * Analysis view — equations, quantities, pH, observations, warnings,
 * assumptions, sources. Reads only from SimulationResult; contains no
 * chemistry logic of its own.
 */
import type { SimulationResult } from "@/domain/types";
import { useI18n } from "@/i18n/I18nProvider";

function fmt(v: number): string {
  if (v === 0) return "0";
  const abs = Math.abs(v);
  if (abs < 1e-4 || abs >= 1e6) return v.toExponential(3);
  return String(Math.round(v * 1e6) / 1e6);
}

export function AnalysisView({ result }: { result: SimulationResult | null }) {
  const { t } = useI18n();

  if (!result) {
    return (
      <div className="panel p-6 text-center text-text-muted">{t("lab.noResult")}</div>
    );
  }

  const notModeled = result.validationStatus === "not-modeled";

  return (
    <div className="space-y-4">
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
            {notModeled ? t("analysis.notModeled") : result.validationStatus}
          </span>
          <span className="text-xs text-text-faint font-mono">
            {result.modelProvenance.engine} · {result.modelProvenance.modelVersion}
          </span>
        </div>
        {notModeled && (
          <p className="mt-2 text-sm text-text-muted">
            This combination is outside the curated reaction set. The engine does not guess
            outcomes — see warnings below.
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
              <span className="font-medium">{result.reactionType}</span>
            </p>
          )}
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
            <p className="mt-1 text-xs text-text-muted">{result.ph.method}</p>
          </section>
        )}
        {result.temperatureC && (
          <section className="panel p-4" aria-labelledby="temp-h">
            <h3 id="temp-h" className="label">
              {t("analysis.temperature")}
            </h3>
            <p className="text-3xl font-black font-mono">{result.temperatureC.value.toFixed(1)} °C</p>
            <p className="mt-1 text-xs text-text-muted">{result.temperatureC.method}</p>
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
                <th className="py-1.5 pr-3 font-semibold">Quantity</th>
                <th className="py-1.5 pr-3 font-semibold">Value</th>
                <th className="py-1.5 font-semibold">Derivation</th>
              </tr>
            </thead>
            <tbody>
              {result.calculated.map((c, i) => (
                <tr key={i} className="border-b border-border/50 last:border-0">
                  <td className="py-2 pr-3 text-text-muted">{c.label}</td>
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
      {result.observations.length > 0 && (
        <section className="panel p-4" aria-labelledby="obs-h">
          <h3 id="obs-h" className="label mb-2">
            {t("analysis.observations")}
          </h3>
          <ul className="space-y-2 text-sm">
            {result.observations.map((o, i) => (
              <li key={i} className="flex gap-2 items-start">
                <span aria-hidden className="mt-1 h-1.5 w-1.5 rounded-full bg-accent shrink-0" />
                <span className="text-text-muted">{describeObservation(o)}</span>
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
                <span className="text-text-muted">{w.message}</span>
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
              <li key={i}>{l}</li>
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

function describeObservation(o: { key: string; params?: Record<string, number | string> }): string {
  switch (o.key) {
    case "temperature-rise":
      return `Solution temperature rises to ${o.params?.temperatureC ?? "—"} °C (exothermic reaction; adiabatic model).`;
    case "precipitate-white":
      return `White precipitate forms: ${o.params?.massG ?? "—"} g ${o.params?.formula ?? ""} (${o.params?.moles ?? "—"} mol, stoichiometric).`.replace("  ", " ");
    case "precipitate-blue":
      return `Blue precipitate forms: ${o.params?.massG ?? "—"} g ${o.params?.formula ?? ""} (${o.params?.moles ?? "—"} mol, stoichiometric).`;
    case "gas-evolved":
      return `Colourless gas bubbles evolve (H₂, ${o.params?.moles ?? "—"} mol produced).`;
    case "color-unchanged":
      return "Solution remains colourless — all dissolved species are colourless at these concentrations.";
    case "solid-dissolved":
      return `Solid ${o.params?.limiting ?? "reactant"} dissolves completely (it is the limiting reagent).`;
    case "solution-warm":
      return "Solution feels warm to the touch (exothermic reaction).";
    case "color-change":
      return "The solution changes color (acid–base indicator or reaction data).";
    default:
      return o.key;
  }
}

function MolesBarChart({
  series,
}: {
  series: { points: Array<{ x: number; y: number }>; label: string; xLabel: string; yLabel: string };
}) {
  const max = Math.max(...series.points.map((p) => p.y), 1e-9);
  return (
    <div role="img" aria-label={`${series.label}: ${series.points.map((p, i) => `point ${i + 1} = ${p.y}`).join(", ")}`}>
      <div className="flex items-end gap-3 h-40 px-2">
        {series.points.map((p, i) => (
          <div key={i} className="flex flex-col items-center gap-1 flex-1 min-w-0">
            <span className="text-[10px] font-mono text-text-muted truncate w-full text-center">
              {p.y < 0.001 && p.y > 0 ? p.y.toExponential(1) : p.y.toFixed(4)}
            </span>
            <div
              className="w-full max-w-[46px] rounded-t bg-accent/70 transition-all duration-500"
              style={{ height: `${Math.max(2, (p.y / max) * 100)}%` }}
            />
            <span className="text-[10px] text-text-faint w-full text-center truncate" title={series.xLabel}>
              #{i + 1}
            </span>
          </div>
        ))}
      </div>
      <p className="text-xs text-text-faint mt-2 text-center">
        {series.yLabel} per species (1 = first reactant …) — {series.label}
      </p>
    </div>
  );
}
