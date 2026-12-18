export type IndicatorId = 'litmus' | 'phenolphthalein' | 'methyl-orange' | 'universal';

export interface IndicatorResult {
  id: IndicatorId;
  name: string;
  color: string;
  label: string;
  range: string;
}

const hexMix = (a: string, b: string, t: number) => {
  const parse = (hex: string) => [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16));
  const aa = parse(a); const bb = parse(b);
  return `#${aa.map((value, index) => Math.round(value + (bb[index] - value) * t).toString(16).padStart(2, '0')).join('')}`;
};

export function indicatorResult(id: IndicatorId, pH: number | null): IndicatorResult {
  if (pH === null || !Number.isFinite(pH)) return { id, name: '', color: '#d9e2df', label: 'pH unavailable', range: '' };
  const value = Math.max(0, Math.min(14, pH));
  if (id === 'litmus') {
    const color = value < 4.5 ? '#e75b52' : value > 8.3 ? '#4d78c9' : '#8d68a8';
    return { id, name: 'Litmus', color, label: value < 4.5 ? 'Red · acidic' : value > 8.3 ? 'Blue · basic' : 'Purple · transition', range: 'Red < 4.5 · purple 4.5–8.3 · blue > 8.3' };
  }
  if (id === 'phenolphthalein') {
    const color = value < 8.2 ? '#f4f5f0' : value > 10 ? '#d94b91' : hexMix('#f4f5f0', '#d94b91', (value - 8.2) / 1.8);
    return { id, name: 'Phenolphthalein', color, label: value < 8.2 ? 'Colorless' : value > 10 ? 'Pink · strongly basic' : 'Faint pink · transition', range: 'Colorless < 8.2 · pink > 10.0' };
  }
  if (id === 'methyl-orange') {
    const color = value < 3.1 ? '#e85b45' : value > 4.4 ? '#f2c94c' : hexMix('#e85b45', '#f2c94c', (value - 3.1) / 1.3);
    return { id, name: 'Methyl orange', color, label: value < 3.1 ? 'Red · acidic' : value > 4.4 ? 'Yellow · less acidic/basic' : 'Orange · transition', range: 'Red < 3.1 · orange 3.1–4.4 · yellow > 4.4' };
  }
  const stops = [
    { pH: 0, color: '#d94b4b' }, { pH: 2, color: '#ed7545' }, { pH: 4, color: '#efa83c' },
    { pH: 6, color: '#e4d84f' }, { pH: 7, color: '#62ad67' }, { pH: 8, color: '#3b9c9a' },
    { pH: 10, color: '#4779bd' }, { pH: 12, color: '#51549a' }, { pH: 14, color: '#74509b' },
  ];
  let lower = stops[0]; let upper = stops[stops.length - 1];
  for (let index = 0; index < stops.length - 1; index += 1) {
    if (value >= stops[index].pH && value <= stops[index + 1].pH) { lower = stops[index]; upper = stops[index + 1]; break; }
  }
  const t = upper.pH === lower.pH ? 0 : (value - lower.pH) / (upper.pH - lower.pH);
  return { id, name: 'Universal indicator', color: hexMix(lower.color, upper.color, t), label: `Approximate pH ${value.toFixed(1)}`, range: 'Continuous educational colour scale; formulations vary by manufacturer' };
}
