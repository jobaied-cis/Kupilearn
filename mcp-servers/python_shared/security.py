"""Shared security + runtime helpers for Kupi's Python MCP servers.

Mirrors mcp-servers/shared/security.ts so every Kupi MCP server behaves the
same way regardless of language:

* Authentication  - Bearer tokens from KUPI_MCP_TOKENS ("tok:teacher,tok2:student"),
                    compared in constant time (HTTP transport). The stdio host is
                    trusted and its role comes from KUPI_MCP_ROLE.
* RBAC            - ``require_role("teacher")`` guards write tools.
* Rate limiting   - token bucket per client.
* Logging         - one JSON line per tool call on stderr (stdout is reserved
                    for MCP frames on stdio); never logs tool arguments.
* Transports      - ``run_server`` starts stdio or Streamable HTTP.
"""
from __future__ import annotations

import contextvars
import functools
import hashlib
import hmac
import json
import os
import sys
import time
from dataclasses import dataclass
from typing import Any, Callable

ROLE_RANK = {"student": 1, "teacher": 2, "admin": 3}


@dataclass(frozen=True)
class Principal:
    client_id: str
    role: str


_current_principal: contextvars.ContextVar[Principal] = contextvars.ContextVar(
    "kupi_mcp_principal",
    default=Principal("stdio", os.environ.get("KUPI_MCP_ROLE", "teacher")),
)


def current_principal() -> Principal:
    return _current_principal.get()


def set_principal(principal: Principal) -> contextvars.Token:
    return _current_principal.set(principal)


def parse_tokens(spec: str | None) -> list[tuple[str, str]]:
    out = []
    for pair in (spec or "").split(","):
        pair = pair.strip()
        if ":" not in pair:
            continue
        token, role = pair.rsplit(":", 1)
        if len(token) >= 16:
            out.append((token, role if role in ROLE_RANK else "student"))
    return out


def authenticate_bearer(header: str | None, env: dict | None = None) -> Principal | None:
    env = env if env is not None else os.environ
    if not header or not header.lower().startswith("bearer "):
        return None
    presented = hashlib.sha256(header[7:].strip().encode()).digest()
    for token, role in parse_tokens(env.get("KUPI_MCP_TOKENS")):
        expected = hashlib.sha256(token.encode()).digest()
        if hmac.compare_digest(presented, expected):
            return Principal(f"token:{expected.hex()[:12]}", role)
    return None


class TokenBucket:
    def __init__(self, capacity: float | None = None, refill_per_sec: float | None = None, clock: Callable[[], float] = time.monotonic):
        limit = float(os.environ.get("KUPI_MCP_RATE_LIMIT", "60"))
        self.capacity = capacity if capacity is not None else limit
        self.refill = refill_per_sec if refill_per_sec is not None else limit / 60
        self.clock = clock
        self.buckets: dict[str, tuple[float, float]] = {}

    def take(self, client_id: str) -> bool:
        now = self.clock()
        tokens, updated = self.buckets.get(client_id, (self.capacity, now))
        tokens = min(self.capacity, tokens + (now - updated) * self.refill)
        allowed = tokens >= 1
        self.buckets[client_id] = (tokens - 1 if allowed else tokens, now)
        return allowed


RATE_LIMITER = TokenBucket()


class ToolError(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


def log_event(level: str, event: str, **fields: Any) -> None:
    if os.environ.get("KUPI_LOG_SILENT") == "true":
        return
    safe = {k: ("[redacted]" if any(s in k.lower() for s in ("key", "token", "secret", "password")) else v) for k, v in fields.items()}
    print(json.dumps({"ts": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "level": level, "event": event, **safe}), file=sys.stderr)


def secure_tool(server_name: str, required_role: str = "student") -> Callable:
    """Decorator: RBAC + rate limit + structured logging + consistent {ok, data|error} envelope."""

    def decorator(fn: Callable) -> Callable:
        @functools.wraps(fn)
        def wrapper(*args: Any, **kwargs: Any) -> dict:
            started = time.perf_counter()
            principal = current_principal()

            def log(outcome: str) -> None:
                log_event("info" if outcome == "ok" else "warn", "mcp.tool_call", server=server_name, tool=fn.__name__,
                          client=principal.client_id, role=principal.role, outcome=outcome,
                          latencyMs=round((time.perf_counter() - started) * 1000, 2))

            if ROLE_RANK.get(principal.role, 0) < ROLE_RANK[required_role]:
                log("forbidden")
                return {"ok": False, "error": {"code": "FORBIDDEN", "message": f"{fn.__name__} requires role {required_role}"}}
            if not RATE_LIMITER.take(principal.client_id):
                log("rate_limited")
                return {"ok": False, "error": {"code": "RATE_LIMITED", "message": "Too many requests; retry shortly"}}
            try:
                data = fn(*args, **kwargs)
                log("ok")
                return {"ok": True, "data": data}
            except ToolError as exc:
                log(exc.code)
                return {"ok": False, "error": {"code": exc.code, "message": str(exc)}}
            except Exception as exc:  # noqa: BLE001 - surface as structured error, never crash the server
                log("INTERNAL_ERROR")
                return {"ok": False, "error": {"code": "INTERNAL_ERROR", "message": str(exc)}}

        return wrapper

    return decorator


class BearerAuthMiddleware:
    """ASGI middleware that authenticates Streamable HTTP requests and sets the principal."""

    def __init__(self, app: Any):
        self.app = app

    async def __call__(self, scope: dict, receive: Callable, send: Callable) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        if scope.get("path") == "/health":
            await _json(send, 200, {"status": "ok"})
            return
        headers = {k.decode().lower(): v.decode() for k, v in scope.get("headers", [])}
        principal = authenticate_bearer(headers.get("authorization"))
        if principal is None:
            await _json(send, 401, {"jsonrpc": "2.0", "error": {"code": -32001, "message": "Unauthorized"}, "id": None})
            return
        token = set_principal(principal)
        try:
            await self.app(scope, receive, send)
        finally:
            _current_principal.reset(token)


async def _json(send: Callable, status: int, body: dict) -> None:
    await send({"type": "http.response.start", "status": status, "headers": [[b"content-type", b"application/json"]]})
    await send({"type": "http.response.body", "body": json.dumps(body).encode()})


def resolve_transport(argv: list[str], env: dict) -> tuple[str, int | None]:
    def arg(name: str) -> str | None:
        for a in argv:
            if a.startswith(f"--{name}="):
                return a.split("=", 1)[1]
        return None

    transport = "http" if (arg("transport") or env.get("MCP_TRANSPORT", "stdio")) == "http" else "stdio"
    port = arg("port") or env.get("PORT")
    return transport, int(port) if port else None


def run_server(mcp: Any, default_port: int) -> None:
    """Run an MCPServer (MCP Python SDK v2) over stdio or Streamable HTTP (with Bearer auth)."""
    transport, port = resolve_transport(sys.argv[1:], dict(os.environ))
    if transport == "stdio":
        log_event("info", "mcp.started", server=mcp.name, transport="stdio")
        mcp.run(transport="stdio")
        return
    import uvicorn  # installed with the `mcp` package

    log_event("info", "mcp.started", server=mcp.name, transport="streamable-http", port=port or default_port)
    app = mcp.streamable_http_app(stateless_http=True, json_response=True)
    uvicorn.run(BearerAuthMiddleware(app), host=os.environ.get("HOST", "127.0.0.1"), port=port or default_port)
