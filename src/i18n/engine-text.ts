/**
 * Bangla readings of engine labels that stay English in SimulationResult
 * (tests and reports keep the English data). Analysis UI maps them here.
 */

const LABELS: Record<string, string> = {
  "Limiting reagent": "সীমিত বিকারক",
  "Extent of reaction ξ": "বিক্রিয়ার মাত্রা ξ",
  "Heat released": "মুক্ত তাপ",
  "Temperature rise ΔT": "তাপমাত্রা বৃদ্ধি ΔT",
  "Moles of each species after reaction": "বিক্রিয়ার পর প্রতিটি প্রজাতির মোল",
};

const REACTION_TYPE: Record<string, string> = {
  "acid-base-neutralization": "অ্যাসিড–ক্ষার নিউট্রালাইজেশন",
  "acid-displacement": "অ্যাসিড সরণ",
  precipitation: "অবক্ষেপণ",
  "metal-acid": "ধাতু–অ্যাসিড",
  "single-displacement": "একক সরণ",
  "gas-evolution": "গ্যাস উৎপাদন",
  synthesis: "সংশ্লেষণ",
  decomposition: "বিয়োজন",
  redox: "জারণ–বিজারণ",
};

const STATUS: Record<string, string> = {
  validated: "যাচাইকৃত",
  "educational-approximation": "শিক্ষামূলক আনুমানিক",
  "no-reaction": "কোনো বিক্রিয়া নেই",
  "not-modeled": "মডেল করা হয়নি",
};

const LIMITATIONS: Array<[RegExp | string, string]> = [
  [
    "Only CaO + H2O is modeled among oxide hydrations",
    "অক্সাইড হাইড্রেশনের মধ্যে শুধু CaO + H2O মডেল করা; CO2 + পানি ও অন্য অক্সাইড মডেল করা হয়নি।",
  ],
  [
    "The solid product then dissolves up to the recorded solubility of Ca(OH)2.",
    "কঠিন উৎপাদ তারপর Ca(OH)2-এর নথিভুক্ত দ্রাব্যতা পর্যন্ত দ্রবীভূত হয়।",
  ],
  [
    "Enthalpy from ΔHf° (CRC)",
    "এনথালপি ΔHf° (CRC) থেকে: CaO −৬৩৫.১, H2O(l) −২৮৫.৮, Ca(OH)2(s) −৯৮৬.১ kJ/mol।",
  ],
  [
    "Oxide pathways are not implemented",
    "অক্সাইড পথ এই রিলিজে নেই; ইঞ্জিন অনুমান না করে not-modeled জানায়।",
  ],
  [
    "Reaction not covered by the curated registry or the rule engine",
    "তালিকাভুক্ত রেজিস্ট্রি বা রুল ইঞ্জিন এই বিক্রিয়া কভার করে না — কোনো উৎপাদ/ফল রিপোর্ট করা হয় না।",
  ],
  [
    "This combination is known to react in a real lab, but its pathway is not implemented",
    "বাস্তব ল্যাবে এই সমন্বয় বিক্রিয়া করে, কিন্তু এই রিলিজে সেই পথ নেই — অনুমান করা হয় না।",
  ],
  [
    "pH not modeled for this composition",
    "এই গঠনের জন্য pH মডেল করা হয়নি।",
  ],
  [
    "Precipitation enthalpy is not modeled",
    "অবক্ষেপণের এনথালপি মডেল করা হয়নি, তাই তাপমাত্রা পরিবর্তন নেই।",
  ],
  [
    "Reaction kinetics, passivation layers, and surface area are not modeled",
    "গতিবিদ্যা, প্যাসিভেশন স্তর ও পৃষ্ঠতল মডেল করা হয়নি — শুধু সম্পূর্ণ পরিমাণ।",
  ],
  [
    "Mixtures with more than one weak acid–base pair are reported as not modeled",
    "একাধিক দুর্বল অ্যাসিড–ক্ষার জোড়া থাকলে not modeled বলা হয়।",
  ],
  [
    "Temperature dependence of Ka/Kb and Kw is not modeled",
    "Ka/Kb ও Kw-এর তাপমাত্রা নির্ভরতা মডেল করা হয়নি।",
  ],
  [
    "Hydrates, polymorphs, and co-precipitation are not modeled.",
    "হাইড্রেট, পলিমর্ফ ও সহ-অবক্ষেপণ মডেল করা হয়নি।",
  ],
];

export function engineLabelBn(label: string): string {
  if (LABELS[label]) return LABELS[label];
  if (label.startsWith("Initial ")) return `প্রাথমিক ${label.slice("Initial ".length)}`;
  return label;
}

export function reactionTypeBn(type: string): string {
  return REACTION_TYPE[type] ?? type;
}

export function validationStatusBn(status: string): string {
  return STATUS[status] ?? status;
}

export function limitationBn(text: string): string {
  for (const [key, bn] of LIMITATIONS) {
    if (typeof key === "string" ? text.includes(key) : key.test(text)) return bn;
  }
  return text;
}

export function methodBn(method: string): string {
  if (method.includes("Henderson")) return "হেন্ডারসন–হাসেলবালখ: pH = pKa + log([A⁻]/[HA])";
  if (method.includes("strong acid") || method.includes("Strong acid")) return "শক্তিশালী অ্যাসিডের pH (−log₁₀[H⁺], পানির স্বয়ং-আয়নীকরণসহ প্রয়োজনে)";
  if (method.includes("strong base") || method.includes("Strong base")) return "শক্তিশালী ক্ষারের pH (14 + log₁₀[OH⁻], পানির স্বয়ং-আয়নীকরণসহ প্রয়োজনে)";
  if (method.includes("adiabatic")) return "অ্যাডিয়াবেটিক তাপ হিসাব (ΔH ও তাপধারণক্ষমতা থেকে)";
  return method;
}
