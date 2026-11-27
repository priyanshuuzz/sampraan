/**
 * Structured TinyFish errors.
 *
 * Every failure mode of the external provider (and of our own guards) maps to
 * a stable code so the router can translate it into a safe tRPC error and the
 * audit trail can record WHY a research run failed — without ever embedding the
 * credential or the upstream response body in a client-visible message.
 */

export type TinyFishErrorCode =
  | "NOT_CONFIGURED"
  | "INVALID_INPUT"
  | "AUTHENTICATION_FAILED"
  | "FORBIDDEN"
  | "QUOTA_EXHAUSTED"
  | "RATE_LIMITED"
  | "UPSTREAM_ERROR"
  | "UPSTREAM_UNAVAILABLE"
  | "TIMEOUT"
  | "NETWORK_ERROR"
  | "INVALID_RESPONSE"
  | "RESPONSE_TOO_LARGE"
  | "BLOCKED_URL"
  | "SANITIZATION_BLOCKED";

/** Codes that may be retried safely (no state was created upstream). */
const RETRYABLE: ReadonlySet<TinyFishErrorCode> = new Set(["RATE_LIMITED", "UPSTREAM_ERROR", "UPSTREAM_UNAVAILABLE", "NETWORK_ERROR", "TIMEOUT"]);

export class TinyFishError extends Error {
  readonly code: TinyFishErrorCode;
  readonly httpStatus?: number;
  readonly correlationId?: string;
  /** Provider-suggested wait before retrying (from Retry-After), ms. */
  readonly retryAfterMs?: number;

  constructor(
    code: TinyFishErrorCode,
    message: string,
    options: { httpStatus?: number; correlationId?: string; retryAfterMs?: number; cause?: unknown } = {}
  ) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = "TinyFishError";
    this.code = code;
    this.httpStatus = options.httpStatus;
    this.correlationId = options.correlationId;
    this.retryAfterMs = options.retryAfterMs;
  }

  get retryable(): boolean {
    return RETRYABLE.has(this.code);
  }
}

export function isTinyFishError(error: unknown): error is TinyFishError {
  return error instanceof TinyFishError;
}

/** Map an upstream HTTP status onto a typed code (TinyFish error table). */
export function codeForStatus(status: number): TinyFishErrorCode {
  if (status === 400 || status === 422) return "INVALID_INPUT";
  if (status === 401) return "AUTHENTICATION_FAILED";
  if (status === 402) return "QUOTA_EXHAUSTED";
  if (status === 403) return "FORBIDDEN";
  if (status === 404) return "UPSTREAM_UNAVAILABLE";
  if (status === 429) return "RATE_LIMITED";
  if (status === 503) return "UPSTREAM_UNAVAILABLE";
  if (status >= 500) return "UPSTREAM_ERROR";
  return "UPSTREAM_ERROR";
}

/** Human-readable, secret-free summary for a stored failure reason. */
export function describeTinyFishError(error: unknown): string {
  if (isTinyFishError(error)) {
    return `${error.code}: ${error.message}`.slice(0, 480);
  }
  const message = error instanceof Error ? error.message : String(error);
  return message.slice(0, 480);
}
