export type LxErrorKind = "unavailable" | "forbidden" | "conflict" | "invalid" | "offline" | "expired";
export type LxResult<T> =
  | { ok: true; data: T }
  | { ok: false; kind: LxErrorKind; status: number | null; error: string | null; body: unknown };
export interface LxCallInit {
  method?: string;
  body?: unknown;
  idempotencyKey?: string;
  rawBody?: boolean;
  contentType?: string;
}
