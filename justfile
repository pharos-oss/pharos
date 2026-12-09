# justfile commands

# Imposta la shell di default
set shell := ["bash", "-c"]

# Mostra la lista dei comandi disponibili
default:
    @just --list

# Compila un singolo documento. Uso: `just build rad` oppure `just build sdd`
[arg('doc', pattern='[A-Za-z0-9][A-Za-z0-9._-]*')]
build $doc:
    @mkdir -p docs/out
    @echo "Compilazione di $doc in corso..."
    typst compile --root . "docs/$doc/main.typ" "docs/out/$doc.pdf"
    @echo "✓ Compilazione completata: docs/out/$doc.pdf"

# Compila TUTTI i documenti trovati nelle sottocartelle di docs/
build-all:
    @mkdir -p docs/out
    @echo "Compilazione massiva di tutti i documenti in corso..."
    @set -e; for file in docs/*/main.typ; do \
        nome_doc=$(basename $(dirname "$file")); \
        typst compile --root . "$file" docs/out/"$nome_doc".pdf; \
        echo "✓ $nome_doc.pdf generato"; \
    done
    @echo "Tutti i documenti sono stati compilati"

# Rimuove tutti i PDF generati
clean:
    @echo "Pulizia della cartella di output in corso..."
    rm -f docs/out/*.pdf
    @echo "✓ File PDF rimossi con successo."

# Esegue i controlli di qualità
lint:
    @echo "Esecuzione dei controlli di qualità (prek)..."
    prek run --all-files

# Avvia Typst in modalità "watch". Uso: `just watch rad`
[arg('doc', pattern='[A-Za-z0-9][A-Za-z0-9._-]*')]
watch $doc:
    @mkdir -p docs/out
    @echo "Modalità watch avviata per '$doc' (Premi Ctrl+C per uscire)..."
    typst watch "docs/$doc/main.typ" "docs/out/$doc.pdf"

# Avvia lo stack Docker completo (Supabase + Frontend) e stampa gli URL pronti
docker-up:
    @test -f .env.docker || (echo "File .env.docker mancante: esegui 'cp .env.docker.example .env.docker' e compila le chiavi." && exit 1)
    docker compose --env-file .env.docker up -d --build --wait
    @bash -c 'set -a && source .env.docker && set +a && \
      echo "" && \
      echo "============================================================" && \
      echo "  Pharos Full-Stack Docker: BUILD E AVVIO COMPLETATI" && \
      echo "============================================================" && \
      echo "  Frontend PWA : http://localhost:$${FRONTEND_PORT:-8080}" && \
      echo "  Supabase API : http://localhost:$${API_PORT:-54321}" && \
      echo "  Mailpit SMTP : http://localhost:$${MAILPIT_UI_PORT:-54324}" && \
      echo "  PostgreSQL   : 127.0.0.1:$${DB_PORT:-54322}" && \
      echo "============================================================"'

# Ferma lo stack Docker completo
docker-down:
    docker compose --env-file .env.docker down

# Avvia le Edge Function in locale: prima aggiorna SMTP_HOST all'IP attuale di Mailpit (cambia a ogni riavvio di Supabase)
funzioni:
    @bash scripts/aggiorna-smtp-locale.sh
    supabase functions serve --env-file supabase/functions/.env
