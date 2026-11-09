import { z } from "zod";
import type { PendingWrite } from "./d05-write-op";

export const WRITE_RETENTION_MS = 24 * 60 * 60 * 1000;
export const WRITE_STORAGE_PREFIX = "aivo:d05-write:";
const scope = z.string().transform((value, ctx) => {
  try {
    return z
      .tuple([
        z.string().min(1),
        z.string().min(1),
        z.string().min(1),
        z.string(),
      ])
      .parse(JSON.parse(value));
  } catch {
    ctx.addIssue({ code: "custom", message: "invalid_scope" });
    return z.NEVER;
  }
});
const record = z
  .object({
    scopeKey: scope,
    method: z.enum(["POST", "PUT", "PATCH", "DELETE"]),
    path: z
      .string()
      .regex(
        /^(governance\/api\/governance\/execution\/jobs|admin\/api\/admin\/content-cms\/packs\/)/,
      ),
    body: z.unknown(),
    idempotencyKey: z.string().regex(/^[A-Za-z0-9_.:-]{16,128}$/),
    startedAt: z.string().datetime({ offset: true }),
    state: z.enum(["sending", "unknown", "failed", "confirmed", "denied"]),
  })
  .strict();
export type WriteContext = {
  operatorId: string;
  tenantId?: string;
  resourceId?: string;
  kind?: "privacy-create" | "privacy-job" | "content";
};
export function writeFamily(scopeKey: string): string[] {
  return scope.parse(scopeKey).slice(0, 3);
}
export function writeStorageKey(scopeKey: string) {
  return (
    WRITE_STORAGE_PREFIX +
    encodeURIComponent(JSON.stringify(writeFamily(scopeKey)))
  );
}
export function writeStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}
const uuid = z.string().uuid();
const createBody = z
  .object({
    tenantId: uuid,
    subjectId: uuid,
    policyId: uuid,
    operation: z.enum(["export", "erase", "retention"]),
  })
  .strict();
const jobBody = z.object({ tenantId: uuid }).strict();
const redactedBody = z
  .object({
    redacted: z.literal(true),
    sha256: z
      .string()
      .regex(/^[0-9a-f]{64}$/)
      .nullable(),
  })
  .strict();
export function safeReplayBody(
  operation: Pick<PendingWrite, "path" | "body" | "scopeKey">,
) {
  const family = writeFamily(operation.scopeKey);
  if (operation.path === "governance/api/governance/execution/jobs") {
    const body = createBody.safeParse(operation.body);
    return (
      body.success &&
      body.data.tenantId === family[1] &&
      body.data.subjectId === family[2]
    );
  }
  const match = operation.path.match(
    /^governance\/api\/governance\/execution\/jobs\/([^/]+)\/(run|cancel)$/,
  );
  const body = jobBody.safeParse(operation.body);
  return (
    !!match &&
    decodeURIComponent(match[1]) === family[2] &&
    body.success &&
    body.data.tenantId === family[1]
  );
}
export function retainedWrite(
  operation: PendingWrite,
  digest: string | null = null,
) {
  return {
    scopeKey: operation.scopeKey,
    method: operation.method,
    path: operation.path,
    body: safeReplayBody(operation)
      ? operation.body
      : { redacted: true, sha256: digest },
    idempotencyKey: operation.idempotencyKey,
    startedAt: operation.startedAt,
    state: operation.state,
  };
}
export function loadRetainedWrites(
  storage: Storage,
  context: WriteContext,
  now = Date.now(),
) {
  const matches: {
    key: string;
    operation: PendingWrite | null;
    issue: string | null;
    retryable: boolean;
  }[] = [];
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index);
    if (!key?.startsWith(WRITE_STORAGE_PREFIX)) continue;
    let family: unknown;
    try {
      family = JSON.parse(
        decodeURIComponent(key.slice(WRITE_STORAGE_PREFIX.length)),
      );
    } catch {
      continue;
    }
    if (
      !Array.isArray(family) ||
      family[0] !== context.operatorId ||
      (context.tenantId && family[1] !== context.tenantId) ||
      (context.resourceId && family[2] !== context.resourceId)
    )
      continue;
    try {
      const raw = JSON.parse(storage.getItem(key) ?? "null");
      const knownPath =
        typeof raw?.path === "string" &&
        /^(governance\/api\/governance\/execution\/jobs|admin\/api\/admin\/content-cms\/packs\/)/.test(
          raw.path,
        );
      if (
        knownPath &&
        context.kind === "privacy-create" &&
        raw.path !== "governance/api/governance/execution/jobs"
      )
        continue;
      if (
        knownPath &&
        context.kind === "privacy-job" &&
        !/^governance\/api\/governance\/execution\/jobs\/[^/]+\/(run|cancel)$/.test(
          raw.path,
        )
      )
        continue;
      if (
        knownPath &&
        context.kind === "content" &&
        !raw.path.startsWith("admin/")
      )
        continue;
      const parsed = record.parse(raw);
      if (
        JSON.stringify(parsed.scopeKey.slice(0, 3)) !== JSON.stringify(family)
      )
        throw new Error("foreign_scope");
      const operation = { ...raw, state: "unknown" } as PendingWrite;
      const age = now - Date.parse(operation.startedAt);
      const bodySafe = safeReplayBody(operation);
      if (!bodySafe && !redactedBody.safeParse(operation.body).success)
        throw new Error("unsafe_body");
      const expired = age < 0 || age > WRITE_RETENTION_MS;
      matches.push({
        key,
        operation,
        issue: expired ? "expired" : bodySafe ? null : "metadata_only",
        retryable: !expired && bodySafe,
      });
    } catch {
      matches.push({
        key,
        operation: null,
        issue: "invalid_or_foreign",
        retryable: false,
      });
    }
  }
  return matches;
}
