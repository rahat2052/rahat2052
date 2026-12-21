# সম্পূর্ণ বিক্রিয়া-কভারেজ ও ২ডি সিমুলেশন রোডম্যাপ

**Goal:** প্রতিটি রসায়ন পদার্থ তার **প্রকৃত বৈশিষ্ট্য অনুযায়ী** বিক্রিয়া করবে — কার সাথে মেশালে কী উৎপন্ন হবে, কেমন reaction হবে (কত মোল, কত তাপ, pH কত, কোন অবক্ষেপ/গ্যাস) — সবকিছু **একই ২ডি ওয়ার্কবেঞ্চে** দৃশ্যমান হবে। কোনো ফলাফল ছাড়া আঁকা হবে না, LLM কখনো product/সংখ্যা উদ্ভাবন করবে না।

> অবস্থা (2026-12-21): **Phase 1 ✅ + Phase 2 ✅ + Phase 3 ✅ + Phase 4 ✅ + Phase 5 ✅ (সব ধাপ সম্পন্ন)** — ৬৮ compounds (oxide/organic ক্যাটাগরিসহ), rule engine (৬ পরিবার), ২,২৭৮-জোড়া coverage matrix, engine-সংখ্যা-নির্ভর ভিজ্যুয়াল, equipment workflows, palette ক্যাটাগরি ফিল্টার + দ্বিভাষিক "কেন এই বিক্রিয়া হলো" ব্যাখ্যা, engine memo, ১৫ curated reactions, ১৯ equipment, **২৯৮ tests · ২২ browser journeys** — সব live।

---

## স্থায়ী নীতিমালা (Guardrails — সব Phase-এ বাধ্যতামূলক)

1. ফলাফল শুধু **validated data + deterministic engine** থেকে; কোনো outcome হার্ডকোড করা হবে না।
2. অসমর্থিত/অপর্যাপ্ত তথ্য হলে **"পূর্বাভাস দেওয়া যায় না"** — স্পষ্ট করে বলা, জাল হিসাব নয়।
3. প্রতিটি নতুন rule-এর **source + pinned test value** থাকবে।
4. সবকিছু **২ডি** (কোনো 3D ফিরবে না), mobile/tablet/desktop responsive।
5. Bangla + English দুই ভাষায় copy।

---

## যেখানে কোনটা থাকবে (Where things live)

| বিষয় | কোথায় |
|---|---|
| পদার্থের ডেটা (নাম, formula, Ka/Kb, Ksp, ΔH, activity, color, safety) | `src/data/compounds.ts` (এখন ৩৬ → লক্ষ্য ~৯০) |
| বিক্রিয়া-নিয়ম (rule-based matcher) | নতুন `src/engines/chemistry/rules/` |
| নামী-স্পেশাল curated reactions (যাচাইকৃত, sourceসহ — rule-এর উপরে override) | `src/data/reactions.ts` (১৫টা থাকবে) |
| হিসাব (stoich, pH, Ksp/Q, gas law, ΔH) | `src/engines/chemistry/` (বিদ্যমান, নতুন rule এখানেই বসবে) |
| যন্ত্রপাতি ও তার কাজ (heat/filter/titrate/evaporate) | `src/components/lab/PropertiesPanel.tsx` + `LabBench.tsx` (spatial action) |
| ২ডি ভিজ্যুয়াল (fill, color, precipitate, bubbles, glow) | `src/components/lab/VesselGlyph.tsx` + `LabBench.tsx` |
| ফলাফল প্যানেল (equation, observations, warnings) | `AnalysisPanel.tsx` + `AnalysisView.tsx` |
| পরীক্ষণ-টিউটোরিয়াল (শুধু seed, control নয়) | `src/data/experiments.ts` |
| টেস্ট | `tests/unit/*` (rule-প্রতি pinned) + `tests/integration/*` + `scripts/browser-journeys.mjs` |

---

## Phase 1 — ডেটা-সম্পদন ও Rule-ভিত্তিক বিক্রিয়া-ইঞ্জিন (সবচেয়ে বড় ধাপ) ✅ DONE (2026-12-19)

**সমস্যা:** এখন ১৫টা নামী reaction pair আলাদা record — "সব মৌল তার ধর্ম অনুযায়ী" চাইলে pair-ভানা তালিকা বাড়ালে চলবে না। দরকার **বৈশিষ্ট্য-ভিত্তিক নিয়ম** (rule), যেটা যেকোনো জোড়ার জন্য কাজ করবে।

