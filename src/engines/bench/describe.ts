/**
 * Plain-language account of an operation, in English and Bangla. One text
 * serves as the confirmation in the panel and as the line in the notebook, so
 * the two can never disagree. It reports what was moved, mixed or measured, and
 * which reaction the chemistry engine carried out.
 */
import type {
  AddSubstancePayload,
  OperationOutcome,
  OperationRecord,
  UndissolvedReason,
  VolumeReading,
} from "@/domain/types";
import { resolveSpecies } from "@/engines/chemistry/species";
import { formatAmount, formatC, formatG, formatMl, formatNumber } from "./format";

type Locale = "en" | "bn";

/** Shown in the notebook panel; docs/LAB_OPERATIONS.md gives the numbers behind each one. */
export const MODEL_ASSUMPTIONS: ReadonlyArray<{ en: string; bn: string }> = [
  {
    en: "Volumes add up exactly when liquids are mixed.",
    bn: "তরল মেশালে আয়তন হুবহু যোগ হয়।",
  },
  {
    en: "Water weighs 1 g/mL. Dissolved substances add their mass but no volume.",
    bn: "পানির ভর ১ g/mL। দ্রবীভূত পদার্থ ভর যোগ করে, আয়তন নয়।",
  },
  {
    en: "Pouring takes an even share of the liquid. Undissolved solids stay behind unless you combine.",
    bn: "ঢাললে তরলের সমান অনুপাতে সব যায়। একত্র না করলে অদ্রবীভূত কঠিন থেকে যায়।",
  },
  {
    en: "When liquids meet, the temperature is their volume-weighted average. No heat is lost.",
    bn: "তরল মিশলে তাপমাত্রা হয় আয়তন-ভারিত গড়। কোনো তাপ হারায় না।",
  },
  {
    en: "Solids dissolve when you stir, up to their recorded solubility at 20–25 °C.",
    bn: "নাড়লে কঠিন পদার্থ দ্রবীভূত হয়, ২০–২৫ °C-এর নথিভুক্ত দ্রাব্যতা পর্যন্ত।",
  },
  {
    en: "Ready-made solutions may be stronger than that, as warm or supersaturated ones are. The lab warns you.",
    bn: "তৈরি দ্রবণ এর চেয়ে ঘন হতে পারে, যেমন গরম বা অতিসম্পৃক্ত দ্রবণ। ল্যাব তখন সতর্ক করে।",
  },
  {
    en: "Temperatures stay within 0–100 °C at 1 atm. Freezing, boiling over and melting are not modelled.",
    bn: "তাপমাত্রা ১ atm চাপে ০–১০০ °C-এর মধ্যে থাকে। জমা, উপচে ফোটা ও গলন মডেল করা হয়নি।",
  },
  {
    en: "Evaporating dishes and watch glasses lose 0.2 mL per °C of heating. Other vessels lose nothing.",
    bn: "ইভাপোরেটিং ডিশ ও ওয়াচ গ্লাস প্রতি °C গরমে ০.২ mL হারায়। অন্য পাত্র কিছু হারায় না।",
  },
  {
    en: "Substances react as soon as they meet, until one of them is used up. How fast is not modelled.",
    bn: "পদার্থ একত্র হলেই বিক্রিয়া করে, একটি শেষ না হওয়া পর্যন্ত। কত দ্রুত, তা মডেল করা হয়নি।",
  },
];

function chemical(compoundId: string, locale: Locale): string {
  const rec = resolveSpecies(compoundId);
  if (!rec) return compoundId;
  return locale === "bn" ? (rec.nameBn ?? rec.name) : rec.name;
}

function portion(p: AddSubstancePayload, locale: Locale): string {
  if (p.mode === "solid") return `${formatAmount(p.solidValue ?? 0)} ${p.solidUnit ?? "g"}`;
  const ml = `${formatMl(p.volumeMl ?? 0)} mL`;
  if (p.mode === "liquid") return ml;
  const molar = `${formatAmount(p.concentrationM ?? 0)} M`;
  return locale === "bn" ? `${molar} দ্রবণ, ${ml}` : `${ml} of ${molar} solution`;
}

