import { enqueuePreparationReadyCheck } from "./prelearner-ready-event.js";
import { createHash, randomUUID, randomBytes } from "node:crypto";
import { sql, type SQL } from "drizzle-orm";
import {
  activityFor,
  buildPlan,
  canStart,
  evaluateOption,
  instrumentVersionFor,
  receiptMatches,
  sameRequest,
  sameScope,
  submissionAnswers,
  validateAnswers,
  type Board,
  type Receipt,
  type ReceiptRef,
  type RequestScope,
  type Scope,
  type Task,
  type AdultRole,
  type RequestRow,
  type Source,
  type CorrectionHistory,
} from "@aivo/prelearner/domain";
import type { RoleAssessmentAnswers } from "@aivo/prelearner/constructs";
import { scopePreparationPolicy } from "./prelearner-policy.js";
import {
  hasActiveGuardianConsent,
  loadBaselineReadiness,
} from "./baseline-readiness.js";
import {
  assertConsentForCollection,
  GuardianConsentNotEffectiveError,
} from "./baseline-run-state.js";
import {
  accountActive,
  childFor,
  conflict,
  eligibleFor,
  eligiblePeople,
  forbidden,
  gradeBand,
  invalid,
  isLearner,
  mayCreate,
  object,
  person,
  preparationPorts,
  scopeOf,
  unavailable,
  uuid,
  type Actor,
  type Child,
  type PreparationPorts,
} from "./prelearner-authority.js";

