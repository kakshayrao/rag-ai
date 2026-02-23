"""
FastAPI application — serves the RAG API and static frontend.
"""

import os
import shutil
from pathlib import Path

from fastapi import FastAPI, UploadFile, File, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel

from config import Config
from rag_engine import RAGEngine

# ── App setup ─────────────────────────────────────────

app = FastAPI(
    title="RAG AI",
    description="Upload documents and chat with your data using AI",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize RAG engine (without API key — it's provided per-request)
engine = RAGEngine()

# ── Request models ────────────────────────────────────


class QueryRequest(BaseModel):
    question: str
    api_key: str | None = None
    chat_history: list[dict] | None = None


class ApiKeyRequest(BaseModel):
    api_key: str


# ── API Routes ────────────────────────────────────────


@app.post("/api/upload")
async def upload_document(file: UploadFile = File(...), request: Request = None):
    """Upload and process a document."""
    # Get API key from header
    api_key = request.headers.get("x-api-key", "") if request else ""
    if not api_key and not Config.OPENAI_API_KEY:
        raise HTTPException(status_code=400, detail="OpenAI API key is required. Set it in the UI or in .env file.")

    # Validate file type
    ext = Path(file.filename).suffix.lower()
    if ext not in Config.SUPPORTED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type: {ext}. Supported: {', '.join(Config.SUPPORTED_EXTENSIONS)}",
        )

    # Validate file size
    contents = await file.read()
    size_mb = len(contents) / (1024 * 1024)
    if size_mb > Config.MAX_FILE_SIZE_MB:
        raise HTTPException(
            status_code=400,
            detail=f"File too large ({size_mb:.1f}MB). Maximum: {Config.MAX_FILE_SIZE_MB}MB",
        )

    # Save file
    os.makedirs(Config.UPLOAD_DIR, exist_ok=True)
    filepath = os.path.join(Config.UPLOAD_DIR, file.filename)
    with open(filepath, "wb") as f:
        f.write(contents)

    # Process document
    try:
        result = engine.ingest_document(filepath, file.filename, api_key=api_key or None)
        return JSONResponse(content={"status": "success", **result})
    except Exception as e:
        # Clean up file on failure
        if os.path.exists(filepath):
            os.remove(filepath)
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/query")
async def query_documents(req: QueryRequest, request: Request = None):
    """Query the knowledge base."""
    api_key = req.api_key or (request.headers.get("x-api-key", "") if request else "") or Config.OPENAI_API_KEY
    if not api_key:
        raise HTTPException(status_code=400, detail="OpenAI API key is required.")

    if not req.question.strip():
        raise HTTPException(status_code=400, detail="Question cannot be empty.")

    try:
        result = engine.query(req.question, api_key=api_key, chat_history=req.chat_history)
        return JSONResponse(content=result)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/documents")
async def list_documents():
    """List all uploaded documents."""
    docs = engine.list_documents()
    return JSONResponse(content={"documents": docs})


@app.delete("/api/documents/{doc_id}")
async def delete_document(doc_id: str):
    """Delete a document from the knowledge base."""
    success = engine.delete_document(doc_id)
    if not success:
        raise HTTPException(status_code=404, detail="Document not found.")
    return JSONResponse(content={"status": "deleted", "doc_id": doc_id})


@app.get("/api/stats")
async def get_stats():
    """Get knowledge base statistics."""
    stats = engine.get_stats()
    return JSONResponse(content=stats)


@app.post("/api/validate-key")
async def validate_api_key(req: ApiKeyRequest):
    """Validate an OpenAI API key."""
    try:
        from openai import OpenAI

        client = OpenAI(api_key=req.api_key)
        client.models.list()
        return JSONResponse(content={"valid": True})
    except Exception:
        return JSONResponse(content={"valid": False}, status_code=401)


# ── Static files & SPA ────────────────────────────────

static_dir = os.path.join(os.path.dirname(__file__), "static")
if os.path.exists(static_dir):
    app.mount("/static", StaticFiles(directory=static_dir), name="static")


@app.get("/")
async def serve_frontend():
    """Serve the frontend."""
    index_path = os.path.join(static_dir, "index.html")
    if os.path.exists(index_path):
        return FileResponse(index_path)
    return JSONResponse(content={"message": "RAG AI API is running. Place frontend files in /static."})


# ── Run ───────────────────────────────────────────────

if __name__ == "__main__":
    import uvicorn

    print(f"\n🚀 RAG AI is running at http://localhost:{Config.PORT}\n")
    uvicorn.run("app:app", host=Config.HOST, port=Config.PORT, reload=True)
