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

export async function leggiTransizione(req: Request): Promise<Transizione | Response> {
  if (req.method !== "POST") return errore(405, "Metodo non consentito", { Allow: "POST" });

  let corpo: unknown;
  try {
    corpo = await req.json();
  } catch {
    return errore(400, "Corpo della richiesta non è un JSON valido");
  }
  if (typeof corpo !== "object" || corpo === null) return errore(400, "Corpo della richiesta non valido");

  const c = corpo as Record<string, unknown>;
  for (const campo of ["idTransizione", "idPratica", "idUtente", "idCdf"]) {
    if (!èStringa(c[campo])) return errore(400, `Campo mancante o non valido: ${campo}`);
  }
  if (c.da !== null && !èStato(c.da)) return errore(400, "Campo mancante o non valido: da");
  if (!èStato(c.a)) return errore(400, "Campo mancante o non valido: a");
  if (c.motivo !== undefined && !MOTIVI.includes(c.motivo as (typeof MOTIVI)[number])) {
    return errore(400, "Campo non valido: motivo");
  }

  return {
    idTransizione: c.idTransizione as string,
    idPratica: c.idPratica as string,
    idUtente: c.idUtente as string,
    idCdf: c.idCdf as string,
    da: c.da as StatoPratica | null,
    a: c.a,
    ...(c.motivo !== undefined ? { motivo: c.motivo as Transizione["motivo"] } : {}),
  };
}
