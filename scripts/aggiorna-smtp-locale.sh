#!/usr/bin/env bash

# =====================================
# scripts/aggiorna-smtp-locale.sh
# Allinea SMTP_HOST in supabase/functions/.env all'IP attuale del container Mailpit/Inbucket.
# Le Edge Function in locale non risolvono i nomi Docker (errore EDNS) e l'IP del container
# cambia a ogni `supabase stop` / `supabase start`: lo script lo rilegge e lo riscrive.
# Uso: bash scripts/aggiorna-smtp-locale.sh  (oppure `just funzioni`, che poi avvia le funzioni)
# =====================================

set -euo pipefail

FILE_ENV="supabase/functions/.env"

if [ ! -f "$FILE_ENV" ]; then
  echo "File $FILE_ENV mancante: esegui 'cp supabase/functions/.env.example $FILE_ENV' e compila le chiavi." >&2
  exit 1
fi

contenitore=$(docker ps --filter "name=supabase_inbucket" --format '{{.Names}}' | head -n 1)
if [ -z "$contenitore" ]; then
  echo "Container Mailpit non trovato: avvia prima 'supabase start'." >&2
  exit 1
fi

ip=$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}' "$contenitore" | awk '{print $1}')
if [ -z "$ip" ]; then
  echo "Impossibile leggere l'IP di $contenitore." >&2
  exit 1
fi

# Riscrive il file senza la vecchia riga SMTP_HOST e aggiunge quella aggiornata.
temporaneo=$(mktemp)
grep -v '^SMTP_HOST=' "$FILE_ENV" > "$temporaneo" || true
printf 'SMTP_HOST=%s\n' "$ip" >> "$temporaneo"
cat "$temporaneo" > "$FILE_ENV"
rm -f "$temporaneo"

echo "SMTP_HOST=$ip ($contenitore)"
