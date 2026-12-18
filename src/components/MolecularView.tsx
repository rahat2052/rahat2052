import { getChemical } from '../data/chemicals';
import { formatEquation } from '../data/reactions';
import type { SimulationResult } from '../types/chemistry';

function Water({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`} className="molecule-pop"><circle cx="0" cy="0" r="12" fill="#b94f42" /><circle cx="-10" cy="-9" r="6" fill="#f7faf9" stroke="#6c8983" /><circle cx="10" cy="-9" r="6" fill="#f7faf9" stroke="#6c8983" /><text x="0" y="4" textAnchor="middle" fontSize="9" fill="#fff">O</text></g>;
}
function Ion({ x, y, label, color, small = false }: { x: number; y: number; label: string; color: string; small?: boolean }) {
  return <g transform={`translate(${x} ${y})`} className="ion-float"><circle r={small ? 10 : 14} fill={color} stroke="#fff" strokeOpacity=".8" /><text y="3.5" textAnchor="middle" fontSize={label.length > 3 ? 7 : 9} fontWeight="700" fill="#fff">{label}</text></g>;
}
function FormulaNode({ x, y, formula, product = false, width = 94 }: { x: number; y: number; formula: string; product?: boolean; width?: number }) {
  return <g className="molecule-pop"><rect x={x} y={y} width={width} height="38" rx="9" fill={product ? '#e0efe9' : '#fff'} stroke={product ? '#6c8983' : '#6c8983'} /><text x={x + width / 2} y={y + 24} textAnchor="middle" fontSize="11" fill="#315d55">{formula}</text></g>;
}

export function MolecularView({ result, level }: { result: SimulationResult; level: 'molecular' | 'atomic' }) {
  const rule = result.steps[result.steps.length - 1]?.rule;
  if (!rule) return <div className="molecular-empty">Run a validated reaction to inspect a particle-level schematic.</div>;
  const type = rule.type.toLowerCase();
  const neutralization = type.includes('neutralization') || type.includes('acid–base') || type.includes('salt formation');
  const precipitation = type.includes('precipitation');
  const redox = type.includes('redox') || type.includes('displacement');
  const gas = result.gasMoles > 0;
  const strongIonPair = ['hcl-naoh', 'hcl-koh', 'hno3-naoh', 'hno3-koh', 'h2so4-naoh-step1'].includes(rule.id);
  const waterFormed = rule.products.some((item) => item.id === 'h2o');
  const otherProducts = rule.products.filter((item) => item.id !== 'h2o');
  const precipitate = rule.products.find((item) => (item.state ?? getChemical(item.id).state) === 'solid') ?? rule.products[0];
  const spectator = rule.products.find((item) => item.id !== precipitate?.id);
  const gasProduct = result.products.find((product) => product.isGas);
  const gasFormula = gasProduct ? getChemical(gasProduct.chemicalId).formula : 'Gas';
  const copperSystem = rule.id.includes('cuso4');
  return (
    <div className="molecular-view">
      <svg viewBox="0 0 310 250" role="img" aria-label={`${level} schematic for ${formatEquation(rule, false)}`}>
        <defs><marker id="molecule-arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6Z" fill="#6c8983" /></marker><linearGradient id="molecule-bg" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#f2f8f6" /><stop offset="1" stopColor="#e6f0ed" /></linearGradient></defs>
        <rect x="1" y="1" width="308" height="248" rx="14" fill="url(#molecule-bg)" stroke="#d8e5e1" />
        <text x="18" y="24" fontSize="9" fill="#596d67" letterSpacing="1.2">{level === 'atomic' ? 'ATOMIC / IONIC SCHEMATIC' : 'MOLECULAR SCHEMATIC'}</text>
        <text x="292" y="24" textAnchor="end" fontSize="8" fill="#596d67">NOT TO SCALE</text>
        {neutralization && <>
          <text x="70" y="48" textAnchor="middle" fontSize="10" fill="#596d67">Reactant species</text><text x="238" y="48" textAnchor="middle" fontSize="10" fill="#596d67">After mixing</text>
          {strongIonPair ? <><Ion x={45} y={82} label="H⁺" color="#2f6f9f" /><Ion x={82} y={112} label="H⁺" color="#2f6f9f" small /><Ion x={48} y={150} label="OH⁻" color="#9a5b24" /><Ion x={89} y={176} label="OH⁻" color="#9a5b24" small /></> : rule.reactants.slice(0, 2).map((item, index) => <FormulaNode key={item.id} x={22} y={76 + index * 58} formula={getChemical(item.id).formula} width={91} />)}
          <path d="M118 128 H174" stroke="#6c8983" strokeWidth="2" markerEnd="url(#molecule-arrow)" strokeDasharray={level === 'atomic' ? '4 3' : undefined} />
          {level === 'atomic' && <><path className="electron-path" d="M62 75 Q135 42 198 82" fill="none" stroke="#2f6f9f" strokeWidth="1.5" strokeDasharray="4 3" /><circle className="moving-proton" r="5" fill="#2f6f9f" /><text x="133" y="57" fontSize="8" fill="#2f6f9f">proton transfer</text></>}
          {waterFormed && <><Water x={215} y={82} /><Water x={256} y={119} scale={0.85} /><Water x={207} y={151} scale={0.9} /></>}
          {otherProducts.slice(0, 2).map((item, index) => <FormulaNode key={item.id} x={190} y={waterFormed ? 183 + index * 28 : 91 + index * 55} formula={`${getChemical(item.id).formula}(aq)`} product width={102} />)}
          {rule.id === 'hcl-naoh' && <><Ion x={42} y={224} label="Na⁺" color="#6f558f" small /><Ion x={82} y={224} label="Cl⁻" color="#397a55" small /><text x={105} y={228} fontSize="8" fill="#596d67">spectators</text></>}
          <text x="238" y="239" textAnchor="middle" fontSize="8" fill="#52716a">{waterFormed ? 'Water + dissolved product' : 'Dissolved salt product'}</text>
        </>}
        {precipitation && !neutralization && <>
          <text x="66" y="49" textAnchor="middle" fontSize="10" fill="#596d67">Dissolved reactants</text><text x="231" y="49" textAnchor="middle" fontSize="10" fill="#596d67">Solid + spectators</text>
          {rule.id === 'agno3-nacl' ? <><Ion x={42} y={86} label="Ag⁺" color="#556aa8" /><Ion x={83} y={119} label="Cl⁻" color="#397a55" /><Ion x={43} y={157} label="Ag⁺" color="#556aa8" small /><Ion x={86} y={190} label="Cl⁻" color="#397a55" small /></> : rule.reactants.slice(0, 2).map((item, index) => <FormulaNode key={item.id} x={20} y={82 + index * 62} formula={getChemical(item.id).formula} width={94} />)}
          <path d="M116 128 H163" stroke="#6c8983" strokeWidth="2" markerEnd="url(#molecule-arrow)" />
          <g className="lattice-form">{[0, 1, 2].map((row) => [0, 1, 2].map((column) => {
            const first = rule.id === 'agno3-nacl' ? 'Ag⁺' : 'Cu²⁺';
            const second = rule.id === 'agno3-nacl' ? 'Cl⁻' : 'OH⁻';
            const positive = (row + column) % 2 === 0;
            return <Ion key={`${row}-${column}`} x={194 + column * 32 + (row % 2) * 8} y={82 + row * 34} label={positive ? first : second} color={positive ? (rule.id === 'agno3-nacl' ? '#556aa8' : '#2f6f9f') : (rule.id === 'agno3-nacl' ? '#397a55' : '#9a5b24')} small />;
          }))}</g>
          {spectator && <FormulaNode x={185} y={197} formula={`${getChemical(spectator.id).formula}(aq)`} width={108} />}
          <text x="226" y="242" textAnchor="middle" fontSize="9" fill="#52716a">{precipitate ? `${getChemical(precipitate.id).formula}(s) · low solubility` : 'Solid formed'}</text>
        </>}
        {redox && !precipitation && <>
          <text x="73" y="49" textAnchor="middle" fontSize="10" fill="#596d67">Metal surface</text><text x="230" y="49" textAnchor="middle" fontSize="10" fill="#596d67">Ion in solution</text>
          <g>{[0, 1, 2, 3].map((index) => <circle key={index} cx={42 + (index % 2) * 35} cy={86 + Math.floor(index / 2) * 35} r="15" fill="#6c8983" stroke="#e7efec" />)}<text x="60" y="165" textAnchor="middle" fontSize="10" fill="#596d67">{rule.reactants[0] ? getChemical(rule.reactants[0].id).formula : 'Metal'}(s)</text></g>
          <Ion x={231} y={105} label={copperSystem ? 'Cu²⁺' : 'H⁺'} color={copperSystem ? '#2f6f9f' : '#9a5b24'} /><Ion x={263} y={151} label={copperSystem ? 'Cu²⁺' : 'H⁺'} color={copperSystem ? '#2f6f9f' : '#9a5b24'} small />
          {level === 'atomic' ? <><path d="M93 91 Q160 35 215 91" fill="none" stroke="#765414" strokeWidth="2" strokeDasharray="5 3" markerEnd="url(#molecule-arrow)" /><circle className="moving-electron" r="5" fill="#765414" /><text x="151" y="54" fontSize="9" fill="#765414">electron transfer</text><text x="155" y="202" textAnchor="middle" fontSize="9" fill="#596d67">Oxidation + reduction</text></> : <><path d="M112 128 H176" stroke="#6c8983" strokeWidth="2" markerEnd="url(#molecule-arrow)" /><Ion x={220} y={199} label={copperSystem ? 'Cu' : gasFormula} color={copperSystem ? '#8f4f32' : '#4f7470'} /><text x="248" y="203" fontSize="9" fill="#596d67">{copperSystem ? 'deposited' : 'gas formed'}</text></>}
        </>}
        {gas && !neutralization && !redox && <>
          <Ion x={55} y={92} label="H⁺" color="#2f6f9f" /><Ion x={91} y={137} label="H⁺" color="#2f6f9f" /><path d="M120 128 H169" stroke="#6c8983" strokeWidth="2" markerEnd="url(#molecule-arrow)" />
          {[0, 1, 2].map((index) => <g key={index} className="gas-molecule" style={{ animationDelay: `${index * -0.7}s` }}><Ion x={211 + index * 25} y={177 - index * 42} label={gasFormula} color="#4f7470" small /></g>)}
          <text x="230" y="224" textAnchor="middle" fontSize="9" fill="#596d67">{gasFormula} bubbles escape</text>
        </>}
        {!neutralization && !precipitation && !redox && !gas && <>
          <text x="155" y="62" textAnchor="middle" fontSize="10" fill="#596d67">Structured reaction scheme</text>
          {rule.reactants.slice(0, 2).map((item, index) => <FormulaNode key={item.id} x={28} y={91 + index * 55} formula={getChemical(item.id).formula} width={91} />)}
          <path d="M130 128 H174" stroke="#6c8983" strokeWidth="2" markerEnd="url(#molecule-arrow)" />
          {rule.products.slice(0, 2).map((item, index) => <FormulaNode key={item.id} x={187} y={91 + index * 55} formula={getChemical(item.id).formula} product width={95} />)}
          <text x="155" y="224" textAnchor="middle" fontSize="9" fill="#596d67">Exact molecular dynamics are not simulated</text>
        </>}
      </svg>
      <div className="molecular-legend"><span><i className="legend-reactant" />Reactant species</span><span><i className="legend-product" />Product species</span></div>
      <p className="model-disclaimer">Educational schematic only. Particle count, spacing, motion, and timing are not quantitative molecular dynamics.</p>
    </div>
  );
}
