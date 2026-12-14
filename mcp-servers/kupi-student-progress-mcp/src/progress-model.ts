import { findTopic } from "../../../src/lib/nctb/catalog";
import { getCurriculumIndex } from "../../../src/lib/rag/hybrid-search";
import { JsonStore } from "../../shared/json-store";

/**
 * Student progress domain model: milestones, completed activities and
 * per-topic mastery (exponentially weighted accuracy), plus the logic that
 * turns them into a performance summary and next-step recommendations.
 */
export type MilestoneStatus = "not_started" | "in_progress" | "achieved";

export interface Milestone {
  id: string;
  title: string;
  topicId?: string;
  status: MilestoneStatus;
  updatedAt: string;
}

export interface CompletedActivity {
  activityId: string;
  kind: "lesson" | "practice" | "quiz" | "game" | "interactive";
  topicId: string;
  score: number; // 0..1
  durationSec: number;
  completedAt: string;
}

export interface StudentProgress {
  studentId: string;
  classLevel: number;
  milestones: Milestone[];
  activities: CompletedActivity[];
  mastery: Record<string, number>; // topicId -> 0..1
}

export const MASTERY_ALPHA = 0.4;
export const NEEDS_ATTENTION_BELOW = 0.6;

export class ProgressRepository {
  constructor(private readonly store = new JsonStore<StudentProgress>("student-progress", { memory: process.env.NODE_ENV === "test" || process.env.VITEST === "true" })) {}

  get(studentId: string, classLevel = 6): StudentProgress {
    return this.store.get(studentId) ?? { studentId, classLevel, milestones: [], activities: [], mastery: {} };
  }

  save(p: StudentProgress): StudentProgress {
    return this.store.set(p.studentId, p);
  }

  recordActivity(studentId: string, activity: CompletedActivity, classLevel?: number): StudentProgress {
    const p = this.get(studentId, classLevel);
    p.activities.push(activity);
    const prev = p.mastery[activity.topicId];
    p.mastery[activity.topicId] = prev === undefined ? activity.score : MASTERY_ALPHA * activity.score + (1 - MASTERY_ALPHA) * prev;
    return this.save(p);
  }

  upsertMilestone(studentId: string, milestone: Omit<Milestone, "updatedAt">): StudentProgress {
    const p = this.get(studentId);
    const updated = { ...milestone, updatedAt: new Date().toISOString() };
    const i = p.milestones.findIndex((m) => m.id === milestone.id);
    if (i >= 0) p.milestones[i] = updated;
    else p.milestones.push(updated);
    return this.save(p);
  }
}

export function performanceSummary(p: StudentProgress) {
  const scores = p.activities.map((a) => a.score);
  const avg = scores.length ? scores.reduce((s, x) => s + x, 0) / scores.length : 0;
  const recent = scores.slice(-5);
  const earlier = scores.slice(-10, -5);
  const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);
  const trend = earlier.length && recent.length ? mean(recent) - mean(earlier) : 0;
  const entries = Object.entries(p.mastery).sort((a, b) => b[1] - a[1]);
  return {
    studentId: p.studentId,
    activitiesCompleted: p.activities.length,
    averageScore: Number(avg.toFixed(3)),
    trend: trend > 0.05 ? "improving" : trend < -0.05 ? "declining" : "steady",
    totalMinutes: Math.round(p.activities.reduce((s, a) => s + a.durationSec, 0) / 60),
    milestonesAchieved: p.milestones.filter((m) => m.status === "achieved").length,
    strengths: entries.filter(([, m]) => m >= 0.8).slice(0, 5).map(([topicId, mastery]) => ({ topicId, mastery })),
    needsAttention: entries.filter(([, m]) => m < NEEDS_ATTENTION_BELOW).reverse().slice(0, 5).map(([topicId, mastery]) => ({ topicId, mastery })),
  };
}

/** Recommendations: review weak topics first, then the next topic in the knowledge graph (PRECEDES edge). */
export function learningRecommendations(p: StudentProgress, max = 5) {
  const recs: { topicId: string; title: string; action: "review" | "advance"; reason: string }[] = [];
  const titleOf = (topicId: string) => findTopic(p.classLevel, topicId)?.topic.title ?? topicId;
  for (const [topicId, mastery] of Object.entries(p.mastery).sort((a, b) => a[1] - b[1])) {
    if (mastery < NEEDS_ATTENTION_BELOW) {
      recs.push({ topicId, title: titleOf(topicId), action: "review", reason: `Mastery ${(mastery * 100).toFixed(0)}% is below 60%` });
    }
  }
  const kg = getCurriculumIndex().graph;
  for (const [topicId, mastery] of Object.entries(p.mastery)) {
    if (mastery < 0.8) continue;
    for (const edge of kg.neighbours(`topic:${p.classLevel}:${topicId}`)) {
      if (edge.type !== "PRECEDES") continue;
      const nextId = edge.to.split(":").slice(2).join(":");
      if (p.mastery[nextId] === undefined && !recs.some((r) => r.topicId === nextId)) {
        recs.push({ topicId: nextId, title: titleOf(nextId), action: "advance", reason: `You mastered ${titleOf(topicId)}; this comes next` });
      }
    }
  }
  return recs.slice(0, max);
}
