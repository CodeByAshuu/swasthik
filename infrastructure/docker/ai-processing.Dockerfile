# syntax=docker/dockerfile:1
#
# Swasthik internal OCR worker - FastAPI + Tesseract (English + Hindi) + PyMuPDF.
# Stateless; only the Django API may call it (X-OCR-Internal-Token header).
# Never publish its port publicly - keep it on the private Docker network.
#
# Build (from repository root):
#   docker build -f infrastructure/docker/ai-processing.Dockerfile -t swasthik-ocr .
# Optional PaddleOCR CPU engine (much larger image, ~2 GB+):
#   docker build -f infrastructure/docker/ai-processing.Dockerfile --build-arg INSTALL_PADDLE=true -t swasthik-ocr:paddle .
#
# Required at runtime: OCR_INTERNAL_TOKEN (must equal SWASTHIK_OCR_INTERNAL_TOKEN in the backend).

ARG PYTHON_VERSION=3.12

# ---------------------------------------------------------------- builder
FROM python:${PYTHON_VERSION}-slim AS builder

ENV PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

COPY services/ai-processing/requirements.txt /tmp/requirements.txt
RUN pip install -r /tmp/requirements.txt

# Versions follow services/ai-processing/README.md (PaddlePaddle CPU wheels support Python 3.9-3.13).
ARG INSTALL_PADDLE=false
ARG PADDLEPADDLE_VERSION=3.3.0
ARG PADDLEOCR_VERSION=3.8.0
RUN if [ "$INSTALL_PADDLE" = "true" ]; then \
        pip install "paddlepaddle==${PADDLEPADDLE_VERSION}" \
            -i https://www.paddlepaddle.org.cn/packages/stable/cpu/ \
            --extra-index-url https://pypi.org/simple \
        && pip install "paddleocr==${PADDLEOCR_VERSION}"; \
    fi

# ---------------------------------------------------------------- runtime
FROM python:${PYTHON_VERSION}-slim AS runtime

LABEL org.opencontainers.image.title="swasthik-ocr" \
      org.opencontainers.image.description="Swasthik internal OCR worker (FastAPI + Tesseract)" \
      org.opencontainers.image.source="https://github.com/CodeByAshuu/swasthik"

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/opt/venv/bin:$PATH" \
    # PaddleOCR (if installed) downloads models here; must be writable by the runtime user.
    HOME=/home/swasthik \
    OCR_WORKERS=1

ARG INSTALL_PADDLE=false
# tesseract-ocr + eng/hin language data: server-side OCR engine used by main.py (pytesseract).
# libgomp1 / libgl1 / libglib2.0-0: runtime libraries needed only by PaddlePaddle + OpenCV.
# apt-get upgrade: apply Debian security fixes released after the base image was built.
RUN apt-get update \
    && apt-get upgrade -y \
    && apt-get install -y --no-install-recommends \
        tesseract-ocr tesseract-ocr-eng tesseract-ocr-hin \
    && if [ "$INSTALL_PADDLE" = "true" ]; then \
        apt-get install -y --no-install-recommends libgomp1 libgl1 libglib2.0-0; \
    fi \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system --gid 10001 swasthik \
    && useradd --system --uid 10001 --gid swasthik --create-home --home-dir /home/swasthik --shell /usr/sbin/nologin swasthik

COPY --from=builder /opt/venv /opt/venv

WORKDIR /app
COPY services/ai-processing/ /app/

USER 10001:10001

EXPOSE 8001

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD ["python", "-c", "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8001/api/health', timeout=4).status == 200 else 1)"]

# Single worker by default: OCR engines are memory-heavy. Scale with OCR_WORKERS if RAM allows.
CMD ["sh", "-c", "exec uvicorn main:app --host 0.0.0.0 --port 8001 --workers ${OCR_WORKERS}"]
