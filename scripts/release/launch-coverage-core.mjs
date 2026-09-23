// =============================================================================
// launch-coverage-core.mjs — P11 launch coverage matrix: validation and
// qualification. Pure (no I/O): every input is a value.
// -----------------------------------------------------------------------------
// The launch coverage matrix (docs/release/launch-coverage-matrix.json) records
// WHAT the product may claim to cover at launch, along seven dimensions:
// curriculum/version, subject, grade/age band, language, accessibility/
// learning-profile needs, device and online/offline capability.
//
// A slice is QUALIFIED only when ALL THREE of its links hold:
//   * rights      — a content rights/provenance record with a recorded license
//                   and provenance whose status is "cleared";
//   * evaluation  — a serving-path evaluation cell in the committed supported
//                   matrix (ml/evals/coverage/supported-matrix.json) whose
//                   state is "supported" (all required categories passed AND a
//                   signed stage decision names the cell);
//   * journey     — a P11 journey requirement that is SATISFIED for the exact
//                   candidate (known only inside a certificate evaluation;
//                   statically it is never satisfied).
// Anything else is UNQUALIFIED — never "supported" by default. The matrix
// cannot declare a slice qualified: status is always COMPUTED here, and a
// committed field that claims more than the computation is a validation
// problem.
//
// Advertised claims: every coverage-bearing phrase public copy uses is
// registered under `advertisedClaims` with the slices it asserts; the
// public-claims audit (scripts/check-public-claims.mjs) refuses copy that
// carries a coverage phrase no registered claim explains, and the production
// certificate refuses FULL_GO while any advertised claim rests on an
// unqualified slice.
// =============================================================================

export const MATRIX_SCHEMA = "aivo.launch-coverage-matrix/v1";
export const DIMENSIONS = Object.freeze(["curriculum", "subject", "gradeBand", "language", "learningProfile", "device", "connectivity"]);
export const SLICE_STATUS = Object.freeze({ QUALIFIED: "qualified", UNQUALIFIED: "unqualified" });
export const RIGHTS_STATUSES = Object.freeze(["cleared", "partial", "unverified"]);
export const EVALUATION_KINDS = Object.freeze(["serving-matrix-cell", "serving-matrix-default"]);
export const CLAIM_STATES = Object.freeze(["advertised", "withdrawn"]);
/** Serving-matrix states (ml/evals/coverage/supported-matrix.json `states`). */
export const SERVING_STATES = Object.freeze(["supported", "evaluated-limited", "unsupported"]);

/** Stable reason codes for an unqualified slice. */
export const COVERAGE_REASON = Object.freeze({
  RIGHTS_MISSING: "coverage-rights-missing",
  RIGHTS_NOT_CLEARED: "coverage-rights-not-cleared",
  EVALUATION_MISSING: "coverage-evaluation-missing",
  EVALUATION_FAILED: "coverage-evaluation-failed",
  EVALUATION_UNSUPPORTED: "coverage-evaluation-unsupported",
  JOURNEY_MISSING: "coverage-journey-missing",
  JOURNEY_NOT_EXECUTED: "coverage-journey-not-executed",
});

const ID_RE = /^[a-z0-9][a-z0-9:._/-]{1,95}$/;
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const nonEmpty = (v) => typeof v === "string" && v.trim().length > 0;
const asList = (v) => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);

/** Dimension value ids (curriculum entries are objects with an `id`). */
export function dimensionValues(matrix, dim) {
  const raw = matrix?.dimensions?.[dim];
  if (!Array.isArray(raw)) return [];
  return raw.map((v) => (isObject(v) ? v.id : v)).filter((v) => typeof v === "string");
}

/**
 * Resolve an evaluation reference against the committed serving matrix.
 * Returns {state, failedCategories, evidence, detail} — state "unknown" when
 * the reference cannot be resolved (never a pass).
 */
