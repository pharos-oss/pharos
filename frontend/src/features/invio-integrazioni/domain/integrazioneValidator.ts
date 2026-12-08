import type {
  ContenutoIntegrazioneInChiaro,
  RisultatoValidazioneIntegrazione,
  StatoPraticaIntegrazione,
} from '../types/integrazione';

export const DIMENSIONE_MAX_ALLEGATO_BYTES = 50 * 1024 * 1024; // 50 MB

export const TIPI_MIME_AMMESSI = new Set<string>([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'audio/mpeg',
  'audio/mp4',
  'audio/wav',
  'video/mp4',
  'text/plain',
]);

export function isPraticaInAttesa(stato: StatoPraticaIntegrazione): boolean {
  return stato === 'IN_ATTESA_INTEGRAZIONI';
}

export function isIntegrazioneVuota(contenuto: ContenutoIntegrazioneInChiaro): boolean {
  const notaVuota = contenuto.notaEsplicativa.trim().length === 0;
  return (
    notaVuota &&
    contenuto.eventiDiario.length === 0 &&
    contenuto.nuoviAllegati.length === 0
  );
}

export function validaAllegato(file: File): RisultatoValidazioneIntegrazione {
  if (file.size === 0) {
    return { valido: false, errore: `Il file "${file.name}" è vuoto.` };
  }

  if (!TIPI_MIME_AMMESSI.has(file.type)) {
    return {
      valido: false,
      errore: `Formato non supportato per "${file.name}". Formati ammessi: PDF, JPG, PNG, MP3, M4A, WAV, MP4, TXT.`,
    };
  }

  if (file.size > DIMENSIONE_MAX_ALLEGATO_BYTES) {
    return {
      valido: false,
      errore: `Il file "${file.name}" supera il limite massimo di 50 MB.`,
    };
  }

  return { valido: true };
}

export function validaIntegrazione(
  statoCorrente: StatoPraticaIntegrazione,
  contenuto: ContenutoIntegrazioneInChiaro
): RisultatoValidazioneIntegrazione {
  if (!isPraticaInAttesa(statoCorrente)) {
    return {
      valido: false,
      errore:
        'La pratica non è più in attesa di integrazioni: impossibile inviare nuovo materiale.',
    };
  }

  if (isIntegrazioneVuota(contenuto)) {
    return {
      valido: false,
      errore:
        'Inserisci almeno una nota esplicativa, un evento del diario o un nuovo allegato prima di inviare.',
    };
  }

  for (const file of contenuto.nuoviAllegati) {
    const check = validaAllegato(file);
    if (!check.valido) return check;
  }

  return { valido: true };
}