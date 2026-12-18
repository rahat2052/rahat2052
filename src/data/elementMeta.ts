import type { ElementData } from '../types/chemistry';

/** Concise educational applications, not handling instructions. */
const uses: Record<string, string> = {
  H: 'Ammonia production, fuel cells, petroleum refining, and hydrogenation.',
  He: 'Cryogenics, leak detection, balloons, and inert shielding gas.',
  Li: 'Rechargeable batteries, ceramics, lubricating greases, and medicine.',
  Be: 'Aerospace alloys, X-ray windows, and precision instruments.',
  B: 'Borosilicate glass, detergents, fertilizers, and semiconductor doping.',
  C: 'Steels, fuels, carbon materials, and the molecular basis of life.',
  N: 'Fertilizers, ammonia, nitric acid, and inert atmospheres.',
  O: 'Respiration, steelmaking, water treatment, and medical oxygen.',
  F: 'Fluoropolymers, fluoride dental products, and specialist oxidizers.',
  Ne: 'Signage, lasers, vacuum tubes, and cryogenic refrigeration.',
  Na: 'Salt chemistry, vapour lamps, heat transfer, and chemical synthesis.',
  Mg: 'Lightweight alloys, fireworks, supplements, and magnesium compounds.',
  Al: 'Packaging, construction, transportation, and electrical conductors.',
  Si: 'Semiconductors, solar cells, glass, silicones, and concrete.',
  P: 'Fertilizers, phosphates, detergents, and specialist alloys.',
  S: 'Sulfuric acid, fertilizers, rubber vulcanization, and fungicides.',
  Cl: 'Water treatment, PVC, disinfectants, and chloride chemicals.',
  Ar: 'Welding shielding, incandescent lighting, and inert atmospheres.',
  K: 'Fertilizers, specialty glass, soaps, and potassium salts.',
  Ca: 'Cement, lime, steelmaking, nutrition, and calcium compounds.',
  Sc: 'Aerospace alloys, metal-halide lamps, and solid-oxide fuel cells.',
  Ti: 'Aerospace alloys, medical implants, and titanium-dioxide pigments.',
  V: 'High-strength steel alloys, catalysts, and redox-flow batteries.',
  Cr: 'Stainless steel, corrosion-resistant plating, and pigments.',
  Mn: 'Steel alloys, alkaline batteries, and manganese fertilizers.',
  Fe: 'Steel, construction, machinery, magnets, and biological oxygen transport.',
  Co: 'Superalloys, rechargeable batteries, catalysts, and pigments.',
  Ni: 'Stainless steel, batteries, catalysts, and corrosion-resistant alloys.',
  Cu: 'Electrical wiring, electronics, plumbing, alloys, and antimicrobial surfaces.',
  Zn: 'Galvanizing, batteries, brass, die-casting, and nutritional zinc.',
  Ga: 'Compound semiconductors, LEDs, lasers, and low-melting solders.',
  Ge: 'Fiber optics, infrared optics, and high-speed semiconductors.',
  As: 'Gallium-arsenide semiconductors and specialist alloys; highly regulated.',
  Se: 'Photocells, glass decolorizing, pigments, and nutritional supplements.',
  Br: 'Flame retardants, pharmaceuticals, dyes, and water treatment.',
  Kr: 'Specialty lighting, lasers, and insulated-window gas fills.',
  Rb: 'Atomic clocks, research, photocells, and specialty glass.',
  Sr: 'Fireworks, ferrite magnets, pigments, and strontium dental products.',
  Y: 'LED phosphors, lasers, superconductors, and ceramic stabilizers.',
  Zr: 'Nuclear-fuel cladding, ceramics, catalysts, and cubic zirconia.',
  Nb: 'High-strength steels, superconducting magnets, and aerospace alloys.',
  Mo: 'Steel alloys, catalysts, electrodes, and lubricants.',
  Tc: 'Tc-99m is widely used in diagnostic medical imaging.',
  Ru: 'Catalysts, electrical contacts, wear-resistant alloys, and electronics.',
  Rh: 'Catalytic converters, catalysts, optical instruments, and jewelry.',
  Pd: 'Catalytic converters, electronics, hydrogen purification, and jewelry.',
  Ag: 'Electronics, jewelry, photography, mirrors, and antimicrobial materials.',
  Cd: 'Rechargeable batteries, pigments, and coatings under strict regulation.',
  In: 'Touchscreens, flat-panel displays, solders, and semiconductors.',
  Sn: 'Solder, tin coatings, bronze, and float-glass production.',
  Sb: 'Flame retardants, lead alloys, semiconductors, and pigments.',
  Te: 'Solar cells, thermoelectric devices, and metal alloys.',
  I: 'Disinfectants, nutrition, contrast media, and organic synthesis.',
  Xe: 'Specialty lighting, laser media, anesthesia, and ion propulsion.',
  Cs: 'Atomic clocks, drilling fluids, photoelectric cells, and research.',
  Ba: 'Medical imaging with BaSO₄, drilling fluids, and vacuum getters.',
  La: 'Camera lenses, nickel-metal-hydride batteries, and catalysts.',
  Ce: 'Glass polishing, catalytic converters, phosphors, and lighter flints.',
  Pr: 'High-strength magnets, aircraft alloys, and glass colorants.',
  Nd: 'High-strength permanent magnets, lasers, and glass colorants.',
  Pm: 'Scientific research and specialist radioisotope applications.',
  Sm: 'Sm–Co magnets, lasers, and Sm-153 cancer-therapy research.',
  Eu: 'Red and blue phosphors, lasers, and neutron-absorbing alloys.',
  Gd: 'MRI contrast agents, neutron shielding, and phosphors.',
  Tb: 'Green phosphors, magnetostrictive alloys, and solid-state devices.',
  Dy: 'High-temperature magnets, laser materials, and nuclear control rods.',
  Ho: 'Lasers, specialty magnets, and spectrophotometer calibration.',
  Er: 'Fiber-optic amplifiers, lasers, and colored glass.',
  Tm: 'Portable X-ray sources, lasers, and scientific research.',
  Yb: 'Fiber lasers, atomic clocks, and specialty steel alloys.',
  Lu: 'PET detector crystals, catalysts, and research.',
  Hf: 'Nuclear control rods, superalloys, and microelectronics.',
  Ta: 'Capacitors, surgical implants, chemical equipment, and superalloys.',
  W: 'Cutting tools, lamp filaments, heavy alloys, and high-temperature parts.',
  Re: 'Jet-engine superalloys, catalysts, and specialist filaments.',
  Os: 'Instrument pivots, electrical contacts, and specialist catalysts.',
  Ir: 'Spark plugs, crucibles, catalysts, and corrosion-resistant alloys.',
  Pt: 'Catalysts, jewelry, laboratory equipment, and electronic contacts.',
  Au: 'Jewelry, electronics, investment, dentistry, and specialist coatings.',
  Hg: 'Fluorescent lamps, instruments, and dental amalgam where still permitted.',
  Tl: 'Specialist electronics and optics; use is tightly restricted by toxicity.',
  Pb: 'Lead–acid batteries and radiation shielding; many former uses are phased out.',
  Bi: 'Pharmaceuticals, cosmetics, pigments, and low-melting alloys.',
  Po: 'Antistatic devices, compact heat sources, and research under extreme controls.',
  At: 'Scientific research and investigated targeted alpha therapies.',
  Rn: 'Geological tracing and research; historically used in radiography.',
  Fr: 'Scientific research only because of extreme scarcity and radioactivity.',
  Ra: 'Historical luminescent paint and cancer therapy; now mainly research.',
  Ac: 'Research, neutron sources, and investigated targeted therapies.',
  Th: 'Nuclear-fuel research, high-temperature alloys, and historical gas mantles.',
  Pa: 'Scientific research with essentially no commercial applications.',
  U: 'Nuclear fuel, radioisotope production, and scientific research.',
  Np: 'Nuclear-science research and specialist neutron detection.',
  Pu: 'Radioisotope power systems and regulated nuclear research.',
  Am: 'Ionization smoke detectors, industrial gauges, and research.',
  Cm: 'Research, alpha-particle sources, and space-power investigations.',
  Bk: 'Scientific research and synthesis of heavier elements.',
  Cf: 'Neutron sources, reactor startup, and cancer-therapy research.',
};

