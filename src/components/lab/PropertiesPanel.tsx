"use client";

/**
 * Right panel: selected-object properties. Container details, contents
 * list, add-substance form, transfer between containers, temperature
 * control, and per-item actions.
 */
import { useState } from "react";
import type { CompoundRecord, LabItem, SimulationResult } from "@/domain/types";
import { EQUIPMENT_BY_ID, isContainer } from "@/data/equipment";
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
  onClearContents,
  onRemove,
}: PropertiesPanelProps) {
  const [chemId, setChemId] = useState<string>("");
  const [mode, setMode] = useState<Mode>("solid");
  const [solidValue, setSolidValue] = useState("1");
  const [solidUnit, setSolidUnit] = useState<"mol" | "mmol" | "g">("g");
  const [conc, setConc] = useState("0.1");
  const [vol, setVol] = useState("10");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [transferTo, setTransferTo] = useState("");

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
        <h2 className="label mb-2">Properties</h2>
        <p className="text-sm text-text-faint">
          Select an item on the bench to inspect and manipulate it.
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

  const submitAdd = () => {
    setError(null);
    setInfo(null);
    if (!chem) {
      setError("Choose a chemical first.");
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
    if (!res.ok) setError(res.error ?? "Could not add.");
    else setInfo(`Added ${chem.name} (${mode}).`);
  };

  const submitTransfer = () => {
    setError(null);
    setInfo(null);
    if (!transferTo) {
      setError("Choose a receiving container.");
      return;
    }
    const res = onTransfer(transferTo);
    if (!res.ok) setError(res.error ?? "Transfer failed.");
    else setInfo(`Poured ${res.movedMl} mL.`);
  };

  return (
    <div className="flex flex-col h-full min-h-0 bg-surface border border-border rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-border bg-bg/50">
        <h2 className="label mb-1">Properties</h2>
        <p className="text-sm font-medium text-text truncate" data-testid="props-title">
          {item.label ?? eq?.name}
        </p>
        <p className="text-[11px] text-text-faint">{eq?.description}</p>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col gap-4">
        {/* numeric state */}
        <dl className="grid grid-cols-2 gap-2 text-xs" data-testid="props-state">
          <div className="rounded-lg bg-bg/60 border border-border p-2">
            <dt className="text-text-faint">Volume</dt>
            <dd className="font-mono text-text">
              {cap > 0 ? `${Math.round(volNow * 10) / 10} / ${cap} mL` : "—"}
            </dd>
          </div>
          <div className="rounded-lg bg-bg/60 border border-border p-2">
            <dt className="text-text-faint">Mass</dt>
            <dd className="font-mono text-text">{mass} g</dd>
          </div>
          <div className="rounded-lg bg-bg/60 border border-border p-2">
            <dt className="text-text-faint">Temperature</dt>
            <dd className="font-mono text-amber-300" data-testid="props-temp">
              {item.temperatureC} °C
            </dd>
          </div>
          <div className="rounded-lg bg-bg/60 border border-border p-2">
            <dt className="text-text-faint">pH (engine)</dt>
            <dd className="font-mono text-sky-300" data-testid="props-ph">
              {analysis?.ph ? analysis.ph.value.toFixed(2) : "—"}
            </dd>
          </div>
        </dl>

        {eq?.instructions && (
          <p className="text-[11px] text-text-faint bg-bg/60 border border-border rounded-lg p-2">
            {eq.instructions}
          </p>
        )}

        {/* contents */}
        {container && (
          <section aria-labelledby="contents-h">
            <h3 id="contents-h" className="label mb-1.5">
              Contents
            </h3>
            {item.contents.length === 0 ? (
              <p className="text-xs text-text-faint">Empty.</p>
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
                        <span className="text-text-muted">{rec?.name}</span>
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
              Add substance
            </h3>
            <div className="flex flex-col gap-2">
              <label className="label" htmlFor="add-chem">
                Chemical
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
                <option value="">— choose —</option>
                {COMPOUNDS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.formula})
                  </option>
                ))}
              </select>

              <label className="label" htmlFor="add-mode">
                Mode
              </label>
              <select
                id="add-mode"
                className="input"
                value={mode}
                onChange={(e) => setMode(e.target.value as Mode)}
                data-testid="add-mode"
              >
                <option value="solid">Solid (weigh)</option>
                <option value="solution">Solution (M × mL)</option>
                <option value="liquid">Liquid (mL)</option>
              </select>

              {mode === "solid" && (
                <div className="flex gap-2">
                  <label className="sr-only" htmlFor="solid-value">
                    Amount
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
                    Concentration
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
                    Volume mL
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
                    Volume (mL)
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
                Add to container
              </button>
            </div>
          </section>
        )}

        {/* transfer */}
        {container && otherContainers.length > 0 && (
          <section aria-labelledby="transfer-h" className="rounded-lg border border-border bg-bg/40 p-3">
            <h3 id="transfer-h" className="label mb-2">
              Transfer / pour
            </h3>
            <div className="flex gap-2">
              <label className="sr-only" htmlFor="transfer-to">
                Receiving container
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
                    {c.label ?? EQUIPMENT_BY_ID[c.equipmentId]?.name}
                  </option>
                ))}
              </select>
              <button onClick={submitTransfer} className="btn" data-testid="transfer-btn">
                Pour ▸
              </button>
            </div>
          </section>
        )}

        {/* temperature */}
        {container && (
          <section aria-labelledby="temp-h" className="rounded-lg border border-border bg-bg/40 p-3">
            <h3 id="temp-h" className="label mb-2">
              Temperature
            </h3>
            <div className="flex items-center gap-2">
              <button
                onClick={() => onAdjustTemperature(-10)}
                className="btn flex-1"
                aria-label="Cool by 10 degrees"
                data-testid="cool-btn"
              >
                ❄ −10 °C
              </button>
              <button
                onClick={() => onAdjustTemperature(10)}
                className="btn flex-1"
                aria-label="Heat by 10 degrees"
                data-testid="heat-btn"
              >
                🔥 +10 °C
              </button>
            </div>
            <div className="flex gap-2 mt-2">
              <label className="sr-only" htmlFor="temp-input">
                Set temperature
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
        <button onClick={onClearContents} className="btn flex-1" data-testid="clear-contents">
          Clear contents
        </button>
        <button
          onClick={onRemove}
          className="btn flex-1 text-rose-300 hover:bg-rose-500/10"
          data-testid="remove-item"
        >
          Remove
        </button>
      </div>
    </div>
  );
}
