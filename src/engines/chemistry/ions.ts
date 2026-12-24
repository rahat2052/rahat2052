/**
 * Ion-aware formula tokeniser for Phase-4 filtration: splits a formula into
 * ion counts (polyatomic groups recognised as units) so the bench can deduct
 * exactly the ions that left solution as a precipitate.
 *
 * Honest scope: only the common ions of this inventory are recognised; any
 * unmatched or ambiguous source is reported as "not modeled" by the caller —
 * nothing is guessed.
 */

const POLYATOMIC = [
  "CH3COO", // acetate, as this inventory writes it
  "C2H3O2", // acetate
  "HCO3", // bicarbonate
  "MnO4", // permanganate
  "NH4", // ammonium
  "NO3", // nitrate
  "NO2", // nitrite
  "SO4", // sulfate
  "SO3", // sulfite
  "CO3", // carbonate
  "PO4", // phosphate
  "ClO3", // chlorate
  "OH", // hydroxide
];

/** Formula → ion → count (e.g. "Ca(OH)2" → { Ca: 1, OH: 2 }). */
export function parseIonCounts(formula: string): Record<string, number> {
  const src = formula.trim();
  let i = 0;

  const parseSeq = (inGroup: boolean): Record<string, number> => {
    const counts: Record<string, number> = {};
    const add = (ion: string, n: number) => {
      counts[ion] = (counts[ion] ?? 0) + n;
    };
    while (i < src.length) {
      const ch = src[i];
      if (ch === ")") {
        if (!inGroup) throw new Error(`Unbalanced parenthesis in ${formula}`);
        i += 1;
        return counts;
      }
      if (ch === "(") {
        i += 1;
        const inner = parseSeq(true);
        let digits = "";
        while (i < src.length && /[0-9]/.test(src[i])) {
          digits += src[i];
          i += 1;
        }
        const mult = digits === "" ? 1 : Number(digits);
        for (const [ion, n] of Object.entries(inner)) add(ion, n * mult);
        continue;
      }
      if (/[0-9]/.test(ch)) {
        // stray coefficient (not used by inventory formulas) — consume it
        while (i < src.length && /[0-9]/.test(src[i])) i += 1;
        continue;
      }
      const poly = POLYATOMIC.find((p) => src.startsWith(p, i));
      let token: string;
      if (poly) {
        token = poly;
        i += poly.length;
      } else {
        if (!/[A-Z]/.test(ch)) throw new Error(`Unexpected character "${ch}" in ${formula}`);
        token = ch;
        i += 1;
        while (i < src.length && /[a-z]/.test(src[i])) {
          token += src[i];
          i += 1;
        }
      }
      let digits = "";
      while (i < src.length && /[0-9]/.test(src[i])) {
        digits += src[i];
        i += 1;
      }
      add(token, digits === "" ? 1 : Number(digits));
    }
    if (inGroup) throw new Error(`Unbalanced parenthesis in ${formula}`);
    return counts;
  };

  const out = parseSeq(false);
  if (i < src.length) throw new Error(`Could not parse formula ${formula}`);
  return out;
}
