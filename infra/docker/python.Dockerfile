FROM python:3.12.10-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app

WORKDIR /app

# Install pinned runtime Python dependencies once for all services
COPY services/requirements.txt /app/services/requirements.txt
RUN pip install --no-cache-dir -r /app/services/requirements.txt

# Install shared rul_core package without pulling unpinned deps
COPY packages/rul_core /app/packages/rul_core
RUN pip install --no-cache-dir --no-deps /app/packages/rul_core

# Copy runtime services, Alembic config, and frozen ONNX artifacts
COPY alembic.ini /app/alembic.ini
COPY services /app/services
COPY artifacts /app/artifacts
