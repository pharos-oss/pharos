import { describe, expect, it } from 'vitest'
import { formattaData, formattaDataOra } from '../../domain/formattazione'
import {
  PRESENTAZIONE_STATI,
  costruisciCronologia,
  etichettaStato,
  isSolaLettura,
} from '../../domain/statoPraticaUtente'
import { STATI_PRATICA, type NotaCdfVisibile } from '../../types/statoSegnalazione'

function nota(id: string, dataInserimento: string): NotaCdfVisibile {
  return { id, testo: `testo ${id}`, dataInserimento }
}

describe('statoPraticaUtente (RF_GU_06 / MU_06)', () => {
  it('TC-UNIT-510.01 — definisce etichetta e classi per ogni stato della pratica', () => {
    for (const stato of STATI_PRATICA) {
      expect(PRESENTAZIONE_STATI[stato].etichetta.length).toBeGreaterThan(0)
      expect(PRESENTAZIONE_STATI[stato].classiBadge).toContain('text-')
    }
    expect(etichettaStato('PRESA_IN_CARICO')).toBe('Presa in carico')
    expect(etichettaStato('IN_LAVORAZIONE')).toBe('In lavorazione')
  })

  it('TC-UNIT-510.02 — considera in sola lettura le pratiche chiuse, archiviate o marcate dal server', () => {
    expect(isSolaLettura('CHIUSA', false)).toBe(true)
    expect(isSolaLettura('ARCHIVIATA', false)).toBe(true)
    expect(isSolaLettura('IN_LAVORAZIONE', true)).toBe(true)
    expect(isSolaLettura('IN_LAVORAZIONE', false)).toBe(false)
    expect(isSolaLettura('IN_ATTESA_INTEGRAZIONI', false)).toBe(false)
  })

  describe('costruisciCronologia', () => {
    const cronologiaStati = [
      { id: 's3', stato: 'IN_LAVORAZIONE' as const, dataTransizione: '2026-11-12T08:45:00Z' },
      { id: 's1', stato: 'INVIATA' as const, dataTransizione: '2026-11-05T10:22:00Z' },
      { id: 's2', stato: 'PRESA_IN_CARICO' as const, dataTransizione: '2026-11-08T13:30:00Z' },
    ]

    it('TC-UNIT-510.03 — ordina dal più recente e marca come corrente solo l’ultima transizione', () => {
      const voci = costruisciCronologia({ cronologiaStati }, [])

      expect(voci.map((v) => v.stato)).toEqual(['IN_LAVORAZIONE', 'PRESA_IN_CARICO', 'INVIATA'])
      expect(voci.map((v) => v.corrente)).toEqual([true, false, false])
    })

    it('TC-UNIT-510.04 — aggancia ogni nota alla transizione più recente precedente alla nota', () => {
      const voci = costruisciCronologia({ cronologiaStati }, [
        nota('n-lavorazione', '2026-11-12T08:45:00Z'),
        nota('n-presa', '2026-11-08T13:31:00Z'),
      ])

      expect(voci[0].note.map((n) => n.id)).toEqual(['n-lavorazione'])
      expect(voci[1].note.map((n) => n.id)).toEqual(['n-presa'])
      expect(voci[2].note).toEqual([])
    })

    it('TC-UNIT-510.05 — aggancia una nota anteriore alla prima transizione alla prima voce', () => {
      const voci = costruisciCronologia({ cronologiaStati }, [nota('n0', '2026-11-01T00:00:00Z')])
      expect(voci[2].note.map((n) => n.id)).toEqual(['n0'])
    })

    it('TC-UNIT-510.06 — ordina più note della stessa voce per data di inserimento', () => {
      const voci = costruisciCronologia({ cronologiaStati }, [
        nota('seconda', '2026-11-13T00:00:00Z'),
        nota('prima', '2026-11-12T09:00:00Z'),
      ])
      expect(voci[0].note.map((n) => n.id)).toEqual(['prima', 'seconda'])
    })

    it('TC-UNIT-510.07 — restituisce una cronologia vuota se non ci sono transizioni', () => {
      expect(costruisciCronologia({ cronologiaStati: [] }, [nota('n', '2026-11-01T00:00:00Z')])).toEqual([])
    })
  })
})

describe('formattazione date (fuso Europe/Rome)', () => {
  it('TC-UNIT-510.08 — formatta la sola data', () => {
    expect(formattaData('2026-11-05T10:22:00Z')).toBe('05/11/2026')
  })

  it('TC-UNIT-510.09 — formatta data e ora come in MU_06', () => {
    expect(formattaDataOra('2026-11-12T08:45:00Z')).toMatch(/^12 nov 2026 · 09:45$/)
  })
})
