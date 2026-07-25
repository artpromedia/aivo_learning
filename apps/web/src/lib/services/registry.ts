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
  engagement: "ENGAGEMENT_SVC_URL",
  integrations: "INTEGRATION_SVC_URL",
  i18n: "I18N_SVC_URL",
  recommendations: "RECOMMENDATION_SVC_URL",
  research: "RESEARCH_SVC_URL",
  status: "STATUS_PAGE_SVC_URL",
  reports: "REPORTS_SVC_URL",
  // Org-scoped export jobs + retention (admin remediation packet A6). The
  // district Reports & exports console rides this; data-governance-svc owns
  // generation, policy enforcement and signed downloads.
  governance: "DATA_GOVERNANCE_SVC_URL",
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
