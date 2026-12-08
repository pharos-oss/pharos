<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import Button from 'primevue/button';
import Message from 'primevue/message';
import { classiBadgeStato } from '../domain/stileStatoPratica.ts';
import { ottieniStatoPratica } from '../domain/StatoPraticaState.ts';
import { etichettaEsitoPratica } from '../domain/esitoPratica';
import {
  gestorePratichePredefinito,
  invocaEdgeFunctionGet,
  type GestorePratiche,
} from '../services/GestorePratiche.ts';
import { nuoveDaPrendereInCarico } from '../services/contatoreNuovePratiche.ts';
import {
  ErroreCrittografiaHsm,
  servizioHsmPredefinito,
} from '../services/ServizioHSMKeystoreLocale.ts';
import DialogChiusuraPraticaCdf from '../components/DialogChiusuraPraticaCdf.vue';
import DialogSbloccoKeystoreCdf from '../components/DialogSbloccoKeystoreCdf.vue';
import PannelloAvanzamentoIterCdf from '../components/PannelloAvanzamentoIterCdf.vue';
import {
  gestoreAvanzamentoPredefinito,
  type GestoreAvanzamentoIter,
} from '../services/gestoreAvanzamentoIter.ts';
import type { EsitoAggiornamento } from '../types/avanzamento.ts';
import {
  ErroreChiusuraPratica,
  ErrorePresaInCarico,
  type EsitoPraticaCodice,
  type IServizioHSM,
  type KeystoreCifratoCdfDto,
  type PraticaDecifrata,
  type StatoPraticaCodice,
} from '../types/pratica.ts';

const props = withDefaults(
  defineProps<{
    gestorePratiche?: GestorePratiche;
    gestoreAvanzamento?: GestoreAvanzamentoIter;
    servizioHsm?: IServizioHSM;
    recuperaKeystoreCdf?: (keyVersionId?: string) => Promise<KeystoreCifratoCdfDto>;
  }>(),
  {
    gestorePratiche: () => gestorePratichePredefinito,
    gestoreAvanzamento: () => gestoreAvanzamentoPredefinito,
    servizioHsm: () => servizioHsmPredefinito,
    recuperaKeystoreCdf: (keyVersionId?: string) =>
      invocaEdgeFunctionGet<KeystoreCifratoCdfDto>(
        'cdf-recupera-keystore',
        keyVersionId ? { keyVersionId } : undefined,
      ),
  },
);

const route = useRoute();
const router = useRouter();

const pratica = ref<PraticaDecifrata | null>(null);
const caricamento = ref(true);
const errore = ref<string | null>(null);
const dialogSbloccoVisibile = ref(false);
const erroreSblocco = ref<string | null>(null);
const sbloccoInCorso = ref(false);
const presaInCaricoInCorso = ref(false);
const dialogChiusuraVisibile = ref(false);
const chiusuraInCorso = ref(false);
const erroreChiusura = ref<string | null>(null);
const messaggioConferma = ref<string | null>(null);
const avvisoConflitto = ref<string | null>(null);
const errorePresaInCarico = ref<string | null>(null);
/** Versione di chiave da richiedere al keystore quando la pratica usa una chiave storica. */
const versioneChiaveRichiesta = ref<string | undefined>(undefined);

const CODICI_CONFLITTO_PRESA_IN_CARICO = new Set([
  'PRATICA_GIA_PRESA_IN_CARICO',
  'PRATICA_SOLA_LETTURA',
]);

const CODICI_CONFLITTO_CHIUSURA = new Set([
  'PRATICA_SOLA_LETTURA',
  'PRATICA_NON_PRESA_IN_CARICO',
  'PRATICA_ASSEGNATA_ALTRO_CDF',
]);

const CODICI_SBLOCCO_KEYSTORE = new Set([
  'KEYSTORE_NON_SBLOCCATO',
  'VERSIONE_CHIAVE_NON_DISPONIBILE',
]);

function gestisciErroreCaricamento(err: unknown): void {
  if (!(err instanceof ErroreCrittografiaHsm)) {
    errore.value =
      'Impossibile aprire la pratica o registrare l’accesso nell’Audit Log immodificabile.';
    return;
  }

  if (CODICI_SBLOCCO_KEYSTORE.has(err.codice)) {
    versioneChiaveRichiesta.value = err.keyVersionId;
    dialogSbloccoVisibile.value = true;
    errore.value =
      'Chiave privata HSM/KMS non attiva in sessione: sblocca il keystore per decifrare il fascicolo.';
    return;
  }

  errore.value = err.message;
}

