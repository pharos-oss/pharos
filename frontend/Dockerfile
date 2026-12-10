# =============================================================================
# frontend/Dockerfile
# Author: Gianmarco Raimondi
# Pharos PWA Frontend — Multi-stage Docker build (ADR-002 §4.7, RNF_PK_01)
# Stage 1: Static build for Vue 3 + TypeScript + Vite PWA
# Stage 2: Unprivileged Nginx (port 8080, IP logging disabled, CSP/HSTS headers)
# =============================================================================

FROM node:22-alpine AS builder

WORKDIR /app

# Reproducible dependency install from package-lock.json
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts

COPY . .

# Public client-side build arguments (never pass server secrets here)
ARG VITE_SUPABASE_URL=http://localhost:54321
ARG VITE_SUPABASE_ANON_KEY=
ARG VITE_ALLOWED_EMAIL_DOMAINS=studenti.unisa.it,unisa.it
ARG VITE_PANIC_EXIT_URL=https://www.google.it
ARG VITE_CDF_PUBLIC_KEY_SPKI=
ARG VITE_CDF_KEY_VERSION_ID=cdf-key-2026-v1

ENV VITE_SUPABASE_URL=${VITE_SUPABASE_URL} \
    VITE_SUPABASE_ANON_KEY=${VITE_SUPABASE_ANON_KEY} \
    VITE_ALLOWED_EMAIL_DOMAINS=${VITE_ALLOWED_EMAIL_DOMAINS} \
    VITE_PANIC_EXIT_URL=${VITE_PANIC_EXIT_URL} \
    VITE_CDF_PUBLIC_KEY_SPKI=${VITE_CDF_PUBLIC_KEY_SPKI} \
    VITE_CDF_KEY_VERSION_ID=${VITE_CDF_KEY_VERSION_ID}

RUN npm run build

# -----------------------------------------------------------------------------
# Hardened non-root static runtime (nginxinc/nginx-unprivileged)
# -----------------------------------------------------------------------------
FROM nginxinc/nginx-unprivileged:1.27-alpine AS runtime

COPY nginx-security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --chmod=0755 99-pharos-ready.sh /docker-entrypoint.d/99-pharos-ready.sh
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/healthz >/dev/null 2>&1 || exit 1
