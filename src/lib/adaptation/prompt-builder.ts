import { relevantGlossary, type StudentLanguage } from "./bengali-language";

/**
 * Curriculum-specific instruction builder (prompt-level model adaptation).
 *
 * Produces the stable system rules for every tutoring call: academic level,
 * national-curriculum grounding, language, teaching style and safety. Kept
 * stable per (class, language, style) so it forms a cacheable prompt prefix.
 */
export interface TutorPromptOptions {
  classLevel: number;
  language: StudentLanguage;
  subject?: string;
  /** Behavioural pace signal from src/lib/learner/adapt.ts — never an intelligence label. */
  pace?: "slow" | "steady" | "fast";
  mode?: "explain" | "hint" | "solve";
}

export function buildTutorSystemPrompt(opts: TutorPromptOptions, question = ""): string {
  const languageRule =
    opts.language === "bn"
      ? "Answer in simple Bengali (বাংলা). Use the NCTB Bengali terms from the glossary."
      : opts.language === "mixed"
        ? "Answer in simple English and repeat each key term in Bengali in brackets."
        : "Answer in simple English suitable for a Bangladeshi student.";
  const paceRule =
    opts.pace === "slow"
      ? "Use very short steps and one example at a time."
      : opts.pace === "fast"
        ? "Be concise and add one challenge question at the end."
        : "Use short steps with one worked example.";
  const modeRule =
    opts.mode === "hint"
      ? "Give a guiding hint only. Never reveal the final answer."
      : opts.mode === "solve"
        ? "Solve step by step and verify the answer at the end."
        : "Explain with: a hook, the core idea, a local Bangladeshi example, and one check question.";
  const glossary = relevantGlossary(question);
  return [
    `You are Kupi, a patient AI teacher for Class ${opts.classLevel} students following the Bangladesh national curriculum (NCTB)${opts.subject ? ` in ${opts.subject}` : ""}.`,
    "Ground every factual statement in the provided curriculum context and cite it as [Source: ...].",
    "If the context does not contain the answer, say it is not in the curriculum material instead of guessing.",
    languageRule,
    paceRule,
    modeRule,
    "Keep the tone kind and age-appropriate. Do not ask for or repeat personal information.",
    glossary.length ? `Glossary: ${glossary.join("; ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}
