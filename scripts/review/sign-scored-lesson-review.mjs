#!/usr/bin/env node
/**
 * Record ONE reviewer's decision on ONE scored lesson, from a terminal.
 *
 *   node scripts/review/sign-scored-lesson-review.mjs            sign a decision
 *   node scripts/review/sign-scored-lesson-review.mjs --status   read what is on record (changes nothing)
 *   node scripts/review/sign-scored-lesson-review.mjs --dry-run  every step except the send
 *   node scripts/review/sign-scored-lesson-review.mjs --export --environment <name>
 *                                                                write what is on record to the work order's input
 *   ... --console <url> [--console-host <host>]                  sign in through the platform console instead of pasting a token
 *
 * What it is. A front end to the existing review route
 * (`POST /api/learning/content-reviews`). The route accepts a decision only
 * from a signed-in platform admin who IS the reviewer (reviewer identity,
 * migration 0451): the account must be bound to an active entry in the
 * reviewer registry that holds the qualification claimed, and the route
 * records the registry's name and qualification detail for it. It binds the
 * decision to the lesson's current version and digest, keeps one approval
 * per person per digest, and writes the audit event. This script adds
 * nothing to that record and bypasses none of it.
 *
 * Who runs it. The reviewer, signed in as themselves. It never records a
 * decision for someone else and never registers anyone: a reviewer is
 * registered, bound to their own account, by another platform admin
 * (`POST /api/learning/content-reviewers`). When the signed-in account is not
 * a registered, active reviewer holding a qualification the chosen role
 * takes (and, for a subject role, registered for the subject), it says so
 * and sends nothing.
 *
 * What it never does. It supplies no qualification, no decision and no
 * date: each is typed by the reviewer at the keyboard, and nothing is sent
 * until they type SIGN. It holds no credential: the reviewer's access token
 * comes from a hidden prompt (or `AIVO_ADMIN_TOKEN`) and is never written
 * anywhere. Access tokens are short-lived; when the token
 * has expired or is refused by the time of sending, the command asks for a
 * fresh one and keeps every answer already typed.
 *
 * Where the token comes from. A deployed browser never holds the bare token:
 * it sits inside the signed session cookie (`aivo_platform_session` on the
 * platform console, `aivo_session` on the web app). Either cookie's value can
 * be pasted at the hidden prompt and the token is read from it; a View As
 * session is refused, because its token is the impersonated user's. Or, with
 * `--console <url> [--console-host <host>]`, the command signs the admin in
 * through the console's own login and MFA routes (email, password and code
 * typed here; the console and identity-svc apply every check they apply in a
 * browser). The token is held in memory only and expires on its own; a
 * passkey second factor cannot be completed in a terminal, but a recovery
 * code can.
 *
 * Two checks before a decision can be sent:
 *   - the environment's digest for the lesson equals the digest in this
 *     checkout's review packet, so the wording the reviewer read is the
 *     wording that will be served;
 *   - the person types the first eight characters of the fingerprint printed
 *     on the reviewer's packet page. While signing, the command never prints
 *     a fingerprint before that check, so it can only come from the page.
 *
 * Corrections. The route keeps each reviewer's latest decision for a version
 * (by signing date, then by when it was recorded) and nothing can be
 * withdrawn. The request id is derived from every answer: an identical rerun
 * is the same record, and a rerun with corrected answers records a new
 * decision that replaces the earlier one, except that a second APPROVAL of
 * the same digest is refused (409 reviewer_already_approved). A date later
 * than the true one cannot be replaced that way, so it is typed twice.
 *
 * `--export` reads the same status route and writes
 * `docs/curriculum/k12-7/scored-lesson-review-record.json`, the one file
 * through which a recorded review reaches the objective work order. It
 * carries versions, digests, groups and dates, and no reviewer name or id.
 * The record is marked `deployed` only when the URL is https, names a DNS
 * host that is not a local or internal name, and that host resolves only to
 * public addresses. Anything else is marked `local`, with the reason, and the
 * work order does not count it: only a deployed environment's record is a
 * review of record.
 *
 * Environment: AIVO_API_URL (base URL of the API that fronts learning-svc),
 * AIVO_ADMIN_TOKEN (the reviewer's own platform-admin access token; prefer the
 * hidden prompt), AIVO_CONSOLE_URL / AIVO_CONSOLE_HOST (same as --console /
 * --console-host). Node 22 or later (the repository's `engines`), no dependencies.
 */
