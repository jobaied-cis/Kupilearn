import { createHash, randomUUID } from "node:crypto";
import { findTopic, getClass } from "../../../src/lib/nctb/catalog";
import { createRng, randInt } from "../../../src/lib/practice/engine";
import { JsonStore } from "../../shared/json-store";

/**
 * Interactive learning activities: generation, delivery and grading.
 *
 * Activity types:
 *   - number_puzzle   arithmetic built from the topic (LCM/HCF, fractions, equations, area)
 *   - term_match      match key terms to their Bengali NCTB names / meanings
 *   - sequence_order  put the steps of a method in the right order
 * Answers are stored server-side only; clients receive prompts and options,
 * never the answer key.
 */
export type ActivityType = "number_puzzle" | "term_match" | "sequence_order";

export interface ExerciseItem {
  id: string;
  prompt: string;
  options?: string[];
  answer: string;
  explanation: string;
}

export interface InteractiveExercise {
  id: string;
  type: ActivityType;
  classLevel: number;
  topicId: string;
  title: string;
  instructions: string;
  items: ExerciseItem[];
  createdAt: string;
}

export interface ActivitySubmission {
  submissionId: string;
  exerciseId: string;
  studentId: string;
  responses: Record<string, string>;
  correct: number;
  total: number;
  score: number;
  feedback: { itemId: string; correct: boolean; explanation: string }[];
  submittedAt: string;
}

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

function numberPuzzleItems(topicId: string, seed: string, n = 4): ExerciseItem[] {
  const rng = createRng(seed);
  return Array.from({ length: n }, (_, i) => {
    const id = `q${i + 1}`;
    if (topicId.includes("factors")) {
      const a = randInt(rng, 4, 18);
      const b = randInt(rng, 4, 18);
      const lcm = (a * b) / gcd(a, b);
      return { id, prompt: `Find the LCM of ${a} and ${b}.`, answer: String(lcm), explanation: `LCM = (${a} × ${b}) ÷ HCF(${gcd(a, b)}) = ${lcm}.` };
    }
    if (topicId.includes("fraction")) {
      const d1 = randInt(rng, 2, 6);
      const d2 = randInt(rng, 2, 6);
      const n1 = randInt(rng, 1, d1 - 1 || 1);
      const n2 = randInt(rng, 1, d2 - 1 || 1);
      const num = n1 * d2 + n2 * d1;
      const den = d1 * d2;
      const g = gcd(num, den);
      return { id, prompt: `Add ${n1}/${d1} + ${n2}/${d2}. Give the answer in simplest form (a/b).`, answer: `${num / g}/${den / g}`, explanation: `Common denominator ${den}: ${n1 * d2}/${den} + ${n2 * d1}/${den} = ${num}/${den} = ${num / g}/${den / g}.` };
    }
    if (topicId.includes("area")) {
      const l = randInt(rng, 3, 15);
      const w = randInt(rng, 2, 12);
      return { id, prompt: `A rectangle is ${l} cm long and ${w} cm wide. What is its area in cm²?`, answer: String(l * w), explanation: `Area = length × width = ${l} × ${w} = ${l * w} cm².` };
    }
    const x = randInt(rng, 2, 20);
    const k = randInt(rng, 1, 15);
    return { id, prompt: `Solve for x: x + ${k} = ${x + k}`, answer: String(x), explanation: `Subtract ${k} from both sides: x = ${x + k} − ${k} = ${x}.` };
  });
}

function termMatchItems(keyTerms: string[], topicTitle: string): ExerciseItem[] {
  return keyTerms.slice(0, 4).map((term, i) => ({
    id: `q${i + 1}`,
    prompt: `Complete the key term from "${topicTitle}": ${term.slice(0, 1)}${" _".repeat(Math.max(2, term.length - 1))} (${term.length} letters).`,
    options: [...keyTerms].sort((a, b) => a.localeCompare(b)),
    answer: term,
    explanation: `"${term}" is a key term of ${topicTitle}.`,
  }));
}

const SEQUENCE_METHODS: Record<string, string[]> = {
  "math-equations": ["Write the equation", "Do the same operation on both sides", "Simplify to find x", "Verify by substituting x"],
  "math-fractions": ["Find a common denominator", "Convert each fraction", "Add the numerators", "Simplify the result"],
  default: ["Read the question carefully", "Identify what is given", "Apply the method", "Check your answer"],
};

