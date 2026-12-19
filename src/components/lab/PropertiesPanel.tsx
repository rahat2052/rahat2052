"use client";

/**
 * Right panel: selected-object properties. Container details, contents
 * list, add-substance form, transfer between containers, temperature
 * control, and per-item actions.
 */
import { useState } from "react";
import type { CompoundRecord, LabItem, SimulationResult } from "@/domain/types";
import { useI18n, useL } from "@/i18n/I18nProvider";
import { EQUIPMENT_BY_ID, EQUIPMENT_BN, isContainer } from "@/data/equipment";
import { COMPOUNDS, COMPOUND_BY_ID } from "@/data/compounds";
import { capacityOf, liquidVolumeMl, massG } from "@/state/workspace-store";

export interface PropertiesPanelProps {
  item: LabItem | null;
  analysis: SimulationResult | null;
  /** Other container items for transfer targets. */
  otherContainers: LabItem[];
  /** Chemical pre-picked from the palette (opens the add form). */
  pendingChemical: CompoundRecord | null;
  onAddSubstance: (
    payload: {
      compoundId: string;
      mode: "solid" | "solution" | "liquid";
      solidValue?: number;
      solidUnit?: "mol" | "mmol" | "g";
      concentrationM?: number;
      volumeMl?: number;
    },
  ) => { ok: boolean; error?: string };
  onTransfer: (toId: string) => { ok: boolean; error?: string; movedMl?: number };
  onSetTemperature: (c: number) => void;
  onAdjustTemperature: (d: number) => void;
  /** Bench-tool action: heat a specific container (burner → target). */
  onAdjustTemperatureFor: (instanceId: string, deltaC: number) => void;
  onClearContents: () => void;
  onRemove: () => void;
}

type Mode = "solid" | "solution" | "liquid";

