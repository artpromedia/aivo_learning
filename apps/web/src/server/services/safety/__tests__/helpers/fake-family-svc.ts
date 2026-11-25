/**
 * A stateful stand-in for family-svc at the HTTP boundary (P08 test harness).
 *
 * The web tier talks to family-svc only through `globalThis.fetch`, so this
 * fake is mounted there and answers the two route families the safety path
 * depends on, with the SAME contract and the SAME decision rules as the real
 * service — so a revocation made through it is a real state change that every
 * later roster read observes, exactly as the canonical store would:
 *
 *   GET  /api/family/internal/learners/:learnerId/guardians?tenantId=
 *        services/family-svc/src/routes/internal-guardians.ts — x-internal-key
 *        gate (401), 404 for a non-uuid id or a learner that is not the
 *        tenant's, 200 { guardianIds } = the owner, then every other user whose
 *        guardian seat `resolveGuardianSeat` (services/family-svc/src/lib/
 *        policy.ts) allows RIGHT NOW: an ACCEPTED `guardian` grant and no
 *        REVOKED / SUSPENDED tombstone (a REVOKED grant denies for good).
 *   POST /api/access/grants/:id/{revoke,suspend,restore}
 *        services/family-svc/src/routes/access-grants.ts transitionGrant — a
 *        verified RS256 ACCESS token (the checks `authenticateRequest` →
 *        @aivo/security verifyJWT makes: 401 "Authentication required"
 *        without a `Bearer ` token; 401 "Invalid token" for a bad signature,
 *        issuer or expiry, or a token that is not an access token — a
 *        `purpose` claim such as a step-up grant, or a token_use other than
 *        "access"), 400 for an id that is not a v1-5 uuid (family-svc
 *        isUuid), 404 unknown grant, 403 unless the grant belongs to the
 *        caller's tenant AND the caller is the learner's verified parent
 *        (transitionGrant's verifyParentOwnership — past issuance is not
 *        evidence of current parent authority), 409 from a state the
 *        transition does not accept; otherwise the status change is applied
 *        and { ok: true } is answered.
 *
 * services/family-svc/test/p08-family-stand-in-contract.test.ts boots the
 * REAL family-svc on its own migrated database and sends every request of
 * the P08 scenario to it and to this stand-in, requiring the same status and
 * body at every step — so a drift between these rules and the real routes
 * fails the family certification leg instead of silently weakening the
 * two-replica proofs that revoke through this stand-in.
 *
 * The web reaches the second family through its real client code
 * (src/lib/api/wire/access.ts revokeGrant/suspendGrant/restoreGrant → the
 * BFF route → FAMILY_SVC_URL), so a test that revokes through this fake
 * exercises the product's own revocation path end to end up to family-svc's
 * HTTP contract.
 *
 * `outage` makes EVERY route fail the way an outage does ("network": the
 * connection is refused; a number: that HTTP status), and `log` records every
 * request (method, path, the fetch `cache` mode the caller asked for) so a
 * test can count the canonical reads each decision made.
 */
import * as jose from "jose";

export type FakeGrantStatus = "PENDING" | "ACCEPTED" | "SUSPENDED" | "REVOKED";

interface FakeGrant {
  id: string;
  tenantId: string;
  learnerId: string;
  userId: string;
  relationship: "guardian" | "caregiver" | "therapist";
  status: FakeGrantStatus;
  grantedBy: string;
}

export interface FakeFamilyRequest {
  method: string;
  path: string;
  /** RequestInit.cache as the caller passed it (the roster read must be "no-store"). */
  cache: RequestCache | undefined;
}

