import { describe, expect, it } from 'vitest';

describe('Smoke test — System', () => {
  it('verifica il funzionamento base di Vitest (1 + 1 = 2)', () => {
    expect(1 + 1).toBe(2);
  });
});