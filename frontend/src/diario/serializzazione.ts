import type { AllegatoCifrato, BustaCifrata, EventoCifrato } from './tipi'

/** Righe come le vogliono le tabelle `eventi_diario` / `allegati_diario` (bytea come stringa `\x…`). */
export interface RigaEvento {
  id: string
  data_creazione: string
  payload_cifrato: string
  iv: string
  versione_algoritmo: number
}

export interface RigaAllegato {
  id: string
  id_evento: string
  metadati_cifrati: string
  iv_metadati: string
  iv_contenuto: string
  versione_algoritmo: number
}

export function aBytea(byte: Uint8Array): string {
  return '\\x' + [...byte].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export function daBytea(testo: string): Uint8Array {
  if (!/^\\x([0-9a-f]{2})*$/i.test(testo)) throw new Error('Valore bytea non valido.')
  return Uint8Array.from((testo.slice(2).match(/.{2}/g) ?? []).map((c) => parseInt(c, 16)))
}

export function eventoARiga(evento: EventoCifrato): RigaEvento {
  return {
    id: evento.id,
    data_creazione: evento.dataCreazione,
    payload_cifrato: aBytea(evento.busta.testoCifrato),
    iv: aBytea(evento.busta.iv),
    versione_algoritmo: evento.busta.versione,
  }
}

export function allegatoARiga(idEvento: string, allegato: AllegatoCifrato): RigaAllegato {
  return {
    id: allegato.id,
    id_evento: idEvento,
    metadati_cifrati: aBytea(allegato.metadatiCifrati.testoCifrato),
    iv_metadati: aBytea(allegato.metadatiCifrati.iv),
    iv_contenuto: aBytea(allegato.contenutoCifrato.iv),
    versione_algoritmo: allegato.contenutoCifrato.versione,
  }
}

/** Ricostruisce una busta dalle colonne del server (per il ripristino su un altro dispositivo). */
export function bustaDaRiga(testoCifrato: string, iv: string, versione: number): BustaCifrata {
  return { versione, iv: daBytea(iv), testoCifrato: daBytea(testoCifrato) }
}