/** family-svc's isUuid (services/family-svc/src/auth.ts): versions 1-5, RFC 4122 variant. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

export class FakeFamilySvc {
  readonly log: FakeFamilyRequest[] = [];
  outage: false | "network" | number = false;
  private readonly learners = new Map<string, { tenantId: string; ownerId: string }>();
  private readonly grants = new Map<string, FakeGrant>();

  constructor(
    readonly base: string,
    private readonly internalKey: string,
    private readonly identityPublicKey: jose.CryptoKey | Uint8Array,
  ) {}

  addLearner(input: { tenantId: string; learnerId: string; ownerId: string }): void {
    this.learners.set(`${input.tenantId}|${input.learnerId}`, { tenantId: input.tenantId, ownerId: input.ownerId });
  }

  addGrant(input: Omit<FakeGrant, "status"> & { status?: FakeGrantStatus }): void {
    this.grants.set(input.id, { ...input, status: input.status ?? "ACCEPTED" });
  }

  grantStatus(id: string): FakeGrantStatus | undefined {
    return this.grants.get(id)?.status;
  }

  /** How many canonical roster reads were made (optionally since log index `from`). */
  rosterReads(from = 0): FakeFamilyRequest[] {
    return this.log.slice(from).filter((r) => r.method === "GET" && /\/api\/family\/internal\/learners\/[^/]+\/guardians$/.test(r.path));
  }

  /** The canonical answer, read WITHOUT going through the HTTP log (test assertions only). */
  currentGuardianIds(tenantId: string, learnerId: string): string[] | null {
    const learner = this.learners.get(`${tenantId}|${learnerId}`);
    if (!learner) return null;
    const others = new Set<string>();
    for (const g of this.grants.values()) {
      if (g.tenantId === tenantId && g.learnerId === learnerId && g.relationship === "guardian" && g.userId !== learner.ownerId) others.add(g.userId);
    }
    return [learner.ownerId, ...[...others].sort().filter((userId) => this.guardianSeatAllows(tenantId, learnerId, userId))];
  }

  /** resolveGuardianSeat over the grants store: tombstones (REVOKED, SUSPENDED) deny; an ACCEPTED grant allows. */
  private guardianSeatAllows(tenantId: string, learnerId: string, userId: string): boolean {
    const mine = [...this.grants.values()].filter(
      (g) => g.tenantId === tenantId && g.learnerId === learnerId && g.userId === userId && g.relationship === "guardian",
    );
    if (mine.some((g) => g.status === "REVOKED" || g.status === "SUSPENDED")) return false;
    return mine.some((g) => g.status === "ACCEPTED");
  }

  readonly fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url);
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    this.log.push({ method, path: url.pathname, cache: init?.cache });
    if (this.outage === "network") throw new TypeError("fetch failed: connect ECONNREFUSED family-svc");
    if (typeof this.outage === "number") return json({ error: "upstream unavailable" }, this.outage);
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));

    const roster = url.pathname.match(/^\/api\/family\/internal\/learners\/([^/]+)\/guardians$/);
    if (roster && method === "GET") {
      const key = headers.get("x-internal-key");
      if (!key || key !== this.internalKey) return json({ error: "Unauthorized" }, 401);
      const learnerId = decodeURIComponent(roster[1]);
      const tenantId = url.searchParams.get("tenantId") ?? "";
      if (!UUID.test(tenantId) || !UUID.test(learnerId)) return json({ error: "Learner not found" }, 404);
      const guardianIds = this.currentGuardianIds(tenantId, learnerId);
      if (guardianIds === null) return json({ error: "Learner not found" }, 404);
      return json({ guardianIds });
    }

    const transition = url.pathname.match(/^\/api\/access\/grants\/([^/]+)\/(revoke|suspend|restore)$/);
    if (transition && method === "POST") {
      // The route validates the id before it authenticates (access-grants.ts).
      const id = decodeURIComponent(transition[1]);
      if (!UUID.test(id)) return json({ error: "Invalid id" }, 400);
      const auth = await this.authenticate(headers.get("authorization"));
      if ("error" in auth) return json({ error: auth.error }, 401);
      const sub = auth.sub;
      const grant = this.grants.get(id);
      if (!grant) return json({ error: "Grant not found" }, 404);
      // access-grants.ts transitionGrant: the caller must be in the grant's
      // tenant AND be the learner's verified parent (verifyParentOwnership);
      // having issued the grant is no longer enough on its own.
      const learner = this.learners.get(`${auth.tenantId}|${grant.learnerId}`);
      if (grant.tenantId !== auth.tenantId || !learner || learner.ownerId !== sub) {
        return json({ error: "Parent authorization is required to change status" }, 403);
      }
      const kind = transition[2] as "revoke" | "suspend" | "restore";
      const rules = {
        revoke: { from: ["ACCEPTED", "SUSPENDED", "PENDING"], to: "REVOKED" },
        suspend: { from: ["ACCEPTED"], to: "SUSPENDED" },
        restore: { from: ["SUSPENDED"], to: "ACCEPTED" },
      } as const;
      const rule = rules[kind];
      if (!(rule.from as readonly string[]).includes(grant.status)) return json({ error: `Cannot ${kind} a grant in state ${grant.status}` }, 409);
      grant.status = rule.to;
      return json({ ok: true });
    }

    return json({ message: `Route ${method}:${url.pathname} not found`, statusCode: 404 }, 404);
  };

  /** authenticateRequest (family-svc src/auth.ts) over @aivo/security verifyJWT, access tokens only. */
  private async authenticate(authorization: string | null): Promise<{ sub: string; tenantId: string } | { error: string }> {
    const token = authorization?.startsWith("Bearer ") ? authorization.slice(7) : null;
    if (!token) return { error: "Authentication required" };
    try {
      const { payload } = await jose.jwtVerify(token, this.identityPublicKey, { issuer: "aivo:identity-svc" });
      if (payload.purpose !== undefined) return { error: "Invalid token" };
      if (payload.token_use !== undefined && payload.token_use !== "access") return { error: "Invalid token" };
      return { sub: String(payload.sub), tenantId: String((payload as { tenantId?: unknown }).tenantId ?? "") };
    } catch {
      return { error: "Invalid token" };
    }
  }
}
