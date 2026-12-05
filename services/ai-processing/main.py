from __future__ import annotations

import json
import re
import secrets
import uuid
from pathlib import Path
from typing import Annotated, Any

import pymupdf
import pytesseract
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from PIL import Image, UnidentifiedImageError
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    internal_token: str = ""
    max_upload_bytes: int = 12 * 1024 * 1024

    model_config = {"env_prefix": "OCR_"}


settings = Settings()


def require_internal_token(
    x_ocr_internal_token: Annotated[str | None, Header()] = None,
) -> None:
    """Only the authenticated Django API may call this worker; it fails closed when unconfigured."""
    if not settings.internal_token:
        raise HTTPException(status_code=503, detail="Server OCR is not configured.")
    if not x_ocr_internal_token or not secrets.compare_digest(x_ocr_internal_token, settings.internal_token):
        raise HTTPException(status_code=403, detail="Internal service authentication failed.")


FIELD_LABELS = {
    "patient_name": ("patient name", "name of patient", "name"),
    "age": ("age",),
    "sex": ("sex", "gender"),
    "phone": ("phone", "mobile", "contact"),
    "visit_date": ("date", "visit date", "report date"),
    "symptoms": ("chief complaint", "symptoms", "presenting complaint", "complaint"),
    "medical_history": ("medical history", "past history", "history"),
    "allergies": ("allergies", "allergy"),
    "medications": ("medications", "medicines", "medicine", "prescription", "rx"),
    "diagnosis": ("diagnosis", "impression", "assessment"),
    "tests": ("investigations", "tests", "lab test", "test"),
}
FIELD_LABEL_KEYS = {
    label: key for key, labels in FIELD_LABELS.items() for label in labels
}
FIELD_LABEL_PATTERN = re.compile(
    r"(?<![A-Za-z])("
    + "|".join(re.escape(label) for label in sorted(FIELD_LABEL_KEYS, key=len, reverse=True))
    + r")\s*[:：-]\s*",
    re.IGNORECASE,
)
ALLOWED_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".tif", ".tiff", ".pdf"}


def classify_document(text: str, filename: str) -> str:
    sample = f"{filename} {text}".lower()
    if any(word in sample for word in ("prescription", "prescribed", "rx", "dosage")):
        return "prescription"
    if any(word in sample for word in ("laboratory", "lab report", "reference range", "specimen")):
        return "lab_report"
    return "medical_document"


def extract_fields(text: str, source_id: str, filename: str) -> dict[str, dict[str, Any]]:
    fields = {
        key: {
            "value": "",
            "original_value": "",
            "status": "missing",
            "confidence": None,
            "sources": [],
        }
        for key in FIELD_LABELS
    }
    for line in text.splitlines():
        matches = list(FIELD_LABEL_PATTERN.finditer(line))
        for index, match in enumerate(matches):
            key = FIELD_LABEL_KEYS[match.group(1).lower()]
            end = matches[index + 1].start() if index + 1 < len(matches) else len(line)
            value = line[match.end():end].strip(" \t|;")
            if not value:
                continue
            source = {"document_id": source_id, "source_name": filename, "value": value}
            existing = fields[key]
            if existing["value"] and existing["value"] != value:
                existing["sources"].append(source)
                existing["status"] = "conflict"
                continue
            fields[key] = {
                "value": value,
                "original_value": value,
                "status": "review",
                "confidence": None,
                "sources": [source],
            }
    return fields


def recognize_image(image: Image.Image, language: str) -> str:
    paddle_error: Exception | None = None
    try:
        import numpy as np
        from paddleocr import PaddleOCR

        paddle_language = "hi" if "hin" in language else "en"
        if paddle_language not in paddle_engines:
            paddle_engines[paddle_language] = PaddleOCR(lang=paddle_language, device="cpu")
        result = paddle_engines[paddle_language].predict(np.asarray(image.convert("RGB")))
        words: list[str] = []
        for page in result:
            data = page.json if hasattr(page, "json") else page
            if callable(data):
                data = data()
            if isinstance(data, str):
                data = json.loads(data)
            if isinstance(data, dict):
                data = data.get("res", data)
                texts = data.get("rec_texts", []) if isinstance(data, dict) else []
                words.extend(str(word) for word in texts if word)
        if words:
            return "\n".join(words)
    except ImportError:
        pass
    except Exception as exc:
        paddle_error = exc

    try:
        return pytesseract.image_to_string(image, lang=language)
    except pytesseract.TesseractNotFoundError as exc:
        detail = "No local OCR engine is installed. Manual entry is available; install PaddleOCR or Tesseract to enable server OCR."
        if paddle_error:
            detail = f"{detail} PaddleOCR could not start: {paddle_error}"
        raise HTTPException(status_code=503, detail=detail) from exc


