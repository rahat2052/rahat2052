/**
 * Chemical formula parser.
 *
 * Supported notation:
 *   - Element symbols: H, Cl, Fe, Uuh
 *   - Counts: H2O, C6H12O6
 *   - Parentheses (nested): Ca(OH)2, Al2(SO4)3
 *   - Hydrates with · or . : CuSO4·5H2O
 *   - Charges for ions (informational): SO4^2-, NH4^+, Fe^3+
 *
 * Not supported (explicitly rejected, never guessed): organic skeletal
 * structures, ambiguous dot compounds other than hydrates, isotopic
 * notation, orbital notation.
 */

export interface ParsedFormula {
  /** Element symbol → count (hydrate water counted separately). */
  composition: Record<string, number>;
  /** Number of water molecules for hydrates (0 for anhydrous). */
  hydrateWater: number;
  /** Charge if parsed from ion notation (0 for neutral). */
  charge: number;
  /** Original input string. */
  source: string;
  /** Normalized display formula (e.g. hydrate uses ·). */
  display: string;
}

export class FormulaParseError extends Error {
  constructor(
    message: string,
    public readonly formula: string,
  ) {
    super(message);
    this.name = "FormulaParseError";
  }
}

const ELEMENT_RE = /^[A-Z][a-z]?/;

/**
 * Parse a chemical formula string into composition counts.
 * Throws FormulaParseError with a clear message on invalid input.
 */
export function parseFormula(input: string): ParsedFormula {
  const source = input.trim();
  if (!source) throw new FormulaParseError("Empty formula", input);

  // Split hydrate part: CuSO4·5H2O → ["CuSO4", "5H2O"]
  const hydrateSplit = source.split(/[·.]/);
  if (hydrateSplit.length > 2) {
    throw new FormulaParseError(
      "Multiple hydrate dots are not supported",
      input,
    );
  }

  const mainPart = hydrateSplit[0];
  let hydrateWater = 0;
  if (hydrateSplit.length === 2) {
    const w = hydrateSplit[1].trim();
    const m = w.match(/^(\d*)H2O$/);
    if (!m) {
      throw new FormulaParseError(
        `Unsupported hydrate part "${w}" (only ·nH2O supported)`,
        input,
      );
    }
    hydrateWater = m[1] === "" ? 1 : Number(m[1]);
  }

  // Extract trailing ion charge. Two accepted notations:
  //   explicit:  SO4^2-, NH4^+, MnO4^-
  //   bare:      Na+, Cl-, OH-   (sign directly after a letter/paren;
  //                               magnitude must use the ^ form, e.g. Fe^3+)
  let charge = 0;
  let main = mainPart.trim();
  const caretCharge = main.match(/^(.*)\^(\d*)([+-])$/);
  if (caretCharge) {
    const magnitude = caretCharge[2] === "" ? 1 : Number(caretCharge[2]);
    charge = caretCharge[3] === "+" ? magnitude : -magnitude;
    main = caretCharge[1];
  } else {
    const bareCharge = main.match(/^(.*[A-Za-z)])([+-])$/);
    if (bareCharge) {
      charge = bareCharge[2] === "+" ? 1 : -1;
      main = bareCharge[1];
    }
  }

  const composition: Record<string, number> = {};
  let i = 0;

  const add = (sym: string, n: number) => {
    composition[sym] = (composition[sym] ?? 0) + n;
  };

  const parseGroup = (): Record<string, number> => {
    const local: Record<string, number> = {};
    while (i < main.length) {
      const ch = main[i];
      if (ch === ")") break;
      if (ch === "(") {
        i++;
        const inner = parseGroup();
        if (main[i] !== ")") {
          throw new FormulaParseError("Unbalanced parentheses", input);
        }
        i++;
        let count = 0;
        while (i < main.length && /\d/.test(main[i])) {
          count = count * 10 + Number(main[i]);
          i++;
        }
        if (count === 0) count = 1;
        for (const [k, v] of Object.entries(inner)) {
          local[k] = (local[k] ?? 0) + v * count;
        }
        continue;
      }
      if (ch === ")") break;
      if (/[A-Z]/.test(ch)) {
        const m = main.slice(i).match(ELEMENT_RE);
        if (!m) throw new FormulaParseError(`Invalid element symbol at position ${i}`, input);
        const sym = m[0];
        i += sym.length;
        let count = 0;
        while (i < main.length && /\d/.test(main[i])) {
          count = count * 10 + Number(main[i]);
          i++;
        }
        if (count === 0) count = 1;
        local[sym] = (local[sym] ?? 0) + count;
        continue;
      }
      if (/[a-z0-9]/.test(ch)) {
        throw new FormulaParseError(`Unexpected character "${ch}" at position ${i}`, input);
      }
      throw new FormulaParseError(`Unexpected character "${ch}" at position ${i}`, input);
    }
    return local;
  };

  const groups = parseGroup();
  if (i !== main.length) {
    throw new FormulaParseError("Unbalanced parentheses", input);
  }
  for (const [k, v] of Object.entries(groups)) add(k, v);
  if (hydrateWater > 0) {
    add("O", hydrateWater);
    add("H", hydrateWater * 2);
  }

  // Sanity: composition must be non-empty and only letters keys
  if (Object.keys(composition).length === 0) {
    throw new FormulaParseError("No elements found in formula", input);
  }

  const display = hydrateWater > 0
    ? `${mainPart.replace(/\^.*$/, "")}·${hydrateWater === 1 ? "" : hydrateWater}H2O`
    : source;

  return { composition, hydrateWater, charge, source, display };
}

/** Count of atoms of each element across several parsed formulas (with coefficients). */
export function combineComposition(
  parts: Array<{ formula: ParsedFormula; coefficient: number }>,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const { formula, coefficient } of parts) {
    for (const [el, n] of Object.entries(formula.composition)) {
      out[el] = (out[el] ?? 0) + n * coefficient;
    }
  }
  return out;
}
