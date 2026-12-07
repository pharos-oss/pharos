-- Opt-in e-mail per le notifiche (#94, RF_GU_07): RLS di `preferenze_notifiche`.
-- `supabase test db` (Supabase acceso).
begin;
select plan(11);

select has_table('public', 'preferenze_notifiche', 'la tabella preferenze_notifiche esiste');
select ok((select relrowsecurity from pg_class where oid = 'public.preferenze_notifiche'::regclass), 'RLS attiva su preferenze_notifiche');
select ok((select relforcerowsecurity from pg_class where oid = 'public.preferenze_notifiche'::regclass), 'RLS forzata su preferenze_notifiche');
select col_default_is('public', 'preferenze_notifiche', 'email_attiva', 'false', 'di default l’e-mail è disattivata (solo in-app)');

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@test.local'),
  ('00000000-0000-0000-0000-0000000000b2', 'b@test.local');

-- Utente A.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select lives_ok(
  $$insert into public.preferenze_notifiche (id_utente) values ('00000000-0000-0000-0000-0000000000a1')$$,
  'A crea la propria preferenza');
select is((select email_attiva from public.preferenze_notifiche), false, 'senza scelta esplicita l’e-mail resta disattivata');
select lives_ok(
  $$update public.preferenze_notifiche set email_attiva = true where id_utente = '00000000-0000-0000-0000-0000000000a1'$$,
  'A attiva l’opt-in');
select throws_ok(
  $$insert into public.preferenze_notifiche (id_utente) values ('00000000-0000-0000-0000-0000000000b2')$$,
  '42501', null, 'A non può creare la preferenza di B');

-- Utente B: non vede e non tocca la preferenza di A.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
select is((select count(*)::int from public.preferenze_notifiche), 0, 'B non vede la preferenza di A');
update public.preferenze_notifiche set email_attiva = false;
delete from public.preferenze_notifiche;

-- A ritrova la propria preferenza intatta; non esiste policy di delete.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select is((select email_attiva from public.preferenze_notifiche), true, 'la preferenza di A non è stata toccata da B');
delete from public.preferenze_notifiche;
select is((select count(*)::int from public.preferenze_notifiche), 1, 'nessuna policy di delete: la preferenza non si cancella');

select * from finish();
rollback;
