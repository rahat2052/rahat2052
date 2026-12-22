"use client";

/**
 * "Add substance": choose a chemical, how it is measured out, and how much.
 * Only the forms a chemical really comes in are offered. The store checks the
 * entry and explains what is wrong with it (domain/chemical-management.ts).
 */
import { useEffect, useRef, useState } from "react";
import type { CompoundRecord } from "@/domain/types";
import { COMPOUNDS, COMPOUND_BY_ID, categoryOf } from "@/data/compounds";
import {
  allowedModes,
  concentrationWarning,
  defaultMode,
  quantityToMoles,
  toMl,
  toMolarity,
  type AddMode,
  type ConcentrationUnitChoice,
  type SolidUnit,
  type VolumeUnitChoice,
} from "@/domain/chemical-management";
import { useI18n, useL } from "@/i18n/I18nProvider";
import type { AddSubstancePayload } from "@/state/workspace-store";
import { formatNumber } from "./format";
import { CATEGORY_BN, PHASE_BN } from "./names";

export interface AddSubstanceFormProps {
  /** Name of the container that receives the substance. */
  target: string;
  /** Chemical picked in the palette; `n` changes with every pick. */
  picked: { rec: CompoundRecord; n: number } | null;
  onAdd: (rec: CompoundRecord, payload: AddSubstancePayload) => void;
  onError: (text: string) => void;
}

interface AmountRowProps<U extends string> {
  label: string;
  /** Id and test id of the number field. */
  id: string;
  value: string;
  onValue: (value: string) => void;
  /** Id and test id of the unit choice. */
  unitId: string;
  unit: U;
  units: readonly U[];
  onUnit: (unit: U) => void;
  inputRef?: React.Ref<HTMLInputElement>;
}

/** One quantity: label, number and unit side by side. */
function AmountRow<U extends string>({
  label,
  id,
  value,
  onValue,
  unitId,
  unit,
  units,
  onUnit,
  inputRef,
}: AmountRowProps<U>) {
  const L = useL();
  return (
    <div className="grid grid-cols-[4.5rem_minmax(0,1fr)_5rem] items-center gap-2">
      <label className="label !mb-0" htmlFor={id}>
        {label}
      </label>
      <input
        ref={inputRef}
        id={id}
        className="input w-full"
        type="number"
        inputMode="decimal"
        min="0"
        step="any"
        value={value}
        onChange={(e) => onValue(e.target.value)}
        onFocus={(e) => e.target.select()}
        data-testid={id}
      />
      <select
        className="input w-full"
        value={unit}
        onChange={(e) => onUnit(e.target.value as U)}
        aria-label={L(`${label}: unit`, `${label}: একক`)}
        data-testid={unitId}
      >
        {units.map((u) => (
          <option key={u} value={u}>
            {u}
          </option>
        ))}
      </select>
    </div>
  );
}

/** What is on record about a chemical, shown while choosing. */
function ChemicalInfo({ chem }: { chem: CompoundRecord }) {
  const L = useL();
  const category = categoryOf(chem);
  return (
    <div
      className="rounded-md border border-border bg-bg/60 px-2 py-1.5 text-[11px] text-text-faint"
      data-testid="chem-info"
    >
      <p>
        <span className="font-mono text-sky-300">{chem.formula}</span>
        {` · ${L(category, CATEGORY_BN[category] ?? category)} · ${chem.molarMassGmol ?? "—"} g/mol · `}
        {L(chem.phase, PHASE_BN[chem.phase] ?? chem.phase)}
      </p>
      <p className="mt-0.5">
        {L("Density", "ঘনত্ব")}: {chem.densityGcm3 != null ? `${chem.densityGcm3} g/cm³` : "—"}
        {" · "}
        {L("Solubility", "দ্রাব্যতা")}:{" "}
        {chem.solubilityG100g != null
          ? `${chem.solubilityG100g} g/100 g ${L("water", "পানি")}`
          : "—"}
      </p>
      <p className="mt-0.5 text-rose-300/90">
        {[chem.safety.hazardClasses.join(", "), chem.safety.hazardStatements[0]]
          .filter(Boolean)
          .join(" — ")}
      </p>
    </div>
  );
}