import { createHash } from "node:crypto";
import { lookup } from "node:dns/promises";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import { dirname, isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline";
import { SCORED_REVIEW_RECORD_KIND as RECORD_KIND, SCORED_REVIEW_RECORD_PATH as RECORD_PATH } from "../curriculum/k12-7-delivery.mjs";

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const PACKET = "docs/learning-experience/content-review-packet.md";
const KIND = "scored_lesson_forms";
const ITEMS_PATH = "/api/learning/content-reviews/items";
const EXPORT = process.argv.includes("--export");
const STATUS_ONLY = process.argv.includes("--status") || EXPORT;
const DRY_RUN = process.argv.includes("--dry-run");
const argValue = (flag) => {
  const i = process.argv.indexOf(flag);
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : null;
};

// ── Pure helpers (exported for the tests) ─────────────────────────────────

/** The packet's own number, version and digest for every item of the kind. */
export function packetItems(markdown, kind = KIND) {
  const out = new Map();
  let number = null;
  for (const line of markdown.split("\n")) {
    const heading = /^## (\d+)\. /.exec(line);
    if (heading) number = Number(heading[1]);
    const m = /^`([a-z_]+)` · key `([^`]+)` · version (\d+) · fingerprint `([0-9a-f]{64})`/.exec(line);
    if (m && m[1] === kind) out.set(m[2], { number, version: Number(m[3]), digest: m[4] });
  }
  return out;
}

/** A short hash of every typed answer and the content it is bound to. */
export function answersDigest(item, typed) {
  const canonical = JSON.stringify([
    item.kind, item.key, item.version, item.digest,
    typed.reviewerId.trim(), typed.reviewerName.trim(), typed.qualification, typed.qualificationDetail.trim(),
    typed.decision, (typed.notes ?? "").trim(), typed.standardsChecked ?? [], typed.day,
  ]);
  return createHash("sha256").update(canonical).digest("hex").slice(0, 12);
}

/**
 * A request id the route accepts. It carries the answers digest and a short
 * hash of the reviewer's decision it follows (`first` when there is none), so
 * the same answers typed after a different decision are a new request rather
 * than a replay of an older, superseded one. The tail is never truncated away.
 */
export function clientRequestIdFor({ key, version, reviewerId, decision, day, answers, after }) {
  if (!/^[0-9a-f]{12}$/.test(answers ?? "")) throw new Error("a request id needs the 12-character answers digest");
  if (!/^(?:[0-9a-f]{8}|first)$/.test(after ?? "")) throw new Error("a request id needs the decision it follows, or first");
  const who = reviewerId.trim().toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48);
  const tail = `-${decision === "approved" ? "approved" : "changes"}-${day.replaceAll("-", "")}-${answers}-${after}`;
  return `review-${key}-v${version}-${who}`.slice(0, 128 - tail.length) + tail;
}

/** The answers digest inside a request id this command made (with or without the follows part), or null. */
export function answersOfRequestId(id) {
  return /-(?:approved|changes)-\d{8}-([0-9a-f]{12})(?:-(?:[0-9a-f]{8}|first))?$/.exec(typeof id === "string" ? id : "")?.[1] ?? null;
}

const NO_LATEST_DECISIONS = "this environment does not report each reviewer's latest decision, so a repeated decision cannot be told from a superseded one. Its build predates this command; nothing was sent.";

/**
 * The request id for this decision, from each reviewer's latest decision on
 * record for the item's digest. When that latest decision carries these exact
 * answers, its id is reused, so a retry replays it and adds nothing. Otherwise
 * the id is new and names the decision it follows, so it is recorded and, being
 * the newest, becomes the reviewer's decision of record.
 */
export function requestIdFor(item, typed, latestDecisions = item.latestDecisions) {
  if (!Array.isArray(latestDecisions)) throw new Error(NO_LATEST_DECISIONS);
  const answers = answersDigest(item, typed);
  const latest = latestDecisions.find((d) => d?.reviewerId === typed.reviewerId.trim()) ?? null;
  if (latest && latest.decision === typed.decision && answersOfRequestId(latest.clientRequestId) === answers) return latest.clientRequestId;
  const after = latest ? createHash("sha256").update(String(latest.clientRequestId)).digest("hex").slice(0, 8) : "first";
  return clientRequestIdFor({ key: item.key, version: item.version, reviewerId: typed.reviewerId, decision: typed.decision, day: typed.day, answers, after });
}

/**
 * The instant sent as `reviewedAt`: noon UTC on the signing day, or now if
 * that is still ahead. For one day it never decreases from run to run, so a
 * corrected rerun is always the reviewer's latest decision. Never the future.
 */
export function reviewedAtFor(day, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const local = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const noon = new Date(`${day}T12:00:00Z`);
  if (!Number.isFinite(noon.getTime()) || noon.toISOString().slice(0, 10) !== day || day > local) return null;
  return new Date(Math.min(noon.getTime(), now.getTime())).toISOString();
}

/**
 * The body for the review route. The reviewer is the signed-in caller: only
 * their own registry id (which the route checks against the caller) and the
 * qualification they chose are sent; the route takes the name and detail from
 * the registry. Nothing is filled in.
 */
export function buildReviewPayload(item, typed) {
  return {
    clientRequestId: requestIdFor(item, typed),
    contentKind: item.kind,
    contentKey: item.key,
    contentVersion: item.version,
    contentDigest: item.digest,
    reviewer: { id: typed.reviewerId.trim(), qualification: typed.qualification },
    decision: typed.decision,
    ...(typed.notes?.trim() ? { notes: typed.notes.trim() } : {}),
    ...(typed.standardsChecked?.length ? { standardsChecked: typed.standardsChecked } : {}),
    reviewedAt: typed.reviewedAt,
  };
}

/** The registry entry bound to the signed-in account (`userId` = the token's subject), or null. */
export function reviewerEntryFor(reviewers, userId) {
  if (typeof userId !== "string" || !Array.isArray(reviewers)) return null;
  return reviewers.find((r) => typeof r?.userId === "string" && r.userId.toLowerCase() === userId.toLowerCase()) ?? null;
}

/**
 * Why the signed-in reviewer cannot sign as `group`, or null. A role counts
 * an approval only from an active entry holding one of its qualifications
 * and, for a subject role, registered for the subject. Nothing here
 * registers anyone: another platform admin does.
 */
export function signingProblem(entry, group) {
  if (!entry) return "your account is not registered as a content reviewer";
  if (entry.active === false) return "your reviewer registration is inactive";
  const quals = Array.isArray(entry.qualifications) ? entry.qualifications : [];
  if (!quals.some((q) => (group.anyOf ?? []).includes(q))) return `your registration holds none of the qualifications this role takes (${(group.anyOf ?? []).join(", ")})`;
  const subjects = Array.isArray(entry.subjectKeys) ? entry.subjectKeys : [];
  if (group.subjectKey && !subjects.includes(group.subjectKey)) return `you are not registered for ${group.subjectKey}, which this role needs`;
  return null;
}

/** One line per lesson: what is on record for its current digest. */
export function describeState(item) {
  const r = item.review ?? {};
  const groups = (item.requiredGroups ?? []).map((g) => `${g.id}: ${(r.satisfiedGroups ?? []).includes(g.id) ? "approved" : "not on record"}`).join("; ");
  const changes = (r.changesRequested ?? []).length;
  return `${r.status === "reviewed" ? "REVIEWED" : "pending"} (${groups}${changes ? `; ${changes} change request${changes === 1 ? "" : "s"} open` : ""})`;
}

/** Why an IP address is not a public one; null when it is public. */
export function nonPublicAddressReason(ip) {
  const s = String(ip ?? "").toLowerCase().replace(/^\[|\]$/g, "");
  const version = isIP(s);
  if (version === 4) {
    const [a, b] = s.split(".").map(Number);
    if (a === 127) return "loopback";
    if (a === 0) return "unspecified";
    if (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) return "private network";
    if (a === 169 && b === 254) return "link-local";
    if (a === 100 && b >= 64 && b <= 127) return "carrier-grade NAT";
    if (a >= 224) return "multicast or reserved";
    return null;
  }
  if (version === 6) {
    if (s === "::1") return "loopback";
    if (s === "::") return "unspecified";
    const dotted = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(s);
    if (dotted) return nonPublicAddressReason(dotted[1]);
    const hex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(s);
    if (hex) {
      const [hi, lo] = [parseInt(hex[1], 16), parseInt(hex[2], 16)];
      return nonPublicAddressReason(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
    }
    if (/^f[cd]/.test(s)) return "private network";
    if (/^fe[89ab]/.test(s)) return "link-local";
    return null;
  }
  return "not an IP address";
}

const LOCAL_NAME_SUFFIXES = ["localhost", "local", "internal", "intranet", "lan", "home", "home.arpa", "localdomain", "corp", "private", "test", "example", "invalid"];

/** Why a base URL cannot be a deployed environment's address, judged from the URL alone; null when it may be one. */
export function localUrlReason(base) {
  let url;
  try {
    url = new URL(base);
  } catch {
    return "the address cannot be parsed";
  }
  const host = url.hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "").toLowerCase();
  if (isIP(host)) {
    const why = nonPublicAddressReason(host);
    return `${host} is an IP address${why ? ` (${why})` : ""}, not the environment's DNS name`;
  }
  const suffix = LOCAL_NAME_SUFFIXES.find((s) => host === s || host.endsWith(`.${s}`));
  if (suffix) return `${host} is a local or internal host name (${suffix})`;
  if (!host.includes(".")) return `${host} is a single-label host name (a machine or container name)`;
  if (url.protocol !== "https:") return "the address is not https";
  return null;
}

