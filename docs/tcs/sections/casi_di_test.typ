#import "../../templates/common.typ": table-style, palette-primary

= Casi di Test <casi_test>

La presente sezione formalizza le specifiche tecniche dei *48 casi di test di sistema* (`TC-SYS-101`--`TC-SYS-409`) derivati con metodologia *Category-Partition* per le quattro aree funzionali critiche del flusso `[F3]` della piattaforma Pharos, collegando i requisiti del *Requirements Analysis Document* (`RAD_Pharos` v1.3) ai contratti progettuali del *System Design Document* (`SDD_Pharos` v1.5) e del *Design Pattern Document* (`DPD_Pharos` v1.0).

== Processo di derivazione: dalla specifica formale alla scheda del caso di test <processo_derivazione>

Per ciascuna delle quattro aree, la derivazione segue un processo sistematico in quattro passi:

+ *Parametri e ambiente → categorie → scelte codificate:* si scompone la funzionalità in parametri di ingresso e condizioni ambientali (stato della pratica, ruolo della sessione, esito di Audit Log e Notifiche, preferenza e-mail, canale di persistenza); a ogni scelta disgiunta è assegnato un codice mnemonico breve (es. `TIP1`, `TIP2`, `DES1`, `DES2`, ...).

+ *Vincoli:* le combinazioni impossibili o ridondanti sono filtrate mediante le annotazioni `[PROPERTY: <nome>]`, `[IF: <nome>]`, `[SINGLE]` e `[ERROR]` (_Single-Error partitioning_).

+ *Test Frame completi (`TF_<AREA>_<NN>`):* ogni Test Frame è una *tupla completa* che elenca *tutte le scelte*, esattamente una per ciascuna categoria dell'area, senza omissioni né costruzioni progressive «a piramide». Esempio per *Invio segnalazione*: `TF_INV_01` = `TIP1, DES1, EVE1, ALL1, CIF1, ORI1, CAN1`.

+ *Scheda del caso di test (`1:1`):* ogni Test Frame è istanziato nella corrispondente scheda `TC-SYS-<NNN>`, sostituendo ciascuna scelta astratta con i valori concreti, i tipi, i formati e i vincoli di intervallo definiti in @specifiche_input nella tabella `INPUT | VALORE`, specificando pre-condizione riproducibile, flusso di eventi dettagliato e *Output specifications* strutturate (`UI`, `API`, postcondizioni e criteri `PASS`/`FAIL`, cfr. @specifiche_output).

=== Annotazioni e vincoli adottati

- `[ERROR]`: scelta che rappresenta una condizione di input non valida, uno stato non ammesso o un guasto di dipendenza (inclusi i guasti isolati di `:NotificationService`, che non causano rollback della transizione principale); ciascuna scelta `[ERROR]` è esercitata singolarmente mantenendo valide tutte le restanti scelte (_Single-Error partitioning_).

- `[PROPERTY: <nome>]`: proprietà associata a una scelta valida che attiva o vincola scelte di altre categorie.

- `[IF: <nome>]`: vincolo condizionale che limita l'applicabilità di una scelta ai soli frame che soddisfano la proprietà indicata, prevenendo combinazioni inconsistenti.

- `[SINGLE]`: scelta valida esercitata in un solo frame, evitando combinazioni ridondanti (applicata a `ORI2` *Bozza salvata riaperta* in *Invio segnalazione* e agli stati attivi secondari `STP2` `PRESA_IN_CARICO` e `STP3` `IN_ATTESA_INTEGRAZIONI` in *Chiusura formale della pratica*).

== Tracciabilità tra RAD, SDD, DPD e implementazione MVP

La tabella seguente riepiloga le quattro aree sottoposte a _Category-Partition_, le firme dei metodi (`SDD_Pharos` v1.5), i pattern GoF (`DPD_Pharos` v1.0), i requisiti `RAD_Pharos` v1.3 e i componenti MVP (`ADR-002`).

#[
  #set par(justify: false)
  #set text(hyphenate: false, size: 8.5pt)
  #table(
    columns: (14%, 15%, 45%, 12%, 22%),
    ..table-style(palette-primary),
    inset: 6pt,
    align: horizon,
    table.header(
      [*Area Funzionale*],
      [*Sottosistema & Pattern*],
      [*Classe e Firma Metodo (`SDD_Pharos` v1.5)*],
      [*Requisiti `RAD` v1.3*],
      [*Componenti MVP (`ADR-002`)*],
    ),
    [*Invio segnalazione* \ (`FT_04`, 12 TC)],
    [`MO_GU` \ _Observer_],
    [`GestoreSegnalazione.inviaSegnalazione(datiCifrati: Byte[], metadati: MetadatoStatistico, allegati: List<Allegato>): Segnalazione`],
    [`RF_GU_05`, `RF_GU_04`, `RNF_A_01`, `RNF_U_02`, `UC_03`, `SC_U_01`],
    [Storage `allegati-segnalazioni`, `invia-segnalazione`, `rpc_invia_segnalazione`],
    [*Richiesta integrazioni* \ (`FT_06`, 11 TC)],
    [`MO_GCDF` \ _State_, _Observer_],
    [`GestorePratiche.richiediIntegrazioni(idPratica: String, richiestaCifrata: Byte[]): void`],
    [`RF_GCDF_05`, `RF_GU_07`, `RF_GU_08`, `RNF_A_02`, `RNF_L_02`, `UC_01`],
    [`pratica-aggiorna-stato`, `rpc_cdf_aggiorna_pratica`, `rpc_registra_voce_audit`, `notifica-invia-cieca`],
    [*Chiusura formale pratica* \ (`FT_08`, 16 TC)],
    [`MO_GCDF` \ _State_, _Observer_],
    [`GestorePratiche.chiudiPratica(richiesta: RichiestaChiusuraPratica): RispostaChiusuraPraticaDTO`],
    [`RF_GCDF_06`, `RF_GU_07`, `RNF_A_02`, `RNF_L_02`, `RNF_S_01`, `UC_CDF_02`],
    [`pratica-chiudi`, `rpc_cdf_chiudi_pratica`, `rpc_registra_voce_audit`, trigger DB],
    [*Ricezione notifiche di stato* \ (`FT_06`--`FT_08`, 9 TC)],
    [`Gestione Notifiche` \ _Observer_],
    [`GestoreNotifiche.inviaNotificaStato(idDestinatario: String, tipo: String, messaggioGenerico: String): Notifica`],
    [`RF_GU_07`, `RF_GCDF_03`--`06`, `RNF_A_01`, `SC_U_03`, `UC_01`],
    [`notifica-invia-cieca`, `errore_notifica`, Supabase Realtime, Mailpit (_opt-in_)],
  )
]

_Nota di allineamento MVP (`ADR-002`/`TPD`):_ rispetto ai nomi originariamente ipotizzati in progettazione, nell'MVP il caricamento cifrato degli allegati avviene direttamente sul bucket privato `allegati-segnalazioni` (in sostituzione di `allegati-prepara-upload`) e la richiesta di integrazioni lato `CDF` è accorpata in `pratica-aggiorna-stato` (in sostituzione di `pratica-richiedi-integrazioni`).

#pagebreak(weak: true)

#include "test_cases/cp_invio_segnalazione.typ"

#pagebreak(weak: true)

#include "test_cases/cp_richiesta_integrazioni.typ"

#pagebreak(weak: true)

#include "test_cases/cp_chiusura_pratica.typ"

#pagebreak(weak: true)

#include "test_cases/cp_notifiche_stato.typ"
