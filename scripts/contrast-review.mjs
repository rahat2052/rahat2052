/** Targeted manual contrast calculations for axe-incomplete CSS/SVG cases. */
import { mkdir, writeFile } from 'node:fs/promises';

const cases = [];
const add = (selector, foreground, background, threshold = 4.5, basis = 'solid color') => {
  cases.push({ selector, foreground, background, threshold, basis, kind: threshold === 3 ? 'graphical' : 'text' });
};
add('Shared/3D light muted text', '#596d67', '#ffffff');
add('Shared/3D dark muted text', '#91a49e', '#152221');
add('Shared light secondary text', '#314b47', '#ffffff');
add('Shared dark secondary text', '#c3d3ce', '#152221');
add('Light warning/fallback text', '#8a4f24', '#fff6e7');
add('Dark warning/fallback text', '#e0ad62', '#382f21');
add('Light vessel graduations and captions', '#596d67', '#f5f9f7', 4.5, 'darkest vessel gradient stop; labels also have a panel halo');
add('Dark vessel graduations and captions', '#91a49e', '#1b2d29', 4.5, 'lightest vessel gradient stop; labels also have a panel halo');
add('Dark muted-secondary vessel caption', '#91a49e', '#1b2d29');
add('Sidebar CORE MODULE at lightest composited gradient stop', '#9ab5ac', '#1f3c30', 4.5, '8% #c7f36b over #102c2b');
add('Sidebar engine status at lightest composited gradient stop', '#8eaaa1', '#1f3c30', 4.5, '8% #c7f36b over #102c2b');
add('Hero body at lightest composited radial stop', '#a8c0b7', '#284c36', 4.5, '12% #c7f36b over #12352f');
add('Hero metadata at lightest composited radial stop', '#b8ccc4', '#284c36', 4.5, '12% #c7f36b over #12352f');
add('Hero lime label at lightest composited radial stop', '#c7f36b', '#284c36', 4.5, '12% #c7f36b over #12352f');
add('Molecular annotations at darkest gradient stop', '#596d67', '#e6f0ed');
add('Molecular secondary annotations at darkest gradient stop', '#52716a', '#e6f0ed');
add('Molecular formula on product node', '#315d55', '#e0efe9');
add('Molecular electron annotation at darkest gradient stop', '#765414', '#e6f0ed');
for (const [name, color] of Object.entries({
  'Hydrogen/proton blue': '#2f6f9f', 'Hydroxide orange': '#9a5b24', 'Sodium purple': '#6f558f',
  'Chloride green': '#397a55', 'Silver blue': '#556aa8', 'Copper brown': '#8f4f32',
  'Gas gray-teal': '#4f7470', 'Oxygen red': '#b94f42',
})) add(`Molecular ion label: ${name}`, '#ffffff', color);
add('Molecular node/arrow strokes on product fill', '#6c8983', '#e0efe9', 3);
add('Molecular node/arrow strokes at darkest gradient stop', '#6c8983', '#e6f0ed', 3);
add('Light live-status graphical indicator', '#397a55', '#f5f9f7', 3);
add('Dark live-status graphical indicator', '#55a774', '#1b2d29', 3);
for (const [name, foreground, background] of [
  ['Organic', '#3c684b', '#e5f0e5'], ['Element', '#52615c', '#e8edeb'], ['Solvent', '#346e72', '#e1f0f0'],
  ['Oxide', '#6b5e40', '#f0ecdf'], ['Indicator', '#875071', '#f5e6ef'],
]) add(`Chemical category: ${name}`, foreground, background);

const luminance = (hex) => {
  const channels = hex.replace('#', '').match(/.{2}/g).map((value) => parseInt(value, 16) / 255)
    .map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
};
const results = cases.map((item) => {
  const first = luminance(item.foreground);
  const second = luminance(item.background);
  const ratio = (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
  return { ...item, ratio: Math.round(ratio * 100) / 100, pass: ratio + Number.EPSILON >= item.threshold };
});
const report = {
  auditedAt: new Date().toISOString(),
  methodology: 'WCAG relative-luminance calculations for targeted unique axe-incomplete CSS/SVG cases and new shared/3D color tokens. Gradient cases use the composited stop with the lowest expected contrast. This is not an exhaustive WCAG conformance certification or a pixel-level audit of every WebGL frame.',
  webglReview: 'Light/dark gas, precipitate, phone, tablet, desktop, reduced-motion, and no-WebGL captures were visually reviewed in screenshots/laboratory-3d-*.png. Canvas pixel contrast cannot be determined by axe.',
  caseCount: results.length,
  failedCases: results.filter((item) => !item.pass).length,
  results,
};
await mkdir('test-results', { recursive: true });
await writeFile('test-results/contrast-review.json', JSON.stringify(report, null, 2));
for (const item of results) console.log(`${item.pass ? 'PASS' : 'FAIL'} ${item.ratio}:1 (min ${item.threshold}) ${item.selector}`);
console.log(`${results.length - report.failedCases}/${results.length} targeted contrast cases passed. Report: test-results/contrast-review.json`);
if (report.failedCases) process.exitCode = 1;
