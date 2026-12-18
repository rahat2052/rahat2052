import type { QuizQuestion } from '../types/chemistry';

export interface Lesson {
  id: string;
  title: string;
  titleBn: string;
  category: string;
  categoryBn: string;
  duration: string;
  level: string;
  summary: string;
  summaryBn: string;
  paragraphs: string[];
  paragraphsBn: string[];
  formula: string;
  keyPoints: string[];
  keyPointsBn: string[];
  relatedExperiment?: string;
  explorer?: 'organic';
  quiz: QuizQuestion;
}

export const lessons: Lesson[] = [
  {
    id: 'mole-concept', title: 'The mole & molar mass', titleBn: 'মোল ও মোলার ভর', category: 'Foundation', categoryBn: 'ভিত্তি', duration: '8 min', level: 'SSC → HSC',
    summary: 'Connect measurable mass and solution volume to the number of chemical particles.',
    summaryBn: 'পরিমাপযোগ্য ভর ও দ্রবণের আয়তনকে রাসায়নিক কণার সংখ্যার সাথে সম্পর্কিত করা।',
    paragraphs: [
      'A mole is the SI amount of substance containing exactly 6.02214076 × 10²³ elementary entities. This fixed number is the Avogadro constant.',
      'Molar mass is the mass of one mole of a substance. For a compound, add the atomic masses of every atom in its formula. For example, M(H₂O) ≈ 18.015 g/mol.',
      'For a pure solid, n = m/M. For a solution, n = C × V, with volume expressed in litres. Always check units before substituting values.',
    ],
    paragraphsBn: [
      'এক মোল পরিমাণ পদার্থে ঠিক 6.02214076 × 10²³টি মৌলিক সত্তা থাকে। এই ধ্রুব সংখ্যাকে অ্যাভোগাড্রো ধ্রুবক বলে।',
      'এক মোল পদার্থের ভরকে মোলার ভর বলে। কোনো যৌগের মোলার ভর নির্ণয়ে সূত্রে উপস্থিত সব পরমাণুর পারমাণবিক ভর যোগ করতে হয়। যেমন, M(H₂O) ≈ 18.015 g/mol।',
      'বিশুদ্ধ কঠিন পদার্থের জন্য n = m/M এবং দ্রবণের জন্য n = C × V, যেখানে আয়তন লিটারে নিতে হয়। মান বসানোর আগে একক যাচাই করো।',
    ],
    formula: 'n = m / M     ·     n = C × V(L)     ·     N = n × Nₐ',
    keyPoints: ['Molar mass has units g/mol.', 'Convert mL to L before using n = CV.', 'The mole connects microscopic particles to measurable quantities.'],
    keyPointsBn: ['মোলার ভরের একক g/mol।', 'n = CV ব্যবহারে mL-কে L-এ রূপান্তর করো।', 'মোল অণু-পরমাণুর সংখ্যা ও পরিমাপযোগ্য রাশির মধ্যে সংযোগ স্থাপন করে।'],
    relatedExperiment: 'neutralization',
    quiz: { question: 'How many moles are in 18.015 g of water (M = 18.015 g/mol)?', questionBn: '18.015 g পানিতে কত মোল পানি আছে? (M = 18.015 g/mol)', options: ['0.5 mol', '1.0 mol', '2.0 mol', '18.015 mol'], optionsBn: ['0.5 মোল', '1.0 মোল', '2.0 মোল', '18.015 মোল'], answer: 1, explanation: 'n = m/M = 18.015/18.015 = 1.0 mol.', explanationBn: 'n = m/M = 18.015/18.015 = 1.0 মোল।' },
  },
  {
    id: 'acids-bases', title: 'Acids, bases & the pH scale', titleBn: 'অম্ল, ক্ষার ও pH স্কেল', category: 'Ionic equilibrium', categoryBn: 'আয়নীয় সাম্যবস্থা', duration: '10 min', level: 'SSC / HSC',
    summary: 'Interpret pH logarithmically and distinguish strong acids from weak acids.',
    summaryBn: 'pH-এর লগারিদমীয় অর্থ বোঝা এবং শক্তিশালী ও দুর্বল অম্লের পার্থক্য করা।',
    paragraphs: [
      'In aqueous solution, pH = −log₁₀[H⁺]. A decrease of one pH unit corresponds to a tenfold increase in hydrogen-ion concentration.',
      'A strong acid such as HCl is effectively fully dissociated in dilute solution. A weak acid such as acetic acid establishes an equilibrium, so only a fraction is ionized at a given instant.',
      'Indicators change colour over transition ranges, not at one exact pH. Phenolphthalein is colorless in acidic solution and pink in sufficiently basic solution.',
    ],
    paragraphsBn: [
      'জলীয় দ্রবণে pH = −log₁₀[H⁺]। pH এক একক কমলে হাইড্রোজেন আয়নের ঘনত্ব দশ গুণ বাড়ে।',
      'HCl-এর মতো শক্তিশালী অম্ল লঘু দ্রবণে কার্যত সম্পূর্ণভাবে আয়নিত হয়। অ্যাসেটিক অম্লের মতো দুর্বল অম্ল সাম্যবস্থা স্থাপন করে, ফলে যেকোনো মুহূর্তে কেবল একটি অংশ আয়নিত থাকে।',
      'নির্দেশক নির্দিষ্ট একটি pH-এ নয়, একটি পরিবর্তন-সীমার মধ্যে রঙ বদড়ায়। ফেনলফথ্যালিন অম্লীয় দ্রবণে বর্ণহীন এবং যথেষ্ট ক্ষারীয় দ্রবণে গোলাপি হয়।',
    ],
    formula: 'pH = −log₁₀[H⁺]     ·     pH + pOH = 14.00 (25 °C)',
    keyPoints: ['pH is logarithmic, not linear.', 'Strength describes dissociation; concentration describes amount per volume.', 'Indicator colour depends on its transition range.'],
    keyPointsBn: ['pH লগারিদমীয়, রৈখিক নয়।', 'শক্তি আয়নীকরণ বোঝায়; ঘনমাত্রা একক আয়তনে পরিমাণ বোঝায়।', 'নির্দেশকের রঙ তার পরিবর্তন-সীমার উপর নির্ভর করে।'],
    relatedExperiment: 'indicator-buffer',
    quiz: { question: 'How many times greater is [H⁺] at pH 3 than at pH 5?', questionBn: 'pH 3-এ [H⁺] pH 5-এর তুলনায় কত গুণ বেশি?', options: ['2 times', '10 times', '100 times', '1000 times'], optionsBn: ['2 গুণ', '10 গুণ', '100 গুণ', '1000 গুণ'], answer: 2, explanation: 'Two pH units correspond to 10² = 100 times the hydrogen-ion concentration.', explanationBn: 'দুই pH একক 10² = 100 গুণ হাইড্রোজেন আয়ন ঘনত্ব বোঝায়।' },
  },
  {
    id: 'stoichiometry', title: 'Stoichiometry & limiting reagents', titleBn: 'স্টয়কিওমেট্রি ও সীমাবন্ধ বিক্রিয়ক', category: 'Chemical calculations', categoryBn: 'রাসায়নিক হিসাব', duration: '12 min', level: 'HSC',
    summary: 'Use balanced coefficients to find the limiting reagent and theoretical products.',
    summaryBn: 'সুষম সমীকরণের সহগ ব্যবহার করে সীমাবন্ধ বিক্রিয়ক ও তাত্ত্বিক উৎপাদ নির্ণয় করা।',
    paragraphs: [
      'The coefficients in a balanced equation give mole ratios, not directly gram or millilitre ratios. Convert every measured quantity to moles first.',
      'For each reactant, divide its available moles by its equation coefficient. The smallest result limits the reaction extent ξ.',
      'Multiply ξ by each product coefficient to obtain theoretical product moles. Any reactant with a larger mole-to-coefficient ratio remains in excess.',
    ],
    paragraphsBn: [
      'সুষম সমীকরণের সহগ মোল অনুপাত বোঝায়, সরাসরি গ্রাম বা মিলিলিটারের অনুপাত নয়। প্রথমে প্রতিটি পরিমাপকে মোলে রূপান্তর করো।',
      'প্রতিটি বিক্রিয়কের উপলব্ধ মোলকে সমীকরণের সহগ দিয়ে ভাগ করো। সবচেয়ে ছোট মানটি বিক্রিয়ার বিস্তার ξ-কে সীমাবদ্ধ করে।',
      'তাত্ত্বিক উৎপাদ মোল পেতে ξ-কে প্রতিটি উৎপাদ সহগ দিয়ে গুণ করো। যেসব বিক্রিয়কের মোল-সহগ অনুপাত বেশি, সেগুলো অতিরিক্ত থেকে যায়।',
    ],
    formula: 'ξ = minimum(nᵢ / coefficientᵢ)     ·     n(product) = coefficient × ξ',
    keyPoints: ['Balance the equation before calculating.', 'Compare n/coefficient for every reactant.', 'Theoretical yield assumes complete reaction and no losses.'],
    keyPointsBn: ['হিসাবের আগে সমীকরণ সুষম করো।', 'প্রতিটি বিক্রিয়কের n/সহগ তুলনা করো।', 'তাত্ত্বিক উৎপাদ পূর্ণ বিক্রিয়া ও কোনো ক্ষতি না হওয়া ধরে নেয়।'],
    relatedExperiment: 'sulfuric-stoichiometry',
    quiz: { question: 'What limits 0.010 mol N₂ with 0.010 mol H₂ in N₂ + 3H₂ → 2NH₃?', questionBn: 'N₂ + 3H₂ → 2NH₃ বিক্রিয়ায় 0.010 mol N₂ ও 0.010 mol H₂ থাকলে কী সীমাবন্ধ?', options: ['N₂', 'H₂', 'NH₃', 'Neither'], optionsBn: ['N₂', 'H₂', 'NH₃', 'কোনোটিই নয়'], answer: 1, explanation: 'N₂ allows ξ = 0.010 mol, but H₂ allows only 0.010/3 = 0.00333 mol, so H₂ is limiting.', explanationBn: 'N₂ অনুসারে ξ = 0.010 মোল, কিন্তু H₂ অনুসারে মাত্র 0.010/3 = 0.00333 মোল; তাই H₂ সীমাবন্ধ।' },
  },
  {
    id: 'redox', title: 'Redox & the metal activity series', titleBn: 'জারণ-বিজারণ ও ধাতুর সক্রিয়তা সিরিজ', category: 'Redox', categoryBn: 'জারণ-বিজারণ', duration: '10 min', level: 'HSC',
    summary: 'Track electron transfer and predict simple metal displacement reactions.',
    summaryBn: 'ইলেকট্রন স্থানান্তর অনুসরণ করে সরল ধাতু-প্রতিস্থাপন বিক্রিয়া অনুমান করা।',
    paragraphs: [
      'Oxidation is loss of electrons and an increase in oxidation state. Reduction is gain of electrons and a decrease in oxidation state. The two occur together.',
      'A more active metal can displace a less active metal ion from solution. Iron displaces copper from CuSO₄ because iron is higher in the activity series.',
      'In Zn + 2HCl → ZnCl₂ + H₂, zinc is oxidized from 0 to +2 and hydrogen is reduced from +1 to 0.',
    ],
    paragraphsBn: [
      'জারণ হলো ইলেকট্রন ত্যাগ ও জারণ সংখ্যার বৃদ্ধি। বিজারণ হলো ইলেকট্রন গ্রহণ ও জারণ সংখ্যার হ্রাস। দুটি প্রক্রিয়া একসাথে ঘটে।',
      'অধিক সক্রিয় ধাতু দ্রবণ থেকে কম সক্রিয় ধাতুর আয়নকে প্রতিস্থাপিত করতে পারে। লোহা সক্রিয়তা সিরিজে উপরে থাকায় CuSO₄ থেকে তামাকে প্রতিস্থাপিত করে।',
      'Zn + 2HCl → ZnCl₂ + H₂ বিক্রিয়ায় দস্তা 0 থেকে +2-এ জারিত হয় এবং হাইড্রোজেন +1 থেকে 0-তে বিজারিত হয়।',
    ],
    formula: 'Oxidation: loss of e⁻     ·     Reduction: gain of e⁻',
    keyPoints: ['Oxidation and reduction are simultaneous.', 'Use oxidation-state changes to identify each process.', 'Activity-series predictions do not describe reaction rate.'],
    keyPointsBn: ['জারণ ও বিজারণ একইসাথে ঘটে।', 'প্রতিটি প্রক্রিয়া শনাক্ত করতে জারণ সংখ্যার পরিবর্তন ব্যবহার করো।', 'সক্রিয়তা সিরিজের অনুমান বিক্রিয়ার হার বোঝায় না।'],
    relatedExperiment: 'copper-displacement',
    quiz: { question: 'In Fe + CuSO₄ → FeSO₄ + Cu, what happens to iron?', questionBn: 'Fe + CuSO₄ → FeSO₄ + Cu বিক্রিয়ায় লোহার কী হয়?', options: ['It is reduced', 'It is oxidized', 'Its oxidation state stays 0', 'It becomes a spectator'], optionsBn: ['বিজারিত হয়', 'জারিত হয়', 'এর জারণ সংখ্যা 0 থাকে', 'এটি দর্শক হয়'], answer: 1, explanation: 'Fe changes from oxidation state 0 to +2, losing two electrons; it is oxidized.', explanationBn: 'Fe-এর জারণ সংখ্যা 0 থেকে +2 হয় এবং দুটি ইলেকট্রন ত্যাগ করে; তাই এটি জারিত হয়।' },
  },
  {
    id: 'buffers', title: 'Buffers & weak equilibria', titleBn: 'বাফার ও দুর্বল সাম্যবস্থা', category: 'Ionic equilibrium', categoryBn: 'আয়নীয় সাম্যবস্থা', duration: '12 min', level: 'HSC / University',
    summary: 'Use conjugate pairs and the Henderson–Hasselbalch equation to estimate buffer pH.',
    summaryBn: 'যুগ্ম অম্ল-ক্ষার ও হেন্ডারসন-হাসেলবালখ সমীকরণের মাধ্যমে বাফার pH নির্ণয় করা।',
    paragraphs: [
      'A buffer contains significant amounts of a weak acid and its conjugate base, or a weak base and its conjugate acid. It resists, but does not prevent, pH change.',
      'For an acid/conjugate-base pair, pH = pKa + log([base]/[acid]). When their concentrations are equal, pH = pKa.',
      'The equation is an approximation. Very dilute solutions, large pH changes, and high ionic strength require full equilibrium and activity calculations.',
    ],
    paragraphsBn: [
      'বাফারে উল্লেখযোগ্য পরিমাণ দুর্বল অম্ল ও তার যুগ্ম ক্ষার, অথবা দুর্বল ক্ষার ও তার যুগ্ম অম্ল থাকে। এটি pH পরিবর্তনের গতি কমায়, কিন্তু সম্পূর্ণ রোধ করে না।',
      'অম্ল/যুগ্ম ক্ষার জোড়ার জন্য pH = pKa + log([ক্ষার]/[অম্ল])। তাদের ঘনত্ব সমান হলে pH = pKa।',
      'এই সমীকরণ একটি আনুমানিক মডেল। অত্যন্ত লঘু দ্রবণ, বড় pH পরিবর্তন ও উচ্চ আয়নীয় শক্তিতে পূর্ণ সাম্যবস্থা ও সক্রিয়তা হিসাব প্রয়োজন।',
    ],
    formula: 'pH = pKa + log₁₀([conjugate base] / [weak acid])',
    keyPoints: ['Buffers resist pH change within their useful range.', 'Equal conjugate-pair concentrations give pH = pKa.', 'Henderson–Hasselbalch is an approximation.'],
    keyPointsBn: ['বাফার তার কার্যকর সীমায় pH পরিবর্তন কমায়।', 'যুগ্ম-জোড়ার ঘনত্ব সমান হলে pH = pKa।', 'হেন্ডারসন-হাসেলবালখ একটি আনুমানিক সমীকরণ।'],
    relatedExperiment: 'ammonia-buffer',
    quiz: { question: 'In a buffer with equal weak-acid and conjugate-base concentrations, what is pH?', questionBn: 'দুর্বল অম্ল ও তার যুগ্ম ক্ষারের ঘনত্ব সমান এমন বাফারে pH কত?', options: ['Always 7', 'pH = pKa', 'pH = pKb', 'pH = 14'], optionsBn: ['সর্বদা 7', 'pH = pKa', 'pH = pKb', 'pH = 14'], answer: 1, explanation: 'The log term is log(1) = 0, so pH = pKa.', explanationBn: 'লগ পদটি log(1) = 0, তাই pH = pKa।' },
  },
  {
    id: 'organic-structure', title: 'Hydrocarbons & carbon bonding', titleBn: 'হাইড্রোকার্বন ও কার্বন বন্ধন', category: 'Organic foundations', categoryBn: 'জৈব রসায়নের ভিত্তি', duration: '10 min', level: 'HSC',
    summary: 'Read condensed structures and distinguish alkanes, alkenes, and alkynes by their bonds.',
    summaryBn: 'সংকুচিত গঠন পড়া এবং বন্ধনের ভিত্তিতে অ্যালকেন, অ্যালকিন ও অ্যালকাইন আলাদা করা।',
    paragraphs: [
      'Carbon commonly forms four covalent bonds. Hydrocarbons contain only carbon and hydrogen; their condensed structures show connectivity, not a complete three-dimensional shape.',
      'Acyclic alkanes have only single bonds and the general formula CnH2n+2. Alkenes contain a C=C double bond, while alkynes contain a C≡C triple bond; both are called unsaturated hydrocarbons.',
      'Bond order describes the represented connectivity. It does not by itself give a reaction rate or mechanism, so the explorer teaches recognition rather than claiming an organic reaction simulation.',
    ],
    paragraphsBn: [
      'কার্বন সাধারণত চারটি সমযোজী বন্ধন গঠন করে। হাইড্রোকার্বনে শুধু কার্বন ও হাইড্রোজেন থাকে; সংকুচিত গঠনে পরমাণুর সংযোগ দেখা যায়, সম্পূর্ণ ত্রিমাত্রিক আকৃতি নয়।',
      'শিকলযুক্ত অ্যালকেনে শুধু একক বন্ধন থাকে এবং সাধারণ সূত্র CnH2n+2। অ্যালকিনে C=C দ্বিবন্ধন ও অ্যালকাইনে C≡C ত্রিবন্ধন থাকে; উভয়কেই অসম্পৃক্ত হাইড্রোকার্বন বলে।',
      'বন্ধন-ক্রম প্রদর্শিত সংযোগ বোঝায়। এটি একাই বিক্রিয়ার হার বা কৌশল দেয় না; তাই এক্সপ্লোরারটি গঠন চেনায়, জৈব বিক্রিয়া সিমুলেশনের দাবি করে না।',
    ],
    formula: 'Alkane (acyclic): CnH2n+2     ·     Alkene: C=C     ·     Alkyne: C≡C',
    keyPoints: ['Carbon commonly forms four covalent bonds.', 'Double and triple bonds indicate unsaturation.', 'A condensed structure is not a full 3D or mechanism model.'],
    keyPointsBn: ['কার্বন সাধারণত চারটি সমযোজী বন্ধন গঠন করে।', 'দ্বি ও ত্রিবন্ধন অসম্পৃক্ততা বোঝায়।', 'সংকুচিত গঠন সম্পূর্ণ ত্রিমাত্রিক বা কৌশল-মডেল নয়।'],
    explorer: 'organic',
    quiz: { question: 'What is the general formula of an acyclic alkane with n carbon atoms?', questionBn: 'n সংখ্যক কার্বনযুক্ত শিকলযুক্ত অ্যালকেনের সাধারণ সূত্র কী?', options: ['CnH2n', 'CnH2n+2', 'CnH2n−2', 'CnH2n+1'], optionsBn: ['CnH2n', 'CnH2n+2', 'CnH2n−2', 'CnH2n+1'], answer: 1, explanation: 'An acyclic alkane has the general formula CnH2n+2. Ethene and ethyne have fewer hydrogens because of their multiple bonds.', explanationBn: 'শিকলযুক্ত অ্যালকেনের সাধারণ সূত্র CnH2n+2। একাধিক বন্ধনের কারণে ইথিন ও ইথাইনে হাইড্রোজেন সংখ্যা কম হয়।' },
  },
  {
    id: 'functional-groups', title: 'Functional groups & organic acids', titleBn: 'কার্যকরী গ্রুপ ও জৈব অম্ল', category: 'Organic foundations', categoryBn: 'জৈব রসায়নের ভিত্তি', duration: '12 min', level: 'HSC',
    summary: 'Recognize common oxygen-containing groups and connect ethanoic acid to acetate buffers.',
    summaryBn: 'অক্সিজেনযুক্ত সাধারণ গ্রুপ চেনা এবং ইথানয়িক অম্লকে অ্যাসিটেট বাফারের সাথে সম্পর্কিত করা।',
    paragraphs: [
      'A functional group is a characteristic atom or bond arrangement. Alcohols contain hydroxyl (–OH), aldehydes have terminal –CHO, ketones have within-chain –CO–, carboxylic acids contain –COOH, and esters contain –COO–.',
      'Ethanoic acid (CH₃COOH) is a weak acid: it only partially ionizes in water to form H⁺ and ethanoate (acetate). An ethanoic-acid/ethanoate mixture can therefore act as a buffer.',
      'The acetate-buffer experiment applies an ideal Henderson–Hasselbalch approximation. It does not simulate organic mechanisms, and condensed formulae should not be read as proof of a reaction pathway.',
    ],
    paragraphsBn: [
      'কার্যকরী গ্রুপ হলো বৈশিষ্ট্যপূর্ণ পরমাণু বা বন্ধন-বিন্যাস। অ্যালকোহলে হাইড্রোক্সিল (–OH), অ্যালডিহাইডে প্রান্তীয় –CHO, কিটোনে শিকলের মধ্যবর্তী –CO–, কার্বক্সিলিক অম্লে –COOH এবং এস্টারে –COO– থাকে।',
      'ইথানয়িক অম্ল (CH₃COOH) একটি দুর্বল অম্ল: পানিতে এটি আংশিকভাবে আয়নিত হয়ে H⁺ ও ইথানয়েট (অ্যাসিটেট) গঠন করে। ইথানয়িক অম্ল-ইথানয়েট মিশ্রণ তাই বাফার হিসেবে কাজ করতে পারে।',
      'অ্যাসিটেট-বাফার পরীক্ষায় আদর্শ হেন্ডারসন-হাসেলবালখ আনুমানিক হিসাব ব্যবহৃত হয়। এটি জৈব কৌশল সিমুলেট করে না; সংকুচিত সূত্র দেখে বিক্রিয়ার পথ প্রমাণিত হয় না।',
    ],
    formula: 'CH₃COOH ⇌ H⁺ + CH₃COO⁻     ·     pH ≈ pKa + log([acetate]/[acid])',
    keyPoints: ['Aldehyde –CHO and ketone –CO– are not interchangeable.', '–COOH is the carboxyl group of a carboxylic acid.', 'The acetate buffer pH is an ideal approximation.'],
    keyPointsBn: ['অ্যালডিহাইড –CHO ও কিটোন –CO– এক নয়।', '–COOH হলো কার্বক্সিলিক অম্লের কার্বক্সিল গ্রুপ।', 'অ্যাসিটেট বাফারের pH একটি আদর্শ আনুমানিক মান।'],
    relatedExperiment: 'indicator-buffer',
    explorer: 'organic',
    quiz: { question: 'Which functional group is present in ethanoic acid?', questionBn: 'ইথানয়িক অম্লে কোন কার্যকরী গ্রুপ থাকে?', options: ['Hydroxyl only (–OH)', 'Aldehyde (–CHO)', 'Carboxyl (–COOH)', 'Ester (–COO–)'], optionsBn: ['শুধু হাইড্রোক্সিল (–OH)', 'অ্যালডিহাইড (–CHO)', 'কার্বক্সিল (–COOH)', 'এস্টার (–COO–)'], answer: 2, explanation: 'Ethanoic acid contains –COOH. This carboxyl group can donate H⁺, forming the ethanoate conjugate base.', explanationBn: 'ইথানয়িক অম্লে –COOH থাকে। এই কার্বক্সিল গ্রুপ H⁺ দান করে যুগ্ম ক্ষার ইথানয়েট গঠন করতে পারে।' },
  },
];
