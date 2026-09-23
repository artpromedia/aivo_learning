/**
 * P05 — the therapist "File note" transaction, driven with the EXACT request
 * shape the shipped clients send (real migrated Postgres, real route).
 *
 * Evidence: scheduled mobile E2E run 35815707186, Android shard 3 (job
 * 107041748555, debug artifact 10733740376). therapist-journey typed the
 * note, tapped `therapist-file-note`, and the screen answered "Something went
 * wrong on our side. Your data is safe — please try again." — the generic
 * SVC_5xx copy. Reproduced here: the mobile (and web Notes page) composer
 * minted `${learnerId}::${sessionId}:${Date.now()}` as the idempotency key —
 * 88 characters — and the INSERT into therapy_session_note_entries
 * (client_request_id varchar(64)) failed with SQLSTATE 22001. Every first
 * draft and every first final from those clients was a 500. The existing
 * GL-F06 suite never saw it because it used a hand-written 11-character key.
 *
 * Pinned here, all through POST/GET on the real route:
 *   - the shipped key shape files ONE canonical note, clears notes-due, and
 *     the same note is what a refresh reads back;
 *   - a retry is the same note (no duplicate), including a racing double
 *     submit; two racing finals yield one note of record and one amendment,
 *     never two version-1 finals;
 *   - a draft never clears notes-due; filing supersedes it;
 *   - a key reused for a DIFFERENT write is refused, never "saved" — drafts
 *     included: an edited draft under a used key is not answered with the
 *     old text, and a stale replay never overwrites a newer working copy;
 *   - a stale baseVersion is a conflict; revoked and wrong-learner writes are
 *     refused and store nothing;
 *   - a storage failure is a typed 500 that does not echo the note text.
 *
 * Skipped without DATABASE_URL in ordinary runs; FAILS instead under the
 * DB-certification job (AIVO_REQUIRE_DB_CERTIFICATION=1) via dbSuiteSkip().
 */
process.env.TZ = "UTC";
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const DAY = 86_400_000;
const NOTE = "Maestro journey check — articulation practice, /s/ blends in structured play.";

interface Harness {
  app: any;
  db: any;
  teardown: () => Promise<void>;
  therapistId: string;
  learnerA: string;
  learnerB: string;
  sessionA: string;
  sessionB: string;
  token: string;
  otherToken: string;
}

async function seed(): Promise<Harness> {
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase, tenants, users, learners, learnerTherapists, therapySessions } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { registerTherapistRoutes } = await import("../src/routes/therapist.js");
  const { randomUUID } = await import("node:crypto");

  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerTherapistRoutes(app);
  await app.ready();

  const tenantId = randomUUID();
  const therapistId = randomUUID();
  const otherTherapistId = randomUUID();
  const parentId = randomUUID();
  await db.insert(tenants).values({ id: tenantId, name: "P05 Notes", slug: `p05n-${tenantId.slice(0, 8)}` });
  await db.insert(users).values([
    { id: therapistId, tenantId, email: `t-${therapistId.slice(0, 8)}@example.test`, name: "T. One", role: "THERAPIST", timezone: "UTC" },
    { id: otherTherapistId, tenantId, email: `t2-${otherTherapistId.slice(0, 8)}@example.test`, name: "T. Two", role: "THERAPIST", timezone: "UTC" },
    { id: parentId, tenantId, email: `p-${parentId.slice(0, 8)}@example.test`, name: "P. Parent", role: "PARENT" },
  ]);
  const mkLearner = async (name: string, therapists: string[]) => {
    const learnerId = randomUUID();
    const learnerUserId = randomUUID();
    await db.insert(users).values({ id: learnerUserId, tenantId, email: null, name, role: "LEARNER" });
    await db.insert(learners).values({ id: learnerId, tenantId, userId: learnerUserId, name, parentId });
    let firstLink = "";
    for (const t of therapists) {
      const linkId = randomUUID();
      firstLink ||= linkId;
      await db.insert(learnerTherapists).values({
        id: linkId, tenantId, learnerId, therapistUserId: t, invitedBy: parentId,
        therapistEmail: `x-${t.slice(0, 8)}@example.test`, specialty: "SLP", credentials: "CCC-SLP", status: "ACCEPTED",
      });
    }
    return { learnerId, linkId: firstLink };
  };
  const a = await mkLearner("Alpha E2E", [therapistId, otherTherapistId]);
  const b = await mkLearner("Beta E2E", [therapistId]);
  const mkSession = async (learnerId: string, linkId: string) => {
    const id = randomUUID();
    // A session held earlier today — the converge's "TODAY therapy session".
    await db.insert(therapySessions).values({
      id, tenantId, learnerId, therapistId: linkId, sessionDate: new Date(Date.now() - DAY / 24), duration: "45 min",
    });
    return id;
  };
  return {
    app, db, teardown, therapistId,
    learnerA: a.learnerId, learnerB: b.learnerId,
    sessionA: await mkSession(a.learnerId, a.linkId),
    sessionB: await mkSession(b.learnerId, b.linkId),
    token: await signJWT({ sub: therapistId, role: "THERAPIST", tenantId }, "10m"),
    otherToken: await signJWT({ sub: otherTherapistId, role: "THERAPIST", tenantId }, "10m"),
  };
}

