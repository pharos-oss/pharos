// =============================================================================
// docker/edge-main/index.ts
// Author: Gianmarco Raimondi
// Main router for Supabase Edge Runtime in the self-hosted Docker stack.
// Routes `/<function-name>` to the isolated worker in `/home/deno/functions/<name>`.
// =============================================================================

const NOME_FUNZIONE_REGEX = /^[a-z0-9][a-z0-9_-]*$/;

Deno.serve(async (req: Request) => {
  const url = new URL(req.url);
  const pathParts = url.pathname.split('/').filter(Boolean);
  const serviceName = pathParts[0];

  if (!serviceName || !NOME_FUNZIONE_REGEX.test(serviceName) || serviceName.startsWith('_')) {
    return Response.json(
      { codice: 'FUNZIONE_NON_TROVATA', messaggio: 'Funzione non valida o mancante.' },
      { status: 404 },
    );
  }

  const servicePath = `/home/deno/functions/${serviceName}`;
  const envVarsObj = Deno.env.toObject();
  const envVars = Object.keys(envVarsObj).map((k) => [k, envVarsObj[k]]);

  try {
    // @ts-ignore EdgeRuntime is injected globally by Supabase Edge Runtime
    const worker = await EdgeRuntime.userWorkers.create({
      servicePath,
      memoryLimitMb: 150,
      workerTimeoutMs: 60_000,
      noModuleCache: false,
      importMapPath: '/home/deno/functions/deno.json',
      envVars,
    });
    return await worker.fetch(req);
  } catch (err) {
    const messaggio = err instanceof Error ? err.message : 'Errore avvio worker.';
    return Response.json({ codice: 'ERRORE_WORKER', messaggio }, { status: 500 });
  }
});