export function resolveEvaluation(evaluation, servingMatrix) {
  if (!isObject(evaluation)) return { state: "unknown", failedCategories: [], evidence: [], detail: "evaluation record missing" };
  const pool = servingMatrix?.pools?.[evaluation.pool];
  if (!isObject(pool)) return { state: "unknown", failedCategories: [], evidence: [], detail: `serving matrix has no pool ${evaluation.pool}` };
  if (evaluation.kind === "serving-matrix-default") {
    return { state: pool.defaultState ?? "unknown", failedCategories: [], evidence: [], detail: pool.defaultReason ?? "pool default" };
  }
  if (evaluation.kind !== "serving-matrix-cell") return { state: "unknown", failedCategories: [], evidence: [], detail: `unknown evaluation kind ${evaluation.kind}` };
  const keys = ["subject", "gradeBand", "language", "jurisdiction", "curriculum"];
  const cell = (pool.cells ?? []).find((c) => keys.every((k) => c?.[k] === evaluation[k]));
  if (!cell) {
    // No explicit cell: the pool default applies (the gateway answers
    // `unsupported` for any scope it has no evidence for).
    return { state: pool.defaultState ?? "unknown", failedCategories: [], evidence: [], detail: `no cell for ${keys.map((k) => evaluation[k]).join("/")}: ${pool.defaultReason ?? "pool default"}` };
  }
  const evidence = asList(cell.evidence);
  const failedCategories = [];
  for (const ref of evidence) {
    const e = (servingMatrix.evidence ?? []).find((x) => x?.path === ref);
    for (const f of asList(e?.failedCategories)) if (!failedCategories.includes(f)) failedCategories.push(f);
  }
  return { state: cell.state ?? "unknown", failedCategories, evidence, detail: cell.reason ?? "" };
}

/**
 * Qualification of ONE slice. `journeyStatus(id)` returns the status of a P11
 * journey requirement for the candidate ("SATISFIED" or anything else); the
 * static default is "not evaluated" — a journey is never satisfied without a
 * certificate evaluation.
 */
export function qualifySlice(slice, matrix, { servingMatrix, journeyStatus = () => "NOT_EVALUATED" } = {}) {
  const reasons = [];
  const push = (code, detail) => reasons.push({ code, detail });
  // rights / provenance
  const rightsRef = slice?.links?.rights ?? null;
  const rights = rightsRef ? matrix?.rights?.[rightsRef] : null;
  if (!rightsRef || !isObject(rights)) push(COVERAGE_REASON.RIGHTS_MISSING, rightsRef ? `rights record ${rightsRef} does not exist` : "no content rights/provenance record is linked");
  else if (rights.status !== "cleared" || !nonEmpty(rights.license) || !nonEmpty(rights.provenance)) {
    push(COVERAGE_REASON.RIGHTS_NOT_CLEARED, `${rightsRef}: status ${rights.status ?? "unknown"}${nonEmpty(rights.license) ? "" : ", no license recorded"}${nonEmpty(rights.provenance) ? "" : ", no provenance recorded"}`);
  }
  // evaluation
  const evalRef = slice?.links?.evaluation ?? null;
  const evaluation = evalRef ? matrix?.evaluations?.[evalRef] : null;
  let evaluationState = "unknown";
  if (!evalRef || !isObject(evaluation)) push(COVERAGE_REASON.EVALUATION_MISSING, evalRef ? `evaluation record ${evalRef} does not exist` : "no evaluation result is linked");
  else {
    const r = resolveEvaluation(evaluation, servingMatrix);
    evaluationState = r.state;
    if (r.state === "supported") {
      /* qualifies this link */
    } else if (r.state === "evaluated-limited") {
      push(COVERAGE_REASON.EVALUATION_FAILED, `${evalRef}: evaluated-limited${r.failedCategories.length ? ` — failed ${r.failedCategories.join(", ")}` : ""}; ${r.detail}`.trim());
    } else if (r.state === "unsupported") {
      push(COVERAGE_REASON.EVALUATION_UNSUPPORTED, `${evalRef}: unsupported — ${r.detail}`);
    } else push(COVERAGE_REASON.EVALUATION_MISSING, `${evalRef}: ${r.detail || "unresolvable"}`);
  }
  // executed journey
  const journeyRef = slice?.links?.journey ?? null;
  if (!journeyRef) push(COVERAGE_REASON.JOURNEY_MISSING, "no journey requirement is linked");
  else {
    const status = journeyStatus(journeyRef);
    if (status !== "SATISFIED") push(COVERAGE_REASON.JOURNEY_NOT_EXECUTED, `${journeyRef}: ${status === "NOT_EVALUATED" ? "no executed real-service journey for a candidate (static evaluation)" : `journey requirement ${String(status)}`}`);
  }
  return {
    id: slice?.id ?? null,
    advertised: slice?.advertised === true,
    status: reasons.length === 0 ? SLICE_STATUS.QUALIFIED : SLICE_STATUS.UNQUALIFIED,
    evaluationState,
    reasons,
  };
}

