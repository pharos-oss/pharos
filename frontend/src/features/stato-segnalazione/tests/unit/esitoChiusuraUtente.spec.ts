import { describe, expect, it, vi } from 'vitest'
import { GestoreConsultazioneSegnalazioni } from '../../services/gestoreConsultazioneSegnalazioni'
import type { DettaglioPraticaDto } from '../../types/statoSegnalazione'

function creaDtoChiusa(overrides: Partial<DettaglioPraticaDto> = {}): DettaglioPraticaDto {
  return {
    id: 'p-1',
    codicePratica: 'PH-2026-CHI001',
    tipologia: 'MOLESTIE_MORALI_MOBBING',
    statoCorrente: 'CHIUSA',
    solaLettura: true,
    dataInvio: '2026-12-08T10:00:00Z',
    numeroAllegati: 1,
    dekCifrataUtente: 'ZGVrX3V0ZW50ZQ==',
    ivDekUtente: 'MTIzNDU2Nzg5MDEy',
    cronologiaStati: [
      { id: 't-1', stato: 'INVIATA', dataTransizione: '2026-12-08T10:00:00Z' },
      { id: 't-2', stato: 'CHIUSA', dataTransizione: '2026-12-09T11:00:00Z' },
    ],
    noteVisibili: [],
    esitoPratica: {
      id: 'e-1',
      esito: 'NON_PROCEDIBILE',
      notaConclusivaCifrata: 'Y2lwaGVydGV4dF9ub3Rh',
      iv: 'MTIzNDU2Nzg5MDEy',
      versioneAlgoritmo: 'E2EE-AES256GCM-RSAOAEP-SHA256-v1',
      dataChiusura: '2026-12-09T11:00:00Z',
    },
    ...overrides,
  }
}

describe('RF_GCDF_06 / RF_GU_06 — Consultazione esito chiusura lato Utente', () => {
  it('TC-UNIT-205.01 — decifra la nota conclusiva dell’esito quando il diario è sbloccato', async () => {
    const gestore = new GestoreConsultazioneSegnalazioni({
      trasporto: {
        ottieniElenco: vi.fn(),
        ottieniDettaglio: vi.fn().mockResolvedValue(creaDtoChiusa()),
      },
      bozze: { elencaBozze: vi.fn().mockResolvedValue([]) },
      decifratore: {
        isSbloccato: () => true,
        decifraNota: vi.fn().mockResolvedValue(JSON.stringify({ testo: 'Nota conclusiva decifrata.' })),
      },
    })

    const dettaglio = await gestore.ottieniDettaglio('p-1')
    expect(dettaglio.esitoPratica?.esito).toBe('NON_PROCEDIBILE')
    expect(dettaglio.esitoPratica?.notaConclusiva).toBe('Nota conclusiva decifrata.')
    expect(dettaglio.esitoPratica?.motivoNotaNonLeggibile).toBeUndefined()
  })

  it('TC-UNIT-205.02 — segnala DIARIO_BLOCCATO se la nota conclusiva è cifrata ma il diario è bloccato', async () => {
    const gestore = new GestoreConsultazioneSegnalazioni({
      trasporto: {
        ottieniElenco: vi.fn(),
        ottieniDettaglio: vi.fn().mockResolvedValue(creaDtoChiusa()),
      },
      bozze: { elencaBozze: vi.fn().mockResolvedValue([]) },
      decifratore: {
        isSbloccato: () => false,
        decifraNota: vi.fn(),
      },
    })

    const dettaglio = await gestore.ottieniDettaglio('p-1')
    expect(dettaglio.esitoPratica?.esito).toBe('NON_PROCEDIBILE')
    expect(dettaglio.esitoPratica?.notaConclusiva).toBeNull()
    expect(dettaglio.esitoPratica?.motivoNotaNonLeggibile).toBe('DIARIO_BLOCCATO')
  })

  it('TC-UNIT-205.03 — con diario sbloccato ma senza la copia utente della chiave segnala DECIFRATURA_FALLITA, non DIARIO_BLOCCATO', async () => {
    const decifraNota = vi.fn()
    const gestore = new GestoreConsultazioneSegnalazioni({
      trasporto: {
        ottieniElenco: vi.fn(),
        ottieniDettaglio: vi.fn().mockResolvedValue({
          ...creaDtoChiusa(),
          dekCifrataUtente: null,
          ivDekUtente: null,
        }),
      },
      bozze: { elencaBozze: vi.fn().mockResolvedValue([]) },
      decifratore: { isSbloccato: () => true, decifraNota },
    })

    const dettaglio = await gestore.ottieniDettaglio('p-1')
    expect(dettaglio.esitoPratica?.motivoNotaNonLeggibile).toBe('DECIFRATURA_FALLITA')
    expect(decifraNota).not.toHaveBeenCalled()
  })

  it('TC-UNIT-205.04 — gestisce esito senza nota conclusiva senza tentare decifratura', async () => {
    const decifraNota = vi.fn()
    const gestore = new GestoreConsultazioneSegnalazioni({
      trasporto: {
        ottieniElenco: vi.fn(),
        ottieniDettaglio: vi.fn().mockResolvedValue(
          creaDtoChiusa({
            esitoPratica: {
              id: 'e-2',
              esito: 'RISOLTA_PROCEDURA_INFORMALE',
              notaConclusivaCifrata: null,
              iv: null,
              versioneAlgoritmo: 'E2EE-AES256GCM-RSAOAEP-SHA256-v1',
              dataChiusura: '2026-12-09T11:00:00Z',
            },
          }),
        ),
      },
      bozze: { elencaBozze: vi.fn().mockResolvedValue([]) },
      decifratore: {
        isSbloccato: () => true,
        decifraNota,
      },
    })

    const dettaglio = await gestore.ottieniDettaglio('p-1')
    expect(dettaglio.esitoPratica?.esito).toBe('RISOLTA_PROCEDURA_INFORMALE')
    expect(dettaglio.esitoPratica?.notaConclusiva).toBeNull()
    expect(dettaglio.esitoPratica?.motivoNotaNonLeggibile).toBeUndefined()
    expect(decifraNota).not.toHaveBeenCalled()
  })
})
