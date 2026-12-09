#import "../../templates/common.typ": table-style, palette-primary

= Anomalie riscontrate <anomalie>
Questa sezione registra le anomalie emerse durante l'integrazione dell'MVP (ramo `feat/integrazione-mvp`, confluito in `dev` con la PR \#152) e durante il controllo di coverage della pipeline CI (ramo `test/riduzione-test`, confluito in `dev` con la PR \#160) e durante l'esecuzione della batteria di sistema `ES-4`. La severità segue la scala `S1`–`S4` del `TP_Pharos` ed è proposta dal redattore: va confermata dal Team V&V. Per ogni anomalia sono riportati i passi per riprodurla, il risultato atteso e ottenuto, la causa, il _fix_ e il test di regressione richiesto dal `TP_Pharos`.

#show table: set block(breakable: false)

== Riepilogo
#table(
  columns: (11%, 41%, 14%, 34%),
  ..table-style(palette-primary),
  inset: 7pt,
  align: left + horizon,
  table.header([*ID*], [*Titolo*], [*Severità*], [*Stato*]),
  [`INC-01`], [Nessuna notifica di nuova segnalazione per il `CDF`], [`S2 – Maggiore`], [Corretta, test di regressione presenti],
  [`INC-02`], [Note del `CDF` non consultabili dall'utente su pratica chiusa], [`S2 – Maggiore`], [Corretta, test di regressione presenti],
  [`INC-03`], [Messaggio errato «sblocca il diario» con diario già sbloccato], [`S3 – Minore`], [Corretta, test di regressione presenti],
  [`INC-04`], [E-mail di notifica non recapitate in ambiente locale], [`S3 – Minore`], [Verifica del recapito eseguita in `ES-4` con esito negativo: vedi `INC-06`],
  [`INC-05`], [Line coverage del backend sotto la soglia nella pipeline CI], [`S3 – Minore`], [Corretta con nuovi test, conferma della pipeline da registrare],
  [`INC-06`], [E-mail neutra mai consegnata nello stack Docker], [`S2 – Maggiore`], [Aperta, _ticket_ da assegnare],
  [`INC-07`], [Richiesta di integrazioni ammessa da `PRESA_IN_CARICO`, in contrasto con la TCS], [`S2 – Maggiore`], [Aperta, _ticket_ da assegnare; da decidere se correggere codice o TCS],
)

== INC-01 – Nessuna notifica di nuova segnalazione per il CDF
#table(
  columns: (auto, 1fr),
  ..table-style(palette-primary),
  inset: 7pt,
  align: left + horizon,
  [*Requisiti*], [`RF_GCDF_01`, `RF_GU_07`.],
  [*Passi*], [(1) Accedere come `UTENTE` e inviare una segnalazione. (2) Accedere come `CDF` (con MFA) e osservare l'intestazione dell'area `CDF`.],
  [*Atteso*], [Il `CDF` riceve una notifica *Nuova segnalazione* e la campanella mostra il numero di notifiche non lette; un clic apre la pratica.],
  [*Ottenuto*], [L'area `CDF` mostrava un'icona statica senza notifiche e la funzione `rpc_invia_segnalazione` non creava alcuna notifica per i `CDF`.],
  [*Causa*], [Mancava la notifica ai `CDF` attivi nella funzione di invio e la campanella reale non era montata nel layout dell'area `CDF`.],
  [*Fix*], [Commit `3d715bb`: migrazione `20261212120000_notifica_nuova_segnalazione_per_cdf.sql` (una notifica per ogni `CDF` attivo, deduplicata); campanella con variante per sfondo scuro nel layout `CDF`; notifica di esempio nel seed.],
  [*Test di regressione*], [`pgTAP` `002_invio_segnalazione` (piano portato a 18 asserzioni, non eseguito in questo report); `CampanellaNotifiche.spec.ts` (notifica del `CDF` verso il dettaglio nella sua area), `LayoutAreaCdf.spec.ts` (campanella reale al posto dell'icona statica), `DashboardCdfView.spec.ts` (messaggio quando non ci sono nuove segnalazioni in stato `INVIATA`): `PASS` in `ES-3`.],
)


== INC-02 – Note del CDF non consultabili dall'utente su pratica chiusa

#table(
  columns: (auto, 1fr),
  ..table-style(palette-primary),
  inset: 7pt,
  align: left + horizon,
  [*Requisiti*], [`RF_GU_06`, `RNF_A_01`.],
  [*Passi*], [(1) Accedere come `UTENTE` con una pratica chiusa. (2) Aprire il dettaglio della segnalazione. (3) Seguire l'invito a consultare il diario delle evidenze.],
  [*Atteso*], [L'utente può leggere le note del `CDF` e la nota conclusiva sbloccando il proprio diario.],
  [*Ottenuto*], [La pagina invitava a consultare il diario, ma le note non vi si trovano (sono cifrate con la chiave del diario e mostrate solo nel dettaglio): l'utente non aveva modo di leggerle.],
  [*Causa*], [Nel dettaglio della segnalazione non esisteva l'azione di sblocco del diario, necessaria per decifrare le note.],
  [*Fix*], [Commit `af026c8`: riquadro «Sblocca il diario per leggere le note» nel dettaglio, che ricarica le note dopo lo sblocco; messaggio della cronologia riformulato.],
  [*Test di regressione*], [`dettaglioSegnalazioneView.spec.ts` (offre lo sblocco con note illeggibili; nessuno sblocco se le note sono leggibili): `PASS` in `ES-3`.],
)

== INC-03 – Messaggio errato «sblocca il diario» con diario già sbloccato

#table(
  columns: (auto, 1fr),
  ..table-style(palette-primary),
  inset: 7pt,
  align: left + horizon,
  [*Requisiti*], [`RF_GU_06`, `RNF_A_01`.],
  [*Passi*], [(1) Accedere come `UTENTE` e sbloccare il diario. (2) Aprire una pratica le cui note non hanno la copia della chiave per l'utente (pratica di esempio `PH-2026-DEMO01`).],
  [*Atteso*], [Messaggio che indica l'impossibilità di decifrare la nota, distinto dall'invito a sbloccare il diario.],
  [*Ottenuto*], [Veniva mostrato l'invito a sbloccare il diario anche a diario già sbloccato, senza via d'uscita.],
  [*Causa*], [Il gestore di consultazione non distingueva il Diario bloccato (`DIARIO_BLOCCATO`) dalla mancanza della copia utente della chiave (`DECIFRATURA_FALLITA`).],
  [*Fix*], [Commit `974c488`: controllo dello stato di sblocco prima della decifratura e codice `DECIFRATURA_FALLITA` quando manca la copia della chiave.],
  [*Test di regressione*], [`gestoreConsultazioneSegnalazioni.spec.ts` (nota non decifrabile con Diario sbloccato; isolamento del fallimento sulla singola nota) ed `esitoChiusuraUtente.spec.ts` (`DECIFRATURA_FALLITA` al posto di `DIARIO_BLOCCATO`): `PASS` in `ES-3`.],
)


== INC-04 – E-mail di notifica non recapitate in ambiente locale

#table(
  columns: (auto, 1fr),
  ..table-style(palette-primary),
  inset: 7pt,
  align: left + horizon,
  [*Requisiti*], [`RF_GU_07`, ADR-002 Sez. 4.7.],
  [*Passi*], [(1) Avviare `Supabase` locale e le Edge Functions. (2) Riavviare i contenitori. (3) Far prendere in carico una pratica dal `CDF` con le notifiche e-mail attive per l'utente.],
  [*Atteso*], [Notifica in-app e e-mail visibile nella casella di prova `Mailpit` (porta `54324`).],
  [*Ottenuto*], [Notifica in-app creata; e-mail non consegnata, con una riga registrata nella tabella `errore_notifica`.],
  [*Causa*], [`SMTP_HOST` in `supabase/functions/.env` conteneva l'indirizzo IP del contenitore `Mailpit`, che cambia a ogni riavvio, e l'ambiente delle funzioni non risolve il nome del servizio.],
  [*Fix*], [Commit `3f6cd12`: script `scripts/aggiorna-smtp-locale.sh` e ricetta `just funzioni`, che riscrivono l'IP corrente prima di avviare le funzioni.],
  [*Verifica*], [Il comportamento del sistema in caso di errore è corretto (la notifica in-app viene creata e l'errore è registrato). La verifica del recapito dopo il _fix_ è stata eseguita in `ES-4` ed è *negativa*: vedi `INC-06`.],
)


== INC-05 – Line coverage del backend sotto la soglia nella pipeline CI

#table(
  columns: (auto, 1fr),
  ..table-style(palette-primary),
  inset: 7pt,
  align: left + horizon,
  [*Requisiti*], [Criterio di uscita del `TP_Pharos`: _line coverage_ di `Deno Test` ≥ 80%.],
  [*Passi*], [(1) Ridurre i test ridondanti (branch `test/riduzione-test`). (2) Eseguire il controllo di _line coverage_ del job backend della pipeline CI (`deno coverage`).],
  [*Atteso*], [_Line coverage_ delle Edge Functions pari o superiore all'80%.],
  [*Ottenuto*], [Circa il 75% nella pipeline CI, secondo quanto riferito dall'autore della modifica. Il valore non è stato riprodotto: la misura locale di `ES-2` è dell'81,57%.],
  [*Causa*], [Il codice condiviso delle Edge Functions (`_shared/authGuard`, `_shared/cdfPostEndpoint`, `_shared/logTecnico`) era poco coperto dalla suite ridotta. La differenza tra la misura locale e quella della pipeline dipende probabilmente dalla versione di `Deno` (2.9.6 in locale, 2.1.4 in CI) o dal perimetro dei file misurati (ipotesi, da verificare).],
  [*Fix*], [Commit `6ab457d`: 11 test di infrastruttura (`shared_infra.test.ts`, integrazioni di `inviaSegnalazione`, `pratiche_cdf_lista_dettaglio` e `utente_handler`).],
  [*Test di regressione*], [`shared_infra.test.ts` (decodifica JWT, `verificaAuthCdfMfa`, log tecnico, handler `CDF`, mappatura errori RPC, notifica con _fallback_), `inviaSegnalazione.test.ts` (preflight, `405`, JSON malformato, validazioni su `idBozza` e metadato) e `pratiche_cdf_lista_dettaglio.test.ts` (dettaglio pratica con `idPratica` non valido ed errori RPC): `PASS` in `ES-3` (coverage locale 89,27%).],
  [*Verifica*], [Il valore della pipeline CI dopo la correzione *non è ancora stato registrato* in questo report.],
)


== INC-06 – E-mail neutra mai consegnata nello stack Docker

#table(
  columns: (auto, 1fr),
  ..table-style(palette-primary),
  inset: 7pt,
  align: left + horizon,
  [*Requisiti*], [`RF_GU_07`, ADR-002 Sez. 4.7; casi `TC-SYS-201`, `401`, `403`, `405`, `407`.],
  [*Passi*], [(1) Avviare lo stack con `docker compose`. (2) Attivare l'_opt-in_ e-mail per l'utente. (3) Far avanzare una pratica (presa in carico, lavorazione, richiesta di integrazioni, chiusura). (4) Osservare la casella `Mailpit`.],
  [*Atteso*], [Notifica in-app ed e-mail neutra recapitata su `Mailpit`.],
  [*Ottenuto*], [Notifica in-app creata, nessuna e-mail. Nessun errore visibile al `CDF`: le funzioni rispondono `200`.],
  [*Causa*], [Due livelli (il secondo non ancora approfondito). (1) Nel servizio `functions` di `docker-compose.yml` manca `SUPABASE_PUBLISHABLE_KEY`: `notifica-invia-cieca` risponde `500` (`MISSING_DEFAULT_PUBLISHABLE_KEY`) e le altre funzioni ripiegano sulla sola notifica in-app senza segnalare il guasto. (2) Aggiunta la variabile in locale, la funzione risponde `200` ma l'invio e-mail fallisce (`email: ERRORE`, `errore_notifica` con `SERVIZIO_NON_DISPONIBILE`) con `SMTP_HOST=mailpit` e porta `1025`; la causa è ignota perché il `catch` scarta l'errore originale (ipotesi: invio `SMTP` dalla libreria nell'ambiente delle funzioni, da verificare).],
  [*Fix*], [Non ancora eseguito. _Ticket_ da assegnare.],
  [*Test di regressione*], [`TC-SYS-201`, `401`, `403`, `405`, `407` in `e2e/sistema`; da rieseguire insieme a `402`, `404`, `406`, `408` dopo la correzione.],
)

== INC-07 – Richiesta di integrazioni ammessa da PRESA_IN_CARICO

#table(
  columns: (auto, 1fr),
  ..table-style(palette-primary),
  inset: 7pt,
  align: left + horizon,
  [*Requisiti*], [`RF_GCDF_04`, `RF_GCDF_05`, `STD_01`; caso `TC-SYS-203`.],
  [*Passi*], [(1) Portare una pratica in `PRESA_IN_CARICO` assegnata al `CDF`. (2) Chiedere `IN_ATTESA_INTEGRAZIONI` con una nota cifrata visibile all'utente.],
  [*Atteso*], [Richiesta rifiutata (`409`): la transizione è ammessa solo da `IN_LAVORAZIONE`; stato, note e notifiche invariati.],
  [*Ottenuto*], [`200`: la pratica passa a `IN_ATTESA_INTEGRAZIONI`, con nota e notifica.],
  [*Causa*], [`transizione_cdf_ammessa` (migrazione `20261211100000_rf_gcdf_04_avanzamento_iter_note.sql`) ammette anche `PRESA_IN_CARICO` verso `IN_ATTESA_INTEGRAZIONI`. Specifica e codice sono in contrasto.],
  [*Fix*], [Non ancora eseguito: da decidere se correggere la regola di transizione o il caso `TC-SYS-203` nella TCS. _Ticket_ da assegnare.],
  [*Test di regressione*], [`TC-SYS-203` in `e2e/sistema`.],
)

== Stato complessivo

Nessuna anomalia `S1` è stata rilevata. Le anomalie `S2` corrette sono `INC-01` e `INC-02`; resta aperta `INC-06` (`S2`, proposta dal redattore), che impedisce la consegna delle e-mail. `INC-07` è `S2`, come prevede il criterio `FAIL` di `TC-SYS-203` nella TCS v0.9, ed è aperta. Le anomalie `S3` sono tre: `INC-03` corretta, `INC-05` corretta in attesa della conferma della pipeline e `INC-04` il cui _fix_ è risultato insufficiente (vedi `INC-06`). Rispetto ai limiti del `TP_Pharos` (0 `S1`, 0 `S2` aperte, al più 3 `S3`) risulta quindi superato il limite sulle `S2` aperte (`INC-06` e `INC-07`), mentre quello sulle `S3` è rispettato. Le severità vanno confermate dal Team V&V.
