"use client";

/** What is in a container right now: every species with its real amount. */
import { totalMolesFor } from "@/domain/chemical-management";
import type { LabContent, LabItem } from "@/domain/types";
import { WATER_ID, contentGrams, contentMoles, liquidMl } from "@/engines/chemistry/container";
import { resolveSpecies } from "@/engines/chemistry/species";
import { useI18n, useL } from "@/i18n/I18nProvider";
import { formatNumber } from "./format";

/** Dissolved species first, then solids, then the liquids they are in. */
const rank = (c: LabContent) =>
  c.compoundId === WATER_ID ? 3 : c.phase === "liquid" ? 2 : c.phase === "solid" ? 1 : 0;

export function ContentsList({ item }: { item: LabItem }) {
  const L = useL();
  const { locale } = useI18n();
  const residue = item.residue ?? [];
  if (item.contents.length === 0 && residue.length === 0) {
    return <p className="text-xs text-text-faint">{L("Empty.", "খালি।")}</p>;
  }

  const totalMl = liquidMl(item.contents);
  const amountOf = (c: LabContent): string => {
    const mol = `${formatNumber(contentMoles(c))} mol`;
    if (c.phase === "solid") return `${formatNumber(contentGrams(c))} g · ${mol}`;
    if (c.phase === "liquid") return `${formatNumber(c.volumeMl ?? 0)} mL`;
    return totalMl > 0
      ? `${mol} · ${formatNumber(contentMoles(c) / (totalMl / 1000))} M`
      : mol;
  };
  const stateOf = (c: LabContent): string => {
    if (c.precipitate) return L("solid formed", "উৎপন্ন কঠিন");
    if (c.phase === "solid") return L("solid", "কঠিন");
    return c.phase === "aqueous" ? L("dissolved", "দ্রবীভূত") : L("liquid", "তরল");
  };

  /** Per substance over all its rows, e.g. two stock solutions of one acid. */
  const totals = [...new Set(item.contents.map((c) => c.compoundId))].map((id) => {
    const rec = resolveSpecies(id);
    const mol = totalMolesFor(item.contents, id, resolveSpecies);
    const grams = rec?.molarMassGmol ? ` (${formatNumber(mol * rec.molarMassGmol)} g)` : "";
    return `${rec?.formula ?? id} ${formatNumber(mol)} mol${grams}`;
  });

  return (
    <>
      {item.contents.length > 0 && (
        <ul className="flex flex-col gap-1" data-testid="props-contents">
          {[...item.contents]
            .sort((a, b) => rank(a) - rank(b))
            .map((c, i) => {
              const rec = resolveSpecies(c.compoundId);
              return (
                <li
                  key={`${c.compoundId}-${c.phase}-${i}`}
                  className="rounded-md bg-bg/60 border border-border px-2 py-1.5 text-xs"
                  data-testid="content-row"
                  data-formula={rec?.formula ?? c.compoundId}
                >
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate">
                      <span className="font-mono text-sky-300">{rec?.formula ?? c.compoundId}</span>{" "}
                      <span className="text-text-muted">
                        {locale === "bn" && rec?.nameBn ? rec.nameBn : rec?.name}
                      </span>
                    </span>
                    <span className="shrink-0 text-[10px] text-text-faint">{stateOf(c)}</span>
                  </span>
                  <span className="block font-mono text-text-faint">{amountOf(c)}</span>
                </li>
              );
            })}
        </ul>
      )}
      {totals.length > 0 && (
        <p className="mt-1 text-[11px] text-text-faint" data-testid="props-totals">
          {L("Totals: ", "মোট: ")}
          {totals.join(" · ")}
        </p>
      )}
      {residue.length > 0 && (
        <ul className="mt-1 flex flex-col gap-1" data-testid="props-residue">
          {residue.map((r) => (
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
                {r.massG} g
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
