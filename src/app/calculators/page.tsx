"use client";

/**
 * Scientific Calculators — every calculation delegated to the chemistry
 * engine modules (same code the simulation uses). Assumptions and
 * validity ranges are surfaced with each result.
 */
import Link from "next/link";
import { useState } from "react";
import { molarMassValue, MolarMassError } from "@/engines/chemistry/molar-mass";
import {
  massToMoles,
  molesToMass,
  molarity,
  molesFromMolarity,
  dilution,
} from "@/engines/chemistry/stoichiometry";
import { phStrongAcid, phStrongBase, phWeakAcid } from "@/engines/chemistry/ph";
import { solveIdealGasLaw } from "@/engines/chemistry/gas-laws";
import { balanceEquation } from "@/engines/chemistry/equation";
import { limitingReagent } from "@/engines/chemistry/stoichiometry";
import { useI18n, useL, type TranslationKey } from "@/i18n/I18nProvider";

type CalcId =
  | "molar-mass"
  | "moles"
  | "molarity"
  | "dilution"
  | "ph"
  | "stoich"
  | "gas";

const CALC_TABS: Array<{ id: CalcId; key: TranslationKey }> = [
  { id: "molar-mass", key: "calc.molarMass" },
  { id: "moles", key: "calc.moles" },
  { id: "molarity", key: "calc.molarity" },
  { id: "dilution", key: "calc.dilution" },
  { id: "ph", key: "calc.ph" },
  { id: "stoich", key: "calc.stoich" },
  { id: "gas", key: "calc.gas" },
];

type LocalizedCopy = { en: string; bn: string };
type CalcGuide = { formula: string; title: LocalizedCopy; description: LocalizedCopy; note: LocalizedCopy };

