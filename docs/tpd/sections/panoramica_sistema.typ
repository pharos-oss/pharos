#import "../../templates/common.typ": table-style, palette-primary

= Panoramica del Sistema <panoramica_sistema>
La piattaforma *Pharos* è un'applicazione web ad alta riservatezza progettata per il _safeguarding_ accademico, che consente ai membri della comunità universitaria di raccogliere evidenze personali in forma protetta, inoltrare segnalazioni cifrate al Consigliere di Fiducia (CDF) e produrre statistiche anonime per il Comitato Unico di Garanzia (CUG).

In conformità con l'SDD (v0.8) e con le decisioni architetturali formalizzate nell'ADR-002, l'MVP sottoposto a Verifica e Convalida adotta un'architettura *Client-Server* basata su una *Progressive Web App (PWA)* _offline-first_ e su un backend *Serverless/BaaS* (Supabase/PostgreSQL), governata dal principio di *cifratura End-to-End rispetto a backend e database*: tutti i contenuti sensibili vengono cifrati e decifrati esclusivamente nel browser dell'utente o del CDF tramite Web Crypto API, mentre il livello server tratta unicamente payload binari opachi e metadati minimi.

== Architettura e componenti sottoposti a verifica
Il sistema oggetto di test è articolato in tre livelli logici principali, ciascuno associato a specifiche responsabilità funzionali e di sicurezza:

#table(
  columns: (auto, 1fr, 1fr),
  ..table-style(palette-primary),
  inset: 10pt,
  align: horizon,
  table.header(
    [*Livello Architetturale*],
    [*Tecnologie (ADR-002)*],
    [*Componenti e Responsabilità (SDD / DPD)*],
  ),
  [*Presentazione (Client PWA)*],
  [Vue.js 3 + TypeScript, PrimeVue, Tailwind CSS, `vite-plugin-pwa` (Workbox), Dexie.js (IndexedDB), Web Crypto API],
  [Interfaccia accessibile (WCAG 2.1 AA) per Utente e CDF; modulo crittografico client (`AES-256-GCM`, `RSA-OAEP`, `PBKDF2-SHA256`); archivio locale cifrato (`ArchivioOfflineLocale`) e coda di sincronizzazione; *Panic Button* per pulizia immediata della sessione in RAM e storage.],
  [*Applicativo (Edge & RPC)*],
  [Supabase Edge Functions (TypeScript/Deno), Funzioni SQL/RPC PostgreSQL (`SECURITY DEFINER`)],
  [Gateway di sicurezza (`auth-guard`, rate limiting, validazione strutturale payload); gestione ciclo di vita segnalazioni e pratiche (`MO_GU`, `MO_GCDF`); recupero controllato keystore CDF (`cdf-recupera-keystore`); generazione report CUG (`report-genera-cug`); notifiche cieche (`notifica-invia-cieca`) e scrittura atomica dell'Audit Log.],
  [*Persistenza e Servizi di Piattaforma*],
  [PostgreSQL (Supabase UE), Row-Level Security (RLS), Trigger SQL, Supabase Auth, Storage privato, Realtime],
  [Schema partizionato in 4 aree logiche (Anagrafica, Contenuti Cifrati, Metadati/Supporto, Audit/Log isolati); policy RLS _default-deny_; trigger di sola lettura su pratiche `CHIUSA`/`ARCHIVIATA` e _append-only_ su `VoceAudit`; bucket privati con UUID opachi per gli allegati cifrati.],
)

== Ruoli applicativi e perimetro di accesso
La campagna di verifica esercita il sistema attraverso tre profili di utenza distinti, isolati a livello applicativo e di motore database:

