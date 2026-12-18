#!/usr/bin/env node
/**
 * Generates src/data/elements.ts from data/raw/PeriodicTableJSON.json
 * Source: https://github.com/Bowserinator/Periodic-Table-JSON (CC BY-SA 3.0),
 * which aggregates Wikipedia periodic table data (retrieved 2026-12-18).
 *
 * Only factual numeric/structural fields are carried over. Bangla names are
 * authored separately (see NAME_BN map below) and left null when unsure.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const raw = JSON.parse(readFileSync(join(root, "data/raw/PeriodicTableJSON.json"), "utf8"));

/** Bangla element names (standard Bangla textbook usage). null = not confidently authored. */
const NAME_BN = {
  H: "হাইড্রোজেন", He: "হিলিয়াম", Li: "লিথিয়াম", Be: "বেরিলিয়াম", B: "বোরন",
  C: "কার্বন", N: "নাইট্রোজেন", O: "অক্সিজেন", F: "ফ্লোরিন", Ne: "নিয়ন",
  Na: "সোডিয়াম", Mg: "ম্যাগনেসিয়াম", Al: "অ্যালুমিনিয়াম", Si: "সিলিকন", P: "ফসফোরাস",
  S: "সালফার", Cl: "ক্লোরিন", Ar: "আর্গন", K: "পটাশিয়াম", Ca: "ক্যালসিয়াম",
  Sc: "স্ক্যানডিয়াম", Ti: "টাইটানিয়াম", V: "ভ্যানাডিয়াম", Cr: "ক্রোমিয়াম", Mn: "ম্যাঙ্গানিজ",
  Fe: "আয়রন", Co: "কোবাল্ট", Ni: "নিকেল", Cu: "কপার", Zn: "জিংক",
  Ga: "গ্যালিয়াম", Ge: "জার্ম্যানিয়াম", As: "আর্সেনিক", Se: "সেলেনিয়াম", Br: "ব্রোমিন",
  Kr: "ক্রিপ্টন", Rb: "রুবিডিয়াম", Sr: "স্ট্রনশিয়াম", Y: "ইট্রিয়াম", Zr: "জিরকোনিয়াম",
  Nb: "নাইওবিয়াম", Mo: "মলিবডিনাম", Tc: "টেকনেশিয়াম", Ru: "রুথেনিয়াম", Rh: "রোডিয়াম",
  Pd: "প্যালাডিয়াম", Ag: "সিলভার", Cd: "ক্যাডমিয়াম", In: "ইনডিয়াম", Sn: "টিন",
  Sb: "অ্যান্টিমনি", Te: "টেলুরিয়াম", I: "আয়োডিন", Xe: "জেনন", Cs: "সিজিয়াম",
  Ba: "বেরিয়াম", La: "ল্যানথানাম", Ce: "সিরিয়াম", Pr: "প্রাসিওডিমিয়াম", Nd: "নিওডিমিয়াম",
  Pm: "প্রোমেথিয়াম", Sm: "স্যামেরিয়াম", Eu: "ইউরোপিয়াম", Gd: "গ্যাডোলিনিয়াম", Tb: "টার্বিয়াম",
  Dy: "ডিসপ্রোসিয়াম", Ho: "হোলমিয়াম", Er: "এরবিয়াম", Tm: "থুলিয়াম", Yb: "ইটারবিয়াম",
  Lu: "লুটেশিয়াম", Hf: "হাফনিয়াম", Ta: "ট্যানটালাম", W: "টাংস্টেন", Re: "রিনিয়াম",
  Os: "ওসমিয়াম", Ir: "ইরিডিয়াম", Pt: "প্ল্যাটিনাম", Au: "গোল্ড", Hg: "পারদ",
  Tl: "থ্যালিয়াম", Pb: "লেড", Bi: "বিসমাস", Po: "পোলোনিয়াম", At: "অ্যাস্টাটিন",
  Rn: "রেডন", Fr: "ফ্র্যানশিয়াম", Ra: "রেডিয়াম", Ac: "অ্যাক্টিনিয়াম", Th: "থোরিয়াম",
  Pa: "প্রোট্যাক্টিনিয়াম", U: "ইউরেনিয়াম", Np: "নেপচুনিয়াম", Pu: "প্লুটোনিয়াম", Am: "অ্যামেরিশিয়াম",
  Cm: "ক্যুরিয়াম", Bk: "বারকিলিয়াম", Cf: "ক্যালিফোরনিয়াম", Es: "আইনস্টেইনিয়াম", Fm: "ফার্মিয়াম",
  Md: "মেন্ডেলিভিয়াম", No: "নোবেলিয়াম", Lr: "লরেনশিয়াম", Rf: "রাদারফোর্ডিয়াম", Db: "ডুবনিয়াম",
  Sg: "সিবোর্গিয়াম", Bh: "বোরিয়াম", Hs: "হ্যাসিয়াম", Mt: "মিটনেরিয়াম", Ds: "ডার্মস্ট্যাটিয়াম",
  Rg: "রোজেনজেনিয়াম", Cn: "কোপারনিশিয়াম", Nh: "নিহোনিয়াম", Fl: "ফ্লেরোভিয়াম", Mc: "মসকোভিয়াম",
  Lv: "লিভারমোরিয়াম", Ts: "টেনেসিন", Og: "ওগানেসন",
};

