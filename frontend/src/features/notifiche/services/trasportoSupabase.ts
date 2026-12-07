import type { SupabaseClient } from '@supabase/supabase-js'
import type { NotificaClient, TrasportoNotifiche } from './clientNotifiche'
import type { TrasportoPreferenze } from './preferenzeNotifiche'

interface RigaNotifica {
  id: string
  tipo: NotificaClient['tipo']
  id_pratica: string
  messaggio_generico: string
  creata_il: string
  letta: boolean
}

const mappa = (r: RigaNotifica): NotificaClient => ({
  id: r.id,
  tipo: r.tipo,
  idPratica: r.id_pratica,
  messaggioGenerico: r.messaggio_generico,
  creataIl: r.creata_il,
  letta: r.letta,
})

export function trasportoSupabase(db: SupabaseClient, idUtente: string): TrasportoNotifiche {
  return {
    async elenca() {
      const { data, error } = await db
        .from('notifiche')
        .select('*')
        .order('creata_il', { ascending: false })
      if (error) throw error
      return (data as RigaNotifica[]).map(mappa)
    },
    sottoscrivi(onNuova) {
      const canale = db
        .channel(`notifiche:${idUtente}`)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'notifiche', filter: `id_destinatario=eq.${idUtente}` },
          (p) => onNuova(mappa(p.new as RigaNotifica)),
        )
        .subscribe()
      return () => { void db.removeChannel(canale) }
    },
    async segnaLetta(id) {
      const { error } = await db.from('notifiche').update({ letta: true }).eq('id', id)
      if (error) throw error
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
        .upsert({ id_utente: idUtente, email_attiva: emailAttiva, aggiornata_il: new Date().toISOString() })
      if (error) throw error
    },
  }
}
