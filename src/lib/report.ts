import { jsPDF } from 'jspdf';
import { limitingReagentIds, molesForReagent } from '../chemistry/engine';
import { getChemical } from '../data/chemicals';

const limitingLabel = (step: Parameters<typeof limitingReagentIds>[0]) => {
  const ids = limitingReagentIds(step);
  return `${ids.map((id) => getChemical(id).formula).join(' + ')}${ids.length > 1 ? ' (exact stoichiometric ratio)' : ''}`;
};
import { getExperiment } from '../data/experiments';
import { formatEquation } from '../data/reactions';
import type { SavedExperiment } from '../types/chemistry';

const replacements: Record<string, string> = {
  '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
  '⁺': '+', '⁻': '-', '→': '->', '↔': '<->', 'Δ': 'Delta ', 'ξ': 'xi', '≈': '~', '×': 'x', '·': '*',
  '–': '-', '—': '-', '°': ' deg ', 'χ': 'chi', 'ρ': 'rho', 'ₐ': 'a',
};
export const pdfSafe = (value: unknown) => String(value ?? '').replace(/[₀-₉⁺⁻→↔Δξ≈×·–—°χρₐ]/g, (char) => replacements[char] ?? '').replace(/[^\x20-\x7E]/g, '').replace(/\s+/g, ' ').trim();