const radioactive = new Set(['Tc', 'Pm', 'Po', 'At', 'Rn', 'Fr', 'Ra', 'Ac', 'Th', 'Pa', 'U', 'Np', 'Pu', 'Am', 'Cm', 'Bk', 'Cf', 'Es', 'Fm', 'Md', 'No', 'Lr', 'Rf', 'Db', 'Sg', 'Bh', 'Hs', 'Mt', 'Ds', 'Rg', 'Cn', 'Nh', 'Fl', 'Mc', 'Lv', 'Ts', 'Og']);

export function elementUses(element: ElementData): string {
  return uses[element.symbol] ?? 'Scientific research only; produced in extremely small quantities with no established commercial use.';
}

export function elementSafety(element: ElementData): string {
  const symbol = element.symbol;
  const specific: Record<string, string> = {
    H: 'Extremely flammable. Hydrogen can form explosive mixtures with air or oxidizers; leaks, ventilation, ignition control, and pressure hazards require trained institutional controls.',
    O: 'A powerful oxidizer that greatly accelerates combustion. Oil, grease, and incompatible materials can create severe fire hazards, especially under pressure.',
    N: 'An asphyxiant that can displace oxygen without warning. High-pressure gas and cryogenic liquid introduce additional pressure and cold-burn hazards.',
    P: 'Hazard depends strongly on allotrope: white phosphorus is highly toxic and pyrophoric. Dust, burns, and exposure require specialist controls; never infer safety from the element name alone.',
    S: 'Dust can irritate and may be combustible; molten sulfur causes severe burns. Compound-specific hazards, including sulfides and sulfur oxides, must be assessed separately.',
  };
  if (specific[symbol]) return specific[symbol];
  if (radioactive.has(symbol)) return 'Radioactive. Specialist licensing, shielding, contamination control, and institutional oversight are required. Chemical toxicity may also be severe.';
  if (['Li', 'Na', 'K', 'Rb', 'Cs'].includes(symbol)) return 'Reacts vigorously with water and can ignite. Real handling requires inert conditions, suitable PPE, and trained supervision.';
  if (['F', 'Cl', 'Br', 'I', 'At'].includes(symbol)) return 'Corrosive and/or toxic; vapour and skin contact are serious hazards. Consult the current SDS and use engineered controls.';
  if (['Be', 'Cd', 'Hg', 'Tl', 'Pb', 'As'].includes(symbol)) return 'Toxic heavy-metal or metalloid hazard. Avoid dust, vapour, ingestion, and environmental release; consult the current SDS.';
  if (['He', 'Ne', 'Ar', 'Kr', 'Xe', 'Rn'].includes(symbol)) return 'Can displace oxygen and cause asphyxiation in confined spaces. Some isotopes or compounds introduce additional hazards.';
  if (element.category.includes('Alkali') || element.category.includes('Alkaline')) return 'Reactive metal; water, air, dust, or compound-specific hazards may apply. Consult the current SDS before any handling.';
  return 'Hazard depends strongly on physical form and chemical compound. This reference is not an SDS; consult current institutional safety documentation before handling.';
}
