/**
 * Laboratory equipment catalogue (initial coherent set).
 * Capacities and ranges are typical educational glassware values.
 */
import type { EquipmentRecord } from "@/domain/types";

export const EQUIPMENT: EquipmentRecord[] = [
  {
    id: "beaker",
    name: "Beaker (250 mL)",
    nameBn: "বিকার (২৫০ মি.লি.)",
    capacityMl: 250,
    supportedActions: ["select", "move", "add-substance", "transfer", "measure-volume", "stir", "reset"],
    accessibilityLabel: "250 millilitre beaker with approximate volume marks",
  },
  {
    id: "test-tube",
    name: "Test tube (20 mL)",
    nameBn: "টেস্ট টিউব (২০ মি.লি.)",
    capacityMl: 20,
    supportedActions: ["select", "move", "add-substance", "transfer", "heat", "reset"],
    accessibilityLabel: "20 millilitre test tube",
  },
  {
    id: "conical-flask",
    name: "Conical flask (250 mL)",
    nameBn: "কোনাল ফ্লাস্ক (২৫০ মি.লি.)",
    capacityMl: 250,
    supportedActions: ["select", "move", "add-substance", "transfer", "swirl", "reset"],
    accessibilityLabel: "250 millilitre Erlenmeyer conical flask",
  },
  {
    id: "measuring-cylinder",
    name: "Measuring cylinder (100 mL)",
    nameBn: "মাপকাঠি সিলিন্ডার (১০০ মি.লি.)",
    capacityMl: 100,
    measurementRange: "0–100 mL, ±1 mL graduation",
    supportedActions: ["select", "move", "measure-volume", "add-substance", "reset"],
    accessibilityLabel: "100 millilitre measuring cylinder with graduations",
  },
  {
    id: "dropper",
    name: "Dropper / pipette",
    nameBn: "ড্রপার / পাইপেট",
    capacityMl: 2,
    supportedActions: ["select", "move", "add-substance", "transfer", "reset"],
    accessibilityLabel: "Glass dropper transferring approximately 1 millilitre per drop",
  },
  {
    id: "stirring-rod",
    name: "Glass stirring rod",
    nameBn: "কাচের নাড়ানোর কাঠি",
    capacityMl: null,
    supportedActions: ["select", "stir"],
    accessibilityLabel: "Glass stirring rod",
  },
  {
    id: "thermometer",
    name: "Thermometer (0–110 °C)",
    nameBn: "থার্মোমিটার (০–১১০° সে.)",
    capacityMl: null,
    measurementRange: "0–110 °C, ±0.5 °C",
    supportedActions: ["select", "measure-temperature"],
    accessibilityLabel: "Laboratory thermometer measuring 0 to 110 degrees Celsius",
  },
  {
    id: "balance",
    name: "Electronic balance",
    nameBn: "ইলেকট্রনিক ব্যালেন্স",
    capacityMl: null,
    measurementRange: "0–200 g, ±0.01 g",
    supportedActions: ["select", "measure-mass"],
    accessibilityLabel: "Electronic balance measuring 0 to 200 grams",
  },
  {
    id: "funnel",
    name: "Glass funnel",
    nameBn: "কাচের ফানেল",
    capacityMl: null,
    supportedActions: ["select", "transfer"],
    accessibilityLabel: "Glass funnel for filtering or decanting",
  },
];

export const EQUIPMENT_BY_ID: Record<string, EquipmentRecord> = Object.fromEntries(
  EQUIPMENT.map((e) => [e.id, e]),
);
