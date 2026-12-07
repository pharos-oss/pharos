export interface MetadatiLogTecnico {
  endpoint: string;
  status: number;
  durataMs: number;
}

/**
 * Registra esclusivamente metadati tecnici privi di dati sensibili o identificativi (ADR-002 §4.5).
 */
export async function registraLogTecnico(voce: MetadatiLogTecnico): Promise<void> {
  console.info(
    JSON.stringify({
      livello: voce.status >= 500 ? 'ERROR' : 'INFO',
      endpoint: voce.endpoint,
      status: voce.status,
      durataMs: voce.durataMs,
      timestamp: new Date().toISOString(),
    }),
  );
}
