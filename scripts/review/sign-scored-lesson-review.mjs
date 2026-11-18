#!/usr/bin/env node
/**
 * Record ONE reviewer's decision on ONE scored lesson, from a terminal.
 *
 *   node scripts/review/sign-scored-lesson-review.mjs            sign a decision
 *   node scripts/review/sign-scored-lesson-review.mjs --status   read what is on record (changes nothing)
 *   node scripts/review/sign-scored-lesson-review.mjs --dry-run  every step except the send
 *   node scripts/review/sign-scored-lesson-review.mjs --export --environment <name>
 *                                                                write what is on record to the work order's input
 *
 * What it is. A front end to the existing review route
 * (`POST /api/learning/content-reviews`). The route accepts a decision only
 * from a signed-in platform admin, binds it to the lesson's current version
 * and digest, and writes the audit event. This script adds nothing to that
 * record and bypasses none of it.
 *
 * What it never does. It supplies no reviewer, no qualification, no decision
 * and no date: every one of those is typed by the person at the keyboard,
 * and nothing is sent until that person types SIGN. It holds no credential:
 * the admin's access token comes from `AIVO_ADMIN_TOKEN` or a hidden prompt
 * and is never written anywhere.
 *
 * Two checks before a decision can be sent:
 *   - the environment's digest for the lesson equals the digest in this
 *     checkout's review packet, so the wording the reviewer read is the
 *     wording that will be served;
 *   - the person types the first eight characters of the fingerprint printed
 *     on the reviewer's packet page.
 *
 * `--export` reads the same status route and writes
 * `docs/curriculum/k12-7/scored-lesson-review-record.json`, the one file
 * through which a recorded review reaches the objective work order. It
 * carries versions, digests, groups and dates, and no reviewer name or id.
 * An export from a loopback address is marked `local`, which the work order
 * does not count: only a deployed environment's record is a review of record.
 *
 * Environment: AIVO_API_URL (base URL of the API that fronts learning-svc),
 * AIVO_ADMIN_TOKEN (the platform admin's own access token). Node 20 or later,
 * no dependencies.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline";
import { SCORED_REVIEW_RECORD_KIND as RECORD_KIND, SCORED_REVIEW_RECORD_PATH as RECORD_PATH } from "../curriculum/k12-7-delivery.mjs";

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const PACKET = "docs/learning-experience/content-review-packet.md";
const KIND = "scored_lesson_forms";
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

/** A request id the route accepts: one per reviewer, lesson version, decision and day. */
export function clientRequestIdFor({ key, version, reviewerId, decision, day }) {
  const who = reviewerId.trim().toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48);
  return `review-${key}-v${version}-${who}-${decision === "approved" ? "approved" : "changes"}-${day.replaceAll("-", "")}`.slice(0, 128);
}

/** The instant sent as `reviewedAt`: now for today, noon UTC for an earlier day. Never the future. */
export function reviewedAtFor(day, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const local = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  if (day === local) return now.toISOString();
  const at = new Date(`${day}T12:00:00Z`);
  if (!Number.isFinite(at.getTime()) || at.getTime() > now.getTime()) return null;
  return at.toISOString();
}

/** The body for the review route. Every reviewer field comes from `typed`; nothing is filled in. */
export function buildReviewPayload(item, typed) {
  const day = typed.day;
  return {
    clientRequestId: clientRequestIdFor({ key: item.key, version: item.version, reviewerId: typed.reviewerId, decision: typed.decision, day }),
    contentKind: item.kind,
    contentKey: item.key,
    contentVersion: item.version,
    contentDigest: item.digest,
    reviewer: { id: typed.reviewerId.trim(), name: typed.reviewerName.trim(), qualification: typed.qualification, qualificationDetail: typed.qualificationDetail.trim() },
    decision: typed.decision,
    ...(typed.notes?.trim() ? { notes: typed.notes.trim() } : {}),
    ...(typed.standardsChecked?.length ? { standardsChecked: typed.standardsChecked } : {}),
    reviewedAt: typed.reviewedAt,
  };
}