/** "50 ± 12.5 mL", plus the figure printed on the glass for a burette. */
function describeReading(r: VolumeReading, locale: Locale): string {
  const value = `${formatMl(r.valueMl)} ± ${formatNumber(r.uncertaintyMl, 3)} mL`;
  if (r.scaleMl === undefined) return value;
  const scale = formatMl(r.scaleMl);
  return locale === "bn" ? `${value} (স্কেলে ${scale} mL)` : `${value} (scale mark ${scale} mL)`;
}

const REASON: Record<UndissolvedReason, { en: string; bn: string }> = {
  saturated: { en: "the solution is saturated", bn: "দ্রবণ সম্পৃক্ত" },
  insoluble: { en: "it does not dissolve in water", bn: "এটি পানিতে দ্রবীভূত হয় না" },
  "no-data": { en: "its solubility is not on record", bn: "এর দ্রাব্যতার তথ্য নথিভুক্ত নেই" },
  "no-water": { en: "there is no water to dissolve in", bn: "দ্রবীভূত হওয়ার মতো পানি নেই" },
};

/** Milligram precision, but never "0 g" for something that is there. */
const grams = (g: number) => (g < 0.0005 ? `${formatAmount(g)} g` : `${formatG(g)} g`);

function describeStir(r: OperationRecord, locale: Locale): string {
  const bn = locale === "bn";
  const name = r.item[locale];
  const parts = [
    bn ? `${name} নাড়া হয়েছে, তরল এখন সমসত্ত্ব।` : `Stirred ${name}. The liquid is now homogeneous.`,
  ];
  for (const d of r.outcome.dissolved ?? []) {
    parts.push(
      bn
        ? `${chemical(d.compoundId, locale)} ${grams(d.massG)} দ্রবীভূত হয়েছে।`
        : `${grams(d.massG)} of ${chemical(d.compoundId, locale)} dissolved.`,
    );
  }
  for (const u of r.outcome.undissolved ?? []) {
    parts.push(
      bn
        ? `${chemical(u.compoundId, locale)} ${grams(u.massG)} কঠিন রয়ে গেছে: ${REASON[u.reason].bn}।`
        : `${grams(u.massG)} of ${chemical(u.compoundId, locale)} stayed solid: ${REASON[u.reason].en}.`,
    );
  }
  return parts.join(" ");
}

function describeHeat(r: OperationRecord, locale: Locale): string {
  const bn = locale === "bn";
  const name = r.item[locale];
  const t = `${formatC(r.outcome.temperatureC ?? 0)} °C`;
  const heats = r.op.kind === "heat" ? r.op.deltaC > 0 : null;
  const main =
    heats === null
      ? bn
        ? `${name}-এর তাপমাত্রা ${t} করা হয়েছে।`
        : `Set ${name} to ${t}.`
      : heats
        ? bn
          ? `${name} গরম করা হয়েছে, এখন ${t}।`
          : `Heated ${name} to ${t}.`
        : bn
          ? `${name} ঠান্ডা করা হয়েছে, এখন ${t}।`
          : `Cooled ${name} to ${t}.`;
  const lost = r.outcome.evaporatedMl ?? 0;
  if (lost <= 0) return main;
  return bn
    ? `${main} ${formatMl(lost)} mL বাষ্প হয়ে গেছে।`
    : `${main} ${formatMl(lost)} mL evaporated.`;
}

/** What reacted after the operation, or that the lab does not calculate it. */
function describeReaction({ reaction, notModeled }: OperationOutcome, locale: Locale): string {
  const bn = locale === "bn";
  if (notModeled) {
    return bn
      ? "এগুলো বাস্তবে বিক্রিয়া করে, কিন্তু এই ল্যাবে তা গণনা করা হয় না।"
      : "These react in reality, but this lab does not calculate it.";
  }
  if (!reaction) return "";
  const parts = [
    bn
      ? `বিক্রিয়া হয়েছে: ${reaction.equations.join(", ")}।`
      : `They reacted: ${reaction.equations.join(", then ")}.`,
  ];
  for (const gas of reaction.gases) {
    const amount = `${formatAmount(gas.moles)} mol ${gas.formula}`;
    parts.push(bn ? `${amount} গ্যাস হয়ে বেরিয়ে গেছে।` : `${amount} escaped as gas.`);
  }
  return parts.join(" ");
}

