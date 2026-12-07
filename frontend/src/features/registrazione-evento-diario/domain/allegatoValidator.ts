import type { RisultatoValidazione } from '../types/diario.types';

export const MAX_ALLEGATO_BYTES = 50 * 1024 * 1024; // 50 MB (RNF_U_02, UC_03)

export const MIME_AMMESSI = new Set<string>([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'audio/mpeg',
  'audio/mp4',
  'audio/wav',
  'audio/ogg',
  'audio/webm',
]);

export function validaAllegato(file: File): RisultatoValidazione {
  if (file.size <= 0) {
    return {
      valido: false,
      errore: 'Il file selezionato è vuoto (0 byte). Seleziona un allegato valido.',
    };
  }

  if (file.size > MAX_ALLEGATO_BYTES) {
    return {
      valido: false,
      errore: 'Il file supera la dimensione massima consentita di 50 MB.',
    };
  }

  if (!MIME_AMMESSI.has(file.type)) {
    return {
      valido: false,
      errore:
        'Formato non consentito. Formati ammessi: PNG, JPEG, WEBP, PDF, MP3, M4A, WAV, OGG, WEBM.',
    };
  }

  return { valido: true };
}