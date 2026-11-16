// =============================================================================
// adaptive-learning-scope-core.mjs — K12-7 adaptive learning release scope:
// validation and status computation. Pure (no I/O): every input is a value.
// -----------------------------------------------------------------------------
// The release scope matrix (docs/release/adaptive-learning-scope-matrix.json)
// says what AIVO can teach ADAPTIVELY, for which learners and curricula, on the
// evidence the repository actually holds. It complements — and never
// replaces — the three existing records, whose semantics are unchanged:
//
//   docs/release/launch-coverage-matrix.json    what public copy may CLAIM
//       (rights + supported serving evaluation + executed certificate journey)
//   docs/release/lesson-coverage-register.json  static grade x domain inventory
//       of lesson-shell templates, serving state and measured prepare
//   ml/evals/coverage/supported-matrix.json     generated-serving evaluation
//
// A ROW is a usable set of learning opportunities: an exact list of universe
// objectives, for an enrolled grade or course, reached through a named product
// entrypoint and role. Two kinds:
//
//   inventory rows   one per subject x grade anchor that holds objectives.
//                    Together they are the whole Pre-K–12 denominator, so no
//                    objective can leave the backlog by not being mentioned.
//   sequence rows    declared in adaptive-learning-scope.source.json: a
//                    connected sequence (entry objective, prerequisites, what
//                    comes next) that a release may be qualified for.
//
// STATUS is always COMPUTED here, from evidence, and may never be declared:
//
//   mapped                  exact curriculum and skill mapping exists; reviewed
//                           teachable material or a serving decision is missing
//   authored                every objective of the row has a reviewed loop the
//                           real planner binds (objective-depth "complete"),
//                           and every binding pack names its review of record
//   provisionally_usable    authored, and a declared practice / entry-check
//                           mode has repository evidence on the row's route —
//                           with the deferred evidence spelled out
//   qualified               rights cleared, content review recorded, the
//                           applicable measurement accepted, renderers
//                           supported, and an executed journey accepted for the
//                           EXACT candidate on the row's devices and profiles
//   blocked                 a named dependency is missing (owner, dependency,
//                           learner-facing response)
//   out_of_scope            an explicit exclusion with a scope decision
//
// There is no waiver or exception field. A static evaluation can never produce
// `qualified`: executed-journey evidence exists only inside a certificate
// evaluation for a candidate, exactly as in launch-coverage-core.mjs.
//
// Four counts stay separate everywhere and are never substituted for each
// other: structural curriculum coverage, reviewed planner coverage, eligible
// assessment inventory, executed qualifying journeys.
// =============================================================================

export const SOURCE_SCHEMA = "aivo.adaptive-learning-scope.source/v1";
export const MATRIX_SCHEMA = "aivo.adaptive-learning-scope-matrix/v1";

export const ROW_STATUS = Object.freeze({
  MAPPED: "mapped",
  AUTHORED: "authored",
  PROVISIONALLY_USABLE: "provisionally_usable",
  QUALIFIED: "qualified",
  BLOCKED: "blocked",
  OUT_OF_SCOPE: "out_of_scope",
});
export const STATUS_ORDER = Object.freeze(["out_of_scope", "blocked", "mapped", "authored", "provisionally_usable", "qualified"]);

/**
 * The learner routes a row can name:
 *   lesson_shell_prepare  learning-svc lesson shell: authored templates
 *   k_lesson_session      tutor-svc `k-lesson/1`: pack plans for the K planning
 *                         band only; objective assigned by a service caller
 *                         or derived by rotation over the kindergarten packs
 *   tutor_agent_plan      tutor-svc agentic session: pack plans for an
 *                         assigned objective; flag- and certification-gated
 *   prek_observation      adult-recorded Pre-K observation
 */
export const ROUTES = Object.freeze(["tutor_agent_plan", "k_lesson_session", "lesson_shell_prepare", "prek_observation"]);
export const PROVISIONAL_MODES = Object.freeze(["supported_practice", "entry_check", "on_grade_start"]);
export const MEASUREMENT_KINDS = Object.freeze(["frozen_bank", "observation_protocol", "entry_check", "adult_evidence", "none"]);
/**
 * The production certificate's evidence classes
 * (docs/release/production-certificate-requirements.json#evidenceClasses) that
 * can stand behind a PROVISIONAL mode: the row's route EXECUTED against real
 * service processes or a real migrated Postgres. A planner-binding test over
 * committed packs is a static audit — it shows the row is authored, not that a
 * practice mode can run — and in-process, record and rehearsal evidence are
 * supplementary there, so none of them is accepted here.
 */