/** What the reviewer registry still lacks for this reviewer to satisfy a subject group. Null when nothing is missing. */
export function registrationGap(existing, { qualification, subjectKey }) {
  if (!subjectKey) return null;
  const subjects = Array.isArray(existing?.subjectKeys) ? existing.subjectKeys : [];
  const quals = Array.isArray(existing?.qualifications) ? existing.qualifications : [];
  if (existing && existing.active !== false && subjects.includes(subjectKey) && quals.includes(qualification)) return null;
  return {
    reason: !existing ? "not registered" : existing.active === false ? "registered but inactive" : !subjects.includes(subjectKey) ? `not registered for ${subjectKey}` : `not registered as ${qualification}`,
    subjectKeys: [...new Set([...subjects, subjectKey])],
    qualifications: [...new Set([...quals, qualification])],
  };
}

/** One line per lesson: what is on record for its current digest. */
export function describeState(item) {
  const r = item.review ?? {};
  const groups = (item.requiredGroups ?? []).map((g) => `${g.id}: ${(r.satisfiedGroups ?? []).includes(g.id) ? "approved" : "not on record"}`).join("; ");
  const changes = (r.changesRequested ?? []).length;
  return `${r.status === "reviewed" ? "REVIEWED" : "pending"} (${groups}${changes ? `; ${changes} change request${changes === 1 ? "" : "s"} open` : ""})`;
}

/** True for an address on this machine: a record from one is never a review of record. */
export function isLoopback(base) {
  try {
    const host = new URL(base).hostname.replace(/^\[|\]$/g, "");
    return host === "localhost" || host === "::1" || host === "0.0.0.0" || /^127\./.test(host);
  } catch {
    return true;
  }
}

/**
 * The exported record: what the environment's review table derives for each
 * scored lesson's current digest. No reviewer name or id leaves the
 * environment; an approval is listed by qualification and date only.
 */
