#import "../../templates/common.typ": table-style, palette-primary

= Panoramica del Sistema <panoramica_sistema>
La piattaforma *Pharos* è un'applicazione web ad alta riservatezza progettata per il _safeguarding_ accademico, che consente ai membri della comunità universitaria di raccogliere evidenze personali in forma protetta, inoltrare segnalazioni cifrate al Consigliere di Fiducia (CDF) e produrre statistiche anonime per il Comitato Unico di Garanzia (CUG).

In conformità con lo Statement of Work (Scope Statement), con l'SDD (v1.5) e con le decisioni architetturali formalizzate nell'ADR-002, il System Under Test (SUT) dell'MVP adotta un'architettura Client/Server a tre livelli basata su un frontend *Vue.js* (che implementa l'Applicazione Web Utente (PWA) _offline-first_ e l'Applicazione Web CDF) e su un backend *Serverless/BaaS* (Supabase/PostgreSQL), governata dal principio di cifratura End-to-End rispetto a backend e database. Dunque, tutti i contenuti sensibili vengono cifrati e decifrati esclusivamente nel browser dell'utente o del CDF tramite Web Crypto API, mentre il livello server tratta unicamente payload binari opachi e metadati operativi o statistici minimi.

== Architettura e componenti sottoposti a verifica
L'architettura Client/Server del sistema sottoposto a verifica si articola in tre livelli logici principali, mappati sullo stack tecnologico open-source definito nell'ADR-002 e configurato per la residenza primaria dei dati in area UE:

#[
  #set par(justify: false)
  #set text(hyphenate: false)
  #table(
    columns: (22%, 31%, 47%),
    ..table-style(palette-primary),
    inset: 8pt,
    align: horizon,
    table.header(
      [*Livello Client/Server*],
      [*Stack Tecnologico (ADR-002)*],
      [*Responsabilità Architetturali (SDD/DPD)*],
    ),
    [*Client - Presentazione*],
    [Vue.js 3 + TypeScript, PrimeVue, Tailwind CSS, `vite-plugin-pwa` (Workbox), Dexie.js (IndexedDB), Web Crypto API (`AES-256-GCM`, `RSA-OAEP` SHA-256, `PBKDF2-SHA256`)],
    [Eroga l'Applicazione Web Utente (PWA) e l'Applicazione Web CDF conformi a WCAG 2.1 livello AA; gestisce la crittografia E2EE in RAM (`CryptoKey` non esportabili), l'archivio cifrato locale (`ArchivioOfflineLocale`) con coda `sync_queue` (Last-Write-Wins) e il Panic Button (uscita inferiore a 200 ms).],
    [*Server - Applicativo* \ (Edge & RPC)],
    [Supabase Edge Functions (TypeScript/Deno), Funzioni SQL/RPC PostgreSQL (`SECURITY DEFINER` con `search_path` fissato)],
    [Implementa il gateway di sicurezza (`auth-guard`, rate limiting, validazione strutturale dei payload), l'orchestrazione dei flussi di segnalazione, pratica, reportistica CUG e notifiche cieche e le transazioni ACID multi-tabella sul database.],
    [*Server - Persistenza e Sicurezza*],
    [PostgreSQL (Supabase UE), Row-Level Security (RLS), Trigger SQL nativi, Supabase Auth, Storage privato, Supabase Realtime],
    [Separa i dati in 4 aree logiche (Anagrafica, Contenuti Cifrati, Metadati e Supporto, Audit/Log isolati); applica policy RLS _default-deny_, trigger di sola lettura su pratiche `CHIUSA`/`ARCHIVIATA`, trigger _append-only_ su `VoceAudit` e `StoricoTransizione` e bucket privati con UUID opachi.],
  )
]

In coerenza con la suddivisione modulare definita nello Scope Statement e nell'SDD, la tabella seguente dettaglia tutti i sottosistemi client, funzionali e di persistenza inclusi nel perimetro di verifica dell'MVP:

