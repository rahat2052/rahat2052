import type { EquipmentId, EquipmentRecord } from "@/domain/types";

/**
 * Open-ended workbench equipment library — 15 draggable items
 * (9 liquid-capable containers + 6 bench tools).
 */
export const EQUIPMENT: EquipmentRecord[] = [
  /* ---------------- containers ---------------- */
  {
    id: "beaker",
    name: "Beaker (250 mL)",
    nameBn: "বিকার (২৫০ মিলি)",
    capacityMl: 250,
    graduationStepMl: 100,
    category: "container",
    description: "General-purpose low-form beaker. Heats well, reads volume roughly.",
    instructions: "Use for mixing, heating and rough volume measurement. Use a measuring cylinder for accurate volumes.",
  },
  {
    id: "test-tube",
    name: "Test tube (30 mL)",
    nameBn: "টেস্ট টিউব (৩০ মিলি)",
    capacityMl: 30,
    graduationStepMl: 10,
    category: "container",
    description: "Small reaction vessel for qualitative tests.",
    instructions: "Keep fill below about two-thirds of the tube. Warm gently with the tube angled away from people.",
  },
  {
    id: "conical-flask",
    name: "Conical flask (250 mL)",
    nameBn: "কনিক্যাল ফ্লাস্ক (২৫০ মিলি)",
    capacityMl: 250,
    graduationStepMl: 100,
    category: "container",
    description: "Erlenmeyer flask — narrow neck minimises splashing while swirling.",
    instructions: "Swirl without a stopper. Ideal for titrations and gas collection over a delivery tube.",
  },
  {
    id: "measuring-cylinder",
    name: "Measuring cylinder (100 mL)",
    nameBn: "মাপকাঠি সিলিন্ডার (১০০ মিলি)",
    capacityMl: 100,
    graduationStepMl: 10,
    category: "container",
    description: "Graduated cylinder for reasonably accurate volume measurement.",
    instructions: "Read the bottom of the meniscus at eye level. Not for heating or titration.",
  },
  {
    id: "watch-glass",
    name: "Watch glass (60 mL)",
    nameBn: "ওয়াচ গ্লাস (৬০ মিলি)",
    capacityMl: 60,
    graduationStepMl: 30,
    category: "container",
    description: "Shallow dish for evaporation, drying and holding small samples.",
    instructions: "Place on a water bath to evaporate gently. Handle with tongs when hot.",
  },
  {
    id: "evaporating-dish",
    name: "Evaporating dish (50 mL)",
    nameBn: "ইভাপোরেটিং ডিশ (৫০ মিলি)",
    capacityMl: 50,
    graduationStepMl: 25,
    category: "container",
    description: "Porcelain dish for evaporating solutions to obtain a residue.",
    instructions: "Heat gently over a burner (with clay triangle in real labs). Do not cool a hot dish suddenly.",
  },
  {
    id: "burette",
    name: "Burette (50 mL)",
    nameBn: "ব্যুরেট (৫০ মিলি)",
    capacityMl: 50,
    graduationStepMl: 1,
    category: "container",
    description: "Graduated delivery tube for titration — delivers variable precise volumes.",
    instructions: "Fill above zero, run out to remove air from the tip, then record the initial reading.",
  },
  {
    id: "dropper",
    name: "Dropper (10 mL)",
    nameBn: "ড্রপার (১০ মিলি)",
    capacityMl: 10,
    graduationStepMl: 5,
    category: "container",
    description: "Drops small liquid volumes. Useful for indicators and slow additions.",
    instructions: "Squeeze the bulb, draw up liquid, then transfer dropwise into the receiving vessel.",
  },
  {
    id: "pipette",
    name: "Pipette (10 mL)",
    nameBn: "পিপেট (১০ মিলি)",
    capacityMl: 10,
    graduationStepMl: 1,
    category: "container",
    description: "Transfer pipette for measured small liquid volumes.",
    instructions: "Draw liquid to the mark, then dispense into the receiving vessel. Never mouth-pipette.",
  },

  /* ---------------- tools ---------------- */
  {
    id: "funnel",
    capacityMl: null,
    name: "Funnel (30 mm)",
    nameBn: "ফানেল (৩০ মিমি)",
    category: "tool",
    description: "Conical funnel for filtering or guiding liquids into narrow necks.",
    instructions: "For filtering, fold the paper into a cone. Let the liquid drip — do not force.",
  },
  {
    id: "thermometer",
    capacityMl: null,
    name: "Thermometer (−10…110 °C)",
    nameBn: "থার্মোমিটার (−১০…১১০ °C)",
    category: "tool",
    description: "Alcohol/mercury-style thermometer for liquid temperatures.",
    instructions: "Place the bulb fully in the liquid. Read at eye level after the value settles.",
  },
  {
    id: "balance",
    capacityMl: null,
    name: "Laboratory balance (500 g)",
    nameBn: "ল্যাবরেটরি ব্যালেন্স (৫০০ গ্রাম)",
    category: "tool",
    description: "Digital balance for weighing solids and full containers.",
    instructions: "Tare with the empty container first, then add solid until the reading matches.",
  },
  {
    id: "burner",
    capacityMl: null,
    name: "Bunsen burner",
    nameBn: "বেনসেন বার্নার",
    category: "tool",
    description: "Gas burner producing a hot flame for heating vessels.",
    instructions: "Heat gently and evenly; move the flame to avoid cracking glass. Keep the air hole adjusted for a blue flame.",
  },
  {
    id: "stirrer",
    capacityMl: null,
    name: "Magnetic stirrer",
    nameBn: "ম্যাগনেটিক স্টারার",
    category: "tool",
    description: "Motorised stirring plate that mixes a vessel's contents evenly.",
    instructions: "Place one container on the plate and switch it on to keep contents homogeneous.",
  },
  {
    id: "stirring-rod",
    capacityMl: null,
    name: "Stirring rod",
    nameBn: "স্টারিং রড",
    category: "tool",
    description: "Glass rod for manual stirring.",
    instructions: "Stir gently against the vessel wall; do not strike the glass.",
  },
];

export const EQUIPMENT_BY_ID: Record<string, EquipmentRecord> = Object.fromEntries(
  EQUIPMENT.map((e) => [e.id, e]),
) as Record<string, EquipmentRecord>;

/** Equipment that can hold (and transfer) liquids. */
export function isContainer(equipmentId: EquipmentId): boolean {
  const rec = EQUIPMENT_BY_ID[equipmentId];
  return !!rec && rec.category === "container" && (rec.capacityMl ?? 0) > 0;
}