/**
 * Where an export comes from. `deployed` only when the URL passes
 * `localUrlReason` and its host resolves, from this machine, only to public
 * addresses (a hosts-file entry or a tunnel to this machine is caught here).
 * Anything that cannot be confirmed is `local`.
 */
export async function classifyEnvironment(base, resolveAll = (host) => lookup(host, { all: true, verbatim: true })) {
  const reason = localUrlReason(base);
  if (reason) return { class: "local", basis: reason };
  const host = new URL(base).hostname.replace(/\.$/, "").toLowerCase();
  let addresses;
  try {
    addresses = (await resolveAll(host)).map((a) => a.address);
  } catch (err) {
    return { class: "local", basis: `${host} could not be resolved (${err?.code ?? err?.message ?? err})` };
  }
  if (!addresses.length) return { class: "local", basis: `${host} resolved to no address` };
  for (const address of addresses) {
    const why = nonPublicAddressReason(address);
    if (why) return { class: "local", basis: `${host} resolves to ${address} (${why})` };
  }
  return { class: "deployed", basis: `${host} is an https DNS name that resolves only to public addresses` };
}

/**
 * The exported record: what the environment's review table derives for each
 * scored lesson's current digest. No reviewer name or id leaves the
 * environment; an approval is listed by qualification and date only.
 */
export function buildReviewRecord(lessons, { environment, classification, exportedAt }) {
  if (classification?.class !== "local" && classification?.class !== "deployed") throw new Error("an export needs the environment's classification");
  return {
    kind: RECORD_KIND,
    statement:
      "Exported from the review status route of the named environment. It reports what human reviewers recorded there; it is not itself a review, and editing it by hand records nothing. " +
      "The work order counts a lesson as reviewed only when this record is from a deployed environment and names the lesson's current version and digest.",
    source: { environment, class: classification.class, basis: classification.basis, exportedAt, exportedBy: "scripts/review/sign-scored-lesson-review.mjs --export" },
    items: lessons
      .map((l) => ({
        kind: l.kind,
        key: l.key,
        version: l.version,
        digest: l.digest,
        status: l.review?.status ?? "draft_pending_review",
        requiredGroups: (l.requiredGroups ?? []).map((g) => g.id),
        satisfiedGroups: l.review?.satisfiedGroups ?? [],
        missingGroups: l.review?.missingGroups ?? (l.requiredGroups ?? []).map((g) => g.id),
        changesRequested: (l.review?.changesRequested ?? []).length,
        approvals: (l.review?.approvals ?? []).map((a) => ({ qualification: a.qualification, reviewedAt: a.reviewedAt })).sort((x, y) => `${x.reviewedAt}${x.qualification}`.localeCompare(`${y.reviewedAt}${y.qualification}`)),
      }))
      .sort((x, y) => x.key.localeCompare(y.key)),
  };
}

