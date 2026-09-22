/**
 * D01 §2 — messaging access & draft safety on the Expo screen (contract C02).
 *
 * The native `Messages` thread renders the SAME server facts the web inbox
 * renders — `Conversation.access` from the list read and `403 { error }` from
 * a refused send — through the ONE shared decoder
 * (`apps/web/src/lib/messaging/threadAccess.ts`) and the same reviewed copy
 * (`parent.messages.states.*`, read from the shared catalogs). These cases
 * pin (a) the decoder's vocabulary, code for code, against comms-svc's
 * reason set, (b) that the screen wires the decoder and never invents a
 * "sent" state from a click, and (c) that every catalog key the screen
 * renders exists in English and in all nine other locales with identical
 * ICU placeholders.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  accessFromRefusalBody,
  blockReasonForAccess,
  blockReasonForRefusal,
  historyCutoff,
  historyWithheld,
  readPathAccess,
  readPathDisagrees,
} from "../../../web/src/lib/messaging/threadAccess.ts";
import { participantsLine } from "../../../web/src/lib/messaging/participantsLine.ts";
import { threadLearnersFromNamed, threadLearnersFromRoster } from "../../../web/src/lib/messaging/threadLearners.ts";

// Anchored to this file so the suite runs identically from the repo root and from apps/mobile.
const read = (rel: string) => readFileSync(new URL(`../../../../${rel}`, import.meta.url), "utf8");

/** comms-svc's 403 `error` set on send / stream (services/comms-svc/src/routes/messages.ts header). */
const REFUSALS = {
  access_revoked: "revoked",
  access_expired: "expired",
  access_absent: "expired",
  not_participant: "expired",
  access_suspended: "paused",
  access_pending: "pending",
  messaging_not_permitted: "notPermitted",
} as const;

test("every 403 reason comms-svc can answer a send with maps to exactly one copy arm — revoked never equals expired", () => {
  for (const [code, reason] of Object.entries(REFUSALS)) {
    assert.equal(blockReasonForRefusal(code), reason, code);
  }
  // A 403 naming NO access reason says nothing about access: no arm at all
  // (D01 fix-1 / verifier F2) — the screens render a plain "not sent".
  assert.equal(blockReasonForRefusal(null), null);
  assert.equal(blockReasonForRefusal(undefined), null);
  assert.equal(blockReasonForRefusal("Forbidden role"), null, "comms-svc's active-role refusal is not an access state");
  assert.equal(blockReasonForRefusal("Forbidden"), null);
  assert.notEqual(blockReasonForRefusal("access_revoked"), blockReasonForRefusal("access_expired"));
  assert.notEqual(blockReasonForRefusal("access_absent"), "revoked");
  // The comms-svc source still names every code the decoder knows.
  const routes = read("services/comms-svc/src/routes/messages.ts");
  for (const code of Object.keys(REFUSALS)) assert.match(routes, new RegExp(`"${code}"`), `comms-svc no longer answers ${code}`);
});

test("the read path closes the composer only from the `access` object the service sent", () => {
  assert.equal(blockReasonForAccess(undefined), null, "a payload without the field claims nothing");
  assert.equal(blockReasonForAccess(null), null);
  assert.equal(blockReasonForAccess({ state: "current", reason: null }), null);
  assert.equal(blockReasonForAccess({ state: "ended", reason: "access_revoked" }), "revoked");
  assert.equal(blockReasonForAccess({ state: "ended", reason: "access_expired" }), "expired");
  assert.equal(blockReasonForAccess({ state: "ended", reason: "access_absent" }), "expired");
  assert.equal(blockReasonForAccess({ state: "suspended", reason: "access_suspended" }), "paused");
  assert.equal(blockReasonForAccess({ state: "pending", reason: "access_pending" }), "pending");
  // The service SAID the seat ended; a reason this client does not know is
  // still an end — the board's absence-only fallback, never a revocation.
  assert.equal(blockReasonForAccess({ state: "ended", reason: null }), "expired");
  assert.equal(blockReasonForAccess({ state: "ended", reason: "some_newer_code" }), "expired");
});

test("withheld history and the cutoff come from the server fields alone", () => {
  assert.equal(historyWithheld(undefined), false);
  assert.equal(historyWithheld({ state: "ended", reason: "access_absent", historyWithheld: true }), true);
  assert.equal(historyWithheld({ state: "ended", reason: "access_revoked", historyWithheld: false }), false);
  const at = "2026-09-20T09:30:00.000Z";
  // A current reader has no cutoff even if a value is present.
  assert.equal(historyCutoff({ state: "current", reason: null, visibleThrough: at }), null);
  assert.equal(historyCutoff({ state: "ended", reason: "access_revoked", visibleThrough: at }), at);
  assert.equal(historyCutoff({ state: "suspended", reason: "access_suspended", visibleThrough: at }), at);
  assert.equal(historyCutoff({ state: "ended", reason: "access_absent", visibleThrough: null }), null);
});

test("the read path weighs the list row against the thread read by one rule: ends are immutable, otherwise the later (read) statement decides (fix-4 / verifier F2)", () => {
  const at = "2026-09-20T09:30:00.000Z";
  const current = { state: "current" as const, reason: null };
  const suspended = { state: "suspended" as const, reason: "access_suspended", visibleThrough: at };
  const pending = { state: "pending" as const, reason: "access_pending", visibleThrough: at };
  const revoked = { state: "ended" as const, reason: "access_revoked", visibleThrough: at };
  // An END recorded on either source stands, whatever the other says (the row first).
  assert.equal(readPathAccess(revoked, current), revoked);
  assert.equal(readPathAccess(current, revoked), revoked);
  assert.equal(readPathAccess(suspended, revoked), revoked);
  assert.equal(readPathAccess(revoked, suspended), revoked);
  // A TRANSIENT row yields to a later read that says current — no cutoff is then stated…
  assert.equal(readPathAccess(suspended, current), current);
  assert.equal(readPathAccess(pending, current), current);
  assert.equal(blockReasonForAccess(readPathAccess(suspended, current)), null);
  assert.equal(historyCutoff(readPathAccess(suspended, current)), null);
  // …and a current row yields to a later read that says paused / pending.
  assert.equal(readPathAccess(current, suspended), suspended);
  assert.equal(blockReasonForAccess(readPathAccess(current, pending)), "pending");
  // A read without the field leaves the row to decide; neither present claims nothing.
  assert.equal(readPathAccess(suspended, null), suspended);
  assert.equal(readPathAccess(suspended, undefined), suspended);
  assert.equal(readPathAccess(null, current), current);
  assert.equal(readPathAccess(null, null), null);
  assert.equal(readPathAccess(undefined, undefined), null);
  // The surfaces re-read the thread ONCE when a new row disagrees with the read on the transient axis only.
  assert.equal(readPathDisagrees(suspended, current), true);
  assert.equal(readPathDisagrees(current, pending), true);
  assert.equal(readPathDisagrees(current, current), false);
  assert.equal(readPathDisagrees(suspended, pending), false, "both closed: nothing to settle");
  assert.equal(readPathDisagrees(revoked, current), false, "an end is not re-litigated");
  assert.equal(readPathDisagrees(current, revoked), false);
  assert.equal(readPathDisagrees(suspended, null), false, "no read yet: nothing to weigh");
  assert.equal(readPathDisagrees(null, current), false);
});