export function AddSubstanceForm({ target, picked, onAdd, onError }: AddSubstanceFormProps) {
  const L = useL();
  const { locale } = useI18n();
  const [chemId, setChemId] = useState("");
  const [mode, setMode] = useState<AddMode>("solid");
  const [solidValue, setSolidValue] = useState("1");
  const [solidUnit, setSolidUnit] = useState<SolidUnit>("g");
  const [conc, setConc] = useState("0.1");
  const [concUnit, setConcUnit] = useState<ConcentrationUnitChoice>("M");
  const [vol, setVol] = useState("50");
  const [volUnit, setVolUnit] = useState<VolumeUnitChoice>("mL");
  const sectionRef = useRef<HTMLElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);

  const choose = (id: string) => {
    const rec = COMPOUND_BY_ID[id];
    setChemId(id);
    if (rec) setMode(defaultMode(rec));
  };

  // A pick in the palette fills the form once; the dropdown stays free after.
  const [seenPick, setSeenPick] = useState(0);
  if (picked && picked.n !== seenPick) {
    setSeenPick(picked.n);
    choose(picked.rec.id);
  }
  // Bring the form to the learner: the next step is the amount. Only the panel
  // scrolls, not the page; on touch screens the keyboard stays closed.
  useEffect(() => {
    const section = sectionRef.current;
    const area = section?.closest("[data-scroll-area]");
    if (!picked || !section || !area) return;
    area.scrollTop += section.getBoundingClientRect().top - area.getBoundingClientRect().top - 8;
    if (window.matchMedia?.("(pointer: fine)").matches) {
      amountRef.current?.focus({ preventScroll: true });
    }
  }, [picked]);

  const chem = COMPOUND_BY_ID[chemId];
  const modes: AddMode[] = chem ? allowedModes(chem) : ["solid", "solution", "liquid"];
  const chemName = (r: CompoundRecord) => (locale === "bn" && r.nameBn ? r.nameBn : r.name);
  const modeName: Record<AddMode, string> = {
    solution: L("Solution (M × mL)", "দ্রবণ (M × mL)"),
    solid: L("Solid (weigh)", "কঠিন (ওজন)"),
    liquid: L("Liquid (mL)", "তরল (mL)"),
  };

  const concentrationM = toMolarity(Number(conc), concUnit);
  const volumeMl = toMl(Number(vol), volUnit);
  const warning =
    chem && mode === "solution" && concentrationM !== null
      ? concentrationWarning(chem, concentrationM)
      : null;

  const submit = () => {
    if (!chem) {
      onError(L("Choose a chemical first.", "প্রথমে রসায়ন বেছে নিন।"));
      return;
    }
    onAdd(chem, {
      compoundId: chem.id,
      mode,
      solidValue: Number(solidValue),
      solidUnit,
      concentrationM: concentrationM ?? undefined,
      volumeMl: volumeMl ?? undefined,
    });
  };

  // The amount of substance this entry stands for, as the engine will read it.
  const moles =
    mode === "solution"
      ? ((concentrationM ?? 0) * (volumeMl ?? 0)) / 1000
      : mode === "solid" && chem
        ? quantityToMoles({ value: Number(solidValue), unit: solidUnit }, chem)
        : null;

  return (
    <section
      ref={sectionRef}
      aria-labelledby="add-h"
      className="rounded-lg border border-border bg-bg/40 p-3"
    >
      <h3 id="add-h" className="label mb-2">
        {L(`Add substance to ${target}`, `${target}-এ পদার্থ যোগ করুন`)}
      </h3>
      <form
        className="flex flex-col gap-2"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <label className="label !mb-0" htmlFor="add-chem">
          {L("Chemical", "রসায়ন")}
        </label>
        <select
          id="add-chem"
          className="input"
          value={chemId}
          onChange={(e) => choose(e.target.value)}
          data-testid="add-chem-select"
        >
          <option value="">{L("— choose —", "— বেছে নিন —")}</option>
          {COMPOUNDS.map((c) => (
            <option key={c.id} value={c.id}>
              {chemName(c)} ({c.formula})
            </option>
          ))}
        </select>
        {chem && <ChemicalInfo chem={chem} />}

        <label className="label !mb-0" htmlFor="add-mode">
          {L("Form", "ধরন")}
        </label>
        <select
          id="add-mode"
          className="input"
          value={mode}
          onChange={(e) => setMode(e.target.value as AddMode)}
          data-testid="add-mode"
        >
          {modes.map((m) => (
            <option key={m} value={m}>
              {modeName[m]}
            </option>
          ))}
        </select>

        {mode === "solid" && (
          <AmountRow
            label={L("Amount", "পরিমাণ")}
            id="solid-value"
            value={solidValue}
            onValue={setSolidValue}
            unitId="solid-unit"
            unit={solidUnit}
            units={["g", "mg", "kg", "mol", "mmol"]}
            onUnit={setSolidUnit}
            inputRef={amountRef}
          />
        )}
        {mode === "solution" && (
          <AmountRow
            label={L("Conc.", "ঘনমাত্রা")}
            id="conc-value"
            value={conc}
            onValue={setConc}
            unitId="conc-unit"
            unit={concUnit}
            units={["M", "mM"]}
            onUnit={setConcUnit}
            inputRef={amountRef}
          />
        )}
        {mode !== "solid" && (
          <AmountRow
            label={L("Volume", "আয়তন")}
            id="volume-value"
            value={vol}
            onValue={setVol}
            unitId={mode === "solution" ? "sol-volume-unit" : "liquid-volume-unit"}
            unit={volUnit}
            units={["mL", "L"]}
            onUnit={setVolUnit}
            inputRef={mode === "liquid" ? amountRef : undefined}
          />
        )}
        {chem && moles !== null && moles > 0 && (
          <p className="font-mono text-[11px] text-text-faint" data-testid="add-moles">
            = {formatNumber(moles)} mol {chem.formula}
          </p>
        )}
        {warning && (
          <p
            className="rounded-md bg-amber-500/10 px-2 py-1.5 text-[11px] text-amber-300"
            data-testid="chem-warning"
            role="status"
          >
            {L(warning.en, warning.bn)}
          </p>
        )}

        <button type="submit" className="btn btn-primary" data-testid="add-substance">
          {L("Add to container", "পাত্রে যোগ করুন")}
        </button>
      </form>
    </section>
  );
}
