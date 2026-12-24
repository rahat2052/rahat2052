"use client";

/**
 * Operations on the selected container: pour and combine, stir and measure,
 * heat and cool. The controls only collect the inputs. Whether an operation is
 * possible, and what it does, is decided by the bench model.
 */
import { useRef, useState } from "react";
import type { LabItem, LabOperation } from "@/domain/types";
import { useI18n, useL } from "@/i18n/I18nProvider";
import { TRACE_ML, liquidVolumeMl } from "@/engines/bench/contents";
import { formatC } from "@/engines/bench/format";
import { supports, temperatureRange } from "@/engines/bench/limits";
import { itemName } from "@/engines/bench/names";
import type { ActionResult } from "@/state/workspace-store";

interface ContainerOperationsProps {
  item: LabItem;
  /** Performs the operation and shows its result. */
  onPerform: (op: LabOperation) => ActionResult;
}

interface PourControlsProps extends ContainerOperationsProps {
  /** Possible receiving containers. */
  otherContainers: LabItem[];
  /** Pick the receiving container on the bench instead. No volume = all that fits. */
  onBeginPour: (volumeMl?: number) => void;
}

const SECTION = "rounded-lg border border-border bg-bg/40 p-3";
const HINT = "mt-2 text-[11px] text-text-faint";

/** A number field's value; NaN when the browser could not read what was typed. */
function fieldNumber(input: HTMLInputElement | null, text: string): number {
  return input?.validity.badInput ? Number.NaN : Number(text);
}

/** Bring reactants together: pour from this container, or tip it out completely. */
export function PourControls({ item, otherContainers, onPerform, onBeginPour }: PourControlsProps) {
  const L = useL();
  const { locale } = useI18n();
  const [chosenTarget, setChosenTarget] = useState("");
  const [volume, setVolume] = useState("");
  const volumeRef = useRef<HTMLInputElement>(null);

  // With two containers on the bench there is only one place to pour.
  const target =
    otherContainers.find((c) => c.instanceId === chosenTarget) ??
    (otherContainers.length === 1 ? otherContainers[0] : undefined);
  const toId = target?.instanceId ?? "";
  const fromId = item.instanceId;
  const hasLiquid = liquidVolumeMl(item) > TRACE_ML;

  /** The volume asked for; undefined when the field is empty: everything that fits. */
  const askedMl = (): number | undefined => {
    const amount = fieldNumber(volumeRef.current, volume);
    return volume.trim() === "" && !Number.isNaN(amount) ? undefined : amount;
  };

  return (
    <section
      aria-labelledby="transfer-h"
      className="rounded-lg border border-accent/30 bg-accent/5 p-3"
      data-testid="mixing-controls"
    >
      <h3 id="transfer-h" className="label mb-1 text-accent">
        {L("Mix reactants", "বিকারক মেশান")}
      </h3>
      {otherContainers.length === 0 ? (
        <p className="text-xs text-text-faint">
          {L(
            "Add a second beaker from Equipment to mix solutions between vessels.",
            "দুই পাত্রে দ্রবণ মেশাতে যন্ত্রপাতি থেকে আরেকটি বিকার যোগ করুন।",
          )}
        </p>
      ) : (
        <>
          <p className="mb-2 text-[11px] text-text-muted">
            {L(
              "Choose a destination and pour this vessel into it. The destination becomes active and its analysis updates automatically.",
              "গন্তব্য বেছে নিয়ে এই পাত্রের দ্রবণ সেখানে ঢালুন। গন্তব্য পাত্রটি সক্রিয় হবে এবং বিশ্লেষণ নিজে থেকেই আপডেট হবে।",
            )}
          </p>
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
              const volumeMl = askedMl();
              onPerform({ kind: "transfer", fromId, toId, ...(volumeMl === undefined ? {} : { volumeMl }) });
            }}
          >
            <label className="label" htmlFor="transfer-volume">
              {L("Volume to pour (mL)", "ঢালার আয়তন (mL)")}
            </label>
            <input
              ref={volumeRef}
              id="transfer-volume"
              className="input"
              type="number"
              step="any"
              inputMode="decimal"
              placeholder={L("all that fits", "যতটা ধরে")}
              value={volume}
              onChange={(e) => setVolume(e.target.value)}
              onWheel={(e) => e.currentTarget.blur()}
              data-testid="transfer-volume"
            />
            <button type="submit" className="btn btn-primary mt-2 w-full" data-testid="transfer-btn">
              {L("Pour & analyze ▸", "ঢেলে বিশ্লেষণ করুন ▸")}
            </button>
          </form>
          <button
            onClick={() => onBeginPour(askedMl())}
            disabled={!hasLiquid}
            className="btn btn-secondary mt-2 w-full"
            data-testid="begin-bench-pour"
          >
            {L("Choose destination on bench", "বেঞ্চে গন্তব্য বেছে নিন")}
          </button>
          <button
            onClick={() => onPerform({ kind: "combine", fromId, toId })}
            className="btn btn-secondary mt-2 w-full"
            data-testid="combine-btn"
          >
            {L("Combine everything ▸", "সবকিছু একত্র করুন ▸")}
          </button>
          <p className={HINT}>
            {hasLiquid
              ? L(
                  "Pouring moves liquid and leaves solids behind. Combining tips in everything.",
                  "ঢাললে তরল যায়, কঠিন পদার্থ থেকে যায়। একত্র করলে সবকিছু যায়।",
                )
              : L(
                  "Add a liquid solution to this vessel before pouring.",
                  "ঢালার আগে এই পাত্রে তরল দ্রবণ যোগ করুন।",
                )}
          </p>
        </>
      )}
    </section>
  );
}

/** Stir, read the volume, and change the temperature of this container. */
export function ContainerOperations({ item, onPerform }: ContainerOperationsProps) {
  const L = useL();
  const [celsius, setCelsius] = useState("");
  const celsiusRef = useRef<HTMLInputElement>(null);
  const { minC, maxC } = temperatureRange(item.contents);
  const id = item.instanceId;

  const applyTemperature = () => {
    const value = celsius.trim() === "" ? Number.NaN : fieldNumber(celsiusRef.current, celsius);
    const res = onPerform({ kind: "set-temperature", itemId: id, celsius: value });
    if (res.ok) setCelsius("");
  };

  return (
    <>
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
                aria-label={L("Cool by 10 degrees ❄ −10 °C", "১০ ডিগ্রি ঠান্ডা ❄ −10 °C")}
                data-testid="cool-btn"
              >
                ❄ −10 °C
              </button>
              <button
                onClick={() => onPerform({ kind: "heat", itemId: id, deltaC: 10 })}
                className="btn btn-secondary flex-1"
                aria-label={L("Heat by 10 degrees 🔥 +10 °C", "১০ ডিগ্রি উত্তপ্ত 🔥 +10 °C")}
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
                  onWheel={(e) => e.currentTarget.blur()}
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
