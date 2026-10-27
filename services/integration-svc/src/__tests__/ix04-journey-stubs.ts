/**
 * IX04 journey stubs — the outside world the district connects AIVO to.
 *
 * Used by the in-process journeys (ix04-journey-lti.test.ts,
 * ix04-journey-google-classroom.test.ts) and by the e2e lane's stack
 * launcher (e2e/utils/lms-stack/launcher.ts imports this file by path, the
 * way the learning-loop launcher imports learning-svc's fake generator).
 *
 *   - installFakeInternet: the ONLY seam. A stub host (an https name such
 *     as `lms.journey.example` or `classroom.googleapis.com`) resolves to a
 *     public address for the SSRF guard (assertSafeOutboundUrl still runs,
 *     https still required) and its requests are carried to a loopback
 *     listener. Every other host is untouched. No service code is changed or
 *     injected: integration-svc runs on its real defaults (global fetch,
 *     dns.promises.lookup).
 *   - startStubLtiPlatform: an LTI 1.3 platform — OpenID configuration,
 *     Dynamic Registration endpoint, JWKS, OIDC auth endpoint, a
 *     client-credentials token endpoint that VERIFIES AIVO's client
 *     assertion against the jwks_uri AIVO registered, and AGS line items
 *     whose scores endpoint records what AIVO posts. It also accepts
 *     AIVO's signed deep-linking response (verified the same way) and
 *     creates the resource links + line items it describes.
 *   - startStubGoogleClassroom: the Classroom REST surface AIVO uses —
 *     courseWork create, studentSubmissions list, studentSubmissions patch.
 *   - startStubDirectory (in-process journeys only; the e2e lane boots the
 *     REAL identity-svc and tenant-svc): identity-svc POST
 *     /internal/lms/link-user and tenant-svc POST /internal/lms/course-link
 *     and /internal/lms/enroll over real HTTP, writing the rows the contract
 *     (§B1/§C2/§C3) names into the shared database.
 *
 * Contains no DB-marked code of its own (the db handle is passed in).
 * settleStaleAttempts is the in-process journeys' shared-database hygiene.
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { createRequire, syncBuiltinESMExports } from "node:module";
import { randomUUID, timingSafeEqual } from "node:crypto";
import * as jose from "jose";

const require = createRequire(import.meta.url);

// ─── shared-database hygiene ────────────────────────────────────────────────

/** Rows older than this cannot belong to a suite that is running now. */
export const STALE_ATTEMPT_MS = 30 * 60_000;

/**
 * Retire passback rows that earlier, finished runs left pending/failed on
 * this database, so a journey's future-clock drains never post them.
 *
 * It touches ONLY rows created more than STALE_ATTEMPT_MS ago: a suite
 * running at the same time (another journey, passback-journey.test.ts) has
 * no row that old, so this never kills or settles a concurrent file's row
 * between its 503 and its retry. Each journey uses a fresh tenant, so it
 * needs no reset of its own rows.
 */
export async function settleStaleAttempts(db: any, S: any, now: Date = new Date()): Promise<void> {
  const { and, inArray, lt } = await import("drizzle-orm");
  await db
    .update(S.lmsPassbackAttempts)
    .set({ status: "dead", lastError: "test_reset" })
    .where(
      and(
        inArray(S.lmsPassbackAttempts.status, ["pending", "failed"]),
        lt(S.lmsPassbackAttempts.createdAt, new Date(now.getTime() - STALE_ATTEMPT_MS)),
      ),
    );
}

/**
 * The passback worker's drain claims due rows of EVERY tenant (by design:
 * it is one worker for all districts), and the journeys drain with clocks
 * set hours ahead. Two DB suites that drain the same database at the same
 * time can therefore claim each other's rows. Suites that drain
 * (ix04-journey-lti, ix04-journey-google-classroom, and
 * passback-journey.test.ts once it takes this lock too) hold this
 * session-level Postgres advisory lock for their whole run, so they
 * serialize even under vitest's default parallel file run. Advisory locks
 * are per-connection, so it is held on a reserved connection of the pool.
 */
export const PASSBACK_DRAIN_LOCK_KEY = 761_204_404;

export async function holdPassbackDrainLock(db: any): Promise<() => Promise<void>> {
  const reserved = await db.$client.reserve();
  await reserved`SELECT pg_advisory_lock(${PASSBACK_DRAIN_LOCK_KEY})`;
  let released = false;
  return async () => {
    if (released) return;
    released = true;
    try {
      await reserved`SELECT pg_advisory_unlock(${PASSBACK_DRAIN_LOCK_KEY})`;
    } finally {
      reserved.release();
    }
  };
}

