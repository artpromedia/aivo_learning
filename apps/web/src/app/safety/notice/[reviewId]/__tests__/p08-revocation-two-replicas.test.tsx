/**
 * P08 — the safety notice and its acknowledgement close the revocation window
 * on EVERY web replica.
 *
 * Two web replicas are modelled as two independent module instances of the
 * real server code (vi.resetModules between the boots): each has its own
 * copy of services/safety/authority.ts and therefore its own process memory
 * — exactly the state a per-pod roster cache lived in — while both share the
 * web store (one database) and family-svc (one stateful fake at the fetch
 * boundary, helpers/fake-family-svc.ts, answering family-svc's real route
 * contracts). Every request goes through the real surfaces a signed-in adult
 * uses: the notice page (server component rendered to markup) and
 * POST /api/safety/notice/:reviewId/ack, with the same sealed session cookie
 * on both replicas (and, for a native client, the same Bearer token).
 *
 * The guardian is revoked the way the product revokes one: the issuing
 * parent's client (src/lib/api/wire/access.ts revokeGrant/suspendGrant/
 * restoreGrant) calls the BFF route of one replica, which forwards to
 * family-svc's POST /api/access/grants/:id/{revoke,suspend,restore} — a real
 * state change in the canonical store that every later roster read sees.
 *
 * What must hold, with the retired SAFETY_ROSTER_CACHE_MS set to its old
 * ceiling (30 s) and every request made well inside that window:
 *   - after a revocation (or suspension) commits, the very next notice load
 *     and acknowledge on BOTH replicas are refused — the neutral state, no
 *     child name, no review time, no contact — and nothing is mutated
 *     (status, acknowledged_at, version unchanged);
 *   - a family-svc outage is never bridged by an earlier positive answer:
 *     both replicas show a DISTINCT temporarily-unavailable state (still no
 *     child or review detail) and answer the acknowledge with a retryable 503;
 *   - a reinstated guardian and a currently assigned counselor succeed on
 *     both replicas; a counselor whose assignment is revoked is refused on
 *     both, on the next request;
 *   - tenant and recipient come from the verified session only;
 *   - each of these decisions is its own canonical read (never a cache).
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import * as jose from "jose";
import { and, eq } from "drizzle-orm";
import enMessages from "../../../../../../messages/en.json";
import type { Db } from "@/server/db/client";
import { FakeFamilySvc } from "@/server/services/safety/__tests__/helpers/fake-family-svc";

const h = vi.hoisted(() => ({
  db: null as unknown,
  cookie: undefined as string | undefined,
  bearer: undefined as string | undefined,
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && h.cookie ? { value: h.cookie } : undefined),
    delete: () => undefined,
  }),
  headers: async () => ({
    get: (name: string) => (name.toLowerCase() === "authorization" && h.bearer ? `Bearer ${h.bearer}` : null),
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
}));
vi.mock("next-intl/server", async () => {
  const messages = (await import("../../../../../../messages/en.json")).default as Record<string, unknown>;
  const lookup = (p: string): unknown =>
    p.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), messages);
  return {
    getLocale: async () => "en",
    getTranslations: async (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});
// Both replicas share ONE web store, as pods behind a load balancer share one Postgres.
vi.mock("@/server/db/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/db/client")>();
  return { ...actual, getDb: async () => h.db as Db };
});

// ── fixture ids (family-svc only answers for uuids) ────────────────────────
const TENANT = "0f8a1c2e-5b6d-4e7f-8a9b-0c1d2e3f4a08";
const LEARNER = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c08";
const OWNER = "2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d08"; // the parent who owns the learner in family-svc
const GUARDIAN = "3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e08"; // co-parent through a family-svc guardian grant
const COUNSELOR = "4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f08";
const STRANGER = "6f7a8b9c-0d1e-4f2a-8b3c-5d6e7f8a9b08";
const GRANT = "5e6f7a8b-9c0d-4e1f-8a2b-4c5d6e7f8a08";
const FAMILY_BASE = "https://family.internal.test";
const INTERNAL_KEY = "p08-internal-key";
const WEB_ORIGIN = "https://app.p08.test";
const CHILD_FIRST = "Zuri";
const CHILD_LAST = "Okafor";
const REVIEW_OPENED = new Date("2026-09-20T07:15:00.000Z");
const SECRET_REASON = "p08 secret crisis phrase";
const notice = enMessages.safety.notice;

type Schema = typeof import("@/server/db/schema");
interface Replica {
  name: string;
  authority: typeof import("@/server/services/safety/authority");
  /** This replica's own limiter module instance (its store override is per replica). */
  ratelimit: typeof import("@/server/core/ratelimit");
  render: (reviewId: string) => Promise<string>;
  ack: (reviewId: string, init?: { body?: string; headers?: Record<string, string> }) => Promise<{ status: number; retryAfter: string | null; text: string; body: { status?: string; data?: { acknowledgedAt?: string }; error?: { code?: string } } }>;
  bff: (req: Request, svc: string, path: string[]) => Promise<Response>;
}