const close = async (h: Harness) => {
  await h.teardown();
  await h.app.close();
};
const auth = (token: string) => ({ authorization: `Bearer ${token}` });

/** The key TherapistNotes / the web Notes page minted before P05 (88 chars). */
const shippedKey = (learnerId: string, sessionId: string, at = Date.now()) => `${learnerId}::${sessionId}:${at}`;

const post = (h: Harness, body: Record<string, unknown>, token?: string) =>
  h.app.inject({ method: "POST", url: "/api/family/therapist/session-notes", headers: auth(token ?? h.token), payload: body });

const list = async (h: Harness, sessionId: string, token?: string) => {
  const res = await h.app.inject({
    method: "GET",
    url: `/api/family/therapist/session-notes?sessionId=${sessionId}`,
    headers: auth(token ?? h.token),
  });
  assert.equal(res.statusCode, 200, res.body);
  return res.json() as any[];
};

const entries = async (h: Harness, sessionId: string) => {
  const { therapySessionNoteEntries } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  return h.db.select().from(therapySessionNoteEntries).where(eq(therapySessionNoteEntries.sessionId, sessionId));
};

const notesDue = async (h: Harness) => {
  const res = await h.app.inject({ method: "GET", url: "/api/family/therapist/notes-due-count", headers: auth(h.token) });
  return (res.json() as { count: number }).count;
};

test("the SHIPPED key shape files one canonical note, clears notes-due, and reads back after refresh", { skip: SKIP }, async () => {
  const h = await seed();
  try {
    const key = shippedKey(h.learnerA, h.sessionA);
    assert.ok(key.length > 64, "precondition: the shipped key is wider than the column");
    assert.equal(await notesDue(h), 2);

    const res = await post(h, { sessionId: h.sessionA, learnerId: h.learnerA, body: NOTE, state: "final", clientRequestId: key });
    assert.equal(res.statusCode, 201, `File note must persist, not 500: ${res.body.slice(0, 200)}`);
    const saved = res.json() as { note: any; clearedNotesDue: boolean; deduped: boolean };
    assert.equal(saved.note.state, "final");
    assert.equal(saved.note.version, 1);
    assert.equal(saved.note.body, NOTE);
    assert.equal(saved.clearedNotesDue, true);
    assert.equal(saved.deduped, false);
    assert.equal(await notesDue(h), 1, "exactly this session's obligation cleared");

    // "Refresh": the list both clients read returns the SAME note.
    const after = await list(h, h.sessionA);
    assert.equal(after.length, 1);
    assert.equal(after[0].id, saved.note.id);
    assert.equal(after[0].body, NOTE);
  } finally {
    await close(h);
  }
});

