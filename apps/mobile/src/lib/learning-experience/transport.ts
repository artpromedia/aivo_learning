import * as Crypto from "expo-crypto";
import { apiUrl, authHeaders } from "@/lib/api/wire/base";
import { boundFetch } from "@mobile/lib/boundFetch";
import { createLxTransport } from "./transportCore";
import type { LxCallInit, LxErrorKind, LxResult } from "./transportTypes";

export type { LxCallInit, LxErrorKind, LxResult } from "./transportTypes";

export function newIdempotencyKey(): string {
  return Crypto.randomUUID();
}

export const lxCall = createLxTransport({
  fetchFn: boundFetch,
  apiUrl,
  authHeaders: () => authHeaders() as Record<string, string>,
  newIdempotencyKey,
});
