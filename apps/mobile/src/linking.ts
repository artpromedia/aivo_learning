/**
 * Deep-link parsing for the super-app (ADR 0020 / §24, ADR 0021). Email
 * invitations and push notifications carry links of the form:
 *   - aivo://accept-invite?token=…                       (custom scheme)
 *   - https://app.aivolearning.com/accept-invite?token=…  (universal/app link)
 *   - aivo://learner/123  /  https://app.aivolearning.com/parent/learners/123
 *   - /parent/learners/123?run=r-9#recommendations        (bare push payload)
 *
 * We parse with the WHATWG URL (available in Hermes) and fall back to a manual
 * split so a malformed link degrades to `null` rather than throwing. The handler
 * in App.tsx routes the result; acceptance is always re-validated server-side.
 *
 * The FULL link context is preserved: segments, query, AND fragment. The
 * fragment used to be discarded (`split("#")[0]`), which silently dropped
 * scroll/tab targets like "#recommendations" — it now travels in the parse
 * result and onward into the RouteIntent.
 */

/** Hosts whose https links are first-party app links. Anything else NEVER
 *  enters the in-app router — the shell hands it to the OS browser. */
export const APP_LINK_HOSTS: ReadonlySet<string> = new Set(["app.aivolearning.com"]);

export type DeepLink =
  | { kind: "accept-invite"; token: string }
  | { kind: "path"; segments: string[]; query: Record<string, string>; fragment: string | null }
  /** An absolute URL on a host we don't own — open with the OS browser. */
  | { kind: "foreign"; url: string };

function paramsToObject(search: string): Record<string, string> {
  const out: Record<string, string> = {};
  const q = search.startsWith("?") ? search.slice(1) : search;
  for (const pair of q.split("&")) {
    if (!pair) continue;
    // Split on the FIRST "=" only, so values containing "=" (returnTo URLs,
    // base64 payloads) survive intact.
    const eq = pair.indexOf("=");
    const k = eq === -1 ? pair : pair.slice(0, eq);
    const v = eq === -1 ? "" : pair.slice(eq + 1);
    if (k) out[safeDecode(k)] = safeDecode(v);
  }
  return out;
}

function safeDecode(s: string): string {
  try { return decodeURIComponent(s); } catch { return s; }
}

/** Preserve question marks inside return paths or other query values. */
function pathAndQuery(raw: string): [string, string] {
  const separator = raw.indexOf("?");
  return separator < 0 ? [raw, ""] : [raw.slice(0, separator), raw.slice(separator + 1)];
}

/** Split "…#fragment" once; the fragment is returned WITHOUT the "#". */
function splitFragment(url: string): { rest: string; fragment: string | null } {
  const hash = url.indexOf("#");
  if (hash === -1) return { rest: url, fragment: null };
  const raw = url.slice(hash + 1);
  return { rest: url.slice(0, hash), fragment: raw ? safeDecode(raw) : null };
}

// Recipient records and email nudges are routed before general navigation.
function isEmptyInvitationPath(segments: string[], query: Record<string, string>): boolean {
  const isInvitation = segments.length === 1 && segments[0] === "accept-invite";
  return isInvitation && !query.token && !query.invite && !query.email?.trim();
}

export function parseDeepLink(url: string | null | undefined): DeepLink | null {
  if (!url) return null;
  // Bare web-app paths (as carried by push payloads' `link` field, e.g.
  // "/parent/learners/123#recommendations") parse directly — no scheme/host.
  if (url.startsWith("/")) {
    const { rest, fragment } = splitFragment(url);
    const [rawPath, rawQuery] = pathAndQuery(rest);
    const segments = rawPath.split("/").filter(Boolean);
    const query = paramsToObject(rawQuery);
    if (segments.includes("accept-invite") || segments.includes("welcome")) {
      const welcomeToken = segments.includes("welcome") ? segments[segments.indexOf("welcome") + 1] : "";
      const token = query.token || welcomeToken || "";
      if (token) return { kind: "accept-invite", token };
      if (isEmptyInvitationPath(segments, query)) return null;
    }
    // Clerk-era invitation links (ADR 0022): aivo://invite/:token — token in
    // the PATH, same dedicated pre-auth surface as accept-invite.
    if (segments[0] === "invite" && segments[1]) return { kind: "accept-invite", token: segments[1] };
    return segments.length > 0 ? { kind: "path", segments, query, fragment } : null;
  }
  let path = "";
  let query: Record<string, string> = {};
  let fragment: string | null = null;
  try {
    // Normalize the custom scheme to a parseable URL (aivo://accept-invite → host=accept-invite).
    const u = new URL(url);
    // For aivo://accept-invite?token=…, the host IS the first path segment.
    // For real web origins (https universal links) the host is the SITE, not a
    // segment — and only OUR site may enter the router at all. A foreign host
    // (Stripe invoices, school sites, phishing lookalikes) is handed back for
    // the OS browser, never resolved against the app's route tables.
    const isWebOrigin = u.protocol === "http:" || u.protocol === "https:";
    if (isWebOrigin && !APP_LINK_HOSTS.has(u.host.toLowerCase())) {
      return { kind: "foreign", url };
    }
    path = (isWebOrigin ? u.pathname : `${u.host}${u.pathname}`).replace(/^\/+|\/+$/g, "");
    query = paramsToObject(u.search);
    fragment = u.hash ? safeDecode(u.hash.slice(1)) || null : null;
  } catch {
    // Manual fallback: strip fragment, then scheme, then split path?query.
    const split = splitFragment(url);
    fragment = split.fragment;
    const noScheme = split.rest.replace(/^[a-z]+:\/\//i, "");
    if (/^https?:\/\//i.test(split.rest)) {
      const host = noScheme.split(/[/?]/)[0]?.toLowerCase() ?? "";
      if (!APP_LINK_HOSTS.has(host)) return { kind: "foreign", url };
    }
    const [rawPath, rawQuery] = pathAndQuery(noScheme);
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
    if (isEmptyInvitationPath(segments, query)) return null;
  }
  // Clerk-era invitation links (ADR 0022): aivo://invite/:token and
  // https://app.aivolearning.com/invite/:token — token in the PATH.
  if (segments[0] === "invite" && segments[1]) return { kind: "accept-invite", token: segments[1] };
  if (segments.length > 0) return { kind: "path", segments, query, fragment };
  return null;
}

// General-path routing lives in routeParity.ts (resolveDeepRoute), next to the
// parity table it resolves against; App.tsx feeds it parseDeepLink's segments,
// query, fragment and source — the full RouteIntent context.
