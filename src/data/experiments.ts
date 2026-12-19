/**
 * Experiment library templates — chemistry (initial release).
 *
 * The four required demonstration experiments are validated against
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
        question: "Which reagent is limiting when 1 g Zn (0.0153 mol) reacts with 0.025 mol HCl?",
        questionBn: "১ গ্রাম Zn (০.০১৫৩ মোল) ০.০২৫ মোল HCl-এর সাথে প্রতিক্রিয়া করলে কোনটি সীমান্ত বিকারক?",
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
];

export const EXPERIMENT_BY_ID: Record<string, ExperimentTemplate> = Object.fromEntries(
  EXPERIMENTS.map((e) => [e.id, e]),
);
