import { useState } from 'react';
import { Download, FlaskConical, Printer, ShieldCheck, TriangleAlert } from 'lucide-react';
import { limitingReagentIds, molesForReagent } from '../chemistry/engine';
import { getChemical } from '../data/chemicals';
import { getExperiment } from '../data/experiments';
import { formatEquation } from '../data/reactions';
import { useApp } from '../lib/AppContext';
import { Modal } from './ui';

export function ReportModal() {
  const { reportExperiment: saved, setReportExperiment, notify, language } = useApp();
  const [downloading, setDownloading] = useState(false);
  if (!saved) return null;
  const experiment = getExperiment(saved.experimentId);
  const result = saved.result;
  const blocked = result?.message.includes('blocked');
  const download = async () => {
    setDownloading(true);
    try {
      const { downloadReportPDF } = await import('../lib/report');
      downloadReportPDF(saved);
      notify('PDF report downloaded with the actual bench data.', 'success');
    } catch (error) {
      notify(error instanceof Error ? `PDF export failed: ${error.message}` : 'PDF export failed. Use browser Print instead.', 'error');
    } finally { setDownloading(false); }
  };
  return <Modal title="Laboratory report" subtitle="Preview generated from this experiment’s actual measurements and result" onClose={() => setReportExperiment(null)} wide className="report-modal">
    <div className="report-toolbar"><span><FlaskConical size={15} />Lumen report · {new Date(saved.createdAt).toLocaleDateString()}</span><div><button className="button button-secondary" onClick={() => window.print()}><Printer size={16} />Print</button><button className="button button-primary" onClick={download} disabled={downloading}><Download size={16} />{downloading ? 'Preparing PDF…' : 'Download PDF'}</button></div></div>
    <article className="report-document">
      <header className="report-document-header"><div><span>LUMEN</span><small>VIRTUAL SCIENCE LAB / CHEMISTRY</small></div><div><strong>LABORATORY REPORT</strong><span>{saved.id.slice(0, 12).toUpperCase()}</span></div></header>
      <div className="report-document-title"><span>EXPERIMENT TITLE</span><h1>{saved.title}</h1><p>Generated {new Date(saved.createdAt).toLocaleString()} · Virtual educational simulation</p></div>
      {blocked && <div className="danger-callout"><TriangleAlert size={18} /><div><strong>Safety interlock activated</strong><p>No reaction was simulated and no products were generated.</p></div></div>}
      <section><h2>1. Objective</h2><p>{experiment?.objective ?? 'Open-ended investigation using the Lumen validated chemistry reaction model.'}</p></section>
      <section><h2>2. Primary vessel materials & measured quantities</h2><div className="report-materials"><div className="report-table-head"><span>Reagent</span><span>Measurement</span><span>Amount (mol)</span></div>{saved.reagents.map((reagent, index) => {
        const chemical = getChemical(reagent.chemicalId); let moles = '—'; try { moles = molesForReagent(reagent).toFixed(6); } catch { /* no-op */ }
        return <div key={reagent.uid}><span><b>{String.fromCharCode(65 + index)}</b><strong>{chemical.name}</strong><small>{chemical.formula}</small></span><span>{reagent.amount} {reagent.unit}{chemical.form === 'solution' ? ` · ${reagent.concentration} mol/L` : ''}</span><span>{moles}</span></div>;
      })}</div><p className="report-meta">Vessel: {saved.vessel} · Initial temperature: {saved.initialTemperatureC} °C · Pressure: 101.325 kPa</p></section>
      <section><h2>3. Virtual procedure</h2>{blocked ? <p>The safety interlock blocked this mixture. No handling or synthesis procedure is provided.</p> : <><p className="report-meta">Virtual steps only — not a real-world handling protocol.</p>{experiment ? <ol>{experiment.procedure.map((step, index) => <li key={index}>{step}</li>)}</ol> : <ol><li>Measured the listed reagents and entered their quantities into the virtual vessel.</li><li>Combined the reagents and ran the validated reaction rules.</li><li>Inspected species, equations, pH, and scientific calculations.</li></ol>}</>}</section>
      <section><h2>4. Observations</h2>{result?.steps.length ? result.steps.map((step, index) => <p key={step.rule.id}><strong>Step {index + 1}:</strong> {step.rule.observation}</p>) : <p>{result?.message ?? 'Draft saved before the simulation was run. No observation is claimed.'}</p>}</section>
      <section><h2>5. Chemical equations</h2><div className="report-equations">{result?.overallEquation && <div><span>OVERALL</span><code>{result.overallEquation}</code></div>}{result?.steps.length ? result.steps.map((step, index) => <div key={step.rule.id}><span>STEP {index + 1}</span><code>{formatEquation(step.rule)}</code></div>) : <p>No validated reaction equation was generated.</p>}</div></section>
      <section><h2>6. Calculations</h2>{result ? <div className="report-calculations">{result.steps.map((step, index) => <div key={step.rule.id}><span>Step {index + 1} extent</span><code>ξ = {step.extent.toFixed(7)} mol</code><small>Limiting: {limitingReagentIds(step).map((id) => getChemical(id).formula).join(' + ')}{limitingReagentIds(step).length > 1 ? ' (exact stoichiometric ratio)' : ''} · Energy: {step.energyKJ.toFixed(5)} kJ</small></div>)}<div><span>Total mass / volume</span><code>{result.totalMassG.toFixed(3)} g · {result.totalVolumeML.toFixed(2)} mL</code></div><div><span>Temperature</span><code>{result.temperatureC.toFixed(2)} °C ({result.temperatureChangeC >= 0 ? '+' : ''}{result.temperatureChangeC.toFixed(3)} °C)</code></div><div><span>pH (25 °C reference)</span><code>{result.pH == null ? 'Not calculated' : result.pH.toFixed(4)}</code><small>{result.phModel}</small></div><div><span>Ideal-gas volume</span><code>{result.gasVolumeML.toFixed(2)} mL</code></div></div> : <p>No calculations yet. Run the simulation before generating a final report.</p>}</section>
      <section><h2>7. Results</h2>{result?.products.length ? <div className="report-products">{result.products.map((product) => { const chemical = getChemical(product.chemicalId); return <div key={product.chemicalId}><strong>{chemical.name} <span>{chemical.formula}</span></strong><code>{product.moles.toFixed(6)} mol · {product.mass.toFixed(4)} g · {product.state}</code></div>; })}</div> : <p>No new products were assigned by the validated model.</p>}</section>
      <section><h2>8. Scientific explanation</h2>{result?.steps.length ? result.steps.map((step) => <p key={step.rule.id}>{step.rule.explanation}</p>) : <p>{experiment?.explanation ?? 'No validated reaction rule matched this mixture. This does not prove that no reaction can occur.'}</p>}</section>
      <section><h2>9. Conclusion</h2><p>{blocked ? 'The mixture was blocked by a safety interlock. No reaction was simulated and no products were generated.' : result?.hasReaction ? `${result.steps.length} validated reaction step(s) completed. Limiting-reagent stoichiometry determined the theoretical products. Interpret numerical results with the stated model limitations.` : 'No validated reaction was found for the entered conditions. No products were invented.'}</p></section>
      <section className="report-safety"><h2><ShieldCheck size={16} />10. Safety & model limitations</h2>{experiment && <p>{experiment.safety}</p>}{result?.steps.map((step) => <p key={step.rule.id}>• {step.rule.safety}</p>)}<p>This virtual environment does not imply that any experiment is safe to perform in a real laboratory. Real work requires institutional risk assessment, training, PPE, ventilation, and supervision.</p>{result?.warnings.map((warning, index) => <p key={index}>• {warning}</p>)}<p>Data and calculations are educational approximations unless explicitly identified as balanced stoichiometry. Missing simulations are not replaced with fabricated predictions.</p></section>
      {saved.secondaryVessel?.reagents.length ? <section className="report-secondary-vessel"><h2>11. Secondary vessel record</h2><p className="report-meta">Sections 2–10 describe the primary vessel only. This separate record does not merge the two mixtures or their results. Any inter-vessel aliquot used a uniform-mixture approximation; settling, phase separation, and post-reaction species reconstruction are not simulated.</p><div className="report-materials"><div className="report-table-head"><span>Reagent</span><span>Measurement</span><span>Amount (mol)</span></div>{saved.secondaryVessel.reagents.map((reagent, index) => { const chemical = getChemical(reagent.chemicalId); let moles = '—'; try { moles = molesForReagent(reagent).toFixed(6); } catch { /* no-op */ } return <div key={reagent.uid}><span><b>{String.fromCharCode(65 + index)}</b><strong>{chemical.name}</strong><small>{chemical.formula}</small></span><span>{reagent.amount} {reagent.unit}{chemical.form === 'solution' ? ` · ${reagent.concentration} mol/L` : ''}</span><span>{moles}</span></div>; })}</div><p className="report-meta">Vessel: {saved.secondaryVessel.vessel} · Initial temperature: {saved.secondaryVessel.initialTemperatureC ?? saved.initialTemperatureC} °C</p>{saved.secondaryVessel.result ? <><p><strong>Result:</strong> {saved.secondaryVessel.result.message}</p><p>pH: {saved.secondaryVessel.result.pH?.toFixed(4) ?? 'not calculated'} · Temperature: {saved.secondaryVessel.result.temperatureC.toFixed(2)} °C · Validated steps: {saved.secondaryVessel.result.steps.length}</p>{saved.secondaryVessel.result.overallEquation && <p><strong>Equation:</strong> {saved.secondaryVessel.result.overallEquation}</p>}{saved.secondaryVessel.result.warnings.map((warning, index) => <p key={index}>• {warning}</p>)}</> : <p>No secondary-vessel result was saved. No observation or calculation is claimed.</p>}</section> : null}
      <footer className="report-document-footer"><span>Lumen Virtual Science Lab · Educational simulation</span><span>{language === 'bn' ? 'বাংলা ইন্টারফেস উপলব্ধ' : 'English scientific report'}</span></footer>
    </article>
    <div className="report-pdf-note">Direct PDF download uses English scientific notation for font compatibility. Print supports the on-screen Unicode notation.</div>
  </Modal>;
}
