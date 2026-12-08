import { describe, expect, it } from 'vitest'
import { PreferenzeNotifiche, type TrasportoPreferenze } from '../../services/preferenzeNotifiche'

function finto(iniziale = false, fallisce = false) {
  const scritture: boolean[] = []
  const t: TrasportoPreferenze = {
    leggi: async () => iniziale,
    imposta: async (v) => {
      if (fallisce) throw new Error('rete')
      scritture.push(v)
    },
  }
  return { t, scritture }
}

describe('PreferenzeNotifiche (RF_GU_07, opt-in e-mail)', () => {
  it('di default l’e-mail è disattivata, anche prima del caricamento', () => {
    expect(new PreferenzeNotifiche(finto().t).emailAttiva).toBe(false)
  })

  it('carica la preferenza salvata', async () => {
    const p = new PreferenzeNotifiche(finto(true).t)
    await p.carica()
    expect(p.emailAttiva).toBe(true)
  })

  it('attiva e disattiva l’e-mail scrivendo sul trasporto', async () => {
    const f = finto()
    const p = new PreferenzeNotifiche(f.t)
    await p.attivaEmail()
    expect(p.emailAttiva).toBe(true)
    await p.disattivaEmail()
    expect(p.emailAttiva).toBe(false)
    expect(f.scritture).toEqual([true, false])
  })

  it('se la scrittura fallisce lo stato locale non cambia', async () => {
    const p = new PreferenzeNotifiche(finto(false, true).t)
    await expect(p.attivaEmail()).rejects.toThrow('rete')
    expect(p.emailAttiva).toBe(false)
  })
})
