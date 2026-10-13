// =============================================================================
// launch-coverage-core.mjs — P11 launch coverage matrix: validation and
// qualification. Pure (no I/O): every input is a value.
// -----------------------------------------------------------------------------
// The launch coverage matrix (docs/release/launch-coverage-matrix.json) records
// WHAT the product may claim to cover at launch, along seven dimensions:
// curriculum/version, subject, grade/age band, language, accessibility/
// learning-profile needs, device and online/offline capability.
//
// A slice is QUALIFIED only when ALL THREE of its links hold FOR EVERY
// combination of the seven dimensions it spans:
//   * rights      — every linked content rights/provenance record is
//                   "cleared" (recorded license + provenance), and the union of
//                   their declared scopes covers each (curriculum, subject,
//                   grade band, language) combination;
//   * evaluation  — a linked serving-path evaluation whose cell in the
//                   committed supported matrix (ml/evals/coverage/
//                   supported-matrix.json) IS that combination (same subject,
//                   grade band, language and curriculum) and is "supported"
//                   (all required categories passed AND a signed stage
//                   decision names the cell). One narrow cell never qualifies
//                   a wider slice: math K-2 says nothing about grades 9-12.
//                   The same holds for the LEARNING PROFILE: a cell measures
//                   the baseline profile (functioning:standard) unless the
//                   serving matrix cell itself declares `learningProfiles`, so
//                   a slice for autism / ADHD / non-verbal / switch-access
//                   learners needs a supported cell that declares each of
//                   those profiles — the standard cell never stands in;
//   * journey     — a P11 journey requirement that is SATISFIED for the exact
//                   candidate, whose satisfied real evidence executed on the
//                   slice's device class (web and/or mobile), exercised a
//                   learner of every non-baseline profile the slice spans
//                   (declared per evidence item and checked against the flow /
//                   spec text), and — for an OFFLINE slice — executed a flow
//                   that takes the device offline (airplane mode) on every
//                   platform the slice names. Known only inside a certificate
//                   evaluation; statically never satisfied.
// Anything else is UNQUALIFIED — never "supported" by default. The matrix
// cannot declare a slice qualified: status is always COMPUTED here, and a
// committed field that claims more than the computation is a validation
// problem.
//
// Advertised claims: every coverage-bearing phrase public copy uses is
// registered under `advertisedClaims` with the slices it asserts, the
// dimensions it speaks for and the surfaces (web / mobile store listing) it is
// published on. The public-claims audit (scripts/check-public-claims.mjs)
// refuses copy that carries a coverage phrase no registered claim explains,
// and copy that still carries a WITHDRAWN claim. An advertised claim that
// rests on unqualified slices is never waived: there is no exception or
// waiver field (an engineer-recorded waiver would only turn "unqualified" into
// a pass). The per-change audit lists it; the release-mode audit
// (check-public-claims.mjs --release, run by the production certificate)
// fails on it; the certificate refuses FULL_GO while any advertised claim
// rests on an unqualified slice. The claim clears only when its slices
// qualify, or when the copy is narrowed and the claim withdrawn.
// =============================================================================

export const MATRIX_SCHEMA = "aivo.launch-coverage-matrix/v1";
export const DIMENSIONS = Object.freeze(["curriculum", "subject", "gradeBand", "language", "learningProfile", "device", "connectivity"]);
/** The dimensions a rights scope and a serving evaluation cell are keyed by. */
export const CONTENT_DIMENSIONS = Object.freeze(["curriculum", "subject", "gradeBand", "language"]);
export const SLICE_STATUS = Object.freeze({ QUALIFIED: "qualified", UNQUALIFIED: "unqualified" });
export const RIGHTS_STATUSES = Object.freeze(["cleared", "partial", "unverified"]);
export const EVALUATION_KINDS = Object.freeze(["serving-matrix-cell", "serving-matrix-default"]);
export const CLAIM_STATES = Object.freeze(["advertised", "withdrawn"]);
/** Where public copy is published (scripts/release/public-scope-claims.mjs surfaceOf). */
export const CLAIM_SURFACES = Object.freeze(["web", "mobile-store"]);
/** The learning profile a serving cell measures unless it declares `learningProfiles`. */
export const BASELINE_LEARNING_PROFILE = "functioning:standard";
/** The connectivity every executed journey exercises; anything else (offline) needs its own executed flow. */
export const BASELINE_CONNECTIVITY = "online";
/** Serving-matrix states (ml/evals/coverage/supported-matrix.json `states`). */
export const SERVING_STATES = Object.freeze(["supported", "evaluated-limited", "unsupported"]);
/** Device values that are a mobile device (vs the web). */
export const MOBILE_DEVICE_RE = /^(ios|android)-/;