export const EVIDENCE_CLASSES = Object.freeze(["deployed", "deployed-device", "ci-real-service", "ci-real-db"]);
/**
 * Classes a row may DECLARE so the record says what exists, but which never
 * satisfy a provisional mode on their own. `ci-job-conclusion` is a job that
 * concluded success without showing which suites ran or whether a
 * DATABASE_URL-gated case skipped (tutor-svc's database suites run only that
 * way today: the service is not in the P07 database certification).
 */
export const SUPPLEMENTARY_EVIDENCE_CLASSES = Object.freeze(["ci-job-conclusion", "ci-in-process", "static-audit"]);
/** Evidence classes that can stand behind a QUALIFIED row (a real candidate journey). */
export const QUALIFYING_JOURNEY_CLASSES = Object.freeze(["deployed", "deployed-device"]);
export const SCOPE_DECISION_STATES = Object.freeze(["recorded", "required"]);

/** Fields a source row may never carry: status is computed, and nothing waives it. */
export const FORBIDDEN_ROW_FIELDS = Object.freeze([
  "status", "qualified", "authored", "provisional", "exception", "exceptions", "waiver", "waivers",
  "ownerException", "approval", "override",
]);

export const REASON = Object.freeze({
  UNMAPPED: "objective_unmapped",
  LOOP_MISSING: "reviewed_loop_missing",
  REVIEW_OF_RECORD_MISSING: "review_of_record_missing",
  GRAPH_NOT_SERVABLE: "graph_not_servable",
  PROVISIONAL_MODE_UNDECLARED: "provisional_mode_undeclared",
  PROVISIONAL_EVIDENCE_MISSING: "provisional_evidence_missing",
  PROVISIONAL_EVIDENCE_INSUFFICIENT: "provisional_evidence_class_insufficient",
  ROUTE_NOT_BOUND: "route_not_bound",
  ROUTE_NOT_ENABLED: "route_not_enabled",
  LEVEL_NOT_BOUND: "level_not_bound",
  RIGHTS_NOT_CLEARED: "rights_not_cleared",
  MEASUREMENT_NOT_ACCEPTED: "measurement_not_accepted",
  JOURNEY_NOT_EXECUTED: "journey_not_executed",
  DECLARED_BLOCKED: "declared_blocked",
});

const GRADE_ORDER = ["PreK", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];
const gradeRank = (g) => GRADE_ORDER.indexOf(String(g));
const asList = (v) => (Array.isArray(v) ? v : v == null ? [] : [v]);
const uniq = (list) => [...new Set(list)];

/** "functioning:low-verbal" -> "LOW_VERBAL" (the planner's level name), or null. */
export function profileToLevel(profile) {
  const m = /^functioning:([a-z-]+)$/.exec(String(profile));
  return m ? m[1].replace(/-/g, "_").toUpperCase() : null;
}

/** The objective ids a row declaration resolves to, in work-order order. */
export function resolveObjectives(decl, workOrderRows) {
  const spec = decl.objectives;
  if (Array.isArray(spec)) return spec.map(String);
  if (spec && typeof spec === "object") {
    const subjects = [...asList(spec.subject), ...asList(spec.subjects)];
    const grades = asList(spec.grades).map(String);
    const subDomains = asList(spec.subDomains);
    // `except` names objectives the selector matches and the row leaves to
    // another row; validateSource refuses an id the selector does not match.
    const except = new Set(asList(spec.except).map(String));
    return workOrderRows
      .filter((r) => (subjects.length === 0 || subjects.includes(r.subject)) && (grades.length === 0 || grades.includes(r.grade)) && (subDomains.length === 0 || subDomains.includes(r.subDomain)))
      .map((r) => r.id)
      .filter((id) => !except.has(id));
  }
  return [];
}

