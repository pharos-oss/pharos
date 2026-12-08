#import "../../../templates/common.typ": palette-primary, readable-text, table-style

= Class Diagram Ristrutturato <class_diagram_ristrutturato>

La presente sezione illustra il Class Diagram ristrutturato di Pharos, ottenuto evolvendo il modello statico di analisi per riflettere la decomposizione in sottosistemi e gli obiettivi progettuali di sicurezza, privacy e manutenibilità. Per preservare la leggibilità del modello, i dettagli di attributi e operazioni sono ripartiti in tre viste specializzate: Presentazione e Applicativo (@fig_cd_pres_app), Dominio e Persistenza Dati (@fig_cd_dominio), Servizi Trasversali, Modulo IA e Audit Log WORM (@fig_cd_servizi_ia_audit).

Rispetto al modello concettuale del RAD, le classi sono partizionate nei livelli *Presentazione*, *Applicativo* e *Persistenza Dati*, affiancati dal nodo isolato *Audit Log Immodificabile (WORM)*, dal componente *Modulo IA di Triage* (_stateless_ e _Zero-Retention_) e dalle interfacce verso i servizi esterni (`IServizioSSO`, `IServizioHSM`, `IServizioNotifiche`, `IServizioIAEsterno`).

Come dettagliato in @fig_cd_pres_app, l'accesso ai servizi applicativi avviene attraverso un punto di ingresso unico (`GestoreAccessiSicurezza`) dotato di autenticazione SAML 2.0, controllo RBAC e telemetria pseudonimizzata (`LoggerApplicativo`), attraverso il quale transita anche la sincronizzazione _offline-first_ (`ArchivioOfflineLocale`). La cifratura E2EE (`GestoreCifraturaClient`, `ClientDecifraturaCDF`) e la redazione preventiva del testo (`RedattoreOnDevice`) restano confinate sui client.

A livello di persistenza (@fig_cd_dominio), le utenze istituzionali (`Utente`, `Cdf`) specializzano `AccountIstituzionale` e i dati sono separati logicamente nei domini Anagrafica, Contenuti Cifrati e Metadati e Supporto (`MetadatoStatistico`, `ServizioTerritoriale`). Lo stato `BOZZA` è confinato alla sola `Segnalazione` (`StatoSegnalazione`), mentre il ciclo di vita della `Pratica` segue i sei stati definiti in `StatoPratica` (`INVIATA`, `PRESA_IN_CARICO`, `IN_LAVORAZIONE`, `IN_ATTESA_INTEGRAZIONI`, `CHIUSA`, `ARCHIVIATA`), con storicizzazione delle transizioni (`StoricoTransizione`) e blocco applicativo e database in sola lettura sugli stati terminali.