/** Stable reason codes for an unqualified slice. */
export const COVERAGE_REASON = Object.freeze({
  RIGHTS_MISSING: "coverage-rights-missing",
  RIGHTS_NOT_CLEARED: "coverage-rights-not-cleared",
  RIGHTS_OUT_OF_SCOPE: "coverage-rights-out-of-scope",
  EVALUATION_MISSING: "coverage-evaluation-missing",
  EVALUATION_FAILED: "coverage-evaluation-failed",
  EVALUATION_UNSUPPORTED: "coverage-evaluation-unsupported",
  EVALUATION_OUT_OF_SCOPE: "coverage-evaluation-out-of-scope",
  JOURNEY_MISSING: "coverage-journey-missing",
  JOURNEY_NOT_EXECUTED: "coverage-journey-not-executed",
  /** A non-baseline learning profile no supported evaluation cell declares. */
  PROFILE_NOT_EVALUATED: "coverage-profile-not-evaluated",
  /** A non-baseline learning profile the satisfied journey never exercised. */
  PROFILE_NOT_EXECUTED: "coverage-profile-journey-not-executed",
  /** A connectivity mode (offline) the satisfied journey never exercised on the slice's platform. */
  CONNECTIVITY_NOT_EXECUTED: "coverage-connectivity-not-executed",
});

const ID_RE = /^[a-z0-9][a-z0-9:._/-]{1,95}$/;
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const nonEmpty = (v) => typeof v === "string" && v.trim().length > 0;
const asList = (v) => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);
const comboKey = (c) => CONTENT_DIMENSIONS.map((d) => c[d]).join("/");

/** Dimension value ids (curriculum entries are objects with an `id`). */
export function dimensionValues(matrix, dim) {
  const raw = matrix?.dimensions?.[dim];
  if (!Array.isArray(raw)) return [];
  return raw.map((v) => (isObject(v) ? v.id : v)).filter((v) => typeof v === "string");
}

/** Every (curriculum, subject, gradeBand, language) combination a slice spans. */
export function sliceCombinations(slice) {
  let combos = [{}];
  for (const d of CONTENT_DIMENSIONS) {
    const vals = asList(slice?.dimensions?.[d]);
    const next = [];
    for (const c of combos) for (const v of vals) next.push({ ...c, [d]: v });
    combos = next;
  }
  return combos;
}

const listCombos = (combos, max = 6) => `${combos.slice(0, max).map(comboKey).join(", ")}${combos.length > max ? ` (+${combos.length - max} more)` : ""}`;

/** The device platform a slice device value runs on ("web", "ios", "android"). */
export function devicePlatform(device) {
  const m = /^(ios|android)-/.exec(String(device ?? ""));
  return m ? m[1] : "web";
}

/**
 * Resolve an evaluation reference against the committed serving matrix.
 * Returns {state, failedCategories, evidence, detail, covers(combo), profiles}
 * — state "unknown" when the reference cannot be resolved (never a pass). A
 * cell covers exactly its own subject/grade band/language/curriculum, and
 * measures the learning profiles it declares (`learningProfiles`), else the
 * baseline profile only; a pool default covers anything, at the default state
 * (unsupported).
 */