/** Structural problems of the hand-maintained source. Empty = valid. */
export function validateSource(source, { workOrderRows = [], fileExists = () => true, rightsIds = null, journeyIds = null, dbCertifiedSuites = null } = {}) {
  const problems = [];
  const p = (msg) => problems.push(msg);
  if (source?.schema !== SOURCE_SCHEMA) p(`schema must be ${SOURCE_SCHEMA}`);
  if (typeof source?.version !== "string" || !source.version) p("version is required");
  const ids = new Set();
  const known = new Set(workOrderRows.map((r) => r.id));
  const rows = [...asList(source?.sequences).map((r) => ["sequences", r]), ...asList(source?.outOfScope).map((r) => ["outOfScope", r])];
  for (const [section, row] of rows) {
    const where = `${section}[${row?.id ?? "?"}]`;
    if (typeof row?.id !== "string" || !/^[a-z0-9][a-z0-9.-]+$/.test(row.id)) p(`${where}: id must be a lower-case dotted identifier`);
    if (ids.has(row?.id)) p(`${where}: duplicate id`);
    ids.add(row?.id);
    for (const field of FORBIDDEN_ROW_FIELDS) {
      if (row && Object.prototype.hasOwnProperty.call(row, field)) p(`${where}: "${field}" may not be declared — status is computed from evidence and nothing waives it`);
    }
    if (typeof row?.title !== "string" || !row.title.trim()) p(`${where}: title is required`);
    if (typeof row?.owner !== "string" || !row.owner.trim()) p(`${where}: owner is required`);
    const objectives = resolveObjectives(row ?? {}, workOrderRows);
    if (section === "sequences" && objectives.length === 0) p(`${where}: resolves to no objective`);
    for (const id of objectives) if (!known.has(id)) p(`${where}: objective ${id} is not a Pre-K–12 universe objective`);
    if (new Set(objectives).size !== objectives.length) p(`${where}: lists an objective twice`);
    const except = asList(row?.objectives?.except).map(String);
    if (except.length) {
      // An exclusion is a scoping statement: it must name objectives the
      // selector really matches, and say why they are left to another row.
      const matched = new Set(resolveObjectives({ objectives: { ...row.objectives, except: [] } }, workOrderRows));
      for (const id of except) if (!matched.has(id)) p(`${where}: objectives.except names ${id}, which the selector does not match`);
      if (typeof row.objectives.exceptReason !== "string" || !row.objectives.exceptReason.trim()) p(`${where}: objectives.exceptReason is required when objectives are excluded`);
    }
    if (section === "outOfScope") {
      const decision = row?.scopeDecision;
      if (!decision || !SCOPE_DECISION_STATES.includes(decision.state)) p(`${where}: scopeDecision.state must be one of ${SCOPE_DECISION_STATES.join(", ")}`);
      if (decision?.state === "recorded" && !(typeof decision.reference === "string" && decision.reference.trim())) p(`${where}: a recorded scope decision needs a reference`);
      if (typeof row?.learnerFacingResponse !== "string" || !row.learnerFacingResponse.trim()) p(`${where}: learnerFacingResponse is required`);
      continue;
    }
    const entrypoints = asList(row?.entrypoints);
    if (entrypoints.length === 0) p(`${where}: at least one entrypoint (product, role, route) is required`);
    for (const e of entrypoints) {
      if (!ROUTES.includes(e?.route)) p(`${where}: entrypoint route must be one of ${ROUTES.join(", ")}`);
      if (!e?.product || !e?.role) p(`${where}: entrypoint needs product and role`);
      // An entry point may serve only some of the row's enrolled grades (the
      // kindergarten lesson route serves K); it can never add one.
      const outside = asList(e?.grades).filter((g) => !asList(row?.enrolled?.grades).map(String).includes(String(g)));
      if (outside.length) p(`${where}: entrypoint ${e?.route} names grade(s) ${outside.join(", ")} the row does not enrol`);
    }
    if (asList(row?.profiles).length === 0) p(`${where}: at least one learning profile is required`);
    if (asList(row?.platforms).length === 0) p(`${where}: at least one platform is required`);
    if (!row?.enrolled || (asList(row.enrolled.grades).length === 0 && !row.enrolled.course)) p(`${where}: enrolled.grades or enrolled.course is required`);
    for (const g of asList(row?.enrolled?.grades)) if (gradeRank(g) < 0) p(`${where}: unknown enrolled grade ${g}`);
    const measurement = row?.measurement;
    if (!measurement || !MEASUREMENT_KINDS.includes(measurement.kind)) p(`${where}: measurement.kind must be one of ${MEASUREMENT_KINDS.join(", ")}`);
    if (rightsIds && row?.links?.rights) for (const id of asList(row.links.rights)) if (!rightsIds.has(id)) p(`${where}: rights record ${id} is not in the launch coverage matrix`);
    if (journeyIds && row?.links?.journey && !journeyIds.has(row.links.journey)) p(`${where}: journey ${row.links.journey} is not a certificate journey requirement`);
    const mode = row?.provisionalMode;
    if (mode != null) {
      if (!PROVISIONAL_MODES.includes(mode.mode)) p(`${where}: provisionalMode.mode must be one of ${PROVISIONAL_MODES.join(", ")}`);
      if (asList(mode.deferred).filter((d) => typeof d === "string" && d.trim()).length === 0) p(`${where}: a provisional mode must spell out the evidence or placement interpretation it defers`);
      if (asList(mode.evidence).length === 0) p(`${where}: a provisional mode needs repository evidence`);
      for (const ev of asList(mode.evidence)) {
        if (!EVIDENCE_CLASSES.includes(ev?.class) && !SUPPLEMENTARY_EVIDENCE_CLASSES.includes(ev?.class)) p(`${where}: provisional evidence class must be one of ${[...EVIDENCE_CLASSES, ...SUPPLEMENTARY_EVIDENCE_CLASSES].join(", ")}`);
        if (typeof ev?.path !== "string" || !fileExists(ev.path)) p(`${where}: provisional evidence ${ev?.path ?? "(none)"} does not exist`);
        // `ci-real-db` means the P07 attestation: per-suite executed/skipped
        // counts. A suite outside the database certification manifest runs,
        // at best, as a job conclusion, so the class cannot be claimed for it.
        if (ev?.class === "ci-real-db" && dbCertifiedSuites && !dbCertifiedSuites.has(ev.path)) {
          p(`${where}: ${ev.path} is declared ci-real-db but is not a required suite in scripts/ci/db-certification-manifest.json`);
        }
      }
    }
    const blocked = row?.blocked;
    if (blocked != null) {
      for (const field of ["owner", "missingDependency", "learnerFacingResponse"]) {
        if (typeof blocked[field] !== "string" || !blocked[field].trim()) p(`${where}: blocked.${field} is required`);
      }
    }
  }
  for (const ev of asList(source?.journeyEvidence)) {
    if (!ids.has(ev?.row)) p(`journeyEvidence: row ${ev?.row} is not declared`);
    if (!/^[0-9a-f]{40}$/.test(String(ev?.candidateSha ?? ""))) p(`journeyEvidence[${ev?.row}]: candidateSha must be a full commit SHA`);
    if (!QUALIFYING_JOURNEY_CLASSES.includes(ev?.class)) p(`journeyEvidence[${ev?.row}]: class must be one of ${QUALIFYING_JOURNEY_CLASSES.join(", ")} — CI, simulator, device lab and staging are separate evidence sources and only a real candidate journey qualifies`);
    if (typeof ev?.certificate !== "string" || !fileExists(ev.certificate)) p(`journeyEvidence[${ev?.row}]: certificate ${ev?.certificate ?? "(none)"} does not exist`);
  }
  return problems;
}

