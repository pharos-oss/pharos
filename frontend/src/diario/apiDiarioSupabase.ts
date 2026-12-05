// Adattatore reale per SincronizzatoreSupabase. Richiede: `cd frontend && npm i @supabase/supabase-js`.
import type { SupabaseClient } from '@supabase/supabase-js'
import type { ApiDiarioRemota } from './sincronizzatoreSupabase'

const BUCKET = 'diario-allegati'

export function apiDiarioSupabase(db: SupabaseClient, idUtente: string): ApiDiarioRemota {
  const controlla = (errore: { message: string } | null) => {
    if (errore) throw new Error(errore.message)
  }
  return {
    async salvaEvento(riga, allegati) {
      controlla((await db.from('eventi_diario').upsert({ ...riga, aggiornato_il: new Date().toISOString() })).error)
      if (allegati.length > 0) controlla((await db.from('allegati_diario').upsert(allegati)).error)
    },
    async eliminaEvento(id) {
      // Gli allegati in tabella cadono con ON DELETE CASCADE; i file nel bucket vanno tolti a parte.
      const { data, error } = await db.from('allegati_diario').select('id').eq('id_evento', id)
      controlla(error)
      const percorsi = (data ?? []).map((r: { id: string }) => `${idUtente}/${r.id}`)
      if (percorsi.length > 0) controlla((await db.storage.from(BUCKET).remove(percorsi)).error)
      controlla((await db.from('eventi_diario').delete().eq('id', id)).error)
    },
    async caricaContenutoAllegato(idAllegato, contenutoCifrato) {
      const blob = new Blob([contenutoCifrato as BlobPart], { type: 'application/octet-stream' })
      controlla((await db.storage.from(BUCKET).upload(`${idUtente}/${idAllegato}`, blob, { upsert: true })).error)
    },
  }
}
