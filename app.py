from pathlib import Path
import json
import urllib.request
import urllib.error

from fastapi import FastAPI
from fastapi.responses import HTMLResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

BASE = Path(__file__).parent
OLLAMA_URL = "http://127.0.0.1:11434"
app = FastAPI(title="NOVA AI")
app.mount("/static", StaticFiles(directory=BASE / "static"), name="static")


class ChatRequest(BaseModel):
    model: str
    messages: list[dict]


@app.get("/", response_class=HTMLResponse)
def home():
    return (BASE / "static" / "index.html").read_text(encoding="utf-8")


@app.get("/api/models")
def models():
    req = urllib.request.Request(f"{OLLAMA_URL}/api/tags")
    try:
        with urllib.request.urlopen(req, timeout=4) as response:
            data = json.loads(response.read().decode("utf-8"))
        return {"models": [m["name"] for m in data.get("models", [])]}
    except (urllib.error.URLError, TimeoutError, ValueError):
        return JSONResponse(
            {"models": [], "error": "Ollama не запущен. Установи и запусти Ollama."},
            status_code=503,
        )


@app.post("/api/chat")
def chat(body: ChatRequest):
    payload = json.dumps({
        "model": body.model,
        "messages": body.messages,
        "stream": True,
    }).encode("utf-8")
    req = urllib.request.Request(
        f"{OLLAMA_URL}/api/chat",
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )

    def stream():
        try:
            with urllib.request.urlopen(req, timeout=300) as response:
                for line in response:
                    if line.strip():
                        try:
                            item = json.loads(line.decode("utf-8"))
                            content = item.get("message", {}).get("content", "")
                            if content:
                                yield f"data: {json.dumps({'content': content}, ensure_ascii=False)}\\n\\n"
                            if item.get("done"):
                                yield "data: [DONE]\\n\\n"
                        except json.JSONDecodeError:
                            continue
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", errors="replace")
            yield f"data: {json.dumps({'error': detail or str(exc)}, ensure_ascii=False)}\\n\\n"
        except Exception as exc:
            yield f"data: {json.dumps({'error': str(exc)}, ensure_ascii=False)}\\n\\n"

    return StreamingResponse(stream(), media_type="text/event-stream")
