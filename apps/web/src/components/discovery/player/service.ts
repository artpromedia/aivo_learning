import {
  createDiscoveryClient,
  type DiscoveryClient,
} from "@aivo/aivo-intelligence-contracts";

export function browserDiscoveryClient(learnerId: string) {
  // URL-provided identifiers are validated by the shared contract before a request.
  try {
    return createDiscoveryClient(async (path, options) => {
      // Same-origin BFF authenticates the session, forwards the tenant and checks
      // consent before collection. No credentials, reports or drafts in storage.
      const res = await fetch("/api/bff/assessment" + path, {
        method: options.method,
        credentials: "same-origin",
        cache: "no-store",
        headers:
          options.body === undefined
            ? undefined
            : { "Content-Type": "application/json" },
        body:
          options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: AbortSignal.timeout(65000),
      });
      const data = await res.json();
      if (res.ok || data?.status === "unavailable") return data;
      if (data?.error?.code === "COPPA_CONSENT_REQUIRED")
        return {
          status: "unavailable",
          reason: "consent",
          message:
            "A parent needs to give permission before discovery can continue.",
          retryable: false,
        };
      if (res.status === 401 || res.status === 403)
        return {
          status: "unavailable",
          reason: "permission",
          message: "This account cannot open this learner’s discovery.",
          retryable: false,
        };
      if (res.status === 409)
        return {
          status: "unavailable",
          reason: "conflict",
          message: "The assessment changed. Check its current status.",
          retryable: true,
        };
      throw new Error("Discovery service unavailable");
    }, learnerId);
  } catch {
    const invalid = async () =>
      ({
        status: "unavailable",
        reason: "invalid",
        message: "Choose the learner again to open discovery.",
        retryable: false,
      }) as const;
    const unavailable: DiscoveryClient = {
      state: invalid,
      start: invalid,
      answer: invalid,
      pause: invalid,
      report: invalid,
      approve: invalid,
      correct: invalid,
    };
    return unavailable;
  }
}