// ─── network seam ───────────────────────────────────────────────────────────

export const PUBLIC_TEST_ADDRESS = "93.184.216.34";

export interface FakeInternet {
  /** Route `host` (https) to a loopback base like http://127.0.0.1:1234. */
  route(host: string, loopbackBase: string): void;
  /** The real fetch (for the stubs' own calls to the tool). */
  realFetch: typeof fetch;
  restore(): void;
}

/**
 * Make stub hosts reachable: the SSRF guard resolves them to a public
 * address, and https requests to them travel to a loopback listener.
 * `syncBuiltinESMExports` propagates the patched `dns.promises.lookup` to
 * every ESM `import { lookup } from "node:dns/promises"` (the guard's).
 */
export function installFakeInternet(): FakeInternet {
  const routes = new Map<string, string>();
  const dnsPromises = require("node:dns/promises") as { lookup: (...a: any[]) => Promise<any> };
  const dns = require("node:dns") as { promises: { lookup: (...a: any[]) => Promise<any> } };
  const realLookup = dnsPromises.lookup;
  const fakeLookup = async (host: string, opts?: any) => {
    if (routes.has(String(host).toLowerCase())) {
      const rec = { address: PUBLIC_TEST_ADDRESS, family: 4 };
      return opts && typeof opts === "object" && opts.all ? [rec] : rec;
    }
    return realLookup(host, opts);
  };
  dnsPromises.lookup = fakeLookup;
  dns.promises.lookup = fakeLookup;
  syncBuiltinESMExports();

  const realFetch = globalThis.fetch;
  const routed: typeof fetch = async (input: any, init?: any) => {
    const href = typeof input === "string" ? input : input instanceof URL ? input.href : input?.url;
    let url: URL | null = null;
    try {
      url = new URL(String(href));
    } catch {
      url = null;
    }
    const base = url && url.protocol === "https:" ? routes.get(url.host.toLowerCase()) : undefined;
    if (url && base) {
      if (typeof input === "object" && !(input instanceof URL) && input !== null && !init) {
        // A Request object: carry method/headers/body over.
        const req = input as Request;
        const body = req.method === "GET" || req.method === "HEAD" ? undefined : await req.text();
        return realFetch(`${base}${url.pathname}${url.search}`, {
          method: req.method,
          headers: req.headers,
          body,
          redirect: req.redirect,
        });
      }
      return realFetch(`${base}${url.pathname}${url.search}`, init);
    }
    return realFetch(input, init);
  };
  globalThis.fetch = routed;
  return {
    route(host, loopbackBase) {
      routes.set(host.toLowerCase(), loopbackBase.replace(/\/+$/, ""));
    },
    realFetch,
    restore() {
      globalThis.fetch = realFetch;
      dnsPromises.lookup = realLookup;
      dns.promises.lookup = realLookup;
      syncBuiltinESMExports();
    },
  };
}

// ─── tiny http helpers ──────────────────────────────────────────────────────

export interface RecordedRequest {
  method: string;
  /** Path + query as received by the stub. */
  url: string;
  headers: Record<string, string>;
  /** Raw body text (bodies are recorded verbatim for privacy assertions). */
  raw: string;
  /** Parsed body: JSON, or form fields, or null. */
  body: any;
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  return Buffer.concat(chunks).toString("utf8");
}

function parseBody(raw: string, contentType: string): any {
  if (!raw) return null;
  if (contentType.includes("application/x-www-form-urlencoded")) {
    return Object.fromEntries(new URLSearchParams(raw));
  }
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function send(res: ServerResponse, status: number, body?: unknown, headers: Record<string, string> = {}) {
  res.writeHead(status, { "content-type": "application/json", ...headers });
  res.end(body === undefined ? "" : JSON.stringify(body));
}

async function listenLoopback(server: Server): Promise<string> {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  return `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : 0}`;
}

function closeServer(server: Server): Promise<void> {
  return new Promise((resolve) => {
    server.closeAllConnections?.();
    server.close(() => resolve());
  });
}

function record(req: IncomingMessage, raw: string): RecordedRequest {
  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(req.headers)) headers[k.toLowerCase()] = Array.isArray(v) ? v.join(",") : String(v ?? "");
  return { method: String(req.method), url: String(req.url), headers, raw, body: parseBody(raw, headers["content-type"] ?? "") };
}

// ─── stub LTI platform ──────────────────────────────────────────────────────

