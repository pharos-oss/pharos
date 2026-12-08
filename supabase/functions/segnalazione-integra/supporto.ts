export const MESSAGGIO_NOTIFICA_INTEGRAZIONI_RICEVUTE =
  'Sono arrivate integrazioni per una pratica.';

export function risolviSecretKeySupabase(
  leggiEnv: (chiave: string) => string | undefined,
): string {
  const mappaJson = leggiEnv('SUPABASE_SECRET_KEYS')?.trim();
  if (mappaJson) {
    try {
      const parsed = JSON.parse(mappaJson) as unknown;
      if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
        const record = parsed as Record<string, unknown>;
        if (typeof record.default === 'string' && record.default.trim().length > 0) {
          return record.default.trim();
        }
      }
    } catch {
      // Fallback alla variabile singolare.
    }
  }
  return leggiEnv('SUPABASE_SECRET_KEY')?.trim() ?? '';
}
