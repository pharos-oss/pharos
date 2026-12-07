// Edge Function `notifica-invia-cieca` (Gestione Notifiche, #94): chiamata dal backend a ogni cambio di stato.
// Solo server-to-server (chiave secret): l'utente finale non può crearsi notifiche da solo.
import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";
import nodemailer from "nodemailer";
import {
  type CanaleEmail,
  type Contatti,
  GestoreNotifiche,
  type RegistroErrori,
  type RepositoryNotifiche,
  type Transizione,
} from "../_shared/notifiche.ts";

/**
 * Servizio di Notifiche esterno (e-mail) via SMTP. Configurazione da variabili d'ambiente:
 * SMTP_HOST, SMTP_PORT, SMTP_FROM (e opzionalmente SMTP_USER / SMTP_PASS).
 * Se manca la configurazione il canale risulta non disponibile: l'errore viene registrato e resta l'in-app.
 * In locale si può puntare a Mailpit (vedi `supabase status`); da verificare l'host raggiungibile dal container.
 */
function canaleEmailSmtp(): CanaleEmail {
  return {
    async invia(a, oggetto, testo) {
      const host = Deno.env.get("SMTP_HOST");
      const from = Deno.env.get("SMTP_FROM");
      if (!host || !from) throw new Error("SMTP non configurato");
      const user = Deno.env.get("SMTP_USER");
      const trasporto = nodemailer.createTransport({
        host,
        port: Number(Deno.env.get("SMTP_PORT") ?? 587),
        auth: user ? { user, pass: Deno.env.get("SMTP_PASS") ?? "" } : undefined,
      });
      await trasporto.sendMail({ from, to: a, subject: oggetto, text: testo });
    },
  };
}

export default {
  fetch: withSupabase({ auth: ["secret"] }, async (req, ctx) => {
    const t = (await req.json()) as Transizione;
    // ctx.supabaseAdmin bypassa la RLS: serve perché INSERT e registro errori sono riservati al backend.
    const db = ctx.supabaseAdmin;

    const repo: RepositoryNotifiche = {
      async salva(n) {
        const riga = {
          id_destinatario: n.idDestinatario,
          tipo: n.tipo,
          id_pratica: n.idPratica,
          messaggio_generico: n.messaggioGenerico,
          chiave_deduplica: n.chiaveDeduplica,
          creata_il: n.creataIl,
          letta: n.letta,
        };
        const { data, error } = await db
          .from("notifiche")
          .upsert(riga, { onConflict: "chiave_deduplica", ignoreDuplicates: true })
          .select();
        if (error) throw error;
        const nuova = (data?.length ?? 0) > 0; // 0 righe = chiave già presente = evento duplicato
        const { chiaveDeduplica: _scarta, ...senzaChiave } = n;
        return { notifica: { ...senzaChiave, id: data?.[0]?.id ?? "esistente" }, nuova };
      },
    };

    // Persistenza Dati: l'indirizzo e-mail dell'utente (Auth).
    const contatti: Contatti = {
      async emailDi(idDestinatario) {
        const { data, error } = await db.auth.admin.getUserById(idDestinatario);
        if (error) throw error;
        return data.user?.email ?? null;
      },
      // Opt-in e-mail: nessuna riga = disattivata (di default solo in-app).
      async emailAttiva(idDestinatario) {
        const { data, error } = await db
          .from("preferenze_notifiche")
          .select("email_attiva")
          .eq("id_utente", idDestinatario)
          .maybeSingle();
        if (error) throw error;
        return data?.email_attiva === true;
      },
    };

    const registro: RegistroErrori = {
      async registra(e) {
        const { error } = await db.from("errori_notifiche").insert(e);
        if (error) throw error;
      },
    };

    const gestore = new GestoreNotifiche({ repo, contatti, email: canaleEmailSmtp(), registro });
    const esiti = await gestore.notificaTransizione(t);
    return Response.json({ esiti });
  }),
};
