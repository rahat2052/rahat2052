/**
 * Report creation — turns a saved experiment + its SimulationResult into
 * a versioned, printable LabReport (domain type). No new physics: every
 * number comes from the engine result.
 */
import type { LabReport, SavedExperiment, SimulationResult } from "@/domain/types";
import type { Locale } from "@/i18n/I18nProvider";
import { resolveSpecies } from "@/engines/chemistry/species";
import { newId } from "./storage";

function fmt(v: number): string {
  if (v === 0) return "0";
  const abs = Math.abs(v);
  if (abs < 1e-4 || abs >= 1e6) return v.toExponential(3);
  return String(Math.round(v * 1e6) / 1e6);
}

/** Build report sections from an engine result (pure, deterministic). */
export function buildReportSections(
  result: SimulationResult,
  templateTitle: string,
  locale: Locale,
): LabReport["sections"] {
  const bn = locale === "bn";
  const sections: LabReport["sections"] = [];
  const followUps = result.followedBy ?? [];
  const observations = [result, ...followUps].flatMap((r) => r.observations);

  sections.push({
    heading: bn ? "পরীক্ষণ" : "Experiment",
    body: templateTitle,
  });

  sections.push({
    heading: bn ? "সমতুল্য সমীকরণ" : "Balanced equation",
    body: [result.balancedEquation ?? "—", ...followUps.map((r) => r.balancedEquation)].join("\n"),
  });

  const inputLines = result.input.substances.map((s) => {
    const conc = s.concentration ? ` @ ${s.concentration.value} ${s.concentration.unit}` : "";
    const name = resolveSpecies(s.compoundId)?.formula ?? s.compoundId;
    return `• ${name}: ${fmt(s.amount.value)} ${s.amount.unit}${conc} (${s.phase})`;
  });
  inputLines.push(`${bn ? "তাপমাত্রা" : "Temperature"}: ${result.input.temperatureC} °C`);
  if (result.input.totalVolumeMl !== undefined) {
    inputLines.push(`${bn ? "আয়তন" : "Volume"}: ${result.input.totalVolumeMl} mL`);
  }
  sections.push({
    heading: bn ? "শর্ত ও পদার্থ" : "Conditions & substances",
    body: inputLines.join("\n"),
  });

  if (result.calculated.length > 0) {
    sections.push({
      heading: bn ? "গণনাকৃত মান" : "Calculated quantities",
      body: [result, ...followUps]
        .flatMap((r) => r.calculated)
        .map(
          (c) =>
            `• ${c.label}: ${fmt(c.quantity.value)} ${c.quantity.unit}` +
            (c.derivation ? ` — ${c.derivation}` : ""),
        )
        .join("\n"),
    });
  }

  if (result.ph) {
    sections.push({
      heading: "pH",
      body: `${result.ph.value.toFixed(2)} — ${result.ph.method}`,
    });
  }

  if (result.temperatureC) {
    sections.push({
      heading: bn ? "চূড়ান্ত তাপমাত্রা" : "Final temperature",
      body: `${result.temperatureC.value.toFixed(1)} °C — ${result.temperatureC.method}`,
    });
  }

  if (result.products.length > 0) {
    sections.push({
      heading: bn ? "উৎপাদ" : "Products",
      body: result.products
        .map((p) => `• ${p.formula} (${p.phase}): ${fmt(p.moles)} mol`)
        .join("\n"),
    });
  }

  if (result.unreacted.length > 0) {
    sections.push({
      heading: bn ? "অবশিষ্ট পদার্থ" : "Unreacted leftovers",
      body: result.unreacted.map((u) => `• ${u.formula}: ${fmt(u.moles)} mol`).join("\n"),
    });
  }

  if (observations.length > 0) {
    sections.push({
      heading: bn ? "পর্যবেক্ষণ" : "Observations",
      body: observations.map((o) => `• ${describeObservation(o)}`).join("\n"),
    });
  }

  if (result.warnings.length > 0) {
    sections.push({
      heading: bn ? "সতর্কতা" : "Warnings",
      body: result.warnings.map((w) => `• [${w.severity}] ${w.message}`).join("\n"),
    });
  }

  sections.push({
    heading: bn ? "সীমাবদ্ধতা" : "Model limitations",
    body:
      result.limitations.length > 0
        ? result.limitations.map((l) => `• ${l}`).join("\n")
        : "• —",
  });

  sections.push({
    heading: bn ? "উৎস ও প্রমাণীকরণ" : "Provenance",
    body: [
      `engine: ${result.modelProvenance.engine}`,
      `model: ${result.modelProvenance.modelVersion}`,
      `validation: ${result.validationStatus}`,
      `computed: ${result.modelProvenance.computedAt}`,
      "This is a virtual simulation, not a real laboratory measurement.",
    ].join("\n"),
  });

  return sections;
}

