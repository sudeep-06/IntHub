/**
 * Container healthcheck for the API service: readiness must reflect real
 * dependency state (PostgreSQL reachable). Exit 0 = healthy, 1 = unhealthy.
 * Uses only the standard fetch API — no app imports, so it cannot hang on
 * application bootstrap.
 */
const port = process.env.INTHUB_PORT ?? process.env.PORT ?? '4000';
const host = process.env.HEALTHCHECK_HOST ?? '127.0.0.1';

try {
  const response = await fetch(`http://${host}:${port}/api/v1/health/ready`, {
    signal: AbortSignal.timeout(5000),
  });
  if (response.ok) {
    console.log('healthy');
    process.exit(0);
  }
  console.error(`unhealthy: readiness returned ${response.status}`);
  process.exit(1);
} catch (err) {
  console.error(`unhealthy: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
