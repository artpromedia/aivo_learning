/**
 * CR-A: the front-end contract requests R1, R2, R4, R5 and R12, through the
 * REAL routes against migrated Postgres. DB-gated like every learning-svc
 * suite (skips without DATABASE_URL, REQUIRED under
 * AIVO_REQUIRE_DB_CERTIFICATION=1); the stimulus checks at the top are pure
 * and always run.
 *
 *   R1  listening stimulus ...... "R1 authoring", "R1 serving and scoring"
 *   R2  rhythm calibration ...... "R2"
 *   R4  domain-task drafts ...... "R4 every banked schema", "R4 map starter", "R4 refusals"
 *   R5  work receipt ............ "R5 every answer", "R5 held attempts", "R5 drafts", "R5 old verdicts"
 *   R12 unscored skip / defer ... "R12 every banked schema", "R12 not a bypass"
 *
 * Bank fixtures are approved copies of the STARTER items (packages/db
 * seed-domain-items.ts) or run-unique test items, retired afterwards. No
 * audio asset exists or is added: a stimulus here is a URL on a reserved
 * test domain, and the seeded note starter is asserted to carry none.
 * Synthetic identities and synthetic work only.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { signJWT } from "@aivo/security";
import { BANKED_DOMAIN_RESPONSE_VERSION, domainTaskSchema, stepSchema, type Step } from "@aivo/lesson-shell";
import { bankedStimulusIssues, lacksRequiredStimulus, servedBankedPayload, usableBankedStimulus } from "../src/services/banked-domain-response.js";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { SEED_ITEMS } from "../../../packages/db/src/seed-domain-items.js";
import { bootHarness, call, seedFamily, shellEvents, storedShell, type Family, type Harness } from "./helpers/k12-7-harness.js";

const SKIP = dbSuiteSkip();
const V = BANKED_DOMAIN_RESPONSE_VERSION;
const RUN = `cra${Date.now().toString(36)}${Math.random().toString(16).slice(2, 6)}`;
const realFetch = globalThis.fetch;
const insertedItemIds: string[] = [];
let h: Harness;

/** A playable-stimulus URL on a reserved test domain. It names no note. */
const CLEAN_STIMULUS = { kind: "audio", url: "https://media.example.test/stimuli/7f3a9c21.mp3" } as const;
const NOTE_PAYLOAD = { notes: ["do", "re", "mi"], prompt: "Pick the note you hear." };
const NOTE_KEY = { noteId: "mi" };

before(async () => {
  if (SKIP) return;
  // The authored lesson, not a practice-only studio lesson (receipts there are `unassessed` by design).
  process.env.AIVO_FEATURE_STUDIO_PRACTICE_LESSONS = "false";
  h = await bootHarness();
  // External services are best-effort in prepare; refuse them deterministically.
  globalThis.fetch = (async () => new Response(JSON.stringify({ error: "stubbed-out" }), { status: 503 })) as typeof fetch;
});

after(async () => {
  globalThis.fetch = realFetch;
  delete process.env.AIVO_FEATURE_STUDIO_PRACTICE_LESSONS;
  if (SKIP) return;
  if (insertedItemIds.length) {
    await h.db
      .update(h.dbm.domainItems)
      .set({ status: "retired", retiredAt: new Date(), retireReason: "test cleanup" })
      .where(h.orm.inArray(h.dbm.domainItems.id, insertedItemIds));
  }
  await h?.close();
});

/* --------------------------------- helpers -------------------------------- */

type Item = { id: string; itemKey: string; version: number; schema: string; construct: string; payload: Record<string, unknown> };

const uid = () => randomUUID().slice(0, 8);
const base = (sessionId: string) => `/api/learning/lesson-shell/${sessionId}`;

async function bankItem(values: Record<string, unknown>): Promise<Item> {
  const [row] = await h.db
    .insert(h.dbm.domainItems)
    .values({
      itemKey: `test.cra.${RUN}.${uid()}`,
      version: 1,
      scoringMode: "auto",
      status: "approved",
      authoredBy: "test:cra",
      reviewedBy: "test-reviewer",
      approvedAt: new Date(),
      ...values,
    })
    .returning();
  insertedItemIds.push(row.id);
  return row;
}

/** An approved copy of a starter item (same schema, version, construct, payload and key). */
async function starterItem(seedKey: string, over: Record<string, unknown> = {}): Promise<Item> {
  const seed = SEED_ITEMS.find((s) => s.itemKey === seedKey);
  assert.ok(seed, `no starter item ${seedKey}`);
  return bankItem({
    schema: seed.schema,
    construct: seed.construct,
    payload: seed.payload,
    answerKey: seed.answerKey ?? null,
    scoringMode: seed.scoringMode,
    rubric: (seed as { rubric?: unknown }).rubric ?? null,
    ...over,
  });
}

function bankedStep(item: Pick<Item, "itemKey" | "version" | "schema" | "construct" | "payload">, over: Record<string, unknown> = {}): Step {
  return stepSchema.parse({
    id: `cra-${item.schema.split("@")[0]!.toLowerCase()}-${uid()}`,
    stage: "practice",
    kind: "guided",
    prompt: String(item.payload.prompt ?? "Banked task"),
    hints: ["Look at it once more."],
    masteryDelta: 8,
    purpose: "practice",
    constructId: item.construct,
    objectiveRole: "target",
    domainTask: { schema: item.schema, construct: item.construct, scored: true, payload: item.payload, itemRef: { itemKey: item.itemKey, version: item.version } },
    ...over,
  });
}

/** A graded choice step: index 0 is the keyed answer. */
const mcqStep = (over: Record<string, unknown> = {}): Step =>
  ({
    id: `cra-mcq-${uid()}`,
    stage: "practice",
    kind: "mcq",
    prompt: "What is 12 - 5?",
    choices: [{ t: "7", correct: true }, { t: "17" }, { t: "6" }],
    hints: ["Count back from 12."],
    masteryDelta: 8,
    ...over,
  }) as unknown as Step;

