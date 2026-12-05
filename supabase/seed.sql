-- Seed idempotente per Pharos (eseguito automaticamente da `supabase db reset`)

INSERT INTO public.dominio_istituzionale_ammesso (dominio, descrizione, attivo)
VALUES
  ('studenti.unipd.it', 'Dominio istituzionale Studenti', true),
  ('unipd.it', 'Dominio istituzionale Personale e Docenti', true)
ON CONFLICT (dominio) DO UPDATE
SET descrizione = EXCLUDED.descrizione,
    attivo = EXCLUDED.attivo;

INSERT INTO public.servizio_territoriale (
  id,
  nome,
  categoria,
  descrizione,
  telefono,
  email,
  sito_web,
  indirizzo,
  attivo
)
VALUES
  (
    '00000000-0000-4000-8000-000000000101',
    'Numero Nazionale Antiviolenza e Stalking 1522',
    'EMERGENZA_NAZIONALE',
    'Servizio pubblico attivo 24 ore su 24, gratuito e multilingue.',
    '1522',
    NULL,
    'https://www.1522.eu',
    'Attivo su tutto il territorio nazionale',
    true
  ),
  (
    '00000000-0000-4000-8000-000000000102',
    'Ufficio della Consigliera / del Consigliere di Fiducia di Ateneo',
    'ATENEO',
    'Sportello istituzionale gratuito e riservato per prevenzione e gestione di molestie, mobbing e discriminazioni.',
    '+39 049 827 0000',
    'consigliera.fiducia@unipd.it',
    'https://www.unipd.it',
    'Palazzo Bo — Padova',
    true
  )
ON CONFLICT (id) DO UPDATE
SET nome = EXCLUDED.nome,
    categoria = EXCLUDED.categoria,
    descrizione = EXCLUDED.descrizione,
    telefono = EXCLUDED.telefono,
    email = EXCLUDED.email,
    sito_web = EXCLUDED.sito_web,
    indirizzo = EXCLUDED.indirizzo,
    attivo = EXCLUDED.attivo;