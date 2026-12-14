#!/usr/bin/env python3
"""LangChain document pipeline for Kupi's RAG corpus (open-source tooling).

Loads a textbook PDF or Markdown/text file, splits it with LangChain's
RecursiveCharacterTextSplitter (chapter/section-aware separators), attaches
curriculum metadata, embeds locally (HuggingFace sentence-transformers) and
indexes into a FAISS vector store; then answers a question with an LCEL chain
(retriever | prompt | LLM) grounded in the retrieved chunks.

    pip install -r scripts/rag/requirements-langchain.txt
    python scripts/rag/langchain_pipeline.py Book/Math_Book.pdf --class-level 6 --ask "What is a ratio?"

Without an LLM key the chain stops after retrieval and prints the sources.
"""
from __future__ import annotations

import argparse
import os


def build_index(path: str, class_level: int):
    from langchain_community.document_loaders import PyMuPDFLoader, TextLoader
    from langchain_community.vectorstores import FAISS
    from langchain_huggingface import HuggingFaceEmbeddings
    from langchain_text_splitters import RecursiveCharacterTextSplitter

    loader = PyMuPDFLoader(path) if path.lower().endswith(".pdf") else TextLoader(path, encoding="utf-8")
    docs = loader.load()
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=1200, chunk_overlap=150,
        separators=["\nChapter ", "\nCHAPTER ", "\n\n", "\n", "। ", ". ", " "],
    )
    chunks = splitter.split_documents(docs)
    for c in chunks:
        c.metadata.update({"class_level": class_level, "source_file": os.path.basename(path)})
    embeddings = HuggingFaceEmbeddings(model_name="sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2")
    return FAISS.from_documents(chunks, embeddings), len(chunks)


def answer(store, question: str) -> None:
    from langchain_core.output_parsers import StrOutputParser
    from langchain_core.prompts import ChatPromptTemplate
    from langchain_core.runnables import RunnablePassthrough

    retriever = store.as_retriever(search_kwargs={"k": 4})
    docs = retriever.invoke(question)
    for d in docs:
        print(f"- p.{d.metadata.get('page', '?')}: {d.page_content[:120]!r}")
    if not os.environ.get("OPENAI_API_KEY"):
        print("(no OPENAI_API_KEY: showing retrieved sources only)")
        return
    from langchain_openai import ChatOpenAI

    prompt = ChatPromptTemplate.from_template(
        "You are Kupi, a teacher for Bangladeshi students. Answer using only this context and cite page numbers.\n"
        "Context:\n{context}\n\nQuestion: {question}"
    )
    fmt = lambda ds: "\n\n".join(f"[p.{d.metadata.get('page', '?')}] {d.page_content}" for d in ds)  # noqa: E731
    chain = {"context": retriever | fmt, "question": RunnablePassthrough()} | prompt | ChatOpenAI(model="gpt-5-mini") | StrOutputParser()
    print(chain.invoke(question))


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("path")
    ap.add_argument("--class-level", type=int, default=6)
    ap.add_argument("--ask", default="What will students learn in this chapter?")
    args = ap.parse_args()
    store, n = build_index(args.path, args.class_level)
    print(f"indexed {n} chunks with LangChain + FAISS")
    answer(store, args.ask)