export function resolveEvaluation(evaluation, servingMatrix) {
  // Unresolvable: it still covers what it DECLARES (so the slice reads
  // "evaluation missing", not "out of scope"), at state unknown — never a pass.
  const declared = (c) => evaluation?.kind === "serving-matrix-default" || CONTENT_DIMENSIONS.every((d) => c?.[d] === evaluation?.[d]);
  const none = (detail) => ({ state: "unknown", failedCategories: [], evidence: [], detail, covers: declared, profiles: [BASELINE_LEARNING_PROFILE] });
  if (!isObject(evaluation)) return none("evaluation record missing");
  const pool = servingMatrix?.pools?.[evaluation.pool];
  if (!isObject(pool)) return none(`serving matrix has no pool ${evaluation.pool}`);
  if (evaluation.kind === "serving-matrix-default") {
    return { state: "unsupported", failedCategories: [], evidence: [], detail: pool.defaultReason ?? "pool defaults are not measured coverage", covers: () => true, profiles: [BASELINE_LEARNING_PROFILE] };
  }
  if (evaluation.kind !== "serving-matrix-cell") return none(`unknown evaluation kind ${evaluation.kind}`);
  const covers = (c) => CONTENT_DIMENSIONS.every((d) => c?.[d] === evaluation[d]);
  const keys = ["subject", "gradeBand", "language", "jurisdiction", "curriculum"];
  const cells = asList(pool.cells).filter((c) => keys.every((k) => nonEmpty(evaluation[k]) && c?.[k] === evaluation[k]));
  if (cells.length > 1) return none("ambiguous serving cells for the same scope");
  const cell = cells[0];
  if (!cell) {
    // No explicit cell: the pool default applies (the gateway answers
    // `unsupported` for any scope it has no evidence for).
    return { state: "unsupported", failedCategories: [], evidence: [], detail: `no cell for ${keys.map((k) => evaluation[k]).join("/")}: ${pool.defaultReason ?? "pool default"}`, covers, profiles: [BASELINE_LEARNING_PROFILE] };
  }
  const evidence = asList(cell.evidence);
  const failedCategories = [];
  const records = [];
  for (const ref of evidence) {
    const matches = asList(servingMatrix.evidence).filter((x) => x?.path === ref);
    if (matches.length === 1) records.push(matches[0]);
    const e = matches.length === 1 ? matches[0] : null;
    for (const f of asList(e?.failedCategories)) if (!failedCategories.includes(f)) failedCategories.push(f);
  }
  let state = cell.state ?? "unknown";
  let detail = cell.reason ?? "";
  if (state === "supported") {
    if (!evidence.length || records.length !== evidence.length) {
      state = "unknown";
      detail = "supported label has no uniquely resolved serving evidence";
    } else if (failedCategories.length || records.some((e) => !Number.isInteger(e.categoriesTotal) || e.categoriesTotal <= 0 || e.categoriesPassed !== e.categoriesTotal || !Array.isArray(e.failedCategories))) {
      state = "evaluated-limited";
      detail = "supported label contradicts failed or incomplete serving categories";
    }
  }
  // The profiles the cell's probe set measured — declared by the serving matrix itself, never by the launch matrix.
  const declaredProfiles = asList(cell.learningProfiles).filter((x) => typeof x === "string" && x.length > 0);
  return { state, failedCategories, evidence, detail, covers, profiles: declaredProfiles.length ? declaredProfiles : [BASELINE_LEARNING_PROFILE] };
}

/** Does a rights record's declared scope cover one combination? */
const rightsCovers = (rights, combo) => isObject(rights?.scope) && CONTENT_DIMENSIONS.every((d) => asList(rights.scope[d]).includes(combo[d]));
/** Does a rights record's scope intersect the slice at all? */
const rightsIntersects = (rights, slice) => sliceCombinations(slice).some((c) => rightsCovers(rights, c));