def extract_text(data: bytes, suffix: str, language: str) -> str:
    if suffix == ".pdf":
        try:
            document = pymupdf.open(stream=data, filetype="pdf")
        except Exception as exc:
            raise HTTPException(status_code=422, detail="The PDF could not be opened.") from exc
        pages = [page.get_text().strip() for page in document]
        text = "\n".join(page for page in pages if page)
        if text.strip():
            return text
        for page in document:
            pixmap = page.get_pixmap(matrix=pymupdf.Matrix(1.5, 1.5), alpha=False)
            image = Image.frombytes("RGB", (pixmap.width, pixmap.height), pixmap.samples)
            page_text = recognize_image(image, language)
            if page_text.strip():
                pages.append(page_text)
        text = "\n".join(pages).strip()
    else:
        try:
            with Image.open(data_stream(data)) as image:
                image.verify()
            with Image.open(data_stream(data)) as image:
                text = recognize_image(image.convert("RGB"), language)
        except (UnidentifiedImageError, OSError) as exc:
            raise HTTPException(status_code=422, detail="The image file could not be read.") from exc
    if not text.strip():
        raise HTTPException(status_code=422, detail="No readable text was found. Try a clearer document or enter the details manually.")
    return text


def data_stream(data: bytes):
    from io import BytesIO

    return BytesIO(data)


def validate_document(data: bytes, suffix: str) -> None:
    if suffix == ".pdf":
        try:
            with pymupdf.open(stream=data, filetype="pdf") as document:
                if not document.page_count:
                    raise HTTPException(status_code=422, detail="The PDF contains no pages.")
                if document.page_count > 100:
                    raise HTTPException(status_code=413, detail="The PDF exceeds the 100-page limit.")
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(status_code=422, detail="The PDF could not be opened.") from exc
        return
    try:
        with Image.open(data_stream(data)) as image:
            if image.width * image.height > 40_000_000:
                raise HTTPException(status_code=413, detail="The image exceeds the 40-megapixel limit.")
            image.verify()
    except HTTPException:
        raise
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise HTTPException(status_code=422, detail="The image file could not be read.") from exc


app = FastAPI(
    title="Swasthik Internal OCR Worker",
    description="Stateless document parsing for the authenticated Swasthik Django API.",
    version="0.2.0",
)


@app.get("/api/health")
def health():
    return {"status": "ok", "ocr_engines": _available_engines()}


def _available_engines() -> list[str]:
    engines: list[str] = []
    try:
        import paddleocr  # noqa: F401

        engines.append("paddleocr")
    except ImportError:
        pass
    try:
        pytesseract.get_tesseract_version()
        engines.append("tesseract")
    except (pytesseract.TesseractNotFoundError, OSError):
        pass
    return engines


@app.post("/api/ocr/parse")
async def parse_document(
    file: Annotated[UploadFile, File()],
    recognized_text: Annotated[str | None, Form()] = None,
    ocr_language: Annotated[str, Form()] = "eng",
    _: None = Depends(require_internal_token),
):
    filename = Path(file.filename or "document").name
    suffix = Path(filename).suffix.lower()
    if suffix not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=415, detail="Upload a PDF or supported image file.")
    content = await file.read(settings.max_upload_bytes + 1)
    if not content:
        raise HTTPException(status_code=422, detail="The selected document is empty.")
    if len(content) > settings.max_upload_bytes:
        raise HTTPException(status_code=413, detail="The document is larger than the 12 MB upload limit.")
    if ocr_language not in {"eng", "hin", "eng+hin"}:
        raise HTTPException(status_code=422, detail="Select English, Hindi, or Hindi and English.")
    validate_document(content, suffix)
    text = recognized_text.strip() if recognized_text else extract_text(content, suffix, ocr_language)
    if not text:
        raise HTTPException(status_code=422, detail="No readable text was found in the document.")

    document_id = str(uuid.uuid4())
    document_type = classify_document(text, filename)
    parsed_fields = extract_fields(text, document_id, filename)
    return {
        "document_id": document_id,
        "filename": filename,
        "document_type": document_type,
        "document_date": parsed_fields["visit_date"]["value"] or None,
        "ocr_text": text,
        "fields": parsed_fields,
    }


paddle_engines: dict[str, Any] = {}
