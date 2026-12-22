"use client";

/**
 * Right panel: selected-object properties. Container details, contents
 * list, add-substance form, transfer between containers, temperature
 * control, and per-item actions.
 */
import { useEffect, useRef, useState } from "react";
import type { CompoundRecord, LabItem, SimulationResult } from "@/domain/types";
import { useI18n, useL } from "@/i18n/I18nProvider";
import { EQUIPMENT_BY_ID, EQUIPMENT_BN, isContainer } from "@/data/equipment";
import { COMPOUNDS, COMPOUND_BY_ID, categoryOf } from "@/data/compounds";
import type { DeliverResult, FilterResult } from "@/state/workspace-store";
import { capacityOf, liquidVolumeMl, massG } from "@/state/workspace-store";
import {
  allowedModes,
  defaultMode,
  solubilityMaxMolarity,
  toMl,
  toMolarity,
  totalMolesFor,
  type ConcentrationUnitChoice,
  type SolidUnit,
  type VolumeUnitChoice,
} from "@/domain/chemical-management";

/**
 * Phase-7 display fix: IEEE-754 noise (e.g. 0.1 M × 50 mL =
 * 0.005000000000000001) must not leak into the contents list.
 * Rounds to 6 decimal places; falls back to significant digits for
 * extremely small values.
 */
function fmtNum(v: number): string {
  if (!Number.isFinite(v)) return String(v);
  if (v === 0) return "0";
  const rounded = Math.round(v * 1e6) / 1e6;
  return rounded !== 0 ? String(rounded) : v.toPrecision(3);
}

export interface PropertiesPanelProps {
  item: LabItem | null;
  analysis: SimulationResult | null;
  /** Other container items for transfer targets. */
  otherContainers: LabItem[];
  /** Chemical pre-picked from the palette (opens the add form). */
  pendingPick: { c: CompoundRecord; n: number } | null;
  onAddSubstance: (
    payload: {
      compoundId: string;
      mode: "solid" | "solution" | "liquid";
      solidValue?: number;
      solidUnit?: SolidUnit;
      concentrationM?: number;
      volumeMl?: number;
    },
  ) => { ok: boolean; error?: string; warning?: string };
  onTransfer: (toId: string) => { ok: boolean; error?: string; movedMl?: number };
  onBeginPour: () => void;
  onSetTemperature: (c: number) => void;
  onAdjustTemperature: (d: number) => void;
  /** Bench-tool action: heat a specific container (burner → target). */
  onAdjustTemperatureFor: (instanceId: string, deltaC: number) => void;
  /** Filtration (funnel): liquid passes, engine precipitate stays as residue. */
  onFilter: (sourceId: string, targetId: string) => FilterResult;
  /** Measured burette delivery → records an engine-pH titration point. */
  onDeliver: (fromId: string, toId: string, mL: number) => DeliverResult;
  onResetTitration: (flaskId: string) => void;
  onClearContents: () => void;
  onRemove: () => void;
  /** Optional close action when rendered as a mobile bottom sheet. */
  onClose?: () => void;
  /** Return to the active guided experiment and its live results on mobile. */
  onShowGuide?: () => void;
}

type Mode = "solid" | "solution" | "liquid";

const CATEGORY_BN: Record<string, string> = {
  acid: "অ্যাসিড",
  base: "ভিত্তি",
  salt: "লবণ",
  metal: "ধাতু",
  indicator: "ইঙ্গিতকারী",
  solvent: "দ্রাবক",
  reagent: "বিকারক",
  oxide: "অক্সাইড",
  organic: "অর্গানিক",
  other: "অন্যান্য",
};

const PHASE_BN: Record<string, string> = {
  solid: "ঘন",
  liquid: "তরল",
  gas: "গ্যাস",
  unknown: "অজানা",
};

