import type { EquipmentId, EquipmentRecord } from "@/domain/types";

/**
 * Open-ended workbench equipment library — 15 draggable items
 * (9 liquid-capable containers + 6 bench tools).
 *
 * `graduationStepMl` is the division printed on common glassware of that size
 * (sources: docs/LAB_OPERATIONS.md). Test tubes, dishes, watch glasses and
 * droppers have no scale. Volumetric glassware is never heated, and nothing
 * solid goes into a burette, pipette or dropper.
 */
export const EQUIPMENT: EquipmentRecord[] = [
  /* ---------------- containers ---------------- */
  {
    id: "beaker",
    name: "Beaker (250 mL)",
    nameBn: "বিকার (২৫০ মিলি)",
    capacityMl: 250,
    graduationStepMl: 25,
    supportedActions: ["heat", "stir", "solids"],
    category: "container",
    description: "General-purpose low-form beaker. Heats well, reads volume roughly.",
    instructions: "Use for mixing, heating and rough volume measurement. Use a measuring cylinder for accurate volumes.",
  },
  {
    id: "test-tube",
    name: "Test tube (30 mL)",
    nameBn: "টেস্ট টিউব (৩০ মিলি)",
    capacityMl: 30,
    supportedActions: ["heat", "stir", "solids"],
    category: "container",
    description: "Small reaction vessel for qualitative tests.",
    instructions: "Keep fill below about two-thirds of the tube. Warm gently with the tube angled away from people.",
  },
  {
    id: "conical-flask",
    name: "Conical flask (250 mL)",
    nameBn: "কনিক্যাল ফ্লাস্ক (২৫০ মিলি)",
    capacityMl: 250,
    graduationStepMl: 25,
    supportedActions: ["heat", "stir", "solids"],
    category: "container",
    description: "Erlenmeyer flask — narrow neck minimises splashing while swirling.",
    instructions: "Swirl without a stopper. Ideal for titrations and gas collection over a delivery tube.",
  },
  {
    id: "measuring-cylinder",
    name: "Measuring cylinder (100 mL)",
    nameBn: "মাপকাঠি সিলিন্ডার (১০০ মিলি)",
    capacityMl: 100,
    graduationStepMl: 1,
    supportedActions: ["stir", "solids"],
    category: "container",
    description: "Graduated cylinder for reasonably accurate volume measurement.",
    instructions: "Read the bottom of the meniscus at eye level. Not for heating or titration.",
  },
  {
    id: "watch-glass",
    name: "Watch glass (60 mL)",
    nameBn: "ওয়াচ গ্লাস (৬০ মিলি)",
    capacityMl: 60,
    supportedActions: ["heat", "stir", "solids"],
    category: "container",
    description: "Shallow dish for evaporation, drying and holding small samples.",
    instructions: "Place on a water bath to evaporate gently. Handle with tongs when hot.",
  },
  {
    id: "evaporating-dish",
    name: "Evaporating dish (50 mL)",
    nameBn: "ইভাপোরেটিং ডিশ (৫০ মিলি)",
    capacityMl: 50,
    supportedActions: ["heat", "stir", "solids"],
    category: "container",
    description: "Porcelain dish for evaporating solutions to obtain a residue.",
    instructions: "Heat gently over a burner (with clay triangle in real labs). Do not cool a hot dish suddenly.",
  },
  {
    id: "burette",
    name: "Burette (50 mL)",
    nameBn: "ব্যুরেট (৫০ মিলি)",
    capacityMl: 50,
    graduationStepMl: 0.1,
    supportedActions: [],
    category: "container",
    description: "Graduated delivery tube for titration — delivers variable precise volumes.",
    instructions: "Fill above zero, run out to remove air from the tip, then record the initial reading.",
  },
  {
    id: "dropper",
    name: "Dropper (10 mL)",
    nameBn: "ড্রপার (১০ মিলি)",
    capacityMl: 10,
    supportedActions: [],
    category: "container",
    description: "Drops small liquid volumes. Useful for indicators and slow additions.",
    instructions: "Squeeze the bulb, draw up liquid, then transfer dropwise into the receiving vessel.",
  },
  {
    id: "pipette",
    name: "Pipette (10 mL)",
    nameBn: "পিপেট (১০ মিলি)",
    capacityMl: 10,
    graduationStepMl: 0.1,
    supportedActions: [],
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

/** Bangla descriptions & safe-use guidance shown in the properties panel. */
export const EQUIPMENT_BN: Record<
  string,
  { description: string; instructions: string }
> = {
  beaker: {
    description: "সাধারণ উদ্দেশ্যের নিচু ফর্মের বিকার। ভালো উত্তপ্ত হয়, আয়তন মোটামুটি পড়া যায়।",
    instructions: "মেশান, উত্তপ্ত করা ও আনুমানিক আয়তনের জন্য ব্যবহার করুন। নির্ভুল আয়তনের জন্য মাপকাঠি সিলিন্ডার ব্যবহার করুন।",
  },
  "test-tube": {
    description: "মাত্রাগত মানসম্পন্ন পরীক্ষার জন্য ছোট বিক্রিয়া পাত্র।",
    instructions: "ভরা অংশ প্রায় দুই-তৃতীয়াংশের নিচে রাখুন। নরম উত্তপ্ত করুন — টিউব মানুষ থেকে দূরে ও হেলানো রাখুন।",
  },
  "conical-flask": {
    description: "কনিক্যাল ফ্লাস্ক — সংকীর্ণ গলা ঘোরানোর সময় ছিটাকে কমায়।",
    instructions: "বন্ধ করা অবস্থায় ঘোরাবেন না। টিট্রেশন ও ডেলিভারি টিউবে গ্যাস সংগ্রহে আদর্শ।",
  },
  "measuring-cylinder": {
    description: "যথেষ্ট নির্ভুল আয়তন পড়ার জন্য গ্রেডুয়েটেড সিলিন্ডার।",
    instructions: "চোখের সমান উচ্চতায় মেনিস্কার নিচের প্রান্ত পড়ুন। উত্তপ্ত করা বা টিট্রেশনে ব্যবহার নয়।",
  },
  "watch-glass": {
    description: "বাষ্পীকরণ, শুকানো ও ছোট নমুনা রাখার উপরান্ত কাচ।",
    instructions: "নরম বাষ্পীকরণের জন্য ওয়াটার বাথে রাখুন। গরম হলে কাঁচি দিয়ে তুলুন।",
  },
  "evaporating-dish": {
    description: "দ্রবণ বাষ্পীকরণ করে অবশিষ্টাংশ পাওয়ার পোর্সেলেন ডিশ।",
    instructions: "বার্নারের উপর ধীরে উত্তপ্ত করুন (আসল ল্যাবে ক্লে ট্রায়াঙ্গেলসহ)। গরম ডিশ হঠাৎ ঠান্ডা করবেন না।",
  },
  burette: {
    description: "টিট্রেশনের জন্য গ্রেডুয়েটেড ডেলিভারি টিউব — পরিবর্তনশীল নির্ভুল আয়তন দেয়।",
    instructions: "শূন্যের উপরে ভরুন, টিপে নাকের বাতাস বের করুন, তারপর প্রাথমিক রিডিং নিন।",
  },
  dropper: {
    description: "ছোট তরল আয়তন দেয়। ইঙ্গিতকারী ও ধীরে ধীরে যোগের জন্য উপযোগী।",
    instructions: "বাল্ব চেপে তরল তুলুন, তারপর গ্রহণকারী পাত্রে ফোঁটা ধরে ছাড়ুন।",
  },
  pipette: {
    description: "পরিমাপিত ছোট তরল আয়তন স্থানান্তরের ট্রান্সফার পিপেট।",
    instructions: "চিহ্ন পর্যন্ত তুলুন, তারপর নিঃসরণ করুন। মুখ দিয়ে কখনো পিপেট করবেন না।",
  },
  funnel: {
    description: "ফিল্টার বা সংকীর্ণ গলায় তরল প্রবেশের কনিক্যাল ফানেল।",
    instructions: "ফিল্টারের জন্য কাগজকে কোনে ভাঁজ করুন। ফোঁটা ধরে নামতে দিন — জোর করবেন না।",
  },
  thermometer: {
    description: "তরলের তাপমাত্রার জন্য অ্যালকোহল/পারদধরনের থার্মোমিটার (−১০…১১০ °C)।",
    instructions: "বাল্বটি সম্পূর্ণ তরলে ডুবান। স্থির হওয়ার পর চোখের সমান উচ্চতায় পড়ুন।",
  },
  balance: {
    description: "কঠিন পদার্থ ও পূর্ণ পাত্র ওজনের জন্য ডিজিটাল ব্যালেন্স (৫০০ গ্রাম)।",
    instructions: "আগে খালি পাত্র টেয়ার করুন, তারপর প্রয়োজন অনুযায়ী কঠিন পদার্থ যোগ করুন।",
  },
  burner: {
    description: "গরম শিখা তৈরিকারী বেনসেন গ্যাস বার্নার।",
    instructions: "সমানভাবে ধীরে উত্তপ্ত করুন; কাচ ফাটা এড়াতে শিখা সরান। নীল শিখার জন্য বাতাসের ছিদ্র ঠিক রাখুন।",
  },
  stirrer: {
    description: "পাত্রের উপাদান সমানভাবে মেশানোর ম্যাগনেটিক স্টারিং প্লেট।",
    instructions: "প্লেটের উপর একটি পাত্র রাখে চালু করুন — উপাদান অবিচল ও সমানভাবে মিশ্রিত থাকে।",
  },
  "stirring-rod": {
    description: "হাতে মেশানোর কাচের স্টারিং রড।",
    instructions: "পাত্রের দেয়ালের ধরে ধীরে মেশান — কাচে আঘাত করবেন না।",
  },
};
