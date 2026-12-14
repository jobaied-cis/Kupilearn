# Kupi data platform

| Stage | Module | Tools |
|---|---|---|
| Acquisition | `kupi_data/acquisition` | Playwright scraper (robots.txt-aware), LLM AI extraction (JSON mode + Pydantic), bulk upload (CSV/XLSX/JSON/PDF), API pull with retries/pagination, inbound email parsing, Tesseract OCR (ben+eng), Whisper speech-to-text, Hugging Face / Kaggle datasets, seeded synthetic data |
| Parsing & cleaning | `kupi_data/parsing` | JSON, JSONL, CSV, Markdown, HTML, XLSX, PDF, images, audio, video (ffprobe); cleaning (Bengali digits, %, dates, NFC, dedup); Pydantic schema validation; CSV/JSONL/Markdown/RAG-chunk formatters |
| Storage | `kupi_data/storage` | PostgreSQL/Supabase + pgvector, MongoDB, DuckDB warehouse, Delta Lake lakehouse (bronze/silver/gold), Neo4j graph, Redis cache |
| Insights | `kupi_data/insights` | statistics + Welch t-test, rule engine, k-means segmentation (scikit-learn), forecasting (Prophet / statsmodels / Holt), mastery prediction (scikit-learn / XGBoost / LightGBM), Deep Knowledge Tracing (PyTorch LSTM) |
| Pipelines | `kupi_data/pipelines` | DAG runner with retries + lineage, cron schedules, real-time sliding-window streaming alerts |
| Visualization | `kupi_data/visualization/dash_app.py` | Plotly Dash; Metabase in `docker-compose.yml`; the app's `/analytics` page uses Recharts, Chart.js, ECharts, Observable Plot |

```bash
pip install -r data-platform/requirements.txt   # optional backends
python -m unittest data-platform/tests/test_data_platform.py
cd data-platform && python -m kupi_data.pipelines.learning_analytics_pipeline
```
