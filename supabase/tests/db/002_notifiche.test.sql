-- `supabase test db` (Supabase acceso).
begin;
select plan(15);

select has_table('public', 'notifiche', 'la tabella notifiche esiste');
select has_table('public', 'errori_notifiche', 'la tabella errori_notifiche esiste');
select ok((select relrowsecurity from pg_class where oid = 'public.notifiche'::regclass), 'RLS attiva su notifiche');
select ok((select relrowsecurity from pg_class where oid = 'public.errori_notifiche'::regclass), 'RLS attiva su errori_notifiche');
select ok((select relforcerowsecurity from pg_class where oid = 'public.notifiche'::regclass), 'RLS forzata su notifiche');
select ok((select relforcerowsecurity from pg_class where oid = 'public.errori_notifiche'::regclass), 'RLS forzata su errori_notifiche');
select has_column('public', 'notifiche', 'id_pratica', 'riferimento alla pratica presente');
select hasnt_column('public', 'notifiche', 'contenuto', 'nessuna colonna per contenuti riservati');

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@test.local'),
  ('00000000-0000-0000-0000-0000000000b2', 'b@test.local');

-- Come service role (qui: l'amministratore del database): crea una notifica per A.
insert into public.notifiche (id_destinatario, tipo, id_pratica, messaggio_generico, chiave_deduplica)
values ('00000000-0000-0000-0000-0000000000a1', 'CHIUSURA', '00000000-0000-0000-0000-00000000cccc', 'x', 't1:a1:CHIUSURA');

select throws_ok(
  $$insert into public.notifiche (id_destinatario, tipo, id_pratica, messaggio_generico, chiave_deduplica)
    values ('00000000-0000-0000-0000-0000000000a1', 'CHIUSURA', '00000000-0000-0000-0000-00000000cccc', 'x', 't1:a1:CHIUSURA')$$,
  '23505', null, 'la stessa transizione non genera una seconda notifica');

-- Utente A.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select is((select count(*)::int from public.notifiche), 1, 'A vede la propria notifica');
select lives_ok($$update public.notifiche set letta = true$$, 'A può segnarla come letta');
select throws_ok($$update public.notifiche set messaggio_generico = 'altro'$$, '42501', null, 'A non può cambiare il testo');
select throws_ok(
  $$insert into public.notifiche (id_destinatario, tipo, id_pratica, messaggio_generico, chiave_deduplica)
    values ('00000000-0000-0000-0000-0000000000a1', 'CHIUSURA', '00000000-0000-0000-0000-00000000cccc', 'x', 'falsa')$$,
  '42501', null, 'A non può creare notifiche');

-- Utente B.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
select is((select count(*)::int from public.notifiche), 0, 'B non vede le notifiche di A');
-- B prova a modificare le notifiche di A: la RLS le rende invisibili, quindi non cambia nulla.
update public.notifiche set letta = false;

-- A ritrova la propria notifica come l'aveva lasciata.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select is((select letta from public.notifiche), true, 'la notifica di A non è stata toccata da B');

select * from finish();
rollback;
