import { MAILPIT_URL } from './env';

export interface EmailRicevuta {
  ID: string;
  Subject: string;
  Snippet: string;
  To: Array<{ Address: string }>;
}

export async function svuotaMailpit(): Promise<void> {
  await fetch(`${MAILPIT_URL}/api/v1/messages`, { method: 'DELETE' });
}

async function elencoEmail(): Promise<EmailRicevuta[]> {
  const risposta = await fetch(`${MAILPIT_URL}/api/v1/messages`);
  const json = (await risposta.json()) as { messages?: EmailRicevuta[] };
  return json.messages ?? [];
}

/** Attende (polling) le e-mail indirizzate a `destinatario`; restituisce l'elenco trovato entro il timeout. */
export async function emailPer(destinatario: string, attesaMs = 10_000): Promise<EmailRicevuta[]> {
  const scadenza = Date.now() + attesaMs;
  for (;;) {
    const trovate = (await elencoEmail()).filter((m) =>
      m.To.some((a) => a.Address.toLowerCase() === destinatario.toLowerCase()),
    );
    if (trovate.length > 0 || Date.now() >= scadenza) return trovate;
    await new Promise((r) => setTimeout(r, 500));
  }
}

/** Verifica l'assenza di e-mail: attende un tempo fisso e controlla che non ne sia arrivata nessuna. */
export async function emailAssenti(destinatario: string, attesaMs = 3_000): Promise<EmailRicevuta[]> {
  await new Promise((r) => setTimeout(r, attesaMs));
  return (await elencoEmail()).filter((m) =>
    m.To.some((a) => a.Address.toLowerCase() === destinatario.toLowerCase()),
  );
}

export async function corpoEmail(id: string): Promise<string> {
  const risposta = await fetch(`${MAILPIT_URL}/api/v1/message/${id}`);
  const json = (await risposta.json()) as { Text?: string; HTML?: string; Subject?: string };
  return `${json.Subject ?? ''}\n${json.Text ?? ''}\n${json.HTML ?? ''}`;
}
