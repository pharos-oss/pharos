#import "../../templates/common.typ": table-style, palette-primary

= Test di sistema <test_sistema>

== Stato dell'esecuzione

La batteria di sistema `Playwright` (`ES-4`) è automatizzata a livello di API per le aree richiesta di integrazioni, chiusura pratica e notifiche di stato: *36 casi su 48*. Chiama le Edge Functions con un token del `CDF` con secondo fattore e verifica database e casella `Mailpit` sullo stack `docker compose` locale. Non sono eseguiti i 12 casi dell'area invio segnalazione (`TC-SYS-101`–`TC-SYS-112`), che richiedono l'interfaccia, né 5 casi (`TC-SYS-202`, `210`, `315`, `316`, `409`) che richiedono un guasto indotto durante la chiamata (arresto del servizio delle funzioni, interruzione del servizio SMTP o alterazione di prova dello schema, TCS sezione 3.2.3), non applicato in `ES-4`. I controlli di accessibilità non sono implementati.

I 48 _Test Frame_ derivati con il metodo _Category-Partition_ sono documentati nella TCS, con un caso di test per frame.

== Esiti

#[
#set text(size: 8.5pt, hyphenate: false)
#set par(justify: false)
#table(
  columns: (28%, 14%, 9%, 9%, 14%, 26%),
  ..table-style(palette-primary),
  inset: 6pt,
  align: left + horizon,
  table.header([*Area*], [*Casi*], [*`PASS`*], [*`FAIL`*], [*Non eseguiti*], [*Casi `FAIL`*]),
  [Invio segnalazione], [`TC-SYS-101`–`112`], [0], [0], [12], [non automatizzati],
  [Richiesta integrazioni], [`TC-SYS-201`–`211`], [7], [2], [2], [`201` (`INC-06`), `203` (`INC-07`)],
  [Chiusura pratica], [`TC-SYS-301`–`316`], [14], [0], [2], [nessuno],
  [Notifiche di stato], [`TC-SYS-401`–`409`], [4], [4], [1], [`401`, `403`, `405`, `407` (`INC-06`)],
  [*Totale*], [48], [25], [6], [17], [],
)
]

Sui 31 casi eseguiti il tasso di superamento è del *80,6%* (25 su 31); sui 48 casi della specifica è del 52,1%. Non è disponibile il confronto prima e dopo i _fix_, perché le anomalie emerse non sono ancora corrette. Cinque dei sei `FAIL` hanno la stessa causa (`INC-06`: l'e-mail neutra non viene mai consegnata nello stack Docker); il sesto (`TC-SYS-203`) è una discrepanza fra TCS e codice (`INC-07`). I quattro casi di notifica con _opt-in_ disattivato sono `PASS`, ma con il canale e-mail rotto l'assenza di e-mail è vera in ogni caso: vanno rieseguiti dopo la correzione di `INC-06`.

*Allineamento alla TCS v0.9.* (1) Gli esiti di `ES-4` coprono le dimensioni API e database dell'oracolo; la dimensione UI, inclusa dalla TCS nel `PASS` (sezione 2.4.1), non è verificata: i `PASS` vanno letti come «verificati a livello API e database». (2) `ES-4` è stata eseguita sullo stack `docker compose`, che la TCS (sezione 3.3.1) indica come configurazione alternativa e non di riferimento, e la causa di `INC-06` non è stata isolata: per la TCS (sezione 4.6) un caso fallito con ambiente non verificato è `BLOCKED` e non `FAIL`. I cinque `FAIL` attribuiti a `INC-06` vanno quindi confermati rieseguendoli sull'ambiente di riferimento (Supabase CLI). (3) `ES-4` ha eseguito ogni caso su una pratica propria, senza applicare l'ordine per livelli della TCS (sezione 7): poiché `TC-SYS-401` è `FAIL`, per la TCS i casi che ne dipendono (`TC-SYS-203`, `306`, `403`) e quelli che dipendono da questi (tra cui `201`, `301` e `409`) risulterebbero `BLOCKED`; i loro esiti sono da considerare provvisori.

== Evidenze disponibili

Gli esiti `PASS` dimostrano su stack reale: il rifiuto delle richieste con ruolo `UTENTE`, la validazione dei payload, il blocco di sola lettura su pratiche `CHIUSA` e `ARCHIVIATA`, la chiusura formale con tutti gli esiti e la scrittura di `EsitoPratica`, `VoceAudit` e `StoricoTransizione`, e la creazione delle notifiche in-app. La consegna in tempo reale nella campanella (`Realtime`) non è verificata: si controlla solo che la notifica sia persistita.

== Impatto sui criteri di accettazione

Il criterio «esecuzione del 100% della suite di sistema, senza casi `BLOCKED`» *non è soddisfatto* (31 casi eseguiti su 48) e il criterio «tasso di superamento ≥ 95%» *non è soddisfatto* (80,6% sui casi eseguiti). Il giudizio globale (`Global PASS`) non può quindi essere formulato.
