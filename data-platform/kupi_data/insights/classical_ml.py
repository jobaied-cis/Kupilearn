"""Classical ML: predict whether a learner will master a topic (score >= 0.7 on
the next attempt) from engineered features, with scikit-learn gradient
boosting (or XGBoost / LightGBM when installed)."""
from __future__ import annotations

from collections import defaultdict


def build_dataset(rows: list[dict]) -> tuple[list[list[float]], list[int]]:
    """Features per (student, topic) attempt history: mean, last, attempts, trend, avg duration -> next score >= 0.7."""
    hist = defaultdict(list)
    for r in sorted(rows, key=lambda r: r["date"]):
        hist[(r["student_id"], r["topic_id"])].append(r)
    X, y = [], []
    for attempts in hist.values():
        for i in range(1, len(attempts)):
            prev = attempts[:i]
            scores = [a["score"] for a in prev]
            X.append([sum(scores) / len(scores), scores[-1], len(prev), scores[-1] - scores[0], sum(a["duration_sec"] for a in prev) / len(prev) / 600])
            y.append(int(attempts[i]["score"] >= 0.7))
    return X, y


def train_mastery_model(rows: list[dict], algorithm: str = "sklearn") -> dict:
    from sklearn.metrics import roc_auc_score
    from sklearn.model_selection import train_test_split

    X, y = build_dataset(rows)
    X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.25, random_state=0, stratify=y if len(set(y)) > 1 else None)
    if algorithm == "xgboost":
        from xgboost import XGBClassifier
        model = XGBClassifier(n_estimators=200, max_depth=3, learning_rate=0.1)
    elif algorithm == "lightgbm":
        from lightgbm import LGBMClassifier
        model = LGBMClassifier(n_estimators=200, learning_rate=0.05)
    else:
        from sklearn.ensemble import GradientBoostingClassifier
        model = GradientBoostingClassifier(random_state=0)
    model.fit(X_tr, y_tr)
    auc = roc_auc_score(y_te, model.predict_proba(X_te)[:, 1]) if len(set(y_te)) > 1 else float("nan")
    return {"model": model, "algorithm": algorithm, "test_auc": auc, "n_train": len(X_tr), "n_test": len(X_te)}
