"use client";

/**
 * Molecular view — conceptual molecular diagrams for reactants and
 * products of the current result. Clearly labelled as conceptual:
 * these are stylized 2D structural diagrams for learning, NOT a
 * quantum-chemistry or molecular-dynamics simulation.
 *
 * 3D: a lightweight R3F scene renders ball-and-stick models for a
 * curated set of small molecules with known geometries; anything else
 * falls back to the 2D diagrams. WebGL absence → 2D fallback.
 */
import dynamic from "next/dynamic";
import { useState } from "react";
import type { SimulationResult } from "@/domain/types";
import { useI18n } from "@/i18n/I18nProvider";

const MoleculeScene3D = dynamic(() => import("./MoleculeScene3D"), {
  ssr: false,
  loading: () => (
    <div className="h-64 panel flex items-center justify-center text-sm text-text-muted">
      Loading 3D viewer…
    </div>
  ),
});

/* Curated 2D structural diagrams (SVG) for supported species. */
interface Diagram {
  render: () => React.ReactNode;
  description: string;
}

function atom(x: number, y: number, symbol: string, color: string, r = 14) {
  return (
    <g key={`${symbol}-${x}-${y}`}>
      <circle cx={x} cy={y} r={r} fill={color} stroke="#0b1220" strokeWidth={1.5} />
      <text x={x} y={y + 4} textAnchor="middle" fontSize={12} fontWeight="700" fill="#0b1220">
        {symbol}
      </text>
    </g>
  );
}

function bond(x1: number, y1: number, x2: number, y2: number, order = 1) {
  const elements = [];
  for (let i = 0; i < order; i++) {
    const offset = (i - (order - 1) / 2) * 4;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * offset;
    const ny = (dx / len) * offset;
    elements.push(
      <line
        key={i}
        x1={x1 + nx}
        y1={y1 + ny}
        x2={x2 + nx}
        y2={y2 + ny}
        stroke="#9aabca"
        strokeWidth={2.5}
        strokeLinecap="round"
      />,
    );
  }
  return elements;
}

const COLORS = {
  H: "#f8fafc",
  O: "#ef4444",
  Cl: "#22c55e",
  N: "#3b82f6",
  S: "#eab308",
  Na: "#a855f7",
  Ag: "#cbd5e1",
  Zn: "#94a3b8",
  C: "#64748b",
};