function describeObservation(o: { key: string; params?: Record<string, number | string> }): string {
  switch (o.key) {
    case "temperature-rise":
      return `Solution temperature rises to ${o.params?.temperatureC ?? "—"} °C (exothermic; adiabatic model).`;
    case "precipitate-white":
      return `White precipitate forms: ${o.params?.massG ?? "—"} g ${o.params?.formula ?? ""} (${o.params?.moles ?? "—"} mol).`;
    case "precipitate-blue":
      return `Blue precipitate forms: ${o.params?.massG ?? "—"} g ${o.params?.formula ?? ""} (${o.params?.moles ?? "—"} mol).`;
    case "precipitate-brown":
      return `Brown precipitate forms: ${o.params?.massG ?? "—"} g ${o.params?.formula ?? ""} (${o.params?.moles ?? "—"} mol).`;
    case "precipitate-yellow":
      return `Yellow precipitate forms: ${o.params?.massG ?? "—"} g ${o.params?.formula ?? ""} (${o.params?.moles ?? "—"} mol).`;
    case "precipitate-green":
      return `Green precipitate forms: ${o.params?.massG ?? "—"} g ${o.params?.formula ?? ""} (${o.params?.moles ?? "—"} mol).`;
    case "gas-evolved": {
      const digits = "₀₁₂₃₄₅₆₇₈₉";
      const f = String(o.params?.formula ?? "H2").replace(/[0-9]/g, (d) => digits[Number(d)]);
      return `Colourless gas bubbles evolve (${f}, ${o.params?.moles ?? "—"} mol).`;
    }
    case "color-unchanged":
      return "Solution remains colourless — all dissolved species are colourless.";
    case "solid-dissolved":
      return `Solid ${o.params?.limiting ?? "reactant"} dissolves completely as it reacts.`;
    case "solution-warm":
      return "Solution feels warm (exothermic reaction).";
    case "color-change":
      return "The solution changes color (indicator or reaction data).";
    default:
      return o.key;
  }
}

/** Create a persisted SavedExperiment record from the current run. */
export function createSavedExperiment(params: {
  result: SimulationResult;
  templateId?: string;
  templateTitle: string;
  locale: Locale;
  notes?: string[];
}): SavedExperiment {
  const now = new Date().toISOString();
  return {
    id: newId("exp"),
    name:
      params.locale === "bn"
        ? `ভার্চুয়াল পরীক্ষণ — ${params.templateTitle}`
        : `Virtual experiment — ${params.templateTitle}`,
    templateId: params.templateId,
    createdAt: now,
    updatedAt: now,
    input: params.result.input,
    result: params.result,
    notes: params.notes ?? [],
  };
}

/** Build the printable LabReport for a saved experiment. */
export function createLabReport(exp: SavedExperiment, locale: Locale): LabReport {
  const title =
    locale === "bn"
      ? `ভার্চুয়াল ল্যাব প্রতিবেদন — ${exp.name}`
      : `Virtual Lab Report — ${exp.name}`;
  return {
    id: exp.id,
    experimentId: exp.templateId ?? "free",
    title,
    generatedAt: new Date().toISOString(),
    virtual: true,
    sections: exp.result
      ? buildReportSections(exp.result, exp.name, locale)
      : [{ heading: "Result", body: "No result stored for this session." }],
  };
}