export const LIS_INSTRUCTOR = "http://purl.imsglobal.org/vocab/lis/v2/membership#Instructor";
export const LIS_LEARNER = "http://purl.imsglobal.org/vocab/lis/v2/membership#Learner";
const AGS_CLAIM = "https://purl.imsglobal.org/spec/lti-ags/claim/endpoint";
const CUSTOM_CLAIM = "https://purl.imsglobal.org/spec/lti/claim/custom";
const DL_SETTINGS = "https://purl.imsglobal.org/spec/lti-dl/claim/deep_linking_settings";
const AGS_SCORE_SCOPE = "https://purl.imsglobal.org/spec/lti-ags/scope/score";
const AGS_LINEITEM_SCOPE = "https://purl.imsglobal.org/spec/lti-ags/scope/lineitem";

export interface StubLineItem {
  id: string;
  url: string;
  contextId: string;
  label: string;
  scoreMaximum: number;
  resourceId: string | null;
  tag: string | null;
  resourceLinkId: string;
  /** Scores the platform ACCEPTED (2xx), in order. */
  scores: Array<Record<string, unknown>>;
}

export interface StubResourceLink {
  id: string;
  title: string;
  url: string;
  contextId: string;
  custom: Record<string, string>;
  lineItemId: string | null;
}

export interface LaunchInput {
  sub: string;
  roles: string[];
  messageType?: "LtiResourceLinkRequest" | "LtiDeepLinkingRequest";
  context: { id: string; title?: string };
  resourceLink?: StubResourceLink | null;
  email?: string;
  name?: string;
  /** Deep-linking return URL (DL requests). */
  deepLinkReturnUrl?: string;
}

export interface StubLtiPlatform {
  host: string;
  issuer: string;
  base: string;
  clientId: string;
  deploymentId: string;
  /** Every request the platform received, in order. */
  requests: RecordedRequest[];
  /** Registration requests AIVO sent (body + Authorization). */
  registrations: Array<{ body: Record<string, any>; authorization?: string }>;
  lineItems: Map<string, StubLineItem>;
  resourceLinks: Map<string, StubResourceLink>;
  /** Answer the next N score POSTs with 503 (Retry-After: 0). */
  failNextScores: number;
  /** Token-endpoint outcomes (assertion verification). */
  tokenGrants: Array<{ ok: boolean; reason?: string; scope?: string }>;
  /** The jwks_uri AIVO registered (null before registration) — the ONLY place the platform reads AIVO's keys. */
  registeredJwksUri(): string | null;
  /** Sign an id_token for a launch, carrying the OIDC nonce. */
  signLaunch(nonce: string, input: LaunchInput): Promise<string>;
  /** Accept AIVO's deep-linking response: verify it, create links + line items. */
  acceptDeepLinkingResponse(jwt: string): Promise<StubResourceLink[]>;
  close(): Promise<void>;
}

