/**
 * The signing command's rules, without a server.
 *
 * The command's whole job is to pass on what a person typed. These cases
 * hold it to that: no reviewer field, decision or date is ever supplied by
 * the code; the request binds to the packet's own digest; and the exported
 * record carries no identity and is never a review of record when it comes
 * from this machine. The command against the real routes is covered in
 * `services/learning-svc/tests/scored-lessons.integration.test.ts`.
 */
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  accessTokenFrom,
  answersDigest,
  answersOfRequestId,
  apiUrlProblem,
  buildReviewPayload,
  buildReviewRecord,
  classifyEnvironment,
  clientRequestIdFor,
  consoleRequest,
  consoleSignIn,
  consoleUrlProblem,
  describeState,
  localUrlReason,
  nonPublicAddressReason,
  normalizeToken,
  packetItems,
  registrationGap,
  requestIdFor,
  reviewedAtFor,
  tokenExpiresAt,
} from "../sign-scored-lesson-review.mjs";
import { SCORED_REVIEW_RECORD_KIND, scoredLessonReviewFor } from "../../curriculum/k12-7-delivery.mjs";

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const DIGEST = "c".repeat(64);
const GROUPS = [
  { id: "subject_teacher", label: "Certified mathematics teacher", anyOf: ["certified_teacher", "curriculum_specialist"], subjectKey: "math" },
  { id: "access_specialist", label: "Special-education teacher or speech-language pathologist", anyOf: ["sped_specialist", "speech_language_pathologist"] },
];
const lesson = (review, latestDecisions = []) => ({ kind: "scored_lesson_forms", key: "nova.equivalent-fractions", version: 1, digest: DIGEST, title: "Equal fractions", requiredGroups: GROUPS, review, latestDecisions });
const TYPED = { reviewerId: " Synthetic.Reviewer@test.local ", reviewerName: " Synthetic Reviewer ", qualification: "sped_specialist", qualificationDetail: " Synthetic test fixture; not a real reviewer ", decision: "approved", notes: "", standardsChecked: [], day: "2026-11-02", reviewedAt: "2026-11-02T12:00:00.000Z" };

describe("the packet is the source of the digest a reviewer signs", () => {
  test("both scored lessons are in the committed packet with their item number, version and fingerprint", () => {
    const items = packetItems(readFileSync(join(REPO_ROOT, "docs/learning-experience/content-review-packet.md"), "utf8"));
    for (const key of ["nova.equivalent-fractions", "sage.self-correct-with-context"]) assert.ok(items.has(key), key);
    for (const [key, item] of items) {
      assert.ok(Number.isInteger(item.number) && item.number > 0);
      // A later version of a lesson (C22, C23, C8, C24) is its own item, keyed by its template id `<key>.v<version>`.
      assert.equal(item.version, Number(/\.v(\d+)$/.exec(key)?.[1] ?? 1), key);
      assert.match(item.digest, /^[0-9a-f]{64}$/);
    }
  });

  test("an item of another kind is never offered for signing", () => {
    const md = ["## 4. Something else", "`rubric_criteria` · key `x` · version 2 · fingerprint `" + "a".repeat(64) + "`", "## 5. A lesson", "`scored_lesson_forms` · key `y` · version 3 · fingerprint `" + "b".repeat(64) + "`"].join("\n");
    assert.deepEqual([...packetItems(md).entries()], [["y", { number: 5, version: 3, digest: "b".repeat(64) }]]);
  });
});