/**
 * Compute one row. `objectives` are the work-order rows it resolves to.
 * `context`:
 *   rights            Map id -> { status }   (launch coverage matrix)
 *   measuredEnforce   (tutor, grade) -> "S" | "P" | "E" | "O" | "U" | null
 *   fileExists        path -> boolean
 *   candidateSha      the candidate the matrix is evaluated for, or null
 *   journeyEvidence   validated entries for this row
 *   certificateJourney (certificatePath, journeyId) -> { candidateSha, status, deviceClasses:Set, profiles:Set } | null
 *   routeState        route -> { enabled: boolean | null, detail, serviceAssignmentHasProductionCaller? } | null
 *                     (the candidate's committed production flags)
 */
export function computeRow(decl, objectives, context = {}) {
  const kind = decl.kind ?? "sequence";
  const reasons = [];
  const push = (code, detail, owner) => reasons.push({ code, detail, owner: owner ?? decl.owner ?? null });

  const count = (fn) => objectives.filter(fn).length;
  const packs = new Map();
  const graphs = new Map();
  for (const o of objectives) {
    for (const pk of o.serving.packs) {
      const review = o.review.packs.find((r) => r.id === pk.id)?.reviewOfRecord ?? null;
      packs.set(pk.id, { id: pk.id, version: pk.version, contentDigest: pk.contentDigest, gradeLabel: pk.gradeLabel, reviewOfRecord: review });
    }
    for (const s of o.skills) if (s.graph) graphs.set(s.graph, { id: s.graph, version: s.graphVersion, status: s.graphStatus });
  }
  const levels = uniq(objectives.flatMap((o) => o.loop.levelsBound));
  const counts = {
    objectives: objectives.length,
    mapped: count((o) => o.skills.length > 0),
    structuralComplete: count((o) => o.structuralComplete),
    reviewedPlannerComplete: count((o) => o.classification === "complete"),
    partialLoop: count((o) => o.classification === "partial_loop"),
    mappingOnly: count((o) => o.classification === "mapping_only"),
    evidenceSlotsAuthored: count((o) => o.evidence.slotsComplete),
    assessmentAcceptedForImport: objectives.some((o) => o.evidence.acceptedForImport != null)
      ? objectives.reduce((n, o) => n + (o.evidence.acceptedForImport ?? 0), 0)
      : null,
    objectivesWithAcceptedAssessment: objectives.some((o) => o.evidence.acceptedForImport != null)
      ? count((o) => (o.evidence.acceptedForImport ?? 0) > 0)
      : null,
    executedQualifyingJourneys: 0,
  };
  const workingLevelReach = Object.fromEntries(levels.sort().map((l) => [l, count((o) => o.loop.levelsBound.includes(l))]));

  const base = {
    id: decl.id,
    kind,
    title: decl.title,
    owner: decl.owner ?? null,
    subject: decl.subject ?? (uniq(objectives.map((o) => o.subject)).length === 1 ? objectives[0]?.subject : null) ?? null,
    enrolled: decl.enrolled ?? null,
    authorities: uniq(objectives.map((o) => JSON.stringify({ jurisdiction: o.authority.jurisdiction, framework: o.authority.framework, edition: o.authority.edition }))).map((s) => JSON.parse(s)),
    objectiveSequence: kind === "inventory" ? null : objectives.map((o) => o.id),
    entrypoints: decl.entrypoints ?? [],
    profiles: decl.profiles ?? [],
    platforms: decl.platforms ?? [],
    connectivity: decl.connectivity ?? [],
    language: { content: "en", assessment: "en" },
    environments: decl.environments ?? null,
    courseSequence: decl.courseSequence ?? null,
    measurement: decl.measurement ?? null,
    counts,
    workingLevelReach,
    versions: {
      packs: [...packs.values()].sort((a, b) => a.id.localeCompare(b.id)),
      graphs: [...graphs.values()].sort((a, b) => a.id.localeCompare(b.id)),
    },
    notes: decl.notes ?? null,
  };

  if (kind === "out_of_scope") {
    return {
      ...base,
      status: ROW_STATUS.OUT_OF_SCOPE,
      scopeDecision: decl.scopeDecision,
      learnerFacingResponse: decl.learnerFacingResponse,
      reasons: decl.scopeDecision?.state === "required" ? [{ code: "scope_decision_required", detail: "an explicit planned exclusion requires a recorded scope decision", owner: decl.owner ?? null }] : [],
      next: decl.scopeDecision?.state === "required" ? "record the scope decision" : null,
    };
  }

  // ── mapped → authored ────────────────────────────────────────────────
  const unmapped = objectives.filter((o) => o.skills.length === 0);
  if (unmapped.length) push(REASON.UNMAPPED, `${unmapped.length} objective(s) have no catalogue skill (first: ${unmapped[0].id})`);
  const noLoop = objectives.filter((o) => o.classification !== "complete");
  if (noLoop.length) {
    const partial = noLoop.filter((o) => o.classification === "partial_loop").length;
    push(REASON.LOOP_MISSING, `${noLoop.length} of ${objectives.length} objective(s) have no reviewed loop the planner binds (${partial} partial, ${noLoop.length - partial} mapping only; first: ${noLoop[0].id})`);
  }
  const noReview = [...packs.values()].filter((pk) => !pk.reviewOfRecord);
  if (noReview.length) push(REASON.REVIEW_OF_RECORD_MISSING, `pack(s) without a review of record: ${noReview.map((pk) => pk.id).join(", ")}`);
  const unservable = objectives.filter((o) => !o.review.graphServable);
  if (unservable.length) push(REASON.GRAPH_NOT_SERVABLE, `${unservable.length} objective(s) live only in a draft graph`);
  const authored = reasons.length === 0 && objectives.length > 0;

  let status = unmapped.length ? ROW_STATUS.BLOCKED : authored ? ROW_STATUS.AUTHORED : ROW_STATUS.MAPPED;
  const authoredReasons = [...reasons];

  // Inventory rows stop here: a subject x grade cell is a denominator, not a
  // route. Higher statuses belong to declared sequences with an entrypoint.
  if (kind === "inventory") {
    return { ...base, status, reasons, next: authored ? "declare a sequence row with an entrypoint to qualify this scope" : "author and review the missing objective loops" };
  }

  // ── authored → provisionally usable ──────────────────────────────────
  const provisionalReasons = [];
  const pp = (code, detail, owner) => provisionalReasons.push({ code, detail, owner: owner ?? decl.owner ?? null });
  const mode = decl.provisionalMode ?? null;
  if (!mode) pp(REASON.PROVISIONAL_MODE_UNDECLARED, "no practice or entry-check mode is declared for this row");
  else {
    const missing = asList(mode.evidence).filter((ev) => !(context.fileExists ?? (() => true))(ev.path));
    if (missing.length) pp(REASON.PROVISIONAL_EVIDENCE_MISSING, `evidence file(s) not found: ${missing.map((e) => e.path).join(", ")}`);
    // What exists is recorded; only an executed real-service or real-database
    // class, with per-suite results, can stand behind a practice mode.
    const classes = uniq(asList(mode.evidence).map((ev) => ev.class));
    if (!classes.some((c) => EVIDENCE_CLASSES.includes(c))) {
      pp(REASON.PROVISIONAL_EVIDENCE_INSUFFICIENT, `the declared evidence is ${classes.join(", ") || "none"}: supplementary only — it does not show which suites ran or whether a case skipped. A provisional mode needs at least one of ${EVIDENCE_CLASSES.join(", ")}`, "platform / CI owner with the runtime owner");
    }
  }
  const wantedLevels = asList(decl.profiles).map(profileToLevel).filter(Boolean);
  for (const route of uniq(asList(decl.entrypoints).map((e) => e.route))) {
    // The candidate's committed production configuration decides whether a
    // route can run at all; a route that is switched off is not usable.
    const state = context.routeState ? context.routeState(route) : null;
    if (state && state.enabled === false) pp(REASON.ROUTE_NOT_ENABLED, `${route}: ${state.detail}`, "runtime owner");
    // The enrolled grades this route is declared to serve: an entry point's own
    // `grades`, else every grade the row enrols.
    const routeGrades = uniq(asList(decl.entrypoints).filter((e) => e.route === route).flatMap((e) => asList(e.grades ?? decl.enrolled?.grades)).map(String));
    if (route === "tutor_agent_plan" || route === "prek_observation" || route === "k_lesson_session") {
      for (const level of wantedLevels) {
        const unbound = objectives.filter((o) => !o.loop.levelsBound.includes(level));
        if (unbound.length) pp(REASON.LEVEL_NOT_BOUND, `${route}: ${unbound.length} objective(s) do not bind a loop at ${level} (first: ${unbound[0].id})`);
      }
    }
    if (route === "k_lesson_session") {
      // tutor-svc routes/kLessons.ts refuses every planning band but K. Its
      // objective is either derived by rotation across the kindergarten-
      // labelled packs, or assigned by a SERVICE caller and planned from the
      // first K-2 band-group pack that closes it. So an objective whose only
      // reviewed loop is in a grade-1 or grade-2 pack is reachable only by a
      // service assignment, and only if a committed caller supplies one; an
      // objective taught only outside the K-2 group is not reachable at all.
      const otherGrades = routeGrades.filter((g) => g !== "K");
      if (otherGrades.length) pp(REASON.ROUTE_NOT_BOUND, `k_lesson_session serves the K planning band only; the entry point is declared for grade(s) ${otherGrades.join(", ")}`, "runtime owner (tutor-svc)");
      const K2 = new Set(["K", "1", "2"]);
      const taught = objectives.filter((o) => o.serving.packs.length > 0);
      const outsideGroup = taught.filter((o) => o.serving.packs.every((pk) => !K2.has(String(pk.gradeLabel))));
      if (outsideGroup.length) pp(REASON.ROUTE_NOT_BOUND, `k_lesson_session plans from the K-2 band group only: ${outsideGroup.length} objective(s) are taught only by a pack outside it (first: ${outsideGroup[0].id} in ${outsideGroup[0].serving.packs[0].id})`, "runtime owner (tutor-svc)");
      const assignedOnly = taught.filter((o) => !outsideGroup.includes(o) && o.serving.packs.every((pk) => pk.gradeLabel !== "K"));
      if (assignedOnly.length && state?.serviceAssignmentHasProductionCaller !== true) {
        pp(REASON.ROUTE_NOT_BOUND, `k_lesson_session reaches ${assignedOnly.length} objective(s) only through a service-assigned objective, because their reviewed loop is in a grade-1 or grade-2 pack (first: ${assignedOnly[0].id} in ${assignedOnly[0].serving.packs[0].id}); no committed caller supplies that assignment, so a kindergarten learner is not served them`, "runtime owner (learning-svc assignment entry with tutor-svc K lessons)");
      }
    }
    if (route === "lesson_shell_prepare") {
      const measured = context.measuredEnforce ?? (() => null);
      const tutors = uniq(objectives.map((o) => o.tutor));
      for (const grade of routeGrades) {
        for (const tutor of tutors) {
          const state = measured(tutor, String(grade));
          if (state !== "S") pp(REASON.ROUTE_NOT_BOUND, `lesson_shell_prepare: measured enforce-mode prepare for ${tutor} at grade ${grade} is ${state ?? "not measured"} (needs S, objective-bound serve)`, "runtime owner (learning-svc lesson shell)");
        }
      }
    }
  }
  const provisional = authored && provisionalReasons.length === 0;
  if (provisional) status = ROW_STATUS.PROVISIONALLY_USABLE;

  // ── provisionally usable → qualified ─────────────────────────────────
  const qualifiedReasons = [];
  const qp = (code, detail, owner) => qualifiedReasons.push({ code, detail, owner: owner ?? decl.owner ?? null });
  const rightsIds = asList(decl.links?.rights);
  if (rightsIds.length === 0) qp(REASON.RIGHTS_NOT_CLEARED, "no content rights/provenance record is linked", "release owner");
  for (const id of rightsIds) {
    const record = context.rights?.get(id);
    if (record?.status !== "cleared") qp(REASON.RIGHTS_NOT_CLEARED, `${id} is ${record?.status ?? "not recorded"}`, "release owner");
  }
  const measurement = decl.measurement ?? { kind: "none" };
  if (measurement.kind === "frozen_bank") {
    const without = counts.objectivesWithAcceptedAssessment == null ? objectives.length : objectives.length - counts.objectivesWithAcceptedAssessment;
    if (without > 0) qp(REASON.MEASUREMENT_NOT_ACCEPTED, `${without} of ${objectives.length} objective(s) have no assessment item accepted for import in the v3 review handoff`, "assessment owner");
  } else if (measurement.kind === "observation_protocol") {
    const without = objectives.filter((o) => !o.evidence.slotsComplete).length;
    if (without > 0) qp(REASON.MEASUREMENT_NOT_ACCEPTED, `${without} objective(s) lack an easier / on-level / harder observation protocol`, "assessment owner");
  } else if (measurement.kind === "entry_check" || measurement.kind === "adult_evidence") {
    const path = measurement.contract;
    if (typeof path !== "string" || !(context.fileExists ?? (() => true))(path)) qp(REASON.MEASUREMENT_NOT_ACCEPTED, `the ${measurement.kind} contract ${path ?? "(none)"} is not in the repository`, "assessment owner");
    if (measurement.reviewStatus !== "reviewed") qp(REASON.MEASUREMENT_NOT_ACCEPTED, `the ${measurement.kind} is ${measurement.reviewStatus ?? "unreviewed"}; a provisional entry check can guide a lesson but keeps its provisional label`, "assessment owner");
  } else {
    qp(REASON.MEASUREMENT_NOT_ACCEPTED, "no applicable measurement is declared for this row", "assessment owner");
  }
  const journeys = asList(context.journeyEvidence);
  let accepted = 0;
  if (journeys.length === 0) {
    qp(REASON.JOURNEY_NOT_EXECUTED, "no executed candidate journey is recorded for this row (a static evaluation never satisfies one)", "QA and runtime owners");
  } else {
    const needDevices = uniq(asList(decl.platforms).map((d) => (/^(ios|android)/.test(d) ? "mobile" : "web")));
    const needProfiles = asList(decl.profiles).filter((x) => x !== "functioning:standard");
    const devices = new Set();
    const profiles = new Set();
    for (const ev of journeys) {
      const cert = context.certificateJourney ? context.certificateJourney(ev.certificate, ev.journey) : null;
      if (!context.candidateSha) { qp(REASON.JOURNEY_NOT_EXECUTED, `${ev.certificate}: the matrix is not being evaluated for a candidate`, "release owner"); continue; }
      if (ev.candidateSha !== context.candidateSha || cert?.candidateSha !== context.candidateSha) { qp(REASON.JOURNEY_NOT_EXECUTED, `${ev.certificate}: evidence is for ${String(cert?.candidateSha ?? ev.candidateSha).slice(0, 12)}, not the candidate ${context.candidateSha.slice(0, 12)} — journey evidence is never carried forward`, "release owner"); continue; }
      if (cert.status !== "SATISFIED") { qp(REASON.JOURNEY_NOT_EXECUTED, `${ev.certificate}: journey ${ev.journey} is ${cert.status}`, "QA and runtime owners"); continue; }
      accepted += 1;
      for (const d of cert.deviceClasses ?? []) devices.add(d);
      for (const pr of cert.profiles ?? []) profiles.add(pr);
    }
    const missingDevices = needDevices.filter((d) => !devices.has(d));
    if (accepted > 0 && missingDevices.length) qp(REASON.JOURNEY_NOT_EXECUTED, `no accepted journey executed on ${missingDevices.join(" or ")}`, "QA and runtime owners");
    const missingProfiles = needProfiles.filter((x) => !profiles.has(x));
    if (accepted > 0 && missingProfiles.length) qp(REASON.JOURNEY_NOT_EXECUTED, `no accepted journey exercised ${missingProfiles.join(", ")}`, "QA and runtime owners");
  }
  counts.executedQualifyingJourneys = accepted;
  if (provisional && qualifiedReasons.length === 0) status = ROW_STATUS.QUALIFIED;

  const declaredBlock = decl.blocked ?? null;
  if (declaredBlock && status !== ROW_STATUS.QUALIFIED) {
    status = ROW_STATUS.BLOCKED;
  }

  // The next step follows the most fundamental thing that holds the row, so a
  // row with a declared mode is not told to declare one, and a row whose only
  // route is switched off is told that before anything else.
  const NEXT_PRIORITY = [REASON.ROUTE_NOT_ENABLED, REASON.ROUTE_NOT_BOUND, REASON.LEVEL_NOT_BOUND, REASON.PROVISIONAL_EVIDENCE_MISSING, REASON.PROVISIONAL_EVIDENCE_INSUFFICIENT, REASON.PROVISIONAL_MODE_UNDECLARED];
  const NEXT_FOR = {
    [REASON.PROVISIONAL_MODE_UNDECLARED]: "declare a practice or entry-check mode with repository evidence on this route",
    [REASON.PROVISIONAL_EVIDENCE_MISSING]: "restore or replace the evidence file(s) the practice mode cites",
    [REASON.PROVISIONAL_EVIDENCE_INSUFFICIENT]: "execute this route's suites against a real database or real services with a per-suite record (for a tutor-svc route: add the service to the database certification)",
    [REASON.ROUTE_NOT_ENABLED]: "enable the route in the committed production configuration through its own certification, or name a route that is on",
    [REASON.ROUTE_NOT_BOUND]: "bind the route to these objectives for the enrolled grades (see the reason for what is missing)",
    [REASON.LEVEL_NOT_BOUND]: "author the missing level variants, or narrow the profiles the row declares",
  };
  const next = status === ROW_STATUS.QUALIFIED ? null
    : status === ROW_STATUS.BLOCKED ? (declaredBlock?.missingDependency ?? authoredReasons[0]?.detail ?? null)
      : !authored ? "author and review the missing objective loops"
        : !provisional ? (NEXT_FOR[NEXT_PRIORITY.find((code) => provisionalReasons.some((r) => r.code === code))] ?? "resolve the reasons listed under toProvisionallyUsable")
          : "clear rights, accept the measurement and execute the candidate journey";

  return {
    ...base,
    status,
    blocked: declaredBlock,
    provisionalMode: mode,
    links: decl.links ?? null,
    reasons: {
      toAuthored: authoredReasons,
      toProvisionallyUsable: provisionalReasons,
      toQualified: qualifiedReasons,
    },
    next,
  };
}

