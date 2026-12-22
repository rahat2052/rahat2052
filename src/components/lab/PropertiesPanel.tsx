"use client";

/**
 * Right panel: the selected item. Shows a container's state and contents and
 * collects the inputs for operations; bench tools (thermometer, balance,
 * burner, stirrer, funnel) act on a target container from here. Every action
 * goes through one callback, `onPerform`, and its result is shown in one place.
 */
import { useEffect, useRef, useState } from "react";
import type {
  CompoundRecord,
  DispenseMode,
  LabContent,
  LabItem,
  LabOperation,
  SimulationResult,
  SolidUnit,
} from "@/domain/types";
import { useI18n, useL } from "@/i18n/I18nProvider";
import { CATEGORY_BN, PHASE_BN } from "@/i18n/chemistry-terms";
import { EQUIPMENT_BY_ID, EQUIPMENT_BN, isContainer } from "@/data/equipment";
import { COMPOUNDS, COMPOUND_BY_ID, categoryOf } from "@/data/compounds";
import {
  concentrationWarning,
  toMl,
  toMolarity,
  type ConcentrationUnitChoice,
  type VolumeUnitChoice,
} from "@/domain/chemical-management";
import {
  amountToMol,
  capacityOf,
  compoundTotals,
  currentMolarity,
  liquidVolumeMl,
  massG,
  stockMolarity,
} from "@/engines/bench/contents";
import { describeResult } from "@/engines/bench/describe";
import { formatAmount, formatC, formatG, formatMl } from "@/engines/bench/format";
import { dispenseModes, shownLimit, solutionLimit } from "@/engines/bench/limits";
import { itemName } from "@/engines/bench/names";
import type { ActionResult } from "@/state/workspace-store";
import { ContainerOperations, PourControls } from "./ContainerOperations";

export interface PropertiesPanelProps {
  item: LabItem | null;
  analysis: SimulationResult | null;
  /** Every other container on the bench: pour targets, or targets of a tool. */
  otherContainers: LabItem[];
  /** Latest chemical picked in the palette; `n` counts the picks, so the same one can be picked again. */
  pick: { chemical: CompoundRecord; n: number } | null;
  /** Result of the latest action, when it belongs to this item. */
  result: ActionResult | null;
  /**
   * Perform one laboratory operation and show its result. Steps sharing a
   * session count as one, and only a refusal is shown.
   */
  onPerform: (op: LabOperation, session?: string) => ActionResult;
  /** Do the latest operation again. */
  onRepeat: () => void;
  /** Pour into a container chosen on the bench. No volume = all that fits. */
  onBeginPour: (volumeMl?: number) => void;
  onResetTitration: (flaskId: string) => void;
  onRemove: () => void;
  /** Optional close action when rendered as a mobile bottom sheet. */
  onClose?: () => void;
  /** Return to the active guided experiment and its live results on mobile. */
  onShowGuide?: () => void;
}

const ALL_MODES: DispenseMode[] = ["solid", "solution", "liquid"];
/** The bench balance is a 500 g model (see its equipment record). */
const BALANCE_MAX_G = 500;

/** "1 g" for solids, "0.005 mol · 50 mL" for liquids. */
function amountText(c: LabContent): string {
  if (c.phase === "solid") return `${formatAmount(c.amount.value)} ${c.amount.unit}`;
  const volume = (c.volumeMl ?? 0) > 0 ? ` · ${formatMl(c.volumeMl!)} mL` : "";
  return `${formatAmount(amountToMol(c))} mol${volume}`;
}

