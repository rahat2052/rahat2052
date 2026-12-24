# অ্যাডভান্সড প্ল্যান — পরবর্তী পর্ব (Phase 6–10)

> ভিত্তি: `REACTION_COVERAGE_ROADMAP.md` (Phase 1–5) আগে শেষ হবে — এখানকার সবকিছু
> সেই "সম্পূর্ণ বিক্রিয়া-কভারেজ + ২ডি ভিজ্যুয়াল"-এর উপরে উন্নীত হবে।

স্থায়ী নীতি অপরিবর্তিত: **২ডি শুধু · কোনো জাল ফলাফল নয় · LLM কখনো সংখ্যা/product উদ্ভাবন করবে না ·
Bangla + English · mobile-first · কোনো login ছাড়া ব্যবহারযোগ্য।**

---

## Phase 6 — সময়, kinetics ও data-logging (পর্যবেক্ষণ যন্ত্র)

1. **Time control:** বেঞ্চে সময়-স্লাইডার/▶ চালু — যেখানে **validated rate model আছে** শুধু সেখানেই
   বিক্রিয়া সময়ের সাথে এগোবে (bubbles ∝ গঠিত গ্যাস, precipitate ক্রমে বাড়ে)। মডেল না থাকলে
   সরাসরি endpoint + "kinetics not modeled" — মিথ্যা গতি দেখানো হবে না।
2. **Data logger:** প্রতি container-এ T, pH, V, চাপের নমুনা সংগ্রহ → **২ডি লাইভ চার্ট**
   (pH vs time, T vs time) + CSV export। সব সংখ্যা engine থেকেই।
3. **Observation timeline:** analysis panel-এ "কখন কী ঘটেছে" লগ (add/pour/heat/reaction-সময়)।

## Phase 7 — Equilibrium, তাপগতিবিদ্যা ও উন্নত হিসাব

1. **Buffers:** ✅ Henderson–Hasselbalch — weak acid + তার conjugate base-এর pH এখন Ka + অনুপাত থেকে
   গণনা হয় (`chem-sim/1.1.0`); একাধিক দুর্বল acid/base জোড়া থাকলে "not modeled"।
2. **Titration curves:** যেকোনো acid×base জোড়ার জন্য pH-vs-volume বক্ররেখা, equivalence ও
   half-equivalence point, ইন্ডিকেটর নির্বাচন পরামর্শ — শুধু তথ্য থাকলে।
3. **Spontaneity chip:** ΔG = ΔH − TΔS (ডেটা থাকলে) — "বিক্রিয়া হবে/হবে না" নয়, শুধু
   প্রান্তিক তথ্য + assumption।
4. **Equilibrium (সীমিত):** Kc থাকলে ICE table + সমতা অবস্থা (যেমন কয়েকটি দুর্লল ক্ষেত্র);
   তথ্য না থাকলে আগের মতোই সৎ "not modeled"।
5. **Electrochemistry (ঐচ্ছিক):** activity series → E°cell হিসাব দিয়ে galvanic cell দৃশ্য;
   electrolysis নয় (তথ্য কম)।

## Phase 8 — সেন্সর ও যন্ত্রের সম্প্রসারণ (instrumentation)

1. **গ্যাস সেঞ্চি/ম্যানোমিটার:** gas-producing container-এ সংযুক্ত ২ডি সেঞ্চি — পিস্টনের অবস্থান ∝
   ideal-gas-law ফল (ড্র্যাগ করে পড়া যায়)।
2. **Conductivity meter:** দ্রবণের আয়ন ঘনত্ব অনুমান (electrolyte/non-electrolyte শ্রেণি থেকে,
   স্পষ্ট approximation নোটসহ)।
3. **Water bath / ice bath / hotplate ramp:** নিয়ন্ত্রিত তাপমাত্রা-প্রোগ্রাম (ramp °C/min)।
4. **Spatial rules সাধারণীকরণ:** বার্নার-নিচে, স্টারার-উপরে, থার্মোমিটার-ডুবানো — অবস্থান থেকেই
   কাজ চালু (Phase 4-এর workflow এখানে সম্প্রসারিত)।
5. **Chromatography (ঐচ্ছিক):** রঙ-ভিত্তিক Rf হিসাব — শুধু তথ্যসমৃদ্ধ নমুনায়।

## Phase 9 — শেখা, নোটবুক, পরীক্ষা ও শেয়ারিং