interface Cycle {
  id: string;
  tenant_id: string;
  learner_id: string;
  source: Source;
  coordinator_id: string;
  version: number;
  started_at: Date | string | null;
  manifest: ReceiptRef[] | null;
}
interface Row {
  id: string;
  cycle_id: string;
  respondent_id: string;
  role: AdultRole;
  is_self: boolean;
  status: RequestRow["status"];
  revision: number;
  link_version: number;
  consented_at: Date | string | null;
  events: RequestRow["events"];
}
export interface PreparedStart {
  scope: Scope;
  receipts: Receipt[];
  version: number;
  frozen: boolean;
}
export async function rows<T>(db: any, q: SQL): Promise<T[]> {
  const result = await db.execute(q);
  return Array.isArray(result) ? result : result.rows;
}
const iso = (t: Date | string) => new Date(t).toISOString();
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
function requestScope(c: Cycle, r: Row): RequestScope {
  return {
    ...scopeOf(c),
    requestId: r.id,
    respondentId: r.respondent_id,
    role: r.role,
    revision: r.revision,
  };
}
function brief(r: Receipt): ReceiptRef {
  const { answers: _answers, respondentName: _name, ...ref } = r;
  return ref;
}
function hasScope(value: unknown): value is Scope {
  return (
    object(value) &&
    uuid(value.tenantId) &&
    uuid(value.learnerId) &&
    uuid(value.cycleId) &&
    (value.source === "family" || value.source === "district")
  );
}
function hasRequest(value: unknown): value is RequestScope {
  return (
    hasScope(value) &&
    "requestId" in value &&
    uuid(value.requestId) &&
    "respondentId" in value &&
    uuid(value.respondentId) &&
    "revision" in value &&
    Number.isSafeInteger(value.revision) &&
    "role" in value
  );
}
export async function cycle(db: any, s: Scope): Promise<Cycle> {
  if (!hasScope(s)) throw forbidden();
  const [c] = await rows<Cycle>(
    db,
    sql`SELECT * FROM prelearner_cycles WHERE id=${s.cycleId} AND tenant_id=${s.tenantId} AND learner_id=${s.learnerId} AND source=${s.source} AND archived_at IS NULL FOR UPDATE`,
  );
  if (!c) throw forbidden();
  return c;
}
const requestStatus = sql`CASE WHEN status IN ('requested','draft') AND expires_at IS NOT NULL AND expires_at<=now() THEN 'expired' ELSE status END AS status`;
async function row(db: any, c: Cycle, id: string): Promise<Row> {
  if (!uuid(id)) throw forbidden();
  const [r] = await rows<Row>(
    db,
    sql`SELECT *,${requestStatus} FROM prelearner_requests WHERE id=${id} AND cycle_id=${c.id}`,
  );
  if (!r) throw forbidden();
  return r;
}
async function owner(
  db: any,
  c: Cycle,
  child: Child,
  a: Actor,
  ports: PreparationPorts,
) {
  return (
    a.tenantId === c.tenant_id &&
    c.coordinator_id === a.sub &&
    (await eligibleFor(
      db,
      child,
      a.sub,
      c.source === "family" ? "primary" : "teacher",
      c.source,
      ports,
    ))
  );
}
async function participant(
  db: any,
  c: Cycle,
  r: Row,
  child: Child,
  a: Actor,
  ports: PreparationPorts,
) {
  if (
    a.tenantId !== c.tenant_id ||
    a.sub !== r.respondent_id ||
    r.status === "revoked" ||
    !(await eligibleFor(db, child, a.sub, r.role, c.source, ports))
  )
    throw forbidden();
}
/** Recheck source authority in addition to the existing scored-run capability. */
export async function mayUseScopedRun(
  db: any,
  a: Actor,
  child: Child,
  pin: Scope,
  ports: PreparationPorts = preparationPorts,
) {
  if (
    !hasScope(pin) ||
    pin.tenantId !== a.tenantId ||
    pin.tenantId !== child.tenantId ||
    pin.learnerId !== child.id
  )
    return false;
  if (isLearner(a, child)) return accountActive(db, a.sub, false);
  if (pin.source === "family")
    return (
      (await eligibleFor(db, child, a.sub, "primary", "family", ports)) ||
      (await eligibleFor(db, child, a.sub, "second", "family", ports))
    );
  return await eligibleFor(db, child, a.sub, "teacher", "district", ports);
}
export async function currentReceipts(db: any, c: Cycle): Promise<Receipt[]> {
  return (
    await rows<{ receipt: Receipt }>(
      db,
      sql`SELECT s.receipt FROM prelearner_receipts s JOIN prelearner_requests r ON r.id=s.request_id AND r.cycle_id=s.cycle_id AND r.revision=s.revision WHERE r.cycle_id=${c.id} AND r.status='submitted' ORDER BY r.id`,
    )
  ).map((x) => x.receipt);
}
async function frozenReceipts(db: any, c: Cycle): Promise<Receipt[]> {
  if (!Array.isArray(c.manifest) || !c.manifest.length)
    throw conflict("Discovery is getting ready.");
  const all = await rows<{ receipt: Receipt }>(
    db,
    sql`SELECT receipt FROM prelearner_receipts WHERE cycle_id=${c.id}`,
  );
  return c.manifest.map((ref) => {
    const match = all.find(
      (x) => x.receipt.submissionId === ref.submissionId,
    )?.receipt;
    if (!sameScope(scopeOf(c), ref) || !match || !receiptMatches(ref, match))
      throw conflict("Discovery is getting ready.");
    return match;
  });
}
export async function boardFor(
  db: any,
  c: Cycle,
  child: Child,
  ports: PreparationPorts,
  includePeople: boolean,
  authorized: boolean,
): Promise<Board> {
  const records = await rows<Row>(
    db,
    sql`SELECT *,${requestStatus} FROM prelearner_requests WHERE cycle_id=${c.id} ORDER BY is_self DESC,updated_at,id`,
  );
  const receipts = new Map(
    (await currentReceipts(db, c)).map((v) => [v.requestId, v]),
  );
  const requests: RequestRow[] = [];
  for (const r of records) {
    const receipt = receipts.get(r.id);
    const p = includePeople
      ? await person(db, r.respondent_id, r.role)
      : { id: r.respondent_id, role: r.role, name: "" };
    requests.push({
      ...requestScope(c, r),
      person: p,
      self: r.is_self,
      status: r.status,
      linkVersion: r.link_version,
      accessLost:
        includePeople &&
        !(await eligibleFor(
          db,
          child,
          r.respondent_id,
          r.role,
          c.source,
          ports,
        )),
      receipt: receipt ? brief(receipt) : null,
      events: r.events,
    });
  }
  return {
    ...scopeOf(c),
    learnerName: child.name,
    gradeLabel: child.gradeLevel ?? undefined,
    ageBand: gradeBand(child.gradeLevel),
    sourceName: c.source === "family" ? "Family account" : "School account",
    coordinatorId: c.coordinator_id,
    collectionAuthorized: authorized,
    started: !!c.started_at,
    version: c.version,
    requests,
    eligible:
      includePeople && authorized
        ? await eligiblePeople(db, child, c.source, ports)
        : [],
  };
}
async function history(
  db: any,
  c: Cycle,
  r: Row,
  name: string,
): Promise<CorrectionHistory> {
  const prior = await rows<{ receipt: Receipt }>(
    db,
    sql`SELECT receipt FROM prelearner_receipts WHERE cycle_id=${c.id} AND request_id=${r.id} AND revision<${r.revision} ORDER BY revision`,
  );
  const notes = await rows<{ created_at: string; note: string }>(
    db,
    sql`SELECT created_at,note FROM prelearner_followups WHERE request_id=${r.id} ORDER BY created_at,id`,
  );
  return {
    requestId: r.id,
    priorSubmissions: prior.map(({ receipt: v }) => ({
      revision: v.revision,
      submittedAt: v.submittedAt,
      respondentName: v.respondentName,
    })),
    followUps: notes.map((n) => ({
      at: iso(n.created_at),
      body: n.note,
      respondentName: name,
    })),
  };
}
async function taskFor(db: any, c: Cycle, r: Row, child: Child): Promise<Task> {
  const [a] = await rows<{ receipt: Receipt }>(
    db,
    sql`SELECT receipt FROM prelearner_receipts WHERE request_id=${r.id} AND revision=${r.revision}`,
  );
  const p = await person(db, r.respondent_id, r.role),
    coordinator = await person(
      db,
      c.coordinator_id,
      c.source === "family" ? "primary" : "teacher",
    );
  return {
    ...requestScope(c, r),
    learnerName: child.name,
    ageBand: gradeBand(child.gradeLevel),
    sourceName: c.source === "family" ? "Family account" : "School account",
    respondentName: p.name,
    coordinatorName: coordinator.name,
    self: r.is_self,
    status: r.status,
    collectionAuthorized: true,
    started: !!c.started_at,
    consentedAt: r.consented_at ? iso(r.consented_at) : null,
    linkVersion: r.link_version,
    receipt: a?.receipt ?? null,
    history: await history(db, c, r, p.name),
  };
}
function assertOpen(c: Cycle) {
  if (c.started_at) throw conflict("This discovery round has started.");
}
async function change(
  db: any,
  c: Cycle,
  r: Row,
  event: string,
  extra: SQL = sql`status=status`,
) {
  const log = JSON.stringify([{ at: new Date().toISOString(), text: event }]);
  await db.execute(
    sql`UPDATE prelearner_requests SET events=events || ${log}::jsonb,updated_at=now(),${extra} WHERE id=${r.id} AND cycle_id=${c.id}`,
  );
  await db.execute(
    sql`UPDATE prelearner_cycles SET version=version+1 WHERE id=${c.id}`,
  );
  c.version++;
}
async function makeRequest(
  db: any,
  c: Cycle,
  id: string,
  role: AdultRole,
  self: boolean,
) {
  const [r] = await rows<Row>(
    db,
    sql`INSERT INTO prelearner_requests (cycle_id,respondent_id,role,is_self,status,expires_at) VALUES (${c.id},${id},${role},${self},'requested',CASE WHEN ${self}::boolean THEN NULL ELSE now()+interval '7 days' END) RETURNING *`,
  );
  if (!r) throw unavailable("The request could not be saved.");
  return r;
}
async function dispatch(
  db: any,
  ports: PreparationPorts,
  c: Cycle,
  r: Row,
  kind: "request" | "reminder",
) {
  if (!ports.delivery)
    throw unavailable("Assessment request delivery is awaiting integration.");
  const token = randomBytes(32).toString("base64url");
  await db.execute(
    sql`INSERT INTO prelearner_links (token_hash,request_id,link_version,expires_at) VALUES (${hash(token)},${r.id},${r.link_version},now()+interval '7 days')`,
  );
  const message = {
    kind,
    recipientId: r.respondent_id,
    requestId: r.id,
    source: c.source,
    token,
  };
  await ports.delivery.enqueue(db, message);
  await ports.externalDelivery?.enqueue(db, message);
}
function currentRole(source: Source): AdultRole {
  return source === "family" ? "primary" : "teacher";
}
async function findScope(
  db: any,
  actor: Actor,
  learnerId: unknown,
  source: unknown,
  ports: PreparationPorts,
) {
  if (source !== "district" && source !== "family")
    throw invalid("Select a preparation source.");
  const child = await childFor(db, learnerId, actor);
  if (actor.tenantId !== child.tenantId) throw forbidden();
  const search = () =>
    rows<Cycle>(
      db,
      sql`SELECT * FROM prelearner_cycles WHERE learner_id=${child.id} AND tenant_id=${child.tenantId} AND source=${source} AND archived_at IS NULL FOR UPDATE`,
    );
  let [c] = await search();
  if (c) {
    if (!isLearner(actor, child) && !(await owner(db, c, child, actor, ports)))
      throw forbidden();
    return child.id !== learnerId
      ? { ...scopeOf(c), requestedLearnerId: actor.sub }
      : scopeOf(c);
  }
  if (isLearner(actor, child))
    throw conflict("Your discovery is getting ready.");
  if (!(await mayCreate(db, child, actor, source, ports))) throw forbidden();
  const [fresh] = await rows<Cycle>(
    db,
    sql`INSERT INTO prelearner_cycles (tenant_id,learner_id,source,coordinator_id) VALUES (${child.tenantId},${child.id},${source},${actor.sub}) ON CONFLICT (tenant_id,learner_id,source) WHERE archived_at IS NULL DO NOTHING RETURNING *`,
  );
  if (fresh) {
    await makeRequest(db, fresh, actor.sub, currentRole(source), true);
    return scopeOf(fresh);
  }
  [c] = await search();
  if (!c || !(await owner(db, c, child, actor, ports))) throw forbidden();
  return scopeOf(c);
}
export async function preparationStart(
  db: any,
  child: Child,
  selector?: { source: Source; cycleId: string },
  freeze = false,
  expect?: PreparedStart,
  ports: PreparationPorts = preparationPorts,
): Promise<PreparedStart> {
  let selected: Cycle[];
  if (selector) {
    if (
      !uuid(selector.cycleId) ||
      !(["family", "district"] as const).includes(selector.source)
    )
      throw conflict("Discovery is getting ready.");
    try {
      selected = [
        await cycle(db, {
          tenantId: child.tenantId,
          learnerId: child.id,
          ...selector,
        }),
      ];
    } catch (e) {
      if (e instanceof Error && "code" in e && e.code === "forbidden")
        throw conflict("Discovery is getting ready.");
      throw e;
    }
  } else
    selected = await rows<Cycle>(
      db,
      sql`SELECT * FROM prelearner_cycles WHERE learner_id=${child.id} AND tenant_id=${child.tenantId} AND archived_at IS NULL ORDER BY id FOR UPDATE`,
    );
  if (selected.length !== 1)
    throw conflict("Select the learner’s discovery round.");
  const c = selected[0]!;
  if (
    expect &&
    (!sameScope(expect.scope, scopeOf(c)) || c.version !== expect.version)
  )
    throw conflict("The preparation round changed. Please try again.");
  if (c.started_at)
    return {
      scope: scopeOf(c),
      version: c.version,
      frozen: true,
      receipts: await frozenReceipts(db, c),
    };
  const board = await boardFor(db, c, child, ports, false, true);
  if (!canStart(board)) throw conflict("Discovery is getting ready.");
  const receipts = await currentReceipts(db, c);
  const policy = scopePreparationPolicy(
    await loadBaselineReadiness(db, { learnerId: child.id }),
    receipts,
    c.source,
  );
  if (!policy.readiness.canStart) throw conflict("Discovery is getting ready.");
  buildPlan(scopeOf(c), receipts, null); // validate provenance before the immutable pin
  if (freeze)
    await db.execute(
      sql`UPDATE prelearner_cycles SET started_at=now(),manifest=${JSON.stringify(receipts.map(brief))}::jsonb WHERE id=${c.id} AND started_at IS NULL`,
    );
  return { scope: scopeOf(c), receipts, version: c.version, frozen: freeze };
}
/** Call while holding the cycle lock. All mutations to assignments and reports take this lock. */
async function mutation(
  db: any,
  c: Cycle,
  a: Actor,
  op: string,
  args: unknown[],
) {
  const key = args.at(-1);
  if (typeof key !== "string" || !key.trim() || key.length > 200)
    throw invalid("A mutation key is required.");
  const fp = hash(JSON.stringify([op, args.slice(0, -1)]));
  const [old] = await rows<{
    fingerprint: string;
    result_revision: number | null;
  }>(
    db,
    sql`SELECT fingerprint,result_revision FROM prelearner_mutations WHERE cycle_id=${c.id} AND actor_id=${a.sub} AND mutation_key=${key}`,
  );
  if (old && old.fingerprint !== fp)
    throw conflict("This operation key was already used.");
  return {
    replay: !!old,
    resultRevision: old?.result_revision,
    record: (revision: number | null = null) =>
      db.execute(
        sql`INSERT INTO prelearner_mutations (cycle_id,actor_id,mutation_key,fingerprint,result_revision) VALUES (${c.id},${a.sub},${key},${fp},${revision})`,
      ),
  };
}