Infine, @fig_cd_servizi_ia_audit rappresenta i servizi trasversali e le integrazioni esterne: `GestoreTriage` invia il solo testo depurato al componente isolato `ModuloIATriage` (con soglia di risposta #sym.lt.eq 5 s e vincolo _Zero-Retention_ verso `IServizioIAEsterno`); `GestoreNotifiche` recapita notifiche prive di dettagli riservati in modo disaccoppiato tramite `IServizioNotifiche`; `GestoreAuditLog` registra in modo sincrono e atomico su storage WORM con _hash-chaining_ le operazioni del CDF e le esportazioni dei report CUG prodotte da `GestoreReport`. La consultazione dell'Audit Log avviene esclusivamente tramite il canale separato in sola lettura (`InterfacciaAudit`), riservato a DPO, responsabile sicurezza di Ateneo e autorità competenti, con tracciamento autonomo degli accessi.

#pagebreak()

La tabella seguente sintetizza la tracciabilità tra sottosistemi architetturali, classi principali, vincoli chiave e requisiti:

#[
  #set par(justify: false)
  #align(center)[
    #table(
      ..table-style(palette-primary),
      columns: (auto, auto, auto, auto),
      inset: 8pt,
      align: horizon,

      table.header(
        [*Sottosistema*],
        [*Classi / Interfacce principali*],
        [*Relazioni e vincoli chiave*],
        [*Riferimenti*],
      ),

      [Applicazione Web Utente (PWA)],
      [InterfacciaUtente, GestoreCifraturaClient, RedattoreOnDevice, ArchivioOfflineLocale],
      [Cifratura locale AES-256-GCM (`DEK_Diario` in RAM non estraibile, doppia copia _wrapped_ con PBKDF2-SHA256 e Recovery Key 256 bit) per Diario, allegati multipli e bozze; cifratura E2EE _client-side_ per segnalazioni; redazione _on-device_ prima del Triage; persistenza locale cifrata IndexedDB con coda FIFO `sync_queue` (backoff esponenziale, LWW); Panic Button con azzeramento RAM e storage auth.],
      [RF\_GU\_01–03, RF\_GU\_11, RNF\_U\_01–04, RNF\_A\_01, RNF\_A\_03, RNF\_P\_01],

      [Applicazione Web CDF],
      [InterfacciaCDF, ClientDecifraturaCDF, ServizioHSMKeystoreLocale],
      [Decifratura E2EE tramite `IServizioHSM` (implementata nell'MVP da `ServizioHSMKeystoreLocale` con chiave privata non estraibile in RAM) senza esporre la chiave privata; nessuna dipendenza in lettura sull'Audit Log.],
      [RF\_GCDF\_01–09, RNF\_U\_03, RNF\_A\_01, RNF\_P\_02],

      [Controllo Accessi e Sicurezza],
      [GestoreAccessiSicurezza, Sessione, LoggerApplicativo, IServizioSSO],
      [Punto di ingresso unico per tutte le richieste provenienti dalla Presentazione; autenticazione SAML 2.0 e RBAC (`RuoloSistema`); logging tecnico pseudonimizzato.],
      [RNF\_IF\_01, RNF\_A\_01, RNF\_S\_01],

      [Gestione Utente (MO\_GU)],
      [GestoreDiario, GestoreSegnalazione, GestoreRubrica],
      [Sincronizzazione cifrata di `Diario`/`EventoDiario`, validazione `Allegato`, bozze (`StatoSegnalazione`) e inoltro `Segnalazione`, integrazioni, interruzione iter e consultazione di `ServizioTerritoriale` tramite `GestoreRubrica` (rubrica di primo soccorso: lettura diretta con RLS dei soli servizi attivi, dati pubblici, copia offline che sostituisce la precedente; ricerca testuale per area e link alla mappa aperto solo su richiesta, senza geolocalizzazione); attiva `GestoreNotifiche` sugli eventi di segnalazione.],
      [RF\_GU\_01–06, RF\_GU\_08, RF\_GU\_09, RF\_GU\_11, RNF\_A\_01],

      [Gestione CDF (MO\_GCDF)],
      [GestorePratiche, GestoreAvanzamentoIter, StatoPraticaState, PraticaAuditObserver],
      [Elenco non sensibile, consultazione decifrata e presa in carico (`pratica-prendi-in-carico` con transizione atomica `INVIATA` → `PRESA_IN_CARICO`, lock concorrente e audit `SUCCESSO`/`NEGATO`), avanzamento dello stato con note cifrate E2EE (`pratica-aggiorna-stato`), gestione del ciclo di vita di `Pratica` (`StatoPratica`), `NotaCDF`, richiesta integrazioni, chiusura con `EsitoPratica` e gestione `PeriodoAssenza`; attiva `GestoreNotifiche` in modo disaccoppiato e registra in modo sincrono le operazioni su `GestoreAuditLog`.],
      [RF\_GCDF\_01–07, RNF\_A\_02, RNF\_L\_02],

      [Triage Guidato],
      [GestoreTriage],
      [Riceve il solo testo depurato dalla PWA e delega la valutazione a `ModuloIATriage`, restituendo `ValutazioneIA` senza accedere alla Persistenza Dati.],
      [RF\_GU\_10, RNF\_P\_01],

      [Modulo IA di Triage],
      [ModuloIATriage, ValutazioneIA, IServizioIAEsterno],
      [Componente isolato _stateless_ e _Zero-Retention_; invocazione del motore locale o di un fornitore esterno contrattualizzato tramite `IServizioIAEsterno` con soglia di risposta #sym.lt.eq 5 s.],
      [RF\_GU\_10, RNF\_P\_01, RNF\_IM\_02, RNF\_L\_01],

      [Reportistica CUG],
      [GestoreReport, MetadatoStatistico, ReportStatistico],
      [Aggregazione dei soli metadati non identificativi senza accesso ai contenuti cifrati; tracciamento delle esportazioni sull'Audit Log WORM tramite `GestoreAuditLog`.],
      [RF\_GCDF\_08, RF\_GCDF\_09, RNF\_L\_02],

      [Gestione Notifiche],
      [GestoreNotifiche, Notifica, PreferenzeNotifiche, IServizioNotifiche],
      [Invio disaccoppiato di notifiche generiche in-app ed e-mail prive di dettagli riservati leggendo i soli contatti da `AccountIstituzionale`; l'e-mail parte solo se l'utente ha attivato l'_opt-in_ in `PreferenzeNotifiche` (predefinito: solo in-app).],
      [RF\_GU\_07],

      [Persistenza Dati],
      [AccountIstituzionale, Utente, Cdf, PreferenzeNotifiche, Diario, EventoDiario, Allegato, Segnalazione, Pratica, StatoPratica, StoricoTransizione, NotaCDF, EsitoPratica, PeriodoAssenza, ServizioTerritoriale],
      [Separazione logica in tre domini (Anagrafica, Contenuti Cifrati, Metadati); ciclo di vita di `Pratica` su sei stati con blocco applicativo e DB in sola lettura su `CHIUSA` e `ARCHIVIATA`.],
      [RNF\_A\_01, RNF\_A\_02, RNF\_A\_03, RNF\_O\_01],

      [Audit Log Immodificabile (WORM)],
      [GestoreAuditLog, VoceAudit, InterfacciaAudit],
      [Scrittura sincrona e atomica su storage WORM con _hash-chaining_; consultazione in sola lettura su canale separato (`InterfacciaAudit`) riservata a DPO, responsabile sicurezza di Ateneo e autorità competenti.],
      [RNF\_L\_02, RNF\_A\_01],
    )
  ]
]

#figure(
  image("../../assets/CD_02_01_Presentazione_Applicativo.svg", width: auto),
  caption: [Class Diagram ristrutturato — Dettaglio dei livelli Presentazione e Applicativo.],
) <fig_cd_pres_app>

#pagebreak(weak: true)

#figure(
  image("../../assets/CD_02_02_Persistenza.png", width: 120%),
  caption: [Class Diagram ristrutturato — Dettaglio del livello Persistenza Dati e modello di dominio.],
) <fig_cd_dominio>

#figure(
  image("../../assets/CD_02_03_Servizi_IA_Audit.png", width: 120%),
  caption: [Class Diagram ristrutturato — Dettaglio di Modulo IA, Gestione Notifiche, Audit Log WORM e sistemi esterni.],
) <fig_cd_servizi_ia_audit>
