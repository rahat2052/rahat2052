"use client";

/**
 * Operations on the selected container: pour and combine, stir and measure,
 * heat and cool. The panel only collects the inputs. Whether an operation is
 * possible, and what it does, is decided by the bench model.
 */
import { useRef, useState } from "react";
import type { LabItem, LabOperation } from "@/domain/types";
import { useI18n, useL } from "@/i18n/I18nProvider";
import { formatC } from "@/engines/bench/format";
import { supports, temperatureRange } from "@/engines/bench/limits";
import { itemName } from "@/engines/bench/names";
import type { ActionResult } from "@/state/workspace-store";

export interface ContainerOperationsProps {
  item: LabItem;
  /** Possible receiving containers. */
  otherContainers: LabItem[];
  /** Performs the operation and shows its result on `showOn` (default: this container). */
  onPerform: (op: LabOperation, showOn?: string) => ActionResult;
  onSelect: (instanceId: string) => void;
}

const SECTION = "rounded-lg border border-border bg-bg/40 p-3";
const HINT = "mt-2 text-[11px] text-text-faint";

/** A number field's value; NaN when the browser could not read what was typed. */
function fieldNumber(input: HTMLInputElement | null, text: string): number {
  return input?.validity.badInput ? Number.NaN : Number(text);
}

