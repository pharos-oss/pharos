<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import Button from 'primevue/button';
import Message from 'primevue/message';
import Tag from 'primevue/tag';
import type { IServizioHSM, KeystoreCifratoCdfDto } from '../../../core/crypto/IServizioHSM';
import {
  ErroreCrittografiaHsm,
  servizioHsmPredefinito,
} from '../../../core/crypto/ServizioHSMKeystoreLocale';
import { invocaEdgeFunctionGet } from '../../../core/supabase/client';
import DialogSbloccoKeystoreCdf from '../components/DialogSbloccoKeystoreCdf.vue';
import { ottieniStatoPratica } from '../domain/StatoPraticaState';
import { gestorePratichePredefinito, type GestorePratiche } from '../services/GestorePratiche';
import type { PraticaDecifrata } from '../types/pratica';

const props = withDefaults(
  defineProps<{
    gestorePratiche?: GestorePratiche;
    servizioHsm?: IServizioHSM;
    recuperaKeystoreCdf?: () => Promise<KeystoreCifratoCdfDto>;
  }>(),
  {
    gestorePratiche: () => gestorePratichePredefinito,
    servizioHsm: () => servizioHsmPredefinito,
    recuperaKeystoreCdf: () => invocaEdgeFunctionGet<KeystoreCifratoCdfDto>('cdf-keystore-get'),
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
    dialogSbloccoVisibile.value = true;
    errore.value =
      'Chiave privata HSM/KMS non attiva in sessione: sblocca il keystore per decifrare il fascicolo.';
    return;
  }

  errore.value = err.message;
}

async function caricaDettaglio(): Promise<void> {
  const idPratica = String(route.params.idPratica ?? '');
  caricamento.value = true;
  errore.value = null;

  try {
    pratica.value = await props.gestorePratiche.ottieniDettPratica(idPratica);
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
    const keystore = await props.recuperaKeystoreCdf();
    await props.servizioHsm.sbloccaConPassphrase(keystore, passphrase);
    dialogSbloccoVisibile.value = false;
    await caricaDettaglio();
  } catch (err) {
    erroreSblocco.value =
      err instanceof Error ? err.message : 'Sblocco della chiave privata non riuscito.';
  } finally {
    sbloccoInCorso.value = false;
  }
}

onMounted(caricaDettaglio);
</script>

<template>
  <main class="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <Button
        label="Torna alla Dashboard"
        severity="secondary"
        outlined
        @click="router.push({ name: 'cdf-dashboard' })"
      />
      <Button
        v-if="!servizioHsm.isSbloccato()"
        label="Sblocca chiave HSM/KMS"
        @click="dialogSbloccoVisibile = true"
      />
    </div>

    <DialogSbloccoKeystoreCdf
      v-model:visibile="dialogSbloccoVisibile"
      :errore="erroreSblocco"
      :in-corso="sbloccoInCorso"
      @conferma-sblocco="gestisciSbloccoKeystore"
    />

    <Message v-if="errore" severity="error" :closable="false" data-testid="errore-dettaglio-pratica">
      {{ errore }}
    </Message>

    <div v-if="caricamento" role="status" aria-live="polite" class="text-sm text-slate-700">
      Caricamento e decifratura E2E del fascicolo in corso...
    </div>

    <article v-else-if="pratica" class="space-y-6" data-testid="dettaglio-pratica-decifrata">
      <header class="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <p class="font-mono text-xs text-slate-600">Audit ID #{{ pratica.auditId }}</p>
          <h1 class="text-2xl font-bold text-slate-900">
            Segnalazione {{ pratica.codicePratica }}
          </h1>
          <p class="mt-1 text-sm text-slate-700">
            Tipologia: <strong>{{ pratica.tipologia }}</strong> · Ricevuta il
            {{ new Date(pratica.dataRicezione).toLocaleString('it-IT') }}
          </p>
        </div>

        <Tag
          :value="ottieniStatoPratica(pratica.statoCorrente).etichetta"
          :severity="ottieniStatoPratica(pratica.statoCorrente).severitaBadge"
        />
      </header>

      <section aria-labelledby="titolo-descrizione-fatti" class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 id="titolo-descrizione-fatti" class="text-lg font-semibold text-slate-900">
          Descrizione dei fatti
        </h2>
        <p class="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-800">
          {{ pratica.descrizione }}
        </p>
      </section>

      <section aria-labelledby="titolo-eventi-allegati" class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 id="titolo-eventi-allegati" class="text-lg font-semibold text-slate-900">
          Eventi dal Diario Evidenze (ordine cronologico)
        </h2>

        <p v-if="pratica.eventiAllegati.length === 0" class="mt-3 text-sm text-slate-600">
          Nessun evento del diario allegato a questa segnalazione.
        </p>

        <ol v-else class="mt-4 space-y-4">
          <li
            v-for="evento in pratica.eventiAllegati"
            :key="evento.id"
            class="rounded-lg border border-slate-200 bg-slate-50 p-4"
            data-testid="evento-diario-allegato"
          >
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span>
                Data evento: <strong>{{ evento.dataEvento }}</strong>
                <template v-if="evento.oraEvento"> alle {{ evento.oraEvento }}</template>
                · Luogo: <strong>{{ evento.luogo }}</strong>
              </span>
              <span>
                Inserito nel diario il {{ new Date(evento.dataInserimento).toLocaleString('it-IT') }}
              </span>
            </div>
            <p class="mt-2 text-sm text-slate-900">{{ evento.descrizione }}</p>
          </li>
        </ol>
      </section>

      <section aria-labelledby="titolo-allegati-pratica" class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 id="titolo-allegati-pratica" class="text-lg font-semibold text-slate-900">
          Allegati probatori cifrati ({{ pratica.allegati.length }})
        </h2>

        <p v-if="pratica.allegati.length === 0" class="mt-3 text-sm text-slate-600">
          Nessun allegato multimediale presente.
        </p>

        <ul v-else class="mt-3 divide-y divide-slate-200">
          <li
            v-for="allegato in pratica.allegati"
            :key="allegato.id"
            class="flex items-center justify-between py-2.5 text-sm"
          >
            <span class="font-medium text-slate-900">{{ allegato.nomeFile }}</span>
            <span class="text-xs text-slate-600">
              {{ allegato.formato }} · {{ Math.ceil(allegato.dimensioneByte / 1024) }} KB
            </span>
          </li>
        </ul>
      </section>
    </article>
  </main>
</template>
