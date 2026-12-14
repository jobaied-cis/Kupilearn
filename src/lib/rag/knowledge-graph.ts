import { conceptTerms } from "../ai/token-optimization/graphify-compressor";
import type { CurriculumChunk } from "./chunking";

/**
 * Curriculum Knowledge Graph ("Knowledge Graph / Other Graph Methods").
 *
 * Nodes: Class, Subject, Chapter, Topic, Concept (key terms + salient words).
 * Edges: HAS_SUBJECT, HAS_CHAPTER, HAS_TOPIC, COVERS_CONCEPT,
 *        PRECEDES (topic order inside a chapter ⇒ soft prerequisite),
 *        RELATED_TO (topics sharing concepts).
 *
 * Built in memory from the curriculum chunks; the same model is persisted in
 * Neo4j by src/lib/curriculum/graph (schema.cypher) for production.
 */
export type KgNodeType = "class" | "subject" | "chapter" | "topic" | "concept";
export type KgEdgeType = "HAS_SUBJECT" | "HAS_CHAPTER" | "HAS_TOPIC" | "COVERS_CONCEPT" | "PRECEDES" | "RELATED_TO";

export interface KgNode {
  id: string;
  type: KgNodeType;
  label: string;
  chunkIds: string[];
}

export interface KgEdge {
  from: string;
  to: string;
  type: KgEdgeType;
  weight: number;
}

export class KnowledgeGraph {
  readonly nodes = new Map<string, KgNode>();
  readonly edges: KgEdge[] = [];
  private readonly adjacency = new Map<string, KgEdge[]>();

  addNode(id: string, type: KgNodeType, label: string, chunkId?: string): KgNode {
    let node = this.nodes.get(id);
    if (!node) {
      node = { id, type, label, chunkIds: [] };
      this.nodes.set(id, node);
    }
    if (chunkId && !node.chunkIds.includes(chunkId)) node.chunkIds.push(chunkId);
    return node;
  }

  addEdge(from: string, to: string, type: KgEdgeType, weight = 1): void {
    if (this.adjacency.get(from)?.some((e) => e.to === to && e.type === type)) return;
    const edge = { from, to, type, weight };
    this.edges.push(edge);
    this.adjacency.set(from, [...(this.adjacency.get(from) ?? []), edge]);
    this.adjacency.set(to, [...(this.adjacency.get(to) ?? []), { ...edge, from: to, to: from }]);
  }

  neighbours(id: string): KgEdge[] {
    return this.adjacency.get(id) ?? [];
  }

  /** Breadth-first expansion up to `hops`, returning node ids with their hop distance. */
  expand(seedIds: string[], hops = 2): Map<string, number> {
    const dist = new Map(seedIds.filter((s) => this.nodes.has(s)).map((s) => [s, 0]));
    let frontier = [...dist.keys()];
    for (let h = 1; h <= hops; h += 1) {
      const next: string[] = [];
      for (const id of frontier) {
        for (const e of this.neighbours(id)) {
          if (!dist.has(e.to)) {
            dist.set(e.to, h);
            next.push(e.to);
          }
        }
      }
      frontier = next;
    }
    return dist;
  }

  stats() {
    const byType: Record<string, number> = {};
    for (const n of this.nodes.values()) byType[n.type] = (byType[n.type] ?? 0) + 1;
    return { nodes: this.nodes.size, edges: this.edges.length, byType };
  }
}

export function buildKnowledgeGraph(chunks: CurriculumChunk[]): KnowledgeGraph {
  const kg = new KnowledgeGraph();
  const topicsByChapter = new Map<string, string[]>();
  const conceptTopics = new Map<string, Set<string>>();
  for (const c of chunks) {
    const classId = `class:${c.classLevel}`;
    const subjectId = `subject:${c.classLevel}:${c.subjectId}`;
    const chapterId = `chapter:${c.classLevel}:${c.chapterId}`;
    const topicId = `topic:${c.classLevel}:${c.topicId}`;
    kg.addNode(classId, "class", `Class ${c.classLevel}`);
    kg.addNode(subjectId, "subject", c.subject);
    kg.addNode(chapterId, "chapter", c.chapter);
    kg.addNode(topicId, "topic", c.topic, c.id);
    kg.addEdge(classId, subjectId, "HAS_SUBJECT");
    kg.addEdge(subjectId, chapterId, "HAS_CHAPTER");
    kg.addEdge(chapterId, topicId, "HAS_TOPIC");
    const list = topicsByChapter.get(chapterId) ?? [];
    if (!list.includes(topicId)) list.push(topicId);
    topicsByChapter.set(chapterId, list);
    const concepts = new Set([...c.keyTerms.map((k) => k.toLowerCase()), ...conceptTerms(c.topic)]);
    for (const concept of concepts) {
      const conceptId = `concept:${concept}`;
      kg.addNode(conceptId, "concept", concept, c.id);
      kg.addEdge(topicId, conceptId, "COVERS_CONCEPT");
      conceptTopics.set(conceptId, (conceptTopics.get(conceptId) ?? new Set()).add(topicId));
    }
  }
  for (const topics of topicsByChapter.values()) {
    for (let i = 1; i < topics.length; i += 1) kg.addEdge(topics[i - 1] as string, topics[i] as string, "PRECEDES");
  }
  for (const topics of conceptTopics.values()) {
    const list = [...topics];
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length && j < i + 6; j += 1) kg.addEdge(list[i] as string, list[j] as string, "RELATED_TO", 0.5);
    }
  }
  return kg;
}
