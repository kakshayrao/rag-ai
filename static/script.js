/**
 * RAG AI — Frontend logic
 * Handles chat, document upload, and settings.
 */

// ── State ────────────────────────────────────────────

const state = {
    chatHistory: [],
    isLoading: false,
};

// ── DOM Elements ─────────────────────────────────────

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

const elements = {
    sidebar: $("#sidebar"),
    sidebarToggle: $("#sidebarToggle"),
    chatMessages: $("#chatMessages"),
    welcomeScreen: $("#welcomeScreen"),
    chatInput: $("#chatInput"),
    sendBtn: $("#sendBtn"),
    newChatBtn: $("#newChatBtn"),
    uploadArea: $("#uploadArea"),
    uploadContent: $("#uploadContent"),
    uploadProgress: $("#uploadProgress"),
    progressFill: $("#progressFill"),
    progressText: $("#progressText"),
    fileInput: $("#fileInput"),
    documentList: $("#documentList"),
    kbStats: $("#kbStats"),
    statsText: $("#statsText"),
    settingsBtn: $("#settingsBtn"),
    settingsModal: $("#settingsModal"),
    closeSettings: $("#closeSettings"),
    apiKeyInput: $("#apiKeyInput"),
    toggleKeyVisibility: $("#toggleKeyVisibility"),
    saveKeyBtn: $("#saveKeyBtn"),
    clearKeyBtn: $("#clearKeyBtn"),
    apiStatus: $("#apiStatus"),
};

// ── API Key Management ───────────────────────────────

function getApiKey() {
    return localStorage.getItem("rag_api_key") || "";
}

function setApiKey(key) {
    localStorage.setItem("rag_api_key", key);
    updateApiStatus();
}

function clearApiKey() {
    localStorage.removeItem("rag_api_key");
    elements.apiKeyInput.value = "";
    updateApiStatus();
}

function updateApiStatus() {
    const key = getApiKey();
    const dot = elements.apiStatus.querySelector(".status-dot");
    const text = elements.apiStatus.querySelector(".status-text");

    if (key) {
        dot.className = "status-dot active";
        text.textContent = "API key configured";
    } else {
        dot.className = "status-dot";
        text.textContent = "Not configured";
    }
}

// ── Toast Notifications ──────────────────────────────

function showToast(message, type = "success") {
    let container = $(".toast-container");
    if (!container) {
        container = document.createElement("div");
        container.className = "toast-container";
        document.body.appendChild(container);
    }

    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => toast.remove(), 4000);
}

// ── Document Management ──────────────────────────────

async function loadDocuments() {
    try {
        const res = await fetch("/api/documents");
        const data = await res.json();
        renderDocuments(data.documents || []);
        loadStats();
    } catch {
        // Server may not be ready yet
    }
}

function renderDocuments(docs) {
    if (!docs.length) {
        elements.documentList.innerHTML = `
            <div style="text-align:center; padding:16px 0; color:var(--text-tertiary); font-size:12px;">
                No documents uploaded yet
            </div>`;
        return;
    }

    elements.documentList.innerHTML = docs
        .map(
            (doc) => `
        <div class="doc-item" data-id="${doc.doc_id}">
            <div class="doc-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                    <polyline points="14 2 14 8 20 8"/>
                </svg>
            </div>
            <div class="doc-info">
                <div class="doc-name" title="${doc.filename}">${doc.filename}</div>
                <div class="doc-meta">${doc.chunks} chunks · ${formatChars(doc.characters)}</div>
            </div>
            <button class="doc-delete" onclick="deleteDocument('${doc.doc_id}')" title="Delete">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                </svg>
            </button>
        </div>`
        )
        .join("");
}

function formatChars(n) {
    if (n >= 1000000) return (n / 1000000).toFixed(1) + "M chars";
    if (n >= 1000) return (n / 1000).toFixed(1) + "K chars";
    return n + " chars";
}

async function loadStats() {
    try {
        const res = await fetch("/api/stats");
        const data = await res.json();
        if (data.total_documents > 0) {
            elements.kbStats.style.display = "block";
            elements.statsText.textContent = `${data.total_documents} doc${data.total_documents > 1 ? "s" : ""} · ${data.total_chunks} chunks`;
        } else {
            elements.kbStats.style.display = "none";
        }
    } catch {
        // ignore
    }
}

async function deleteDocument(docId) {
    if (!confirm("Delete this document from the knowledge base?")) return;

    try {
        const res = await fetch(`/api/documents/${docId}`, { method: "DELETE" });
        if (res.ok) {
            showToast("Document deleted");
            loadDocuments();
        } else {
            showToast("Failed to delete document", "error");
        }
    } catch {
        showToast("Error deleting document", "error");
    }
}

// ── File Upload ──────────────────────────────────────