const CALC_GUIDANCE: Record<CalcId, CalcGuide> = {
  "molar-mass": {
    formula: "M = Σ nᵢAᵣᵢ",
    title: { en: "Read a formula as a composition", bn: "সূত্র থেকে গঠন বুঝুন" },
    description: {
      en: "Use element symbols, subscripts, and parentheses. The parser calculates the total from curated atomic weights.",
      bn: "মৌলের প্রতীক, সাবস্ক্রিপ্ট ও বন্ধনী ব্যবহার করুন। সূত্র বিশ্লেষক সংকলিত পারমাণবিক ভর দিয়ে মোট হিসাব করে।",
    },
    note: {
      en: "Hydrate dots and grouped formulas are supported where the formula parser can interpret them.",
      bn: "সূত্র বিশ্লেষক সমর্থন করলে হাইড্রেট ডট ও গুচ্ছ সূত্রও ব্যবহার করা যায়।",
    },
  },
  moles: {
    formula: "n = m / M",
    title: { en: "Move between mass and amount", bn: "ভর ও মোলের রূপান্তর" },
    description: {
      en: "Choose a direction, enter a chemical formula, and provide the mass or amount in moles.",
      bn: "রূপান্তরের দিক বেছে সূত্র লিখুন, তারপর ভর বা মোলের পরিমাণ দিন।",
    },
    note: {
      en: "Molar mass is computed from the entered formula; the result includes that assumption.",
      bn: "দেওয়া সূত্র থেকে মোলার ভর গণনা করা হয়; ফলে সেই অনুমানও দেখানো হয়।",
    },
  },
  molarity: {
    formula: "C = n / V",
    title: { en: "Concentration needs volume in litres", bn: "ঘনমাত্রায় আয়তন লিটারে লাগে" },
    description: {
      en: "Enter amount in moles and solution volume in millilitres. The calculator converts mL to L before solving.",
      bn: "মোলের পরিমাণ ও দ্রবণের আয়তন মিলিলিটারে দিন। হিসাবের আগে mL থেকে L-এ রূপান্তর হয়।",
    },
    note: {
      en: "The ideal-solution assumption is shown with the result.",
      bn: "ফলাফলের সঙ্গে আদর্শ দ্রবণের অনুমানটি দেখানো হয়।",
    },
  },
  dilution: {
    formula: "C₁V₁ = C₂V₂",
    title: { en: "Solve one missing dilution value", bn: "পাতলাকরণের একটি অজানা মান বের করুন" },
    description: {
      en: "Fill exactly three of the four concentration and volume fields; the remaining value is solved by the engine.",
      bn: "ঘনমাত্রা ও আয়তনের চারটি ঘরের মধ্যে ঠিক তিনটি পূরণ করুন; ইঞ্জিন বাকি মানটি বের করবে।",
    },
    note: {
      en: "The model assumes solute is conserved and volumes are additive.",
      bn: "মডেলটি দ্রব পদার্থ সংরক্ষিত থাকে ও আয়তন যোগ করা যায়—এমন অনুমান করে।",
    },
  },
  ph: {
    formula: "pH = −log₁₀[H⁺]",
    title: { en: "Choose the acid/base model", bn: "অ্যাসিড/ক্ষারের মডেল বেছে নিন" },
    description: {
      en: "Select strong acid, strong base, or weak acid. The weak-acid path also requires Ka.",
      bn: "শক্তিশালী অ্যাসিড, শক্তিশালী ক্ষার বা দুর্বল অ্যাসিড বেছে নিন। দুর্বল অ্যাসিডের জন্য Ka-ও লাগবে।",
    },
    note: {
      en: "Read the method and assumptions in the result; this calculator is not a full equilibrium solver.",
      bn: "ফলাফলে পদ্ধতি ও অনুমান দেখুন; এটি পূর্ণ সাম্যাবস্থা সমাধানকারী নয়।",
    },
  },
  stoich: {
    formula: "nᵢ / νᵢ → ξ",
    title: { en: "Balance first, then compare amounts", bn: "আগে সমীকরণ সাম্য করুন, তারপর পরিমাণ তুলনা করুন" },
    description: {
      en: "Enter a reaction and reactant amounts. The calculator balances the equation before finding the limiting reagent and extent.",
      bn: "বিক্রিয়া ও বিকারকের পরিমাণ দিন। সীমান্ত বিকারক ও বিক্রিয়ার ব্যাপ্তি বের করার আগে সমীকরণ সাম্য করা হয়।",
    },
    note: {
      en: "This stoichiometry tool assumes completion and no side reactions; it does not replace the live vessel simulation.",
      bn: "এই স্টয়কিওমেট্রি টুল সম্পূর্ণ বিক্রিয়া ও পার্শ্ব-বিক্রিয়া না থাকার অনুমান করে; এটি পাত্রের লাইভ সিমুলেশনের বিকল্প নয়।",
    },
  },
  gas: {
    formula: "PV = nRT",
    title: { en: "Leave one gas variable unknown", bn: "গ্যাসের একটি চলক খালি রাখুন" },
    description: {
      en: "Enter three of pressure, volume, amount, and temperature. Temperature accepts Celsius and is converted internally.",
      bn: "চাপ, আয়তন, পরিমাণ ও তাপমাত্রার মধ্যে তিনটি দিন। তাপমাত্রা সেলসিয়াসে দেওয়া যায়; হিসাবের সময় রূপান্তর হয়।",
    },
    note: {
      en: "The result states its ideal-gas assumptions and validity limits.",
      bn: "ফলাফলে আদর্শ গ্যাসের অনুমান ও প্রযোজ্যতার সীমা জানানো হয়।",
    },
  },
};

