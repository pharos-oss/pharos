#import "../../templates/common.typ": table-style, palette-primary

= Requisiti procedurali speciali <requisiti_procedurali>

La presente sezione documenta le procedure e i vincoli particolari da rispettare per preparare, eseguire e ripristinare l'ambiente dei *48 casi di test di sistema* (`TC-SYS-101`--`TC-SYS-409`): sequenza di preparazione e di ripristino finale, vincoli temporali e di concorrenza, interventi manuali, rischi operativi e precauzioni. Completa le _Esigenze ambientali_ (@esigenze_ambientali) ed è coerente con le condizioni di sospensione (`CS_01`--`CS_04`) e di ripresa (`RR_01`--`RR_03`) del `TP_Pharos`, richiamate nella @coerenza_tp.

== Preparazione prima di ogni sessione <preparazione_sessione>

I passi vanno eseguiti nell'ordine indicato. Se un passo non riesce, la sessione non parte e i casi dipendenti restano `BLOCKED` (@coerenza_tp): un errore di preparazione non è un esito `FAIL` del caso.

+ *Porte libere.* Verificare che `54321`, `54322` e `54324` non siano occupate da un altro stack locale; in caso contrario fermarlo prima di procedere.
+ *Avvio del backend.* Eseguire `supabase start`, che applica le migrazioni e carica i dati di seed.
+ *Funzioni e SMTP.* Eseguire `just funzioni`, che scrive in `supabase/functions/.env` l'indirizzo IP corrente di Mailpit e avvia le Edge Functions; il terminale resta aperto per tutta la sessione.
+ *Verifica preliminare di operatività.* Controllare che l'API risponda, che Mailpit sia raggiungibile sulla porta `54324`, che l'accesso con gli utenti di prova riesca e che nessun servizio segnali errori di avvio. Solo a verifica superata la sessione può iniziare.
+ *Chiavi e variabili.* Impostare come variabili d'ambiente l'indirizzo dell'API e le chiavi dell'istanza locale (`supabase status`).
+ *Orologio.* Controllare che l'orologio del computer sia sincronizzato con un server orario (vedi @vincoli_temporali).
+ *Stato iniziale.* Svuotare la casella Mailpit; il fattore TOTP del `CDF` di prova è registrato dai test all'inizio dell'esecuzione, eliminando quelli precedenti.
+ *Frontend* (solo area invio segnalazione). Avviare `npm run dev` e, per i casi offline, usare Playwright con la simulazione di assenza di rete.

== Ripristino finale dopo la sessione <ripristino_finale>

