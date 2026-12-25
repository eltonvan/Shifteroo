FROM node:22.22-alpine AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
ARG VITE_GOOGLE_CLIENT_ID=""
ENV VITE_GOOGLE_CLIENT_ID=$VITE_GOOGLE_CLIENT_ID
RUN npm run build

FROM python:3.12.9-slim-bookworm
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 \
    FRONTEND_DIST=/app/web SQLITE_PATH=/data/db.sqlite3
WORKDIR /app/backend
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ ./
COPY --from=web /web/dist /app/web
RUN DJANGO_SECRET_KEY=build-only python manage.py collectstatic --noinput \
    && useradd --uid 10001 --no-create-home app && mkdir /data && chown app /data
USER app
EXPOSE 8000
# Shows in `docker ps`. A monitor on the internet asks the same address: https://<domain>/api/health/
HEALTHCHECK --interval=30s --timeout=6s --start-period=60s --retries=3 CMD ["python", "/app/backend/healthcheck.py"]
# One process so the in-memory request limits are shared (CACHES in settings.py); threads handle concurrency.
CMD ["sh", "-c", "python manage.py migrate --noinput && python manage.py createcachetable && exec gunicorn timeclock_platform.wsgi --bind 0.0.0.0:8000 --workers 1 --threads 8 --access-logfile -"]