let s: Schema;
let privateKeyPem: string;
let publicKeyPem: string;
let publicKey: jose.CryptoKey;
let privateKey: jose.CryptoKey;
let A: Replica;
let B: Replica;
let family: FakeFamilySvc;
let bffReplica: Replica;
let reviewId: string;
let cookies: Record<"owner" | "guardian" | "counselor" | "stranger", string>;

/** Boot one web replica: a fresh module instance of every server module it runs. */
async function bootReplica(name: string): Promise<Replica> {
  vi.resetModules();
  const { renderToStaticMarkup } = await import("react-dom/server");
  const page = await import("../page");
  const ackRoute = await import("@/app/api/safety/notice/[reviewId]/ack/route");
  const bffRoute = await import("@/app/api/bff/[svc]/[...path]/route");
  const authority = await import("@/server/services/safety/authority");
  const ratelimit = await import("@/server/core/ratelimit");
  return {
    name,
    authority,
    ratelimit,
    render: async (id) => renderToStaticMarkup(await page.default({ params: Promise.resolve({ reviewId: id }) })),
    ack: async (id, init = {}) => {
      const res = await ackRoute.POST(
        new Request(`${WEB_ORIGIN}/api/safety/notice/${encodeURIComponent(id)}/ack`, { method: "POST", body: init.body, headers: init.headers }),
        { params: Promise.resolve({ reviewId: id }) },
      );
      const text = await res.text();
      return { status: res.status, retryAfter: res.headers.get("retry-after"), text, body: JSON.parse(text) };
    },
    bff: (req, svc, path) => bffRoute.POST(req, { params: Promise.resolve({ svc, path }) }),
  };
}

/** The shared network: the browser's relative /api/bff calls reach a replica's BFF; the BFF's upstream calls reach family-svc. */
async function network(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const raw = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
  const url = raw.startsWith("/") ? `${WEB_ORIGIN}${raw}` : raw;
  if (url.startsWith(`${WEB_ORIGIN}/api/bff/`)) {
    const [svc, ...path] = url.slice(`${WEB_ORIGIN}/api/bff/`.length).split("?")[0].split("/").map(decodeURIComponent);
    return bffReplica.bff(new Request(url, { method: init?.method ?? "GET", headers: init?.headers, body: init?.body }), svc, path);
  }
  if (url.startsWith(FAMILY_BASE)) return family.fetch(url, init);
  throw new Error(`unexpected network call in test: ${url}`);
}

/** Act as a signed-in adult (cookie session), as the browser would. */
async function as<T>(cookie: string | undefined, fn: () => Promise<T>, bearer?: string): Promise<T> {
  h.cookie = cookie;
  h.bearer = bearer;
  try {
    return await fn();
  } finally {
    h.cookie = undefined;
    h.bearer = undefined;
  }
}

/** The parent's own client calls, through the BFF of the given replica. */
async function familyAction(kind: "revoke" | "suspend" | "restore", via: Replica): Promise<void> {
  const wire = await import("@/lib/api/wire/access");
  bffReplica = via;
  await as(cookies.owner, async () => {
    if (kind === "revoke") await wire.revokeGrant(GRANT, "custody order");
    else if (kind === "suspend") await wire.suspendGrant(GRANT, "pending review");
    else await wire.restoreGrant(GRANT);
  });
}

const db = () => h.db as Db;
const rowsOf = (recipientId: string) =>
  db()
    .select({ id: s.safetyNotifications.id, status: s.safetyNotifications.status, acknowledgedAt: s.safetyNotifications.acknowledgedAt, version: s.safetyNotifications.version })
    .from(s.safetyNotifications)
    .where(and(eq(s.safetyNotifications.tenantId, TENANT), eq(s.safetyNotifications.reviewId, reviewId), eq(s.safetyNotifications.recipientId, recipientId)));
const denials = () =>
  db()
    .select({ details: s.auditEvents.details, actorId: s.auditEvents.actorId })
    .from(s.auditEvents)
    .where(and(eq(s.auditEvents.tenantId, TENANT), eq(s.auditEvents.action, "safety_notice_denied")));

