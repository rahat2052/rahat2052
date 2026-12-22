"use client";

/**
 * Phase-6 molecular visualization — simple SVG representations of small,
 * well-known molecules. Each molecule is drawn from its known structure;
 * this is NOT a general-purpose renderer. Only formulas with known
 * structures are visualized — everything else shows a "not supported" note.
 *
 * Every molecule here is a schematic educational diagram, not a quantum-
 * mechanical model. Atoms are color-coded by element (CPK-inspired).
 */
import { useL } from "@/i18n/I18nProvider";

/** CPK-inspired colors for common elements. */
const ELEMENT_COLORS: Record<string, string> = {
  H: "#ffffff",
  C: "#404040",
  N: "#3050f8",
  O: "#ff2020",
  F: "#90e050",
  Cl: "#1fd01f",
  Na: "#ab5cf2",
  S: "#ffff30",
  P: "#ff8000",
  Fe: "#e06633",
  Cu: "#c88033",
  Zn: "#7d80b0",
  Ca: "#3dff00",
  K: "#8f40d4",
  Mg: "#8aff00",
  Pb: "#575961",
  I: "#940094",
  Br: "#a62929",
};

const ATOM_RADIUS = 12;
const BOND_WIDTH = 2;

interface Atom {
  element: string;
  x: number;
  y: number;
}

interface Bond {
  from: number;
  to: number;
  order: 1 | 2 | 3;
}

interface MoleculeDef {
  atoms: Atom[];
  bonds: Bond[];
}

/**
 * Known molecular structures (schematic, not to scale).
 * Only molecules that have well-defined small structures are included.
 */
const MOLECULES: Record<string, MoleculeDef> = {
  H2O: {
    atoms: [
      { element: "O", x: 60, y: 50 },
      { element: "H", x: 30, y: 25 },
      { element: "H", x: 90, y: 25 },
    ],
    bonds: [
      { from: 0, to: 1, order: 1 },
      { from: 0, to: 2, order: 1 },
    ],
  },
  CO2: {
    atoms: [
      { element: "C", x: 60, y: 50 },
      { element: "O", x: 20, y: 50 },
      { element: "O", x: 100, y: 50 },
    ],
    bonds: [
      { from: 0, to: 1, order: 2 },
      { from: 0, to: 2, order: 2 },
    ],
  },
  NH3: {
    atoms: [
      { element: "N", x: 60, y: 55 },
      { element: "H", x: 30, y: 25 },
      { element: "H", x: 90, y: 25 },
      { element: "H", x: 60, y: 90 },
    ],
    bonds: [
      { from: 0, to: 1, order: 1 },
      { from: 0, to: 2, order: 1 },
      { from: 0, to: 3, order: 1 },
    ],
  },
  HCl: {
    atoms: [
      { element: "H", x: 35, y: 50 },
      { element: "Cl", x: 85, y: 50 },
    ],
    bonds: [{ from: 0, to: 1, order: 1 }],
  },
  NaCl: {
    atoms: [
      { element: "Na", x: 35, y: 50 },
      { element: "Cl", x: 85, y: 50 },
    ],
    bonds: [{ from: 0, to: 1, order: 1 }],
  },
  H2: {
    atoms: [
      { element: "H", x: 40, y: 50 },
      { element: "H", x: 80, y: 50 },
    ],
    bonds: [{ from: 0, to: 1, order: 1 }],
  },
  O2: {
    atoms: [
      { element: "O", x: 40, y: 50 },
      { element: "O", x: 80, y: 50 },
    ],
    bonds: [{ from: 0, to: 1, order: 2 }],
  },
  N2: {
    atoms: [
      { element: "N", x: 40, y: 50 },
      { element: "N", x: 80, y: 50 },
    ],
    bonds: [{ from: 0, to: 1, order: 3 }],
  },
  CH4: {
    atoms: [
      { element: "C", x: 60, y: 50 },
      { element: "H", x: 30, y: 25 },
      { element: "H", x: 90, y: 25 },
      { element: "H", x: 30, y: 75 },
      { element: "H", x: 90, y: 75 },
    ],
    bonds: [
      { from: 0, to: 1, order: 1 },
      { from: 0, to: 2, order: 1 },
      { from: 0, to: 3, order: 1 },
      { from: 0, to: 4, order: 1 },
    ],
  },
  SO2: {
    atoms: [
      { element: "S", x: 60, y: 55 },
      { element: "O", x: 25, y: 30 },
      { element: "O", x: 95, y: 30 },
    ],
    bonds: [
      { from: 0, to: 1, order: 2 },
      { from: 0, to: 2, order: 2 },
    ],
  },
  H2SO4: {
    atoms: [
      { element: "S", x: 60, y: 50 },
      { element: "O", x: 25, y: 30 },
      { element: "O", x: 95, y: 30 },
      { element: "O", x: 25, y: 70 },
      { element: "O", x: 95, y: 70 },
      { element: "H", x: 10, y: 85 },
      { element: "H", x: 110, y: 85 },
    ],
    bonds: [
      { from: 0, to: 1, order: 2 },
      { from: 0, to: 2, order: 2 },
      { from: 0, to: 3, order: 1 },
      { from: 0, to: 4, order: 1 },
      { from: 3, to: 5, order: 1 },
      { from: 4, to: 6, order: 1 },
    ],
  },
};

