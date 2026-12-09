#import "../../templates/common.typ": table-style, palette-primary

= Test di sistema <test_sistema>

== Stato dell'esecuzione

La batteria di sistema `Playwright` e i controlli di accessibilità `@axe-core/playwright` *non sono ancora implementati*, quindi nessun Test Case di sistema (`TC-SYS`) è stato eseguito alla data del presente report. Di conseguenza non è disponibile il confronto tra esecuzioni prima e dopo i _fix_ sui test di sistema, né il tasso di superamento previsto dal `TP_Pharos` (≥ 95%).

I _Test Frame_ per i test di sistema sono stati derivati con il metodo _Category-Partition_ e sono documentati nella TCS (`TC-SYS`, sezioni per invio segnalazione, richiesta integrazioni, chiusura pratica e notifiche di stato). Essi, pertanto, costituiscono la specifica da automatizzare, non un'evidenza di esecuzione.

== Evidenze disponibili

Per le funzionalità interessate dalle anomalie `INC-01`–`INC-04` il comportamento è verificato a livello di unità e di componente (test di vista `TC-UNIT-603`, `TC-UNIT-604`, `TC-UNIT-608`). Le prove manuali in ambiente locale svolte dal team durante l'integrazione non sono documentate con evidenze (registrazioni, tracce) e non sono quindi conteggiate come esecuzioni di test.

== Impatto sui criteri di accettazione

Il criterio «esecuzione del 100% della suite di sistema, senza casi `BLOCKED`» e il criterio «tasso di superamento ≥ 95%» del `TP_Pharos` *non sono verificabili* con i dati attuali. Il giudizio globale (`Global PASS`) di conseguenza non può essere formulato fino all'esecuzione della batteria di sistema.