/** A real session whose remaining steps are exactly `steps` (the first one current). */
async function sessionWith(fam: Family, steps: Step[]): Promise<string> {
  const prep = await call(h, fam.parentToken, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova", startFresh: true });
  assert.equal(prep.status, 200, prep.raw.slice(0, 300));
  assert.equal(prep.body.status, "ready", prep.raw.slice(0, 300));
  const sessionId = prep.body.sessionId as string;
  await patchShell(sessionId, (shell) => {
    shell.lesson.steps.splice(shell.state.stepIndex, shell.lesson.steps.length, ...steps);
  });
  return sessionId;
}

async function patchShell(sessionId: string, patch: (shell: any) => void): Promise<void> {
  const [row] = await h.db.select().from(h.dbm.lessonSessions).where(h.orm.eq(h.dbm.lessonSessions.id, sessionId));
  const data = row.sessionData as any;
  patch(data.lessonShell);
  await h.db.update(h.dbm.lessonSessions).set({ sessionData: data }).where(h.orm.eq(h.dbm.lessonSessions.id, sessionId));
}

const state = async (sessionId: string) => (await storedShell(h, sessionId)).state;

const answer = (fam: Family, sessionId: string, step: Step, body: Record<string, unknown> = {}) =>
  call(h, fam.learnerToken, "POST", `${base(sessionId)}/answer`, { stepId: step.id, response: {}, hintsUsed: 0, clientEventId: `cra-${randomUUID()}`, ...body });

const domain = (step: Step, value: unknown) => ({ domainResponse: { schema: step.domainTask!.schema, value } });
const alternate = (reason: string) => ({ responseVersion: V, kind: "unscored_alternate", reason });

const bindingOf = (step: Step, planVersion = 0) => ({ itemKey: step.domainTask!.itemRef!.itemKey, itemVersion: step.domainTask!.itemRef!.version, planVersion });

/** The body the front end sends: `{stepId, binding{itemKey,itemVersion,planVersion}, baseRevision, stage, draft}`. */
const putDraft = (token: string, sessionId: string, step: Step, baseRevision: number, draft: Record<string, unknown>, over: Record<string, unknown> = {}) =>
  call(h, token, "PUT", `${base(sessionId)}/task-draft`, { stepId: step.id, binding: bindingOf(step), baseRevision, stage: null, draft, ...over });

async function responseRows(sessionId: string, stepId: string) {
  return h.db
    .select()
    .from(h.dbm.domainItemResponses)
    .where(h.orm.and(h.orm.eq(h.dbm.domainItemResponses.sessionId, sessionId), h.orm.eq(h.dbm.domainItemResponses.stepId, stepId)));
}

async function itemStats(itemId: string) {
  const [row] = await h.db.select().from(h.dbm.domainItemStats).where(h.orm.eq(h.dbm.domainItemStats.itemId, itemId));
  return row ? { attempts: row.attempts as number, correct: row.correct as number } : null;
}

async function reviewRows(responseIds: string[]) {
  if (responseIds.length === 0) return [];
  return h.db.select().from(h.dbm.domainResponseReviews).where(h.orm.inArray(h.dbm.domainResponseReviews.responseId, responseIds));
}

/* ----------------------- R1: the stimulus check (pure) --------------------- */

test("R1 stimulus check: a clean authored stimulus is usable; one that names the keyed note, is not https, or carries another field is refused", () => {
  const note = (stimulus: unknown) => ({ schema: "CAD-NOTE@v1", payload: { ...NOTE_PAYLOAD, stimulus }, answerKey: NOTE_KEY });
  const codes = (stimulus: unknown) => bankedStimulusIssues(note(stimulus)).map((issue) => issue.code);

  assert.deepEqual(codes(CLEAN_STIMULUS), []);
  assert.deepEqual(codes({ ...CLEAN_STIMULUS, transcriptText: "A single piano note." }), []);
  assert.deepEqual(usableBankedStimulus(note(CLEAN_STIMULUS)), CLEAN_STIMULUS);
  // A word that merely CONTAINS the key is not the key, and an opaque id is not read letter by letter.
  assert.deepEqual(codes({ kind: "audio", url: "https://media.example.test/stimuli/mix-17.mp3" }), []);
  assert.deepEqual(bankedStimulusIssues({ schema: "CAD-NOTE@v1", payload: { notes: ["a", "c", "e"], stimulus: CLEAN_STIMULUS }, answerKey: { noteId: "c" } }), []);
  assert.deepEqual(
    bankedStimulusIssues({ schema: "CAD-NOTE@v1", payload: { notes: ["a", "c", "e"], stimulus: { kind: "audio", url: "https://media.example.test/stimuli/C4.mp3" } }, answerKey: { noteId: "c" } }).map((i) => i.code),
    ["stimulus_names_keyed_answer"],
  );

  // The URL names the keyed note: as a path word, a query value, with an octave digit, in camelCase, percent-encoded.
  for (const url of [
    "https://media.example.test/notes/mi.mp3",
    "https://media.example.test/notes/note-mi.mp3",
    "https://media.example.test/play?note=mi",
    "https://media.example.test/notes/Mi4.ogg",
    "https://media.example.test/notes/noteMi.mp3",
    "https://media.example.test/notes/%6D%69.mp3",
    "https://mi.example.test/a.mp3",
    "https://media.example.test/a.mp3#mi",
  ]) {
    assert.deepEqual(codes({ kind: "audio", url }), ["stimulus_names_keyed_answer"], url);
    assert.equal(usableBankedStimulus(note({ kind: "audio", url })), null, url);
  }
  // The transcript names it.
  assert.deepEqual(codes({ ...CLEAN_STIMULUS, transcriptText: "This note is Mi." }), ["stimulus_names_keyed_answer"]);
  // Not https, not inspectable, or carrying a credential.
  assert.deepEqual(codes({ kind: "audio", url: "http://media.example.test/stimuli/7f3a9c21.mp3" }), ["stimulus_url_not_https"]);
  assert.deepEqual(codes({ kind: "audio", url: "data:audio/mpeg;base64,AAAA" }), ["stimulus_url_not_https"]);
  assert.deepEqual(codes({ kind: "audio", url: "/stimuli/7f3a9c21.mp3" }), ["stimulus_url_not_https"]);
  assert.deepEqual(codes({ kind: "audio", url: "https://user:pw@media.example.test/stimuli/7f3a9c21.mp3" }), ["stimulus_url_has_credentials"]);
  // The shape is closed: nothing else can ride along.
  assert.deepEqual(codes({ ...CLEAN_STIMULUS, noteId: "mi" }), ["stimulus_malformed"]);
  assert.deepEqual(codes({ kind: "video", url: CLEAN_STIMULUS.url }), ["stimulus_malformed"]);
  assert.deepEqual(codes("https://media.example.test/stimuli/7f3a9c21.mp3"), ["stimulus_malformed"]);
  // A listening item with no key has nothing to name; its stimulus is still shape- and https-checked.
  assert.deepEqual(bankedStimulusIssues({ schema: "LING-L@v1", payload: { prompt: "Listen.", stimulus: { ...CLEAN_STIMULUS, transcriptText: "El gato duerme." } }, answerKey: null }), []);
  assert.equal(lacksRequiredStimulus({ schema: "LING-L@v1", payload: { prompt: "Listen." }, answerKey: null }), false);
  assert.equal(lacksRequiredStimulus(note(CLEAN_STIMULUS)), false);
  assert.equal(lacksRequiredStimulus({ schema: "CAD-NOTE@v1", payload: NOTE_PAYLOAD, answerKey: NOTE_KEY }), true);
  // Another schema's own `stimulus` field (the task-support families have one) is not this check's to read, and is served as stored.
  const sentence = { schema: "LANG-TENSE@v1", payload: { stimulus: { text: "Yesterday I ___ to the park.", segments: [] } }, answerKey: { acceptedForms: ["went"] } };
  assert.deepEqual(bankedStimulusIssues(sentence), []);
  assert.deepEqual(servedBankedPayload(sentence), sentence.payload);
  assert.equal(lacksRequiredStimulus(sentence), false);

  // Serving: a usable stimulus is passed through as authored; an unusable one is left off, the rest of the payload kept.
  assert.deepEqual(servedBankedPayload(note(CLEAN_STIMULUS)), { ...NOTE_PAYLOAD, stimulus: CLEAN_STIMULUS });
  assert.deepEqual(servedBankedPayload(note({ kind: "audio", url: "https://media.example.test/notes/mi.mp3" })), NOTE_PAYLOAD);
  // The payload contract keeps an authored stimulus (it used to be stripped as an unknown field).
  const parsed = domainTaskSchema("CAD-NOTE@v1").parse({ schema: "CAD-NOTE@v1", construct: "note-identification", scored: true, payload: { ...NOTE_PAYLOAD, stimulus: CLEAN_STIMULUS } });
  assert.deepEqual((parsed.payload as { stimulus?: unknown }).stimulus, CLEAN_STIMULUS);

  // The seeded note starter has no stimulus, and none is invented for it.
  const starter = SEED_ITEMS.find((s) => s.itemKey === "seed.cad-note.id-001")!;
  assert.equal((starter.payload as { stimulus?: unknown }).stimulus, undefined);
  assert.equal(usableBankedStimulus(starter), null);
  assert.deepEqual(servedBankedPayload(starter), starter.payload);
});

/* ------------------------------ R1: authoring ----------------------------- */

test("R1 authoring: the bank refuses a stimulus that names the keyed note at create and at approve, and never serves one that slipped in", { skip: SKIP }, async () => {
  const author = await signJWT({ sub: `admin-${randomUUID()}`, tenantId: randomUUID(), role: "PLATFORM_ADMIN" } as never);
  const reviewer = await signJWT({ sub: `admin-${randomUUID()}`, tenantId: randomUUID(), role: "PLATFORM_ADMIN" } as never);
  const draft = (stimulus: unknown) => ({
    itemKey: `test.cra.${RUN}.authored.${uid()}`,
    schema: "CAD-NOTE@v1",
    construct: "note-identification",
    payload: { ...NOTE_PAYLOAD, stimulus },
    answerKey: NOTE_KEY,
    scoringMode: "auto",
  });

  const leaky = await call(h, author, "POST", "/api/learning/domain-items", draft({ kind: "audio", url: "https://media.example.test/notes/mi.mp3" }));
  assert.equal(leaky.status, 400, leaky.raw);
  assert.equal(leaky.body.error, "invalid_item_stimulus");
  assert.deepEqual(leaky.body.issues.map((i: any) => [i.path, i.code]), [["payload.stimulus.url", "stimulus_names_keyed_answer"]]);

  const created = await call(h, author, "POST", "/api/learning/domain-items", draft({ ...CLEAN_STIMULUS, transcriptText: "A single piano note." }));
  assert.equal(created.status, 200, created.raw);
  insertedItemIds.push(created.body.itemId);
  assert.deepEqual(created.body.payload.stimulus, { ...CLEAN_STIMULUS, transcriptText: "A single piano note." });
  assert.equal(created.body.answerKey, undefined, "the key never rides an item projection");
  assert.equal((await call(h, author, "POST", `/api/learning/domain-items/${created.body.itemId}/submit`, {})).status, 200);

  // The stored payload is edited to a stimulus that names the key before approval: approval is refused.
  await h.db
    .update(h.dbm.domainItems)
    .set({ payload: { ...NOTE_PAYLOAD, stimulus: { kind: "audio", url: "https://media.example.test/notes/note-mi.mp3" } } })
    .where(h.orm.eq(h.dbm.domainItems.id, created.body.itemId));
  const refused = await call(h, reviewer, "POST", `/api/learning/domain-items/${created.body.itemId}/approve`, {});
  assert.equal(refused.status, 400, refused.raw);
  assert.equal(refused.body.error, "invalid_item_stimulus");

  // Restored, it is approved and served with its stimulus.
  await h.db
    .update(h.dbm.domainItems)
    .set({ payload: { ...NOTE_PAYLOAD, stimulus: CLEAN_STIMULUS } })
    .where(h.orm.eq(h.dbm.domainItems.id, created.body.itemId));
  const approved = await call(h, reviewer, "POST", `/api/learning/domain-items/${created.body.itemId}/approve`, {});
  assert.equal(approved.status, 200, approved.raw);
  const served = await call(h, author, "GET", `/api/learning/domain-items/serve?itemKey=${encodeURIComponent(created.body.itemKey)}&version=1`);
  assert.equal(served.status, 200, served.raw);
  assert.deepEqual(served.body.payload.stimulus, CLEAN_STIMULUS);
  assert.equal(served.body.answerKey, undefined);

  // An approved row edited in place to name the key: the stimulus is left off, the item is still served.
  await h.db
    .update(h.dbm.domainItems)
    .set({ payload: { ...NOTE_PAYLOAD, stimulus: { kind: "audio", url: "https://media.example.test/notes/mi.mp3", transcriptText: "mi" } } })
    .where(h.orm.eq(h.dbm.domainItems.id, created.body.itemId));
  const guarded = await call(h, author, "GET", `/api/learning/domain-items/serve?itemKey=${encodeURIComponent(created.body.itemKey)}&version=1`);
  assert.equal(guarded.status, 200, guarded.raw);
  assert.equal(guarded.body.payload.stimulus, undefined);
  assert.deepEqual(guarded.body.payload.notes, NOTE_PAYLOAD.notes);
});

/* ------------------------- R1: serving and scoring ------------------------ */

test("R1 serving and scoring: an authored stimulus is served and scored; a note item with no usable stimulus is never credited and has an unscored path", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "4", label: "cra-r1" });
  const playable = await bankItem({ schema: "CAD-NOTE@v1", construct: "note-identification", payload: { ...NOTE_PAYLOAD, stimulus: CLEAN_STIMULUS }, answerKey: NOTE_KEY });
  // A row that names the key in its stimulus (written straight to the bank, past authoring).
  const tampered = await bankItem({
    schema: "CAD-NOTE@v1",
    construct: "note-identification",
    payload: { ...NOTE_PAYLOAD, stimulus: { kind: "audio", url: "https://media.example.test/notes/mi.mp3" } },
    answerKey: NOTE_KEY,
  });
  const starter = await starterItem("seed.cad-note.id-001");
  const steps = [bankedStep(playable), bankedStep(tampered), bankedStep(starter), bankedStep(starter), bankedStep(starter)];
  const [sPlayable, sTampered, sScored, sCanonical, sAlternate] = steps as [Step, Step, Step, Step, Step];
  const sessionId = await sessionWith(fam, steps);
  const before = await state(sessionId);

  // Serving: the session read and the prepare-time resume both carry the authored stimulus, and only that one.
  const read = await call(h, fam.learnerToken, "GET", base(sessionId));
  assert.equal(read.status, 200, read.raw.slice(0, 300));
  const resumed = await call(h, fam.parentToken, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova", resumeSessionId: sessionId });
  assert.equal(resumed.status, 200, resumed.raw.slice(0, 300));
  assert.equal(resumed.body.sessionId, sessionId);
  for (const body of [read.body, resumed.body]) {
    const served = (id: string) => body.lesson.steps.find((s: any) => s.id === id);
    assert.deepEqual(served(sPlayable.id).domainTask.payload.stimulus, CLEAN_STIMULUS);
    assert.equal(served(sTampered.id).domainTask.payload.stimulus, undefined, "a stimulus that names the key is never served");
    assert.equal(served(sScored.id).domainTask.payload.stimulus, undefined, "the starter has none");
    assert.deepEqual(served(sTampered.id).domainTask.payload.notes, NOTE_PAYLOAD.notes);
    for (const step of steps) assert.equal(JSON.stringify(served(step.id)).includes("noteId"), false, "no key on a served step");
  }

  // A playable item: the keyed note is correct and credited.
  const right = await answer(fam, sessionId, sPlayable, domain(sPlayable, { responseVersion: V, kind: "note_identification", noteId: "mi" }));
  assert.equal(right.status, 200, right.raw);
  assert.equal(right.body.result, "correct", right.raw);
  assert.equal(right.body.masteryDelta, 8);
  assert.equal(right.body.bankedResponse.status, "scored");
  assert.equal(right.body.workReceipt.status, "independent");
  assert.deepEqual(await itemStats(playable.id), { attempts: 1, correct: 1 });

  // No usable stimulus: the keyed note, sent as a scored answer in every shape, is NOT credited and NOT marked wrong.
  const unheard: Array<[Step, Item, unknown, string]> = [
    [sTampered, tampered, { responseVersion: V, kind: "note_identification", noteId: "mi" }, V],
    [sScored, starter, { notes: ["mi"] }, "legacy"],
    [sCanonical, starter, { responseVersion: V, kind: "note_identification", noteId: "do" }, V],
  ];
  for (const [step, item, value, contract] of unheard) {
    const ans = await answer(fam, sessionId, step, domain(step, value));
    assert.equal(ans.status, 200, ans.raw);
    assert.equal(ans.body.result, "recorded", ans.raw);
    assert.equal(ans.body.advance, true);
    assert.equal(ans.body.masteryDelta, 0);
    assert.equal(ans.body.starsDelta, 0);
    assert.equal(ans.body.validity, "unscored");
    assert.equal(ans.body.reasonCode, "stimulus_missing");
    assert.equal(ans.body.countsTowardMastery, false);
    assert.deepEqual(ans.body.bankedResponse, {
      schema: "CAD-NOTE@v1",
      contract,
      kind: "note_identification",
      status: "stimulus_missing",
      disposition: "unscored",
      reasonCode: "stimulus_missing",
      observedConstruct: "none",
      inputMode: "tap",
      adaptations: [],
    });
    assert.equal(ans.body.workReceipt.status, "unassessed");
    assert.equal(ans.body.workReceipt.reasonCode, "stimulus_missing");
    assert.equal(ans.body.workReceipt.countsTowardMastery, false);
    const rows = await responseRows(sessionId, step.id);
    assert.deepEqual(rows.map((r: any) => r.result), ["inconclusive"]);
    assert.deepEqual(rows[0].response, { schema: "CAD-NOTE@v1", value }, "the submitted envelope is kept as sent");
    assert.equal(item.id === starter.id || item.id === tampered.id, true);
  }
  assert.equal(await itemStats(tampered.id), null, "nothing was an item attempt");
  assert.equal(await itemStats(starter.id), null);

  // The unscored path the client takes when it shows "This sound isn't available".
  const key = `cra-${randomUUID()}`;
  const passed = await answer(fam, sessionId, sAlternate, { ...domain(sAlternate, alternate("stimulus_unavailable")), clientEventId: key });
  assert.equal(passed.status, 200, passed.raw);
  assert.equal(passed.body.result, "recorded");
  assert.equal(passed.body.advance, true);
  assert.equal(passed.body.masteryDelta, 0);
  assert.equal(passed.body.validity, "unscored");
  assert.equal(passed.body.reasonCode, "stimulus_unavailable");
  assert.equal(passed.body.bankedResponse.status, "unscored_alternate");
  assert.equal(passed.body.bankedResponse.kind, "unscored_alternate");
  assert.equal(passed.body.workReceipt.status, "skipped");
  assert.equal(passed.body.workReceipt.reasonCode, "stimulus_unavailable");
  const replay = await answer(fam, sessionId, sAlternate, { ...domain(sAlternate, alternate("stimulus_unavailable")), clientEventId: key });
  assert.equal(replay.body.replayed, true);
  assert.deepEqual(replay.body.workReceipt, passed.body.workReceipt);
  assert.equal((await responseRows(sessionId, sAlternate.id)).length, 1);
  assert.equal(await itemStats(starter.id), null);

  // Only the playable note moved stars and mastery.
  const end = await state(sessionId);
  assert.equal(end.stars, before.stars + 1);
  assert.deepEqual(end.outcomes.slice(-5).map((o: any) => o.result), ["correct", "recorded", "recorded", "recorded", "recorded"]);
  assert.deepEqual(end.outcomes.slice(-5).map((o: any) => o.masteryDelta), [8, 0, 0, 0, 0]);
});