+ *Guasti simulati.* Rimuovere ogni alterazione di prova applicata per i casi `TC-SYS-202`, `210`, `315`, `316` e `409` (SMTP raggiungibile di nuovo, schema originale), prima di ogni altra operazione.
+ *Dati.* Eseguire `supabase db reset`: è l'unico modo di riportare il database allo stato iniziale (@rischi_operativi, dati immutabili). Il comando cancella tutti i dati locali, anche quelli non di test.
+ *Casella e-mail.* Svuotare Mailpit.
+ *Preferenze di prova.* Se non si esegue il ripristino completo, riportare l'_opt-in_ e-mail degli utenti di prova al valore del seed (attivo per il primo `UTENTE`, disattivo per il secondo).
+ *Configurazione locale.* Annullare le modifiche locali non destinate al repository (porta dell'API, `SMTP_HOST`, variabili con le chiavi) e rimuovere i report e le tracce prodotti da Playwright.
+ *Esito della sessione.* Salvare i risultati e le evidenze dei casi (log, tracce, interrogazioni SQL) prima del ripristino dei dati, perché dopo il ripristino non sono più riproducibili.

== Vincoli temporali, di concorrenza e di ordine <vincoli_temporali>

#[
  #set par(justify: false)
  #set text(hyphenate: false)
  #set table.cell(breakable: false)
  #table(
    columns: (24%, 46%, 30%),
    ..table-style(palette-primary),
    inset: 7pt,
    align: left + horizon,
    table.header([*Vincolo*], [*Descrizione*], [*Casi interessati*]),
    [Esecuzione sequenziale], [I casi non vanno eseguiti in parallelo: condividono la casella Mailpit, le preferenze di notifica e il fattore TOTP del `CDF`. Ogni caso usa comunque una pratica propria e non dipende dall'esito degli altri.], [Aree `2xx`, `3xx` e `4xx`.],
    [Orologio sincronizzato], [Il codice TOTP cambia ogni 30 secondi. Con un orologio fuori scala rispetto al server il secondo fattore viene rifiutato e il `CDF` non ottiene una sessione valida.], [Tutti i casi con il `CDF` (aree `2xx`, `3xx`, `4xx`).],
    [Durata della sessione], [Il token di accesso ha durata predefinita di un'ora. Per sessioni più lunghe il test deve ripetere l'accesso.], [Sessioni lunghe.],
    [Attesa dell'e-mail], [L'e-mail non è istantanea: dove è attesa va atteso il recapito fino a un tempo massimo di alcuni secondi. Per dimostrare che *non* è stata inviata serve un'attesa fissa di alcuni secondi prima di concludere, altrimenti il controllo potrebbe passare per semplice anticipo.], [`TC-SYS-401`--`408` e casi con verifica «nessuna notifica».],
    [Guasto del recapito esterno], [Con SMTP irraggiungibile l'invio può impiegare fino a 10 secondi prima di fallire, mentre la funzione chiamante attende al più 5 secondi la funzione di notifica e poi ripiega sulla sola notifica in-app. Il limite di tempo del caso deve superare questi tempi.], [`TC-SYS-202`, `316`, `409`.],
    [Ordine rispetto alle altre suite], [Per il `TP_Pharos` (`CS_03`) i test di sistema partono solo con analisi statica e suite di unità e integrazione verdi.], [Tutti.],
  )
]

== Interventi manuali e operatori esterni

Nessun operatore esterno è necessario: autenticazione federata, modulo hardware di custodia delle chiavi, archivio esterno e SMTP di Ateneo sono esclusi dall'MVP e sostituiti dalle simulazioni descritte nelle _Esigenze ambientali_. Restano interventi manuali (anche quando il caso è automatizzato) per:

- *Guasti simulati:* fermare e riavviare il servizio SMTP o alterare in modo temporaneo lo schema (`TC-SYS-202`, `210`, `315`, `316`, `409`), con ripristino secondo la @ripristino_finale.
- *Notifica in tempo reale:* l'osservazione della campanella aggiornata via Realtime (`TC-SYS-401`--`408`) richiede il browser aperto sull'area dell'utente.
- *Primo avvio:* installazione dei browser di Playwright e verifica delle porte.

== Rischi operativi e precauzioni <rischi_operativi>

#[
  #set par(justify: false)
  #set text(hyphenate: false)
  #set table.cell(breakable: false)
  #table(
    columns: (30%, 40%, 30%),
    ..table-style(palette-primary),
    inset: 7pt,
    align: left + horizon,
    table.header([*Rischio*], [*Precauzione*], [*Ripristino*]),
    [Dati non cancellabili: le pratiche `CHIUSA` e `ARCHIVIATA`, `EsitoPratica`, `VoceAudit` e `StoricoTransizione` sono protetti da trigger di sola lettura o _append-only_ (`RNF_A_02`, `RNF_L_02`).], [Non tentare di cancellare o correggere a mano i dati creati dai casi: le operazioni sono rifiutate. Usare solo un database locale dedicato.], [`supabase db reset`.],
    [Perdita di dati locali: il ripristino completo cancella tutto il database locale.], [Prima del ripristino, esportare ciò che serve; non usare il database di sviluppo con dati da conservare.], [Nuovo caricamento del seed.],
    [Guasto simulato lasciato attivo: falsa gli esiti dei casi successivi.], [Annotare ogni alterazione applicata e rimuoverla subito dopo il caso.], [@ripristino_finale, passo 1.],
    [Chiave _service role_ esposta: concede accesso totale al database locale.], [Tenerla in variabili d'ambiente, mai nei file del repository e mai in un ambiente condiviso o pubblico.], [Rigenerare le chiavi dell'istanza.],
    [Dati reali nei test.], [Usare solo i dati sintetici del seed e quelli creati dai casi; nessun dato personale reale.], [`supabase db reset`.],
    [Preferenze di notifica modificate dai casi: falsano la verifica «opt-in» dei casi successivi.], [Impostare l'_opt-in_ all'inizio di ogni caso di notifica.], [Valori del seed.],
    [Porte occupate o altro stack attivo: l'avvio fallisce o i test colpiscono l'istanza sbagliata.], [Fermare gli altri stack (`docker stop` conserva i loro dati) e controllare l'indirizzo dell'API prima di eseguire.], [Riavvio dello stack fermato.],
    [Modifiche locali alla configurazione inserite per errore nei commit.], [Aggiungere ai commit solo i file della modifica, uno per uno, e controllare lo stato prima.], [Annullare la modifica locale.],
  )
]

== Coerenza con sospensione e ripresa del Test Plan <coerenza_tp>

#[
  #set par(justify: false)
  #set text(hyphenate: false)
  #set table.cell(breakable: false)
  #table(
    columns: (20%, 44%, 36%),
    ..table-style(palette-primary),
    inset: 7pt,
    align: left + horizon,
    table.header([*Regola del `TP_Pharos`*], [*Applicazione in questa sezione*], [*Esito del caso*]),
    [`CS_04` -- ambiente instabile (mancato avvio, errore su migrazioni o seed, fallimenti non deterministici sopra il 10%)], [La verifica preliminare di operatività (@preparazione_sessione, passo 4) intercetta gli errori di avvio; i fallimenti di origine infrastrutturale vanno distinti da quelli del prodotto.], [`BLOCKED` finché l'ambiente non è sano.],
    [`RR_03` -- ripristino deterministico], [Il ripristino con `supabase db reset` e il caricamento del seed, seguiti dalla verifica preliminare, costituiscono la ripartenza dopo una sospensione.], [Riesecuzione dei casi `BLOCKED`.],
    [`CS_03` -- suite propedeutiche], [I casi di sistema partono dopo analisi statica e suite di unità e integrazione verdi (@vincoli_temporali).], [Non avviati finché `CS_03` è attiva.],
    [Distinzione `FAIL` e `BLOCKED`], [Un caso fallito per un errore di preparazione, di ambiente o di porte occupate non è `FAIL`: va marcato `BLOCKED` e ripetuto dopo la correzione. Un caso che fallisce con ambiente sano è `FAIL` e genera un incidente.], [`FAIL` solo con ambiente verificato.],
  )
]