// ── Terminal ──────────────────────────────────────────────────────────────

/** Signed session cookies that carry the identity access token inside them: the platform console's, then the web app's. */
const SESSION_COOKIES = ["aivo_platform_session", "aivo_session"];
const TOKEN_COOKIES = [...SESSION_COOKIES, "access_token"];

/**
 * The value as pasted: a bare token, or one still carrying `Bearer `, a
 * cookie name, cookie attributes, quotes, or a whole `Cookie:` header (from
 * which the session or access-token cookie is kept).
 */
export function normalizeToken(raw) {
  const text = String(raw ?? "").trim().replace(/^bearer\s+/i, "").replace(/^(?:set-)?cookie:\s*/i, "");
  const pairs = text.split(/;\s*/);
  const named = TOKEN_COOKIES.map((name) => pairs.find((p) => p.startsWith(`${name}=`))).find(Boolean);
  return (named ? named.slice(named.indexOf("=") + 1) : pairs[0])
    .trim()
    .replace(/^"(.*)"$/, "$1")
    .trim();
}

/** The claims of a compact JWS, unverified. Read only to find the token and to warn; the server verifies everything. */
function unverifiedClaims(token) {
  const part = String(token ?? "").split(".")[1];
  if (!part) return null;
  try {
    const claims = JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
    return claims && typeof claims === "object" ? claims : null;
  } catch {
    return null;
  }
}

/**
 * The admin's access token from what was pasted: the token itself, or a
 * session cookie that carries it (`{ s: { accessToken } }`). A View As
 * session is refused: its token is the impersonated user's, and a decision
 * must be recorded under the admin's own account.
 */
export function accessTokenFrom(raw) {
  const value = normalizeToken(raw);
  if (value.length < 20) return { problem: "paste the access token, or the value of the aivo_platform_session cookie" };
  const viewAs = "this is a View As session: its token is the impersonated user's, not yours. End View As, then copy the cookie again";
  const session = unverifiedClaims(value)?.s;
  let token = value;
  if (session && typeof session === "object") {
    if (session.impersonator) return { problem: viewAs };
    token = typeof session.accessToken === "string" ? session.accessToken.trim() : "";
    if (token.length < 20) return { problem: "this session cookie carries no access token. Sign in again and copy the cookie again" };
  }
  if (unverifiedClaims(token)?.imp === true) return { problem: viewAs };
  return { token };
}

/** When the token says it expires (its `exp` claim); null when it carries none. Read only to warn: the server decides. */
export function tokenExpiresAt(token) {
  const exp = unverifiedClaims(token)?.exp;
  return Number.isFinite(exp) ? new Date(exp * 1000) : null;
}

// ── Platform console sign-in ──────────────────────────────────────────────

/** Why a console address may not carry a password, or null. Plain http is accepted only to this machine (an SSH tunnel). */
const onThisMachine = (u) => {
  const host = u.hostname.replace(/^\[|\]$/g, "");
  return host === "localhost" || (isIP(host) && /^(127\.|::1$)/.test(host));
};

export function consoleUrlProblem(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return "enter a full URL such as https://admin.example.org or http://127.0.0.1:3200";
  }
  if (u.username || u.password) return "do not put credentials in the console URL; use the hidden prompts";
  if (u.protocol === "https:") return null;
  if (u.protocol !== "http:") return "the console address must be https, or http to this machine";
  return onThisMachine(u) ? null : "a password is sent over plain http only to this machine (an SSH tunnel); use the console's https address";
}

/** Why the access token may not be sent to this API address: https anywhere, plain http only to this machine. Null when it may. */
export function apiUrlProblem(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return "enter a full URL such as https://api.example.org or http://127.0.0.1:18080";
  }
  if (u.username || u.password) return "do not put credentials in the API URL; use the hidden prompt";
  if (u.protocol === "https:") return null;
  if (u.protocol !== "http:") return "the API address must be https, or http to this machine";
  return onThisMachine(u) ? null : "your access token is sent over plain http only to this machine (an SSH tunnel); use the environment's https address";
}

/** One JSON request to the console, through node:http so a Host override (needed through a tunnel) is honoured. Bodies and cookies are never printed. */
export function consoleRequest(base, { method, path, body, cookies = {}, host }) {
  const problem = consoleUrlProblem(base);
  if (problem) return Promise.reject(new Error(`console address: ${problem}`));
  const url = new URL(path, base);
  const payload = body === undefined ? undefined : JSON.stringify(body);
  const cookie = Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join("; ");
  const headers = {
    accept: "application/json",
    ...(payload ? { "content-type": "application/json", "content-length": Buffer.byteLength(payload) } : {}),
    ...(cookie ? { cookie } : {}),
    ...(host ? { host } : {}),
  };
  return new Promise((resolve, reject) => {
    const req = (url.protocol === "https:" ? https : http).request(url, { method, headers, timeout: 30_000 }, (res) => {
      const chunks = [];
      res.on("error", (err) => reject(new Error(`the console response failed: ${err.code ?? "connection closed"}`)));
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        const setCookies = {};
        for (const line of res.headers["set-cookie"] ?? []) {
          const pair = line.split(";")[0];
          const eq = pair.indexOf("=");
          if (eq > 0) setCookies[pair.slice(0, eq).trim()] = pair.slice(eq + 1).trim();
        }
        let json = null;
        try {
          json = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        } catch {
          /* reported by status */
        }
        resolve({ status: res.statusCode ?? 0, json, setCookies });
      });
    });
    req.on("timeout", () => req.destroy(new Error("the console did not answer in 30 seconds")));
    req.on("error", (err) => reject(new Error(`could not reach the console at ${base}: ${err?.code ?? err?.message ?? err}`)));
    if (payload) req.write(payload);
    req.end();
  });
}

