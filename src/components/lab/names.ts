/**
 * Display name of a bench item. Labels the learner or a set-up chose
 * ("Beaker A") stay as they are; automatic ones follow the interface language,
 * including the number that keeps two equal vessels apart ("… #2").
 */
import { EQUIPMENT_BY_ID } from "@/data/equipment";
import type { LabItem } from "@/domain/types";

export function itemName(item: LabItem, locale: string): string {
  const rec = EQUIPMENT_BY_ID[item.equipmentId];
  if (!rec) return item.label ?? item.equipmentId;
  const label = item.label ?? rec.name;
  if (locale !== "bn" || !rec.nameBn || !label.startsWith(rec.name)) return label;
  const suffix = label.slice(rec.name.length);
  return /^( #\d+)?$/.test(suffix) ? `${rec.nameBn}${suffix}` : label;
}
