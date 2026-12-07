<script setup lang="ts">
import { ref } from 'vue'
import Message from 'primevue/message'
import ConfermaInvioCard from '../components/confermaInvioCard.vue'
import DialogRiepilogoSegnalazione from '../components/dialogRiepilogoSegnalazione.vue'
import ModuloSegnalazioneForm from '../components/moduloSegnalazioneForm.vue'
import type { GestoreSegnalazione } from '../services/gestoreSegnalazione'
import {
  AllegatoNonConformeError,
  ErroreValidazioneSegnalazioneError,
  EventiDiarioRimossiError,
  InvioSegnalazioneFallitoError,
  type DatiModuloSegnalazione,
  type EsitoInvioSegnalazione,
  type EventoDiarioSelezionabile,
  type RiepilogoSegnalazione,
  type RisultatoValidazione,
} from '../types/segnalazione'

const props = defineProps<{
  gestoreSegnalazione: GestoreSegnalazione
  idUtente: string
  chiavePubblicaCDF: CryptoKey
  keyVersionId: string
  eventiDiario: EventoDiarioSelezionabile[]
  moduloIniziale?: DatiModuloSegnalazione
}>()

const emit = defineEmits<{
  'segnalazione-inviata': [esito: EsitoInvioSegnalazione]
  'vai-a-pratiche': []
}>()

function creaModuloVuoto(): DatiModuloSegnalazione {
  return {
    tipologia: '',
    componenteAccademica: '',
    titolo: '',
    descrizione: '',
    eventiSelezionatiIds: [],
    allegatiAggiuntivi: [],
  }
}

const modulo = ref<DatiModuloSegnalazione>(
  props.moduloIniziale ? { ...props.moduloIniziale } : creaModuloVuoto()
)
const erroriCampi = ref<RisultatoValidazione['erroriCampi']>({})
const avvisoGlobale = ref<string | null>(null)
const messaggioConfermaBozza = ref<string | null>(null)
const riepilogo = ref<RiepilogoSegnalazione | null>(null)
const mostraDialogRiepilogo = ref(false)
const esitoInvio = ref<EsitoInvioSegnalazione | null>(null)
const inInvio = ref(false)

async function onRichiediRiepilogo(): Promise<void> {
  erroriCampi.value = {}
  avvisoGlobale.value = null
  messaggioConfermaBozza.value = null

  try {
    riepilogo.value = await props.gestoreSegnalazione.preparaRiepilogo({
      idUtente: props.idUtente,
      modulo: modulo.value,
    })
    mostraDialogRiepilogo.value = true
  } catch (err) {
    gestisciErroreFlusso(err)
  }
}

async function onSalvaBozza(): Promise<void> {
  avvisoGlobale.value = null
  messaggioConfermaBozza.value = null

  try {
    const bozza = await props.gestoreSegnalazione.salvaBozza({
      idUtente: props.idUtente,
      modulo: modulo.value,
    })
    modulo.value = { ...modulo.value, idBozza: bozza.idBozza }
    messaggioConfermaBozza.value =
      'Bozza salvata in forma cifrata sul dispositivo. Nessuna notifica è stata inviata al Consigliere di Fiducia.'
  } catch {
    avvisoGlobale.value = 'Impossibile salvare la bozza in questo momento. Riprova.'
  }
}

async function onConfermaInvio(): Promise<void> {
  inInvio.value = true
  avvisoGlobale.value = null

  try {
    const esito = await props.gestoreSegnalazione.inviaSegnalazione({
      idUtente: props.idUtente,
      modulo: modulo.value,
      chiavePubblicaCDF: props.chiavePubblicaCDF,
      keyVersionId: props.keyVersionId,
    })
    mostraDialogRiepilogo.value = false
    esitoInvio.value = esito
    emit('segnalazione-inviata', esito)
  } catch (err) {
    mostraDialogRiepilogo.value = false
    gestisciErroreFlusso(err)
  } finally {
    inInvio.value = false
  }
}

function gestisciErroreFlusso(err: unknown): void {
  if (err instanceof ErroreValidazioneSegnalazioneError) {
    erroriCampi.value = err.erroriCampi
    avvisoGlobale.value = err.message
    return
  }
  if (err instanceof AllegatoNonConformeError) {
    avvisoGlobale.value = err.message
    return
  }
  if (err instanceof EventiDiarioRimossiError) {
    modulo.value = {
      ...modulo.value,
      eventiSelezionatiIds: err.eventiResiduiIds,
    }
    avvisoGlobale.value = err.message
    return
  }
  if (err instanceof InvioSegnalazioneFallitoError) {
    if (err.idBozza) {
      modulo.value = { ...modulo.value, idBozza: err.idBozza }
    }
    avvisoGlobale.value = err.message
    return
  }
  avvisoGlobale.value = 'Si è verificato un errore imprevisto. I dati del modulo sono stati preservati.'
}

function avviaNuovaSegnalazione(): void {
  esitoInvio.value = null
  riepilogo.value = null
  erroriCampi.value = {}
  avvisoGlobale.value = null
  messaggioConfermaBozza.value = null
  modulo.value = creaModuloVuoto()
}
</script>

<template>
  <main class="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6">
    <header class="flex flex-col gap-1">
      <h1 class="text-2xl font-bold text-slate-900">
        Composizione e invio segnalazione
      </h1>
      <p class="text-sm text-slate-700">
        Compila il modulo in modo riservato. Prima dell'invio potrai rivedere il riepilogo completo.
      </p>
    </header>

    <Message
      v-if="messaggioConfermaBozza"
      severity="success"
      aria-live="polite"
    >
      {{ messaggioConfermaBozza }}
    </Message>

    <ConfermaInvioCard
      v-if="esitoInvio"
      :esito="esitoInvio"
      @vai-a-pratiche="emit('vai-a-pratiche')"
      @nuova-segnalazione="avviaNuovaSegnalazione"
    />

    <ModuloSegnalazioneForm
      v-else
      v-model="modulo"
      :eventi-diario="eventiDiario"
      :errori-campi="erroriCampi"
      :avviso-globale="avvisoGlobale"
      :in-invio="inInvio"
      @richiedi-riepilogo="onRichiediRiepilogo"
      @salva-bozza="onSalvaBozza"
    />

    <DialogRiepilogoSegnalazione
      v-model:visible="mostraDialogRiepilogo"
      :riepilogo="riepilogo"
      :in-invio="inInvio"
      @annulla="mostraDialogRiepilogo = false"
      @conferma="onConfermaInvio"
    />
  </main>
</template>
