"""NoSQL (MongoDB) document store for raw acquired resources (scraped pages,
OCR output, transcripts) whose shape varies by source."""
from __future__ import annotations

import os


def collection(name: str = "resources"):
    from pymongo import MongoClient

    return MongoClient(os.environ.get("MONGODB_URI", "mongodb://localhost:27017"))["kupi"][name]


def upsert_resources(resources: list[dict]) -> int:
    from pymongo import UpdateOne

    if not resources:
        return 0
    result = collection().bulk_write([UpdateOne({"_id": r["id"]}, {"$set": r}, upsert=True) for r in resources])
    return result.upserted_count + result.modified_count
