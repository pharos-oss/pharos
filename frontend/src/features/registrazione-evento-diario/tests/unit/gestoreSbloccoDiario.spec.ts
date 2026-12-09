import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ErroreCifraturaClient } from '../../../../core/crypto/gestoreCifraturaClient'
import { ErroreDiario, GestoreSbloccoDiario } from '../../services/gestoreSbloccoDiario'

const BUNDLE = { versione: 1, copiaUtente: {}, copiaRecovery: {} }

function costruisci(opzioni: { bundle?: unknown; erroreLettura?: boolean; erroreInserimento?: boolean } = {}) {
  const insert = vi.fn().mockResolvedValue({ error: opzioni.erroreInserimento ? { message: 'x' } : null })
  const maybeSingle = vi.fn().mockResolvedValue({
    data: opzioni.bundle ? { key_bundle: opzioni.bundle } : null,
    error: opzioni.erroreLettura ? { message: 'x' } : null,
  })
  const client = {
    from: vi.fn(() => ({ select: () => ({ eq: () => ({ maybeSingle }) }), insert })),
  }
  const cifratore = {
    inizializzaChiaveDiario: vi.fn().mockResolvedValue({ bundle: BUNDLE, recoveryKeyFormattata: 'AAAA-BBBB' }),
    sbloccaConPassphrase: vi.fn().mockResolvedValue(undefined),
    blocca: vi.fn(),
  }
  const sessione = { idUtente: 'u1' as string | null, notificaDiarioSbloccato: vi.fn() }
  const gestore = new GestoreSbloccoDiario(client as never, cifratore, sessione)
  return { gestore, client, cifratore, sessione, insert }
}

describe('GestoreSbloccoDiario', () => {
  beforeEach(() => vi.clearAllMocks())

  it('stato: "assente" senza diario sul server, "presente" se c’è', async () => {
    expect(await costruisci().gestore.stato()).toBe('assente')
    expect(await costruisci({ bundle: BUNDLE }).gestore.stato()).toBe('presente')
  })

  it('stato: errore di lettura → messaggio chiaro', async () => {
    await expect(costruisci({ erroreLettura: true }).gestore.stato()).rejects.toBeInstanceOf(ErroreDiario)
  })

  it('senza sessione non fa nulla', async () => {
    const { gestore, sessione } = costruisci()
    sessione.idUtente = null
    await expect(gestore.stato()).rejects.toBeInstanceOf(ErroreDiario)
  })

  it('sblocca con la passphrase giusta e avvisa la sessione', async () => {
    const { gestore, cifratore, sessione } = costruisci({ bundle: BUNDLE })
    await gestore.sblocca('una-passphrase')
    expect(cifratore.sbloccaConPassphrase).toHaveBeenCalledWith({ passphrase: 'una-passphrase', bundle: BUNDLE })
    expect(sessione.notificaDiarioSbloccato).toHaveBeenCalled()
  })

  it('sblocca con passphrase errata: errore e nessun avviso alla sessione', async () => {
    const { gestore, cifratore, sessione } = costruisci({ bundle: BUNDLE })
    cifratore.sbloccaConPassphrase.mockRejectedValue(new Error('no'))
    await expect(gestore.sblocca('sbagliata')).rejects.toThrow('Password errata!')
    expect(sessione.notificaDiarioSbloccato).not.toHaveBeenCalled()
  })

  it('crea: salva il bundle sul server, restituisce la Recovery Key e sblocca solo a conferma', async () => {
    const { gestore, insert, sessione } = costruisci()
    const chiave = await gestore.crea('una-passphrase')
    expect(chiave).toBe('AAAA-BBBB')
    expect(insert).toHaveBeenCalledWith({ owner_id: 'u1', cifrato: true, key_bundle: BUNDLE })
    expect(sessione.notificaDiarioSbloccato).not.toHaveBeenCalled()
    gestore.completaCreazione()
    expect(sessione.notificaDiarioSbloccato).toHaveBeenCalledTimes(1)
  })

  it('crea: passphrase troppo corta → errore, nulla salvato', async () => {
    const { gestore, cifratore, insert } = costruisci()
    cifratore.inizializzaChiaveDiario.mockRejectedValue(
      new ErroreCifraturaClient({ codice: 'PASSPHRASE_NON_VALIDA', messaggio: 'Almeno 8 caratteri.' }),
    )
    await expect(gestore.crea('corta')).rejects.toThrow('Almeno 8 caratteri.')
    expect(insert).not.toHaveBeenCalled()
  })

  it('crea: se il server rifiuta, la chiave in memoria viene azzerata', async () => {
    const { gestore, cifratore } = costruisci({ erroreInserimento: true })
    await expect(gestore.crea('una-passphrase')).rejects.toBeInstanceOf(ErroreDiario)
    expect(cifratore.blocca).toHaveBeenCalled()
  })
})
