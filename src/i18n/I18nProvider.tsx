/**
 * Lightweight i18n: typed dictionaries for English and Bangla.
 * English is the source of truth; Bangla strings are authored for this
 * project. Missing keys fall back to English rather than showing blanks.
 */
"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { loadPreferences, persistPreferences } from "@/services/storage";

export type Locale = "en" | "bn";

const en = {
  "app.name": "Universal Virtual Science Lab",
  "app.tagline": "Interactive hybrid laboratory for chemistry — calculations you can trust.",
  "app.virtualBanner":
    "This is a virtual educational environment. Nothing here is a real laboratory measurement.",

  "nav.home": "Home",
  "nav.lab": "Virtual Lab",
  "nav.labShort": "Lab",
  "nav.experiments": "Experiment Library",
  "nav.experimentsShort": "Experiments",
  "nav.periodicTable": "Periodic Table",
  "nav.periodicShort": "Periodic",
  "nav.chemicals": "Chemical Explorer",
  "nav.chemicalsShort": "Chemicals",
  "nav.explore": "Explore",
  "nav.exploreMore": "Explore more",
  "nav.calculators": "Scientific Calculators",
  "nav.learning": "Learning Center",
  "nav.myExperiments": "My Experiments",
  "nav.about": "About / Help",
  "nav.physics": "Physics",
  "nav.biology": "Biology",
  "nav.comingLater": "coming later",
  "nav.skipToContent": "Skip to main content",
  "nav.menu": "Main menu",
  "nav.openMenu": "Open menu",
  "nav.closeMenu": "Close menu",

  "home.heroTitle": "Run real chemistry — with real calculations",
  "home.heroBody":
    "Place equipment on one open-ended bench, add chemicals with real quantities, pour and heat — every number is computed by a deterministic engine from the actual contents, with stated assumptions — never from guesswork.",
  "home.ctaLab": "Enter the Virtual Lab",
  "home.ctaExperiments": "Browse experiments",
  "home.howTitle": "How it works",
  "home.step1": "Open one open-ended workbench",
  "home.step1Body": "A single permanent lab — drag equipment anywhere on the bench. No separate experiment screens.",
  "home.step2": "Add your own chemicals",
  "home.step2Body": "Search the inventory (68 chemicals), choose amounts and concentrations in real units (mL, g, mol, M), add to any container.",
  "home.step3": "Combine and inspect",
  "home.step3Body": "Pour, heat and mix — the engine computes pH, temperature and observations from each container's actual contents.",
  "home.step4": "Save and report",
  "home.step4Body": "Save sessions locally, reopen them, and export a virtual lab report.",
  "home.disciplinesTitle": "Disciplines",
  "home.chemistryStatus": "Available now",
  "home.physicsStatus": "Planned — not implemented yet",
  "home.biologyStatus": "Planned — not implemented yet",
  "home.safetyTitle": "Safety first",
  "home.safetyBody":
    "Hazard labels and incompatibility warnings are shown for every chemical. This app never provides real-world synthesis instructions for dangerous substances.",

  "lab.title": "Virtual Laboratory",
  "lab.inventory": "Inventory",
  "lab.equipment": "Equipment",
  "lab.chemicals": "Chemicals",
  "lab.properties": "Properties & controls",
  "lab.log": "Experiment log",
  "lab.viewLaboratory": "Laboratory",
  "lab.viewMolecular": "Molecules",
  "lab.viewAnalysis": "Analysis",
  "lab.run": "Run experiment",
  "lab.reset": "Reset",
  "lab.save": "Save session",
  "lab.saved": "Saved",
  "lab.mode": "Learning mode",
  "lab.modeGuided": "Guided",
  "lab.modeFree": "Free exploration",
  "lab.modeChallenge": "Challenge",
  "lab.temperature": "Temperature",
  "lab.totalVolume": "Total solution volume",
  "lab.add": "Add",
  "lab.place": "Place on bench",
  "lab.remove": "Remove",
  "lab.empty": "Nothing on the bench yet.",
  "lab.emptyHint": "Place equipment from the inventory, then add chemicals.",
  "lab.selected": "Selected",
  "lab.noSelection": "Select an item on the bench or from the inventory.",
  "lab.addSubstance": "Add substance",
  "lab.amount": "Amount",
  "lab.concentration": "Concentration",
  "lab.capacityFull": "Capacity reached",
  "lab.bench": "Laboratory bench",
  "lab.results": "Results",
  "lab.noResult": "Add a substance to this container to see results.",
  "lab.guide": "Guided steps",
  "lab.quiz": "Check your understanding",

  "analysis.balanced": "Balanced equation",
  "analysis.reactionType": "Reaction type",
  "analysis.limiting": "Limiting reagent",
  "analysis.calculated": "Calculated quantities",
  "analysis.ph": "pH",
  "analysis.temperature": "Final temperature",
  "analysis.observations": "Observations",
  "analysis.warnings": "Warnings & safety",
  "analysis.limitations": "Model limitations & assumptions",
  "analysis.sources": "Sources",
  "analysis.notModeled": "Not modeled",
  "analysis.validation": "Validation status",
  "analysis.products": "Species after reaction",
  "analysis.unreacted": "Unreacted",
  "analysis.graph": "Graph",

  "molecular.title": "Molecular view",
  "molecular.conceptual":
    "Conceptual diagrams — stylized for learning, not a quantum or molecular-dynamics simulation.",
  "molecular.webglFallback":
    "3D view unavailable (no WebGL). Showing 2D conceptual diagrams instead.",
  "molecular.reactants": "Reactants",
  "molecular.products": "Products",

  "periodic.title": "Periodic Table",
  "periodic.search": "Search by name, symbol, or atomic number",
  "periodic.filterCategory": "Filter by category",
  "periodic.all": "All",
  "periodic.compare": "Compare selected",
  "periodic.compareHint": "Select up to 3 elements to compare.",
  "periodic.atomicMass": "Atomic mass",
  "periodic.electronegativity": "Electronegativity (Pauling)",
  "periodic.melt": "Melting point",
  "periodic.boil": "Boiling point",
  "periodic.density": "Density",
  "periodic.config": "Electron configuration",
  "periodic.phase": "Phase at25 °C",
  "periodic.unavailable": "not available",
  "periodic.noneFound": "No elements match your search.",
  "periodic.kbdHint":
    "Keyboard navigation: use the arrow keys to move between elements, Home and End to jump within a row, and Enter to open the details. Hold Control with Home or End to jump to the first or last element.",
  "periodic.clickHint": "Click an element for details.",
  "periodic.matchCount": "{n} / {total} match",

  "chemicals.title": "Chemical Explorer",
  "chemicals.search": "Search chemicals by name, formula, or synonym",
  "chemicals.hazards": "Hazards",
  "chemicals.properties": "Properties",
  "chemicals.usedIn": "Used in experiments",
  "chemicals.noResults": "No chemicals match your search.",
  "chemicals.solubility": "Solubility in water (~20 °C)",
  "chemicals.molarMass": "Molar mass",
  "chemicals.density": "Density",
  "chemicals.category": "Category",
  "chemicals.allCategories": "All categories",
  "chemicals.phase": "Physical state",

  "calc.title": "Scientific Calculators",
  "calc.molarMass": "Molar mass",
  "calc.molarMassHint": "Enter a formula like Ca(OH)2 or CuSO4·5H2O",
  "calc.moles": "Mole ⇄ mass ⇄ particles",
  "calc.molarity": "Molarity",
  "calc.dilution": "Dilution (C₁V₁ = C₂V₂)",
  "calc.stoich": "Stoichiometry",
  "calc.ph": "pH calculator",
  "calc.gas": "Ideal gas law",
  "calc.calculate": "Calculate",
  "calc.result": "Result",
  "calc.error": "Invalid input",

  "learn.title": "Learning Center",
  "learn.comingSoon": "More lessons planned for future releases.",

  "saved.title": "My Experiments",
  "saved.empty": "No saved experiments yet. Run one in the lab and press Save.",
  "saved.open": "Open",
  "saved.delete": "Delete",
  "saved.duplicate": "Duplicate",
  "saved.report": "Export report (PDF)",
  "saved.opened": "Opened saved session",

  "report.title": "Virtual Experiment Report",
  "report.warning":
    "This report documents a virtual computer simulation — it is not a record of real laboratory measurements.",
  "report.print": "Print / Save as PDF",
  "report.generated": "Generated",

  "about.title": "About & Help",
  "about.whatTitle": "What this is",
  "about.whatBody":
    "A hybrid virtual science laboratory: an open-ended 2D workbench with live visual feedback and scientific analysis powered by a deterministic chemistry engine. Built for SSC/HSC learners, university students, teachers, and independent learners.",
  "about.scienceTitle": "How science is handled",
  "about.scienceBody":
    "Only curated, validated reactions are simulated. Calculations state their assumptions and valid ranges. When a model cannot compute an effect reliably, the app says 'not modeled' instead of inventing a result.",
  "about.dataTitle": "Data sources",
  "about.dataBody":
    "Element data from the Bowserinator Periodic-Table-JSON dataset (CC BY-SA 3.0, aggregating Wikipedia data), retrieved 2026-12-18. Reaction and property data follow standard textbook references — see DATA_SOURCES.md in the repository.",
  "about.helpTitle": "How to use the lab",
  "about.helpBody":
    "1. Open the Virtual Lab — one open-ended workbench. 2. Place equipment from the left panel and drag it anywhere on the bench. 3. Select a container, pick chemicals, choose amounts/concentrations and add them. 4. Pour a chosen volume, combine two containers, stir, read volumes, heat or cool, and empty. The lab notebook under the bench lists every step and can repeat it. The engine computes results from the actual contents. 5. Read observations and calculated results in the bottom analysis panel. 6. Undo/redo, save locally, reopen, and export a report. Optional tutorials in the Experiment Library seed the bench with a validated setup.",
  "about.limitationsTitle": "Known limitations",
  "about.limitationsBody":
    "Reaction kinetics, activity coefficients, and temperature-dependent equilibrium constants are not modeled. Physics and biology engines are planned but not implemented. All data shown here is educational, not a substitute for professional references.",
  "about.privacyTitle": "Privacy",
  "about.privacyBody":
    "Saved experiments stay in your browser (IndexedDB). No account, no server, no tracking in this release.",

  "lab.synchronizedViews": "Laboratory, Molecules, and Analysis share one experiment state.",
  "lab.chooseExperiment": "Experiment",
  "lab.pleaseChoose": "Please choose…",
  "lab.template": "Template",
  "lab.benchContents": "Bench contents",
  "lab.freeHint": "Select a vessel on the bench, then add a chemical to it.",
  "lab.excessNote": "In excess — leftovers are reported honestly by the engine.",
  "lab.savedAs": "Saved as",
  "lab.start": "Start in lab",
  "lab.notSupported": "Physics and Biology engines are coming later — nothing is simulated yet.",
  "common.running": "Running…",
  "common.saving": "Saving…",
  "common.generateReport": "Generate report",
  "common.search": "Search",
  "common.back": "Back",
  "common.close": "Close",
  "common.save": "Save",
  "common.open": "Open",
  "common.cancel": "Cancel",
  "common.loading": "Loading…",
  "common.language": "Language",
  "common.notModeled": "not modeled",
  "common.yes": "Yes",
  "common.no": "No",
} as const;

