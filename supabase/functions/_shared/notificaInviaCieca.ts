import { registraLogTecnico } from './logTecnico.ts';
import { getSupabaseAdmin } from './supabaseAdmin.ts';

export interface ParametriNotificaCieca {
  readonly destinatarioAccountId: string;
  readonly tipo: string;
  readonly messaggioGenerico?: string;
}

export interface EsitoNotificaCieca {
  readonly inAppInviata: boolean;
  readonly emailInviata: boolean;
  readonly errore?: string;
}

const MESSAGGIO_NEUTRO_DEFAULT =
  'È disponibile un nuovo aggiornamento riservato nella tua area personale istituzionale.';

/**
 * Inoltra un avviso e-mail strettamente neutro (privo di riferimenti espliciti
 * a Pharos o al merito della pratica, TF_NOT_01–TF_NOT_09) tramite API Brevo o SMTP/Mailpit.
 */
async function inviaEmailNeutra(destinatarioEmail: string): Promise<void> {
  const soggettoNeutro = 'Notifica area personale istituzionale';
  const corpoNeutro =
    'Gentile utente,\n\n' +
    'è presente un nuovo avviso nella tua area riservata di Ateneo.\n' +
    'Accedi con le tue credenziali istituzionali per consultarlo.\n\n' +
    'Messaggio generato automaticamente - si prega di non rispondere.';

  const brevoApiKey = Deno.env.get('BREVO_API_KEY');
  const senderEmail =
    Deno.env.get('SMTP_SENDER_EMAIL') ?? 'noreply-servizi@unipd.it';
  const senderName =
    Deno.env.get('SMTP_SENDER_NAME') ?? 'Servizi Istituzionali di Ateneo';

  if (brevoApiKey) {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': brevoApiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sender: { name: senderName, email: senderEmail },
        to: [{ email: destinatarioEmail }],
        subject: soggettoNeutro,
        textContent: corpoNeutro,
      }),
    });

    if (!res.ok) {
      throw new Error(`Errore provider SMTP UE (${res.status})`);
    }
    return;
  }

  // Fallback per ambiente locale / test (Mailpit SMTP su 127.0.0.1:54325 o endpoint mock)
  const smtpHost = Deno.env.get('LOCAL_SMTP_HOST') ?? '127.0.0.1';
  const smtpPort = Number(Deno.env.get('LOCAL_SMTP_PORT') ?? '54325');

  const conn = await Deno.connect({ hostname: smtpHost, port: smtpPort });
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  const leggiRisposta = async (): Promise<string> => {
    const buf = new Uint8Array(1024);
    const n = await conn.read(buf);
    return n ? decoder.decode(buf.subarray(0, n)) : '';
  };

  const inviaComando = async (cmd: string): Promise<string> => {
    await conn.write(encoder.encode(`${cmd}\r\n`));
    return await leggiRisposta();
  };

  try {
    await leggiRisposta();
    await inviaComando('EHLO localhost');
    await inviaComando(`MAIL FROM:<${senderEmail}>`);
    await inviaComando(`RCPT TO:<${destinatarioEmail}>`);
    await inviaComando('DATA');
    const messaggioSmtp =
      `From: ${senderName} <${senderEmail}>\r\n` +
      `To: <${destinatarioEmail}>\r\n` +
      `Subject: ${soggettoNeutro}\r\n` +
      `Content-Type: text/plain; charset=utf-8\r\n\r\n` +
      `${corpoNeutro}\r\n.`;
    await inviaComando(messaggioSmtp);
    await inviaComando('QUIT');
  } finally {
    conn.close();
  }
}

/**
 * GestoreNotifiche (ConcreteObserver 1 - DPD):
 * Inserisce la notifica in-app (Supabase Realtime) e, solo se l'utente ha
 * attivato l'opt-in, invia una e-mail neutra. Eventuali guasti del canale
 * notifiche sono isolati e non annullano la transazione principale (TF_RIC_02, TF_NOT_09).
 */
export async function inviaNotificaCieca(
  params: ParametriNotificaCieca,
): Promise<EsitoNotificaCieca> {
  const inizio = performance.now();
  const supabaseAdmin = getSupabaseAdmin();
  let inAppInviata = false;
  let emailInviata = false;

  try {
    if (Deno.env.get('PHAROS_SIMULATE_NOTIFICATION_ERROR') === 'true') {
      throw new Error('Simulazione guasto temporaneo servizio notifiche');
    }

    const messaggio =
      params.messaggioGenerico?.trim() || MESSAGGIO_NEUTRO_DEFAULT;

    const { error: insertError } = await supabaseAdmin.from('notifica').insert({
      destinatario_account_id: params.destinatarioAccountId,
      tipo: params.tipo,
      messaggio_generico: messaggio,
      letta: false,
    });

    if (insertError) {
      throw new Error(insertError.message);
    }
    inAppInviata = true;

    const { data: account, error: accountError } = await supabaseAdmin
      .from('account_istituzionale')
      .select('email_istituzionale, opt_in_email')
      .eq('id', params.destinatarioAccountId)
      .single();

    if (!accountError && account?.opt_in_email && account.email_istituzionale) {
      await inviaEmailNeutra(account.email_istituzionale);
      emailInviata = true;
    }

    return { inAppInviata, emailInviata };
  } catch (err) {
    const messaggioErrore =
      err instanceof Error ? err.message : 'Errore invio notifica';

    await registraLogTecnico({
      endpoint: 'notifica-invia-cieca',
      esitoHttp: 502,
      latenzaMs: performance.now() - inizio,
      accountId: params.destinatarioAccountId,
      codiceErrore: 'NOTIFICATION_CHANNEL_ERROR',
    });

    return {
      inAppInviata,
      emailInviata,
      errore: messaggioErrore,
    };
  }
}