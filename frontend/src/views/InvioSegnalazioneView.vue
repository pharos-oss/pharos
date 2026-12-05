<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import ModuloSegnalazioneForm from '../components/segnalazione/ModuloSegnalazioneForm.vue';
import DialogRiepilogoSegnalazione from '../components/segnalazione/DialogRiepilogoSegnalazione.vue';
import ConfermaInvioView from '../components/segnalazione/ConfermaInvioView.vue';
import {
  EventoTransizioneInvio,
  GestoreStatoSegnalazione,
} from '../domain/GestoreStatoSegnalazione';
import {
  GestoreSegnalazione,
  type RiepilogoSegnalazionePronto,
} from '../services/GestoreSegnalazione';
import { ArchivioOfflineLocale } from '../storage/ArchivioOfflineLocale';
import {
  StatoFlussoInvio,
  TipologiaSegnalazione,
  type ComponenteAccademica,
  type DatiComposizioneSegnalazione,
  type ErroreInvio,
  type EventoDiarioLocale,
  type Segnalazione,
  type UUID,
} from '../types/segnalazione';

interface StatoFormComposizione {
  tipologia: TipologiaSegnalazione | null;
  descrizione: string;
  eventiIds: UUID[];
  bozzaId?: UUID;
  componenteAccademica: ComponenteAccademica;
}

const props = defineProps<{
  gestoreSegnalazione: GestoreSegnalazione;
  archivioLocale: ArchivioOfflineLocale;
  componenteAccademica: ComponenteAccademica;
  bozzaIdIniziale?: UUID;
}>();

const emit = defineEmits<{
  (e: 'naviga-pratiche'): void;
}>();

const statechart: GestoreStatoSegnalazione = props.gestoreSegnalazione.statechart;

const statoCorrente = ref<StatoFlussoInvio>(statechart.stato);
const erroreCorrente = ref<ErroreInvio | null>(statechart.errore);
const riepilogoPronto = ref<RiepilogoSegnalazionePronto | null>(null);
const segnalazioneInviata = ref<Segnalazione | null>(null);
const eventiDisponibili = ref<readonly EventoDiarioLocale[]>([]);
const messaggioSalvataggioBozza = ref<string | null>(null);

const formDati = reactive<StatoFormComposizione>({
  tipologia: null,
  descrizione: '',
  eventiIds: [],
  bozzaId: props.bozzaIdIniziale,
  componenteAccademica: props.componenteAccademica,
});

const isDialogRiepilogoVisibile = computed<boolean>(
  () =>
    statoCorrente.value === StatoFlussoInvio.RIEPILOGO_INFORMATIVA ||
    statoCorrente.value === StatoFlussoInvio.CIFRATURA_E_UPLOAD ||
    statoCorrente.value === StatoFlussoInvio.INVIO_BACKEND,
);

const isInvioInCorso = computed<boolean>(
  () =>
    statoCorrente.value === StatoFlussoInvio.CIFRATURA_E_UPLOAD ||
    statoCorrente.value === StatoFlussoInvio.INVIO_BACKEND,
);

const descrizioneFaseInvio = computed<string>(() => {
  if (statoCorrente.value === StatoFlussoInvio.CIFRATURA_E_UPLOAD) {
    return 'Cifratura End-to-End dei contenuti e caricamento sicuro degli allegati in corso...';
  }
  if (statoCorrente.value === StatoFlussoInvio.INVIO_BACKEND) {
    return 'Trasmissione protetta al Consigliere di Fiducia in corso...';
  }
  return '';
});

function sincronizzaDaStatechart(): void {
  statoCorrente.value = statechart.stato;
  erroreCorrente.value = statechart.errore;
}

onMounted(async () => {
  if (props.bozzaIdIniziale) {
    const bozza = await props.archivioLocale.ottieniBozza(props.bozzaIdIniziale);
    if (bozza) {
      formDati.tipologia = bozza.tipologia;
      formDati.descrizione = bozza.descrizione;
      formDati.eventiIds = [...bozza.eventiIds];
      formDati.bozzaId = bozza.id;
    }
  }
});

