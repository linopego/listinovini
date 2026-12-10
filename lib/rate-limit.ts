import "server-only";

/**
 * Limite ai tentativi di login: finestra scorrevole in memoria.
 *
 * Su Vercel ogni istanza ha la sua memoria, quindi il limite vale per istanza:
 * basta a fermare i tentativi a raffica da un singolo client, che è lo scopo qui.
 */
type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

export const LOGIN_WINDOW_MS = 15 * 60 * 1000;

function prune(now: number) {
  if (buckets.size < 1000) return;
  for (const [key, b] of buckets) if (b.resetAt <= now) buckets.delete(key);
}

/** true se la chiave ha già esaurito i tentativi nella finestra corrente. */
export function isLimited(key: string, max: number, now = Date.now()): boolean {
  const b = buckets.get(key);
  return !!b && b.resetAt > now && b.count >= max;
}

export function recordFailure(key: string, now = Date.now()) {
  prune(now);
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) buckets.set(key, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
  else b.count += 1;
}

export function clearFailures(key: string) {
  buckets.delete(key);
}
