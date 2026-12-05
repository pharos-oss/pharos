-- `supabase test db` (Supabase acceso). Verifica la riservatezza della copia cifrata del Diario.
begin;
select plan(10);

select has_table('public', 'eventi_diario', 'la tabella eventi_diario esiste');
select has_table('public', 'allegati_diario', 'la tabella allegati_diario esiste');
select ok((select relrowsecurity from pg_class where oid = 'public.eventi_diario'::regclass), 'RLS attiva su eventi_diario');
select ok((select relrowsecurity from pg_class where oid = 'public.allegati_diario'::regclass), 'RLS attiva su allegati_diario');
select has_column('public', 'eventi_diario', 'payload_cifrato', 'solo payload cifrato');
select hasnt_column('public', 'eventi_diario', 'descrizione', 'nessuna colonna in chiaro');

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@test.local'),
  ('00000000-0000-0000-0000-0000000000b2', 'b@test.local');

-- Utente A crea un evento cifrato.
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
insert into public.eventi_diario (id, data_creazione, payload_cifrato, iv, versione_algoritmo)
values ('11111111-1111-1111-1111-111111111111', now(), '\xdeadbeef', '\x000102030405060708090a0b', 1);

select is((select count(*)::int from public.eventi_diario), 1, 'A vede il proprio evento');

-- Utente B non lo vede né può modificarlo/cancellarlo.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b2', true);
select is((select count(*)::int from public.eventi_diario), 0, 'B non vede gli eventi di A');
update public.eventi_diario set payload_cifrato = '\x00';
delete from public.eventi_diario;

-- B non può nemmeno scrivere a nome di A.
select throws_ok(
  $$insert into public.eventi_diario (id, id_utente, data_creazione, payload_cifrato, iv, versione_algoritmo)
    values ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-0000000000a1', now(), '\x00', '\x000102030405060708090a0b', 1)$$,
  '42501', null, 'B non può scrivere a nome di A');

-- A ritrova l'evento intatto.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
select is((select payload_cifrato from public.eventi_diario), '\xdeadbeef'::bytea, 'l''evento di A è intatto');

select * from finish();
rollback;
