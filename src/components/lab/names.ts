/** Names shared by the lab panels. */
import { EQUIPMENT_BY_ID } from "@/data/equipment";
import type { LabItem } from "@/domain/types";

export const CATEGORY_BN: Record<string, string> = {
  all: "সব",
  acid: "অ্যাসিড",
  base: "ভিত্তি",
  salt: "লবণ",
  metal: "ধাতু",
  indicator: "ইঙ্গিতকারী",
  solvent: "দ্রাবক",
  reagent: "বিকারক",
  oxide: "অক্সাইড",
  organic: "অর্গানিক",
  other: "অন্যান্য",
};

export const PHASE_BN: Record<string, string> = {
  solid: "কঠিন",
  liquid: "তরল",
  gas: "গ্যাস",
  unknown: "অজানা",
};

/**
 * Display name of a bench item. Labels the learner or a set-up chose
 * ("Beaker A") stay as they are; automatic ones follow the interface language,
 * including the number that keeps two equal vessels apart ("… #2").
 */
export function itemName(item: LabItem, locale: string): string {
  const rec = EQUIPMENT_BY_ID[item.equipmentId];
  if (!rec) return item.label ?? item.equipmentId;
  const label = item.label ?? rec.name;
  if (locale !== "bn" || !rec.nameBn || !label.startsWith(rec.name)) return label;
  const suffix = label.slice(rec.name.length);
  return /^( #\d+)?$/.test(suffix) ? `${rec.nameBn}${suffix}` : label;
}