test("the `access` object on a refused send's 403 body is decoded only when the body carries a well-formed one (fix-2 / verifier F1, F3)", () => {
  const at = "2026-09-20T09:30:00.000Z";
  // Exactly what comms-svc answers: `403 { error, access }`, kept whole on `error.details`.
  const details = { error: "access_revoked", access: { state: "ended", reason: "access_revoked", endedAt: at, visibleThrough: at, historyWithheld: false } };
  const decoded = accessFromRefusalBody(details);
  assert.deepEqual(decoded, { state: "ended", reason: "access_revoked", endedAt: at, visibleThrough: at, historyWithheld: false });
  assert.equal(historyCutoff(decoded), at, "the cutoff is stated from the refusal itself");
  assert.equal(blockReasonForAccess(decoded), "revoked");
  // A withheld history on the body reads as withheld, never as a cutoff.
  const withheld = accessFromRefusalBody({ error: "access_absent", access: { state: "ended", reason: "access_absent", endedAt: null, visibleThrough: null, historyWithheld: true } });
  assert.equal(historyWithheld(withheld), true);
  assert.equal(historyCutoff(withheld), null);
  // Nothing is decoded from a body that did not carry one, or carried junk.
  assert.equal(accessFromRefusalBody(undefined), null);
  assert.equal(accessFromRefusalBody(null), null);
  assert.equal(accessFromRefusalBody({ error: "Forbidden role", code: "FORBIDDEN_ROLE" }), null, "the role-header refusal carries no access");
  assert.equal(accessFromRefusalBody({ error: "access_revoked", access: "ended" }), null);
  assert.equal(accessFromRefusalBody({ error: "access_revoked", access: { state: "gone" } }), null, "an unknown state is not a state");
  // Malformed optional fields are treated as absent, not guessed.
  assert.deepEqual(accessFromRefusalBody({ access: { state: "current", reason: 4, visibleThrough: 1 } }), {
    state: "current", reason: null, endedAt: null, visibleThrough: null, historyWithheld: false,
  });
});

test("the recipients line names the thread's OTHER members with the shared copy, and nobody it cannot name (fix-2 / verifier F4)", () => {
  const en = JSON.parse(read("apps/web/messages/en.json")) as Record<string, unknown>;
  const pm = (en.parent as Record<string, unknown>).messages as Record<string, unknown>;
  const lookup = (path: string): unknown => path.split(".").reduce<unknown>((acc, k) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[k] : undefined), pm);
  const t = (key: string, vals?: Record<string, string>) => {
    const raw = lookup(key);
    assert.equal(typeof raw, "string", `missing parent.messages.${key}`);
    return (raw as string).replace(/\{(\w+)\}/g, (_, n: string) => vals?.[n] ?? `{${n}}`);
  };
  const members = [
    { displayName: "Pat Chen", role: "parent", self: true },
    { displayName: "Ms. Rivera", role: "teacher", self: false },
    { displayName: "Dr. Okafor", role: null, self: false },
    { displayName: null, role: "staff", self: false },
  ];
  assert.equal(participantsLine(members, t), "With: Ms. Rivera (teacher) · Dr. Okafor");
  assert.equal(participantsLine([], t), null, "no 'With:' over nobody");
  assert.equal(participantsLine(undefined, t), null);
  assert.equal(participantsLine([{ displayName: "Pat Chen", role: "parent", self: true }], t), null, "the reader is not a recipient");
  // The screen renders it through the same module the web inboxes use.
  const src = read("apps/mobile/src/screens/Messages.tsx");
  assert.match(src, /from "@\/lib\/messaging\/participantsLine"/);
  assert.match(src, /participantsLine\(convo\.participants, tp\)/);
  assert.match(read("apps/web/src/components/shell/RoleMessages.tsx"), /useParticipantsLine/);
  assert.match(read("apps/web/src/components/parent/views/MessagesView.tsx"), /useParticipantsLine/);
});

