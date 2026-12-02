/**
 * sources.ts - where every body number and every piece of advice comes from, with a link people can open.
 * "what" says which part we took, so nobody has to search a long page.
 */
export interface Source {
  short: string; // for the small buttons next to the advice
  name: string;
  what: string;
  url: string;
}

export const SOURCES = {
  whoBmi: {
    short: "WHO",
    name: "WHO, Obesity and overweight",
    what: "the BMI formula, overweight from 25, obesity from 30",
    url: "https://www.who.int/news-room/fact-sheets/detail/obesity-and-overweight",
  },
  cdcBmi: {
    short: "CDC",
    name: "CDC, Adult BMI categories",
    what: "underweight under 18.5, healthy up to less than 25, obesity classes 1 to 3",
    url: "https://www.cdc.gov/bmi/adult-calculator/bmi-categories.html",
  },
  niceWaist: {
    short: "NICE",
    name: "NICE guideline NG246",
    what: "waist-to-height ratio next to BMI (BMI under 35), keep your waist under half your height",
    url: "https://www.nice.org.uk/guidance/ng246/chapter/Identifying-and-assessing-overweight-obesity-and-central-adiposity",
  },
  mifflin: {
    short: "Mifflin 1990",
    name: "Mifflin, St Jeor and others, 1990",
    what: "the formula for calories at rest, from 498 healthy people aged 19 to 78",
    url: "https://pubmed.ncbi.nlm.nih.gov/2305711/",
  },
  frankenfield: {
    short: "Frankenfield 2005",
    name: "Frankenfield and others, 2005 (review)",
    what: "this formula was within 10% of the measured value for more people than the others",
    url: "https://pubmed.ncbi.nlm.nih.gov/15883556/",
  },
  faoPal: {
    short: "FAO/WHO",
    name: "FAO/WHO/UNU, Human energy requirements",
    what: "the official activity ranges (table 5.3)",
    url: "https://www.fao.org/4/Y5686e/y5686e07.htm",
  },
  navyMen: {
    short: "US Navy",
    name: "Hodgdon and Beckett, 1984 (US Navy, men)",
    what: "body fat from tape measurements, standard error about 3.5 points",
    url: "https://apps.dtic.mil/sti/pdfs/ADA143890.pdf",
  },
  navyWomen: {
    short: "US Navy",
    name: "Hodgdon and Beckett, 1984 (US Navy, women)",
    what: "the same method for women",
    url: "https://apps.dtic.mil/sti/pdfs/ADA146456.pdf",
  },
  nhsLose: {
    short: "NHS: weight loss",
    name: "NHS, Obesity treatment",
    what: "0.5 to 1 kg a week; losing 5 to 10% of your weight can already improve your health",
    url: "https://www.nhs.uk/conditions/obesity/treatment/",
  },
  nhsCalories: {
    short: "NHS: calories",
    name: "NHS, Calorie counting",
    what: "about 600 kcal less a day",
    url: "https://www.nhs.uk/better-health/lose-weight/calorie-counting/",
  },
  nhsGain: {
    short: "NHS: gaining weight",
    name: "NHS, Healthy ways to gain weight",
    what: "about 300 to 500 kcal more a day, and when to speak to a doctor",
    url: "https://www.nhs.uk/live-well/healthy-weight/advice-for-underweight-adults/",
  },
  whoMove: {
    short: "WHO: movement",
    name: "WHO Europe, Everyday actions for better health",
    what: "150 to 300 minutes of movement a week, and muscles at least twice",
    url: "https://www.who.int/europe/news-room/fact-sheets/item/a-healthy-lifestyle---who-recommendations",
  },
  whoDiet: {
    short: "WHO: diet",
    name: "WHO, Healthy diet",
    what: "fat, saturated fat, salt, fruit, vegetables and fibre",
    url: "https://www.who.int/news-room/fact-sheets/detail/healthy-diet",
  },
  harvard: {
    short: "Harvard Health",
    name: "Harvard Health, Calorie counting made easy",
    what: "not under 1,200 kcal (women) or 1,500 kcal (men) without a health professional",
    url: "https://www.health.harvard.edu/staying-healthy/calorie-counting-made-easy",
  },
  issn: {
    short: "ISSN 2017",
    name: "ISSN position stand, 2017",
    what: "protein for people who exercise: 1.4 to 2.0 g per kg a day",
    url: "https://pubmed.ncbi.nlm.nih.gov/28642676/",
  },
  dgeProtein: {
    short: "DGE",
    name: "DGE, protein reference values",
    what: "0.8 g per kg for adults, an estimate of 1.0 g from 65",
    url: "https://www.dge.de/wissenschaft/referenzwerte/protein/",
  },
  dgeNuts: {
    short: "DGE",
    name: "DGE, pulses and nuts",
    what: "a small handful of nuts every day, only 1 to 2 Brazil nuts",
    url: "https://www.dge.de/gesunde-ernaehrung/gut-essen-und-trinken/dge-empfehlungen/huelsenfruechte-und-nuesse/",
  },
  bfrFlax: {
    short: "BfR 2026",
    name: "BfR, cyanide and cadmium in flax seeds (June 2026)",
    what: "15 to 20 g of ground raw flax seeds a day for adults",
    url: "https://www.bfr.bund.de/mitteilung/blausaeure-und-cadmium-in-leinsamen/",
  },
  bfsBrazil: {
    short: "BfS",
    name: "BfS, Brazil nuts",
    what: "who should rather not eat them (radium)",
    url: "https://www.bfs.de/DE/themen/ion/umwelt/lebensmittel/paranuesse/paranuesse.html",
  },
  euLabel: {
    short: "EU 1169/2011",
    name: "Regulation (EU) No 1169/2011",
    what: "the list of allergens (Annex II) and the calories per gram of each nutrient (Annex XIV)",
    url: "https://eur-lex.europa.eu/eli/reg/2011/1169/oj",
  },
} as const satisfies Record<string, Source>;

export type SourceId = keyof typeof SOURCES;