describe("the request carries what was typed and nothing else", () => {
  test("every reviewer field comes from the typed values, bound to the lesson's version and digest", () => {
    const { clientRequestId, ...payload } = buildReviewPayload(lesson(), TYPED);
    assert.match(clientRequestId, /^review-nova\.equivalent-fractions-v1-synthetic\.reviewer-test\.local-approved-20261102-[0-9a-f]{12}-first$/);
    assert.deepEqual(payload, {
      contentKind: "scored_lesson_forms",
      contentKey: "nova.equivalent-fractions",
      contentVersion: 1,
      contentDigest: DIGEST,
      reviewer: { id: "Synthetic.Reviewer@test.local", name: "Synthetic Reviewer", qualification: "sped_specialist", qualificationDetail: "Synthetic test fixture; not a real reviewer" },
      decision: "approved",
      reviewedAt: "2026-11-02T12:00:00.000Z",
    });
  });

  test("notes and standards are sent only when typed", () => {
    const payload = buildReviewPayload(lesson(), { ...TYPED, decision: "changes_requested", notes: " The key on item 3 is wrong ", standardsChecked: ["3.NF.A.3a"] });
    assert.equal(payload.notes, "The key on item 3 is wrong");
    assert.deepEqual(payload.standardsChecked, ["3.NF.A.3a"]);
    assert.match(payload.clientRequestId, /-changes-20261102-[0-9a-f]{12}-first$/);
  });

  test("the request id is one the route accepts, differs by reviewer, decision, day and the decision it follows, and keeps its tail", () => {
    const base = { key: "sage.self-correct-with-context", version: 1, reviewerId: "A Reviewer <a.reviewer+x@district.test.local>", decision: "approved", day: "2026-11-02", answers: "0123456789ab", after: "first" };
    const id = clientRequestIdFor(base);
    assert.match(id, /^[A-Za-z0-9._:-]{1,128}$/);
    assert.notEqual(id, clientRequestIdFor({ ...base, decision: "changes_requested" }));
    assert.notEqual(id, clientRequestIdFor({ ...base, day: "2026-11-03" }));
    assert.notEqual(id, clientRequestIdFor({ ...base, reviewerId: "b.reviewer@district.test.local" }));
    assert.notEqual(id, clientRequestIdFor({ ...base, after: "89abcdef" }));
    const long = clientRequestIdFor({ ...base, key: "k".repeat(200), reviewerId: "x".repeat(300), after: "89abcdef" });
    assert.ok(long.length <= 128);
    assert.ok(long.endsWith("-approved-20261102-0123456789ab-89abcdef"), "a long key or id never truncates the tail away");
    assert.equal(answersOfRequestId(long), "0123456789ab");
    assert.equal(answersOfRequestId("review-x-v1-a-approved-20261102-0123456789ab"), "0123456789ab", "an id from before the follows part is still read");
    assert.equal(answersOfRequestId("scored-lesson-test-123"), null);
    assert.throws(() => clientRequestIdFor({ ...base, answers: undefined }));
    assert.throws(() => clientRequestIdFor({ ...base, after: undefined }));
  });

  test("the same answers after a different decision are a new request; a retry of the latest decision is the same request", () => {
    const changes = { ...TYPED, decision: "changes_requested", notes: "Item 3's key is wrong" };
    const latest = (typed, clientRequestId) => [{ reviewerId: typed.reviewerId.trim(), decision: typed.decision, reviewedAt: typed.reviewedAt, clientRequestId }];
    const other = { reviewerId: "someone.else@test.local", decision: "changes_requested", reviewedAt: TYPED.reviewedAt, clientRequestId: "review-other" };

    const approve1 = requestIdFor(lesson(), TYPED);
    assert.equal(requestIdFor(lesson(undefined, [other]), TYPED), approve1, "another reviewer's decision does not change this one's");
    assert.equal(requestIdFor(lesson(undefined, latest(TYPED, approve1)), TYPED), approve1, "a retry after a lost response replays the record");
    const change = requestIdFor(lesson(undefined, latest(TYPED, approve1)), changes);
    assert.notEqual(change, approve1);
    const approve2 = requestIdFor(lesson(undefined, latest(changes, change)), TYPED);
    assert.notEqual(approve2, approve1, "approving again after a change request is a new decision, never a replay of the superseded approval");
    assert.equal(answersOfRequestId(approve2), answersOfRequestId(approve1));
    assert.equal(requestIdFor(lesson(undefined, latest(TYPED, approve2)), TYPED), approve2, "and a retry of it replays it");
    assert.equal(requestIdFor(lesson(undefined, latest(TYPED, "scored-lesson-test-123")), TYPED).endsWith("-first"), false, "a decision recorded some other way is still followed");
    assert.throws(() => buildReviewPayload({ ...lesson(), latestDecisions: undefined }, TYPED), /predates this command/, "an environment that does not report latest decisions is refused");
  });

  test("a rerun with corrected answers is a new decision; an identical rerun is the same request", () => {
    const first = buildReviewPayload(lesson(), TYPED).clientRequestId;
    assert.equal(buildReviewPayload(lesson(), { ...TYPED, reviewerName: "Synthetic Reviewer  ", reviewedAt: "2026-11-02T12:00:01.000Z" }).clientRequestId, first, "spacing and the sent instant are not answers");
    for (const corrected of [
      { reviewerName: "Synthetic Reviewr" },
      { qualification: "speech_language_pathologist" },
      { qualificationDetail: "Synthetic test fixture; grade 3 to 5" },
      { notes: "Checked the reserve form" },
      { standardsChecked: ["3.NF.A.3a"] },
    ]) assert.notEqual(buildReviewPayload(lesson(), { ...TYPED, ...corrected }).clientRequestId, first, JSON.stringify(corrected));
    assert.notEqual(answersDigest(lesson(), TYPED), answersDigest({ ...lesson(), digest: "d".repeat(64) }, TYPED), "the digest binds the answers to the content");
  });

  test("the signing date is never in the future and never guessed", () => {
    const now = new Date(Date.UTC(2026, 10, 18, 9, 30, 0));
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    assert.ok(reviewedAtFor(today, now) <= now.toISOString(), "today is never sent ahead of now");
    assert.equal(reviewedAtFor("2026-11-02", now), "2026-11-02T12:00:00.000Z");
    assert.equal(reviewedAtFor("2026-11-20", now), null, "a later day is refused");
    assert.equal(reviewedAtFor("", now), null, "an empty answer is not today");
    assert.equal(reviewedAtFor("02/11/2026", now), null);
    assert.equal(reviewedAtFor("2026-13-40", now), null);
    assert.equal(reviewedAtFor("2026-02-30", now), null);
  });

  test("for one signing day, a later run never sends an earlier instant, so a correction is the latest decision", () => {
    const day = "2026-11-02";
    const runs = [Date.UTC(2026, 10, 2, 8), Date.UTC(2026, 10, 2, 11, 59), Date.UTC(2026, 10, 2, 18), Date.UTC(2026, 10, 3, 9), Date.UTC(2026, 11, 1)].map((t) => reviewedAtFor(day, new Date(t)));
    // The first two may still be the day before where this test runs; every later run must be accepted.
    assert.ok(runs.slice(2).every(Boolean));
    const sent = runs.filter(Boolean);
    for (let i = 1; i < sent.length; i++) assert.ok(sent[i] >= sent[i - 1], `${sent[i]} after ${sent[i - 1]}`);
    assert.equal(runs[2], "2026-11-02T12:00:00.000Z", "signed late on the day, then corrected the next day: the same instant, so the newer record wins");
    assert.equal(runs[3], runs[2]);
  });
});