function num(v: string): number | null {
  if (v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export default function CalculatorsPage() {
  const { t, locale } = useI18n();
  const [tab, setTab] = useState<CalcId>("molar-mass");
  const guide = CALC_GUIDANCE[tab];
  const guideCopy = locale === "bn" ? guide.title.bn : guide.title.en;
  const guideDescription = locale === "bn" ? guide.description.bn : guide.description.en;
  const guideNote = locale === "bn" ? guide.note.bn : guide.note.en;

  return (
    <div className="space-y-5 pb-6">
      <div className="calc-page-heading">
        <div>
          <p className="section-eyebrow">{locale === "bn" ? "ইঞ্জিন-চালিত গণনা" : "ENGINE-DRIVEN CALCULATIONS"}</p>
          <h1 className="mt-1 text-2xl font-black tracking-tight">{t("calc.title")}</h1>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-text-muted">
            {locale === "bn"
              ? "সিমুলেশনের একই রসায়ন ইঞ্জিন দিয়ে হিসাব করুন—প্রতিটি ফলাফলের সঙ্গে অনুমানও দেখুন।"
              : "Use the same chemistry modules as the lab simulation. Every result keeps its method and assumptions visible."}
          </p>
        </div>
        <div className="calc-tool-count">
          <span>{String(CALC_TABS.length).padStart(2, "0")}</span>
          {locale === "bn" ? "টি টুল" : "calculator tools"}
        </div>
      </div>

      <div role="tablist" aria-label={t("calc.title")} className="calc-tablist">
        {CALC_TABS.map((c, index) => (
          <button
            key={c.id}
            id={`calc-tab-${c.id}`}
            role="tab"
            type="button"
            aria-selected={tab === c.id}
            aria-controls="calc-panel"
            onClick={() => setTab(c.id)}
            className={`calc-tab ${tab === c.id ? "is-active" : ""}`}
            data-testid={`calc-tab-${c.id}`}
          >
            <span className="calc-tab-number">{String(index + 1).padStart(2, "0")}</span>
            {t(c.key)}
          </button>
        ))}
      </div>

      <div className="calc-workspace-grid">
        <div
          className="calc-panel panel p-5"
          id="calc-panel"
          role="tabpanel"
          aria-labelledby={`calc-tab-${tab}`}
        >
          {tab === "molar-mass" && <MolarMassCalc />}
          {tab === "moles" && <MolesCalc />}
          {tab === "molarity" && <MolarityCalc />}
          {tab === "dilution" && <DilutionCalc />}
          {tab === "ph" && <PhCalc />}
          {tab === "stoich" && <StoichCalc />}
          {tab === "gas" && <GasCalc />}
        </div>

        <aside className="calc-guide-rail" aria-label={locale === "bn" ? "গণনার নির্দেশনা" : "Calculator guidance"}>
          <section className="calc-guide-card panel p-5">
            <div className="calc-guide-symbol" aria-hidden="true">Σ</div>
            <p className="section-eyebrow">{locale === "bn" ? "নির্বাচিত টুল" : "SELECTED TOOL"}</p>
            <h2 className="mt-1 text-lg font-bold leading-snug">{guideCopy}</h2>
            <div className="calc-equation">{guide.formula}</div>
            <p className="text-sm leading-relaxed text-text-muted">{guideDescription}</p>
            <div className="calc-guide-note">
              <span className="calc-guide-note-icon" aria-hidden="true">i</span>
              <p>{guideNote}</p>
            </div>
          </section>

          <section className="calc-lab-cta panel p-4">
            <span className="badge badge-accent">{locale === "bn" ? "ভার্চুয়াল ল্যাব" : "NEXT STEP"}</span>
            <h3 className="mt-3 font-bold">{locale === "bn" ? "ল্যাবে মিশ্রণ বিশ্লেষণ করুন" : "Explore a mixture in the lab"}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-text-muted">
              {locale === "bn"
                ? "পাত্রে প্রকৃত উপাদান যোগ করুন; সিমুলেশন সেগুলো থেকেই ফল গণনা করে।"
                : "Add actual contents to vessels; the simulation computes from what is in them."}
            </p>
            <Link href="/lab" className="btn btn-secondary mt-4 w-full">
              {t("home.ctaLab")} <span aria-hidden="true">→</span>
            </Link>
          </section>
        </aside>
      </div>
    </div>
  );
}

/* ---------------- individual calculators ---------------- */

function Result({ lines, assumptions }: { lines: string[]; assumptions?: string[] }) {
  const { t } = useI18n();
  return (
    <div className="mt-4 rounded-lg bg-bg-input border border-border p-4" role="status">
      <p className="label">{t("calc.result")}</p>
      {lines.map((l, i) => (
        <p key={i} className="font-mono text-sm mt-1">
          {l}
        </p>
      ))}
      {assumptions && assumptions.length > 0 && (
        <ul className="mt-3 space-y-0.5 text-xs text-text-faint list-disc pl-4">
          {assumptions.map((a, i) => (
            <li key={i}>Assumption: {a}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ErrorBox({ msg }: { msg: string }) {
  const { t } = useI18n();
  return (
    <p className="mt-4 text-sm text-danger panel p-3 border-l-4 border-l-danger" role="alert">
      {t("calc.error")}: {msg}
    </p>
  );
}

function MolarMassCalc() {
  const { t } = useI18n();
  const [formula, setFormula] = useState("H2O");
  const [out, setOut] = useState<{ value: number } | { error: string } | null>(null);

  return (
    <div className="space-y-3">
      <p className="text-sm text-text-muted">{t("calc.molarMassHint")}</p>
      <div className="flex gap-2">
        <input
          className="input flex-1 font-mono"
          value={formula}
          onChange={(e) => setFormula(e.target.value)}
          placeholder="e.g. Ca(OH)2, C6H12O6, Fe^3+"
          aria-label="Formula"
        />
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            try {
              setOut({ value: molarMassValue(formula) });
            } catch (e) {
              setOut({ error: e instanceof MolarMassError || e instanceof Error ? e.message : String(e) });
            }
          }}
        >
          {t("calc.calculate")}
        </button>
      </div>
      {out && "value" in out && (
        <Result
          lines={[`M(${formula}) = ${out.value.toFixed(4)} g/mol`]}
          assumptions={["Atomic weights from the curated dataset (standard atomic weights, IUPAC-style)"]}
        />
      )}
      {out && "error" in out && <ErrorBox msg={out.error} />}
    </div>
  );
}

function MolesCalc() {
  const { t } = useI18n();
  const [formula, setFormula] = useState("NaCl");
  const [mass, setMass] = useState("5.85");
  const [mode, setMode] = useState<"mass→mol" | "mol→mass">("mass→mol");
  const [out, setOut] = useState<{ lines: string[]; assumptions: string[] } | { error: string } | null>(null);

  return (
    <div className="space-y-3">
      <div className="flex gap-2 flex-wrap">
        <button
          type="button"
          className={mode === "mass→mol" ? "btn btn-primary !min-h-9" : "btn btn-ghost !min-h-9"}
          onClick={() => setMode("mass→mol")}
        >
          mass → mol
        </button>
        <button
          type="button"
          className={mode === "mol→mass" ? "btn btn-primary !min-h-9" : "btn btn-ghost !min-h-9"}
          onClick={() => setMode("mol→mass")}
        >
          mol → mass
        </button>
      </div>
      <div className="grid gap-2 sm:grid-cols-[1fr_140px_auto]">
        <input
          className="input font-mono"
          value={formula}
          onChange={(e) => setFormula(e.target.value)}
          placeholder="Formula"
          aria-label="Formula"
        />
        <input
          className="input"
          type="number"
          step="any"
          value={mass}
          onChange={(e) => setMass(e.target.value)}
          aria-label="Value"
        />
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            const v = num(mass);
            if (v === null) return setOut({ error: "Enter a number" });
            try {
              if (mode === "mass→mol") {
                const mol = massToMoles(v, formula);
                setOut({
                  lines: [`${v} g ${formula} = ${mol.toFixed(6)} mol`],
                  assumptions: ["Molar mass computed by the engine from the formula"],
                });
              } else {
                const g = molesToMass(v, formula);
                setOut({
                  lines: [`${v} mol ${formula} = ${g.toFixed(4)} g`],
                  assumptions: ["Molar mass computed by the engine from the formula"],
                });
              }
            } catch (e) {
              setOut({ error: e instanceof Error ? e.message : String(e) });
            }
          }}
        >
          {t("calc.calculate")}
        </button>
      </div>
      {out && "lines" in out && <Result lines={out.lines} assumptions={out.assumptions} />}
      {out && "error" in out && <ErrorBox msg={out.error} />}
    </div>
  );
}

function MolarityCalc() {
  const { t } = useI18n();
  const [moles, setMoles] = useState("0.005");
  const [volume, setVolume] = useState("50");
  const [mode, setMode] = useState<"c=n/v" | "n=c*v">("c=n/v");
  const [out, setOut] = useState<{ lines: string[]; assumptions: string[] } | { error: string } | null>(null);

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <button
          type="button"
          className={mode === "c=n/v" ? "btn btn-primary !min-h-9" : "btn btn-ghost !min-h-9"}
          onClick={() => setMode("c=n/v")}
        >
          C = n / V
        </button>
        <button
          type="button"
          className={mode === "n=c*v" ? "btn btn-primary !min-h-9" : "btn btn-ghost !min-h-9"}
          onClick={() => setMode("n=c*v")}
        >
          n = C × V
        </button>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-sm">
          <span className="label !mb-1">n (mol)</span>
          <input className="input" type="number" step="any" value={moles} onChange={(e) => setMoles(e.target.value)} />
        </label>
        <label className="text-sm">
          <span className="label !mb-1">V (mL)</span>
          <input className="input" type="number" step="any" value={volume} onChange={(e) => setVolume(e.target.value)} />
        </label>
      </div>
      <button
        type="button"
        className="btn btn-primary"
        onClick={() => {
          const n = num(moles);
          const vMl = num(volume);
          if (n === null || vMl === null) return setOut({ error: "Enter numbers" });
          if (vMl <= 0) return setOut({ error: "Volume must be positive" });
          try {
            if (mode === "c=n/v") {
              const c = molarity(n, vMl / 1000);
              setOut({
                lines: [`C = ${n} mol / ${vMl} mL = ${c.toFixed(4)} M`],
                assumptions: ["Ideal solution: volume in L, no volume contraction"],
              });
            } else {
              const n2 = molesFromMolarity(n, vMl / 1000);
              setOut({
                lines: [`n = ${n} M × ${vMl} mL = ${n2.toFixed(6)} mol`],
                assumptions: ["Ideal solution: volume in L"],
              });
            }
          } catch (e) {
            setOut({ error: e instanceof Error ? e.message : String(e) });
          }
        }}
      >
        {t("calc.calculate")}
      </button>
      {out && "lines" in out && <Result lines={out.lines} assumptions={out.assumptions} />}
      {out && "error" in out && <ErrorBox msg={out.error} />}
    </div>
  );
}

function DilutionCalc() {
  const { t } = useI18n();
  const [c1, setC1] = useState("0.1");
  const [v1, setV1] = useState("50");
  const [c2, setC2] = useState("");
  const [v2, setV2] = useState("");
  const [out, setOut] = useState<{ lines: string[]; assumptions: string[] } | { error: string } | null>(null);

  const fields = [
    { label: "C1 (M)", v: c1, set: setC1 },
    { label: "V1 (mL)", v: v1, set: setV1 },
    { label: "C2 (M)", v: c2, set: setC2 },
    { label: "V2 (mL)", v: v2, set: setV2 },
  ];

  return (
    <div className="space-y-3">
      <p className="text-sm text-text-muted">
        Fill exactly three of the four fields; the engine solves C1V1 = C2V2 for the fourth.
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {fields.map((f) => (
          <label key={f.label} className="text-sm">
            <span className="label !mb-1">{f.label}</span>
            <input
              className="input"
              type="number"
              step="any"
              value={f.v}
              onChange={(e) => f.set(e.target.value)}
            />
          </label>
        ))}
      </div>
      <button
        type="button"
        className="btn btn-primary"
        onClick={() => {
          try {
            const r = dilution({
              c1: num(c1) ?? undefined,
              v1: num(v1) ?? undefined,
              c2: num(c2) ?? undefined,
              v2: num(v2) ?? undefined,
            });
            setOut({
              lines: [
                `C1 = ${r.c1 ?? "—"} M, V1 = ${r.v1 ?? "—"} mL`,
                `C2 = ${r.c2 ?? "—"} M, V2 = ${r.v2 ?? "—"} mL`,
                "Check: C1·V1 = C2·V2",
              ],
              assumptions: [
                "Solute is conserved during dilution (C1V1 = C2V2)",
                "Volumes are additive (ideal approximation)",
              ],
            });
          } catch (e) {
            setOut({ error: e instanceof Error ? e.message : String(e) });
          }
        }}
      >
        {t("calc.calculate")}
      </button>
      {out && "lines" in out && <Result lines={out.lines} assumptions={out.assumptions} />}
      {out && "error" in out && <ErrorBox msg={out.error} />}
    </div>
  );
}

function PhCalc() {
  const { t } = useI18n();
  const [kind, setKind] = useState<"acid" | "base" | "weak">("acid");
  const [conc, setConc] = useState("0.01");
  const [ka, setKa] = useState("1.8e-5");
  const [out, setOut] = useState<{ lines: string[]; assumptions: string[] } | { error: string } | null>(null);

  return (
    <div className="space-y-3">
      <div className="flex gap-2 flex-wrap">
        {(
          [
            ["acid", "Strong acid"],
            ["base", "Strong base"],
            ["weak", "Weak acid"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            className={kind === k ? "btn btn-primary !min-h-9" : "btn btn-ghost !min-h-9"}
            onClick={() => setKind(k)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-sm">
          <span className="label !mb-1">Concentration (M)</span>
          <input className="input" type="number" step="any" value={conc} onChange={(e) => setConc(e.target.value)} />
        </label>
        {kind === "weak" && (
          <label className="text-sm">
            <span className="label !mb-1">Ka</span>
            <input className="input" type="text" value={ka} onChange={(e) => setKa(e.target.value)} />
          </label>
        )}
      </div>
      <button
        type="button"
        className="btn btn-primary"
        onClick={() => {
          const c = num(conc);
          if (c === null) return setOut({ error: "Enter a concentration" });
          try {
            const r =
              kind === "acid"
                ? phStrongAcid(c)
                : kind === "base"
                  ? phStrongBase(c)
                  : phWeakAcid(c, Number(ka));
            setOut({
              lines: [`pH = ${r.ph.toFixed(3)}`, `pOH = ${r.poh.toFixed(3)}`, `Method: ${r.method}`],
              assumptions: r.assumptions,
            });
          } catch (e) {
            setOut({ error: e instanceof Error ? e.message : String(e) });
          }
        }}
      >
        {t("calc.calculate")}
      </button>
      {out && "lines" in out && <Result lines={out.lines} assumptions={out.assumptions} />}
      {out && "error" in out && <ErrorBox msg={out.error} />}
    </div>
  );
}

function StoichCalc() {
  const { t } = useI18n();
  const L = useL();
  const [equation, setEquation] = useState("Fe + O2 -> Fe2O3");
  const [a, setA] = useState("Fe:2");
  const [b, setB] = useState("O2:3");
  const [out, setOut] = useState<{ lines: string[]; assumptions: string[] } | { error: string } | null>(null);

  return (
    <div className="space-y-3">
      <p className="text-sm text-text-muted">
        {L(
          "Given a balanced equation and reactant amounts, find the limiting reagent and extent of reaction. Format:",
          "ভারসাম্যপূর্ণ সমীকরণ ও বিকারকের পরিমাণ থেকে সীমান্ত বিকারক ও বিক্রিয়ার পরিমাণ নির্ণয় করুন। ফরম্যাট:",
        )}{" "}
        <span className="font-mono">Formula:moles</span> {L("per line.", "প্রতি লাইনে।")}
      </p>
      <label className="text-sm block">
        <span className="label !mb-1">Equation</span>
        <input
          className="input font-mono"
          value={equation}
          onChange={(e) => setEquation(e.target.value)}
          placeholder="Zn + 2HCl -> ZnCl2 + H2"
        />
      </label>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-sm">
          <span className="label !mb-1">Reactant 1</span>
          <input className="input font-mono" value={a} onChange={(e) => setA(e.target.value)} />
        </label>
        <label className="text-sm">
          <span className="label !mb-1">Reactant 2</span>
          <input className="input font-mono" value={b} onChange={(e) => setB(e.target.value)} />
        </label>
      </div>
      <button
        type="button"
        className="btn btn-primary"
        onClick={() => {
          try {
            const bal = balanceEquation(equation);
            const parsePair = (s: string): [string, number] => {
              const [f, m] = s.split(":");
              if (!f || m === undefined) throw new Error(`Invalid entry "${s}" — use Formula:moles`);
              const n = Number(m);
              if (!Number.isFinite(n)) throw new Error(`Invalid moles in "${s}"`);
              return [f.trim(), n];
            };
            const [f1, n1] = parsePair(a);
            const [f2, n2] = parsePair(b);
            const reactantMoles: Record<string, number> = { [f1]: n1, [f2]: n2 };
            const r = limitingReagent(
              {
                parsed: bal.parsed,
                reactantCoefficients: bal.reactantCoefficients,
                productCoefficients: bal.productCoefficients,
              },
              reactantMoles,
            );
            setOut({
              lines: [
                `${L("Balanced: ", "ভারসাম্য সমীকরণ: ")}${bal.equation}`,
                `${L("Limiting reagent: ", "সীমান্ত বিকারক: ")}${r.limitingFormula} (${r.limitingMoles} ${L("mol present", "mol উপস্থিত")})`,
                `${L("Extent ξ = ", "বিক্রিয়ার পরিমাণ ξ = ")}${r.extentOfReaction.toFixed(6)} ${L("mol (as written)", "mol (সমীকরণ অনুযায়ী)")}`,
                `${L("Excess: ", "অবশিষ্ট: ")}${r.excessFormula}, ${r.unreacted
                  .filter((u) => u.formula !== r.limitingFormula)
                  .map((u) => `${u.formula} ${u.moles.toFixed(6)} ${L("mol left", "mol অবশিষ্ট")}`)
                  .join(", ") || L("none", "নেই")}`,
                ...r.productMoles.map(
                  (p) => `${L("Product ", "উৎপাদ ")}${p.formula}: ${p.moles.toFixed(6)} mol`,
                ),
              ],
              assumptions: [
                L(
                  "Reaction goes to completion (stoichiometric, no equilibrium)",
                  "বিক্রিয়া সম্পূর্ণ হয় (স্টোইকিওমেট্রিক, ভারসাম্য ধরা হয়নি)",
                ),
                L(
                  "Amounts are exact; no side reactions",
                  "পরিমাণগুলো নির্ভুল ধরা হয়েছে; কোনো পাশ্ববিক্রিয়া নেই",
                ),
              ],
            });
          } catch (e) {
            setOut({ error: e instanceof Error ? e.message : String(e) });
          }
        }}
      >
        {t("calc.calculate")}
      </button>
      {out && "lines" in out && <Result lines={out.lines} assumptions={out.assumptions} />}
      {out && "error" in out && <ErrorBox msg={out.error} />}
    </div>
  );
}

function GasCalc() {
  const { t } = useI18n();
  const [p, setP] = useState("1");
  const [v, setV] = useState("");
  const [n, setN] = useState("0.015295");
  const [temp, setTemp] = useState("25");
  const [out, setOut] = useState<{ lines: string[]; assumptions: string[] } | { error: string } | null>(null);

  return (
    <div className="space-y-3">
      <p className="text-sm text-text-muted">
        Ideal gas law PV = nRT — leave exactly one field empty to solve for it.
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-sm">
          <span className="label !mb-1">P (atm)</span>
          <input className="input" type="number" step="any" value={p} onChange={(e) => setP(e.target.value)} />
        </label>
        <label className="text-sm">
          <span className="label !mb-1">V (L)</span>
          <input className="input" type="number" step="any" value={v} onChange={(e) => setV(e.target.value)} />
        </label>
        <label className="text-sm">
          <span className="label !mb-1">n (mol)</span>
          <input className="input" type="number" step="any" value={n} onChange={(e) => setN(e.target.value)} />
        </label>
        <label className="text-sm">
          <span className="label !mb-1">T (°C)</span>
          <input className="input" type="number" step="any" value={temp} onChange={(e) => setTemp(e.target.value)} />
        </label>
      </div>
      <button
        type="button"
        className="btn btn-primary"
        onClick={() => {
          try {
            const r = solveIdealGasLaw({
              pressure: p.trim() !== "" ? { value: num(p) ?? NaN, unit: "atm" } : undefined,
              volume: v.trim() !== "" ? { value: num(v) ?? NaN, unit: "L" } : undefined,
              moles: n.trim() !== "" ? num(n) ?? undefined : undefined,
              temperature: temp.trim() !== "" ? { value: num(temp) ?? NaN, unit: "C" } : undefined,
            });
            setOut({
              lines: [
                `P = ${r.pressureAtm.toFixed(4)} atm`,
                `V = ${r.volumeL.toFixed(4)} L`,
                `n = ${r.moles.toFixed(6)} mol`,
                `T = ${r.temperatureK.toFixed(2)} K`,
                `Method: ${r.method}`,
              ],
              assumptions: r.assumptions,
            });
          } catch (e) {
            setOut({ error: e instanceof Error ? e.message : String(e) });
          }
        }}
      >
        {t("calc.calculate")}
      </button>
      {out && "lines" in out && <Result lines={out.lines} assumptions={out.assumptions} />}
      {out && "error" in out && <ErrorBox msg={out.error} />}
    </div>
  );
}