/** The rights and evaluation links of a slice: what is knowable without a candidate. */
function staticLinkReasons(slice, matrix, servingMatrix) {
  const reasons = [];
  const push = (code, detail) => reasons.push({ code, detail });
  const combos = sliceCombinations(slice);
  // rights / provenance: every linked record cleared, their scopes cover every combination
  const rightsRefs = asList(slice?.links?.rights);
  const cleared = [];
  if (rightsRefs.length === 0) push(COVERAGE_REASON.RIGHTS_MISSING, "no content rights/provenance record is linked");
  for (const ref of rightsRefs) {
    const rights = matrix?.rights?.[ref];
    if (!isObject(rights)) push(COVERAGE_REASON.RIGHTS_MISSING, `rights record ${ref} does not exist`);
    else if (rights.status !== "cleared" || !nonEmpty(rights.license) || !nonEmpty(rights.provenance) || asList(rights.evidence).length === 0) {
      push(COVERAGE_REASON.RIGHTS_NOT_CLEARED, `${ref}: status ${rights.status ?? "unknown"}${nonEmpty(rights.license) ? "" : ", no license recorded"}${nonEmpty(rights.provenance) ? "" : ", no provenance recorded"}`);
    } else cleared.push(rights);
  }
  if (cleared.length && cleared.length === rightsRefs.length) {
    const uncovered = combos.filter((c) => !cleared.some((r) => rightsCovers(r, c)));
    if (uncovered.length) push(COVERAGE_REASON.RIGHTS_OUT_OF_SCOPE, `the linked rights (${rightsRefs.join(", ")}) do not cover ${uncovered.length}/${combos.length} combinations: ${listCombos(uncovered)}`);
  }
  // evaluation: every combination covered by a SUPPORTED cell of exactly that combination
  const evalRefs = asList(slice?.links?.evaluation);
  let evaluationState = "unknown";
  const resolved = [];
  if (evalRefs.length === 0) push(COVERAGE_REASON.EVALUATION_MISSING, "no evaluation result is linked");
  else {
    for (const ref of evalRefs) {
      const evaluation = matrix?.evaluations?.[ref];
      if (!isObject(evaluation)) push(COVERAGE_REASON.EVALUATION_MISSING, `evaluation record ${ref} does not exist`);
      else resolved.push({ ref, ...resolveEvaluation(evaluation, servingMatrix) });
    }
    const states = new Set();
    const uncovered = [];
    const byState = { "evaluated-limited": [], unsupported: [], unknown: [] };
    for (const c of combos) {
      const covering = resolved.filter((r) => r.covers(c));
      if (covering.length === 0) {
        uncovered.push(c);
        continue;
      }
      if (covering.some((r) => r.state === "supported")) {
        states.add("supported");
        continue;
      }
      const best = covering.find((r) => r.state === "evaluated-limited") ?? covering.find((r) => r.state === "unsupported") ?? covering[0];
      const st = best.state === "evaluated-limited" || best.state === "unsupported" ? best.state : "unknown";
      states.add(st);
      byState[st].push({ combo: c, r: best });
    }
    if (uncovered.length) push(COVERAGE_REASON.EVALUATION_OUT_OF_SCOPE, `no linked evaluation covers ${uncovered.length}/${combos.length} combinations (one cell covers exactly its own subject, grade band, language and curriculum): ${listCombos(uncovered)}`);
    for (const { r, combo } of byState["evaluated-limited"].slice(0, 1)) {
      const n = byState["evaluated-limited"].length;
      push(COVERAGE_REASON.EVALUATION_FAILED, `${r.ref}: evaluated-limited${r.failedCategories.length ? ` — failed ${r.failedCategories.join(", ")}` : ""}; ${r.detail} (${n} combination${n === 1 ? "" : "s"}, e.g. ${comboKey(combo)})`.trim());
    }
    if (byState.unsupported.length) push(COVERAGE_REASON.EVALUATION_UNSUPPORTED, `unsupported for ${byState.unsupported.length}/${combos.length} combinations (${listCombos(byState.unsupported.map((x) => x.combo), 3)}) — ${byState.unsupported[0].r.detail}`);
    if (byState.unknown.length) push(COVERAGE_REASON.EVALUATION_MISSING, `${byState.unknown[0].r.ref}: ${byState.unknown[0].r.detail || "unresolvable"}`);
    evaluationState =
      uncovered.length === 0 && resolved.length === evalRefs.length && states.size === 1 && states.has("supported")
        ? "supported"
        : states.has("evaluated-limited")
          ? "evaluated-limited"
          : states.has("unsupported")
            ? "unsupported"
            : "unknown";
  }
  // learning profiles: a non-baseline profile needs, for every content combination, a SUPPORTED
  // cell that declares that profile — the baseline cell never measures an autism, ADHD,
  // non-verbal or switch-access learner.
  for (const profile of asList(slice?.dimensions?.learningProfile).filter((x) => x !== BASELINE_LEARNING_PROFILE)) {
    const uncovered = combos.filter((c) => !resolved.some((r) => r.state === "supported" && r.covers(c) && asList(r.profiles).includes(profile)));
    if (uncovered.length) {
      push(COVERAGE_REASON.PROFILE_NOT_EVALUATED, `${profile}: no supported serving evaluation declares this learning profile for ${uncovered.length}/${combos.length} combinations (a cell measures ${BASELINE_LEARNING_PROFILE} only unless the serving matrix cell declares learningProfiles): ${listCombos(uncovered, 3)}`);
    }
  }
  return { reasons, evaluationState };
}

