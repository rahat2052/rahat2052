"use client";

/**
 * Phase-6 observation panel — a dedicated panel that shows engine-derived
 * observations with visual icons. Every observation comes directly from the
 * SimulationResult's observations array. The panel only renders what the
 * engine reported — no decoration or invented observations.
 */
import type { ReactionObservation, SimulationResult } from "@/domain/types";
import { useL } from "@/i18n/I18nProvider";

/** Observation key → SVG icon (inline, engine-driven). */
function ObservationIcon({ obsKey }: { obsKey: ReactionObservation["key"] }) {
  switch (obsKey) {
    case "temperature-rise":
    case "solution-warm":
      return (
        <svg viewBox="0 0 20 20" className="w-5 h-5" aria-hidden="true">
          <rect x={8} y={2} width={4} height={14} rx={2} fill="#fbbf24" />
          <circle cx={10} cy={16} r={3} fill="#ef4444" />
          <rect x={9} y={6} width={2} height={8} fill="#ef4444" />
        </svg>
      );
    case "precipitate-white":
    case "precipitate-blue":
    case "precipitate-brown":
    case "precipitate-yellow":
    case "precipitate-green":
      return (
        <svg viewBox="0 0 20 20" className="w-5 h-5" aria-hidden="true">
          <rect x={4} y={12} width={12} height={6} rx={1} fill="#94a3b8" opacity={0.7} />
          <rect x={3} y={10} width={14} height={3} rx={1} fill="#cbd5e1" opacity={0.5} />
          <circle cx={7} cy={14} r={1} fill="#64748b" />
          <circle cx={13} cy={13} r={1.5} fill="#64748b" />
        </svg>
      );
    case "gas-evolved":
      return (
        <svg viewBox="0 0 20 20" className="w-5 h-5" aria-hidden="true">
          <circle cx={6} cy={14} r={2} fill="rgba(255,255,255,0.7)" stroke="#94a3b8" strokeWidth={0.5} />
          <circle cx={12} cy={10} r={2.5} fill="rgba(255,255,255,0.7)" stroke="#94a3b8" strokeWidth={0.5} />
          <circle cx={8} cy={6} r={1.5} fill="rgba(255,255,255,0.7)" stroke="#94a3b8" strokeWidth={0.5} />
          <circle cx={15} cy={4} r={1} fill="rgba(255,255,255,0.7)" stroke="#94a3b8" strokeWidth={0.5} />
        </svg>
      );
    case "color-change":
      return (
        <svg viewBox="0 0 20 20" className="w-5 h-5" aria-hidden="true">
          <circle cx={7} cy={10} r={5} fill="#3b82f6" />
          <circle cx={13} cy={10} r={5} fill="#f59e0b" />
          <path d="M10 5.5 a5 5 0 0 1 0 9" fill="#8b5cf6" />
        </svg>
      );
    case "color-unchanged":
      return (
        <svg viewBox="0 0 20 20" className="w-5 h-5" aria-hidden="true">
          <circle cx={10} cy={10} r={6} fill="rgba(148,197,233,0.4)" stroke="#64748b" strokeWidth={1} />
        </svg>
      );
    case "solid-dissolved":
      return (
        <svg viewBox="0 0 20 20" className="w-5 h-5" aria-hidden="true">
          <rect x={5} y={8} width={10} height={8} rx={2} fill="rgba(148,197,233,0.3)" stroke="#64748b" strokeWidth={0.8} strokeDasharray="2 1" />
          <circle cx={8} cy={12} r={1} fill="#94a3b8" opacity={0.5} />
          <circle cx={12} cy={11} r={1} fill="#94a3b8" opacity={0.5} />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 20 20" className="w-5 h-5" aria-hidden="true">
          <circle cx={10} cy={10} r={4} fill="#94a3b8" />
        </svg>
      );
  }
}

/** Subscript digits for formulas. */
function subscript(formula: string): string {
  return formula.replace(/(\d)/g, (d) => "₀₁₂₃₄₅₆₇₈₉"[Number(d)]);
}

