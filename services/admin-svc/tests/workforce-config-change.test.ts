/**
 * API064 — `POST /api/staff/v1/operations/config/changes` (admin-svc), the workforce
 * replacement for the retired legacy platform-config apply/rollback routes.
 *
 * Pure tests always run (intent digest, register disposition). The DB suite needs
 * DATABASE_URL (a packages/db-migrated database) and drives the real Fastify handler with
 * real RS256 workforce bearers, the live workforce_context authority, the approval and
 * step-up SQL authority functions, platform_config_versions and staff_audit_ledger. The
 * identity-svc `/me` read is answered from the same database (fetch is substituted), and the
 * independent reviewer's decision and the action-verification handle are written the way
 * identity-svc writes them (API022 / API093).
 */
import assert from "node:assert/strict";
import { generateKeyPairSync, randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";
import Fastify, { type FastifyInstance } from "fastify";
import { sql, type SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { createDb, type StaffAuditExecutor } from "@aivo/db";
import { signJWT, verifiedWorkforceBearer } from "@aivo/security";
import { adminRouteReview } from "../src/lib/legacy-route-register.js";
import { verifyRouteRegister, type MountedStaffRoute } from "../src/lib/verify-route-register.js";
import {
  CONFIG_CHANGE_ROUTE,
  configIntentHash,
  registerWorkforceConfigChange,
  workforceConfigChange,
} from "../src/routes/workforce-config-change.js";
import { CONFIG_DOMAINS } from "../src/routes/platform-config.js";

const SKIP = !process.env.DATABASE_URL;

describe("API064 pure contract", () => {
  it("binds every term of the change into the approval digest", () => {
    const base = { operation: "apply" as const, domain: "platform-limits", baseVersion: 3,
      values: { maxFileUploadMb: 20 }, toVersion: null, justification: "Raise the upload cap", changeRef: "CHG-1" };
    const digest = configIntentHash(base);
    assert.match(digest, /^[0-9a-f]{64}$/);
    for (const patch of [{ baseVersion: 4 }, { values: { maxFileUploadMb: 21 } }, { justification: "Raise the cap again" },
      { changeRef: "CHG-2" }, { domain: "ai-config" }])
      assert.notEqual(configIntentHash({ ...base, ...patch }), digest);
    assert.notEqual(configIntentHash({ ...base, operation: "rollback", values: null, toVersion: 3 }), digest);
  });

  it("is registered as the configChange handler disposition and verified by function identity", () => {
    assert.equal(adminRouteReview[("POST " + CONFIG_CHANGE_ROUTE) as keyof typeof adminRouteReview], "configChange");
    const route: MountedStaffRoute = { method: "POST", url: CONFIG_CHANGE_ROUTE, handler: workforceConfigChange };
    const expected = { ["POST " + CONFIG_CHANGE_ROUTE]: "configChange" } as const;
    assert.deepEqual(verifyRouteRegister([route], { configChange: workforceConfigChange }, { expected, testMode: false, release: true }).errors, []);
    assert.ok(verifyRouteRegister([{ ...route, handler: () => ({}) }], { configChange: workforceConfigChange },
      { expected, testMode: false, release: true }).errors.length);
  });
});

describe("API064 governed configuration change on PostgreSQL", { skip: SKIP }, () => {
  const db = SKIP ? (null as never) : createDb(process.env.DATABASE_URL!, { max: 4 });
  const run = (q: SQL) => db.execute(q) as unknown as Promise<Record<string, any>[]>;
  const people = {
    maker: { role: "sys", permissions: ["settings.view", "settings.edit"], scope: ["platform"] },
    reviewer: { role: "sys", permissions: ["settings.view", "settings.approve"], scope: ["platform"] },
    ops: { role: "ops", permissions: ["settings.view", "settings.edit"], scope: ["platform"] },
    viewer: { role: "sys", permissions: ["settings.view"], scope: ["platform"] },
    district: { role: "sys", permissions: ["settings.view", "settings.edit"], scope: ["district:fixture"] },
  } as const;
  type Person = keyof typeof people;
  const ids = Object.fromEntries(Object.keys(people).map((k) => [k, { staff: randomUUID(), sid: randomUUID(), grant: randomUUID() }])) as
    Record<Person, { staff: string; sid: string; grant: string }>;
  const saved = { fetch: globalThis.fetch, identity: process.env.IDENTITY_SVC_URL,
    priv: process.env.JWT_PRIVATE_KEY, pub: process.env.JWT_PUBLIC_KEY };
  let identityDown = false;
  let app: FastifyInstance;
  const tokens = {} as Record<Person, string>;

  const claims = (p: Person) => ({ sub: ids[p].staff, sid: ids[p].sid, role: "PLATFORM_ADMIN", aud: "aivo:workforce",
    workforceRealm: "workforce.v1", token_use: "access" });
  const post = (who: string | undefined, body: unknown, key: string | null = randomUUID(), extra: Record<string, string> = {}, target = app) =>
    target.inject({ method: "POST", url: CONFIG_CHANGE_ROUTE, payload: body as object,
      headers: { ...(who ? { authorization: "Bearer " + who } : {}), ...(key ? { "idempotency-key": key } : {}), ...extra } });
  const latest = async (domain: string) =>
    Number((await run(sql`SELECT coalesce(max(version),0) AS v FROM platform_config_versions WHERE domain=${domain}`))[0].v);
  const currentValues = async (domain: string) => {
    const [row] = await run(sql`SELECT values FROM platform_config_versions WHERE domain=${domain} ORDER BY version DESC LIMIT 1`);
    return { ...CONFIG_DOMAINS.find((d) => d.key === domain)!.defaults, ...(row?.values ?? {}) } as Record<string, any>;
  };
  const versionCount = async () => Number((await run(sql`SELECT count(*) AS n FROM platform_config_versions`))[0].n);
  const actionsBy = async (p: Person) =>
    Number((await run(sql`SELECT count(*) AS n FROM workforce_actions WHERE maker_id=${ids[p].staff}::uuid`))[0].n);
  const ledger = async (eventId: string) =>
    (await run(sql`SELECT envelope FROM staff_audit_ledger WHERE entry_ref=${eventId}::uuid`))[0]?.envelope;
  /** What identity-svc API022 records for an independent sys reviewer. */
  const approve = (actionId: string, decision = "approve") => run(sql`UPDATE workforce_actions SET decision=${decision},
    reviewer_id=${ids.reviewer.staff}::uuid,reviewer_assignment=${ids.reviewer.grant}::uuid,reviewer_epoch=1,
    decided_at=clock_timestamp(),decision_reason='terms-reviewed',revision=revision+1 WHERE id=${actionId}::uuid`);
  /** What identity-svc API093 records after a fresh factor bound to the action hash. */
  const stepUp = async (hash: string, p: Person = "maker") => (await run(sql`INSERT INTO workforce_stepups(staff_id,session_id,epoch,bound_hash,expires_at)
    VALUES(${ids[p].staff}::uuid,${ids[p].sid}::uuid,1,${hash},clock_timestamp()+interval '4 minutes') RETURNING id`))[0].id as string;
  const applyBody = (domain: string, baseVersion: number, values: Record<string, unknown>, changeRef = "CHG-" + randomUUID().slice(0, 8)) =>
    ({ operation: "apply", domain, baseVersion, values, justification: "Synthetic governed change", changeRef });
  async function propose(body: Record<string, unknown>) {
    const res = await post(tokens.maker, body);
    assert.equal(res.statusCode, 202, res.body);
    return res.json() as { approvalId: string; actionHash: string; state: string };
  }
  async function applyApproved(body: Record<string, unknown>) {
    const pending = await propose(body);
    await approve(pending.approvalId);
    const res = await post(tokens.maker, { ...body, approvalId: pending.approvalId }, randomUUID(),
      { "x-step-up-handle": await stepUp(pending.actionHash) });
    assert.equal(res.statusCode, 200, res.body);
    return res.json().receipt;
  }

  before(async () => {
    const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    process.env.JWT_PRIVATE_KEY = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    process.env.JWT_PUBLIC_KEY = publicKey.export({ type: "spki", format: "pem" }).toString();
    process.env.IDENTITY_SVC_URL = "https://identity.invalid";
    for (const [name, spec] of Object.entries(people) as [Person, (typeof people)[Person]][]) {
      const p = ids[name];
      await run(sql`INSERT INTO users(id,name,role) VALUES(${p.staff}::uuid,${"Synthetic " + name},'PLATFORM_ADMIN')`);
      await run(sql`INSERT INTO sessions(id,user_id,refresh_token,expires_at,provider,authenticated_at)
        VALUES(${p.sid}::uuid,${p.staff}::uuid,${"fixture-" + p.sid},now()+interval '8 hours','workforce-sso',now()-interval '30 minutes')`);
      await run(sql`INSERT INTO workforce_identities(staff_id,issuer,subject,verified_at)
        VALUES(${p.staff}::uuid,'https://workforce.invalid',${"subject-" + p.staff},now())`);
      await run(sql`INSERT INTO workforce_assignments(id,staff_id,role_id,kind,scope_keys,permissions,starts_at)
        VALUES(${p.grant}::uuid,${p.staff}::uuid,${spec.role},'permanent',
        ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(spec.scope)}::jsonb)),
        ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(spec.permissions)}::jsonb)),now()-interval '1 hour')`);
      await run(sql`INSERT INTO workforce_sessions(id,staff_id,assignment_id,epoch,mfa_at) VALUES(${p.sid}::uuid,${p.staff}::uuid,${p.grant}::uuid,1,now())`);
      tokens[name] = await signJWT(claims(name));
    }
    // identity-svc GET /api/staff/v1/me: verified bearer → live context from the shared authority tables.
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      assert.equal(new URL(String(input)).pathname, "/api/staff/v1/me");
      if (identityDown) return new Response("{}", { status: 503 });
      const who = await verifiedWorkforceBearer(new Headers(init?.headers).get("authorization") ?? undefined);
      if (!who) return new Response("{}", { status: 401 });
      const [row] = await run(sql`SELECT workforce_context(${who.staffId}::uuid,${who.sessionId}::uuid) AS c`);
      return row?.c ? Response.json(row.c) : new Response("{}", { status: 401 });
    }) as typeof fetch;
    app = Fastify();
    registerWorkforceConfigChange(app, db);
    await app.ready();
  });
  after(async () => {
    globalThis.fetch = saved.fetch;
    for (const [k, v] of [["IDENTITY_SVC_URL", saved.identity], ["JWT_PRIVATE_KEY", saved.priv], ["JWT_PUBLIC_KEY", saved.pub]] as const)
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    await app?.close();
    await (db as unknown as { $client: { end(): Promise<void> } }).$client?.end?.();
  });

  it("applies an independently approved, step-up verified change with a receipt and a ledger row", async () => {
    const domain = "platform-limits";
    const v0 = await latest(domain);
    const now = await currentValues(domain);
    const learners = now.maxLearnersPerTenant + 1, upload = now.maxFileUploadMb + 1;
    const body = applyBody(domain, v0, { maxLearnersPerTenant: String(learners), maxFileUploadMb: upload });
    const key = randomUUID();
    const first = await post(tokens.maker, body, key);
    assert.equal(first.statusCode, 202, first.body);
    const pending = first.json();
    assert.equal(pending.state, "pending_review");
    assert.equal(pending.requiredReviewerCount, 1);
    assert.match(pending.actionHash, /^[0-9a-f]{64}$/);
    const [frozen] = await run(sql`SELECT c.*,a.kind,a.scope_key,a.maker_ability FROM workforce_config_changes c
      JOIN workforce_actions a ON a.id=c.action_id WHERE c.action_id=${pending.approvalId}::uuid`);
    assert.deepEqual([frozen.kind, frozen.scope_key, frozen.maker_ability, frozen.base_version], ["settings", "platform", "settings.edit", v0]);
    assert.deepEqual(frozen.change_values, { maxFileUploadMb: upload, maxLearnersPerTenant: learners });
    assert.equal(frozen.payload_hash, pending.actionHash);

    const replayedProposal = await post(tokens.maker, body, key);
    assert.equal(replayedProposal.statusCode, 202);
    assert.deepEqual({ ...replayedProposal.json(), replayed: undefined }, { ...pending, replayed: undefined });
    assert.equal(replayedProposal.json().replayed, true);
    const reused = await post(tokens.maker, { ...body, justification: "Different terms entirely" }, key);
    assert.equal(reused.statusCode, 422);
    assert.equal(reused.json().error, "idempotency_key_reused");
    const sameTermsNewKey = await post(tokens.maker, body);
    assert.equal(sameTermsNewKey.json().approvalId, pending.approvalId, "an open proposal is reused, not duplicated");

    const execute = { ...body, approvalId: pending.approvalId };
    const early = await post(tokens.maker, execute, randomUUID(), { "x-step-up-handle": await stepUp(pending.actionHash) });
    assert.equal(early.statusCode, 409);
    assert.equal(early.json().error, "approval_pending");

    await approve(pending.approvalId);
    const before = await versionCount();
    const noHandle = await post(tokens.maker, execute);
    assert.equal(noHandle.statusCode, 403);
    assert.equal(noHandle.json().error, "action_verification_required");
    const wrongHash = await post(tokens.maker, execute, randomUUID(), { "x-step-up-handle": await stepUp("0".repeat(64)) });
    assert.equal(wrongHash.statusCode, 403);
    assert.equal(wrongHash.json().error, "action_verification_required");
    const tampered = await post(tokens.maker, { ...execute, values: { maxLearnersPerTenant: learners + 1, maxFileUploadMb: upload } });
    assert.equal(tampered.statusCode, 409);
    assert.equal(tampered.json().error, "change_intent_changed");
    assert.equal(await versionCount(), before, "refused executions write nothing");

    const handle = await stepUp(pending.actionHash);
    const executeKey = randomUUID();
    const applied = await post(tokens.maker, execute, executeKey, { "x-step-up-handle": handle });
    assert.equal(applied.statusCode, 200, applied.body);
    assert.equal(applied.headers["cache-control"], "private, no-store");
    const { receipt } = applied.json();
    assert.equal(receipt.receiptVersion, "staff-config-change/v1");
    assert.deepEqual([receipt.operation, receipt.domain, receipt.version, receipt.previousVersion, receipt.rolledBackTo, receipt.changeRef],
      ["apply", domain, v0 + 1, v0, null, body.changeRef]);
    assert.equal(receipt.approvalId, pending.approvalId);
    assert.deepEqual(receipt.diff.map((d: { field: string; after: string; masked: boolean }) => [d.field, d.after, d.masked]),
      [["maxFileUploadMb", String(upload), false], ["maxLearnersPerTenant", String(learners), false]]);
    assert.match(receipt.auditEventHash, /^[0-9a-f]{64}$/);

    const [row] = await run(sql`SELECT values,applied_by,justification,change_ref,rolled_back_to FROM platform_config_versions
      WHERE domain=${domain} AND version=${v0 + 1}`);
    assert.equal(row.values.maxLearnersPerTenant, learners);
    assert.equal(row.applied_by, ids.maker.staff);
    assert.equal(row.change_ref, body.changeRef);
    assert.equal(row.rolled_back_to, null);
    const envelope = await ledger(receipt.auditEventId);
    assert.ok(envelope, "the receipt names a committed staff_audit_ledger row");
    assert.deepEqual([envelope.action, envelope.outcome, envelope.reasonCode, envelope.approvalRef, envelope.stepUpRef, envelope.changeDigest,
      envelope.actorRef, envelope.activeRole, envelope.scopeRef],
      ["settings.edit", "allowed", "applied-config-change", pending.approvalId, handle, pending.actionHash, ids.maker.staff, "sys", "platform"]);
    const [consumed] = await run(sql`SELECT a.consumed_at IS NOT NULL AS approval,s.consumed_at IS NOT NULL AS stepup
      FROM workforce_actions a, workforce_stepups s WHERE a.id=${pending.approvalId}::uuid AND s.id=${handle}::uuid`);
    assert.deepEqual([consumed.approval, consumed.stepup], [true, true]);

    const replay = await post(tokens.maker, execute, executeKey, { "x-step-up-handle": handle });
    assert.equal(replay.statusCode, 200);
    assert.equal(replay.json().replayed, true);
    assert.deepEqual(replay.json().receipt, receipt);
    const again = await post(tokens.maker, execute, randomUUID());
    assert.equal(again.statusCode, 200, "a repeated execution of a consumed approval returns its receipt");
    assert.equal(again.json().replayed, true);
    assert.deepEqual(again.json().receipt, receipt);
    assert.equal(await latest(domain), v0 + 1, "replays never write another version");
    await assert.rejects(run(sql`UPDATE workforce_config_changes SET justification='rewritten' WHERE action_id=${pending.approvalId}::uuid`),
      (e: { cause?: { message?: string } }) => /immutable/.test(String(e.cause?.message)));
  });

  it("refuses callers without a live workforce session, the role, the scope or a fresh factor, and writes nothing", async () => {
    const domain = "billing-policy";
    const body = applyBody(domain, await latest(domain), { trialDays: 21 });
    const versions = await versionCount();
    const actions = await Promise.all((Object.keys(people) as Person[]).map(actionsBy));
    const sign = (patch: Record<string, unknown>) => signJWT({ ...claims("maker"), ...patch });
    const legacy = await signJWT({ sub: ids.maker.staff, sid: ids.maker.sid, role: "PLATFORM_ADMIN", token_use: "access" });
    const cases: [string | undefined, number, string][] = [
      [undefined, 401, "workforce_session_required"],
      ["not-a-jwt", 401, "workforce_session_required"],
      [legacy, 401, "workforce_session_required"],
      [await sign({ imp: true, act: ids.reviewer.staff, imp_exp: Math.floor(Date.now() / 1000) + 300, imp_sid: randomUUID() }), 401, "workforce_session_required"],
      [await sign({ impersonatedBy: ids.reviewer.staff }), 401, "workforce_session_required"],
      // A support view session is a delegated token: any `act` claim is refused before authority is read.
      [await sign({ act: { sub: ids.reviewer.staff, view_session: randomUUID() } }), 401, "workforce_session_required"],
      [await sign({ token_use: "view" }), 401, "workforce_session_required"],
      [tokens.ops, 403, "outside_assignment"],
      [tokens.viewer, 403, "outside_assignment"],
      [tokens.district, 403, "outside_assignment"],
      [tokens.reviewer, 403, "outside_assignment"],
    ];
    for (const [token, status, error] of cases) {
      const res = await post(token, body);
      assert.equal(res.statusCode, status, `${error}: ${res.body}`);
      assert.deepEqual(res.json(), { error });
    }
    // A stale factor: the session is live but its last factor is older than five minutes.
    await run(sql`UPDATE workforce_sessions SET mfa_at=now()-interval '10 minutes' WHERE id=${ids.maker.sid}::uuid`);
    try {
      const stale = await post(tokens.maker, body);
      assert.equal(stale.statusCode, 403);
      assert.equal(stale.json().error, "step_up_required");
    } finally {
      await run(sql`UPDATE workforce_sessions SET mfa_at=now() WHERE id=${ids.maker.sid}::uuid`);
    }
    // Ended session and a bumped identity epoch both refuse the same bearer.
    await run(sql`UPDATE workforce_sessions SET ended_at=now() WHERE id=${ids.maker.sid}::uuid`);
    try {
      assert.equal((await post(tokens.maker, body)).statusCode, 401);
    } finally {
      await run(sql`UPDATE workforce_sessions SET ended_at=NULL WHERE id=${ids.maker.sid}::uuid`);
    }
    // Workforce authority unavailable fails closed with a typed 503.
    identityDown = true;
    try {
      const down = await post(tokens.maker, body);
      assert.equal(down.statusCode, 503);
      assert.deepEqual(down.json(), { error: "workforce_identity_unavailable" });
    } finally {
      identityDown = false;
    }
    assert.equal(await versionCount(), versions);
    assert.deepEqual(await Promise.all((Object.keys(people) as Person[]).map(actionsBy)), actions);
    const [denied] = await run(sql`SELECT count(*) AS n FROM staff_audit_ledger WHERE envelope->>'action'='settings.edit'
      AND envelope->>'outcome'='denied' AND envelope->>'actorRef'=${ids.ops.staff}`);
    assert.ok(Number(denied.n) >= 1, "refusals are audited");
  });

  it("refuses invalid values, masked text fields, stale drafts and missing idempotency keys", async () => {
    const domain = "security-policy";
    const v = await latest(domain);
    const versions = await versionCount();
    const actions = await actionsBy("maker");
    const expect = async (body: unknown, status: number, error: string, key: string | null = randomUUID()) => {
      const res = await post(tokens.maker, body, key);
      assert.equal(res.statusCode, status, res.body);
      assert.equal(res.json().error, error);
      return res.json();
    };
    const invalid = await expect(applyBody(domain, v, { sessionTimeoutMinutes: -1, mfaRequired: "sometimes", nope: 1 }), 422, "validation_failed");
    assert.deepEqual(invalid.errors.sort(), ["mfaRequired must be a boolean", "sessionTimeoutMinutes must be >= 0", "unknown field: nope"]);
    const masked = await expect(applyBody("operational", await latest("operational"), { supportEmail: "x@example.test" }), 422, "validation_failed");
    assert.deepEqual(masked.errors, ["supportEmail is a masked text field and cannot be changed here"]);
    await expect(applyBody(domain, v, {}), 422, "validation_failed");
    await expect({ ...applyBody(domain, v, { mfaRequired: false }), changeRef: "" }, 422, "invalid_config_change");
    await expect({ ...applyBody(domain, v, { mfaRequired: false }), justification: "x" }, 422, "invalid_config_change");
    await expect({ operation: "delete", domain, baseVersion: v }, 422, "invalid_config_change");
    await expect(applyBody(domain, v + 5, { mfaRequired: false }), 409, "version_changed");
    await expect(applyBody(domain, v, { mfaRequired: false }), 400, "idempotency_key_required", null);
    await expect(applyBody(domain, v, { mfaRequired: false }), 400, "idempotency_key_required", "short");
    const current = await run(sql`SELECT values FROM platform_config_versions WHERE domain=${domain} ORDER BY version DESC LIMIT 1`);
    const timeout = Number(current[0]?.values?.sessionTimeoutMinutes ?? 30);
    await expect(applyBody(domain, v, { sessionTimeoutMinutes: timeout }), 422, "no_change");
    await expect({ ...applyBody(domain, v, { mfaRequired: false }), approvalId: "not-a-uuid" }, 422, "invalid_approval");
    await expect({ ...applyBody(domain, v, { mfaRequired: false }), approvalId: randomUUID() }, 404, "approval_unavailable");
    assert.equal(await versionCount(), versions);
    assert.equal(await actionsBy("maker"), actions);
  });

  it("refuses an unknown domain without enumerating the registry, and only after authorization", async () => {
    const body = applyBody("no-such-domain", 0, { anything: 1 });
    const unknown = await post(tokens.maker, body);
    assert.equal(unknown.statusCode, 404);
    assert.deepEqual(unknown.json(), { error: "unknown_domain" });
    for (const key of ["platform-limits", "ai-config", "security-policy", "billing-policy", "operational", "feature-flags-link"])
      assert.ok(!unknown.body.includes(key));
    // An unauthorized caller learns nothing about which domains exist.
    const outsider = await post(tokens.ops, body);
    const known = await post(tokens.ops, applyBody("platform-limits", 0, { maxSeatsPerPool: 1 }));
    assert.deepEqual([outsider.statusCode, outsider.json()], [known.statusCode, known.json()]);
    assert.equal(outsider.statusCode, 403);
  });

  it("rolls the version, approval, step-up and receipt back when the audit append fails", async () => {
    const domain = "feature-flags-link";
    const flip = !(await currentValues(domain)).requireChangeRefForFlagWrites;
    const body = applyBody(domain, await latest(domain), { requireChangeRefForFlagWrites: flip });
    const pending = await propose(body);
    await approve(pending.approvalId);
    const handle = await stepUp(pending.actionHash);
    const dialect = new PgDialect();
    const failing = (when: (params: unknown[]) => boolean) => {
      const guard = (exec: (q: SQL) => PromiseLike<unknown>) => async (q: SQL) => {
        const { sql: text, params } = dialect.sqlToQuery(q);
        if (text.includes("aivo_append_staff_audit") && when(params)) throw new Error("ledger offline");
        return exec(q);
      };
      return {
        execute: guard((q) => db.execute(q)),
        transaction: <T>(fn: (tx: StaffAuditExecutor) => Promise<T>) =>
          db.transaction((tx) => fn({ execute: guard((q) => tx.execute(q)) })),
      };
    };
    const mount = async (store: ReturnType<typeof failing>) => {
      const broken = Fastify();
      registerWorkforceConfigChange(broken, store);
      await broken.ready();
      return broken;
    };
    const v = await latest(domain);
    // Only the in-transaction "applied" append fails: the write rolls back; the refusal itself is audited.
    const appliedFails = await mount(failing((p) => p.some((x) => String(x).includes("applied-config-change"))));
    try {
      const res = await post(tokens.maker, { ...body, approvalId: pending.approvalId }, randomUUID(), { "x-step-up-handle": handle }, appliedFails);
      assert.equal(res.statusCode, 503);
      assert.deepEqual(res.json(), { error: "policy_owner_unavailable" });
    } finally {
      await appliedFails.close();
    }
    // The whole ledger is unavailable: a typed audit_unavailable, still nothing written.
    const ledgerDown = await mount(failing(() => true));
    try {
      const res = await post(tokens.maker, { ...body, approvalId: pending.approvalId }, randomUUID(), { "x-step-up-handle": handle }, ledgerDown);
      assert.equal(res.statusCode, 503);
      assert.deepEqual(res.json(), { error: "audit_unavailable" });
      const proposal = await post(tokens.maker, applyBody(domain, v, { requireChangeRefForFlagWrites: flip }, "CHG-LEDGER"), randomUUID(), {}, ledgerDown);
      assert.deepEqual([proposal.statusCode, proposal.json()], [503, { error: "audit_unavailable" }]);
    } finally {
      await ledgerDown.close();
    }
    assert.equal(await latest(domain), v);
    const [state] = await run(sql`SELECT a.consumed_at IS NULL AS open,s.consumed_at IS NULL AS unused,c.receipt IS NULL AS unreceipted
      FROM workforce_actions a JOIN workforce_config_changes c ON c.action_id=a.id, workforce_stepups s
      WHERE a.id=${pending.approvalId}::uuid AND s.id=${handle}::uuid`);
    assert.deepEqual([state.open, state.unused, state.unreceipted], [true, true, true]);
    const [proposals] = await run(sql`SELECT count(*) AS n FROM workforce_config_changes WHERE change_ref='CHG-LEDGER'`);
    assert.equal(Number(proposals.n), 0);
    // The rolled-back attempt left the approval and handle executable for the real owner.
    const ok = await post(tokens.maker, { ...body, approvalId: pending.approvalId }, randomUUID(), { "x-step-up-handle": handle });
    assert.equal(ok.statusCode, 200, ok.body);
    assert.equal(ok.json().receipt.version, v + 1);
  });

  it("models rollback as a governed change that restores a prior version as a NEW version", async () => {
    const domain = "ai-config";
    const start = await currentValues(domain);
    const tokensA = start.maxOutputTokens + 1, tokensB = start.maxOutputTokens + 2, warn = (start.budgetWarnPct % 99) + 1;
    const first = await applyApproved(applyBody(domain, await latest(domain), { maxOutputTokens: tokensA }));
    const second = await applyApproved(applyBody(domain, first.version, { maxOutputTokens: tokensB, budgetWarnPct: warn }));
    const [restoredFrom] = await run(sql`SELECT values FROM platform_config_versions WHERE domain=${domain} AND version=${first.version}`);
    const rollback = { operation: "rollback", domain, baseVersion: second.version, toVersion: first.version,
      justification: "Restore the reviewed token budget" };
    const missing = await post(tokens.maker, { ...rollback, toVersion: second.version + 50 });
    assert.deepEqual([missing.statusCode, missing.json().error], [404, "version_not_found"]);
    const current = await post(tokens.maker, { ...rollback, toVersion: second.version });
    assert.deepEqual([current.statusCode, current.json().error], [422, "no_change"]);
    // A stale proposal cannot be executed after another version lands.
    const stale = await propose(applyBody(domain, second.version, { streamingEnabled: !start.streamingEnabled }));
    await approve(stale.approvalId);
    const receipt = await applyApproved(rollback);
    assert.deepEqual([receipt.operation, receipt.version, receipt.previousVersion, receipt.rolledBackTo, receipt.changeRef],
      ["rollback", second.version + 1, second.version, first.version, `rollback:v${first.version}`]);
    assert.deepEqual(receipt.diff.map((d: { field: string; before: string; after: string }) => [d.field, d.before, d.after]),
      [["budgetWarnPct", String(warn), String(restoredFrom.values.budgetWarnPct)], ["maxOutputTokens", String(tokensB), String(tokensA)]]);
    const history = await run(sql`SELECT version,values,rolled_back_to FROM platform_config_versions WHERE domain=${domain}
      AND version>=${first.version} ORDER BY version`);
    assert.deepEqual(history.map((r) => [r.version, r.values.maxOutputTokens, r.rolled_back_to]),
      [[first.version, tokensA, null], [second.version, tokensB, null], [second.version + 1, tokensA, first.version]]);
    assert.deepEqual(history[2].values, restoredFrom.values, "the restored version carries the prior values verbatim");
    const late = await post(tokens.maker, { ...applyBody(domain, second.version, { streamingEnabled: !start.streamingEnabled }), approvalId: stale.approvalId,
      changeRef: undefined } as never);
    assert.equal(late.statusCode, 422, "terms must be resent exactly");
    const [frozen] = await run(sql`SELECT change_ref,justification FROM workforce_config_changes WHERE action_id=${stale.approvalId}::uuid`);
    const exact = await post(tokens.maker, { ...applyBody(domain, second.version, { streamingEnabled: !start.streamingEnabled }, frozen.change_ref),
      approvalId: stale.approvalId }, randomUUID(), { "x-step-up-handle": await stepUp(stale.actionHash) });
    assert.deepEqual([exact.statusCode, exact.json().error], [409, "version_changed"]);
    const envelope = await ledger(receipt.auditEventId);
    assert.equal(envelope.reasonCode, "rolled-back-config");
  });
});
