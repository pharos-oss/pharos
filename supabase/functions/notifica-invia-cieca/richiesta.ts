// Lettura e validazione della richiesta HTTP di `notifica-invia-cieca` (#94).
// Separata dall'handler per poterla testare senza Supabase: restituisce la transizione
// oppure la risposta d'errore da inviare (405 metodo, 400 JSON o campi non validi).
import type { StatoPratica, Transizione } from "../_shared/notifiche.ts";

const STATI: readonly StatoPratica[] = [
  "INVIATA",
  "PRESA_IN_CARICO",
  "IN_LAVORAZIONE",
  "IN_ATTESA_INTEGRAZIONI",
  "CHIUSA",
  "ARCHIVIATA",
];
const MOTIVI = ["RINUNCIA", "TIMEOUT"] as const;

const errore = (stato: number, messaggio: string, intestazioni?: HeadersInit) =>
  Response.json({ errore: messaggio }, { status: stato, headers: intestazioni });

const èStringa = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";
const èStato = (v: unknown): v is StatoPratica => STATI.includes(v as StatoPratica);

const CAMPI_TESTO = ["idTransizione", "idPratica", "idUtente", "idCdf"] as const;
const èMotivo = (v: unknown): v is NonNullable<Transizione["motivo"]> => MOTIVI.includes(v as (typeof MOTIVI)[number]);

/** Primo campo non valido, oppure `null` se la richiesta è completa. Un solo punto per i messaggi d'errore. */
function campoNonValido(c: Record<string, unknown>): string | null {
  const mancante = CAMPI_TESTO.find((campo) => !èStringa(c[campo]));
  if (mancante) return `Campo mancante o non valido: ${mancante}`;
  if (c.da !== null && !èStato(c.da)) return "Campo mancante o non valido: da";
  if (!èStato(c.a)) return "Campo mancante o non valido: a";
  if (c.motivo !== undefined && !èMotivo(c.motivo)) return "Campo non valido: motivo";
  return null;
}

async function leggiCorpo(req: Request): Promise<Record<string, unknown> | Response> {
  let corpo: unknown;
  try {
    corpo = await req.json();
  } catch {
    return errore(400, "Corpo della richiesta non è un JSON valido");
  }
  if (typeof corpo !== "object" || corpo === null) return errore(400, "Corpo della richiesta non valido");
  return corpo as Record<string, unknown>;
}

export async function leggiTransizione(req: Request): Promise<Transizione | Response> {
  if (req.method !== "POST") return errore(405, "Metodo non consentito", { Allow: "POST" });

  const c = await leggiCorpo(req);
  if (c instanceof Response) return c;
  const problema = campoNonValido(c);
  if (problema) return errore(400, problema);

  return {
    idTransizione: c.idTransizione as string,
    idPratica: c.idPratica as string,
    idUtente: c.idUtente as string,
    idCdf: c.idCdf as string,
    da: c.da as StatoPratica | null,
    a: c.a as StatoPratica,
    ...(c.motivo !== undefined ? { motivo: c.motivo as Transizione["motivo"] } : {}),
  };
}