export async function startStubLtiPlatform(opts: {
  host: string;
  fakeInternet: FakeInternet;
  clientId?: string;
  deploymentId?: string;
}): Promise<StubLtiPlatform> {
  const host = opts.host;
  const issuer = `https://${host}`;
  const clientId = opts.clientId ?? `aivo-${randomUUID().slice(0, 8)}`;
  const deploymentId = opts.deploymentId ?? "district-deployment-1";
  const pair = await jose.generateKeyPair("RS256", { extractable: true });
  const kid = "stub-platform-key";
  const pub = { ...(await jose.exportJWK(pair.publicKey)), kid, alg: "RS256", use: "sig" };
  const requests: RecordedRequest[] = [];
  const registrations: StubLtiPlatform["registrations"] = [];
  const lineItems = new Map<string, StubLineItem>();
  const resourceLinks = new Map<string, StubResourceLink>();
  const tokens = new Map<string, string[]>();
  const tokenGrants: StubLtiPlatform["tokenGrants"] = [];
  let seq = 0;

  const state = {
    failNextScores: 0,
  };

  function registeredJwksUri(): string | null {
    const reg = registrations[registrations.length - 1];
    return typeof reg?.body?.jwks_uri === "string" ? reg.body.jwks_uri : null;
  }

  /** The tool key set — fetched from the jwks_uri AIVO REGISTERED, as a platform does. */
  async function toolKeySet() {
    const jwksUri = registeredJwksUri();
    if (typeof jwksUri !== "string") throw new Error("tool not registered");
    const res = await opts.fakeInternet.realFetch(jwksUri);
    if (!res.ok) throw new Error(`tool jwks_uri answered ${res.status}`);
    return jose.createLocalJWKSet((await res.json()) as jose.JSONWebKeySet);
  }

  const server = createServer(async (req, res) => {
    const raw = await readBody(req);
    const r = record(req, raw);
    requests.push(r);
    const url = new URL(r.url, issuer);
    try {
      if (r.method === "GET" && url.pathname === "/.well-known/openid-configuration") {
        return send(res, 200, {
          issuer,
          authorization_endpoint: `${issuer}/auth`,
          token_endpoint: `${issuer}/token`,
          jwks_uri: `${issuer}/jwks`,
          registration_endpoint: `${issuer}/register`,
          "https://purl.imsglobal.org/spec/lti-platform-configuration": {
            product_family_code: "aivo-journey-stub",
            messages_supported: [{ type: "LtiResourceLinkRequest" }, { type: "LtiDeepLinkingRequest" }],
          },
        });
      }
      if (r.method === "POST" && url.pathname === "/register") {
        registrations.push({ body: r.body ?? {}, authorization: r.headers.authorization });
        return send(res, 200, {
          client_id: clientId,
          ...r.body,
          "https://purl.imsglobal.org/spec/lti-tool-configuration": {
            ...(r.body?.["https://purl.imsglobal.org/spec/lti-tool-configuration"] ?? {}),
            deployment_id: deploymentId,
          },
        });
      }
      if (r.method === "GET" && url.pathname === "/jwks") return send(res, 200, { keys: [pub] });
      if (r.method === "POST" && url.pathname === "/token") {
        const f = (r.body ?? {}) as Record<string, string>;
        if (f.grant_type !== "client_credentials" || !f.client_assertion) {
          tokenGrants.push({ ok: false, reason: "invalid_request" });
          return send(res, 400, { error: "invalid_request" });
        }
        try {
          await jose.jwtVerify(f.client_assertion, await toolKeySet(), {
            issuer: clientId,
            subject: clientId,
            audience: `${issuer}/token`,
          });
        } catch (err: any) {
          tokenGrants.push({ ok: false, reason: `invalid_client:${err?.code ?? err?.message}` });
          return send(res, 401, { error: "invalid_client" });
        }
        const scopes = String(f.scope ?? "").split(" ").filter(Boolean);
        const token = `stub-ags-${randomUUID()}`;
        tokens.set(token, scopes);
        tokenGrants.push({ ok: true, scope: f.scope });
        return send(res, 200, { access_token: token, token_type: "Bearer", expires_in: 3600, scope: scopes.join(" ") });
      }
      const scoreMatch = /^\/api\/lti\/courses\/([^/]+)\/line_items\/([^/]+)\/scores$/.exec(url.pathname);
      if (r.method === "POST" && scoreMatch) {
        const item = lineItems.get(decodeURIComponent(scoreMatch[2]));
        const bearer = (r.headers.authorization ?? "").replace(/^Bearer /, "");
        const granted = tokens.get(bearer);
        if (!granted || !granted.includes(AGS_SCORE_SCOPE)) return send(res, 401, { error: "invalid_token" });
        if (!item || item.contextId !== decodeURIComponent(scoreMatch[1])) return send(res, 404, { error: "line_item_not_found" });
        if (r.headers["content-type"] !== "application/vnd.ims.lis.v1.score+json") {
          return send(res, 415, { error: "unsupported_media_type" });
        }
        if (state.failNextScores > 0) {
          state.failNextScores -= 1;
          return send(res, 503, { error: "maintenance" }, { "retry-after": "0" });
        }
        item.scores.push(r.body);
        return send(res, 200, {});
      }
      return send(res, 404, { error: "not_found" });
    } catch (err: any) {
      return send(res, 500, { error: String(err?.message ?? err) });
    }
  });
  const base = await listenLoopback(server);
  opts.fakeInternet.route(host, base);

  async function signLaunch(nonce: string, input: LaunchInput): Promise<string> {
    const link = input.resourceLink ?? null;
    const item = link?.lineItemId ? lineItems.get(link.lineItemId) : undefined;
    const claims: Record<string, unknown> = {
      nonce,
      "https://purl.imsglobal.org/spec/lti/claim/message_type": input.messageType ?? "LtiResourceLinkRequest",
      "https://purl.imsglobal.org/spec/lti/claim/version": "1.3.0",
      "https://purl.imsglobal.org/spec/lti/claim/deployment_id": deploymentId,
      "https://purl.imsglobal.org/spec/lti/claim/roles": input.roles,
      "https://purl.imsglobal.org/spec/lti/claim/context": input.context,
      ...(input.email ? { email: input.email } : {}),
      ...(input.name ? { name: input.name } : {}),
    };
    if (link) {
      claims["https://purl.imsglobal.org/spec/lti/claim/resource_link"] = { id: link.id, title: link.title };
      claims["https://purl.imsglobal.org/spec/lti/claim/target_link_uri"] = link.url;
      claims[CUSTOM_CLAIM] = link.custom;
      if (item) {
        claims[AGS_CLAIM] = {
          scope: [AGS_SCORE_SCOPE, AGS_LINEITEM_SCOPE],
          lineitems: `${issuer}/api/lti/courses/${encodeURIComponent(input.context.id)}/line_items`,
          lineitem: item.url,
        };
      }
    }
    if ((input.messageType ?? "LtiResourceLinkRequest") === "LtiDeepLinkingRequest") {
      claims[DL_SETTINGS] = {
        deep_link_return_url: input.deepLinkReturnUrl ?? `${issuer}/deep_link_return`,
        accept_types: ["ltiResourceLink"],
        accept_presentation_document_targets: ["iframe", "window"],
        accept_multiple: true,
        data: `dl-${randomUUID().slice(0, 8)}`,
      };
    }
    return new jose.SignJWT(claims)
      .setProtectedHeader({ alg: "RS256", kid })
      .setIssuer(issuer)
      .setAudience(clientId)
      .setSubject(input.sub)
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(pair.privateKey);
  }

  async function acceptDeepLinkingResponse(jwt: string): Promise<StubResourceLink[]> {
    const { payload } = await jose.jwtVerify(jwt, await toolKeySet(), {
      issuer: clientId,
      audience: issuer,
    });
    if (payload["https://purl.imsglobal.org/spec/lti/claim/message_type"] !== "LtiDeepLinkingResponse") {
      throw new Error("not a deep-linking response");
    }
    if (payload["https://purl.imsglobal.org/spec/lti/claim/deployment_id"] !== deploymentId) {
      throw new Error("deployment mismatch");
    }
    const items = (payload["https://purl.imsglobal.org/spec/lti-dl/claim/content_items"] ?? []) as Array<Record<string, any>>;
    const contextId = String(pendingContext.id ?? "");
    const created: StubResourceLink[] = [];
    for (const ci of items) {
      if (ci.type !== "ltiResourceLink") throw new Error(`unsupported content item ${ci.type}`);
      seq += 1;
      const linkId = `rl-${seq}`;
      let lineItemId: string | null = null;
      if (ci.lineItem && typeof ci.lineItem === "object") {
        lineItemId = `li-${seq}`;
        lineItems.set(lineItemId, {
          id: lineItemId,
          url: `${issuer}/api/lti/courses/${encodeURIComponent(contextId)}/line_items/${lineItemId}`,
          contextId,
          label: String(ci.lineItem.label ?? ci.title ?? ""),
          scoreMaximum: Number(ci.lineItem.scoreMaximum),
          resourceId: ci.lineItem.resourceId ?? null,
          tag: ci.lineItem.tag ?? null,
          resourceLinkId: linkId,
          scores: [],
        });
      }
      const custom: Record<string, string> = {};
      for (const [k, v] of Object.entries(ci.custom ?? {})) custom[k] = String(v);
      const link: StubResourceLink = { id: linkId, title: String(ci.title ?? ""), url: String(ci.url ?? ""), contextId, custom, lineItemId };
      resourceLinks.set(linkId, link);
      created.push(link);
    }
    return created;
  }

  // The course the next deep-linking response belongs to (set by the test
  // when it launches the teacher's deep-linking request).
  const pendingContext: { id?: string } = {};

  const platform = {
    host,
    issuer,
    base,
    clientId,
    deploymentId,
    requests,
    registrations,
    lineItems,
    resourceLinks,
    tokenGrants,
    get failNextScores() {
      return state.failNextScores;
    },
    set failNextScores(n: number) {
      state.failNextScores = n;
    },
    registeredJwksUri,
    signLaunch: async (nonce: string, input: LaunchInput) => {
      if ((input.messageType ?? "LtiResourceLinkRequest") === "LtiDeepLinkingRequest") pendingContext.id = input.context.id;
      return signLaunch(nonce, input);
    },
    acceptDeepLinkingResponse,
    close: () => closeServer(server),
  };
  return platform as StubLtiPlatform;
}

