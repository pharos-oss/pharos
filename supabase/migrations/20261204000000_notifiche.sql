-- Tabella notifiche (SDD CD_02_03). Solo testo generico: nessun dato della pratica.
create table public.notifiche (
  id uuid primary key default gen_random_uuid(),
  id_destinatario uuid not null references auth.users (id) on delete cascade,
  tipo text not null check (tipo in ('PRESA_IN_CARICO', 'AGGIORNAMENTO', 'INTEGRAZIONI_RICHIESTE', 'CHIUSURA')),
  messaggio_generico text not null,
  creata_il timestamptz not null default now(),
  letta boolean not null default false
);

alter table public.notifiche enable row level security;

-- L'utente legge e marca come lette solo le proprie; l'inserimento è riservato al service role (Edge Function).
create policy notifiche_select_proprie on public.notifiche
  for select using (id_destinatario = auth.uid());
create policy notifiche_update_proprie on public.notifiche
  for update using (id_destinatario = auth.uid()) with check (id_destinatario = auth.uid());

alter publication supabase_realtime add table public.notifiche;
