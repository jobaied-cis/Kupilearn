"""Deep learning: a small Deep Knowledge Tracing (DKT) LSTM in PyTorch that
predicts per-topic correctness of a learner's next attempt from their
attempt sequence (Piech et al., 2015)."""
from __future__ import annotations


def build_dkt(num_topics: int, hidden: int = 64):
    import torch
    from torch import nn

    class DKT(nn.Module):
        def __init__(self):
            super().__init__()
            self.lstm = nn.LSTM(input_size=2 * num_topics, hidden_size=hidden, batch_first=True)
            self.out = nn.Linear(hidden, num_topics)

        def forward(self, x):  # x: [batch, time, 2*num_topics] one-hot (topic, correct)
            h, _ = self.lstm(x)
            return torch.sigmoid(self.out(h))

    return DKT()


def encode_sequences(rows: list[dict], topics: list[str]):
    import torch

    index = {t: i for i, t in enumerate(topics)}
    by_student: dict[str, list[dict]] = {}
    for r in sorted(rows, key=lambda r: r["date"]):
        by_student.setdefault(r["student_id"], []).append(r)
    seqs = []
    for attempts in by_student.values():
        x = torch.zeros(len(attempts), 2 * len(topics))
        for t, a in enumerate(attempts):
            x[t, index[a["topic_id"]] + (len(topics) if a["score"] >= 0.7 else 0)] = 1
        seqs.append((x, [index[a["topic_id"]] for a in attempts], [float(a["score"] >= 0.7) for a in attempts]))
    return seqs


def train_dkt(rows: list[dict], epochs: int = 5) -> dict:
    import torch

    topics = sorted({r["topic_id"] for r in rows})
    model = build_dkt(len(topics))
    opt = torch.optim.Adam(model.parameters(), lr=1e-2)
    loss_fn = torch.nn.BCELoss()
    last = 0.0
    for _ in range(epochs):
        for x, topic_ids, correct in encode_sequences(rows, topics):
            if len(topic_ids) < 2:
                continue
            pred = model(x.unsqueeze(0))[0, :-1]
            target_topics = torch.tensor(topic_ids[1:])
            p = pred[torch.arange(len(target_topics)), target_topics]
            loss = loss_fn(p, torch.tensor(correct[1:]))
            opt.zero_grad()
            loss.backward()
            opt.step()
            last = float(loss)
    return {"model": model, "topics": topics, "final_loss": last}