/* ---------------------------- R2: rhythm calibration ---------------------- */

test("R2 rhythm: `{ tapOffsetsMs, latencyMs: null, inputMode }` is an unscored practice beat (uncalibrated / calibration_missing), with the exact receipt", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "4", label: "cra-r2" });
  const item = await starterItem("seed.cad-beat.tap-001");
  const steps = [bankedStep(item), bankedStep(item), bankedStep(item), bankedStep(item)];
  const sessionId = await sessionWith(fam, steps);
  const before = await state(sessionId);
  const taps = [0, 660, 1335, 2000];

  const receipt = (inputMode: string) => ({
    schema: "CAD-BEAT@v1",
    contract: "legacy",
    kind: "rhythm_taps",
    status: "uncalibrated",
    disposition: "unscored",
    reasonCode: "calibration_missing",
    observedConstruct: "none",
    inputMode,
    adaptations: [],
  });
  const cases: Array<{ value: Record<string, unknown>; body: Record<string, unknown>; inputMode: string }> = [
    // The request's shape, with the mode ALSO on the answer body (where the server reads it).
    { value: { tapOffsetsMs: taps, latencyMs: null, inputMode: "switch" }, body: { inputMode: "switch" }, inputMode: "switch" },
    // `latencyMs` missing, the mode only inside the value: the value's copy is not read; the body's default is echoed.
    { value: { tapOffsetsMs: taps, inputMode: "aac" }, body: {}, inputMode: "tap" },
    // What both clients do today: the mode on the answer body only.
    { value: { tapOffsetsMs: taps, latencyMs: null }, body: { inputMode: "aac" }, inputMode: "aac" },
  ];
  let firstKey = "";
  let firstBody: any = null;
  for (const [i, c] of cases.entries()) {
    const step = steps[i]!;
    const clientEventId = `cra-${randomUUID()}`;
    const ans = await answer(fam, sessionId, step, { ...domain(step, c.value), ...c.body, clientEventId });
    assert.equal(ans.status, 200, ans.raw);
    assert.equal(ans.body.result, "recorded", ans.raw);
    assert.equal(ans.body.advance, true);
    assert.equal(ans.body.masteryDelta, 0);
    assert.equal(ans.body.starsDelta, 0);
    assert.equal(ans.body.validity, "unscored");
    assert.equal(ans.body.reasonCode, "calibration_missing");
    assert.equal(ans.body.countsTowardMastery, false);
    assert.deepEqual(ans.body.bankedResponse, receipt(c.inputMode), `case ${i}`);
    assert.equal(ans.body.workReceipt.status, "unassessed", `case ${i}`);
    assert.equal(ans.body.workReceipt.reasonCode, "calibration_missing");
    assert.equal(ans.body.workReceipt.inputMode, c.inputMode);
    assert.equal(ans.body.workReceipt.countsTowardMastery, false);
    const rows = await responseRows(sessionId, step.id);
    assert.deepEqual(rows.map((r: any) => r.result), ["inconclusive"], "never incorrect");
    assert.deepEqual(rows[0].response, { schema: "CAD-BEAT@v1", value: c.value }, "the body is kept exactly as sent");
    if (i === 0) {
      firstKey = clientEventId;
      firstBody = ans.body;
    }
  }
  // The canonical contract is closed: a mode inside a canonical value is an unknown field (a repair request, never scored).
  const canonical = await answer(fam, sessionId, steps[3]!, domain(steps[3]!, { responseVersion: V, kind: "rhythm_taps", timingReference: "cue", tapOffsetsMs: taps, calibration: null, inputMode: "switch" }));
  assert.equal(canonical.status, 200, canonical.raw);
  assert.equal(canonical.body.advance, false);
  assert.equal(canonical.body.reasonCode, "unknown_field");
  assert.equal(canonical.body.bankedResponse.disposition, "repair");

  // Replay is verbatim; no item statistic, star or mastery moved.
  const replay = await answer(fam, sessionId, steps[0]!, { ...domain(steps[0]!, cases[0]!.value), inputMode: "switch", clientEventId: firstKey });
  assert.equal(replay.body.replayed, true);
  assert.deepEqual(replay.body.bankedResponse, firstBody.bankedResponse);
  assert.deepEqual(replay.body.workReceipt, firstBody.workReceipt);
  assert.equal(await itemStats(item.id), null);
  const end = await state(sessionId);
  assert.equal(end.stars, before.stars);
  assert.equal(end.masteryEst, before.masteryEst);
});

