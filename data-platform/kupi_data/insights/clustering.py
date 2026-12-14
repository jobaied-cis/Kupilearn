"""Clustering / segmentation: k-means learner segments (scikit-learn when
installed, otherwise a pure-Python k-means with the same interface)."""
from __future__ import annotations

from kupi_data.insights.rules import learner_stats


def _kmeans(points: list[list[float]], k: int, iters: int = 25) -> list[int]:
    centroids = [points[0]]
    while len(centroids) < min(k, len(points)):
        centroids.append(max(points, key=lambda p: min(sum((a - b) ** 2 for a, b in zip(p, c)) for c in centroids)))
    labels = [0] * len(points)
    for _ in range(iters):
        labels = [min(range(len(centroids)), key=lambda i: sum((a - b) ** 2 for a, b in zip(p, centroids[i]))) for p in points]
        for i in range(len(centroids)):
            members = [p for p, lab in zip(points, labels) if lab == i]
            if members:
                centroids[i] = [sum(col) / len(members) for col in zip(*members)]
    return labels


def segment_learners(rows: list[dict], k: int = 3) -> list[dict]:
    stats = learner_stats(rows)
    max_att = max((s["attempts"] for s in stats), default=1)
    points = [[s["accuracy"], s["attempts"] / max_att] for s in stats]
    try:
        from sklearn.cluster import KMeans

        labels = KMeans(n_clusters=min(k, len(points)), n_init=10, random_state=0).fit_predict(points).tolist()
        engine = "scikit-learn"
    except ImportError:
        labels, engine = _kmeans(points, k), "pure-python"
    by_label: dict[int, list[float]] = {}
    for s, lab in zip(stats, labels):
        by_label.setdefault(lab, []).append(s["accuracy"])
    name = {lab: ("confident" if sum(v) / len(v) >= 0.75 else "steady" if sum(v) / len(v) >= 0.5 else "needs_support") for lab, v in by_label.items()}
    return [{**s, "segment": name[lab], "engine": engine} for s, lab in zip(stats, labels)]