export function buildReviewRecord(lessons, { environment, base, exportedAt }) {
  return {
    kind: RECORD_KIND,
    statement:
      "Exported from the review status route of the named environment. It reports what human reviewers recorded there; it is not itself a review, and editing it by hand records nothing. " +
      "The work order counts a lesson as reviewed only when this record is from a deployed environment and names the lesson's current version and digest.",
    source: { environment, class: isLoopback(base) ? "local" : "deployed", exportedAt, exportedBy: "scripts/review/sign-scored-lesson-review.mjs --export" },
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

async function ask(question, { validate = () => null, hidden = false } = {}) {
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
    const value = line.trim();
    const problem = validate(value);
    if (!problem) return value;
    console.log(`  ${problem}`);
  }
}

const say = (text = "") => console.log(text);

async function api(base, token, method, path, body) {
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
  const r = await api(base, token, "GET", "/api/learning/content-reviews/items");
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
  say("A decision is recorded only when the person at this keyboard types SIGN. Nothing here fills in a reviewer or a decision.");
  say();
  const base = (process.env.AIVO_API_URL || (await ask("API base URL of the environment (for example https://api.example.org):", { validate: (v) => (/^https?:\/\/\S+$/.test(v) ? null : "enter a full URL starting with http:// or https://") }))).replace(/\/+$/, "");
  const token = process.env.AIVO_ADMIN_TOKEN || (await ask("Your platform-admin access token (hidden):", { hidden: true, validate: (v) => (v.length >= 20 ? null : "paste the access token") }));

  const lessons = await loadLessons(base, token);
  if (!lessons.length) throw new Error("this environment lists no scored lessons for review. Its build predates them, so nothing can be signed there yet.");

  say();
  say(`Environment: ${base}`);
  lessons.forEach((l, i) => {
    const p = packet.get(l.key);
    say(`  ${i + 1}. ${l.key} v${l.version}  fingerprint ${l.digest.slice(0, 16)}…  ${describeState(l)}`);
    say(`     ${l.title}`);
    say(`     packet: ${p ? `item ${p.number} of ${PACKET}${p.digest === l.digest && p.version === l.version ? "" : "  (DIFFERENT CONTENT from this environment)"}` : `not in this checkout's ${PACKET}`}`);
  });
  if (EXPORT) {
    const environment = argValue("--environment");
    if (!environment || !/^[A-Za-z0-9][A-Za-z0-9._-]{1,62}$/.test(environment)) throw new Error("name the environment the record comes from: --export --environment <name> (letters, digits, dot, dash, underscore)");
    const out = argValue("--out");
    const target = out ? (isAbsolute(out) ? out : join(process.cwd(), out)) : join(REPO_ROOT, RECORD_PATH);
    const record = buildReviewRecord(lessons, { environment, base, exportedAt: new Date().toISOString() });
    writeFileSync(target, `${JSON.stringify(record, null, 2)}\n`);
    say();
    say(`Wrote ${out ? target : RECORD_PATH} (environment ${environment}, class ${record.source.class}).`);
    if (record.source.class !== "deployed") say("This address is on this machine, so the record is marked local and the work order will not count it.");
    else say("Regenerate the work order (pnpm k12:work-order) and commit both files.");
    return;
  }
  if (STATUS_ONLY) return;

  say();
  const pick = await ask(`Which lesson is being signed? [1-${lessons.length}]`, { validate: (v) => (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= lessons.length ? null : "enter the number of a lesson above") });
  const lesson = lessons[Number(pick) - 1];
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
  const groupPick = await ask(`Which of these is the reviewer signing as? [1-${groups.length}]`, { validate: (v) => (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= groups.length ? null : "enter the number of a role above") });
  const group = groups[Number(groupPick) - 1];

  say();
  say("Enter the reviewer's details exactly as on the signed sign-off table.");
  const reviewerId = await ask("Reviewer id (work email or SSO id):", { validate: (v) => (v.length >= 3 && v.length <= 255 ? null : "3 to 255 characters") });
  const reviewerName = await ask("Reviewer full name:", { validate: (v) => (v.length >= 1 && v.length <= 200 ? null : "1 to 200 characters") });
  const qualification = await ask(`Qualification code [${group.anyOf.join(" | ")}]:`, { validate: (v) => (group.anyOf.includes(v) ? null : `type one of: ${group.anyOf.join(", ")}`) });
  const qualificationDetail = await ask("Qualification detail (subject, grade band, licence or registration):", { validate: (v) => (v.length >= 3 && v.length <= 300 ? null : "3 to 300 characters") });
  const decision = await ask("Decision, typed in full [approved | changes_requested]:", { validate: (v) => (v === "approved" || v === "changes_requested" ? null : "type approved or changes_requested") });
  const notes = await ask(decision === "changes_requested" ? "Notes (required: what must change):" : "Notes (optional, Enter to skip):", { validate: (v) => (v.length > 2000 ? "at most 2000 characters" : decision === "changes_requested" && !v ? "a change request needs notes" : null) });
  const standards = await ask("Standards the reviewer checked, comma separated (optional, Enter to skip):", { validate: (v) => (v.split(",").some((s) => s.trim().length > 80) ? "each code is at most 80 characters" : null) });
  let reviewedAt = null;
  const day = await ask("Date the reviewer signed (YYYY-MM-DD):", {
    validate: (v) => {
      reviewedAt = reviewedAtFor(v);
      return reviewedAt ? null : "enter a date as YYYY-MM-DD, today or earlier";
    },
  });
  await ask(`Fingerprint check. Type the first 8 characters of the fingerprint printed under item ${p.number} on the reviewer's packet page:`, {
    validate: (v) => (v.toLowerCase() === lesson.digest.slice(0, 8) ? null : "that is not this version's fingerprint. If the reviewer's page shows something else, they read a different version: stop here (Ctrl+C)."),
  });

  const payload = buildReviewPayload(lesson, { reviewerId, reviewerName, qualification, qualificationDetail, decision, notes, standardsChecked: standards.split(",").map((s) => s.trim()).filter(Boolean), day, reviewedAt });

  // A subject group counts an approval only from a reviewer registered for the subject.
  let registration = null;
  if (group.subjectKey) {
    const list = await api(base, token, "GET", "/api/learning/content-reviewers");
    if (list.status !== 200) throw new Error(`could not read the reviewer registry: ${refusal(list)}`);
    const existing = (list.json?.reviewers ?? []).find((r) => r.reviewerId === payload.reviewer.id) ?? null;
    const gap = registrationGap(existing, { qualification, subjectKey: group.subjectKey });
    if (gap) {
      registration = {
        reviewerId: payload.reviewer.id,
        reviewerName: existing?.reviewerName ?? payload.reviewer.name,
        qualifications: gap.qualifications,
        qualificationDetail: existing?.qualificationDetail ?? payload.reviewer.qualificationDetail,
        subjectKeys: gap.subjectKeys,
        ...(existing?.maxOpenAssignments ? { maxOpenAssignments: existing.maxOpenAssignments } : {}),
        ...(existing?.contactEmail ? { contactEmail: existing.contactEmail } : {}),
      };
      say();
      say(`${payload.reviewer.name} is ${gap.reason} in the reviewer registry. This role counts an approval only from a reviewer registered for "${group.subjectKey}".`);
      say(`Registering would record: qualifications ${gap.qualifications.join(", ")}; subjects ${gap.subjectKeys.join(", ")}.`);
      const go = await ask("Type REGISTER to register this reviewer for the subject, or Enter to continue without (the approval will then not count for this role):", { validate: (v) => (v === "" || v === "REGISTER" ? null : "type REGISTER or press Enter") });
      if (go !== "REGISTER") registration = null;
    }
  }

  say();
  say("About to record:");
  say(`  lesson        ${payload.contentKey} v${payload.contentVersion}`);
  say(`  fingerprint   ${payload.contentDigest}`);
  say(`  signing as    ${group.label}`);
  say(`  reviewer      ${payload.reviewer.name} <${payload.reviewer.id}>`);
  say(`  qualification ${payload.reviewer.qualification}: ${payload.reviewer.qualificationDetail}`);
  say(`  decision      ${payload.decision}`);
  if (payload.notes) say(`  notes         ${payload.notes}`);
  if (payload.standardsChecked) say(`  standards     ${payload.standardsChecked.join(", ")}`);
  say(`  signed on     ${day}`);
  if (registration) say(`  and register  ${registration.reviewerId} for ${registration.subjectKeys.join(", ")}`);
  say();
  if (DRY_RUN) {
    say("Dry run: nothing was sent. The request would be:");
    say(JSON.stringify(payload, null, 2));
    return;
  }
  const sign = await ask("Type SIGN to record this decision under your platform-admin account, or anything else to stop:");
  if (sign !== "SIGN") {
    say("Stopped. Nothing was sent.");
    return;
  }

  if (registration) {
    const reg = await api(base, token, "POST", "/api/learning/content-reviewers", registration);
    if (reg.status !== 201 && reg.status !== 200) throw new Error(`the reviewer was not registered (${refusal(reg)}), so the decision was not sent.`);
    say(`Registered ${registration.reviewerId}.`);
  }
  const sent = await api(base, token, "POST", "/api/learning/content-reviews", payload);
  if (sent.status === 409 && codeOf(sent) === "review_digest_mismatch") throw new Error("the content changed while you were signing (409 review_digest_mismatch). Nothing was recorded. The reviewer must read the current wording.");
  if (sent.status === 409 && codeOf(sent) === "assignment_held_by_other") throw new Error("this review is leased to another reviewer in the review queue (409 assignment_held_by_other). Nothing was recorded. Release the lease in the queue, then run this again.");
  if (sent.status === 409 && codeOf(sent) === "idempotency_key_conflict") throw new Error("a different decision from this reviewer for this lesson was already recorded today under the same request id (409). Nothing was recorded.");
  if (sent.status < 200 || sent.status >= 300) throw new Error(`the decision was not recorded: ${refusal(sent)}${sent.json?.fields ? ` (fields: ${sent.json.fields.join(", ")})` : ""}`);
  say(`Recorded${sent.json?.replayed ? " (this exact decision was already on record)" : ""}.`);

  const after = (await loadLessons(base, token)).find((l) => l.key === lesson.key);
  say();
  say(`${lesson.key} v${lesson.version}: ${after ? describeState(after) : "state could not be read back"}`);
  if (after?.review?.status === "reviewed") {
    say("Both roles have approved this exact version. With the scored-lessons gate open for a tenant, the lesson is served as scored evidence there.");
  } else if (after) {
    const missing = (after.review?.missingGroups ?? []).map((id) => groups.find((g) => g.id === id)?.label ?? id);
    if (missing.length) say(`Still needed: ${missing.join("; ")}. Run this again for that reviewer.`);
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
