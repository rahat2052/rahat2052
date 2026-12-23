/** Number formatting shared by the bench panels, the notebook and error texts. */

/** Round to `decimals` places and drop trailing zeros: 10 → "10", 0.05 → "0.05". */
export function formatNumber(x: number, decimals = 2): string {
  const factor = 10 ** decimals;
  const rounded = Math.round((x + Number.EPSILON) * factor) / factor;
  // Never print "-0", and avoid exponent notation for small limits.
  return rounded === 0 ? "0" : Math.abs(rounded) < 1e-6 ? rounded.toFixed(decimals) : String(rounded);
}

/** Four significant digits, for amounts that span many orders of magnitude. */
export function formatAmount(x: number): string {
  if (x === 0) return "0";
  const text = String(Number(x.toPrecision(4)));
  return text;
}

export const formatMl = (ml: number) => formatNumber(ml, 2);
export const formatG = (g: number) => formatNumber(g, 3);
/** Thermometer precision: 0.1 °C. */
export const formatC = (celsius: number) => formatNumber(celsius, 1);

/** A limit to three digits, rounded down so that typing the number shown is always accepted. */
export function formatLimit(x: number): string {
  if (x >= 100) return String(Math.floor(x));
  const factor = 10 ** (2 - Math.floor(Math.log10(x)));
  return formatNumber(Math.floor(x * factor + 1e-9) / factor, 9);
}
