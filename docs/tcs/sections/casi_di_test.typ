#import "../../templates/common.typ": table-style, palette-primary

= Casi di Test <casi_test>

La presente sezione formalizza le specifiche tecniche per la derivazione dei test di sistema e dei metodi critici di _business logic_ della piattaforma Pharos. L'obiettivo è definire in modo sistematico e tracciabile i parametri di ingresso, le categorie funzionali, i vincoli di dominio e i relativi *Test Frame* per ciascuna funzionalità critica del sistema, collegando le specifiche funzionali e non funzionali del *Requirements Analysis Document* (`RAD_Pharos` v1.1) ai contratti progettuali del *System Design Document* (`SDD_Pharos` v1.1) e del *Design Pattern Document* (`DPD_Pharos` v1.0).

L'adozione del metodo *Category-Partition* per la derivazione dei *Test Frame* consente di:

- Garantire una copertura strutturata e riproducibile delle partizioni di input valide, dei valori limite e delle condizioni d'errore.

- Eliminare a priori le combinazioni di input semanticamente inconsistenti mediante vincoli espliciti tra partizioni.

- Ridurre la ridondanza dei casi di test eseguibili (`TC-SYS-*`), assicurando che ogni condizione di errore sia isolata e verificata puntualmente senza mascheramenti.

== Convenzioni di formalizzazione e criteri di completamento

Il metodo *Category-Partition* si applica esclusivamente ai test di sistema; i test di unità sono definiti con criteri di _code coverage_ e restano fuori dal perimetro di questa sezione.

Per ogni area funzionale sottoposta a specifica, la derivazione dei *Test Frame* segue una struttura standardizzata articolata in tre elementi:

1. *Riferimenti architetturali e contratto del metodo:* tracciabilità verso requisiti `RAD_Pharos` v1.1, diagramma degli stati `STD_01`, sottosistemi e firme del Class Diagram ristrutturato (`SDD_Pharos` v1.0), pattern architetturali (`DPD_Pharos` v1.0), componenti implementativi MVP (`ADR-002`), pre-condizioni e post-condizioni.

2. *Tabella di partizionamento (`Parametri`, `Categorie`, `Scelte`, `Vincoli`):* scomposizione degli input e dello stato di contesto in partizioni disgiunte annotate mediante:

   - `[ERROR]`: scelta che rappresenta una condizione di input non valida, uno stato non ammesso o un guasto di dipendenza (inclusi i guasti isolati di servizi disaccoppiati come `:NotificationService`, che non causano rollback della transizione principale); ciascuna scelta `[ERROR]` è esercitata singolarmente mantenendo validi i restanti parametri (_Single-Error partitioning_).

   - `[PROPERTY: <nome>]`: proprietà booleana associata a una scelta valida che attiva o vincola scelte di altri parametri.

   - `[IF: <nome>]`: vincolo condizionale che limita l'applicabilità di una scelta ai soli frame che soddisfano la proprietà indicata, prevenendo combinazioni inconsistenti.

3. *Tabella dei Test Frame e oracolo di sistema:* enumerazione univoca dei frame validi ed errati identificati con codice `TF_<AREA>_<NN>` (es. `TF_INV_01`, `TF_RIC_01`, `TF_CHI_01`, `TF_NOT_01`), corredata dall'oracolo atteso (stato persistito, vincoli crittografici/RLS, audit log, notifiche) e dalla mappatura diretta verso i casi di test eseguibili `TC-SYS-<NNN>`.

Una specifica di area è considerata completa al soddisfacimento congiunto dei seguenti criteri:

- Definizione completa di parametri, categorie, scelte, annotazioni (`[ERROR]`, `[PROPERTY]`, `[IF]`) e *Test Frame* con relativo oracolo.

- Assenza totale di combinazioni inconsistenti, di proprietà non referenziate e univocità dei codici identificativi `TF_*` e `TC-SYS-*`.

- Piena coerenza tra i parametri/vincoli modellati nei test, il diagramma `STD_01`, i requisiti di `RAD_Pharos` v1.1 e le firme dei metodi progettate in `SDD_Pharos` v1.0 e `DPD_Pharos` v1.0.

#pagebreak(weak: true)