/* --------------------------- R4: domain-task drafts ----------------------- */

test("R4 every banked schema: the front end's draft body saves and restores for ATL-MAP, SAGE-COMP, SAGE-WRI, PIXEL-CODE and CHR-SEQ under the same revision rules, and never scores", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "4", label: "cra-r4" });
  const stranger = await seedFamily(h, { grade: "4", label: "cra-r4x" });
  const map = await starterItem("seed.atl-map.route-001");
  const reading = await starterItem("seed.sage-comp.choice-001");
  const writing = await starterItem("seed.sage-wri.review-001");
  const code = await bankItem({ schema: "PIXEL-CODE@v1", construct: "sequencing-code", payload: { goal: "Print the numbers 1 to 3." }, answerKey: { language: "python", cases: [{ id: "c1", stdin: "", expectedStdout: "1\n2\n3\n" }] } });
  const sequence = await starterItem("seed.chr-seq.timeline-001");
  const cases: Array<{ item: Item; first: Record<string, unknown>; second: Record<string, unknown> }> = [
    { item: map, first: { route: ["park"] }, second: { route: ["park", "home"] } },
    { item: reading, first: { answers: { "0": "On a leaf" } }, second: { answers: { "0": "In the sky" } } },
    { item: writing, first: { text: "My dog" }, second: { text: "My dog runs fast." } },
    { item: code, first: { program: "print(1)" }, second: { program: "print(1)\nprint(2)" } },
    { item: sequence, first: { order: ["seed.event.watering"] }, second: { order: ["seed.event.watering", "seed.event.harvest"] } },
  ];
  const steps = cases.map((c) => bankedStep(c.item));
  const sessionId = await sessionWith(fam, steps);
  const before = await state(sessionId);

  for (const [i, c] of cases.entries()) {
    const step = steps[i]!;
    const schema = c.item.schema;
    // Save, as the learner.
    const saved = await putDraft(fam.learnerToken, sessionId, step, 0, c.first);
    assert.equal(saved.status, 200, `${schema}: ${saved.raw}`);
    assert.equal(saved.body.saved, true, schema);
    assert.equal(saved.body.replayed, false, schema);
    assert.equal(saved.body.revision, 1, schema);
    assert.equal(typeof saved.body.savedAt, "string", schema);
    assert.equal(saved.body.receipt.status, "draft", schema);
    assert.equal(saved.body.receipt.countsTowardMastery, false, schema);
    assert.equal(saved.body.receipt.binding.itemKey, c.item.itemKey, schema);
    // An identical retry is a replay; a stale writer is refused with the stored draft.
    const retry = await putDraft(fam.learnerToken, sessionId, step, 0, c.first);
    assert.equal(retry.status, 200, schema);
    assert.equal(retry.body.replayed, true, schema);
    assert.equal(retry.body.revision, 1, schema);
    assert.equal(retry.body.savedAt, saved.body.savedAt, schema);
    const stale = await putDraft(fam.learnerToken, sessionId, step, 0, c.second);
    assert.equal(stale.status, 409, schema);
    assert.equal(stale.body.error, "draft_conflict", schema);
    assert.deepEqual(stale.body.current.draft, c.first, schema);
    assert.equal(stale.body.receipt.status, "conflict", schema);
    // The next revision.
    const next = await putDraft(fam.learnerToken, sessionId, step, 1, c.second);
    assert.equal(next.status, 200, `${schema}: ${next.raw}`);
    assert.equal(next.body.revision, 2, schema);
    // Binding and cursor rules are the task-support ones.
    assert.equal((await putDraft(fam.learnerToken, sessionId, step, 2, c.second, { binding: { ...bindingOf(step), itemVersion: 99 } })).body.error, "stale_task_binding", schema);
    assert.equal((await putDraft(fam.learnerToken, sessionId, step, 2, c.second, { binding: bindingOf(step, 7) })).body.error, "stale_task_binding", schema);
    assert.equal((await putDraft(fam.learnerToken, sessionId, step, 2, c.second, { binding: { planVersion: 0 } })).body.error, "stale_task_binding", schema);
    assert.equal((await putDraft(fam.learnerToken, sessionId, step, 2, c.second, { stepId: "not-current" })).body.error, "stale_cursor", schema);
    // Another family can neither write nor read it.
    const foreign = await putDraft(stranger.learnerToken, sessionId, step, 2, { route: ["x"] });
    assert.ok([403, 404].includes(foreign.status), `${schema}: ${foreign.status}`);
    // The size rule.
    const big = await putDraft(fam.learnerToken, sessionId, step, 2, { text: "x".repeat(17 * 1024) });
    assert.equal(big.status, 413, schema);
    assert.equal(big.body.error, "draft_too_large", schema);

    // Restore: the session read (learner and their adult) and the prepare-time resume, in the existing field.
    const read = await call(h, fam.learnerToken, "GET", base(sessionId));
    const asParent = await call(h, fam.parentToken, "GET", base(sessionId));
    const viaPrepare = await call(h, fam.parentToken, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova", resumeSessionId: sessionId });
    assert.equal(viaPrepare.status, 200, viaPrepare.raw.slice(0, 300));
    assert.equal(viaPrepare.body.sessionId, sessionId, schema);
    for (const body of [read.body, asParent.body, viaPrepare.body]) {
      const record = body.taskSupport.drafts[step.id];
      assert.equal(record.revision, 2, schema);
      assert.equal(record.stage, null, schema);
      assert.deepEqual(record.draft, c.second, schema);
      assert.equal(record.savedAt, next.body.savedAt, schema);
      assert.equal(record.itemKey, c.item.itemKey, schema);
      assert.equal(record.itemVersion, 1, schema);
      assert.equal(body.taskSupport.work[step.id].status, "draft", schema);
      assert.equal(body.taskSupport.work[step.id].revision, 2, schema);
      assert.equal(body.taskDrafts, undefined, "no second, parallel resume field");
    }
    assert.equal((await call(h, stranger.parentToken, "GET", base(sessionId))).status, 404, schema);

    // A draft never scores: no attempt, verdict, response row, item statistic, star or mastery.
    const held = await state(sessionId);
    assert.equal(held.stepIndex, before.stepIndex + i, schema);
    assert.equal(held.attempts, 0, schema);
    assert.equal((await shellEvents(h, sessionId)).filter((e) => e.stepId === step.id).length, 0, `${schema}: no event row`);
    assert.equal((await responseRows(sessionId, step.id)).length, 0, schema);
    assert.equal(await itemStats(c.item.id), null, schema);

    // The step is then passed; its verdict names the saved revision and the record links to the attempt.
    const passed = await answer(fam, sessionId, step, domain(step, alternate("learner_choice")));
    assert.equal(passed.status, 200, `${schema}: ${passed.raw}`);
    assert.equal(passed.body.advance, true, schema);
    assert.equal(passed.body.workReceipt.revision, 2, schema);
    assert.equal(passed.body.workReceipt.status, "skipped", schema);
    const record = (await state(sessionId)).taskSupport.drafts[step.id];
    assert.deepEqual(record.draft, c.second, `${schema}: the draft is kept as saved`);
    assert.equal(record.submission.attemptKey, passed.body.workReceipt.attemptKey, schema);
  }

  const end = await state(sessionId);
  assert.equal(end.stars, before.stars);
  assert.equal(end.masteryEst, before.masteryEst);
  // No key reached a draft or a resume payload: none of these learners typed the keyed reading answer.
  const resume = await call(h, fam.parentToken, "GET", base(sessionId));
  const wire = JSON.stringify(resume.body.taskSupport);
  assert.equal(wire.includes("Under the soil"), false);
  assert.equal(wire.includes("answerKey"), false);
  assert.equal(wire.includes("expectedStdout"), false);
});

