/**
 * Nonsecret diagnosis of the CLERK_METHOD_CAPABILITIES manifest a running web
 * process actually holds. resolveAuthCapabilities() (capabilities.ts) only
 * says WHETHER optional methods were withdrawn (stale_certification); this
 * names WHY — absent, malformed, unparseable timestamp, future-dated (clock
 * skew), expired, or certified against a different Clerk instance — so a
 * deployed preflight can fail on the named gate instead of "button missing"
 * (Deploy — Staging run 38675319380: J3/J12 timed out on hidden controls
 * while the provider gate was green).
 *
 * Output is metadata only: schema validity, generatedAt, age, the configured
 * age limit, per-method verdicts, the certified Frontend API host and a
 * SHA-256 digest of the raw value (never the value itself — although the
 * manifest holds no secret, the digest is what proves every replica holds
 * the SAME manifest). The hash is injected by the server route so this
 * module stays importable from the edge middleware bundle (no node:crypto).
 */
import {
  DEFAULT_MANIFEST_MAX_AGE_HOURS,
  type AuthMethodId,
  type ManifestVerdict,
} from "./capabilities";

/** Mirrors manifestIsStale(): beyond this a "future" manifest is clock drift. */
export const FUTURE_SKEW_TOLERANCE_MS = 60 * 60 * 1000;

export type ManifestStatus =
  | "absent"
  | "malformed"
  | "invalid_timestamp"
  | "future_dated"
  | "expired"
  | "wrong_instance"
  | "valid";

export interface ManifestDiagnosis {
  status: ManifestStatus;
  schemaValid: boolean;
  generatedAt: string | null;
  ageHours: number | null;
  maxAgeHours: number;
  /** Hours left before the resolver withdraws optional methods (negative once expired). */
  hoursUntilExpiry: number | null;
  frontendApi: string | null;
  /** The Frontend API host this process's publishable key belongs to. */
  expectedFrontendApi: string | null;
  methods: Partial<Record<AuthMethodId, ManifestVerdict>> | null;
  digest: string | null;
}

export interface DiagnosisInputs {
  manifestJson: string | null | undefined;
  expectedFrontendApi?: string | null;
  maxAgeHours?: number;
  nowMs?: number;
  /** Hex SHA-256 of the raw manifest (server route supplies node:crypto). */
  sha256Hex?: (raw: string) => string;
}

const round = (n: number) => Math.round(n * 100) / 100;

export function diagnoseCapabilityManifest(inputs: DiagnosisInputs): ManifestDiagnosis {
  const maxAgeHours = inputs.maxAgeHours ?? DEFAULT_MANIFEST_MAX_AGE_HOURS;
  const nowMs = inputs.nowMs ?? Date.now();
  const expectedFrontendApi = inputs.expectedFrontendApi?.trim().toLowerCase() || null;
  const raw = inputs.manifestJson ?? null;
  const base: ManifestDiagnosis = {
    status: "absent",
    schemaValid: false,
    generatedAt: null,
    ageHours: null,
    maxAgeHours,
    hoursUntilExpiry: null,
    frontendApi: null,
    expectedFrontendApi,
    methods: null,
    digest: null,
  };
  if (raw == null || raw.trim() === "") return base;
  base.digest = inputs.sha256Hex ? `sha256:${inputs.sha256Hex(raw)}` : null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ...base, status: "malformed" };
  }
  const m = parsed as { schema?: unknown; generatedAt?: unknown; methods?: unknown; frontendApi?: unknown };
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    m.schema !== 1 ||
    typeof m.generatedAt !== "string" ||
    typeof m.methods !== "object" ||
    m.methods === null
  ) {
    return { ...base, status: "malformed" };
  }
  const frontendApi = typeof m.frontendApi === "string" ? m.frontendApi.trim().toLowerCase() : null;
  const out: ManifestDiagnosis = {
    ...base,
    schemaValid: true,
    generatedAt: m.generatedAt,
    frontendApi,
    methods: m.methods as Partial<Record<AuthMethodId, ManifestVerdict>>,
  };
  const generated = Date.parse(m.generatedAt);
  if (Number.isNaN(generated)) return { ...out, status: "invalid_timestamp" };
  const ageMs = nowMs - generated;
  out.ageHours = round(ageMs / 3_600_000);
  out.hoursUntilExpiry = round(maxAgeHours - ageMs / 3_600_000);
  if (-ageMs > FUTURE_SKEW_TOLERANCE_MS) return { ...out, status: "future_dated" };
  if (ageMs > maxAgeHours * 3_600_000) return { ...out, status: "expired" };
  if (expectedFrontendApi && frontendApi !== expectedFrontendApi) {
    return { ...out, status: "wrong_instance" };
  }
  return { ...out, status: "valid" };
}