const consoleRefusal = (r) => `${r.status} ${r.json?.error ?? r.json?.code ?? ""}`.trim();
/** A refusal the person can answer by typing again (a mistyped password or code, an expired challenge). */
const retryable = (message) => Object.assign(new Error(message), { retry: true });

/**
 * Sign the admin in through the console's own routes and return the access
 * token from the session it issues: `/api/auth/login` (password), then, when
 * the console asks for it, `/api/auth/mfa` (an email or authenticator code,
 * or a recovery code). The console and identity-svc apply every check they
 * apply in a browser; this only carries what the person typed.
 * `askCode(method, attempt)` returns the code, or "" to stop.
 */
export async function consoleSignIn(base, { host, email, password, askCode }, request = consoleRequest) {
  const login = await request(base, { method: "POST", path: "/api/auth/login", body: { email, password }, host });
  if (login.status === 404) throw new Error(`the console answered 404 to its own sign-in route: the Host it was sent (${host ?? new URL(base).host}) is not one it serves. Pass the console's own host name with --console-host.`);
  if (login.status !== 200) {
    const message = `the console refused the sign-in (${consoleRefusal(login)})`;
    throw login.json?.error === "INVALID_CREDENTIALS" ? retryable(`${message}: the email or password is wrong`) : new Error(message);
  }
  let session = login.setCookies.aivo_platform_session;
  if (!session && login.json?.next === "/login/mfa") {
    const challenge = login.setCookies.aivo_platform_mfa_challenge;
    if (!challenge) throw new Error("the console asked for a second factor but set no challenge cookie");
    const method = login.setCookies.aivo_platform_mfa_method ?? "email";
    for (let attempt = 1; ; attempt++) {
      const code = String((await askCode(method, attempt)) ?? "").trim();
      if (!code) throw new Error("sign-in stopped before the second factor; nothing was sent");
      const mfa = await request(base, { method: "POST", path: "/api/auth/mfa", body: { code }, cookies: { aivo_platform_mfa_challenge: challenge }, host });
      if (mfa.status === 200) {
        session = mfa.setCookies.aivo_platform_session;
        if (!session) throw new Error("the console accepted the code but set no session cookie");
        break;
      }
      if (mfa.status === 440) throw retryable("the sign-in challenge expired (it lasts five minutes)");
      if (mfa.json?.code === "ROLE_NOT_AUTHORIZED") throw new Error("this account is not a platform admin (403 ROLE_NOT_AUTHORIZED)");
      const message = `the second factor was not accepted (${consoleRefusal(mfa)})`;
      if (![400, 401].includes(mfa.status) || mfa.json?.code !== "VERIFICATION_FAILED") throw new Error(message);
      if (attempt >= 3) throw retryable(message);
    }
  }
  if (!session) throw new Error(`the console did not issue a session (${consoleRefusal(login)})`);
  const { token, problem } = accessTokenFrom(session);
  if (problem) throw new Error(`the console's session could not be used: ${problem}`);
  return token;
}

let rl = null;
const pendingLines = [];
const waiters = [];
let closed = false;
function openTerminal() {
  rl = createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY === true });
  rl.on("line", (line) => (waiters.length ? waiters.shift()(line) : pendingLines.push(line)));
  rl.on("close", () => {
    closed = true;
    while (waiters.length) waiters.shift()(null);
  });
}
const readLine = () => (pendingLines.length ? Promise.resolve(pendingLines.shift()) : closed ? Promise.resolve(null) : new Promise((res) => waiters.push(res)));

async function ask(question, { validate = () => null, hidden = false, trim = true } = {}) {
  for (;;) {
    process.stdout.write(`${question} `);
    const muted = hidden && process.stdin.isTTY === true;
    const write = rl._writeToOutput;
    if (muted) rl._writeToOutput = () => {};
    const line = await readLine();
    if (muted) {
      rl._writeToOutput = write;
      process.stdout.write("\n");
    }
    if (line === null) throw new Error("input ended before the review was signed; nothing was sent");
    const value = trim ? line.trim() : line;
    const problem = validate(value);
    if (!problem) return value;
    console.log(`  ${problem}`);
  }
}

const say = (text = "") => console.log(text);

/** For an answer a later run cannot correct: typed twice, and asked again until both entries agree. */
async function askTwice(question, options = {}) {
  for (;;) {
    const first = await ask(question, options);
    const second = await ask("Type it again to confirm:");
    if (second === first) return first;
    say("  the two entries differ; enter it again");
  }
}

