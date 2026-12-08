-- Ricezione notifiche (#94, RF_GU_07): estende la tabella `public.notifica` creata da rpc_invia_segnalazione
-- (20261207101500) invece di crearne una seconda. Solo testo generico: nessun dato della pratica.

-- Riferimento alla pratica e chiave di deduplica («<id transizione>:<destinatario>:<tipo>»).
-- id_pratica resta nullable: l'avviso broadcast al CDF creato dalla RPC non è legato a una pratica.
alter table public.notifica
  add column id_pratica uuid references public.pratica (id) on delete cascade,
  add column chiave_deduplica text unique;

alter table public.notifica
  add constraint notifica_tipo_valido check (tipo in (
    'PRESA_IN_CARICO', 'AGGIORNAMENTO', 'INTEGRAZIONI_RICHIESTE', 'CHIUSURA',
    'NUOVA_SEGNALAZIONE', 'INTEGRAZIONI_RICEVUTE', 'ITER_INTERROTTO'
  ));

-- Registro degli errori di consegna: solo canale, tipo e motivo (mai indirizzi né testi).
create table public.errore_notifica (
  id uuid primary key default gen_random_uuid(),
  data_errore timestamptz not null default now(),
  canale text not null check (canale in ('IN_APP', 'EMAIL')),
  tipo text not null,
  motivo text not null check (motivo in ('INDIRIZZO_NON_VALIDO', 'SERVIZIO_NON_DISPONIBILE', 'ERRORE_SALVATAGGIO'))
);
alter table public.errore_notifica enable row level security; -- nessuna policy: solo service role
alter table public.errore_notifica force row level security;

-- La lettura è già coperta da notifica_select_destinatario. Dall'app si può cambiare solo «letta».
drop policy if exists notifica_update_letta on public.notifica;
create policy notifica_update_letta on public.notifica
  for update to authenticated
  using (destinatario_id = auth.uid())
  with check (destinatario_id = auth.uid());
revoke update on public.notifica from authenticated;
grant update (letta) on public.notifica to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifica'
  ) then
    alter publication supabase_realtime add table public.notifica;
  end if;
end $$;
