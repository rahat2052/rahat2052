# সম্পূর্ণ বিক্রিয়া-কভারেজ ও ২ডি সিমুলেশন রোডম্যাপ

**Goal:** প্রতিটি রসায়ন পদার্থ তার **প্রকৃত বৈশিষ্ট্য অনুযায়ী** বিক্রিয়া করবে — কার সাথে মেশালে কী উৎপন্ন হবে, কেমন reaction হবে (কত মোল, কত তাপ, pH কত, কোন অবক্ষেপ/গ্যাস) — সবকিছু **একই ২ডি ওয়ার্কবেঞ্চে** দৃশ্যমান হবে। কোনো ফলাফল ছাড়া আঁকা হবে না, LLM কখনো product/সংখ্যা উদ্ভাবন করবে না।

> অবস্থা (2026-12-19): Phase 1 ✅ + Phase 2 ✅ — ৬২ compounds, rule engine (৬ পরিবার), ১৮৯১-জোড়া coverage matrix, ১৫ curated reactions, ১৫ equipment, ১৬ browser journeys — সব live (`94ad3e6`+)। পরবর্তী: Phase 3 (২ডি ভিজ্যুয়াল)।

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

1. **Pairwise matrix test:** ✅ ৬২ compound → **১,৮৯১ জোড়া** প্রতিটি snapshot-এ বাঁধা (`coverage-matrix.snapshot.tsv` — status/equation/pH/T/mass/gas/reason প্রতি জোড়া এক লাইনে) + determinism টেস্ট।
2. **SCIENTIFIC_VALIDATION.md** আপডেট: ✅ প্রতিটি rule-এর source, valid range, limitation + Ksp/ΔHf°/hydrolysis টেবিল + ডেটা-ফিক্স।
3. **Browser journey "kitchen-sink":** ✅ journey ১৬ — এক বেঞ্চে ৩টি মিশ্রণ (beaker A: acid+base → pH 7.00; beaker B: carbonate+acid → CO₂; test tube: Zn+HCl → H₂), প্রতিটির analysis আলাদা ও স্বচ্ছ।
4. প্রতিটি rule-এর জন্য একটি করে টিউটোরিয়াল seed (ঐচ্ছিক, control নয়) — **deferred** (ঐচ্ছিক আইটেম; Phase 5-এর UI/i18n কাজের সাথে যোগ হবে)।

**Acceptance:** matrix শতভাগ শ্রেণিবদ্ধ; docs আপডেটেড; journeys শুন্য error।

---

## Phase 3 — সমৃদ্ধ ২ডি ভিজ্যুয়াল ফিডব্যাক (সব reaction-এ দৃশ্যমান)

সবটাই **engine-সংখ্যা থেকে** তৈরি (animation নয়, ফলাফলের প্রতিফলন):

1. **বুদবুদ:** হার ∝ gas moles (কত mol CO₂/H₂ হলো তার সমানুপাতে), থামবে যখন শেষ।
2. **অবক্ষেপ:** স্তরের উচ্চতা ∝ precipitate grams; পরিষ্কার settling।
3. **রং:** solutionColor + pH-গ্রেডিয়েন্ট স্ট্রিপ (selected container-এ pH স্কেল)।
4. **তাপ:** তাপমাত্রা বাড়লে হালকা glow + badge; exothermic ΔH চিহ্ন।
5. **Titration curve গ্রাফ** (Phase 4-এর সাথে) — pH vs volume, engine থেকে।
6. **পার্টিকেল মিনি-ভিউ (ঐচ্ছিক):** নির্বাচিত container-এ ২ডি ডট দিয়ে species — শুধু তখনই যখন data আছে।

**Acceptance:** প্রতিটি observation key-এর জন্য দৃশ্য আছে; দৃশ্য ও analysis panel একই engine result থেকে (test দিয়ে প্রমাণ)।

---

## Phase 4 — যন্ত্রপাতির প্রকৃত কাজের প্রবাহ (equipment workflows)

1. **Burner + container (spatial):** বার্নার container-এর নিচে/কাছে টানলে হিট চালু — উষ্ণতা ধীরে বাড়ে, ইঞ্জিন recompute।
2. **Evaporation:** dish/watch-glass + heat → পানি কমে (volume কমে), saturation হলে দ্রাবণীয়তা অনুযায়ী **crystallize** (কেমিক্যাল সঠিক)।
3. **Filtration (funnel + filter paper):** অবক্ষেপযুক্ত মিশ্রণ ছেঁকে solid/liquid আলাদা — উভয় container-এর contents বদলায়।
4. **Titration kit:** burette (মাপা volume) + flask + ইঙ্গিতকারী → engine titration curve, endpoint (pH jump) + volume হিসাব।
5. **Pipette/dropper:** টানা-নিঃসরণ explicit পদক্ষেপ (draw → dispense)।
6. **Thermometer/balance/stirrer:** বর্তমানটা চলবে + নতুন কাজের সাথে যুক্ত।

**Acceptance:** প্রতিটি workflow-এ browser journey; প্রতিটি পদক্ষেপে দুই container-এর state সঠিক থাকে।

---

## Phase 5 — উপস্থাপন, ভাষা, পারফরম্যান্স ও ডিপ্লয়

1. **UI সাজানো:** palette-এ নতুন category (oxides, organics…); analysis panel-এ rule-এর ব্যাখ্যা ("কেন এই reaction হলো") — উভয় ভাষায়।
2. **Bangla:** নতুন সব copy, observation, warning — `useL()` pattern-এ; equipment/chemical nameBn।
3. **পারফরম্যান্স:** অনেক container হলে engine memoize; bundle size দেখা (lightweight থাকতে হবে)।
4. **QA গেট:** tsc 0 · eslint 0 · vitest (নতুন rule-tes সহ) · build · **সব browser journeys + নতুন journeys** — সবুজ না হলে ship হবে না।
5. **Docs:** ARCHITECTURE/TESTING/IMPLEMENTATION_STATUS/CHANGELOG আপডেট → **PR → merge → Vercel deploy → লাইভ browser-proof** (আগের মতোই)।

---

## ধারাক্রম ও আনুমানিক আয়তন

| Phase | মূল ফলাফল | আপেক্ষিক আকার |
|---|---|---|
| 1 | Rule engine + ~৯০ compound data | সবচেয়ে বড় |
| 2 | ~৪০০০ জোড়ার matrix + validation docs | মাঝারি |
| 3 | ২ডি ভিজ্যুয়াল (bubble/precipitate/color/glow) | মাঝারি |
| 4 | Titration, evaporation, filtration, burner workflows | মাঝারি-বড় |
| 5 | UI/i18n/perf/QA/deploy | ছোট |

**এক লাইনে:** Phase 1 শেষ হলেই "যেকোনো দুটি পদার্থ মিশালে সঠিক ও সৎ ফলাফল" চালু হয়; Phase 2–3 তা যাচাই ও দৃশ্যমান করে; Phase 4 যন্ত্রগুলোকে সত্যিকারের কাজে নামায়; Phase 5 সব ভাষায়, পরীক্ষা করে, লাইভ করে।
