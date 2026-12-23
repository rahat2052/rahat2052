"use client";

/**
 * Virtual Lab Report — printable / PDF-exportable report built from a
 * saved experiment's SimulationResult. Print styles live in globals.css;
 * the browser's "Save as PDF" produces the PDF (no paid service).
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { useI18n } from "@/i18n/I18nProvider";
import { getSavedExperiment } from "@/services/storage";
import { createLabReport } from "@/services/reports";
import { runSimulationCached } from "@/engines/chemistry/memo";
import { MODEL_VERSION } from "@/engines/chemistry/simulate";
import type { LabReport, SavedExperiment } from "@/domain/types";

export function ReportView({ id }: { id: string }) {
  const { t, locale } = useI18n();
  const [exp, setExp] = useState<SavedExperiment | null>(null);
  const [report, setReport] = useState<LabReport | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "missing">("loading");

  useEffect(() => {
    let cancelled = false;
    getSavedExperiment(id)
      .then((found) => {
        if (cancelled) return;
        if (!found) {
          setStatus("missing");
          return;
        }
        // Legacy saves (pre-Phase-7) stored no `result`: recompute it from
        // the saved input with today's engine, whose version the report names.
        let withResult = found;
        if (!found.result && found.input.substances.length > 0) {
          try {
            withResult = {
              ...found,
              result: runSimulationCached({ ...found.input, modelVersion: MODEL_VERSION }),
            };
          } catch {
            withResult = found; // corrupt input → honest "No result stored"
          }
        }
        setExp(withResult);
        setReport(createLabReport(withResult, locale));
        setStatus("ready");
      })
      .catch(() => !cancelled && setStatus("missing"));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (status === "loading") {
    return (
      <p className="panel p-8 text-center text-text-muted">{t("common.loading")}</p>
    );
  }

  if (status === "missing" || !exp || !report) {
    return (
      <div className="panel p-8 text-center space-y-3">
        <p className="text-text-muted">
          Saved experiment “{id}” was not found in this browser.
        </p>
        <Link href="/my-experiments" className="btn btn-secondary inline-flex">
          {t("saved.title")}
        </Link>
      </div>
    );
  }

  const result = exp.result;

  return (
    <div className="space-y-4 pb-8 max-w-3xl mx-auto">
      {/* Toolbar (hidden in print) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link href="/my-experiments" className="text-sm text-accent hover:underline">
          ← {t("saved.title")}
        </Link>
        <button type="button" className="btn btn-primary" onClick={() => window.print()}>
          {t("report.print")}
        </button>
      </div>

      {/* Report sheet */}
      <article className="bg-white text-slate-900 rounded-lg border border-border p-6 sm:p-10 print-full shadow-sm">
        <header className="border-b-2 border-slate-800 pb-4">
          <p className="text-xs uppercase tracking-widest text-slate-500">
            {t("app.name")}
          </p>
          <h1 className="text-2xl font-black mt-1">{report.title}</h1>
          <p className="text-sm text-slate-600 mt-1">
            {t("report.generated")}: {new Date(report.generatedAt).toLocaleString(locale)} · ID{" "}
            <span className="font-mono">{report.id}</span>
          </p>
        </header>

        <div className="mt-3 flex items-start gap-2 rounded bg-amber-50 border border-amber-300 p-3 text-xs text-amber-900 print:bg-transparent print:border-amber-600">
          <span aria-hidden className="font-black">⚠</span>
          <p>{t("report.warning")}</p>
        </div>

        {/* Headline results */}
        {result && (
          <section className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Stat label={t("analysis.balanced")} value={result.balancedEquation ?? "—"} small />
            {result.ph && <Stat label="pH" value={result.ph.value.toFixed(2)} />}
            {result.temperatureC && (
              <Stat label={t("analysis.temperature")} value={`${result.temperatureC.value.toFixed(1)} °C`} />
            )}
            <Stat
              label={t("analysis.validation")}
              value={result.validationStatus}
              small
            />
          </section>
        )}

        {/* Sections */}
        <div className="mt-6 space-y-4">
          {report.sections.map((s, i) => (
            <section key={i}>
              <h2 className="text-sm font-bold uppercase tracking-wide text-slate-700 border-b border-slate-300 pb-1">
                {s.heading}
              </h2>
              <p className="mt-1.5 text-sm font-mono whitespace-pre-wrap text-slate-800">
                {s.body}
              </p>
            </section>
          ))}
        </div>

        {/* Quantities table */}
        {result && result.calculated.length > 0 && (
          <section className="mt-6">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-700 border-b border-slate-300 pb-1">
              {t("analysis.calculated")}
            </h2>
            <table className="mt-2 w-full text-sm">
              <thead>
                <tr className="text-left text-slate-500 border-b border-slate-200">
                  <th className="py-1 pr-3 font-semibold">Quantity</th>
                  <th className="py-1 pr-3 font-semibold">Value</th>
                  <th className="py-1 font-semibold">Derivation</th>
                </tr>
              </thead>
              <tbody>
                {result.calculated.map((c, i) => (
                  <tr key={i} className="border-b border-slate-100">
                    <td className="py-1.5 pr-3 text-slate-700">{c.label}</td>
                    <td className="py-1.5 pr-3 font-mono font-semibold whitespace-nowrap">
                      {c.quantity.value} {c.quantity.unit}
                    </td>
                    <td className="py-1.5 text-xs font-mono text-slate-500">
                      {c.derivation ?? ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        <footer className="mt-8 pt-4 border-t-2 border-slate-800 text-xs text-slate-500 space-y-1">
          <p>
            Engine: {result?.modelProvenance.engine ?? "—"} · Model:{" "}
            {result?.modelProvenance.modelVersion ?? "—"} · Computed:{" "}
            {result?.modelProvenance.computedAt ?? "—"}
          </p>
          <p>
            {t("app.virtualBanner")} — generated by {t("app.name")}.
          </p>
        </footer>
      </article>
    </div>
  );
}

function Stat({
  label,
  value,
  small,
}: {
  label: string;
  value: string;
  small?: boolean;
}) {
  return (
    <div className="rounded border border-slate-300 p-2.5 bg-slate-50 print:bg-transparent">
      <p className="text-[10px] uppercase tracking-wide text-slate-500">{label}</p>
      <p
        className={`${small ? "text-xs" : "text-lg"} font-bold font-mono mt-0.5 text-slate-900 break-words`}
      >
        {value}
      </p>
    </div>
  );
}