**কাজ:**
1. **Compound ডেটা বৃদ্ধি ৩৬ → ~৯০:** নতুন অ্যাসিড (HNO₃, HBr, HF, H₂SO₃…), ভিত্তি (Ba(OH)₂, NH₃·H₂O…), লবণ (Pb(NO₃)₂, KI, Na₂SO₄…), ধাতু (Al, Cu, Sn, Ni…), ইঙ্গিতকারী (methyl orange, litmus, BTB), জলীয় দ্রাবক ও সাধারণ reagent — প্রতিটিতে: molar mass, phase, density, solubility, safety, **acidBase (n-প্রোটন), Ka/Kb, Ksp, ΔHf, activity-series rank, রং**।
2. **নতুন rule engine** (`src/engines/chemistry/rules/`), priority সহ:
   1. **Neutralization** — যেকোনো অ্যাসিড × যেকোনো ভিত্তি → লবণ + জল; ΔH, limiting reagent, remaining-composition pH (বিদ্যমান ph.ts ব্যবহার করে)।
   2. **Carbonate/bicarbonate × অ্যাসিড** → CO₂ (ideal gas law) + লবণ + জল।
   3. **Precipitation** — cation×anion **Ksp/Q** টেবিল (AgCl, BaSO₄, Cu(OH)₂, PbI₂, CaCO₃…); solubility-rule দিয়ে fallback, status `educational-approximation` হিসেবে।
   4. **Metal × অ্যাসিড** → H₂ (activity series; হার/kinetics নয় — "not modeled")।
   5. **Metal displacement** A + B-লবণ → B + A-লবণ (activity series; pH/রং যা সমর্থিত তা-ই)।
   6. **Dissolution/hydration** — দ্রবীভূত হয়, কোনো reaction নয় → properties-only (pH থাকবে)।
   7. **Indicator color** — pH থেকে রং (এখনই আছে, rule হিসেবে সংহত)।
   8. **Fallback:** কোনো rule না মিললে → **no-reaction (properties only)** বা **not-modeled** — কখনোই উদ্ভাবন নয়।
3. **Curated special reactions** (১৫টা) সবচেয়ে উপরে override হিসেবে থাকবে (source + pinned values)।
4. **Unit tests:** প্রতিটি rule-এর pinned value (যেমন HNO₃+NaOH ξ, BaSO₄ mass, Zn+HCl gas mol)।

**Acceptance:** যেকোনো দুটি inventory chemical মিশালে ইঞ্জিন একটা সুস্পত শ্রেণিতে ফেলবে: `validated-reaction` / `no-reaction` / `not-modeled` — কোনোটাই ফাঁকা থাকবে না; tsc/eslint/vitest সবুজ।

---

## Phase 2 — কভারেজ ম্যাট্রিক্স ও বৈজ্ঞানিক যাচাই ✅ DONE (2026-12-19)

1. **Pairwise matrix test:** ✅ ৬৮ compound → **২,২৭৮ জোড়া** প্রতিটি snapshot-এ বাঁধা (`coverage-matrix.snapshot.tsv` — status/equation/pH/T/mass/gas/reason প্রতি জোড়া এক লাইনে) + determinism টেস্ট।
2. **SCIENTIFIC_VALIDATION.md** আপডেট: ✅ প্রতিটি rule-এর source, valid range, limitation + Ksp/ΔHf°/hydrolysis টেবিল + ডেটা-ফিক্স।
3. **Browser journey "kitchen-sink":** ✅ journey ১৬ — এক বেঞ্চে ৩টি মিশ্রণ (beaker A: acid+base → pH 7.00; beaker B: carbonate+acid → CO₂; test tube: Zn+HCl → H₂), প্রতিটির analysis আলাদা ও স্বচ্ছ।
4. প্রতিটি rule-এর জন্য একটি করে টিউটোরিয়াল seed (ঐচ্ছিক, control নয়) — **deferred** (ঐচ্ছিক আইটেম; MVP-এর বাইরে)।

**Acceptance:** matrix শতভাগ শ্রেণিবদ্ধ; docs আপডেটেড; journeys শুন্য error।

---

## Phase 3 — সমৃদ্ধ ২ডি ভিজ্যুয়াল ফিডব্যাক ✅ DONE (2026-12-18)

সবটাই **engine-সংখ্যা থেকে** তৈরি (animation নয়, ফলাফলের প্রতিফলন):