export function PropertiesPanel({
  item,
  analysis,
  otherContainers,
  pendingChemical,
  onAddSubstance,
  onTransfer,
  onSetTemperature,
  onAdjustTemperature,
  onAdjustTemperatureFor,
  onClearContents,
  onRemove,
}: PropertiesPanelProps) {
  const L = useL();
  const { locale } = useI18n();
  const [chemId, setChemId] = useState<string>("");
  const [mode, setMode] = useState<Mode>("solid");
  const [solidValue, setSolidValue] = useState("1");
  const [solidUnit, setSolidUnit] = useState<"mol" | "mmol" | "g">("g");
  const [conc, setConc] = useState("0.1");
  const [vol, setVol] = useState("10");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [transferTo, setTransferTo] = useState("");
  const [toolTarget, setToolTarget] = useState("");

  // Palette pre-pick → adopt the chemical during render (no effect).
  const [seenPending, setSeenPending] = useState<string | null>(null);
  if (pendingChemical && pendingChemical.id !== seenPending) {
    setSeenPending(pendingChemical.id);
    setChemId(pendingChemical.id);
    setMode(
      pendingChemical.phase === "solid" && !pendingChemical.indicator
        ? "solid"
        : pendingChemical.id === "h2o" || pendingChemical.phase === "liquid"
          ? "liquid"
          : "solution",
    );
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
  const dispName = (it: LabItem) => {
    const rec = EQUIPMENT_BY_ID[it.equipmentId];
    // Custom/seed labels ("Beaker A") stay as-is; auto labels localise.
    if (it.label && it.label !== rec?.name) return it.label;
    return locale === "bn" && rec?.nameBn ? rec.nameBn : rec?.name ?? it.equipmentId;
  };
  const chemName = (r: CompoundRecord) => (locale === "bn" && r.nameBn ? r.nameBn : r.name);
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
    const res = onAddSubstance({
      compoundId: chem.id,
      mode,
      solidValue: Number(solidValue),
      solidUnit,
      concentrationM: Number(conc),
      volumeMl: Number(vol),
    });
    if (!res.ok) setError(res.error ?? L("Could not add.", "যোগ করা যায়নি।"));
    else setInfo(L(`Added ${chem.name} (${mode}).`, `${chemName(chem)} যোগ হয়েছে।`));
  };

  const submitTransfer = () => {
    setError(null);
    setInfo(null);
    if (!transferTo) {
      setError(L("Choose a receiving container.", "গ্রহণকারী পাত্র বেছে নিন।"));
      return;
    }
    const res = onTransfer(transferTo);
    if (!res.ok) setError(res.error ?? L("Transfer failed.", "স্থানান্তর ব্যর্থ।"));
    else setInfo(L(`Poured ${res.movedMl} mL.`, `${res.movedMl} mL ঢালা হয়েছে।`));
  };

  return (
    <div className="flex flex-col h-full min-h-0 bg-surface border border-border rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-border bg-bg/50">
        <h2 className="label mb-1">{L("Properties", "বৈশিষ্ট্য")}</h2>
        <p className="text-sm font-medium text-text truncate" data-testid="props-title">
          {dispName(item)}
        </p>
        <p className="text-[11px] text-text-faint">{eqDesc}</p>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col gap-4">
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
            {item.contents.length === 0 ? (
              <p className="text-xs text-text-faint">{L("Empty.", "খালি।")}</p>
            ) : (
              <ul className="flex flex-col gap-1" data-testid="props-contents">
                {item.contents.map((c) => {
                  const rec = COMPOUND_BY_ID[c.compoundId];
                  return (
                    <li
                      key={`${c.compoundId}-${c.phase}`}
                      className="flex items-center justify-between gap-2 rounded-md bg-bg/60 border border-border px-2 py-1.5 text-xs"
                    >
                      <span className="truncate">
                        <span className="font-mono text-sky-300">{rec?.formula ?? c.compoundId}</span>{" "}
                        <span className="text-text-muted">
                          {rec && locale === "bn" && rec.nameBn ? rec.nameBn : rec?.name}
                        </span>
                      </span>
                      <span className="font-mono text-text-faint shrink-0">
                        {c.amount.unit === "g"
                          ? `${c.amount.value} g`
                          : `${c.amount.value} mol`}
                        {(c.volumeMl ?? 0) > 0 ? ` · ${Math.round(c.volumeMl! * 10) / 10} mL` : ""}
                      </span>
                    </li>
                  );
                })}
              </ul>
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
                  setSeenPending(null);
                  const r = COMPOUND_BY_ID[e.target.value];
                  if (r) setMode(r.phase === "solid" && !r.indicator ? "solid" : r.id === "h2o" || r.phase === "liquid" ? "liquid" : "solution");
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
                <option value="solid">{L("Solid (weigh)", "ঘন (ওজন)")}</option>
                <option value="solution">{L("Solution (M × mL)", "দ্রবণ (M × mL)")}</option>
                <option value="liquid">{L("Liquid (mL)", "তরল (mL)")}</option>
              </select>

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
                    onChange={(e) => setSolidUnit(e.target.value as "mol" | "mmol" | "g")}
                  >
                    <option value="g">g</option>
                    <option value="mol">mol</option>
                    <option value="mmol">mmol</option>
                  </select>
                </div>
              )}
              {mode === "solution" && (
                <div className="flex gap-2">
                  <label className="sr-only" htmlFor="conc">
                    {L("Concentration", "ঘনমাত্রা")}
                  </label>
                  <input
                    id="conc"
                    className="input flex-1"
                    type="number"
                    min="0"
                    step="any"
                    placeholder="M"
                    value={conc}
                    onChange={(e) => setConc(e.target.value)}
                    data-testid="conc-value"
                  />
                  <label className="sr-only" htmlFor="sol-vol">
                    {L("Volume mL", "আয়তন mL")}
                  </label>
                  <input
                    id="sol-vol"
                    className="input flex-1"
                    type="number"
                    min="0"
                    step="any"
                    placeholder="mL"
                    value={vol}
                    onChange={(e) => setVol(e.target.value)}
                    data-testid="volume-value"
                  />
                </div>
              )}
              {mode === "liquid" && (
                <div>
                  <label className="label" htmlFor="liq-vol">
                    {L("Volume (mL)", "আয়তন (mL)")}
                  </label>
                  <input
                    id="liq-vol"
                    className="input"
                    type="number"
                    min="0"
                    step="any"
                    value={vol}
                    onChange={(e) => setVol(e.target.value)}
                    data-testid="volume-value"
                  />
                </div>
              )}

              <button onClick={submitAdd} className="btn btn-primary" data-testid="add-substance">
                {L("Add to container", "পাত্রে যোগ করুন")}
              </button>
            </div>
          </section>
        )}

        {/* transfer */}
        {container && otherContainers.length > 0 && (
          <section aria-labelledby="transfer-h" className="rounded-lg border border-border bg-bg/40 p-3">
            <h3 id="transfer-h" className="label mb-2">
              {L("Transfer / pour", "স্থানান্তর / ঢালুন")}
            </h3>
            <div className="flex gap-2">
              <label className="sr-only" htmlFor="transfer-to">
                {L("Receiving container", "গ্রহণকারী পাত্র")}
              </label>
              <select
                id="transfer-to"
                className="input flex-1"
                value={transferTo}
                onChange={(e) => setTransferTo(e.target.value)}
                data-testid="transfer-target"
              >
                <option value="">— choose —</option>
                {otherContainers.map((c) => (
                  <option key={c.instanceId} value={c.instanceId}>
                    {dispName(c)}
                  </option>
                ))}
              </select>
              <button onClick={submitTransfer} className="btn" data-testid="transfer-btn">
                {L("Pour ▸", "ঢালুন ▸")}
              </button>
            </div>
          </section>
        )}

        {/* temperature */}
        {container && (
          <section aria-labelledby="temp-h" className="rounded-lg border border-border bg-bg/40 p-3">
            <h3 id="temp-h" className="label mb-2">
              {L("Temperature", "তাপমাত্রা")}
            </h3>
            <div className="flex items-center gap-2">
              <button
                onClick={() => onAdjustTemperature(-10)}
                className="btn flex-1"
                aria-label={L("Cool by 10 degrees", "১০ ডিগ্রি ঠান্ডা")}
                data-testid="cool-btn"
              >
                ❄ −10 °C
              </button>
              <button
                onClick={() => onAdjustTemperature(10)}
                className="btn flex-1"
                aria-label={L("Heat by 10 degrees", "১০ ডিগ্রি উত্তপ্ত")}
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
                onChange={(e) => onSetTemperature(Number(e.target.value))}
                data-testid="temp-input"
              />
              <span className="text-xs text-text-faint self-center">°C</span>
            </div>
          </section>
        )}

        {/* bench tools — measure / weigh / heat / stir a target container */}
        {!container && item.equipmentId === "funnel" && (
          <p className="text-[11px] text-text-faint bg-bg/60 border border-border rounded-lg p-2">
            {L(
              "Select the source container and use Transfer / pour — the funnel guides liquid into narrow necks.",
              "উৎস পাত্র নির্বাচন করে ‘স্থানান্তর / ঢালুন’ ব্যবহার করুন — ফানেল তরলকে সংকীর্ণ মুখ দিয়ে নামিয়ে দেয়।",
            )}
          </p>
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
                            "Vessel tared; aqueous volumes counted at ≈1 g/mL.",
                            "পাত্র টেয়ার করা; জলীয় আয়তন ≈1 g/mL হিসেব করা হয়।",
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
                        <p className="text-[10px] text-text-faint">
                          {L(
                            "Heats the target; engine results recompute at the new temperature.",
                            "লক্ষ্য পাত্র উত্তপ্ত হয়; নতুন তাপমাত্রায় ইঞ্জিনের ফল আবার গণনা হয়।",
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
