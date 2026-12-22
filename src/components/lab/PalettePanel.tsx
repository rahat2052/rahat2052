"use client";

/**
 * Left palette: equipment library (15 items) + searchable chemical
 * inventory with structured property hints (category, formula, molar mass,
 * state, safety).
 */
import { useMemo, useState } from "react";
import { useI18n, useL } from "@/i18n/I18nProvider";
import { EQUIPMENT } from "@/data/equipment";
import { COMPOUNDS, categoryOf, searchCompounds } from "@/data/compounds";
import type { CompoundRecord, EquipmentId } from "@/domain/types";

export interface PalettePanelProps {
  onAddEquipment: (id: EquipmentId) => void;
  /** Chemical pick opens the add-to-container flow. */
  onPickChemical: (rec: CompoundRecord) => void;
  /** true when a container is selected (chemical add enabled). */
  containerSelected: boolean;
  /** Optional close action when rendered as a mobile bottom sheet. */
  onClose?: () => void;
}

type Tab = "equipment" | "chemicals";

const CATEGORY_BN: Record<string, string> = {
  all: "সব",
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

const CATEGORY_STYLE: Record<string, string> = {
  acid: "bg-rose-500/15 text-rose-300",
  base: "bg-blue-500/15 text-blue-300",
  salt: "bg-slate-500/15 text-slate-300",
  metal: "bg-amber-500/15 text-amber-300",
  indicator: "bg-purple-500/15 text-purple-300",
  solvent: "bg-cyan-500/15 text-cyan-300",
  reagent: "bg-emerald-500/15 text-emerald-300",
  oxide: "bg-orange-500/15 text-orange-300",
  organic: "bg-teal-500/15 text-teal-300",
  other: "bg-gray-500/15 text-gray-300",
};

/** Physical state shown on each card — Bangla via the same L() pattern. */
const PHASE_BN: Record<string, string> = {
  solid: "ঘন",
  liquid: "তরল",
  gas: "গ্যাস",
};

export function PalettePanel({ onAddEquipment, onPickChemical, containerSelected, onClose }: PalettePanelProps) {
  const L = useL();
  const { locale } = useI18n();
  const eqName = (e: (typeof EQUIPMENT)[number]) =>
    locale === "bn" && e.nameBn ? e.nameBn : e.name;
  const chemName = (c: CompoundRecord) => (locale === "bn" && c.nameBn ? c.nameBn : c.name);
  const [tab, setTab] = useState<Tab>("equipment");
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState<string>("all");

  const chemicals = useMemo(() => {
    const base = query.trim() ? searchCompounds(query) : COMPOUNDS;
    return cat === "all" ? base : base.filter((c) => categoryOf(c) === cat);
  }, [query, cat]);

  const categories = useMemo(() => {
    const set = new Set(COMPOUNDS.map(categoryOf));
    return ["all", ...Array.from(set).sort()];
  }, []);

  return (
    <div className="lab-side-panel flex flex-col h-full min-h-0 overflow-hidden">
      <div className="flex items-center border-b border-border bg-bg/30 p-1.5">
        <div className="flex flex-1" role="tablist" aria-label="Palette">
          {(["equipment", "chemicals"] as Tab[]).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`lab-palette-tab flex-1 px-3 py-2 text-sm font-semibold transition-colors ${
                tab === t ? "is-active" : "text-text-muted hover:text-text"
              }`}
            >
              <span>{t === "equipment" ? L("Equipment", "যন্ত্রপাতি") : L("Chemicals", "রসায়ন")}</span>
              <span className="lab-tab-count" aria-hidden="true">
                {t === "equipment" ? EQUIPMENT.length : COMPOUNDS.length}
              </span>
            </button>
          ))}
        </div>
        {onClose && (
          <button
            type="button"
            className="lab-sheet-close ml-1 lg:hidden"
            onClick={onClose}
            aria-label={L("Close equipment panel", "সরঞ্জাম প্যানেল বন্ধ করুন")}
            data-testid="close-palette-sheet"
          >
            ×
          </button>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-3">
        {tab === "equipment" ? (
          <ul className="grid grid-cols-2 gap-2" aria-label="Equipment list">
            {EQUIPMENT.map((e) => (
              <li key={e.id}>
                <button
                  onClick={() => onAddEquipment(e.id)}
                  className="lab-palette-item w-full px-2.5 py-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                  data-testid={`palette-${e.id}`}
                >
                  <span className="block text-xs font-medium text-text leading-tight">{eqName(e)}</span>
                  <span className="block text-[10px] text-text-faint mt-1">
                    {e.capacityMl ? `${e.capacityMl} mL` : L("tool", "সরঞ্জাম")}
                  </span>
                  {/* Phase-7 a11y: the accessible name is the card's own
                      visible text — a separate aria-label would not contain
                      it (WCAG label-content-name-mismatch). */}
                  <span className="sr-only">{L("— add to bench", "— বেঞ্চে যোগ করুন")}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex flex-col gap-3 h-full min-h-0">
            <label className="label" htmlFor="chem-search">
              {L("Search chemicals", "রসায়ন খুঁজুন")}
            </label>
            <input
              id="chem-search"
              className="input"
              placeholder={L("Name, formula, synonym…", "নাম, সংকেত, সমার্থক নাম…")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              data-testid="chem-search"
            />
            <div className="flex flex-wrap gap-1" role="group" aria-label="Filter by category">
              {categories.map((c) => (
                <button
                  key={c}
                  onClick={() => setCat(c)}
                  className={`px-2 py-0.5 rounded-full text-[10px] capitalize border transition-colors ${
                    cat === c
                      ? "border-accent bg-accent/15 text-accent"
                      : "border-border text-text-muted hover:text-text"
                  }`}
                  data-testid={`cat-${c}`}
                >
                  {L(c, CATEGORY_BN[c] ?? c)}
                </button>
              ))}
            </div>
            {!containerSelected && (
              <p className="text-[11px] text-amber-300/90 bg-amber-500/10 rounded-md px-2 py-1.5">
                {L(
                  "Select a container on the bench first — chemicals are added to the selected vessel.",
                  "প্রথমে বেঞ্চ থেকে একটি পাত্র নির্বাচন করুন — নির্বাচিত পাত্রেই রসায়ন যোগ হয়।",
                )}
              </p>
            )}
            <ul className="flex flex-col gap-1.5 pb-2" aria-label="Chemical list">
              {chemicals.map((c) => (
                <li key={c.id}>
                  <button
                    onClick={() => onPickChemical(c)}
                    disabled={!containerSelected}
                    className="lab-palette-item w-full px-2.5 py-2.5 text-left disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                    data-testid={`chem-${c.id}`}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-text truncate">{chemName(c)}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] capitalize shrink-0 ${CATEGORY_STYLE[categoryOf(c)] ?? CATEGORY_STYLE.other}`}
                      >
                        {L(categoryOf(c), CATEGORY_BN[categoryOf(c)] ?? categoryOf(c))}
                      </span>
                    </span>
                    <span className="flex items-center justify-between gap-2 mt-0.5">
                      <span className="text-[10px] font-mono text-sky-300/90 truncate">{c.formula}</span>
                      <span className="text-[10px] text-text-faint shrink-0">
                        {c.molarMassGmol ?? "—"} g/mol · {L(c.phase, PHASE_BN[c.phase] ?? c.phase)}
                        {c.densityGcm3 != null ? ` · ${c.densityGcm3} g/cm³` : ""}
                      </span>
                    </span>
                    <span className="block text-[10px] text-text-faint truncate">
                      {c.safety.hazardStatements[0] ?? ""}
                    </span>
                    {/* Phase-7 a11y: accessible name = this card's visible
                        text plus this hint (no separate aria-label). */}
                    <span className="sr-only">
                      {L("— add to selected container", "— নির্বাচিত পাত্রে যোগ করুন")}
                    </span>
                  </button>
                </li>
              ))}
              {chemicals.length === 0 && (
                <li className="text-xs text-text-faint text-center py-4">
                  {L("No chemicals match.", "কোনো মিলে যাওয়া রসায়ন নেই।")}
                </li>
              )}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
