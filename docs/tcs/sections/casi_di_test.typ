#import "../../templates/common.typ": table-style, palette-primary

= Casi di Test <casi_test>

La presente sezione formalizza le specifiche tecniche per la derivazione dei test di sistema e dei metodi critici di _business logic_ della piattaforma Pharos. L'obiettivo è definire in modo sistematico e tracciabile i parametri di ingresso, le categorie funzionali, i vincoli di dominio e i relativi *Test Frame* per ciascuna funzionalità critica del sistema, collegando le specifiche funzionali e non funzionali del *Requirements Analysis Document* (`RAD_Pharos` v1.2) ai contratti progettuali del *System Design Document* (`SDD_Pharos` v1.5) e del *Design Pattern Document* (`DPD_Pharos` v1.0).

L'adozione del metodo *Category-Partition* per la derivazione dei *Test Frame* consente di:

- Garantire una copertura strutturata e riproducibile delle partizioni di input valide, dei valori limite e delle condizioni d'errore.

- Eliminare a priori le combinazioni di input semanticamente inconsistenti mediante vincoli espliciti tra partizioni.

- Ridurre la ridondanza dei casi di test eseguibili (`TC-SYS-*`), assicurando che ogni condizione di errore sia isolata e verificata puntualmente senza mascheramenti.

== Processo di derivazione: dalla specifica formale alla scheda del caso di test <processo_derivazione>

Un codice `TF_<AREA>_<NN>` riportato nella scheda di un caso di test non basta a dimostrare l'applicazione del metodo: il processo di derivazione è mostrato a monte, in questa sezione, e la scheda IEEE 829 ne è l'ultimo passo. L'ordine è sempre il seguente:

+ *Scelta della tecnica.* Il _Category-Partition_ si usa solo per le funzionalità in cui più parametri di input o condizioni ambientali interagiscono (le quattro aree di @tab_ambito). Per le funzionalità con un solo input significativo si applica direttamente l'_Equivalence Class Partitioning_ (con analisi dei valori limite) senza `TF_*`: la scheda riporta come tecnica «ECP» e le partizioni sono elencate nelle specifiche di input.

+ *Parametri e ambiente → categorie → scelte.* Per ogni area si scompone la funzionalità in parametri di ingresso e in condizioni ambientali (stato della pratica, esito dei servizi collaterali, preferenze dell'utente, canale di rete); per ciascuno si individuano le categorie e, per ciascuna, le scelte disgiunte.

+ *Vincoli.* Le combinazioni impossibili o ridondanti si escludono con le annotazioni `[PROPERTY: p]`, `[IF: p]`, `[ERROR]` e `[SINGLE]` (definite sotto).

+ *Test Frame.* Un Test Frame è una *tupla astratta di scelte valide*, una per categoria, non una semplice etichetta. Esempio per l'invio di una segnalazione: `TF_INV_01` = ⟨tipologia valida, descrizione compilata, 0 eventi, nessun allegato, origine nuova, canale OK⟩. Le tabelle dei Test Frame di ciascuna area elencano le tuple nell'ordine delle colonne, con l'oracolo atteso e il caso di test che le copre.

+ *Istanziazione.* Ogni Test Frame è istanziato nella scheda del caso di test sostituendo ciascuna scelta astratta con un dato concreto (la tabella «Istanziazione dei Test Frame» di ciascuna area elenca la corrispondenza scelta → dato), con i passi operativi e con l'oracolo. Nel campo «Specifiche di input» della scheda compare, per ogni Test Frame coperto, la tupla astratta accanto ai dati concreti.

#figure(
  table(
    columns: (30%, 30%, 40%),
    ..table-style(palette-primary),
    inset: 6pt,
    align: left + horizon,
    table.header([*Funzionalità*], [*Tecnica*], [*Test Frame (`TF_*`)*]),
    [Invio segnalazione, richiesta integrazioni, chiusura pratica, notifiche di stato (più parametri e condizioni ambientali che interagiscono)], [_Category-Partition_], [Sì: 48 frame (`TF_INV`, `TF_RIC`, `TF_CHI`, `TF_NOT`)],
    [Dominio e-mail istituzionale, lunghezza passphrase CDF, dimensione allegato, soglia di anonimato CUG, rate limiting (un solo input significativo)], [_Equivalence Class Partitioning_ e valori limite], [No: le partizioni sono nella scheda],
    [Logica di business e viste (`TC-UNIT`)], [White-box, _line coverage_], [No],
    [RLS, trigger, contratti delle Edge Functions (`TC-INT-*`)], [Test di integrazione su schema e contratto], [No],
    [Accessibilità (`TC-A11Y`)], [Audit WCAG 2.1 AA con `axe-core`], [No],
  ),
  caption: [Ambito di applicazione del _Category-Partition_],
) <tab_ambito>