function sequenceItems(topicId: string): ExerciseItem[] {
  const key = Object.keys(SEQUENCE_METHODS).find((k) => topicId.endsWith(k)) ?? "default";
  const steps = SEQUENCE_METHODS[key]!;
  const shuffled = [...steps].sort((a, b) => createHash("md5").update(a).digest()[0]! - createHash("md5").update(b).digest()[0]!);
  return [
    {
      id: "q1",
      prompt: "Put these steps in the correct order (answer with the step letters, e.g. B,A,D,C).",
      options: shuffled.map((s, i) => `${String.fromCharCode(65 + i)}. ${s}`),
      answer: steps.map((s) => String.fromCharCode(65 + shuffled.indexOf(s))).join(","),
      explanation: `Correct order: ${steps.join(" → ")}.`,
    },
  ];
}

export class ActivityRepository {
  readonly exercises: JsonStore<InteractiveExercise>;
  readonly submissions: JsonStore<ActivitySubmission>;

  constructor(memory = process.env.VITEST === "true") {
    this.exercises = new JsonStore("interactive-exercises", { memory });
    this.submissions = new JsonStore("interactive-submissions", { memory });
  }

  create(classLevel: number, topicId: string, type: ActivityType, seed: string = randomUUID()): InteractiveExercise {
    const found = findTopic(classLevel, topicId);
    if (!found) throw new Error(`Unknown topic ${topicId} for class ${classLevel}`);
    const items =
      type === "number_puzzle"
        ? numberPuzzleItems(topicId, seed)
        : type === "term_match"
          ? termMatchItems(found.topic.keyTerms.length ? found.topic.keyTerms : [found.topic.title], found.topic.title)
          : sequenceItems(topicId);
    const exercise: InteractiveExercise = {
      id: `ex-${createHash("sha256").update(`${classLevel}:${topicId}:${type}:${seed}`).digest("hex").slice(0, 12)}`,
      type,
      classLevel,
      topicId,
      title: `${found.topic.title} — ${type.replace("_", " ")}`,
      instructions: type === "number_puzzle" ? "Type each answer as a number or fraction." : "Choose or type your answer for each item.",
      items,
      createdAt: new Date().toISOString(),
    };
    return this.exercises.set(exercise.id, exercise);
  }

  /** Catalog of ready-made activities for a class (one per topic and suitable type). */
  catalog(classLevel: number, subjectId?: string) {
    const cls = getClass(classLevel);
    if (!cls) return [];
    return cls.subjects
      .filter((s) => !subjectId || s.id === subjectId)
      .flatMap((s) =>
        s.chapters.flatMap((c) =>
          c.topics.map((t) => ({
            activityKey: `${classLevel}:${t.id}`,
            subject: s.title,
            chapter: c.title,
            topicId: t.id,
            topic: t.title,
            types: (s.id.endsWith("math") ? ["number_puzzle", "sequence_order", "term_match"] : ["term_match", "sequence_order"]) as ActivityType[],
          })),
        ),
      );
  }

  grade(exerciseId: string, studentId: string, responses: Record<string, string>): ActivitySubmission {
    const ex = this.exercises.get(exerciseId);
    if (!ex) throw new Error(`Unknown exercise ${exerciseId}`);
    const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, "");
    const feedback = ex.items.map((item) => {
      const correct = norm(responses[item.id] ?? "") === norm(item.answer);
      return { itemId: item.id, correct, explanation: item.explanation };
    });
    const correct = feedback.filter((f) => f.correct).length;
    const submission: ActivitySubmission = {
      submissionId: `sub-${randomUUID().slice(0, 12)}`,
      exerciseId,
      studentId,
      responses,
      correct,
      total: ex.items.length,
      score: ex.items.length ? correct / ex.items.length : 0,
      feedback,
      submittedAt: new Date().toISOString(),
    };
    return this.submissions.set(submission.submissionId, submission);
  }

  results(filter: { studentId?: string; exerciseId?: string }) {
    return this.submissions.values().filter((s) => (!filter.studentId || s.studentId === filter.studentId) && (!filter.exerciseId || s.exerciseId === filter.exerciseId));
  }
}

/** Public view of an exercise: no answers or explanations. */
export function publicExercise(ex: InteractiveExercise) {
  return { ...ex, items: ex.items.map((item) => ({ id: item.id, prompt: item.prompt, options: item.options })) };
}