const CATEGORY_MAP = {
  "alkali metal": "alkali-metal",
  "alkaline earth metal": "alkaline-earth-metal",
  "transition metal": "transition-metal",
  "post-transition metal": "post-transition-metal",
  metalloid: "metalloid",
  "diatomic nonmetal": "nonmetal",
  "polyatomic nonmetal": "nonmetal",
  "noble gas": "noble-gas",
  lanthanide: "lanthanide",
  actinide: "actinide",
};
function mapCategory(cat) {
  if (!cat) return "unknown";
  if (CATEGORY_MAP[cat]) return CATEGORY_MAP[cat];
  if (cat.startsWith("unknown")) return "unknown";
  return "unknown";
}

const PHASE_MAP = { Solid: "solid", Liquid: "liquid", Gas: "gas", Synthetic: "unknown" };

function numOrNull(v) {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const m = String(v).match(/^-?\d+(\.\d+)?$/);
  return m ? Number(v) : null;
}

const elements = raw.elements
  .filter((e) => e.number >= 1 && e.number <= 118)
  .map((e) => ({
    z: e.number,
    symbol: e.symbol,
    nameEn: e.name,
    nameBn: NAME_BN[e.symbol] ?? null,
    atomicMass: numOrNull(e.atomic_mass),
    atomicMassDisplay:
      typeof e.atomic_mass === "string" ? e.atomic_mass : String(e.atomic_mass),
    category: mapCategory(e.category),
    group: numOrNull(e.group),
    period: numOrNull(e.period),
    xpos: numOrNull(e.wxpos ?? e.xpos),
    ypos: numOrNull(e.wypos ?? e.ypos),
    phase: PHASE_MAP[e.phase] ?? "unknown",
    electronegativity: numOrNull(e.electronegativity_pauling),
    meltK: numOrNull(e.melt),
    boilK: numOrNull(e.boil),
    densityGcm3: numOrNull(e.density_g_cm3 ?? e.density),
    electronConfiguration: e.electron_configuration ?? null,
    electronConfigurationSemantic: e.electron_configuration_semantic ?? null,
    shells: Array.isArray(e.shells) ? e.shells : null,
    cpkHex: typeof e["cpk-hex"] === "string" ? `#${e["cpk-hex"]}` : null,
  }))
  .sort((a, b) => a.z - b.z);

if (elements.length !== 118) {
  console.error(`Expected 118 elements, got ${elements.length}`);
  process.exit(1);
}

const header = `// GENERATED FILE — do not edit by hand.
// Source: Bowserinator/Periodic-Table-JSON (CC BY-SA 3.0), aggregating Wikipedia
// periodic-table data. Retrieved 2026-12-18. Raw copy: data/raw/PeriodicTableJSON.json
// Bangla names (nameBn) authored for this project; null where not provided.
// Numeric fields are carried over as published; null means "not available in source".
import type { ElementRecord } from "@/domain/types";

export const ELEMENTS: ElementRecord[] = `;

const body = JSON.stringify(elements, null, 2);

const out = `${header}${body};

export const ELEMENT_BY_SYMBOL: Record<string, ElementRecord> = Object.fromEntries(
  ELEMENTS.map((e) => [e.symbol, e]),
);

export const ELEMENT_BY_Z: Record<string, ElementRecord> = Object.fromEntries(
  ELEMENTS.map((e) => [String(e.z), e]),
);
`;

mkdirSync(join(root, "src/data"), { recursive: true });
writeFileSync(join(root, "src/data/elements.ts"), out);
console.log(`Wrote src/data/elements.ts with ${elements.length} elements (${out.length} bytes).`);