1. **Lab notebook:** প্রতিটি ধাপ স্বয়ংক্রিয়ভাবে লগ (কী যোগ হলো, কোথায় ঢালা, কখন উত্তপ্ত,
   কী ফল পাওয়া গেল) → সময়সহ নোট + বিদ্যমান report-এ যুক্ত।
2. **Predict-before-reveal:** ব্যবহারকারী আগে অনুমান করবে (কোন product? pH কত?) → engine ফল
   দেখাবে → সঠিক/ভুল ব্যাখ্যা। (quiz সিস্টেম এখনই আছে, এটা ওপেন বেঞ্চে যুক্ত হবে।)
3. **Shareable experiments:** workspace URL hash-এ এনকোড (সার্ভার ছাড়া) — লিংক দিলেই একই
   বেঞ্চ খুলবে।
4. **PWA:** installable + offline (service worker) — ইন্টারনেট ছাড়াও চলবে।
5. **প্রসঙ্গ-টিউটোরিয়াল:** ব্যবহারকারী যে কাজ করছে তার ধারাবাহিক পরামর্শ
   ("এবার একটু উত্তপ্ত করে দেখুন") — শুধু পরামর্শ, কোনো নিয়ন্ত্রণ নয়।

## Phase 10 — পারফরম্যান্স, অ্যাক্সেসিবিলিটি, স্কেল

1. **পারফরম্যান্স:** engine memoize (প্রতি container প্রতি snapshot), ৫০+ item-এ ধারাবাহিক60 fps,
   bundle budget (< বর্তমান +10%), LCP/INP পরীক্ষা।
2. **Accessibility:** কীবোর্ড-দিয়ে drag (নির্বাচিত item তির্যক-কী দিয়ে সরানো), ARIA live region
   analysis update-এর জন্য, `prefers-reduced-motion` মানা (animation বন্ধ), পর্যাপ্ত contrast।
3. **Physics module (প্রথম ধাপ):** kinematics/motion ২ডি সিম (data-driven, deterministic);
   spec অনুযায়ী "শুধু দৃশ্যায়ন, নকল সিমুলেশন নয়" সীমা স্পষ্ট থাকবে।
4. **Biology module (প্রথম ধাপ):" কোষ/জিন/শরীরতন্ত্র দৃশ্যায়ন — deterministic simulation দাবি নয়।
5. **ভাষা:** তৃতীয় লোকেল ঐচ্ছিক + পরিভাষা-অভিধান (বাংলা/ইংরেজি সমতুল্য পারিভাষিক তালিকা)।
6. **AI নীতি (দৃঢ়):** LLM কখনো সংখ্যা, product বা reaction উদ্ভাবন করবে না। ভবিষ্যতে কোনো
   AI পড়াশোনা-সহায়ক যোগ হলে তা **শুধু ইঞ্জিনের হিসাব ব্যাখ্যা** করবে, স্পষ্ট লেবেলসহ —
   সিদ্ধান্তটি তখনই আবার নিতে হবে।

---

## সারসংক্ষেপ

| Phase | মূল বৈশিষ্ট্য | মূল শর্ত |
|---|---|---|
| 6 | সময়-নিয়ন্ত্রণ, kinetics (যেখানে মডেল আছে), data logger + চার্ট | মিথ্যা গতি নয় |
| 7 | Buffer pH, titration curve, ΔG, সীমিত equilibrium, E°cell | তথ্য না থাকলে "not modeled" |
| 8 | গ্যাস সেঞ্চি, conductivity, temperature ramps, spatial rules | প্রতিটি রিডিং engine-থেকে |
| 9 | Lab notebook, predict-before-reveal, share-by-link, PWA | কোনো login নয়, offline-first |
| 10 | Perf, keyboard/a11y, Physics/Biology scaffold, ভাষা, AI নীতি | deterministic + ২ডি + সৎ |

**প্রস্তাবিত ক্রম:** Coverage Roadmap 1→5 (এখন) → Advanced 6→7 (বিজ্ঞান-গভীরতা) →
8 (যন্ত্র) → 9 (ব্যবহারকারী অভিজ্ঞতা) → 10 (স্কেল ও সুরক্ষা)। প্রতিটি ফেজের শেষে
পূর্ণ গেট (tsc · eslint · vitest · build · browser journeys) + PR → merge → Vercel →
লাইভ browser-proof — আগের মতোই।
