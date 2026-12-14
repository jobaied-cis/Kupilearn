"""Graph DB (Neo4j): curriculum concept graph + prerequisite edges.
Same model as src/lib/curriculum/graph/schema.cypher and src/lib/rag/knowledge-graph.ts."""
from __future__ import annotations

import json
import os
from pathlib import Path

CATALOG = Path(__file__).resolve().parents[3] / "data" / "curriculum" / "nctb-catalog.json"


def load_catalog_graph(uri: str | None = None) -> int:
    from neo4j import GraphDatabase

    driver = GraphDatabase.driver(uri or os.environ.get("NEO4J_URI", "neo4j://localhost:7687"),
                                  auth=(os.environ.get("NEO4J_USERNAME", "neo4j"), os.environ.get("NEO4J_PASSWORD", "password")))
    data = json.loads(CATALOG.read_text(encoding="utf-8"))
    count = 0
    with driver.session() as s:
        for cls in data["classes"]:
            for subject in cls["subjects"]:
                for chapter in subject["chapters"]:
                    prev = None
                    for topic in chapter["topics"]:
                        s.run("""MERGE (c:Chapter {id: $cid}) SET c.title = $ctitle
                                 MERGE (t:Topic {id: $tid}) SET t.title = $title, t.classLevel = $cls
                                 MERGE (c)-[:HAS_TOPIC]->(t)
                                 WITH t UNWIND $terms AS term MERGE (k:Concept {name: toLower(term)}) MERGE (t)-[:COVERS_CONCEPT]->(k)""",
                              cid=chapter["id"], ctitle=chapter["title"], tid=topic["id"], title=topic["title"], cls=cls["classLevel"], terms=topic["keyTerms"])
                        if prev:
                            s.run("MATCH (a:Topic {id: $a}), (b:Topic {id: $b}) MERGE (a)-[:PRECEDES]->(b)", a=prev, b=topic["id"])
                        prev = topic["id"]
                        count += 1
    driver.close()
    return count
