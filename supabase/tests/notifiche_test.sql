-- `supabase test db`
begin;
select plan(3);

select has_table('public', 'notifiche', 'la tabella notifiche esiste');
select ok((select relrowsecurity from pg_class where oid = 'public.notifiche'::regclass), 'RLS attiva su notifiche');
select policies_are('public', 'notifiche', array['notifiche_select_proprie', 'notifiche_update_proprie']);
-- TODO: test comportamentali (utente A non vede le notifiche di B) con utenti di prova.

select * from finish();
rollback;
