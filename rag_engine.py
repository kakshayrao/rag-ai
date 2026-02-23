"""
RAG Engine — handles document processing, embedding, storage, and retrieval.
"""

import os
import uuid
import json
import hashlib
from datetime import datetime
from pathlib import Path
from typing import Optional

import chromadb
from chromadb.config import Settings as ChromaSettings
from openai import OpenAI
from langchain_text_splitters import RecursiveCharacterTextSplitter

from config import Config


class RAGEngine:
    """Core RAG engine with document processing and query capabilities."""

    def __init__(self, api_key: Optional[str] = None):
        self.api_key = api_key or Config.OPENAI_API_KEY
        self.client = OpenAI(api_key=self.api_key) if self.api_key else None

        # Initialize ChromaDB
        os.makedirs(Config.CHROMA_PERSIST_DIR, exist_ok=True)
        self.chroma_client = chromadb.PersistentClient(path=Config.CHROMA_PERSIST_DIR)
        self.collection = self.chroma_client.get_or_create_collection(
            name=Config.COLLECTION_NAME,
            metadata={"hnsw:space": "cosine"},
        )

        # Text splitter
        self.text_splitter = RecursiveCharacterTextSplitter(
            chunk_size=Config.CHUNK_SIZE,
            chunk_overlap=Config.CHUNK_OVERLAP,
            length_function=len,
            separators=["\n\n", "\n", ". ", " ", ""],
        )

        # Upload dir
        os.makedirs(Config.UPLOAD_DIR, exist_ok=True)

        # Document metadata store
        self._meta_path = os.path.join(Config.CHROMA_PERSIST_DIR, "doc_meta.json")
        self._doc_meta = self._load_meta()

    # ── Document metadata persistence ─────────────────

    def _load_meta(self) -> dict:
        if os.path.exists(self._meta_path):
            with open(self._meta_path, "r") as f:
                return json.load(f)
        return {}

    def _save_meta(self):
        with open(self._meta_path, "w") as f:
            json.dump(self._doc_meta, f, indent=2, default=str)

    # ── Document loading ──────────────────────────────

    def _load_file(self, filepath: str) -> str:
        """Load text content from a file based on its extension."""
        ext = Path(filepath).suffix.lower()

        if ext == ".pdf":
            return self._load_pdf(filepath)
        elif ext == ".docx":
            return self._load_docx(filepath)
        elif ext == ".csv":
            return self._load_csv(filepath)
        elif ext in (".txt", ".md"):
            with open(filepath, "r", encoding="utf-8") as f:
                return f.read()
        else:
            raise ValueError(f"Unsupported file type: {ext}")

    def _load_pdf(self, filepath: str) -> str:
        from pypdf import PdfReader

        reader = PdfReader(filepath)
        text_parts = []
        for page in reader.pages:
            text = page.extract_text()
            if text:
                text_parts.append(text)
        return "\n\n".join(text_parts)

    def _load_docx(self, filepath: str) -> str:
        from docx import Document

        doc = Document(filepath)
        return "\n\n".join([para.text for para in doc.paragraphs if para.text.strip()])

    def _load_csv(self, filepath: str) -> str:
        import csv

        with open(filepath, "r", encoding="utf-8") as f:
            reader = csv.reader(f)
            rows = list(reader)
        return "\n".join([", ".join(row) for row in rows])

    # ── Embedding ─────────────────────────────────────

    def _get_embeddings(self, texts: list[str], api_key: Optional[str] = None) -> list[list[float]]:
        """Get embeddings from OpenAI."""
        client = OpenAI(api_key=api_key) if api_key else self.client
        if not client:
            raise ValueError("OpenAI API key not configured.")

        response = client.embeddings.create(
            model=Config.EMBEDDING_MODEL,
            input=texts,
        )
        return [item.embedding for item in response.data]

    # ── Ingest ────────────────────────────────────────

    def ingest_document(self, filepath: str, filename: str, api_key: Optional[str] = None) -> dict:
        """Process and store a document in the vector database."""
        # Load text
        text = self._load_file(filepath)
        if not text.strip():
            raise ValueError("Document is empty or could not be parsed.")

        # Split into chunks
        chunks = self.text_splitter.split_text(text)
        if not chunks:
            raise ValueError("No text chunks could be created from the document.")

        # Generate document ID
        doc_id = hashlib.md5(f"{filename}-{datetime.now().isoformat()}".encode()).hexdigest()[:12]

        # Get embeddings
        embeddings = self._get_embeddings(chunks, api_key=api_key)

        # Store in ChromaDB
        chunk_ids = [f"{doc_id}_chunk_{i}" for i in range(len(chunks))]
        metadatas = [
            {"doc_id": doc_id, "filename": filename, "chunk_index": i}
            for i in range(len(chunks))
        ]

        self.collection.add(
            ids=chunk_ids,
            embeddings=embeddings,
            documents=chunks,
            metadatas=metadatas,
        )

        # Save document metadata
        self._doc_meta[doc_id] = {
            "filename": filename,
            "chunks": len(chunks),
            "characters": len(text),
            "uploaded_at": datetime.now().isoformat(),
        }
        self._save_meta()

        return {
            "doc_id": doc_id,
            "filename": filename,
            "chunks": len(chunks),
            "characters": len(text),
        }

    # ── Query ─────────────────────────────────────────

    def query(
        self, question: str, api_key: Optional[str] = None, chat_history: Optional[list] = None
    ) -> dict:
        """Query the RAG system with a question."""
        client = OpenAI(api_key=api_key) if api_key else self.client
        if not client:
            raise ValueError("OpenAI API key not configured.")

        # Embed the question
        q_embedding = self._get_embeddings([question], api_key=api_key)[0]

        # Retrieve relevant chunks
        results = self.collection.query(
            query_embeddings=[q_embedding],
            n_results=min(Config.TOP_K, self.collection.count()) if self.collection.count() > 0 else 1,
            include=["documents", "metadatas", "distances"],
        )

        if not results["documents"] or not results["documents"][0]:
            return {
                "answer": "I don't have any documents to reference. Please upload some documents first.",
                "sources": [],
            }

        # Build context from retrieved chunks
        context_parts = []
        sources = []
        seen_files = set()

        for doc, meta, dist in zip(
            results["documents"][0], results["metadatas"][0], results["distances"][0]
        ):
            context_parts.append(doc)
            fname = meta.get("filename", "Unknown")
            if fname not in seen_files:
                sources.append({"filename": fname, "relevance": round(1 - dist, 3)})
                seen_files.add(fname)

        context = "\n\n---\n\n".join(context_parts)

        # Build messages
        system_prompt = (
            "You are a helpful AI assistant that answers questions based on the provided context. "
            "Use ONLY the context below to answer. If the context doesn't contain enough information "
            "to answer the question, say so clearly. Be concise, accurate, and cite which document(s) "
            "you're referencing when possible.\n\n"
            f"Context:\n{context}"
        )

        messages = [{"role": "system", "content": system_prompt}]

        if chat_history:
            for msg in chat_history[-10:]:  # Keep last 10 messages for context
                messages.append({"role": msg["role"], "content": msg["content"]})

        messages.append({"role": "user", "content": question})

        # Call LLM
        response = client.chat.completions.create(
            model=Config.CHAT_MODEL,
            messages=messages,
            temperature=Config.TEMPERATURE,
        )

        answer = response.choices[0].message.content

        return {"answer": answer, "sources": sources}

    # ── Document management ───────────────────────────

    def list_documents(self) -> list[dict]:
        """List all ingested documents."""
        docs = []
        for doc_id, meta in self._doc_meta.items():
            docs.append({"doc_id": doc_id, **meta})
        return docs

    def delete_document(self, doc_id: str) -> bool:
        """Delete a document and its chunks from the vector store."""
        if doc_id not in self._doc_meta:
            return False

        # Delete chunks from ChromaDB
        chunk_count = self._doc_meta[doc_id]["chunks"]
        chunk_ids = [f"{doc_id}_chunk_{i}" for i in range(chunk_count)]

        try:
            self.collection.delete(ids=chunk_ids)
        except Exception:
            pass  # Chunks may already be deleted

        # Remove metadata
        del self._doc_meta[doc_id]
        self._save_meta()

        return True

    def get_stats(self) -> dict:
        """Get statistics about the knowledge base."""
        total_chunks = self.collection.count()
        total_docs = len(self._doc_meta)
        total_chars = sum(m.get("characters", 0) for m in self._doc_meta.values())

        return {
            "total_documents": total_docs,
            "total_chunks": total_chunks,
            "total_characters": total_chars,
        }
