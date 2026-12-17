/** Polite HTTP fetch with retry/backoff and per-host pacing. */
const lastHit = new Map<string, number>();

export async function politeFetch(
  url: string,
  opts: { delayMs?: number; retries?: number } = {},
): Promise<Response> {
  const delayMs = opts.delayMs ?? 1000;
  const retries = opts.retries ?? 3;

  for (let attempt = 0; ; attempt++) {
    // per-host pacing
    const host = new URL(url).host;
    const last = lastHit.get(host) ?? 0;
    const wait = last + delayMs - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastHit.set(host, Date.now());

    try {
      const res = await fetch(url, {
        headers: { "user-agent": "Mozilla/5.0 (compatible; TBDE/0.1; research)" },
        signal: AbortSignal.timeout(20_000),
      });
      if (res.status === 429 || res.status >= 500) {
        if (attempt >= retries) return res;
        await sleep(backoff(attempt));
        continue;
      }
      return res;
    } catch (err) {
      if (attempt >= retries) throw err;
      await sleep(backoff(attempt));
    }
  }
}

function backoff(attempt: number): number {
  return Math.min(2 ** attempt * 2000, 60_000);
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
