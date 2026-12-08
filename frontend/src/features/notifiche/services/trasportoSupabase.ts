import type { SupabaseClient } from '@supabase/supabase-js'
import type { NotificaClient, TrasportoNotifiche } from './clientNotifiche'
import type { TrasportoPreferenze } from './preferenzeNotifiche'

interface RigaNotifica {
  id: string
  tipo: NotificaClient['tipo']
  id_pratica: string | null
  messaggio_generico: string
  data_invio: string
  letta: boolean
}

const mappa = (r: RigaNotifica): NotificaClient => ({
  id: r.id,
  tipo: r.tipo,
  idPratica: r.id_pratica,
  messaggioGenerico: r.messaggio_generico,
  dataInvio: r.data_invio,
  letta: r.letta,
})

const COLONNE = 'id, tipo, id_pratica, messaggio_generico, data_invio, letta'
const LIMITE_ELENCO = 50

// Il client vede solo le notifiche personali (destinatario_id = utente). Gli avvisi broadcast al CDF
// (destinatario_id nullo) non hanno stato di lettura per singolo CDF e restano fuori da questo canale.
export function trasportoSupabase(db: SupabaseClient, idUtente: string): TrasportoNotifiche {
  return {
    async elenca() {
      const { data, error } = await db
        .from('notifica')
        .select(COLONNE)
        .eq('destinatario_id', idUtente)
        .order('data_invio', { ascending: false })
        .limit(LIMITE_ELENCO)
      if (error) throw error
      return (data as RigaNotifica[]).map(mappa)
    },
    sottoscrivi(onNuova, onRiconnesso) {
      let giaCollegato = false
      const canale = db
        .channel(`notifiche:${idUtente}`)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'notifica', filter: `destinatario_id=eq.${idUtente}` },
          (p) => onNuova(mappa(p.new as RigaNotifica)),
        )
        .subscribe((stato: string) => {
          if (stato !== 'SUBSCRIBED') return
          if (giaCollegato) onRiconnesso?.()
          giaCollegato = true
        })
      return () => { void db.removeChannel(canale) }
    },
    async segnaLetta(id) {
      const { data, error } = await db.from('notifica').update({ letta: true }).eq('id', id).select('id')
      if (error) throw error
      // La RLS filtra le righe non proprie senza errore: se non è cambiata nessuna riga, il database non è stato aggiornato.
      if (!data || data.length !== 1) throw new Error('Notifica non aggiornata')
    },
  }
}

export function preferenzeSupabase(db: SupabaseClient, idUtente: string): TrasportoPreferenze {
  return {
    async leggi() {
      const { data, error } = await db
        .from('preferenze_notifiche')
        .select('email_attiva')
        .eq('id_utente', idUtente)
        .maybeSingle()
      if (error) throw error
      return data?.email_attiva === true
    },
    async imposta(emailAttiva) {
      const { error } = await db
        .from('preferenze_notifiche')
        .upsert({ id_utente: idUtente, email_attiva: emailAttiva })
      if (error) throw error
    },
  }
}
