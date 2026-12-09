#import "../../templates/common.typ": table-style, palette-primary

= Identificativi dei casi di test (Catalogo e Tracciabilità) <identificativi_casi_di_test>

La presente sezione riepiloga in modo univoco tutti i *48 identificativi dei casi di test di sistema* (`TC-SYS-<NNN>`) derivati con metodologia *Category-Partition* in @casi_test, verificandone la mappatura `1:1` con i 48 *Test Frame* completi (`TF_*`), l'assenza di collisioni e la tracciabilità verso `RAD_Pharos` v1.3, `SDD_Pharos` v1.5, `DPD_Pharos` v1.0 e `ADR-002`.

== Allocazione delle fasce numeriche

#set table.cell(breakable: false)
#table(
  columns: (auto, auto, 1fr, auto, auto),
  ..table-style(palette-primary),
  inset: 7pt,
  align: left + horizon,
  table.header(
    [*Prefisso*],
    [*Fascia*],
    [*Area Funzionale (_Category-Partition_)*],
    [*Test Frame*],
    [*N. TC*],
  ),
  [`TC-SYS`], [`101–112`], [Invio segnalazione (`FT_04`, @area_invio)], [`TF_INV_01`--`TF_INV_12`], [12],
  [`TC-SYS`], [`201–211`], [Richiesta integrazioni (`FT_06`, @area_richiesta)], [`TF_RIC_01`--`TF_RIC_11`], [11],
  [`TC-SYS`], [`301–316`], [Chiusura formale della pratica (`FT_08`, @area_chiusura)], [`TF_CHI_01`--`TF_CHI_16`], [16],
  [`TC-SYS`], [`401–409`], [Ricezione notifiche di stato (`FT_06`--`FT_08`, @area_notifiche)], [`TF_NOT_01`--`TF_NOT_09`], [9],
  [*Totale*], [*4 aree*], [*Copertura integrale 1:1 dei Test Frame di sistema*], [*48 / 48 (100%)*], [*48*],
)

== Catalogo completo e mappatura 1:1 (`TC-SYS` ↔ `TF`)

=== Area 1: Invio segnalazione (`TC-SYS-101`--`TC-SYS-112`)
#[
  #set text(size: 8.3pt)
  #set table.cell(breakable: false)
  #table(
    columns: (13%, 12%, 34%, 29%, 12%),
    ..table-style(palette-primary),
    inset: 5.5pt,
    align: left + horizon,
    table.header(
      [*ID Test Case*],
      [*Codice TF*],
      [*Test Frame completo (7 scelte)*],
      [*Scenario verificato*],
      [*Riferimenti*],
    ),
    [`TC-SYS-101`], [`TF_INV_01`], [`TIP1, DES1, EVE1, ALL1, CIF1, ORI1, CAN1`], [Invio nuovo, 0 eventi, no allegati], [`RF_GU_05`, `RNF_A_01`],
    [`TC-SYS-102`], [`TF_INV_02`], [`TIP1, DES1, EVE2, ALL1, CIF1, ORI1, CAN1`], [Invio nuovo, 1 evento, no allegati], [`RF_GU_05`, `RNF_A_01`],
    [`TC-SYS-103`], [`TF_INV_03`], [`TIP1, DES1, EVE2, ALL2, CIF1, ORI1, CAN1`], [Invio nuovo, 1 evento + allegati validi], [`RF_GU_05`, `RNF_A_01`],
    [`TC-SYS-104`], [`TF_INV_04`], [`TIP1, DES1, EVE3, ALL1, CIF1, ORI1, CAN1`], [Invio nuovo, >1 eventi, no allegati], [`RF_GU_05`, `RNF_A_01`],
    [`TC-SYS-105`], [`TF_INV_05`], [`TIP1, DES1, EVE3, ALL2, CIF1, ORI1, CAN1`], [Invio nuovo, >1 eventi + allegati validi], [`RF_GU_05`, `RNF_A_01`],
    [`TC-SYS-106`], [`TF_INV_06`], [`TIP1, DES1, EVE2, ALL2, CIF1, ORI2, CAN1`], [Invio da bozza riaperta (`[SINGLE]`)], [`RF_GU_04`, `STD_01`],
    [`TC-SYS-107`], [`TF_INV_07`], [`TIP2, DES1, EVE1, ALL1, CIF1, ORI1, CAN1`], [Errore: tipologia non selezionata], [`RF_GU_05`, `RNF_U_02`],
    [`TC-SYS-108`], [`TF_INV_08`], [`TIP1, DES2, EVE1, ALL1, CIF1, ORI1, CAN1`], [Errore: descrizione vuota], [`RF_GU_05`, `RNF_U_02`],
    [`TC-SYS-109`], [`TF_INV_09`], [`TIP1, DES1, EVE4, ALL1, CIF1, ORI1, CAN1`], [Errore: evento già associato], [`RF_GU_03`, `RF_GU_05`],
    [`TC-SYS-110`], [`TF_INV_10`], [`TIP1, DES1, EVE1, ALL1, CIF1, ORI1, CAN2`], [Errore: trasporto/server 5xx], [`RF_GU_04`, `RNF_A_03`],
    [`TC-SYS-111`], [`TF_INV_11`], [`TIP1, DES1, EVE1, ALL1, CIF2, ORI1, CAN1`], [Errore: payload in chiaro], [`RNF_A_01`, `RNF_S_01`],
    [`TC-SYS-112`], [`TF_INV_12`], [`TIP1, DES1, EVE2, ALL3, CIF1, ORI1, CAN1`], [Errore: allegato non conforme], [`RNF_U_02`, `RF_GU_05`],
  )
]