export function PropertiesPanel({
  item,
  analysis,
  otherContainers,
  pendingPick,
  onAddSubstance,
  onTransfer,
  onBeginPour,
  onSetTemperature,
  onAdjustTemperature,
  onAdjustTemperatureFor,
  onFilter,
  onDeliver,
  onResetTitration,
  onClearContents,
  onRemove,
  onClose,
  onShowGuide,
}: PropertiesPanelProps) {
  const L = useL();
  const { locale } = useI18n();
  const [chemId, setChemId] = useState<string>("");
  const [mode, setMode] = useState<Mode>("solid");
  const [solidValue, setSolidValue] = useState("1");
  const [solidUnit, setSolidUnit] = useState<SolidUnit>("g");
  const [conc, setConc] = useState("0.1");
  const [concUnit, setConcUnit] = useState<ConcentrationUnitChoice>("M");
  const [vol, setVol] = useState("10");
  const [solVolUnit, setSolVolUnit] = useState<VolumeUnitChoice>("mL");
  const [liqVolUnit, setLiqVolUnit] = useState<VolumeUnitChoice>("mL");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [transferTo, setTransferTo] = useState("");
  const [toolTarget, setToolTarget] = useState("");
  const [filterSource, setFilterSource] = useState("");
  const [filterTarget, setFilterTarget] = useState("");
  const [filterInfo, setFilterInfo] = useState<string | null>(null);
  const [titrationTarget, setTitrationTarget] = useState("");
  const [deliverInfo, setDeliverInfo] = useState<string | null>(null);
  const [heating, setHeating] = useState(false);

  // Continuous burner heat (Phase 4): while ON, the target gains +1 °C every
  // 0.4 s (clamped by the store; open vessels evaporate on positive deltas).
  const heatRef = useRef(onAdjustTemperatureFor);
  useEffect(() => {
    heatRef.current = onAdjustTemperatureFor;
  });
  const heatTargetId =
    item && !isContainer(item.equipmentId)
      ? otherContainers.find((c) => c.instanceId === toolTarget)?.instanceId ?? null
      : null;
  useEffect(() => {
    if (!heating || !heatTargetId) return;
    const id = window.setInterval(() => heatRef.current(heatTargetId, 1), 400);
    return () => window.clearInterval(id);
  }, [heating, heatTargetId]);

  // Palette pre-pick → adopt the chemical during render (no effect).
  // Keyed by pick nonce: exactly one adoption per palette click; manual
  // dropdown changes never re-arm stale adoption (Phase-7 bug fix).
  const [seenPick, setSeenPick] = useState(-1);
  if (pendingPick && pendingPick.n !== seenPick) {
    setSeenPick(pendingPick.n);
    const picked = pendingPick.c;
    setChemId(picked.id);
    setMode(defaultMode(picked));
  }

  if (!item) {
    return (
      <div className="panel p-4 h-full">
        <h2 className="label mb-2">{L("Properties", "বৈশিষ্ট্য")}</h2>
        <p className="text-sm text-text-faint">
          {L(
            "Select an item on the bench to inspect and manipulate it.",
            "পরীক্ষা ও পরিবর্তনের জন্য বেঞ্চ থেকে একটি আইটেম নির্বাচন করুন।",
          )}
        </p>
      </div>
    );
  }

  const eq = EQUIPMENT_BY_ID[item.equipmentId];
  const cap = capacityOf(item);
  const volNow = liquidVolumeMl(item);
  const hasLiquidToPour = volNow > 1e-6;
  const mass = massG(item);
  const container = isContainer(item.equipmentId);
  const chem = chemId ? COMPOUND_BY_ID[chemId] : null;
  const toolTargetItem = container
    ? null
    : (otherContainers.find((c) => c.instanceId === toolTarget) ?? null);
  const dispName = (it: LabItem) => {
    const rec = EQUIPMENT_BY_ID[it.equipmentId];
    // Custom/seed labels ("Beaker A") stay as-is; auto labels localise.
    if (it.label && it.label !== rec?.name) return it.label;
    return locale === "bn" && rec?.nameBn ? rec.nameBn : rec?.name ?? it.equipmentId;
  };
  const chemName = (r: CompoundRecord) => (locale === "bn" && r.nameBn ? r.nameBn : r.name);
  const activeTransferTo = otherContainers.some((c) => c.instanceId === transferTo)
    ? transferTo
    : otherContainers[0]?.instanceId ?? "";
  const modeLabel = (m: Mode) =>
    m === "solid"
      ? L("Solid (weigh)", "ঘন (ওজন)")
      : m === "solution"
        ? L("Solution (M × mL)", "দ্রবণ (M × mL)")
        : L("Liquid (mL)", "তরল (mL)");
  const modeOptions: Mode[] = chem ? allowedModes(chem) : ["solid", "solution", "liquid"];
  const eqDesc =
    locale === "bn" ? EQUIPMENT_BN[item.equipmentId]?.description ?? eq?.description : eq?.description;
  const eqInstr =
    locale === "bn" ? EQUIPMENT_BN[item.equipmentId]?.instructions ?? eq?.instructions : eq?.instructions;

  const submitAdd = () => {
    setError(null);
    setInfo(null);
    if (!chem) {
      setError(L("Choose a chemical first.", "প্রথমে রসায়ন বেছে নিন।"));
      return;
    }
    const volMl =
      mode === "liquid" ? toMl(Number(vol), liqVolUnit) : toMl(Number(vol), solVolUnit);
    const concM = toMolarity(Number(conc), concUnit);
    const res = onAddSubstance({
      compoundId: chem.id,
      mode,
      solidValue: Number(solidValue),
      solidUnit,
      concentrationM: concM ?? Number.NaN,
      volumeMl: volMl ?? Number.NaN,
    });
    if (!res.ok) setError(res.error ?? L("Could not add.", "যোগ করা যায়নি।"));
    else
      setInfo(
        L(`Added ${chem.name} (${mode}).`, `${chemName(chem)} যোগ হয়েছে।`) +
          (res.warning ? ` ⚠ ${res.warning}` : ""),
      );
  };

  const submitTransfer = () => {
    setError(null);
    setInfo(null);
    if (!activeTransferTo) {
      setError(L("Add a receiving container first.", "আগে একটি গ্রহণকারী পাত্র যোগ করুন।"));
      return;
    }
    const res = onTransfer(activeTransferTo);
    if (!res.ok) setError(res.error ?? L("Transfer failed.", "স্থানান্তর ব্যর্থ।"));
    else setInfo(L(`Poured ${res.movedMl} mL.`, `${res.movedMl} mL ঢালা হয়েছে।`));
  };

  return (
    <div className="lab-side-panel flex flex-col h-full min-h-0 overflow-hidden">
      <div className="px-4 py-3 border-b border-border bg-bg/50">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="label mb-1">{L("Properties", "বৈশিষ্ট্য")}</h2>
            <p className="text-sm font-medium text-text truncate" data-testid="props-title">
              {dispName(item)}
            </p>
          </div>
          {(onShowGuide || onClose) && (
            <div className="flex shrink-0 items-center gap-2">
              {onShowGuide && (
                <button
                  type="button"
                  className="btn btn-secondary !min-h-8 !px-2.5 !py-1.5 text-xs lg:hidden"
                  onClick={onShowGuide}
                  aria-label={L("Return to experiment guide and results", "পরীক্ষার নির্দেশনা ও ফলাফলে ফিরুন")}
                  data-testid="properties-show-guide"
                >
                  {L("Guide", "নির্দেশনা")}
                </button>
              )}
              {onClose && (
                <button
                  type="button"
                  className="lab-sheet-close lg:hidden"
                  onClick={onClose}
                  aria-label={L("Close properties", "বৈশিষ্ট্য বন্ধ করুন")}
                  data-testid="close-properties-sheet"
                >
                  ×
                </button>
              )}
            </div>
          )}
        </div>
        <p className="text-[11px] text-text-faint">{eqDesc}</p>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col gap-4">
        {/* Keep the main reaction action at the top so it is obvious after seeding. */}
        {container && (
          <section
            aria-labelledby="transfer-h"
            className="rounded-lg border border-accent/30 bg-accent/5 p-3"
            data-testid="mixing-controls"
          >
            <h3 id="transfer-h" className="label mb-1 text-accent">
              {L("Mix reactants", "বিকারক মেশান")}
            </h3>
            <p className="mb-2 text-[11px] text-text-muted">
              {L(
                "Put reactants in the same vessel: choose a destination and pour this vessel into it. The destination becomes active and its analysis updates automatically.",
                "বিকারক একই পাত্রে আনুন: গন্তব্য বেছে নিয়ে এই পাত্রের দ্রবণ সেখানে ঢালুন। গন্তব্য পাত্রটি সক্রিয় হবে এবং বিশ্লেষণ নিজে থেকেই আপডেট হবে।",
              )}
            </p>
            {otherContainers.length === 0 ? (
              <p className="rounded-md bg-bg/60 px-2 py-2 text-xs text-text-faint">
                {L(
                  "Add a second beaker from Equipment to mix solutions between vessels.",
                  "দুই পাত্রে দ্রবণ মেশাতে যন্ত্রপাতি থেকে আরেকটি বিকার যোগ করুন।",
                )}
              </p>
            ) : (
              <>
                <label className="sr-only" htmlFor="transfer-to">
                  {L("Receiving container", "গ্রহণকারী পাত্র")}
                </label>
                <select
                  id="transfer-to"
                  className="input"
                  value={activeTransferTo}
                  onChange={(e) => setTransferTo(e.target.value)}
                  data-testid="transfer-target"
                >
                  {otherContainers.map((c) => (
                    <option key={c.instanceId} value={c.instanceId}>
                      {dispName(c)}
                    </option>
                  ))}
                </select>
                <button
                  onClick={submitTransfer}
                  disabled={!activeTransferTo || !hasLiquidToPour}
                  className="btn btn-primary mt-2 w-full"
                  data-testid="transfer-btn"
                >
                  {L("Pour & analyze ▸", "ঢেলে বিশ্লেষণ করুন ▸")}
                </button>
                <button
                  onClick={onBeginPour}
                  disabled={!hasLiquidToPour}
                  className="btn btn-secondary mt-2 w-full"
                  data-testid="begin-bench-pour"
                >
                  {L("Choose destination on bench", "বেঞ্চে গন্তব্য বেছে নিন")}
                </button>
                {!hasLiquidToPour && (
                  <p className="mt-1 text-[10px] text-text-faint">
                    {L("Add a liquid solution to this vessel before pouring.", "ঢালার আগে এই পাত্রে তরল দ্রবণ যোগ করুন।")}
                  </p>
                )}
              </>
            )}
          </section>
        )}

        {/* numeric state */}
        <dl className="grid grid-cols-2 gap-2 text-xs" data-testid="props-state">
          <div className="rounded-lg bg-bg/60 border border-border p-2">
            <dt className="text-text-faint">{L("Volume", "আয়তন")}</dt>
            <dd className="font-mono text-text">
              {cap > 0 ? `${Math.round(volNow * 10) / 10} / ${cap} mL` : "—"}
            </dd>
          </div>
          <div className="rounded-lg bg-bg/60 border border-border p-2">
            <dt className="text-text-faint">{L("Mass", "ভর")}</dt>
            <dd className="font-mono text-text">{mass} g</dd>
          </div>
          <div className="rounded-lg bg-bg/60 border border-border p-2">
            <dt className="text-text-faint">{L("Temperature", "তাপমাত্রা")}</dt>
            <dd className="font-mono text-amber-300" data-testid="props-temp">
              {item.temperatureC} °C
            </dd>
          </div>
          <div className="rounded-lg bg-bg/60 border border-border p-2">
            <dt className="text-text-faint">{L("pH (engine)", "pH (ইঞ্জিন)")}</dt>
            <dd className="font-mono text-sky-300" data-testid="props-ph">
              {analysis?.ph ? analysis.ph.value.toFixed(2) : "—"}
            </dd>
          </div>
        </dl>

        {eqInstr && (
          <p className="text-[11px] text-text-faint bg-bg/60 border border-border rounded-lg p-2">
            {eqInstr}
          </p>
        )}

        {/* contents */}
        {container && (
          <section aria-labelledby="contents-h">
            <h3 id="contents-h" className="label mb-1.5">
              {L("Contents", "উপাদান")}
            </h3>
            {item.contents.length === 0 && (item.residue ?? []).length === 0 ? (
              <p className="text-xs text-text-faint">{L("Empty.", "খালি।")}</p>
            ) : (
              <>
              {item.contents.length > 0 && (
              <>
              <ul className="flex flex-col gap-1" data-testid="props-contents">
                {item.contents.map((c, idx) => {
                  const rec = COMPOUND_BY_ID[c.compoundId];
                  return (
                    <li
                      key={`${c.compoundId}-${c.phase}-${c.concentration?.value ?? ""}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-md bg-bg/60 border border-border px-2 py-1.5 text-xs"
                    >
                      <span className="truncate">
                        <span className="font-mono text-sky-300">{rec?.formula ?? c.compoundId}</span>{" "}
                        <span className="text-text-muted">
                          {rec && locale === "bn" && rec.nameBn ? rec.nameBn : rec?.name}
                        </span>
                      </span>
                      <span className="font-mono text-text-faint shrink-0">
                        {fmtNum(c.amount.value)} {c.amount.unit}
                        {c.concentration
                          ? ` · @ ${fmtNum(c.concentration.value)} ${c.concentration.unit}`
                          : ""}
                        {(c.volumeMl ?? 0) > 0 ? ` · ${Math.round(c.volumeMl! * 10) / 10} mL` : ""}
                      </span>
                    </li>
                  );
                })}
              </ul>
              {(() => {
                const ids = [...new Set(item.contents.map((c) => c.compoundId))];
                if (ids.length === 0) return null;
                const fmt = (n: number) => String(Math.round(n * 1e6) / 1e6);
                return (
                  <p className="mt-1 text-[11px] text-text-faint" data-testid="props-totals">
                    {L("Totals: ", "মোট: ")}
                    {ids
                      .map((id) => {
                        const rec = COMPOUND_BY_ID[id];
                        const mol = totalMolesFor(item.contents, id, (x) => COMPOUND_BY_ID[x] ?? null);
                        const g = rec?.molarMassGmol ? mol * rec.molarMassGmol : null;
                        return `${rec?.formula ?? id} ${fmt(mol)} mol${g !== null ? ` (${fmt(g)} g)` : ""}`;
                      })
                      .join(" · ")}
                  </p>
                );
              })()}
              </>
              )}
              {(item.residue ?? []).length > 0 && (
                <ul className="mt-1 flex flex-col gap-1" data-testid="props-residue">
                  {(item.residue ?? []).map((r) => (
                    <li
                      key={r.formula}
                      className="flex items-center justify-between gap-2 rounded-md bg-amber-500/10 border border-amber-500/30 px-2 py-1.5 text-xs"
                    >
                      <span className="truncate">
                        <span className="font-mono text-amber-300">{r.formula}</span>{" "}
                        <span className="text-text-muted">
                          {L("residue (filtered)", "অবশিষ্ট (ছেঁকা)")}
                        </span>
                      </span>
                      <span className="font-mono text-text-faint shrink-0" data-testid="residue-mass">
                        {fmtNum(r.massG)} g
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              </>
            )}
          </section>
        )}

        {/* add substance */}
        {container && (
          <section aria-labelledby="add-h" className="rounded-lg border border-border bg-bg/40 p-3">
            <h3 id="add-h" className="label mb-2">
              {L("Add substance", "পদার্থ যোগ করুন")}
            </h3>
            <div className="flex flex-col gap-2">
              <label className="label" htmlFor="add-chem">
                {L("Chemical", "রসায়ন")}
              </label>
              <select
                id="add-chem"
                className="input"
                value={chemId}
                onChange={(e) => {
                  setChemId(e.target.value);
                  const r = COMPOUND_BY_ID[e.target.value];
                  if (r) setMode(defaultMode(r));
                }}
                data-testid="add-chem-select"
              >
                <option value="">{L("— choose —", "— বেছে নিন —")}</option>
                {COMPOUNDS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {chemName(c)} ({c.formula})
                  </option>
                ))}
              </select>

              <label className="label" htmlFor="add-mode">
                {L("Mode", "ধরন")}
              </label>
              <select
                id="add-mode"
                className="input"
                value={mode}
                onChange={(e) => setMode(e.target.value as Mode)}
                data-testid="add-mode"
              >
                {modeOptions.map((m) => (
                  <option key={m} value={m}>
                    {modeLabel(m)}
                  </option>
                ))}
              </select>

              {chem && (
                <div
                  className="rounded-md bg-bg/60 border border-border px-2 py-1.5 text-[11px] text-text-faint"
                  data-testid="chem-info"
                >
                  <p>
                    <span className="font-mono text-sky-300">{chem.formula}</span>
                    {" · "}
                    {L(categoryOf(chem), CATEGORY_BN[categoryOf(chem)] ?? categoryOf(chem))}
                    {" · "}
                    {chem.molarMassGmol ? `${chem.molarMassGmol} g/mol` : "— g/mol"}
                    {" · "}
                    {L(chem.phase, PHASE_BN[chem.phase] ?? chem.phase)}
                  </p>
                  <p className="mt-0.5">
                    {L("Density", "ঘনত্ব")}:{" "}
                    {chem.densityGcm3 != null ? `${chem.densityGcm3} g/cm³` : "—"}
                    {" · "}
                    {L("Solubility", "দ্রাব্যতা")}:{" "}
                    {chem.solubilityG100g != null
                      ? `${chem.solubilityG100g} g/100 g ${L("water", "পানি")}`
                      : "—"}
                  </p>
                  <p className="mt-0.5 text-rose-300/90">
                    {chem.safety.hazardClasses.join(", ")}
                    {chem.safety.hazardStatements[0]
                      ? ` — ${chem.safety.hazardStatements[0]}`
                      : ""}
                  </p>
                </div>
              )}
              {chem &&
                mode === "solution" &&
                (() => {
                  const maxM = solubilityMaxMolarity(chem);
                  const cm = toMolarity(Number(conc), concUnit);
                  if (maxM === null || cm === null || cm <= maxM) return null;
                  const maxTxt = String(Math.round(maxM * 100) / 100);
                  return (
                    <p
                      className="text-[11px] text-amber-300 bg-amber-500/10 rounded-md px-2 py-1.5"
                      data-testid="chem-warning"
                      role="status"
                    >
                      {L(
                        `Above the recorded solubility (≈${maxTxt} M at 25 °C) — excess may not dissolve.`,
                        `রেকর্ডকৃত দ্রাব্যতার (≈${maxTxt} M, ২৫ °সে.) উপরে — অতিরিক্ত অংশ নাও গলতে পারে।`,
                      )}
                    </p>
                  );
                })()}

              {mode === "solid" && (
                <div className="flex gap-2">
                  <label className="sr-only" htmlFor="solid-value">
                    {L("Amount", "পরিমাণ")}
                  </label>
                  <input
                    id="solid-value"
                    className="input flex-1"
                    type="number"
                    min="0"
                    step="any"
                    value={solidValue}
                    onChange={(e) => setSolidValue(e.target.value)}
                    data-testid="solid-value"
                  />
                  <label className="sr-only" htmlFor="solid-unit">
                    Unit
                  </label>
                  <select
                    id="solid-unit"
                    className="input w-24"
                    value={solidUnit}
                    onChange={(e) => setSolidUnit(e.target.value as SolidUnit)}
                    data-testid="solid-unit"
                  >
                    <option value="g">g</option>
                    <option value="mg">mg</option>
                    <option value="kg">kg</option>
                    <option value="mol">mol</option>
                    <option value="mmol">mmol</option>
                  </select>
                </div>
              )}
              {mode === "solution" && (
                <div className="flex flex-wrap gap-2">
                  <label className="sr-only" htmlFor="conc">
                    {L("Concentration", "ঘনমাত্রা")}
                  </label>
                  <input
                    id="conc"
                    className="input flex-1 min-w-20"
                    type="number"
                    min="0"
                    step="any"
                    placeholder="M"
                    value={conc}
                    onChange={(e) => setConc(e.target.value)}
                    data-testid="conc-value"
                  />
                  <label className="sr-only" htmlFor="conc-unit">
                    {L("Concentration unit", "ঘনমাত্রার একক")}
                  </label>
                  <select
                    id="conc-unit"
                    className="input w-20"
                    value={concUnit}
                    onChange={(e) => setConcUnit(e.target.value as ConcentrationUnitChoice)}
                    data-testid="conc-unit"
                  >
                    <option value="M">M</option>
                    <option value="mM">mM</option>
                  </select>
                  <label className="sr-only" htmlFor="sol-vol">
                    {L("Volume", "আয়তন")}
                  </label>
                  <input
                    id="sol-vol"
                    className="input flex-1 min-w-20"
                    type="number"
                    min="0"
                    step="any"
                    placeholder="mL"
                    value={vol}
                    onChange={(e) => setVol(e.target.value)}
                    data-testid="volume-value"
                  />
                  <label className="sr-only" htmlFor="sol-volume-unit">
                    {L("Volume unit", "আয়তনের একক")}
                  </label>
                  <select
                    id="sol-volume-unit"
                    className="input w-20"
                    value={solVolUnit}
                    onChange={(e) => setSolVolUnit(e.target.value as VolumeUnitChoice)}
                    data-testid="sol-volume-unit"
                  >
                    <option value="mL">mL</option>
                    <option value="L">L</option>
                  </select>
                </div>
              )}
              {mode === "liquid" && (
                <div className="flex gap-2 items-end">
                  <div className="flex-1">
                    <label className="label" htmlFor="liq-vol">
                      {L("Volume (mL)", "আয়তন (mL)")}
                    </label>
                    <input
                      id="liq-vol"
                      className="input w-full"
                      type="number"
                      min="0"
                      step="any"
                      value={vol}
                      onChange={(e) => setVol(e.target.value)}
                      data-testid="volume-value"
                    />
                  </div>
                  <label className="sr-only" htmlFor="liquid-volume-unit">
                    {L("Volume unit", "আয়তনের একক")}
                  </label>
                  <select
                    id="liquid-volume-unit"
                    className="input w-20"
                    value={liqVolUnit}
                    onChange={(e) => setLiqVolUnit(e.target.value as VolumeUnitChoice)}
                    data-testid="liquid-volume-unit"
                  >
                    <option value="mL">mL</option>
                    <option value="L">L</option>
                  </select>
                </div>
              )}

              <button onClick={submitAdd} className="btn btn-primary" data-testid="add-substance">
                {L("Add to container", "পাত্রে যোগ করুন")}
              </button>
            </div>
          </section>
        )}

        {/* titration — measured burette delivery + engine-pH log */}
        {item.equipmentId === "burette" && otherContainers.length > 0 && (
          <section aria-labelledby="titr-h" className="rounded-lg border border-border bg-bg/40 p-3">
            <h3 id="titr-h" className="label mb-2">
              {L("Titration", "টাইট্রেশন")}
            </h3>
            <label className="label" htmlFor="titration-target">
              {L("Flask", "ফ্লাস্ক")}
            </label>
            <select
              id="titration-target"
              className="input"
              value={titrationTarget}
              onChange={(e) => {
                setTitrationTarget(e.target.value);
                setDeliverInfo(null);
              }}
              data-testid="titration-target"
            >
              <option value="">{L("— choose —", "— বেছে নিন —")}</option>
              {otherContainers.map((c) => (
                <option key={c.instanceId} value={c.instanceId}>
                  {dispName(c)}
                </option>
              ))}
            </select>
            {titrationTarget && (
              <div className="flex gap-2 mt-2">
                <button
                  className="btn flex-1"
                  data-testid="deliver-1"
                  onClick={() => {
                    const res = onDeliver(item.instanceId, titrationTarget, 1);
                    setDeliverInfo(
                      res.ok
                        ? L(
                            `Delivered 1 mL · pH ${res.ph !== undefined ? res.ph.toFixed(2) : "—"}`,
                            `১ mL নিঃসৃত · pH ${res.ph !== undefined ? res.ph.toFixed(2) : "—"}`,
                          )
                        : (res.error ?? L("Could not deliver.", "নিঃসরণ করা যায়নি।")),
                    );
                  }}
                >
                  ▸ 1 mL
                </button>
                <button
                  className="btn flex-1"
                  data-testid="deliver-5"
                  onClick={() => {
                    const res = onDeliver(item.instanceId, titrationTarget, 5);
                    setDeliverInfo(
                      res.ok
                        ? L(
                            `Delivered 5 mL · pH ${res.ph !== undefined ? res.ph.toFixed(2) : "—"}`,
                            `৫ mL নিঃসৃত · pH ${res.ph !== undefined ? res.ph.toFixed(2) : "—"}`,
                          )
                        : (res.error ?? L("Could not deliver.", "নিঃসরণ করা যায়নি।")),
                    );
                  }}
                >
                  ▸ 5 mL
                </button>
                <button
                  className="btn"
                  data-testid="titration-reset"
                  aria-label={L("Reset titration", "টাইট্রেশন রিসেট")}
                  onClick={() => {
                    onResetTitration(titrationTarget);
                    setDeliverInfo(null);
                  }}
                >
                  ↺
                </button>
              </div>
            )}
            {deliverInfo && (
              <p className="mt-1 text-[11px] text-text-muted" data-testid="deliver-status">
                {deliverInfo}
              </p>
            )}
            <p className="mt-1 text-[10px] text-text-faint">
              {L(
                "Each delivery records the flask's engine pH for the curve in the Analysis panel.",
                "প্রতিটি নিঃসরণে ফ্লাস্কের ইঞ্জিন pH রেকর্ড হয় — বিশ্লেষণ প্যানেলের বক্ররেখায়।",
              )}
            </p>
          </section>
        )}

        {/* temperature */}
        {container && (
          <section aria-labelledby="temp-h" className="rounded-lg border border-border bg-bg/40 p-3">
            <h3 id="temp-h" className="label mb-2">
              {L("Temperature", "তাপমাত্রা")}
            </h3>
            <div className="flex items-center gap-2">
              {/* aria-label includes the visible label text (WCAG
                  label-content-name-mismatch). */}
              <button
                onClick={() => onAdjustTemperature(-10)}
                className="btn flex-1"
                aria-label={L("Cool by 10 degrees ❄ −10 °C", "১০ ডিগ্রি ঠান্ডা ❄ −10 °C")}
                data-testid="cool-btn"
              >
                ❄ −10 °C
              </button>
              <button
                onClick={() => onAdjustTemperature(10)}
                className="btn flex-1"
                aria-label={L("Heat by 10 degrees 🔥 +10 °C", "১০ ডিগ্রি উত্তপ্ত 🔥 +10 °C")}
                data-testid="heat-btn"
              >
                🔥 +10 °C
              </button>
            </div>
            <div className="flex gap-2 mt-2">
              <label className="sr-only" htmlFor="temp-input">
                {L("Set temperature", "তাপমাত্রা নির্ধারণ")}
              </label>
              <input
                id="temp-input"
                className="input flex-1"
                type="number"
                value={item.temperatureC}
                onChange={(e) => {
                  // Phase-7 audit fix: an emptied field must not snap the
                  // temperature to 0 °C — ignore blank intermediate states.
                  if (e.target.value === "") return;
                  onSetTemperature(Number(e.target.value));
                }}
                data-testid="temp-input"
              />
              <span className="text-xs text-text-faint self-center">°C</span>
            </div>
          </section>
        )}

        {/* bench tools — measure / weigh / heat / stir a target container */}
        {!container && item.equipmentId === "funnel" && (
          <section aria-labelledby="filter-h" className="rounded-lg border border-border bg-bg/40 p-3">
            <h3 id="filter-h" className="label mb-2">
              {L("Filtration", "ফিল্ট্রেশন")}
            </h3>
            {otherContainers.length < 2 ? (
              <p className="text-xs text-text-faint">
                {L(
                  "Place two containers on the bench (source + receiving).",
                  "বেঞ্চে দুটি পাত্র রাখুন (উৎস + গ্রহণকারী)।",
                )}
              </p>
            ) : (
              <>
                <label className="label" htmlFor="filter-source">
                  {L("Source (with solid)", "উৎস (ঘন পদার্থসহ)")}
                </label>
                <select
                  id="filter-source"
                  className="input"
                  value={filterSource}
                  onChange={(e) => {
                    setFilterSource(e.target.value);
                    setFilterInfo(null);
                  }}
                  data-testid="filter-source"
                >
                  <option value="">{L("— choose —", "— বেছে নিন —")}</option>
                  {otherContainers.map((c) => (
                    <option key={c.instanceId} value={c.instanceId}>
                      {dispName(c)}
                    </option>
                  ))}
                </select>
                <label className="label mt-2" htmlFor="filter-target">
                  {L("Receiving flask", "গ্রহণকারী পাত্র")}
                </label>
                <select
                  id="filter-target"
                  className="input"
                  value={filterTarget}
                  onChange={(e) => {
                    setFilterTarget(e.target.value);
                    setFilterInfo(null);
                  }}
                  data-testid="filter-target"
                >
                  <option value="">{L("— choose —", "— বেছে নিন —")}</option>
                  {otherContainers
                    .filter((c) => c.instanceId !== filterSource)
                    .map((c) => (
                      <option key={c.instanceId} value={c.instanceId}>
                        {dispName(c)}
                      </option>
                    ))}
                </select>
                <button
                  className="btn mt-2 w-full"
                  data-testid="filter-btn"
                  onClick={() => {
                    if (!filterSource || !filterTarget) {
                      setFilterInfo(L("Choose source and receiving vessels.", "উৎস ও গ্রহণকারী পাত্র বেছে নিন।"));
                      return;
                    }
                    const res = onFilter(filterSource, filterTarget);
                    setFilterInfo(
                      res.ok
                        ? res.residueG && res.residueG > 0
                          ? L(
                              `Filtered ${res.movedMl ?? 0} mL · residue ${res.residueG} g stayed behind`,
                              `${res.movedMl ?? 0} mL ছেঁকা হয়েছে · ${res.residueG} g অবশিষ্ট থাকল`,
                            )
                          : L(
                              `Filtered ${res.movedMl ?? 0} mL · no solid residue`,
                              `${res.movedMl ?? 0} mL ছেঁকা হয়েছে · কোনো ঘন অবশিষ্ট নেই`,
                            )
                        : (res.error ?? L("Could not filter.", "ছেঁকা যায়নি।")),
                    );
                  }}
                >
                  {L("Filter ▸", "ছেঁকুন ▸")}
                </button>
                {filterInfo && (
                  <p className="mt-1 text-[11px] text-text-muted" data-testid="filter-status">
                    {filterInfo}
                  </p>
                )}
                <p className="mt-1 text-[10px] text-text-faint">
                  {L(
                    "Liquid passes to the receiving flask; the engine's precipitate stays as residue in the source.",
                    "তরল গ্রহণকারী পাত্রে চলে যায়; ইঞ্জিনের অবক্ষেপ উৎসে অবশিষ্ট হয়ে থাকে।",
                  )}
                </p>
              </>
            )}
          </section>
        )}
        {!container && item.equipmentId !== "funnel" && (
          <section aria-labelledby="tool-h" className="rounded-lg border border-border bg-bg/40 p-3">
            <h3 id="tool-h" className="label mb-2">
              {L("Bench tool", "বেঞ্চ সরঞ্জাম")}
            </h3>
            {otherContainers.length === 0 ? (
              <p className="text-xs text-text-faint">
                {L("Place a container on the bench first.", "আগে বেঞ্চে একটি পাত্র রাখুন।")}
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                <label className="label" htmlFor="tool-target">
                  {L("Target container", "লক্ষ্য পাত্র")}
                </label>
                <select
                  id="tool-target"
                  className="input"
                  value={toolTargetItem?.instanceId ?? ""}
                  onChange={(e) => setToolTarget(e.target.value)}
                  data-testid="tool-target"
                >
                  <option value="">{L("— choose —", "— বেছে নিন —")}</option>
                  {otherContainers.map((c) => (
                    <option key={c.instanceId} value={c.instanceId}>
                      {dispName(c)}
                    </option>
                  ))}
                </select>

                {toolTargetItem && (
                  <div className="flex flex-col gap-2">
                    {item.equipmentId === "thermometer" && (
                      <div
                        className="rounded-md bg-bg/60 border border-border px-2 py-2 text-xs"
                        data-testid="thermo-reading"
                      >
                        <span className="text-text-faint">
                          {L(
                            `Bulb in ${dispName(toolTargetItem)}: `,
                            `বাল্ব: ${dispName(toolTargetItem)} — `,
                          )}
                        </span>
                        <span className="font-mono text-amber-300">{toolTargetItem.temperatureC} °C</span>
                        <span className="block text-[10px] text-text-faint mt-1">
                          {L(
                            "Live reading from the container's temperature state.",
                            "পাত্রের তাপমাত্রার অবস্থা থেকে সরাসরি রিডিং।",
                          )}
                        </span>
                      </div>
                    )}
                    {item.equipmentId === "balance" && (
                      <div
                        className="rounded-md bg-bg/60 border border-border px-2 py-2 text-xs"
                        data-testid="balance-reading"
                      >
                        <span className="text-text-faint">{L("Contents: ", "উপাদান: ")}</span>
                        <span className="font-mono text-text">{massG(toolTargetItem)} g</span>
                        <span className="block text-[10px] text-text-faint mt-1">
                          {L(
                            "Vessel tared; neat liquids use recorded density, aqueous stocks ≈1 g/mL.",
                            "পাত্র টেয়ার করা; খাঁটি তরল রেকর্ডকৃত ঘনত্বে, জলীয় দ্রবণ ≈1 g/mL হিসেবে গণনা হয়।",
                          )}
                        </span>
                      </div>
                    )}
                    {item.equipmentId === "burner" && (
                      <>
                        <div className="flex gap-2">
                          <button
                            className="btn flex-1"
                            onClick={() => onAdjustTemperatureFor(toolTargetItem.instanceId, 10)}
                            data-testid="heat-target-btn"
                          >
                            🔥 +10 °C
                          </button>
                          <button
                            className="btn flex-1"
                            onClick={() => onAdjustTemperatureFor(toolTargetItem.instanceId, 25)}
                            data-testid="heat-target-25"
                          >
                            🔥 +25 °C
                          </button>
                        </div>
                        <div className="flex gap-2 mt-2">
                          <button
                            className="btn flex-1"
                            data-testid={heating ? "heat-off-btn" : "heat-on-btn"}
                            onClick={() => setHeating((h) => !h)}
                          >
                            {heating
                              ? L("⏹ Stop heating", "⏹ তাপ বন্ধ")
                              : L("🔥 Heat continuously", "🔥 টানা উত্তপ্ত")}
                          </button>
                        </div>
                        {heating && (
                          <p className="text-[10px] text-emerald-300" data-testid="heating-status">
                            {L(
                              "Heating: +1 °C every 0.4 s — open vessels boil off as they warm.",
                              "উত্তপ্ত হচ্ছে: প্রতি ০.৪ সেকেন্ডে +১ °C — উষ্ণ হলে খোলা পাত্রে পানি উর্ধ্বস্থ হয়।",
                            )}
                          </p>
                        )}
                        <p className="text-[10px] text-text-faint">
                          {L(
                            "Heats the target gradually; engine results recompute at the new temperature. Evaporating dish / watch glass boil off while heated.",
                            "লক্ষ্য পাত্র ক্রমশ উত্তপ্ত হয়; নতুন তাপমাত্রায় ইঞ্জিনের ফল আবার গণনা হয়। বাষ্পীয়ন পাত্র / ওয়াচ-গ্লাস উত্তপ্ত হলে পানি উর্ধ্বস্থ হয়।",
                          )}
                        </p>
                      </>
                    )}
                    {(item.equipmentId === "stirrer" || item.equipmentId === "stirring-rod") && (
                      <>
                        <button
                          className="btn"
                          onClick={() =>
                            setInfo(
                              L(
                                `Stirred ${dispName(toolTargetItem)} — contents are homogeneous in this model, so no numbers change.`,
                                `${dispName(toolTargetItem)} মেশানো হয়েছে — এই মডেলে উপাদান সমতলভাবে মিশ্রিত, তাই সংখ্যা বদলায় না।`,
                              ),
                            )
                          }
                          data-testid="stir-btn"
                        >
                          {L("Stir contents", "উপাদান মেশান")}
                        </button>
                        <p className="text-[10px] text-text-faint">
                          {L(
                            "Stirring keeps contents evenly mixed in this model.",
                            "এই মডেলে মেশানে উপাদান সমানভাবে মিশ্রিত থাকে।",
                          )}
                        </p>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {error && (
          <p role="alert" className="text-xs text-rose-300 bg-rose-500/10 rounded-md px-2 py-1.5" data-testid="props-error">
            {error}
          </p>
        )}
        {info && (
          <p role="status" className="text-xs text-emerald-300 bg-emerald-500/10 rounded-md px-2 py-1.5" data-testid="props-info">
            {info}
          </p>
        )}
      </div>

      <div className="p-3 border-t border-border flex gap-2">
        {container && (
          <button onClick={onClearContents} className="btn flex-1" data-testid="clear-contents">
            {L("Clear contents", "উপাদান মুছুন")}
          </button>
        )}
        <button
          onClick={onRemove}
          className={`btn ${container ? "flex-1" : "w-full"} text-rose-300 hover:bg-rose-500/10`}
          data-testid="remove-item"
        >
          {L("Remove", "সরান")}
        </button>
      </div>
    </div>
  );
}