test("R4 map starter: a draft that is the served starter itinerary is not stored as learner work, and resume never hands it back", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "4", label: "cra-r4map" });
  const map = await starterItem("seed.atl-map.route-001");
  const step = bankedStep(map);
  const sessionId = await sessionWith(fam, [step, bankedStep(map)]);
  // The audit's finding, pinned: the starter's served order IS its keyed route.
  const seed = SEED_ITEMS.find((s) => s.itemKey === "seed.atl-map.route-001")!;
  const servedOrder = (seed.payload as { routeNodes: Array<{ id: string }> }).routeNodes.map((n) => n.id);
  assert.deepEqual(servedOrder, (seed.answerKey as { route: string[] }).route);
  const before = await state(sessionId);
  const drafts = async () => (await call(h, fam.learnerToken, "GET", base(sessionId))).body.taskSupport.drafts;

  // An untouched starter, saved as a draft: refused, nothing stored.
  const servedNodes = (seed.payload as { routeNodes: Array<{ id: string; label: string }> }).routeNodes;
  for (const draft of [{ route: servedOrder }, { itinerary: servedOrder }, { nodeIds: servedOrder }, { value: { route: servedOrder } }, { itinerary: servedNodes }]) {
    const starter = await putDraft(fam.learnerToken, sessionId, step, 0, draft);
    assert.equal(starter.status, 409, starter.raw);
    assert.equal(starter.body.error, "draft_is_served_starter");
    assert.equal(starter.body.retryable, false);
  }
  assert.equal((await drafts())[step.id], undefined);

  // The learner's own itinerary: an empty one, a partial one, their own order.
  assert.equal((await putDraft(fam.learnerToken, sessionId, step, 0, { route: [] })).body.revision, 1);
  assert.equal((await putDraft(fam.learnerToken, sessionId, step, 1, { route: ["home", "park"] })).body.revision, 2);
  // The starter again, over real work: refused, and the learner's work is untouched.
  const over = await putDraft(fam.learnerToken, sessionId, step, 2, { route: servedOrder });
  assert.equal(over.status, 409);
  assert.equal(over.body.error, "draft_is_served_starter");
  assert.deepEqual((await drafts())[step.id].draft, { route: ["home", "park"] });
  assert.equal((await drafts())[step.id].revision, 2);
  assert.equal((await putDraft(fam.learnerToken, sessionId, step, 2, { route: [...servedOrder].reverse() })).body.revision, 3);

  // The same full route, saved WITH the learner's own placements, is the learner assembling it.
  const placements = {
    contractVersion: "learner-work/v1",
    parts: [{ kind: "placement", id: "p1", surfaceId: "route", operations: servedOrder.map((id, i) => ({ kind: "place", objectId: id, targetId: `slot-${i}` })) }],
  };
  const assembled = await putDraft(fam.learnerToken, sessionId, step, 3, { route: servedOrder }, { work: placements });
  assert.equal(assembled.status, 200, assembled.raw);
  assert.equal(assembled.body.revision, 4);
  const restored = (await drafts())[step.id];
  assert.deepEqual(restored.draft, { route: servedOrder });
  assert.equal(restored.work.parts[0].kind, "placement");

  // Even the keyed route, saved as a draft, scores nothing.
  const held = await state(sessionId);
  assert.equal(held.stepIndex, before.stepIndex);
  assert.equal(held.stars, before.stars);
  assert.equal(held.masteryEst, before.masteryEst);
  assert.equal((await responseRows(sessionId, step.id)).length, 0);
  assert.equal(await itemStats(map.id), null);
});

test("R4 refusals: a whole-learner step holds no draft, and a step with no banked item still takes a draft only as work", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "4", label: "cra-r4no" });
  const routinePayload = { mode: "sequence", steps: [{ id: "wash", label: "Wash hands" }, { id: "eat", label: "Eat breakfast" }], mustPrecede: [["wash", "eat"]] };
  const routine = await bankItem({ schema: "COMP-ROUT@v1", construct: "daily living", payload: routinePayload, answerKey: { payload: routinePayload } });
  const wholeLearner = bankedStep(routine);
  const plain = mcqStep();
  const sessionId = await sessionWith(fam, [wholeLearner, plain]);

  // Free text on a whole-learner step is screened by the safety route at submission; it is never stored beside it.
  const refused = await putDraft(fam.learnerToken, sessionId, wholeLearner, 0, { order: ["eat"] });
  assert.equal(refused.status, 409, refused.raw);
  assert.equal(refused.body.error, "work_not_available_for_step");
  assert.equal((await state(sessionId)).taskSupport?.drafts?.[wholeLearner.id], undefined);

  await patchShell(sessionId, (shell) => {
    shell.state.stepIndex += 1;
  });
  const noItem = await call(h, fam.learnerToken, "PUT", `${base(sessionId)}/task-draft`, { stepId: plain.id, binding: { planVersion: 0 }, baseRevision: 0, stage: null, draft: { choiceIndex: 1 } });
  assert.equal(noItem.status, 409, noItem.raw);
  assert.equal(noItem.body.error, "not_a_task_support_step");
});

test("R4 work stays general: a learner-work/v1 envelope is saved on any step where work is allowed, with or without a banked item", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "4", label: "cra-r4work" });
  const map = await starterItem("seed.atl-map.route-001");
  const plain = mcqStep();
  // A domain task with NO banked item (the shape a generated task has): it is not one of the banked schemas' rows.
  const generated = stepSchema.parse({
    id: `cra-generated-${uid()}`,
    stage: "practice",
    kind: "guided",
    prompt: "Sort the events of your morning.",
    hints: [],
    domainTask: { schema: "CHR-SEQ@v1", construct: "sequencing-events", scored: false, payload: { events: ["wake", "eat", "leave"] } },
  });
  const banked = bankedStep(map);
  const sessionId = await sessionWith(fam, [plain, generated, banked]);
  const envelope = (text: string) => ({ contractVersion: "learner-work/v1", responseMode: "type", parts: [{ kind: "typed_step", id: "s1", text }] });
  const save = (step: Step, binding: Record<string, unknown>, body: Record<string, unknown>) =>
    call(h, fam.learnerToken, "PUT", `${base(sessionId)}/task-draft`, { stepId: step.id, binding, baseRevision: 0, stage: null, ...body });

  for (const [step, binding] of [[plain, { planVersion: 0 }], [generated, { planVersion: 0 }], [banked, bindingOf(banked)]] as const) {
    const saved = await save(step, binding, { work: envelope("my working") });
    assert.equal(saved.status, 200, `${step.id}: ${saved.raw}`);
    assert.equal(saved.body.saved, true);
    assert.equal(saved.body.revision, 1);
    assert.equal(saved.body.receipt.status, "draft");
    assert.equal(saved.body.receipt.inputMode, "type");
    const restored = (await call(h, fam.learnerToken, "GET", base(sessionId))).body.taskSupport;
    assert.equal(restored.drafts[step.id].work.parts[0].text, "my working");
    assert.deepEqual(restored.drafts[step.id].draft, {});
    assert.equal(restored.work[step.id].status, "draft");
    await patchShell(sessionId, (shell) => {
      shell.state.stepIndex += 1;
    });
  }
});

/* ------------------------------ R5: work receipt -------------------------- */

