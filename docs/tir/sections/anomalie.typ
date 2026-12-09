#import "../../templates/common.typ": table-style, palette-primary

= Anomalie riscontrate <anomalie>
Questa sezione registra le anomalie emerse durante l'integrazione dell'MVP (ramo `feat/integrazione-mvp`, confluito in `dev` con la PR \#152). La severità segue la scala `S1`–`S4` del `TP_Pharos` ed è proposta dal redattore: va confermata dal Team V&V. Per ogni anomalia sono riportati i passi per riprodurla, il risultato atteso e ottenuto, la causa, il _fix_ e il test di regressione richiesto dal `TP_Pharos`.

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
  [`INC-04`], [E-mail di notifica non recapitate in ambiente locale], [`S3 – Minore`], [Causa rimossa, verifica del recapito da eseguire],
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
  [*Test di regressione*], [`pgTAP` `002_invio_segnalazione` (piano portato a 18 asserzioni, non eseguito in questo report); `TC-UNIT-608.03`, `TC-UNIT-604.05`, `TC-UNIT-604.02` (`PASS` in `ES-2`).],
)

#pagebreak()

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
  [*Test di regressione*], [`TC-UNIT-603.03` (offre lo sblocco con note illeggibili), `TC-UNIT-603.04` (nessuno sblocco se le note sono leggibili): `PASS` in `ES-2`.],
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
  [*Test di regressione*], [`TC-UNIT-504.07`, `TC-UNIT-504.08`, `TC-UNIT-205.03`: `PASS` in `ES-2`.],
)

#pagebreak()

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
  [*Verifica*], [Il comportamento del sistema in caso di errore è corretto (la notifica in-app viene creata e l'errore è registrato). Il recapito dell'e-mail dopo il _fix_ *non è stato ancora verificato*.],
)

== Stato complessivo

Nessuna anomalia `S1` è stata rilevata. Le anomalie `S2` (`INC-01`, `INC-02`) sono corrette e coperte da test di regressione automatizzati. Le anomalie `S3` sono una corretta e coperta (`INC-03`) e una con causa rimossa e verifica del recapito ancora da eseguire (`INC-04`). Rientrano nei limiti del `TP_Pharos` (0 `S1`, 0 `S2` aperte, al più 3 `S3`).
