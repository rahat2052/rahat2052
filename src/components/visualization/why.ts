/**
 * Phase-5 analysis explanation: a bilingual "why this happened" for every
 * matched reaction, keyed on the engine's own reactionType + reactionId —
 * no invented chemistry, only a plain-language reading of what the engine
 * already decided (curated reaction list vs the rule family).
 */
import type { ReactionType, SimulationResult } from "@/domain/types";

export interface WhyText {
  en: string;
  bn: string;
  sourceEn: string;
  sourceBn: string;
}

const WHY: Record<ReactionType, { en: string; bn: string }> = {
  "acid-base-neutralization": {
    en: "An acid donates H⁺ and a base donates OH⁻; the two combine into water, leaving a dissolved salt in solution.",
    bn: "অ্যাসিড H⁺ দেয়, ভিত্তি OH⁻ দেয়; দুটি মিলে পানি হয়, আর দ্রবীভূত লবণ দ্রবণে থাকে।",
  },
  "acid-displacement": {
    en: "The strong acid hands its H⁺ to the anion of the weaker acid, so the weaker acid forms and stays dissolved.",
    bn: "শক্তিশালী অ্যাসিড তার H⁺ দুর্বল অ্যাসিডের অ্যানায়নকে দেয়, তাই দুর্বল অ্যাসিডটি তৈরি হয়ে দ্রবণে থাকে।",
  },
  precipitation: {
    en: "The paired ions exceed the solubility product (Ksp), so an insoluble solid settles out of the solution.",
    bn: "আয়ন দুটির গুণফল দ্রাবণীয়তার গুণফল (Ksp) ছাড়িয়ে যায়, তাই অদ্রবণীয় ঘন পদার্থ দ্রবণ থেকে বেরিয়ে পড়ে।",
  },
  "metal-acid": {
    en: "The metal sits above hydrogen in the activity series, so it displaces H⁺ from the acid and releases H₂ gas.",
    bn: "ধাতুটি অ্যাক্টিভিটি সিরিজে হাইড্রোজেনের উপরে — তাই অ্যাসিড থেকে H⁺ সরিয়ে H₂ গ্যাস বের হয়।",
  },
  "single-displacement": {
    en: "A more reactive metal displaces the less reactive metal from its dissolved salt (activity series).",
    bn: "বেশি প্রতিক্রিয়াশীল ধাতু কম প্রতিক্রিয়াশীল ধাতুকে তার দ্রবীভূত লবণ থেকে সরিয়ে দেয় (অ্যাক্টিভিটি সিরিজ)।",
  },
  "gas-evolution": {
    en: "Carbonate meets acid: the unstable intermediate breaks down and CO₂ gas escapes from the solution.",
    bn: "কার্বনেট অ্যাসিডের সঙ্গে মিলে অস্থায়ী মধ্যবর্তী পদার্থ ভেঙে CO₂ গ্যাস দ্রবণ থেকে উৎসর্গ হয়।",
  },
  synthesis: {
    en: "Two substances combine into a single product — the engine reports the balanced equation for this registered combination.",
    bn: "দুটি পদার্থ মিলে একটিমাত্র উৎপাদন তৈরি হয় — নিবন্ধিত এই সমন্বয়ের সমতোল সমীকরণ ইঞ্জিন দেখায়।",
  },
  decomposition: {
    en: "One compound breaks down into simpler products under the modeled conditions.",
    bn: "মডেল করা শর্তে একটি যৌগ সহজ উৎপাদনে ভেঙে যায়।",
  },
  redox: {
    en: "Electrons transfer between the partners (oxidation and reduction) along the registered pathway.",
    bn: "নিবন্ধিত পথ ধরে অংশীদারদের মধ্যে ইলেকট্রন স্থানান্তর হয় (জারণ ও বিজারণ)।",
  },
};

/** Source line: curated list vs rule engine, read off the engine's own ids. */
function sourceOf(result: SimulationResult): { en: string; bn: string } {
  if (result.reactionId?.startsWith("rule-")) {
    return {
      en: "Matched by: the rule engine (solubility, activity series, acid–base rules).",
      bn: "মিল পাওয়া গেছে: রুল ইঞ্জিন থেকে (দ্রাবণীয়তা, অ্যাক্টিভিটি সিরিজ, অ্যাসিড–ভিত্তি নিয়ম)।",
    };
  }
  return {
    en: "Matched by: the curated reaction list.",
    bn: "মিল পাওয়া গেছে: সুনির্ধারিত বিক্রিয়া তালিকা থেকে।",
  };
}

/**
 * Why-block text for a matched reaction, or null when nothing matched
 * (no-reaction / not-modeled keep their own honest copy instead).
 */
export function reactionWhy(result: SimulationResult): WhyText | null {
  if (!result.balancedEquation || !result.reactionType) return null;
  const why = WHY[result.reactionType];
  if (!why) return null;
  const source = sourceOf(result);
  return { ...why, sourceEn: source.en, sourceBn: source.bn };
}