=== Area 2: Richiesta integrazioni (`TC-SYS-201`--`TC-SYS-211`)
#[
  #set text(size: 8.3pt)
  #set table.cell(breakable: false)
  #table(
    columns: (13%, 12%, 28%, 35%, 12%),
    ..table-style(palette-primary),
    inset: 5.5pt,
    align: left + horizon,
    table.header(
      [*ID Test Case*],
      [*Codice TF*],
      [*Test Frame completo (5 scelte)*],
      [*Scenario verificato*],
      [*Riferimenti*],
    ),
    [`TC-SYS-201`], [`TF_RIC_01`], [`STP1, RIC1, RUO1, AUD1, NOT1`], [Richiesta valida da `IN_LAVORAZIONE`], [`RF_GCDF_05`, `STD_01`],
    [`TC-SYS-202`], [`TF_RIC_02`], [`STP1, RIC1, RUO1, AUD1, NOT2`], [Guasto isolato servizio notifiche], [`RF_GCDF_05`, DPD],
    [`TC-SYS-203`], [`TF_RIC_03`], [`STP2, RIC1, RUO1, AUD1, NOT1`], [Errore: stato `PRESA_IN_CARICO`], [`STD_01`, DPD],
    [`TC-SYS-204`], [`TF_RIC_04`], [`STP3, RIC1, RUO1, AUD1, NOT1`], [Errore: stato `INVIATA`], [`STD_01`, DPD],
    [`TC-SYS-205`], [`TF_RIC_05`], [`STP4, RIC1, RUO1, AUD1, NOT1`], [Errore: già `IN_ATTESA_INTEGRAZIONI`], [`STD_01`, DPD],
    [`TC-SYS-206`], [`TF_RIC_06`], [`STP5, RIC1, RUO1, AUD1, NOT1`], [Errore: stato terminale `CHIUSA`], [`RNF_A_02`, DPD],
    [`TC-SYS-207`], [`TF_RIC_07`], [`STP6, RIC1, RUO1, AUD1, NOT1`], [Errore: stato terminale `ARCHIVIATA`], [`RNF_A_02`, DPD],
    [`TC-SYS-208`], [`TF_RIC_08`], [`STP1, RIC2, RUO1, AUD1, NOT1`], [Errore: testo richiesta vuoto], [`RF_GCDF_05`, `STD_01`],
    [`TC-SYS-209`], [`TF_RIC_09`], [`STP1, RIC1, RUO2, AUD1, NOT1`], [Errore RBAC/RLS: ruolo `UTENTE`], [`RNF_S_01`, ADR-002],
    [`TC-SYS-210`], [`TF_RIC_10`], [`STP1, RIC1, RUO1, AUD2, NOT1`], [Errore Audit Log: rollback ACID], [`RNF_L_02`, DPD],
    [`TC-SYS-211`], [`TF_RIC_11`], [`STP1, RIC3, RUO1, AUD1, NOT1`], [Errore: richiesta in chiaro], [`RNF_A_01`, `RF_GCDF_05`],
  )
]

