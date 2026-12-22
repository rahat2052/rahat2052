"use client";

/**
 * "Add substance": choose a chemical, how it is measured out, and how much.
 * Only the forms a chemical really comes in are offered, and impossible
 * entries are explained before anything is added.
 */
import { useEffect, useRef, useState } from "react";
import type { CompoundRecord } from "@/domain/types";
import { COMPOUNDS, COMPOUND_BY_ID } from "@/data/compounds";
import { addModes, checkAddRequest, type AddMode } from "@/engines/chemistry/reagents";
import { useI18n, useL } from "@/i18n/I18nProvider";
import type { AddSubstancePayload } from "@/state/workspace-store";
import { formatNumber } from "./format";

type SolidUnit = "g" | "mol" | "mmol";

export interface AddSubstanceFormProps {
  /** Name of the container that receives the substance. */
  target: string;
  /** Chemical picked in the palette; `n` changes with every pick. */
  picked: { rec: CompoundRecord; n: number } | null;
  onAdd: (rec: CompoundRecord, payload: AddSubstancePayload) => void;
  onError: (text: string) => void;
}

export function AddSubstanceForm({ target, picked, onAdd, onError }: AddSubstanceFormProps) {
  const L = useL();
  const { locale } = useI18n();
  const [chemId, setChemId] = useState("");
  const [mode, setMode] = useState<AddMode>("solution");
  const [solidValue, setSolidValue] = useState("1");
  const [solidUnit, setSolidUnit] = useState<SolidUnit>("g");
  const [conc, setConc] = useState("0.1");
  const [vol, setVol] = useState("50");
  const sectionRef = useRef<HTMLElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);

  const choose = (id: string) => {
    const rec = COMPOUND_BY_ID[id];
    setChemId(id);
    if (rec) setMode(addModes(rec)[0]);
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
  const modes: AddMode[] = chem ? addModes(chem) : ["solution", "solid", "liquid"];
  const chemName = (r: CompoundRecord) => (locale === "bn" && r.nameBn ? r.nameBn : r.name);
  const modeName: Record<AddMode, string> = {
    solution: L("Solution (M × mL)", "দ্রবণ (M × mL)"),
    solid: L("Solid (weigh)", "কঠিন (ওজন)"),
    liquid: L("Liquid (mL)", "তরল (mL)"),
  };

  const submit = () => {
    if (!chem) {
      onError(L("Choose a chemical first.", "প্রথমে রসায়ন বেছে নিন।"));
      return;
    }
    const payload: AddSubstancePayload = {
      compoundId: chem.id,
      mode,
      solidValue: Number(solidValue),
      solidUnit,
      concentrationM: Number(conc),
      volumeMl: Number(vol),
    };
    const problem = checkAddRequest(chem, payload);
    if (problem) onError(L(problem.en, problem.bn));
    else onAdd(chem, payload);
  };

  // The amount of substance this entry stands for, as the engine will read it.
  const moles =
    mode === "solution"
      ? (Number(conc) * Number(vol)) / 1000
      : mode === "solid" && solidUnit === "g" && chem?.molarMassGmol
        ? Number(solidValue) / chem.molarMassGmol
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

        {mode === "solid" ? (
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label" htmlFor="solid-value">
                {L("Amount", "পরিমাণ")}
              </label>
              <input
                ref={amountRef}
                id="solid-value"
                className="input w-full"
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                value={solidValue}
                onChange={(e) => setSolidValue(e.target.value)}
                onFocus={(e) => e.target.select()}
                data-testid="solid-value"
              />
            </div>
            <div>
              <label className="label" htmlFor="solid-unit">
                {L("Unit", "একক")}
              </label>
              <select
                id="solid-unit"
                className="input w-full"
                value={solidUnit}
                onChange={(e) => setSolidUnit(e.target.value as SolidUnit)}
                data-testid="solid-unit"
              >
                <option value="g">g</option>
                <option value="mol">mol</option>
                <option value="mmol">mmol</option>
              </select>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {mode === "solution" && (
              <div>
                <label className="label" htmlFor="conc">
                  {L("Conc. (mol/L)", "ঘনমাত্রা (mol/L)")}
                </label>
                <input
                  ref={amountRef}
                  id="conc"
                  className="input w-full"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  value={conc}
                  onChange={(e) => setConc(e.target.value)}
                  onFocus={(e) => e.target.select()}
                  data-testid="conc-value"
                />
              </div>
            )}
            <div>
              <label className="label" htmlFor="add-vol">
                {L("Volume (mL)", "আয়তন (mL)")}
              </label>
              <input
                ref={mode === "liquid" ? amountRef : undefined}
                id="add-vol"
                className="input w-full"
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                value={vol}
                onChange={(e) => setVol(e.target.value)}
                onFocus={(e) => e.target.select()}
                data-testid="volume-value"
              />
            </div>
          </div>
        )}
        {chem && moles !== null && moles > 0 && Number.isFinite(moles) && (
          <p className="font-mono text-[11px] text-text-faint" data-testid="add-moles">
            = {formatNumber(moles)} mol {chem.formula}
          </p>
        )}

        <button type="submit" className="btn btn-primary" data-testid="add-substance">
          {L("Add to container", "পাত্রে যোগ করুন")}
        </button>
      </form>
    </section>
  );
}