/**
 * Qualification of ONE slice. `journeyStatus(id)` returns the status of a P11
 * journey requirement for the candidate ("SATISFIED" or anything else);
 * `journeyDevices(id)` the device classes ("web", "mobile") its satisfied
 * real evidence executed on; `journeyProfiles(id)` the learning profiles that
 * evidence exercised; `journeyConnectivity(id)` the "<mode>:<platform>" pairs
 * it exercised ("offline:android"). The static default is "not evaluated" —
 * a journey is never satisfied without a certificate evaluation, and a
 * callback that is not given proves nothing.
 */
export function qualifySlice(slice, matrix, { servingMatrix, journeyStatus = () => "NOT_EVALUATED", journeyDevices = null, journeyProfiles = null, journeyConnectivity = null } = {}) {
  const { reasons, evaluationState } = staticLinkReasons(slice, matrix, servingMatrix);
  const push = (code, detail) => reasons.push({ code, detail });
  // executed journey, on the slice's device class
  const journeyRef = slice?.links?.journey ?? null;
  if (!journeyRef) push(COVERAGE_REASON.JOURNEY_MISSING, "no journey requirement is linked");
  else {
    const status = journeyStatus(journeyRef);
    if (status !== "SATISFIED") push(COVERAGE_REASON.JOURNEY_NOT_EXECUTED, `${journeyRef}: ${status === "NOT_EVALUATED" ? "no executed real-service journey for a candidate (static evaluation)" : `journey requirement ${String(status)}`}`);
    else {
      const proven = journeyDevices ? journeyDevices(journeyRef) : new Set();
      const devices = asList(slice?.dimensions?.device);
      const needs = [...new Set(devices.map((d) => (MOBILE_DEVICE_RE.test(d) ? "mobile" : "web")))];
      const missing = needs.filter((n) => !proven.has(n));
      if (missing.length) push(COVERAGE_REASON.JOURNEY_NOT_EXECUTED, `${journeyRef} is satisfied, but none of its executed real evidence ran on ${missing.join(" or ")} (the slice's device${devices.length === 1 ? "" : "s"} ${devices.join(", ")})`);
      // Every non-baseline learning profile must have been exercised by the executed journey.
      const profiles = journeyProfiles ? journeyProfiles(journeyRef) : new Set();
      const unexercised = asList(slice?.dimensions?.learningProfile).filter((x) => x !== BASELINE_LEARNING_PROFILE && !profiles.has(x));
      if (unexercised.length) push(COVERAGE_REASON.PROFILE_NOT_EXECUTED, `${journeyRef} is satisfied, but none of its executed real evidence exercised a learner with ${unexercised.join(", ")}`);
      // Offline (any non-baseline connectivity) needs an executed flow that took the device offline, per platform.
      const exercised = journeyConnectivity ? journeyConnectivity(journeyRef) : new Set();
      const platforms = [...new Set(devices.map(devicePlatform))];
      for (const mode of asList(slice?.dimensions?.connectivity).filter((x) => x !== BASELINE_CONNECTIVITY)) {
        const notRun = platforms.filter((pf) => !exercised.has(`${mode}:${pf}`));
        if (notRun.length) push(COVERAGE_REASON.CONNECTIVITY_NOT_EXECUTED, `${journeyRef} is satisfied, but none of its executed real evidence ran ${mode} on ${notRun.join(", ")} (an ${mode} slice needs an executed flow that takes the device ${mode} on every platform it names)`);
      }
    }
  }
  return {
    id: slice?.id ?? null,
    advertised: slice?.advertised === true,
    status: reasons.length === 0 ? SLICE_STATUS.QUALIFIED : SLICE_STATUS.UNQUALIFIED,
    staticallyQualifiable: staticLinkReasons(slice, matrix, servingMatrix).reasons.length === 0,
    evaluationState,
    reasons,
  };
}

