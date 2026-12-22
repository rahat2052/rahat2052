/** Names of bench items: unique per item, and localised unless the user (or a tutorial) named it. */
import type { EquipmentId, LabItem } from "@/domain/types";
import { EQUIPMENT_BY_ID } from "@/data/equipment";

/**
 * Label for a newly placed item. The first beaker is "Beaker (250 mL)", the
 * next "Beaker (250 mL) #2", so two containers can always be told apart. The
 * number is stored with the item and does not shift when another is removed.
 */
export function nextLabel(items: LabItem[], equipmentId: EquipmentId): string {
  const name = EQUIPMENT_BY_ID[equipmentId]?.name ?? equipmentId;
  const numbers = items
    .filter((i) => i.equipmentId === equipmentId && (i.label === name || i.label?.startsWith(`${name} #`)))
    .map((i) => Number(i.label!.slice(name.length + 2)) || 1);
  return numbers.length === 0 ? name : `${name} #${Math.max(...numbers) + 1}`;
}

/** Display name: automatic labels follow the locale, custom ones stay as written. */
export function itemName(item: LabItem, locale: "en" | "bn"): string {
  const rec = EQUIPMENT_BY_ID[item.equipmentId];
  const name = rec?.name ?? item.equipmentId;
  if (!item.label) return locale === "bn" ? (rec?.nameBn ?? name) : name;
  const automatic = item.label === name || item.label.startsWith(`${name} #`);
  if (!automatic || locale === "en" || !rec?.nameBn) return item.label;
  return rec.nameBn + item.label.slice(name.length);
}

export function itemNames(item: LabItem): { en: string; bn: string } {
  return { en: itemName(item, "en"), bn: itemName(item, "bn") };
}
