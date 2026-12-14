"""Streaming / real-time: an asyncio event stream of learning events with a
sliding-window aggregator (per-topic accuracy over the last N events) that
can raise real-time alerts, e.g. a whole class failing the same question."""
from __future__ import annotations

import asyncio
from collections import defaultdict, deque


class SlidingWindowAggregator:
    def __init__(self, window: int = 50, alert_below: float = 0.4, min_events: int = 10):
        self.window, self.alert_below, self.min_events = window, alert_below, min_events
        self.events: dict[str, deque] = defaultdict(lambda: deque(maxlen=self.window))

    def add(self, event: dict) -> dict | None:
        q = self.events[event["topic_id"]]
        q.append(event["score"])
        acc = sum(q) / len(q)
        if len(q) >= self.min_events and acc < self.alert_below:
            return {"topic_id": event["topic_id"], "rolling_accuracy": round(acc, 3), "events": len(q), "alert": "class_struggling_now"}
        return None


async def consume(queue: asyncio.Queue, aggregator: SlidingWindowAggregator, on_alert) -> None:
    while True:
        event = await queue.get()
        if event is None:
            break
        alert = aggregator.add(event)
        if alert:
            await on_alert(alert)
