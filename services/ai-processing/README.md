# Swasthik OCR module

This internal, stateless worker performs OCR for the patient OCR screen. It tries CPU PaddleOCR first, then local Tesseract; the browser uses Tesseract.js as a fallback. PDF.js reads searchable PDF text and renders scanned pages when browser OCR is needed. The worker extracts clearly labelled values when possible and stores nothing. The Django API (`/api/ocr/`) authenticates users, enforces patient ownership, doctor assignment and consent, and stores source documents and drafts encrypted at rest; only Django calls this worker.

The prototype does not diagnose, infer missing facts, or automatically verify clinical records. Extracted values are marked for review and retain their original OCR value and source document. Conflicting values from separate sources remain visible for review.

## Run locally on Windows

The API dependencies support Python 3.11 and later. The official PaddlePaddle CPU wheels currently support Python 3.9–3.13; use Python 3.11 for the optional PaddleOCR engine.

```powershell
cd services\ai-processing
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
$env:OCR_INTERNAL_TOKEN = "<same value as SWASTHIK_OCR_INTERNAL_TOKEN in server/.env>"
.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8001
```

In another terminal:

```powershell
cd client
npm install
npm run dev
```

Run the Django server as well. Sign in as a patient and open **Scan & auto-fill with OCR** from Prescriptions & Records, or visit `/ocr`; assigned doctors open patient drafts from the consultation workspace. Choose English, Hindi, or Hindi + English for OCR. Browser fallback downloads the selected language model on first use. If the worker is stopped or not configured, OCR remains browser-only for that session.

## Optional server OCR engines

- **PaddleOCR (CPU):** use a 64-bit Python 3.11–3.13 environment, then install `paddlepaddle==3.3.0` from the official [PaddlePaddle CPU wheel index](https://www.paddlepaddle.org.cn/documentation/docs/en/install/index_en.html) and `paddleocr==3.8.0` as described in the official [PaddleOCR installation guide](https://www.paddleocr.ai/latest/en/version3.x/installation.html). The API loads it lazily and falls back to Tesseract if the Paddle runtime is unavailable.
- **Tesseract:** install the Tesseract executable and English/Hindi language data for your OS. `pytesseract` is included in the API dependencies; it is only a Python wrapper and does not install the executable.

The browser OCR remains available if either server OCR engine is missing. Manual entry and session-only draft saving also remain available if the Django API is unreachable.

## API

Worker (internal):

- `GET /api/health` — service status and detected optional engines.
- `POST /api/ocr/parse` — requires the `X-OCR-Internal-Token` header matching `OCR_INTERNAL_TOKEN` (the worker refuses all parse requests when it is unset). Source document plus optional `recognized_text` and `ocr_language` (`eng`, `hin`, or `eng+hin`); returns type, text, and field values without storing anything.

Django (`/api/ocr/`, JWT required):

- `POST parse` — patients only; stores the source as an encrypted patient document.
- `GET documents/{id}` / `GET documents/{id}/file` — the owning patient, or an assigned doctor with active consent.
- `POST drafts` / `GET drafts/{id}` / `PUT drafts/{id}` — create and correct encrypted drafts (patient owner); assigned doctors with active consent may read.
- `POST drafts/{id}/verify` — the signed-in doctor, assigned to the patient with active consent; recorded with that doctor's identity and audited.

Keep the worker bound to loopback or a private network reachable only by Django.
