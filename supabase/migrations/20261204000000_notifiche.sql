-- Gestione Notifiche (#94, RF_GU_07; SDD CD_02_03). Solo testo generico: nessun dato della pratica.
create table public.notifiche (
  id uuid primary key default gen_random_uuid(),
  id_destinatario uuid not null references auth.users (id) on delete cascade,
  tipo text not null check (tipo in (
    'PRESA_IN_CARICO', 'AGGIORNAMENTO', 'INTEGRAZIONI_RICHIESTE', 'CHIUSURA',
    'NUOVA_SEGNALAZIONE', 'INTEGRAZIONI_RICEVUTE', 'ITER_INTERROTTO'
  )),
  -- Riferimento opaco alla pratica. Niente chiave esterna: la tabella delle pratiche non esiste ancora.
  id_pratica uuid not null,
  messaggio_generico text not null,
  -- «<id transizione>:<destinatario>:<tipo>»: la stessa transizione non genera due notifiche.
  chiave_deduplica text not null unique,
  creata_il timestamptz not null default now(),
  letta boolean not null default false
);

create index on public.notifiche (id_destinatario, creata_il desc);

-- Registro degli errori di consegna: solo canale, tipo e motivo (mai indirizzi né testi).
create table public.errori_notifiche (
  id uuid primary key default gen_random_uuid(),
  creato_il timestamptz not null default now(),
  canale text not null check (canale in ('IN_APP', 'EMAIL')),
  tipo text not null,
  motivo text not null check (motivo in ('INDIRIZZO_NON_VALIDO', 'SERVIZIO_NON_DISPONIBILE', 'ERRORE_SALVATAGGIO'))
);

alter table public.notifiche enable row level security;
alter table public.errori_notifiche enable row level security; -- nessuna policy: solo service role
alter table public.notifiche force row level security;
alter table public.errori_notifiche force row level security;

-- Utente e CDF leggono solo le proprie notifiche. L'inserimento è riservato al service role (Edge Function).
create policy notifiche_select_proprie on public.notifiche
  for select to authenticated using (id_destinatario = auth.uid());
create policy notifiche_update_proprie on public.notifiche
  for update to authenticated using (id_destinatario = auth.uid()) with check (id_destinatario = auth.uid());

-- Dall'app si può cambiare solo «letta»: testo e destinatario non sono modificabili.
revoke update on public.notifiche from authenticated;
grant update (letta) on public.notifiche to authenticated;

alter publication supabase_realtime add table public.notifiche;
