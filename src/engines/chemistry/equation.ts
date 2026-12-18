/**
 * Reaction equation parsing and balancing.
 *
 * Balancing uses linear algebra over rational numbers (Gaussian
 * elimination on the atom-conservation matrix), which is exact and
 * deterministic. Charge conservation is verified for ionic equations.
 */
import { parseFormula, FormulaParseError } from "./formula";

export interface EquationSpecies {
  formula: string;
  coefficient: number;
  phase: "s" | "l" | "g" | "aq";
  /** True when the source wrote the phase explicitly, e.g. "AgCl(s)". */
  phaseExplicit: boolean;
  parsed: ReturnType<typeof parseFormula>;
  charge: number;
}

export interface ParsedEquation {
  reactants: EquationSpecies[];
  products: EquationSpecies[];
  source: string;
}

export class EquationError extends Error {
  constructor(
    message: string,
    public readonly equation: string,
  ) {
    super(message);
    this.name = "EquationError";
  }
}

const PHASE_RE = /\((s|l|g|aq)\)$/;

/**
 * Split a side of an equation on "+" species separators while keeping
 * ion charge signs intact ("Fe^2+", "Na+", "H^+").
 *
 * A "+" is a charge sign iff the character before it is not whitespace
 * AND the character after it is whitespace or end-of-string (i.e. the
 * charge terminates the species). Everything else is a separator.
 */
export function splitSpecies(side: string): string[] {
  const parts: string[] = [];
  let current = "";
  for (let i = 0; i < side.length; i++) {
    const ch = side[i];
    if (ch === "+") {
      const prev = i > 0 ? side[i - 1] : "";
      const next = i + 1 < side.length ? side[i + 1] : "";
      const prevIsWs = prev === "" || /\s/.test(prev);
      const nextIsWs = next === "" || /\s/.test(next);
      if (!prevIsWs && nextIsWs) {
        current += ch; // charge sign, part of the species
      } else {
        parts.push(current); // separator
        current = "";
      }
      continue;
    }
    current += ch;
  }
  parts.push(current);
  return parts.map((p) => p.trim()).filter(Boolean);
}