test("a retry with the same shipped key is the SAME note — no duplicate clinical record", { skip: SKIP }, async () => {
  const h = await seed();
  try {
    const payload = { sessionId: h.sessionA, learnerId: h.learnerA, body: NOTE, state: "final", clientRequestId: shippedKey(h.learnerA, h.sessionA) };
    const first = await post(h, payload);
    const retry = await post(h, payload);
    assert.equal(first.statusCode, 201, first.body.slice(0, 200));
    assert.equal(retry.statusCode, 200);
    assert.equal(retry.json().deduped, true);
    assert.equal(retry.json().note.id, first.json().note.id);
    assert.equal((await entries(h, h.sessionA)).length, 1);
  } finally {
    await close(h);
  }
});

test("a RACING double submit with one key lands once (no unique-index 500)", { skip: SKIP }, async () => {
  const h = await seed();
  try {
    // Several copies of ONE submit in flight at once (double-tap + network
    // retry): exactly one row, every answer a success naming that row.
    const payload = { sessionId: h.sessionA, learnerId: h.learnerA, body: NOTE, state: "final", clientRequestId: "sn-race-1" };
    const answers = await Promise.all(Array.from({ length: 6 }, () => post(h, payload)));
    const codes = answers.map((r: any) => r.statusCode);
    assert.equal(codes.filter((c: number) => c === 201).length, 1, `one create: ${codes.join(",")} ${answers.map((r: any) => r.body.slice(0, 60)).join(" | ")}`);
    assert.equal(codes.filter((c: number) => c === 200).length, 5, `the rest dedupe: ${codes.join(",")}`);
    assert.equal(new Set(answers.map((r: any) => r.json().note.id)).size, 1);
    assert.equal((await entries(h, h.sessionA)).length, 1);
  } finally {
    await close(h);
  }
});

test("RACING finals form one version chain — one note of record, never two version-1 finals", { skip: SKIP }, async () => {
  const h = await seed();
  try {
    const answers = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        post(
          h,
          { sessionId: h.sessionA, learnerId: h.learnerA, body: `clinician note ${i}`, state: "final", clientRequestId: `sn-chain-${i}` },
          i % 2 === 0 ? h.token : h.otherToken,
        ),
      ),
    );
    assert.deepEqual(answers.map((r: any) => r.statusCode), [201, 201, 201, 201, 201, 201], answers.map((r: any) => r.body.slice(0, 80)).join(" | "));
    const rows = (await entries(h, h.sessionA)).filter((r: any) => r.state !== "draft");
    assert.deepEqual(rows.map((r: any) => r.version).sort((a: number, b: number) => a - b), [1, 2, 3, 4, 5, 6]);
    assert.equal(rows.filter((r: any) => r.state === "final").length, 1, "one note of record");
    // Each amendment supersedes the version before it.
    const byVersion = new Map(rows.map((r: any) => [r.version, r]));
    for (let v = 2; v <= 6; v++) assert.equal((byVersion.get(v) as any).supersedesId, (byVersion.get(v - 1) as any).id);
  } finally {
    await close(h);
  }
});

test("Save draft with the shipped key keeps notes-due lit; filing supersedes it", { skip: SKIP }, async () => {
  const h = await seed();
  try {
    const draft = await post(h, { sessionId: h.sessionA, learnerId: h.learnerA, body: "half-written", state: "draft", clientRequestId: shippedKey(h.learnerA, h.sessionA, 1) });
    assert.equal(draft.statusCode, 201, draft.body.slice(0, 200));
    assert.equal(draft.json().clearedNotesDue, false);
    assert.equal(await notesDue(h), 2, "a working copy is not a note of record");

    const filed = await post(h, { sessionId: h.sessionA, learnerId: h.learnerA, body: NOTE, state: "final", clientRequestId: shippedKey(h.learnerA, h.sessionA, 2) });
    assert.equal(filed.statusCode, 201, filed.body.slice(0, 200));
    assert.equal(filed.json().clearedNotesDue, true);
    const rows = await entries(h, h.sessionA);
    assert.equal(rows.length, 1, "the draft became the note; no stale working copy remains");
    assert.equal(rows[0].state, "final");
  } finally {
    await close(h);
  }
});