async function caricaDettaglio(dopoSblocco = false): Promise<void> {
  const idPratica = String(route.params.idPratica ?? '');
  caricamento.value = true;
  errore.value = null;

  try {
    // Dopo lo sblocco si riusa il fascicolo già scaricato: un solo accesso nell'Audit Log.
    pratica.value = dopoSblocco
      ? await props.gestorePratiche.riprovaDecifratura(idPratica)
      : await props.gestorePratiche.ottieniDettPratica(idPratica);
  } catch (err) {
    gestisciErroreCaricamento(err);
  } finally {
    caricamento.value = false;
  }
}

async function gestisciSbloccoKeystore(passphrase: string): Promise<void> {
  sbloccoInCorso.value = true;
  erroreSblocco.value = null;
  try {
    const keystore = await props.recuperaKeystoreCdf(versioneChiaveRichiesta.value);
    await props.servizioHsm.sbloccaConPassphrase(keystore, passphrase);
    dialogSbloccoVisibile.value = false;
    await caricaDettaglio(true);
  } catch (err) {
    erroreSblocco.value =
      err instanceof Error ? err.message : 'Sblocco della chiave privata non riuscito.';
  } finally {
    sbloccoInCorso.value = false;
  }
}

async function gestisciPresaInCarico(): Promise<void> {
  if (!pratica.value || presaInCaricoInCorso.value) return;

  presaInCaricoInCorso.value = true;
  messaggioConferma.value = null;
  avvisoConflitto.value = null;
  errorePresaInCarico.value = null;

  try {
    const esito = await props.gestorePratiche.prendiInCarico(
      pratica.value.id,
      pratica.value.statoCorrente,
    );
    pratica.value.statoCorrente = esito.statoCorrente;
    pratica.value.auditId = esito.auditId;
    pratica.value.cronologiaStati = [
      ...pratica.value.cronologiaStati,
      {
        id: esito.idTransizione,
        stato: esito.statoCorrente,
        dataTransizione: esito.dataTransizione,
      },
    ];
    if (nuoveDaPrendereInCarico.value > 0) {
      nuoveDaPrendereInCarico.value -= 1;
    }
    messaggioConferma.value = esito.notificaInviata
      ? 'Pratica presa in carico con successo. L’utente è stato notificato in forma riservata.'
      : 'Pratica presa in carico con successo. L’invio della notifica all’utente non è al momento disponibile.';
  } catch (err) {
    if (
      err instanceof ErrorePresaInCarico &&
      CODICI_CONFLITTO_PRESA_IN_CARICO.has(err.codice)
    ) {
      const eraNuova = ottieniStatoPratica(pratica.value.statoCorrente).isNuovaDaPrendereInCarico;
      avvisoConflitto.value = err.message;
      await caricaDettaglio();
      const ancoraNuova = ottieniStatoPratica(pratica.value.statoCorrente).isNuovaDaPrendereInCarico;
      if (eraNuova && (!ancoraNuova || errore.value !== null) && nuoveDaPrendereInCarico.value > 0) {
        nuoveDaPrendereInCarico.value -= 1;
      }
      return;
    }
    errorePresaInCarico.value =
      err instanceof Error
        ? err.message
        : 'Impossibile completare la presa in carico della pratica.';
  } finally {
    presaInCaricoInCorso.value = false;
  }
}

/** Riflette nella pagina l'esito dell'aggiornamento senza riaprire (e ri-auditare) la pratica. */
function applicaAggiornamento({ risposta, nota }: EsitoAggiornamento): void {
  if (!pratica.value) return;
  pratica.value.statoCorrente = risposta.statoCorrente;
  if (risposta.idTransizione) {
    pratica.value.cronologiaStati = [
      ...pratica.value.cronologiaStati,
      {
        id: risposta.idTransizione,
        stato: risposta.statoCorrente,
        dataTransizione: risposta.dataAggiornamento,
      },
    ];
  }
  if (nota) {
    pratica.value.noteCdf = [...(pratica.value.noteCdf ?? []), nota];
  }
}

