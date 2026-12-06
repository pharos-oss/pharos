Deno.test('Smoke test — Edge Functions runtime Deno attivo', () => {
  const somma = 1 + 1;
  if (somma !== 2) {
    throw new Error(`Atteso 2, ottenuto ${somma}`);
  }
});