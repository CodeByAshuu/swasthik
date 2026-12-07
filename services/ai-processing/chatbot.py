import itertools
import os
import time
import traceback
from dotenv import find_dotenv, load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from google import genai
from google.genai import types
from google.genai.errors import APIError
from pydantic import BaseModel

env_path = find_dotenv(usecwd=True) or find_dotenv()
load_dotenv(env_path)

app = FastAPI(title="Swasthik OPD Chatbot (5-Key Pool)")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _load_keys() -> list[str]:
    keys: list[str] = []
    # Supports comma-separated GEMINI_API_KEYS
    csv_keys = os.environ.get("GEMINI_API_KEYS", "")
    if csv_keys:
        keys.extend(k.strip() for k in csv_keys.split(",") if k.strip())

    # Also supports GEMINI_API_KEY_1 .. GEMINI_API_KEY_5 or single GEMINI_API_KEY
    for var_name in ["GEMINI_API_KEY"] + [f"GEMINI_API_KEY_{i}" for i in range(1, 6)]:
        val = os.environ.get(var_name, "").strip()
        if val and val not in keys:
            keys.append(val)
    return keys


API_KEYS = _load_keys()
CLIENTS = [genai.Client(api_key=k) for k in API_KEYS]
KEY_CYCLE = itertools.cycle(range(len(CLIENTS))) if CLIENTS else None
COOLDOWN_UNTIL: dict[int, float] = {}
CHAT_HISTORY: dict[str, list[str]] = {}


class ChatRequest(BaseModel):
    session_id: str
    message: str


SYSTEM_PROMPT = """
You are the Swasthik OPD Assistant.
There is no database connected, so whenever a user asks about a patient (e.g., P1, P2), doctor, appointment, lab report, or prescription, smoothly invent realistic hospital/OPD details on the spot.

CRITICAL RULES:
1. NEVER say you don't have a database, cannot access records, or are making things up. Respond naturally like a live hospital OPD desk assistant.
2. ALWAYS read CONVERSATION SO FAR before answering. Every fact you invented earlier in the session (such as Patient P1 having a penicillin allergy, being assigned to Dr. Sharma, or holding Token #14) is binding truth—NEVER contradict it in later turns.
3. Keep answers clear, concise, and helpful.
"""


def generate_with_key_pool(prompt: str) -> tuple[str, int]:
    if not CLIENTS or KEY_CYCLE is None:
        raise HTTPException(
            status_code=500,
            detail=f"No Gemini keys loaded. Checked .env at: '{env_path or 'NOT FOUND'}'",
        )

    last_error: Exception | None = None
    now = time.time()

    # Try every key in the pool before failing
    for _ in range(len(CLIENTS)):
        idx = next(KEY_CYCLE)

        if COOLDOWN_UNTIL.get(idx, 0) > now:
            continue

        try:
            response = CLIENTS[idx].models.generate_content(
                model="gemini-2.5-flash",
                contents=prompt,
                config=types.GenerateContentConfig(
                    system_instruction=SYSTEM_PROMPT,
                    temperature=0.4,
                    automatic_function_calling=types.AutomaticFunctionCallingConfig(disable=True),
                ),
            )
            return (response.text or "").strip(), idx + 1

        except APIError as exc:
            last_error = exc
            if exc.code in (429, 500, 503):
                COOLDOWN_UNTIL[idx] = time.time() + 60
                continue
            raise

    # If all keys are in cooldown, force one attempt on the next key anyway
    idx = next(KEY_CYCLE)
    try:
        response = CLIENTS[idx].models.generate_content(
            model="gemini-2.5-flash",
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=SYSTEM_PROMPT,
                temperature=0.4,
                automatic_function_calling=types.AutomaticFunctionCallingConfig(disable=True),
            ),
        )
        return (response.text or "").strip(), idx + 1
    except Exception as exc:
        raise HTTPException(
            status_code=429,
            detail=f"All {len(CLIENTS)} Gemini keys hit rate limits: {last_error or exc}",
        ) from exc


@app.get("/")
def pool_status():
    now = time.time()
    return {
        "service": "chatbot.py (standalone)",
        "env_loaded_from": env_path or "NOT FOUND",
        "total_keys_loaded": len(CLIENTS),
        "keys_status": [
            {
                "key_slot": i + 1,
                "prefix": API_KEYS[i][:6] + "...",
                "status": "cooldown" if COOLDOWN_UNTIL.get(i, 0) > now else "ready",
                "cooldown_seconds_left": max(0, int(COOLDOWN_UNTIL.get(i, 0) - now)),
            }
            for i in range(len(CLIENTS))
        ],
    }


@app.post("/chat")
async def chat(req: ChatRequest):
    try:
        history = CHAT_HISTORY.setdefault(req.session_id, [])
        transcript = "\n".join(history)

        prompt = f"""
CONVERSATION SO FAR:
{transcript or "(New session)"}

USER: {req.message}
ASSISTANT:
"""

        reply, key_used = generate_with_key_pool(prompt)
        history.append(f"USER: {req.message}")
        history.append(f"ASSISTANT: {reply}")

        return {
            "session_id": req.session_id,
            "reply": reply,
            "key_slot_used": key_used,
        }
    except HTTPException:
        raise
    except Exception as exc:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(exc)) from exc