/** Rilegge lo stato reale dopo un conflitto, senza nascondere la pagina né il messaggio mostrato. */
async function rileggiStato(): Promise<void> {
  try {
    pratica.value = await props.gestorePratiche.ottieniDettPratica(
      pratica.value?.id ?? String(route.params.idPratica ?? ''),
    );
  } catch (err) {
    gestisciErroreCaricamento(err);
  }
}

function apriSbloccoKeystore(): void {
  versioneChiaveRichiesta.value = pratica.value?.keyVersionId;
  dialogSbloccoVisibile.value = true;
}

function apriDialogChiusura(): void {
  erroreChiusura.value = null;
  messaggioConferma.value = null;
  avvisoConflitto.value = null;
  errorePresaInCarico.value = null;
  dialogChiusuraVisibile.value = true;
}

async function gestisciConfermaChiusura(payload: {
  esito: EsitoPraticaCodice;
  notaConclusiva: string;
}): Promise<void> {
  if (!pratica.value || chiusuraInCorso.value) return;

  chiusuraInCorso.value = true;
  erroreChiusura.value = null;
  messaggioConferma.value = null;
  avvisoConflitto.value = null;

  try {
    const risposta = await props.gestorePratiche.chiudiPratica({
      idPratica: pratica.value.id,
      esito: payload.esito,
      notaConclusiva: payload.notaConclusiva,
      statoAttuale: pratica.value.statoCorrente,
    });

    pratica.value.statoCorrente = risposta.statoCorrente;
    pratica.value.solaLettura = risposta.solaLettura;
    pratica.value.auditId = risposta.auditId;
    pratica.value.esitoPratica = {
      id: risposta.idEsito,
      esito: risposta.esitoPratica,
      notaConclusiva: payload.notaConclusiva.trim() || null,
      dataChiusura: risposta.dataChiusura,
    };
    pratica.value.cronologiaStati = [
      ...pratica.value.cronologiaStati,
      {
        id: risposta.idTransizione,
        stato: risposta.statoCorrente,
        dataTransizione: risposta.dataChiusura,
      },
    ];

    dialogChiusuraVisibile.value = false;
    messaggioConferma.value = risposta.notificaInviata
      ? 'Pratica chiusa formalmente in sola lettura. L’utente è stato notificato in forma riservata.'
      : 'Pratica chiusa formalmente in sola lettura. L’invio della notifica all’utente non è al momento disponibile.';
  } catch (err) {
    if (err instanceof ErroreCrittografiaHsm && CODICI_SBLOCCO_KEYSTORE.has(err.codice)) {
      dialogChiusuraVisibile.value = false;
      versioneChiaveRichiesta.value = err.keyVersionId;
      dialogSbloccoVisibile.value = true;
      return;
    }

    if (err instanceof ErroreChiusuraPratica && CODICI_CONFLITTO_CHIUSURA.has(err.codice)) {
      dialogChiusuraVisibile.value = false;
      avvisoConflitto.value = err.message;
      await caricaDettaglio();
      return;
    }

    erroreChiusura.value =
      err instanceof Error ? err.message : 'Impossibile completare la chiusura della pratica.';
  } finally {
    chiusuraInCorso.value = false;
  }
}