export function describeOperation(r: OperationRecord, locale: Locale): string {
  return [describeHandling(r, locale), describeReaction(r.outcome, locale)].filter(Boolean).join(" ");
}

/** What was moved, mixed, heated or measured. */
function describeHandling(r: OperationRecord, locale: Locale): string {
  const bn = locale === "bn";
  const { op, outcome } = r;
  const item = r.item[locale];
  const target = r.target?.[locale] ?? "";
  const moved = formatMl(outcome.movedMl ?? 0);
  switch (op.kind) {
    case "add": {
      const what = `${chemical(op.substance.compoundId, locale)} (${portion(op.substance, locale)})`;
      const added = bn ? `${item}-এ ${what} যোগ করা হয়েছে।` : `Added ${what} to ${item}.`;
      const warning = bn ? outcome.warningBn : outcome.warning;
      return warning ? `${added} ${warning}` : added;
    }
    case "transfer":
      return bn
        ? `${item} থেকে ${target}-এ ${moved} mL ঢালা হয়েছে।`
        : `Poured ${moved} mL from ${item} into ${target}.`;
    case "combine": {
      const now = `${formatMl(outcome.volumeMl ?? 0)} mL, ${formatC(outcome.temperatureC ?? 0)} °C`;
      return bn
        ? `${item}-এর সবকিছু ${target}-এ একত্র করা হয়েছে। এখন ${now}।`
        : `Combined ${item} into ${target}, now ${now}.`;
    }
    case "stir":
      return describeStir(r, locale);
    case "measure": {
      const value = outcome.reading ? describeReading(outcome.reading, locale) : "";
      return bn ? `${item}-এ আছে ${value}।` : `${item} holds ${value}.`;
    }
    case "heat":
    case "set-temperature":
      return describeHeat(r, locale);
    case "filter": {
      const held: string[] = [];
      if (outcome.residueG) {
        const g = formatNumber(outcome.residueG, 4);
        held.push(bn ? `${g} g অবশিষ্ট` : `residue ${g} g`);
      }
      if (outcome.retainedSolidG) {
        const g = grams(outcome.retainedSolidG);
        held.push(bn ? `${g} অদ্রবীভূত কঠিন` : `${g} of undissolved solid`);
      }
      return bn
        ? `${item} থেকে ${target}-এ ${moved} mL ছাঁকা হয়েছে, ${held.length ? `${held.join(" ও ")} রয়ে গেছে` : "ছাঁকনিতে কিছু থাকেনি"}।`
        : `Filtered ${moved} mL from ${item} into ${target}, ${held.length ? `${held.join(" and ")} stayed behind` : "nothing was held back"}.`;
    }
    case "deliver": {
      const ph = outcome.ph === undefined ? "" : `, pH ${outcome.ph.toFixed(2)}`;
      return bn
        ? `${item} থেকে ${target}-এ ${moved} mL দেওয়া হয়েছে${ph}।`
        : `Delivered ${moved} mL from ${item} into ${target}${ph}.`;
    }
    case "empty": {
      const what = `${formatMl(outcome.discardedMl ?? 0)} mL, ${formatG(outcome.discardedG ?? 0)} g`;
      return bn ? `${item} খালি করা হয়েছে (${what} ফেলা হয়েছে)।` : `Emptied ${item} (${what} discarded).`;
    }
  }
}

/** The text for an operation's result: what it did, or why it was refused. */
export function describeResult(
  result: { record?: OperationRecord; error?: string; errorBn?: string },
  locale: Locale,
): string {
  if (result.record) return describeOperation(result.record, locale);
  return (locale === "bn" ? result.errorBn : undefined) ?? result.error ?? "";
}
