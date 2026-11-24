import {
  createDiscoveryClient,
  type DiscoveryRequest,
} from "@aivo/aivo-intelligence-contracts";
import { ensureFreshToken } from "@mobile/auth";
import { apiUrl, authHeaders } from "@/lib/api/wire/base";

/** Use the active native access token and role selected by the app. */
const request: DiscoveryRequest = async (path, options) => {
  if (!path.startsWith("/api/discovery/"))
    throw new Error("Invalid discovery route");
  const auth = await ensureFreshToken();
  if (auth === "signed-out")
    return {
      status: "unavailable",
      reason: "permission",
      message: "Sign in to open discovery.",
      retryable: false,
    };
  if (auth === "stale") throw new Error("Reconnect to confirm your account.");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 65000);
  try {
    const result = await fetch(apiUrl("/api/bff/assessment" + path), {
      method: options.method,
      headers: {
        ...authHeaders(),
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      credentials: "omit",
      signal: controller.signal,
      ...(options.body === undefined
        ? {}
        : { body: JSON.stringify(options.body) }),
    });
    if (result.status === 401 || result.status === 403) {
      const issue = await result.json().catch(() => null);
      if (issue?.error?.code === "COPPA_CONSENT_REQUIRED")
        return {
          status: "unavailable",
          reason: "consent",
          message:
            "A parent needs to give permission before discovery can continue.",
          retryable: false,
        };
      if (issue?.status === "unavailable" && issue.reason === "consent")
        return issue;
      return {
        status: "unavailable",
        reason: "permission",
        message: "This account cannot open this discovery record.",
        retryable: false,
      };
    }
    const response = await result.json();
    if (!result.ok && response?.status !== "unavailable")
      throw new Error("Discovery request failed");
    return response;
  } finally {
    clearTimeout(timeout);
  }
};
export const nativeDiscoveryClient = (learnerId: string) =>
  createDiscoveryClient(request, learnerId);
