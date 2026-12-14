"""Cache / KV (Redis): caches AI answers by prompt-prefix hash and pipeline
checkpoints. Falls back to an in-process dict when Redis is unavailable."""
from __future__ import annotations

import json
import os
import time


class Cache:
    def __init__(self, url: str | None = None):
        self._mem: dict[str, tuple[float, str]] = {}
        self.client = None
        try:
            import redis

            self.client = redis.Redis.from_url(url or os.environ.get("REDIS_URL", "redis://localhost:6379/0"))
            self.client.ping()
        except Exception:  # noqa: BLE001 - redis missing or unreachable → memory fallback
            self.client = None

    @property
    def backend(self) -> str:
        return "redis" if self.client else "memory"

    def set(self, key: str, value: object, ttl_s: int = 3600) -> None:
        raw = json.dumps(value, ensure_ascii=False)
        if self.client:
            self.client.set(key, raw, ex=ttl_s)
        else:
            self._mem[key] = (time.time() + ttl_s, raw)

    def get(self, key: str) -> object | None:
        if self.client:
            raw = self.client.get(key)
            return json.loads(raw) if raw else None
        hit = self._mem.get(key)
        return json.loads(hit[1]) if hit and hit[0] > time.time() else None
