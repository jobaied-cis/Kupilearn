"""Lakehouse (Delta Lake) with medallion layers: bronze (raw), silver
(cleaned/validated), gold (aggregates). ACID appends + time travel."""
from __future__ import annotations

import os

ROOT = os.environ.get("KUPI_LAKEHOUSE_ROOT", "data-platform/output/lakehouse")


def write_layer(layer: str, rows: list[dict], mode: str = "append") -> str:
    import pyarrow as pa
    from deltalake import write_deltalake

    if layer not in ("bronze", "silver", "gold"):
        raise ValueError("layer must be bronze, silver or gold")
    path = f"{ROOT}/{layer}/learning_records"
    write_deltalake(path, pa.Table.from_pylist(rows), mode=mode)
    return path


def read_layer(layer: str, version: int | None = None) -> list[dict]:
    from deltalake import DeltaTable

    return DeltaTable(f"{ROOT}/{layer}/learning_records", version=version).to_pyarrow_table().to_pylist()
