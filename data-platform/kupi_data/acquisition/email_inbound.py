"""Email inbox / inbound parsing: teachers email homework sheets or marks
(CSV/XLSX attachments) to an inbound address; this parses the raw RFC 822
message (stdlib `email`) and extracts sender domain, subject, body and attachments."""
from __future__ import annotations

from email import policy
from email.parser import BytesParser


def parse_inbound(raw: bytes, allowed_domains: tuple[str, ...] = ()) -> dict:
    msg = BytesParser(policy=policy.default).parsebytes(raw)
    sender = str(msg.get("from", ""))
    domain = sender.rsplit("@", 1)[-1].strip(">").lower() if "@" in sender else ""
    if allowed_domains and domain not in allowed_domains:
        raise PermissionError(f"Sender domain {domain!r} is not allowed")
    body = msg.get_body(preferencelist=("plain", "html"))
    attachments = [{"filename": part.get_filename(), "content_type": part.get_content_type(), "data": part.get_payload(decode=True)}
                   for part in msg.iter_attachments()]
    return {"sender_domain": domain, "subject": str(msg.get("subject", "")), "body": body.get_content() if body else "", "attachments": attachments}
