export type Language = 'en' | 'bn';

const dictionary: Record<Language, Record<string, string>> = {
  en: {
    lab: 'Laboratory', periodic: 'Periodic Table', chemicals: 'Chemical Explorer', experiments: 'Experiments', calculators: 'Calculators', learn: 'Learn', reports: 'Reports',
    search: 'Search elements, experiments…', save: 'Save experiment', mix: 'Mix & observe', reset: 'Reset', inventory: 'Chemical inventory',
    analysis: 'Live analysis', reaction: 'Reaction', molecules: 'Molecules', data: 'Data', temperature: 'Temperature', volume: 'Volume',
    guided: 'Guided experiments', report: 'Generate report', learning: 'Learning mode', workspace: 'Local workspace', safety: 'Safety & model notes',
  },
  bn: {
    lab: 'গবেষণাগার', periodic: 'পর্যায় সারণি', chemicals: 'রাসায়নিক এক্সপ্লোরার', experiments: 'পরীক্ষা', calculators: 'ক্যালকুলেটর', learn: 'শিখুন', reports: 'রিপোর্ট',
    search: 'মৌল, পরীক্ষা খুঁজুন…', save: 'পরীক্ষা সংরক্ষণ', mix: 'মেশান ও পর্যবেক্ষণ', reset: 'রিসেট', inventory: 'রাসায়নিক তালিকা',
    analysis: 'তাৎক্ষণিক বিশ্লেষণ', reaction: 'বিক্রিয়া', molecules: 'অণু', data: 'তথ্য', temperature: 'তাপমাত্রা', volume: 'আয়তন',
    guided: 'নির্দেশিত পরীক্ষা', report: 'রিপোর্ট তৈরি', learning: 'শেখার মোড', workspace: 'স্থানীয় কর্মক্ষেত্র', safety: 'নিরাপত্তা ও মডেল নোট',
  },
};

export const translate = (language: Language, key: string) => dictionary[language][key] ?? key;