#[
  #set par(justify: false)
  #set text(hyphenate: false)
  #table(
    columns: (25%, 20%, 55%),
    ..table-style(palette-primary),
    inset: 8pt,
    align: horizon,
    table.header(
      [*Sottosistema (SDD)*],
      [*Tipologia*],
      [*Funzionalità e componenti MVP (ADR-002)*],
    ),
    [*Applicazione Web Utente (PWA)*],
    [Client / Presentazione],
    [Interfaccia installabile _offline-first_ per l'utente: Diario delle evidenze cifrato (`ArchivioOfflineLocale`), gestione `Recovery Key`, consultazione `ServizioTerritoriale`, invio/integrazione/interruzione segnalazioni e Panic Button.],
    [*Applicazione Web CDF*],
    [Client / Presentazione],
    [Interfaccia riservata al Consigliere di Fiducia con MFA (TOTP) obbligatoria e decifratura client-side tramite keystore `RSA-OAEP`, la quale permette presa in carico, lavorazione, note interne/condivise, chiusura pratiche, gestione assenze ed esportazione report CUG.],
    [*Gestione Accessi e Sicurezza*],
    [Funzionale / Applicativo],
    [Controllo identità e perimetro (`ControlloAccessiSicurezza`): whitelist dominio e-mail istituzionale, verifica JWT/ruolo/MFA e rate limiting (`auth-guard`), rilascio controllato del keystore CDF (`cdf-recupera-keystore`) e logging tecnico anonimo (`log-tecnico`).],
    [*Gestione Utente (`MO_GU`)*],
    [Funzionale / Applicativo],
    [Ciclo operativo lato utente: CRUD diretto del Diario protetto da RLS e vincoli `CHECK`, upload cifrato diretto degli allegati sul bucket privato `allegati-segnalazioni` (con percorsi UUID opachi), inoltro (`invia-segnalazione`), consultazione (`segnalazioni-utente-lista`, `segnalazione-utente-dettaglio`), integrazione (`segnalazione-integra`) e interruzione (`segnalazione-interrompi`).],
    [*Gestione CDF (`MO_GCDF`)*],
    [Funzionale / Applicativo],
    [Workflow delle pratiche tramite Edge Functions e RPC ACID: consultazione (`pratiche-cdf-lista`, `pratiche-cdf-dettaglio`), presa in carico (`pratica-prendi-in-carico`), aggiornamento stato, note cifrate e richiesta integrazioni (`pratica-aggiorna-stato`), chiusura immutabile (`pratica-chiudi`) e gestione assenze (`cdf-gestisci-assenza`).],
    [*Reportistica CUG*],
    [Funzionale / Applicativo],
    [Aggregazione dei soli record anonimi di `MetadatoStatistico` (`report-genera-cug`) con soppressione automatica delle celle sotto la soglia minima di anonimato e registrazione dell'esportazione sull'Audit Log.],
    [*Gestione Notifiche*],
    [Funzionale / Applicativo],
    [Invio di notifiche cieche/neutre tramite il *Servizio di Notifiche* (`notifica-invia-cieca`): recapito in-app via Supabase Realtime (predefinito) e inoltro e-mail generico su _opt-in_ esplicito dell'utente.],
    [*Persistenza Dati*],
    [Persistenza],
    [Database PostgreSQL (aree *Anagrafica e Identità*, *Contenuti Cifrati*, *Metadati e Supporto*) protetto da RLS _default-deny_ e trigger su `CHIUSA`/`ARCHIVIATA`, Storage privato con UUID opachi e archivio cifrato locale IndexedDB (`ArchivioOfflineLocale`).],
    [*Audit Log Immodificabile*],
    [Persistenza / Sicurezza],
    [Area isolata dedicata a `VoceAudit` e `LogTecnico`: scrittura atomica e sequenziale tramite `rpc_registra_voce_audit` con trigger _append-only_ e _hash-chaining_ (`hashPrecedente` → `hashCorrente`), interdetta al CDF e consultabile in sola lettura da `AUDIT_AUTORIZZATO` (`audit-consulta-log`).],
  )
]

== Ruoli applicativi e perimetro di accesso
La campagna di verifica esercita il SUT attraverso tre profili di utenza distinti, isolati a livello applicativo e di motore database:

- *Utente (`UTENTE`):* Membro della comunità universitaria registrato tramite e-mail istituzionale verificata che opera sull'Applicazione Web Utente (PWA). Può gestire il proprio Diario delle evidenze anche in assenza di rete, generare e utilizzare la `Recovery Key`, consultare i Servizi Territoriali, inviare, integrare o interrompere segnalazioni cifrate e visualizzare le sole note del CDF contrassegnate come visibili all'utente. Non ha alcun accesso ai dati di altri utenti, alle note interne del CDF o all'Audit Log.

- *Consigliere di Fiducia (`CDF`):* Profilo istituzionale creato esclusivamente lato server con autenticazione MFA (TOTP) obbligatoria e keystore privato `RSA-OAEP` cifrato (`PBKDF2-SHA256`) protetto da passphrase dedicata ad alta entropia, che opera sull'Applicazione Web CDF. Può prendere in carico le pratiche inviate, aggiornare gli stati, inserire note interne o condivise, richiedere integrazioni, chiudere le pratiche, gestire i periodi di assenza e generare i report statistici per il CUG. È tecnicamente interdetto dall'accesso ai Diari personali, alle bozze non inviate e alla tabella `VoceAudit`.