test("R5 every answer: a receipt with status, assistance and inputMode rides every verdict; `independent` never sits beside recorded help", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "3", label: "cra-r5" });
  const clean = mcqStep();
  const hinted = mcqStep();
  const revised = mcqStep();
  const exposed = mcqStep();
  const partner = mcqStep();
  const cued = mcqStep();
  const reflect = { id: `cra-reflect-${uid()}`, stage: "reflect", kind: "reflect", prompt: "What did you notice?", hints: [] } as unknown as Step;
  const move = { id: `cra-move-${uid()}`, stage: "practice", kind: "move", prompt: "March on the spot. Tap after each step.", hints: [], masteryDelta: 10 } as unknown as Step;
  const sessionId = await sessionWith(fam, [clean, hinted, revised, exposed, partner, cued, reflect, move]);
  const choice = (index: number) => ({ response: { choiceIndex: index } });
  const shape = (body: any) => ({
    status: body.workReceipt.status,
    counts: body.workReceipt.countsTowardMastery,
    reason: body.workReceipt.reasonCode,
    assistance: body.workReceipt.assistance,
    inputMode: body.workReceipt.inputMode,
  });

  // No saved or submitted work at all: the verdict still carries a receipt.
  const key = `cra-${randomUUID()}`;
  const a = await answer(fam, sessionId, clean, { ...choice(0), clientEventId: key });
  assert.equal(a.status, 200, a.raw);
  assert.equal(a.body.result, "correct");
  assert.deepEqual(shape(a.body), { status: "independent", counts: true, reason: null, assistance: "none", inputMode: "tap" });
  assert.equal(a.body.workReceipt.contractVersion, "learner-work/v1");
  assert.equal(a.body.workReceipt.attemptKey, key);
  assert.equal(a.body.workReceipt.revision, 0, "no saved work");
  assert.equal(a.body.workReceipt.workDigest, null);
  assert.deepEqual(a.body.workReceipt.binding, { itemKey: null, itemVersion: null, planVersion: 0 });
  const aReplay = await answer(fam, sessionId, clean, { ...choice(0), clientEventId: key });
  assert.equal(aReplay.body.replayed, true);
  assert.deepEqual(aReplay.body.workReceipt, a.body.workReceipt, "a replay carries the committed receipt verbatim");

  // A hint: supported, a cue.
  const b = await answer(fam, sessionId, hinted, { ...choice(0), hintsUsed: 1 });
  assert.equal(b.body.result, "correct", b.raw);
  assert.deepEqual(shape(b.body), { status: "supported", counts: b.body.workReceipt.countsTowardMastery, reason: "hint_used", assistance: "cue", inputMode: "tap" });

  // A miss, feedback, then the right answer.
  const miss = await answer(fam, sessionId, revised, choice(1));
  assert.equal(miss.body.result, "incorrect", miss.raw);
  assert.equal(miss.body.advance, false);
  assert.equal(miss.body.workReceipt.status, "submitted");
  assert.equal(miss.body.workReceipt.countsTowardMastery, false);
  assert.equal(miss.body.workReceipt.assistance, "none", "nothing was shown before the first try");
  const fixed = await answer(fam, sessionId, revised, choice(0));
  assert.equal(fixed.body.result, "correct", fixed.raw);
  assert.equal(fixed.body.workReceipt.status, "supported");
  assert.equal(fixed.body.workReceipt.assistance, "cue");

  // The exposure ledger says this item's answer was modelled (a worked example / try-with-me).
  await patchShell(sessionId, (shell) => {
    shell.state.adaptive = { planVersion: 0, items: {}, reteachesInSession: 0, lastAction: null, ...(shell.state.adaptive ?? {}), exposedItemIds: [exposed.id] };
  });
  const c = await answer(fam, sessionId, exposed, choice(0));
  assert.equal(c.body.result, "correct", c.raw);
  assert.equal(c.body.workReceipt.status, "supported");
  assert.equal(c.body.workReceipt.assistance, "worked_example");

  // Partner-entered input is an access route: it is named, and it does not lower the status by itself.
  const d = await answer(fam, sessionId, partner, { ...choice(0), inputMode: "partner" });
  assert.equal(d.body.result, "correct", d.raw);
  assert.deepEqual(shape(d.body), { status: "independent", counts: true, reason: null, assistance: "partner", inputMode: "partner" });

  // A served strategy prompt on record for this step, with no hint rung left on the state:
  // the ledger alone is enough for it never to be independent.
  await patchShell(sessionId, (shell) => {
    shell.state.taskSupport = {
      drafts: {},
      ...(shell.state.taskSupport ?? {}),
      assistance: { ...(shell.state.taskSupport?.assistance ?? {}), [cued.id]: [{ requestId: `req-${uid()}`, supportId: "s1", category: null, kind: "strategy_prompt", affects: "all", planVersion: 0, at: new Date().toISOString(), source: "task_support" }] },
    };
    shell.state.hintLevel = 0;
  });
  const e = await answer(fam, sessionId, cued, choice(0));
  assert.equal(e.body.result, "correct", e.raw);
  assert.equal(e.body.workReceipt.status, "supported");
  assert.equal(e.body.workReceipt.reasonCode, "assistance_recorded");
  assert.equal(e.body.workReceipt.assistance, "cue");

  // An ungraded step and a C7 movement counter: accepted, never assessed.
  const f = await answer(fam, sessionId, reflect, { response: { text: "It got easier." }, inputMode: "type" });
  assert.equal(f.status, 200, f.raw);
  assert.deepEqual(shape(f.body), { status: "unassessed", counts: false, reason: "ungraded_step", assistance: "none", inputMode: "type" });
  const g = await answer(fam, sessionId, move, { response: { count: 4 }, inputMode: "switch" });
  assert.equal(g.status, 200, g.raw);
  assert.equal(g.body.reasonCode, "movement_self_report");
  assert.deepEqual(shape(g.body), { status: "unassessed", counts: false, reason: "movement_self_report", assistance: "none", inputMode: "switch" });

  // Every verdict row of the session holds the receipt it answered with.
  const verdicts = (await shellEvents(h, sessionId)).filter((ev) => String(ev.clientEventId ?? "").endsWith(":verdict") && [clean, hinted, revised, exposed, partner, cued, reflect, move].some((s) => s.id === ev.stepId));
  assert.equal(verdicts.length, 9);
  for (const row of verdicts) {
    assert.equal(row.payload.verdict.workReceipt.contractVersion, "learner-work/v1");
    const receipt = row.payload.verdict.workReceipt;
    if (receipt.status === "independent") assert.ok(receipt.assistance === "none" || receipt.assistance === "partner", JSON.stringify(receipt));
  }
});

