import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';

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
  it('esce dalla sessione e porta alla pagina di accesso', async () => {
    const w = mount(LayoutAreaCdf);
    await w.get('[data-testid="btn-esci"]').trigger('click');
    await flushPromises();
    expect(esci).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith('/accesso');
  });
});