1. **বুদবুদ ✅:** হার ∝ gas moles — `round(moles×400)+3` (3–14, 0 → নেই),
   cycle 1–2 s ∝ moles; `vessel-bubbles` + `data-bubble-count`।
2. **অবক্ষেপ ✅:** স্তরের উচ্চতা `4 + √g × 9` px (4–24, 600 ms settling),
   রং observation key থেকে (৫ রঙের টেবিল); `data-mass-g`। `solid-dissolved`
   হলে বেঞ্চের কণা মুছে যায়।
3. **রং ✅:** `result.solutionColor.hex` (ইঙ্গিতকারী) + **pH-গ্রেডিয়েন্ট স্ট্রিপ**
   (analysis panel-এ, marker = engine pH, `ph/14 × 100%`)।
4. **তাপ ✅:** engine `Heat released`/`Temperature rise ΔT` থাকলে `−ΔH` badge
   (`vessel-exothermic`) + হালকা `.lab-warm` glow; ≥ 60 °C-তে `.lab-hot`।
5. **Titration curve গ্রাফ ✅** — Phase 4-তে সম্পন্ন (`TitrationCurve.tsx`,
   endpoint marker সহ; দেখো নিচে Phase 4)।
6. **পার্টিকেল মিনি-ভিউ (ঐচ্ছিক):** deferred (ন্যূনতম অগ্রাধিকার)।

**Tests:** `tests/unit/visuals.test.tsx` (26) — formula pins, **একই
SimulationResult থেকে analysis সংখ্যা === glyph সংখ্যা (parity)**, **১১টি
observation key-এর সবকিছুর জন্য দৃশ্য coverage**, glyph/strip render asserts।
Journey 16-এ live bubble count + `ph-strip data-ph="7"`। **298 unit tests ·
22/22 journeys · browser-proven**।

**Acceptance ✓:** প্রতিটি observation key-এর জন্য দৃশ্য আছে; দৃশ্য ও analysis
panel একই engine result থেকে (test দিয়ে প্রমাণ)।

---

## Phase 4 ✅ — যন্ত্রপাতির প্রকৃত কাজের প্রবাহ (equipment workflows)

> অবস্থা (2026-12-18): **সম্পন্ন** — `workspace-store`-এ evaporation/filter/deliverTitrant
> actions (সব mass-conserving, engine-driven), `TitrationCurve.tsx` + `SolidPieces`
> ভিজ্যুয়াল, PropertiesPanel-এ heat-on/off · filtration · titration UI।
> **20 unit tests (`tests/unit/workflows.test.ts`) · journeys 17–21 browser-proven ·
> 298/298 + 22/22 (Phase 5 মিলিয়ে)।**

1. **Burner + container ✅:** `heat-on-btn`/`heat-off-btn` — চালু থাকলে +১ °C প্রতি ০.৪ সেকেন্ডে (gradual), engine recompute (thermometer live reading ও analysis chip একই সংখ্যা দেখায়); `heat-target-btn` আগের মতো টার্গেট-হিট চালিয়ে যায়।
2. **Evaporation ✅:** dish/watch-glass উষ্ণ হলে পানি উর্ধ্বস্থ (≈০.২ mL/°C), volume কমে; solubility জানা হলে excess ঘনীভূত হয় — **6 M NaCl × 20 mL → +১০ °C ×৫ → V = 10 mL + ≈৩.৪১ g crystals** (মোট ভর সংরক্ষিত: ৩.৬ g পানিতে দ্রবীভূত)। গলিত পানি (open vessel) ১০০ °C-এও বাষ্পীভূত হয়।
3. **Filtration ✅:** funnel-এ source/receiver বাছাই → `filter-btn` — engine-এর অবক্ষেপ উৎসে **residue** হয় (`vessel-solids` + `residue (filtered)` row, যেমন AgCl 0.143 g), পরিষ্কার তরল + অতিরিক্ত বিকারক গ্রহণকারীতে যায় (একবারে একটি আয়ন এক উৎস থেকে কাটা — একাধিক উৎস হলে সৎ "Not modeled", কিছুই বদলায় না)।
4. **Titration kit ✅:** burette থেকে ▸1/▸5 mL মাপা নিঃসরণ → প্রতিটিতে ফ্লাস্কের engine pH লগ → Analysis panel-এ **টাইট্রেশন বক্ররেখা** + endpoint marker; 0.1 M HCl × 25 mL vs 0.1 M NaOH → **endpoint ≈ 25 mL (pH 2.7 → 7.0)**, প্রথম কঠিন max |ΔpH/ΔV| থেকে।
5. **Pipette/dropper ✅:** cap-10 পাত্র draw → dispense (transfer flow-এই; journey 21: beaker→dropper 10 mL, dropper→test tube 10 mL, উভয় পাত্রের state সঠিক)।
6. **Thermometer/balance/stirrer ✅:** আগেরটা চলছে + নতুন কাজের সাথে যুক্ত — stirrer journey 17-এ (`stir-btn`), therm/balance journey 12-এ।

