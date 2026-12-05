import io
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import main

INTERNAL_TOKEN = "test-internal-token"


@pytest.fixture()
def client(monkeypatch):
    monkeypatch.setattr(main.settings, "internal_token", INTERNAL_TOKEN)
    with TestClient(main.app, headers={"X-OCR-Internal-Token": INTERNAL_TOKEN}) as test_client:
        yield test_client


def test_health_reports_service_status(client):
    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_searchable_pdf_is_parsed_without_an_ocr_engine(client):
    import pymupdf

    pdf = pymupdf.open()
    page = pdf.new_page()
    page.insert_text((72, 72), "Patient Name: Riya Das")
    page.insert_text((72, 92), "Age: 34")
    page.insert_text((72, 112), "Symptoms: cough")
    response = client.post(
        "/api/ocr/parse",
        files={"file": ("visit.pdf", pdf.tobytes(), "application/pdf")},
    )

    assert response.status_code == 200
    assert response.json()["fields"]["patient_name"]["value"] == "Riya Das"
    assert response.json()["fields"]["age"]["value"] == "34"


def test_conflicting_values_in_one_document_are_preserved(client):
    image = io.BytesIO()
    from PIL import Image

    Image.new("RGB", (8, 8), "white").save(image, format="PNG")
    response = client.post(
        "/api/ocr/parse",
        files={"file": ("visit.png", image.getvalue(), "image/png")},
        data={"recognized_text": "Patient Name: Riya Das\nPatient Name: Rhea Das"},
    )

    field = response.json()["fields"]["patient_name"]
    assert field["status"] == "conflict"
    assert [source["value"] for source in field["sources"]] == ["Riya Das", "Rhea Das"]


def test_multiple_labeled_values_on_one_line_are_extracted_independently(client):
    image = io.BytesIO()
    from PIL import Image

    Image.new("RGB", (8, 8), "white").save(image, format="PNG")
    response = client.post(
        "/api/ocr/parse",
        files={"file": ("visit.png", image.getvalue(), "image/png")},
        data={
            "recognized_text": (
                "Patient Name: Riya Das Age: 34 Sex: Female Symptoms: cough"
            )
        },
    )

    assert response.status_code == 200
    fields = response.json()["fields"]
    assert fields["patient_name"]["value"] == "Riya Das"
    assert fields["age"]["value"] == "34"
    assert fields["sex"]["value"] == "Female"
    assert fields["symptoms"]["value"] == "cough"


def test_hindi_only_ocr_language_is_accepted(client):
    image = io.BytesIO()
    from PIL import Image

    Image.new("RGB", (8, 8), "white").save(image, format="PNG")
    response = client.post(
        "/api/ocr/parse",
        files={"file": ("visit.png", image.getvalue(), "image/png")},
        data={"ocr_language": "hin", "recognized_text": "रोगी"},
    )

    assert response.status_code == 200
    assert response.json()["ocr_text"] == "रोगी"


def test_parse_keeps_missing_values_empty(client):
    image = io.BytesIO()
    from PIL import Image

    Image.new("RGB", (8, 8), "white").save(image, format="PNG")
    response = client.post(
        "/api/ocr/parse",
        files={"file": ("visit.png", image.getvalue(), "image/png")},
        data={"recognized_text": "Patient Name: Riya Das\nAllergies: Penicillin\nDate: 2026-03-04"},
    )

    assert response.status_code == 200
    parsed = response.json()
    assert parsed["document_type"] == "medical_document"
    assert parsed["fields"]["patient_name"]["original_value"] == "Riya Das"
    assert parsed["fields"]["allergies"]["value"] == "Penicillin"
    assert parsed["fields"]["age"]["status"] == "missing"
    assert parsed["document_date"] == "2026-03-04"


def _png_bytes():
    from PIL import Image

    image = io.BytesIO()
    Image.new("RGB", (8, 8), "white").save(image, format="PNG")
    return image.getvalue()


def test_parse_rejects_missing_or_wrong_internal_token(monkeypatch):
    monkeypatch.setattr(main.settings, "internal_token", INTERNAL_TOKEN)
    files = {"file": ("visit.png", _png_bytes(), "image/png")}
    data = {"recognized_text": "Patient Name: Riya Das"}
    with TestClient(main.app) as anonymous:
        assert anonymous.post("/api/ocr/parse", files=files, data=data).status_code == 403
        wrong = anonymous.post(
            "/api/ocr/parse", files=files, data=data, headers={"X-OCR-Internal-Token": "wrong"}
        )
        assert wrong.status_code == 403


def test_parse_fails_closed_when_internal_token_is_not_configured(monkeypatch):
    monkeypatch.setattr(main.settings, "internal_token", "")
    with TestClient(main.app, headers={"X-OCR-Internal-Token": ""}) as unconfigured:
        response = unconfigured.post(
            "/api/ocr/parse",
            files={"file": ("visit.png", _png_bytes(), "image/png")},
            data={"recognized_text": "Patient Name: Riya Das"},
        )
    assert response.status_code == 503


def test_worker_exposes_no_document_or_draft_storage(client):
    assert client.get("/api/documents/any").status_code == 404
    assert client.post("/api/drafts", json={"fields": {}}).status_code == 404