export function buildReportDocument(saved: SavedExperiment): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const experiment = getExperiment(saved.experimentId);
  const result = saved.result;
  const margin = 18;
  const width = 174;
  let y = 0;
  const safeTitle = pdfSafe(saved.title) || 'Virtual chemistry experiment';
  doc.setFont('helvetica', 'bold'); doc.setFontSize(15);
  const titleLines = doc.splitTextToSize(safeTitle, 165) as string[];
  const headerHeight = 42 + Math.max(0, titleLines.length - 1) * 6;
  const addPage = () => { doc.addPage(); y = 20; };
  const ensure = (height: number) => { if (y + height > 282) addPage(); };
  const text = (value: unknown, options: { size?: number; bold?: boolean; color?: [number, number, number]; indent?: number; lineHeight?: number } = {}) => {
    const size = options.size ?? 9.5;
    doc.setFont('helvetica', options.bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(...(options.color ?? [45, 65, 62]));
    const lines = doc.splitTextToSize(pdfSafe(value), width - (options.indent ?? 0));
    const lineHeight = options.lineHeight ?? size * 0.43;
    lines.forEach((line: string) => { ensure(lineHeight + 1); doc.text(line, margin + (options.indent ?? 0), y); y += lineHeight; });
  };
  const heading = (value: string) => { ensure(22); y += 3; doc.setFillColor(231, 241, 237); doc.rect(margin, y - 4, width, 8, 'F'); text(value.toUpperCase(), { size: 9, bold: true, color: [25, 93, 82] }); y += 2; };
  const bullet = (value: unknown) => { text(`- ${pdfSafe(value)}`, { indent: 3, size: 9.2 }); };

  doc.setFillColor(16, 44, 43); doc.rect(0, 0, 210, headerHeight, 'F');
  doc.setFillColor(199, 243, 107); doc.rect(18, 12, 4, 17, 'F');
  doc.setTextColor(199, 243, 107); doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.text('LUMEN', 28, 21);
  doc.setTextColor(220, 235, 230); doc.setFontSize(8); doc.setFont('helvetica', 'normal'); doc.text('VIRTUAL SCIENCE LAB  /  CHEMISTRY', 28, 27);
  doc.setTextColor(255, 255, 255); doc.setFontSize(15); doc.setFont('helvetica', 'bold'); doc.text(titleLines, 18, 38);
  y = headerHeight + 10;
  text(`Report generated: ${new Date(saved.createdAt).toLocaleString('en-GB')}  |  Experiment ID: ${saved.id.slice(0, 12)}`, { size: 8, color: [100, 116, 111] });
  text('Virtual educational simulation - not a record of physical laboratory work.', { size: 8.5, bold: true, color: [166, 103, 42] });

  heading('1. Experiment title and objective');
  text(safeTitle, { bold: true, size: 11 });
  text(experiment?.objective ?? 'Open-ended investigation using the Lumen validated chemistry reaction model.');

  heading('2. Primary vessel materials and measured quantities');
  text(`Vessel: ${saved.vessel}  |  Initial temperature: ${saved.initialTemperatureC} deg C  |  Pressure: 101.325 kPa`, { size: 9 });
  saved.reagents.forEach((reagent, index) => {
    const chemical = getChemical(reagent.chemicalId);
    let moles = 'unavailable';
    try { moles = `${molesForReagent(reagent).toFixed(6)} mol`; } catch { /* Report the unavailable value honestly. */ }
    bullet(`${String.fromCharCode(65 + index)}. ${chemical.name} ${chemical.formula}: ${reagent.amount} ${reagent.unit}${chemical.form === 'solution' ? `, ${reagent.concentration} mol/L` : ''}; n = ${moles}; hazard: ${chemical.hazardLevel}.`);
  });

  heading('3. Virtual procedure');
  if (result?.message.includes('blocked')) text('The safety interlock blocked this mixture before any reaction step. No handling or synthesis procedure is provided.');
  else if (experiment) {
    text('Virtual steps only - not a real-world handling protocol.', { size: 8.8, bold: true });
    experiment.procedure.forEach((step, index) => text(`${index + 1}. ${step}`, { size: 9.2 }));
  } else {
    text('Virtual steps only - not a real-world handling protocol.', { size: 8.8, bold: true });
    text('1. Measured the listed reagents and entered their quantities into the virtual vessel.');
    text('2. Combined the reagents in the simulation and ran the validated reaction rules.');
    text('3. Inspected the resulting species, equation, pH estimate, and scientific calculations.');
  }

  heading('4. Observations');
  if (result?.steps.length) result.steps.forEach((step, index) => bullet(`Step ${index + 1}: ${step.rule.observation}`));
  else text(result?.message ?? 'Draft saved before the simulation was run. No observation is claimed.');

  heading('5. Chemical equations');
  if (result?.overallEquation) text(`Overall: ${result.overallEquation}`, { bold: true, size: 10 });
  if (result?.steps.length) result.steps.forEach((step, index) => text(`Step ${index + 1}: ${formatEquation(step.rule)}`, { size: 9.5 }));
  else text('No validated reaction equation was generated.');

  heading('6. Calculations');
  if (result) {
    result.steps.forEach((step, index) => {
      text(`Step ${index + 1}: extent xi = ${step.extent.toFixed(7)} mol; limiting reagent(s) = ${limitingLabel(step)}; energy = ${step.energyKJ.toFixed(5)} kJ.`, { size: 9.2 });
      Object.entries(step.productMoles).forEach(([id, moles]) => bullet(`n(${getChemical(id).formula}) formed = ${moles.toFixed(7)} mol.`));
    });
    text(`Total mass = ${result.totalMassG.toFixed(3)} g; total volume = ${result.totalVolumeML.toFixed(2)} mL.`);
    text(`Temperature = ${result.temperatureC.toFixed(2)} deg C; estimated change = ${result.temperatureChangeC >= 0 ? '+' : ''}${result.temperatureChangeC.toFixed(3)} deg C.`);
    text(`pH = ${result.pH == null ? 'not calculated' : result.pH.toFixed(4)} (25 deg C reference). ${result.phModel}`, { size: 9 });
    text(`Ideal-gas volume = ${result.gasVolumeML.toFixed(2)} mL at 101.325 kPa and the estimated final temperature.`);
  } else text('No calculations yet. Run the simulation before generating a final report.');

  heading('7. Results');
  if (result?.products.length) result.products.forEach((product) => {
    const chemical = getChemical(product.chemicalId);
    bullet(`${chemical.name} ${chemical.formula} (${product.state}): ${product.moles.toFixed(7)} mol, ${product.mass.toFixed(5)} g${product.isPrecipitate ? '; precipitate' : product.isDeposition ? '; surface deposit' : product.isGas ? '; gas' : ''}.`);
  });
  else text('No new products were assigned by the validated model.');

  heading('8. Scientific explanation');
  if (result?.steps.length) result.steps.forEach((step) => text(step.rule.explanation, { size: 9.2 }));
  else text(experiment?.explanation ?? 'The current model did not find a validated reaction rule for this mixture. This does not prove that no reaction can occur.');

  heading('9. Conclusion');
  if (result?.message.includes('blocked')) text('The mixture was blocked by a safety interlock. No reaction was simulated and no products were generated.');
  else if (result?.hasReaction) text(`${result.steps.length} validated reaction step(s) completed. The limiting-reagent calculation determined the theoretical products. Interpret the numerical results together with the stated model limitations.`);
  else text('No validated reaction was found for the entered conditions. The substances remain unassigned as reactants/mixture components; no products were invented.');

  heading('10. Safety and model limitations');
  if (experiment) bullet(experiment.safety);
  result?.steps.forEach((step) => bullet(step.rule.safety));
  text('This virtual environment does not imply that any experiment is safe to perform in a real laboratory. Real work requires institutional risk assessment, training, PPE, ventilation, and supervision.', { bold: true, size: 9 });
  result?.warnings.forEach((warning) => bullet(warning));
  text('Data and calculations are educational approximations unless explicitly identified as balanced stoichiometry. Missing simulations are not replaced with fabricated predictions.', { size: 8.8 });

  if (saved.secondaryVessel?.reagents.length) {
    const secondary = saved.secondaryVessel;
    heading('11. Secondary vessel record');
    text('Sections 2-10 describe the primary vessel only. This separate record does not merge the two mixtures or their results. Any inter-vessel aliquot used a uniform-mixture approximation; settling, phase separation, and post-reaction species reconstruction are not simulated.', { size: 8.8, bold: true });
    text(`Vessel: ${secondary.vessel} | Initial temperature: ${secondary.initialTemperatureC ?? saved.initialTemperatureC} deg C`, { size: 9 });
    secondary.reagents.forEach((reagent, index) => {
      const chemical = getChemical(reagent.chemicalId);
      let moles = 'unavailable';
      try { moles = `${molesForReagent(reagent).toFixed(6)} mol`; } catch { /* Report the unavailable value honestly. */ }
      bullet(`${String.fromCharCode(65 + index)}. ${chemical.name} ${chemical.formula}: ${reagent.amount} ${reagent.unit}${chemical.form === 'solution' ? `, ${reagent.concentration} mol/L` : ''}; n = ${moles}.`);
    });
    if (secondary.result) {
      text(secondary.result.message, { size: 9.2 });
      text(`pH = ${secondary.result.pH == null ? 'not calculated' : secondary.result.pH.toFixed(4)}; temperature = ${secondary.result.temperatureC.toFixed(2)} deg C; validated steps = ${secondary.result.steps.length}.`, { size: 9 });
      if (secondary.result.overallEquation) text(`Equation: ${secondary.result.overallEquation}`, { size: 9.2, bold: true });
      secondary.result.warnings.forEach((warning) => bullet(warning));
    } else text('No secondary-vessel result was saved. No observation or calculation is claimed.', { size: 9.2 });
  }

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page); doc.setDrawColor(210, 223, 218); doc.line(18, 289, 192, 289);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(110, 125, 120);
    doc.text('Lumen Virtual Science Lab  |  Educational simulation', 18, 294);
    doc.text(`Page ${page} of ${pages}`, 192, 294, { align: 'right' });
  }
  return doc;
}

export function downloadReportPDF(saved: SavedExperiment) {
  const doc = buildReportDocument(saved);
  const filename = `${pdfSafe(saved.title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 55) || 'lumen-experiment'}-report.pdf`;
  doc.save(filename);
}
