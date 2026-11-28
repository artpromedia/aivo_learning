import type { BootEnvContract } from "@aivo/security";
import {
  isRegisteredProvider,
  registeredProviderIds,
} from "./services/provider-registry.js";
import {
  checkInClusterModelEndpoint,
  HANDWRITING_MODEL_URL_ENV,
  HANDWRITING_PROVIDER_ENV,
  HANDWRITING_PROVIDER_MODES,
  HANDWRITING_QUALIFICATION_ENV,
  HANDWRITING_TIMEOUT_ENV,
} from "./services/handwriting-provider.js";

/**
 * Boot environment contract (validated via @aivo/security assertBootEnv
 * before the server binds a port; fatal in production/staging).
 */
export const bootEnvContract: BootEnvContract = {
  service: "math-recognizer-svc",
  vars: [
    // Peer services present this shared token on /api/math-recognizer/*;
    // when unset in production every request 503s (fail-closed), so surface
    // the misconfiguration at boot instead.
    { name: "INTERNAL_SERVICE_TOKEN", kind: "secret" },
    // Provider selection seam. Optional (unset = the deterministic
    // rule-based fallback); a typo'd/unregistered provider would 503 every
    // recognize call, so fail the deploy at boot instead.
    {
      name: "MATH_RECOGNIZER_PROVIDER",
      kind: "string",
      required: false,
      validate: (value) =>
        isRegisteredProvider(value)
          ? null
          : `MATH_RECOGNIZER_PROVIDER="${value}" is not a registered provider ` +
            `(registered: ${registeredProviderIds().join(", ")})`,
    },
    // Owned handwriting reader slot (LJ-D6). Off unless set to "owned";
    // runbook: docs/runbooks/owned-handwriting-reader.md. The cross-variable
    // rule (owned needs a model URL and a qualification id) is
    // handwritingBootProblems(), asserted next to this contract in index.ts.
    {
      name: HANDWRITING_PROVIDER_ENV,
      kind: "string",
      required: false,
      validate: (value) =>
        (HANDWRITING_PROVIDER_MODES as readonly string[]).includes(value.trim().toLowerCase())
          ? null
          : `${HANDWRITING_PROVIDER_ENV}="${value}" must be one of ${HANDWRITING_PROVIDER_MODES.join(", ")}`,
    },
    {
      name: HANDWRITING_MODEL_URL_ENV,
      kind: "url",
      required: false,
      // Hosted endpoints are refused at boot, not only per request.
      validate: (value) => {
        const check = checkInClusterModelEndpoint(value, process.env.NODE_ENV);
        return check.ok ? null : check.detail;
      },
    },
    { name: HANDWRITING_QUALIFICATION_ENV, kind: "string", required: false },
    { name: HANDWRITING_TIMEOUT_ENV, kind: "integer", required: false },
  ],
};