async function api(base, token, method, path, body) {
  const problem = apiUrlProblem(base);
  if (problem) throw new Error(`API address: ${problem}`);
  let res;
  try {
    res = await fetch(`${base}${path}`, {
      method,
      headers: { authorization: `Bearer ${token}`, accept: "application/json", ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    throw new Error(`could not reach ${base}: ${err?.cause?.code ?? err?.message ?? err}`);
  }
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* a non-JSON body is reported by status below */
  }
  return { status: res.status, json, text };
}

/** The route's refusal shape is `{ error: { code, message }, ...detail }`. */
const codeOf = (r) => r.json?.error?.code ?? r.json?.code ?? null;
const refusal = (r) => `${r.status} ${codeOf(r) ?? ""} ${r.json?.error?.message ?? r.json?.message ?? (r.json ? "" : r.text?.slice(0, 200)) ?? ""}`.replace(/\s+/g, " ").trim();

async function loadLessons(base, token) {
  const r = await api(base, token, "GET", ITEMS_PATH);
  if (r.status === 401) throw new Error("the token was not accepted (401). Sign in again and pass a fresh platform-admin access token.");
  if (r.status === 403) throw new Error(`this account may not read review status (${refusal(r)}). The review routes need a platform admin.`);
  if (r.status !== 200 || !Array.isArray(r.json?.items)) throw new Error(`the review route answered ${refusal(r)}`);
  return r.json.items.filter((i) => i.kind === KIND);
}

async function main() {
  openTerminal();
  const packetPath = join(REPO_ROOT, PACKET);
  const packet = existsSync(packetPath) ? packetItems(readFileSync(packetPath, "utf8")) : new Map();

  say("Scored-lesson review sign-off");
  say("A decision is recorded only when the reviewer at this keyboard, signed in as themselves, types SIGN. Nothing here fills in a reviewer or a decision.");
  say();
  const envBase = process.env.AIVO_API_URL;
  if (envBase && apiUrlProblem(envBase)) throw new Error(`AIVO_API_URL: ${apiUrlProblem(envBase)}`);
  const base = (envBase || (await ask("API base URL of the environment (for example https://api.example.org):", { validate: apiUrlProblem }))).replace(/\/+$/, "");
  const consoleUrl = (argValue("--console") || process.env.AIVO_CONSOLE_URL || "").replace(/\/+$/, "");
  const consoleHost = argValue("--console-host") || process.env.AIVO_CONSOLE_HOST || undefined;
  if (process.argv.includes("--console") && !argValue("--console")) throw new Error("--console needs the console's address, for example --console http://127.0.0.1:3200");
  if (consoleUrl) {
    const problem = consoleUrlProblem(consoleUrl);
    if (problem) throw new Error(`--console: ${problem}`);
  }
  const tokenProblem = (v) => accessTokenFrom(v).problem ?? null;
  const pasteToken = async (question) => accessTokenFrom(await ask(question, { hidden: true, validate: tokenProblem })).token;
  const codePrompt = (method, attempt) =>
    (attempt > 1 ? "That code was not accepted. " : "") +
    (method === "webauthn"
      ? "Your second factor is a passkey, which cannot be completed in a terminal. Type a recovery code (hidden; used up on success), or press Enter to stop:"
      : `Code from your ${method === "totp" ? "authenticator app" : "sign-in email"} (hidden; or a recovery code; Enter to stop):`);
  /** Sign in through the console, asking again after a mistyped password or code. */
  const signInAtConsole = async () => {
    say(`Sign in to the platform console at ${consoleUrl}${consoleHost ? ` (host ${consoleHost})` : ""}. Your password and code go only to the console and are not kept.`);
    for (;;) {
      const email = await ask("Platform-admin email:", { validate: (v) => (/^\S+@\S+$/.test(v) ? null : "enter the email you sign in with") });
      const password = await ask("Password (hidden):", { hidden: true, trim: false, validate: (v) => (v ? null : "enter your password") });
      try {
        const signedIn = await consoleSignIn(consoleUrl, { host: consoleHost, email, password, askCode: (method, attempt) => ask(codePrompt(method, attempt), { hidden: true }) });
        say("Signed in.");
        return signedIn;
      } catch (err) {
        if (!err.retry) throw err;
        say(`  ${err.message}. Try again.`);
      }
    }
  };
  const envToken = process.env.AIVO_ADMIN_TOKEN && !consoleUrl ? accessTokenFrom(process.env.AIVO_ADMIN_TOKEN) : null;
  if (envToken?.problem) throw new Error(`AIVO_ADMIN_TOKEN: ${envToken.problem}`);
  let token = consoleUrl ? await signInAtConsole() : envToken?.token ?? (await pasteToken("Your platform-admin access token, or the aivo_platform_session cookie value (hidden):"));

  /** Get a fresh token, checked against the status route, keeping everything typed so far. */
  const renewToken = async (why) => {
    say();
    say(`${why} ${consoleUrl ? "Sign in again." : "Paste a fresh platform-admin access token or session cookie."} Nothing typed so far is lost.`);
    for (;;) {
      const fresh = consoleUrl ? await signInAtConsole() : await pasteToken("Fresh platform-admin access token or session cookie (hidden):");
      const check = await api(base, fresh, "GET", ITEMS_PATH);
      if (check.status === 200) return fresh;
      say(`  that token was not accepted (${refusal(check)})`);
    }
  };
  /** A call that, refused for an expired or rejected token, asks for a fresh one and tries again. */
  const call = async (method, path, body) => {
    for (;;) {
      const r = await api(base, token, method, path, body);
      if (r.status !== 401) return r;
      token = await renewToken("The access token was not accepted (401), most likely because it expired.");
    }
  };

  const lessons = await loadLessons(base, token);
  if (!lessons.length) throw new Error("this environment lists no scored lessons for review. Its build predates them, so nothing can be signed there yet.");

  say();
  say(`Environment: ${base}`);
  lessons.forEach((l, i) => {
    const p = packet.get(l.key);
    // While signing, no fingerprint is printed before the check: it must be read from the reviewer's page.
    say(`  ${i + 1}. ${l.key} v${l.version}  ${STATUS_ONLY ? `fingerprint ${l.digest.slice(0, 16)}…  ` : ""}${describeState(l)}`);
    say(`     ${l.title}`);
    say(`     packet: ${p ? `item ${p.number} of ${PACKET}${p.digest === l.digest && p.version === l.version ? "" : "  (DIFFERENT CONTENT from this environment)"}` : `not in this checkout's ${PACKET}`}`);
  });
  if (EXPORT) {
    const environment = argValue("--environment");
    if (!environment || !/^[A-Za-z0-9][A-Za-z0-9._-]{1,62}$/.test(environment)) throw new Error("name the environment the record comes from: --export --environment <name> (letters, digits, dot, dash, underscore)");
    const out = argValue("--out");
    const target = out ? (isAbsolute(out) ? out : join(process.cwd(), out)) : join(REPO_ROOT, RECORD_PATH);
    const classification = await classifyEnvironment(base);
    const record = buildReviewRecord(lessons, { environment, classification, exportedAt: new Date().toISOString() });
    writeFileSync(target, `${JSON.stringify(record, null, 2)}\n`);
    say();
    say(`Wrote ${out ? target : RECORD_PATH} (environment ${environment}, class ${record.source.class}).`);
    if (record.source.class !== "deployed") say(`Marked local because ${classification.basis}. The work order will not count it; export from the deployed environment's public https address.`);
    else say("Regenerate the work order (pnpm k12:work-order) and commit both files.");
    return;
  }
  if (STATUS_ONLY) return;

  const expiresAt = tokenExpiresAt(token);
  if (expiresAt) {
    const minutes = Math.max(0, Math.round((expiresAt.getTime() - Date.now()) / 60_000));
    say();
    say(`Your access token expires at ${expiresAt.toLocaleTimeString()} (in about ${minutes} minute${minutes === 1 ? "" : "s"}). If it runs out before the send, you will be asked to sign in again.`);
  }

  const registry = await call("GET", "/api/learning/content-reviewers");
  if (registry.status !== 200) throw new Error(`could not read the reviewer registry: ${refusal(registry)}`);
  const me = reviewerEntryFor(registry.json?.reviewers, unverifiedClaims(token)?.sub);
  say();
  if (!me) throw new Error("the signed-in account is not registered as a content reviewer. Only a reviewer records their own decision; another platform admin registers you, bound to your own account. Nothing was sent.");
  say(`Signed in as ${me.reviewerName} <${me.reviewerId}>; registered qualifications ${(me.qualifications ?? []).join(", ") || "none"}${(me.subjectKeys ?? []).length ? `; subjects ${me.subjectKeys.join(", ")}` : ""}${me.active === false ? " (INACTIVE)" : ""}.`);
  say();
  const pick = await ask(`Which lesson are you signing? [1-${lessons.length}]`, { validate: (v) => (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= lessons.length ? null : "enter the number of a lesson above") });
  const lesson = lessons[Number(pick) - 1];
  if (!Array.isArray(lesson.latestDecisions)) throw new Error(NO_LATEST_DECISIONS);
  const p = packet.get(lesson.key);
  if (!p) throw new Error(`this checkout's review packet has no item for ${lesson.key}. Check out the commit whose packet the reviewer read.`);
  if (p.digest !== lesson.digest || p.version !== lesson.version) {
    throw new Error(
      `the environment serves ${lesson.key} v${lesson.version} with fingerprint ${lesson.digest.slice(0, 16)}…, and this checkout's packet shows v${p.version} ${p.digest.slice(0, 16)}…. ` +
        "The reviewer read different wording from what would be served, so nothing was sent. Deploy the reviewed content, or have the reviewer read the packet generated from the deployed content.",
    );
  }

  const groups = lesson.requiredGroups ?? [];
  say();
  say("This lesson needs one approval from each of:");
  groups.forEach((g, i) => say(`  ${i + 1}. ${g.label}${(lesson.review?.satisfiedGroups ?? []).includes(g.id) ? "  (already on record)" : ""}`));
  const groupPick = await ask(`Which of these are you signing as? [1-${groups.length}]`, { validate: (v) => (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= groups.length ? null : "enter the number of a role above") });
  const group = groups[Number(groupPick) - 1];

  const signingAs = signingProblem(me, group);
  if (signingAs) throw new Error(`${signingAs}, so this decision cannot count. Another platform admin registers you (bound to your own account) in the reviewer registry. Nothing was sent.`);
  const held = me.qualifications.filter((q) => group.anyOf.includes(q));
  say();
  say("Enter your decision exactly as on your signed sign-off table. The date is typed twice: a later run cannot correct it.");
  const qualification = held.length === 1 ? held[0] : await ask(`Which of your qualifications are you signing under? [${held.join(" | ")}]:`, { validate: (v) => (held.includes(v) ? null : `type one of: ${held.join(", ")}`) });
  const decision = await ask("Decision, typed in full [approved | changes_requested]:", { validate: (v) => (v === "approved" || v === "changes_requested" ? null : "type approved or changes_requested") });
  const notes = await ask(decision === "changes_requested" ? "Notes (required: what must change):" : "Notes (optional, Enter to skip):", { validate: (v) => (v.length > 2000 ? "at most 2000 characters" : decision === "changes_requested" && !v ? "a change request needs notes" : null) });
  const standards = await ask("Standards you checked, comma separated (optional, Enter to skip):", { validate: (v) => (v.split(",").some((s) => s.trim().length > 80) ? "each code is at most 80 characters" : null) });
  let reviewedAt = null;
  const day = await askTwice("Date you signed (YYYY-MM-DD):", {
    validate: (v) => {
      reviewedAt = reviewedAtFor(v);
      return reviewedAt ? null : "enter a date as YYYY-MM-DD, today or earlier";
    },
  });
  await ask(`Fingerprint check. Type the first 8 characters of the fingerprint printed under item ${p.number} on your packet page:`, {
    validate: (v) => (v.toLowerCase() === lesson.digest.slice(0, 8) ? null : "that is not this version's fingerprint. If your page shows something else, you read a different version: stop here (Ctrl+C)."),
  });

  const answers = {
    reviewerId: me.reviewerId, reviewerName: me.reviewerName, qualification, qualificationDetail: me.qualificationDetail,
    decision, notes, standardsChecked: standards.split(",").map((s) => s.trim()).filter(Boolean), day, reviewedAt,
  };
  const payload = buildReviewPayload(lesson, answers);

  say();
  say("About to record:");
  say(`  lesson        ${payload.contentKey} v${payload.contentVersion}`);
  say(`  fingerprint   ${payload.contentDigest}`);
  say(`  signing as    ${group.label}`);
  say(`  reviewer      ${me.reviewerName} <${me.reviewerId}> (you, as registered)`);
  say(`  qualification ${payload.reviewer.qualification}: ${me.qualificationDetail}`);
  say(`  decision      ${payload.decision}`);
  if (payload.notes) say(`  notes         ${payload.notes}`);
  if (payload.standardsChecked) say(`  standards     ${payload.standardsChecked.join(", ")}`);
  say(`  signed on     ${day} (${new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })})`);
  const prior = lesson.latestDecisions.find((d) => d?.reviewerId === payload.reviewer.id);
  if (prior?.clientRequestId === payload.clientRequestId) say("  on record     this exact decision is already this reviewer's latest; signing again adds nothing");
  else if (prior && Date.parse(payload.reviewedAt) < Date.parse(prior.reviewedAt)) say(`  NOTE          this reviewer's latest decision on record (${prior.decision}, ${String(prior.reviewedAt).slice(0, 10)}) is dated later; this one is recorded but does not replace it`);
  else if (prior) say(`  replaces      this reviewer's earlier decision on record (${prior.decision}, ${String(prior.reviewedAt).slice(0, 10)})`);
  say();
  say("A recorded decision cannot be withdrawn. If the notes or a change request prove wrong, run this again with the right values");
  say("and the same date: the newer decision replaces this one. You can approve one version only once.");
  say();
  if (DRY_RUN) {
    say("Dry run: nothing was sent. The request would be:");
    say(JSON.stringify(payload, null, 2));
    return;
  }
  const sign = await ask("Type SIGN to record this decision as yourself, or anything else to stop:");
  if (sign !== "SIGN") {
    say("Stopped. Nothing was sent.");
    return;
  }

  const expiry = tokenExpiresAt(token);
  if (expiry && expiry.getTime() - Date.now() < 30_000) token = await renewToken("Your access token has expired or is about to.");

  // Re-read just before sending: another run may have recorded a decision for this reviewer since the start.
  const fresh = await call("GET", ITEMS_PATH);
  const current = fresh.status === 200 ? (fresh.json?.items ?? []).find((l) => l.kind === KIND && l.key === lesson.key) : null;
  if (!current) throw new Error(`the record could not be read again before sending (${fresh.status === 200 ? "the lesson is no longer listed" : refusal(fresh)}), so nothing was sent.`);
  if (current.digest !== lesson.digest || current.version !== lesson.version) throw new Error("the content changed while you were signing. Nothing was recorded. The reviewer must read the current wording.");
  payload.clientRequestId = requestIdFor(current, answers);

  const sent = await call("POST", "/api/learning/content-reviews", payload);
  if (sent.status === 409 && codeOf(sent) === "review_digest_mismatch") throw new Error("the content changed while you were signing (409 review_digest_mismatch). Nothing was recorded. The reviewer must read the current wording.");
  if (sent.status === 409 && codeOf(sent) === "assignment_held_by_other") throw new Error("this review is leased to another reviewer in the review queue (409 assignment_held_by_other). Nothing was recorded. Release the lease in the queue, then run this again.");
  if (sent.status === 409 && codeOf(sent) === "reviewer_already_approved") throw new Error("you have already approved this exact version (409 reviewer_already_approved); the other role needs a different reviewer. Nothing new was recorded.");
  if (sent.status === 403 && /^reviewer_/.test(codeOf(sent) ?? "")) throw new Error(`the review route refused your reviewer identity (403 ${codeOf(sent)}). Nothing was recorded.`);
  if (sent.status === 409 && codeOf(sent) === "idempotency_key_conflict") throw new Error("a different decision was already recorded under this request id (409 idempotency_key_conflict). Nothing was recorded.");
  if (sent.status < 200 || sent.status >= 300) throw new Error(`the decision was not recorded: ${refusal(sent)}${sent.json?.fields ? ` (fields: ${sent.json.fields.join(", ")})` : ""}`);
  say(`Recorded${sent.json?.replayed ? " (this exact decision, with these exact answers, was already on record; nothing new was added)" : ""}.`);

  const readBack = await call("GET", ITEMS_PATH);
  const after = readBack.status === 200 ? (readBack.json?.items ?? []).find((l) => l.kind === KIND && l.key === lesson.key) : null;
  say();
  say(`${lesson.key} v${lesson.version}: ${after ? describeState(after) : "state could not be read back"}`);
  if (after?.review?.status === "reviewed") {
    say("Both roles have approved this exact version. With the scored-lessons gate open for a tenant, the lesson is served as scored evidence there.");
  } else if (after) {
    const missing = (after.review?.missingGroups ?? []).map((id) => groups.find((g) => g.id === id)?.label ?? id);
    if (missing.length) say(`Still needed: ${missing.join("; ")}, from a different reviewer signed in as themselves.`);
    if ((after.review?.changesRequested ?? []).length) say("A change request is open, so the lesson stays practice only until that reviewer approves a version.");
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  main()
    .then(() => rl?.close())
    .catch((err) => {
      rl?.close();
      console.error(`\n${STATUS_ONLY ? "Could not read the record" : "Not recorded"}: ${err.message}`);
      process.exitCode = 1;
    });
}
