/**
 * Migrated-backend service registry (M4 wiring).
 *
 * Maps a short service key → the base URL of the migrated microservice, read from env.
 * The frontend never calls a service directly; it calls the BFF proxy at
 * `/api/bff/<svc>/<path>` (see app/api/bff/[svc]/[...path]/route.ts), which adds auth/tenant
 * and forwards here. When a service URL is unset, the BFF returns a clear 503 — so the app keeps
 * working on its in-process PGlite backend until each surface is explicitly flipped over.
 *
 * Service dirs in services/* ↔ key here ↔ OpenAPI spec in packages/api-client/openapi/<svc>.json.
 */
export const SERVICE_ENV: Record<string, string> = {
  identity: "IDENTITY_SVC_URL",
  family: "FAMILY_SVC_URL",
  admin: "ADMIN_SVC_URL",
  billing: "BILLING_SVC_URL",
  comms: "COMMS_SVC_URL",
  tutor: "TUTOR_SVC_URL",
  learning: "LEARNING_SVC_URL",
  assessment: "ASSESSMENT_SVC_URL",
  // Canonical Brain Clone owner (durable jobs, generated revisions, validation,
  // review state, active approved revision). BRAIN_SVC_URL has been in
  // aivo-svc-urls all along, but this registry never exposed the key — so the
  // BFF could not reach brain-svc at all and web onboarding grew its own
  // web-local brain_states path plus a best-effort family-svc approval upsert
  // to compensate. Registering it here is the prerequisite for retiring that
  // duplicate write path (see docs/adr/0012-brain-clone-canonical-ownership.md).
  brain: "BRAIN_SVC_URL",
  engagement: "ENGAGEMENT_SVC_URL",
  integrations: "INTEGRATION_SVC_URL",
  // Companion practice sessions (Classroom Sync, ADR 0044): homework-svc owns
  // POST /api/homework-sessions {learnerId, subject, sourceItemId} and the
  // step engine behind it. Without this key the BFF cannot reach the service
  // and companion launch would 503 despite the backend existing.
  homework: "HOMEWORK_SVC_URL",
  i18n: "I18N_SVC_URL",
  recommendations: "RECOMMENDATION_SVC_URL",
  research: "RESEARCH_SVC_URL",
  status: "STATUS_PAGE_SVC_URL",
  reports: "REPORTS_SVC_URL",
  // Org-scoped export jobs + retention (admin remediation packet A6). The
  // district Reports & exports console rides this; data-governance-svc owns
  // generation, policy enforcement and signed downloads.
  governance: "DATA_GOVERNANCE_SVC_URL",
  // District tenant settings (FX-backend §29.7, FX11 item 1): the district's
  // student-data basis at /api/lms/student-data-consent. TENANT_SVC_URL is
  // already in aivo-svc-urls (infra/k8s/web/base/svc-urls-configmap.yaml).
  tenant: "TENANT_SVC_URL",
  // Canonical IEP legal record + governed IEP Agent (district SPED
  // platform). NOT the same store as apps/web's own legacy Living IEP
  // tables (server/services/iep/*) — iep-svc is the sole writer of the
  // canonical `sped_iep_*` schema. Reached ONLY through the dedicated,
  // flag-gated proxy at app/api/iep-canonical/[...path]/route.ts (never the
  // generic `/api/bff/iepCanonical/*`), so every call is gated by
  // `iep_canonical_cutover` before this URL is ever touched.
  iepCanonical: "IEP_SVC_URL",
};

export type ServiceKey = keyof typeof SERVICE_ENV;

/** Resolve a service's base URL from env, or null when unconfigured (→ BFF 503, PGlite stays). */
export function serviceBaseUrl(svc: string): string | null {
  const envKey = SERVICE_ENV[svc];
  if (!envKey) return null;
  const url = process.env[envKey];
  return url && url.trim() ? url.replace(/\/+$/, "") : null;
}

/** Build the upstream URL for a proxied request: base + /path + ?query. Guards path traversal. */
export function buildUpstreamUrl(base: string, segments: string[], search: string): string {
  const safe = segments
    .filter((s) => s && s !== "." && s !== "..")
    .map((s) => encodeURIComponent(s))
    .join("/");
  return `${base}/${safe}${search || ""}`;
}
