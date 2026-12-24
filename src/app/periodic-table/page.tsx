"use client";

/**
 * Periodic Table — all 118 elements from the curated dataset
 * (Bowserinator Periodic-Table-JSON, CC BY-SA 3.0 — see DATA_SOURCES.md).
 * Grid position uses the dataset's xpos/ypos (32-column layout with
 * lanthanides/actinides inline). Missing values render as "—" — never
 * fabricated.
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ELEMENTS, ELEMENT_BY_Z } from "@/data/elements";
import { useI18n } from "@/i18n/I18nProvider";
import type { ElementCategory, ElementRecord } from "@/domain/types";

const CATEGORY_COLORS: Record<ElementCategory, string> = {
  "alkali-metal": "#f87171",
  "alkaline-earth-metal": "#fb923c",
  "transition-metal": "#facc15",
  "post-transition-metal": "#a3e635",
  metalloid: "#2dd4bf",
  nonmetal: "#38bdf8",
  "noble-gas": "#c084fc",
  lanthanide: "#f472b6",
  actinide: "#e879f9",
  // Phase-7 WCAG: #64748b failed 4.5:1 on its own 13% tint (3.46:1).
  unknown: "#94a3b8",
};

const CATEGORY_LABELS: Record<ElementCategory, string> = {
  "alkali-metal": "Alkali metal",
  "alkaline-earth-metal": "Alkaline earth",
  "transition-metal": "Transition metal",
  "post-transition-metal": "Post-transition",
  metalloid: "Metalloid",
  nonmetal: "Nonmetal",
  "noble-gas": "Noble gas",
  lanthanide: "Lanthanide",
  actinide: "Actinide",
  unknown: "Unknown",
};

const CATEGORIES = Object.keys(CATEGORY_LABELS) as ElementCategory[];

function fmt(v: number | null, digits = 3): string {
  if (v === null || v === undefined) return "—";
  return String(Math.round(v * 10 ** digits) / 10 ** digits);
}

function kelvinToC(k: number | null): string {
  if (k === null) return "—";
  return `${fmt(k - 273.15, 1)} °C`;
}

export default function PeriodicTablePage() {
  const { t, locale } = useI18n();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<ElementCategory | "all">("all");
  const [selectedZ, setSelectedZ] = useState<number | null>(null);
  /* Roving tabindex (APG grid pattern): exactly one cell is in the tab
     order; arrow keys move focus instead of Tab-ing through 118 buttons. */
  const [rovingZ, setRovingZ] = useState(1);
  const pendingFocusRef = useRef(false);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return new Set(
      ELEMENTS.filter((e) => {
        if (category !== "all" && e.category !== category) return false;
        if (!q) return true;
        return (
          e.symbol.toLowerCase() === q ||
          e.nameEn.toLowerCase().includes(q) ||
          (e.nameBn ?? "").includes(query.trim()) ||
          String(e.z) === q
        );
      }).map((e) => e.z),
    );
  }, [query, category]);

  // 32-column grid: dataset xpos (1–32) × ypos (1–7)
  const cells = useMemo(() => {
    const byPos = new Map<string, ElementRecord>();
    for (const e of ELEMENTS) {
      if (e.xpos && e.ypos) byPos.set(`${e.xpos}:${e.ypos}`, e);
    }
    const rows: Array<Array<ElementRecord | null>> = [];
    for (let y = 1; y <= 7; y++) {
      const row: Array<ElementRecord | null> = [];
      for (let x = 1; x <= 32; x++) row.push(byPos.get(`${x}:${y}`) ?? null);
      rows.push(row);
    }
    return rows;
  }, []);

  const selected = selectedZ !== null ? ELEMENT_BY_Z[String(selectedZ)] : undefined;
  const visibleCount = matches.size;

  // Row/column coordinates for keyboard navigation (row-major insertion
  // order doubles as the Home/End and Ctrl+Home/Ctrl+End ordering).
  const cellPos = useMemo(() => {
    const m = new Map<number, { y: number; x: number }>();
    cells.forEach((row, y) =>
      row.forEach((el, x) => {
        if (el) m.set(el.z, { y, x });
      }),
    );
    return m;
  }, [cells]);
  const flatOrder = useMemo(() => [...cellPos.keys()], [cellPos]);

  const focusCell = (z: number) => {
    pendingFocusRef.current = true;
    setRovingZ(z);
  };

  // Move focus with the arrow keys; Home/End stay inside the row, and
  // Ctrl+Home/Ctrl+End jump to the first/last cell of the whole grid.
  // Dimmed (filtered-out) cells stay navigable — nothing is removed.
  const onGridKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const key = e.key;
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(key)) return;
    const cur = cellPos.get(rovingZ);
    if (!cur) return;
    e.preventDefault(); // never scroll the page for a grid key
    let targetZ: number | null = null;

    if (key === "ArrowLeft" || key === "ArrowRight") {
      const row = [...cellPos.entries()]
        .filter(([, p]) => p.y === cur.y)
        .map(([z, p]) => ({ z, x: p.x }))
        .sort((a, b) => a.x - b.x);
      const ahead = row.filter((c) => (key === "ArrowRight" ? c.x > cur.x : c.x < cur.x));
      const pick = key === "ArrowRight" ? ahead[0] : ahead[ahead.length - 1];
      targetZ = pick?.z ?? null;
    } else if (key === "ArrowUp" || key === "ArrowDown") {
      // Nearest cell on the target side: closest row first, then column.
      const dir = key === "ArrowDown" ? 1 : -1;
      let best: { z: number; dy: number; dx: number } | null = null;
      for (const [z, p] of cellPos) {
        const dy = (p.y - cur.y) * dir;
        if (dy <= 0) continue;
        const dx = Math.abs(p.x - cur.x);
        if (!best || dy < best.dy || (dy === best.dy && dx < best.dx)) best = { z, dy, dx };
      }
      targetZ = best?.z ?? null;
    } else {
      const row = [...cellPos.entries()]
        .filter(([, p]) => p.y === cur.y)
        .map(([z, p]) => ({ z, x: p.x }))
        .sort((a, b) => a.x - b.x);
      if (key === "Home") targetZ = e.ctrlKey ? (flatOrder[0] ?? null) : (row[0]?.z ?? null);
      else targetZ = e.ctrlKey ? (flatOrder[flatOrder.length - 1] ?? null) : (row[row.length - 1]?.z ?? null);
    }
    if (targetZ !== null && targetZ !== rovingZ) focusCell(targetZ);
  };

  useEffect(() => {
    if (!pendingFocusRef.current) return;
    pendingFocusRef.current = false;
    document
      .querySelector<HTMLButtonElement>(`[data-el-z="${rovingZ}"]`)
      ?.focus();
  }, [rovingZ]);

  return (
    <div className="space-y-4 pb-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black">{t("periodic.title")}</h1>
          <p className="text-sm text-text-muted mt-1">
            {ELEMENTS.length} elements · values exactly as recorded in the source dataset
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <input
            type="search"
            className="input w-44"
            placeholder={t("periodic.search")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={t("periodic.search")}
          />
          <select
            className="input w-44"
            value={category}
            onChange={(e) => setCategory(e.target.value as ElementCategory | "all")}
            aria-label={t("periodic.filterCategory")}
          >
            <option value="all">{t("periodic.all")}</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <p className="text-xs text-text-muted" role="status">
        {query || category !== "all"
          ? t("periodic.matchCount")
              .replace("{n}", String(visibleCount))
              .replace("{total}", String(ELEMENTS.length))
          : t("periodic.clickHint")}
      </p>

      {/* Grid */}
      <p id="periodic-kbd-hint" className="sr-only">
        {t("periodic.kbdHint")}
      </p>
      <div
        className="overflow-x-auto -mx-3 px-3 pb-2"
        role="grid"
        aria-label={t("periodic.title")}
        aria-describedby="periodic-kbd-hint"
        onKeyDown={onGridKeyDown}
      >
        <div
          className="grid gap-[3px] min-w-[980px]"
          style={{ gridTemplateColumns: "repeat(32, minmax(0, 1fr))" }}
        >
          {/* Phase-7 a11y: real row wrappers (display:contents keeps the
              32-column layout) satisfy grid → row → gridcell semantics. */}
          {cells.map((row, y) => (
            <div key={`row-${y}`} role="row" className="contents">
              {row.map((el, x) => {
                if (!el) return <div key={`${x}-${y}`} aria-hidden />;
                const dim = !matches.has(el.z);
                const isSel = selectedZ === el.z;
                const name = locale === "bn" && el.nameBn ? el.nameBn : el.nameEn;
                return (
                  <button
                    key={el.z}
                    type="button"
                    role="gridcell"
                    tabIndex={el.z === rovingZ ? 0 : -1}
                    data-el-z={el.z}
                    /* Accessible name must contain the cell's visible text
                       (z · symbol · name) as a contiguous sequence — WCAG
                       label-content-name-mismatch. */
                    aria-label={`${el.z} ${el.symbol} ${name}, atomic number ${el.z}`}
                    aria-selected={isSel}
                    onClick={() => {
                      // Pointer selection also moves the roving tab stop.
                      setRovingZ(el.z);
                      setSelectedZ(isSel ? null : el.z);
                    }}
                    className={`h-14 sm:h-16 rounded border text-left px-1 py-0.5 transition-all focus:outline-none focus:ring-2 focus:ring-focus ${
                      dim ? "opacity-20" : "opacity-100"
                    } ${isSel ? "ring-2 ring-accent scale-105 z-10" : "hover:scale-105 hover:z-10"}`}
                    style={{
                      backgroundColor: `${CATEGORY_COLORS[el.category]}22`,
                      borderColor: CATEGORY_COLORS[el.category],
                    }}
                  >
                    {/* Explicit spaces keep the concatenated visible text
                        tokenizable as "1 H Hydrogen" so the aria-label above
                        contains it (axe label-content-name-mismatch). */}
                    <span className="block text-[9px] text-text-faint leading-none">{el.z}</span>{" "}
                    <span
                      className="block text-[13px] sm:text-sm font-bold leading-tight"
                      style={{ color: CATEGORY_COLORS[el.category] }}
                    >
                      {el.symbol}
                    </span>{" "}
                    <span className="block text-[8px] text-text-muted truncate leading-tight">
                      {name}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-text-muted">
        {CATEGORIES.map((c) => (
          <span key={c} className="flex items-center gap-1.5">
            <span
              aria-hidden
              className="inline-block h-3 w-3 rounded-sm"
              style={{ backgroundColor: `${CATEGORY_COLORS[c]}55`, borderColor: CATEGORY_COLORS[c], borderWidth: 1 }}
            />
            {CATEGORY_LABELS[c]}
          </span>
        ))}
      </div>

      {/* Detail panel */}
      {selected ? (
        <section className="panel p-5" aria-live="polite">
          <div className="flex flex-wrap items-start gap-5">
            <div
              className="h-24 w-24 rounded-xl flex flex-col items-center justify-center shrink-0"
              style={{
                backgroundColor: `${CATEGORY_COLORS[selected.category]}33`,
                border: `2px solid ${CATEGORY_COLORS[selected.category]}`,
              }}
            >
              <span className="text-3xl font-black" style={{ color: CATEGORY_COLORS[selected.category] }}>
                {selected.symbol}
              </span>
              <span className="text-xs text-text-muted">{selected.z}</span>
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-xl font-bold">
                {locale === "bn" && selected.nameBn ? selected.nameBn : selected.nameEn}{" "}
                <span className="text-text-faint font-normal text-sm">
                  ({selected.nameEn})
                </span>
              </h2>
              <p className="text-sm text-text-muted mt-0.5">
                {CATEGORY_LABELS[selected.category]} · Group {selected.group ?? "—"} · Period{" "}
                {selected.period ?? "—"}
              </p>

              <dl className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2 lg:grid-cols-3">
                <div className="flex justify-between gap-3 border-b border-border/60 pb-1">
                  <dt className="text-text-muted">{t("periodic.atomicMass")}</dt>
                  <dd className="font-mono font-semibold">
                    {selected.atomicMassDisplay ?? fmt(selected.atomicMass)}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 border-b border-border/60 pb-1">
                  <dt className="text-text-muted">{t("periodic.config")}</dt>
                  <dd className="font-mono text-xs sm:text-sm">
                    {selected.electronConfiguration ?? "—"}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 border-b border-border/60 pb-1">
                  <dt className="text-text-muted">{t("periodic.phase")}</dt>
                  <dd className="capitalize">{selected.phase}</dd>
                </div>
                <div className="flex justify-between gap-3 border-b border-border/60 pb-1">
                  <dt className="text-text-muted">{t("periodic.electronegativity")}</dt>
                  <dd className="font-mono">{fmt(selected.electronegativity, 2)}</dd>
                </div>
                <div className="flex justify-between gap-3 border-b border-border/60 pb-1">
                  <dt className="text-text-muted">{t("periodic.melt")}</dt>
                  <dd className="font-mono">{kelvinToC(selected.meltK)}</dd>
                </div>
                <div className="flex justify-between gap-3 border-b border-border/60 pb-1">
                  <dt className="text-text-muted">{t("periodic.boil")}</dt>
                  <dd className="font-mono">{kelvinToC(selected.boilK)}</dd>
                </div>
                <div className="flex justify-between gap-3 border-b border-border/60 pb-1">
                  <dt className="text-text-muted">{t("periodic.density")}</dt>
                  <dd className="font-mono">
                    {selected.densityGcm3 !== null
                      ? `${fmt(selected.densityGcm3, 4)} g/cm³`
                      : "—"}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 border-b border-border/60 pb-1">
                  <dt className="text-text-muted">Shells</dt>
                  <dd className="font-mono">{selected.shells?.join(", ") ?? "—"}</dd>
                </div>
                <div className="flex justify-between gap-3 border-b border-border/60 pb-1">
                  <dt className="text-text-muted">CPK color</dt>
                  <dd className="flex items-center gap-2 font-mono text-xs">
                    {selected.cpkHex ? (
                      <>
                        <span
                          aria-hidden
                          className="inline-block h-4 w-4 rounded border border-border"
                          style={{ backgroundColor: selected.cpkHex }}
                        />
                        {selected.cpkHex}
                      </>
                    ) : (
                      "—"
                    )}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </section>
      ) : (
        <section className="panel p-4 text-sm text-text-faint">
          {t("periodic.compareHint")}
        </section>
      )}
    </div>
  );
}