/** Render a single atom as a circle with element label. */
function AtomCircle({ atom }: { atom: Atom }) {
  const color = ELEMENT_COLORS[atom.element] ?? "#9ca3af";
  const isLight = color === "#ffffff" || color === "#ffff30";
  return (
    <g>
      <circle
        cx={atom.x}
        cy={atom.y}
        r={ATOM_RADIUS}
        fill={color}
        stroke={isLight ? "#64748b" : "rgba(255,255,255,0.3)"}
        strokeWidth={1.5}
      />
      <text
        x={atom.x}
        y={atom.y + 4}
        textAnchor="middle"
        fontSize={9}
        fontWeight="bold"
        fill={isLight ? "#1e293b" : "#ffffff"}
      >
        {atom.element}
      </text>
    </g>
  );
}

/** Render a bond between two atoms. */
function BondLine({ bond, atoms }: { bond: Bond; atoms: Atom[] }) {
  const a = atoms[bond.from];
  const b = atoms[bond.to];
  if (!a || !b) return null;

  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.sqrt(dx * dx + dy * dy);
  const nx = (-dy / len) * 3;
  const ny = (dx / len) * 3;

  if (bond.order === 1) {
    return (
      <line
        x1={a.x}
        y1={a.y}
        x2={b.x}
        y2={b.y}
        stroke="#94a3b8"
        strokeWidth={BOND_WIDTH}
      />
    );
  }
  if (bond.order === 2) {
    return (
      <g>
        <line
          x1={a.x + nx}
          y1={a.y + ny}
          x2={b.x + nx}
          y2={b.y + ny}
          stroke="#94a3b8"
          strokeWidth={BOND_WIDTH}
        />
        <line
          x1={a.x - nx}
          y1={a.y - ny}
          x2={b.x - nx}
          y2={b.y - ny}
          stroke="#94a3b8"
          strokeWidth={BOND_WIDTH}
        />
      </g>
    );
  }
  // Triple bond
  return (
    <g>
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#94a3b8" strokeWidth={BOND_WIDTH} />
      <line
        x1={a.x + nx * 1.5}
        y1={a.y + ny * 1.5}
        x2={b.x + nx * 1.5}
        y2={b.y + ny * 1.5}
        stroke="#94a3b8"
        strokeWidth={BOND_WIDTH}
      />
      <line
        x1={a.x - nx * 1.5}
        y1={a.y - ny * 1.5}
        x2={b.x - nx * 1.5}
        y2={b.y - ny * 1.5}
        stroke="#94a3b8"
        strokeWidth={BOND_WIDTH}
      />
    </g>
  );
}

export interface MolecularVizProps {
  /** Chemical formula to visualize (e.g. "H2O", "CO2"). */
  formula: string;
  /** Optional compact display size. */
  compact?: boolean;
}

/**
 * Molecular visualization component. Renders a known molecular structure
 * as an SVG diagram, or shows a "not supported" note for unknown formulas.
 * The visualization is educational/schematic only.
 */
export function MolecularViz({ formula, compact = false }: MolecularVizProps) {
  const L = useL();
  const mol = MOLECULES[formula];

  if (!mol) {
    return (
      <div
        className="rounded-lg border border-border bg-bg/40 p-3 text-center"
        data-testid="molecular-not-supported"
        data-formula={formula}
      >
        <p className="text-xs text-text-faint">
          {L(
            `Molecular structure for ${formula} is not available in this release.`,
            `${formula}-এর আণবিক গঠন এই সংস্করণে উপলব্ধ নয়।`,
          )}
        </p>
      </div>
    );
  }

  const size = compact ? 80 : 120;
  const viewBox = "0 0 120 100";

  return (
    <div
      className="inline-flex flex-col items-center gap-1"
      data-testid="molecular-viz"
      data-formula={formula}
    >
      <svg
        viewBox={viewBox}
        width={size}
        height={compact ? size * 0.75 : size}
        role="img"
        aria-label={L(
          `Schematic molecular structure of ${formula}`,
          `${formula}-এর স্কিমেটিক আণবিক গঠন`,
        )}
      >
        {mol.bonds.map((b, i) => (
          <BondLine key={i} bond={b} atoms={mol.atoms} />
        ))}
        {mol.atoms.map((a, i) => (
          <AtomCircle key={i} atom={a} />
        ))}
      </svg>
      <span className="text-[10px] font-mono text-text-faint">
        {L("schematic", "স্কিমেটিক")}
      </span>
    </div>
  );
}

/** Check if a formula has a known molecular structure for visualization. */
export function hasMolecularViz(formula: string): boolean {
  return formula in MOLECULES;
}

/** Get the list of all supported formulas. */
export function supportedMolecules(): string[] {
  return Object.keys(MOLECULES);
}
