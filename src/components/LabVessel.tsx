import { useId, type CSSProperties } from 'react';
import { massForReagent, mixColors, volumeForReagent } from '../chemistry/engine';
import { getChemical } from '../data/chemicals';
import { useApp } from '../lib/AppContext';
import { vesselCapacities } from '../lib/reagents';
import type { EquipmentId, Reagent, SimulationResult } from '../types/chemistry';

interface LabVesselProps {
  vessel: EquipmentId;
  reagents: Reagent[];
  result: SimulationResult | null;
  isMixing: boolean;
  stirring: boolean;
  activeTool: EquipmentId;
  initialTemperatureC: number;
}

export function LabVessel({ vessel, reagents, result, isMixing, stirring, activeTool, initialTemperatureC }: LabVesselProps) {
  const { t } = useApp();
  const rawId = useId();
  const id = rawId.replace(/:/g, '');
  const capacity = vesselCapacities[vessel] ?? 250;
  const volume = result?.totalVolumeML ?? reagents.reduce((sum, reagent) => sum + volumeForReagent(reagent), 0);
  const mass = result?.totalMassG ?? reagents.reduce((sum, reagent) => sum + massForReagent(reagent), 0);
  const color = result?.solutionColor ?? mixColors(reagents);
  // Use one linear volume scale for liquid and graduations; never exaggerate small amounts.
  const fill = volume > 0 ? Math.min(1, volume / capacity) : 0;
  const geometries: Record<string, { bottom: number; top: number; clip: string; outer: string; rim: string }> = {
    beaker: { bottom: 283, top: 46, clip: 'M116 46 H284 V261 Q284 283 262 283 H138 Q116 283 116 261 Z', outer: 'M116 46 V261 Q116 283 138 283 H262 Q284 283 284 261 V46', rim: 'M106 46 H294' },
    flask: { bottom: 283, top: 34, clip: 'M166 34 H234 V116 L300 254 Q312 283 278 283 H122 Q88 283 100 254 L166 116 Z', outer: 'M166 34 V116 L100 254 Q88 283 122 283 H278 Q312 283 300 254 L234 116 V34', rim: 'M156 34 H244' },
    'test-tube': { bottom: 288, top: 38, clip: 'M158 38 H242 V250 Q242 288 200 288 Q158 288 158 250 Z', outer: 'M158 38 V250 Q158 288 200 288 Q242 288 242 250 V38', rim: 'M148 38 H252' },
    cylinder: { bottom: 290, top: 30, clip: 'M140 30 H260 V280 Q260 290 250 290 H150 Q140 290 140 280 Z', outer: 'M140 30 V280 Q140 290 150 290 H250 Q260 290 260 280 V30', rim: 'M130 30 H270' },
  };
  const geometry = geometries[vessel] ?? geometries.beaker;
  const liquidY = geometry.bottom - fill * (geometry.bottom - 72);
  const precipitateRule = result?.steps.slice().reverse().find((step) => step.rule.precipitateColor || step.rule.depositionColor)?.rule;
  const precipitateColor = precipitateRule?.precipitateColor ?? precipitateRule?.depositionColor ?? '#ecece4';
  const solidReagents = reagents.filter((reagent) => getChemical(reagent.chemicalId).form === 'solid' && (!result || result.finalSpecies.some((species) => species.chemicalId === reagent.chemicalId && species.moles > 0)));
  const toolReadout = activeTool === 'thermometer' ? `${(result?.temperatureC ?? initialTemperatureC).toFixed(1)} °C`
    : activeTool === 'ph-meter' ? (result?.pH === null || result?.pH === undefined ? 'pH —' : `pH ${result.pH.toFixed(2)}`)
      : activeTool === 'balance' ? `${mass.toFixed(2)} g`
        : activeTool === 'burner' ? (initialTemperatureC > 25 ? `Heating · ${initialTemperatureC} °C` : 'Burner off')
          : activeTool === 'dropper' ? 'Indicator dropper ready' : activeTool === 'stirrer' ? (stirring ? 'Stirring · visual only' : 'Stirrer off') : '';
  return (
    <div className={`vessel-stage vessel-${vessel} ${isMixing ? 'is-mixing' : ''}`}>
      <div className="stage-caption"><span><i className={result ? 'live' : ''} />{isMixing ? 'REACTION IN PROGRESS' : result ? 'LIVE VESSEL' : 'REACTION CHAMBER'}</span><small>{capacity} mL max{(vessel === 'beaker' || vessel === 'cylinder') ? ` · ${vessel === 'cylinder' ? '20 mL marks' : 'approximate marks'}` : ''}</small></div>
      {toolReadout && <div className={`tool-readout tool-${activeTool}`}><span>{activeTool.replace('-', ' ')}</span><strong>{toolReadout}</strong></div>}
      <svg className="lab-vessel-svg" viewBox="0 0 400 340" role="img" aria-label={`${vessel} containing ${volume.toFixed(1)} millilitres of reaction mixture`}>
        <defs>
          <linearGradient id={`glass-${id}`} x1="0" x2="1"><stop offset="0" stopColor="#ffffff" stopOpacity=".58" /><stop offset=".45" stopColor="#dceae7" stopOpacity=".08" /><stop offset=".8" stopColor="#ffffff" stopOpacity=".42" /><stop offset="1" stopColor="#b7cdca" stopOpacity=".2" /></linearGradient>
          <linearGradient id={`liquid-${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".72" /><stop offset="1" stopColor={color} stopOpacity=".94" /></linearGradient>
          <linearGradient id={`shine-${id}`} x1="0" x2="1"><stop offset="0" stopColor="#fff" stopOpacity=".7" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
          <clipPath id={`clip-${id}`}><path d={geometry.clip} /></clipPath>
          <filter id={`shadow-${id}`} x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="7" stdDeviation="7" floodColor="#173c38" floodOpacity=".14" /></filter>
        </defs>
        <ellipse cx="200" cy="307" rx="112" ry="13" fill="#173c38" opacity=".09" />
        <path d="M45 307 H355" stroke="#b8c8c4" strokeWidth="2" /><path d="M70 312 H330" stroke="#d8e2df" strokeWidth="2" />
        {activeTool === 'burner' && initialTemperatureC > 25 && <g className="burner-group">
          <path d="M135 302 L155 274 M265 302 L245 274 M200 307 V277" stroke="#607571" strokeWidth="4" />
          <path d="M145 275 H255" stroke="#71847f" strokeWidth="5" /><path d="M155 270 H245" stroke="#b5c2be" strokeWidth="2" strokeDasharray="4 3" />
          <path className="flame" d="M200 304 C177 291 190 278 201 263 C200 279 218 282 211 296 C208 302 204 304 200 304Z" fill="#5b9fd6" opacity=".9" />
          <path className="flame-inner" d="M201 301 C192 293 198 286 203 278 C203 287 211 291 207 298Z" fill="#d7f2ff" />
        </g>}
        <g filter={`url(#shadow-${id})`}>
          <path d={geometry.clip} fill={`url(#glass-${id})`} stroke="#8fa9a5" strokeWidth="2.2" strokeLinejoin="round" />
          {fill > 0 && <g clipPath={`url(#clip-${id})`}>
            <rect x="80" y={liquidY} width="240" height={geometry.bottom - liquidY + 10} fill={`url(#liquid-${id})`} className="liquid-body" />
            <ellipse cx="200" cy={liquidY} rx="100" ry="8" fill={color} opacity=".82" className="liquid-surface" />
            <path d={`M90 ${liquidY} Q145 ${liquidY - 5} 200 ${liquidY} T310 ${liquidY}`} fill="none" stroke="#ffffff" strokeOpacity=".65" strokeWidth="2" className="liquid-wave" />
            <rect x="80" y={liquidY} width="240" height={geometry.bottom - liquidY + 10} fill={`url(#shine-${id})`} opacity=".18" />
            {result && result.gasMoles > 0 && <g className="bubble-field">{Array.from({ length: 13 }, (_, index) => {
              const style = { '--delay': `${(index % 6) * -0.43}s`, '--duration': `${1.7 + (index % 4) * 0.35}s` } as CSSProperties;
              return <circle key={index} className="reaction-bubble" style={style} cx={145 + (index * 37) % 115} cy={geometry.bottom - 12 - (index % 3) * 8} r={2.5 + (index % 4)} fill="#fff" stroke={color} strokeWidth="1" />;
            })}</g>}
            {result && result.precipitateMoles > 0 && <g className="precipitate-layer">
              <path d={`M105 ${geometry.bottom - 3} Q145 ${geometry.bottom - 25} 185 ${geometry.bottom - 13} Q230 ${geometry.bottom - 32} 295 ${geometry.bottom - 3} V310 H105Z`} fill={precipitateColor} opacity=".92" />
              {Array.from({ length: 12 }, (_, index) => <circle key={index} cx={130 + (index * 29) % 145} cy={geometry.bottom - 7 - (index % 3) * 4} r={2 + (index % 3)} fill={precipitateColor} stroke="#ffffff" strokeOpacity=".35" />)}
            </g>}
          </g>}
          {solidReagents.slice(0, 2).map((reagent, reagentIndex) => {
            const chemical = getChemical(reagent.chemicalId);
            return <g key={reagent.uid} className="solid-reagent">{Array.from({ length: 4 }, (_, index) => <path key={index} d={`M${165 + reagentIndex * 35 + index * 10} ${geometry.bottom - 7 - (index % 2) * 7} l7 -5 8 5 -2 8 -11 1Z`} fill={chemical.color} stroke="#6f7f7c" strokeWidth=".7" />)}</g>;
          })}
          <path d={geometry.outer} fill="none" stroke="#f8ffff" strokeOpacity=".85" strokeWidth="3" strokeLinecap="round" />
          <path d={geometry.outer} fill="none" stroke="#88a39f" strokeOpacity=".8" strokeWidth="1.4" strokeLinecap="round" />
          <path d={geometry.rim} stroke="#89a29e" strokeWidth="3" strokeLinecap="round" /><path d={geometry.rim} stroke="#f7ffff" strokeWidth="1.2" strokeLinecap="round" transform="translate(0 -2)" />
          <path d="M135 65 V245" stroke="#fff" strokeOpacity=".55" strokeWidth="5" strokeLinecap="round" className="glass-shine" />
        </g>
        {(vessel === 'beaker' || vessel === 'cylinder') && <g className="graduations" stroke="var(--muted)" strokeWidth="1.2">{[0, 0.2, 0.4, 0.6, 0.8, 1].map((mark) => {
          const y = geometry.bottom - mark * (geometry.bottom - 72);
          return <g key={mark}><path d={`M${vessel === 'cylinder' ? 225 : 249} ${y} h${vessel === 'cylinder' ? 25 : 22}`} /><text x={vessel === 'cylinder' ? 215 : 238} y={y + 3} textAnchor="end" fill="var(--muted)" stroke="var(--panel)" strokeWidth="2.5" paintOrder="stroke" strokeLinejoin="round" fontSize="10">{Math.round(capacity * mark)}</text></g>;
        })}<text x={vessel === 'cylinder' ? 215 : 238} y="64" textAnchor="end" fill="var(--muted)" stroke="var(--panel)" strokeWidth="2.5" paintOrder="stroke" strokeLinejoin="round" fontSize="9">mL</text></g>}
        {stirring && <g className="stirring-rod"><path d="M255 66 L211 258" stroke="#8ca9a4" strokeWidth="5" strokeLinecap="round" /><path d="M255 66 L211 258" stroke="#f5ffff" strokeWidth="2" strokeLinecap="round" /></g>}
        {activeTool === 'thermometer' && <g className="thermometer-tool"><path d="M246 75 V251" stroke="#e8efed" strokeWidth="9" strokeLinecap="round" /><path d="M246 75 V251" stroke="#8ca29e" strokeWidth="1.5" /><path d="M246 135 V251" stroke="#e56c5c" strokeWidth="4" strokeLinecap="round" /><circle cx="246" cy="256" r="8" fill="#e56c5c" />{[0, 1, 2, 3, 4].map((mark) => <path key={mark} d={`M246 ${105 + mark * 25} h9`} stroke="#6f8580" />)}</g>}
        {activeTool === 'ph-meter' && <g className="ph-probe"><path d="M154 70 V238" stroke="#e9f0ee" strokeWidth="10" strokeLinecap="round" /><path d="M154 70 V238" stroke="#6f8580" strokeWidth="2" /><path d="M154 70 C154 40 265 40 285 70" fill="none" stroke="#526d68" strokeWidth="3" /><rect x="267" y="62" width="76" height="48" rx="8" fill="#173c38" /><text x="305" y="91" textAnchor="middle" fill="#c7f36b" fontSize="16" fontFamily="monospace">{result?.pH == null ? '—' : result.pH.toFixed(2)}</text></g>}
        {(isMixing || activeTool === 'dropper') && <g className="dropper-tool"><path d="M200 4 V54" stroke="#607d77" strokeWidth="8" strokeLinecap="round" /><path d="M200 45 V76" stroke="#d9e8e4" strokeWidth="5" /><path d="M194 13 H206" stroke="#eff8f5" strokeWidth="3" />{(isMixing || activeTool === 'dropper') && <path className="falling-drop" d="M200 82 C190 94 193 101 200 101 C207 101 210 94 200 82Z" fill={color} stroke="#7ca59c" />}</g>}
        {!reagents.length && <g className="empty-vessel-message"><path d="M185 157 h30 M200 142 v30" stroke="var(--muted)" strokeWidth="2" strokeLinecap="round" /><text x="200" y="202" textAnchor="middle" fill="var(--muted)" fontSize="13" fontFamily="DM Sans, sans-serif">Add a chemical to begin</text><text x="200" y="221" textAnchor="middle" fill="var(--muted)" fontSize="10" fontFamily="DM Sans, sans-serif">Choose from the inventory</text></g>}
      </svg>
      <div className="stage-footer"><span>{t('volume')}<strong>{volume.toFixed(1)} <small>mL</small></strong></span><span>{t('temperature')}<strong>{(result?.temperatureC ?? initialTemperatureC).toFixed(1)} <small>°C</small></strong></span><span>pH<strong>{result?.pH == null ? '—' : result.pH.toFixed(2)}</strong></span></div>
    </div>
  );
}