**Acceptance ✓:** প্রতিটি workflow-এ browser journey (17 বার্নার, 18 বাষ্পীকরণ, 19 ছেঁকা, 20 টাইট্রেশন, 21 ড্রপার); প্রতিটি পদক্ষেপে দুই container-এর state সঠিক (journey-এ assert + `workflows.test.ts` পিন)।

---

## Phase 5 ✅ — উপস্থাপন, ভাষা, পারফরম্যান্স ও ডিপ্লয়

> অবস্থা (2026-12-21): **সম্পন্ন** — palette-এ **oxide/organic** ক্যাটাগরি (৬টি নতুন
> sourced compound: CO₂, CaO, SiO₂, glucose, sucrose, urea → মোট ৬৮), সৎ
> **oxide guard** (CO₂+NaOH → not-modeled, SiO₂+H₂O → no-reaction), দ্বিভাষিক
> **"কেন এই বিক্রিয়া হলো"** ব্যাখ্যা (৮টি reaction type, curated vs rule উৎসসহ),
> **engine memo** (drag-এ রসায়ন আবার চলে না), palette-র কার্ড badge + phase শব্দ
> বাংলায়। **298/298 tests · 22/22 journeys · bundle ~0.3 MB gzipped · PR → merge → Vercel live।**

1. **UI সাজানো ✅:** palette-এ নতুন category **oxide** + **organic** (কার্ডের badge ও phase শব্দও বাংলায়); analysis panel-এ `analysis-why` — "কেন এই reaction হলো" (উভয় ভাষায়, কোন উৎস থেকে মিল এলো তাও বলে)।
2. **Bangla ✅:** নতুন সব copy `L()` pattern-এ (why-block, guard-এর বাংলা বার্তা, ক্যাটাগরি/phase লেবেল); equipment/chemical nameBn — ৬৮/৬৮ + ১৯/১৯ পূর্ণ।
3. **পারফরম্যান্স ✅:** `runSimulationCached` — input-হ্যাশ-কীড মেমো (identity fast-path); drag/position বদলে ইঞ্জিন আবার চলে না; bundle **1.2 MB raw / ~0.3 MB gzipped JS** (হালকা বাজেট অক্ষত)।
4. **QA গেট ✅:** tsc 0 · eslint 0 · **vitest 298/298** (নতুন `phase5.test.ts` + matrix ২,২৭৮ জোড়া re-pinned) · build ok · **সব ২২ browser journeys সবুজ (ISSUES 0)** — journey 22 নতুন।
5. **Docs ✅:** TESTING/IMPLEMENTATION_STATUS/README/about/CHANGELOG/SCIENTIFIC_VALIDATION/ROADMAP আপডেট → **PR → merge → Vercel deploy → লাইভ (PROMOTED)** — আগের মতোই।

---

## ধারাক্রম ও আনুমানিক আয়তন

| Phase | মূল ফলাফল | আপেক্ষিক আকার |
|---|---|---|
| 1 | Rule engine + ~৯০ compound data | সবচেয়ে বড় |
| 2 | ~৪০০০ জোড়ার matrix + validation docs | মাঝারি |
| 3 | ২ডি ভিজ্যুয়াল (bubble/precipitate/color/glow) | মাঝারি |
| 4 | Titration, evaporation, filtration, burner workflows | মাঝারি-বড় |
| 5 | UI/i18n/perf/QA/deploy | ছোট |

**এক লাইনে:** Phase 1 শেষ হলেই "যেকোনো দুটি পদার্থ মিশালে সঠিক ও সৎ ফলাফল" চালু হয়; Phase 2–3 তা যাচাই ও দৃশ্যমান করে; Phase 4 যন্ত্রগুলোকে সত্যিকারের কাজে নামিয়েছে; Phase 5 সব ভাষায়, পরীক্ষা করে লাইভ করেছে — **MVP রোডম্যাপ সম্পূর্ণ (১–৫)**।