/** Nothing about the child or the review in a refusal — markup or JSON. */
function expectNothingDisclosed(text: string): void {
  expect(text).not.toContain(CHILD_FIRST);
  expect(text).not.toContain(CHILD_LAST);
  expect(text).not.toContain("2026-09-20");
  expect(text).not.toContain("<time");
  expect(text).not.toContain("guardian@p08.test");
  expect(text).not.toContain('data-testid="safety-notice"');
  expect(text).not.toContain('data-testid="safety-notice-ack"');
  expect(text).not.toContain(SECRET_REASON);
}

function expectNotice(html: string): void {
  expect(html).toContain('data-testid="safety-notice"');
  expect(html).toContain(`${CHILD_FIRST} ${CHILD_LAST}`);
  expect(html).toContain(`dateTime="${REVIEW_OPENED.toISOString()}"`);
}

beforeAll(async () => {
  const pair = await jose.generateKeyPair("RS256", { extractable: true });
  privateKey = pair.privateKey;
  publicKey = pair.publicKey;
  privateKeyPem = await jose.exportPKCS8(pair.privateKey);
  publicKeyPem = await jose.exportSPKI(pair.publicKey);
  vi.stubGlobal("fetch", network);
  A = await bootReplica("A");
  B = await bootReplica("B");
  s = await import("@/server/db/schema");
  const { sealSession } = await import("@/lib/auth/cookie-crypto");
  cookies = {
    owner: await sealSession({ userId: OWNER, role: "parent", tenantId: TENANT }),
    guardian: await sealSession({ userId: GUARDIAN, role: "parent", tenantId: TENANT }),
    counselor: await sealSession({ userId: COUNSELOR, role: "therapist", tenantId: TENANT }),
    stranger: await sealSession({ userId: STRANGER, role: "parent", tenantId: TENANT }),
  };
}, 180_000);

