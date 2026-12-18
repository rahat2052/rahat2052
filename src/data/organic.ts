export const organicGroups = [
  { id: 'single', label: 'Only single bonds', labelBn: 'শুধু একক বন্ধন' },
  { id: 'double', label: 'C=C double bond', labelBn: 'C=C দ্বিবন্ধন' },
  { id: 'triple', label: 'C≡C triple bond', labelBn: 'C≡C ত্রিবন্ধন' },
  { id: 'hydroxyl', label: 'Hydroxyl (–OH)', labelBn: 'হাইড্রোক্সিল (–OH)' },
  { id: 'aldehyde', label: 'Aldehyde (–CHO)', labelBn: 'অ্যালডিহাইড (–CHO)' },
  { id: 'ketone', label: 'Ketone (–CO–)', labelBn: 'কিটোন (–CO–)' },
  { id: 'carboxyl', label: 'Carboxyl (–COOH)', labelBn: 'কার্বক্সিল (–COOH)' },
  { id: 'ester', label: 'Ester (–COO–)', labelBn: 'এস্টার (–COO–)' },
] as const;

export type OrganicGroupId = typeof organicGroups[number]['id'];

export interface OrganicCompound {
  id: string;
  name: string;
  nameBn: string;
  structure: string;
  family: string;
  familyBn: string;
  group: OrganicGroupId;
  recognition: string;
  recognitionBn: string;
  context: string;
  contextBn: string;
  options: OrganicGroupId[];
}

