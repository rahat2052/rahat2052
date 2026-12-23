"use client";

/**
 * Right panel: selected-object properties. Container details, contents
 * list, add-substance form, transfer between containers, temperature
 * control, and per-item actions. Every action reports its outcome right
 * where it was started.
 */
import { useEffect, useRef, useState } from "react";
import type { CompoundRecord, LabItem } from "@/domain/types";
import { useI18n, useL } from "@/i18n/I18nProvider";
import { EQUIPMENT_BY_ID, EQUIPMENT_BN, isContainer } from "@/data/equipment";
import type { ExperimentOutcome } from "@/engines/chemistry/execute";
import type { ContainerView } from "@/state/container-view";
import type {
  ActionResult,
  AddSubstancePayload,
  DeliverResult,
  FilterResult,
  TransferResult,
} from "@/state/workspace-store";
import { capacityOf, liquidVolumeMl, massG } from "@/state/workspace-store";
import { AddSubstanceForm } from "./AddSubstanceForm";
import { ContentsList } from "./ContentsList";
import { subscript } from "./format";
import { itemName } from "./names";

export interface PropertiesPanelProps {
  item: LabItem | null;
  view: ContainerView | null;
  /** Other container items for transfer targets. */
  otherContainers: LabItem[];
  /** Chemical picked in the palette (fills the add form); `n` counts picks. */
  picked: { rec: CompoundRecord; n: number } | null;
  /** How many steps are currently undone (0 = the latest state). */
  undoneSteps: number;
  onAddSubstance: (payload: AddSubstancePayload) => ActionResult;
  /** Stir a container so that everything in it reacts or dissolves. */
  onMix: (instanceId: string) => ActionResult;
  /** Pour into another container: everything, or the given volume. */
  onTransfer: (toId: string, volumeMl?: number) => TransferResult;
  /** Choose the receiving container by tapping it on the bench instead. */
  onBeginPour: (volumeMl?: number) => void;
  /** Bring the results of a container into view. */
  onShowResults: (instanceId: string) => void;
  onSetTemperature: (c: number) => void;
  onAdjustTemperature: (d: number) => void;
  /** Bench-tool action: heat a specific container (burner → target). */
  onAdjustTemperatureFor: (instanceId: string, deltaC: number, continuing?: boolean) => void;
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

/** Message shown under the control it belongs to. */
interface Feedback {
  place: "add" | "mix" | "pour" | "tool";
  tone: "error" | "info";
  text: string;
  /** Container whose results the message refers to. */
  resultsOf?: string;
  /** Item it is shown with, and the undo position it belongs to. */
  itemId: string;
  undoneSteps: number;
}

/**
 * Message under the control it belongs to. The panel is often shorter than its
 * content, so a new message (`of` changes) is brought into view.
 */
function Message({ of, className = "", ...rest }: { of: unknown } & React.ComponentProps<"div">) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView?.({ block: "nearest" });
  }, [of]);
  return <div ref={ref} className={`scroll-mb-3 ${className}`} {...rest} />;
}

/** One sentence on what happened when substances met (null: nothing to say). */
function outcomeText(o: ExperimentOutcome | undefined): { en: string; bn: string } | null {
  if (!o || !o.final) return null;
  if (o.status === "reacted") {
    const gas = o.gases.map((g) => subscript(g.formula)).join(", ");
    return {
      en: `They reacted, and the contents were updated.${gas ? ` ${gas} escaped as gas.` : ""}`,
      bn: `বিক্রিয়া হয়েছে এবং পাত্রের উপাদান হালনাগাদ হয়েছে।${gas ? ` ${gas} গ্যাস হিসেবে বেরিয়ে গেছে।` : ""}`,
    };
  }
  if (o.final.input.substances.length < 2) return null;
  if (o.status === "not-modeled") {
    return {
      en: "This combination is not modeled, so no outcome is shown. The results explain why.",
      bn: "এই সমন্বয় মডেল করা হয়নি, তাই কোনো ফলাফল দেখানো হয় না। কারণ ফলাফলে লেখা আছে।",
    };
  }
  if (o.dissolved.length > 0) {
    return {
      en: "The solid dissolves; there is no reaction.",
      bn: "কঠিন পদার্থটি দ্রবীভূত হয়; কোনো বিক্রিয়া হয় না।",
    };
  }
  return {
    en: "They mix without a reaction this lab knows of.",
    bn: "এরা শুধু মিশে যায়; এই ল্যাবের জানা কোনো বিক্রিয়া হয় না।",
  };
}