test("R5 held attempts: a banked repair request, a whole-learner not_yet and an access barrier each carry a receipt, and replay it verbatim", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "4", label: "cra-r5held" });
  const reading = await starterItem("seed.sage-comp.choice-001");
  const routinePayload = { mode: "sequence", steps: [{ id: "wash", label: "Wash hands" }, { id: "eat", label: "Eat breakfast" }, { id: "pack", label: "Pack the bag" }], mustPrecede: [["wash", "eat"], ["eat", "pack"]] };
  const routine = await bankItem({ schema: "COMP-ROUT@v1", construct: "daily living", payload: routinePayload, answerKey: { payload: routinePayload } });
  const readingStep = bankedStep(reading);
  const routineStep = bankedStep(routine);
  const barred = mcqStep();
  const sessionId = await sessionWith(fam, [readingStep, routineStep, barred]);
  const before = await state(sessionId);

  // C6 repair: nothing was read as an answer. A draft saved first shows the receipt names the saved revision.
  assert.equal((await putDraft(fam.learnerToken, sessionId, readingStep, 0, { answers: {} })).body.revision, 1);
  const repairKey = `cra-${randomUUID()}`;
  const repair = await answer(fam, sessionId, readingStep, { ...domain(readingStep, { answers: {} }), clientEventId: repairKey, inputMode: "switch" });
  assert.equal(repair.status, 200, repair.raw);
  assert.equal(repair.body.advance, false);
  assert.equal(repair.body.bankedResponse.disposition, "repair");
  assert.equal(repair.body.workReceipt.status, "unassessed");
  assert.equal(repair.body.workReceipt.reasonCode, "unanswered_questions");
  assert.equal(repair.body.workReceipt.countsTowardMastery, false);
  assert.equal(repair.body.workReceipt.attemptKey, repairKey);
  assert.equal(repair.body.workReceipt.revision, 1);
  assert.equal(repair.body.workReceipt.inputMode, "switch");
  assert.equal(repair.body.workReceipt.assistance, undefined, "this path does not consult every record, so it does not claim `none`");
  const repairReplay = await answer(fam, sessionId, readingStep, { ...domain(readingStep, { answers: {} }), clientEventId: repairKey, inputMode: "switch" });
  assert.equal(repairReplay.body.replayed, true);
  assert.deepEqual(repairReplay.body.workReceipt, repair.body.workReceipt);
  const held = await state(sessionId);
  assert.equal(held.stepIndex, before.stepIndex);
  assert.equal(held.attempts, before.attempts);
  assert.deepEqual(held.taskSupport.drafts[readingStep.id].draft, { answers: {} }, "the draft's content is untouched");
  // The repaired answer then scores as a first try does.
  const fixed = await answer(fam, sessionId, readingStep, domain(readingStep, { answers: { "0": "Under the soil" } }));
  assert.equal(fixed.body.result, "correct", fixed.raw);
  assert.equal(fixed.body.workReceipt.status, "independent");

  // Whole-learner not_yet (C5 reported no receipt here).
  const notYetKey = `cra-${randomUUID()}`;
  const notYet = await answer(fam, sessionId, routineStep, { ...domain(routineStep, { order: ["pack", "eat", "wash"] }), clientEventId: notYetKey });
  assert.equal(notYet.status, 200, notYet.raw);
  assert.equal(notYet.body.reasonCode, "not_yet");
  assert.equal(notYet.body.advance, false);
  assert.equal(notYet.body.workReceipt.status, "unassessed");
  assert.equal(notYet.body.workReceipt.reasonCode, "not_yet");
  assert.equal(notYet.body.workReceipt.countsTowardMastery, false);
  assert.equal(notYet.body.workReceipt.attemptKey, notYetKey);
  assert.equal(notYet.body.workReceipt.inputMode, "tap");
  const notYetReplay = await answer(fam, sessionId, routineStep, { ...domain(routineStep, { order: ["pack", "eat", "wash"] }), clientEventId: notYetKey });
  assert.equal(notYetReplay.body.replayed, true);
  assert.equal(notYetReplay.body.advance, false);
  assert.deepEqual(notYetReplay.body.workReceipt, notYet.body.workReceipt);
  const accepted = await answer(fam, sessionId, routineStep, domain(routineStep, { order: ["wash", "eat", "pack"] }));
  assert.equal(accepted.body.advance, true, accepted.raw);
  assert.ok(accepted.body.workReceipt, "the accepted whole-learner answer has a receipt too");

  // An adult-reviewed whole-learner item: the response is an adult's observation record, not a scored answer.
  // (Appended as the current step so the barrier case below stays last.)
  const observed = await bankItem({ schema: "COMP-ROUT@v1", construct: "daily living", payload: routinePayload, answerKey: null, scoringMode: "adult_review", rubric: { version: "test-rubric@v1", dimensions: ["sequence"] } });
  const observedStep = bankedStep(observed);
  await patchShell(sessionId, (shell) => {
    shell.lesson.steps.splice(shell.state.stepIndex, 0, observedStep);
  });
  const observation = await answer(fam, sessionId, observedStep, domain(observedStep, { order: ["wash", "eat", "pack"] }));
  assert.equal(observation.status, 200, observation.raw);
  assert.equal(observation.body.reasonCode, "adult_review_pending", observation.raw);
  assert.equal(observation.body.evidenceClassification, "adult_observation");
  assert.equal(observation.body.workReceipt.status, "submitted");
  assert.equal(observation.body.workReceipt.countsTowardMastery, false);
  assert.equal(observation.body.workReceipt.assistance, "observation");

  // Access barrier with no submitted work.
  await patchShell(sessionId, (shell) => {
    shell.supportLedger = { ...(shell.supportLedger ?? {}), activeBarriers: ["read_aloud"] };
  });
  const barrier = await answer(fam, sessionId, barred, { response: { choiceIndex: 0 } });
  assert.equal(barrier.status, 200, barrier.raw);
  assert.equal(barrier.body.validity, "access_barrier");
  assert.equal(barrier.body.workReceipt.status, "unassessed");
  assert.equal(barrier.body.workReceipt.reasonCode, "required_support_unavailable");
  assert.equal(barrier.body.workReceipt.countsTowardMastery, false);
});

test("R5 drafts: a draft receipt names help the state already holds and the mode the work is being given in, and claims nothing it has not checked", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "4", label: "cra-r5draft" });
  const reading = await starterItem("seed.sage-comp.choice-001");
  const step = bankedStep(reading);
  const sessionId = await sessionWith(fam, [step]);

  const plain = await putDraft(fam.learnerToken, sessionId, step, 0, { answers: { "0": "On a leaf" } });
  assert.equal(plain.status, 200, plain.raw);
  assert.equal(plain.body.receipt.status, "draft");
  assert.equal(plain.body.receipt.assistance, undefined);
  assert.equal(plain.body.receipt.inputMode, undefined);

  // A hint rung on the state, and an envelope saved in partner mode.
  await patchShell(sessionId, (shell) => {
    shell.state.hintLevel = 1;
  });
  const work = { contractVersion: "learner-work/v1", responseMode: "partner", parts: [{ kind: "selection", id: "s1", surfaceId: "q0", ids: ["leaf"] }] };
  const helped = await putDraft(fam.learnerToken, sessionId, step, 1, { answers: { "0": "On a leaf" } }, { work });
  assert.equal(helped.status, 200, helped.raw);
  assert.equal(helped.body.receipt.status, "draft");
  assert.equal(helped.body.receipt.assistance, "cue");
  assert.equal(helped.body.receipt.inputMode, "partner");
  const resumed = await call(h, fam.learnerToken, "GET", base(sessionId));
  assert.equal(resumed.body.taskSupport.work[step.id].assistance, "cue");
  assert.equal(resumed.body.taskSupport.work[step.id].inputMode, "partner");
  // A refused writer's conflict receipt says the same.
  const conflict = await putDraft(fam.learnerToken, sessionId, step, 0, { answers: { "0": "In the sky" } });
  assert.equal(conflict.status, 409);
  assert.equal(conflict.body.receipt.status, "conflict");
  assert.equal(conflict.body.receipt.assistance, "cue");
});

test("R5 old verdicts: a verdict stored before the receipt existed replays without one", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "3", label: "cra-r5old" });
  const step = mcqStep();
  const sessionId = await sessionWith(fam, [step, mcqStep()]);
  const key = `cra-${randomUUID()}`;
  const original = await answer(fam, sessionId, step, { response: { choiceIndex: 0 }, clientEventId: key });
  assert.equal(original.body.workReceipt.status, "independent");
  // Give the stored verdict the shape it had before the field existed.
  const verdictEvent = (await shellEvents(h, sessionId)).find((e) => e.clientEventId === `${key}:verdict`);
  assert.ok(verdictEvent);
  const { workReceipt: _added, ...historical } = verdictEvent.payload.verdict;
  await h.db.update(h.dbm.lessonShellEvents).set({ payload: { ...verdictEvent.payload, verdict: historical } }).where(h.orm.eq(h.dbm.lessonShellEvents.id, verdictEvent.id));

  const replay = await answer(fam, sessionId, step, { response: { choiceIndex: 0 }, clientEventId: key });
  assert.equal(replay.status, 200, replay.raw);
  assert.equal(replay.body.replayed, true);
  assert.equal(replay.body.result, "correct");
  assert.equal(replay.body.workReceipt, undefined, "no receipt is invented for an old verdict");
  assert.equal(replay.body.receipt.receiptId, original.body.receipt.receiptId);
});

/* --------------------- R12: unscored skip / defer --------------------------- */

