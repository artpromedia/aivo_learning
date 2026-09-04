import type { BootEnvContract } from "@aivo/security";
import {
  isRegisteredProvider,
  registeredProviderIds,
} from "./services/provider-registry.js";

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
  ],
};
