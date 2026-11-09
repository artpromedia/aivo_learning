/**
 * Platform service registry (§13). The control plane may reach ONLY these
 * backend namespaces. The `admin` key resolves to admin-svc, where the
 * `/api/platform-admin/**` routes live; org-only services are intentionally
 * absent so a platform page cannot call a district/school endpoint by mistake.
 */
const SERVICE_ENV: Record<string, string> = {
  admin: "ADMIN_SVC_URL",
  audit: "AUDIT_SVC_URL",
  billing: "BILLING_SVC_URL",
  family: "FAMILY_SVC_URL",
  identity: "IDENTITY_SVC_URL",
  // Export jobs + retention (packet A6). The Exports console rides this;
  // data-governance-svc owns generation, policy enforcement and signed
  // downloads so no PII ever streams through the control plane itself.
  governance: "DATA_GOVERNANCE_SVC_URL",
  // Baseline & Generation health (ADR 0014, board 1i): read-only operational
  // reads — /metrics (Prometheus text) and the internal outbox-backlog
  // endpoints. No learner/family detail crosses this boundary; the console
  // renders counts and enum states only.
  assessment: "ASSESSMENT_SVC_URL",
  learning: "LEARNING_SVC_URL",
  // Model-plane readiness read model (C2C-003): read-only matrix composed
  // from the same deployment bindings the inference gateway enforces. No
  // learner data crosses this boundary — model ids, stages, digests only.
  "model-serving": "MODEL_SERVING_SVC_URL",
  // Tutor Agent Operations (design program Phase 5): tutor-svc's platform-
  // operator ops surface — the 14-tutor readiness matrix, pause/resume/kill/
  // restore controls, and SANITISED decision-trace reads. tutor-svc strips
  // rationale/action payloads server-side; no learner content crosses here.
  tutor: "TUTOR_SVC_URL",
  // Public status page operations (WS5): status-page-svc's component /
  // incident / maintenance store — the single status source the public page
  // renders. Mutations are PLATFORM_ADMIN-gated by the service itself.
  status: "STATUS_PAGE_SVC_URL",
  // LMS provider registry (CC-01/D01): integration-svc's PLATFORM_ADMIN
  // /api/platform/providers lifecycle — versioned definitions, durable test
  // receipts, publish impact. No tenant learner/course content crosses this
  // boundary; the service itself enforces the platform role.
  integration: "INTEGRATION_SVC_URL",
};

export function isAllowedService(svc: string): boolean {
  return Object.prototype.hasOwnProperty.call(SERVICE_ENV, svc);
}

export function serviceBaseUrl(svc: string): string | null {
  const key = SERVICE_ENV[svc];
  if (!key) return null;
  const raw = process.env[key];
  return raw ? raw.replace(/\/$/, "") : null;
}

/** Sanitise path segments (no traversal) and rebuild a safe upstream URL. */
export function buildUpstreamUrl(base: string, segments: string[], search: string): string {
  const safe = segments
    .filter((s) => s && s !== "." && s !== "..")
    .map((s) => encodeURIComponent(s))
    .join("/");
  return `${base}/${safe}${search}`;
}
