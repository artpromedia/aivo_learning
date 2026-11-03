/**
 * Reads a role report is built from, fetched from family-svc WITH THE
 * CALLER'S OWN SESSION (round 2 / D2).
 *
 * A role report must show exactly what the caller's screen shows, so it is
 * built from the same family-svc reads, decided by the same canonical policy,
 * for the same principal. The bearer is used only for the duration of the
 * create request and is never stored. Nothing here retries a denial or
 * substitutes a value: a 401/403/404 is a denial (`SourceDeniedError`), any
 * other failure — timeout, 5xx, a payload that does not validate — is
 * `SourceUnavailableError`.
 */

export type FetchLike = (url: string, init: { headers: Record<string, string>; signal?: AbortSignal }) => Promise<Response>;

export class SourceDeniedError extends Error {
  constructor(readonly path: string, readonly status: number, readonly code: string | null) {
    super(`family-svc refused ${path} (${status}${code ? ` ${code}` : ""})`);
  }
}

export class SourceUnavailableError extends Error {
  constructor(readonly path: string, reason: string) {
    super(`family-svc read ${path} unavailable: ${reason}`);
  }
}

export interface FamilyReadClientOptions {
  baseUrl?: string;
  fetchImpl?: FetchLike;
  deadlineMs?: number;
}

export function familyBaseUrl(): string {
  const configured = process.env.FAMILY_SVC_URL;
  if (configured) return configured.replace(/\/+$/, "");
  if (process.env.NODE_ENV === "production") return "";
  return "http://localhost:3007";
}

export class FamilyReadClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;
  private readonly deadlineMs: number;

  constructor(opts: FamilyReadClientOptions = {}) {
    this.baseUrl = (opts.baseUrl ?? familyBaseUrl()).replace(/\/+$/, "");
    this.fetchImpl = opts.fetchImpl ?? ((url, init) => fetch(url, init));
    this.deadlineMs = opts.deadlineMs ?? 8000;
  }

  /** GET `path` as the caller; returns the validated payload and when it was read. */
  async read<T>(path: string, bearer: string, validate: (payload: unknown) => T): Promise<{ data: T; fetchedAt: string }> {
    if (!this.baseUrl) throw new SourceUnavailableError(path, "FAMILY_SVC_URL is not configured");
    let res: Response;
    try {
      res = await this.fetchImpl(`${this.baseUrl}${path}`, {
        headers: { authorization: `Bearer ${bearer}`, accept: "application/json" },
        signal: AbortSignal.timeout(this.deadlineMs),
      });
    } catch (err) {
      throw new SourceUnavailableError(path, (err as Error)?.message ?? "network error");
    }
    const fetchedAt = new Date().toISOString();
    let payload: unknown = null;
    try {
      payload = await res.json();
    } catch {
      payload = null;
    }
    if (res.status === 401 || res.status === 403 || res.status === 404) {
      const code = payload && typeof payload === "object" && typeof (payload as { code?: unknown }).code === "string"
        ? ((payload as { code: string }).code)
        : null;
      throw new SourceDeniedError(path, res.status, code);
    }
    if (!res.ok) throw new SourceUnavailableError(path, `HTTP ${res.status}`);
    try {
      return { data: validate(payload), fetchedAt };
    } catch (err) {
      throw new SourceUnavailableError(path, `invalid response shape: ${(err as Error).message}`);
    }
  }
}
