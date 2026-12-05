-- Copia sincronizzata e CIFRATA del Diario (#89, RF_GU_02, RNF_P_01, RNF_A_01).
-- Il server conserva solo buste AES-256-GCM: nessun testo, nome file o contenuto in chiaro (ADR-002).
-- Il CDF non ha alcuna policy su queste tabelle: non può leggere il Diario prima dell'invio di una segnalazione.

create table public.eventi_diario (
  id uuid primary key,
  id_utente uuid not null default auth.uid() references auth.users (id) on delete cascade,
  data_creazione timestamptz not null,
  aggiornato_il timestamptz not null default now(),
  payload_cifrato bytea not null,
  iv bytea not null check (octet_length(iv) = 12),
  versione_algoritmo smallint not null check (versione_algoritmo > 0)
);

create table public.allegati_diario (
  id uuid primary key,
  id_evento uuid not null references public.eventi_diario (id) on delete cascade,
  id_utente uuid not null default auth.uid() references auth.users (id) on delete cascade,
  metadati_cifrati bytea not null,
  iv_metadati bytea not null check (octet_length(iv_metadati) = 12),
  iv_contenuto bytea not null check (octet_length(iv_contenuto) = 12),
  versione_algoritmo smallint not null check (versione_algoritmo > 0)
  -- Il contenuto cifrato sta nel bucket privato `diario-allegati`, con nome opaco `<id_utente>/<id allegato>`.
);

create index on public.allegati_diario (id_evento);

alter table public.eventi_diario enable row level security;
alter table public.allegati_diario enable row level security;

-- Solo il proprietario, e solo sulle proprie righe. Nessuna policy per altri ruoli applicativi (CDF incluso).
create policy eventi_diario_proprietario on public.eventi_diario
  for all to authenticated
  using (id_utente = auth.uid()) with check (id_utente = auth.uid());

create policy allegati_diario_proprietario on public.allegati_diario
  for all to authenticated
  using (id_utente = auth.uid()) with check (id_utente = auth.uid());

-- Bucket privato per i contenuti cifrati degli allegati.
insert into storage.buckets (id, name, public) values ('diario-allegati', 'diario-allegati', false)
on conflict (id) do nothing;

create policy diario_allegati_proprietario on storage.objects
  for all to authenticated
  using (bucket_id = 'diario-allegati' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'diario-allegati' and (storage.foldername(name))[1] = auth.uid()::text);