// ─── stub Google Classroom API ──────────────────────────────────────────────

export const GOOGLE_CLASSROOM_HOST = "classroom.googleapis.com";

export interface StubCourseWork {
  id: string;
  courseId: string;
  body: Record<string, any>;
  /** userId → submission */
  submissions: Map<string, { id: string; userId: string; assignedGrade?: number; draftGrade?: number; patches: Array<Record<string, any>> }>;
}

export interface StubGoogleClassroom {
  requests: RecordedRequest[];
  courseWork: Map<string, StubCourseWork>;
  /** Google user ids enrolled as students, per course. */
  students: Map<string, Set<string>>;
  accessToken: string;
  /** Answer the next N studentSubmissions.patch calls with 503. */
  failNextPatches: number;
  close(): Promise<void>;
}

export async function startStubGoogleClassroom(opts: {
  fakeInternet: FakeInternet;
  accessToken: string;
}): Promise<StubGoogleClassroom> {
  const requests: RecordedRequest[] = [];
  const courseWork = new Map<string, StubCourseWork>();
  const students = new Map<string, Set<string>>();
  const state = { failNextPatches: 0 };
  let seq = 0;

  const server = createServer(async (req, res) => {
    const raw = await readBody(req);
    const r = record(req, raw);
    requests.push(r);
    const url = new URL(r.url, `https://${GOOGLE_CLASSROOM_HOST}`);
    if ((r.headers.authorization ?? "") !== `Bearer ${opts.accessToken}`) {
      return send(res, 401, { error: { code: 401, status: "UNAUTHENTICATED" } });
    }
    const create = /^\/v1\/courses\/([^/]+)\/courseWork$/.exec(url.pathname);
    if (r.method === "POST" && create) {
      seq += 1;
      const id = `cw-${seq}`;
      const courseId = decodeURIComponent(create[1]);
      courseWork.set(id, { id, courseId, body: r.body ?? {}, submissions: new Map() });
      // Classroom creates one submission per enrolled student.
      for (const userId of students.get(courseId) ?? []) {
        courseWork.get(id)!.submissions.set(userId, { id: `sub-${id}-${userId}`, userId, patches: [] });
      }
      return send(res, 200, { id, courseId, ...(r.body ?? {}), alternateLink: `https://classroom.google.com/c/x/a/${id}` });
    }
    const list = /^\/v1\/courses\/([^/]+)\/courseWork\/([^/]+)\/studentSubmissions$/.exec(url.pathname);
    if (r.method === "GET" && list) {
      const cw = courseWork.get(decodeURIComponent(list[2]));
      if (!cw || cw.courseId !== decodeURIComponent(list[1])) return send(res, 404, { error: { code: 404 } });
      const userId = url.searchParams.get("userId");
      const subs = [...cw.submissions.values()].filter((s) => !userId || s.userId === userId);
      return send(res, 200, { studentSubmissions: subs.map((s) => ({ id: s.id, userId: s.userId, courseWorkId: cw.id, state: "CREATED" })) });
    }
    const patch = /^\/v1\/courses\/([^/]+)\/courseWork\/([^/]+)\/studentSubmissions\/([^/]+)$/.exec(url.pathname);
    if (r.method === "PATCH" && patch) {
      const cw = courseWork.get(decodeURIComponent(patch[2]));
      const sub = cw ? [...cw.submissions.values()].find((s) => s.id === decodeURIComponent(patch[3])) : undefined;
      if (!cw || !sub) return send(res, 404, { error: { code: 404 } });
      if (state.failNextPatches > 0) {
        state.failNextPatches -= 1;
        return send(res, 503, { error: { code: 503, status: "UNAVAILABLE" } });
      }
      const mask = (url.searchParams.get("updateMask") ?? "").split(",");
      sub.patches.push(r.body ?? {});
      if (mask.includes("assignedGrade")) sub.assignedGrade = r.body?.assignedGrade;
      if (mask.includes("draftGrade")) sub.draftGrade = r.body?.draftGrade;
      return send(res, 200, { id: sub.id, userId: sub.userId, assignedGrade: sub.assignedGrade, draftGrade: sub.draftGrade });
    }
    return send(res, 404, { error: { code: 404 } });
  });
  const base = await listenLoopback(server);
  opts.fakeInternet.route(GOOGLE_CLASSROOM_HOST, base);
  return {
    requests,
    courseWork,
    students,
    accessToken: opts.accessToken,
    get failNextPatches() {
      return state.failNextPatches;
    },
    set failNextPatches(n: number) {
      state.failNextPatches = n;
    },
    close: () => closeServer(server),
  } as StubGoogleClassroom;
}