export type TranslationKey = keyof typeof en;

const bn: Partial<Record<TranslationKey, string>> = {
  "app.name": "ইউনিভার্সাল ভার্চুয়াল সায়েন্স ল্যাব",
  "app.tagline": "রসায়নের জন্য ইন্টারঅ্যাক্টিভ হাইব্রিড ল্যাব — বিশ্বস্ত হিসাবসহ।",
  "app.virtualBanner": "এটি একটি ভার্চুয়াল শিক্ষামূলক পরিবেশ। এখানকার কোনো ফলাফল প্রকৃত ল্যাব পরীক্ষার নয়।",

  "nav.home": "হোম",
  "nav.lab": "ভার্চুয়াল ল্যাব",
  "nav.labShort": "ল্যাব",
  "nav.experiments": "পরীক্ষণ লাইব্রেরি",
  "nav.experimentsShort": "পরীক্ষণ",
  "nav.periodicTable": "পিরিয়ডিক টেবিল",
  "nav.periodicShort": "পর্যায় সারণি",
  "nav.chemicals": "রাসায়নিক অন্বেষক",
  "nav.chemicalsShort": "রাসায়নিক",
  "nav.explore": "আরও",
  "nav.exploreMore": "আরও দেখুন",
  "nav.calculators": "বৈজ্ঞানিক ক্যালকুলেটর",
  "nav.learning": "শেখার কেন্দ্র",
  "nav.myExperiments": "আমার পরীক্ষণ",
  "nav.about": "সম্পর্কে / সহায়তা",
  "nav.physics": "পদার্থবিজ্ঞান",
  "nav.biology": "জীববিজ্ঞান",
  "nav.comingLater": "পরবর্তীতে আসছে",
  "nav.skipToContent": "মূল কন্টেন্টে যান",
  "nav.menu": "প্রধান মেনু",
  "nav.openMenu": "মেনু খুলুন",
  "nav.closeMenu": "মেনু বন্ধ করুন",

  "home.heroTitle": "প্রকৃত রসায়ন চালান — প্রকৃত হিসাবসহ",
  "home.heroBody":
    "একটি উন্মুক্ত বেঞ্চে যন্ত্রপাতি রাখুন, প্রকৃত পরিমাণে রসায়ন যোগ করুন, ঢালুন ও উত্তপ্ত করুন — প্রতিটি সংখ্যা প্রকৃত উপাদান থেকে নির্দিষ্ট ইঞ্জিন গণনা করে, অনুমান থেকে নয়।",
  "home.ctaLab": "ভার্চুয়াল ল্যাবে ঢুকুন",
  "home.ctaExperiments": "পরীক্ষণ দেখুন",
  "home.howTitle": "যেভাবে কাজ করে",
  "home.step1": "একটি উন্মুক্ত ওয়ার্কবেঞ্চ খুলুন",
  "home.step1Body": "একটি স্থায়ী ল্যাব — যন্ত্রপাতি বেঞ্চের যেকোনো জায়গায় টেনে রাখুন। আলাদা পরীক্ষণ পর্দা নেই।",
  "home.step2": "নিজের রসায়ন যোগ করুন",
  "home.step2Body": "তালিকা থেকে খুঁজে নিন (৬৮টি রাসায়নিক), প্রকৃত এককে (মি.লি., গ্রাম, মোল, M) পরিমাণ ও ঘনমাত্রা দিয়ে যেকোনো পাত্রে যোগ করুন।",
  "home.step3": "মিশিয়ে পরীক্ষা করুন",
  "home.step3Body": "ঢালুন, উত্তপ্ত করুন, মিশিয়ে নিন — প্রতিটি পাত্রের প্রকৃত উপাদান থেকে ইঞ্জিন pH, তাপমাত্রা ও পর্যবেক্ষণ গণনা করে।",
  "home.step4": "সংরক্ষণ ও প্রতিবেদন",
  "home.step4Body": "সেশন স্থানীয়ভাবে সংরক্ষণ, আবার খুলুন, ভার্চুয়াল প্রতিবেদন রপ্তানি করুন।",
  "home.disciplinesTitle": "বিভাগসমূহ",
  "home.chemistryStatus": "এখনই পাওয়া যায়",
  "home.physicsStatus": "পরিকল্পিত — এখনো বাস্তবায়িত নয়",
  "home.biologyStatus": "পরিকল্পিত — এখনো বাস্তবায়িত নয়",
  "home.safetyTitle": "নিরাপত্তা প্রথমে",
  "home.safetyBody":
    "প্রতিটি রসায়নিকের জন্য বিপদ সংকেত ও অসামঞ্জস্যের সতর্কতা দেখানো হয়। এই অ্যাপ কখনো বিপজ্জনক পদার্থের প্রকৃত প্রস্তুত নির্দেশনা দেয় না।",

  "lab.title": "ভার্চুয়াল ল্যাবরেটরি",
  "lab.inventory": "তালিকা",
  "lab.equipment": "যন্ত্রপাতি",
  "lab.chemicals": "রসায়নিক",
  "lab.properties": "বৈশিষ্ট্য ও নিয়ন্ত্রণ",
  "lab.log": "পরীক্ষণ লগ",
  "lab.viewLaboratory": "ল্যাবরেটরি",
  "lab.viewMolecular": "অণু",
  "lab.viewAnalysis": "বিশ্লেষণ",
  "lab.run": "পরীক্ষণ চালান",
  "lab.reset": "রিসেট",
  "lab.save": "সেশন সংরক্ষণ",
  "lab.saved": "সংরক্ষিত",
  "lab.mode": "শেখার মোড",
  "lab.modeGuided": "নির্দেশিত",
  "lab.modeFree": "স্বাধীন অন্বেষণ",
  "lab.modeChallenge": "চ্যালেঞ্জ",
  "lab.temperature": "তাপমাত্রা",
  "lab.totalVolume": "মোট দ্রবণের আয়তন",
  "lab.add": "যোগ",
  "lab.place": "বেঞ্চে রাখুন",
  "lab.remove": "সরান",
  "lab.empty": "এখনো বেঞ্চে কিছু নেই।",
  "lab.emptyHint": "তালিকা থেকে যন্ত্রপাতি রাখুন, এরপর রসায়নিক যোগ করুন।",
  "lab.selected": "নির্বাচিত",
  "lab.noSelection": "বেঞ্চ বা তালিকা থেকে একটি আইটেম বেছে নিন।",
  "lab.addSubstance": "পদার্থ যোগ",
  "lab.amount": "পরিমাণ",
  "lab.concentration": "ঘনমাত্রা",
  "lab.capacityFull": "ধারণক্ষমতা পূর্ণ",
  "lab.bench": "ল্যাবরেটরি বেঞ্চ",
  "lab.results": "ফলাফল",
  "lab.noResult": "ফলাফল দেখতে এই পাত্রে একটি পদার্থ যোগ করুন।",
  "lab.guide": "নির্দেশিত ধাপ",
  "lab.quiz": "নিজেকে যাচাই করুন",

  "analysis.balanced": "সমতুল্র সমীকরণ",
  "analysis.reactionType": "প্রতিক্রিয়ার ধরন",
  "analysis.limiting": "সীমান্ত বিকারক",
  "analysis.calculated": "গণনা করা রাশি",
  "analysis.ph": "pH",
  "analysis.temperature": "চূড়ান্ত তাপমাত্রা",
  "analysis.observations": "পর্যবেক্ষণ",
  "analysis.warnings": "সতর্কতা ও নিরাপত্তা",
  "analysis.limitations": "মডেলের সীমাবদ্ধতা ও অনুমান",
  "analysis.sources": "উৎস",
  "analysis.notModeled": "মডেল করা হয়নি",
  "analysis.validation": "যাচাইয়ের অবস্থা",
  "analysis.products": "প্রতিক্রিয়ার পরের বস্তু",
  "analysis.unreacted": "অপ্রতিক্রিয়া",
  "analysis.graph": "গ্রাফ",

  "molecular.title": "অণু দৃশ্য",
  "molecular.conceptual":
    "ধারণামূলক চিত্র — শেখার জন্য সরলীকৃত; কোয়ান্টাম বা মলিকিউলার-ডাইনামিক্স সিমুলেশন নয়।",
  "molecular.webglFallback": "৩ডি দৃশ্য পাওয়া যায়নি (WebGL নেই)। ২ডি ধারণামূলক চিত্র দেখানো হচ্ছে।",
  "molecular.reactants": "বিকারক",
  "molecular.products": "উৎপাদ",

  "periodic.title": "পিরিয়ডিক টেবিল",
  "periodic.search": "নাম, প্রতীক বা পারমাণবিক সংখ্যা দিয়ে খুঁজুন",
  "periodic.filterCategory": "শ্রেণি দিয়ে ছাঁকুনি",
  "periodic.all": "সব",
  "periodic.compare": "নির্বাচিত তুলনা",
  "periodic.compareHint": "তুলনার জন্য সর্বোচ্চ ৩টি মৌল বেছে নিন।",
  "periodic.atomicMass": "পারমাণবিক ভর",
  "periodic.electronegativity": "তড়িৎ-ঋণাত্মকতা (পালিং)",
  "periodic.melt": "গলনাঙ্ক",
  "periodic.boil": "স্ফুটনাঙ্ক",
  "periodic.density": "ঘনত্ব",
  "periodic.config": "ইলেকট্রন বিন্যাস",
  "periodic.phase": "২৫° সে.-এ পদার্থের অবস্থা",
  "periodic.unavailable": "তথ্য নেই",
  "periodic.noneFound": "কোনো মৌল মেলেনি।",
  "periodic.kbdHint":
    "কীবোর্ড নেভিগেশন: মৌলগুলোর মধ্যে যেতে তীরচিহ্ন ব্যবহার করুন, সারির ভেতরে যেতে Home ও End, আর বিস্তারিত খুলতে Enter চাপুন। প্রথম বা শেষ মৌলে যেতে Control সহ Home বা End চাপুন।",
  "periodic.clickHint": "বিস্তারিত দেখতে একটি মৌলে ক্লিক করুন।",
  "periodic.matchCount": "{n} / {total} মিল",

  "chemicals.title": "রাসায়নিক অন্বেষক",
  "chemicals.search": "নাম, সূত্র বা সমার্থক নাম দিয়ে খুঁজুন",
  "chemicals.hazards": "বিপদ",
  "chemicals.properties": "বৈশিষ্ট্য",
  "chemicals.usedIn": "যে পরীক্ষণে ব্যবহৃত",
  "chemicals.noResults": "কোনো পদার্থ মেলেনি।",
  "chemicals.solubility": "পানিতে দ্রাব্যতা (~২০° সে.)",
  "chemicals.molarMass": "মোলার ভর",
  "chemicals.density": "ঘনত্ব",
  "chemicals.category": "ধরন",
  "chemicals.allCategories": "সব ধরন",
  "chemicals.phase": "পদার্থের অবস্থা",

  "calc.title": "বৈজ্ঞানিক ক্যালকুলেটর",
  "calc.molarMass": "মোলার ভর",
  "calc.molarMassHint": "যেমন Ca(OH)2 বা CuSO4·5H2O সূত্র লিখুন",
  "calc.moles": "মোল ⇄ ভর ⇄ কণা",
  "calc.molarity": "ঘনমাত্রা (মোলারিটি)",
  "calc.dilution": "বিচ্ছুরণ (C₁V₁ = C₂V₂)",
  "calc.stoich": "স্টোয়িওমিট্রি",
  "calc.ph": "pH ক্যালকুলেটর",
  "calc.gas": "আদর্শ গ্যাস সমীকরণ",
  "calc.calculate": "হিসাব করুন",
  "calc.result": "ফলাফল",
  "calc.error": "ভুল ইনপুট",

  "learn.title": "শেখার কেন্দ্র",
  "learn.comingSoon": "ভবিষ্যৎ রিলিজে আরও পাঠ যোজনা করা হবে।",

  "saved.title": "আমার পরীক্ষণ",
  "saved.empty": "এখনো কিছু সংরক্ষিত নেই। ল্যাবে একটি পরীক্ষণ চালিয়ে Save চাপুন।",
  "saved.open": "খুলুন",
  "saved.delete": "মুছুন",
  "saved.duplicate": "কপি",
  "saved.report": "প্রতিবেদন রপ্তানি (PDF)",
  "saved.opened": "সংরক্ষিত সেশন খোলা হয়েছে",

  "report.title": "ভার্চুয়াল পরীক্ষণ প্রতিবেদন",
  "report.warning":
    "এই প্রতিবেদন একটি ভার্চুয়াল কম্পিউটার সিমুলেশন নথিপত্র — প্রকৃত ল্যাব পরিমাপের রেকর্ড নয়।",
  "report.print": "প্রিন্ট / PDF হিসেবে সংরক্ষণ",
  "report.generated": "তৈরি",

  "about.title": "সম্পর্কে ও সহায়তা",
  "about.whatTitle": "এটি কী",
  "about.whatBody":
    "একটি হাইব্রিড ভার্চুয়াল বিজ্ঞান গবেষণাগার: উন্মুক্ত ২ডি ওয়ার্কবেঞ্চ, সরাসরি ভিজ্যুয়াল ফিডব্যাক ও নির্দিষ্ট রসায়ন ইঞ্জিন-চালিত বৈজ্ঞানিক বিশ্লেষণ। এসএসসি/এইচএসসি শিক্ষার্থী, বিশ্ববিদ্যালয়ের ছাত্র, শিক্ষক ও স্বতন্ত্র শিক্ষার্থীদের জন্য নির্মিত।",
  "about.scienceTitle": "বিজ্ঞান কীভাবে হ্যান্ডল হয়",
  "about.scienceBody":
    "শুধু সংকলন ও যাচাইকৃত প্রতিক্রিয়া সিমুলেট করা হয়। হিসাবে অনুমান ও বৈধ পরিসর উল্লেখ থাকে। মডেল যখন নির্ভরযোগ্যভাবে কোনো ফল গণনা করতে পারে না, অ্যাপটি 'মডেল করা হয়নি' বলে — ফল বানিয়ে না।",
  "about.dataTitle": "তথ্যসূত্র",
  "about.dataBody":
    "মৌলের তথ্য Bowserinator Periodic-Table-JSON ডেটাসেট থেকে (CC BY-SA 3.0, উইকিপিডিয়া তথ্য সংকলন), ২০২৬-১২-১৮ সংগ্রহ। প্রতিক্রিয়া ও বৈশিষ্ট্যের তথ্য পাঠ্যবইয়ের প্রমিত রেফারেন্স অনুসরণ করে — রিপোজিটরির DATA_SOURCES.md দেখুন।",
  "about.helpTitle": "ল্যাব ব্যবহারের নিয়ম",
  "about.helpBody":
    "১. ভার্চুয়াল ল্যাব খুলুন — একটি উন্মুক্ত ওয়ার্কবেঞ্চ। ২. বাঁ প্যানেল থেকে যন্ত্রপাতি রাখুন ও বেঞ্চে যেকোনো জায়গায় টেনে সরান। ৩. একটি পাত্র নির্বাচন করে রসায়ন বেছে নিন, পরিমাণ/ঘনত্ব দিয়ে যোগ করুন। ৪. নির্দিষ্ট আয়তন ঢালুন, দুটি পাত্র একত্র করুন, নাড়ুন, আয়তন মাপুন, গরম বা ঠান্ডা করুন, পাত্র খালি করুন। বেঞ্চের নিচের ল্যাব নোটবুকে প্রতিটি ধাপ লেখা থাকে এবং সেখান থেকে আবার করা যায়। প্রকৃত উপাদান থেকে ইঞ্জিন ফলাফল গণনা করে। ৫. নিচের বিশ্লেষণ প্যানেলে পর্যবেক্ষণ ও গণনা দেখুন। ৬. পূর্বাবস্থা/পুনরাবৃত্তি, স্থানীয় সংরক্ষণ, পুনরায় খোলা ও প্রতিবেদন রপ্তানি করুন। প্রয়োগশালা গ্রন্থাগারের ঐচ্ছিক টিউটোরিয়াল যাচাইকৃত সেটআপ দিয়ে বেঞ্চ তৈরি করে।",
  "about.limitationsTitle": "জানা সীমাবদ্ধতা",
  "about.limitationsBody":
    "প্রতিক্রিয়ার গতি, ক্রিয়া-ক্ষমতা সহগ ও তাপমাত্রানির্ভর ভারসাম্য ধ্রুবক মডেল করা হয় না। পদার্থবিজ্ঞান ও জীববিজ্ঞান ইঞ্জিন পরিকল্পিত কিন্তু বাস্তবায়িত নয়। এখানকার সব তথ্য শিক্ষামূলক, পেশাদার রেফারেন্সের বিকল্প নয়।",
  "about.privacyTitle": "গোপনীয়তা",
  "about.privacyBody":
    "সংরক্ষিত পরীক্ষণ আপনার ব্রাউজারে (IndexedDB) থাকে। এই রিলিজে কোনো অ্যাকাউন্ট, সার্বার বা ট্র্যাকিং নেই।",

  "lab.synchronizedViews": "ল্যাবরেটরি, অণু ও বিশ্লেষণ ভিউ একই পরীক্ষণ অবস্থা থেকে চলে।",
  "lab.chooseExperiment": "পরীক্ষণ",
  "lab.pleaseChoose": "অনুগ্রহ করে বেছে নিন…",
  "lab.template": "টেমপ্লেট",
  "lab.benchContents": "বেঞ্চের পদার্থ",
  "lab.freeHint": "বেঞ্চ থেকে একটি পাত্র বেছে নিন, তারপর রসায়নিক যোগ করুন।",
  "lab.excessNote": "অতিরিক্ত — অবশিষ্টাংশ ইঞ্জিন সততার সাথে প্রতিবেদন করে।",
  "lab.savedAs": "সংরক্ষিত হয়েছে",
  "lab.start": "ল্যাবে শুরু করুন",
  "lab.notSupported": "পদার্থবিজ্ঞান ও জীববিজ্ঞান ইঞ্জিন পরবর্তীতে আসছে — এখনো কিছু সিমুলেট করা হয় না।",
  "common.running": "চলছে…",
  "common.saving": "সংরক্ষণ হচ্ছে…",
  "common.generateReport": "প্রতিবেদন তৈরি",
  "common.search": "খুঁজুন",
  "common.back": "ফিরে যান",
  "common.close": "বন্ধ",
  "common.save": "সংরক্ষণ",
  "common.open": "খুলুন",
  "common.cancel": "বাতিল",
  "common.loading": "লোড হচ্ছে…",
  "common.language": "ভাষা",
  "common.notModeled": "মডেল করা হয়নি",
  "common.yes": "হ্যাঁ",
  "common.no": "না",
};