test("R12 every banked schema: the unscored alternative advances any banked domain step with a skipped receipt, no attempt, no item statistic and no mastery; replay is idempotent", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "4", label: "cra-r12" });
  const map = await starterItem("seed.atl-map.route-001");
  const sequence = await starterItem("seed.chr-seq.timeline-001");
  const writing = await starterItem("seed.sage-wri.review-001");
  const ratio = await starterItem("seed.nova-ratio.cells-001");
  const code = await bankItem({ schema: "PIXEL-CODE@v1", construct: "sequencing-code", payload: { goal: "Print the numbers 1 to 3." }, answerKey: { language: "python", cases: [{ id: "c1", stdin: "", expectedStdout: "1\n2\n3\n" }] } });
  const unapproved = await starterItem("seed.atl-map.route-001", { status: "in_review", approvedAt: null });
  const wordProblem = await bankItem({ schema: "NOVA-WP@v1", construct: "word-problem", payload: {}, answerKey: null, scoringMode: "unscored", status: "draft", approvedAt: null });
  const missing = { itemKey: `test.cra.${RUN}.never-inserted`, version: 1, schema: "CHR-SEQ@v1", construct: "sequencing-events", payload: { events: ["a", "b"] } };
  const cases: Array<{ item: Pick<Item, "itemKey" | "version" | "schema" | "construct" | "payload"> & { id?: string }; reason: string }> = [
    { item: map, reason: "access_need" },
    { item: sequence, reason: "learner_choice" },
    { item: writing, reason: "access_need" },
    { item: ratio, reason: "learner_choice" },
    { item: code, reason: "access_need" },
    { item: unapproved, reason: "learner_choice" },
    { item: wordProblem, reason: "access_need" },
    { item: missing, reason: "stimulus_unavailable" },
  ];
  const steps = cases.map((c, i) => bankedStep(c.item, i === 1 ? { isCheck: true } : {}));
  const sessionId = await sessionWith(fam, steps);
  const before = await state(sessionId);

  let firstKey = "";
  let firstBody: any = null;
  for (const [i, c] of cases.entries()) {
    const step = steps[i]!;
    const schema = c.item.schema;
    const clientEventId = `cra-${randomUUID()}`;
    const ans = await answer(fam, sessionId, step, { ...domain(step, alternate(c.reason)), clientEventId, inputMode: "switch" });
    assert.equal(ans.status, 200, `${schema}: ${ans.raw}`);
    assert.equal(ans.body.result, "recorded", `${schema}: ${ans.raw}`);
    assert.equal(ans.body.advance, true, schema);
    assert.equal(ans.body.masteryDelta, 0, schema);
    assert.equal(ans.body.starsDelta, 0, schema);
    assert.equal(ans.body.validity, "unscored", schema);
    assert.equal(ans.body.reasonCode, c.reason, schema);
    assert.equal(ans.body.countsTowardMastery, false, schema);
    assert.equal(ans.body.revealHint, null, schema);
    assert.deepEqual(ans.body.bankedResponse, {
      schema,
      contract: V,
      kind: "unscored_alternate",
      status: "unscored_alternate",
      disposition: "unscored",
      reasonCode: c.reason,
      observedConstruct: "none",
      inputMode: "switch",
      adaptations: [],
    }, schema);
    assert.equal(ans.body.workReceipt.status, "skipped", schema);
    assert.equal(ans.body.workReceipt.reasonCode, c.reason, schema);
    assert.equal(ans.body.workReceipt.countsTowardMastery, false, schema);
    assert.equal(ans.body.workReceipt.attemptKey, clientEventId, schema);
    assert.equal(ans.body.workReceipt.inputMode, "switch", schema);

    // Recorded as a pass: one response row that is never a verdict, no item statistic, no adult review queued.
    const rows = await responseRows(sessionId, step.id);
    assert.deepEqual(rows.map((r: any) => r.result), ["inconclusive"], schema);
    const evidence = rows[0].evidence.bankedResponse ?? rows[0].evidence;
    assert.equal(evidence.status, "unscored_alternate", schema);
    assert.equal(evidence.reasonCode, c.reason, schema);
    assert.deepEqual(rows[0].response, { schema, value: alternate(c.reason) }, schema);
    assert.equal((await reviewRows(rows.map((r: any) => r.id))).length, 0, `${schema}: nothing was queued for an adult to grade`);
    if (c.item.id) assert.equal(await itemStats(c.item.id), null, `${schema}: no item statistic`);
    // The shell state: advanced, the outcome marked skipped with no attempt counted.
    const now = await state(sessionId);
    const outcome = now.outcomes.at(-1);
    assert.equal(outcome.stepId, step.id, schema);
    assert.equal(outcome.result, "recorded", schema);
    assert.deepEqual(outcome.skipped, { reason: c.reason }, schema);
    assert.equal(outcome.attempts, 0, `${schema}: no attempt counted`);
    assert.equal(outcome.masteryDelta, 0, schema);
    if (i === 0) {
      firstKey = clientEventId;
      firstBody = ans.body;
    }
  }

  // Replay under the same attempt key: the same verdict and receipt, no second row, nothing moved.
  const afterAll = await state(sessionId);
  const replay = await answer(fam, sessionId, steps[0]!, { ...domain(steps[0]!, alternate("access_need")), clientEventId: firstKey, inputMode: "switch" });
  assert.equal(replay.status, 200, replay.raw);
  assert.equal(replay.body.replayed, true);
  assert.equal(replay.body.result, "recorded");
  assert.deepEqual(replay.body.bankedResponse, firstBody.bankedResponse);
  assert.deepEqual(replay.body.workReceipt, firstBody.workReceipt);
  assert.equal(replay.body.receipt.receiptId, firstBody.receipt.receiptId);
  assert.equal((await responseRows(sessionId, steps[0]!.id)).length, 1);
  assert.equal((await state(sessionId)).outcomes.length, afterAll.outcomes.length);

  // No stars, no mastery.
  assert.equal(afterAll.stars, before.stars);
  assert.equal(afterAll.masteryEst, before.masteryEst);
  assert.equal(afterAll.completedAt !== null && afterAll.completedAt !== undefined, true, "the lesson can still be finished");

  // The adult summary shows the steps as skipped, never as attempted, completed or missed work.
  const done = await call(h, fam.parentToken, "POST", `${base(sessionId)}/complete`, {});
  assert.equal(done.status, 200, done.raw.slice(0, 300));
  const read = await call(h, fam.parentToken, "GET", `${base(sessionId)}/summary`);
  assert.equal(read.status, 200, read.raw.slice(0, 300));
  const summary = read.body.summary;
  assert.equal(summary.skipped, cases.length);
  assert.equal(summary.attempted, before.outcomes.length, "a skipped step is not an attempted one");
  assert.ok(summary.flagsUsed.includes(`Skipped ${cases.length} steps without answering (not scored)`), JSON.stringify(summary.flagsUsed));
  assert.equal(summary.flagsUsed.some((flag: string) => /show-what-you-know/.test(flag)), false, "a skipped check is not reported as a missed check");
  assert.equal(summary.stars, before.stars);
  assert.equal(summary.masteryTo, before.masteryEst);
  // No mastery evidence was written for any of them.
  const evidence = await h.db.select().from(h.dbm.adaptiveMasteryEvidence).where(h.orm.eq(h.dbm.adaptiveMasteryEvidence.lessonSessionId, sessionId));
  const skippedConstructs = new Set(cases.map((c) => c.item.construct));
  assert.deepEqual(evidence.filter((row: any) => skippedConstructs.has(row.skillId)), []);
});

test("R12 not a bypass: a pass is never read from an attempt that also carries a scored answer, a malformed pass does not advance, and a skipped work submission is the same pass", { skip: SKIP }, async () => {
  const fam = await seedFamily(h, { grade: "4", label: "cra-r12b" });
  const map = await starterItem("seed.atl-map.route-001");
  const steps = [bankedStep(map), bankedStep(map), bankedStep(map)];
  const [first, second, third] = steps as [Step, Step, Step];
  const sessionId = await sessionWith(fam, steps);
  const before = await state(sessionId);
  const keyedRoute = { route: ["home", "park", "school"] };
  const skippedWork = (step: Step) => ({ binding: bindingOf(step), baseRevision: 0, value: { contractVersion: "learner-work/v1", disposition: "skipped", parts: [] } });

  // A scored answer wearing a skipped work envelope is refused: nothing is recorded, scored or advanced.
  const both = await answer(fam, sessionId, first, { ...domain(first, keyedRoute), work: skippedWork(first) });
  assert.equal(both.status, 409, both.raw);
  assert.equal(both.body.error, "work_skip_not_available");
  assert.equal((await responseRows(sessionId, first.id)).length, 0);
  assert.equal((await state(sessionId)).stepIndex, before.stepIndex);

  // A pass with a reason the contract does not name (the request's "access") is unreadable: a repair request, not a pass.
  const malformed = await answer(fam, sessionId, first, domain(first, alternate("access")));
  assert.equal(malformed.status, 200, malformed.raw);
  assert.equal(malformed.body.advance, false);
  assert.equal(malformed.body.reasonCode, "unreadable_shape");
  assert.equal(malformed.body.bankedResponse.disposition, "repair");
  assert.equal(malformed.body.workReceipt.status, "unassessed", "a repair request is never reported as skipped");
  assert.equal((await state(sessionId)).stepIndex, before.stepIndex);

  // A skipped work submission with no response is the same pass (reason learner_choice).
  const viaWork = await answer(fam, sessionId, first, { work: skippedWork(first) });
  assert.equal(viaWork.status, 200, viaWork.raw);
  assert.equal(viaWork.body.result, "recorded");
  assert.equal(viaWork.body.advance, true);
  assert.equal(viaWork.body.reasonCode, "learner_choice");
  assert.equal(viaWork.body.bankedResponse.status, "unscored_alternate");
  assert.equal(viaWork.body.workReceipt.status, "skipped");
  assert.equal(viaWork.body.workReceipt.reasonCode, "learner_choice");
  assert.equal(await itemStats(map.id), null);

  // The pass is visible beside real work: a scored answer still scores, and the summary keeps them apart.
  const scored = await answer(fam, sessionId, second, domain(second, keyedRoute));
  assert.equal(scored.body.result, "correct", scored.raw);
  assert.equal(scored.body.workReceipt.status, "independent");
  const passed = await answer(fam, sessionId, third, domain(third, alternate("learner_choice")));
  assert.equal(passed.body.workReceipt.status, "skipped");
  assert.deepEqual(await itemStats(map.id), { attempts: 1, correct: 1 });
  const done = await call(h, fam.parentToken, "POST", `${base(sessionId)}/complete`, {});
  assert.equal(done.status, 200, done.raw.slice(0, 300));
  const summary = (await call(h, fam.parentToken, "GET", `${base(sessionId)}/summary`)).body.summary;
  assert.equal(summary.skipped, 2);
  assert.equal(summary.attempted, before.outcomes.length + 1);
  assert.deepEqual(summary.independent, { solo: 1, supported: 0 });
  assert.equal(summary.stars, before.stars + 1);
});