function formattaDataEstesa(iso: string, conOra = false): string {
  const data = new Date(iso);
  const giorno = new Intl.DateTimeFormat('it-IT', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(data);
  const [numero, mese, anno] = giorno.split(' ');
  const testo = `${numero} ${mese.charAt(0).toUpperCase()}${mese.slice(1)} ${anno}`;
  if (!conOra) return testo;
  const ora = new Intl.DateTimeFormat('it-IT', { hour: '2-digit', minute: '2-digit' }).format(data);
  return `${testo}, ${ora}`;
}

function etichettaStatoIntestazione(codice: StatoPraticaCodice): string {
  return codice === 'INVIATA' ? 'In attesa di presa in carico' : ottieniStatoPratica(codice).etichetta;
}

onMounted(caricaDettaglio);
</script>

<template>
  <main class="max-w-5xl space-y-6 px-6 py-8 lg:px-10">
    <nav aria-label="Percorso di navigazione" class="text-sm text-[#6d5bb0]">
      <ol class="flex flex-wrap items-center gap-2">
        <li>
          <button type="button" class="hover:underline" @click="router.push({ name: 'cdf-dashboard' })">
            Dashboard
          </button>
        </li>
        <li aria-hidden="true">›</li>
        <li>
          <button type="button" class="hover:underline" @click="router.push({ name: 'cdf-dashboard' })">
            Pratiche
          </button>
        </li>
        <li aria-hidden="true">›</li>
        <li class="text-slate-600" aria-current="page">{{ pratica?.codicePratica ?? '…' }}</li>
      </ol>
    </nav>

    <DialogSbloccoKeystoreCdf
      v-model:visibile="dialogSbloccoVisibile"
      :errore="erroreSblocco"
      :in-corso="sbloccoInCorso"
      @conferma-sblocco="gestisciSbloccoKeystore"
    />

    <DialogChiusuraPraticaCdf
      v-model:visibile="dialogChiusuraVisibile"
      :codice-pratica="pratica?.codicePratica ?? ''"
      :errore="erroreChiusura"
      :in-corso="chiusuraInCorso"
      @conferma-chiusura="gestisciConfermaChiusura"
    />

    <Message v-if="errore" severity="error" :closable="false" data-testid="errore-dettaglio-pratica">
      {{ errore }}
    </Message>

    <Message
      v-if="messaggioConferma"
      severity="success"
      :closable="false"
      aria-live="polite"
      data-testid="conferma-presa-in-carico"
    >
      {{ messaggioConferma }}
    </Message>

    <Message
      v-if="avvisoConflitto"
      severity="warn"
      :closable="false"
      role="alert"
      data-testid="conflitto-presa-in-carico"
    >
      {{ avvisoConflitto }}
    </Message>

    <Message
      v-if="errorePresaInCarico"
      severity="error"
      :closable="false"
      role="alert"
      data-testid="errore-presa-in-carico"
    >
      {{ errorePresaInCarico }}
    </Message>

    <div v-if="!servizioHsm.isSbloccato() && !caricamento" class="flex justify-end">
      <Button label="Sblocca chiave HSM/KMS" icon="pi pi-lock" @click="dialogSbloccoVisibile = true" />
    </div>

    <div v-if="caricamento" role="status" aria-live="polite" class="text-sm text-slate-700">
      Caricamento e decifratura E2E del fascicolo in corso...
    </div>

    <article v-else-if="pratica" class="space-y-6" data-testid="dettaglio-pratica-decifrata">
      <header class="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 class="text-4xl font-bold text-[#232f54]">Segnalazione {{ pratica.codicePratica }}</h1>
          <p class="mt-2 flex flex-wrap items-center gap-2 text-lg text-slate-700">
            Ricevuta il {{ formattaDataEstesa(pratica.dataRicezione) }} —
            <span :class="classiBadgeStato(pratica.statoCorrente)" data-testid="badge-stato-dettaglio">
              {{ etichettaStatoIntestazione(pratica.statoCorrente) }}
            </span>
          </p>
        </div>

        <div class="flex gap-3">
          <Button
            label="Esporta PDF"
            icon="pi pi-download"
            severity="secondary"
            outlined
            disabled
            title="Funzionalità disponibile con il relativo requisito (esportazione fascicolo)"
          />
          <Button
            v-if="ottieniStatoPratica(pratica.statoCorrente).isNuovaDaPrendereInCarico"
            label="Prendi in carico"
            icon="pi pi-check"
            :loading="presaInCaricoInCorso"
            :disabled="presaInCaricoInCorso"
            data-testid="btn-prendi-in-carico"
            @click="gestisciPresaInCarico"
          />
          <Button
            v-if="ottieniStatoPratica(pratica.statoCorrente).puoTransitareVerso('CHIUSA')"
            label="Chiudi pratica"
            icon="pi pi-lock"
            severity="contrast"
            :disabled="chiusuraInCorso"
            data-testid="btn-chiudi-pratica"
            @click="apriDialogChiusura"
          />
        </div>
      </header>

      <Message
        v-if="ottieniStatoPratica(pratica.statoCorrente).isSolaLettura"
        severity="info"
        :closable="false"
        data-testid="avviso-sola-lettura-cdf"
      >
        Questa pratica è {{ pratica.statoCorrente === 'CHIUSA' ? 'chiusa' : 'archiviata' }} e
        consultabile esclusivamente in sola lettura.
      </Message>

      <section
        v-if="pratica.esitoPratica"
        aria-labelledby="titolo-esito-pratica"
        class="rounded-2xl border border-[#d9d2f0] bg-white p-6 shadow-sm"
        data-testid="sezione-esito-pratica"
      >
        <h2 id="titolo-esito-pratica" class="border-b border-slate-200 pb-3 text-xl font-semibold text-[#232f54]">
          Esito della chiusura
        </h2>
        <dl class="mt-4 grid gap-6 sm:grid-cols-2">
          <div>
            <dt class="text-xs font-semibold uppercase tracking-widest text-slate-600">Esito finale</dt>
            <dd class="mt-1 text-base font-semibold text-[#232f54]" data-testid="esito-pratica-valore">
              {{ etichettaEsitoPratica(pratica.esitoPratica.esito) }}
            </dd>
          </div>
          <div>
            <dt class="text-xs font-semibold uppercase tracking-widest text-slate-600">Data chiusura</dt>
            <dd class="mt-1 text-base text-slate-900" data-testid="esito-pratica-data">
              {{ formattaDataEstesa(pratica.esitoPratica.dataChiusura, true) }}
            </dd>
          </div>
        </dl>
        <div class="mt-4">
          <p class="text-xs font-semibold uppercase tracking-widest text-slate-600">Nota conclusiva</p>
          <p
            v-if="pratica.esitoPratica.notaConclusiva"
            class="mt-2 whitespace-pre-line rounded-xl border border-slate-200 bg-[#f8f7fd] p-4 text-base text-slate-800"
            data-testid="esito-pratica-nota"
          >
            {{ pratica.esitoPratica.notaConclusiva }}
          </p>
          <p v-else class="mt-2 text-sm text-slate-600" data-testid="esito-pratica-nota-assente">
            Nessuna nota conclusiva inserita.
          </p>
        </div>
      </section>

      <section aria-labelledby="titolo-info-generali" class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 id="titolo-info-generali" class="border-b border-slate-200 pb-3 text-xl font-semibold text-[#232f54]">
          Informazioni generali
        </h2>
        <dl class="mt-4 grid gap-6 sm:grid-cols-2">
          <div>
            <dt class="text-xs font-semibold uppercase tracking-widest text-slate-600">Tipologia</dt>
            <dd class="mt-1">
              <span class="inline-block rounded-full bg-[#ece8f8] px-3 py-1 text-sm font-semibold text-[#4f3f94]">
                {{ pratica.tipologia }}
              </span>
            </dd>
          </div>
          <div>
            <dt class="text-xs font-semibold uppercase tracking-widest text-slate-600">Stato</dt>
            <dd class="mt-1">
              <span :class="classiBadgeStato(pratica.statoCorrente)">
                {{ ottieniStatoPratica(pratica.statoCorrente).etichetta }}
              </span>
            </dd>
          </div>
          <div>
            <dt class="text-xs font-semibold uppercase tracking-widest text-slate-600">Data invio</dt>
            <dd class="mt-1 text-lg text-slate-900">{{ formattaDataEstesa(pratica.dataInvio, true) }}</dd>
          </div>
          <div v-if="pratica.triageIa">
            <dt class="text-xs font-semibold uppercase tracking-widest text-slate-600">Triage IA</dt>
            <dd class="mt-1">
              <span class="inline-block rounded-full bg-[#dbeafe] px-3 py-1 text-sm font-semibold text-[#1e4f9a]">
                {{ pratica.triageIa }}
              </span>
            </dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="titolo-descrizione-fatti" class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 id="titolo-descrizione-fatti" class="border-b border-slate-200 pb-3 text-xl font-semibold text-[#232f54]">
          Descrizione dei fatti
        </h2>
        <p class="mt-4 whitespace-pre-line rounded-xl border border-slate-200 bg-[#f8f7fd] p-5 text-base leading-relaxed text-slate-800">
          {{ pratica.descrizione }}
        </p>
      </section>

      <section aria-labelledby="titolo-eventi-allegati" class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div class="flex items-center justify-between border-b border-slate-200 pb-3">
          <h2 id="titolo-eventi-allegati" class="text-xl font-semibold text-[#232f54]">
            Eventi dal Diario Evidenze
          </h2>
          <p class="text-sm text-slate-600">{{ pratica.eventiAllegati.length }} eventi allegati</p>
        </div>

        <p v-if="pratica.eventiAllegati.length === 0" class="mt-4 text-sm text-slate-600">
          Nessun evento del diario allegato a questa segnalazione.
        </p>

        <ol v-else class="mt-5 space-y-5">
          <li
            v-for="evento in pratica.eventiAllegati"
            :key="evento.id"
            class="flex gap-4"
            data-testid="evento-diario-allegato"
          >
            <span
              class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#ece8f8] text-[#6d5bb0]"
              aria-hidden="true"
            >
              <i class="pi pi-clock" />
            </span>
            <div>
              <p class="text-lg font-semibold text-slate-900">{{ evento.titolo ?? evento.luogo }}</p>
              <p v-if="evento.titolo" class="text-sm text-slate-600">Luogo: {{ evento.luogo }}</p>
              <p class="text-base text-slate-800">{{ evento.descrizione }}</p>
              <p class="mt-1 text-sm text-slate-600">
                <time :datetime="evento.dataEvento">{{ formattaDataEstesa(evento.dataEvento) }}</time>
                <template v-if="evento.oraEvento"> · {{ evento.oraEvento.slice(0, 5) }}</template>
              </p>
            </div>
          </li>
        </ol>
      </section>

      <section aria-labelledby="titolo-allegati-pratica" class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 id="titolo-allegati-pratica" class="border-b border-slate-200 pb-3 text-xl font-semibold text-[#232f54]">
          Allegati
        </h2>

        <p v-if="pratica.allegati.length === 0" class="mt-4 text-sm text-slate-600">
          Nessun allegato multimediale presente.
        </p>

        <ul v-else class="mt-4 flex flex-wrap gap-3">
          <li
            v-for="allegato in pratica.allegati"
            :key="allegato.id"
            class="flex items-center gap-2 rounded-lg border border-[#d9d2f0] bg-[#f3f0fb] px-4 py-2 text-sm font-medium text-[#4f3f94]"
            :title="`${allegato.formato} · ${Math.ceil(allegato.dimensioneByte / 1024)} KB`"
          >
            <i :class="['pi', allegato.formato.startsWith('image/') ? 'pi-image' : 'pi-file']" aria-hidden="true" />
            {{ allegato.nomeFile }}
          </li>
        </ul>
      </section>

      <section
        v-if="pratica.integrazioni.length > 0"
        aria-labelledby="titolo-integrazioni-ricevute"
        class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2
          id="titolo-integrazioni-ricevute"
          class="border-b border-slate-200 pb-3 text-xl font-semibold text-[#232f54]"
        >
          Integrazioni ricevute
        </h2>
        <article
          v-for="integrazione in pratica.integrazioni"
          :key="integrazione.id"
          class="mt-4 border-b border-slate-100 pb-4 last:border-0"
          data-testid="integrazione-ricevuta"
        >
          <p class="text-sm text-slate-600">
            <time :datetime="integrazione.dataInvio">
              {{ formattaDataEstesa(integrazione.dataInvio) }}
            </time>
          </p>
          <p v-if="integrazione.notaEsplicativa" class="mt-2 text-base text-slate-800">
            {{ integrazione.notaEsplicativa }}
          </p>
          <ul v-if="integrazione.allegati.length > 0" class="mt-3 flex flex-wrap gap-3">
            <li
              v-for="allegato in integrazione.allegati"
              :key="allegato.id"
              class="rounded-lg border border-[#d9d2f0] bg-[#f3f0fb] px-4 py-2 text-sm text-[#4f3f94]"
            >
              {{ allegato.nomeFile }}
            </li>
          </ul>
          <ul v-if="integrazione.eventiDiario.length > 0" class="mt-3 space-y-3">
            <li v-for="evento in integrazione.eventiDiario" :key="evento.id">
              <p class="font-semibold text-slate-900">
                {{ evento.titolo ?? evento.luogo }}
              </p>
              <p class="text-sm text-slate-700">{{ evento.descrizione }}</p>
              <time class="text-xs text-slate-600" :datetime="evento.dataEvento">
                {{ formattaDataEstesa(evento.dataEvento) }}
              </time>
            </li>
          </ul>
        </article>
      </section>

      <PannelloAvanzamentoIterCdf
        :pratica="pratica"
        :gestore="gestoreAvanzamento"
        @aggiornata="applicaAggiornamento"
        @ricarica="rileggiStato"
        @serve-sblocco="apriSbloccoKeystore"
      />

      <footer class="text-center text-sm text-slate-700">
        Pannello Consigliere di Fiducia · Accesso registrato nell'Audit Log
        (ID #{{ pratica.auditId }}).
      </footer>
    </article>
  </main>
</template>
