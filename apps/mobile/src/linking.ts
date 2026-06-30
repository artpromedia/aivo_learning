/**
 * Deep-link parsing for the super-app (ADR 0020 / §24). Email invitations and
 * push notifications carry links of the form:
 *   - aivo://accept-invite?token=…                       (custom scheme)
 *   - https://app.aivolearning.com/accept-invite?token=…  (universal/app link)
 *   - aivo://learner/123  /  https://app.aivolearning.com/parent/learners/123
 *
 * We parse with the WHATWG URL (available in Hermes) and fall back to a manual
 * split so a malformed link degrades to `null` rather than throwing. The handler
 * in App.tsx routes the result; acceptance is always re-validated server-side.
 */
export type DeepLink =
  | { kind: "accept-invite"; token: string }
  | { kind: "path"; segments: string[]; query: Record<string, string> };

function paramsToObject(search: string): Record<string, string> {
  const out: Record<string, string> = {};
  const q = search.startsWith("?") ? search.slice(1) : search;
  for (const pair of q.split("&")) {
    if (!pair) continue;
    const [k, v = ""] = pair.split("=");
    if (k) out[decodeURIComponent(k)] = decodeURIComponent(v);
  }
  return out;
}

export function parseDeepLink(url: string | null | undefined): DeepLink | null {
  if (!url) return null;
  let path = "";
  let query: Record<string, string> = {};
  try {
    // Normalize the custom scheme to a parseable URL (aivo://accept-invite → host=accept-invite).
    const u = new URL(url);
    // For aivo://accept-invite?token=…, the host is "accept-invite" and pathname "".
    path = `${u.host}${u.pathname}`.replace(/^\/+|\/+$/g, "");
    query = paramsToObject(u.search);
  } catch {
    // Manual fallback: strip scheme, split path?query.
    const noScheme = url.replace(/^[a-z]+:\/\//i, "");
    const [rawPath, rawQuery = ""] = noScheme.split("?");
    path = rawPath.replace(/^[^/]*\//, "").replace(/^\/+|\/+$/g, ""); // drop host for https links
    if (/^aivo:/i.test(url)) path = noScheme.split("?")[0].replace(/^\/+|\/+$/g, "");
    query = paramsToObject(rawQuery);
  }

  const segments = path.split("/").filter(Boolean);
  // accept-invite may appear as host (custom scheme) or last path segment (https).
  if (segments.includes("accept-invite") || segments.includes("welcome")) {
    const welcomeToken = segments.includes("welcome") ? segments[segments.indexOf("welcome") + 1] : "";
    const token = query.token || welcomeToken || "";
    if (token) return { kind: "accept-invite", token };
  }
  if (segments.length > 0) return { kind: "path", segments, query };
  return null;
}