export const organicCompounds: OrganicCompound[] = [
  {
    id: 'methane', name: 'Methane', nameBn: 'মিথেন', structure: 'CH₄', family: 'Alkane', familyBn: 'অ্যালকেন', group: 'single',
    recognition: 'Four single C–H bonds; there is no functional group or multiple bond.',
    recognitionBn: 'চারটি একক C–H বন্ধন আছে; কোনো কার্যকরী গ্রুপ বা একাধিক বন্ধন নেই।',
    context: 'The simplest alkane. For an acyclic alkane, the general formula is CnH2n+2, where n is the carbon count.',
    contextBn: 'সবচেয়ে সরল অ্যালকেন। শিকলযুক্ত অ্যালকেনের সাধারণ সূত্র CnH2n+2, যেখানে n হলো কার্বন সংখ্যা।',
    options: ['single', 'double', 'hydroxyl', 'carboxyl'],
  },
  {
    id: 'ethene', name: 'Ethene', nameBn: 'ইথিন', structure: 'CH₂=CH₂', family: 'Alkene', familyBn: 'অ্যালকিন', group: 'double',
    recognition: 'A carbon–carbon double bond makes this an unsaturated hydrocarbon.',
    recognitionBn: 'কার্বন–কার্বন দ্বিবন্ধন থাকায় এটি একটি অসম্পৃক্ত হাইড্রোকার্বন।',
    context: 'A standard example for addition reactions. Organic reaction rates and mechanisms are not simulated in the bench.',
    contextBn: 'অ্যাডিশন বিক্রিয়া শেখার একটি মানক উদাহরণ। বেঞ্চে জৈব বিক্রিয়ার হার বা কৌশল সিমুলেট করা হয় না।',
    options: ['single', 'double', 'triple', 'hydroxyl'],
  },
  {
    id: 'ethyne', name: 'Ethyne', nameBn: 'ইথাইন', structure: 'CH≡CH', family: 'Alkyne', familyBn: 'অ্যালকাইন', group: 'triple',
    recognition: 'A carbon–carbon triple bond makes this an unsaturated hydrocarbon.',
    recognitionBn: 'কার্বন–কার্বন ত্রিবন্ধন থাকায় এটি একটি অসম্পৃক্ত হাইড্রোকার্বন।',
    context: 'Common name: acetylene. Use it to compare bond order and unsaturation with ethene and methane.',
    contextBn: 'প্রচলিত নাম অ্যাসিটিলিন। মিথেন ও ইথিনের সাথে বন্ধন-ক্রম ও অসম্পৃক্ততা তুলনা করতে এটি ব্যবহার করো।',
    options: ['single', 'double', 'triple', 'carboxyl'],
  },
  {
    id: 'ethanol', name: 'Ethanol', nameBn: 'ইথানল', structure: 'CH₃CH₂OH', family: 'Alcohol', familyBn: 'অ্যালকোহল', group: 'hydroxyl',
    recognition: 'An –OH group is bonded to a saturated carbon; this is not a free hydroxide ion.',
    recognitionBn: 'একটি সম্পৃক্ত কার্বনের সাথে –OH গ্রুপ যুক্ত আছে; এটি মুক্ত হাইড্রোক্সাইড আয়ন নয়।',
    context: 'A common example for alcohol nomenclature, hydrogen bonding, and comparison with carboxylic acids.',
    contextBn: 'অ্যালকোহলের নামকরণ, হাইড্রোজেন বন্ধন এবং কার্বক্সিলিক অম্লের সাথে তুলনার একটি সাধারণ উদাহরণ।',
    options: ['hydroxyl', 'aldehyde', 'ketone', 'carboxyl'],
  },
  {
    id: 'ethanal', name: 'Ethanal', nameBn: 'ইথান্যাল', structure: 'CH₃CHO', family: 'Aldehyde', familyBn: 'অ্যালডিহাইড', group: 'aldehyde',
    recognition: 'The terminal carbonyl carbon is also bonded to hydrogen: –CHO.',
    recognitionBn: 'প্রান্তের কার্বোনিল কার্বনের সাথে হাইড্রোজেনও যুক্ত থাকে: –CHO।',
    context: 'Compare its terminal –CHO group with the within-chain –CO– group of a ketone.',
    contextBn: 'এর প্রান্তীয় –CHO গ্রুপকে কিটোনের শিকলের মধ্যবর্তী –CO– গ্রুপের সাথে তুলনা করো।',
    options: ['hydroxyl', 'aldehyde', 'ketone', 'carboxyl'],
  },
  {
    id: 'propanone', name: 'Propanone', nameBn: 'প্রোপানোন', structure: 'CH₃COCH₃', family: 'Ketone', familyBn: 'কিটোন', group: 'ketone',
    recognition: 'The carbonyl carbon is bonded to two carbon groups: –CO– within the chain.',
    recognitionBn: 'কার্বোনিল কার্বন দুটি কার্বন গ্রুপের সাথে যুক্ত: শিকলের মধ্যে –CO–।',
    context: 'Common name: acetone. It is a familiar solvent used to introduce ketone structure.',
    contextBn: 'প্রচলিত নাম অ্যাসিটোন। কিটোন গঠন বোঝাতে পরিচিত এই দ্রাবকটি ব্যবহার করা হয়।',
    options: ['hydroxyl', 'aldehyde', 'ketone', 'ester'],
  },
  {
    id: 'ethanoic-acid', name: 'Ethanoic acid', nameBn: 'ইথানয়িক অম্ল', structure: 'CH₃COOH', family: 'Carboxylic acid', familyBn: 'কার্বক্সিলিক অম্ল', group: 'carboxyl',
    recognition: 'A carbonyl and a hydroxyl on the same carbon form –COOH; the group can donate H⁺.',
    recognitionBn: 'একই কার্বনে কার্বোনিল ও হাইড্রোক্সিল মিলে –COOH গঠন করে; এই গ্রুপ H⁺ দান করতে পারে।',
    context: 'Its conjugate base is ethanoate (acetate). Continue with the existing acetate-buffer experiment for the equilibrium model.',
    contextBn: 'এর যুগ্ম ক্ষার ইথানয়েট (অ্যাসিটেট)। সাম্যবস্থা মডেলের জন্য বিদ্যমান অ্যাসিটেট-বাফার পরীক্ষাটি করো।',
    options: ['hydroxyl', 'aldehyde', 'carboxyl', 'ester'],
  },
  {
    id: 'methyl-ethanoate', name: 'Methyl ethanoate', nameBn: 'মিথাইল ইথানয়েট', structure: 'CH₃COOCH₃', family: 'Ester', familyBn: 'এস্টার', group: 'ester',
    recognition: 'The carbonyl carbon is bonded to an –O–C group, giving the –COO– ester linkage.',
    recognitionBn: 'কার্বোনিল কার্বন একটি –O–C গ্রুপের সাথে যুক্ত, ফলে –COO– এস্টার বন্ধন গঠিত হয়।',
    context: 'Esters introduce condensation and hydrolysis concepts. No ester reaction rule is claimed in the virtual bench.',
    contextBn: 'এস্টার ঘনীভবন ও জলবিশ্লেষণের ধারণা দেয়। ভার্চুয়াল বেঞ্চে কোনো এস্টার বিক্রিয়ার নিয়ম দাবি করা হয় না।',
    options: ['hydroxyl', 'ketone', 'carboxyl', 'ester'],
  },
];

export const getOrganicGroup = (id: OrganicGroupId) => organicGroups.find((group) => group.id === id)!;