/** Compile an advertised claim's detection patterns (bounded, case-insensitive). */
export function compileClaimPattern(source) {
  if (typeof source !== "string" || source.length === 0 || source.length > 200) throw new Error("pattern must be a non-empty string of at most 200 characters");
  return new RegExp(source, "iu");
}

/**
 * Structural validation + computed qualification. Returns
 *   { problems: string[], slices: qualifySlice[], claims: [{id, state, qualified, unqualifiedSlices}] }
 * `fileExists(relPath)` checks evidence paths; `journeyIds` is the set of P11
 * journey requirement ids the certificate requirements define.
 */
export function validateLaunchMatrix(matrix, { servingMatrix = null, fileExists = () => true, journeyIds = null, journeyStatus } = {}) {
  const problems = [];
  const p = (m) => problems.push(m);
  if (!isObject(matrix) || matrix.schema !== MATRIX_SCHEMA) return { problems: [`not a ${MATRIX_SCHEMA} document`], slices: [], claims: [] };
  if (!nonEmpty(matrix.version)) p("version is required");
  if (!isObject(servingMatrix)) p("the serving evaluation matrix could not be read — no evaluation can resolve");
  if (!isObject(matrix.dimensions)) p("dimensions are required");
  for (const d of DIMENSIONS) {
    const values = dimensionValues(matrix, d);
    if (values.length === 0) p(`dimension ${d} declares no values`);
    if (new Set(values).size !== values.length) p(`dimension ${d} declares a value twice`);
  }
  for (const c of asList(matrix.dimensions?.curriculum)) {
    if (!isObject(c) || !nonEmpty(c.id) || !nonEmpty(c.version)) p(`curriculum ${JSON.stringify(c)} needs an id and a version`);
    else if (nonEmpty(c.catalogue) && !fileExists(c.catalogue)) p(`curriculum ${c.id}: catalogue ${c.catalogue} does not exist`);
  }
  // rights records
  for (const [id, r] of Object.entries(matrix.rights ?? {})) {
    if (!ID_RE.test(id)) p(`rights id ${id} is malformed`);
    if (!isObject(r)) {
      p(`rights ${id} is not an object`);
      continue;
    }
    if (!RIGHTS_STATUSES.includes(r.status)) p(`rights ${id}: status ${r.status} is not one of ${RIGHTS_STATUSES.join("/")}`);
    if (r.status === "cleared" && (!nonEmpty(r.license) || !nonEmpty(r.provenance))) p(`rights ${id}: "cleared" needs a recorded license AND provenance`);
    const ev = asList(r.evidence);
    if (r.status === "cleared" && ev.length === 0) p(`rights ${id}: "cleared" needs evidence paths`);
    for (const path of ev) if (!fileExists(path)) p(`rights ${id}: evidence path ${path} does not exist`);
  }
  // evaluation records
  for (const [id, e] of Object.entries(matrix.evaluations ?? {})) {
    if (!ID_RE.test(id)) p(`evaluation id ${id} is malformed`);
    if (!isObject(e) || !EVALUATION_KINDS.includes(e.kind)) {
      p(`evaluation ${id}: kind must be one of ${EVALUATION_KINDS.join("/")}`);
      continue;
    }
    if (isObject(servingMatrix) && !isObject(servingMatrix.pools?.[e.pool])) p(`evaluation ${id}: the serving matrix has no pool ${e.pool}`);
  }
  // slices
  const sliceIds = new Set();
  const slices = [];
  for (const s of asList(matrix.slices)) {
    if (!isObject(s) || !ID_RE.test(String(s.id ?? ""))) {
      p(`slice ${JSON.stringify(s?.id)} needs a well-formed id`);
      continue;
    }
    if (sliceIds.has(s.id)) p(`slice ${s.id} is declared twice`);
    sliceIds.add(s.id);
    for (const d of DIMENSIONS) {
      const vals = asList(s.dimensions?.[d]);
      if (vals.length === 0) p(`slice ${s.id}: dimension ${d} is empty (name the values it covers)`);
      const known = new Set(dimensionValues(matrix, d));
      for (const v of vals) if (!known.has(v)) p(`slice ${s.id}: ${d} value ${v} is not declared in dimensions.${d}`);
    }
    if (typeof s.advertised !== "boolean") p(`slice ${s.id}: advertised must be true or false (never implied)`);
    const links = s.links ?? {};
    if (links.rights && !isObject(matrix.rights?.[links.rights])) p(`slice ${s.id}: rights link ${links.rights} does not resolve`);
    if (links.evaluation && !isObject(matrix.evaluations?.[links.evaluation])) p(`slice ${s.id}: evaluation link ${links.evaluation} does not resolve`);
    if (links.journey && journeyIds && !journeyIds.has(links.journey)) p(`slice ${s.id}: journey link ${links.journey} is not a P11 journey requirement`);
    // Qualification is COMPUTED from the three links, never declared: a
    // committed status field could only ever say more than the evidence.
    for (const k of ["status", "qualified", "supported", "state"]) {
      if (Object.hasOwn(s, k)) p(`slice ${s.id}: "${k}" may not be declared — a slice's qualification is computed from its rights, evaluation and executed-journey links`);
    }
    slices.push(qualifySlice(s, matrix, { servingMatrix, journeyStatus }));
  }
  if (slices.length === 0) p("the matrix declares no slices");
  // advertised claims
  const claims = [];
  const claimIds = new Set();
  for (const c of asList(matrix.advertisedClaims)) {
    if (!isObject(c) || !ID_RE.test(String(c.id ?? ""))) {
      p(`advertised claim ${JSON.stringify(c?.id)} needs a well-formed id`);
      continue;
    }
    if (claimIds.has(c.id)) p(`advertised claim ${c.id} is declared twice`);
    claimIds.add(c.id);
    if (!CLAIM_STATES.includes(c.state)) p(`advertised claim ${c.id}: state must be one of ${CLAIM_STATES.join("/")}`);
    const patterns = asList(c.patterns);
    if (patterns.length === 0) p(`advertised claim ${c.id}: at least one detection pattern is required`);
    for (const src of patterns) {
      try {
        compileClaimPattern(src);
      } catch (err) {
        p(`advertised claim ${c.id}: pattern ${JSON.stringify(src)} is invalid (${err.message})`);
      }
    }
    const refs = asList(c.slices);
    if (refs.length === 0) p(`advertised claim ${c.id}: it must name the slices it asserts`);
    for (const r of refs) if (!sliceIds.has(r)) p(`advertised claim ${c.id}: slice ${r} does not exist`);
    const assertedSlices = slices.filter((s) => refs.includes(s.id));
    for (const s of assertedSlices) {
      if (c.state === "advertised" && !s.advertised) p(`advertised claim ${c.id} asserts slice ${s.id}, which the matrix records as not advertised`);
    }
    const unqualified = assertedSlices.filter((s) => s.status !== SLICE_STATUS.QUALIFIED).map((s) => s.id);
    claims.push({ id: c.id, state: c.state, qualified: c.state === "advertised" && refs.length > 0 && unqualified.length === 0, unqualifiedSlices: unqualified });
  }
  return { problems, slices, claims };
}