describe("the subject role needs a registered reviewer", () => {
  test("a role without a subject asks nothing of the registry", () => {
    assert.equal(registrationGap(null, { qualification: "sped_specialist", subjectKey: undefined }), null);
  });

  test("an unregistered, inactive or wrongly registered reviewer is named as such, and existing entries are kept", () => {
    assert.deepEqual(registrationGap(null, { qualification: "certified_teacher", subjectKey: "math" }), { reason: "not registered", subjectKeys: ["math"], qualifications: ["certified_teacher"] });
    assert.equal(registrationGap({ active: false, subjectKeys: ["math"], qualifications: ["certified_teacher"] }, { qualification: "certified_teacher", subjectKey: "math" }).reason, "registered but inactive");
    assert.deepEqual(registrationGap({ active: true, subjectKeys: ["reading"], qualifications: ["curriculum_specialist"] }, { qualification: "certified_teacher", subjectKey: "math" }), {
      reason: "not registered for math", subjectKeys: ["reading", "math"], qualifications: ["curriculum_specialist", "certified_teacher"],
    });
    assert.equal(registrationGap({ active: true, subjectKeys: ["math"], qualifications: ["curriculum_specialist"] }, { qualification: "certified_teacher", subjectKey: "math" }).reason, "not registered as certified_teacher");
    assert.equal(registrationGap({ active: true, subjectKeys: ["math"], qualifications: ["certified_teacher"] }, { qualification: "certified_teacher", subjectKey: "math" }), null);
  });
});