test("a key reused for a DIFFERENT write is refused — never answered 'saved' with other text", { skip: SKIP }, async () => {
  const h = await seed();
  try {
    const key = shippedKey(h.learnerA, h.sessionA);
    const first = await post(h, { sessionId: h.sessionA, learnerId: h.learnerA, body: NOTE, state: "final", clientRequestId: key });
    assert.equal(first.statusCode, 201, first.body.slice(0, 200));

    const edited = await post(h, { sessionId: h.sessionA, learnerId: h.learnerA, body: `${NOTE} (edited)`, state: "final", clientRequestId: key });
    assert.equal(edited.statusCode, 409);
    assert.equal(edited.json().error, "idempotency_key_conflict");

    const asDraft = await post(h, { sessionId: h.sessionA, learnerId: h.learnerA, body: NOTE, state: "draft", clientRequestId: key });
    assert.equal(asDraft.statusCode, 409);
    assert.equal(asDraft.json().error, "idempotency_key_conflict");

    const rows = await entries(h, h.sessionA);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].body, NOTE, "the filed note is untouched");
  } finally {
    await close(h);
  }
});

test("a DRAFT key re-sent with EDITED text is refused — never answered 'saved' with the old draft", { skip: SKIP }, async () => {
  // h4 (P05 review): a composer that keeps ONE key across edits — the web
  // Sessions page did, and prep notes on upcoming sessions are drafts — sent
  // the edited text under the key the first draft was created with. The
  // service answered 200 {deduped:true, body:<old text>} and the edit was
  // silently dropped.
  const h = await seed();
  try {
    const key = "sn-h4-draft-key-1";
    const first = await post(h, { sessionId: h.sessionA, learnerId: h.learnerA, body: "draft text A", state: "draft", clientRequestId: key });
    assert.equal(first.statusCode, 201, first.body.slice(0, 200));

    const edited = await post(h, { sessionId: h.sessionA, learnerId: h.learnerA, body: "edited draft text B", state: "draft", clientRequestId: key });
    assert.equal(edited.statusCode, 409, `an edit under a used key must not be answered 'saved': ${edited.body.slice(0, 200)}`);
    assert.equal(edited.json().error, "idempotency_key_conflict");
    assert.ok(!edited.body.includes("draft text A"), "the refusal does not hand back the old text as if it were saved");

    // Nothing was overwritten or added, and a refresh reads what is stored.
    const rows = await entries(h, h.sessionA);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].body, "draft text A");

    // A true retry (same key, same text) is still the same draft.
    const retry = await post(h, { sessionId: h.sessionA, learnerId: h.learnerA, body: "draft text A", state: "draft", clientRequestId: key });
    assert.equal(retry.statusCode, 200);
    assert.equal(retry.json().deduped, true);
    assert.equal(retry.json().note.body, "draft text A");

    // The edit re-sent under a FRESH key (what the shared per-submission
    // helper and every composer now do on idempotency_key_conflict) saves.
    const fresh = await post(h, { sessionId: h.sessionA, learnerId: h.learnerA, body: "edited draft text B", state: "draft", clientRequestId: "sn-h4-draft-key-2" });
    assert.ok(fresh.statusCode === 200 || fresh.statusCode === 201, fresh.body.slice(0, 200));
    assert.equal(fresh.json().deduped, false);
    assert.equal(fresh.json().note.body, "edited draft text B");
    const [after] = await entries(h, h.sessionA);
    assert.equal(after.body, "edited draft text B", "one working copy, holding the latest text");
    assert.equal((await entries(h, h.sessionA)).length, 1);
  } finally {
    await close(h);
  }
});