=== Annotazioni e vincoli

- `[ERROR]`: scelta che rappresenta una condizione di input non valida, uno stato non ammesso o un guasto di dipendenza (inclusi i guasti isolati di servizi disaccoppiati come `:NotificationService`, che non causano rollback della transizione principale); ciascuna scelta `[ERROR]` è esercitata singolarmente mantenendo valide le scelte degli altri parametri (_Single-Error partitioning_).

- `[PROPERTY: <nome>]`: proprietà associata a una scelta valida che attiva o vincola scelte di altri parametri.

- `[IF: <nome>]`: vincolo condizionale che limita l'applicabilità di una scelta ai soli frame che soddisfano la proprietà indicata, prevenendo combinazioni inconsistenti.

- `[SINGLE]`: scelta valida esercitata in un solo frame, senza combinarla con tutte le altre scelte per evitare combinazioni ridondanti (usata su `Bozza salvata riaperta` in *Invio segnalazione* e sugli stati attivi secondari `PRESA_IN_CARICO` e `IN_ATTESA_INTEGRAZIONI` in *Chiusura formale della pratica*). Le scelte `[ERROR]` seguono implicitamente questa regola.

=== Struttura della specifica di ogni area

Per ogni area la derivazione segue una struttura standardizzata articolata in quattro elementi:

+ *Riferimenti architetturali e contratto del metodo:* tracciabilità verso requisiti `RAD_Pharos` v1.1, diagramma degli stati `STD_01`, sottosistemi e firme del Class Diagram ristrutturato (`SDD_Pharos` v1.0), pattern architetturali (`DPD_Pharos` v1.0), componenti implementativi MVP (`ADR-002`), pre-condizioni e post-condizioni.

+ *Tabella di partizionamento (`Parametro / Ambiente`, `Categoria`, `Scelte`, `Vincoli`):* i parametri di ingresso e le condizioni ambientali (contrassegnate «ambiente») scomposti in partizioni disgiunte e annotati con i vincoli sopra definiti.

+ *Tabella dei Test Frame e oracolo di sistema:* enumerazione univoca delle tuple valide ed errate con codice `TF_<AREA>_<NN>` (es. `TF_INV_01`, `TF_RIC_01`, `TF_CHI_01`, `TF_NOT_01`), con l'oracolo atteso (stato persistito, vincoli crittografici/RLS, audit log, notifiche) e il caso di test `TC-SYS-<NNN>` che la copre.

+ *Istanziazione dei Test Frame:* corrispondenza tra ogni scelta astratta e il dato concreto usato nei test.

Una specifica di area è considerata completa al soddisfacimento congiunto dei seguenti criteri:

- Definizione completa di parametri, ambiente, categorie, scelte, annotazioni, Test Frame con oracolo e istanziazione.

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
    [*`allegati-prepara-upload`, `invia-segnalazione`, `notifica-invia-cieca`*],
    [*Richiesta integrazioni* \ (`FT_06`, flusso `[F3]`)],
    [`Gestione CDF` (`MO_GCDF`) \ _State_, _Observer_ (`ConcreteSubject`)],
    [`GestorePratiche.richiediIntegrazioni(idPratica: String, richiestaCifrata: Byte[]): void` \ (`Pratica.richiediIntegrazioni`)],
    [`RF_GCDF_05`, `RF_GU_07`, `RF_GU_08`, `RNF_A_02`, `RNF_L_02`, `UC_01`, `SC_U_03`],
    [`pratica-richiedi-integrazioni`, `rpc_registra_voce_audit`, `notifica-invia-cieca`],
    [*Chiusura formale pratica* \ (`FT_08`, flusso `[F3]`)],
    [`Gestione CDF` (`MO_GCDF`) \ _State_ (stato terminale `CHIUSA`), _Observer_],
    [`GestorePratiche.chiudiPratica(richiesta: RichiestaChiusuraPratica): RispostaChiusuraPraticaDTO` \ (`Pratica.chiudi`, `GestoreAuditLog.registraOperazione`)],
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