const DIAGRAMS: Record<string, Diagram> = {
  H2O: {
    description: "Water: bent molecule, O–H bond length 0.958 Å, H–O–H angle 104.5°.",
    render: () => (
      <svg viewBox="0 0 140 110" className="w-full max-w-[200px]" role="img" aria-label="Water molecule diagram">
        {bond(70, 40, 40, 78)}
        {bond(70, 40, 100, 78)}
        {atom(70, 40, "O", COLORS.O)}
        {atom(40, 78, "H", COLORS.H, 11)}
        {atom(100, 78, "H", COLORS.H, 11)}
        <text x={70} y={105} textAnchor="middle" fontSize={10} fill="#6b7c9c">
          104.5°
        </text>
      </svg>
    ),
  },
  H2: {
    description: "Hydrogen gas: diatomic, H–H bond length 0.74 Å.",
    render: () => (
      <svg viewBox="0 0 140 80" className="w-full max-w-[200px]" role="img" aria-label="Hydrogen molecule diagram">
        {bond(50, 40, 90, 40, 1)}
        {atom(50, 40, "H", COLORS.H, 13)}
        {atom(90, 40, "H", COLORS.H, 13)}
        <text x={70} y={68} textAnchor="middle" fontSize={10} fill="#6b7c9c">
          0.74 Å
        </text>
      </svg>
    ),
  },
  HCl: {
    description: "Hydrogen chloride: diatomic, H–Cl bond length 1.27 Å.",
    render: () => (
      <svg viewBox="0 0 140 80" className="w-full max-w-[200px]" role="img" aria-label="HCl molecule diagram">
        {bond(48, 40, 94, 40)}
        {atom(48, 40, "H", COLORS.H, 12)}
        {atom(94, 40, "Cl", COLORS.Cl, 15)}
        <text x={70} y={68} textAnchor="middle" fontSize={10} fill="#6b7c9c">
          1.27 Å
        </text>
      </svg>
    ),
  },
  NaCl: {
    description: "Sodium chloride: ionic lattice — Na⁺ and Cl⁻ ions in a cubic arrangement (stylized).",
    render: () => (
      <svg viewBox="0 0 150 120" className="w-full max-w-[210px]" role="img" aria-label="NaCl ionic lattice diagram">
        {[0, 1, 2].map((i) =>
          [0, 1, 2].map((j) => (
            <g key={`${i}-${j}`}>
              {(i + j) % 2 === 0
                ? atom(35 + i * 40, 30 + j * 35, "Na⁺", COLORS.Na, 13)
                : atom(35 + i * 40, 30 + j * 35, "Cl⁻", COLORS.Cl, 13)}
            </g>
          )),
        )}
        <text x={75} y={115} textAnchor="middle" fontSize={10} fill="#6b7c9c">
          cubic lattice (stylized)
        </text>
      </svg>
    ),
  },
  AgCl: {
    description: "Silver chloride: ionic solid, Ag⁺ and Cl⁻ ions — white precipitate.",
    render: () => (
      <svg viewBox="0 0 150 100" className="w-full max-w-[210px]" role="img" aria-label="AgCl ion pair diagram">
        {atom(55, 45, "Ag⁺", COLORS.Ag, 16)}
        {atom(105, 45, "Cl⁻", COLORS.Cl, 16)}
        {bond(55, 45, 105, 45)}
        <text x={78} y={82} textAnchor="middle" fontSize={10} fill="#6b7c9c">
          ionic pair (solid)
        </text>
      </svg>
    ),
  },
  Zn: {
    description: "Zinc metal: metallic lattice of Zn atoms (stylized as a cluster).",
    render: () => (
      <svg viewBox="0 0 150 100" className="w-full max-w-[210px]" role="img" aria-label="Zinc metal lattice diagram">
        {[
          [40, 35],
          [75, 35],
          [110, 35],
          [57, 62],
          [92, 62],
        ].map(([x, y], i) => (
          <g key={i}>
            {i < 3 && bond(x, y, x + 35, y)}
            {i >= 3 && bond(x, y, x - 18, y - 27)}
            {atom(x, y, "Zn", COLORS.Zn, 13)}
          </g>
        ))}
        <text x={75} y={92} textAnchor="middle" fontSize={10} fill="#6b7c9c">
          metallic lattice (stylized)
        </text>
      </svg>
    ),
  },
  NaOH: {
    description: "Sodium hydroxide: Na⁺ cation with OH⁻ anion (ionic).",
    render: () => (
      <svg viewBox="0 0 160 90" className="w-full max-w-[210px]" role="img" aria-label="NaOH ion pair diagram">
        {atom(40, 45, "Na⁺", COLORS.Na, 15)}
        {bond(85, 45, 122, 45)}
        {atom(85, 45, "O", COLORS.O, 14)}
        {atom(122, 45, "H", COLORS.H, 11)}
        <text x={80} y={80} textAnchor="middle" fontSize={10} fill="#6b7c9c">
          Na⁺ … OH⁻
        </text>
      </svg>
    ),
  },
  H2SO4: {
    description:
      "Sulfuric acid: S atom tetrahedrally bonded to four O atoms (two =O, two –OH). Conceptual layout.",
    render: () => (
      <svg viewBox="0 0 160 130" className="w-full max-w-[220px]" role="img" aria-label="Sulfuric acid diagram">
        {atom(80, 60, "S", COLORS.S, 15)}
        {bond(80, 60, 45, 30)}
        {bond(80, 60, 115, 30)}
        {bond(80, 60, 45, 92)}
        {bond(80, 60, 115, 92)}
        {atom(45, 30, "O", COLORS.O, 12)}
        {atom(115, 30, "O", COLORS.O, 12)}
        {atom(45, 92, "O", COLORS.O, 12)}
        {atom(115, 92, "O", COLORS.O, 12)}
        {atom(30, 16, "H", COLORS.H, 9)}
        {atom(130, 16, "H", COLORS.H, 9)}
        <text x={80} y={124} textAnchor="middle" fontSize={10} fill="#6b7c9c">
          tetrahedral around S (conceptual)
        </text>
      </svg>
    ),
  },
  Na2SO4: {
    description: "Sodium sulfate: 2 Na⁺ cations with one sulfate anion (ionic).",
    render: () => (
      <svg viewBox="0 0 170 120" className="w-full max-w-[220px]" role="img" aria-label="Sodium sulfate diagram">
        {atom(30, 35, "Na⁺", COLORS.Na, 14)}
        {atom(30, 85, "Na⁺", COLORS.Na, 14)}
        {atom(105, 60, "S", COLORS.S, 14)}
        {bond(105, 60, 140, 35)}
        {bond(105, 60, 140, 85)}
        {bond(105, 60, 78, 30)}
        {atom(140, 35, "O", COLORS.O, 11)}
        {atom(140, 85, "O", COLORS.O, 11)}
        {atom(78, 30, "O", COLORS.O, 11)}
        <text x={85} y={114} textAnchor="middle" fontSize={10} fill="#6b7c9c">
          2Na⁺ + SO₄²⁻ (conceptual)
        </text>
      </svg>
    ),
  },
  AgNO3: {
    description: "Silver nitrate: Ag⁺ cation with nitrate anion (planar, trigonal).",
    render: () => (
      <svg viewBox="0 0 170 110" className="w-full max-w-[220px]" role="img" aria-label="Silver nitrate diagram">
        {atom(35, 55, "Ag⁺", COLORS.Ag, 15)}
        {atom(110, 55, "N", COLORS.N, 13)}
        {bond(110, 55, 148, 30)}
        {bond(110, 55, 148, 80)}
        {bond(110, 55, 75, 32)}
        {atom(148, 30, "O", COLORS.O, 11)}
        {atom(148, 80, "O", COLORS.O, 11)}
        {atom(75, 32, "O", COLORS.O, 11)}
        <text x={90} y={104} textAnchor="middle" fontSize={10} fill="#6b7c9c">
          Ag⁺ + NO₃⁻ (nitrate planar)
        </text>
      </svg>
    ),
  },
  NaNO3: {
    description: "Sodium nitrate: Na⁺ cation with nitrate anion (ionic).",
    render: () => (
      <svg viewBox="0 0 170 110" className="w-full max-w-[220px]" role="img" aria-label="Sodium nitrate diagram">
        {atom(35, 55, "Na⁺", COLORS.Na, 14)}
        {atom(110, 55, "N", COLORS.N, 13)}
        {bond(110, 55, 148, 30)}
        {bond(110, 55, 148, 80)}
        {bond(110, 55, 75, 32)}
        {atom(148, 30, "O", COLORS.O, 11)}
        {atom(148, 80, "O", COLORS.O, 11)}
        {atom(75, 32, "O", COLORS.O, 11)}
        <text x={90} y={104} textAnchor="middle" fontSize={10} fill="#6b7c9c">
          Na⁺ + NO₃⁻
        </text>
      </svg>
    ),
  },
  ZnCl2: {
    description: "Zinc chloride: Zn²⁺ cation with two chloride anions (ionic).",
    render: () => (
      <svg viewBox="0 0 170 90" className="w-full max-w-[210px]" role="img" aria-label="Zinc chloride diagram">
        {atom(85, 45, "Zn²⁺", COLORS.Zn, 16)}
        {atom(35, 45, "Cl⁻", COLORS.Cl, 14)}
        {atom(135, 45, "Cl⁻", COLORS.Cl, 14)}
        {bond(85, 45, 35, 45)}
        {bond(85, 45, 135, 45)}
        <text x={85} y={82} textAnchor="middle" fontSize={10} fill="#6b7c9c">
          Zn²⁺ + 2Cl⁻ (ionic)
        </text>
      </svg>
    ),
  },
};