/** Roll every computed row up. The four counts never mix. */
export function summarize(rows, { workOrderTotals, assessmentInventory = null, candidateSha = null } = {}) {
  const inventory = rows.filter((r) => r.kind === "inventory");
  const sequences = rows.filter((r) => r.kind === "sequence");
  const byStatus = (list) => Object.fromEntries(STATUS_ORDER.map((s) => [s, list.filter((r) => r.status === s).length]));
  const sum = (list, key) => list.reduce((n, r) => n + (r.counts[key] ?? 0), 0);
  return {
    candidateSha,
    denominator: {
      prek12Objectives: workOrderTotals.objectives,
      inventoryRowObjectives: sum(inventory, "objectives"),
      adultCountedSeparately: workOrderTotals.adultCountedSeparately ?? null,
    },
    counts: {
      structuralCurriculumCoverage: { complete: sum(inventory, "structuralComplete"), of: sum(inventory, "objectives") },
      reviewedPlannerCoverage: { complete: sum(inventory, "reviewedPlannerComplete"), of: sum(inventory, "objectives") },
      eligibleAssessmentInventory: assessmentInventory,
      executedQualifyingJourneys: sum(sequences, "executedQualifyingJourneys"),
    },
    rows: { inventory: byStatus(inventory), sequences: byStatus(sequences), outOfScope: rows.filter((r) => r.kind === "out_of_scope").length },
    objectivesInQualifiedSequences: uniq(sequences.filter((r) => r.status === ROW_STATUS.QUALIFIED).flatMap((r) => r.objectiveSequence ?? [])).length,
    objectivesInAuthoredOrBetterSequences: uniq(sequences.filter((r) => ["authored", "provisionally_usable", "qualified"].includes(r.status)).flatMap((r) => r.objectiveSequence ?? [])).length,
  };
}

/**
 * What each registered public claim may do, given the computed rows. A broad
 * claim stays on hold until every row its scope names is qualified.
 */
export function claimDecisions(claims, rows, pendingChanges = []) {
  const qualified = rows.filter((r) => r.kind === "sequence" && r.status === ROW_STATUS.QUALIFIED).length;
  return asList(claims).map((claim) => {
    const pending = asList(pendingChanges).find((c) => c.claim === claim.id) ?? null;
    return {
      claim: claim.id,
      state: claim.state,
      surfaces: claim.surfaces ?? [],
      decision: claim.state === "withdrawn"
        ? "withdrawn"
        : "hold: advertised over scope that is not qualified — narrow the copy and withdraw the claim, or qualify every row it names",
      qualifiedSequenceRows: qualified,
      pendingChange: pending,
    };
  });
}

export { GRADE_ORDER, gradeRank };