/** Compile an advertised claim's detection patterns (bounded, case-insensitive). */
export function compileClaimPattern(source) {
  if (typeof source !== "string" || source.length === 0 || source.length > 200) throw new Error("pattern must be a non-empty string of at most 200 characters");
  return new RegExp(source, "iu");
}

/** Fields that would turn "unqualified" into a pass without evidence: never accepted on a claim. */
export const WAIVER_FIELDS = Object.freeze(["exception", "exceptions", "waiver", "waivers", "ownerException", "approval", "override"]);

/**
 * Structural validation + computed qualification. Returns
 *   { problems: string[], slices: qualifySlice[], claims: [{id, state, dimensions, surfaces, patterns, qualified,
 *     unqualifiedSlices, staticallyUnqualifiedSlices}] }
 * `fileExists(relPath)` checks evidence paths; `journeyIds` is the set of P11
 * journey requirement ids the certificate requirements define.
 */
export function validateLaunchMatrix(matrix, { servingMatrix = null, fileExists = () => true, journeyIds = null, journeyStatus, journeyDevices = null, journeyProfiles = null, journeyConnectivity = null } = {}) {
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
  if (!dimensionValues(matrix, "learningProfile").includes(BASELINE_LEARNING_PROFILE)) p(`dimension learningProfile must declare the baseline profile ${BASELINE_LEARNING_PROFILE}`);
  if (!dimensionValues(matrix, "connectivity").includes(BASELINE_CONNECTIVITY)) p(`dimension connectivity must declare ${BASELINE_CONNECTIVITY}`);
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
    // A rights record declares what it covers; a record without a scope covers nothing.
    if (!isObject(r.scope)) p(`rights ${id}: a scope (${CONTENT_DIMENSIONS.join(", ")}) is required — what the rights cover`);
    else {
      for (const d of CONTENT_DIMENSIONS) {
        const vals = asList(r.scope[d]);
        if (vals.length === 0) p(`rights ${id}: scope.${d} is empty`);
        const known = new Set(dimensionValues(matrix, d));
        for (const v of vals) if (!known.has(v)) p(`rights ${id}: scope.${d} value ${v} is not declared in dimensions.${d}`);
      }
    }
  }
  // evaluation records
  for (const [id, e] of Object.entries(matrix.evaluations ?? {})) {
    if (!ID_RE.test(id)) p(`evaluation id ${id} is malformed`);
    if (!isObject(e) || !EVALUATION_KINDS.includes(e.kind)) {
      p(`evaluation ${id}: kind must be one of ${EVALUATION_KINDS.join("/")}`);
      continue;
    }
    if (isObject(servingMatrix) && !isObject(servingMatrix.pools?.[e.pool])) p(`evaluation ${id}: the serving matrix has no pool ${e.pool}`);
    // The profiles an evaluation measured are the serving matrix cell's to declare, never the launch matrix's.
    for (const k of ["learningProfile", "learningProfiles", "profiles"]) if (Object.hasOwn(e, k)) p(`evaluation ${id}: "${k}" may not be declared here — the serving matrix cell it resolves to declares the learning profiles its probe set measured`);
  }
  // slices
  const sliceIds = new Set();
  const slices = [];
  const byId = new Map();
  for (const s of asList(matrix.slices)) {
    if (!isObject(s) || !ID_RE.test(String(s.id ?? ""))) {
      p(`slice ${JSON.stringify(s?.id)} needs a well-formed id`);
      continue;
    }
    if (sliceIds.has(s.id)) p(`slice ${s.id} is declared twice`);
    sliceIds.add(s.id);
    byId.set(s.id, s);
    for (const d of DIMENSIONS) {
      const vals = asList(s.dimensions?.[d]);
      if (vals.length === 0) p(`slice ${s.id}: dimension ${d} is empty (name the values it covers)`);
      const known = new Set(dimensionValues(matrix, d));
      for (const v of vals) if (!known.has(v)) p(`slice ${s.id}: ${d} value ${v} is not declared in dimensions.${d}`);
    }
    if (typeof s.advertised !== "boolean") p(`slice ${s.id}: advertised must be true or false (never implied)`);
    const links = s.links ?? {};
    for (const ref of asList(links.rights)) {
      if (!isObject(matrix.rights?.[ref])) p(`slice ${s.id}: rights link ${ref} does not resolve`);
      // A decorative link (rights that cover none of the slice) is refused: it could only make the slice look sourced.
      else if (isObject(matrix.rights[ref].scope) && !rightsIntersects(matrix.rights[ref], s)) p(`slice ${s.id}: rights link ${ref} covers none of the slice's combinations`);
    }
    for (const ref of asList(links.evaluation)) if (!isObject(matrix.evaluations?.[ref])) p(`slice ${s.id}: evaluation link ${ref} does not resolve`);
    if (links.journey && journeyIds && !journeyIds.has(links.journey)) p(`slice ${s.id}: journey link ${links.journey} is not a P11 journey requirement`);
    // Qualification is COMPUTED from the three links, never declared: a
    // committed status field could only ever say more than the evidence.
    for (const k of ["status", "qualified", "supported", "state"]) {
      if (Object.hasOwn(s, k)) p(`slice ${s.id}: "${k}" may not be declared — a slice's qualification is computed from its rights, evaluation and executed-journey links`);
    }
    slices.push(qualifySlice(s, matrix, { servingMatrix, journeyStatus, journeyDevices, journeyProfiles, journeyConnectivity }));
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
    const dims = asList(c.dimensions);
    if (dims.length === 0) p(`advertised claim ${c.id}: name the coverage dimensions it speaks for (dimensions)`);
    for (const d of dims) if (!DIMENSIONS.includes(d)) p(`advertised claim ${c.id}: unknown dimension ${d}`);
    const surfaces = asList(c.surfaces);
    if (surfaces.length === 0) p(`advertised claim ${c.id}: name the surfaces it is published on (surfaces: ${CLAIM_SURFACES.join("/")})`);
    for (const sf of surfaces) if (!CLAIM_SURFACES.includes(sf)) p(`advertised claim ${c.id}: unknown surface ${sf}`);
    const refs = asList(c.slices);
    if (refs.length === 0) p(`advertised claim ${c.id}: it must name the slices it asserts`);
    for (const r of refs) if (!sliceIds.has(r)) p(`advertised claim ${c.id}: slice ${r} does not exist`);
    const assertedSlices = slices.filter((s) => refs.includes(s.id));
    for (const s of assertedSlices) {
      if (c.state === "advertised" && !s.advertised) p(`advertised claim ${c.id} asserts slice ${s.id}, which the matrix records as not advertised`);
    }
    // The device dimension of the surface: a store-listing claim asserts mobile slices, a web claim web slices.
    const devicesOf = (id) => asList(byId.get(id)?.dimensions?.device);
    if (surfaces.includes("mobile-store") && !refs.some((id) => devicesOf(id).some((d) => MOBILE_DEVICE_RE.test(d)))) p(`advertised claim ${c.id} is published on the mobile store listing but asserts no mobile-device slice`);
    if (surfaces.includes("web") && refs.length && !refs.some((id) => devicesOf(id).includes("web"))) p(`advertised claim ${c.id} is published on the web but asserts no web slice`);
    const unqualified = assertedSlices.filter((s) => s.status !== SLICE_STATUS.QUALIFIED).map((s) => s.id);
    const staticallyUnqualified = assertedSlices.filter((s) => !s.staticallyQualifiable).map((s) => s.id);
    // No waiver: an unqualified advertised claim clears only by qualifying its
    // slices, or by narrowing the copy and withdrawing the claim.
    for (const k of WAIVER_FIELDS) {
      if (Object.hasOwn(c, k)) p(`advertised claim ${c.id}: "${k}" is not accepted — an unqualified advertised claim is never waived; qualify its slices, or narrow the copy and withdraw the claim`);
    }
    claims.push({
      id: c.id,
      state: c.state,
      dimensions: dims,
      surfaces,
      patterns: patterns.filter((x) => typeof x === "string"),
      qualified: c.state === "advertised" && refs.length > 0 && unqualified.length === 0,
      unqualifiedSlices: unqualified,
      staticallyUnqualifiedSlices: staticallyUnqualified,
    });
  }
  return { problems, slices, claims };
}