function formulaKey(formula: string): string {
  // Strip trailing charges/phase for diagram lookup
  return formula.replace(/\(.*\)/, "").replace(/\^.*$/, "");
}

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

export function MolecularView({ result }: { result: SimulationResult | null }) {
  const { t } = useI18n();
  const [webglUnsupported, setWebglUnsupported] = useState(false);
  const [show3D, setShow3D] = useState(false);

  if (!result || result.validationStatus === "not-modeled" || !result.balancedEquation) {
    return (
      <div className="panel p-6 text-center text-text-muted space-y-2">
        <p>{result ? t("analysis.notModeled") : t("lab.noResult")}</p>
        {result && (
          <p className="text-sm text-text-faint">
            Molecular diagrams are shown for supported reactions only.
          </p>
        )}
      </div>
    );
  }

  const reactantFormulas = uniqueFormulas(result.input.substances.map((s) => s.compoundId));
  const productFormulas = uniqueFormulas(result.products.map((p) => p.formula));

  return (
    <div className="space-y-4">
      <div className="panel p-4 border-l-4 border-l-accent">
        <h3 className="label">{t("molecular.title")}</h3>
        <p className="text-sm text-text-muted mt-1">{t("molecular.conceptual")}</p>
      </div>

      {/* 3D toggle */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className={show3D ? "btn btn-primary" : "btn btn-secondary"}
          onClick={() => {
            if (!show3D && !hasWebGL()) {
              setWebglUnsupported(true);
              return;
            }
            setShow3D((v) => !v);
          }}
          aria-pressed={show3D}
        >
          {show3D ? "3D active — switch to 2D diagrams" : "Open 3D ball-and-stick view"}
        </button>
        {webglUnsupported && (
          <p className="text-xs text-caution">{t("molecular.webglFallback")}</p>
        )}
      </div>

      {show3D && (
        <MoleculeScene3D
          reactants={reactantFormulas}
          products={productFormulas}
        />
      )}

      {!show3D && (
        <div className="grid gap-4 md:grid-cols-2">
          <section className="panel p-4" aria-labelledby="react-h">
            <h3 id="react-h" className="label mb-3">
              {t("molecular.reactants")} (before reaction)
            </h3>
            <div className="space-y-4">
              {reactantFormulas.map((f) => (
                <MoleculeCard key={f} formula={f} />
              ))}
            </div>
          </section>
          <section className="panel p-4" aria-labelledby="prod2-h">
            <h3 id="prod2-h" className="label mb-3">
              {t("molecular.products")} (after reaction)
            </h3>
            <div className="space-y-4">
              {productFormulas.map((f) => (
                <MoleculeCard key={f} formula={f} />
              ))}
            </div>
          </section>
        </div>
      )}

      <p className="text-xs text-text-faint font-mono break-all">
        net: {result.balancedEquation}
      </p>
    </div>
  );
}

function uniqueFormulas(formulas: string[]): string[] {
  return [...new Set(formulas.map(formulaKey))].slice(0, 6);
}

function MoleculeCard({ formula }: { formula: string }) {
  const diagram = DIAGRAMS[formula];
  return (
    <div className="rounded-lg bg-bg-input border border-border p-3">
      <p className="font-mono font-bold text-sm mb-2">{formula}</p>
      {diagram ? (
        <>
          <div className="flex justify-center py-1">{diagram.render()}</div>
          <p className="text-xs text-text-faint mt-1">{diagram.description}</p>
        </>
      ) : (
        <p className="text-xs text-text-muted">
          No curated structural diagram for <span className="font-mono">{formula}</span> — species
          shown in the Analysis view instead (no diagram is invented).
        </p>
      )}
    </div>
  );
}
