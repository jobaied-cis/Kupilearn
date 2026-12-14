/**
 * Bengali language understanding helpers (Fine-tuning / Adaptation:
 * "Bengali language understanding is another important consideration").
 *
 * - Script detection decides whether the tutor answers in Bengali, English
 *   or mixed Banglish, matching the student.
 * - A curriculum glossary pins NCTB Bengali terminology so every model uses
 *   the same academic words (e.g. "ল.সা.গু" for LCM), which the evaluation
 *   harness checks in its Bengali-quality dimension.
 */
export type StudentLanguage = "bn" | "en" | "mixed";

const BENGALI = /[ঀ-৿]/g;
const LATIN = /[A-Za-z]/g;

export function detectLanguage(text: string): StudentLanguage {
  const bn = text.match(BENGALI)?.length ?? 0;
  const en = text.match(LATIN)?.length ?? 0;
  if (bn === 0 && en === 0) return "en";
  const share = bn / (bn + en);
  if (share > 0.7) return "bn";
  if (share < 0.15) return "en";
  return "mixed";
}

/** NCTB academic terminology: English → Bengali. */
export const CURRICULUM_GLOSSARY: Record<string, string> = {
  fraction: "ভগ্নাংশ",
  numerator: "লব",
  denominator: "হর",
  LCM: "ল.সা.গু",
  HCF: "গ.সা.গু",
  ratio: "অনুপাত",
  percentage: "শতকরা",
  integer: "পূর্ণসংখ্যা",
  equation: "সমীকরণ",
  variable: "চলক",
  expression: "রাশি",
  angle: "কোণ",
  triangle: "ত্রিভুজ",
  area: "ক্ষেত্রফল",
  perimeter: "পরিসীমা",
  photosynthesis: "সালোকসংশ্লেষণ",
  chlorophyll: "ক্লোরোফিল",
  prime: "মৌলিক সংখ্যা",
  add: "যোগ",
  subtract: "বিয়োগ",
  multiply: "গুণ",
  divide: "ভাগ",
  plant: "উদ্ভিদ",
  food: "খাদ্য",
};

const BN_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];

export function toBengaliDigits(value: string | number): string {
  return String(value).replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)] as string);
}

export function fromBengaliDigits(value: string): string {
  return value.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
}

/** Glossary lines for the terms that appear in the question/context (keeps prompts short). */
export function relevantGlossary(text: string): string[] {
  const lower = text.toLowerCase();
  return Object.entries(CURRICULUM_GLOSSARY)
    .filter(([en, bn]) => lower.includes(en.toLowerCase()) || text.includes(bn))
    .map(([en, bn]) => `${en} = ${bn}`);
}

/**
 * Cross-lingual query expansion for retrieval: Bengali curriculum terms in the
 * question are followed by their English equivalents (and vice versa), so a
 * Bengali question finds English-indexed curriculum chunks.
 */
export function expandQuery(question: string): string {
  const lower = question.toLowerCase();
  const extra = Object.entries(CURRICULUM_GLOSSARY)
    .filter(([en, bn]) => question.includes(bn) || lower.includes(en.toLowerCase()))
    .flatMap(([en, bn]) => [en, bn])
    .filter((t) => !question.includes(t) && !lower.includes(t.toLowerCase()));
  return extra.length ? `${question} ${extra.join(" ")}` : question;
}

/** Share of expected Bengali glossary terms used in an answer (evaluation signal). */
export function glossaryAdherence(question: string, answer: string): number {
  const expected = Object.entries(CURRICULUM_GLOSSARY).filter(([en]) => question.toLowerCase().includes(en.toLowerCase()));
  if (expected.length === 0) return 1;
  return expected.filter(([, bn]) => answer.includes(bn)).length / expected.length;
}
