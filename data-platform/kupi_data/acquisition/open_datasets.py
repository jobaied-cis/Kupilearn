"""Open datasets (Hugging Face Hub, Kaggle, government open data) used for
evaluation questions and Bengali language resources."""
from __future__ import annotations


def load_hf_dataset(name: str, split: str = "train", limit: int = 1000) -> list[dict]:
    from datasets import load_dataset

    ds = load_dataset(name, split=split, streaming=True)
    return [row for _, row in zip(range(limit), ds)]


def download_kaggle(dataset: str, dest: str = "data-platform/output/kaggle") -> str:
    from kaggle.api.kaggle_api_extended import KaggleApi

    api = KaggleApi()
    api.authenticate()
    api.dataset_download_files(dataset, path=dest, unzip=True)
    return dest
