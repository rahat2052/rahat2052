"use client";

/**
 * Scientific Calculators — every calculation delegated to the chemistry
 * engine modules (same code the simulation uses). Assumptions and
 * validity ranges are surfaced with each result.
 */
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
import { useI18n, type TranslationKey } from "@/i18n/I18nProvider";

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

function num(v: string): number | null {
  if (v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export default function CalculatorsPage() {
  const { t } = useI18n();
  const [tab, setTab] = useState<CalcId>("molar-mass");

  return (
    <div className="space-y-4 pb-6">
      <div>
        <h1 className="text-2xl font-black">{t("calc.title")}</h1>
        <p className="text-sm text-text-muted mt-1">
          Calculations run through the same engine modules as the simulation — assumptions shown
          with every result.
        </p>
      </div>

      <div role="tablist" aria-label={t("calc.title")} className="flex flex-wrap gap-1 border-b border-border">
        {CALC_TABS.map((c) => (
          <button
            key={c.id}
            role="tab"
            type="button"
            aria-selected={tab === c.id}
            onClick={() => setTab(c.id)}
            className={`px-3.5 py-2.5 text-sm font-semibold border-b-2 -mb-px transition-colors ${
              tab === c.id
                ? "border-accent text-accent"
                : "border-transparent text-text-muted hover:text-text"
            }`}
          >
            {t(c.key)}
          </button>
        ))}
      </div>

      <div className="panel p-5 max-w-2xl" role="tabpanel">
        {tab === "molar-mass" && <MolarMassCalc />}
        {tab === "moles" && <MolesCalc />}
        {tab === "molarity" && <MolarityCalc />}
        {tab === "dilution" && <DilutionCalc />}
        {tab === "ph" && <PhCalc />}
        {tab === "stoich" && <StoichCalc />}
        {tab === "gas" && <GasCalc />}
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
  const [equation, setEquation] = useState("Fe + O2 -> Fe2O3");
  const [a, setA] = useState("Fe:2");
  const [b, setB] = useState("O2:3");
  const [out, setOut] = useState<{ lines: string[]; assumptions: string[] } | { error: string } | null>(null);

  return (
    <div className="space-y-3">
      <p className="text-sm text-text-muted">
        Given a balanced equation and reactant amounts, find the limiting reagent and extent of
        reaction. Format: <span className="font-mono">Formula:moles</span> per line.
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
                `Balanced: ${bal.equation}`,
                `Limiting reagent: ${r.limitingFormula} (${r.limitingMoles} mol present)`,
                `Extent ξ = ${r.extentOfReaction.toFixed(6)} mol (as written)`,
                `Excess: ${r.excessFormula}, ${r.unreacted
                  .filter((u) => u.formula !== r.limitingFormula)
                  .map((u) => `${u.formula} ${u.moles.toFixed(6)} mol left`)
                  .join(", ") || "none"}`,
                ...r.productMoles.map((p) => `Product ${p.formula}: ${p.moles.toFixed(6)} mol`),
              ],
              assumptions: [
                "Reaction goes to completion (stoichiometric, no equilibrium)",
                "Amounts are exact; no side reactions",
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