=== Area 3: Chiusura formale della pratica (`TC-SYS-301`--`TC-SYS-316`)
#[
  #set text(size: 8.3pt)
  #set table.cell(breakable: false)
  #table(
    columns: (13%, 12%, 31%, 32%, 12%),
    ..table-style(palette-primary),
    inset: 5.5pt,
    align: left + horizon,
    table.header(
      [*ID Test Case*],
      [*Codice TF*],
      [*Test Frame completo (6 scelte)*],
      [*Scenario verificato*],
      [*Riferimenti*],
    ),
    [`TC-SYS-301`], [`TF_CHI_01`], [`STP1, ESI1, NTA1, RUO1, AUD1, NOT1`], [Chiusura `IN_LAVORAZIONE`, informale + nota], [`RF_GCDF_06`, `RNF_A_02`],
    [`TC-SYS-302`], [`TF_CHI_02`], [`STP1, ESI2, NTA1, RUO1, AUD1, NOT1`], [Chiusura `IN_LAVORAZIONE`, formale + nota], [`RF_GCDF_06`, `RNF_A_02`],
    [`TC-SYS-303`], [`TF_CHI_03`], [`STP1, ESI3, NTA1, RUO1, AUD1, NOT1`], [Chiusura `IN_LAVORAZIONE`, non procedibile + nota], [`RF_GCDF_06`, `SC_CDF_03`],
    [`TC-SYS-304`], [`TF_CHI_04`], [`STP1, ESI1, NTA2, RUO1, AUD1, NOT1`], [Chiusura `IN_LAVORAZIONE`, informale senza nota], [`RF_GCDF_06`, `RNF_A_02`],
    [`TC-SYS-305`], [`TF_CHI_05`], [`STP1, ESI2, NTA2, RUO1, AUD1, NOT1`], [Chiusura `IN_LAVORAZIONE`, formale senza nota], [`RF_GCDF_06`, `RNF_A_02`],
    [`TC-SYS-306`], [`TF_CHI_06`], [`STP2, ESI1, NTA2, RUO1, AUD1, NOT1`], [Chiusura valida da `PRESA_IN_CARICO` (`[SINGLE]`)], [`RF_GCDF_06`, `STD_01`],
    [`TC-SYS-307`], [`TF_CHI_07`], [`STP3, ESI2, NTA1, RUO1, AUD1, NOT1`], [Chiusura valida da `IN_ATTESA_INTEGRAZIONI` (`[SINGLE]`)], [`RF_GCDF_06`, `STD_01`],
    [`TC-SYS-308`], [`TF_CHI_08`], [`STP4, ESI1, NTA1, RUO1, AUD1, NOT1`], [Errore: chiusura da `INVIATA`], [`STD_01`, DPD],
    [`TC-SYS-309`], [`TF_CHI_09`], [`STP5, ESI1, NTA1, RUO1, AUD1, NOT1`], [Errore: pratica già `CHIUSA`], [`RNF_A_02`, DPD],
    [`TC-SYS-310`], [`TF_CHI_10`], [`STP6, ESI1, NTA1, RUO1, AUD1, NOT1`], [Errore: pratica `ARCHIVIATA`], [`RNF_A_02`, DPD],
    [`TC-SYS-311`], [`TF_CHI_11`], [`STP1, ESI4, NTA1, RUO1, AUD1, NOT1`], [Errore: esito non selezionato], [`RF_GCDF_06`, `STD_01`],
    [`TC-SYS-312`], [`TF_CHI_12`], [`STP1, ESI3, NTA3, RUO1, AUD1, NOT1`], [Errore: nota assente con `NON_PROCEDIBILE`], [`RF_GCDF_06`, `SC_CDF_03`],
    [`TC-SYS-313`], [`TF_CHI_13`], [`STP1, ESI1, NTA1, RUO2, AUD1, NOT1`], [Errore RBAC/RLS: ruolo `UTENTE`], [`RNF_S_01`, ADR-002],
    [`TC-SYS-314`], [`TF_CHI_14`], [`STP1, ESI1, NTA4, RUO1, AUD1, NOT1`], [Errore: nota in chiaro o IV errato], [`RNF_A_01`, `RF_GCDF_06`],
    [`TC-SYS-315`], [`TF_CHI_15`], [`STP1, ESI1, NTA1, RUO1, AUD2, NOT1`], [Errore Audit Log: rollback ACID], [`RNF_L_02`, DPD],
    [`TC-SYS-316`], [`TF_CHI_16`], [`STP1, ESI1, NTA1, RUO1, AUD1, NOT2`], [Guasto isolato servizio notifiche], [`RF_GCDF_06`, DPD],
  )
]

