import type { BootEnvContract } from "@aivo/security";

/**
 * Boot environment contract (validated via @aivo/security assertBootEnv
 * before the server binds a port; fatal in production/staging).
 *
 * Intentionally absent (existing guards stay authoritative): COMMS_SVC_URL /
 * APP_URL (requireUrl at module import in guardian-and-pin-help.ts and
 * collaboration.ts) and NATS_URL (assertRealtimeBusReady() crashes
 * production boot when the broker is unset/unreachable). CLAMAV_HOST/PORT
 * (curriculum upload scanning) is governed by scanForMalware's honest-degrade
 * logic in lib/curriculum-storage.ts — unset/unreachable records
 * "unavailable" on the document row, never "clean".
 */
export const bootEnvContract: BootEnvContract = {
  service: "family-svc",
  vars: [
    // Care teams, consents, observations, and rewards are relational.
    { name: "DATABASE_URL", kind: "postgres-url" },
    // Signs internal calls (comms-svc dispatch, speech-buddy consent sync);
    // several routes fall back to an empty key in production otherwise.
    { name: "INTERNAL_SERVICE_KEY", kind: "secret" },
    // Presented on x-service-token to brain-svc (holiday plans, planning
    // assistant, curriculum context), curriculum-svc and integration-svc,
    // and checked on POST /internal/holiday-progress. Without it a deployed
    // pod has no credential for those calls (X9: it used to send the public
    // dev token instead), so a deploy that forgot it fails at boot.
    { name: "INTERNAL_SERVICE_TOKEN", kind: "secret" },
    // Optional integrations — validated when set.
    { name: "RECOMMENDATION_SVC_URL", kind: "url", required: false },
    { name: "SYLLABUS_S3_BUCKET", kind: "s3-bucket", required: false },
  ],
};