describe("what is on record, in words and as the exported record", () => {
  const reviewed = { status: "reviewed", satisfiedGroups: ["subject_teacher", "access_specialist"], missingGroups: [], changesRequested: [], approvals: [
    { reviewerName: "Synthetic Reviewer B", qualification: "sped_specialist", qualificationDetail: "Synthetic", reviewedAt: "2026-11-03T12:00:00.000Z" },
    { reviewerName: "Synthetic Reviewer A", qualification: "certified_teacher", qualificationDetail: "Synthetic", reviewedAt: "2026-11-02T12:00:00.000Z" },
  ] };
  const half = { status: "draft_pending_review", satisfiedGroups: ["access_specialist"], missingGroups: ["subject_teacher"], changesRequested: [], approvals: [reviewed.approvals[0]] };

  test("the state line names each role", () => {
    assert.equal(describeState(lesson(reviewed)), "REVIEWED (subject_teacher: approved; access_specialist: approved)");
    assert.equal(describeState(lesson(half)), "pending (subject_teacher: not on record; access_specialist: approved)");
    assert.equal(describeState(lesson({ ...reviewed, status: "draft_pending_review", changesRequested: [{}] })), "pending (subject_teacher: approved; access_specialist: approved; 1 change request open)");
    assert.equal(describeState(lesson(undefined)), "pending (subject_teacher: not on record; access_specialist: not on record)");
  });

  test("an address that is not a public https DNS name is never a deployed environment", () => {
    for (const base of [
      "http://localhost:3005", "https://localhost", "http://127.0.0.1:41233", "http://[::1]:3005", "http://0.0.0.0:3005", "not a url",
      "https://10.2.3.4", "https://192.168.1.20:3005", "https://203.0.113.9", "https://[fd00::1]",
      "https://host.docker.internal:3005", "https://api.dev.local", "https://learning-svc", "https://devbox:3005", "https://api.corp",
      "http://api.staging.example.org",
    ]) assert.ok(localUrlReason(base), base);
    assert.equal(localUrlReason("https://api.staging.example.org"), null);
    assert.equal(localUrlReason("https://api.staging.example.org:8443/"), null);
  });

  test("an address is public only outside loopback, private, link-local and NAT ranges, in either IP form", () => {
    for (const ip of ["127.0.0.1", "10.0.0.5", "172.16.0.1", "172.31.255.255", "192.168.0.1", "169.254.1.1", "100.64.0.1", "0.0.0.0", "::1", "fd12::3", "fe80::1", "::ffff:10.1.2.3", "::ffff:7f00:1"]) assert.ok(nonPublicAddressReason(ip), ip);
    for (const ip of ["8.8.8.8", "172.32.0.1", "100.128.0.1", "2606:4700::1111", "::ffff:8.8.8.8"]) assert.equal(nonPublicAddressReason(ip), null, ip);
  });

  test("an export is deployed only when the name resolves, from here, to public addresses alone", async () => {
    const base = "https://api.staging.example.org";
    const resolvesTo = (...addresses) => async () => addresses.map((address) => ({ address }));
    assert.equal((await classifyEnvironment(base, resolvesTo("203.0.114.7", "2606:4700::1111"))).class, "deployed");
    for (const [why, resolver] of [
      ["hosts-file entry", resolvesTo("127.0.0.1")],
      ["split DNS to a private address", resolvesTo("8.8.8.8", "10.1.2.3")],
      ["no address", resolvesTo()],
      ["lookup failure", async () => { throw Object.assign(new Error("not found"), { code: "ENOTFOUND" }); }],
    ]) {
      const c = await classifyEnvironment(base, resolver);
      assert.equal(c.class, "local", why);
      assert.ok(c.basis.length > 0, why);
    }
    let asked = false;
    assert.equal((await classifyEnvironment("http://127.0.0.1:3005", async () => { asked = true; return []; })).class, "local");
    assert.equal(asked, false, "a URL that is local on its face is not looked up");
  });

  test("the token is accepted as pasted from a cookie or header, and its expiry is read for a warning only", () => {
    const payload = Buffer.from(JSON.stringify({ sub: "admin", exp: 1_800_000_000 })).toString("base64url");
    const jwt = `eyJhbGciOiJIUzI1NiJ9.${payload}.c2lnbmF0dXJl`;
    for (const pasted of [jwt, ` ${jwt}\n`, `Bearer ${jwt}`, `access_token=${jwt}; Path=/; HttpOnly`, `Set-Cookie: access_token=${jwt}; Path=/; HttpOnly`, `"${jwt}"`]) assert.equal(normalizeToken(pasted), jwt, pasted);
    assert.equal(tokenExpiresAt(jwt)?.toISOString(), new Date(1_800_000_000 * 1000).toISOString());
    assert.equal(tokenExpiresAt("opaque-session-token-without-claims"), null);
    assert.equal(tokenExpiresAt("a.!!!.c"), null);
  });

  const DEPLOYED = { class: "deployed", basis: "api.staging.example.org is an https DNS name that resolves only to public addresses" };
  const LOCAL = { class: "local", basis: "127.0.0.1 is an IP address (loopback), not the environment's DNS name" };

  test("the record carries versions, digests, roles and dates, and no reviewer name or id", () => {
    const record = buildReviewRecord([lesson(reviewed)], { environment: "staging", classification: DEPLOYED, exportedAt: "2026-11-18T10:00:00.000Z" });
    assert.equal(record.kind, SCORED_REVIEW_RECORD_KIND);
    assert.deepEqual(record.source, { environment: "staging", class: "deployed", basis: DEPLOYED.basis, exportedAt: "2026-11-18T10:00:00.000Z", exportedBy: "scripts/review/sign-scored-lesson-review.mjs --export" });
    assert.deepEqual(record.items, [{
      kind: "scored_lesson_forms", key: "nova.equivalent-fractions", version: 1, digest: DIGEST, status: "reviewed",
      requiredGroups: ["subject_teacher", "access_specialist"], satisfiedGroups: ["subject_teacher", "access_specialist"], missingGroups: [], changesRequested: 0,
      approvals: [{ qualification: "certified_teacher", reviewedAt: "2026-11-02T12:00:00.000Z" }, { qualification: "sped_specialist", reviewedAt: "2026-11-03T12:00:00.000Z" }],
    }]);
    assert.doesNotMatch(JSON.stringify(record), /Synthetic Reviewer|reviewerName|reviewerId/);
  });

  test("the work order counts a deployed record of the current digest, and nothing else", () => {
    const current = { version: 1, digest: DIGEST };
    const at = { environment: "staging", exportedAt: "2026-11-18T10:00:00.000Z" };
    const deployed = buildReviewRecord([lesson(reviewed)], { ...at, classification: DEPLOYED });
    assert.equal(scoredLessonReviewFor({ key: "nova.equivalent-fractions" }, current, deployed).status, "reviewed");
    // The same decisions exported from this machine are not a review of record.
    const local = buildReviewRecord([lesson(reviewed)], { ...at, classification: LOCAL });
    assert.equal(local.source.class, "local");
    assert.equal(scoredLessonReviewFor({ key: "nova.equivalent-fractions" }, current, local).status, "draft_pending_review");
    // One role on record is not a review.
    assert.equal(scoredLessonReviewFor({ key: "nova.equivalent-fractions" }, current, buildReviewRecord([lesson(half)], { ...at, classification: DEPLOYED })).status, "draft_pending_review");
    // A lesson with nothing on record exports as pending with both roles missing.
    const none = buildReviewRecord([lesson(undefined)], { ...at, classification: DEPLOYED });
    assert.deepEqual(none.items[0].missingGroups, ["subject_teacher", "access_specialist"]);
    assert.equal(scoredLessonReviewFor({ key: "nova.equivalent-fractions" }, current, none).status, "draft_pending_review");
    assert.throws(() => buildReviewRecord([lesson(reviewed)], at), /classification/);
  });
});

