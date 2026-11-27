/**
 * Per-identity throttle for research initiation.
 *
 * Research is an EXTERNAL paid/quota service, so initiation is rate limited
 * independently of the platform-wide HTTP limiter. In-process memory buckets
 * (same trade-off as `common/login-throttle.ts`): sufficient for a single
 * instance, intentionally NOT the authorization decision — the policy engine
 * still decides permission, this only bounds cost and abuse.
 */
interface Bucket {
  startedAt: number[];
}

const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const HOUR_MS = 60 * 60 * 1000;
const MAX_PER_HOUR = 12;
const MAX_TRACKED_IDENTITIES = 5_000;

const buckets = new Map<string, Bucket>();

export interface ThrottleDecision {
  allowed: boolean;
  retryAfterMs: number;
  reason?: string;
}

export function checkResearchThrottle(identityId: string, now: number = Date.now()): ThrottleDecision {
  const bucket = buckets.get(identityId) ?? { startedAt: [] };
  const recent = bucket.startedAt.filter(at => now - at < HOUR_MS);
  buckets.set(identityId, { startedAt: recent });

  const inWindow = recent.filter(at => now - at < WINDOW_MS);
  if (inWindow.length >= MAX_PER_WINDOW) {
    const oldest = Math.min(...inWindow);
    return {
      allowed: false,
      retryAfterMs: Math.max(WINDOW_MS - (now - oldest), 1_000),
      reason: `At most ${MAX_PER_WINDOW} research runs per ${WINDOW_MS / 60000} minutes`,
    };
  }
  if (recent.length >= MAX_PER_HOUR) {
    const oldest = Math.min(...recent);
    return {
      allowed: false,
      retryAfterMs: Math.max(HOUR_MS - (now - oldest), 1_000),
      reason: `At most ${MAX_PER_HOUR} research runs per hour`,
    };
  }
  return { allowed: true, retryAfterMs: 0 };
}

export function recordResearchStart(identityId: string, now: number = Date.now()): void {
  const bucket = buckets.get(identityId) ?? { startedAt: [] };
  bucket.startedAt.push(now);
  buckets.set(identityId, { startedAt: bucket.startedAt.slice(-MAX_PER_HOUR) });
  if (buckets.size > MAX_TRACKED_IDENTITIES) {
    // Bounded memory: drop the oldest insertion (Map preserves order).
    const oldestKey = buckets.keys().next().value;
    if (oldestKey !== undefined) buckets.delete(oldestKey);
  }
}

/** Test hook. */
export function resetResearchThrottle(): void {
  buckets.clear();
}
