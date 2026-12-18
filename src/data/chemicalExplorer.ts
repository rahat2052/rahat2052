import type { Chemical, ExperimentDefinition, ReactionRule } from '../types/chemistry';
import { chemicals } from './chemicals';
import { experiments } from './experiments';
import { reactionRules } from './reactions';

export interface ChemicalSourceRecord {
  id: string;
  label: string;
  detail: string;
  url?: string;
  status: 'editorial-review-required' | 'external-lookup-not-imported';
}

export interface ChemicalExplorerEntry extends Chemical {
  synonyms: readonly string[];
  sources: readonly ChemicalSourceRecord[];
}

/** Common names/forms used only for discovery; they do not add new property data. */
export const chemicalSynonyms: Readonly<Record<string, readonly string[]>> = {
  h2o: ['dihydrogen monoxide'],
  hcl: ['muriatic acid', 'hydrogen chloride solution'],
  'acetic-acid': ['ethanoic acid'],
  naoh: ['caustic soda', 'sodium hydrate'],
  koh: ['caustic potash'],
  nh3: ['aqueous ammonia'],
  na2co3: ['soda ash'],
  nahco3: ['baking soda', 'sodium hydrogen carbonate'],
  caco3: ['limestone', 'chalk'],
  h2: ['dihydrogen'],
  co2: ['carbonic anhydride'],
};

export const chemicalExplorerEntries: ChemicalExplorerEntry[] = chemicals.map((chemical) => ({
  ...chemical,
  synonyms: chemicalSynonyms[chemical.id] ?? [],
  sources: [
    {
      id: `editorial-${chemical.id}`,
      label: 'Lumen curated bench record',
      detail: 'Editorial teaching data with rule/conservation tests. Compound properties and hazard text are not independently source-certified; verify against a current textbook and SDS before real work.',
      status: 'editorial-review-required',
    },
    {
      id: `pubchem-lookup-${chemical.id}`,
      label: 'PubChem external lookup',
      detail: 'A user-initiated reference link only. No PubChem value was imported or verified for this record.',
      url: `https://pubchem.ncbi.nlm.nih.gov/#query=${encodeURIComponent(chemical.name)}`,
      status: 'external-lookup-not-imported',
    },
  ],
}));

export function chemicalMatches(chemical: ChemicalExplorerEntry, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [chemical.name, chemical.formula, chemical.id, chemical.category, ...chemical.synonyms]
    .some((value) => value.toLowerCase().includes(q));
}

export function reactionsForChemical(chemicalId: string): Array<{ rule: ReactionRule; role: 'reactant' | 'product' }> {
  return reactionRules.flatMap((rule) => {
    const reactant = rule.reactants.some((item) => item.id === chemicalId);
    const product = rule.products.some((item) => item.id === chemicalId);
    return reactant || product ? [{ rule, role: reactant ? 'reactant' as const : 'product' as const }] : [];
  });
}

export function experimentsForChemical(chemicalId: string): ExperimentDefinition[] {
  return experiments.filter((experiment) => experiment.chemicals.includes(chemicalId));
}