== Tracciabilità tra RAD, SDD, DPD e implementazione MVP

La tabella seguente riepiloga le classi, le firme dei metodi di _business logic_ (`SDD_Pharos` v1.0), i pattern GoF (`DPD_Pharos` v1.0) e la corrispondente realizzazione nello stack MVP (`ADR-002`) per le aree critiche oggetto di specifica.

#[
  #set par(justify: false)
  #set text(hyphenate: false, size: 8.5pt)
  #table(
    columns: (13%, 16%, 44%, 12%, 22%),
    ..table-style(palette-primary),
    inset: 6pt,
    align: horizon,
    table.header(
      [*Area Funzionale*],
      [*Sottosistema SDD & Pattern DPD*],
      [*Classe e Firma Metodo (`SDD_Pharos` v1.0)*],
      [*Requisiti `RAD_Pharos` v1.1*],
      [*Componenti MVP (`ADR-002`)*],
    ),
    [*Invio segnalazione* \ (`FT_04`, flusso `[F3]`)],
    [`Gestione Utente` (`MO_GU`) \ _Observer_ (`ConcreteSubject`)],
    [`GestoreSegnalazione.inviaSegnalazione(datiCifrati: Byte[], metadati: MetadatoStatistico, allegati: List<Allegato>): Segnalazione` \ (`GestoreCifraturaClient.cifraE2EE`)],
    [`RF_GU_05`, `RF_GU_04`, `RNF_A_01`, `RNF_U_02`, `UC_03`, `SC_U_01`, `SC_U_06`],
    [`allegati-prepara-upload`, `segnalazione-invia`, `notifica-invia-cieca`],
    [*Richiesta integrazioni* \ (`FT_06`, flusso `[F3]`)],
    [`Gestione CDF` (`MO_GCDF`) \ _State_, _Observer_ (`ConcreteSubject`)],
    [`GestorePratiche.richiediIntegrazioni(idPratica: String, richiestaCifrata: Byte[]): void` \ (`Pratica.richiediIntegrazioni`)],
    [`RF_GCDF_05`, `RF_GU_07`, `RF_GU_08`, `RNF_A_02`, `RNF_L_02`, `UC_01`, `SC_U_03`],
    [`pratica-richiedi-integrazioni`, `rpc_registra_voce_audit`, `notifica-invia-cieca`],
    [*Chiusura formale pratica* \ (`FT_08`, flusso `[F3]`)],
    [`Gestione CDF` (`MO_GCDF`) \ _State_ (stato terminale `CHIUSA`), _Observer_],
    [`GestorePratiche.chiudiPratica(idPratica: String, esito: String, notaCifrata: Byte[]): void` \ (`Pratica.chiudi`, `GestoreAuditLog.registraOperazione`)],
    [`RF_GCDF_06`, `RF_GU_07`, `RNF_A_02`, `RNF_L_02`, `RNF_S_01`, `UC_CDF_02`, `SC_CDF_03`],
    [`pratica-chiudi`, `rpc_registra_voce_audit`, trigger read-only DB],
    [*Ricezione notifiche di stato* \ (`FT_06`--`FT_08`, flusso `[F3]`)],
    [`Gestione Notifiche` \ _Observer_ (`ConcreteObserver 1`)],
    [`GestoreNotifiche.inviaNotificaStato(idDestinatario: String, tipo: String, messaggioGenerico: String): Notifica` \ (`IServizioNotifiche.inviaEmail`, `inviaPushInApp`); invocato sulle 4 transizioni `notificaUtente()` di `STD_01`],
    [`RF_GU_07`, `RF_GCDF_03`--`06`, `RNF_A_01`, `SC_U_03`, `UC_01`, `UC_CDF_01`, `UC_CDF_02`],
    [`notifica-invia-cieca`, Supabase Realtime, Mailpit/SMTP (_opt-in_)],
  )
]

#include "test_cases/cp_invio_segnalazione.typ"

#pagebreak(weak: true)

#include "test_cases/cp_richiesta_integrazioni.typ"

#pagebreak(weak: true)

#include "test_cases/cp_chiusura_pratica.typ"

#pagebreak(weak: true)

#include "test_cases/cp_notifiche_stato.typ"