export function ContainerOperations({
  item,
  otherContainers,
  onPerform,
  onSelect,
}: ContainerOperationsProps) {
  const L = useL();
  const { locale } = useI18n();
  const [chosenTarget, setChosenTarget] = useState("");
  const [volume, setVolume] = useState("");
  const [celsius, setCelsius] = useState("");
  const volumeRef = useRef<HTMLInputElement>(null);
  const celsiusRef = useRef<HTMLInputElement>(null);

  // With two containers on the bench there is only one place to pour.
  const target =
    otherContainers.find((c) => c.instanceId === chosenTarget) ??
    (otherContainers.length === 1 ? otherContainers[0] : undefined);
  const toId = target?.instanceId ?? "";
  const { minC, maxC } = temperatureRange(item.contents);
  const id = item.instanceId;

  const pour = () => {
    const amount = fieldNumber(volumeRef.current, volume);
    const all = volume.trim() === "" && !Number.isNaN(amount);
    onPerform({ kind: "transfer", fromId: id, toId, ...(all ? {} : { volumeMl: amount }) });
  };

  const combine = () => {
    // The result is in the receiving container, so show that one.
    const res = onPerform({ kind: "combine", fromId: id, toId }, toId || id);
    if (res.ok) onSelect(toId);
  };

  const applyTemperature = () => {
    const value = celsius.trim() === "" ? Number.NaN : fieldNumber(celsiusRef.current, celsius);
    const res = onPerform({ kind: "set-temperature", itemId: id, celsius: value });
    if (res.ok) setCelsius("");
  };

  return (
    <>
      <section aria-labelledby="transfer-h" className={SECTION}>
        <h3 id="transfer-h" className="label mb-2">
          {L("Pour and combine", "ঢালা ও একত্র করা")}
        </h3>
        {otherContainers.length === 0 ? (
          <p className="text-xs text-text-faint">
            {L(
              "Place a second container on the bench to pour into it.",
              "ঢালার জন্য বেঞ্চে আরেকটি পাত্র রাখুন।",
            )}
          </p>
        ) : (
          <>
            <label className="label" htmlFor="transfer-to">
              {L("Receiving container", "গ্রহণকারী পাত্র")}
            </label>
            <select
              id="transfer-to"
              className="input"
              value={toId}
              onChange={(e) => setChosenTarget(e.target.value)}
              data-testid="transfer-target"
            >
              <option value="">{L("— choose —", "— বেছে নিন —")}</option>
              {otherContainers.map((c) => (
                <option key={c.instanceId} value={c.instanceId}>
                  {itemName(c, locale)}
                </option>
              ))}
            </select>
            <form
              className="mt-2"
              onSubmit={(e) => {
                e.preventDefault();
                pour();
              }}
            >
              <label className="label" htmlFor="transfer-volume">
                {L("Volume to pour (mL)", "ঢালার আয়তন (mL)")}
              </label>
              <div className="flex gap-2">
                <input
                  ref={volumeRef}
                  id="transfer-volume"
                  className="input flex-1 min-w-0"
                  type="number"
                  step="any"
                  inputMode="decimal"
                  placeholder={L("all that fits", "যতটা ধরে")}
                  value={volume}
                  onChange={(e) => setVolume(e.target.value)}
                  data-testid="transfer-volume"
                />
                <button type="submit" className="btn btn-secondary shrink-0" data-testid="transfer-btn">
                  {L("Pour ▸", "ঢালুন ▸")}
                </button>
              </div>
            </form>
            <button onClick={combine} className="btn btn-secondary w-full mt-2" data-testid="combine-btn">
              {L("Combine everything ▸", "সবকিছু একত্র করুন ▸")}
            </button>
            <p className={HINT}>
              {L(
                "Pouring moves liquid and leaves solids behind. Combining tips in everything.",
                "ঢাললে তরল যায়, কঠিন পদার্থ থেকে যায়। একত্র করলে সবকিছু যায়।",
              )}
            </p>
          </>
        )}
      </section>

      <section aria-labelledby="mix-h" className={SECTION}>
        <h3 id="mix-h" className="label mb-2">
          {L("Mix and measure", "মেশানো ও মাপা")}
        </h3>
        <div className="flex gap-2">
          <button
            onClick={() => onPerform({ kind: "stir", itemId: id })}
            className="btn btn-secondary flex-1 px-2 whitespace-nowrap"
            data-testid="stir-here-btn"
          >
            {L("Stir", "নাড়ুন")}
          </button>
          <button
            onClick={() => onPerform({ kind: "measure", itemId: id })}
            className="btn btn-secondary flex-1 px-2 whitespace-nowrap"
            data-testid="measure-btn"
          >
            {L("Read volume", "আয়তন মাপুন")}
          </button>
        </div>
        <p className={HINT}>
          {L(
            "Stirring evens out the mixture and dissolves solids. The volume is read off this vessel's own scale.",
            "নাড়লে মিশ্রণ সমান হয় ও কঠিন পদার্থ দ্রবীভূত হয়। আয়তন পড়া হয় এই পাত্রের নিজের দাগ থেকে।",
          )}
        </p>
      </section>

      <section aria-labelledby="temp-h" className={SECTION}>
        <h3 id="temp-h" className="label mb-2">
          {L("Temperature", "তাপমাত্রা")}
        </h3>
        {supports(item, "heat") ? (
          <>
            <div className="flex items-center gap-2">
              <button
                onClick={() => onPerform({ kind: "heat", itemId: id, deltaC: -10 })}
                className="btn btn-secondary flex-1"
                aria-label={L("Cool by 10 degrees", "১০ ডিগ্রি ঠান্ডা")}
                data-testid="cool-btn"
              >
                ❄ −10 °C
              </button>
              <button
                onClick={() => onPerform({ kind: "heat", itemId: id, deltaC: 10 })}
                className="btn btn-secondary flex-1"
                aria-label={L("Heat by 10 degrees", "১০ ডিগ্রি উত্তপ্ত")}
                data-testid="heat-btn"
              >
                🔥 +10 °C
              </button>
            </div>
            <form
              className="mt-2"
              onSubmit={(e) => {
                e.preventDefault();
                applyTemperature();
              }}
            >
              <label className="label" htmlFor="temp-input">
                {L("Set temperature (°C)", "তাপমাত্রা নির্ধারণ (°C)")}
              </label>
              <div className="flex gap-2">
                <input
                  ref={celsiusRef}
                  id="temp-input"
                  className="input flex-1 min-w-0"
                  type="number"
                  step="any"
                  inputMode="decimal"
                  placeholder={formatC(item.temperatureC)}
                  value={celsius}
                  onChange={(e) => setCelsius(e.target.value)}
                  data-testid="temp-input"
                />
                <button type="submit" className="btn btn-secondary shrink-0" data-testid="temp-apply">
                  {L("Set", "নির্ধারণ")}
                </button>
              </div>
            </form>
            <p className={HINT} data-testid="temp-range">
              {L(
                `Supported here: ${formatC(minC)} to ${formatC(maxC)} °C. Pressure is fixed at 1 atm.`,
                `এখানে সম্ভব: ${formatC(minC)} থেকে ${formatC(maxC)} °C। চাপ ১ atm-এ স্থির।`,
              )}
            </p>
          </>
        ) : (
          <p className="text-xs text-text-faint" data-testid="temp-unsupported">
            {L(
              "Measuring glassware is not heated or cooled. Pour the liquid into a beaker or flask first.",
              "মাপার কাচপাত্র গরম বা ঠান্ডা করা হয় না। আগে তরলটি বিকার বা ফ্লাস্কে ঢালুন।",
            )}
          </p>
        )}
      </section>
    </>
  );
}