test("a STALE replay of an older draft submit never overwrites the newer working copy", { skip: SKIP }, async () => {
  const h = await seed();
  try {
    const older = { sessionId: h.sessionA, learnerId: h.learnerA, body: "prep v1", state: "draft", clientRequestId: "sn-h4-stale-1" };
    assert.equal((await post(h, older)).statusCode, 201);
    const newer = await post(h, { ...older, body: "prep v2 (newer)", clientRequestId: "sn-h4-stale-2" });
    assert.equal(newer.statusCode, 201, newer.body.slice(0, 200));
    // The first submit's request is replayed late (a proxy retry of a lost
    // response): it is refused, not answered 'saved', and not applied.
    const replay = await post(h, older);
    assert.equal(replay.statusCode, 409);
    assert.equal(replay.json().error, "idempotency_key_conflict");
    const rows = await entries(h, h.sessionA);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].body, "prep v2 (newer)");
  } finally {
    await close(h);
  }
});

test("a stale baseVersion is a version conflict carrying the current note", { skip: SKIP }, async () => {
  const h = await seed();
  try {
    await post(h, { sessionId: h.sessionA, learnerId: h.learnerA, body: "v1", state: "final", clientRequestId: "sn-v1" });
    await post(h, { sessionId: h.sessionA, learnerId: h.learnerA, body: "v2 by colleague", state: "final", clientRequestId: "sn-v2" }, h.otherToken);
    const stale = await post(h, {
      sessionId: h.sessionA, learnerId: h.learnerA, body: "mine, against v1", state: "final", baseVersion: 1,
      clientRequestId: shippedKey(h.learnerA, h.sessionA),
    });
    assert.equal(stale.statusCode, 409);
    assert.equal(stale.json().error, "version_conflict");
    assert.equal(stale.json().currentVersion, 2);
    assert.equal(stale.json().currentBody, "v2 by colleague");
    assert.equal((await entries(h, h.sessionA)).length, 2, "nothing was overwritten or added");
  } finally {
    await close(h);
  }
});

test("revoked and wrong-learner writes are refused and store nothing", { skip: SKIP }, async () => {
  const h = await seed();
  try {
    // Wrong learner: the draft followed the user to another child.
    const mismatch = await post(h, { sessionId: h.sessionA, learnerId: h.learnerB, body: NOTE, state: "final", clientRequestId: shippedKey(h.learnerB, h.sessionA) });
    assert.equal(mismatch.statusCode, 409);
    assert.equal(mismatch.json().error, "learner_mismatch");
    assert.equal(mismatch.json().sessionLearnerId, h.learnerA);

    const { learnerTherapists } = await import("@aivo/db");
    const { and, eq } = await import("drizzle-orm");
    await h.db
      .update(learnerTherapists)
      .set({ status: "REVOKED" })
      .where(and(eq(learnerTherapists.learnerId, h.learnerB), eq(learnerTherapists.therapistUserId, h.therapistId)));
    const revoked = await post(h, { sessionId: h.sessionB, learnerId: h.learnerB, body: NOTE, state: "final", clientRequestId: shippedKey(h.learnerB, h.sessionB) });
    assert.equal(revoked.statusCode, 403);
    assert.equal(revoked.json().error, "not_authorized");

    assert.equal((await entries(h, h.sessionA)).length, 0);
    assert.equal((await entries(h, h.sessionB)).length, 0);
  } finally {
    await close(h);
  }
});

