-- Ricezione notifiche (#94, RF_GU_07): estensione di `notifica` ed errori di consegna.
-- `supabase test db` (Supabase acceso).
begin;
select plan(18);

select has_table('public', 'notifica', 'la tabella notifica esiste');
select has_table('public', 'errore_notifica', 'la tabella errore_notifica esiste');
select ok((select relrowsecurity from pg_class where oid = 'public.errore_notifica'::regclass), 'RLS attiva su errore_notifica');
select ok((select relforcerowsecurity from pg_class where oid = 'public.errore_notifica'::regclass), 'RLS forzata su errore_notifica');
select ok((select relforcerowsecurity from pg_class where oid = 'public.notifica'::regclass), 'RLS forzata su notifica');
select has_column('public', 'notifica', 'id_pratica', 'riferimento alla pratica presente');
select has_column('public', 'notifica', 'chiave_deduplica', 'chiave di deduplica presente');
select hasnt_column('public', 'notifica', 'contenuto', 'nessuna colonna per contenuti riservati');
select fk_ok('public', 'notifica', 'id_pratica', 'public', 'pratica', 'id', 'id_pratica punta alla pratica');

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@test.local'),
  ('00000000-0000-0000-0000-0000000000b2', 'b@test.local');

-- Come service role (qui: l'amministratore del database): crea una notifica per A.
insert into public.notifica (destinatario_ruolo, destinatario_id, tipo, messaggio_generico, chiave_deduplica)
values ('UTENTE', '00000000-0000-0000-0000-0000000000a1', 'CHIUSURA', 'x', 't1:a1:CHIUSURA');

select throws_ok(
  $$insert into public.notifica (destinatario_ruolo, destinatario_id, tipo, messaggio_generico, chiave_deduplica)
    values ('UTENTE', '00000000-0000-0000-0000-0000000000a1', 'CHIUSURA', 'x', 't1:a1:CHIUSURA')$$,
  '23505', null, 'la stessa transizione non genera una seconda notifica');
select throws_ok(
  $$insert into public.notifica (destinatario_ruolo, destinatario_id, tipo, messaggio_generico)
    values ('UTENTE', '00000000-0000-0000-0000-0000000000a1', 'TIPO_INVENTATO', 'x')$$,
  '23514', null, 'un tipo non previsto è rifiutato');

-- Utente A.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select is((select count(*)::int from public.notifica), 1, 'A vede la propria notifica');
select lives_ok($$update public.notifica set letta = true$$, 'A può segnarla come letta');
select throws_ok($$update public.notifica set messaggio_generico = 'altro'$$, '42501', null, 'A non può cambiare il testo');
select throws_ok(
  $$insert into public.notifica (destinatario_ruolo, destinatario_id, tipo, messaggio_generico)
    values ('UTENTE', '00000000-0000-0000-0000-0000000000a1', 'CHIUSURA', 'x')$$,
  '42501', null, 'A non può creare notifiche');

-- Utente B.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
select is((select count(*)::int from public.notifica), 0, 'B non vede le notifiche di A');
-- B prova a modificare le notifiche di A: la RLS le rende invisibili, quindi non cambia nulla.
update public.notifica set letta = false;
do $$
declare n int;
begin
  update public.notifica set letta = false where destinatario_id = '00000000-0000-0000-0000-0000000000a1';
  get diagnostics n = row_count;
  perform set_config('test.righe_aggiornate_da_b', n::text, true);
end $$;
select is(current_setting('test.righe_aggiornate_da_b')::int, 0,
  'B non può segnare come letta la notifica di A (nessuna riga aggiornata)');

-- A ritrova la propria notifica come l'aveva lasciata.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select is((select letta from public.notifica), true, 'la notifica di A non è stata toccata da B');

select * from finish();
rollback;
