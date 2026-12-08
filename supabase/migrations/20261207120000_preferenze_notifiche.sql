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

-- aggiornata_il è gestita dal database: il client non può falsificarla.
create or replace function public.preferenze_notifiche_aggiorna_data()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.aggiornata_il := now();
  return new;
end;
$$;

drop trigger if exists preferenze_notifiche_aggiorna_data on public.preferenze_notifiche;
create trigger preferenze_notifiche_aggiorna_data
  before insert or update on public.preferenze_notifiche
  for each row execute function public.preferenze_notifiche_aggiorna_data();
