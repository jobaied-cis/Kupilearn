"""Kupi data platform: acquisition → parsing/cleaning/validation → storage →
insights → visualization, orchestrated as pipelines with lineage.

Core paths are stdlib-only (always runnable and tested); heavy backends
(Playwright, Tesseract, Whisper, DuckDB, Delta Lake, MongoDB, Redis,
scikit-learn, PyTorch, Prophet, Dash) are imported lazily."""
