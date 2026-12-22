/** Number and formula formatting shared by the lab panels. */

/** Four significant digits without trailing zeros: 0.005, 5.556, 1e-7. */
export function formatNumber(x: number): string {
  if (!Number.isFinite(x)) return "—";
  return String(Number(x.toPrecision(4)));
}

/** H2O → H₂O. */
export function subscript(formula: string): string {
  return formula.replace(/\d/g, (d) => "₀₁₂₃₄₅₆₇₈₉"[Number(d)]);
}