- *Utente (`UTENTE`):* Membro della comunità universitaria registrato tramite e-mail istituzionale verificata. Può gestire il proprio Diario delle evidenze anche in assenza di rete, generare e utilizzare la *Recovery Key*, consultare i Servizi Territoriali, inviare/integrare/interrompere segnalazioni cifrate e visualizzare le sole note del CDF contrassegnate come visibili all'utente. Non ha alcun accesso ai dati di altri utenti, alle note interne del CDF o all'Audit Log.
- *Consigliere di Fiducia (`CDF`):* Profilo istituzionale creato esclusivamente lato server con autenticazione MFA (TOTP) obbligatoria e keystore privato `RSA-OAEP` protetto da passphrase dedicata ad alta entropia. Può prendere in carico le pratiche inviate, aggiornare gli stati, inserire note interne o condivise, richiedere integrazioni, chiudere le pratiche, gestire i periodi di assenza e generare i report statistici per il CUG. È tecnicamente interdetto dall'accesso ai Diari personali, alle bozze non inviate e alla tabella `VoceAudit`.
- *Revisore Autorizzato (`AUDIT_AUTORIZZATO`):* Profilo riservato a DPO, responsabile sicurezza o autorità competenti, dotato di accesso in sola lettura tramite canale separato alla vista di `VoceAudit` per verificare l'integrità della catena crittografica (_hash-chaining_).

== Flussi operativi e controlli trasversali
L'interazione tra i componenti sopra descritti si traduce nei quattro flussi principali (`[F1]`–`[F4]`) e nei controlli trasversali oggetto della campagna di test:

- *Controllo identità e perimetro (`[F1]`):* La registrazione self-service è filtrata da una whitelist sul dominio e-mail istituzionale e assegna esclusivamente il ruolo `UTENTE`, mentre i ruoli privilegiati richiedono provisioning server-side e MFA TOTP. Ogni richiesta verso database ed Edge Functions è sottoposta a verifica JWT, rate limiting e policy RLS.
- *Diario offline-first e uscita di emergenza (`[F2]`):* Gli eventi e gli allegati del Diario sono cifrati nel browser con chiave simmetrica `DEK_Diario` (`AES-256-GCM`) prima del salvataggio su IndexedDB e sincronizzati automaticamente al ripristino della connettività. Il *Panic Button* azzera istantaneamente le chiavi in RAM e i token di autenticazione del browser, reindirizzando a un sito neutro.
- *Ciclo di vita della pratica e Audit Log (`[F3]`):* All'invio di una segnalazione, la chiave della pratica (`DEK_Pratica`) viene cifrata sia per la chiave pubblica del CDF sia per l'utente (*Envelope Encryption*), mentre le note riservate del CDF utilizzano una chiave cifrata esclusivamente per il CDF. Ogni transizione di stato effettuata dal CDF aggiorna `Pratica` e `StoricoTransizione` nella stessa transazione ACID che accoda il record concatenato in `VoceAudit`; la chiusura della pratica attiva il blocco permanente in sola lettura.
- *Statistiche anonime CUG (`[F4]`):* All'invio della segnalazione viene generato un `MetadatoStatistico` privo di chiavi esterne verso utente o pratica e con granularità temporale limitata a mese e anno; in fase di esportazione il sistema sopprime automaticamente le celle aggregate al di sotto della soglia minima di anonimato.

== Confini del sistema ed esclusioni
Per delimitare con precisione l'ambiente di test, si distinguono le interfacce esterne incluse nell'MVP dalle componenti esplicitamente escluse dal perimetro di verifica:

- *Interfacce e servizi inclusi nel perimetro MVP:* Servizi integrati della piattaforma Supabase (Auth, PostgREST, Edge Functions, Storage, Realtime) eseguiti in ambiente locale containerizzato (`Supabase CLI`) o su istanza cloud in area UE, e canale e-mail opzionale (_opt-in_) con mittente e oggetto neutri (simulato tramite Mailpit/Inbucket in locale e configurabile verso Brevo UE al rilascio).
- *Componenti formalmente escluse dalla verifica:* Il *Modulo IA di Triage* (rimandato come da Minuta n° 7), gli iter esterni presso le Forze dell'Ordine e le integrazioni infrastrutturali previste solo per il rilascio a regime (SSO istituzionale SAML 2.0, HSM/KMS hardware, Object Storage WORM esterno e server SMTP/hosting on-premise di Ateneo).