test("a malformed session id is 404 and a storage failure is a typed 500 that does not echo the note", { skip: SKIP }, async () => {
  const h = await seed();
  let broken: any = null;
  try {
    const malformed = await post(h, { sessionId: "not-a-session", learnerId: h.learnerA, body: NOTE, state: "final" });
    assert.equal(malformed.statusCode, 404);

    // A storage failure mid-write (injected at the transaction, carrying the
    // driver's "Failed query: … params: <note>" text the way drizzle does).
    // The answer is the typed failure, never that text. (This case used a
    // NUL byte to make the INSERT fail; a NUL is now refused up front as a
    // validation error — see the next test — so the fault is injected.)
    const secret = "confidential clinical wording";
    const Fastify = (await import("fastify")).default;
    const { registerTherapistRoutes } = await import("../src/routes/therapist.js");
    broken = Fastify({ logger: false });
    // Only the note INSERT fails (the authorization reads are untouched).
    const failingInsert = () => {
      const err = new Error(`Failed query: insert into "therapy_session_note_entries" ("body") values ($1) params: ${secret}`);
      (err as any).cause = { code: "53100" };
      throw err;
    };
    broken.db = new Proxy(h.db, {
      get(target, prop, receiver) {
        if (prop === "transaction") {
          return (fn: (tx: any) => Promise<unknown>, ...rest: unknown[]) =>
            target.transaction(
              (tx: any) => fn(new Proxy(tx, { get: (t, p, r) => (p === "insert" ? failingInsert : Reflect.get(t, p, r)) })),
              ...rest,
            );
        }
        return Reflect.get(target, prop, receiver);
      },
    });
    await registerTherapistRoutes(broken);
    await broken.ready();
    const res = await broken.inject({
      method: "POST",
      url: "/api/family/therapist/session-notes",
      headers: auth(h.token),
      payload: { sessionId: h.sessionA, learnerId: h.learnerA, body: `${secret} — session summary`, state: "final", clientRequestId: "sn-storage-fault" },
    });
    assert.equal(res.statusCode, 500);
    assert.equal(res.json().error, "session_note_write_failed");
    assert.ok(!res.body.includes(secret), "the response must not carry the note text");
    assert.ok(!/insert into|params/i.test(res.body), "the response must not carry the SQL");
    assert.equal((await entries(h, h.sessionA)).length, 0, "nothing half-written");
  } finally {
    await broken?.close();
    await close(h);
  }
});

test("a note PostgreSQL cannot store (a NUL byte) is a 400 validation answer — never a retryable 500 — and nothing is stored", { skip: SKIP }, async () => {
  // P05 unresolved (closed in h4): the NUL reached the INSERT and came back
  // as the sanitized RETRYABLE 500, although retrying the same text can
  // never succeed. The text is refused as written, never silently altered.
  const h = await seed();
  try {
    const secret = "confidential clinical wording";
    const nulBody = await post(h, { sessionId: h.sessionA, learnerId: h.learnerA, body: `${secret}\u0000`, state: "final", clientRequestId: "sn-nul" });
    assert.equal(nulBody.statusCode, 400, nulBody.body.slice(0, 200));
    assert.equal(nulBody.json().error, "body_contains_unstorable_characters");
    assert.ok(!nulBody.body.includes(secret), "the refusal must not echo the note text");

    const nulStructured = await post(h, {
      sessionId: h.sessionA, learnerId: h.learnerA, body: NOTE, state: "draft", clientRequestId: "sn-nul-2",
      structured: { goal: "g\u0000" },
    });
    assert.equal(nulStructured.statusCode, 400, nulStructured.body.slice(0, 200));
    assert.equal(nulStructured.json().error, "body_contains_unstorable_characters");

    assert.equal((await entries(h, h.sessionA)).length, 0, "nothing stored");
    // The same session still files a storable note normally.
    const ok = await post(h, { sessionId: h.sessionA, learnerId: h.learnerA, body: NOTE, state: "final", clientRequestId: "sn-after-nul" });
    assert.equal(ok.statusCode, 201, ok.body.slice(0, 200));
  } finally {
    await close(h);
  }
});