function parseSide(side: string, equation: string): EquationSpecies[] {
  const parts = splitSpecies(side);
  if (parts.length === 0) throw new EquationError("Empty side of equation", equation);
  return parts.map((part) => {
    let phase: "s" | "l" | "g" | "aq" = "aq";
    let phaseExplicit = false;
    let body = part;
    const pm = part.match(PHASE_RE);
    if (pm) {
      phase = pm[1] as "s" | "l" | "g" | "aq";
      phaseExplicit = true;
      body = part.slice(0, pm.index);
    }
    body = body.trim();
    // Leading coefficient (digits at the very start, before any symbol)
    let coefficient = 1;
    const cm = body.match(/^(\d+)\s*(.*)$/);
    if (cm) {
      const rest = cm[2];
      if (/^[A-Z(]/.test(rest)) {
        coefficient = Number(cm[1]);
        body = rest;
      }
    }
    try {
      const parsed = parseFormula(body);
      return { formula: body, coefficient, phase, phaseExplicit, parsed, charge: parsed.charge };
    } catch (e) {
      if (e instanceof FormulaParseError) {
        throw new EquationError(`Invalid formula "${body}": ${e.message}`, equation);
      }
      throw e;
    }
  });
}

/** Split an equation string on →, ->, =, or ⇒ and parse both sides. */
export function parseEquation(equation: string): ParsedEquation {
  const sep = equation.match(/\s*(?:→|->|={1,2}|⇒)\s*/);
  if (!sep || sep.index === undefined) {
    throw new EquationError("No reaction arrow found (use →)", equation);
  }
  const left = equation.slice(0, sep.index);
  const right = equation.slice(sep.index + sep[0].length);
  return {
    reactants: parseSide(left, equation),
    products: parseSide(right, equation),
    source: equation,
  };
}

/* ------------------------------------------------------------------ */
/* Exact rational balancing                                            */
/* ------------------------------------------------------------------ */

type Rat = [num: number, den: number]; // den > 0, reduced

function ratAdd(a: Rat, b: Rat): Rat {
  const num = a[0] * b[1] + b[0] * a[1];
  const den = a[1] * b[1];
  return ratNorm([num, den]);
}
function ratMul(a: Rat, b: Rat): Rat {
  return ratNorm([a[0] * b[0], a[1] * b[1]]);
}
function ratDiv(a: Rat, b: Rat): Rat {
  if (b[0] === 0) throw new Error("Division by zero in rational arithmetic");
  return ratNorm([a[0] * b[1], a[1] * b[0]]);
}
function ratNorm(a: Rat): Rat {
  let [n, d] = a;
  if (d < 0) {
    n = -n;
    d = -d;
  }
  if (n === 0) return [0, 1];
  const g = gcd(Math.abs(n), d);
  return [n / g, d / g];
}
function gcd(a: number, b: number): number {
  while (b) [a, b] = [b, a % b];
  return a;
}
function lcm(a: number, b: number): number {
  return Math.abs(a * b) / gcd(a, b);
}

/**
 * Balance a chemical equation. Returns coefficients in order:
 * reactants then products, all positive integers with gcd 1.
 * Throws EquationError when no non-trivial balancing exists.
 */
export function balanceEquation(equation: string): {
  equation: string;
  reactantCoefficients: number[];
  productCoefficients: number[];
  parsed: ParsedEquation;
} {
  const parsed = parseEquation(equation);
  const all = [...parsed.reactants, ...parsed.products];
  const nSpecies = all.length;

  // Element universe
  const elements = new Set<string>();
  for (const s of all) for (const el of Object.keys(s.parsed.composition)) elements.add(el);
  const elList = [...elements].sort();

  // Matrix rows: one per element (charge row appended if any ion charges present)
  const hasCharge = all.some((s) => s.charge !== 0);
  const nRows = elList.length + (hasCharge ? 1 : 0);

  // Build matrix over rationals: M * x = 0, x = coefficients
  // Reactant columns get +composition, product columns get -composition.
  const M: Rat[][] = Array.from({ length: nRows }, () =>
    Array.from({ length: nSpecies }, (): Rat => [0, 1]),
  );

  elList.forEach((el, r) => {
    all.forEach((s, c) => {
      const n = s.parsed.composition[el] ?? 0;
      const sign = c < parsed.reactants.length ? 1 : -1;
      M[r][c] = [sign * n, 1];
    });
  });
  if (hasCharge) {
    const r = nRows - 1;
    all.forEach((s, c) => {
      const sign = c < parsed.reactants.length ? 1 : -1;
      M[r][c] = [sign * s.charge, 1];
    });
  }

  // Gauss-Jordan nullspace over Q
  const rows = M.map((row) => [...row]);
  rref(rows);

  // Classify columns against the RREF: a column is a pivot column iff the
  // current pivot row has its leading entry there (RREF guarantees the
  // leading entry is the first nonzero of the row).
  const freeCols: number[] = [];
  const pivotCols: number[] = [];
  let r = 0;
  for (let c = 0; c < nSpecies; c++) {
    if (r < nRows && rows[r][c][0] !== 0) {
      pivotCols.push(c);
      r++;
    } else {
      freeCols.push(c);
    }
  }

  if (freeCols.length === 0) {
    throw new EquationError("Equation cannot be balanced (unique trivial solution)", equation);
  }

  // For each free variable, set it to 1, back-substitute.
  // We try each free column and pick the solution with all-positive integer coefficients.
  let best: number[] | null = null;

  for (const free of freeCols) {
    const x: Rat[] = Array.from({ length: nSpecies }, (): Rat => [0, 1]);
    x[free] = [1, 1];
    // Back-substitute from bottom pivot row up
    let rIdx = pivotCols.length - 1;
    for (let i = nRows - 1; i >= 0 && rIdx >= 0; i--) {
      // find pivot column of row i
      let pcol = -1;
      for (let c = 0; c < nSpecies; c++) {
        if (rows[i][c][0] !== 0) {
          // verify it's a pivot: earlier columns in this row zero
          let isPivot = true;
          for (let c2 = 0; c2 < c; c2++) {
            if (rows[i][c2][0] !== 0) {
              isPivot = false;
              break;
            }
          }
          if (isPivot) {
            pcol = c;
            break;
          }
        }
      }
      if (pcol === -1) continue;
      // x[pcol] = -sum(rows[i][c] * x[c] for c != pcol) / rows[i][pcol]
      let sum: Rat = [0, 1];
      for (let c = 0; c < nSpecies; c++) {
        if (c === pcol) continue;
        sum = ratAdd(sum, ratMul(rows[i][c], x[c]));
      }
      x[pcol] = ratDiv([-sum[0], sum[1]], rows[i][pcol]);
      rIdx--;
    }

    if (x.some((v) => v[0] === 0)) continue; // need all nonzero for a real reaction

    // All nonzero entries must share one sign (a positive-coefficient
    // solution exists iff the nullspace vector is sign-uniform up to a
    // global flip). Mixed signs → this free-variable line has no valid
    // reaction direction.
    const signs = new Set(x.filter((v) => v[0] !== 0).map((v) => Math.sign(v[0])));
    if (signs.size > 1) continue;
    const sign = signs.has(1) ? 1 : -1;

    let ints = x.map((v) => (v[0] * sign) / v[1]);
    if (ints.some((v) => v <= 0)) continue;

    // Scale to integers (should already be integers after den) and divide by gcd
    if (ints.some((v) => !Number.isInteger(v))) {
      // multiply by lcm of denominators — but we divided by v[1] already so these are rationals:
      // v[0]/v[1] may be fractional
      const dens = x.map((v) => v[1]);
      let l = 1;
      for (const d of dens) l = lcm(l, d);
      ints = x.map((v) => ((v[0] * sign) * l) / v[1]);
    }
    if (ints.some((v) => !Number.isInteger(v) || v <= 0)) continue;

    let g = 0;
    for (const v of ints) g = gcd(g, Math.abs(v));
    ints = ints.map((v) => v / (g || 1));

    // Prefer solutions where all species participate (already ensured) and
    // prefer the smallest max coefficient among candidates.
    if (!best || Math.max(...ints) < Math.max(...best)) {
      best = ints;
    }
  }

  if (!best) {
    throw new EquationError("Equation cannot be balanced with positive integer coefficients", equation);
  }

  const nR = parsed.reactants.length;
  const reactantCoefficients = best.slice(0, nR);
  const productCoefficients = best.slice(nR);

  // Verify atom & charge conservation
  verifyBalance(parsed, reactantCoefficients, productCoefficients, equation);

  const balancedString = renderEquation(parsed, reactantCoefficients, productCoefficients);
  return { equation: balancedString, reactantCoefficients, productCoefficients, parsed };
}

/** Reduced row echelon form in place; returns pivot count. */
function rref(M: Rat[][]): number {
  const rows = M.length;
  const cols = M[0]?.length ?? 0;
  let lead = 0;
  let r = 0;
  while (r < rows && lead < cols) {
    // Find a pivot in the current column at row r or below.
    let i = r;
    while (i < rows && M[i][lead][0] === 0) i++;
    if (i === rows) {
      // No pivot in this column: advance to the next column that has a
      // nonzero entry at row r or below, without consuming a row.
      let found = false;
      for (let c = lead + 1; c < cols && !found; c++) {
        for (let rr = r; rr < rows; rr++) {
          if (M[rr][c][0] !== 0) {
            lead = c;
            found = true;
            break;
          }
        }
      }
      if (!found) return r;
      continue;
    }
    [M[r], M[i]] = [M[i], M[r]];
    const pivot = M[r][lead];
    for (let c = 0; c < cols; c++) M[r][c] = ratDiv(M[r][c], pivot);
    for (let rr = 0; rr < rows; rr++) {
      if (rr === r) continue;
      const factor = M[rr][lead];
      if (factor[0] === 0) continue;
      for (let c = 0; c < cols; c++) {
        M[rr][c] = ratAdd(M[rr][c], [-factor[0] * M[r][c][0], factor[1] * M[r][c][1]] as Rat);
      }
    }
    lead++;
    r++;
  }
  return r;
}

export function verifyBalance(
  parsed: ParsedEquation,
  reactantCoefficients: number[],
  productCoefficients: number[],
  equation: string,
): void {
  const tally = (species: EquationSpecies[], coeffs: number[], sign: number) => {
    const out: Record<string, number> = {};
    let charge = 0;
    species.forEach((s, i) => {
      for (const [el, n] of Object.entries(s.parsed.composition)) {
        out[el] = (out[el] ?? 0) + sign * n * coeffs[i];
      }
      charge += sign * s.charge * coeffs[i];
    });
    return { atoms: out, charge };
  };

  const r = tally(parsed.reactants, reactantCoefficients, 1);
  const p = tally(parsed.products, productCoefficients, -1);
  const atoms: Record<string, number> = { ...r.atoms };
  for (const [el, n] of Object.entries(p.atoms)) atoms[el] = (atoms[el] ?? 0) + n;

  const unbalanced = Object.entries(atoms).filter(([, n]) => n !== 0);
  if (unbalanced.length > 0) {
    throw new EquationError(
      `Atom conservation violated: ${unbalanced.map(([e, n]) => `${e}(${n})`).join(", ")}`,
      equation,
    );
  }
  const netCharge = r.charge + p.charge;
  if (netCharge !== 0) {
    throw new EquationError(`Charge conservation violated (net ${netCharge})`, equation);
  }
}

export function renderEquation(
  parsed: ParsedEquation,
  reactantCoefficients: number[],
  productCoefficients: number[],
): string {
  const withPhase = (s: EquationSpecies, c: number) => {
    const suffix = s.phaseExplicit ? `(${s.phase})` : "";
    return `${c === 1 ? "" : c}${s.formula}${suffix}`;
  };
  const left = parsed.reactants.map((s, i) => withPhase(s, reactantCoefficients[i])).join(" + ");
  const right = parsed.products.map((s, i) => withPhase(s, productCoefficients[i])).join(" + ");
  return `${left} → ${right}`;
}