- *Revisore Autorizzato (`AUDIT_AUTORIZZATO`):* Profilo privilegiato (con provisioning server-side e MFA TOTP) riservato a DPO, responsabile sicurezza o autorità competenti, dotato di accesso in sola lettura tramite canale separato alla vista di `VoceAudit` (`audit-consulta-log`) per verificare l'integrità della catena crittografica (_hash-chaining_).

== Flussi operativi e controlli trasversali
L'interazione tra i sottosistemi sopra descritti si traduce nei quattro flussi architetturali attivi (`[F1]`–`[F4]`) e nei controlli trasversali oggetto della campagna di test:

- *Controllo identità e perimetro (`[F1]`):* Autenticazione tramite e-mail istituzionale (whitelist di dominio e verifica obbligatoria dell'indirizzo), password e MFA (TOTP) per i ruoli privilegiati, controllo accessi RBAC/RLS _default-deny_ e rate limiting. La registrazione self-service assegna esclusivamente il ruolo `UTENTE`, mentre `CDF` e `AUDIT_AUTORIZZATO` richiedono provisioning server-side; ogni richiesta verso database ed Edge Functions è sottoposta a verifica JWT (`app_metadata`) e policy RLS.

- *Diario offline-first e uscita di emergenza (`[F2]`):* Gestione del Diario delle evidenze cifrato lato client (_offline-first_ via PWA), `Recovery Key`, Panic Button e consultazione della rubrica dei Servizi Territoriali. Eventi e allegati del Diario sono cifrati nel browser con `DEK_Diario` (`AES-256-GCM`) prima del salvataggio su IndexedDB e sincronizzati tramite `sync_queue` al ripristino della connettività; il Panic Button azzera istantaneamente chiavi e testi decifrati in RAM, chiude i canali Realtime, elimina i token di sessione dallo storage del browser e reindirizza a un sito neutro, lasciando i record su IndexedDB cifrati a riposo.

- *Ciclo di vita della pratica, notifiche e Audit Log (`[F3]`):* Inoltro cifrato End-to-End, lavorazione e chiusura immutabile delle Pratiche, notifiche cieche/neutre (Realtime in-app e, su _opt-in_, e-mail) e registrazione atomica su Audit Log _append-only_ con _hash-chaining_. All'invio, la chiave `DEK_Pratica` viene cifrata per il CDF e per l'utente (Envelope Encryption), mentre le note riservate del CDF utilizzano `DEK_Interna_Pratica` cifrata esclusivamente per il CDF; ogni operazione critica aggiorna `Pratica`, `StoricoTransizione` e `VoceAudit` nella stessa transazione ACID e la chiusura attiva il blocco permanente in sola lettura.

- *Statistiche anonime CUG (`[F4]`):* Generazione ed esportazione di Report Statistici anonimizzati per il Comitato Unico di Garanzia (CUG) con applicazione delle soglie minime di anonimato. All'invio della segnalazione viene generato server-side un `MetadatoStatistico` privo di chiavi esterne verso utente, segnalazione o pratica (granularità limitata a mese e anno); in fase di esportazione Reportistica CUG sopprime automaticamente le celle sotto soglia e registra l'operazione nell'Audit Log.

== Confini del sistema ed esclusioni
Per delimitare con precisione il System Under Test (SUT) e l'ambiente di verifica, si distinguono i componenti e le interfacce inclusi nell'MVP dalle parti formalmente escluse:

- *Componenti e interfacce inclusi nel perimetro MVP (SUT):* Client web Vue.js (Applicazione Web Utente (PWA) e Applicazione Web CDF), servizi integrati della piattaforma Supabase (Auth, PostgREST, Edge Functions, Storage, Realtime) eseguiti in ambiente locale containerizzato (`Supabase CLI`) o su istanza cloud in area UE, e canale e-mail opzionale (_opt-in_) con mittente e oggetto neutri (simulato tramite Mailpit/Inbucket in locale e configurabile verso Brevo UE al rilascio).

- *Componenti formalmente esclusi dalla verifica:* Il *Modulo IA di Triage* (e il relativo sottosistema *Triage Guidato*, esclusi dall'MVP come da Minuta n. 7 e ADR-002), gli iter esterni presso le Forze dell'Ordine e le integrazioni infrastrutturali previste solo per il rilascio a regime (SSO istituzionale SAML 2.0, HSM/KMS hardware `IServizioHSM`, Object Storage WORM esterno e provisioning su VPS/SMTP di Ateneo).