=== Area 4: Ricezione notifiche di stato (`TC-SYS-401`--`TC-SYS-409`)
#[
  #set text(size: 8.3pt)
  #set table.cell(breakable: false)
  #table(
    columns: (13%, 12%, 22%, 41%, 12%),
    ..table-style(palette-primary),
    inset: 5.5pt,
    align: left + horizon,
    table.header(
      [*ID Test Case*],
      [*Codice TF*],
      [*Test Frame completo (3 scelte)*],
      [*Scenario verificato*],
      [*Riferimenti*],
    ),
    [`TC-SYS-401`], [`TF_NOT_01`], [`NST1, EML1, SRV1`], [`PRESA_IN_CARICO`: in-app + e-mail neutra], [`RF_GU_07`, `RNF_A_01`],
    [`TC-SYS-402`], [`TF_NOT_02`], [`NST1, EML2, SRV1`], [`PRESA_IN_CARICO`: sola notifica in-app], [`RF_GU_07`, ADR-002],
    [`TC-SYS-403`], [`TF_NOT_03`], [`NST2, EML1, SRV1`], [`IN_LAVORAZIONE`: in-app + e-mail neutra], [`RF_GU_07`, `RNF_A_01`],
    [`TC-SYS-404`], [`TF_NOT_04`], [`NST2, EML2, SRV1`], [`IN_LAVORAZIONE`: sola notifica in-app], [`RF_GU_07`, ADR-002],
    [`TC-SYS-405`], [`TF_NOT_05`], [`NST3, EML1, SRV1`], [`IN_ATTESA_INTEGRAZIONI`: in-app + e-mail neutra], [`RF_GU_07`, `RNF_A_01`],
    [`TC-SYS-406`], [`TF_NOT_06`], [`NST3, EML2, SRV1`], [`IN_ATTESA_INTEGRAZIONI`: sola notifica in-app], [`RF_GU_07`, ADR-002],
    [`TC-SYS-407`], [`TF_NOT_07`], [`NST4, EML1, SRV1`], [`CHIUSA`: in-app + e-mail conclusiva neutra], [`RF_GU_07`, `RNF_A_01`],
    [`TC-SYS-408`], [`TF_NOT_08`], [`NST4, EML2, SRV1`], [`CHIUSA`: sola notifica in-app conclusiva], [`RF_GU_07`, ADR-002],
    [`TC-SYS-409`], [`TF_NOT_09`], [`NST2, EML1, SRV2`], [Guasto isolato servizio notifiche (`[ERROR]`)], [`RF_GU_07`, DPD],
  )
]