async function uploadFile(file) {
    const apiKey = getApiKey();
    if (!apiKey) {
        showToast("Please set your OpenAI API key in Settings first.", "error");
        elements.settingsModal.style.display = "flex";
        return;
    }

    elements.uploadContent.style.display = "none";
    elements.uploadProgress.style.display = "flex";
    elements.progressFill.style.width = "0%";
    elements.progressText.textContent = `Uploading ${file.name}...`;

    const formData = new FormData();
    formData.append("file", file);

    try {
        // Simulate progress for UX
        let progress = 0;
        const progressInterval = setInterval(() => {
            progress = Math.min(progress + Math.random() * 15, 85);
            elements.progressFill.style.width = progress + "%";
        }, 300);

        elements.progressText.textContent = `Processing ${file.name}...`;

        const res = await fetch("/api/upload", {
            method: "POST",
            body: formData,
            headers: { "x-api-key": apiKey },
        });

        clearInterval(progressInterval);

        if (res.ok) {
            elements.progressFill.style.width = "100%";
            const data = await res.json();
            showToast(`${file.name} uploaded — ${data.chunks} chunks created`);
            loadDocuments();
        } else {
            const err = await res.json();
            showToast(err.detail || "Upload failed", "error");
        }
    } catch (e) {
        showToast("Upload failed: " + e.message, "error");
    }

    // Reset upload area
    setTimeout(() => {
        elements.uploadContent.style.display = "flex";
        elements.uploadProgress.style.display = "none";
    }, 1000);
}

// ── Chat ─────────────────────────────────────────────

function addMessage(role, content, sources = []) {
    const isUser = role === "user";

    const msgEl = document.createElement("div");
    msgEl.className = `message ${role}`;

    let sourcesHtml = "";
    if (sources.length > 0) {
        const tags = sources
            .map(
                (s) =>
                    `<span class="source-tag">📄 ${s.filename} (${(s.relevance * 100).toFixed(0)}%)</span>`
            )
            .join("");
        sourcesHtml = `<div class="message-sources"><div class="sources-label">Sources</div>${tags}</div>`;
    }

    msgEl.innerHTML = `
        <div class="message-wrapper">
            <div class="message-avatar">${isUser ? "Y" : "AI"}</div>
            <div class="message-content">
                <div class="message-role">${isUser ? "You" : "RAG AI"}</div>
                <div class="message-text">${isUser ? escapeHtml(content) : renderMarkdown(content)}</div>
                ${sourcesHtml}
            </div>
        </div>`;

    elements.chatMessages.appendChild(msgEl);
    elements.chatMessages.scrollTop = elements.chatMessages.scrollHeight;
}

function showTypingIndicator() {
    const el = document.createElement("div");
    el.className = "message assistant";
    el.id = "typingIndicator";
    el.innerHTML = `
        <div class="message-wrapper">
            <div class="message-avatar">AI</div>
            <div class="message-content">
                <div class="message-role">RAG AI</div>
                <div class="typing-indicator">
                    <span></span><span></span><span></span>
                </div>
            </div>
        </div>`;
    elements.chatMessages.appendChild(el);
    elements.chatMessages.scrollTop = elements.chatMessages.scrollHeight;
}

function removeTypingIndicator() {
    const el = $("#typingIndicator");
    if (el) el.remove();
}

async function sendMessage() {
    const question = elements.chatInput.value.trim();
    if (!question || state.isLoading) return;

    const apiKey = getApiKey();
    if (!apiKey) {
        showToast("Please set your OpenAI API key in Settings first.", "error");
        elements.settingsModal.style.display = "flex";
        return;
    }

    // Show chat area
    elements.welcomeScreen.style.display = "none";
    elements.chatMessages.style.display = "block";

    // Add user message
    addMessage("user", question);
    state.chatHistory.push({ role: "user", content: question });

    // Clear input
    elements.chatInput.value = "";
    elements.chatInput.style.height = "auto";
    elements.sendBtn.disabled = true;

    // Show loading
    state.isLoading = true;
    showTypingIndicator();

    try {
        const res = await fetch("/api/query", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-api-key": apiKey,
            },
            body: JSON.stringify({
                question,
                api_key: apiKey,
                chat_history: state.chatHistory.slice(-10),
            }),
        });

        removeTypingIndicator();

        if (res.ok) {
            const data = await res.json();
            addMessage("assistant", data.answer, data.sources || []);
            state.chatHistory.push({ role: "assistant", content: data.answer });
        } else {
            const err = await res.json();
            addMessage("assistant", `⚠️ Error: ${err.detail || "Something went wrong."}`);
        }
    } catch (e) {
        removeTypingIndicator();
        addMessage("assistant", `⚠️ Connection error: ${e.message}`);
    }

    state.isLoading = false;
}

