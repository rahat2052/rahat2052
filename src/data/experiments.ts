/**
 * Experiment library templates — chemistry (initial release).
 *
 * The seven guided templates cover every modeled chemistry rule family;
 * starter outcomes are pinned in tests/unit/experiments.test.ts. The original
 * four demonstrations are validated against
 * balanced equations in tests (see tests/unit/experiments.test.ts).
 * Physics and biology templates are intentionally absent: those engines
 * are planned, not implemented.
 */
import type { ExperimentTemplate } from "@/domain/types";

export const EXPERIMENTS: ExperimentTemplate[] = [
  {
    id: "exp-hcl-naoh",
    version: 1,
    title: "Neutralization: HCl + NaOH",
    titleBn: "নিউট্রালাইজেশন: HCl + NaOH",
    discipline: "chemistry",
    learningObjective:
      "Understand strong acid–strong base neutralization: see that moles of H⁺ and OH⁻ combine 1:1 to form water, and that the resulting salt solution is neutral (pH 7 at 25 °C) at the equivalence point.",
    learningObjectiveBn:
      "শক্ত অম্ল–শক্ত ক্ষারের নিউট্রালাইজেশন বোঝা: H⁺ এবং OH⁻ পরমাণু ১:১ অনুপাতে জল তৈরি করে এবং সমতুল্য বিন্দুতে লবণের দ্রবণ নিউট্রাল (২৫° সে. তাপমাত্রায় pH ৭) হয়।",
    difficulty: "beginner",
    requiredChemicals: ["hcl", "naoh"],
    requiredEquipment: ["beaker", "thermometer", "measuring-cylinder", "stirring-rod"],
    defaultAmounts: {
      hcl: { value: 50, unit: "mL" },
      naoh: { value: 50, unit: "mL" },
    },
    // Validated starter input (see tests/unit/experiments.test.ts):
    // 50 mL × 0.1 M = 0.005 mol each; total volume 100 mL.
    defaultInput: [
      {
        compoundId: "hcl",
        amount: { value: 0.005, unit: "mol" },
        concentration: { value: 0.1, unit: "M" },
        phase: "aqueous",
      },
      {
        compoundId: "naoh",
        amount: { value: 0.005, unit: "mol" },
        concentration: { value: 0.1, unit: "M" },
        phase: "aqueous",
      },
    ],
    defaultTotalVolumeMl: 100,
    supportedConditions: [
      "0.1 M HCl aqueous solution",
      "0.1 M NaOH aqueous solution",
      "Initial temperature 25 °C",
      "Stirred, open beaker at 1 atm",
    ],
    steps: [
      {
        instruction: "Place the beaker on the bench and add 50 mL of 0.1 M HCl using the measuring cylinder.",
        instructionBn: "বেঞ্চে বিকার রেখে মাপকাঠি সিলিন্ডার দিয়ে ৫০ মি.লি. ০.১ M HCl যোগ করুন।",
        expected: "Colorless acidic solution in the beaker; pH meter would read ≈ 1.",
      },
      {
        instruction: "Record the initial temperature with the thermometer.",
        instructionBn: "থার্মোমিটার দিয়ে প্রাথমিক তাপমাত্রা নির্ণয় করুন।",
        expected: "≈ 25 °C.",
      },
      {
        instruction: "Add 50 mL of 0.1 M NaOH slowly while stirring.",
        instructionBn: "নাড়ানোর সাথে সাথে ধীরে ধীরে ৫০ মি.লি. ০.১ M NaOH যোগ করুন।",
        expected: "No visible change (both solutions and the product are colorless).",
      },
      {
        instruction: "Stir gently and record the final temperature.",
        instructionBn: "হালকা নাড়িয়ে চূড়ান্ত তাপমাত্রা নির্ণয় করুন।",
        expected: "Temperature rises by roughly 0.7 °C (adiabatic model); pH ≈ 7.",
      },
      {
        instruction: "Switch to the Analysis view to inspect the balanced equation and calculations.",
        instructionBn: "সমতুল্র সমীকরণ ও গণনা দেখতে অ্যানালাইসিস ভিউতে যান।",
      },
    ],
    reactionId: "hcl-naoh-neutralization",
    expectedObservations: [
      "Solution stays colorless throughout.",
      "Temperature rises slightly (exothermic neutralization).",
      "Final pH ≈ 7 at the equivalence point (equal moles mixed).",
    ],
    expectedObservationsBn: [
      "সম্পূর্ণ প্রক্রিয়ায় দ্রবণ বর্ণহীন থাকে।",
      "তাপমাত্রা সামান্য বাড়ে (এক্সোথার্মিক নিউট্রালাইজেশন)।",
      "সমতুল্য বিন্দুতে চূড়ান্ত pH ≈ ৭।",
    ],
    explanation:
      "Hydrochloric acid and sodium hydroxide are both strong electrolytes: they fully dissociate in water. Mixing equal moles neutralizes all H⁺ with OH⁻ to give water, leaving Na⁺ and Cl⁻ as spectator ions. The solution is therefore neutral (pH 7 at 25 °C), and the reaction releases 57.1 kJ of heat per mole of water formed.",
    explanationBn:
      "হাইড্রোক্লোরিক অ্যাসিড ও সোডিয়াম হাইড্রক্সাইড উভয়ই শক্ত ইলেক্ট্রোলাইট: পানিতে সম্পূর্ণ বিয়োজিত হয়। সমমাত্রার মিশ্রণে সব H⁺ এর সাথে OH⁻ প্রতিক্রিয়া করে জল তৈরি করে, Na⁺ ও Cl⁻ প্রতিযোগী আয়ন হিসেবে থাকে। তাই দ্রবণ নিউট্রাল (২৫° সে.-এ pH ৭) এবং প্রতি মোল জল গঠনে ৫৭.১ কিলোজুল তাপ নিঃসৃত হয়।",
    safetyNote:
      "Virtual demonstration only. In a real laboratory, concentrated HCl and NaOH cause severe burns; dilute solutions still require goggles, gloves, and fume awareness.",
    safetyNoteBn:
      "শুধুমাত্র ভার্চুয়াল প্রদর্শন। বাস্তব ল্যাবে ঘন HCl ও NaOH মারাত্মক ক্ষয় ঘটায়; পাতলা দ্রবণেও চশমা ও দস্তানা বাধ্যতামূলক।",
    modelLimitations: [
      "Temperature rise assumes adiabatic mixing (no heat loss to beaker/air).",
      "Reaction kinetics are not modeled.",
      "Activity coefficients ignored (valid ≲ 0.1 M).",
      "pH computed at 25 °C only (Kw temperature dependence ignored).",
    ],
    sources: ["s1-crc-handbook", "s2-iupac-goldbook", "s3-rsc-chemedu"],
    quiz: [
      {
        question: "At the equivalence point of 0.1 M HCl mixed with 0.1 M NaOH (equal volumes), what is the pH at 25 °C?",
        questionBn: "০.১ M HCl এবং ০.১ M NaOH (সমান আয়তন) মিশ্রণের সমতুল্য বিন্দুতে ২৫° সে.-এ pH কত?",
        options: ["≈ 1", "≈ 7", "≈ 13", "≈ 0"],
        optionsBn: ["≈ ১", "≈ ৭", "≈ ১৩", "≈ ০"],
        answerIndex: 1,
        explanation:
          "Equal moles of strong acid and strong base fully neutralize each other, leaving a neutral NaCl solution: pH 7 at 25 °C.",
        explanationBn:
          "সমমাত্রার শক্ত অম্ল ও শক্ত ক্ষার পরস্পরকে পুরোপুরি নিউট্রালাইজ করে, নিউট্রাল NaCl দ্রবণ থাকে: ২৫° সে.-এ pH ৭।",
      },
      {
        question: "Which ions are spectator ions in this reaction?",
        questionBn: "এই প্রতিক্রিয়ায় কোন আয়নগুলো প্রতিযোগী (spectator) আয়ন?",
        options: ["H⁺ and OH⁻", "Na⁺ and Cl⁻", "H⁺ and Cl⁻", "Na⁺ and OH⁻"],
        optionsBn: ["H⁺ ও OH⁻", "Na⁺ ও Cl⁻", "H⁺ ও Cl⁻", "Na⁺ ও OH⁻"],
        answerIndex: 1,
        explanation:
          "Na⁺ and Cl⁻ appear unchanged on both sides of the net ionic equation; they do not participate in bond making/breaking.",
        explanationBn:
          "নেট আয়নিক সমীকরণের উভয় পাশে Na⁺ ও Cl⁻ অপরিবর্তিত থাকে; তারা বন্ধন তৈরি/ভাঙনে অংশ নেয় না।",
      },
    ],
  },
  {
    id: "exp-h2so4-naoh",
    version: 1,
    title: "Neutralization: H₂SO₄ + NaOH",
    titleBn: "নিউট্রালাইজেশন: H₂SO₄ + NaOH",
    discipline: "chemistry",
    learningObjective:
      "Apply stoichiometry to a diprotic acid: one mole of H₂SO₄ neutralizes two moles of NaOH, producing two moles of water.",
    learningObjectiveBn:
      "দ্বিমুখী অম্লের স্টোয়িওমিট্রি প্রয়োগ: এক মোল H₂SO₄ দুই মোল NaOH নিউট্রালাইজ করে দুই মোল জল তৈরি করে।",
    difficulty: "beginner",
    requiredChemicals: ["h2so4", "naoh"],
    requiredEquipment: ["conical-flask", "measuring-cylinder", "thermometer", "dropper"],
    defaultAmounts: {
      h2so4: { value: 25, unit: "mL" },
      naoh: { value: 50, unit: "mL" },
    },
    // Validated starter input: 25 mL × 0.1 M = 0.0025 mol H2SO4;
    // 50 mL × 0.1 M = 0.005 mol NaOH; total volume 75 mL.
    defaultInput: [
      {
        compoundId: "h2so4",
        amount: { value: 0.0025, unit: "mol" },
        concentration: { value: 0.1, unit: "M" },
        phase: "aqueous",
      },
      {
        compoundId: "naoh",
        amount: { value: 0.005, unit: "mol" },
        concentration: { value: 0.1, unit: "M" },
        phase: "aqueous",
      },
    ],
    defaultTotalVolumeMl: 75,
    supportedConditions: [
      "0.1 M H2SO4 aqueous solution",
      "0.1 M NaOH aqueous solution",
      "Initial temperature 25 °C",
      "Stirred, open flask at 1 atm",
    ],
    steps: [
      {
        instruction: "Add 25 mL of 0.1 M H2SO4 to the conical flask.",
        instructionBn: "কোনাল ফ্লাস্কে ২৫ মি.লি. ০.১ M H₂SO₄ যোগ করুন।",
        expected: "Colorless solution.",
      },
      {
        instruction: "Record the initial temperature.",
        instructionBn: "প্রাথমিক তাপমাত্রা নির্ণয় করুন।",
        expected: "≈ 25 °C.",
      },
      {
        instruction: "Add 50 mL of 0.1 M NaOH dropwise while swirling.",
        instructionBn: "ঘোরানোর সাথে ড্রপ ড্রপ ৫০ মি.লি. ০.১ M NaOH যোগ করুন।",
        expected: "Two moles of NaOH are needed per mole of H₂SO₄ — volumes are in2:1 ratio.",
      },
      {
        instruction: "Record the final temperature and check the Analysis view.",
        instructionBn: "চূড়ান্ত তাপমাত্রা নির্ণয় করে অ্যানালাইসিস ভিউ দেখুন।",
        expected: "≈ 0.0025 mol H2SO4 releases 0.286 kJ → temperature rises ≈ 0.9 °C (75 g solution); pH ≈ 7 at equivalence.",
      },
    ],
    reactionId: "h2so4-naoh-neutralization",
    expectedObservations: [
      "Solution remains colorless.",
      "Temperature rises (exothermic; twice the water formed per mole of acid vs. monoprotic case).",
      "Final pH ≈ 7 at the equivalence point.",
    ],
    expectedObservationsBn: [
      "দ্রবণ বর্ণহীন থাকে।",
      "তাপমাত্রা বাড়ে (এক্সোথার্মিক; অম্লের প্রতি মোল জল তৈরি হয় দ্বিগুণ)।",
      "সমতুল্য বিন্দুতে চূড়ান্ত pH ≈ ৭।",
    ],
    explanation:
      "Sulfuric acid is diprotic: each molecule donates two protons. The balanced equation H₂SO₄ + 2NaOH → Na₂SO₄ + 2H₂O shows a 1:2 molar ratio. At equivalence all acid protons are neutralized, leaving neutral sodium sulfate solution.",
    explanationBn:
      "সালফিউরিক অ্যাসিড দ্বিমুখী: প্রতিটি অণু দুটি প্রোটন দান করে। সমতুল্র সমীকরণ H₂SO₄ + 2NaOH → Na₂SO₄ + 2H₂O মোলার অনুপাত ১:২ নির্দেশ করে। সমতুল্য বিন্দুতে সব অম্লীয় প্রোটন নিউট্রাল হয়ে নিউট্রাল সোডিয়াম সালফেট দ্রবণ থাকে।",
    safetyNote:
      "Virtual demonstration only. Real sulfuric acid is highly corrosive; always add acid to water, never the reverse.",
    safetyNoteBn:
      "শুধুমাত্র ভার্চুয়াল প্রদর্শন। বাস্তবে সালফিউরিক অ্যাসিড অত্যন্ত ক্ষয়কারী; সর্বদা পানিতে অম্ল যোগ করুন, বিপরীতে নয়।",
    modelLimitations: [
      "Both dissociation steps of H₂SO₄ treated as complete (valid for dilute solutions).",
      "Adiabatic mixing assumed for temperature rise.",
      "Activity effects ignored above ~0.1 M.",
    ],
    sources: ["s1-crc-handbook", "s2-iupac-goldbook", "s3-rsc-chemedu"],
    quiz: [
      {
        question: "How many moles of NaOH neutralize 1 mole of H₂SO₄?",
        questionBn: "১ মোল H₂SO₄ নিউট্রালাইজ করতে কত মোল NaOH লাগে?",
        options: ["1 mole", "2 moles", "0.5 mole", "3 moles"],
        optionsBn: ["১ মোল", "২ মোল", "০.৫ মোল", "৩ মোল"],
        answerIndex: 1,
        explanation:
          "H₂SO₄ is diprotic — the balanced equation shows a 1:2 molar ratio.",
        explanationBn:
          "H₂SO₄ দ্বিমুখী — সমতুল্র সমীকরণ ১:২ মোলার অনুপাত দেখায়।",
      },
    ],
  },
  {
    id: "exp-agno3-nacl",
    version: 1,
    title: "Precipitation: AgNO₃ + NaCl",
    titleBn: "অবক্ষেপণ: AgNO₃ + NaCl",
    discipline: "chemistry",
    learningObjective:
      "Observe a double-displacement precipitation reaction and relate the white precipitate to the low solubility of AgCl (Ksp ≈ 1.8×10⁻¹⁰ at 25 °C).",
    learningObjectiveBn:
      "একটি দ্বিবিনিময় অবক্ষেপণ প্রতিক্রিয়া পর্যবেক্ষণ করা এবং সাদা অবক্ষেপকে AgCl-এর নিম্ন দ্রাব্যতার (২৫° সে.-এ Ksp ≈ ১.৮×১০⁻¹⁦) সাথে সম্পর্কিত করা।",
    difficulty: "beginner",
    requiredChemicals: ["agno3", "nacl"],
    requiredEquipment: ["test-tube", "dropper", "stirring-rod"],
    defaultAmounts: {
      agno3: { value: 10, unit: "mL" },
      nacl: { value: 10, unit: "mL" },
    },
    // Validated starter input: 10 mL × 0.1 M = 0.001 mol each;
    // total volume 20 mL.
    defaultInput: [
      {
        compoundId: "agno3",
        amount: { value: 0.001, unit: "mol" },
        concentration: { value: 0.1, unit: "M" },
        phase: "aqueous",
      },
      {
        compoundId: "nacl",
        amount: { value: 0.001, unit: "mol" },
        concentration: { value: 0.1, unit: "M" },
        phase: "aqueous",
      },
    ],
    defaultTotalVolumeMl: 20,
    supportedConditions: [
      "0.1 M AgNO3 aqueous solution",
      "0.1 M NaCl aqueous solution",
      "Initial temperature 25 °C",
      "Protected from strong light (real lab: AgCl darkens)",
    ],
    steps: [
      {
        instruction: "Pour 10 mL of 0.1 M AgNO3 into the test tube.",
        instructionBn: "টেস্ট টিউবে ১০ মি.লি. ০.১ M AgNO₃ ঢালুন।",
        expected: "Colorless solution.",
      },
      {
        instruction: "Add 10 mL of 0.1 M NaCl using the dropper, then stir.",
        instructionBn: "ড্রপার দিয়ে ১০ মি.লি. ০.১ M NaCl যোগ করে নাড়ুন।",
        expected: "A white curdy precipitate of AgCl forms immediately.",
      },
      {
        instruction: "Switch to the Molecular view to inspect the net ionic equation.",
        instructionBn: "নেট আয়নিক সমীকরণ দেখতে মলিকিউলার ভিউতে যান।",
        expected: "Ag⁺ + Cl⁻ → AgCl(s) — spectator ions Na⁺ and NO₃⁻ remain dissolved.",
      },
      {
        instruction: "Open the Analysis view to read the calculated precipitate mass.",
        instructionBn: "গণনা করা অবক্ষেপকের ভর দেখতে অ্যানালাইসিস ভিউ খুলুন।",
        expected: "0.001 mol AgCl = 0.143 g for 10 mL of 0.1 M each.",
      },
    ],
    reactionId: "agno3-nacl-precipitation",
    expectedObservations: [
      "White curdy precipitate forms immediately on mixing.",
      "Solution remains colorless (precipitate is white).",
      "Precipitate mass computed stoichiometrically ≈ 0.143 g at 0.1 M × 10 mL each (0.001 mol).",
    ],
    expectedObservationsBn: [
      "মিশ্রণের সাথে সাথে সাদা পাতলা অবক্ষেপ তৈরি হয়।",
      "দ্রবণ বর্ণহীন থাকে (অবক্ষেপ সাদা)।",
      "০.১ M × ১০ মি.লি. প্রতিটির জন্য ভর-নির্ভর গণনায় অবক্ষেপ ≈ ০.১৪৩ গ্রাম (০.০০১ মোল)।",
    ],
    explanation:
      "Silver nitrate and sodium chloride both dissociate completely. When mixed, Ag⁺ and Cl⁻ ions encounter each other and form silver chloride, which is extremely insoluble (Ksp ≈ 1.8×10⁻¹⁰). The solid separates as a white precipitate while Na⁺ and NO₃⁻ stay in solution as spectators.",
    explanationBn:
      "সিলভার নাইট্রেট ও সোডিয়াম ক্লোরাইড উভয়ই সম্পূর্ণ বিয়োজিত হয়। মিশ্রিত হলে Ag⁺ ও Cl⁻ আয়ন একে অপরের সাথে মিলিত হয়ে সিলভার ক্লোরাইড তৈরি করে, যা অত্যন্ত অদ্রব্য (Ksp ≈ ১.৮×১০⁻¹⁦)। কঠিন পদার্থ সাদা অবক্ষেপ হিসেবে আলাদা হয় এবং Na⁺ ও NO₃⁻ প্রতিযোগী আয়ন হিসেবে দ্রবণে থাকে।",
    safetyNote:
      "Virtual demonstration only. Silver nitrate stains skin and is environmentally hazardous; never perform this outside a supervised lab.",
    safetyNoteBn:
      "শুধুমাত্র ভার্চুয়াল প্রদর্শন। সিলভার নাইট্রেট ত্বকে দাগ ফেলে এবং পরিবেশের জন্য ক্ষতিকর; তত্ত্বাবধান ছাড়া বাস্তবে কখনো করবেন না।",
    modelLimitations: [
      "Precipitate amount from stoichiometry (complete precipitation); residual solubility not solved in the visual.",
      "Particle size, settling, and light-induced darkening not modeled.",
    ],
    sources: ["s1-crc-handbook", "s4-solubility-products", "s3-rsc-chemedu"],
    quiz: [
      {
        question: "Why does a white precipitate form when AgNO₃ and NaCl solutions are mixed?",
        questionBn: "AgNO₃ ও NaCl দ্রবণ মিশালে কেন সাদা অবক্ষেপ তৈরি হয়?",
        options: [
          "A gas is produced",
          "AgCl is insoluble and separates as a solid",
          "The water evaporates",
          "NaNO3 decomposes",
        ],
        optionsBn: [
          "গ্যাস উৎপন্ন হয়",
          "AgCl অদ্রব্য এবং কঠিন পদার্থ হিসেবে আলাদা হয়",
          "পানি বাষ্পীভূত হয়",
          "NaNO₃ বিয়োজিত হয়",
        ],
        answerIndex: 1,
        explanation:
          "AgCl has a very small Ksp, so Ag⁺ and Cl⁻ ions precipitate out as solid AgCl.",
        explanationBn:
          "AgCl-এর Ksp অত্যন্ত ক্ষুদ্র, তাই Ag⁺ ও Cl⁻ আয়ন কঠিন AgCl হিসেবে অবক্ষেপিত হয়।",
      },
    ],
  },
  {
    id: "exp-zn-hcl",
    version: 1,
    title: "Metal + Acid: Zn + HCl",
    titleBn: "ধাতু + অম্ল: Zn + HCl",
    discipline: "chemistry",
    learningObjective:
      "Explore a single-displacement redox reaction: zinc metal reduces H⁺ to H₂ gas while being oxidized to Zn²⁺. Identify the limiting reagent and compute the hydrogen volume produced.",
    learningObjectiveBn:
      "একটি একক-স্থানান্তর রডক্স প্রতিক্রিয়া অন্বেষণ: জিংক ধাতু H⁺ কে H₂ গ্যাসে অপচারিত করে এবং নিজে Zn²⁺ তে জারিত হয়। সীমান্ত বিকারক শনাক্ত করে উৎপন্ন H₂ এর আয়তন নির্ণয় করুন।",
    difficulty: "intermediate",
    requiredChemicals: ["zn", "hcl"],
    requiredEquipment: ["beaker", "balance", "measuring-cylinder", "thermometer"],
    defaultAmounts: {
      zn: { value: 1, unit: "g" },
      hcl: { value: 50, unit: "mL" },
    },
    // Validated starter input: 1 g Zn (0.015295 mol, limiting);
    // 50 mL × 1 M = 0.05 mol HCl; total volume 50 mL.
    defaultInput: [
      { compoundId: "zn", amount: { value: 1, unit: "g" }, phase: "solid" },
      {
        compoundId: "hcl",
        amount: { value: 0.05, unit: "mol" },
        concentration: { value: 1, unit: "M" },
        phase: "aqueous",
      },
    ],
    defaultTotalVolumeMl: 50,
    supportedConditions: [
      "1 g zinc granules",
      "1 M HCl aqueous solution, 50 mL",
      "Initial temperature 25 °C",
      "Open beaker at 1 atm (H₂ escapes — never ignite)",
    ],
    steps: [
      {
        instruction: "Weigh 1 g of zinc granules on the balance and add to the beaker.",
        instructionBn: "ব্যালেন্সে ১ গ্রাম জিংক গ্র্যানুল ওজন করে বিকারে দিন।",
        expected: "Silvery-gray solid at the bottom.",
      },
      {
        instruction: "Measure 50 mL of 1 M HCl with the measuring cylinder.",
        instructionBn: "মাপকাঠি সিলিন্ডার দিয়ে ৫০ মি.লি. ১ M HCl মাপুন।",
        expected: "Colorless acidic solution.",
      },
      {
        instruction: "Record initial temperature, then add the acid to the beaker.",
        instructionBn: "প্রাথমিক তাপমাত্রা নির্ণয় করে বিকারে অম্ল যোগ করুন।",
        expected: "Bubbles of hydrogen form on the zinc surface; the beaker feels warm.",
      },
      {
        instruction: "Wait for the reaction to complete and record the final temperature.",
        instructionBn: "প্রতিক্রিয়া সম্পন্ন হওয়া পর্যন্ত অপেক্ষা করে চূড়ান্ত তাপমাত্রা নির্ণয় করুন।",
        expected: "Zinc fully dissolved (Zn is limiting); HCl in excess → pH < 7.",
      },
      {
        instruction: "Open Analysis to identify the limiting reagent and H₂ volume.",
        instructionBn: "সীমান্ত বিকারক ও H₂ এর আয়তন দেখতে অ্যানালাইসিস খুলুন।",
        expected: "0.0153 mol Zn needs 0.0306 mol HCl; 0.050 mol supplied → Zn limiting; 0.0153 mol H₂ ≈ 0.387 L at the final temperature (≈36 °C), 1 atm.",
      },
    ],
    reactionId: "zn-hcl-metal-acid",
    expectedObservations: [
      "Vigorous bubbling on the zinc surface (H₂ gas).",
      "Zinc granules dissolve completely (Zn is the limiting reagent).",
      "Solution warms up (exothermic).",
      "Final pH < 7 because HCl remains in excess.",
    ],
    expectedObservationsBn: [
      "জিংকের পৃষ্ঠে প্রচণ্ড ফোসকা (H₂ গ্যাস)।",
      "জিংক গ্র্যানুল সম্পূর্ণ দ্রবীভূত হয় (Zn সীমান্ত বিকারক)।",
      "দ্রবণ উষ্ণ হয় (এক্সোথার্মিক)।",
      "HCl অতিরিক্ত থাকায় চূড়ান্ত pH < ৭।",
    ],
    explanation:
      "Zinc is above hydrogen in the activity series, so it displaces H⁺ from HCl. Zinc atoms lose two electrons each (oxidized to Zn²⁺) while H⁺ ions gain electrons (reduced to H₂ gas). Stoichiometry: 1 mol Zn needs 2 mol HCl; with 1 g Zn (0.0153 mol) and 0.050 mol HCl supplied, zinc is limiting and about 0.387 L of H₂ evolves at the final temperature (≈36 °C), 1 atm.",
    explanationBn:
      "ক্রিয়া সিরিজে জিংক হাইড্রোজেনের উপরে বলে তা HCl থেকে H⁺ কে সরিয়ে দেয়। জিংক পরমাণু প্রতিটি দুটি ইলেকট্রন হারায় (Zn²⁺ তে জারিত) এবং H⁺ আয়ন ইলেকট্রন গ্রহণ করে (H₂ গ্যাসে অপচারিত)। স্টোয়িওমিট্রি: ১ মোল Zn-এ ২ মোল HCl লাগে; ১ গ্রাম Zn (০.০১৫৩ মোল) ও ০.০৫০ মোল HCl দেওয়া হলে Zn সীমান্ত বিকারক এবং চূড়ান্ত তাপমাত্রায় (≈৩৬° সে.), ১ atm-এ প্রায় ০.৩৮৭ লিটার H₂ উৎপন্ন হয়।",
    safetyNote:
      "Virtual demonstration only. Real Zn + HCl produces flammable hydrogen — never near flame; acid burns require immediate flushing and medical attention.",
    safetyNoteBn:
      "শুধুমাত্র ভার্চুয়াল প্রদর্শন। বাস্তবে Zn + HCl জ্বালনযোগ্য হাইড্রোজেন তৈরি করে — শিখলের কাছে কখনো নয়; অম্ল ক্ষয়ে দ্রুত পানি দিয়ে ধুয়ে চিকিৎসা নিতে হবে।",
    modelLimitations: [
      "Reaction rate NOT modeled (surface area, passivation ignored).",
      "Temperature rise assumes adiabatic conditions.",
      "H₂ volume via ideal gas law at final T and 1 atm; collection efficiency not modeled.",
      "HCl activity effects ignored (dilute solution assumed).",
    ],
    sources: ["s1-crc-handbook", "s3-rsc-chemedu", "s5-nist-webbook"],
    quiz: [
      {
        question: "Which reagent is limiting when 1 g Zn (0.0153 mol) reacts with 0.050 mol HCl?",
        questionBn: "১ গ্রাম Zn (০.০১৫৩ মোল) ০.০৫০ মোল HCl-এর সাথে প্রতিক্রিয়া করলে কোনটি সীমান্ত বিকারক?",
        options: ["Zn", "HCl", "Both are limiting", "Neither — excess of both"],
        optionsBn: ["Zn", "HCl", "উভয়ই সীমান্ত", "কোনটিই নয় — উভয়ই অতিরিক্ত"],
        answerIndex: 0,
        explanation:
          "The equation needs 2 mol HCl per mol Zn: 0.0153 mol Zn requires 0.0306 mol HCl. The template supplies 0.050 mol HCl (1 M × 50 mL), so HCl is in excess and Zn is limiting — all the zinc reacts and HCl remains (final pH < 7).",
        explanationBn:
          "সমীকরণ অনুযায়ী প্রতি ১ মোল Zn-এ ২ মোল HCl লাগে: ০.০১৫৩ মোল Zn-এ ০.০৩০৬ মোল HCl দরকার। টেমপ্লেটে ০.০৫০ মোল HCl (১ M × ৫০ মি.লি.) দেওয়া হয়, তাই HCl অতিরিক্ত এবং Zn সীমান্ত বিকারক — সব জিংক প্রতিক্রিয়া করে এবং HCl অবশিষ্ট থাকে (চূড়ান্ত pH < ৭)।",
      },
    ],
  },

  {
    id: "exp-na2co3-hcl",
    version: 1,
    title: "Carbonate + acid: Na₂CO₃ + HCl",
    titleBn: "কার্বনেট + অম্ল: Na₂CO₃ + HCl",
    discipline: "chemistry",
    learningObjective:
      "Relate the balanced carbonate–acid equation to CO₂ effervescence, limiting reagent, and the engine's ideal-gas estimate; the collected gas can be lower because some CO₂ stays dissolved.",
    learningObjectiveBn:
      "সুষম কার্বনেট–অম্ল সমীকরণকে CO₂ বুদবুদ, সীমান্ত বিকারক ও ইঞ্জিনের আদর্শ-গ্যাস অনুমানের সাথে মিলিয়ে দেখুন; কিছু CO₂ পানিতে দ্রবীভূত থাকায় সংগৃহীত গ্যাস কম হতে পারে।",
    difficulty: "beginner",
    requiredChemicals: ["na2co3", "hcl"],
    requiredEquipment: ["beaker", "measuring-cylinder", "dropper", "stirring-rod"],
    defaultAmounts: {
      na2co3: { value: 50, unit: "mL" },
      hcl: { value: 100, unit: "mL" },
    },
    // 50 mL × 0.1 M Na2CO3 = 0.005 mol; 100 mL × 0.1 M HCl = 0.01 mol.
    // The carbonate and acid are exact stoichiometric amounts; total volume 150 mL.
    defaultInput: [
      {
        compoundId: "na2co3",
        amount: { value: 0.005, unit: "mol" },
        concentration: { value: 0.1, unit: "M" },
        phase: "aqueous",
      },
      {
        compoundId: "hcl",
        amount: { value: 0.01, unit: "mol" },
        concentration: { value: 0.1, unit: "M" },
        phase: "aqueous",
      },
    ],
    defaultTotalVolumeMl: 150,
    supportedConditions: [
      "0.1 M aqueous sodium carbonate, 50 mL",
      "0.1 M aqueous HCl, 100 mL",
      "Initial temperature 25 °C",
      "Open vessel so CO2 can escape; the gas volume is an ideal-gas estimate at 1 atm",
    ],
    steps: [
      {
        instruction: "Place the beaker on the bench and measure 50 mL of 0.1 M sodium carbonate solution.",
        instructionBn: "বেঞ্চে বিকার রেখে ৫০ মি.লি. ০.১ M সোডিয়াম কার্বনেট দ্রবণ মাপুন।",
        expected: "A clear, colorless solution; no powder-handling step is represented by this solution seed.",
      },
      {
        instruction: "Measure 100 mL of 0.1 M HCl, then add it to the beaker while stirring gently.",
        instructionBn: "১০০ মি.লি. ০.১ M HCl মেপে হালকাভাবে নাড়তে নাড়তে বিকারে যোগ করুন।",
        expected: "CO2 effervescence; keep the virtual vessel open.",
      },
      {
        instruction: "Open Analysis and compare the balanced equation, limiting reagent, and gas estimate with the particle schematic.",
        instructionBn: "অ্যানালাইসিস খুলে সুষম সমীকরণ, সীমান্ত বিকারক ও গ্যাসের অনুমানের সাথে কণা-স্কিমেটিক তুলনা করুন।",
        expected: "The engine predicts 0.005 mol CO2; its ideal-gas volume is an estimate, not a collected-volume measurement.",
      },
    ],
    reactionId: "na2co3-hcl-gas",
    expectedObservations: [
      "CO2 gas is produced as effervescence (0.005 mol for this starter input).",
      "The engine's ideal-gas estimate is about 0.122 L at 25 °C and 1 atm; some CO2 remains dissolved, so real collected volume is lower.",
      "No temperature change is modeled for this reaction.",
    ],
    expectedObservationsBn: [
      "বুদবুদের সাথে CO₂ গ্যাস উৎপন্ন হয় (এই স্টার্টার ইনপুটে ০.০০৫ মোল)।",
      "ইঞ্জিনের আদর্শ-গ্যাস অনুমান ২৫° সে. ও ১ atm-এ প্রায় ০.১২২ L; কিছু CO₂ দ্রবীভূত থাকায় বাস্তবে সংগৃহীত আয়তন কম।",
      "এই বিক্রিয়ার জন্য তাপমাত্রা পরিবর্তন মডেল করা হয় না।",
    ],
    explanation:
      "Carbonate ions consume two H+ ions per carbonate and form water plus carbon dioxide: Na2CO3 + 2HCl → 2NaCl + H2O + CO2. With 0.005 mol carbonate and 0.010 mol HCl, the engine computes 0.005 mol CO2. Its ideal-gas-law volume is a model estimate; it does not account for dissolved CO2 or collection losses.",
    explanationBn:
      "প্রতি কার্বনেট আয়ন দুটি H⁺ আয়ন গ্রহণ করে পানি ও কার্বন ডাই-অক্সাইড তৈরি করে: Na₂CO₃ + 2HCl → 2NaCl + H₂O + CO₂। ০.০০৫ মোল কার্বনেট ও ০.০১০ মোল HCl থেকে ইঞ্জিন ০.০০৫ মোল CO₂ গণনা করে। আদর্শ-গ্যাস সূত্রের আয়তনটি মডেলের অনুমান; দ্রবীভূত CO₂ বা সংগ্রহের ক্ষতি এতে ধরা হয় না।",
    safetyNote:
      "Virtual demonstration only. HCl is corrosive; CO2 can displace air in confined spaces. Keep the virtual vessel open and do not treat this as a real-lab procedure.",
    safetyNoteBn:
      "শুধুমাত্র ভার্চুয়াল প্রদর্শন। HCl ক্ষয়কারী; আবদ্ধ স্থানে CO₂ বাতাস সরিয়ে দিতে পারে। ভার্চুয়াল পাত্রটি খোলা রাখুন এবং এটিকে বাস্তব ল্যাব-পদ্ধতি হিসেবে ব্যবহার করবেন না।",
    modelLimitations: [
      "CO2 volume uses the ideal gas law at solution temperature and 1 atm; dissolved CO2 and collection efficiency are not modeled.",
      "No reaction enthalpy or temperature change is claimed for this reaction.",
      "The carbonate solution is modeled as aqueous input; dissolution preparation is not simulated.",
    ],
    sources: ["s1-crc-handbook", "s3-rsc-chemedu"],
    quiz: [
      {
        question: "How many moles of HCl are required per mole of Na2CO3 in the balanced equation?",
        questionBn: "সুষম সমীকরণে প্রতি মোল Na₂CO₃-এর জন্য কত মোল HCl প্রয়োজন?",
        options: ["0.5 mol", "1 mol", "2 mol", "3 mol"],
        optionsBn: ["০.৫ মোল", "১ মোল", "২ মোল", "৩ মোল"],
        answerIndex: 2,
        explanation: "Na2CO3 + 2HCl → 2NaCl + H2O + CO2 has a 1:2 carbonate-to-acid ratio.",
        explanationBn: "Na₂CO₃ + 2HCl → 2NaCl + H₂O + CO₂ সমীকরণে কার্বনেট ও অম্লের অনুপাত ১:২।",
      },
      {
        question: "What does the reported CO2 volume represent?",
        questionBn: "দেখানো CO₂ আয়তনটি কী বোঝায়?",
        options: ["A direct gas-collection measurement", "An ideal-gas model estimate", "The amount of CO2 dissolved", "A temperature reading"],
        optionsBn: ["সরাসরি গ্যাস সংগ্রহের পরিমাপ", "আদর্শ-গ্যাস মডেলের অনুমান", "দ্রবীভূত CO₂-এর পরিমাণ", "তাপমাত্রার পাঠ"],
        answerIndex: 1,
        explanation: "The engine uses the ideal gas law; dissolved gas and collection losses are not modeled.",
        explanationBn: "ইঞ্জিন আদর্শ-গ্যাস সূত্র ব্যবহার করে; দ্রবীভূত গ্যাস ও সংগ্রহের ক্ষতি মডেল করা হয় না।",
      },
    ],
  },
  {
    id: "exp-ni-cuso4",
    version: 1,
    title: "Rule-generated single displacement: Ni + CuSO₄",
    titleBn: "নিয়মে উৎপন্ন একক স্থানচ্যুতি: Ni + CuSO₄",
    discipline: "chemistry",
    learningObjective:
      "Use the activity series to follow the engine's rule-generated displacement of copper by nickel; distinguish completion stoichiometry from unmodeled kinetics, visible deposit growth, and final solution color.",
    learningObjectiveBn:
      "ক্রিয়াশীলতা সিরিজ দিয়ে ইঞ্জিনের নিয়মে নিকেল কর্তৃক তামা স্থানচ্যুতি অনুসরণ করুন; চূড়ান্ত স্টোয়িওমেট্রিকে অমডেলকৃত গতিবিদ্যা, দৃশ্যমান আস্তরণ বৃদ্ধি ও চূড়ান্ত দ্রবণের রং থেকে আলাদা করুন।",
    difficulty: "intermediate",
    requiredChemicals: ["ni", "cuso4"],
    requiredEquipment: ["beaker", "balance", "measuring-cylinder", "stirring-rod"],
    defaultAmounts: {
      ni: { value: 0.293465, unit: "g" },
      cuso4: { value: 50, unit: "mL" },
    },
    // 0.293465 g Ni = 0.005 mol; 50 mL × 0.1 M CuSO4 = 0.005 mol.
    // The generic activity-series rule generates this educational approximation.
    defaultInput: [
      { compoundId: "ni", amount: { value: 0.293465, unit: "g" }, phase: "solid" },
      {
        compoundId: "cuso4",
        amount: { value: 0.005, unit: "mol" },
        concentration: { value: 0.1, unit: "M" },
        phase: "aqueous",
      },
    ],
    defaultTotalVolumeMl: 50,
    supportedConditions: [
      "50 mL of 0.1 M aqueous CuSO4",
      "Nickel metal, 0.293465 g (0.005 mol)",
      "Initial temperature 25 °C",
      "Rule-generated completion stoichiometry only; reaction rate is not modeled",
    ],
    steps: [
      {
        instruction: "Place the beaker on the bench and add 50 mL of 0.1 M copper(II) sulfate solution.",
        instructionBn: "বেঞ্চে বিকার রেখে ৫০ মি.লি. ০.১ M কপার(II) সালফেট দ্রবণ দিন।",
        expected: "Blue aqueous CuSO4 solution.",
      },
      {
        instruction: "Add the nickel sample to the open virtual vessel; no real-lab procedure is represented.",
        instructionBn: "খোলা ভার্চুয়াল পাত্রে নিকেল নমুনা দিন; এখানে বাস্তব ল্যাব-পদ্ধতি উপস্থাপন করা হয়নি।",
        expected: "The activity-series rule derives a single-displacement equation; reaction rate and visible deposit growth are not simulated.",
      },
      {
        instruction: "Open Analysis to inspect the generated equation and completion amounts; do not infer reaction time or final color.",
        instructionBn: "উৎপন্ন সমীকরণ ও চূড়ান্ত পরিমাণ দেখতে অ্যানালাইসিস খুলুন; বিক্রিয়ার সময় বা চূড়ান্ত রং অনুমান করবেন না।",
        expected: "The seeded amounts are stoichiometric: 0.005 mol Ni and 0.005 mol CuSO4.",
      },
    ],
    // No reactionId: the activity-series engine rule creates rule-disp-ni-cuso4.
    expectedObservations: [
      "The engine derives Ni + CuSO4 → NiSO4 + Cu from the activity-series rule and reports an educational approximation.",
      "The engine computes 0.005 mol NiSO4 and 0.005 mol Cu at stoichiometric completion.",
      "Reaction rate, deposit growth, final solution color, and temperature change are not modeled.",
    ],
    expectedObservationsBn: [
      "অ্যাক্টিভিটি-সিরিজ নিয়ম থেকে ইঞ্জিন Ni + CuSO₄ → NiSO₄ + Cu উৎপন্ন করে এবং শিক্ষামূলক আনুমানিক ফল দেখায়।",
      "স্টোয়িওমেট্রিক সম্পূর্ণতায় ইঞ্জিন ০.০০৫ মোল NiSO₄ ও ০.০০৫ মোল Cu গণনা করে।",
      "বিক্রিয়ার গতি, আস্তরণের বৃদ্ধি, চূড়ান্ত দ্রবণের রং ও তাপমাত্রা পরিবর্তন মডেল করা হয় না।",
    ],
    explanation:
      "The activity-series rule ranks nickel above copper for this modeled pair and generates Ni + CuSO4 → NiSO4 + Cu. This path is an educational approximation, not a validated curated reaction. The engine computes completion amounts only; kinetics, overpotential, visible deposit growth, final solution color, and reaction heat are not modeled.",
    explanationBn:
      "এই মডেল করা জুটিতে অ্যাক্টিভিটি-সিরিজ নিয়ম নিকেলকে তামার উপরে রাখে এবং Ni + CuSO₄ → NiSO₄ + Cu উৎপন্ন করে। এই পথটি শিক্ষামূলক আনুমানিকতা, যাচাইকৃত curated বিক্রিয়া নয়। ইঞ্জিন শুধু চূড়ান্ত পরিমাণ গণনা করে; গতিবিদ্যা, overpotential, দৃশ্যমান আস্তরণ বৃদ্ধি, চূড়ান্ত দ্রবণের রং ও বিক্রিয়ার তাপ মডেল করা হয় না।",
    safetyNote:
      "Virtual demonstration only. Nickel compounds are suspected carcinogens and copper sulfate is harmful to aquatic life. No real-lab procedure is provided; do not treat the schematic as handling guidance.",
    safetyNoteBn:
      "শুধুমাত্র ভার্চুয়াল প্রদর্শন। নিকেল যৌগ সন্দেহভাজন কার্সিনোজেন এবং কপার সালফেট জলজ জীবের জন্য ক্ষতিকর। কোনো বাস্তব ল্যাব-পদ্ধতি দেওয়া হয়নি; স্কিমেটিককে রাসায়নিক ব্যবহারের নির্দেশনা হিসেবে নেবেন না।",
    modelLimitations: [
      "Rule-generated from the selected inputs; no curated reactionId is assigned.",
      "Educational approximation from activity-series standard potentials; kinetics, overpotential, and complexation are ignored.",
      "No reaction enthalpy is modeled for displacement, so no temperature change is reported.",
      "Final solution color and deposit morphology are not modeled.",
    ],
    sources: ["s1-crc-handbook", "s4-crc-activity-series"],
    quiz: [
      {
        question: "Which metal does the engine's activity-series rule displace from CuSO4 with nickel?",
        questionBn: "ইঞ্জিনের অ্যাক্টিভিটি-সিরিজ নিয়ম নিকেল দিয়ে CuSO₄ থেকে কোন ধাতু স্থানচ্যুত করে?",
        options: ["Nickel", "Copper", "Sulfur", "Oxygen"],
        optionsBn: ["নিকেল", "তামা", "সালফার", "অক্সিজেন"],
        answerIndex: 1,
        explanation: "The generated equation is Ni + CuSO4 → NiSO4 + Cu.",
        explanationBn: "উৎপন্ন সমীকরণ Ni + CuSO₄ → NiSO₄ + Cu।",
      },
      {
        question: "Which result is not modeled by this rule-generated educational approximation?",
        questionBn: "নিয়মে উৎপন্ন এই শিক্ষামূলক আনুমানিকতায় কোন ফল মডেল করা হয় না?",
        options: ["Balanced stoichiometry", "Product moles", "Reaction rate and deposit growth", "Reactant amounts"],
        optionsBn: ["সুষম স্টোয়িওমেট্রি", "উৎপন্ন পদার্থের মোল", "বিক্রিয়ার গতি ও আস্তরণের বৃদ্ধি", "বিক্রিয়কের পরিমাণ"],
        answerIndex: 2,
        explanation: "The engine computes completion amounts, not kinetics or deposit morphology.",
        explanationBn: "ইঞ্জিন চূড়ান্ত পরিমাণ গণনা করে, গতিবিদ্যা বা আস্তরণের গঠন নয়।",
      },
    ],
  },
  {
    id: "exp-ca-water",
    version: 1,
    title: "Metal + water: Ca + H₂O",
    titleBn: "ধাতু + পানি: Ca + H₂O",
    discipline: "chemistry",
    learningObjective:
      "Follow the rule-generated metal–cold-water reaction: calcium forms calcium hydroxide and hydrogen; use the engine result without treating the stoichiometric model as a prediction of reaction speed.",
    learningObjectiveBn:
      "নিয়মে উৎপন্ন ধাতু–ঠান্ডা পানির বিক্রিয়া অনুসরণ করুন: ক্যালসিয়াম ক্যালসিয়াম হাইড্রক্সাইড ও হাইড্রোজেন তৈরি করে; স্টোয়িওমেট্রিক মডেলকে বিক্রিয়ার গতির পূর্বাভাস হিসেবে নেবেন না।",
    difficulty: "intermediate",
    requiredChemicals: ["ca", "h2o"],
    requiredEquipment: ["beaker", "balance", "measuring-cylinder", "thermometer"],
    defaultAmounts: {
      ca: { value: 0.20039, unit: "g" },
      h2o: { value: 100, unit: "mL" },
    },
    // 0.20039 g Ca = 0.005 mol; 100 mL liquid water ≈ 5.55 mol (excess).
    // This is a rule-generated metal-water family: intentionally no reactionId.
    defaultInput: [
      { compoundId: "ca", amount: { value: 0.20039, unit: "g" }, phase: "solid" },
      { compoundId: "h2o", amount: { value: 5.55, unit: "mol" }, phase: "liquid" },
    ],
    defaultTotalVolumeMl: 100,
    supportedConditions: [
      "Calcium metal, 0.20039 g (0.005 mol)",
      "100 mL liquid water, approximately 5.55 mol (water in excess)",
      "Initial temperature 25 °C",
      "Rule-derived completion quantities only; calcium reacts slowly in reality",
    ],
    steps: [
      {
        instruction: "Place the beaker on the bench and add the seeded water volume.",
        instructionBn: "বেঞ্চে বিকার রেখে নির্ধারিত পরিমাণ পানি দিন।",
        expected: "100 mL liquid water (approximately 5.55 mol) is represented as engine input.",
      },
      {
        instruction: "Add the small calcium sample to the open virtual beaker; inspect the hydrogen result without using a flame.",
        instructionBn: "খোলা ভার্চুয়াল বিকারে অল্প ক্যালসিয়াম নমুনা দিন; শিখা ব্যবহার না করে হাইড্রোজেনের ফল দেখুন।",
        expected: "The engine applies the cold-water metal rule and reports H2; it does not model the slow real reaction rate.",
      },
      {
        instruction: "Open Analysis to inspect the rule-generated equation, pH, and gas estimate.",
        instructionBn: "নিয়মে উৎপন্ন সমীকরণ, pH ও গ্যাসের অনুমান দেখতে অ্যানালাইসিস খুলুন।",
        expected: "Ca + 2H2O → Ca(OH)2 + H2; no calcium-water temperature rise is claimed.",
      },
    ],
    // No reactionId: rule-water-ca is generated from input by the chemistry engine.
    expectedObservations: [
      "The engine rule derives Ca + 2H2O → Ca(OH)2 + H2 and computes 0.005 mol H2 for this seed.",
      "The modeled solution is strongly basic (pH 13.00); calcium hydroxide solubility and full real-world kinetics are not represented.",
      "Hydrogen is flammable. No flame, gas collection efficiency, reaction rate, or calcium-water temperature rise is modeled.",
    ],
    expectedObservationsBn: [
      "ইঞ্জিনের নিয়ম Ca + 2H₂O → Ca(OH)₂ + H₂ উৎপন্ন করে এবং এই বীজের জন্য ০.০০৫ মোল H₂ গণনা করে।",
      "মডেল করা দ্রবণটি শক্ত ক্ষারীয় (pH ১৩.০০); ক্যালসিয়াম হাইড্রক্সাইডের দ্রাব্যতা ও বাস্তব গতিবিদ্যা সম্পূর্ণভাবে দেখানো হয় না।",
      "হাইড্রোজেন দাহ্য। শিখা, গ্যাস সংগ্রহের দক্ষতা, বিক্রিয়ার গতি বা ক্যালসিয়াম-পানি তাপমাত্রা বৃদ্ধি মডেল করা হয় না।",
    ],
    explanation:
      "The rule engine models calcium with cold water as Ca + 2H2O → Ca(OH)2 + H2. Calcium is the limiting reagent in this starter, so the engine computes 0.005 mol of each product and pH 13.00 under its strong-base approximation. It deliberately reports no temperature rise for calcium: no reaction enthalpy is claimed, and the real reaction is slow.",
    explanationBn:
      "নিয়ম ইঞ্জিন ঠান্ডা পানির সাথে ক্যালসিয়ামের বিক্রিয়া Ca + 2H₂O → Ca(OH)₂ + H₂ হিসেবে মডেল করে। এই স্টার্টারে ক্যালসিয়াম সীমান্ত বিকারক; তাই ইঞ্জিন তার শক্ত-ক্ষার অনুমানে প্রতিটি উৎপন্ন পদার্থ ০.০০৫ মোল ও pH ১৩.০০ গণনা করে। ক্যালসিয়ামের ক্ষেত্রে ইচ্ছাকৃতভাবে তাপমাত্রা বৃদ্ধি দেখানো হয় না: বিক্রিয়ার এনথালপি দাবি করা হয়নি এবং বাস্তব বিক্রিয়াটি ধীর।",
    safetyNote:
      "Virtual demonstration only. Calcium reacts with water and produces flammable hydrogen; real calcium is corrosive and stored under mineral oil. Never use a flame. This is not a real-lab procedure.",
    safetyNoteBn:
      "শুধুমাত্র ভার্চুয়াল প্রদর্শন। ক্যালসিয়াম পানির সাথে বিক্রিয়া করে দাহ্য হাইড্রোজেন তৈরি করে; বাস্তব ক্যালসিয়াম ক্ষয়কারী এবং মিনারেল অয়েলে রাখা হয়। কখনো শিখা ব্যবহার করবেন না। এটি বাস্তব ল্যাব-পদ্ধতি নয়।",
    modelLimitations: [
      "Rule-generated from the selected engine inputs; no curated reactionId is assigned.",
      "Only sodium and calcium are modeled with cold water; calcium reacts slowly in reality.",
      "No enthalpy data is claimed for calcium + water, so no temperature change is reported.",
      "Solubility detail, reaction kinetics, gas escape/collection, and heat transfer are not modeled.",
    ],
    sources: ["s1-crc-handbook", "s4-crc-activity-series"],
    quiz: [
      {
        question: "What are the products of the rule-generated calcium + cold water reaction?",
        questionBn: "নিয়মে উৎপন্ন ক্যালসিয়াম + ঠান্ডা পানির বিক্রিয়ায় কী উৎপন্ন হয়?",
        options: ["CaO + H2", "Ca(OH)2 + H2", "CaH2 + O2", "Ca + H2O2"],
        optionsBn: ["CaO + H₂", "Ca(OH)₂ + H₂", "CaH₂ + O₂", "Ca + H₂O₂"],
        answerIndex: 1,
        explanation: "The engine's cold-water metal rule balances Ca + 2H2O → Ca(OH)2 + H2.",
        explanationBn: "ইঞ্জিনের ঠান্ডা-পানির ধাতু নিয়ম Ca + 2H₂O → Ca(OH)₂ + H₂ সমীকরণটি সুষম করে।",
      },
      {
        question: "Why does the starter not show a temperature rise for calcium + water?",
        questionBn: "ক্যালসিয়াম + পানির স্টার্টারে তাপমাত্রা বৃদ্ধি কেন দেখানো হয় না?",
        options: ["The reaction is endothermic", "No sourced enthalpy is modeled for this case", "Water is not present", "The reaction has no products"],
        optionsBn: ["বিক্রিয়াটি এন্ডোথার্মিক", "এই ক্ষেত্রে উৎস-সমর্থিত এনথালপি মডেল করা হয়নি", "পানি নেই", "বিক্রিয়ার কোনো উৎপন্ন পদার্থ নেই"],
        answerIndex: 1,
        explanation: "The engine explicitly avoids claiming a heat change without an enthalpy value for calcium + water.",
        explanationBn: "ক্যালসিয়াম + পানির জন্য এনথালপি মান ছাড়া ইঞ্জিন স্পষ্টভাবে তাপ পরিবর্তনের দাবি করে না।",
      },
    ],
  },
];

export const EXPERIMENT_BY_ID: Record<string, ExperimentTemplate> = Object.fromEntries(
  EXPERIMENTS.map((e) => [e.id, e]),
);