/** Describe an observation in bilingual text. */
function describeObservation(
  o: { key: ReactionObservation["key"]; params?: Record<string, number | string> },
  L: (en: string, bn: string) => string,
): string {
  const p = o.params ?? {};
  switch (o.key) {
    case "temperature-rise":
      return L(
        `Temperature rises to ${p.temperatureC ?? "—"} °C (exothermic reaction).`,
        `তাপমাত্রা ${p.temperatureC ?? "—"} °C-এ বৃদ্ধি পায় (উত্তাপজনক বিক্রিয়া)।`,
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
        `Colourless gas bubbles evolve (${subscript(String(p.formula ?? "H2"))}, ${p.moles ?? "—"} mol produced).`,
        `রঙহীন গ্যাসের বুদবুদ উৎপন্ন হয় (${subscript(String(p.formula ?? "H2"))}, ${p.moles ?? "—"} mol উৎপাদিত)।`,
      );
    case "color-unchanged":
      return L(
        "Solution remains colourless — all dissolved species are colourless at these concentrations.",
        "দ্রবণ রঙহীন থাকে — এই ঘনত্বে দ্রবীভূত সব উপাদান রঙহীন।",
      );
    case "color-change":
      return L(
        "The solution changes color (acid–base indicator or reaction data).",
        "দ্রবণের রং পরিবর্তিত হয় (অ্যাসিড-ভিত্তি ইন্ডিকেটর বা বিক্রিয়ার তথ্য)।",
      );
    case "solid-dissolved":
      return L(
        `Solid ${p.limiting ?? "reactant"} dissolves completely (it is the limiting reagent).`,
        `কঠিন ${p.limiting ?? "বিকারক"} সম্পূর্ণ দ্রবীভূত হয় (এটিই সীমান্ত বিকারক)।`,
      );
    case "solution-warm":
      return L(
        "Solution feels warm to the touch (exothermic reaction).",
        "দ্রবণ স্পর্শে উষ্ণ বোধায় (উত্তাপজনক বিক্রিয়া)।",
      );
    default:
      return o.key;
  }
}

/** Color associated with a precipitate observation key. */
function precipitateColor(obsKey: string): string | null {
  const map: Record<string, string> = {
    "precipitate-white": "#e2e8f0",
    "precipitate-blue": "#60a5fa",
    "precipitate-brown": "#a16207",
    "precipitate-yellow": "#fbbf24",
    "precipitate-green": "#4ade80",
  };
  return map[obsKey] ?? null;
}

export interface ObservationPanelProps {
  result: SimulationResult | null;
}

/**
 * Observation panel — shows all engine-reported observations with icons,
 * descriptions, and quantitative details. Every piece of data comes from
 * the SimulationResult.
 */
export function ObservationPanel({ result }: ObservationPanelProps) {
  const L = useL();

  if (!result) {
    return (
      <div className="panel p-4 text-center text-text-faint text-sm">
        {L(
          "Run a reaction to see observations.",
          "পর্যবেক্ষণ দেখতে একটি বিক্রিয়া চালান।",
        )}
      </div>
    );
  }

  if (result.observations.length === 0) {
    return (
      <div className="panel p-4" data-testid="observation-panel">
        <h3 className="label">{L("Observations", "পর্যবেক্ষণ")}</h3>
        <p className="text-sm text-text-faint mt-1">
          {L(
            "No visual observations reported by the engine for this combination.",
            "এই সমন্বয়ের জন্য ইঞ্জিন কোনো দৃশ্যমান পর্যবেক্ষণ রিপোর্ট করে না।",
          )}
        </p>
      </div>
    );
  }

  return (
    <section className="panel p-4" aria-labelledby="obs-panel-h" data-testid="observation-panel">
      <h3 id="obs-panel-h" className="label mb-3">
        {L("Observations", "পর্যবেক্ষণ")}
        <span className="ml-2 rounded-full bg-accent/15 text-accent px-2 py-0.5 text-[10px] font-mono">
          {result.observations.length}
        </span>
      </h3>
      <ul className="space-y-2.5">
        {result.observations.map((o, i) => {
          const color = precipitateColor(o.key);
          return (
            <li
              key={`${o.key}-${i}`}
              className="flex items-start gap-3 rounded-lg bg-bg/40 border border-border/50 p-2.5"
              data-testid={`observation-${o.key}`}
            >
              <div className="mt-0.5 shrink-0">
                <ObservationIcon obsKey={o.key} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm text-text-muted">
                  {describeObservation(o, L)}
                </p>
                {color && (
                  <div className="flex items-center gap-1.5 mt-1.5">
                    <span
                      className="inline-block w-4 h-4 rounded border border-white/20"
                      style={{ backgroundColor: color }}
                      aria-hidden="true"
                    />
                    <span className="text-[10px] text-text-faint">
                      {L("Precipitate color", "অবক্ষেপের রং")}
                    </span>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
