"""Plotly Dash dashboard for teachers/administrators (open source BI).

    pip install dash plotly
    python data-platform/kupi_data/visualization/dash_app.py   →  http://127.0.0.1:8050
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from kupi_data.pipelines.learning_analytics_pipeline import build  # noqa: E402


def create_app():
    import plotly.express as px
    from dash import Dash, dcc, html

    ctx, _ = build().run()
    topics = [{"topic": k, **v} for k, v in ctx["topic_stats"].items()]
    app = Dash(__name__, title="Kupi analytics (Dash)")
    app.layout = html.Div([
        html.H1("Kupi learning analytics"),
        html.P("Synthetic demo data unless real records are loaded."),
        dcc.Graph(figure=px.bar(topics, x="topic", y="mean", title="Mean score by topic", range_y=[0, 1])),
        dcc.Graph(figure=px.scatter(ctx["segments"], x="accuracy", y="attempts", color="segment", title="Learner segments")),
        dcc.Graph(figure=px.line(y=ctx["forecast"]["forecast"], title=f"7-day activity forecast ({ctx['forecast']['engine']})")),
    ], style={"fontFamily": "sans-serif", "maxWidth": "1100px", "margin": "auto"})
    return app


if __name__ == "__main__":
    create_app().run(debug=False)