// ─── stub identity-svc + tenant-svc (in-process journeys) ──────────────────

export interface StubDirectory {
  base: string;
  calls: Array<{ path: string; body: any; authorized: boolean }>;
  close(): Promise<void>;
}

/**
 * identity-svc §B1 link-user and tenant-svc §C2/§C3 course-link + enroll,
 * implemented over the shared database just far enough for a journey
 * (the real routes are pinned by their own suites and booted for real by
 * the e2e lane). Bearer = INTERNAL_SERVICE_TOKEN; tenant-scoped lookups.
 */
export async function startStubDirectory(opts: { db: any; S: any; token: string }): Promise<StubDirectory> {
  const { db, S } = opts;
  const { and, eq, isNull, sql } = await import("drizzle-orm");
  const calls: StubDirectory["calls"] = [];

  async function liveConsent(tenantId: string) {
    const [c] = await db
      .select({ basis: S.tenantStudentDataConsent.basis })
      .from(S.tenantStudentDataConsent)
      .where(and(eq(S.tenantStudentDataConsent.tenantId, tenantId), isNull(S.tenantStudentDataConsent.revokedAt)))
      .limit(1);
    return !!c;
  }

  async function linkUser(b: any): Promise<[number, unknown]> {
    const [tenant] = await db.select({ id: S.tenants.id }).from(S.tenants).where(eq(S.tenants.id, b.tenantId)).limit(1);
    if (!tenant) return [404, { error: "tenant_not_found" }];
    if (b.role !== "TEACHER" && b.role !== "LEARNER") return [422, { error: "role_not_provisionable" }];
    if (b.role === "LEARNER" && !(await liveConsent(b.tenantId))) return [403, { error: "consent_basis_missing" }];
    const identity = and(
      eq(S.lmsUserLinks.tenantId, b.tenantId),
      eq(S.lmsUserLinks.provider, b.provider),
      eq(S.lmsUserLinks.issuer, b.issuer),
      eq(S.lmsUserLinks.externalUserId, b.externalUserId),
    );
    const [existing] = await db.select().from(S.lmsUserLinks).where(identity).limit(1);
    if (existing) {
      if (existing.aivoRole !== b.role) return [409, { error: "role_conflict" }];
      await db.update(S.lmsUserLinks).set({ lastSeenAt: new Date() }).where(eq(S.lmsUserLinks.id, existing.id));
      return [200, { userId: existing.aivoUserId, learnerId: existing.aivoLearnerId ?? null, matchedBy: existing.matchedBy, created: false }];
    }
    let userId: string | null = null;
    let learnerId: string | null = null;
    let matchedBy: "roster" | "email" | "created" = "created";
    if (b.email) {
      const [u] = await db
        .select()
        .from(S.users)
        .where(and(eq(S.users.tenantId, b.tenantId), sql`lower(${S.users.email}) = lower(${b.email})`))
        .limit(1);
      if (u) {
        if (u.role !== b.role) return [409, { error: "role_conflict" }];
        userId = u.id;
        matchedBy = "email";
        if (b.role === "LEARNER") {
          const [l] = await db.select().from(S.learners).where(and(eq(S.learners.userId, u.id), eq(S.learners.tenantId, b.tenantId))).limit(1);
          if (!l) return [409, { error: "learner_row_missing" }];
          learnerId = l.id;
        }
      }
    }
    let created = false;
    if (!userId) {
      created = true;
      if (b.role === "TEACHER") {
        const [u] = await db
          .insert(S.users)
          .values({ tenantId: b.tenantId, role: "TEACHER", name: b.name || b.email || "Teacher", email: b.email ?? null, schoolId: b.schoolId ?? null, provisionedBy: "lms" })
          .returning();
        userId = u.id;
      } else {
        const [parent] = await db
          .insert(S.users)
          .values({ tenantId: b.tenantId, role: "PARENT", name: `${b.name || "Student"} Family`, schoolId: b.schoolId ?? null })
          .returning();
        const [u] = await db
          .insert(S.users)
          .values({ tenantId: b.tenantId, role: "LEARNER", name: b.name || "Student", email: b.email ?? null, schoolId: b.schoolId ?? null, provisionedBy: "lms" })
          .returning();
        const [l] = await db
          .insert(S.learners)
          .values({ tenantId: b.tenantId, userId: u.id, parentId: parent.id, name: b.name || "Student", schoolId: b.schoolId ?? null })
          .returning();
        userId = u.id;
        learnerId = l.id;
      }
    }
    await db.insert(S.lmsUserLinks).values({
      tenantId: b.tenantId,
      provider: b.provider,
      issuer: b.issuer,
      externalUserId: b.externalUserId,
      aivoUserId: userId,
      aivoLearnerId: b.role === "LEARNER" ? learnerId : null,
      aivoRole: b.role,
      matchedBy,
    });
    return [200, { userId, learnerId, matchedBy, created }];
  }

  async function courseLink(b: any): Promise<[number, unknown]> {
    const where = and(
      eq(S.lmsCourseLinks.tenantId, b.tenantId),
      eq(S.lmsCourseLinks.provider, b.provider),
      eq(S.lmsCourseLinks.issuer, b.issuer ?? ""),
      eq(S.lmsCourseLinks.externalCourseId, b.externalCourseId),
    );
    const [existing] = await db.select().from(S.lmsCourseLinks).where(where).limit(1);
    if (existing) {
      if (b.teacherUserId) {
        await db
          .update(S.classrooms)
          .set({ teacherId: b.teacherUserId })
          .where(and(eq(S.classrooms.id, existing.classroomId), isNull(S.classrooms.teacherId)));
      }
      return [200, { classroomId: existing.classroomId, created: false }];
    }
    let schoolId: string | null = null;
    if (b.teacherUserId) {
      const [t] = await db.select().from(S.users).where(and(eq(S.users.id, b.teacherUserId), eq(S.users.tenantId, b.tenantId))).limit(1);
      if (!t) return [422, { error: "teacher_not_in_tenant" }];
      schoolId = t.schoolId ?? null;
    }
    if (!schoolId) {
      const active = await db
        .select({ id: S.schools.id })
        .from(S.schools)
        .where(and(eq(S.schools.tenantId, b.tenantId), eq(S.schools.status, "active")));
      if (active.length !== 1) return [409, { error: "school_unresolved" }];
      schoolId = active[0].id;
    }
    const [classroom] = await db
      .insert(S.classrooms)
      .values({ tenantId: b.tenantId, schoolId, name: String(b.title || b.externalCourseId).slice(0, 255), teacherId: b.teacherUserId ?? null })
      .returning();
    await db.insert(S.lmsCourseLinks).values({
      tenantId: b.tenantId,
      provider: b.provider,
      issuer: b.issuer ?? "",
      externalCourseId: b.externalCourseId,
      classroomId: classroom.id,
      title: b.title ?? null,
    });
    return [200, { classroomId: classroom.id, created: true }];
  }

  async function enroll(b: any): Promise<[number, unknown]> {
    const [c] = await db.select().from(S.classrooms).where(and(eq(S.classrooms.id, b.classroomId), eq(S.classrooms.tenantId, b.tenantId))).limit(1);
    if (!c) return [404, { error: "classroom_not_found" }];
    const [l] = await db.select().from(S.learners).where(and(eq(S.learners.id, b.learnerId), eq(S.learners.tenantId, b.tenantId))).limit(1);
    if (!l) return [404, { error: "learner_not_found" }];
    const [row] = await db
      .insert(S.classroomEnrollments)
      .values({ classroomId: b.classroomId, learnerId: b.learnerId })
      .onConflictDoUpdate({ target: [S.classroomEnrollments.classroomId, S.classroomEnrollments.learnerId], set: { removedAt: null } })
      .returning();
    return [200, { enrollmentId: row.id, created: true }];
  }

  const routes: Record<string, (b: any) => Promise<[number, unknown]>> = {
    "/internal/lms/link-user": linkUser,
    "/internal/lms/course-link": courseLink,
    "/internal/lms/enroll": enroll,
  };

  const server = createServer(async (req, res) => {
    const raw = await readBody(req);
    const path = String(req.url).split("?")[0];
    const auth = String(req.headers.authorization ?? "");
    const expected = `Bearer ${opts.token}`;
    const authorized =
      auth.length === expected.length && timingSafeEqual(Buffer.from(auth), Buffer.from(expected));
    let body: any = null;
    try {
      body = raw ? JSON.parse(raw) : null;
    } catch {
      body = null;
    }
    calls.push({ path, body, authorized });
    if (!authorized) return send(res, 401, { error: "unauthorized" });
    const handler = req.method === "POST" ? routes[path] : undefined;
    if (!handler) return send(res, 404, { error: "not_found" });
    if (req.headers["x-tenant-id"] && body?.tenantId && req.headers["x-tenant-id"] !== body.tenantId) {
      return send(res, 400, { error: "tenant_mismatch" });
    }
    try {
      const [status, out] = await handler(body ?? {});
      return send(res, status, out);
    } catch (err: any) {
      return send(res, 500, { error: "stub_failure", detail: String(err?.message ?? err) });
    }
  });
  const base = await listenLoopback(server);
  return { base, calls, close: () => closeServer(server) };
}
