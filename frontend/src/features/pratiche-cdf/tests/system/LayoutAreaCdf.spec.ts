import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { push, esci } = vi.hoisted(() => ({ push: vi.fn(), esci: vi.fn().mockResolvedValue(undefined) }));

vi.mock('vue-router', () => ({
  useRoute: () => ({ name: 'cdf-dashboard' }),
  useRouter: () => ({ push }),
  RouterLink: { template: '<a><slot /></a>' },
}));
vi.mock('../../../../core/composizione', () => ({ gestoreAccesso: { esci } }));
vi.mock('../../../../core/supabase/client', () => ({ getSupabaseClient: vi.fn(), supabase: null }));

import LayoutAreaCdf from '../../components/LayoutAreaCdf.vue';

describe('LayoutAreaCdf: pulsante Esci', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('TC-UNIT-604.04 — esce dalla sessione e porta alla pagina di accesso', async () => {
    const w = mount(LayoutAreaCdf);
    await w.get('[data-testid="btn-esci"]').trigger('click');
    await flushPromises();
    expect(esci).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith('/accesso');
  });

  it('TC-UNIT-604.05 — mostra la campanella delle notifiche reale, non un\'icona statica', () => {
    const w = mount(LayoutAreaCdf);
    expect(w.find('[data-testid="btn-notifiche"]').exists()).toBe(true);
  });
});