beforeEach(async () => {
  // The identity keypair the BFF mints with and family-svc / getActor verify with.
  vi.stubEnv("JWT_PRIVATE_KEY", privateKeyPem);
  vi.stubEnv("JWT_PUBLIC_KEY", publicKeyPem);
  vi.stubEnv("FAMILY_SVC_URL", FAMILY_BASE);
  vi.stubEnv("INTERNAL_SERVICE_KEY", INTERNAL_KEY);
  // The retired knob at the ceiling the old per-pod cache honoured: whatever
  // it says, no decision may come from process memory.
  vi.stubEnv("SAFETY_ROSTER_CACHE_MS", "30000");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);

  const { createTestDb } = await vi.importActual<typeof import("@/server/db/client")>("@/server/db/client");
  h.db = await createTestDb();
  family = new FakeFamilySvc(FAMILY_BASE, INTERNAL_KEY, publicKey);
  family.addLearner({ tenantId: TENANT, learnerId: LEARNER, ownerId: OWNER });
  family.addGrant({ id: GRANT, tenantId: TENANT, learnerId: LEARNER, userId: GUARDIAN, relationship: "guardian", grantedBy: OWNER });

  await db().insert(s.tenants).values({ id: TENANT, name: "P08 District", type: "district" }).onConflictDoNothing();
  // The web mirror is additive-only: it keeps listing the guardian after
  // family-svc revokes them, so a denial can only come from the canonical read.
  await db().insert(s.learners).values({ id: LEARNER, tenantId: TENANT, firstName: CHILD_FIRST, lastName: CHILD_LAST, grade: "Grade 5", guardianIds: [OWNER, GUARDIAN] });
  await db().insert(s.people).values([
    { id: OWNER, tenantId: TENANT, name: "Olu Okafor", email: "owner@p08.test", role: "parent" },
    { id: GUARDIAN, tenantId: TENANT, name: "Gina Okafor", email: "guardian@p08.test", role: "parent" },
    { id: COUNSELOR, tenantId: TENANT, name: "Cal Counselor", email: "counselor@p08.test", role: "therapist" },
    { id: STRANGER, tenantId: TENANT, name: "Stan Stranger", email: "stranger@p08.test", role: "parent" },
  ]);
  const [profile] = await db()
    .insert(s.iepProfiles)
    .values({ tenantId: TENANT, learnerId: LEARNER, status: "active", lifecycleState: "active", reviewDate: new Date() })
    .returning();
  await db().insert(s.iepServices).values({ tenantId: TENANT, profileId: profile.id, name: "Counseling", providerId: COUNSELOR, providerName: "Cal Counselor" });
  const [review] = await db()
    .insert(s.guardrailReviews)
    .values({ tenantId: TENANT, learnerId: LEARNER, kind: "crisis", status: "open", note: SECRET_REASON, createdAt: REVIEW_OPENED })
    .returning();
  reviewId = review.id;

  // The real enqueue and send path (replica A's modules): one intent per
  // current adult, each accepted by the channel — so each is acknowledgeable.
  const { notifyCrisis } = await import("@/server/services/safety/notify");
  const { deliverDueSafetyNotifications } = await import("@/server/services/safety/delivery");
  await notifyCrisis(db(), { tenantId: TENANT, learnerId: LEARNER, reason: SECRET_REASON, reviewId, eventKey: "p08" });
  const sent = await deliverDueSafetyNotifications(db(), {
    channel: async (m) => ({ outcome: "accepted", providerMessageId: `pm-${m.toContact}` }),
    concurrency: 1,
  });
  expect(sent).toMatchObject({ accepted: 3, suppressed: 0, authorityDeferred: 0 });
}, 120_000);

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("P08 — two web replicas, one canonical guardian authority", () => {
  it("the replicas are independent module instances (each has its own process memory)", () => {
    expect(A.authority).not.toBe(B.authority);
    expect(A.render).not.toBe(B.render);
  });

  it("a guardian revoked through family-svc's grant route is refused on BOTH replicas on the very next notice load and acknowledge — nothing disclosed, nothing mutated", async () => {
    // Prime: the guardian opens the notice on both replicas while authorized.
    const primedAt = Date.now();
    for (const replica of [A, B]) expectNotice(await as(cookies.guardian, () => replica.render(reviewId)));
    const before = await rowsOf(GUARDIAN);
    expect(before.map((r) => r.status)).toEqual(["accepted"]);

    // The issuing parent revokes the grant through the product's own client → replica A's BFF → family-svc.
    await familyAction("revoke", A);
    expect(family.grantStatus(GRANT)).toBe("REVOKED");
    expect(family.currentGuardianIds(TENANT, LEARNER)).toEqual([OWNER]);
    const afterRevoke = family.log.length;

    // Immediately — well inside the window the old per-pod cache honoured
    // (SAFETY_ROSTER_CACHE_MS=30000 here) — the same session on both replicas, concurrently.
    const [htmlA, htmlB, ackA, ackB] = await as(cookies.guardian, () =>
      Promise.all([A.render(reviewId), B.render(reviewId), A.ack(reviewId), B.ack(reviewId)]),
    );
    expect(Date.now() - primedAt).toBeLessThan(30_000);

    for (const html of [htmlA, htmlB]) {
      expect(html).toContain('data-testid="safety-notice-empty"');
      expect(html).not.toContain('data-testid="safety-notice-unavailable"');
      expectNothingDisclosed(html);
    }
    for (const ack of [ackA, ackB]) {
      expect(ack.status).toBe(404);
      expect(ack.body.error?.code).toBe("NOT_FOUND");
      expectNothingDisclosed(ack.text);
    }
    // No mutation: status, acknowledged_at and version exactly as before.
    expect(await rowsOf(GUARDIAN)).toEqual(before);
    // Each refusal was decided on its own canonical read, never on a cached answer.
    const reads = family.rosterReads(afterRevoke);
    expect(reads).toHaveLength(4);
    expect(reads.every((r) => r.cache === "no-store")).toBe(true);
    const denied = await denials();
    expect(denied.map((d) => (d.details as { reason: string; action: string }).reason)).toEqual(Array(4).fill("guardian_removed"));
    expect(denied.map((d) => (d.details as { action: string }).action).sort()).toEqual(["acknowledge", "acknowledge", "view", "view"]);
    expect(JSON.stringify(denied)).not.toContain(SECRET_REASON);

    // The adults who still hold a relationship are unaffected, on both replicas.
    for (const replica of [A, B]) {
      expectNotice(await as(cookies.owner, () => replica.render(reviewId)));
      expectNotice(await as(cookies.counselor, () => replica.render(reviewId)));
    }
    const counselorAck = await as(cookies.counselor, () => B.ack(reviewId));
    expect(counselorAck.status).toBe(200);
    expect((await rowsOf(COUNSELOR))[0]).toMatchObject({ status: "acknowledged" });
  });

  it("a native client (Bearer token, no cookie) of the revoked guardian is refused the same way on both replicas", async () => {
    const token = await new jose.SignJWT({ sub: GUARDIAN, tenantId: TENANT, role: "PARENT", availableRoles: ["PARENT"], token_use: "access" })
      .setProtectedHeader({ alg: "RS256" })
      .setIssuedAt()
      .setExpirationTime("15m")
      .setIssuer("aivo:identity-svc")
      .sign(privateKey);
    // Authorized first (primes whatever either replica might remember) …
    expect((await as(undefined, () => A.ack(reviewId), token)).status).toBe(200);
    const acked = await rowsOf(GUARDIAN);
    expect(acked[0].status).toBe("acknowledged");
    // … a second review for the same adult, LEFT UNACKNOWLEDGED (accepted by
    // the channel, acknowledgeable), then the revocation. h4 (P08 review):
    // this test used to acknowledge review 2 before the revocation and then
    // re-send the acknowledge for review 1, so both rows it compared were
    // already `acknowledged` — an acknowledge that wrote before checking
    // authority could not change them, and the test could not fail.
    const [review2] = await db()
      .insert(s.guardrailReviews)
      .values({ tenantId: TENANT, learnerId: LEARNER, kind: "crisis", status: "open", note: SECRET_REASON, createdAt: REVIEW_OPENED })
      .returning();
    const { notifyCrisis } = await import("@/server/services/safety/notify");
    const { deliverDueSafetyNotifications } = await import("@/server/services/safety/delivery");
    await notifyCrisis(db(), { tenantId: TENANT, learnerId: LEARNER, reason: SECRET_REASON, reviewId: review2.id, eventKey: "p08-2" });
    await deliverDueSafetyNotifications(db(), { channel: async (m) => ({ outcome: "accepted", providerMessageId: `pm2-${m.toContact}` }), concurrency: 1 });
    const guardianRows2 = () =>
      db()
        .select({ status: s.safetyNotifications.status, acknowledgedAt: s.safetyNotifications.acknowledgedAt, version: s.safetyNotifications.version })
        .from(s.safetyNotifications)
        .where(and(eq(s.safetyNotifications.reviewId, review2.id), eq(s.safetyNotifications.recipientId, GUARDIAN)));
    const before = await guardianRows2();
    // Precondition that makes the no-change assertion meaningful: the row an
    // acknowledge WOULD change.
    expect(before).toHaveLength(1);
    expect(before[0].status).toBe("accepted");
    expect(before[0].acknowledgedAt).toBeNull();

    await familyAction("revoke", B);

    // The revoked adult's native client acknowledges the UNACKNOWLEDGED review
    // on both replicas: refused, and that row is exactly as it was.
    for (const replica of [A, B]) {
      const res = await as(undefined, () => replica.ack(review2.id), token);
      expect(res.status).toBe(404);
      expectNothingDisclosed(res.text);
    }
    expect(await guardianRows2()).toEqual(before);
    // And the already-acknowledged review is untouched too.
    for (const replica of [A, B]) {
      const res = await as(undefined, () => replica.ack(reviewId), token);
      expect(res.status).toBe(404);
      expectNothingDisclosed(res.text);
    }
    expect(await rowsOf(GUARDIAN)).toEqual(acked);
  });

  it("a suspended guardian is refused on both replicas; once family-svc restores the grant the same sessions open and acknowledge on both", async () => {
    for (const replica of [A, B]) expectNotice(await as(cookies.guardian, () => replica.render(reviewId)));
    const before = await rowsOf(GUARDIAN);

    await familyAction("suspend", B);
    expect(family.grantStatus(GRANT)).toBe("SUSPENDED");
    for (const replica of [A, B]) {
      const html = await as(cookies.guardian, () => replica.render(reviewId));
      expect(html).toContain('data-testid="safety-notice-empty"');
      expectNothingDisclosed(html);
      const ack = await as(cookies.guardian, () => replica.ack(reviewId));
      expect(ack.status).toBe(404);
      expectNothingDisclosed(ack.text);
    }
    expect(await rowsOf(GUARDIAN)).toEqual(before);

    // Reinstated through the same canonical route family: valid again on both replicas at once.
    await familyAction("restore", A);
    expect(family.grantStatus(GRANT)).toBe("ACCEPTED");
    for (const replica of [A, B]) expectNotice(await as(cookies.guardian, () => replica.render(reviewId)));
    const first = await as(cookies.guardian, () => A.ack(reviewId));
    expect(first.status).toBe(200);
    const second = await as(cookies.guardian, () => B.ack(reviewId));
    expect(second.status).toBe(200);
    expect(second.body.data?.acknowledgedAt).toBe(first.body.data?.acknowledgedAt); // idempotent across replicas
    const after = await rowsOf(GUARDIAN);
    expect(after[0].status).toBe("acknowledged");
    expect(after[0].version).toBe(before[0].version + 1);
  });

  it("a family-svc outage is never bridged by an earlier positive answer: both replicas show the distinct unavailable state and refuse the acknowledge with a retryable 503", async () => {
    for (const replica of [A, B]) expectNotice(await as(cookies.guardian, () => replica.render(reviewId)));
    const before = await rowsOf(GUARDIAN);

    for (const outage of ["network", 503] as const) {
      family.outage = outage;
      for (const replica of [A, B]) {
        const html = await as(cookies.guardian, () => replica.render(reviewId));
        expect(html).toContain('data-testid="safety-notice-unavailable"');
        expect(html).not.toContain('data-testid="safety-notice-empty"');
        expect(html).toContain(notice.unavailableTitle.replace(/'/g, "&#x27;"));
        // A retry to the same notice and the verified safety guidance — nothing about the child.
        expect(html).toContain(`href="/safety/notice/${reviewId}"`);
        expect(html).toContain("tell an adult near you right now");
        expectNothingDisclosed(html);

        const ack = await as(cookies.guardian, () => replica.ack(reviewId));
        expect(ack.status).toBe(503);
        expect(ack.body.error?.code).toBe("UNAVAILABLE");
        expect(Number(ack.retryAfter)).toBeGreaterThan(0);
        expectNothingDisclosed(ack.text);
      }
    }
    expect(await rowsOf(GUARDIAN)).toEqual(before);
    const reasons = (await denials()).map((d) => (d.details as { reason: string }).reason);
    expect(reasons).toEqual(Array(8).fill("canonical_unavailable"));

    // A non-recipient still learns nothing — not even that family-svc is down.
    const strangerHtml = await as(cookies.stranger, () => A.render(reviewId));
    expect(strangerHtml).toContain('data-testid="safety-notice-empty"');
    expect((await as(cookies.stranger, () => B.ack(reviewId))).status).toBe(404);

    // A currently assigned counselor is decided from the web store alone and is served during the outage.
    const readsBefore = family.rosterReads().length;
    for (const replica of [A, B]) expectNotice(await as(cookies.counselor, () => replica.render(reviewId)));
    expect((await as(cookies.counselor, () => A.ack(reviewId))).status).toBe(200);
    expect(family.rosterReads().length).toBe(readsBefore);

    // family-svc is back: the guardian is served again on both replicas.
    family.outage = false;
    for (const replica of [A, B]) expectNotice(await as(cookies.guardian, () => replica.render(reviewId)));
    expect((await as(cookies.guardian, () => B.ack(reviewId))).status).toBe(200);
  });

  it("a counselor whose assignment is revoked is refused on both replicas on the next request, with nothing mutated", async () => {
    for (const replica of [A, B]) expectNotice(await as(cookies.counselor, () => replica.render(reviewId)));
    const before = await rowsOf(COUNSELOR);
    const [profile] = await db().select({ id: s.iepProfiles.id }).from(s.iepProfiles).where(eq(s.iepProfiles.learnerId, LEARNER));
    await db().insert(s.iepTeamMembers).values({ tenantId: TENANT, profileId: profile.id, learnerId: LEARNER, personId: COUNSELOR, role: "therapist", active: false });

    for (const replica of [A, B]) {
      const html = await as(cookies.counselor, () => replica.render(reviewId));
      expect(html).toContain('data-testid="safety-notice-empty"');
      expectNothingDisclosed(html);
      const ack = await as(cookies.counselor, () => replica.ack(reviewId));
      expect(ack.status).toBe(404);
      expectNothingDisclosed(ack.text);
    }
    expect(await rowsOf(COUNSELOR)).toEqual(before);
    const reasons = (await denials()).filter((d) => d.actorId === COUNSELOR).map((d) => (d.details as { reason: string }).reason);
    expect(reasons).toEqual(Array(4).fill("assignment_revoked"));
  });

  it("tenant and recipient come from the verified session only: a request naming another adult or tenant acts as its own account", async () => {
    const before = await rowsOf(GUARDIAN);
    for (const replica of [A, B]) {
      const res = await as(cookies.stranger, () =>
        replica.ack(reviewId, {
          body: JSON.stringify({ recipientId: GUARDIAN, tenantId: TENANT }),
          headers: { "content-type": "application/json", "x-aivo-user": GUARDIAN, "x-tenant-id": TENANT },
        }),
      );
      expect(res.status).toBe(404);
      expectNothingDisclosed(res.text);
    }
    expect(await rowsOf(GUARDIAN)).toEqual(before);
    // Signed out: no identity at all.
    expect((await as(undefined, () => A.ack(reviewId))).status).toBe(401);
  });
});

describe("P08 — the notice page's own budget", () => {
  it("a load over the per-user limit gets the unavailable state and costs family-svc nothing", async () => {
    vi.stubEnv("RATE_LIMIT_MAX", "2");
    const C = await bootReplica("C (RATE_LIMIT_MAX=2)");
    expectNotice(await as(cookies.guardian, () => C.render(reviewId)));
    expectNotice(await as(cookies.guardian, () => C.render(reviewId)));
    const reads = family.rosterReads().length;
    const limited = await as(cookies.guardian, () => C.render(reviewId));
    expect(limited).toContain('data-testid="safety-notice-unavailable"');
    expectNothingDisclosed(limited);
    expect(family.rosterReads().length).toBe(reads);
  });

  it("the budget is spent on the ROSTER READ only: an assigned counselor is never limited by it (h4)", async () => {
    vi.stubEnv("RATE_LIMIT_MAX", "1");
    const C = await bootReplica("C (RATE_LIMIT_MAX=1)");
    const reads = family.rosterReads().length;
    for (let i = 0; i < 4; i++) expectNotice(await as(cookies.counselor, () => C.render(reviewId)));
    expect(family.rosterReads().length).toBe(reads);
    // The guardian's budget is untouched by the counselor's loads.
    expectNotice(await as(cookies.guardian, () => C.render(reviewId)));
    expect(await as(cookies.guardian, () => C.render(reviewId))).toContain('data-testid="safety-notice-unavailable"');
  });

  it("the acknowledge service takes the same gate: a counselor never asks it; a declined guardian read changes and audits nothing (h4)", async () => {
    const { acknowledgeSafetyNoticeForRecipient } = await import("@/server/services/safety/delivery");
    const decline = vi.fn(async () => false);
    const before = await rowsOf(GUARDIAN);
    const reads = family.rosterReads().length;
    const declined = await acknowledgeSafetyNoticeForRecipient(db(), { tenantId: TENANT, reviewId, recipientId: GUARDIAN }, { rosterGate: { admit: decline } });
    expect(declined).toMatchObject({ unavailable: true, throttled: true, changed: 0, acknowledgedAt: null });
    expect(decline).toHaveBeenCalledTimes(1);
    expect(family.rosterReads().length).toBe(reads);
    expect(await rowsOf(GUARDIAN)).toEqual(before);
    expect((await denials()).filter((d) => d.actorId === GUARDIAN)).toHaveLength(0);

    const counselorGate = vi.fn(async () => false);
    const counselor = await acknowledgeSafetyNoticeForRecipient(db(), { tenantId: TENANT, reviewId, recipientId: COUNSELOR }, { rosterGate: { admit: counselorGate } });
    expect(counselorGate).not.toHaveBeenCalled();
    expect(counselor.acknowledgedAt).not.toBeNull();

    const admitted = await acknowledgeSafetyNoticeForRecipient(db(), { tenantId: TENANT, reviewId, recipientId: GUARDIAN }, { rosterGate: { admit: async () => true } });
    expect(admitted.acknowledgedAt).not.toBeNull();
    expect(family.rosterReads().length).toBe(reads + 1);
  });
});

/*
 * h4 (P08 review) — a rate-limiter OUTAGE is not a reason to withhold an
 * urgent safety notice from a recipient whose authority is decidable.
 *
 * P08 checked the shared limiter before any authority decision. In
 * production a Redis error makes that limiter deny every request, so every
 * recipient — including an assigned counselor, whose authority needs no
 * family-svc read — got "can't be opened right now"; a missing REDIS_URL
 * made the page throw. These run the page in production mode with the REAL
 * RedisRateLimitStore over a Redis client that fails every command (and with
 * no REDIS_URL at all), with fresh production-keyed session cookies.
 */
describe("h4 — a limiter outage never becomes a denial of the notice", () => {
  const COOKIE_SECRET = "h4-safety-notice-cookie-secret-0123456789abcdef";
  const redisDown = {
    incr: async () => {
      throw new Error("connect ECONNREFUSED 10.0.0.9:6379");
    },
    pexpire: async () => {
      throw new Error("connect ECONNREFUSED 10.0.0.9:6379");
    },
    pttl: async () => {
      throw new Error("connect ECONNREFUSED 10.0.0.9:6379");
    },
    get: async () => {
      throw new Error("connect ECONNREFUSED 10.0.0.9:6379");
    },
    del: async () => {
      throw new Error("connect ECONNREFUSED 10.0.0.9:6379");
    },
  };

  async function productionReplica(name: string, store: "redis-down" | "no-redis-url") {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("COOKIE_SECRET", COOKIE_SECRET);
    if (store === "no-redis-url") vi.stubEnv("REDIS_URL", "");
    const replica = await bootReplica(name);
    if (store === "redis-down") replica.ratelimit._setRateLimitStore(new replica.ratelimit.RedisRateLimitStore(redisDown));
    const { sealSession } = await import("@/lib/auth/cookie-crypto");
    const prod = {
      guardian: await sealSession({ userId: GUARDIAN, role: "parent", tenantId: TENANT }),
      counselor: await sealSession({ userId: COUNSELOR, role: "therapist", tenantId: TENANT }),
      stranger: await sealSession({ userId: STRANGER, role: "parent", tenantId: TENANT }),
    };
    return { replica, prod };
  }

  it("Redis down in production: the counselor and the guardian are served, a stranger still sees nothing", async () => {
    const { replica, prod } = await productionReplica("P (redis down)", "redis-down");
    // Precondition: the shared limiter really is failing closed right now.
    const probe = await replica.ratelimit.checkRateLimit("h4:probe", 5, 60_000);
    expect(probe.ok).toBe(false);

    const reads = family.rosterReads().length;
    expectNotice(await as(prod.counselor, () => replica.render(reviewId)));
    expect(family.rosterReads().length).toBe(reads); // decided web-locally
    expectNotice(await as(prod.guardian, () => replica.render(reviewId)));
    expect(family.rosterReads().length).toBe(reads + 1); // one canonical read, decided on it

    const stranger = await as(prod.stranger, () => replica.render(reviewId));
    expect(stranger).toContain('data-testid="safety-notice-empty"');
    expect(stranger).not.toContain('data-testid="safety-notice-unavailable"');
    expectNothingDisclosed(stranger);
  });

  it("Redis down: abuse protection stays — the per-replica window still sheds a guardian flood with no roster read", async () => {
    vi.stubEnv("RATE_LIMIT_MAX", "2");
    const { replica, prod } = await productionReplica("P (redis down, RATE_LIMIT_MAX=2)", "redis-down");
    expectNotice(await as(prod.guardian, () => replica.render(reviewId)));
    expectNotice(await as(prod.guardian, () => replica.render(reviewId)));
    const reads = family.rosterReads().length;
    const limited = await as(prod.guardian, () => replica.render(reviewId));
    expect(limited).toContain('data-testid="safety-notice-unavailable"');
    expectNothingDisclosed(limited);
    expect(family.rosterReads().length).toBe(reads);
    // Over-budget loads decide nothing about the adult: no denial is audited.
    expect((await denials()).filter((d) => d.actorId === GUARDIAN)).toHaveLength(0);
  });

  it("REDIS_URL missing in production: the page answers (no server error), a revoked guardian is still refused", async () => {
    const { replica, prod } = await productionReplica("P (no REDIS_URL)", "no-redis-url");
    // Precondition: the shared limiter cannot even be resolved.
    await expect(replica.ratelimit.checkRateLimit("h4:probe", 5, 60_000)).rejects.toThrow(/REDIS_URL/);

    expectNotice(await as(prod.guardian, () => replica.render(reviewId)));
    expectNotice(await as(prod.counselor, () => replica.render(reviewId)));

    // The authority decision itself is unchanged: canonical and fail-closed.
    // (The revocation is committed in family-svc's store directly here: the
    // BFF the product revokes through is itself behind the fail-closed
    // limiter in production, so it cannot run without Redis. The route-level
    // revoke is exercised by the two-replica cases above.)
    family.addGrant({ id: GRANT, tenantId: TENANT, learnerId: LEARNER, userId: GUARDIAN, relationship: "guardian", grantedBy: OWNER, status: "REVOKED" });
    expect(family.currentGuardianIds(TENANT, LEARNER)).toEqual([OWNER]);
    const html = await as(prod.guardian, () => replica.render(reviewId));
    expect(html).toContain('data-testid="safety-notice-empty"');
    expectNothingDisclosed(html);
    family.outage = 503;
    const down = await as(prod.guardian, () => replica.render(reviewId));
    expect(down).toContain('data-testid="safety-notice-unavailable"');
    expectNothingDisclosed(down);
  });
});