describe("signing in from a deployed environment, where no browser holds a bare token", () => {
  const jws = (claims) => `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.c2lnbmF0dXJl`;
  const ADMIN_TOKEN = jws({ sub: "admin", role: "PLATFORM_ADMIN", exp: 1_800_000_000 });
  const SESSION = jws({ s: { userId: "admin", role: "PLATFORM_ADMIN", accessToken: ADMIN_TOKEN, mfa: true } });

  test("the admin's own token is read from the console or web session cookie, however it was copied", () => {
    for (const pasted of [
      SESSION,
      `aivo_platform_session=${SESSION}; Path=/; HttpOnly; Secure; SameSite=strict`,
      `Set-Cookie: aivo_platform_session=${SESSION}; Path=/; HttpOnly; Secure`,
      `Cookie: theme=dark; aivo_platform_session=${SESSION}; other=1`,
      `aivo_session=${SESSION}`,
      ADMIN_TOKEN,
    ]) assert.deepEqual(accessTokenFrom(pasted), { token: ADMIN_TOKEN }, pasted.slice(0, 40));
  });

  test("a View As session, a session without a token, and a short paste are refused with the reason", () => {
    const viewAs = jws({ s: { userId: "learner", accessToken: ADMIN_TOKEN, impersonator: { userId: "admin", role: "PLATFORM_ADMIN" } } });
    assert.match(accessTokenFrom(viewAs).problem, /View As/);
    assert.match(accessTokenFrom(jws({ sub: "learner", imp: true, act: "admin" })).problem, /View As/, "an impersonation token pasted bare");
    assert.match(accessTokenFrom(jws({ s: { userId: "admin" } })).problem, /no access token/);
    assert.ok(accessTokenFrom("short").problem);
    assert.equal(accessTokenFrom(viewAs).token, undefined);
  });

  test("a password goes over plain http only to this machine", () => {
    for (const ok of ["https://admin.example.org", "http://127.0.0.1:3200", "http://localhost:3200", "http://[::1]:3200"]) assert.equal(consoleUrlProblem(ok), null, ok);
    for (const bad of ["http://10.43.51.227:3000", "http://admin.example.org", "ftp://127.0.0.1", "not a url"]) assert.ok(consoleUrlProblem(bad), bad);
    assert.ok(consoleUrlProblem("https://admin:secret@admin.example.org"), "credentials must not be embedded in the displayed console URL");
  });

  test("the access token goes over plain http only to this machine", async () => {
    for (const ok of ["https://api.example.org", "https://api.example.org/prefix", "http://127.0.0.1:18080", "http://localhost:3005", "http://[::1]:3005"]) assert.equal(apiUrlProblem(ok), null, ok);
    for (const bad of ["http://api.staging.example.org", "http://10.43.186.22:3000", "http://0.0.0.0:3005", "ftp://127.0.0.1", "not a url", "https://u:p@api.example.org"]) assert.ok(apiUrlProblem(bad), bad);
    const run = spawn(process.execPath, [join(REPO_ROOT, "scripts", "review", "sign-scored-lesson-review.mjs"), "--status"], {
      env: { ...process.env, AIVO_API_URL: "http://api.staging.example.org", AIVO_ADMIN_TOKEN: "", AIVO_CONSOLE_URL: "", AIVO_CONSOLE_HOST: "" },
      stdio: ["pipe", "pipe", "pipe"],
      timeout: 5000,
    });
    let out = "";
    run.stdout.on("data", (d) => (out += d));
    run.stderr.on("data", (d) => (out += d));
    run.stdin.end();
    const code = await new Promise((r) => run.on("close", r));
    assert.equal(code, 1, out);
    assert.match(out, /AIVO_API_URL: .*plain http only to this machine/);
    assert.doesNotMatch(out, /access token.*\(hidden\)/, "refused before the token is asked for");
  });

  /** A stand-in for the console's two sign-in routes, recording what reached it. */
  async function fakeConsole(handler) {
    const seen = [];
    const server = createServer((req, res) => {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        seen.push({ path: req.url, host: req.headers.host, cookie: req.headers.cookie ?? "", authorization: req.headers.authorization, body: body ? JSON.parse(body) : null });
        const [status, json, cookies = []] = handler(seen.at(-1));
        res.writeHead(status, { "content-type": "application/json", "set-cookie": cookies });
        res.end(JSON.stringify(json));
      });
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    return { base: `http://127.0.0.1:${server.address().port}`, seen, close: () => new Promise((r) => server.close(r)) };
  }
  const HOST = "web-platform-admin.aivo-staging.svc.cluster.local";
  const consoleRoutes = ({ path, body, cookie }) => {
    if (path === "/api/auth/login") {
      if (body.password !== "right password") return [401, { error: "INVALID_CREDENTIALS" }];
      return [200, { next: "/login/mfa" }, ["aivo_platform_mfa_challenge=chal-1; Path=/; HttpOnly; Secure; SameSite=strict", "aivo_platform_mfa_method=totp; Path=/; HttpOnly"]];
    }
    if (path === "/api/auth/mfa") {
      if (!cookie.includes("aivo_platform_mfa_challenge=chal-1")) return [440, { code: "CHALLENGE_EXPIRED" }];
      if (body.code !== "123456") return [401, { code: "VERIFICATION_FAILED" }];
      return [200, { next: "/platform" }, [`aivo_platform_session=${SESSION}; Path=/; HttpOnly; Secure; SameSite=strict`]];
    }
    return [404, {}];
  };

  test("the console's own routes sign the admin in, through a tunnel with the console's host name, and the session's token comes back", async () => {
    const fake = await fakeConsole(consoleRoutes);
    try {
      const asked = [];
      const token = await consoleSignIn(fake.base, {
        host: HOST,
        email: "admin@example.org",
        password: "right password",
        askCode: async (method, attempt) => (asked.push([method, attempt]), attempt === 1 ? "000000" : "123456"),
      });
      assert.equal(token, ADMIN_TOKEN);
      assert.deepEqual(asked, [["totp", 1], ["totp", 2]], "a mistyped code is asked for again under the same challenge");
      assert.deepEqual(fake.seen.map((s) => s.path), ["/api/auth/login", "/api/auth/mfa", "/api/auth/mfa"]);
      assert.ok(fake.seen.every((s) => s.host === HOST), "every request names the console's host, not the tunnel's");
      assert.deepEqual(fake.seen[0].body, { email: "admin@example.org", password: "right password" });
    } finally {
      await fake.close();
    }
  });

  test("a wrong password can be typed again, a wrong host is named, and an empty code stops the sign-in", async () => {
    const fake = await fakeConsole(consoleRoutes);
    try {
      const sign = (over) => consoleSignIn(fake.base, { host: HOST, email: "admin@example.org", password: "right password", askCode: async () => "123456", ...over });
      await assert.rejects(sign({ password: "wrong" }), (err) => err.retry === true && /INVALID_CREDENTIALS/.test(err.message));
      await assert.rejects(sign({ askCode: async () => "" }), (err) => !err.retry && /stopped/.test(err.message));
      await assert.rejects(sign({ askCode: async () => "000000" }), (err) => err.retry === true && /not accepted/.test(err.message), "three wrong codes end this challenge");
    } finally {
      await fake.close();
    }
    const wrongHost = await fakeConsole(() => [404, {}]);
    try {
      await assert.rejects(consoleSignIn(wrongHost.base, { host: "localhost:3200", email: "a@b.c", password: "p", askCode: async () => "" }), /--console-host/);
    } finally {
      await wrongHost.close();
    }
  });

  test("MFA throttling and outages stop without asking for more codes or restarting login", async () => {
    for (const status of [429, 502, 503]) {
      const fake = await fakeConsole((req) => req.path === "/api/auth/mfa" ? [status, { code: "VERIFICATION_FAILED" }] : consoleRoutes(req));
      try {
        let asked = 0;
        await assert.rejects(consoleSignIn(fake.base, {
          host: HOST, email: "admin@example.org", password: "right password",
          askCode: async () => { asked++; return "123456"; },
        }), (err) => !err.retry && err.message.includes(String(status)));
        assert.equal(asked, 1, "an outage or rate limit is not a mistyped code");
      } finally {
        await fake.close();
      }
    }
  });

  test("a truncated console response is an explicit request failure", async () => {
    const server = createServer((_req, res) => {
      res.writeHead(200, { "content-type": "application/json", "content-length": 1000 });
      res.write('{"next":');
      setImmediate(() => res.destroy());
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    try {
      await assert.rejects(consoleRequest(`http://127.0.0.1:${server.address().port}`, { method: "POST", path: "/api/auth/login", body: {} }), /console.*(response|aborted|ECONNRESET)/i);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  test("the CLI retries the email, preserves the password exactly, and hides passwords and MFA codes", async () => {
    const password = "  synthetic password with spaces  ";
    const code = "654321";
    const fake = await fakeConsole(({ path, body, authorization }) => {
      if (path === "/api/auth/login") {
        if (body.email !== "admin@example.org" || body.password !== password) return [401, { error: "INVALID_CREDENTIALS" }];
        return [200, { next: "/login/mfa" }, ["aivo_platform_mfa_challenge=chal-1; Secure; HttpOnly", "aivo_platform_mfa_method=totp; Secure; HttpOnly"]];
      }
      if (path === "/api/auth/mfa") {
        if (body.code !== code) return [401, { code: "VERIFICATION_FAILED" }];
        return [200, { next: "/platform" }, [`aivo_platform_session=${SESSION}; Secure; HttpOnly`]];
      }
      if (authorization === `Bearer ${ADMIN_TOKEN}`) return [200, { items: [lesson()] }];
      return [401, {}];
    });
    try {
      const script = join(REPO_ROOT, "scripts", "review", "sign-scored-lesson-review.mjs");
      const prompts = [
        ["Platform-admin email:", "wrong@example.org"],
        ["Password (hidden):", password],
        ["Platform-admin email:", "admin@example.org"],
        ["Password (hidden):", password],
        ["Code from your authenticator app", code],
      ];
      const result = await new Promise((resolve, reject) => {
        const child = spawn(process.execPath, ["--input-type=module", "-e", `
          import { pathToFileURL } from "node:url";
          process.stdin.isTTY = true;
          await import(pathToFileURL(process.argv[1]).href);
        `, "--", script, "--status", "--console", fake.base, "--console-host", HOST], {
          env: { ...process.env, AIVO_API_URL: fake.base, AIVO_ADMIN_TOKEN: "", AIVO_CONSOLE_URL: "", AIVO_CONSOLE_HOST: "" },
          stdio: ["pipe", "pipe", "pipe"],
          timeout: 5000,
        });
        let output = "";
        let cursor = 0;
        let next = 0;
        child.on("error", reject);
        child.stdin.on("error", reject);
        child.stderr.on("data", (chunk) => { output += chunk; });
        child.stdout.on("data", (chunk) => {
          output += chunk;
          const prompt = prompts[next];
          if (!prompt) return;
          const at = output.indexOf(prompt[0], cursor);
          if (at < 0) return;
          cursor = at + prompt[0].length;
          next++;
          child.stdin.write(`${prompt[1]}\n`);
          if (next === prompts.length) child.stdin.end();
        });
        child.on("close", (exitCode) => resolve({ exitCode, output, answered: next }));
      });
      assert.equal(result.exitCode, 0, result.output);
      assert.equal(result.answered, prompts.length);
      assert.match(result.output, /nova\.equivalent-fractions v1/);
      for (const secret of [password.trim(), code, ADMIN_TOKEN, SESSION]) assert.ok(!result.output.includes(secret), "terminal output must not echo credentials");
      assert.deepEqual(fake.seen.filter((req) => req.path === "/api/auth/login").map((req) => req.body), [
        { email: "wrong@example.org", password },
        { email: "admin@example.org", password },
      ]);
    } finally {
      await fake.close();
    }
  });
});
