# 🤖 RAG AI — Chat with Your Documents

A basic open-source **Retrieval-Augmented Generation (RAG)** application that lets you upload documents and ask questions about them using AI. Built with FastAPI, ChromaDB, and OpenAI.

![RAG AI Screenshot](https://img.shields.io/badge/RAG-AI-10a37f?style=for-the-badge&logo=openai&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.10+-blue?style=flat-square&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?style=flat-square&logo=fastapi&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-yellow?style=flat-square)

---

## ✨ Features

- **📄 Multi-format support** — Upload PDF, TXT, Markdown, CSV, and DOCX files
- **🔍 Semantic search** — AI-powered document retrieval using vector embeddings
- **💬 Chat interface** — Ask questions in natural language and get sourced answers
- **🔒 Privacy-first** — Your data stays local. Only queries go to OpenAI for processing
- **⚡ Zero infrastructure** — No Docker, no external databases. Just clone and run
- **🎨 Clean UI** — Professional, responsive interface inspired by modern AI tools

---

## 🚀 Quick Start

### 1. Clone the repository

```bash
git clone https://github.com/kakshayrao/rag-ai.git
cd rag-ai
```

### 2. Create a virtual environment

```bash
python -m venv venv

# Windows
venv\Scripts\activate

# macOS/Linux
source venv/bin/activate
```

### 3. Install dependencies

```bash
pip install -r requirements.txt
```

### 4. Set up your API key

```bash
# Copy the example env file
cp .env.example .env

# Edit .env and add your OpenAI API key
# OPENAI_API_KEY=sk-your-key-here
```

> 💡 You can also set the API key directly in the app's Settings panel — no `.env` file needed.

### 5. Run the app

```bash
python app.py
```

Open **http://localhost:8000** in your browser. That's it! 🎉

---

## 📁 Supported File Types

| Format | Extension | Description |
|--------|-----------|-------------|
| PDF | `.pdf` | Documents, papers, reports |
| Text | `.txt` | Plain text files |
| Markdown | `.md` | Documentation, notes |
| CSV | `.csv` | Spreadsheets, tabular data |
| Word | `.docx` | Microsoft Word documents |

---

## ⚙️ Configuration

All settings can be configured via environment variables in `.env`:

| Variable | Default | Description |
|----------|---------|-------------|
| `OPENAI_API_KEY` | — | Your OpenAI API key (required) |
| `CHAT_MODEL` | `gpt-4o-mini` | OpenAI chat model |
| `EMBEDDING_MODEL` | `text-embedding-3-small` | Embedding model |
| `CHUNK_SIZE` | `1000` | Characters per text chunk |
| `CHUNK_OVERLAP` | `200` | Overlap between chunks |
| `TOP_K` | `5` | Number of chunks to retrieve |
| `TEMPERATURE` | `0.7` | LLM response creativity (0-1) |
| `MAX_FILE_SIZE_MB` | `50` | Max upload file size |
| `PORT` | `8000` | Server port |

---

## 🏗️ How It Works

```
┌─────────────┐     ┌──────────────┐     ┌──────────────┐
│  Upload Doc  │────▶│  Split into  │────▶│   Generate   │
│  (PDF, etc.) │     │   Chunks     │     │  Embeddings  │
└─────────────┘     └──────────────┘     └──────┬───────┘
                                                 │
                                                 ▼
                                          ┌──────────────┐
                                          │   ChromaDB    │
                                          │ Vector Store  │
                                          └──────┬───────┘
                                                 │
┌─────────────┐     ┌──────────────┐     ┌──────┴───────┐
│   Answer +   │◀────│  LLM (GPT)   │◀────│  Retrieve    │
│   Sources    │     │  + Context   │     │  Top-K Chunks│
└─────────────┘     └──────────────┘     └──────────────┘
                            ▲
                            │
                    ┌───────┴──────┐
                    │  User Query  │
                    └──────────────┘
```

1. **Upload** — Documents are split into overlapping text chunks
2. **Embed** — Each chunk is converted to a vector embedding via OpenAI
3. **Store** — Embeddings are stored in ChromaDB (local, file-based)
4. **Query** — User questions are embedded and matched against stored chunks
5. **Answer** — Relevant chunks are sent to GPT as context, generating a sourced answer

---

## 📂 Project Structure

```
rag-ai/
├── app.py              # FastAPI server & API routes
├── rag_engine.py       # Core RAG logic (ingest, query, manage)
├── config.py           # Configuration from environment
├── requirements.txt    # Python dependencies
├── .env.example        # Environment template
├── .gitignore
├── static/
│   ├── index.html      # Frontend UI
│   ├── style.css       # Styling
│   └── script.js       # Client-side logic
├── uploads/            # Uploaded files (gitignored)
└── chroma_db/          # Vector database (gitignored)
```

---

## 🛠️ API Reference

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/upload` | Upload a document |
| `POST` | `/api/query` | Ask a question |
| `GET` | `/api/documents` | List all documents |
| `DELETE` | `/api/documents/{id}` | Delete a document |
| `GET` | `/api/stats` | Knowledge base statistics |
| `POST` | `/api/validate-key` | Validate an API key |

---

## 🤝 Contributing

Contributions are welcome! Feel free to:

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

---

## 📄 License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.

---

## 🙏 Acknowledgments

- [OpenAI](https://openai.com/) — Embeddings and Chat models
- [ChromaDB](https://www.trychroma.com/) — Vector database
- [FastAPI](https://fastapi.tiangolo.com/) — Web framework
- [LangChain](https://www.langchain.com/) — Text splitting utilities
