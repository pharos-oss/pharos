#!/bin/sh
# =============================================================================
# frontend/99-pharos-ready.sh
# Author: Gianmarco Raimondi
# Prints a clear startup banner with the exposed port and URL when the
# Pharos frontend Nginx container finishes initialization.
# =============================================================================
set -eu

PORT="${FRONTEND_PORT:-8080}"

cat <<EOF
================================================================================
  Pharos PWA Frontend — Build & Runtime Ready
  App URL:      http://localhost:${PORT}
  Healthcheck:  http://localhost:${PORT}/healthz
================================================================================
EOF