export async function readDraft(db: any, c: Cycle, r: Row) {
  const [d] = await rows<{
    version: number;
    cells: RoleAssessmentAnswers;
    cursor: string | null;
    saved_at: string;
  }>(
    db,
    sql`SELECT * FROM prelearner_drafts WHERE request_id=${r.id} AND revision=${r.revision}`,
  );
  return {
    scope: requestScope(c, r),
    version: d?.version ?? 0,
    cells: d?.cells ?? {},
    cursor: d?.cursor ?? null,
    savedAt: d ? iso(d.saved_at) : null,
  };
}
export function validCells(x: unknown): x is RoleAssessmentAnswers {
  if (!object(x) || Object.keys(x).length > 300) return false;
  const str = (v: unknown, n: number) => typeof v === "string" && v.length <= n;
  const list = (v: unknown, n: number) =>
    Array.isArray(v) && v.length <= 80 && v.every((s) => str(s, n));
  return Object.entries(x).every(
    ([key, c]) =>
      /^[\w-]+\.[\w-]+$/.test(key) &&
      key.length < 160 &&
      object(c) &&
      Object.keys(c).every((k) =>
        ["v", "k", "when", "settings", "example", "support"].includes(k),
      ) &&
      (c.v == null || str(c.v, 16000) || list(c.v, 2000)) &&
      (c.k == null ||
        ["unsure", "not_observed", "not_applicable"].includes(String(c.k))) &&
      (c.settings === undefined || list(c.settings, 150)) &&
      (c.when === undefined || str(c.when, 100)) &&
      (c.support === undefined || str(c.support, 200)) &&
      (c.example === undefined || str(c.example, 4000)),
  );
}
export class DraftConflict extends Error {
  constructor(readonly current: Awaited<ReturnType<typeof readDraft>>) {
    super("A newer draft exists.");
  }
}
export async function draftOperation(
  db: any,
  a: Actor,
  id: string,
  revision: number,
  body: unknown,
  ports: PreparationPorts,
  queryScope?: unknown,
) {
  if (!uuid(id)) throw forbidden();
  const [mapping] = await rows<Cycle>(
    db,
    sql`SELECT c.* FROM prelearner_cycles c JOIN prelearner_requests r ON r.cycle_id=c.id WHERE r.id=${id} AND c.tenant_id=${a.tenantId} AND r.respondent_id=${a.sub} AND c.archived_at IS NULL`,
  );
  if (!mapping) throw forbidden();
  const child = await childFor(db, mapping.learner_id);
  await assertConsentForCollection(db, child);
  const c = await cycle(db, scopeOf(mapping));
  const r = await row(db, c, id);
  await participant(db, c, r, child, a, ports);
  if (r.revision !== revision)
    throw conflict("Reopen the current version of this request.");
  if (c.started_at || !r.consented_at || r.status !== "draft")
    throw forbidden();
  if (body === undefined) {
    if (
      !object(queryScope) ||
      !hasRequest({ ...queryScope, revision }) ||
      !sameRequest(
        { ...queryScope, revision } as RequestScope,
        requestScope(c, r),
      )
    )
      throw forbidden();
    return readDraft(db, c, r);
  }
  const current = await readDraft(db, c, r);
  if (
    !object(body) ||
    !hasRequest(body.scope) ||
    !sameRequest(body.scope, requestScope(c, r))
  )
    throw forbidden();
  if (
    !Number.isSafeInteger(body.expectedVersion) ||
    Number(body.expectedVersion) < 0 ||
    !(
      body.cursor === null ||
      (typeof body.cursor === "string" && body.cursor.length <= 160)
    ) ||
    !validCells(body.cells)
  )
    throw invalid("This draft is invalid.");
  if (body.expectedVersion !== current.version)
    throw new DraftConflict(current);
  await db.execute(
    sql`INSERT INTO prelearner_drafts (request_id,revision,version,cells,cursor,saved_at) VALUES (${r.id},${r.revision},${current.version + 1},${JSON.stringify(body.cells)}::jsonb,${body.cursor},now()) ON CONFLICT (request_id,revision) DO UPDATE SET version=EXCLUDED.version,cells=EXCLUDED.cells,cursor=EXCLUDED.cursor,saved_at=EXCLUDED.saved_at`,
  );
  return readDraft(db, c, r);
}
async function notifyIfReady(db: any, c: Cycle, child: Child, key: string, ports: PreparationPorts) {
  if (c.started_at) return;
  try {
    await preparationStart(db, child, scopeOf(c), false, undefined, ports);
  } catch (e) {
    if (isGateError(e)) return;
    throw e;
  }
  await enqueuePreparationReadyCheck(db, scopeOf(c), key);
}
async function inspect(
  db: any,
  a: Actor | null,
  token: unknown,
  ports: PreparationPorts,
) {
  if (typeof token !== "string" || !/^[\w-]{43}$/.test(token))
    return { status: "unavailable" };
  if (!a) return { status: "sign_in" };
  const [link] = await rows<{
    request_id: string;
    link_version: number;
    expired: boolean;
    cycle_id: string;
  }>(
    db,
    sql`SELECT l.request_id,l.link_version,l.expires_at<=now() AS expired,r.cycle_id FROM prelearner_links l JOIN prelearner_requests r ON r.id=l.request_id WHERE l.token_hash=${hash(token)}`,
  );
  if (!link) return { status: "unavailable" };
  const [c] = await rows<Cycle>(
    db,
    sql`SELECT * FROM prelearner_cycles WHERE id=${link.cycle_id} AND archived_at IS NULL`,
  );
  if (!c) return { status: "unavailable" };
  const r = await row(db, c, link.request_id);
  if (a.sub !== r.respondent_id || a.tenantId !== c.tenant_id)
    return { status: "wrong_account" };
  if (r.status === "revoked") return { status: "revoked" };
  if (link.link_version !== r.link_version) return { status: "replaced" };
  if (link.expired || r.status === "expired") return { status: "expired" };
  if (r.status === "declined") return { status: "declined" };
  const child = await childFor(db, c.learner_id);
  if (!(await eligibleFor(db, child, a.sub, r.role, c.source, ports)))
    return { status: "revoked" };
  if (!(await hasActiveGuardianConsent(db, child)))
    return { status: "unavailable" };
  return {
    status: r.status === "submitted" ? "used" : "verified",
    request: requestScope(c, r),
  };
}
function isGateError(e: unknown) {
  return e instanceof Error && "code" in e && e.code === "conflict";
}
export async function runCommand(
  db: any,
  actor: Actor | null,
  op: string,
  args: unknown[],
  ports: PreparationPorts = preparationPorts,
): Promise<unknown> {
  if (op === "inspectLink") return inspect(db, actor, args[0], ports);
  if (!actor || !uuid(actor.sub) || !uuid(actor.tenantId)) throw forbidden();
  if (
    !(await accountActive(
      db,
      actor.sub,
      actor.role.toUpperCase() !== "LEARNER",
    ))
  )
    throw forbidden();
  if (op === "findScope") return findScope(db, actor, args[0], args[1], ports);
  const target = args[0];
  if (!hasScope(target) || target.tenantId !== actor.tenantId)
    throw forbidden();
  const child = await childFor(db, target.learnerId);
  if (child.tenantId !== actor.tenantId) throw forbidden();
  let authorized = true;
  try {
    await assertConsentForCollection(db, child);
  } catch (e) {
    if (!(e instanceof GuardianConsentNotEffectiveError)) throw e;
    authorized = false;
  }
  const c = await cycle(db, target);
  if (op === "learner" || op === "start" || op === "respond") {
    if (!isLearner(actor, child)) throw forbidden();
    if (!authorized) {
      if (op === "learner") return { status: "waiting" };
      throw conflict("Discovery is getting ready.");
    }
    let prepared: PreparedStart;
    try {
      prepared = await preparationStart(db, child, target, op === "start", undefined, ports);
    } catch (e) {
      if (op === "learner" && isGateError(e)) return { status: "waiting" };
      throw e;
    }
    if (op === "learner") return { status: c.started_at ? "started" : "ready" };
    if (op === "start") return activityFor(prepared.receipts);
    if (
      !c.started_at ||
      typeof args[1] !== "string" ||
      !activityFor(prepared.receipts).options.some((x) => x.id === args[1])
    )
      throw invalid("Choose an available response.");
    return { feedback: evaluateOption(prepared.receipts, args[1]) };
  }
  if (op === "board" || op === "plan" || op === "request" || op === "modify") {
    if (!(await owner(db, c, child, actor, ports))) throw forbidden();
    if (op === "board") return boardFor(db, c, child, ports, true, authorized);
    if (!authorized) throw forbidden();
    if (op === "plan") {
      const receipts = c.started_at
        ? await frozenReceipts(db, c)
        : await currentReceipts(db, c);
      const result = buildPlan(
        scopeOf(c),
        receipts,
        c.started_at ? iso(c.started_at) : null,
      );
      result.histories = await Promise.all(
        receipts.map(async (item) =>
          history(db, c, await row(db, c, item.requestId), item.respondentName),
        ),
      );
      return result;
    }
    const stamp = await mutation(db, c, actor, op, args);
    if (stamp.replay) return boardFor(db, c, child, ports, true, true);
    assertOpen(c);
    if (args[2] !== c.version)
      throw conflict("The respondent list changed. Refresh and try again.");
    if (op === "request") {
      const ids = args[1];
      if (
        !Array.isArray(ids) ||
        !ids.length ||
        ids.length > 30 ||
        !ids.every(uuid) ||
        new Set(ids).size !== ids.length
      )
        throw invalid("Select eligible respondents.");
      if (!ports.delivery)
        throw unavailable(
          "Assessment request delivery is awaiting integration.",
        );
      const members = await eligiblePeople(db, child, c.source, ports);
      const active = await rows<{ respondent_id: string }>(
        db,
        sql`SELECT respondent_id FROM prelearner_requests WHERE cycle_id=${c.id} AND status<>'revoked'`,
      );
      for (const id of ids) {
        const member = members.find((p) => p.id === id);
        if (!member || id === c.coordinator_id) throw forbidden();
        if (active.some((x) => x.respondent_id === id))
          throw conflict("An assessment is already requested from this adult.");
        const r = await makeRequest(db, c, id, member.role, false);
        await dispatch(db, ports, c, r, "request");
        await change(db, c, r, "Assessment requested.");
      }
    } else {
      if (!hasRequest(target)) throw forbidden();
      const r = await row(db, c, target.requestId);
      if (!sameRequest(requestScope(c, r), target) || r.is_self)
        throw forbidden();
      if (r.status === "submitted" || r.status === "revoked")
        throw conflict("This request is closed.");
      if (args[1] === "withdraw") {
        await change(
          db,
          c,
          r,
          "Request withdrawn.",
          sql`status='revoked',link_version=link_version+1`,
        );
        await db.execute(
          sql`DELETE FROM prelearner_drafts WHERE request_id=${r.id}`,
        );
      } else if (args[1] === "resend" || args[1] === "remind") {
        if (
          !(await eligibleFor(
            db,
            child,
            r.respondent_id,
            r.role,
            c.source,
            ports,
          ))
        )
          throw forbidden();
        if (
          args[1] === "remind" &&
          (r.status === "declined" || r.status === "expired")
        )
          throw conflict("Resend this request first.");
        if (args[1] === "resend") {
          r.link_version++;
          await change(
            db,
            c,
            r,
            "Replacement link requested.",
            sql`link_version=link_version+1,expires_at=now()+interval '7 days',status=CASE WHEN consented_at IS NULL THEN 'requested' ELSE 'draft' END`,
          );
        } else await change(db, c, r, "Reminder requested.");
        await dispatch(
          db,
          ports,
          c,
          r,
          args[1] === "resend" ? "request" : "reminder",
        );
      } else throw invalid("Unknown request action.");
    }
    if (op === "modify" && args[1] === "withdraw")
      await notifyIfReady(db, c, child, String(args.at(-1)), ports);
    await stamp.record();
    return boardFor(db, c, child, ports, true, true);
  }
  if (!hasRequest(target) || !authorized) throw forbidden();
  const r = await row(db, c, target.requestId);
  await participant(db, c, r, child, actor, ports);
  const current = requestScope(c, r);
  if (!sameRequest({ ...current, revision: target.revision }, target))
    throw forbidden();
  if (op === "task") {
    if (r.status === "expired" || r.status === "declined") throw forbidden();
    if (!sameRequest(current, target))
      throw conflict("Reopen the current request.");
    return taskFor(db, c, r, child);
  }
  const stamp = await mutation(db, c, actor, op, args);
  if (stamp.replay) {
    if (op === "submit") {
      const [stored] = await rows<{ receipt: Receipt }>(
        db,
        sql`SELECT receipt FROM prelearner_receipts WHERE request_id=${r.id} AND revision=${target.revision}`,
      );
      if (!stored) throw conflict("Refresh the receipt.");
      return stored.receipt;
    }
    if (op === "consent" || op === "reopen") return taskFor(db, c, r, child);
    return undefined;
  }
  if (!sameRequest(current, target))
    throw conflict("This request changed. Refresh before continuing.");
  if (op === "followUp") {
    if (
      !c.started_at ||
      r.status !== "submitted" ||
      typeof args[1] !== "string" ||
      !args[1].trim() ||
      args[1].length > 4000
    )
      throw invalid("Enter a correction for a previously submitted report.");
    await db.execute(
      sql`INSERT INTO prelearner_followups (request_id,actor_id,revision,note) VALUES (${r.id},${actor.sub},${r.revision},${args[1].trim()})`,
    );
    await change(db, c, r, "Correction filed for the next review.");
    await stamp.record();
    return undefined;
  }
  assertOpen(c);
  if (op === "consent") {
    if (r.status !== "requested" && r.status !== "draft")
      throw conflict("This request is closed.");
    if (!r.consented_at)
      await change(
        db,
        c,
        r,
        "Participation consent recorded.",
        sql`status='draft',consented_at=now(),consent_notice_version='prelearner-v1'`,
      );
  } else if (op === "decline") {
    if (r.is_self || r.status === "submitted" || r.status === "expired")
      throw conflict("This request cannot be declined.");
    await change(db, c, r, "Participation declined.", sql`status='declined'`);
    await stamp.record();
    return undefined;
  } else if (op === "submit") {
    if (r.status !== "draft" || !r.consented_at || args[2] !== true)
      throw invalid("Review and confirm your own observations.");
    const d = await readDraft(db, c, r);
    if (
      !Number.isSafeInteger(args[1]) ||
      d.version !== args[1] ||
      d.version === 0
    )
      throw conflict("Save your current changes before submitting.");
    if (
      !validateAnswers(r.role, child.name, gradeBand(child.gradeLevel), d.cells)
        .valid
    )
      throw invalid("Complete the required questions.");
    const author = await person(db, actor.sub, r.role);
    const [clock] = await rows<{ at: string }>(
      db,
      sql`SELECT clock_timestamp() AS at`,
    );
    if (!clock) throw unavailable("The submission time could not be recorded.");
    const receipt: Receipt = {
      ...current,
      submissionId: randomUUID(),
      submittedAt: iso(clock.at),
      consentedAt: iso(r.consented_at),
      instrumentVersion: instrumentVersionFor(r.role),
      canonical: "committed",
      respondentName: author.name,
      answers: submissionAnswers(
        r.role,
        child.name,
        gradeBand(child.gradeLevel),
        d.cells,
      ),
    };
    await db.execute(
      sql`INSERT INTO prelearner_receipts (id,cycle_id,request_id,revision,receipt) VALUES (${receipt.submissionId},${c.id},${r.id},${r.revision},${JSON.stringify(receipt)}::jsonb)`,
    );
    await change(db, c, r, "Assessment submitted.", sql`status='submitted'`);
    await notifyIfReady(db, c, child, String(args.at(-1)), ports);
    await stamp.record(r.revision);
    return receipt;
  } else if (op === "reopen") {
    if (r.status !== "submitted")
      throw conflict("Only a submitted report can be revised.");
    await db.execute(
      sql`INSERT INTO prelearner_drafts (request_id,revision,version,cells,cursor,saved_at) SELECT request_id,revision+1,1,receipt->'answers',NULL,now() FROM prelearner_receipts WHERE request_id=${r.id} AND revision=${r.revision}`,
    );
    await change(
      db,
      c,
      r,
      "Author reopened this report for revision.",
      sql`status='draft',revision=revision+1,expires_at=CASE WHEN is_self THEN NULL ELSE now()+interval '7 days' END`,
    );
  } else throw invalid("Unknown assessment operation.");
  const updated = await row(db, c, r.id);
  await stamp.record(updated.revision);
  return taskFor(db, c, updated, child);
}
