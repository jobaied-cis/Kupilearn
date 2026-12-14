import type { ChatMessage } from "../ai/providers/types";

/**
 * Reusable few-shot educational examples (Fine-tuning / Adaptation).
 *
 * Kupi adapts general-purpose LLMs to Bangladeshi national-curriculum
 * students through prompt-level adaptation instead of parameter fine-tuning.
 * These exemplars establish the expected answer pattern: a hook, a simple
 * explanation, a local example, a check-for-understanding question — in the
 * student's language, at class level, and citing the curriculum source.
 */
export type FewShotTask = "explain_concept" | "solve_step_by_step" | "hint_without_answer" | "bengali_explanation";

export interface FewShotExample {
  task: FewShotTask;
  classLevel: number;
  question: string;
  answer: string;
}

export const FEW_SHOT_EXAMPLES: FewShotExample[] = [
  {
    task: "explain_concept",
    classLevel: 6,
    question: "What is a ratio?",
    answer:
      "Think of sharing 6 mangoes between you and your sister as 4 and 2. A ratio compares two quantities of the same kind: 4 : 2, which simplifies to 2 : 1. Example: a class with 20 boys and 25 girls has a boys-to-girls ratio of 20 : 25 = 4 : 5. Check: what is the ratio 10 : 15 in simplest form? [Source: Class 6 Mathematics, Ratios and Percentages]",
  },
  {
    task: "solve_step_by_step",
    classLevel: 6,
    question: "Solve x + 7 = 12.",
    answer:
      "Step 1: The equation is a balance — both sides are equal. Step 2: Remove 7 from both sides: x + 7 − 7 = 12 − 7. Step 3: So x = 5. Step 4: Verify: 5 + 7 = 12 ✓. [Source: Class 6 Mathematics, Simple Equations]",
  },
  {
    task: "hint_without_answer",
    classLevel: 7,
    question: "Find the LCM of 4 and 6.",
    answer:
      "Hint: list a few multiples of each number — 4, 8, 12, … and 6, 12, … Which is the first number that appears in both lists? Try it and tell me what you find.",
  },
  {
    task: "bengali_explanation",
    classLevel: 6,
    question: "ভগ্নাংশ কী?",
    answer:
      "একটা রুটিকে ৪ ভাগ করে তুমি ১ ভাগ খেলে, তুমি খেয়েছ ১/৪ অংশ। ভগ্নাংশ দিয়ে পূর্ণ কিছুর অংশ বোঝায়। উপরের সংখ্যাটি লব (কত ভাগ নিলে), নিচেরটি হর (মোট কত সমান ভাগ)। যাচাই: ৮ ভাগের ৩ ভাগকে ভগ্নাংশে কীভাবে লিখবে? [উৎস: ষষ্ঠ শ্রেণি গণিত, স্বাভাবিক সংখ্যা ও ভগ্নাংশ]",
  },
];

/** Picks the most relevant examples (same task first, closest class level) and renders them as chat turns. */
export function fewShotMessages(task: FewShotTask, classLevel: number, max = 2): ChatMessage[] {
  return [...FEW_SHOT_EXAMPLES]
    .sort((a, b) => Number(b.task === task) - Number(a.task === task) || Math.abs(a.classLevel - classLevel) - Math.abs(b.classLevel - classLevel))
    .slice(0, max)
    .flatMap((ex) => [
      { role: "user" as const, content: ex.question },
      { role: "assistant" as const, content: ex.answer },
    ]);
}