export function PropertiesPanel({
  item,
  analysis,
  otherContainers,
  pick,
  result,
  onPerform,
  onRepeat,
  onBeginPour,
  onResetTitration,
  onRemove,
  onClose,
  onShowGuide,
}: PropertiesPanelProps) {
  const L = useL();
  const { locale } = useI18n();
  const [chemId, setChemId] = useState<string>("");
  const [mode, setMode] = useState<DispenseMode>("solid");
  const [solidValue, setSolidValue] = useState("1");
  const [solidUnit, setSolidUnit] = useState<SolidUnit>("g");
  const [conc, setConc] = useState("0.1");
  const [concUnit, setConcUnit] = useState<ConcentrationUnitChoice>("M");
  const [vol, setVol] = useState("10");
  const [solVolUnit, setSolVolUnit] = useState<VolumeUnitChoice>("mL");
  const [liqVolUnit, setLiqVolUnit] = useState<VolumeUnitChoice>("mL");
  const [toolTarget, setToolTarget] = useState("");
  const [filterSource, setFilterSource] = useState("");
  const [filterTarget, setFilterTarget] = useState("");
  const [titrationTarget, setTitrationTarget] = useState("");
  const itemId = item?.instanceId ?? null;

  /* Burner left on: +1 °C every 0.4 s until it is switched off, the limit is
     reached, or another item is selected. One session is one undo step. */
  const [burner, setBurner] = useState<{ itemId: string; session: string } | null>(null);
  const sessions = useRef(0);
  if (burner && burner.itemId !== itemId) setBurner(null);
  const heatTargetId = burner
    ? (otherContainers.find((c) => c.instanceId === toolTarget)?.instanceId ?? null)
    : null;
  const heating = heatTargetId !== null;
  const heatStep = useRef<() => void>(() => undefined);
  useEffect(() => {
    heatStep.current = () => {
      if (!burner || !heatTargetId) return;
      const step = onPerform({ kind: "heat", itemId: heatTargetId, deltaC: 1 }, burner.session);
      if (!step.ok) setBurner(null);
    };
  });
  useEffect(() => {
    if (!heating) return;
    const timer = window.setInterval(() => heatStep.current(), 400);
    return () => window.clearInterval(timer);
  }, [heating]);
  const toggleBurner = () => {
    if (heating || !itemId) {
      setBurner(null);
      return;
    }
    sessions.current += 1;
    setBurner({ itemId, session: `${itemId}-${sessions.current}` });
  };

  // Picked in the palette → adopt the chemical during render (no effect).
  const [seenPick, setSeenPick] = useState(0);
  if (pick && pick.n !== seenPick) {
    setSeenPick(pick.n);
    setChemId(pick.chemical.id);
    setMode(dispenseModes(pick.chemical)[0]);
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
  const mass = massG(item);
  const container = isContainer(item.equipmentId);
  const chem = chemId ? COMPOUND_BY_ID[chemId] : null;
  const toolTargetItem = container
    ? null
    : (otherContainers.find((c) => c.instanceId === toolTarget) ?? null);
  const chemName = (r: CompoundRecord) => (locale === "bn" && r.nameBn ? r.nameBn : r.name);
  const eqDesc =
    locale === "bn" ? EQUIPMENT_BN[item.equipmentId]?.description ?? eq?.description : eq?.description;
  const eqInstr =
    locale === "bn" ? EQUIPMENT_BN[item.equipmentId]?.instructions ?? eq?.instructions : eq?.instructions;

  const modes = chem ? dispenseModes(chem) : ALL_MODES;
  const modeLabel: Record<DispenseMode, string> = {
    solid: L("Solid (weigh)", "কঠিন (ওজন)"),
    solution: L("Solution (concentration × volume)", "দ্রবণ (ঘনমাত্রা × আয়তন)"),
    liquid: chem?.indicator
      ? L("1% indicator solution (volume)", "১% ইঙ্গিতকারী দ্রবণ (আয়তন)")
      : L("Liquid (volume)", "তরল (আয়তন)"),
  };
  const molarity = toMolarity(Number(conc), concUnit);
  const limit = chem && mode === "solution" ? solutionLimit(chem) : null;
  const tooStrong = chem && limit?.possible ? concentrationWarning(chem, molarity) : null;

  const submitAdd = () => {
    const amount =
      mode === "solid"
        ? { solidValue: Number(solidValue), solidUnit }
        : mode === "solution"
          ? { concentrationM: molarity, volumeMl: toMl(Number(vol), solVolUnit) }
          : { volumeMl: toMl(Number(vol), liqVolUnit) };
    onPerform({ kind: "add", itemId: item.instanceId, substance: { compoundId: chemId, mode, ...amount } });
  };

  const deliver = (volumeMl: number) =>
    onPerform({ kind: "deliver", fromId: item.instanceId, toId: titrationTarget, volumeMl });

  return (
    <div className="lab-side-panel flex flex-col h-full min-h-0 overflow-clip">
      <div className="px-4 py-3 border-b border-border bg-bg/50">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="label mb-1">{L("Properties", "বৈশিষ্ট্য")}</h2>
            <p className="text-sm font-medium text-text truncate" data-testid="props-title">
              {itemName(item, locale)}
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
          <PourControls
            key={`pour-${item.instanceId}`}
            item={item}
            otherContainers={otherContainers}
            onPerform={onPerform}
            onBeginPour={onBeginPour}
          />
        )}

        {/* numeric state */}
        <dl className="grid grid-cols-2 gap-2 text-xs" data-testid="props-state">
          <div className="rounded-lg bg-bg/60 border border-border p-2">
            <dt className="text-text-faint">{L("Volume", "আয়তন")}</dt>
            <dd className="font-mono text-text">
              {cap > 0 ? `${formatMl(volNow)} / ${cap} mL` : "—"}
            </dd>
          </div>
          <div className="rounded-lg bg-bg/60 border border-border p-2">
            <dt className="text-text-faint">{L("Mass", "ভর")}</dt>
            <dd className="font-mono text-text">{formatG(mass)} g</dd>
          </div>
          <div className="rounded-lg bg-bg/60 border border-border p-2">
            <dt className="text-text-faint">{L("Temperature", "তাপমাত্রা")}</dt>
            <dd className="font-mono text-amber-300" data-testid="props-temp">
              {formatC(item.temperatureC)} °C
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
              {L("Contents (before any reaction)", "উপাদান (বিক্রিয়ার আগে)")}
            </h3>
            {item.contents.length === 0 && (item.residue ?? []).length === 0 ? (
              <p className="text-xs text-text-faint">{L("Empty.", "খালি।")}</p>
            ) : (
              <>
              {item.contents.length > 0 && (
              <>
              <ul className="flex flex-col gap-1" data-testid="props-contents">
                {item.contents.map((c, index) => {
                  const rec = COMPOUND_BY_ID[c.compoundId];
                  const now = currentMolarity(item.contents, c);
                  const stock = stockMolarity(c);
                  const diluted = now !== null && stock !== null && formatAmount(stock) !== formatAmount(now);
                  return (
                    <li
                      key={`${c.compoundId}-${c.phase}-${index}`}
                      className="rounded-md bg-bg/60 border border-border px-2 py-1.5 text-xs"
                    >
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate">
                          <span className="font-mono text-sky-300">{rec?.formula ?? c.compoundId}</span>{" "}
                          <span className="text-text-muted">{rec ? chemName(rec) : ""}</span>
                        </span>
                        <span className="font-mono text-text-faint shrink-0">{amountText(c)}</span>
                      </span>
                      <span className="block text-[11px] text-text-faint">
                        {c.phase === "solid"
                          ? L("undissolved solid", "অদ্রবীভূত কঠিন")
                          : now !== null
                            ? L(`${formatAmount(now)} M in this liquid`, `এই তরলে ${formatAmount(now)} M`)
                            : L("pure liquid", "বিশুদ্ধ তরল")}
                        {diluted && L(` · added as ${formatAmount(stock)} M`, ` · যোগ করা হয় ${formatAmount(stock)} M`)}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-1 text-[11px] text-text-faint" data-testid="props-totals">
                {L("Totals: ", "মোট: ")}
                {compoundTotals(item.contents)
                  .map(
                    ({ compoundId, mol, massG: grams }) =>
                      `${COMPOUND_BY_ID[compoundId]?.formula ?? compoundId} ${formatAmount(mol)} mol (${formatAmount(grams)} g)`,
                  )
                  .join(" · ")}
              </p>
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
                        {formatAmount(r.massG)} g
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {item.mixed !== undefined && (
                <p
                  className={`mt-1.5 text-[11px] ${item.mixed ? "text-emerald-300" : "text-amber-300"}`}
                  data-testid="mix-state"
                >
                  {item.mixed
                    ? L("Stirred, evenly mixed.", "নাড়া হয়েছে, সমানভাবে মিশ্রিত।")
                    : L(
                        "Not stirred yet. The analysis assumes an even mixture.",
                        "এখনো নাড়া হয়নি। বিশ্লেষণে সমান মিশ্রণ ধরা হয়।",
                      )}
                </p>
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
                  if (r) setMode(dispenseModes(r)[0]);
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
                onChange={(e) => setMode(e.target.value as DispenseMode)}
                data-testid="add-mode"
              >
                {modes.map((m) => (
                  <option key={m} value={m}>
                    {modeLabel[m]}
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
                    {L("Unit", "একক")}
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
                      {L("Volume", "আয়তন")}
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

              {tooStrong ? (
                <p
                  className="text-[11px] text-amber-300 bg-amber-500/10 rounded-md px-2 py-1.5"
                  data-testid="chem-warning"
                  role="status"
                >
                  {tooStrong[locale]}
                </p>
              ) : (
                limit?.possible && (
                  <p className="text-[11px] text-text-faint" data-testid="add-limit">
                    {limit.basis === "unrecorded"
                      ? L(
                          `No solubility on record. This lab stops at ${shownLimit(limit.molarity)} M.`,
                          `দ্রাব্যতার তথ্য নথিভুক্ত নেই। এই ল্যাবে সর্বোচ্চ ${shownLimit(limit.molarity)} M।`,
                        )
                      : limit.basis === "solubility"
                        ? L(
                            `Dissolves up to ${shownLimit(limit.molarity)} M at room temperature.`,
                            `ঘরের তাপমাত্রায় ${shownLimit(limit.molarity)} M পর্যন্ত দ্রবীভূত হয়।`,
                          )
                        : L(
                            `Up to ${shownLimit(limit.molarity)} M at room temperature.`,
                            `ঘরের তাপমাত্রায় সর্বোচ্চ ${shownLimit(limit.molarity)} M।`,
                          )}
                  </p>
                )
              )}

              <button onClick={submitAdd} className="btn btn-primary" data-testid="add-substance">
                {L("Add to container", "পাত্রে যোগ করুন")}
              </button>
            </div>
          </section>
        )}

        {container && (
          <ContainerOperations key={`operate-${item.instanceId}`} item={item} onPerform={onPerform} />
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
              onChange={(e) => setTitrationTarget(e.target.value)}
              data-testid="titration-target"
            >
              <option value="">{L("— choose —", "— বেছে নিন —")}</option>
              {otherContainers.map((c) => (
                <option key={c.instanceId} value={c.instanceId}>
                  {itemName(c, locale)}
                </option>
              ))}
            </select>
            {titrationTarget && (
              <div className="flex gap-2 mt-2">
                <button
                  className="btn btn-secondary flex-1"
                  data-testid="deliver-1"
                  onClick={() => deliver(1)}
                >
                  ▸ 1 mL
                </button>
                <button
                  className="btn btn-secondary flex-1"
                  data-testid="deliver-5"
                  onClick={() => deliver(5)}
                >
                  ▸ 5 mL
                </button>
                <button
                  className="btn"
                  data-testid="titration-reset"
                  aria-label={L("Reset titration", "টাইট্রেশন রিসেট")}
                  onClick={() => onResetTitration(titrationTarget)}
                >
                  ↺
                </button>
              </div>
            )}
            <p className="mt-1 text-[10px] text-text-faint">
              {L(
                "Each delivery records the flask's engine pH for the curve in the Analysis panel.",
                "প্রতিটি নিঃসরণে ফ্লাস্কের ইঞ্জিন pH রেকর্ড হয় — বিশ্লেষণ প্যানেলের বক্ররেখায়।",
              )}
            </p>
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
                  {L("Source (with solid)", "উৎস (কঠিন পদার্থসহ)")}
                </label>
                <select
                  id="filter-source"
                  className="input"
                  value={filterSource}
                  onChange={(e) => setFilterSource(e.target.value)}
                  data-testid="filter-source"
                >
                  <option value="">{L("— choose —", "— বেছে নিন —")}</option>
                  {otherContainers.map((c) => (
                    <option key={c.instanceId} value={c.instanceId}>
                      {itemName(c, locale)}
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
                  onChange={(e) => setFilterTarget(e.target.value)}
                  data-testid="filter-target"
                >
                  <option value="">{L("— choose —", "— বেছে নিন —")}</option>
                  {otherContainers
                    .filter((c) => c.instanceId !== filterSource)
                    .map((c) => (
                      <option key={c.instanceId} value={c.instanceId}>
                        {itemName(c, locale)}
                      </option>
                    ))}
                </select>
                <button
                  className="btn mt-2 w-full"
                  data-testid="filter-btn"
                  onClick={() => onPerform({ kind: "filter", fromId: filterSource, toId: filterTarget })}
                >
                  {L("Filter ▸", "ছেঁকুন ▸")}
                </button>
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
                      {itemName(c, locale)}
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
                            `Bulb in ${itemName(toolTargetItem, locale)}: `,
                            `বাল্ব: ${itemName(toolTargetItem, locale)} — `,
                          )}
                        </span>
                        <span className="font-mono text-amber-300">{formatC(toolTargetItem.temperatureC)} °C</span>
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
                        <span className="font-mono text-text">
                          {massG(toolTargetItem) > BALANCE_MAX_G
                            ? L(`over ${BALANCE_MAX_G} g, too heavy`, `${BALANCE_MAX_G} g-এর বেশি, খুব ভারী`)
                            : `${formatG(massG(toolTargetItem))} g`}
                        </span>
                        <span className="block text-[10px] text-text-faint mt-1">
                          {L(
                            "Vessel tared. Water counts as 1 g/mL and dissolved substances add their mass.",
                            "পাত্রের ভর বাদ দেওয়া। পানি ১ g/mL ধরা হয়, দ্রবীভূত পদার্থ নিজের ভর যোগ করে।",
                          )}
                        </span>
                      </div>
                    )}
                    {item.equipmentId === "burner" && (
                      <>
                        <div className="flex gap-2">
                          <button
                            className="btn btn-secondary flex-1"
                            onClick={() => onPerform({ kind: "heat", itemId: toolTargetItem.instanceId, deltaC: 10 })}
                            data-testid="heat-target-btn"
                          >
                            🔥 +10 °C
                          </button>
                          <button
                            className="btn btn-secondary flex-1"
                            onClick={() => onPerform({ kind: "heat", itemId: toolTargetItem.instanceId, deltaC: 25 })}
                            data-testid="heat-target-25"
                          >
                            🔥 +25 °C
                          </button>
                        </div>
                        <div className="flex gap-2 mt-2">
                          <button
                            className="btn btn-secondary flex-1"
                            data-testid={heating ? "heat-off-btn" : "heat-on-btn"}
                            onClick={toggleBurner}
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
                          className="btn btn-secondary"
                          onClick={() => onPerform({ kind: "stir", itemId: toolTargetItem.instanceId })}
                          data-testid="stir-btn"
                        >
                          {L("Stir contents", "উপাদান নাড়ুন")}
                        </button>
                        <p className="text-[10px] text-text-faint">
                          {L(
                            "Stirring evens out the mixture and dissolves solids up to their recorded solubility.",
                            "নাড়লে মিশ্রণ সমান হয় ও নথিভুক্ত দ্রাব্যতা পর্যন্ত কঠিন পদার্থ দ্রবীভূত হয়।",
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
      </div>

      {/* Result of the latest action. Outside the scroll area, and held at the
          bottom of the window while the panel reaches below it: always in sight. */}
      <div className="sticky bottom-0 bg-bg-elevated" data-testid="props-footer">
        {result && (
          <div className="p-3 border-t border-border flex items-start gap-2">
            <p
              role={result.ok ? "status" : "alert"}
              className={`flex-1 text-xs rounded-md px-2 py-1.5 ${
                result.ok ? "text-emerald-300 bg-emerald-500/10" : "text-rose-300 bg-rose-500/10"
              }`}
              data-testid={result.ok ? "props-info" : "props-error"}
            >
              {describeResult(result, locale)}
            </p>
            {result.ok && (
              <button
                className="btn btn-secondary px-3 text-xs shrink-0"
                onClick={onRepeat}
                data-testid="props-repeat"
              >
                {L("⟳ Repeat", "⟳ আবার")}
              </button>
            )}
          </div>
        )}
        <div className="p-3 border-t border-border flex gap-2">
          {container && (
            <button
              onClick={() => onPerform({ kind: "empty", itemId: item.instanceId })}
              className="btn btn-secondary flex-1 px-2 whitespace-nowrap"
              data-testid="clear-contents"
            >
              {L("Empty container", "পাত্র খালি করুন")}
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
    </div>
  );
}