const dictionaries: Record<Locale, Partial<Record<TranslationKey, string>>> = { en, bn };

interface LocaleStore {
  getSnapshot: () => Locale;
  getServerSnapshot: () => Locale;
  subscribe: (listener: () => void) => () => void;
  set: (locale: Locale) => void;
}

interface I18nContextValue {
  store: LocaleStore;
  setLocale: (l: Locale) => void;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function createLocaleStore(): LocaleStore {
  let current: Locale = "en";
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => current,
    // Keep server and the first hydration render identical; the persisted
    // preference is applied through the external-store subscription afterward.
    getServerSnapshot: () => "en",
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    set: (locale) => {
      if (locale === current) return;
      current = locale;
      listeners.forEach((listener) => listener());
    },
  };
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [store] = useState(createLocaleStore);
  const userSelectedLocale = useRef(false);

  useEffect(() => {
    let cancelled = false;
    loadPreferences().then((prefs) => {
      if (cancelled || userSelectedLocale.current) return;
      const locale = prefs.locale ?? "en";
      store.set(locale);
      document.documentElement.lang = locale;
    });
    return () => {
      cancelled = true;
    };
  }, [store]);

  const setLocale = useCallback((locale: Locale) => {
    userSelectedLocale.current = true;
    store.set(locale);
    document.documentElement.lang = locale;
    void persistPreferences({ locale });
  }, [store]);

  const value = useMemo(() => ({ store, setLocale }), [store, setLocale]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue & { locale: Locale; t: (key: TranslationKey) => string } {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside I18nProvider");
  const locale = useSyncExternalStore(
    ctx.store.subscribe,
    ctx.store.getSnapshot,
    ctx.store.getServerSnapshot,
  );
  const t = useCallback(
    (key: TranslationKey) => dictionaries[locale][key] ?? en[key] ?? key,
    [locale],
  );
  return { ...ctx, locale, t };
}

/**
 * Inline bilingual helper for component-local strings:
 * `L("English", "বাংলা")` renders by the active locale (same pattern as pages).
 */
export function useL(): (en: string, bn: string) => string {
  const { locale } = useI18n();
  return useCallback((en: string, bn: string) => (locale === "bn" ? bn : en), [locale]);
}