test("the native thread decodes access through the ONE shared module and the shared copy namespace, and never chooses a word from a status line", () => {
  // Structural pins only. Everything BEHAVIOURAL (closed composer, roles,
  // hint, focus, intent pinning, unknown-403 copy, locale on the cutoff) is
  // asserted on the RENDERED screen by the jest-expo component suites
  // `components/d01-messaging-probe.test.tsx` and
  // `components/messages-draft-safety.test.tsx` (D01 fix-1 / verifier F4).
  const src = read("apps/mobile/src/screens/Messages.tsx");
  assert.match(src, /from "@\/lib\/messaging\/threadAccess"/, "the shared decoder, not a native copy of it");
  assert.match(src, /useTranslations\("parent\.messages\.states"\)/, "the shared reviewed copy");
  assert.match(src, /blockReasonForRefusal\(refusalCode\(/, "a 403's reason is decoded from the body, never the status");
  // fix-2 / verifier F1: a refused send re-reads the list (so the row and a
  // re-opened thread carry the fact), and the 403 body's `access` travels
  // with the refusal (so the cutoff is stated at once).
  assert.match(src, /access: refusalAccess\(err\)/);
  assert.match(src, /onListRefresh\(\);/);
  assert.match(src, /threads\.data\?\.find\(\(c\) => c\.id === open\.id\) \?\? open/, "the open thread renders from the newest list row");
  // A bubble is appended ONLY from the row the server returned — one setSent, guarded by res.data.
  const appends = src.match(/setSent\(\(e\) => \[\.\.\.e, /g) ?? [];
  assert.equal(appends.length, 1);
  assert.match(src, /if \(res\.status === "success" && res\.data\) \{\s*const msg = res\.data;\s*setSent\(\(e\) => \[\.\.\.e, msg\]\)/);
  // fix-3 / verifier F1: the child is named from the reader's OWN roster
  // (`useThreadLearners`, by relationship) through the web inbox's
  // `threadSubject` rule and the shared `subjectLabel` copy — on the rows and
  // under the subject — and the mismatch banner names that child only when
  // the roster did (`composedFor`), else the unnamed copy; never an id.
  assert.match(src, /from "@mobile\/lib\/useThreadLearners"/);
  assert.match(src, /subjectLabel\(threadSubject\(c, learners\), tp\)/, "every list row says whose thread it is");
  assert.match(src, /const aboutLabel = subjectLabel\(subject, tp\)/);
  assert.match(src, /testID="messages-about"/);
  assert.match(src, /refusal\.composedFor \? ts\("mismatchBody", \{ child: refusal\.composedFor \}\) : ts\("mismatchBodyUnnamed"\)/);
  // fix-4 / verifier F1: a 403 that answers pinned words carries the pin
  // through the block, the intent is taken from the pin whichever refusal
  // holds it, and a lifted block restores the mismatch refusal from it.
  assert.match(src, /setRefusal\(\{ kind: "blocked", reason, access: refusalAccess\(err\), pinned \}\)/, "a block carries the pin");
  assert.match(src, /const pinned = heldPin;\s*const forLearnerId = pinned \? pinned\.composedForId : \(convo\.learnerId \?\? null\)/, "the intent is the pin's");
  assert.match(src, /setRefusal\(refusal\.pinned \? \{ kind: "mismatch", \.\.\.refusal\.pinned \} : null\)/, "a lifted block restores the pin");
  // fix-5 / verifier round-4 F1: "later" is measured from the refusal's
  // ARRIVAL — the row remembered is the one on screen then (`latestRow`),
  // never the `convo` the send closure captured at press time.
  assert.match(src, /const latestRow = React\.useRef\(convo\);\s*latestRow\.current = convo;/, "the row on screen is tracked");
  assert.match(src, /refusedRow\.current = latestRow\.current;/, "the 403 arm remembers the row on screen at arrival");
  assert.doesNotMatch(src, /refusedRow\.current = convo;/, "never the closure's row");
  // fix-5 / verifier round-4 F2 (mobile parity): a composer closed from the
  // read path over a held 409 lands the accessibility focus on the ACCESS
  // banner, and a composer closed under the reader's focus with no refusal
  // held hands it to that banner rather than losing it (`findNodeHandle`
  // yields no tag under the test renderer, so the rule is pinned here and
  // its rendered state asserted in `components/messages-later-read-and-focus.test.tsx`).
  assert.match(src, /const onAccessBanner = refusal\.kind === "blocked" \|\| blocked;\s*const tag = findNodeHandle\(onAccessBanner \? bannerRef\.current : mismatchRef\.current\)/, "a closed composer's refusal lands on the access banner");
  assert.match(src, /if \(!blocked \|\| !inputHasFocus\.current\) return;\s*inputHasFocus\.current = false;\s*const tag = findNodeHandle\(bannerRef\.current\);\s*if \(tag\) AccessibilityInfo\.setAccessibilityFocus\(tag\);/, "a composer closed under focus hands it to the banner");
  assert.match(src, /onFocus=\{\(\) => \{\s*inputHasFocus\.current = true;/, "the input reports focus");
  assert.match(src, /onBlur=\{\(\) => \{\s*inputHasFocus\.current = false;/, "…and blur");
  // fix-6 / verifier round-5 F2 (mobile parity): the code remembers that it
  // parked the accessibility focus on the ACCESS banner, and a block that
  // LIFTS (that banner unmounts) hands the focus to the reopened composer
  // holding the draft — never to the mismatch banner, never nowhere.
  assert.match(src, /const inputRef = React\.useRef<TextInput>\(null\);/, "the composer is reachable");
  assert.match(src, /<TextInput\s+ref=\{inputRef\}/, "…and the ref is on it");
  assert.match(src, /bannerHadFocus\.current = onAccessBanner && tag != null;/, "a refusal remembers that it parked the focus on the access banner");
  assert.match(src, /const tag = findNodeHandle\(bannerRef\.current\);\s*if \(tag\) AccessibilityInfo\.setAccessibilityFocus\(tag\);\s*bannerHadFocus\.current = tag != null;/, "…and so does a close under focus");
  assert.match(src, /if \(blocked \|\| !bannerHadFocus\.current\) return;\s*bannerHadFocus\.current = false;\s*const tag = findNodeHandle\(inputRef\.current\);\s*if \(tag\) AccessibilityInfo\.setAccessibilityFocus\(tag\);\s*\}, \[blocked\]\);/, "a lifted block hands the focus to the composer");
  // fix-3 / verifier F2: the thread READ's own `access` is read too — and
  // (fix-4 / verifier F2) weighed against the row by the ONE shared rule.
  assert.match(src, /api\.listThread\(cid\)/);
  assert.match(src, /readPathAccess\(convo\.access, readAccess\)/);
  assert.match(src, /readPathDisagrees\(convo\.access, latestRead\?\.access\)/, "a newer, disagreeing row is answered by a thread re-read");
  assert.doesNotMatch(src, /blockReasonForAccess\(convo\.access\) \?\?/, "the row no longer out-ranks a later read by position");
  // fix-3 / verifier F4: two independent banners; the closed composer's hint is the ACCESS one.
  assert.match(src, /testID="messages-banner-mismatch"/);
  assert.match(src, /testID=\{`messages-banner-\$\{blockedBanner\.id\}`\}/);
  assert.match(src, /accessibilityHint=\{blocked && blockedBanner \? `\$\{blockedBanner\.title\}\. \$\{blockedBanner\.body\}` : undefined\}/);
  // Nothing is closed by guesswork: no revoked/expired word is chosen from a status line.
  assert.doesNotMatch(src, /SVC_403|"403"/);
});

test("the reader's roster is reshaped into thread learners without inventing a name (fix-3 / verifier F1)", () => {
  assert.deepEqual(threadLearnersFromRoster([{ id: "l-1", name: "Mia Chen" }, { id: "l-2", name: "  " }]), [{ id: "l-1", firstName: "Mia Chen" }]);
  assert.deepEqual(threadLearnersFromRoster(undefined), []);
  const nameFor = (id: string) => (id === "l-1" ? "Mia Chen" : null);
  assert.deepEqual(threadLearnersFromNamed(["l-1", "l-2"], nameFor), [{ id: "l-1", firstName: "Mia Chen" }], "an unnamed learner is left out, never shown as an id");
  // The native hook resolves by relationship: one request per role, never the parent roster for a teacher.
  const hook = read("apps/mobile/src/lib/useThreadLearners.ts");
  assert.match(hook, /case "parent":\s*return mapResult\(await api\.listLearnersForParent\(userId\)/);
  assert.match(hook, /case "caregiver":[\s\S]*listCaregiverLearners\(\)[\s\S]*api\.getLearner\(g\.learnerId\)/);
  assert.match(hook, /case "teacher":\s*return mapResult\(await api\.listStudentsForTeacher\(\)/);
  assert.match(hook, /case "therapist":\s*return mapResult\(await api\.listCaseload\(\)/);
  assert.doesNotMatch(hook, /useGuardianLearners\(/, "no roster call is made for a role that has no such list");
});

test("every catalog key the native thread renders exists in English and in all nine locales with identical ICU placeholders", () => {
  const locales = ["en", "es", "fr", "de", "pt", "zh", "ja", "ko", "ar", "hi"] as const;
  const catalogs = Object.fromEntries(
    locales.map((l) => [l, JSON.parse(read(`apps/web/messages/${l}.json`)) as Record<string, unknown>]),
  );
  const states = (l: string) =>
    ((catalogs[l].parent as Record<string, unknown>).messages as Record<string, unknown>).states as Record<string, string>;
  const keys = [
    "revokedTitle", "revokedBody", "expiredTitle", "expiredBody",
    "pausedTitle", "pausedBody", "pendingTitle", "pendingBody",
    "notPermittedTitle", "notPermittedBody", "mismatchTitle", "mismatchBody", "mismatchBodyUnnamed",
    "mismatchNext", "mismatchNextUnnamed", "rejectedBody",
    "composerOff", "historyThrough", "historyWithheldTitle", "historyWithheldBody",
    "historyWithheldBodyPaused", "historyWithheldBodyPending", "historyWithheldBodyUnconfirmed",
    "revokedBodyWithheld", "expiredBodyWithheld", "pausedBodyWithheld", "pendingBodyWithheld", "notPermittedBodyWithheld",
    "staleBody", "staleBodyClosed",
    "rowEnded", "rowPaused", "rowPending",
  ];
  const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
  for (const k of keys) {
    const en = states("en")[k];
    assert.equal(typeof en, "string", `en missing parent.messages.states.${k}`);
    assert.ok(en.trim().length > 0, `en empty ${k}`);
    for (const l of locales) {
      const v = states(l)[k];
      assert.equal(typeof v, "string", `${l} missing parent.messages.states.${k}`);
      assert.ok(v.trim().length > 0, `${l} empty ${k}`);
      assert.equal(placeholders(v), placeholders(en), `${l} ${k} placeholders differ`);
    }
  }
  // Revoked and expired are different facts with different words, in every locale.
  for (const l of locales) {
    assert.notEqual(states(l).revokedTitle, states(l).expiredTitle, `${l} revoked/expired title identical`);
    assert.notEqual(states(l).revokedBody, states(l).expiredBody, `${l} revoked/expired body identical`);
  }
  // The screen renders keys through the shared namespace, and the mobile-only namespace still carries what it did.
  const src = read("apps/mobile/src/screens/Messages.tsx");
  assert.match(src, /useTranslations\("parent\.messages\.states"\)/);
  const mobile = ((catalogs.en.mobile as Record<string, unknown>).pages as Record<string, unknown>).messages as Record<string, string>;
  for (const k of ["title", "sub", "sendFailed", "composerPlaceholder", "send"]) assert.equal(typeof mobile[k], "string", k);
  // The child caption keys (`parent.messages.about`, `scope.*`) exist in every locale with the same placeholder.
  for (const l of locales) {
    const pm = (catalogs[l].parent as Record<string, unknown>).messages as Record<string, unknown>;
    assert.equal(placeholders(pm.about as string), "child", `${l} parent.messages.about`);
    const scope = pm.scope as Record<string, string>;
    for (const k of ["generalThread", "unresolvedChild", "unlistedThread"]) assert.ok((scope[k] ?? "").trim().length > 0, `${l} scope.${k}`);
  }
});

test("the withheld-aware copy makes no promise about readable history and never calls a pause an end — a literal-per-locale table across all ten catalogs (fix-10 / verifier round-9 F1, F2)", () => {
  const locales = ["en", "es", "fr", "de", "pt", "zh", "ja", "ko", "ar", "hi"] as const;
  const states = (l: string) =>
    ((JSON.parse(read(`apps/web/messages/${l}.json`)).parent as Record<string, unknown>).messages as Record<string, unknown>).states as Record<string, string>;
  /**
   * How each catalog says "you can read (the history / earlier messages)" —
   * the promise every BOUNDED body makes (there IS a frozen transcript on
   * screen) and no WITHHELD body may make (there is nothing on screen).
   */
  const PROMISES_READABLE_HISTORY: Record<(typeof locales)[number], RegExp> = {
    en: /you can (still )?read/i,
    es: /puedes leer/i,
    fr: /pouvez (toujours )?lire/i,
    de: /\blesen\b/i,
    pt: /pode ler/i,
    zh: /可以(查看|阅读)/,
    ja: /読めます|読むことはできます/,
    ko: /볼 수 있|읽을 수/,
    ar: /قراءة/,
    hi: /पढ़ सकते/,
  };
  /** How each catalog says the access "ended" in the withheld note for an END — a word the PAUSE / PENDING notes must not use. */
  const SAYS_ENDED: Record<(typeof locales)[number], RegExp> = {
    en: /\bended\b/i,
    es: /terminó/,
    fr: /pris fin/,
    de: /endete/,
    pt: /terminou/,
    zh: /结束/,
    ja: /終了/,
    ko: /종료/,
    ar: /انتهاء/,
    hi: /समाप्त/,
  };
  const reasons = ["revoked", "expired", "paused", "pending", "notPermitted"] as const;
  for (const l of locales) {
    const s = states(l);
    for (const r of reasons) {
      // The bounded body keeps its promise (the history up to the cutoff IS on screen)…
      assert.match(s[`${r}Body`], PROMISES_READABLE_HISTORY[l], `${l} ${r}Body should still say the bounded history can be read`);
      // …and the withheld body makes none — and is its own sentence, not the bounded one.
      assert.doesNotMatch(s[`${r}BodyWithheld`], PROMISES_READABLE_HISTORY[l], `${l} ${r}BodyWithheld promises readable history`);
      assert.notEqual(s[`${r}BodyWithheld`], s[`${r}Body`], `${l} ${r}BodyWithheld identical to the bounded body`);
      assert.ok(s[`${r}BodyWithheld`].trim().length > 0, `${l} ${r}BodyWithheld empty`);
    }
    // Revoked ≠ expired holds for the withheld pair too.
    assert.notEqual(s.revokedBodyWithheld, s.expiredBodyWithheld, `${l} withheld revoked/expired body identical`);
    // The note for an END says so; the notes for a PAUSE and a waiting invitation never do.
    assert.match(s.historyWithheldBody, SAYS_ENDED[l], `${l} historyWithheldBody should name the end`);
    assert.doesNotMatch(s.historyWithheldBodyPaused, SAYS_ENDED[l], `${l} historyWithheldBodyPaused calls a pause an end`);
    assert.doesNotMatch(s.historyWithheldBodyPending, SAYS_ENDED[l], `${l} historyWithheldBodyPending calls an invitation an end`);
    // Fix-12 (verifier round-11 F1): the neutral note under a not-permitted banner (a CURRENT seat) claims no end either.
    assert.doesNotMatch(s.historyWithheldBodyUnconfirmed, SAYS_ENDED[l], `${l} historyWithheldBodyUnconfirmed calls a current seat an end`);
    assert.notEqual(s.historyWithheldBodyPaused, s.historyWithheldBody, `${l} paused note identical to the end note`);
    assert.notEqual(s.historyWithheldBodyPending, s.historyWithheldBody, `${l} pending note identical to the end note`);
    assert.notEqual(s.historyWithheldBodyPending, s.historyWithheldBodyPaused, `${l} pending note identical to the paused note`);
    assert.notEqual(s.historyWithheldBodyUnconfirmed, s.historyWithheldBody, `${l} unconfirmed note identical to the end note`);
    assert.notEqual(s.historyWithheldBodyUnconfirmed, s.historyWithheldBodyPaused, `${l} unconfirmed note identical to the paused note`);
    assert.notEqual(s.historyWithheldBodyUnconfirmed, s.historyWithheldBodyPending, `${l} unconfirmed note identical to the pending note`);
    // The stale banner beside a CLOSED composer asks for the refresh alone (F2): a different, shorter sentence.
    assert.notEqual(s.staleBodyClosed, s.staleBody, `${l} staleBodyClosed identical to staleBody`);
    assert.ok(s.staleBodyClosed.length < s.staleBody.length, `${l} staleBodyClosed should drop the "before replying" clause`);
  }
  // English literals, so a reworded catalog cannot pass by accident.
  const en = states("en");
  assert.doesNotMatch(en.staleBodyClosed, /before replying/i);
  assert.match(en.staleBody, /before replying/i);
  assert.match(en.historyWithheldBodyPaused, /paused/i);
  assert.match(en.historyWithheldBodyPending, /invitation/i);
  // The neutral note names neither an end, nor a pause, nor an invitation — only that the history is unconfirmed.
  assert.doesNotMatch(en.historyWithheldBodyUnconfirmed, /ended|paused|invitation|revoked|expired/i);
  assert.match(en.historyWithheldBodyUnconfirmed, /couldn't confirm/i);
  // The three surfaces select the withheld body and the note's variant through the shared decoder, never a literal key.
  for (const rel of ["apps/web/src/components/parent/views/MessagesView.tsx", "apps/web/src/components/shell/RoleMessages.tsx", "apps/mobile/src/screens/Messages.tsx"]) {
    const src = read(rel);
    assert.match(src, /blockBodyKey\(blockedReason, withheld\)/, `${rel} selects the banner body on withheld`);
    // Fix-11 (verifier round-10 F1): the note's variant is picked from `blockedReason` — the SAME reason the
    // access banner (and the Expo hint) renders — never from a separate "withholding statement" that could be
    // the other server statement while a read and a refusal disagree.
    assert.match(src, /historyWithheldBodyKey\(blockedReason\)/, `${rel} selects the note from the banner's own reason`);
    assert.doesNotMatch(src, /withholdingStatement|withheldBy/, `${rel} still picks the note from a statement of its own`);
    assert.match(src, /blocked \? (t\("states\.staleBodyClosed"\)|ts\("staleBodyClosed"\)) : (t\("states\.staleBody"\)|ts\("staleBody"\))/, `${rel} stale banner copy follows the closed composer`);
    assert.doesNotMatch(src, /(states\.|ts\(")historyWithheldBody"\)/, `${rel} still renders the end note unconditionally`);
  }
});

test("the shared decoder's withheld selectors: the banner body key follows `withheld`, the note follows the banner's own block reason (fix-10, fix-11)", async () => {
  const mod = await import("../../../web/src/lib/messaging/threadAccess.ts");
  const { blockBodyKey, historyWithheldBodyKey } = mod;
  assert.equal(blockBodyKey("revoked", false), "revokedBody");
  assert.equal(blockBodyKey("revoked", true), "revokedBodyWithheld");
  assert.equal(blockBodyKey("expired", true), "expiredBodyWithheld");
  assert.equal(blockBodyKey("paused", true), "pausedBodyWithheld");
  assert.equal(blockBodyKey("pending", true), "pendingBodyWithheld");
  assert.equal(blockBodyKey("notPermitted", true), "notPermittedBodyWithheld");
  assert.equal(blockBodyKey("paused", false), "pausedBody");
  // The note takes the ThreadBlockReason the banner renders: an END (a person's decision, a date, the
  // absence-only fallback) → the end note; a PAUSE → the paused note; a waiting invitation → the pending note.
  assert.equal(historyWithheldBodyKey("revoked"), "historyWithheldBody");
  assert.equal(historyWithheldBodyKey("expired"), "historyWithheldBody");
  assert.equal(historyWithheldBodyKey("paused"), "historyWithheldBodyPaused");
  assert.equal(historyWithheldBodyKey("pending"), "historyWithheldBodyPending");
  // `notPermitted` names a CURRENT seat (comms-svc never withholds one), yet the note IS reachable under it —
  // `withheld` is the OR of the read path and the refusal (verifier round-11 F1) — so it, and a null reason, take
  // the neutral sentence: no end, no pause, no invitation is claimed for a seat the newest statement called current.
  assert.equal(historyWithheldBodyKey("notPermitted"), "historyWithheldBodyUnconfirmed");
  assert.equal(historyWithheldBodyKey(null), "historyWithheldBodyUnconfirmed");
  assert.equal(historyWithheldBodyKey(undefined), "historyWithheldBodyUnconfirmed");
  // Through the decoders the surfaces actually use — the refusal's reason while a `blocked` phase holds, else the
  // read path's — the note and the banner are one selection: a read that landed PAUSED-withheld during a send's
  // flight, answered by a 403 END, yields the END note under the END banner (verifier round-10 F1), and the
  // reverse race (an END-withheld read, a PAUSE refusal) the PAUSED note under the PAUSED banner.
  const absent = { state: "ended" as const, reason: "access_absent", historyWithheld: true };
  const paused = { state: "suspended" as const, reason: "access_suspended", historyWithheld: true };
  const bannerReason = (refusalCode: string | null, readPath: typeof absent | typeof paused) =>
    (refusalCode ? blockReasonForRefusal(refusalCode) : null) ?? blockReasonForAccess(readPath);
  assert.equal(historyWithheldBodyKey(bannerReason("access_absent", paused)), "historyWithheldBody");
  assert.equal(historyWithheldBodyKey(bannerReason("access_suspended", absent)), "historyWithheldBodyPaused");
  assert.equal(historyWithheldBodyKey(bannerReason(null, paused)), "historyWithheldBodyPaused");
  assert.equal(historyWithheldBodyKey(bannerReason(null, absent)), "historyWithheldBody");
  // Verifier round-11 F1: a PAUSED-withheld read during the send's flight, answered by `403 messaging_not_permitted`
  // (a CURRENT seat on the body) — the banner says not permitted, and the note beneath it neither ends nor pauses.
  assert.equal(historyWithheldBodyKey(bannerReason("messaging_not_permitted", paused)), "historyWithheldBodyUnconfirmed");
  assert.equal(historyWithheldBodyKey(bannerReason("messaging_not_permitted", absent)), "historyWithheldBodyUnconfirmed");
  // The inverted round-10 rule (read path first) is gone from the decoder: nothing exports it any more.
  assert.equal("withholdingStatement" in mod, false, "withholdingStatement must not come back");
});

test("a later END supersedes a transient / not-permitted refusal, by one shared rule on all three surfaces (fix-13 / verifier round-12 F1)", async () => {
  const mod = await import("../../../web/src/lib/messaging/threadAccess.ts");
  const { refusalYieldsToEnd, recordedEnd, endOutranksRefusal, endSupersedingRefusal } = mod;
  const revoked = { state: "ended" as const, reason: "access_revoked", visibleThrough: "2026-09-21T11:30:00.000Z" };
  const expired = { state: "ended" as const, reason: "access_expired", visibleThrough: "2026-09-21T11:30:00.000Z" };
  const absent = { state: "ended" as const, reason: "access_absent", historyWithheld: true };
  const paused = { state: "suspended" as const, reason: "access_suspended", visibleThrough: "2026-09-21T10:00:00.000Z" };
  const current = { state: "current" as const, reason: null };
  // Which refusals yield: a pause, a waiting invitation and a missing action are not ends; an end never yields.
  assert.equal(refusalYieldsToEnd("paused"), true);
  assert.equal(refusalYieldsToEnd("pending"), true);
  assert.equal(refusalYieldsToEnd("notPermitted"), true);
  assert.equal(refusalYieldsToEnd("revoked"), false);
  assert.equal(refusalYieldsToEnd("expired"), false);
  assert.equal(refusalYieldsToEnd(null), false);
  // A RECORDED end (comms-svc `recordAccessEnd`: revoked / expired) is immutable; an absence is not recorded.
  assert.equal(recordedEnd(revoked), true);
  assert.equal(recordedEnd(expired), true);
  assert.equal(recordedEnd(absent), false);
  assert.equal(recordedEnd(paused), false);
  assert.equal(recordedEnd(null), false);
  // A recorded end on the read path outranks a transient / not-permitted refusal whatever the order — and only those.
  assert.equal(endOutranksRefusal(revoked, "paused"), true);
  assert.equal(endOutranksRefusal(expired, "notPermitted"), true);
  assert.equal(endOutranksRefusal(absent, "paused"), false);
  assert.equal(endOutranksRefusal(revoked, "revoked"), false);
  assert.equal(endOutranksRefusal(current, "paused"), false);
  // The decision the surfaces make (read path, a row NEWER than the refusal, a read NEWER than the refusal):
  // (1) a recorded end on the read path → that end, regardless of order;
  assert.equal(endSupersedingRefusal("paused", revoked, null, null), revoked);
  assert.equal(endSupersedingRefusal("notPermitted", expired, null, null), expired);
  // (2) a newer row or read that says ended — an unrecorded absence included — row first, as `readPathAccess` weighs them;
  assert.equal(endSupersedingRefusal("pending", paused, absent, null), absent);
  assert.equal(endSupersedingRefusal("paused", paused, null, revoked), revoked);
  assert.equal(endSupersedingRefusal("paused", revoked, revoked, expired), revoked);
  // (3) the reverse race (verifier round-10): an absence that landed BEFORE the pause refusal is neither recorded nor
  //     newer (the callers pass it as null), so the pause — the newer statement — stands;
  assert.equal(endSupersedingRefusal("paused", absent, null, null), null);
  // (4) a newer statement that is not an end supersedes nothing here (the current-lift is the callers' own rule);
  assert.equal(endSupersedingRefusal("paused", paused, current, current), null);
  assert.equal(endSupersedingRefusal("paused", paused, paused, paused), null);
  // (5) an END refusal is immutable: no statement supersedes it.
  assert.equal(endSupersedingRefusal("revoked", current, current, current), null);
  assert.equal(endSupersedingRefusal("expired", revoked, absent, absent), null);
  // The three surfaces apply the rule in their lift effect, record the read the refusal arrived over beside the row,
  // and REPLACE the refusal with the end (same kind, the end's reason and `access`, the pin kept) rather than clearing it.
  for (const rel of ["apps/web/src/components/parent/views/MessagesView.tsx", "apps/web/src/components/shell/RoleMessages.tsx", "apps/mobile/src/screens/Messages.tsx"]) {
    const src = read(rel);
    assert.match(src, /endSupersedingRefusal\((phase|refusal)\.reason, readPath, laterRow, laterRead\)/, `${rel} applies the shared rule`);
    assert.match(src, /refusedRead\.current = latestRead(Ref)?\.current;/, `${rel} records the read the refusal arrived over`);
    assert.match(src, /kind: "blocked", reason: blockReasonForAccess\(end\) \?\? "expired", access: end, pinned: (phase|refusal)\.pinned/, `${rel} replaces the refusal with the end, pin kept`);
  }
});

test("the newest TRANSIENT statement replaces a held transient refusal by one shared rule, and a REPLACED refusal steals no keyboard, on all three surfaces (fix-14 / verifier round-13 F1, F2)", async () => {
  const mod = await import("../../../web/src/lib/messaging/threadAccess.ts");
  const { refusalOnTransientAxis, transientSupersedingRefusal } = mod;
  const paused = { state: "suspended" as const, reason: "access_suspended", visibleThrough: "2026-09-21T10:00:00.000Z" };
  const pausedLater = { state: "suspended" as const, reason: "access_suspended", visibleThrough: "2026-09-21T11:30:00.000Z" };
  const pending = { state: "pending" as const, reason: "access_pending", visibleThrough: "2026-09-21T10:00:00.000Z" };
  const revoked = { state: "ended" as const, reason: "access_revoked", visibleThrough: "2026-09-21T11:30:00.000Z" };
  const current = { state: "current" as const, reason: null };
  // The transient axis is a pause and a waiting invitation — never an end, never the action verdict.
  assert.equal(refusalOnTransientAxis("paused"), true);
  assert.equal(refusalOnTransientAxis("pending"), true);
  assert.equal(refusalOnTransientAxis("notPermitted"), false);
  assert.equal(refusalOnTransientAxis("revoked"), false);
  assert.equal(refusalOnTransientAxis("expired"), false);
  assert.equal(refusalOnTransientAxis(null), false);
  // (1) a newer row / read that says the OTHER transient state replaces the refusal — weighed as `readPathAccess` weighs
  //     them: on the transient axis the thread READ is the later statement and decides over the row, so a newer row
  //     saying the other state beside a newer read saying the refusal's own replaces nothing;
  assert.equal(transientSupersedingRefusal("pending", paused, null), paused);
  assert.equal(transientSupersedingRefusal("pending", null, paused), paused);
  assert.equal(transientSupersedingRefusal("paused", pending, null), pending);
  assert.equal(transientSupersedingRefusal("paused", paused, pending), pending);
  assert.equal(transientSupersedingRefusal("paused", pending, paused), null);
  assert.equal(transientSupersedingRefusal("pending", paused, pending), null);
  // (2) the SAME reason again replaces nothing — the refusal keeps its own `access` (its stamp), whatever the newer stamp;
  assert.equal(transientSupersedingRefusal("paused", pausedLater, pausedLater), null);
  assert.equal(transientSupersedingRefusal("pending", pending, null), null);
  // (3) a newer statement off the axis replaces nothing here — an end is `endSupersedingRefusal`'s, current is the lift's;
  assert.equal(transientSupersedingRefusal("paused", revoked, null), null);
  assert.equal(transientSupersedingRefusal("paused", current, current), null);
  assert.equal(transientSupersedingRefusal("pending", null, null), null);
  // (4) a not-permitted or END refusal is never on the axis.
  assert.equal(transientSupersedingRefusal("notPermitted", paused, paused), null);
  assert.equal(transientSupersedingRefusal("revoked", pending, pending), null);
  assert.equal(transientSupersedingRefusal("expired", paused, null), null);
  for (const rel of ["apps/web/src/components/parent/views/MessagesView.tsx", "apps/web/src/components/shell/RoleMessages.tsx", "apps/mobile/src/screens/Messages.tsx"]) {
    const src = read(rel);
    // F2: the rule runs after the END supersession and before the current-lift, re-records the refusal's row and read
    // from the latest refs (so the same statement cannot supersede twice) and replaces the phase with the newer statement.
    const endAt = src.indexOf("endSupersedingRefusal(");
    const nextAt = src.indexOf("transientSupersedingRefusal(");
    const liftAt = src.indexOf('convo.access?.state !== "current"');
    assert.ok(endAt > 0 && nextAt > endAt && liftAt > nextAt, `${rel}: end → other transient state → current, in that order`);
    assert.match(src, /transientSupersedingRefusal\((phase|refusal)\.reason, laterRow, laterRead\)/, `${rel} applies the shared rule`);
    assert.match(src, /refusedRow\.current = latestRow\.current;\s*\n\s*refusedRead\.current = latestRead(Ref)?\.current;\s*\n\s*set(Phase|Refusal)\(\{ kind: "blocked", reason: blockReasonForAccess\(next\) \?\? (phase|refusal)\.reason, access: next, pinned: (phase|refusal)\.pinned \}\)/, `${rel} re-records the refs and replaces the refusal with the newer transient statement, pin kept`);
    // F1: a `blocked` phase following a `blocked` phase is a REPLACEMENT, not a fresh refusal, and moves the keyboard only
    // when it is still where this code parked it (or nowhere) — never out of a control the reader chose.
    if (rel.endsWith("Messages.tsx") && rel.startsWith("apps/mobile")) {
      assert.match(src, /const replaced = prev\?\.kind === "blocked" && refusal\.kind === "blocked";\s*\n\s*if \(replaced && !bannerHadFocus\.current\) return;/, `${rel}: a replacement re-announces the access banner only when this code last put the focus there`);
    } else {
      assert.match(src, /if \(prev\?\.kind !== "blocked"\) parkOnBanner\(\);\s*\n\s*else \{\s*\n\s*const active = document\.activeElement;\s*\n\s*if \(!active \|\| active === document\.body \|\| active === bannerRef\.current\) parkOnBanner\(\);/, `${rel}: a replacement re-parks only when the keyboard is on the banner or nowhere`);
    }
  }
});

test("a later ROW of the other transient kind beside a later read that says current follows the row, and the web list panes render from what is HELD (fix-15 / verifier round-14 F1, F2)", async () => {
  const mod = await import("../../../web/src/lib/messaging/threadAccess.ts");
  const { transientSupersedingRefusal } = mod;
  const paused = { state: "suspended" as const, reason: "access_suspended", visibleThrough: "2026-09-21T10:00:00.000Z" };
  const pausedLater = { state: "suspended" as const, reason: "access_suspended", visibleThrough: "2026-09-21T11:30:00.000Z" };
  const pending = { state: "pending" as const, reason: "access_pending", visibleThrough: "2026-09-21T10:00:00.000Z" };
  const pendingLater = { state: "pending" as const, reason: "access_pending", visibleThrough: "2026-09-21T11:30:00.000Z" };
  const revoked = { state: "ended" as const, reason: "access_revoked", visibleThrough: "2026-09-21T11:30:00.000Z" };
  const current = { state: "current" as const, reason: null };
  // (1) the weighed statement is `current` (the read, the later statement, is off the axis) but the newer ROW names the
  //     OTHER transient state: the row is followed — it is the statement the badge shows and the current-lift keys on.
  assert.equal(transientSupersedingRefusal("paused", pendingLater, current), pendingLater);
  assert.equal(transientSupersedingRefusal("pending", pausedLater, current), pausedLater);
  // (2) a newer row of the SAME kind beside a current read replaces nothing (the refusal keeps its own stamp) …
  assert.equal(transientSupersedingRefusal("paused", pausedLater, current), null);
  assert.equal(transientSupersedingRefusal("pending", pendingLater, current), null);
  // … a current read over an UNCHANGED row (passed as null) is the current-lift's to weigh, not this rule's …
  assert.equal(transientSupersedingRefusal("paused", null, current), null);
  assert.equal(transientSupersedingRefusal("pending", null, current), null);
  // … and a current row beside a current read is the lift's too.
  assert.equal(transientSupersedingRefusal("paused", current, current), null);
  // (3) the read still decides when it is ON the axis: a newer row of the other kind beside a newer read of the refusal's
  //     own kind replaces nothing (the fix-14 rule, unchanged), and an END on the row is never this rule's.
  assert.equal(transientSupersedingRefusal("paused", pending, paused), null);
  assert.equal(transientSupersedingRefusal("paused", revoked, current), null);
  assert.equal(transientSupersedingRefusal("pending", revoked, current), null);
  // (4) a not-permitted or END refusal is never on the axis, whatever the row says beside a current read.
  assert.equal(transientSupersedingRefusal("notPermitted", pausedLater, current), null);
  assert.equal(transientSupersedingRefusal("revoked", pendingLater, current), null);
  // F2: both web list panes render the rows from what is HELD (`listHeld`), spin / error only with nothing held, and keep
  // the stale banner while the reload it launched is in flight (`listReloading`), so a Refresh over a FAILED list read
  // never unmounts a held row (or the Refresh button) under the keyboard.
  for (const rel of ["apps/web/src/components/parent/views/MessagesView.tsx", "apps/web/src/components/shell/RoleMessages.tsx"]) {
    const src = read(rel);
    assert.match(src, /const listHeld = held !== undefined;/, `${rel} derives listHeld from the stale fallback's held payload`);
    assert.match(src, /const listReloading = convos\.status === "loading" && listHeld;/, `${rel} knows a reload over a held list`);
    assert.match(src, /\{\(listStale \|\| listReloading\) && \(/, `${rel} keeps the stale banner through the reload it launched`);
    assert.match(src, /convos\.status === "loading" && !listHeld/, `${rel} spins only with nothing held`);
    assert.match(src, /convos\.status === "error" && !listHeld/, `${rel} shows the error state only with nothing held`);
    assert.doesNotMatch(src, /\{convos\.status === "loading" && [<(]/, `${rel} has no status-keyed spinner left`);
    assert.doesNotMatch(src, /\(convos\.status === "success" \|\| listStale\)/, `${rel} no longer keys the rows on the stale flag`);
  }
  assert.match(read("apps/web/src/components/parent/views/MessagesView.tsx"), /\(convos\.status === "success" \|\| listHeld\) &&/, "the parent list pane renders the rows from what is held");
  assert.match(read("apps/web/src/components/shell/RoleMessages.tsx"), /const listReady = convos\.status === "success" \|\| listHeld;/, "the role list pane renders the rows from what is held");
});

test("a newer ROW that says current is never consumed by the transient replacement, the lift issues no second re-read beside the reconcile's, and both web list panes hand a keyboard the stale banner's successful Refresh dropped to the list container (fix-16 / verifier round-15 F1, F2)", async () => {
  const mod = await import("../../../web/src/lib/messaging/threadAccess.ts");
  const { transientSupersedingRefusal } = mod;
  const paused = { state: "suspended" as const, reason: "access_suspended", visibleThrough: "2026-09-21T10:00:00.000Z" };
  const pausedLater = { state: "suspended" as const, reason: "access_suspended", visibleThrough: "2026-09-21T11:30:00.000Z" };
  const pending = { state: "pending" as const, reason: "access_pending", visibleThrough: "2026-09-21T10:00:00.000Z" };
  const pendingLater = { state: "pending" as const, reason: "access_pending", visibleThrough: "2026-09-21T11:30:00.000Z" };
  const current = { state: "current" as const, reason: null };
  // F1 (1): a newer row that says CURRENT beside a newer read of the other kind is the current-lift's (it keys on the
  //     row) — the replacement never consumes that row; the read path then decides the composer from the read alone.
  assert.equal(transientSupersedingRefusal("paused", current, pendingLater), null);
  assert.equal(transientSupersedingRefusal("pending", current, pausedLater), null);
  assert.equal(transientSupersedingRefusal("paused", current, pausedLater), null);
  assert.equal(transientSupersedingRefusal("paused", current, null), null);
  // (2) unchanged (fix-14 / fix-15): the read ALONE landing the other kind over an unchanged row replaces; row + read both
  //     the other kind replace; a row of the other kind beside a current read follows the row; the read on the axis decides.
  assert.equal(transientSupersedingRefusal("paused", null, pendingLater), pendingLater);
  assert.equal(transientSupersedingRefusal("pending", null, pausedLater), pausedLater);
  assert.equal(transientSupersedingRefusal("paused", pendingLater, pendingLater), pendingLater);
  assert.equal(transientSupersedingRefusal("paused", pendingLater, current), pendingLater);
  assert.equal(transientSupersedingRefusal("paused", pending, paused), null);
  assert.equal(transientSupersedingRefusal("paused", paused, pending), pending);
  // F1 (3): the three surfaces' lift re-reads the transcript only when the reconcile effect has not already re-read it
  //     for this very row payload (one thread re-read per row payload, never a second one that would abort the first).
  for (const rel of ["apps/web/src/components/parent/views/MessagesView.tsx", "apps/web/src/components/shell/RoleMessages.tsx", "apps/mobile/src/screens/Messages.tsx"]) {
    const src = read(rel);
    const liftAt = src.indexOf('if (convo.access?.state !== "current") return;');
    assert.ok(liftAt > 0, `${rel} has the current-lift`);
    const after = src.slice(liftAt, liftAt + 900);
    assert.match(after, /if \(reconciledRow\.current !== convo\) reload(Messages|Read)\(\);/, `${rel}: the lift re-reads only when the reconcile effect has not, for this row`);
    assert.ok(src.indexOf("const reconciledRow = React.useRef<Conversation | null>(null);") < liftAt, `${rel}: reconciledRow is declared before the lift`);
  }
  assert.match(read("apps/web/src/lib/messaging/threadAccess.ts"), /if \(laterRow\?\.state === "current"\) return null;/, "the decoder leaves a newer current row to the lift");
  // F2: both web list panes note a keyboard dropped by the stale banner's SUCCESSFUL reload and, one commit later (after the
  //     thread pane's own handoffs), give it to the list container when it still sits on <body>; the role list container
  //     is focusable and named like the parent one.
  for (const rel of ["apps/web/src/components/parent/views/MessagesView.tsx", "apps/web/src/components/shell/RoleMessages.tsx"]) {
    const src = read(rel);
    assert.match(src, /const staleShown = listStale \|\| listReloading;/, `${rel} watches the stale banner`);
    assert.match(src, /if \(!was \|\| staleShown\) return;\s*\n\s*if \(document\.activeElement !== document\.body\) return;\s*\n\s*setReloadDrop\(\(n\) => n \+ 1\);/, `${rel} notes the drop only on the banner leaving with the keyboard on <body>`);
    assert.match(src, /if \(reloadDrop === 0\) return;\s*\n\s*if \(document\.activeElement !== document\.body\) return;\s*\n\s*listRef\.current\?\.focus\(\);/, `${rel} hands the keyboard to the list container one commit later, only when nobody took it`);
    assert.match(src, /ref=\{listRef\}\s*\n\s*tabIndex=\{-1\}\s*\n\s*aria-label=\{t\("scope\.listLabel"\)\}/, `${rel} list container is focusable and named`);
  }
});
