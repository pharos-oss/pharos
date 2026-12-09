#import "../../templates/common.typ": table-style, palette-primary

= Introduzione <introduzione>
Il presente *Test Incident Report (TIR)* registra in modo formale i risultati effettivi delle sessioni di test eseguite sulla piattaforma *Pharos* e le anomalie emerse durante lo sviluppo e l'integrazione dell'MVP. Per ciascuna sessione descrive l'ambiente di esecuzione, gli esiti delle suite di test (per i casi di sistema, rispetto agli identificativi della *Test Case Specification (TCS)*) e, per ogni anomalia, le informazioni necessarie a riprodurla, la causa individuata, il _fix_ applicato e lo stato della verifica.

Il documento riporta esclusivamente esecuzioni realmente svolte. Le suite non eseguite nel ciclo descritto (`pgTAP`, accessibilità automatica e i casi di sistema `TC-SYS-101`–`TC-SYS-112`) sono elencate esplicitamente nella sezione degli esiti e non vanno considerate superate.

== Relazione con gli altri documenti
#table(
  columns: (auto, 1fr),
  ..table-style(palette-primary),
  inset: 8pt,
  align: left + horizon,
  table.header([*Documento*], [*Relazione con il TIR*]),
  [`TP_Pharos`], [Definisce strategia, soglie di coverage, criteri `PASS`/`FAIL` e la classificazione di severità `S1`–`S4` usata per le anomalie.],
  [`TCS_Pharos`], [Fornisce i Test Frame (_Category-Partition_) e i casi di test di sistema `TC-SYS-<NNN>` a cui il TIR rimanda per la batteria di sistema. I test di unità e di integrazione non sono specificati nella TCS: sono riportati per area e per file di test.],
  [`TSR_Pharos`], [Consolida gli esiti e lo stato delle anomalie del presente report e valuta i criteri di uscita.],
  [`RAD_Pharos`, `SDD_Pharos`, `DPD_Pharos`], [Fonte dei requisiti (`RF_*`, `RNF_*`), dei sottosistemi e dei pattern verificati.],
)

== Sottosistemi verificati
Le sessioni documentate riguardano i seguenti sottosistemi dell'MVP:

- *Crittografia client* (cifratura del Diario, `Recovery Key`, cifratura E2EE verso il `CDF`, decifratura lato utente).

- *Gestione dello stato della pratica* e avanzamento dell'iter lato `CDF`.

- *PWA e archivio offline* (Diario, coda di sincronizzazione, Rubrica Servizi Territoriali).

- *Sicurezza client* (_Panic Button_, scadenza sessione, accesso con MFA, sblocco del Diario).

- *Gestori applicativi* delle feature (segnalazione, consultazione, integrazioni, rubrica, pratiche `CDF`, notifiche) e relative *viste* Vue 3/PrimeVue.

- *Edge Functions* (`invia-segnalazione`, `segnalazione-integra`, consultazione utente, presa in carico, aggiornamento stato, chiusura, notifiche, elenco e dettaglio pratiche `CDF`).
