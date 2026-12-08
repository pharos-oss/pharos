// Opt-in per le notifiche e-mail lato client (RF_GU_07; SDD CD_02_02: PreferenzeNotifiche).
// Di default l'utente riceve solo notifiche in-app. Il trasporto è iniettato: in produzione
// lo implementa `preferenzeSupabase`, nei test un finto.
export interface TrasportoPreferenze {
  /** `false` se l'utente non ha ancora espresso alcuna preferenza. */
  leggi(): Promise<boolean>
  imposta(emailAttiva: boolean): Promise<void>
}

export class PreferenzeNotifiche {
  #emailAttiva = false
  readonly #trasporto: TrasportoPreferenze

  constructor(trasporto: TrasportoPreferenze) {
    this.#trasporto = trasporto
  }

  get emailAttiva(): boolean { return this.#emailAttiva }

  async carica(): Promise<void> {
    this.#emailAttiva = await this.#trasporto.leggi()
  }

  async attivaEmail(): Promise<void> {
    await this.#trasporto.imposta(true)
    this.#emailAttiva = true
  }

  async disattivaEmail(): Promise<void> {
    await this.#trasporto.imposta(false)
    this.#emailAttiva = false
  }
}
