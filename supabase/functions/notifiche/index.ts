// Edge Function `notifiche` (Gestione Notifiche, #94): chiamata dal backend a ogni cambio di stato.
// Solo server-to-server (chiave secret): l'utente finale non può crearsi notifiche da solo.
import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";
import {
  GestoreNotifiche,
  type Notifica,
  type RepositoryNotifiche,
  type StatoPratica,
} from "../_shared/notifiche.ts";

export default {
  fetch: withSupabase({ auth: ["secret"] }, async (req, ctx) => {
    const { idUtente, nuovoStato } = (await req.json()) as {
      idUtente: string;
      nuovoStato: StatoPratica;
    };

    // ctx.supabaseAdmin bypassa la RLS: serve perché l'INSERT è riservato al backend.
    const repo: RepositoryNotifiche = {
      async salva(n) {
        const { data, error } = await ctx.supabaseAdmin
          .from("notifiche")
          .insert({
            id_destinatario: n.idDestinatario,
            tipo: n.tipo,
            messaggio_generico: n.messaggioGenerico,
            creata_il: n.creataIl,
            letta: n.letta,
          })
          .select()
          .single();
        if (error) throw error;
        return {
          id: data.id,
          idDestinatario: data.id_destinatario,
          tipo: data.tipo,
          messaggioGenerico: data.messaggio_generico,
          creataIl: data.creata_il,
          letta: data.letta,
        } satisfies Notifica;
      },
    };

    const notifica = await new GestoreNotifiche(repo).notificaCambioStato(idUtente, nuovoStato);
    return Response.json({ notifica });
  }),
};