function newChat() {
    state.chatHistory = [];
    elements.chatMessages.innerHTML = "";
    elements.chatMessages.style.display = "none";
    elements.welcomeScreen.style.display = "flex";
    elements.chatInput.value = "";
    elements.chatInput.focus();
}

// ── Markdown rendering (simple) ──────────────────────

function renderMarkdown(text) {
    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        // Code blocks
        .replace(/```(\w*)\n([\s\S]*?)```/g, '<pre><code>$2</code></pre>')
        // Inline code
        .replace(/`([^`]+)`/g, "<code>$1</code>")
        // Bold
        .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
        // Italic
        .replace(/\*(.+?)\*/g, "<em>$1</em>")
        // Lists
        .replace(/^\s*[-*]\s+(.+)/gm, "<li>$1</li>")
        .replace(/(<li>.*<\/li>)/s, "<ul>$1</ul>")
        // Numbered lists
        .replace(/^\s*\d+\.\s+(.+)/gm, "<li>$1</li>")
        // Paragraphs
        .replace(/\n\n/g, "</p><p>")
        .replace(/^/, "<p>")
        .replace(/$/, "</p>")
        .replace(/<p><\/p>/g, "");
}

function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
}

// ── Event Listeners ──────────────────────────────────

document.addEventListener("DOMContentLoaded", () => {
    // Load initial data
    loadDocuments();
    updateApiStatus();

    // Pre-fill API key if saved
    const savedKey = getApiKey();
    if (savedKey) {
        elements.apiKeyInput.value = savedKey;
    }

    // ── Chat input ───────────
    elements.chatInput.addEventListener("input", () => {
        // Auto-resize
        elements.chatInput.style.height = "auto";
        elements.chatInput.style.height = Math.min(elements.chatInput.scrollHeight, 200) + "px";
        // Enable/disable send
        elements.sendBtn.disabled = !elements.chatInput.value.trim();
    });

    elements.chatInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    });

    elements.sendBtn.addEventListener("click", sendMessage);
    elements.newChatBtn.addEventListener("click", newChat);

    // ── File upload ──────────
    elements.uploadArea.addEventListener("click", () => elements.fileInput.click());

    elements.fileInput.addEventListener("change", (e) => {
        const files = Array.from(e.target.files);
        files.forEach((file) => uploadFile(file));
        e.target.value = "";
    });

    // Drag & drop
    elements.uploadArea.addEventListener("dragover", (e) => {
        e.preventDefault();
        elements.uploadArea.classList.add("drag-over");
    });

    elements.uploadArea.addEventListener("dragleave", () => {
        elements.uploadArea.classList.remove("drag-over");
    });

    elements.uploadArea.addEventListener("drop", (e) => {
        e.preventDefault();
        elements.uploadArea.classList.remove("drag-over");
        const files = Array.from(e.dataTransfer.files);
        files.forEach((file) => uploadFile(file));
    });

    // ── Sidebar toggle (mobile) ──
    elements.sidebarToggle.addEventListener("click", () => {
        elements.sidebar.classList.toggle("open");
    });

    // Close sidebar on outside click (mobile)
    document.addEventListener("click", (e) => {
        if (
            window.innerWidth <= 768 &&
            elements.sidebar.classList.contains("open") &&
            !elements.sidebar.contains(e.target) &&
            !elements.sidebarToggle.contains(e.target)
        ) {
            elements.sidebar.classList.remove("open");
        }
    });

    // ── Settings modal ───────
    elements.settingsBtn.addEventListener("click", () => {
        elements.settingsModal.style.display = "flex";
    });

    elements.closeSettings.addEventListener("click", () => {
        elements.settingsModal.style.display = "none";
    });

    elements.settingsModal.addEventListener("click", (e) => {
        if (e.target === elements.settingsModal) {
            elements.settingsModal.style.display = "none";
        }
    });

    elements.saveKeyBtn.addEventListener("click", () => {
        const key = elements.apiKeyInput.value.trim();
        if (!key) {
            showToast("Please enter an API key", "error");
            return;
        }
        setApiKey(key);
        showToast("API key saved");
        elements.settingsModal.style.display = "none";
    });

    elements.clearKeyBtn.addEventListener("click", () => {
        clearApiKey();
        showToast("API key cleared");
    });

    elements.toggleKeyVisibility.addEventListener("click", () => {
        const input = elements.apiKeyInput;
        input.type = input.type === "password" ? "text" : "password";
    });

    // Keyboard shortcut: Escape closes modal
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
            elements.settingsModal.style.display = "none";
        }
    });

    // Show settings prompt if no API key
    if (!getApiKey()) {
        setTimeout(() => {
            showToast("Set your OpenAI API key in Settings to get started.", "success");
        }, 1000);
    }
});