function aggiornaFormDati(nuoviDati: DatiComposizioneSegnalazione): void {
  formDati.tipologia = nuoviDati.tipologia;
  formDati.descrizione = nuoviDati.descrizione;
  formDati.eventiIds = [...nuoviDati.eventiIds];
  formDati.bozzaId = nuoviDati.bozzaId;
  messaggioSalvataggioBozza.value = null;
}

async function gestisciRichiestaRiepilogo(): Promise<void> {
  messaggioSalvataggioBozza.value = null;
  const esito = await props.gestoreSegnalazione.preparaRiepilogo({
    tipologia: formDati.tipologia,
    descrizione: formDati.descrizione,
    eventiIds: formDati.eventiIds,
    bozzaId: formDati.bozzaId,
    componenteAccademica: formDati.componenteAccademica,
  });

  sincronizzaDaStatechart();

  if (esito.ok) {
    riepilogoPronto.value = esito.value;
  }
}

function gestisciTornaAModifica(): void {
  props.gestoreSegnalazione.tornaAModifica();
  sincronizzaDaStatechart();
}

async function gestisciSalvaBozza(): Promise<void> {
  const bozza = await props.gestoreSegnalazione.salvaBozzaCorrente({
    tipologia: formDati.tipologia,
    descrizione: formDati.descrizione,
    eventiIds: formDati.eventiIds,
    bozzaId: formDati.bozzaId,
    componenteAccademica: formDati.componenteAccademica,
  });

  formDati.bozzaId = bozza.id;
  messaggioSalvataggioBozza.value =
    'Bozza salvata localmente sul tuo dispositivo. Potrai riprenderla in qualsiasi momento.';
}

async function gestisciConfermaInvio(): Promise<void> {
  statoCorrente.value = StatoFlussoInvio.CIFRATURA_E_UPLOAD;

  const esito = await props.gestoreSegnalazione.inoltraSegnalazione({
    tipologia: formDati.tipologia,
    descrizione: formDati.descrizione,
    eventiIds: formDati.eventiIds,
    bozzaId: formDati.bozzaId,
    componenteAccademica: formDati.componenteAccademica,
  });

  sincronizzaDaStatechart();

  if (esito.ok) {
    segnalazioneInviata.value = esito.value;
    riepilogoPronto.value = null;
  }
}

function gestisciNuovaSegnalazione(): void {
  if (statechart.puoTransitare(EventoTransizioneInvio.NUOVA_COMPILAZIONE)) {
    statechart.transita(EventoTransizioneInvio.NUOVA_COMPILAZIONE);
  }
  formDati.tipologia = null;
  formDati.descrizione = '';
  formDati.eventiIds = [];
  formDati.bozzaId = undefined;
  segnalazioneInviata.value = null;
  riepilogoPronto.value = null;
  messaggioSalvataggioBozza.value = null;
  sincronizzaDaStatechart();
}
</script>

<template>
  <main class="mx-auto max-w-3xl px-4 py-8">
    <!-- Schermata MU_05: conferma inoltro avvenuto -->
    <ConfermaInvioView
      v-if="statoCorrente === StatoFlussoInvio.INVIATA && segnalazioneInviata"
      :segnalazione="segnalazioneInviata"
      @vai-a-pratiche="emit('naviga-pratiche')"
      @nuova-segnalazione="gestisciNuovaSegnalazione"
    />

    <!-- Schermata MU_04: composizione e modale di riepilogo -->
    <template v-else>
      <div class="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <ModuloSegnalazioneForm
          :model-value="formDati"
          :eventi-disponibili="eventiDisponibili"
          :errore-corrente="erroreCorrente"
          :is-elaborazione="statoCorrente === StatoFlussoInvio.VALIDAZIONE"
          :messaggio-salvataggio-bozza="messaggioSalvataggioBozza"
          @update:model-value="aggiornaFormDati"
          @richiedi-riepilogo="gestisciRichiestaRiepilogo"
          @salva-bozza="gestisciSalvaBozza"
        />
      </div>

      <DialogRiepilogoSegnalazione
        :visible="isDialogRiepilogoVisibile"
        :riepilogo="riepilogoPronto"
        :is-invio-in-corso="isInvioInCorso"
        :descrizione-fase-invio="descrizioneFaseInvio"
        @torna-a-modifica="gestisciTornaAModifica"
        @conferma-invio="gestisciConfermaInvio"
      />
    </template>
  </main>
</template>