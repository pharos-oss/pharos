-- Opt-in per le notifiche e-mail (#94, RF_GU_07; SDD, Test Plan, ADR-002): di default solo in-app.
create table public.preferenze_notifiche (
  id_utente uuid primary key references auth.users (id) on delete cascade,
  email_attiva boolean not null default false,
  aggiornata_il timestamptz not null default now()
);

alter table public.preferenze_notifiche enable row level security;
alter table public.preferenze_notifiche force row level security;

-- Ognuno vede e gestisce solo la propria preferenza. Nessuna policy di delete.
create policy preferenze_select_proprie on public.preferenze_notifiche
  for select to authenticated using (id_utente = auth.uid());
create policy preferenze_insert_proprie on public.preferenze_notifiche
  for insert to authenticated with check (id_utente = auth.uid());
create policy preferenze_update_proprie on public.preferenze_notifiche
  for update to authenticated using (id_utente = auth.uid()) with check (id_utente = auth.uid());