export function PropertiesPanel({
  item,
  view,
  otherContainers,
  picked,
  undoneSteps,
  onAddSubstance,
  onMix,
  onTransfer,
  onBeginPour,
  onShowResults,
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
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [transferTo, setTransferTo] = useState("");
  const [pourMl, setPourMl] = useState("");
  const [tempDraft, setTempDraft] = useState<{ id: string; value: string } | null>(null);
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
  /** A remembered target that still exists, or the only one there is. */
  const targetOf = (id: string) =>
    otherContainers.some((c) => c.instanceId === id)
      ? id
      : otherContainers.length === 1
        ? otherContainers[0].instanceId
        : "";
  const heatTargetId = item?.equipmentId === "burner" ? targetOf(toolTarget) : "";
  useEffect(() => {
    if (!heating || !heatTargetId) return;
    let ticks = 0;
    const id = window.setInterval(() => heatRef.current(heatTargetId, 1, ticks++ > 0), 400);
    return () => window.clearInterval(id);
  }, [heating, heatTargetId]);

  const sheetButtons = (onShowGuide || onClose) && (
    <div className="flex shrink-0 items-center gap-2 lg:hidden">
      {onShowGuide && (
        <button
          type="button"
          className="btn btn-secondary !min-h-8 !px-2.5 !py-1.5 text-xs"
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
          className="lab-sheet-close"
          onClick={onClose}
          aria-label={L("Close properties", "বৈশিষ্ট্য বন্ধ করুন")}
          data-testid="close-properties-sheet"
        >
          ×
        </button>
      )}
    </div>
  );

  if (!item) {
    return (
      <div className="panel p-4 h-full">
        <div className="mb-2 flex items-start justify-between gap-3">
          <h2 className="label">{L("Properties", "বৈশিষ্ট্য")}</h2>
          {sheetButtons}
        </div>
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
  const live = view?.unmixed ? view.result : view?.live;
  const toolTargetItem = container
    ? null
    : (otherContainers.find((c) => c.instanceId === targetOf(toolTarget)) ?? null);
  const dispName = (it: LabItem) => itemName(it, locale);
  // A pour always has a destination: the chosen container, else the first one.
  const pourTarget = targetOf(transferTo) || (otherContainers[0]?.instanceId ?? "");
  const deliverTarget = targetOf(titrationTarget);
  const eqDesc =
    locale === "bn" ? EQUIPMENT_BN[item.equipmentId]?.description ?? eq?.description : eq?.description;
  const eqInstr =
    locale === "bn" ? EQUIPMENT_BN[item.equipmentId]?.instructions ?? eq?.instructions : eq?.instructions;

  const errorOf = (res: ActionResult) => L(res.error ?? "", res.errorBn ?? res.error ?? "");
  const showError = (place: Feedback["place"], text: string) =>
    setFeedback({ place, tone: "error", text, itemId: item.instanceId, undoneSteps });
  const report = (
    place: Feedback["place"],
    res: ActionResult,
    done: { en: string; bn: string },
    resultsOf: string,
    itemId = item.instanceId,
  ) => {
    if (!res.ok) {
      showError(place, errorOf(res));
      return;
    }
    const outcome = outcomeText(res.reaction);
    setFeedback({
      place,
      tone: "info",
      text: outcome ? L(`${done.en} ${outcome.en}`, `${done.bn} ${outcome.bn}`) : L(done.en, done.bn),
      resultsOf,
      itemId,
      undoneSteps: 0, // the action is the latest step; undoing it hides the message
    });
  };

  /** Volume to pour: empty means everything. */
  const pourVolume = pourMl.trim() === "" ? undefined : Number(pourMl);
  const submitTransfer = () => {
    const res = onTransfer(pourTarget, pourVolume);
    const to = otherContainers.find((c) => c.instanceId === pourTarget)!;
    const what = res.movedMl ? `${res.movedMl} mL` : L("the solid", "কঠিন পদার্থ");
    report(
      "pour",
      res,
      { en: `Poured ${what} into ${dispName(to)}.`, bn: `${dispName(to)}-এ ${what} ঢালা হয়েছে।` },
      pourTarget,
      pourTarget, // the receiving container is selected after a pour
    );
    if (res.ok) setPourMl("");
  };

  /** Take over a typed temperature once, when it is confirmed or left. */
  const applyTemperature = () => {
    if (tempDraft?.id === item.instanceId && tempDraft.value.trim() !== "") {
      onSetTemperature(Number(tempDraft.value));
    }
    setTempDraft(null);
  };

  const note = (place: Feedback["place"]) =>
    feedback?.place === place &&
    feedback.itemId === item.instanceId &&
    feedback.undoneSteps === undoneSteps && (
      <Message
        of={feedback}
        role={feedback.tone === "error" ? "alert" : "status"}
        className={`mt-2 rounded-md px-2 py-1.5 text-xs ${
          feedback.tone === "error"
            ? "bg-rose-500/10 text-rose-300"
            : "bg-emerald-500/10 text-emerald-300"
        }`}
        data-testid={feedback.tone === "error" ? "props-error" : "props-info"}
      >
        <p>{feedback.text}</p>
        {feedback.resultsOf && (
          <button
            type="button"
            className="mt-1 font-semibold underline underline-offset-2"
            onClick={() => onShowResults(feedback.resultsOf!)}
            data-testid="show-results"
          >
            {L("Show results", "ফলাফল দেখুন")}
          </button>
        )}
      </Message>
    );

  return (
    <div className="lab-side-panel flex flex-1 flex-col min-h-0 overflow-hidden">
      <div className="px-4 py-3 border-b border-border bg-bg/50">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="label mb-1">{L("Properties", "বৈশিষ্ট্য")}</h2>
            <p className="text-sm font-medium text-text truncate" data-testid="props-title">
              {dispName(item)}
            </p>
          </div>
          {sheetButtons}
        </div>
        <p className="text-[11px] text-text-faint">{eqDesc}</p>
      </div>

      <div className="relative flex-1 min-h-0 overflow-y-auto p-4 flex flex-col gap-4" data-scroll-area>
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
                "Pour this vessel into another one. The mixture reacts there, and its analysis opens automatically.",
                "এই পাত্রের উপাদান অন্য পাত্রে ঢালুন। মিশ্রণটি সেখানে বিক্রিয়া করবে এবং তার বিশ্লেষণ নিজে থেকেই খুলবে।",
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
                <div className="grid grid-cols-[minmax(0,1fr)_5rem] gap-2">
                  <div>
                    <label className="label" htmlFor="transfer-to">
                      {L("Into", "কোথায়")}
                    </label>
                    <select
                      id="transfer-to"
                      className="input w-full"
                      value={pourTarget}
                      onChange={(e) => setTransferTo(e.target.value)}
                      data-testid="transfer-target"
                    >
                      {otherContainers.map((c) => (
                        <option key={c.instanceId} value={c.instanceId}>
                          {dispName(c)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label" htmlFor="pour-ml">
                      mL
                    </label>
                    <input
                      id="pour-ml"
                      className="input w-full"
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="any"
                      placeholder={L("all", "সব")}
                      value={pourMl}
                      onChange={(e) => setPourMl(e.target.value)}
                      onFocus={(e) => e.target.select()}
                      data-testid="pour-volume"
                    />
                  </div>
                </div>
                <button
                  onClick={submitTransfer}
                  disabled={item.contents.length === 0}
                  className="btn btn-primary mt-2 w-full disabled:opacity-45"
                  data-testid="transfer-btn"
                >
                  {L("Pour & analyze ▸", "ঢেলে বিশ্লেষণ করুন ▸")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFeedback(null);
                    onBeginPour(pourVolume);
                  }}
                  disabled={item.contents.length === 0}
                  className="btn btn-secondary mt-2 w-full disabled:opacity-45"
                  data-testid="begin-bench-pour"
                >
                  {L("Choose destination on bench", "বেঞ্চে গন্তব্য বেছে নিন")}
                </button>
                {item.contents.length === 0 && (
                  <p className="mt-1 text-[10px] text-text-faint">
                    {L(
                      "Add a substance to this vessel before pouring.",
                      "ঢালার আগে এই পাত্রে একটি পদার্থ যোগ করুন।",
                    )}
                  </p>
                )}
              </>
            )}
            {note("pour")}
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
              {live?.ph ? live.ph.value.toFixed(2) : "—"}
            </dd>
          </div>
        </dl>

        {/* contents */}
        {container && (
          <section aria-labelledby="contents-h">
            <h3 id="contents-h" className="label mb-1.5">
              {L("Contents", "উপাদান")}
            </h3>
            <ContentsList item={item} />
            {item.contents.length > 1 && (
              <button
                type="button"
                className={`btn mt-2 w-full ${view?.unmixed ? "btn-primary" : "btn-secondary"}`}
                onClick={() =>
                  report(
                    "mix",
                    onMix(item.instanceId),
                    { en: `Stirred ${dispName(item)}.`, bn: `${dispName(item)} নাড়া হয়েছে।` },
                    item.instanceId,
                  )
                }
                data-testid="mix-btn"
              >
                {L("Mix contents", "উপাদান মেশান")}
              </button>
            )}
            {note("mix")}
          </section>
        )}

        {/* add substance */}
        {container && (
          <div>
            <AddSubstanceForm
              target={dispName(item)}
              picked={picked}
              onError={(text) => showError("add", text)}
              onAdd={(rec, payload) =>
                report(
                  "add",
                  onAddSubstance(payload),
                  {
                    en: `Added ${rec.name} to ${dispName(item)}.`,
                    bn: `${dispName(item)}-এ ${rec.nameBn ?? rec.name} যোগ হয়েছে।`,
                  },
                  item.instanceId,
                )
              }
            />
            {note("add")}
          </div>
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
              value={deliverTarget}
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
            {deliverTarget && (
              <div className="flex gap-2 mt-2">
                <button
                  className="btn flex-1"
                  data-testid="deliver-1"
                  onClick={() => {
                    const res = onDeliver(item.instanceId, deliverTarget, 1);
                    setDeliverInfo(
                      res.ok
                        ? L(
                            `Delivered 1 mL · pH ${res.ph !== undefined ? res.ph.toFixed(2) : "—"}`,
                            `১ mL নিঃসৃত · pH ${res.ph !== undefined ? res.ph.toFixed(2) : "—"}`,
                          )
                        : errorOf(res),
                    );
                  }}
                >
                  ▸ 1 mL
                </button>
                <button
                  className="btn flex-1"
                  data-testid="deliver-5"
                  onClick={() => {
                    const res = onDeliver(item.instanceId, deliverTarget, 5);
                    setDeliverInfo(
                      res.ok
                        ? L(
                            `Delivered 5 mL · pH ${res.ph !== undefined ? res.ph.toFixed(2) : "—"}`,
                            `৫ mL নিঃসৃত · pH ${res.ph !== undefined ? res.ph.toFixed(2) : "—"}`,
                          )
                        : errorOf(res),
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
                    onResetTitration(deliverTarget);
                    setDeliverInfo(null);
                  }}
                >
                  ↺
                </button>
              </div>
            )}
            {deliverInfo && (
              <Message
                of={deliverInfo}
                role="status"
                className="mt-1 text-[11px] text-text-muted"
                data-testid="deliver-status"
              >
                {deliverInfo}
              </Message>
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
            <form
              className="flex items-center gap-2 mt-2"
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                applyTemperature();
              }}
            >
              <label className="sr-only" htmlFor="temp-input">
                {L("Set temperature", "তাপমাত্রা নির্ধারণ")}
              </label>
              <input
                id="temp-input"
                className="input min-w-0 flex-1"
                type="number"
                step="any"
                value={tempDraft?.id === item.instanceId ? tempDraft.value : item.temperatureC}
                onChange={(e) => setTempDraft({ id: item.instanceId, value: e.target.value })}
                onBlur={applyTemperature}
                onFocus={(e) => e.target.select()}
                data-testid="temp-input"
              />
              <span className="text-xs text-text-faint">°C</span>
              <button type="submit" className="btn btn-secondary" data-testid="temp-set">
                {L("Set", "নির্ধারণ")}
              </button>
            </form>
          </section>
        )}
        {eqInstr && (
          <p className="text-[11px] text-text-faint bg-bg/60 border border-border rounded-lg p-2">
            {eqInstr}
          </p>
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
                        : errorOf(res),
                    );
                  }}
                >
                  {L("Filter ▸", "ছেঁকুন ▸")}
                </button>
                {filterInfo && (
                  <Message
                    of={filterInfo}
                    role="status"
                    className="mt-1 text-[11px] text-text-muted"
                    data-testid="filter-status"
                  >
                    {filterInfo}
                  </Message>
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
                          onClick={() => {
                            const target = toolTargetItem;
                            const res = onMix(target.instanceId);
                            const changed =
                              res.reaction &&
                              (res.reaction.steps.length > 0 || res.reaction.dissolved.length > 0);
                            if (!res.ok || changed) {
                              report(
                                "tool",
                                res,
                                {
                                  en: `Stirred ${dispName(target)}.`,
                                  bn: `${dispName(target)} নাড়া হয়েছে।`,
                                },
                                target.instanceId,
                              );
                              return;
                            }
                            setFeedback({
                              place: "tool",
                              tone: "info",
                              text: L(
                                `Stirred ${dispName(target)} — contents are homogeneous in this model, so no numbers change.`,
                                `${dispName(target)} মেশানো হয়েছে — এই মডেলে উপাদান সমভাবে মিশ্রিত, তাই সংখ্যা বদলায় না।`,
                              ),
                              resultsOf: target.instanceId,
                              itemId: item.instanceId,
                              undoneSteps,
                            });
                          }}
                          data-testid="stir-btn"
                        >
                          {L("Stir contents", "উপাদান মেশান")}
                        </button>
                        <p className="text-[10px] text-text-faint">
                          {L(
                            "Stirring carries out any reaction that is still pending and dissolves soluble solids.",
                            "নাড়লে বাকি থাকা বিক্রিয়া সম্পন্ন হয় এবং দ্রবণীয় কঠিন পদার্থ দ্রবীভূত হয়।",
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

        {note("tool")}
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
