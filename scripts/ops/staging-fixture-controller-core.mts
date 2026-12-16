/**
 * staging-fixture-controller-core.mts — pure convergence logic for the staging
 * fixture controller (AIVO-DR-0021-C · Prompt 2).
 * =============================================================================
 * This module holds everything that can be proven WITHOUT a network:
 *
 *   - the required-state.yaml subset parser (dependency-free, targeted at that
 *     one canonical file — never a general YAML implementation),
 *   - the production rejection (host + namespace patterns; structurally
 *     unavoidable — `runController` evaluates it before touching any API and
 *     no option exists that skips it),
 *   - the per-alias converge/verify/reset/renew/cleanup state machine,
 *   - manifest assembly + the secret self-scan.
 *
 * The HTTP layer is INJECTED (`ControllerDeps.api`): the CLI wires real
 * staging calls, the unit tests wire an in-memory fake. The staging fixture
 * routes (`/api/__test__/*`, header-authenticated with FIXTURE_AUTH_TOKEN)
 * arrive as the `fixtures` capability group; when the CLI cannot wire it the
 * affected aliases fail honestly with one of two machine-readable classes:
 *
 *   - `fixture-auth:`      FIXTURE_AUTH_TOKEN was not provided to the run, or
 *   - `staging-test-mode:` the service answered 404 — its *_TEST_MODE flag /
 *                          FIXTURE_AUTH_TOKEN are not enabled in
 *                          infra/helm/aivo-service/values-staging.yaml.
 *
 * Capability groups with NO trusted staging route (none remain today beyond
 * profile completion) keep the older `unimplemented-api:` prefix.
 *
 * Nothing here prints or embeds a secret: credentials/PINs/tokens travel only
 * through the injected env record and leave as `sha256:<12 hex>` fingerprints.
 */
import { createHash, randomUUID } from "node:crypto";
import {
  FIXTURE_ALIASES,
  ALIAS_ENV_BRIDGE,
  BRIDGE_PLATFORMS,
  FIXTURE_SCHEMA_VERSION,
  isSecretEnvName,
  platformEnvName,
  type BridgePlatform,
  assertValidManifest,
  contentChecksum,
  resolvedEnvChecksum,
  type FixtureAlias,
  type FixtureEntry,
  type FixtureGrantReport,
  type FixtureMutableLease,
  type FixturePostcondition,
  type FixtureReadiness,
  type FixtureRosterReport,
  type FixtureStateHashes,
  type FixtureSubjectSelectionReport,
  type FixtureVerification,
  type JourneyFixtureManifest,
} from "../../e2e/fixtures/schema.ts";
import {
  FixtureLeaseManager,
  isExpired,
  leaseOwner as buildLeaseOwner,
  sanitizeLane,
  type LeaseRecord,
  type LeaseStore,
} from "./fixture-lease.mts";
import { deviceFamilyInvitation, type FamilyJourneyRequest } from "./device-family-invitation.mts";
import { ensureDeviceInvitationIssuer } from "./device-invitation-issuer.mts";
import { canonicalEmail, deriveCollabEmail, deriveDeviceCollabEmail, deriveCollabPassword } from "../ci/collab-credentials.mjs";

// ─────────────────────────────────────────────────────────────────────────────
// required-state.yaml (canonical contract) — targeted subset parser
// ─────────────────────────────────────────────────────────────────────────────

type YamlNode = string | YamlNode[] | { [k: string]: YamlNode };

/**
 * Parse the exact YAML subset required-state.yaml uses: nested maps by
 * two-space indent, `key: value` scalars, `key: [flow, lists]`, `- item`
 * block lists whose items may WRAP onto deeper-indented continuation lines,
 * full-line comments. Fails closed on anything it does not recognize rather
 * than guessing. Not a general YAML parser — do not reuse it for other files.
 */
export function parseYamlSubset(text: string): { [k: string]: YamlNode } {
  interface Line { indent: number; body: string }
  const lines: Line[] = [];
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim() || /^\s*#/.test(raw)) continue;
    const indent = raw.match(/^ */)![0].length;
    lines.push({ indent, body: raw.trim() });
  }
  const unquote = (s: string): string => {
    const t = s.trim();
    if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
      return t.slice(1, -1);
    }
    return t;
  };
  const flowList = (s: string): string[] =>
    s.slice(1, -1).split(",").map((p) => unquote(p)).filter((p) => p.length > 0);

  // A list item is a MAP item (`- alias: learner.alpha` + deeper `key: value`
  // lines) only when its first token is a strict key — no spaces, no slashes
  // before the colon. Every prose item in this document ("POST /api/auth/token
  // succeeds…", "authenticated parent exists…") fails that test and keeps the
  // wrapped-scalar behavior it has always had.
  const STRICT_KEY = /^[A-Za-z_][A-Za-z0-9_.-]*:(\s|$)/;

  let i = 0;
  function parseBlock(indent: number): YamlNode {
    // List block?
    if (i < lines.length && lines[i].indent === indent && lines[i].body.startsWith("- ")) {
      const out: YamlNode[] = [];
      while (i < lines.length && lines[i].indent === indent && lines[i].body.startsWith("- ")) {
        const itemBody = lines[i].body.slice(2).trim();
        if (STRICT_KEY.test(itemBody)) {
          // Sequence-of-mappings: re-present the item's first line as an
          // ordinary map entry at the continuation indent (`- ` is exactly two
          // columns wide) and let the map branch consume the whole item.
          lines[i] = { indent: indent + 2, body: itemBody };
          out.push(parseBlock(indent + 2));
          continue;
        }
        let item = itemBody;
        i++;
        // Continuation lines: deeper indent, not a new list item at this level.
        while (i < lines.length && lines[i].indent > indent && !lines[i].body.startsWith("- ")) {
          item += ` ${lines[i].body}`;
          i++;
        }
        out.push(unquote(item));
      }
      return out;
    }
    // Map block.
    const map: { [k: string]: YamlNode } = {};
    while (i < lines.length && lines[i].indent === indent && !lines[i].body.startsWith("- ")) {
      const m = lines[i].body.match(/^([^:]+):\s*(.*)$/);
      if (!m) throw new Error(`required-state.yaml parser: unrecognized line "${lines[i].body}"`);
      const key = unquote(m[1]);
      const rest = m[2];
      i++;
      if (rest === "") {
        if (i < lines.length && lines[i].indent > indent) {
          map[key] = parseBlock(lines[i].indent);
        } else {
          map[key] = {};
        }
      } else if (rest.startsWith("[") && rest.endsWith("]")) {
        map[key] = flowList(rest);
      } else {
        map[key] = unquote(rest);
      }
    }
    return map;
  }
  const root = parseBlock(0);
  if (Array.isArray(root) || typeof root !== "object") {
    throw new Error("required-state.yaml parser: document root must be a map");
  }
  return root;
}

/** One EXACT roster row from `canonical.roster.learners` / `canonical.foreignRoster.learners`. */
export interface CanonicalLearnerSpec {
  alias: FixtureAlias;
  /** The stored display name; its last token is the E2E namespace marker. */
  name: string;
  gradeBand: string;
  onboarding: "complete" | "setup_needed" | "any";
}

/**
 * The machine-readable EXACT contract (`canonical:` in required-state.yaml).
 * The prose `aliases:` blocks say what each identity MEANS; this says what
 * must be TRUE, so convergence is an equality check over the E2E namespace
 * rather than a subset check that tolerated stale learners.
 */
export interface CanonicalContract {
  /** Namespace marker: a learner is E2E-managed iff its display name ends with this token. */
  learnerNameMarker: string;
  /** Derived-account local-part tags (reported, never printed as addresses). */
  accountTags: string[];
  /**
   * Per-run TRANSIENT learners (`canonical.namespace.transientLearners`), or
   * null when the contract declares none. Journeys that exercise "add a
   * learner" (onboarding-school-*) must create a learner every run; named
   * inside the namespace (the pattern must end in the marker) they are
   * E2E-managed — removable through the namespace-guarded route — yet never
   * counted against the EXACT canonical roster. A lane holding the
   * `parent.roster` lease reaps them; every other lane only asserts that no
   * more than `maxResident` exist, which is how unbounded growth (nightly
   * 35815707186's iPad roster: 40+ `Ctl<run>`/`Ext<run>` chips accreted
   * outside the namespace, never removable) now fails loudly instead.
   */
  transientLearners: { pattern: RegExp; source: string; maxResident: number } | null;
  /** Pre-namespace onboarding learners and retired marker-first canon names. */
  legacyDebris: { perRunPattern: RegExp; markerFirstNames: string[] } | null;
  /**
   * BOUNDED therapist caseload (`canonical.therapistCaseload`, mobile E2E P06
   * review), or null when the contract declares none. A caseload link from
   * the E2E therapist to a learner of THIS parent other than `learner` is
   * STALE when the learner's name is E2E-managed or EXACTLY one of the
   * `retiredCanonNames` (the pre-#182 spelling of a current canon name —
   * validated against the roster rows, never a pattern). The parent.roster
   * lease holder revokes stale links (soft, through the parent's own team
   * route); every run asserts at most `maxStaleResident` remain.
   */
  therapistCaseload: { learnerAlias: FixtureAlias; retiredCanonNames: string[]; maxStaleResident: number } | null;
  roster: { rosterCount: number; learners: CanonicalLearnerSpec[] };
  foreignRoster: { rosterCount: number; learners: CanonicalLearnerSpec[] };
  grants: {
    learner: string;
    relationship: string;
    status: string;
    grantCount: number;
    requiredPermissions: string[];
    withheldSection: string;
  };
  entitlement: { subject: string; planId: string; chargeable: boolean; catalogPlanIds: string[] };
  subjectSelection: {
    subject: string;
    /** EXACT selected set (ids or display names), not a floor. */
    selectedSubjectIds: string[];
    targetUnselected: boolean;
    resetBefore: string[];
  };
  roleMemberships: Record<string, string>;
  /**
   * The EXACT lesson tutor the learner lesson journeys drive
   * (`canonical.lessonTutor`), or null when the contract omits it. Published
   * as MAESTRO_LESSON_TUTOR_SLUG by the lesson_tutor.content_qualified alias
   * so flows tap tutors-card-<slug> instead of a broad "Meet .*" first-match,
   * so the health gate can prove the slug is UNLOCKED through the
   * learner-facing entitlement endpoint, and only once that alias has proven
   * the tutor's content is qualified for the lesson learner's level.
   */
  lessonTutor: { slug: string; learner: string } | null;
  /**
   * parent.primary's stored interface language (`canonical.accountLanguage`),
   * or null when the contract omits it. The app re-applies the SERVER-stored
   * uiLocale on every sign-in and no UI/API deletes the row, so residue from
   * an interrupted language flow re-poisons every later English copy assert
   * until something heals it — that something is converge.
   */
  accountLanguage: { uiLocale: string } | null;
  /** Records the contract intentionally allows to vary — never counted, never removed. */
  allowedToVary: string[];
}

/** `mutableLeases:` — exclusive, expiring ownership of the mutable identities. */
export interface MutableLeaseContract {
  resources: string[];
  ttlMinutes: number;
  staleTakeover: boolean;
}

export interface RequiredState {
  schemaVersion: number;
  revision: string;
  environment: string;
  rejectedHosts: string[];
  rejectedNamespacePatterns: string[];
  platforms: string[];
  ttlMinutes: number;
  inviteTtlMinutes: number;
  canonical: CanonicalContract;
  mutableLeases: MutableLeaseContract;
  aliases: Record<string, { kind: string; converge: string[]; verify: string[] }>;
}

export function parseRequiredState(text: string): RequiredState {
  const doc = parseYamlSubset(text);
  const rej = doc.rejectedEnvironments as { [k: string]: YamlNode } | undefined;
  const leases = doc.leases as { [k: string]: YamlNode } | undefined;
  const hosts = (rej?.hosts as string[] | undefined) ?? [];
  const patterns = (rej?.namespacePatterns as string[] | undefined) ?? [];
  // FAIL CLOSED: a contract without rejection rules must never silently allow
  // everything — refuse to run at all.
  if (hosts.length === 0 || patterns.length === 0) {
    throw new Error(
      "required-state.yaml is missing rejectedEnvironments.hosts / namespacePatterns — refusing to run without production-rejection rules",
    );
  }
  const aliases: RequiredState["aliases"] = {};
  const aliasDoc = (doc.aliases ?? {}) as { [k: string]: YamlNode };
  for (const [name, spec] of Object.entries(aliasDoc)) {
    const s = spec as { [k: string]: YamlNode };
    aliases[name] = {
      kind: String(s.kind ?? "unknown"),
      converge: (s.converge as string[] | undefined) ?? [],
      verify: (s.verify as string[] | undefined) ?? [],
    };
  }
  return {
    schemaVersion: Number(doc.schemaVersion ?? 0),
    revision: String(doc.revision ?? ""),
    environment: String(doc.environment ?? "staging"),
    rejectedHosts: hosts,
    rejectedNamespacePatterns: patterns,
    platforms: (leases?.platforms as string[] | undefined) ?? ["shared"],
    ttlMinutes: Number(leases?.ttlMinutes ?? 120),
    inviteTtlMinutes: Number(leases?.inviteTtlMinutes ?? 30),
    canonical: parseCanonical(doc.canonical as { [k: string]: YamlNode } | undefined),
    mutableLeases: parseMutableLeases(doc.mutableLeases as { [k: string]: YamlNode } | undefined),
    aliases,
  };
}

/** Parse (and FAIL CLOSED on) the exact canonical contract. */
function parseCanonical(node: { [k: string]: YamlNode } | undefined): CanonicalContract {
  if (!node || typeof node !== "object") {
    throw new Error(
      "required-state.yaml is missing the `canonical:` block — refusing to run: without the exact contract " +
        "convergence would silently degrade to the subset check that tolerated stale E2E learners",
    );
  }
  const str = (v: YamlNode | undefined, fallback = ""): string =>
    typeof v === "string" ? v : fallback;
  const list = (v: YamlNode | undefined): string[] => (Array.isArray(v) ? v.map((x) => String(x)) : []);
  const map = (v: YamlNode | undefined): { [k: string]: YamlNode } =>
    v && typeof v === "object" && !Array.isArray(v) ? (v as { [k: string]: YamlNode }) : {};

  const ns = map(node.namespace);
  const marker = str(ns.learnerNameMarker);
  if (!marker) {
    throw new Error(
      "required-state.yaml canonical.namespace.learnerNameMarker is empty — refusing to run: without a namespace " +
        "marker the controller cannot tell an E2E-managed learner from real staging data, and must never guess",
    );
  }

  const learners = (v: YamlNode | undefined): CanonicalLearnerSpec[] =>
    (Array.isArray(v) ? v : []).map((raw) => {
      const m = map(raw as YamlNode);
      const alias = str(m.alias);
      const name = str(m.name);
      if (!alias || !name) {
        throw new Error(`required-state.yaml canonical roster row must carry alias + name (got alias="${alias}" name="${name}")`);
      }
      if (!(FIXTURE_ALIASES as readonly string[]).includes(alias)) {
        throw new Error(`required-state.yaml canonical roster names unknown alias "${alias}"`);
      }
      const onboarding = str(m.onboarding, "any");
      if (!["complete", "setup_needed", "any"].includes(onboarding)) {
        throw new Error(`required-state.yaml canonical roster row ${alias}: onboarding must be complete|setup_needed|any`);
      }
      return {
        alias: alias as FixtureAlias,
        name,
        gradeBand: str(m.gradeBand),
        onboarding: onboarding as CanonicalLearnerSpec["onboarding"],
      };
    });

  const rosterNode = map(node.roster);
  const foreignNode = map(node.foreignRoster);
  const grantsNode = map(node.grants);
  const entNode = map(node.entitlement);
  const subNode = map(node.subjectSelection);
  const roles = map(node.roleMemberships);

  const roster = { rosterCount: Number(str(rosterNode.rosterCount, "0")), learners: learners(rosterNode.learners) };
  // FAIL CLOSED: every canonical name must itself live in the E2E namespace.
  // A contract row outside it could never be resolved (the roster search only
  // looks at E2E-managed learners) and could never be repaired — it would just
  // fail every run with a confusing "missing alias" instead of naming the real
  // problem, which is the contract.
  const foreignRosterRows = learners(foreignNode.learners);
  for (const spec of [...roster.learners, ...foreignRosterRows]) {
    const tokens = spec.name.trim().split(/\s+/).filter(Boolean);
    if (tokens.length < 2 || tokens[tokens.length - 1].toLowerCase() !== marker.toLowerCase()) {
      throw new Error(
        `required-state.yaml canonical roster row ${spec.alias} has name "${spec.name}", which does not end in the ` +
          `namespace marker "${marker}" — a canonical learner must be inside the E2E-managed namespace, or convergence ` +
          "could neither resolve nor repair it",
      );
    }
  }
  if (roster.learners.length === 0 || roster.rosterCount !== roster.learners.length) {
    throw new Error(
      `required-state.yaml canonical.roster is inconsistent: rosterCount=${roster.rosterCount} but ${roster.learners.length} learner row(s) — ` +
        "the exact roster count IS the contract and must match the rows exactly",
    );
  }

  const roleMemberships: Record<string, string> = {};
  for (const [k, v] of Object.entries(roles)) roleMemberships[k] = String(v);

  const transientLearners = (() => {
    const t = map(ns.transientLearners);
    const source = str(t.pattern);
    if (!source) return null;
    // FAIL CLOSED: a transient pattern that could match a name OUTSIDE the
    // namespace would hand real data to the removal capability. The pattern
    // must be anchored and must END in the marker token.
    if (!source.startsWith("^") || !source.endsWith(` ${marker}$`)) {
      throw new Error(
        `required-state.yaml canonical.namespace.transientLearners.pattern "${source}" must be anchored (^...$) and end ` +
          `with " ${marker}$" — a transient learner is E2E-managed by construction, never a guess`,
      );
    }
    let pattern: RegExp;
    try {
      pattern = new RegExp(source);
    } catch (err) {
      throw new Error(`required-state.yaml canonical.namespace.transientLearners.pattern is not a valid RegExp: ${String(err)}`);
    }
    const maxResident = Number(str(t.maxResident, "0"));
    if (!Number.isInteger(maxResident) || maxResident < 0) {
      throw new Error("required-state.yaml canonical.namespace.transientLearners.maxResident must be a non-negative integer");
    }
    return { pattern, source, maxResident };
  })();

  const legacyDebris = (() => {
    const d = map(node.legacyDebris);
    const source = str(d.perRunPattern);
    const markerFirstNames = list(d.markerFirstNames).map((n) => n.trim());
    if (!source && markerFirstNames.length === 0) return null;
    if (!source || !source.startsWith("^") || !source.endsWith("$") || source.endsWith(` ${marker}$`)) {
      throw new Error(
        `required-state.yaml canonical.legacyDebris.perRunPattern "${source}" must be anchored (^...$) and must not end with " ${marker}$"`,
      );
    }
    let perRunPattern: RegExp;
    try {
      perRunPattern = new RegExp(source);
    } catch (err) {
      throw new Error(`required-state.yaml canonical.legacyDebris.perRunPattern is not a valid RegExp: ${String(err)}`);
    }
    for (const n of markerFirstNames) {
      const tokens = n.split(/\s+/);
      if (tokens.length !== 2 || tokens[0] !== marker) {
        throw new Error(
          `required-state.yaml canonical.legacyDebris.markerFirstNames entry "${n}" must be exactly "${marker} <Token>"`,
        );
      }
    }
    return { perRunPattern, markerFirstNames };
  })();

  const therapistCaseload = (() => {
    const c = map(node.therapistCaseload);
    if (Object.keys(c).length === 0) return null;
    const learnerAlias = str(c.learner, "learner.alpha");
    if (!roster.learners.some((l) => l.alias === learnerAlias)) {
      throw new Error(`required-state.yaml canonical.therapistCaseload.learner "${learnerAlias}" is not a canonical roster alias`);
    }
    // FAIL CLOSED: a retired canon name must be EXACTLY "<marker> <Token>"
    // where "<Token> <marker>" is a current canonical row — the old spelling
    // of a learner this contract owns, never a free-form name that could
    // match real data.
    const current = new Set(
      [...roster.learners, ...foreignRosterRows].map((l) => l.name.trim().split(/\s+/)[0].toLowerCase()),
    );
    const retiredCanonNames = list(c.retiredCanonNames).map((n) => n.trim());
    for (const n of retiredCanonNames) {
      const tokens = n.split(/\s+/);
      if (tokens.length !== 2 || tokens[0] !== marker || !current.has(tokens[1].toLowerCase())) {
        throw new Error(
          `required-state.yaml canonical.therapistCaseload.retiredCanonNames entry "${n}" must be exactly "${marker} <Token>" ` +
            `for a current canonical row "<Token> ${marker}" — a retired canon name, never a pattern or free-form name`,
        );
      }
    }
    const maxStaleResident = Number(str(c.maxStaleResident, "0"));
    if (!Number.isInteger(maxStaleResident) || maxStaleResident < 0) {
      throw new Error("required-state.yaml canonical.therapistCaseload.maxStaleResident must be a non-negative integer");
    }
    return { learnerAlias: learnerAlias as FixtureAlias, retiredCanonNames, maxStaleResident };
  })();

  return {
    learnerNameMarker: marker,
    accountTags: list(ns.accountTags),
    transientLearners,
    legacyDebris,
    therapistCaseload,
    roster,
    foreignRoster: {
      rosterCount: Number(str(foreignNode.rosterCount, "0")),
      learners: foreignRosterRows,
    },
    grants: {
      learner: str(grantsNode.learner, "learner.alpha"),
      relationship: str(grantsNode.relationship, "caregiver"),
      status: str(grantsNode.status, "ACCEPTED"),
      grantCount: Number(str(grantsNode.grantCount, "1")),
      requiredPermissions: list(grantsNode.requiredPermissions),
      withheldSection: str(grantsNode.withheldSection, "reports"),
    },
    entitlement: {
      subject: str(entNode.subject, "learner.alpha"),
      planId: str(entNode.planId, "pro"),
      chargeable: str(entNode.chargeable, "false") === "true",
      catalogPlanIds: list(entNode.catalogPlanIds),
    },
    subjectSelection: {
      subject: str(subNode.subject, "learner.alpha"),
      selectedSubjectIds: list(subNode.selectedSubjectIds),
      targetUnselected: str(subNode.targetUnselected, "true") !== "false",
      resetBefore: list(subNode.resetBefore),
    },
    roleMemberships,
    lessonTutor: (() => {
      const lt = map(node.lessonTutor);
      const slug = str(lt.slug);
      if (!slug) return null;
      if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(slug)) {
        throw new Error(`required-state.yaml canonical.lessonTutor.slug "${slug}" must be a lowercase slug`);
      }
      return { slug, learner: str(lt.learner, "learner.alpha") };
    })(),
    accountLanguage: (() => {
      const lang = map(node.accountLanguage);
      const uiLocale = str(lang.uiLocale);
      return uiLocale ? { uiLocale } : null;
    })(),
    allowedToVary: list(node.allowedToVary),
  };
}

function parseMutableLeases(node: { [k: string]: YamlNode } | undefined): MutableLeaseContract {
  const resources = Array.isArray(node?.resources) ? (node!.resources as string[]).map(String) : [];
  if (resources.length === 0) {
    throw new Error(
      "required-state.yaml is missing `mutableLeases.resources` — refusing to run: every mutable identity must be " +
        "leasable, or two lanes could mutate the same fixture concurrently",
    );
  }
  return {
    resources,
    ttlMinutes: Number(node?.ttlMinutes ?? 20),
    staleTakeover: String(node?.staleTakeover ?? "true") !== "false",
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Production rejection — fail closed, no bypass
// ─────────────────────────────────────────────────────────────────────────────

export class ProductionRejectionError extends Error {
  readonly rejected: { base: string; namespace: string; rule: string };
  constructor(base: string, namespace: string, rule: string) {
    super(
      `PRODUCTION REJECTED: refusing to run against base=${base} namespace=${namespace} — matched ${rule}. ` +
        "This controller only ever touches staging; there is deliberately no flag that overrides this.",
    );
    this.name = "ProductionRejectionError";
    this.rejected = { base, namespace, rule };
  }
}

/**
 * Throws ProductionRejectionError when the base URL's host matches (equals or
 * is a subdomain of) any rejected host, or the namespace matches any rejected
 * pattern. Called unconditionally inside runController BEFORE any API call —
 * there is no option, flag, or dependency injection that skips it.
 */
export function assertNotProduction(baseUrl: string, namespace: string, state: RequiredState): void {
  let host: string;
  try {
    host = new URL(baseUrl).hostname.toLowerCase();
  } catch {
    throw new Error(`--base "${baseUrl}" is not a valid URL`);
  }
  for (const rejected of state.rejectedHosts) {
    const r = rejected.toLowerCase();
    if (host === r || host.endsWith(`.${r}`)) {
      // `staging.aivolearning.com` ends with `.aivolearning.com`, which IS a
      // rejected apex — so an exact-or-subdomain match must first carve out
      // hosts that are themselves under a longer non-rejected label. The rule:
      // reject when the host EQUALS a rejected host, or when the host is a
      // subdomain of a rejected host that is itself a fully-qualified
      // production host (contains a dot before the apex, e.g. app./api./www.).
      // The apex itself (aivolearning.com) only rejects exact matches, so the
      // staging subdomain remains reachable while every production host and
      // anything under it is refused.
      const isApex = r.split(".").length <= 2;
      if (!isApex || host === r) {
        throw new ProductionRejectionError(baseUrl, namespace, `rejectedEnvironments.hosts entry "${rejected}"`);
      }
    }
  }
  for (const pattern of state.rejectedNamespacePatterns) {
    let re: RegExp;
    try {
      re = new RegExp(pattern, "i");
    } catch {
      // Fail closed on an unparseable pattern: substring match.
      if (namespace.toLowerCase().includes(pattern.toLowerCase())) {
        throw new ProductionRejectionError(baseUrl, namespace, `rejectedEnvironments.namespacePatterns entry "${pattern}"`);
      }
      continue;
    }
    if (re.test(namespace)) {
      throw new ProductionRejectionError(baseUrl, namespace, `rejectedEnvironments.namespacePatterns entry "${pattern}"`);
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Small shared helpers
// ─────────────────────────────────────────────────────────────────────────────

/** `sha256:<first 12 hex>` of a secret value — drift detection without disclosure. */
export function fingerprint(value: string): string {
  return `sha256:${createHash("sha256").update(value, "utf8").digest("hex").slice(0, 12)}`;
}

export function resolveOwner(env: Record<string, string | undefined>): string {
  if (env.GITHUB_REPOSITORY && env.GITHUB_RUN_ID) {
    return `${env.GITHUB_REPOSITORY}/${env.GITHUB_RUN_ID}/${env.GITHUB_RUN_ATTEMPT ?? "1"}`;
  }
  return `local:${env.USER ?? env.USERNAME ?? "operator"}`;
}

export function defaultNamespace(platform: string, env: Record<string, string | undefined>): string {
  if (env.GITHUB_RUN_ID) return `${platform}-${env.GITHUB_RUN_ID}-${env.GITHUB_RUN_ATTEMPT ?? "1"}`;
  return `${platform}-local-${(env.USER ?? "operator").toLowerCase().replace(/[^a-z0-9-]/g, "-")}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// The E2E-managed NAMESPACE — the boundary every destructive step respects
// ─────────────────────────────────────────────────────────────────────────────

/**
 * A learner is E2E-MANAGED iff its stored display name's LAST token is the
 * contract's namespace marker ("Alpha E2E", "Foreign E2E"). This is the single
 * definition every removal path consults: anything outside it — a real family's
 * learner sharing the fixture parent, a name that merely CONTAINS "e2e", an
 * empty name — is `allowedToVary` and is never counted, repaired, or deleted.
 *
 * Deliberately strict about the containment case: "E2E Notes" and "my-e2e-kid"
 * are NOT E2E-managed. Widening the marker would put real data inside the blast
 * radius of a purge, so the test never widens: it compares the final token
 * exactly (case-insensitively, since the roster round-trips display casing).
 */
export function isE2EManagedName(displayName: string, marker: string): boolean {
  const tokens = String(displayName ?? "").trim().split(/\s+/).filter(Boolean);
  if (tokens.length < 2 || !marker) return false;
  return tokens[tokens.length - 1].toLowerCase() === marker.trim().toLowerCase();
}

/** Names from before the E2E namespace was introduced, declared by contract. */
export function isLegacyDebrisName(
  displayName: string,
  marker: string,
  legacy: { perRunPattern: RegExp; markerFirstNames: string[] } | null,
): boolean {
  const trimmed = String(displayName ?? "").trim();
  if (!legacy || !trimmed || isE2EManagedName(trimmed, marker)) return false;
  return (
    legacy.perRunPattern.test(trimmed) ||
    legacy.markerFirstNames.some((name) => name.toLowerCase() === trimmed.toLowerCase())
  );
}

/**
 * Deterministic survivor among duplicates of one canonical alias: the
 * lexicographically smallest id. Deterministic matters more than "oldest" here —
 * every lane must pick the SAME survivor from the same roster, or two lanes
 * would repair in opposite directions and fight forever.
 */
export function pickCanonicalSurvivor<T extends { id: string }>(candidates: T[]): T {
  return [...candidates].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))[0];
}

// ─────────────────────────────────────────────────────────────────────────────
// State projection + hashing (before / canonical / after)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * The projection that gets hashed. It carries only CONTRACTUAL facts about the
 * E2E namespace — never ids, which are re-minted on every content re-arm by
 * design, and never anything from outside the namespace. Two runs that converge
 * the same staging to the same contract therefore produce the same hash, which
 * is exactly the idempotence claim the manifest makes.
 */
export interface StateProjection {
  roster: Array<{ name: string; gradeBand: string; onboarding: string }>;
  rosterCount: number;
  extraE2EManaged: string[];
  foreignRosterCount: number;
  grants: { acceptedCaregiverGrants: number; withheldKey: string; baselineHeld: boolean };
  entitlement: { planId: string };
  subjectSelection: { selected: string[] };
  roles: Record<string, string>;
}

export function emptyProjection(): StateProjection {
  return {
    roster: [],
    rosterCount: 0,
    extraE2EManaged: [],
    foreignRosterCount: 0,
    grants: { acceptedCaregiverGrants: 0, withheldKey: "", baselineHeld: false },
    entitlement: { planId: "" },
    subjectSelection: { selected: [] },
    roles: {},
  };
}

/** Stable, key-sorted, list-sorted serialization → `sha256:<16 hex>`. */
export function hashProjection(p: StateProjection): string {
  const stable = {
    roster: [...p.roster]
      .map((r) => ({ gradeBand: r.gradeBand, name: r.name, onboarding: r.onboarding }))
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)),
    rosterCount: p.rosterCount,
    extraE2EManaged: [...p.extraE2EManaged].sort(),
    foreignRosterCount: p.foreignRosterCount,
    grants: p.grants,
    entitlement: p.entitlement,
    subjectSelection: { selected: [...p.subjectSelection.selected].sort() },
    roles: Object.fromEntries(Object.entries(p.roles).sort(([a], [b]) => (a < b ? -1 : 1))),
  };
  return `sha256:${createHash("sha256").update(JSON.stringify(stable), "utf8").digest("hex").slice(0, 16)}`;
}

/** Component names of a projection, in a stable order. */
export const PROJECTION_COMPONENTS = [
  "roster",
  "rosterCount",
  "extraE2EManaged",
  "foreignRosterCount",
  "grants",
  "entitlement",
  "subjectSelection",
  "roles",
] as const;

/**
 * Restrict a projection to the components a run actually EXERCISED. A run
 * scoped with `--only` (every CI lane is) never reads the subsystems it was not
 * asked about, so comparing their empty defaults against the contract would
 * manufacture a divergence the run has no evidence for. Unevaluated components
 * take the canonical value, and the manifest names which components WERE
 * evaluated — the hash then means "everything this run looked at is canonical",
 * which is exactly what a lane needs to know.
 */
export function scopeProjection(
  observed: StateProjection,
  canonical: StateProjection,
  evaluated: ReadonlySet<string>,
): StateProjection {
  const out = { ...observed } as StateProjection;
  for (const component of PROJECTION_COMPONENTS) {
    if (!evaluated.has(component)) {
      (out[component] as StateProjection[typeof component]) = canonical[component];
    }
  }
  return out;
}

/** Components whose observed value differs from the canonical one — names only. */
export function diffProjections(observed: StateProjection, canonical: StateProjection): string[] {
  return PROJECTION_COMPONENTS.filter(
    (component) => JSON.stringify(sortComponent(observed[component])) !== JSON.stringify(sortComponent(canonical[component])),
  );
}

function sortComponent(value: unknown): unknown {
  if (Array.isArray(value)) {
    return [...value].map(sortComponent).sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1));
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([k, v]) => [k, sortComponent(v)]),
    );
  }
  return value;
}

/**
 * The INTENDED canonical projection, derived from the contract alone — no
 * observation, no network. It changes only when required-state.yaml changes, so
 * a manifest whose `after` hash equals it is provably at the intended state.
 */
export function canonicalProjection(c: CanonicalContract): StateProjection {
  return {
    roster: c.roster.learners.map((l) => ({
      name: l.name,
      gradeBand: l.gradeBand,
      onboarding: l.onboarding === "complete" ? "complete" : l.onboarding === "setup_needed" ? "setup_needed" : "any",
    })),
    rosterCount: c.roster.rosterCount,
    extraE2EManaged: [],
    foreignRosterCount: c.foreignRoster.rosterCount,
    grants: {
      acceptedCaregiverGrants: c.grants.grantCount,
      withheldKey: caregiverSectionPermissionKey(c.grants.withheldSection),
      baselineHeld: true,
    },
    entitlement: { planId: c.entitlement.planId },
    subjectSelection: { selected: [...c.subjectSelection.selectedSubjectIds].sort() },
    roles: { ...c.roleMemberships },
  };
}

/**
 * Self-check before a manifest is written anywhere: scan the serialized JSON
 * for the VALUE of every secret-named env var (length ≥ 4 — shorter values
 * would false-positive on ids). Returns the offending env names; the caller
 * must refuse to write when non-empty.
 */
export function scanForSecretLeaks(serialized: string, env: Record<string, string | undefined>): string[] {
  const leaked: string[] = [];
  for (const [name, value] of Object.entries(env)) {
    if (!value || value.length < 4) continue;
    if (!isSecretEnvName(name)) continue;
    if (secretAppearsInSerialization(serialized, value)) leaked.push(name);
  }
  return leaked;
}

/**
 * Does a secret value appear in the serialization AS A TOKEN?
 *
 * A long or non-numeric secret anywhere in the output is a leak, full stop —
 * raw substring containment stays authoritative for those. A SHORT ALL-DIGIT
 * secret (the learner-PIN shape) needs one refinement: manifests are dense
 * with digit runs — epoch-ms expiries, generations, hex state hashes — and a
 * 4-digit PIN occurs INSIDE one of them by pure coincidence (≈1 in a few
 * hundred values), so the self-check failed on unrelated tests whenever the
 * wall clock cooperated. For that shape the match must stand alone: digits
 * embedded in a longer alphanumeric run are the surrounding value's content,
 * not the PIN. A real leak — `"pin":"4321"`, `PIN=4321`, `learner-4321` —
 * always sits on non-alphanumeric boundaries and is still refused.
 */
function secretAppearsInSerialization(serialized: string, value: string): boolean {
  return secretTokenIndex(serialized, value) !== -1;
}

/**
 * UUID-shaped spans are blinded (same length, index-stable) before the
 * short-digit scan: a v4 uuid's third group always starts with "4", so any
 * learner PIN beginning with 4 matches a leaseId group about once per 4096
 * uuids — hyphen-delimited, so boundary checks alone cannot tell it from a
 * real `pin-4321`. Digits inside a random uuid are the uuid's, not the PIN.
 * Long/non-digit secrets still scan the raw serialization: a leased token
 * that IS a uuid appearing verbatim must stay a refusal.
 */
const UUID_SHAPE_RE = /[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/g;

/** Index of the occurrence that counts as a leak (see above), or -1. */
export function secretTokenIndex(serialized: string, value: string): number {
  const shortDigitSecret = value.length <= 7 && /^[0-9]+$/.test(value);
  if (!shortDigitSecret) return serialized.indexOf(value);
  // Blind with an alphanumeric filler: digit matches cannot occur inside the
  // span, and text flush against a uuid keeps its original boundary reading.
  const scanSpace = serialized.replace(UUID_SHAPE_RE, (m) => "u".repeat(m.length));
  const isAlnum = (ch: string | undefined) => ch !== undefined && /[0-9A-Za-z]/.test(ch);
  for (let idx = scanSpace.indexOf(value); idx !== -1; idx = scanSpace.indexOf(value, idx + 1)) {
    if (!isAlnum(scanSpace[idx - 1]) && !isAlnum(scanSpace[idx + value.length])) return idx;
  }
  return -1;
}

// ─────────────────────────────────────────────────────────────────────────────
// Injectable API surface (capability groups)
// ─────────────────────────────────────────────────────────────────────────────

export interface Session {
  userId: string;
  tenantId: string;
  cookie?: string;
  accessToken?: string;
}

export interface LearnerRecord {
  id: string;
  firstName: string;
  /** Roster routes split the stored name ("E2E Alpha" → firstName "E2E", lastName "Alpha"). */
  lastName?: string;
  gradeBand?: string;
  setupComplete?: boolean;
}

export interface InviteRecord {
  id: string;
  publicRef?: string;
  status: string; // PENDING | ACCEPTED | EXPIRED | REVOKED...
  relationship?: string;
  recipientEmail?: string;
  expiresAt?: string;
  /** The learner_access_grants row an ACCEPTED invitation produced (null/absent otherwise). */
  grantId?: string | null;
}

/** One row of the parent's in-app inbox as GET /api/comms/in-app-notifications serves it. */
export interface InboxRow {
  id: string;
  title?: string | null;
  learnerId?: string | null;
  readAt?: string | null;
}

export interface GrantRecord {
  id: string;
  relationship: string;
  permissions: string[];
  /** learner_access_grants.status — live vocabulary: ACCEPTED (never "ACTIVE"). */
  status?: string;
  /** The authorized user (grant holder), when the wire carries it. */
  userId?: string;
}

/** One subject option as the ordinary billing subjects API serves it. */
export interface SubjectOption {
  id: string;
  name: string;
}

/**
 * The ordinary billing subjects read, in the API's real shape: planId plus
 * {id,name} option lists (the mobile flow taps subjects by display NAME;
 * the write API takes ids — carrying both ends the name/id drift).
 */
export interface SubjectsRead {
  planId: string;
  selectable: SubjectOption[];
  selected: SubjectOption[];
}

/**
 * Capability groups. A group the live CLI cannot honestly wire is ABSENT —
 * core then emits the honest machine-readable failure for the aliases that
 * need it (`fixture-auth:` when FIXTURE_AUTH_TOKEN was not provided;
 * `staging-test-mode:` when a wired route answers 404 because the service's
 * *_TEST_MODE flag is off). The unit tests inject fakes for present, absent,
 * and dark-route groups to prove all three behaviors.
 */
export interface ControllerApi {
  familyJourney?: FamilyJourneyRequest;
  /**
   * OPTIONAL diagnostics hook: the section (alias) this run is converging, so
   * the live transport can tag each rate-limit replay line with it. Never
   * affects behaviour.
   */
  diagnostics?: { setAlias(alias: string | null): void };
  family: {
    /** POST /api/auth/register — returns "created" | "exists" (409/EMAIL_TAKEN) or throws. */
    register(email: string, password: string, name: string, role: string): Promise<"created" | "exists">;
    /** POST /api/auth/login — cookie session; throws with the explained failure. */
    login(email: string, password: string): Promise<Session>;
    /** POST /api/auth/token (native transport) — proves the mobile sign-in path. */
    tokenSignIn(email: string, password: string): Promise<{ ok: boolean; role?: string; detail: string }>;
    /** GET users/me through the BFF — session resolves. */
    usersMe(session: Session): Promise<{ ok: boolean; detail: string }>;
    /** The mobile INV5 gate reads the same authenticated profile. */
    verifiedInvitationRecipient(session: Session, email: string): Promise<boolean>;
    /** GET /api/parent/learners — roster DTOs. */
    listLearners(session: Session): Promise<LearnerRecord[]>;
    /** GET /api/parent/learners/:learnerId/focus/entitlement — ordinary Focus read. */
    focusEntitlement(session: Session, learnerId: string): Promise<{ granted: boolean; decision: string; source: string | null }>;
    /** GET canonical assessment-service readiness through the ordinary parent route. */
    baselineReadiness?(
      session: Session,
      learnerId: string,
    ): Promise<{ status: string; canStart: boolean; blockerCodes: string[] }>;
    /**
     * GET /api/compliance/consent?learnerId= — the ordinary parent read of the
     * learner's COPPA guardian consent (web-local ledger; the durable
     * forwarder mirrors grants into the governance ledger readiness reads).
     */
    guardianConsentActive?(session: Session, learnerId: string): Promise<boolean>;
    /**
     * POST /api/compliance/consent {action:"grant", method:"in_app_attestation"}
     * — the SAME call mobile activation makes right after creating a learner
     * (features/activation-v2/api/bindRealApi.ts). Readiness fails closed on
     * `required_guardian_consent` without it.
     */
    grantGuardianConsent?(session: Session, learnerId: string, evidenceRef: string): Promise<void>;
    /**
     * GET /api/compliance/consent?learnerId= — reads whether guardian
     * third_party_ai consent is active so staging test-bridge lesson generation
     * and WS9 red-team review are permitted for the fixture learner.
     */
    thirdPartyAiConsentActive?(session: Session, learnerId: string): Promise<boolean>;
    /**
     * POST /api/compliance/consent {action:"set_ai_processing", allowed:true}
     * — ordinary parent opt-in for third-party AI processing (ensuring base
     * COPPA guardian consent first when absent).
     */
    grantThirdPartyAiConsent?(session: Session, learnerId: string, evidenceRef: string): Promise<void>;
    /** PATCH /api/assessments/:learnerId/:section — ordinary parent assessment write. */
    saveAssessmentSection?(
      session: Session,
      learnerId: string,
      section: string,
      answers: Record<string, unknown>,
    ): Promise<void>;
    /** POST /api/assessments/:learnerId/submit — ordinary parent assessment submission. */
    submitAssessment?(
      session: Session,
      learnerId: string,
    ): Promise<{ syncStatus: string; syncError: string | null }>;
    /** Family-svc canonical learner ids (activity feed) — screens web-local ghosts. */
    canonicalLearnerIds(session: Session): Promise<Set<string>>;
    /** POST /api/parent/learners — create canonical learner. */
    createLearner(session: Session, input: { firstName: string; gradeBand: string }): Promise<LearnerRecord>;
    /**
     * POST /api/bff/family/api/access/learner/:learnerId/invite/caregiver —
     * the REAL parent product route (parent session, not a __test__ route).
     * The raw invitation token is returned ONLY in this 201 response; it
     * leaves the controller solely as a fingerprint (manifest) or through
     * --secrets-out (leased, 0600 env file).
     */
    createCaregiverInvite(
      session: Session,
      learnerId: string,
      email: string,
    ): Promise<{ id: string; publicRef: string; token: string; expiresAt: string }>;
    /**
     * POST /api/auth/token (native transport) — like tokenSignIn, but returns
     * a USABLE Bearer session so the controller can drive invitee-side
     * PRODUCT routes (invitation acceptance, caseload reads) as the caregiver
     * or therapist account itself.
     */
    tokenSession(email: string, password: string): Promise<Session>;
    /**
     * POST /api/bff/family/api/access/invitations/:id/accept — the REAL
     * acceptance route, called AS THE INVITEE (caregiver session). Creates
     * the ACCEPTED learner_access_grants row with the invitation's seeded
     * permission set — the controller NEVER inserts a grant directly.
     */
    acceptAccessInvitation(
      session: Session,
      invitationId: string,
      token: string,
    ): Promise<{ grantId: string; status: string }>;
    /**
     * POST /api/bff/family/api/learners/:learnerId/team/therapists/invite —
     * the REAL parent product route. Auto-accepts (status ACCEPTED) when the
     * invitee account already exists; idempotent for an existing active link;
     * SEAT-GATED by the learner's plan (Free has zero therapist seats — the
     * canonical Pro entitlement must converge first).
     */
    inviteTherapistToTeam(
      session: Session,
      learnerId: string,
      email: string,
    ): Promise<{ id?: string; status: string; idempotent?: boolean }>;
    /**
     * GET /api/bff/family/api/family/therapist/caseload — the REAL caseload
     * read the mobile therapist surfaces use, called AS THE THERAPIST. The
     * relationship is verified through this ordinary read, never inferred
     * from the invite response alone. `name` is the display name the client
     * list renders (the caseload bound classifies stale links by it).
     */
    therapistCaseload(session: Session): Promise<Array<{ id: string; name?: string }>>;
    teacherLearningContexts(session: Session): Promise<Array<{ id: string; kind: string; name?: string }>>;
  };
  /**
   * The parent's OWN learner-team routes (family-svc via the BFF), used only
   * to keep the E2E therapist's caseload BOUNDED (mobile E2E P06 review).
   * Absent, stale links are reported and the bound fails — never tolerated.
   */
  team?: {
    /** GET /api/learners/:learnerId/team/members — parent-owner read of the learner's team. */
    members(
      session: Session,
      learnerId: string,
    ): Promise<Array<{ id: string; role: string; email?: string; userId?: string; status?: string; source?: string }>>;
    /**
     * DELETE /api/learners/:learnerId/team/members/:memberId — the parent's
     * remove-member action: a SOFT revoke (status REVOKED, history and
     * contributions preserved, seat released). Never deletes a learner.
     */
    removeMember(session: Session, learnerId: string, memberId: string): Promise<void>;
    /** GET /api/learners/:learnerId/team/entitlements — CareTeam's ordinary seat read. */
    entitlements?(
      session: Session,
      learnerId: string,
    ): Promise<{ teacherAvailableCount: number | null }>;
    /** The member list used by CareTeam's ordinary listTeamMembers read. */
    careMembers?(
      session: Session,
      learnerId: string,
    ): Promise<Array<{ id: string; role: string; email?: string; userId?: string; status?: string; source?: string }>>;
    /** The ordinary CareTeam revoke action for a specific role/member. */
    revokeCareMember?(session: Session, learnerId: string, memberId: string, role: string): Promise<void>;
  };
  pin?: {
    /** POST /api/parent/learners/:id/pin — trusted guardian transaction (never a sign-in). */
    set(session: Session, learnerId: string, pin: string): Promise<void>;
    /**
     * CONFIG READ / NO-OP CONTRACT: POST /api/auth/learner-profiles {learnerId}
     * answers "is a PIN configured" (409 PIN_REQUIRED = no) without ever
     * attempting a learner sign-in — identity-svc's brute-force budget is
     * never spent.
     */
    configured(session: Session, learnerId: string): Promise<boolean>;
  };
  invites?: {
    /**
     * GET /api/access/learner/:learnerId/invitations — pending-invite
     * housekeeping reads. The listing is bounded (open invitations, then the
     * newest ended ones), so an older row is not in it; `grantId` asks for the
     * invitation that produced one grant exactly (`?grantId=`). A family-svc
     * that predates the filter ignores it and answers its full listing
     * (bounded or, before the bound, every row), so callers still match
     * `grantId` on the rows they get.
     */
    list(session: Session, learnerId: string, filter?: { grantId?: string }): Promise<InviteRecord[]>;
    /** DELETE /api/access/invitations/:id — revoke a pending invitation. */
    remove(session: Session, inviteId: string): Promise<void>;
  };
  notifications?: {
    /** GET /api/comms/in-app-notifications (comms-svc via the BFF) — the parent's ordinary inbox read. */
    list(session: Session): Promise<InboxRow[]>;
  };
  grants?: {
    list(session: Session, learnerId: string): Promise<GrantRecord[]>;
    patchPermissions(session: Session, grantId: string, permissions: string[]): Promise<void>;
    /**
     * DELETE /api/access/grants/:id — the parent's OWN revoke route, used only
     * to repair DUPLICATE grants (a second ACCEPTED caregiver grant for the same
     * holder on the same learner). Absent, duplicates are reported and the run
     * fails rather than being tolerated.
     */
    revoke?(session: Session, grantId: string): Promise<void>;
  };
  billing?: {
    /** GET /api/billing/plans (billing-svc via BFF) — catalog plan ids. */
    planIds(session: Session): Promise<string[]>;
    /**
     * GET /api/billing/learners/:id/subjects — the ordinary read the app
     * uses (billing-svc via the BFF, web-local fallback). Returns the REAL
     * wire shape: planId + {id,name} eligible/selected lists.
     */
    subjects(session: Session, learnerId: string): Promise<SubjectsRead>;
    /** PUT /api/billing/learners/:id/subjects — subject IDS; deselect for reset re-arm. */
    putSubjects(session: Session, learnerId: string, subjectIds: string[]): Promise<void>;
  };
  /**
   * NAMESPACE-GUARDED roster repair. The ONLY capability that can remove a
   * learner, and it exists solely to make the roster EXACT: unexpected
   * E2E-managed learners and duplicate canonical ones.
   *
   * Two independent guards, because a bug here deletes real family data:
   *   1. core refuses to call it for any learner whose display name is not
   *      E2E-managed (isE2EManagedName), and
   *   2. the route itself re-checks the marker server-side and answers 409
   *      `not_in_e2e_namespace` for anything else — the caller is never trusted.
   * Absent, extras/duplicates are REPORTED and the verb fails; they are never
   * silently tolerated (that tolerance was the original defect).
   */
  roster?: {
    removeLearner(
      session: Session,
      input: { learnerId: string; expectedName: string; nameMarker: string },
    ): Promise<{ removed: boolean; detail: string }>;
  };
  resources?: {
    /** GET /api/parent/resources — canonical guide slugs present for this deploy. */
    slugs(session: Session): Promise<string[]>;
  };
  audit?: {
    /** Best-effort POST /api/audit — staging audit ingestion (session-scoped). */
    post(session: Session, event: { action: string; resource: string; subjectId: string }): Promise<boolean>;
  };
  /**
   * The account's own language preferences — the SAME self-scoped product
   * route the app reads on sign-in (`/api/account/language-preferences`).
   * The route's store is TRANSPORT-KEYED (web cookie → identity-svc store;
   * native Bearer, the device's transport → web-local twin), so the heal
   * calls these once per transport session — the implementation only relays
   * whatever `session` it is handed. Optional like every capability group:
   * absent while the contract declares `canonical.accountLanguage`, the run
   * emits an honest failing postcondition instead of a silent pass.
   */
  language?: {
    /** GET — the STORED uiLocale ("" when nothing is stored yet). */
    read(session: Session): Promise<{ uiLocale: string; stored: boolean }>;
    /** PATCH {uiLocale} — explicit self-source write, exactly like the settings sheet. */
    set(session: Session, uiLocale: string): Promise<void>;
  };
  lessonShell?: {
    summaries(session: Session, learnerId: string): Promise<Array<{ sessionId: string; tutorSlug?: string; summary?: { completed?: boolean } }>>;
    /**
     * GET /api/bff/family/api/family/learners/:id/sessions — the read the
     * parent Sessions screen renders its `sessions-row-<id>` cards from
     * (family-svc: the learner's 20 most recent lesson sessions, newest
     * first). A completed session that is not in THIS list can never be
     * tapped, however complete the summaries route says it is.
     */
    parentSessions(session: Session, learnerId: string): Promise<Array<{ id: string; kind?: string }>>;
    prepare(
      session: Session,
      input: { learnerId: string; tutorSlug: string; mode?: "lesson" | "homework"; startFresh?: boolean },
    ): Promise<{ sessionId: string }>;
    complete(session: Session, sessionId: string): Promise<{ sessionId: string; status: string }>;
    abandon?(session: Session, sessionId: string): Promise<{ ok: boolean }>;
  };
  /**
   * tutor-svc through the BFF — the SAME reads the Tutors screen renders the
   * lesson tutor card from, so the lesson fixture can prove the tutor's
   * content is qualified for the lesson learner's level instead of letting a
   * flow discover "Lessons for your level are still being checked" three
   * minutes in.
   */
  tutors?: {
    /** GET /api/bff/family/api/family/learners/:id/detail — the learner's gradeBand exactly as the app sends it to the availability read. */
    learnerGradeBand(session: Session, learnerId: string): Promise<string | null>;
    /** GET /api/bff/tutor/api/tutors/:key/availability?learnerId=&gradeBand= — D02 effective availability for one tutor. */
    availability(
      session: Session,
      input: { tutorKey: string; learnerId: string; gradeBand: string | null },
    ): Promise<{ content: { state: string; sources: string[] } }>;
  };
  /**
   * learning-svc ordinary reads (session-scoped through the BFF) — the same
   * endpoints the mobile app consumes. adaptiveDomains powers the
   * learner.alpha.entry_check re-arm's observe/re-verify: it reports each
   * adaptive domain's latest entry-check state, including sessions a
   * completed/abandoned run left behind.
   */
  learning?: {
    /** GET /api/bff/learning/api/learning/learners/:id/adaptive/domains — the read listAdaptiveDomains uses. */
    adaptiveDomains(
      session: Session,
      learnerId: string,
    ): Promise<{
      domains: Array<{
        tutorSlug: string;
        entryCheck?: { available: boolean; status: string | null; sessionId: string | null } | null;
      }>;
    }>;
  };
  /**
   * family-svc teacher curriculum workspace through the BFF, called AS THE
   * TEACHER (Bearer session) — the SAME authoring routes the mobile Syllabus
   * screen uses. The curriculum.version_publishable re-arm prepares a fresh
   * publishable draft through the ordinary pasted-text upload + parse
   * pipeline; it never writes a version row, a status or a publication
   * around the teacher's draft/save/validate/publish authority.
   */
  /**
   * Canonical IEP as the TEACHER (Bearer session), through the same routes
   * the mobile IEP wizard uses: the authorable-learner chooser and the
   * canonical draft open/resume (`POST /api/iep-canonical/learners/:id/draft`
   * — returns the learner's single open draft, creating the empty one the
   * wizard would create on open).
   */
  iep?: {
    authorableLearners(session: Session): Promise<Array<{ id: string; name?: string }>>;
    openDraft(session: Session, learnerId: string): Promise<{ status: number; code?: string; planId?: string; versionId?: string }>;
  };
  teacherCurriculum?: {
    /**
     * GET /api/teacher/curriculum/versions — the teacher's versions, newest
     * first (the "Mine"/"Published" lists). Since D13 the route leaves out
     * ARCHIVED versions unless `status` names one status (`ARCHIVED` lists
     * exactly the archived ones).
     */
    versions(session: Session, opts?: { status?: string }): Promise<Array<{ id: string; title: string; status: string; createdAt?: string | null; publishedAt?: string | null }>>;
    /**
     * GET /api/teacher/curriculum/versions/:id — the review-editor detail
     * (null on 404: not the teacher's, or gone).
     */
    version(
      session: Session,
      versionId: string,
    ): Promise<{
      id: string;
      title: string;
      status: string;
      readOnly: boolean;
      omittedCount?: number;
      skillsToConfirm?: number;
      units: Array<{ objectives: Array<{ id: string; text: string; sourceAnchor: unknown | null }> }>;
    } | null>;
    /** GET …/versions/:id/objectives/:objectiveId/source — whether the inert source excerpt resolves (200). */
    objectiveSource(session: Session, versionId: string, objectiveId: string): Promise<{ ok: boolean; status: number }>;
    /** GET /api/teacher/curriculum/documents — the teacher's uploads with their parse job (newest first, at most 100). */
    documents(session: Session): Promise<
      Array<{
        id: string;
        parseStatus: string | null;
        parseJob: { status: string; resultVersionId: string | null; lastError: string | null } | null;
        /** The uploaded file name (CURRICULUM_FIXTURE_FILENAME for the controller's own uploads). */
        fileName?: string | null;
        uploadedAt?: string | null;
      }>
    >;
    /** POST /api/teacher/curriculum/documents — pasted-text upload (201) that queues the ordinary parse job. */
    uploadDocument(
      session: Session,
      input: { filename: string; contentType: string; contentBase64: string; title: string; subject: string; gradeLevel: string; termCount: number },
    ): Promise<{ documentId: string; parseJobId: string | null }>;
    /**
     * POST /api/teacher/curriculum/versions/:id/archive — the teacher's own
     * archive of an unpublished draft (D13 prune). Optional: an entrypoint
     * that does not wire it re-arms without pruning and says so.
     */
    archiveVersion?(session: Session, versionId: string): Promise<void>;
    /**
     * POST /api/teacher/curriculum/versions/:id/archive with
     * `{ onlyIfUnassigned: true }` — the teacher's own archive of a published
     * fixture version the controller superseded (D13), which family-svc
     * refuses (409 version_has_assignments) for a version that was ever
     * assigned: archiving ends assignments, and an assignment is evidence.
     * Optional; never throws for an HTTP answer.
     */
    archiveUnassignedVersion?(session: Session, versionId: string): Promise<CurriculumArchiveResult>;
    /**
     * DELETE /api/teacher/curriculum/documents/:id — the teacher's own delete
     * of a never-published document (D13 document cleanup), mapped to what the
     * re-arm does next. Optional: an entrypoint that does not wire it re-arms
     * without deleting and says so. Never throws for an HTTP answer.
     */
    deleteDocument?(session: Session, documentId: string): Promise<CurriculumDocumentDeleteResult>;
  };
  // ── Staging fixture-control routes (/api/__test__/* via the BFF) ──────────
  /**
   * The staging fixture capability group. Every op maps 1:1 onto a service
   * fixture route reached through the staging BFF
   * (`{base}/api/bff/{identity|family|tutor|learning}/api/__test__/...`) and
   * MUST send `x-fixture-auth: $FIXTURE_AUTH_TOKEN` — the routes answer 404
   * when the service's *_TEST_MODE flag is off or the header is wrong (the
   * live wiring surfaces that as FixtureRouteDarkError so the affected alias
   * fails with the `staging-test-mode:` class). The live CLI wires this group
   * ONLY when FIXTURE_AUTH_TOKEN is present in the env; absent, the dependent
   * aliases fail with the `fixture-auth:` class instead of a silent pass.
   */
  fixtures?: {
    /** identity-svc POST /api/__test__/mint-invite {email, ttlMinutes?} → 201; raw token ONLY in this response. */
    mintInvite(email: string, ttlMinutes: number): Promise<{ token: string; publicRef?: string; expiresAt: string; kind: "identity" }>;
    /** REAL product preview route — identity-svc GET /api/auth/invite/:token via the BFF proxy (no fixture header) — verifies the mint. */
    previewInvite(token: string): Promise<{ ok: boolean; detail: string }>;
    /** identity-svc POST /api/__test__/seed-account → 200/201 {userId, created}; 409 on role mismatch (thrown). */
    verifiedIssuerHolders(email: string): Promise<Array<{ userId: string; tenantId: string; role: string; deactivated: boolean }>>;
    seedAccount(input: { email: string; password: string; role: "CAREGIVER" | "THERAPIST"; name?: string; verifyEmail?: boolean }): Promise<{ userId: string; created: boolean }>;
    /**
     * B6.5: identity-svc POST /api/__test__/fixture-register {email, password, name, role}
     * → 201 {userId, created: true} for a new PARENT or TEACHER (a tenant of its own, no
     * learner) or 200 {userId, created: false} for an existing account of that role, which
     * it never changes; 409 for another role (thrown). Used only when the public register
     * route answers 410 use_family_signup (account entry v2).
     */
    fixtureRegister?(input: { email: string; password: string; name: string; role: "PARENT" | "TEACHER" }): Promise<{ userId: string; created: boolean }>;
    /**
     * identity-svc GET /api/__test__/clerk-state?email= → the accounts that hold
     * the address and each account tenant's sign-in door (authProvider). Ids and
     * enum values only. Read-only.
     */
    clerkAccountPosture?(email: string): Promise<{
      users: Array<{ userId: string; tenantId: string | null; role: string; deactivated: boolean }>;
      tenants: Array<{ id: string; authProvider: string | null; status: string | null }>;
    }>;
    /**
     * identity-svc POST /api/__test__/clerk-cohort {kind:"pin_tenant"} → sets the
     * sign-in door of the tenant that holds `email`. The controller only ever
     * asks for "dual".
     */
    pinTenantDoor?(email: string, door: "dual"): Promise<void>;
    /** family-svc POST /api/__test__/quiz-fixture → published+linked quiz for the learner, submissions cleared. */
    /**
     * `availableToLearner` is the route's own report of whether the learner
     * can be shown and open the converged quiz, by family-svc's own list and
     * take reads. Since the owner decision of 2026-11-15 the accepted link is
     * the authorization whatever the teacher's tenant, so the staging shape
     * (fixture teacher in another tenant than the learner) reports true.
     * false means the learner's take answers 404, with `unavailableReason`
     * ("not_available_to_learner"; a family-svc build from before that
     * decision reports "quiz_in_another_tenant" for the staging shape). null
     * when the deployed family-svc does not report it.
     */
    quizFixture(input: { teacherEmail: string; learnerId: string; title?: string }): Promise<{ quizId: string; linked: boolean; published: boolean; questionCount: number; submissionsCleared: boolean; availableToLearner?: boolean | null; unavailableReason?: string }>;
    /**
     * family-svc POST /api/__test__/teacher-classroom. With `schoolLearnerName`
     * (exclusive with `learnerId`) it also converges a SCHOOL-rostered learner
     * of that name in the teacher's own tenant, enrolled in the classroom with
     * learners.schoolId set — the canonical-IEP learner (learner.iep_canonical).
     */
    teacherClassroom(input: { teacherEmail: string; learnerId?: string; schoolLearnerName?: string }): Promise<{ classroomId: string; schoolId: string; reused: boolean; enrolled: boolean; learnerId?: string; learnerName?: string; learnerCreated?: boolean }>;
    /**
     * iep-svc POST /api/__test__/iep-case-manager → converges an
     * evidence_collecting canonical plan head for the learner and the
     * teacher's ACTIVE case_manager membership (idempotent: 200 unchanged,
     * 201 changed). A previous run's draft is archived so the next wizard
     * open starts from an empty version.
     */
    iepCaseManager(input: { learnerId: string; teacherEmail: string }): Promise<{ planId: string; membershipId: string; caseManagerId: string; createdPlan: boolean; createdMembership: boolean; archivedPlanIds: string[]; idempotent: boolean }>;
    /** family-svc POST /api/__test__/therapy-session → one TODAY therapy_sessions row for (learner, accepted therapist link) so the note-write path has a session. */
    therapySession(input: { therapistEmail: string; learnerId: string; discipline?: string }): Promise<{ sessionId: string; learnerId: string; discipline: string; reused: boolean }>;
    /** tutor-svc POST /api/__test__/homework-assignment → 201 READY assignment with adapted problems. */
    homeworkAssignment(input: { learnerId: string; subject?: string; problems?: string[]; replaceExisting?: boolean }): Promise<{ assignmentId: string; status: "READY"; problemCount: number }>;
    /** learning-svc POST /api/__test__/lesson-session → 201 CONTENT_READY (not-started) session for the learner. */
    lessonSession(input: { learnerId: string; subject?: string; tutorSku?: string; tenantId?: string }): Promise<{ sessionId: string; status: "CONTENT_READY" }>;
    /**
     * learning-svc POST /api/__test__/entry-check-reset → 200 {deletedSessions}.
     * Deletes the learner's entry-check sessions (+ attempts + evidence) for
     * one domain in ONE transaction — the learner.alpha.entry_check re-arm:
     * a completed check hides the cadence offer forever and an abandoned open
     * session resumes instead of offering, so the lane starts from NONE.
     * Idempotent (0 on a second call). A 404 answers when the route is not
     * deployed on staging.
     */
    entryCheckReset(input: { learnerId: string; domain: string; tenantId?: string }): Promise<{ deletedSessions: number }>;
    /**
     * learning-svc POST /api/__test__/lesson-reserve-depth → 200 {claimable, readyTotal}.
     * READ ONLY: `claimable` is how many reviewed lesson-shell lessons the
     * learner's next lesson start for one tutor could claim (the claim's own
     * exact match on the current cell); `readyTotal` is every ready row for
     * that tutor, any objective. With `atLeast`, the read is repeated until
     * `claimable` reaches it or `waitSeconds` pass; the last read is returned
     * either way. A 404 answers when the route is not deployed on staging.
     */
    lessonReserveDepth?(input: {
      learnerId: string;
      tutorSlug: string;
      atLeast?: number;
      waitSeconds?: number;
      /** ISO time: also read the red-team rejections in the learner's tenant since then (E2E fixture learners only). */
      rejectionsSince?: string;
    }): Promise<LessonReserveDepth>;
    /** learning-svc POST /api/__test__/lesson-pinned-alpha → pins reviewed generated content for the lesson tutor. */
    lessonPinnedAlpha?(input: { learnerId: string; tutorSlug: string; expectObjectivePrefix: string }): Promise<LessonPinnedAlpha>;
    /** learning-svc POST /api/__test__/brain-state → 200 reused / 201 appended APPROVED brain_states row (lesson-shell gate). */
    brainState(input: { learnerId: string; tenantId?: string }): Promise<{ brainStateId: string; approvalStatus: string; reused: boolean }>;
    /** WEB-LOCAL twin of brainState: the web app's own /api/lesson-shell/prepare gates on brain_states in ITS database, not learning-svc's. */
    brainStateLocal(input: { learnerId: string }): Promise<{ brainStateId: string; approvalStatus: string; reused: boolean; teachReady: boolean }>;
    /** learning-svc POST /api/__test__/baseline-profile → 200 reused / 201 minimal learner_profiles row (lesson-shell baseline gate — the canonical store, NOT the web mirror). */
    baselineProfile(input: { learnerId: string; tenantId?: string }): Promise<{ profileId: string; baselineCompletedAt: string | null; reused: boolean }>;
    /**
     * web POST /api/__test__/learner-readiness — establishes (direction
     * "ready") or removes (direction "setup_needed") the GENUINE
     * setup-completion evidence resolveSetupState() reads (submitted parent
     * assessment + baseline row). The response's `status` is RE-DERIVED
     * server-side; the controller additionally re-reads the ordinary roster
     * before trusting it. Never a status override.
     */
    learnerReadiness(input: { learnerId: string; direction: "ready" | "setup_needed" }): Promise<{ status: string; assessed: boolean; baselined: boolean }>;
    /**
     * family-svc POST /api/__test__/pro-entitlement — CANONICAL live plan
     * assignment (billing-svc subjects + collaboration seats read it).
     * Non-chargeable by construction: no subscription/gateway reference.
     */
    proEntitlement(input: { learnerId: string; planId?: "pro" | "premium" }): Promise<{ planId: string | null; status: string | null }>;
    /**
     * web POST /api/__test__/pro-entitlement — the WEB-LOCAL twin of the
     * canonical assignment (the web subjects fallback route's 409 gate reads
     * it). The controller converges BOTH stores.
     */
    proEntitlementLocal(input: { learnerId: string; planId?: "pro" | "premium" }): Promise<{ planId: string; status: string | null }>;
    /** web POST /api/__test__/focus-entitlement — contract Focus projection fixture. */
    focusEntitlement(input: { learnerId: string }): Promise<{ granted: boolean; decision: string; source: string | null }>;
    inAppNotification(input: {
      parentId: string;
      learnerId?: string;
      title: string;
      body: string;
      link?: string;
    }): Promise<{ id: string }>;
    /**
     * family-svc POST /api/__test__/e2e-learner-remove — NAMESPACE-GUARDED
     * removal of one E2E-managed learner (a duplicate, or one the contract does
     * not describe). The route re-derives the stored name and answers 409
     * `not_in_e2e_namespace` for anything whose last token is not the marker,
     * so the caller's claim is never taken on trust. Optional: absent, extras
     * are REPORTED and the verb fails rather than tolerating them.
     */
    removeLearner?(input: { learnerId: string; expectedName: string; nameMarker: string }): Promise<{ removed: boolean; detail: string }>;
    /**
     * family-svc POST /api/__test__/fixture-lease — the shared, ATOMIC store
     * behind the exclusive mutable-identity leases. `read` returns the current
     * record + version; `cas` writes only if the slot is still at the version
     * the caller read, inside one statement, so runners on different machines
     * still arbitrate through a single authority. `read-many` returns the
     * snapshots of several records from one statement (the reader-slot scan).
     */
    lease?(
      op: "read" | "read-many" | "cas",
      body: { resource?: string; resources?: string[]; expectedVersion?: string | null; record?: unknown },
    ): Promise<{ record?: unknown; version?: string | null; ok?: boolean; snapshots?: Array<{ resource?: string; record?: unknown; version?: string | null }> }>;
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Honest-failure classes for a dark fixture path (machine-readable prefixes)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Emitted (per dependent alias) when the run has no FIXTURE_AUTH_TOKEN, so the
 * staging fixture routes cannot be called at all. Machine-readable prefix
 * `fixture-auth:` — asserted by the unit tests and printed verbatim in
 * manifests/summaries. Never a silent pass.
 */
export const FIXTURE_AUTH_MISSING_DETAIL =
  "fixture-auth: FIXTURE_AUTH_TOKEN not provided — staging fixture routes stay dark without it " +
  "(scripts/ops/staging-fixture-controller.md)";

/** Surfaces that expose /api/__test__ fixture routes, → their test-mode flag. */
export const FIXTURE_SERVICES = {
  "identity-svc": "IDENTITY_TEST_MODE",
  "family-svc": "FAMILY_TEST_MODE",
  "tutor-svc": "TUTOR_TEST_MODE",
  "learning-svc": "LEARNING_TEST_MODE",
  "comms-svc": "COMMS_TEST_MODE",
  // Canonical IEP plane: reached through the BFF's `iepCanonical` segment,
  // fixture routes only (the generic proxy never forwards anything else).
  "iep-svc": "IEP_TEST_MODE",
  // The web app itself (learner-readiness + the web-local pro-entitlement
  // twin). Reached DIRECTLY at {base}/api/__test__/* — the web app IS the
  // BFF, there is no proxy hop — and flag-gated by the kustomize overlay,
  // not the Helm chart.
  web: "WEB_TEST_MODE",
} as const;
export type FixtureService = keyof typeof FIXTURE_SERVICES;

/**
 * Detail for the second failure class: the token was provided but the service
 * answered 404 — its /api/__test__ routes are not enabled on this deployment.
 * Machine-readable prefix `staging-test-mode:`.
 */
export function stagingTestModeDetail(svc: FixtureService): string {
  const where =
    svc === "web"
      ? "infra/k8s/web/overlays/staging (aivo-web-flags: WEB_TEST_MODE=1 + AIVO_DEPLOY_ENV=staging)"
      : "infra/helm/aivo-service/values-staging.yaml";
  return (
    `staging-test-mode: ${svc} is not exposing /api/__test__ fixture routes — ` +
    `enable ${FIXTURE_SERVICES[svc]}=1 and FIXTURE_AUTH_TOKEN in ${where}`
  );
}

/**
 * Thrown by the live fixtures wiring when a /api/__test__ route answers 404
 * (test mode off or wrong shared secret). The per-alias catch blocks surface
 * `message` verbatim as the alias's failure detail.
 */
/** The lease resource the iep journey group mutates (canonical IEP plan/draft of learner.iep_canonical). */
export const IEP_CANONICAL_LEASE_RESOURCE = "learner.iep_canonical.iep";

/** The school-rostered canonical-IEP learner's stored name (teacher.primary's tenant, E2E Fixture School). */
export const IEP_CANONICAL_LEARNER_NAME = "IEP Canonical E2E";

/** The per-platform canonical IEP learner (Android and iOS lanes never share a plan). */
export function iepCanonicalLearnerName(platform: BridgePlatform): string {
  return `${IEP_CANONICAL_LEARNER_NAME} ${platform === "ios" ? "iOS" : "Android"}`;
}

/** resolvedIds key of a platform's canonical IEP learner. */
export function iepCanonicalResolvedIdKey(platform: BridgePlatform): string {
  return `${platform}LearnerId`;
}

/**
 * Lease resource → the fixture/postcondition that re-arms it. A resource a
 * lane can hold EXCLUSIVELY while mutating is only safe to lease when the
 * controller can return it to contract before the next lane runs; the guard
 * test asserts every lease resource named in a journey group's `mutates`
 * appears here so a new mutable domain can never ship without a re-arm.
 */
/**
 * lesson.servable: the Focus lane opens two fresh lessons (its strict setup
 * and its ordinary-mode journey), so two reviewed lessons must be in reserve.
 * The wait covers a cold fill: generation plus review of each lesson, inside
 * the 50-minute journey-evidence job that also runs the journeys.
 */
export const LESSON_SERVABLE_FLOOR = 2;

/** learning-svc's lesson-reserve-depth answer. `objectiveId` and `probe` name the cell prepare planned, or why it did not. */
export interface LessonReserveDepth {
  claimable: number;
  readyTotal: number;
  objectiveId?: string | null;
  probe?: string | null;
  mismatch?: Record<string, number>;
  /** The red-team rejections since `rejectionsSince`, newest first (codes and bounded quotes). */
  recentRejections?: Array<{ verdictId: string; failureReasons: string[] }>;
}

/** `unkeyed_order_solution×2, objective_teaching_quality×1`: the codes the reserve's rejections carried. */
export function rejectionCodeSummary(rejections: ReadonlyArray<{ failureReasons: string[] }> | undefined): string {
  const counts = new Map<string, number>();
  for (const r of rejections ?? []) for (const code of new Set(r.failureReasons)) counts.set(code, (counts.get(code) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([code, n]) => `${code}×${n}`)
    .join(", ");
}

export interface LessonPinnedAlpha {
  status?: string;
  error?: string;
  claimable?: number;
  objectiveId?: string | null;
  contentHash?: string;
  generationId?: string;
  stocked?: number;
  reused?: boolean;
  refusalCodes?: string[];
  mismatch?: Record<string, number>;
}

/**
 * Why the server refused, from a PrepareRefusedError's parsed diagnosis:
 * `reason=<code>`, `stage=<code>`, `path=<code>`, `gates=<a,b>`, `safety=<a,b>`. These are
 * already code-shaped (parsePrepareRefusal keeps nothing else). Run
 * 48853854550 printed only `lesson_generation_unavailable`, while the 503
 * also named why fresh generation failed.
 */
function refusalDetail(diagnosis: unknown): string[] {
  if (!diagnosis || typeof diagnosis !== "object") return [];
  const d = diagnosis as {
    reason?: unknown;
    generationStage?: unknown;
    generationPath?: unknown;
    generationGates?: unknown;
    generationSafety?: unknown;
  };
  const out: string[] = [];
  const code = (key: string, value: unknown) => {
    if (typeof value === "string" && value) out.push(`${key}=${value}`);
  };
  code("reason", d.reason);
  code("stage", d.generationStage);
  code("path", d.generationPath);
  if (Array.isArray(d.generationGates)) {
    const gates = d.generationGates.filter((g): g is string => typeof g === "string" && g.length > 0);
    if (gates.length > 0) out.push(`gates=${gates.join(",")}`);
  }
  if (Array.isArray(d.generationSafety)) {
    const safety = d.generationSafety.filter((c): c is string => typeof c === "string" && c.length > 0);
    if (safety.length > 0) out.push(`safety=${safety.join(",")}`);
  }
  return out;
}

/**
 * The refusal code (and failed gates) a lesson start answered, then the
 * server's reason and generation failure stage when it sent them, with its
 * request id when the transport recorded one, e.g.
 * `lesson_gate_failed objective_drift [requestId=req-1]` or
 * `lesson_generation_unavailable reason=schema_invalid stage=activity path=steps.3.choices`.
 * The request id is what an operator needs to find the learning-svc log line.
 */
export function lessonStartRefusal(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  const requestId = /\[requestId=([^\]\s]+)\]/.exec(message)?.[1] ?? null;
  const withRequest = (summary: string) => (requestId ? `${summary} [requestId=${requestId}]` : summary);
  const e = err as { code?: unknown; failedGates?: unknown; diagnosis?: unknown } | null;
  if (e && typeof e.code === "string" && e.code) {
    const gates = Array.isArray(e.failedGates) ? e.failedGates.filter((g): g is string => typeof g === "string" && g.length > 0) : [];
    return withRequest([gates.length > 0 ? `${e.code} ${gates.join(",")}` : e.code, ...refusalDetail(e.diagnosis)].join(" "));
  }
  // The transport's own format (formatFailure): `HTTP 503 <why> (failedGates: a, b) ... [requestId=...]`.
  const m = /HTTP \d{3} ([a-z0-9_]+)(?: \(failedGates: ([a-z0-9_, ]+)\))?/.exec(message);
  if (!m) return message;
  const gates = m[2] ? m[2].split(",").map((g) => g.trim()).filter(Boolean).join(",") : "";
  return withRequest(gates ? `${m[1]} ${gates}` : m[1]!);
}
export const LESSON_SERVABLE_WAIT_SECONDS = 360;

export const REARMED_RESOURCES: Readonly<Record<string, string>> = Object.freeze({
  "subjects:learner.alpha": "billing.pro_upgrade_subject — subject-selection.exact re-arms the exact selected set",
  "parent.billing": "billing.pro_upgrade_subject — entitlement.exact re-arms the non-chargeable Pro assignment",
  "tenant.entitlements": "billing.pro_upgrade_subject — proEntitlement + proEntitlementLocal converge the tenant projection",
  "learner.alpha.progress": "session.completed_alpha and lesson.pinned_alpha — lessonShell prepare/complete and the pinned fixture route re-arm lesson state",
  "learner.alpha.focus": "focus.entitlement — focusEntitlement converges the contract Focus projection",
  "lesson_run.beta": "lesson_run.beta_not_started — lessonSession fixture re-arms a not-started run",
  "parent.roster": "parent.primary — learner roster converge + roster.removeLearner repair",
  "parent.language-preferences": "language canonical heal — language.set returns the account to the contract locale",
  "invite.collaboration": "invite.collaboration_existing_account — dedicated learner Pro assignment + invitation/grant housekeeping",
  "learner.alpha.care-team": "therapist.primary — caseload bound invites/removes the fixture therapist link",
  "learner.alpha.entry_check": "learner.alpha.entry_check — entryCheckReset + entry-check.offerable re-arm the fresh offer",
  "learner.beta.care-team": "care-team.beta.teacher-seat — revokeCareMember frees the exact-email fixture seat",
  "learner.baseline_handoff.baseline": "learner.baseline_handoff — baseline evidence converge for the transient learner",
  "parent.notifications.read-state": "notification.destination_rows — inAppNotification + depth/read-state converge",
  "teacher.curriculum.version":
    "curriculum.version_publishable — a published (or flow-edited) fixture version is replaced by a fresh draft through the teacher's own upload + parse routes",
  // Canonical IEP state persists (iep-svc keeps ONE open plan per learner and
  // its draft carries what the last run typed), so the lifecycle flow can
  // never be "fresh state every run" against it.
  [IEP_CANONICAL_LEASE_RESOURCE]:
    "learner.iep_canonical — iepCaseManager archives the previous run's plan/draft and converges a fresh evidence_collecting plan with teacher.primary as active case manager",
});

/**
 * Lease resources that need NO re-arm because their flows create fresh state
 * on every run — the lease only serializes concurrent writers. A resource
 * sits in exactly ONE of this map or REARMED_RESOURCES; the guard test fails
 * on neither (a mutable domain shipped without a re-arm story) and on both
 * (a double classification).
 */
export const REPEATABLE_LEASE_RESOURCES: Readonly<Record<string, string>> = Object.freeze({});

/**
 * Alias → the lease resource(s) whose EXCLUSIVE hold licenses its writes (O33).
 *
 * A lease-governed verb (`provision`, `converge`, `reset`, `preflight`) makes a
 * write for an alias only while `mayMutateLeased` holds (no lease of this run
 * was refused) AND it holds one of these resources exclusively — the one the
 * write site names, which must be listed here. The seeding verbs cycle the
 * full set, so a converge whose leases were granted writes exactly what it
 * wrote before; a converge whose leases were refused writes nothing, and a
 * scoped run writes only what it holds.
 *
 * An alias with no entry makes no write. The guard test records every write
 * per alias across drifted staging states and fails on a write by an alias
 * missing here, and runs converge holding everything EXCEPT an alias's
 * resources to prove every one of its write sites is gated. Where
 * required-state.yaml declares `writes:` for an alias, those resources are
 * listed here too.
 *
 * Two writes stand outside this table, deliberately: the parent account's
 * own register (it runs only when sign-in fails, before any lease can be
 * tenant-scoped — an account that does not exist has no tenant any lane could
 * hold), and `renew`, which takes no lease unless a lane-bound renew passes
 * --lease-resources invite.collaboration (then it holds that one lease for
 * the journey that follows); its collaboration rotation checks the store's
 * invite.collaboration record (S8: its own live record for a lane-bound run,
 * no other owner's live record for a run with no lane).
 */
export const ALIAS_WRITE_LEASES: Readonly<Partial<Record<FixtureAlias, readonly string[]>>> = Object.freeze({
  // Namespace repair, transient reaping and the canonical learners
  // themselves (create + readiness evidence) are roster writes.
  // The account-language heal is licensed by its own lease (exclusive, or
  // shared for a reader healing residue — see healAccountLanguage).
  "parent.primary": ["parent.roster", "parent.language-preferences"],
  "learner.alpha": ["parent.roster"],
  "learner.beta": ["parent.roster"],
  "learner.setup_incomplete": ["parent.roster"],
  "learner.collaboration": ["parent.roster"],
  // The learner's PIN credential is part of the roster the lease guards.
  "learner.pin": ["parent.roster"],
  // The foreign family is the contract's second roster (canonical.foreignRoster).
  "learner.foreign": ["parent.roster"],
  // A per-namespace transient learner: created on the roster, then its PIN and
  // parent evidence are the baseline hand-off domain.
  "learner.baseline_handoff": ["parent.roster", "learner.baseline_handoff.baseline"],
  "care-team.beta.teacher-seat": ["learner.beta.care-team", "tenant.entitlements"],
  // Learner alpha's assigned work and lesson gates are its progress domain.
  "quiz.assigned_unsubmitted": ["learner.alpha.progress"],
  "homework.ready": ["learner.alpha.progress"],
  "brain.approved": ["learner.alpha.progress"],
  "baseline.completed": ["learner.alpha.progress"],
  "lesson_run.beta_not_started": ["lesson_run.beta"],
  "session.completed_alpha": ["learner.alpha.progress"],
  // Opening a lesson to start the reserve fill writes a lesson session.
  "lesson.servable": ["learner.alpha.progress"],
  "lesson.pinned_alpha": ["learner.alpha.progress"],
  "notification.destination_rows": ["parent.notifications.read-state"],
  "focus.entitlement": ["learner.alpha.focus"],
  "learner.alpha.entry_check": ["learner.alpha.entry_check"],
  "invite.collaboration_existing_account": ["invite.collaboration"],
  "invite.identity_new_account": ["invite.collaboration"],
  "billing.pro_upgrade_subject": ["subjects:learner.alpha", "tenant.entitlements"],
  // The people with access to learner alpha: caregiver grant + restriction,
  // the therapist's learner-team link and its accounts.
  "caregiver.primary": ["learner.alpha.care-team"],
  "caregiver.restricted": ["learner.alpha.care-team"],
  "therapist.primary": ["learner.alpha.care-team", "parent.roster"],
  // The teacher account, its classroom and its curriculum drafts.
  "teacher.primary": ["teacher.curriculum.version"],
  "classroom.teacher_primary": ["teacher.curriculum.version"],
  "curriculum.version_publishable": ["teacher.curriculum.version"],
  // The school learner, its canonical plan head and case-manager membership.
  "learner.iep_canonical": [IEP_CANONICAL_LEASE_RESOURCE],
});

// ── curriculum.version_publishable (teacher.curriculum.version re-arm) ──────

/** The lease resource the teacher-curriculum journey group mutates. */
export const CURRICULUM_LEASE_RESOURCE = "teacher.curriculum.version";
/**
 * The objective 1-1 text every teacher-curriculum flow types
 * (apps/mobile/.maestro/flows/teacher-curriculum-*.yaml `inputText`). A draft
 * whose objective already reads this never turns dirty when it is typed.
 */
export const CURRICULUM_FLOW_AUTHORED_TEXT = "Compare fractions using fraction strips.";
/** family-svc PUBLISHABLE_STATUSES (routes/curriculum-workspace.ts). */
export const CURRICULUM_PUBLISHABLE_STATUSES: readonly string[] = ["NEEDS_REVIEW", "APPROVED"];
/** Upper bound on the ordinary parse pipeline turning the upload into a draft. */
export const CURRICULUM_PARSE_WAIT_MS = 180_000;
const CURRICULUM_PARSE_POLL_MS = 3_000;

/**
 * ONE fixture draft PER teacher-curriculum flow, per device platform. The
 * flows conflict on a shared draft in every order: revision-publish
 * PUBLISHES its draft (it leaves Mine and can never be edited again) and
 * web-handoff SAVES the authored text into its draft (typing that text again
 * never turns it dirty, so a later revision-publish or dirty-publish-blocked
 * on it fails). The plan orders a group's flows by guard slack, never by a
 * pinned order, and both platforms run the group against the same shared
 * manifest — so each flow reads its OWN draft (`env`, resolved per platform)
 * and no flow can consume another flow's precondition. dirty-publish-blocked
 * discards its edit (no write), but it still gets its own draft: it then
 * cannot depend on whether a sibling ran first.
 */
export const CURRICULUM_DRAFT_SLOTS: ReadonlyArray<{ slot: string; env: string; flow: string }> = Object.freeze([
  { slot: "dirty", env: "MAESTRO_CURRICULUM_DIRTY_VERSION_ID", flow: "teacher-curriculum-dirty-publish-blocked" },
  { slot: "publish", env: "MAESTRO_CURRICULUM_PUBLISH_VERSION_ID", flow: "teacher-curriculum-revision-publish" },
  { slot: "handoff", env: "MAESTRO_CURRICULUM_HANDOFF_VERSION_ID", flow: "teacher-curriculum-web-handoff" },
]);

/** The namespace-scoped title that marks ONE flow's fixture draft (per platform) in the teacher's own list. */
export function curriculumFixtureTitle(namespace: string, slot: string, platform: BridgePlatform): string {
  return `E2E ${namespace} curriculum ${slot} ${platform}`;
}

/** Matches a title `curriculumFixtureTitle` generated, for ANY run namespace. */
const CURRICULUM_FIXTURE_TITLE_RE = new RegExp(
  `^E2E \\S+ curriculum (?:${CURRICULUM_DRAFT_SLOTS.map((s) => s.slot).join("|")}) (?:android|ios)$`,
);
/**
 * Minimum age before an older generated fixture draft is archived (D13).
 * Another run's seeding converge arms its drafts long before its
 * teacher-curriculum lane adopts them (app builds run in between), and that
 * lane only re-checks them; it cannot re-arm. A day is far longer than any
 * Mobile E2E run, so a pruned draft can never be one a live run still needs.
 */
export const CURRICULUM_PRUNE_MIN_AGE_MS = 24 * 60 * 60_000;
/** The statuses the teacher archive route accepts that are not a publication (family-svc archive route). */
export const CURRICULUM_PRUNABLE_STATUSES: readonly string[] = ["DRAFT", "NEEDS_REVIEW", "APPROVED"];

/**
 * The teacher's versions a re-arm archives (D13): generated fixture drafts
 * (title from `curriculumFixtureTitle`, any namespace), still an unpublished
 * draft status, not one this run resolved (`keep`), and created at least
 * CURRICULUM_PRUNE_MIN_AGE_MS before `now`. A row without a readable
 * createdAt is kept: its age cannot be proven. PUBLISHED (and ARCHIVED) rows
 * are never candidates.
 */
export function curriculumPruneCandidates(
  versions: ReadonlyArray<{ id: string; title: string; status: string; createdAt?: string | null }>,
  keep: ReadonlySet<string>,
  now: Date,
): Array<{ id: string; title: string; status: string }> {
  return versions.filter((v) => {
    if (keep.has(v.id) || !CURRICULUM_FIXTURE_TITLE_RE.test(v.title)) return false;
    if (!CURRICULUM_PRUNABLE_STATUSES.includes(v.status)) return false;
    const created = v.createdAt ? Date.parse(v.createdAt) : Number.NaN;
    return Number.isFinite(created) && now.getTime() - created >= CURRICULUM_PRUNE_MIN_AGE_MS;
  });
}

/**
 * The superseded PUBLISHED fixture versions a re-arm archives (D13): titles
 * `curriculumFixtureTitle` generated (any namespace), status PUBLISHED, not a
 * version this run resolved (`keep`), and created at least
 * CURRICULUM_PRUNE_MIN_AGE_MS before `now` (a row without a readable
 * createdAt is kept). Each was a fixture draft a flow published and a later
 * re-arm replaced. The archive itself goes through `archiveUnassignedVersion`,
 * so family-svc keeps (409) any of them that was ever assigned. Oldest
 * first, at most `limit`.
 */
export function curriculumSupersededPublicationCandidates(
  versions: ReadonlyArray<{ id: string; title: string; status: string; createdAt?: string | null }>,
  keep: ReadonlySet<string>,
  now: Date,
  limit: number = CURRICULUM_PUBLICATION_ARCHIVE_LIMIT,
): Array<{ id: string; title: string }> {
  return versions
    .map((v) => ({ v, created: v.createdAt ? Date.parse(v.createdAt) : Number.NaN }))
    .filter(
      ({ v, created }) =>
        v.status === "PUBLISHED" &&
        !keep.has(v.id) &&
        CURRICULUM_FIXTURE_TITLE_RE.test(v.title) &&
        Number.isFinite(created) &&
        now.getTime() - created >= CURRICULUM_PRUNE_MIN_AGE_MS,
    )
    .sort((a, b) => a.created - b.created)
    .slice(0, Math.max(0, limit))
    .map(({ v }) => ({ id: v.id, title: v.title }));
}

/** At most this many superseded publications are archived per re-arm; the rest wait for the next one. */
export const CURRICULUM_PUBLICATION_ARCHIVE_LIMIT = 20;

/**
 * One superseded-publication archive, as the re-arm reads it:
 *   archived 200 {archived:true}
 *   kept     409 version_has_assignments — evidence, never archived, never retried
 *   gone     404, or 409 for a status the route no longer archives (already ARCHIVED)
 *   failed   anything else — reported, the prune continues
 */
export type CurriculumArchiveResult = {
  outcome: "archived" | "kept" | "gone" | "failed";
  status: number;
  code: string | null;
};

/** Map a POST …/versions/:id/archive `{ onlyIfUnassigned: true }` answer to what the re-arm does next. */
export function curriculumUnassignedArchiveOutcome(
  status: number,
  body: { archived?: unknown; code?: unknown; error?: unknown } | null,
): CurriculumArchiveResult {
  const code = typeof body?.code === "string" ? body.code : null;
  if (status === 200 && body?.archived === true) return { outcome: "archived", status, code };
  if (status === 409 && code === "version_has_assignments") return { outcome: "kept", status, code };
  if (status === 404 || (status === 409 && typeof body?.error === "string" && body.error.startsWith("Cannot archive a "))) {
    return { outcome: "gone", status, code };
  }
  return { outcome: "failed", status, code };
}

/** The file name plain-text fixture syllabus uploads carry (prepareFixtureCurriculumDrafts). */
export const CURRICULUM_FIXTURE_FILENAME = "e2e-fixture-curriculum.txt";
/**
 * The file name web-handoff fixture syllabus uploads carry: a real minimal DOCX
 * carrying the same authored text plus one embedded drawing so extraction
 * honestly records an omitted image section (`images_not_read`), which survives
 * mobile review-save and surfaces WebHandoffCard (`web-handoff-open`).
 */
export const CURRICULUM_HANDOFF_FIXTURE_FILENAME = "e2e-fixture-curriculum.docx";
const CURRICULUM_HANDOFF_FIXTURE_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
/** At most this many documents are deleted per re-arm; the rest wait for the next one. */
export const CURRICULUM_DOCUMENT_DELETE_LIMIT = 20;

/**
 * One document delete, as the re-arm reads it:
 *   deleted  200 — gone (storedObjectRemoved=false: the stored file was left behind)
 *   gone     404 — already gone
 *   kept     409 document_has_published_version / document_in_use — evidence or in use, never retried
 *   retry    409 document_parse_in_progress, or 503 — the next re-arm tries again
 *   failed   500 or anything else — reported, the cleanup continues
 */
export type CurriculumDocumentDeleteResult = {
  outcome: "deleted" | "gone" | "kept" | "retry" | "failed";
  status: number;
  code: string | null;
  storedObjectRemoved?: boolean;
};

/** Map a DELETE /api/teacher/curriculum/documents/:id answer to what the re-arm does next. */
export function curriculumDocumentDeleteOutcome(
  status: number,
  body: { code?: unknown; storedObjectRemoved?: unknown } | null,
): CurriculumDocumentDeleteResult {
  const code = typeof body?.code === "string" ? body.code : null;
  if (status === 200) {
    return { outcome: "deleted", status, code, storedObjectRemoved: body?.storedObjectRemoved !== false };
  }
  if (status === 404) return { outcome: "gone", status, code };
  if (status === 409 && (code === "document_has_published_version" || code === "document_in_use")) {
    return { outcome: "kept", status, code };
  }
  if ((status === 409 && code === "document_parse_in_progress") || status === 503) return { outcome: "retry", status, code };
  return { outcome: "failed", status, code };
}

/** Like CURRICULUM_FIXTURE_TITLE_RE, capturing (slot, platform). */
const CURRICULUM_FIXTURE_TITLE_PARTS_RE = new RegExp(
  `^E2E \\S+ curriculum (${CURRICULUM_DRAFT_SLOTS.map((s) => s.slot).join("|")}) (android|ios)$`,
);
/** Version statuses a never-published document's drafts can be in (family-svc delete route). */
const CURRICULUM_DELETABLE_STATUSES: readonly string[] = ["DRAFT", "PARSING", "NEEDS_REVIEW", "APPROVED", "REJECTED", "ARCHIVED"];

/**
 * The teacher's documents a re-arm deletes (D13): only the controller's own
 * uploads — file name CURRICULUM_FIXTURE_FILENAME (or
 * CURRICULUM_HANDOFF_FIXTURE_FILENAME) AND a parse result whose
 * version title `curriculumFixtureTitle` generated (that title names the flow
 * and platform). Per (flow, platform) the NEWEST upload is kept; every older
 * one is a candidate, unless its draft is one this run resolved (`keep`), its
 * draft is not an unpublished status, or it was uploaded less than
 * CURRICULUM_PRUNE_MIN_AGE_MS ago (another run's lane may still adopt it).
 * A document whose upload time or draft cannot be read is kept. Oldest
 * first, at most `limit`.
 */
export function curriculumDocumentDeleteCandidates(
  documents: ReadonlyArray<{ id: string; fileName?: string | null; uploadedAt?: string | null; parseJob: { resultVersionId: string | null } | null }>,
  versions: ReadonlyArray<{ id: string; title: string; status: string; publishedAt?: string | null }>,
  keep: ReadonlySet<string>,
  now: Date,
  limit: number = CURRICULUM_DOCUMENT_DELETE_LIMIT,
): Array<{ id: string; slot: string; platform: string; uploadedAt: string }> {
  const versionById = new Map(versions.map((v) => [v.id, v]));
  const groups = new Map<string, Array<{ id: string; slot: string; platform: string; uploadedAt: string; at: number; versionId: string }>>();
  for (const d of documents) {
    if (d.fileName !== CURRICULUM_FIXTURE_FILENAME && d.fileName !== CURRICULUM_HANDOFF_FIXTURE_FILENAME) continue;
    const versionId = d.parseJob?.resultVersionId;
    const version = versionId ? versionById.get(versionId) : undefined;
    const parts = version ? CURRICULUM_FIXTURE_TITLE_PARTS_RE.exec(version.title) : null;
    const at = d.uploadedAt ? Date.parse(d.uploadedAt) : Number.NaN;
    if (!version || !parts || !Number.isFinite(at)) continue;
    const key = `${parts[1]} ${parts[2]}`;
    const list = groups.get(key) ?? [];
    list.push({ id: d.id, slot: parts[1]!, platform: parts[2]!, uploadedAt: d.uploadedAt!, at, versionId: version.id });
    groups.set(key, list);
  }
  const out: Array<{ id: string; slot: string; platform: string; uploadedAt: string; at: number }> = [];
  for (const list of groups.values()) {
    list.sort((a, b) => b.at - a.at);
    for (const d of list.slice(1)) {
      if (keep.has(d.versionId)) continue;
      const version = versionById.get(d.versionId)!;
      if (!CURRICULUM_DELETABLE_STATUSES.includes(version.status)) continue;
      // D13: an ARCHIVED version that was once published (a superseded
      // publication the prune archived) is evidence: family-svc refuses its
      // document, so it is never a candidate.
      if (version.publishedAt) continue;
      if (now.getTime() - d.at < CURRICULUM_PRUNE_MIN_AGE_MS) continue;
      out.push(d);
    }
  }
  return out
    .sort((a, b) => a.at - b.at)
    .slice(0, Math.max(0, limit))
    .map(({ id, slot, platform, uploadedAt }) => ({ id, slot, platform, uploadedAt }));
}

/** The manifest resolvedIds key of one slot's draft (`publishAndroidVersionId`). */
export function curriculumResolvedIdKey(slot: string, platform: BridgePlatform): string {
  return `${slot}${platform === "ios" ? "Ios" : "Android"}VersionId`;
}

/**
 * The pasted syllabus the fixture teacher uploads — plain authored text in
 * the guided-authoring shape (units with bulleted objectives), with no
 * standard codes, so the draft has nothing to validate against the catalogue
 * and objective 1-1 is a sentence the source excerpt can anchor.
 */
export function curriculumFixtureSource(title: string): string {
  // Each unit states its objectives under an "Objectives:" heading. The term
  // parser's deterministic path (ai-svc term_syllabus_parser, the one that
  // answers when no model serves, as on staging) reads a bare bullet under a
  // unit heading as a TOPIC and only reads lines under an objectives heading
  // as objectives. Without the heading every fixture draft parsed with no
  // objective 1-1 and the converge failed "curriculum-version.publishable"
  // (Mobile E2E runs 43722369874 and 43732098961, 2026-11-15).
  // services/ai-svc/tests/test_e2e_fixture_syllabus_contract.py runs this
  // exact text through that parser.
  return [
    title,
    "Subject: math  Grade: 3",
    "",
    "Unit 1: Comparing fractions (term 1, 3w)",
    "Objectives:",
    "  - Compare two fractions with the same denominator on a number line.",
    "  - Explain why a larger denominator names a smaller part of the whole.",
    "Unit 2: Equivalent fractions (term 1, 3w)",
    "Objectives:",
    "  - Generate simple equivalent fractions using visual models.",
    "",
  ].join("\n");
}

function xmlEscape(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i]!;
    for (let b = 0; b < 8; b += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Minimal dependency-free DOCX carrying the exact `curriculumFixtureSource`
 * text plus one `<w:drawing/>` placeholder. Through family-svc's ordinary
 * `extractSyllabusText` DOCX extractor, this yields the identical authored
 * syllabus text AND `omitted: [{ label: "Embedded images (1)", reason: "images_not_read" }]`,
 * which survives `review-save` and surfaces `WebHandoffCard` (`web-handoff-open`)
 * in `teacher-curriculum-web-handoff` (exact-release 44861401537 android-shard1).
 */
export function curriculumFixtureHandoffDocx(title: string): Buffer {
  const paragraphs = curriculumFixtureSource(title)
    .trimEnd()
    .split("\n")
    .map((line) => `<w:p><w:r><w:t xml:space="preserve">${xmlEscape(line)}</w:t></w:r></w:p>`)
    .join("");
  const xml = Buffer.from(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
      `<w:body>${paragraphs}<w:p><w:r><w:drawing/></w:r></w:p></w:body></w:document>`,
    "utf8",
  );
  const name = Buffer.from("word/document.xml", "utf8");
  const sum = crc32(xml);

  const lfh = Buffer.alloc(30 + name.length);
  lfh.writeUInt32LE(0x04034b50, 0);
  lfh.writeUInt16LE(20, 4); // version needed
  lfh.writeUInt16LE(0, 6); // flags
  lfh.writeUInt16LE(0, 8); // stored (no compression)
  lfh.writeUInt16LE(0, 10);
  lfh.writeUInt16LE(0, 12);
  lfh.writeUInt32LE(sum, 14);
  lfh.writeUInt32LE(xml.length, 18);
  lfh.writeUInt32LE(xml.length, 22);
  lfh.writeUInt16LE(name.length, 26);
  lfh.writeUInt16LE(0, 28);
  name.copy(lfh, 30);

  const cdfh = Buffer.alloc(46 + name.length);
  cdfh.writeUInt32LE(0x02014b50, 0);
  cdfh.writeUInt16LE(20, 4); // version made by
  cdfh.writeUInt16LE(20, 6); // version needed
  cdfh.writeUInt16LE(0, 8);
  cdfh.writeUInt16LE(0, 10); // stored
  cdfh.writeUInt16LE(0, 12);
  cdfh.writeUInt16LE(0, 14);
  cdfh.writeUInt32LE(sum, 16);
  cdfh.writeUInt32LE(xml.length, 20);
  cdfh.writeUInt32LE(xml.length, 24);
  cdfh.writeUInt16LE(name.length, 28);
  cdfh.writeUInt16LE(0, 30);
  cdfh.writeUInt16LE(0, 32);
  cdfh.writeUInt16LE(0, 34);
  cdfh.writeUInt16LE(0, 36);
  cdfh.writeUInt32LE(0, 38);
  cdfh.writeUInt32LE(0, 42); // LFH offset
  name.copy(cdfh, 46);

  const cdOffset = lfh.length + xml.length;
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(cdfh.length, 12);
  eocd.writeUInt32LE(cdOffset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([lfh, xml, cdfh, eocd]);
}

/**
 * Upload one fixture syllabus per draft as the teacher, then wait (ONE
 * bounded window for the whole batch — the parse jobs run concurrently) for
 * the ordinary parse jobs to produce their NEEDS_REVIEW drafts. Returns
 * title → new version id, with the teacher's documents as the last poll read
 * them (the D13 document cleanup reuses that read); throws with the
 * pipeline's own reason when any parse fails or never finishes. Never
 * touches a version row itself.
 */
async function prepareFixtureCurriculumDrafts(
  curriculum: NonNullable<ControllerApi["teacherCurriculum"]>,
  session: Session,
  targets: ReadonlyArray<{ slot: string; title: string }>,
  deps: ControllerDeps,
): Promise<{ prepared: Map<string, string>; documents: Awaited<ReturnType<NonNullable<ControllerApi["teacherCurriculum"]>["documents"]>> }> {
  const pending = new Map<string, string>(); // documentId → title
  for (const { slot, title } of targets) {
    const isHandoff = slot === "handoff";
    const uploaded = await curriculum.uploadDocument(session, {
      filename: isHandoff ? CURRICULUM_HANDOFF_FIXTURE_FILENAME : CURRICULUM_FIXTURE_FILENAME,
      contentType: isHandoff ? CURRICULUM_HANDOFF_FIXTURE_MIME : "text/plain",
      contentBase64: isHandoff
        ? curriculumFixtureHandoffDocx(title).toString("base64")
        : Buffer.from(curriculumFixtureSource(title), "utf8").toString("base64"),
      title,
      subject: "math",
      gradeLevel: "3",
      termCount: 1,
    });
    pending.set(uploaded.documentId, title);
  }
  const wait = deps.sleep ?? ((milliseconds: number, signal?: AbortSignal) =>
    new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, milliseconds);
      signal?.addEventListener("abort", () => { clearTimeout(timer); resolve(); }, { once: true });
    }));
  const prepared = new Map<string, string>();
  for (let waited = 0; ; waited += CURRICULUM_PARSE_POLL_MS) {
    const docs = await curriculum.documents(session);
    const stillPending: string[] = [];
    for (const [documentId, title] of pending) {
      const doc = docs.find((d) => d.id === documentId);
      if (!doc) throw new Error(`uploaded curriculum document ${documentId} is missing from the teacher's documents`);
      const job = doc.parseJob;
      if (job?.status === "succeeded" && job.resultVersionId) {
        prepared.set(title, job.resultVersionId);
        pending.delete(documentId);
        continue;
      }
      if (job?.status === "dead_letter" || job?.status === "failed" || doc.parseStatus === "failed") {
        const ended = job?.status ?? `document parseStatus ${doc.parseStatus}`;
        throw new Error(`the parse of curriculum document ${documentId} ended ${ended}${job?.lastError ? ` (${job.lastError})` : ""}`);
      }
      stillPending.push(`${documentId} (parse ${job?.status ?? doc.parseStatus ?? "not queued"})`);
    }
    if (pending.size === 0) return { prepared, documents: docs };
    if (waited >= CURRICULUM_PARSE_WAIT_MS || deps.signal?.aborted) {
      throw new Error(
        `curriculum document(s) ${stillPending.join(", ")} were not parsed into a draft within ${CURRICULUM_PARSE_WAIT_MS / 1000}s`,
      );
    }
    await wait(CURRICULUM_PARSE_POLL_MS, deps.signal);
  }
}

export class FixtureRouteDarkError extends Error {
  readonly svc: FixtureService;
  constructor(svc: FixtureService) {
    super(stagingTestModeDetail(svc));
    this.name = "FixtureRouteDarkError";
    this.svc = svc;
  }
}

function isRouteDark(err: unknown): err is FixtureRouteDarkError {
  return err instanceof FixtureRouteDarkError || (err instanceof Error && err.name === "FixtureRouteDarkError");
}

/**
 * Thrown by the live team wiring when family-svc's parent-owner learner-team
 * route answers 403: the canonical store does not record the caller as the
 * learner's primary parent, whatever the web roster mirror lists.
 */
export class LearnerTeamNotOwnerError extends Error {
  constructor(learnerId: string) {
    super(`learner-team members read failed: HTTP 403 — family-svc does not record this parent as learner ${learnerId}'s primary parent`);
    this.name = "LearnerTeamNotOwnerError";
  }
}

function isTeamNotOwner(err: unknown): err is LearnerTeamNotOwnerError {
  return err instanceof LearnerTeamNotOwnerError || (err instanceof Error && err.name === "LearnerTeamNotOwnerError");
}

// ─────────────────────────────────────────────────────────────────────────────
// Controller options / result
// ─────────────────────────────────────────────────────────────────────────────

/**
 * `converge` (mobile E2E red-team delta, gap C) is the full-convergence verb
 * non-PR CI lanes run: provision semantics (create missing durable accounts/
 * learners/PIN) + reset semantics (deterministically re-arm mutated content —
 * quiz submissions cleared, homework replaced, fresh not-started lesson run)
 * + fresh per-suite invite leases, with every alias verified in the SAME
 * pass. `renew` stays invitation-lease-only and is never a provisioning verb.
 */
export type Verb = "provision" | "verify" | "reset" | "renew" | "cleanup" | "converge" | "preflight";
export const VERBS: readonly Verb[] = ["provision", "verify", "reset", "renew", "cleanup", "converge", "preflight"];

export interface ControllerOptions {
  verb: Verb;
  base: string;
  namespace: string;
  platform: "android" | "ios" | "web" | "shared";
  revision?: string;
  requiredStateText: string;
  /** Secret + config env (process.env in the CLI; a planted record in tests). */
  env: Record<string, string | undefined>;
  /**
   * Restrict the verb to these aliases (--only). Unselected aliases are
   * excluded — reported `unverified` with an explicit reason, never mutated,
   * never blocking. Unknown names throw before any API call (the CLI turns
   * that into exit 2 with the valid list).
   */
  only?: readonly FixtureAlias[];
  /**
   * The consuming LANE (`android-shard2`, `ios-preflight`, `seed`). Shards of
   * one job and platforms of one run are distinct lanes, so the lease owner
   * derived from it is unique per consumer. Defaults to the platform.
   */
  lane?: string;
  /**
   * The EXACT deployed release SHA this run converges against (the plan job's
   * resolved release). Recorded in the manifest as `releaseSha`; consumers
   * refuse a manifest for any other release. Absent (local runs), the
   * manifest carries the all-zeros SHA, which no CI adoption ever matches.
   */
  releaseSha?: string;
  /**
   * Restrict the exclusive mutable-identity leases this run acquires to a
   * SUBSET of required-state.yaml's mutableLeases.resources (a lane preflight
   * holds only what its shard's flows touch). Unknown names throw before any
   * API call. Absent = the full contract set (the seeding verbs cycle it).
   */
  leaseResources?: readonly string[];
  /**
   * Resources this lane CONSUMES without mutating (journey-group `reads`,
   * mobile E2E P06): held SHARED for the lane's window, so a writer of the
   * same resource in another lane waits for this lane instead of changing
   * state under its assertions (nightly 35815707186: the language writers
   * saved Arabic under deeplink-parent-curriculum-tab's English asserts).
   * Same vocabulary as `leaseResources`; a resource named in both is held
   * exclusively. Absent = none.
   */
  leaseSharedResources?: readonly string[];
  /**
   * How long a refused lease acquisition may WAIT for the current holder to
   * release before failing (bounded serialization between concurrent runs —
   * a PR lane racing the nightly waits here instead of failing instantly).
   * 0/absent = fail on first refusal.
   */
  leaseWaitSeconds?: number;
  now?: () => Date;
}

export interface ControllerDeps {
  api: ControllerApi;
  log?: (line: string) => void;
  sleep?: (milliseconds: number, signal?: AbortSignal) => Promise<void>;
  /**
   * Atomic store behind the exclusive mutable-identity leases. The CLI wires
   * the staging fixture-lease route (one authority every runner shares); the
   * unit tests wire InMemoryLeaseStore. Absent, a verb that REQUIRES exclusivity
   * (preflight) fails honestly with the `lease-store:` class rather than
   * pretending it holds a lease it never acquired.
   */
  leaseStore?: LeaseStore;
  /**
   * Cancellation (the CLI's SIGINT/SIGTERM): stops a bounded lease wait and
   * any further acquisition. Whatever was already acquired is still released
   * by the normal paths (their store traffic is not cancelled).
   */
  signal?: AbortSignal;
}

export interface AuditEvent {
  timestamp: string;
  verb: Verb;
  base: string;
  namespace: string;
  platform: string;
  /** The consuming lane (shard/platform) — the lease owner's distinguishing half. */
  lane: string;
  revision: string;
  owner: string;
  aliasesTouched: string[];
  verified: number;
  failed: number;
  /** Exact-convergence accounting, so an audit line alone answers "what changed?". */
  rosterExtrasRemoved: number;
  duplicatesRepaired: number;
  subjectSelectionReset: boolean;
  leasesHeld: string[];
  leasesReleased: string[];
  beforeStateHash: string;
  afterStateHash: string;
  canonicalStateHash: string;
  postconditionsFailed: string[];
  outcome: "converged" | "failed";
}

export interface ControllerResult {
  manifest: JourneyFixtureManifest;
  serializedManifest: string;
  failures: Array<{ alias: FixtureAlias; detail: string }>;
  /** Aliases whose failure blocks THIS verb (drives the exit code). */
  blockingFailures: Array<{ alias: FixtureAlias; detail: string }>;
  /**
   * Raw per-suite tokens leased THIS run, keyed by the env names
   * ALIAS_ENV_BRIDGE assigns to the invite aliases (source of truth). These
   * NEVER appear in the manifest, stdout, or logs — the CLI writes them only
   * to the 0600 file named by --secrets-out.
   */
  leasedSecrets: Record<string, string>;
  /**
   * Named postconditions this run asserted. Any `fail` here is ALSO a blocking
   * failure on a blocking verb — the preflight's whole job is to stop a lane
   * before Maestro starts whenever the canonical contract cannot be established.
   */
  postconditions: FixturePostcondition[];
  /** Exclusive mutable-identity leases this run holds (or was refused). */
  leases: FixtureMutableLease[];
  audit: AuditEvent;
}

// First run on real devices (#182) proved the app greets and labels learners
// by the roster wire's SPLIT firstName only — "E2E Alpha" rendered "Hi E2E!",
// failing every `Hi <name>!` assertion, and the old canon gave alpha AND beta
// the SAME first token so the multichild identity canary could never
// distinguish them. The distinguishing token now comes FIRST; "E2E" survives
// as the lastName for grep-ability and roster hygiene.
const ALIAS_NAMES = {
  alpha: "Alpha E2E",
  beta: "Beta E2E",
  setup: "Setup E2E",
  collaboration: "Collab E2E",
  foreign: "Foreign E2E",
} as const;

/** What tiles/greetings actually render (and device flows must assert). */
const tileFirstName = (name: string): string => name.split(/\s+/)[0] ?? "";

const GRADE_BANDS = { alpha: "g35", beta: "k2", setup: "k2", collaboration: "g35" } as const;

/** Compose the stored name back from the split roster wire (firstName "E2E" + lastName "Alpha"). */
const rosterDisplayName = (l: { firstName?: string; lastName?: string }): string =>
  [l.firstName, l.lastName].filter(Boolean).join(" ").trim();

/**
 * Section nav label → the catalogue permission key the mobile ScopeGate
 * actually gates that section on (packages/security/src/learner-permissions.ts;
 * apps/mobile screens pair each section with exactly one
 * `caregiver.<section>.view` key). The controller previously compared the raw
 * label against the permission array — which can never match catalogue keys,
 * so a fully-granted grant read as "withheld" (a false pass).
 */
export function caregiverSectionPermissionKey(sectionLabel: string): string {
  return `caregiver.${sectionLabel.trim().toLowerCase()}.view`;
}

/** The one grant scope the caregiver home cannot render without. */
const CAREGIVER_BASELINE_PERMISSION = "caregiver.dashboard.view";
const PLAN_IDS = ["free", "pro", "premium"] as const;
const DEFAULT_RESOURCE_SLUG = "building-reading-stamina-at-home";

/** Aliases whose failure fails the given verb (others are reported, not blocking). */
const BLOCKING_SCOPE: Record<Verb, "all" | readonly FixtureAlias[]> = {
  provision: "all",
  verify: "all",
  reset: ["quiz.assigned_unsubmitted", "homework.ready", "lesson_run.beta_not_started", "billing.pro_upgrade_subject", "learner.alpha.entry_check"],
  renew: ["invite.identity_new_account", "invite.collaboration_existing_account"],
  cleanup: [],
  // Full convergence: every selected alias must come out verified — a failed
  // or unresolved selected alias blocks device execution (delta gap C) —
  // except CONVERGE_LANE_SCOPED_ALIASES, which block only the lanes that use them.
  converge: "all",
  // Per-lane reconvergence immediately before a mutable flow. It re-establishes
  // the EXACT canonical state for the identities a device flow will mutate, so
  // its blocking scope is those identities plus the roster they hang off. A
  // failure here stops the lane BEFORE Maestro starts — which is the point:
  // an Android mutation must never be inherited by iOS.
  preflight: [
    "parent.primary",
    "learner.alpha",
    "learner.beta",
    "learner.setup_incomplete",
    "billing.pro_upgrade_subject",
    "learner.alpha.entry_check",
    "curriculum.version_publishable",
    "learner.iep_canonical",
  ],
};

/**
 * Selected aliases the SHARED converge reports without blocking. Their only
 * consumer is one flow (learner.iep_canonical: iep-lifecycle), so a failure
 * must stop that flow's lanes — manifest adoption refuses an unverified
 * selected alias for the lane's own flows, and the lane preflight (where the
 * alias is in BLOCKING_SCOPE) re-proves it — never every lane of the run.
 */
export const CONVERGE_LANE_SCOPED_ALIASES: readonly FixtureAlias[] = ["learner.iep_canonical"];

/** Does a failure of `alias` fail `verb`? */
export function aliasBlocksVerb(verb: Verb, alias: FixtureAlias): boolean {
  const scope = BLOCKING_SCOPE[verb];
  if (scope !== "all") return scope.includes(alias);
  return !(verb === "converge" && CONVERGE_LANE_SCOPED_ALIASES.includes(alias));
}

function verified(detail: string): FixtureVerification {
  return { status: "verified", detail };
}
function failedV(detail: string): FixtureVerification {
  return { status: "failed", detail };
}

/**
 * Address equality the way family-svc stores recipientEmail (trimmed,
 * lowercased) — every controller comparison of a configured address against a
 * wire value goes through this, so a mixed-case operator value can never turn
 * a lease selection or a grant binding into a silent no-op.
 */
export function sameAddress(a: string | null | undefined, b: string | null | undefined): boolean {
  return !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();
}

/** Clerk test mode verifies only addresses that carry this subaddress (fixed code, no mail sent). */
const CLERK_TEST_SUBADDRESS = "+clerk_test";

/**
 * Web-only, stable per fixture family. This is the exact non-bootstrap
 * address format eligible for the existing Clerk development import in
 * e2e/utils/clerk-fixture-users.ts. A parent subaddress is not eligible.
 * Both converge and renew derive it here, never from a manifest or token.
 */
function webClerkRecipient(parent: string, domain: string): string {
  const family = createHash("sha256").update(canonicalEmail(parent)).digest("hex").slice(0, 16);
  return `e2e-clerk-collab-${family}${CLERK_TEST_SUBADDRESS}@${domain}`;
}
/** The sign-in doors (tenants.authProvider) that accept a Clerk exchange. */
const CLERK_ACCEPTING_DOORS = ["dual", "clerk"];

function deriveEmail(parentEmail: string, tag: string): string {
  const at = parentEmail.indexOf("@");
  if (at < 0) return `${parentEmail}+${tag}`;
  return `${parentEmail.slice(0, at)}+${tag}@${parentEmail.slice(at + 1)}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// runController — the verb state machine
// ─────────────────────────────────────────────────────────────────────────────

export async function runController(opts: ControllerOptions, deps: ControllerDeps): Promise<ControllerResult> {
  const log = deps.log ?? (() => {});
  const state = parseRequiredState(opts.requiredStateText);

  // PRODUCTION REJECTION — first, unconditional, no bypass. Everything below
  // is unreachable for a production host or a prod-matching namespace.
  assertNotProduction(opts.base, opts.namespace, state);

  if (!state.platforms.includes(opts.platform)) {
    throw new Error(`--platform ${opts.platform} is not in required-state.yaml leases.platforms [${state.platforms.join(", ")}]`);
  }

  const now = (opts.now ?? (() => new Date()))();
  const nowIso = now.toISOString();
  const revision = opts.revision ?? state.revision;
  const owner = resolveOwner(opts.env);
  const host = new URL(opts.base).hostname;
  const environment: JourneyFixtureManifest["environment"] =
    host === "localhost" || host.startsWith("127.") || host === "::1" ? "local" : "staging";

  const lease = {
    namespace: opts.namespace,
    platform: opts.platform,
    createdAt: nowIso,
    expiresAt: new Date(now.getTime() + state.ttlMinutes * 60_000).toISOString(),
  };

  const env = opts.env;
  const api = deps.api;
  const verb = opts.verb;
  // Account/learner creation happens only on the provisioning verbs — renew
  // is invitation-lease-only by contract and never creates durable state.
  // `preflight` provisions nothing NEW: it re-establishes the exact canonical
  // state of identities that already exist (and fails if they do not), so a
  // lane can never quietly mint a fresh roster seconds before Maestro.
  const mutating = verb === "provision" || verb === "converge";
  /** Verbs that REPAIR the E2E namespace to exactness (remove extras, fix duplicates). */
  const convergesNamespace = mutating || verb === "preflight";
  /** Verbs that re-arm the MUTABLE state (subject selection) to the canonical set. */
  const convergesMutable = mutating || verb === "reset" || verb === "preflight";

  const canonical = state.canonical;
  const marker = canonical.learnerNameMarker;
  const lane = sanitizeLane(opts.lane ?? opts.platform);

  // ── Exact-convergence accounting (manifest + audit) ───────────────────────
  const postconditions: FixturePostcondition[] = [];
  const postcondition = (name: string, ok: boolean | "warn", detail: string): boolean => {
    postconditions.push({ name, status: ok === "warn" ? "warn" : ok ? "pass" : "fail", detail });
    return ok === true;
  };
  const observedBefore = emptyProjection();
  const observedAfter = emptyProjection();
  const seenBefore = new Set<string>();
  /**
   * Record an observation. The BEFORE projection keeps each component's FIRST
   * reading this run — which is genuinely pre-mutation, because every subsystem
   * reads its own state before it writes — while AFTER always keeps the latest.
   */
  const observe = <K extends keyof StateProjection>(component: K, value: StateProjection[K]): void => {
    if (!seenBefore.has(component as string)) {
      seenBefore.add(component as string);
      (observedBefore[component] as StateProjection[K]) = value;
    }
    (observedAfter[component] as StateProjection[K]) = value;
  };

  /** Role memberships PROVEN this run (by a real sign-in), alias → role. */
  const observedRoles: Record<string, string> = {};
  /**
   * Wire → contract dialect. The web deliberately maps identity-svc's
   * UPPERCASE role enum to its lowercase Role union (apps/web
   * lib/auth/identity.ts ROLE_MAP), so /api/auth/token answers `role=parent`
   * for the account the contract calls PARENT. The two dialects carry the
   * same fact; the contract speaks identity-svc, so observations are
   * normalized to it before any comparison or projection.
   */
  const contractRoleDialect = (role: string): string => role.trim().toUpperCase();
  /**
   * Wire → contract dialect for grade bands. The parent roster serves the
   * web's DISPLAY vocabulary ("K-2", "3-5", from learner-dto gradeBand())
   * while the contract speaks AddLearner tokens (k2, g35). Same fact, two
   * spellings — normalize before comparison/projection; an unrecognized
   * band passes through verbatim so genuine drift still diverges.
   *
   * "K" is the K-2 band too. A learner created with the `k2` token is stored
   * at the band's lowest grade (GRADES_IN_LEGACY_BAND.k2[0] in
   * @aivo/grade-placement, stored spelling "K"), and learner-dto gradeBand()
   * returns a grade with no digit verbatim, so a freshly created k2 learner
   * reads "K" on the roster. Learners created before that rule read "K-2".
   */
  const normalizeGradeBandDialect = (band: string | undefined): string | undefined => {
    if (band === undefined) return undefined;
    const map: Record<string, string> = {
      "pre-k": "preK",
      "prek": "preK",
      "k": "k2",
      "k-2": "k2",
      "k2": "k2",
      "3-5": "g35",
      "g35": "g35",
      "6-8": "g68",
      "g68": "g68",
      "9-12": "g912",
      "g912": "g912",
    };
    return map[band.trim().toLowerCase()] ?? band;
  };
  /**
   * The aliases whose role a real sign-in actually established this run.
   *
   * Roles have no separate BEFORE state, and that is not an omission: the
   * controller never mutates a role membership — it proves one by signing in,
   * which is a read. `before === after` for this component is the honest
   * answer, unlike the grant and roster components, which this run does change
   * and which therefore snapshot ahead of their first write.
   */
  const provenRoleAliases = new Set<string>();

  /**
   * Which exact-convergence reports this run actually EVALUATED. A verb scoped
   * with `--only` never reads the subsystems it was not asked about, and a
   * manifest that reported "0 of 1 grants" for a subsystem nobody looked at
   * would read as a failure that never happened. Unevaluated reports are simply
   * absent from the manifest.
   */
  const evaluatedReports = { roster: false, grants: false, subjectSelection: false };

  const rosterReport: FixtureRosterReport = {
    expectedCount: canonical.roster.rosterCount,
    actualCount: 0,
    aliasesResolved: [],
    extraFound: [],
    extraRemoved: 0,
    duplicatesRepaired: 0,
    nonE2ePreserved: 0,
    exact: false,
  };
  const grantReport: FixtureGrantReport = {
    expectedCount: canonical.grants.grantCount,
    actualCount: 0,
    duplicatesRepaired: 0,
    exact: false,
  };
  const subjectReport: FixtureSubjectSelectionReport = {
    planId: "",
    selected: [],
    targetUnselected: false,
    reset: false,
  };

  // --only: validate against the contract BEFORE any API call.
  if (opts.only) {
    const unknown = opts.only.filter((a) => !(FIXTURE_ALIASES as readonly string[]).includes(a));
    if (unknown.length > 0) {
      throw new Error(
        `--only names unknown alias(es): ${unknown.join(", ")} — valid aliases: ${FIXTURE_ALIASES.join(", ")}`,
      );
    }
  }
  const only = opts.only && opts.only.length > 0 ? new Set<FixtureAlias>(opts.only) : null;
  /** Is this alias selected for convergence on this run? */
  const sel = (alias: FixtureAlias): boolean => !only || only.has(alias);

  const entries = new Map<FixtureAlias, FixtureEntry>();
  const put = (
    alias: FixtureAlias,
    action: FixtureEntry["action"],
    verification: FixtureVerification,
    resolvedIds: Record<string, string> = {},
    expectedState: Record<string, string | number | boolean> = {},
  ) => {
    entries.set(alias, { alias, resolvedIds, expectedState, fingerprints: {}, verification, action });
  };

  // Raw per-suite tokens leased THIS run — env-name keyed per ALIAS_ENV_BRIDGE
  // (the bridge is the source of truth for which env name each alias fills).
  // Never serialized into the manifest; only --secrets-out receives them.
  const leasedSecrets: Record<string, string> = {};
  const leaseSecret = (alias: FixtureAlias, token: string) => {
    for (const bridge of ALIAS_ENV_BRIDGE[alias] ?? []) {
      if (bridge.secret) leasedSecrets[bridge.env] = token;
    }
  };

  // Honest failure when the fixtures capability group is absent: the env token
  // is the reason live (the CLI wires the group whenever the token is set).
  const fixturesAbsentDetail = env.FIXTURE_AUTH_TOKEN
    ? "fixture-auth: FIXTURE_AUTH_TOKEN is set but this entrypoint did not wire ControllerApi.fixtures — " +
      "the live CLI wires the staging fixture routes whenever the token is present (scripts/ops/staging-fixture-controller.md)"
    : FIXTURE_AUTH_MISSING_DETAIL;
  const fixturesDark = (alias: FixtureAlias) => {
    put(alias, "reused", failedV(fixturesAbsentDetail));
  };
  /** A 404 from a /api/__test__ route surfaces verbatim as `staging-test-mode:`; anything else gets the fallback. */
  const darkOr = (err: unknown, fallback: string): string =>
    isRouteDark(err) ? err.message : `${fallback}: ${err instanceof Error ? err.message : String(err)}`;

  // ── Credentials (env only — never argv, never printed) ─────────────────────
  const nonBlank = (value: string | undefined): string | undefined => (value?.trim() ? value : undefined);
  const parentEmail = nonBlank(env.E2E_STAGING_PARENT_EMAIL) ?? nonBlank(env.MAESTRO_PARENT_EMAIL) ?? "";
  const parentPassword = nonBlank(env.E2E_STAGING_PARENT_PASSWORD) ?? nonBlank(env.MAESTRO_PARENT_PASSWORD) ?? "";
  const foreignEmail = nonBlank(env.E2E_STAGING_FOREIGN_EMAIL) ?? (parentEmail ? deriveEmail(parentEmail, "e2e-foreign") : "");
  const foreignPassword = nonBlank(env.E2E_STAGING_FOREIGN_PASSWORD) ?? (parentPassword ? `${parentPassword}Fx9!` : "");
  // Canonical form (trimmed, lowercased) — family-svc stores recipientEmail
  // that way, and the lease selection + grant hygiene compare against it.
  const deviceCredential = (key: string) => env.RESOLVED_MAESTRO_COLLAB_KIND ? nonBlank(env[key]) : undefined;
  // D3 (Deploy — Staging #1282): under account entry v2 a collaboration
  // invitation is accepted only by a verified sign-in as the invited address,
  // so the web lane's recipient must be an address Clerk test mode can verify.
  // Opt-in (E2E_STAGING_COLLAB_CLERK_TEST=1, set by deploy-staging.yml for the
  // fixture lane only) and never for a device recipient: the mobile lanes keep
  // their resolved credentials and their own address.
  const collabClerkTestRequested = env.E2E_STAGING_COLLAB_CLERK_TEST === "1" && !env.RESOLVED_MAESTRO_COLLAB_KIND;
  const collabEmail = (deviceCredential("RESOLVED_MAESTRO_COLLAB_EMAIL") ?? nonBlank(env.E2E_STAGING_COLLAB_EMAIL) ??
    (!parentEmail ? "" : collabClerkTestRequested
      ? webClerkRecipient(parentEmail, env.E2E_CLERK_TEST_EMAIL_DOMAIN ?? "aivolearning.com")
      : deriveCollabEmail(parentEmail))).trim().toLowerCase();
  const collabPassword = deviceCredential("RESOLVED_MAESTRO_COLLAB_PASSWORD") ?? nonBlank(env.E2E_STAGING_COLLAB_PASSWORD) ?? (parentPassword ? `${parentPassword}Cb7!` : "");
  const teacherEmail = nonBlank(env.MAESTRO_TEACHER_EMAIL) ?? (parentEmail ? deriveEmail(parentEmail, "e2e-teacher") : "");
  const teacherPassword = nonBlank(env.MAESTRO_TEACHER_PASSWORD) ?? (parentPassword ? `${parentPassword}Tc3!` : "");
  const pinDigits = [1, 2, 3, 4].map((d) => env[`MAESTRO_LEARNER_PIN_D${d}`] ?? "").join("");
  const pin = /^\d{4}$/.test(pinDigits) ? pinDigits : (env.MAESTRO_LEARNER_PIN && /^\d{4}$/.test(env.MAESTRO_LEARNER_PIN) ? env.MAESTRO_LEARNER_PIN : "");

  // Diagnostics only: tags the transport's [http-retry] lines with the section being converged.
  const diagAlias = (alias: string | null): void => api.diagnostics?.setAlias(alias);
  // ── parent.primary + learners (family core) ────────────────────────────────
  diagAlias("parent.primary");
  let session: Session | null = null;
  let parentAction: FixtureEntry["action"] = "reused";
  let alphaId = "";
  let betaId = "";
  let collaborationId = "";

  if (!parentEmail || !parentPassword) {
    put("parent.primary", "reused", failedV("parent credentials not provided to this run (E2E_STAGING_PARENT_EMAIL/PASSWORD)"));
  } else {
    try {
      // Sign in FIRST (O33): an account that signs in exists, so this run
      // registers nothing — the register would be a write made before any
      // lease could be tenant-scoped. Only an account that cannot sign in is
      // registered (409-tolerated), by a provisioning verb: an absent account
      // has no tenant, so no lane can hold a lease over it.
      try {
        session = await api.family.login(parentEmail, parentPassword);
      } catch (loginErr) {
        if (!(mutating && sel("parent.primary"))) throw loginErr;
        const reg = await api.family.register(parentEmail, parentPassword, "E2E Parent", "PARENT");
        parentAction = reg === "created" ? "created" : "reused";
        log(`[parent.primary] sign-in failed, register: ${reg}`);
        session = await api.family.login(parentEmail, parentPassword);
      }
    } catch (err) {
      put("parent.primary", parentAction, failedV(`login failed: ${err instanceof Error ? err.message : String(err)}`));
      session = null;
    }
  }

  // ── EXCLUSIVE leases over the MUTABLE identities ──────────────────────────
  diagAlias("leases");
  // Acquired AFTER the parent session, because a lease is tenant-scoped: the
  // manager refuses a record minted under a different tenant even when it is
  // expired, so one tenant's lane can never take another tenant's identity.
  //
  // TWO LEASE DISCIPLINES, and the difference matters:
  //
  //   HOLD  (`preflight`) — the lane keeps the lease across the device flow that
  //         follows. That IS the exclusivity the flow depends on; the lane's own
  //         cleanup step releases it, and an abandoned one expires.
  //   CYCLE (`provision` / `reset` / `converge`) — the shared seeding pass holds
  //         the lease only while it writes and RELEASES it before returning. It
  //         must: the seeding job finishes long before the lane jobs start, and
  //         a lease left behind by it would refuse every lane preflight until
  //         the TTL ran out — turning a green plane red on nothing but timing.
  //
  // Either way, a lane that is REFUSED writes nothing.
  const leaseEntries: FixtureMutableLease[] = [];
  let leaseManager: FixtureLeaseManager | null = null;
  let leaseBlocked: string | null = null;
  const leaseOwnerId = buildLeaseOwner(lane, env);
  /**
   * S8: did this cleanup find its OWN live invite.collaboration lease before
   * releasing it? Only then may it revoke pending collaboration invitations —
   * otherwise another lane may be about to accept one.
   */
  let cleanupHeldCollaboration = false;
  let finishDeviceLeaseRelease: (() => Promise<void>) | undefined;
  /**
   * S8: may this run rotate or revoke the collaboration invitation, given the
   * store's invite.collaboration record? A run bound to a lane (`--lane`: a
   * mobile shard, which took the lease in its preflight) needs its OWN live
   * record. A run with no lane (the web Playwright invitation lease, an
   * operator's manual renew or the seed converge's failure cleanup) never
   * holds the lease; it acts only while NO other owner holds a live record —
   * an unheld pending invitation is no lane's, and every consuming lane mints
   * its own under its lease before its flow runs.
   */
  const laneBound = opts.lane !== undefined && opts.lane !== null && opts.lane !== "";
  /**
   * Round four (lane Q): a lane-bound `renew` given `--lease-resources
   * invite.collaboration` ACQUIRES that lease (bounded by
   * --lease-wait-seconds) and HOLDS it after it returns, like a preflight, so
   * the journey that consumes the invitation runs under it; the same lane's
   * `cleanup` releases it. The web Playwright invitation lease
   * (e2e/utils/invitation-lease.ts) uses this: without it a web run that
   * overlapped a mobile invitations shard was refused instead of waiting.
   * renew writes nothing but the collaboration invitation, so that is the
   * only resource it may hold.
   */
  const renewHolds = verb === "renew" && (opts.leaseResources ?? []).includes("invite.collaboration");
  // A renew --lease-resources list without invite.collaboration is ignored, as
  // before (renew takes no other lease).
  if (renewHolds) {
    const outside = [...(opts.leaseResources ?? []).filter((r) => r !== "invite.collaboration"), ...(opts.leaseSharedResources ?? []).map((r) => `${r} (shared)`)];
    if (outside.length > 0) {
      throw new Error(`renew may hold only the invite.collaboration lease (exclusive, --lease-resources); refused: ${outside.join(", ")}`);
    }
    if (!laneBound) {
      throw new Error("renew --lease-resources invite.collaboration needs --lane: the lease is held after renew returns and only the same lane's cleanup may release it");
    }
  }
  const mayActOnCollaboration = (record: LeaseRecord | null | undefined, clock: Date, tenantId: string | null): boolean => {
    const live = !!record && !isExpired(record, clock);
    const ours = live && record!.owner === leaseOwnerId && (tenantId === null || record!.tenantId === tenantId);
    return laneBound ? ours : !live || ours;
  };
  // The lease scope: a lane preflight holds only what its shard's flows touch
  // (--lease-resources); the seeding verbs cycle the full contract set.
  if (opts.leaseResources) {
    const unknown = opts.leaseResources.filter((r) => !state.mutableLeases.resources.includes(r));
    if (unknown.length > 0) {
      throw new Error(
        `--lease-resources names resource(s) outside required-state.yaml mutableLeases.resources: ${unknown.join(", ")} — ` +
          `valid resources: ${state.mutableLeases.resources.join(", ")}`,
      );
    }
  }
  // SHARED scope (journey-group `reads`): consumed, never mutated, by this
  // lane. A resource in both lists is held exclusively (the stronger mode).
  if (opts.leaseSharedResources) {
    const unknown = opts.leaseSharedResources.filter((r) => !state.mutableLeases.resources.includes(r));
    if (unknown.length > 0) {
      throw new Error(
        `--lease-shared-resources names resource(s) outside required-state.yaml mutableLeases.resources: ${unknown.join(", ")} — ` +
          `valid resources: ${state.mutableLeases.resources.join(", ")}`,
      );
    }
  }
  const sharedRequested = [...new Set(opts.leaseSharedResources ?? [])];
  // Absent --lease-resources means "the full contract set" (the seeding verbs
  // cycle it) — EXCEPT for a pure reader: a lane that names only shared
  // resources holds nothing exclusively. Defaulting it to everything would
  // turn every read-only shard into the serializing writer it is not.
  const leaseScope =
    opts.leaseResources && opts.leaseResources.length > 0
      ? [...opts.leaseResources]
      : sharedRequested.length > 0
        ? []
        : [...state.mutableLeases.resources];
  const sharedScope = sharedRequested.filter((r) => !leaseScope.includes(r)).sort();
  /** Resources this run has ACTUALLY acquired (mode-accurate), filled below. */
  const heldExclusive = new Set<string>();
  const heldShared = new Set<string>();
  const LOCALE_RESOURCE = "parent.language-preferences";
  const ROSTER_RESOURCE = "parent.roster";
  const COLLABORATION_RESOURCE = "invite.collaboration";

  // ── parent.primary interface language (canonical.accountLanguage) ─────────
  diagAlias("parent.primary");
  // The app re-applies the SERVER-stored uiLocale on every sign-in and the row
  // survives every clearState, so a language flow that died between committing
  // العربية and restoring English poisons every later English copy assert on
  // this account — across runs, forever (run 33321090261: 30 flows on all five
  // shards failed on «مرحبًا بعودتك» while the ids kept passing). Converge and
  // preflight heal it; verify-only verbs report the drift without writing.
  //
  // TRANSPORT-KEYED STORES (run 33355540887's onion layer): the product route
  // picks its repository from the REQUEST — a web cookie session carries an
  // accessToken and resolves the identity-svc store, while the app's native
  // Bearer transport (no cookie) resolves the WEB-LOCAL twin keyed by the
  // identity user id. The Maestro device reconciles through the Bearer path,
  // so its poison lives ONLY in the web-local store and a cookie-session read
  // honestly answers "no stored row" while the device keeps rendering Arabic.
  // Heal under BOTH transports; each store is its own fact in the detail.
  //
  // LEASE-GATED (mobile E2E P06): the locale is a leased resource. A lane may
  // write it only while it HOLDS parent.language-preferences — exclusively (a
  // writer, or the seeding verbs that cycle every resource) or shared (a
  // reader healing RESIDUE: no writer can be active while any reader holds
  // the lock, so a non-canonical value seen under a shared lease is a dead
  // writer's leftover, and every concurrent reader needs it English too). A
  // lane holding neither must NOT write: a legitimate writer may be mid-flow
  // in another lane — "healing" under it is exactly the cross-shard
  // interference nightly 35815707186 suffered in the other direction.
  const healAccountLanguage = async (
    mayWrite: boolean,
    whyNot: string,
  ): Promise<{ ok: boolean; facts: string[] }> => {
    const want = canonical.accountLanguage!.uiLocale;
    const facts: string[] = [];
    let ok = true;
    const healOne = async (label: string, s: Session): Promise<void> => {
      const before = await api.language!.read(s);
      const drifted = before.stored && before.uiLocale !== want;
      if (!drifted) {
        facts.push(`${label}: ${before.stored ? `uiLocale=${want} as required` : "no stored row"}`);
        return;
      }
      if (!mayWrite) {
        ok = false;
        facts.push(
          `${label}: domain=${LOCALE_RESOURCE} field=uiLocale expected=${want} found=${before.uiLocale} — ${whyNot}`,
        );
        return;
      }
      await api.language!.set(s, want);
      const after = await api.language!.read(s);
      if (after.uiLocale === want) {
        facts.push(`${label}: healed ${before.uiLocale} → ${want} (re-read confirms)`);
      } else {
        ok = false;
        facts.push(`${label}: HEAL FAILED — PATCH accepted but the re-read answers ${after.uiLocale || "(none)"}, want ${want}`);
      }
    };
    // Native first — it is the transport the device actually reconciles
    // under, and a mint failure here is a finding (the app signs in this
    // exact way), never a silent skip.
    try {
      const native = await api.family.tokenSession(parentEmail, parentPassword);
      await healOne("native(bearer→web-local store)", native);
    } catch (err) {
      ok = false;
      facts.push(`native: token session mint failed — ${err instanceof Error ? err.message : String(err)}`);
    }
    await healOne("web(cookie→identity store)", session!);
    return { ok, facts };
  };

  if (convergesMutable || verb === "cleanup" || renewHolds) {
    if (!deps.leaseStore) {
      if (verb === "preflight" || renewHolds) {
        leaseBlocked = renewHolds
          ? "lease-store: no lease store wired for this run — renew --lease-resources holds invite.collaboration for the " +
            "journey that follows and MUST hold it exclusively (wire the staging fixture-lease route, or pass --lease-dir for a local run)"
          : "lease-store: no lease store wired for this run — preflight reconverges an identity a device flow is about to " +
            "mutate and MUST hold it exclusively (wire the staging fixture-lease route, or pass --lease-dir for a local run)";
        postcondition("lease.exclusive", false, leaseBlocked);
      } else {
        postcondition(
          "lease.exclusive",
          true,
          `no lease store wired; verb=${verb} runs in the serialized seeding lane (workflow concurrency group ` +
            "`staging-fixtures-mutation`), which carries the isolation for this pass",
        );
        // The serialized seeding lane stands in for every lease it would have cycled.
        if (verb !== "cleanup") for (const r of leaseScope) heldExclusive.add(r);
      }
    } else if (session) {
      leaseManager = new FixtureLeaseManager({
        store: deps.leaseStore,
        owner: leaseOwnerId,
        tenantId: session.tenantId,
        ttlMinutes: state.mutableLeases.ttlMinutes,
        staleTakeover: state.mutableLeases.staleTakeover,
        // A LIVE clock in production (a bounded wait below must see real
        // expiry movement); the tests' injected clock stays deterministic.
        now: opts.now ?? (() => new Date()),
      });
      if (verb === "cleanup") {
        // RESTORE ON RELEASE (mobile E2E P06): a lane that still holds the
        // EXCLUSIVE locale lease is a writer giving the account back — it
        // returns it CANONICAL before letting the readers in, whatever its
        // flows left behind (a failed flow's onFlowComplete never ran after a
        // timeout kill). Checked against the store, not this process's memory:
        // cleanup runs in a fresh process, and only OUR live record counts.
        try {
          const { record } = await deps.leaseStore.read(COLLABORATION_RESOURCE);
          const clock = (opts.now ?? (() => new Date()))();
          cleanupHeldCollaboration = env.RESOLVED_MAESTRO_COLLAB_KIND
            ? !!record && record.owner === leaseOwnerId && record.tenantId === session.tenantId &&
              leaseScope.includes(COLLABORATION_RESOURCE) && !isExpired(record, clock)
            : mayActOnCollaboration(record, clock, null);
        } catch {
          cleanupHeldCollaboration = false; // unreadable: not proven ours, so nothing is revoked
        }
        let localeUnverified = false;
        if (leaseScope.includes(LOCALE_RESOURCE) && canonical.accountLanguage && api.language) {
          let record: Awaited<ReturnType<typeof deps.leaseStore.read>>["record"] = null;
          try {
            ({ record } = await deps.leaseStore.read(LOCALE_RESOURCE));
          } catch (err) {
            // The account could not be verified canonical, so the locale lease
            // is NOT handed back below: releasing it would let readers in on a
            // possibly non-canonical language. It stands until expiry (or the
            // next cleanup), and lease.released fails.
            localeUnverified = true;
            postcondition(
              "parent.uiLocale.restored-on-release",
              false,
              `could not read the ${LOCALE_RESOURCE} lease before release (store-error: ${err instanceof Error ? err.message : String(err)}) — the account locale was not verified canonical`,
            );
          }
          const ours = !!record && record.owner === leaseOwnerId && !isExpired(record, (opts.now ?? (() => new Date()))());
          if (ours) {
            try {
              const healed = await healAccountLanguage(true, "");
              postcondition(
                "parent.uiLocale.restored-on-release",
                healed.ok,
                `exclusive ${LOCALE_RESOURCE} lease held at release — account returned canonical before release: ${healed.facts.join(" · ")}`,
              );
            } catch (err) {
              postcondition(
                "parent.uiLocale.restored-on-release",
                false,
                `could not restore the account locale before release: ${err instanceof Error ? err.message : String(err)}`,
              );
            }
          }
        }
        const manager = leaseManager;
        const releaseOwnedResources = async () => {
          // IDEMPOTENT release: a lease we never held, or already released, is a
          // no-op success. Another lane's live lease is left strictly alone.
          let contended = 0;
          type ReleaseOutcomeLike = { released: boolean; reason: string; heldBy?: { owner: string }; detail?: string };
          const describe = (outcome: ReleaseOutcomeLike): string =>
            outcome.released
              ? "released by this lane"
              : outcome.reason === "not-held"
                ? "nothing to release (already released or never acquired) — idempotent"
                : outcome.reason === "contended"
                  ? "RELEASE FAILED: the record moved under every attempt — this lane's lease stands until it expires"
                  : outcome.reason === "store-error"
                    ? `RELEASE FAILED (store-error: ${outcome.detail ?? "unknown"}) — this lane's lease may stand until it expires`
                    : `left alone: held by ${outcome.heldBy?.owner ?? "another lane"}`;
          // Bounded (the store's own retry policy) and observable: a store
          // failure is a failed release on the record, never an escaped throw.
          const releaseSafely = async (op: () => Promise<ReleaseOutcomeLike>): Promise<ReleaseOutcomeLike> => {
            try {
              return await op();
            } catch (err) {
              return { released: false, reason: "store-error", detail: err instanceof Error ? err.message : String(err) };
            }
          };
          const unreleased = (o: ReleaseOutcomeLike) => o.reason === "contended" || o.reason === "store-error";
          for (const resource of leaseScope) {
            if (resource === LOCALE_RESOURCE && localeUnverified) {
              contended++;
              leaseEntries.push({
                resource,
                mode: "exclusive",
                status: "held",
                detail: "RELEASE WITHHELD: the lease record could not be read, so the account locale was not verified canonical — the lease stands until it expires",
              });
              continue;
            }
            const outcome = await releaseSafely(() => manager.release(resource));
            if (unreleased(outcome)) contended++;
            leaseEntries.push({
              resource,
              mode: "exclusive",
              // A lease this lane actually gave back is `released`, never
              // `refused` — the CLI and the manifest were reporting a clean
              // release with a ✗ and a status meaning "someone else owns it".
              status: outcome.released ? "released" : unreleased(outcome) ? "held" : "refused",
              detail: describe(outcome),
            });
          }
          // Reader slots: EVERY resource the lane named shared — including one
          // it also names exclusively. On acquisition the stronger mode wins
          // (sharedScope drops the overlap), but a release must give back
          // whatever this lane may still hold in EITHER mode. The gate shard's
          // cleanup names its segment domain in both lists (it read the domain
          // in its main phase and may have taken it at the gate); when the
          // runner died BEFORE the gate — emulator boot failure, install
          // failure, cancellation — only the reader slot exists, and releasing
          // just the exclusive record left that slot standing for the full
          // lease TTL, refusing every writer of the domain ("readers") on the
          // next gate shard and the next run (P06 review finding).
          const sharedRelease = [...new Set([...sharedScope, ...sharedRequested])].sort();
          for (const resource of sharedRelease) {
            const outcome = await releaseSafely(() => manager.releaseShared(resource));
            if (unreleased(outcome)) contended++;
            leaseEntries.push({
              resource,
              mode: "shared",
              status: outcome.released ? "released" : unreleased(outcome) ? "held" : "refused",
              detail: describe(outcome),
            });
          }
          postcondition(
            "lease.released",
            contended === 0,
            contended === 0
              ? `release is idempotent; ${leaseScope.length} exclusive + ${sharedRelease.length} shared resource(s) reconciled`
              : `${contended} lease(s) could not be released — they stand until they expire, and the next lane recovers them`,
          );
        };
        if (cleanupHeldCollaboration && env.RESOLVED_MAESTRO_COLLAB_KIND && sel("invite.collaboration_existing_account")) {
          finishDeviceLeaseRelease = releaseOwnedResources;
        } else {
          await releaseOwnedResources();
        }
      } else {
        // Bounded wait for a HELD lease: another live run (a concurrent PR,
        // the nightly) may legitimately hold a resource for its device
        // window. Each pass acquires the whole set without retaining a
        // partial pass, so a later resource never leaves earlier identities
        // held while this lane waits.
        //
        // An EXCLUSIVE acquisition also waits while other lanes still READ
        // the resource (`readers`): its intent record already bars new
        // readers, so the wait is bounded by the readers in flight.
        const leaseClock = opts.now ?? (() => new Date());
        const waitDeadline = leaseClock().getTime() + Math.max(0, opts.leaseWaitSeconds ?? 0) * 1000;
        const wait = deps.sleep ?? ((milliseconds: number, signal?: AbortSignal) =>
          new Promise<void>((resolve) => {
            const t = setTimeout(done, milliseconds);
            function done() {
              clearTimeout(t);
              signal?.removeEventListener("abort", done);
              resolve();
            }
            signal?.addEventListener("abort", done, { once: true });
          }));
        let totalLeaseWaitMs = 0;
        // ONE global acquisition order across both modes (sorted by
        // resource name): two lanes can never each hold what the other waits
        // for through an ordering inversion.
        const plan = [
          ...leaseScope.map((resource) => ({ resource, mode: "exclusive" as const })),
          ...sharedScope.map((resource) => ({ resource, mode: "shared" as const })),
        ].sort((a, b) => a.resource.localeCompare(b.resource));
        let passEntries: FixtureMutableLease[] = [];
        while (leaseBlocked === null) {
          passEntries = [];
          let retry = false;
          let waitingOn: { resource: string; mode: "exclusive" | "shared"; detail: string } | null = null;
          let passFailure: { resource: string; mode: "exclusive" | "shared"; detail: string } | null = null;
          for (const { resource, mode } of plan) {
            if (deps.signal?.aborted) {
              passFailure = { resource, mode, detail: "not acquired: the run was cancelled (SIGINT/SIGTERM)" };
              leaseBlocked = "lease-cancelled: the run was cancelled before every lease was acquired";
              break;
            }
            let outcome: Awaited<ReturnType<FixtureLeaseManager["acquire"]>>;
            try {
              outcome = mode === "exclusive"
                ? await leaseManager.acquire(resource)
                : await leaseManager.acquireShared(resource);
            } catch (err) {
              const detail = `store-error: ${err instanceof Error ? err.message : String(err)}`;
              passFailure = { resource, mode, detail };
              leaseBlocked = `lease-store-error: ${resource} (${mode}) — ${detail}`;
              log(`[lease] ${resource} (${mode}) → STORE ERROR: ${detail}`);
              break;
            }
            if (outcome.acquired) {
              (mode === "exclusive" ? heldExclusive : heldShared).add(resource);
              passEntries.push({
                resource,
                mode,
                status: "held",
                acquisition: outcome.reason,
                leaseId: outcome.lease.leaseId,
                expiresAt: outcome.lease.expiresAt,
                detail: `held ${mode === "shared" ? "SHARED (reader)" : "exclusively"} by lane ${lane} until ${outcome.lease.expiresAt} (${outcome.reason})`,
              });
              log(`[lease] ${resource} → held ${mode} (${outcome.reason}) by ${leaseOwnerId}`);
              continue;
            }
            if (
              (outcome.reason === "held" || outcome.reason === "readers") &&
              leaseClock().getTime() < waitDeadline &&
              !deps.signal?.aborted
            ) {
              log(
                `[lease] ${resource} (${mode}) ${outcome.reason === "readers" ? "still read by" : "held by"} ${outcome.heldBy.owner} — waiting (until ${new Date(waitDeadline).toISOString()})`,
              );
              waitingOn = { resource, mode, detail: outcome.detail };
              retry = true;
              break;
            }
            passFailure = { resource, mode, detail: outcome.detail };
            leaseBlocked = deps.signal?.aborted
              ? `lease-cancelled: the run was cancelled before every lease was acquired`
              : `lease-held: ${outcome.detail}`;
            log(`[lease] ${resource} (${mode}) → REFUSED: ${outcome.detail}`);
            break;
          }
          if (!retry) {
            if (leaseBlocked === null) {
              leaseEntries.push(...passEntries);
            } else if (passFailure) {
              leaseEntries.push(...passEntries);
              leaseEntries.push({ resource: passFailure.resource, mode: passFailure.mode, status: "refused", detail: passFailure.detail });
            }
            break;
          }
          heldExclusive.clear();
          heldShared.clear();
          await leaseManager.releaseAll();
          passEntries = [];
          heldExclusive.clear();
          heldShared.clear();
          if (deps.signal?.aborted) {
            leaseBlocked = "lease-cancelled: the run was cancelled before every lease was acquired";
            break;
          }
          const waitStartedAt = leaseClock().getTime();
          await wait(15_000, deps.signal);
          totalLeaseWaitMs += Math.max(0, leaseClock().getTime() - waitStartedAt);
          if (deps.signal?.aborted) {
            leaseBlocked = "lease-cancelled: the run was cancelled before every lease was acquired";
            if (waitingOn) {
              leaseEntries.push({
                resource: waitingOn.resource,
                mode: waitingOn.mode,
                status: "refused",
                detail: `${waitingOn.detail} — cancelled while waiting (SIGINT/SIGTERM)`,
              });
            }
            break;
          }
        }
        if (leaseBlocked !== null) {
          // Partial acquisition is worse than none: this run will not mutate,
          // so anything it did take must go back immediately rather than
          // blocking the lane that legitimately owns the rest. Release before
          // any follow-up network read so cancellation cannot strand a partial
          // pass while the session is being refreshed.
          heldExclusive.clear();
          heldShared.clear();
          for (const { resource, outcome, mode } of await leaseManager.releaseAll()) {
            const entry = leaseEntries.find((l) => l.resource === resource && l.mode === mode && l.status === "held");
            if (entry) {
              entry.status = outcome.released ? "released" : "refused";
              entry.detail = outcome.released
                ? "released immediately: another resource in this set is held elsewhere, so this run mutates nothing"
                : `could not release after a partial acquisition (${outcome.reason})`;
            }
          }
        }
        if (totalLeaseWaitMs > 120_000 && parentEmail && parentPassword) {
          try {
            session = await api.family.login(parentEmail, parentPassword);
            log(`[parent.primary] session refreshed after ${Math.round(totalLeaseWaitMs / 1000)}s lease wait`);
          } catch (err) {
            log(`[parent.primary] session refresh after lease wait failed: ${err instanceof Error ? err.message : String(err)}`);
          }
        }
        const exclusiveCount = leaseEntries.filter((l) => l.mode === "exclusive" && l.status === "held").length;
        const sharedCount = leaseEntries.filter((l) => l.mode === "shared" && l.status === "held").length;
        postcondition(
          "lease.exclusive",
          leaseBlocked === null,
          leaseBlocked ??
            `exclusive lease held on ${exclusiveCount} mutable resource(s)` +
              (sharedCount > 0 ? ` and SHARED (reader) lease on ${sharedCount} consumed resource(s)` : "") +
              ` by lane ${lane}`,
        );
      }
    } else {
      // No session ⇒ no tenant ⇒ nothing safe to lease. The parent.primary
      // failure below is the real cause; do not stack a second confusing one.
      postcondition("lease.exclusive", false, "blocked: parent.primary session unavailable — a lease cannot be tenant-scoped without it");
      leaseBlocked = "lease-blocked: parent.primary session unavailable";
    }
  }
  /**
   * A refused lease makes every MUTATION unsafe: another live lane owns the
   * identity. The run continues read-only so the manifest still explains the
   * state honestly, but nothing is written.
   */
  const mayMutateLeased = leaseBlocked === null;
  /**
   * A lane may WRITE a leased resource only while it holds it exclusively
   * (mobile E2E P06). The seeding verbs hold every resource; a lane
   * preflight holds exactly its shard's mutation domains — re-arming anything
   * else (another shard's subject selection mid-toggle, the tenant plan under
   * a billing flow) would be the very cross-lane interference leases exist to
   * prevent.
   */
  const holdsResource = (resource: string): boolean => mayMutateLeased && heldExclusive.has(resource);
  /**
   * O33: may this run make a write for `alias` that touches `resource`? The
   * resource must be one ALIAS_WRITE_LEASES lists for the alias (a write site
   * naming anything else is a programming error, thrown so the guard test
   * finds it). Lease-governed verbs need it held exclusively; `renew` and
   * `verify` take no lease, and their own verb rules decide.
   */
  const leaseGoverned = convergesMutable;
  const mayWrite = (alias: FixtureAlias, resource: string = ALIAS_WRITE_LEASES[alias]?.[0] ?? ""): boolean => {
    if (!(ALIAS_WRITE_LEASES[alias] ?? []).includes(resource)) {
      throw new Error(`internal: ${alias} writes ${resource || "(no resource)"}, which ALIAS_WRITE_LEASES does not list for it`);
    }
    return mayMutateLeased && (!leaseGoverned || heldExclusive.has(resource));
  };

  if (session && canonical.accountLanguage && sel("parent.primary") && verb !== "cleanup") {
    const want = canonical.accountLanguage.uiLocale;
    if (!api.language) {
      postcondition(
        "parent.uiLocale",
        false,
        `capability-absent: contract requires uiLocale=${want} but this entrypoint wired no ControllerApi.language — the stored locale can be neither read nor healed`,
      );
    } else {
      // D19 M2: Shared readers check canonical state and REFUSE by name
      // (domain, field, expected, found) instead of silently mutating a shared
      // domain. Only an exclusive holder heals `parent.language-preferences`.
      const holdsExclusiveLocale = mayMutateLeased && heldExclusive.has(LOCALE_RESOURCE);
      const holdsSharedOnlyLocale = mayMutateLeased && !holdsExclusiveLocale && heldShared.has(LOCALE_RESOURCE);
      const mayWrite = convergesMutable && holdsExclusiveLocale;
      const whyNot = !convergesMutable
        ? `verb=${verb} never writes; run converge (or a lane preflight) to heal`
        : !mayMutateLeased
          ? "this run's leases were refused, so it writes nothing"
          : holdsSharedOnlyLocale
            ? `shared reader preflight refuses non-canonical domain=${LOCALE_RESOURCE} rather than mutating under a reader lease`
            : `this lane holds no lease on ${LOCALE_RESOURCE} (a writer in another lane may own it right now), so it must not write it`;
      try {
        const healed = await healAccountLanguage(mayWrite, whyNot);
        // A lane that neither leases nor consumes the locale records the
        // drift as a fact but is not failed by it — its flows never read it.
        const consumes = !convergesMutable || leaseScope.includes(LOCALE_RESOURCE) || sharedScope.includes(LOCALE_RESOURCE);
        postcondition("parent.uiLocale", healed.ok || !consumes, healed.facts.join(" · "));
        if (!healed.ok && holdsSharedOnlyLocale && leaseManager) {
          // Refused shared reader must release its leases immediately so a
          // writer can restore the domain without waiting for TTL expiry.
          heldShared.clear();
          heldExclusive.clear();
          await leaseManager.releaseAll();
        }
      } catch (err) {
        postcondition(
          "parent.uiLocale",
          false,
          `language-preferences read/heal failed: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
  }

  let setupIncompleteId = "";
  if (session) {
    // learners alpha + beta (+ the deliberately pre-Setup third learner):
    // reuse canonical, create only when absent (provision/converge). READINESS
    // is converged through the triple-gated staging fixture route and then
    // RE-READ through the ordinary roster API — the controller never trusts a
    // hardcoded boolean and never overrides a status field (final delta gap A).
    try {
      let roster = await api.family.listLearners(session);
      const canonicalIds = await api.family.canonicalLearnerIds(session);

      // ── EXACT E2E-NAMESPACE CONVERGENCE ─────────────────────────────────
      // The old check asked "are the required learners PRESENT?" — a SUBSET
      // test that happily passed with stale E2E learners still on the roster,
      // so a device flow could greet, tap, or hand off to a learner no
      // contract described. The question is now an EQUALITY: the E2E-managed
      // namespace must contain the canonical roster and NOTHING else, each
      // alias exactly once.
      //
      // The blast radius is the namespace and only the namespace: anything
      // whose display name is not E2E-managed is counted as preserved and
      // never touched, so a real family sharing the fixture parent is safe by
      // construction (canonical.allowedToVary spells this out).
      const displayOf = (l: LearnerRecord): string => rosterDisplayName(l) || l.firstName || "";
      // TRANSIENT learners (canonical.namespace.transientLearners): inside the
      // namespace, so removable, but a journey's per-run by-product rather
      // than contract — never counted against the exact canonical roster.
      const transientRe = canonical.transientLearners?.pattern ?? null;
      const isTransient = (l: LearnerRecord): boolean =>
        !!transientRe && isE2EManagedName(displayOf(l), marker) && transientRe.test(displayOf(l));
      const isBaselineHandoff = (l: LearnerRecord): boolean =>
        isTransient(l) && displayOf(l).toLowerCase().includes("baseline-handoff");
      const isLegacyDebris = (l: LearnerRecord): boolean =>
        isLegacyDebrisName(displayOf(l), marker, canonical.legacyDebris);
      const isLegacyDebrisDisplay = (name: string): boolean =>
        isLegacyDebrisName(name, marker, canonical.legacyDebris);
      const transientIn = (list: LearnerRecord[]): LearnerRecord[] =>
        list.filter((l) => isTransient(l) && !isBaselineHandoff(l));
      const e2eManagedIn = (list: LearnerRecord[]): LearnerRecord[] =>
        list.filter((l) => isE2EManagedName(displayOf(l), marker) && !isTransient(l));
      const requiredByName = new Map(
        canonical.roster.learners.map((spec) => [spec.name.toLowerCase(), spec] as const),
      );
      /**
       * The hashed roster projection: contractual facts only (name, grade band,
       * onboarding), never ids. `gradeBand` falls back to the contract exactly
       * as the per-alias expectedState below does — some roster wires omit it,
       * and grade drift is asserted per-alias rather than through the hash.
       * The wire's DISPLAY dialect ("3-5", "K-2") is normalized to the
       * contract's token vocabulary (g35, k2) before hashing — same dialect
       * rule as roles: a genuinely different band still diverges through it.
       */
      const projectRoster = (list: LearnerRecord[]) =>
        e2eManagedIn(list)
          .map((l) => {
            const spec = requiredByName.get(displayOf(l).toLowerCase());
            return spec
              ? {
                  name: spec.name,
                  gradeBand: normalizeGradeBandDialect(l.gradeBand) ?? spec.gradeBand,
                  onboarding: l.setupComplete === true ? "complete" : "setup_needed",
                }
              : null;
          })
          .filter((r): r is { name: string; gradeBand: string; onboarding: string } => r !== null);
      const extraNamesIn = (list: LearnerRecord[]): string[] =>
        e2eManagedIn(list)
          .filter((l) => !requiredByName.has(displayOf(l).toLowerCase()))
          .map((l) => displayOf(l));

      // BEFORE snapshot — the roster exactly as this run found it.
      observe("roster", projectRoster(roster));
      observe("rosterCount", e2eManagedIn(roster).length);
      observe("extraE2EManaged", extraNamesIn(roster));
      rosterReport.nonE2ePreserved =
        roster.length -
        e2eManagedIn(roster).length -
        roster.filter(isBaselineHandoff).length -
        roster.filter(isLegacyDebris).length;
      // What was found BEFORE any repair. The counts below are derived by
      // comparing this against the final roster re-read — never by trusting a
      // removal call's own "removed: true". The route answers that for an
      // ALREADY-ABSENT learner, which is the right answer for a canonical row
      // and the wrong one for a web-local ghost the web roster still lists:
      // trusting it counted such a ghost as both removed AND still present.
      const extrasBeforeRepair = extraNamesIn(roster);
      const duplicatesBeforeRepair = canonical.roster.learners.reduce((n, spec) => {
        const count = e2eManagedIn(roster).filter((l) => displayOf(l).toLowerCase() === spec.name.toLowerCase()).length;
        return n + Math.max(0, count - 1);
      }, 0);

      /**
       * Remove one E2E-managed learner. Guarded twice over: core refuses to
       * call the capability for anything outside the namespace (so a bug in the
       * caller cannot reach real data), and the route re-checks the marker
       * server-side. `removed:false` is reported, never swallowed.
       */
      const removals: Array<{ name: string; reason: string; removed: boolean; detail: string }> = [];
      const removeE2EManaged = async (learner: LearnerRecord, reason: string): Promise<boolean> => {
        const name = displayOf(learner);
        if (!isE2EManagedName(name, marker) && !isLegacyDebrisDisplay(name)) {
          // Unreachable by construction — kept as the last line of defence.
          removals.push({ name, reason, removed: false, detail: `REFUSED: "${name}" is outside the E2E namespace` });
          return false;
        }
        if (!api.roster?.removeLearner) {
          removals.push({
            name,
            reason,
            removed: false,
            detail: "no roster-repair capability wired (family-svc POST /api/__test__/e2e-learner-remove)",
          });
          return false;
        }
        try {
          const res = await api.roster.removeLearner(session!, {
            learnerId: learner.id,
            expectedName: name,
            nameMarker: marker,
          });
          removals.push({ name, reason, removed: res.removed, detail: res.detail });
          if (res.removed) log(`[roster] removed ${reason} E2E-managed learner "${name}"`);
          return res.removed;
        } catch (err) {
          removals.push({ name, reason, removed: false, detail: err instanceof Error ? err.message : String(err) });
          return false;
        }
      };

      // Removing a learner IS a roster mutation, so it needs the roster lease
      // (mobile E2E P06): a lane that does not hold parent.roster could
      // otherwise delete the learner another lane's onboarding flow just
      // created, mid-flow. The seeding verbs hold every resource.
      const repairNamespace = convergesNamespace && sel("learner.alpha") && mayWrite("parent.primary", ROSTER_RESOURCE);
      if (repairNamespace) {
        // 1. DUPLICATES of a canonical alias: keep the deterministic survivor
        //    (smallest id — every lane picks the same one, so two lanes never
        //    repair in opposite directions), remove the surplus.
        for (const spec of canonical.roster.learners) {
          const matches = e2eManagedIn(roster).filter((l) => displayOf(l).toLowerCase() === spec.name.toLowerCase());
          if (matches.length <= 1) continue;
          // The survivor must be one family-svc actually knows about. The roster
          // read is the WEB app's, which can list web-local ghost rows the
          // canonical store has never seen (the same split `findCanonical`
          // screens for). Picking purely by smallest id could therefore keep a
          // ghost and delete the REAL learner — with its plan assignment, quiz
          // submissions and teacher link — after which the alias stops
          // resolving entirely. Prefer canonical rows; fall back to the whole
          // set only when none of the duplicates is canonical.
          const canonicalMatches = matches.filter((l) => canonicalIds.has(l.id));
          const survivor = pickCanonicalSurvivor(canonicalMatches.length > 0 ? canonicalMatches : matches);
          for (const dup of matches.filter((l) => l.id !== survivor.id)) {
            await removeE2EManaged(dup, "duplicate");
          }
        }
        // 2. EXTRA E2E-managed learners the contract does not describe.
        for (const extra of e2eManagedIn(roster).filter((l) => !requiredByName.has(displayOf(l).toLowerCase()))) {
          await removeE2EManaged(extra, "unexpected");
        }
        // 3. TRANSIENT learners from earlier runs' add-a-learner journeys:
        //    reaped by the roster-lease holder, so the roster stays BOUNDED.
        for (const transient of transientIn(roster)) {
          await removeE2EManaged(transient, "transient");
        }
        // Legacy debris predates the namespace marker. It is declared
        // narrowly in required-state.yaml and reaped only by the roster lease
        // holder, using the same guarded removal path as transient learners.
        for (const legacy of roster.filter(isLegacyDebris)) {
          await removeE2EManaged(legacy, "legacy");
        }
        if (removals.length > 0) roster = await api.family.listLearners(session);
      }
      // rosterReport.extraFound / .actualCount / .exact are computed ONCE, from
      // the final roster re-read below, so a partial repair can never be
      // reported as a finished one.

      // The roster splits stored names (firstName "E2E", lastName "Alpha"), so
      // a bare firstName comparison against "E2E Alpha" NEVER matched — every
      // converge minted a fresh pair (21 orphans on the fixture parent) and
      // renew, which cannot create, could never resolve alpha for the
      // collaboration lease (run #181: "blocked: learner.alpha unresolved").
      // With the namespace now exact, this resolves the SURVIVOR deterministically.
      const findCanonical = (list: LearnerRecord[], name: string): LearnerRecord | undefined => {
        const matches = list.filter(
          (l) => (l.firstName === name || rosterDisplayName(l) === name) && canonicalIds.has(l.id),
        );
        return matches.length > 0 ? pickCanonicalSurvivor(matches) : undefined;
      };

      for (const which of ["alpha", "beta", "setup", "collaboration"] as const) {
        const alias: FixtureAlias =
          which === "setup" ? "learner.setup_incomplete" : `learner.${which}`;
        const name = ALIAS_NAMES[which];
        const band = GRADE_BANDS[which];
        // Ready-state learners must be genuinely past Setup; the setup alias
        // must stay genuinely pre-Setup — never the same learner as both.
        const wantReady = which !== "setup";
        // roster.exact is NAMESPACE-WIDE — it demands every contract learner
        // regardless of --only — so the repair permission must be namespace-wide
        // too: a lane that owns the roster (repairNamespace) may create/repair a
        // contract learner its --only never named, or the invariant would be
        // unsatisfiable by construction for scoped runs against drifted staging
        // (run 33234254612: setup_incomplete missing, excluded, converge failed).
        const rosterScoped = sel(alias) || repairNamespace;
        let learner = findCanonical(roster, name);
        let action: FixtureEntry["action"] = "reused";
        diagAlias(alias);
        if (!learner && mutating && rosterScoped && mayWrite(alias, ROSTER_RESOURCE)) {
          learner = await api.family.createLearner(session, { firstName: name, gradeBand: band });
          const after = await api.family.canonicalLearnerIds(session);
          if (!after.has(learner.id)) {
            put(alias, "created", failedV(`learner ${learner.id} created but NOT visible to family-svc (web-local fallback) — fix IDENTITY_SVC_URL on the web deployment`));
            continue;
          }
          canonicalIds.add(learner.id);
          action = "created";
          log(`[${alias}] created canonical learner ${learner.id} (${band})`);
        }
        if (!learner) {
          put(
            alias,
            "reused",
            failedV(
              mutating && rosterScoped && !mayWrite(alias, ROSTER_RESOURCE)
                ? `no canonical learner named "${name}" exists and this run does not hold the ${ROSTER_RESOURCE} lease, so it creates none`
                : `no canonical learner named "${name}" exists and verb=${verb} does not create (run provision)`,
            ),
          );
          continue;
        }
        if (which === "alpha") alphaId = learner.id;
        else if (which === "beta") betaId = learner.id;
        else if (which === "collaboration") collaborationId = learner.id;
        else setupIncompleteId = learner.id;

        // Current readiness ALWAYS comes from a roster RE-READ after any
        // mutation — the live createLearner honestly reports a fresh learner
        // as setup-incomplete, and the adapter derives setupComplete from the
        // roster's status field, never from a fixture assertion.
        let observed = action === "created" ? undefined : findCanonical(roster, name);
        if (!observed) {
          roster = await api.family.listLearners(session);
          observed = roster.find((l) => l.id === learner.id);
        }
        let setup = observed?.setupComplete === true;

        // Readiness drift is a REPAIR of evidence rows that already exist, not a
        // creation — so `preflight` heals it too (that is exactly what a
        // lane-local reconvergence is for). It still never creates a learner.
        if (setup !== wantReady && convergesNamespace && rosterScoped && mayWrite(alias, ROSTER_RESOURCE)) {
          // Converge the evidence rows through the trusted fixture route,
          // then re-read the ordinary roster and judge from THAT alone.
          if (!api.fixtures?.learnerReadiness) {
            put(
              alias,
              action,
              failedV(
                api.fixtures
                  ? "learner readiness fixture op not wired (expected web POST /api/__test__/learner-readiness) — update the live CLI"
                  : fixturesAbsentDetail,
              ),
              { learnerId: learner.id },
            );
            continue;
          }
          try {
            const direction = wantReady ? ("ready" as const) : ("setup_needed" as const);
            const converged = await api.fixtures.learnerReadiness({ learnerId: learner.id, direction });
            roster = await api.family.listLearners(session);
            const reread = roster.find((l) => l.id === learner.id);
            setup = reread?.setupComplete === true;
            if (action === "reused") action = "repaired";
            log(`[${alias}] readiness converged (${direction}) — route derived status=${converged.status}; roster re-read setupComplete=${setup}`);
          } catch (err) {
            put(alias, action, failedV(darkOr(err, "learner-readiness convergence errored")), { learnerId: learner.id });
            continue;
          }
        }

        const expected: Record<string, string | number | boolean> = {
          gradeBand: normalizeGradeBandDialect(learner.gradeBand) ?? band,
          setupComplete: setup,
          dobSemantics: "explicit-unknown-age", // POST /api/parent/learners carries no DOB; contract allows explicit unknown-age
        };
        if (setup === wantReady) {
          put(
            alias,
            action,
            verified(
              wantReady
                ? `canonical learner under parent.primary; grade band ${expected.gradeBand}; setup complete (roster re-read)`
                : `canonical learner under parent.primary; DELIBERATELY pre-Setup (roster re-read reports setup_needed)`,
            ),
            { learnerId: learner.id, learnerName: tileFirstName(name) },
            expected,
          );
        } else if (wantReady) {
          put(
            alias,
            action,
            failedV(
              convergesNamespace && rosterScoped
                ? "learner readiness fixture ran but the ordinary roster still reports setup_needed — the evidence rows (learner_assessments/learner_baselines) did not converge; inspect the web deployment"
                : `setup incomplete (submitted parent assessment + baseline evidence missing) and verb=${verb} does not converge readiness (run provision, preflight, or converge)`,
            ),
            { learnerId: learner.id },
            expected,
          );
        } else {
          put(
            alias,
            action,
            failedV(
              convergesNamespace && rosterScoped
                ? "setup-incomplete learner still reads setup complete after evidence removal — an active IEP or foreign evidence row keeps it active; inspect the web store"
                : `learner drifted to setup-complete and verb=${verb} does not repair (run provision or converge)`,
            ),
            { learnerId: learner.id },
            expected,
          );
        }
      }
      if (alphaId && betaId && alphaId === betaId) {
        put("learner.beta", "reused", failedV("learner.beta resolved to the SAME id as learner.alpha — distinctness violated"));
      }
      if (setupIncompleteId && (setupIncompleteId === alphaId || setupIncompleteId === betaId)) {
        put(
          "learner.setup_incomplete",
          "reused",
          failedV("learner.setup_incomplete resolved to the SAME learner as a ready-state alias — a learner must never be both setup-incomplete and ready (final delta gap A)"),
        );
      }
      if (collaborationId && [alphaId, betaId, setupIncompleteId].includes(collaborationId)) {
        put("learner.collaboration", "reused", failedV("learner.collaboration must be distinct from every other canonical learner"));
        collaborationId = "";
      }

      // parent.primary verification (after learners so the roster check is
      // meaningful — re-read when this run created one). The native sign-in
      // is a VERIFICATION of parent.primary only: a run that did not select
      // it (`--only invite.*`, the web lane's per-test lease) proves nothing
      // about it — the exclusion pass below reports it not-selected — while
      // every password sign-in spends identity-svc's per-account login
      // cooldown (10 per 10 minutes; Deploy — Staging #1065–#1071 locked
      // the fixture parent out on verification sign-ins alone).
      const parentSignInVerified = sel("parent.primary");
      const tok = parentSignInVerified
        ? await api.family.tokenSignIn(parentEmail, parentPassword)
        : { ok: true as const, role: undefined as string | undefined, detail: "not exercised: parent.primary not selected (--only)" };
      const me = await api.family.usersMe(session);
      // Re-read whenever this run changed the roster AT ALL. Checking only
      // alpha and beta missed the setup learner's create-then-`continue` path
      // (created, but not yet visible to family-svc), which left the AFTER
      // snapshot describing a roster this run had already changed.
      const createdThisRun = canonical.roster.learners.some(
        (spec) => entries.get(spec.alias)?.action === "created",
      );
      const finalRoster =
        createdThisRun || removals.length > 0 ? await api.family.listLearners(session) : roster;

      // ── EXACT roster postconditions (the replacement for the subset test) ──
      const finalE2E = e2eManagedIn(finalRoster);
      const finalExtras = extraNamesIn(finalRoster);
      const finalTransients = transientIn(finalRoster);
      evaluatedReports.roster = true;
      rosterReport.actualCount = finalE2E.length;
      rosterReport.nonE2ePreserved =
        finalRoster.length -
        finalE2E.length -
        finalTransients.length -
        finalRoster.filter(isBaselineHandoff).length -
        finalRoster.filter(isLegacyDebris).length;
      rosterReport.aliasesResolved = canonical.roster.learners
        .filter((spec) => finalE2E.some((l) => displayOf(l).toLowerCase() === spec.name.toLowerCase()))
        .map((spec) => spec.alias);
      // Everything unexpected this run SAW, and how many of them actually went
      // away — measured, not reported by the removal calls themselves.
      rosterReport.extraFound = extrasBeforeRepair;
      rosterReport.extraRemoved = Math.max(0, extrasBeforeRepair.length - finalExtras.length);
      const duplicatesRemaining = canonical.roster.learners.reduce((n, spec) => {
        const count = finalE2E.filter((l) => displayOf(l).toLowerCase() === spec.name.toLowerCase()).length;
        return n + Math.max(0, count - 1);
      }, 0);
      rosterReport.duplicatesRepaired = Math.max(0, duplicatesBeforeRepair - duplicatesRemaining);
      // `exact` mirrors assertValidManifest's own rule: the count matches AND
      // every extra that was found was actually removed.
      rosterReport.exact =
        rosterReport.actualCount === rosterReport.expectedCount &&
        rosterReport.extraFound.length === rosterReport.extraRemoved;

      observe("roster", projectRoster(finalRoster));
      observe("rosterCount", finalE2E.length);
      observe("extraE2EManaged", finalExtras);

      const unresolvedAliases = canonical.roster.learners
        .map((spec) => spec.alias)
        .filter((a) => !rosterReport.aliasesResolved.includes(a));
      const duplicateNames = canonical.roster.learners
        .map((spec) => ({
          spec,
          count: finalE2E.filter((l) => displayOf(l).toLowerCase() === spec.name.toLowerCase()).length,
        }))
        .filter((x) => x.count > 1);

      postcondition(
        "roster.exact",
        rosterReport.actualCount === rosterReport.expectedCount,
        rosterReport.actualCount === rosterReport.expectedCount
          ? `exactly ${rosterReport.expectedCount} E2E-managed learner(s) under parent.primary`
          : `E2E-managed roster is ${rosterReport.actualCount}, contract requires exactly ${rosterReport.expectedCount}` +
            (unresolvedAliases.length > 0 ? ` (missing: ${unresolvedAliases.join(", ")})` : "") +
            (finalExtras.length > 0 ? ` (unexpected: ${finalExtras.join(", ")})` : ""),
      );
      postcondition(
        "roster.no-extra-e2e-managed",
        finalExtras.length === 0,
        finalExtras.length === 0
          ? rosterReport.extraRemoved > 0
            ? `${rosterReport.extraRemoved} stale E2E-managed learner(s) removed; none remain`
            : "no unexpected E2E-managed learners"
          : `unexpected E2E-managed learner(s) remain: ${finalExtras.join(", ")} — ` +
            (convergesNamespace
              ? api.roster?.removeLearner
                ? "the roster-repair route did not remove them"
                : "no roster-repair capability is wired, so they cannot be converged away (they are NOT tolerated)"
              : `verb=${verb} does not repair the namespace (run converge or preflight)`),
      );
      postcondition(
        "roster.no-duplicates",
        duplicateNames.length === 0,
        duplicateNames.length === 0
          ? rosterReport.duplicatesRepaired > 0
            ? `${rosterReport.duplicatesRepaired} duplicate canonical learner(s) repaired; each alias resolves exactly once`
            : "each canonical alias resolves exactly once"
          : `duplicate canonical learner(s): ${duplicateNames.map((d) => `${d.spec.alias}×${d.count}`).join(", ")}`,
      );
      // The safety boundary, asserted rather than assumed: nothing outside the
      // namespace was ever handed to the removal capability.
      const outsideNamespaceTouched = removals.filter(
        (r) => !isE2EManagedName(r.name, marker) && !isLegacyDebrisName(r.name, marker, canonical.legacyDebris),
      );
      postcondition(
        "roster.non-e2e-preserved",
        outsideNamespaceTouched.length === 0,
        outsideNamespaceTouched.length === 0
          ? `${rosterReport.nonE2ePreserved} record(s) outside the E2E namespace observed and left untouched`
          : `REFUSED removal(s) outside the E2E namespace: ${outsideNamespaceTouched.map((r) => r.name).join(", ")}`,
      );
      // BOUNDED growth of the per-run learners the add-a-learner journeys
      // create (mobile E2E P06). The roster-lease holder must leave none
      // behind; every other lane asserts the resident count stays within the
      // contract's bound — a reaper that stopped working fails here, loudly,
      // instead of accreting chips until switcher journeys scroll past them.
      if (canonical.transientLearners) {
        const bound = canonical.transientLearners.maxResident;
        const reaped = removals.filter((r) => r.reason === "transient" && r.removed).length;
        const legacyCount = finalRoster.filter(isLegacyDebris).length;
        const legacyReaped = removals.filter((r) => r.reason === "legacy" && r.removed).length;
        const ownerMustReap = repairNamespace;
        // Legacy debris is best-effort: a staging route older than the declared
        // class refuses it (reported below), and that must not fail the lane.
        const failedReaps = removals.filter((r) => r.reason === "transient" && !r.removed);
        const failedLegacyReaps = removals.filter((r) => r.reason === "legacy" && !r.removed);
        // A transient the server REFUSED to remove is debt the holder cannot
        // pay down: within the bound it warns (reported, never blocking) until
        // an authorized cleanup can remove it.
        const refused = finalTransients.filter((l) => failedReaps.some((r) => r.name === displayOf(l)));
        const ok: boolean | "warn" = ownerMustReap
          ? finalTransients.length === 0
            ? true
            : refused.length === finalTransients.length && finalTransients.length <= bound
              ? "warn"
              : false
          : finalTransients.length <= bound;
        const transientDetail = ownerMustReap
          ? ok === true
            ? `roster-lease holder reaped ${reaped} transient learner(s); none remain`
            : ok === "warn"
              ? `${finalTransients.length} transient learner(s) survived reaping because the server REFUSED removal ` +
                `(${failedReaps.map((r) => `${r.name}: ${r.detail ?? "no detail"}`).join("; ")}) — inside the bound ${bound}; ` +
                "needs a one-time authorized cleanup"
              : `transient learner(s) survived the roster-lease holder's reaping: ${finalTransients.map(displayOf).join(", ")}` +
                (failedReaps.length > 0
                  ? ` (removal refused: ${failedReaps.map((r) => `${r.name}: ${r.detail ?? "no detail"}`).join("; ")})`
                  : " (removal reported success; the roster re-read still lists them)")
          : ok
            ? `${finalTransients.length} transient learner(s) resident (bound ${bound}; reaped by the parent.roster lease holder)`
            : `${finalTransients.length} transient learner(s) resident, above the contract bound ${bound} — the reaper ` +
              `(the parent.roster lease holder's convergence) is not keeping the roster bounded: ${finalTransients.map(displayOf).join(", ")}`;
        const legacyDetail = ownerMustReap
          ? ` · reaped ${legacyReaped} legacy pre-namespace learner(s)` +
            (failedLegacyReaps.length > 0
              ? ` (removal refused: ${failedLegacyReaps.map((r) => `${r.name}: ${r.detail ?? "no detail"}`).join("; ")})`
              : legacyCount > 0
                ? ` (${legacyCount} remain)`
                : "")
          : ` · ${legacyCount} legacy pre-namespace learner(s) resident (reaped by the parent.roster lease holder)`;
        postcondition(
          "roster.transient-bounded",
          ok,
          transientDetail + legacyDetail,
        );
      }

      const rosterOk = rosterReport.exact && unresolvedAliases.length === 0 && duplicateNames.length === 0;
      // Only a sign-in that actually happened is an observed role.
      if (parentSignInVerified && tok.ok) observedRoles["parent.primary"] = contractRoleDialect(tok.role ?? "PARENT");
      if (tok.ok && me.ok && rosterOk && alphaId && betaId) {
        put(
          "parent.primary",
          parentAction,
          verified(
            `native token sign-in ok (${tok.detail}); users/me ok; E2E-managed roster is EXACT ` +
              `(${rosterReport.actualCount}/${rosterReport.expectedCount}: ${rosterReport.aliasesResolved.join(", ")}; ` +
              `${rosterReport.nonE2ePreserved} non-E2E record(s) preserved)`,
          ),
          { userId: session.userId, tenantId: session.tenantId },
          {
            role: "PARENT",
            mfaArmed: false,
            rosterCount: finalRoster.length,
            e2eRosterCount: rosterReport.actualCount,
            expectedRosterCount: rosterReport.expectedCount,
          },
        );
      } else {
        put(
          "parent.primary",
          parentAction,
          failedV(
            `${tok.ok ? "" : `native token sign-in failed: ${tok.detail}; `}` +
              `${me.ok ? "" : `users/me failed: ${me.detail}; `}` +
              `${rosterOk && alphaId && betaId ? "" : `E2E-managed roster is not exact: ${postconditions.filter((pc) => pc.status === "fail" && pc.name.startsWith("roster.")).map((pc) => pc.detail).join("; ") || "required learners unresolved"}`}`,
          ),
          { userId: session.userId, tenantId: session.tenantId },
          { e2eRosterCount: rosterReport.actualCount, expectedRosterCount: rosterReport.expectedCount },
        );
      }
    } catch (err) {
      const detail = `family roster convergence errored: ${err instanceof Error ? err.message : String(err)}`;
      if (!entries.has("parent.primary")) put("parent.primary", parentAction, failedV(detail));
      if (!entries.has("learner.alpha")) put("learner.alpha", "reused", failedV(detail));
      if (!entries.has("learner.beta")) put("learner.beta", "reused", failedV(detail));
      if (!entries.has("learner.setup_incomplete")) put("learner.setup_incomplete", "reused", failedV(detail));
    }
  } else {
    const dep = "blocked: parent.primary session unavailable";
    if (!entries.has("learner.alpha")) put("learner.alpha", "reused", failedV(dep));
    if (!entries.has("learner.beta")) put("learner.beta", "reused", failedV(dep));
    if (!entries.has("learner.setup_incomplete")) put("learner.setup_incomplete", "reused", failedV(dep));
  }

  // ── learner.pin — trusted transaction converge, config-read verify ─────────
  diagAlias("learner.pin");
  if (!api.pin) {
    put("learner.pin", "reused", failedV("unimplemented-api: PIN capability not wired (expected apps/web POST /api/parent/learners/:id/pin + POST /api/auth/learner-profiles config read)"));
  } else if (!session || !alphaId) {
    put("learner.pin", "reused", failedV("blocked: learner.alpha unresolved — cannot converge or read PIN config"));
  } else {
    try {
      let configured = await api.pin.configured(session, alphaId);
      let action: FixtureEntry["action"] = "reused";
      // Write on EVERY converge, not only when no PIN exists at all. `configured`
      // is a PRESENCE read (200 vs 409 PIN_REQUIRED) and cannot see WHICH pin is
      // stored, so a learner whose PIN had drifted from MAESTRO_LEARNER_PIN
      // converged to "verified" while every real sign-in 401'd — and convergence
      // could never heal it, because the one branch that writes the secret was
      // gated on the PIN being absent. mobile-e2e run #222 died on exactly that:
      // "learner PIN mints a session — HTTP 401 — server said: Invalid PIN",
      // with this fixture reported healthy. The guardian route upserts the
      // credential and resets the lockout counters, so the write is idempotent
      // and spends none of identity-svc's brute-force budget.
      if (mutating && pin && sel("learner.pin") && mayWrite("learner.pin")) {
        const existed = configured;
        await api.pin.set(session, alphaId, pin);
        configured = await api.pin.configured(session, alphaId);
        action = existed ? "repaired" : "created";
        log(
          `[learner.pin] ${existed ? "reset to the configured PIN" : "provisioned"} via guardian PIN route (no sign-in attempted)`,
        );
      }
      if (configured) {
        put(
          "learner.pin",
          action,
          verified(
            action === "reused"
              ? "PIN configured — confirmed by the learner-profiles config read (presence only: this run did not write, so the stored VALUE is unverified)"
              : "PIN set to the configured secret this run, presence confirmed by the learner-profiles config read (no sign-in attempt)",
          ),
          { learnerId: alphaId },
          { pinConfigured: true },
        );
      } else {
        put(
          "learner.pin",
          "reused",
          failedV(pin ? "PIN not configured after convergence — guardian PIN route did not persist" : "PIN not configured and PIN secret not provided (MAESTRO_LEARNER_PIN, or legacy MAESTRO_LEARNER_PIN_D1..D4)"),
          { learnerId: alphaId },
          { pinConfigured: false },
        );
      }
    } catch (err) {
      put("learner.pin", "reused", failedV(`PIN convergence errored: ${err instanceof Error ? err.message : String(err)}`));
    }
  }

  // ── learner.foreign — derived foreign-tenant family ────────────────────────
  diagAlias("learner.foreign");
  if (!foreignEmail || !foreignPassword) {
    put("learner.foreign", "reused", failedV("foreign credentials unavailable (derive from parent secret or set E2E_STAGING_FOREIGN_EMAIL/PASSWORD)"));
  } else if (!sel("learner.foreign")) {
    /* excluded by --only — filled in by the exclusion pass below; its sign-in would only spend the login cooldown */
  } else {
    try {
      let action: FixtureEntry["action"] = "reused";
      const mayWriteForeign = mutating && mayWrite("learner.foreign");
      // O33: sign in first; register only an account that cannot sign in
      // (account entry v2 answers every register 410 use_family_signup).
      let fs = await api.family.login(foreignEmail, foreignPassword).catch((err: unknown) => {
        if (!mayWriteForeign) throw err;
        return null;
      });
      if (!fs) {
        const reg = await api.family.register(foreignEmail, foreignPassword, "E2E Foreign", "PARENT");
        if (reg === "created") action = "created";
        fs = await api.family.login(foreignEmail, foreignPassword);
      }
      const froster = await api.family.listLearners(fs);
      const fcanon = await api.family.canonicalLearnerIds(fs);
      // Counted in its OWN tenant and never merged into the primary roster —
      // the foreign family is a separate exact contract (canonical.foreignRoster).
      observe(
        "foreignRosterCount",
        froster.filter((l) => isE2EManagedName(rosterDisplayName(l) || l.firstName || "", marker)).length,
      );
      // Same split-roster-name reality as the primary family: "Foreign E2E"
      // reads back as firstName "Foreign" — match the composed name, or
      // every converge mints another orphan foreign learner.
      let flearner = froster.find(
        (l) => (l.firstName === ALIAS_NAMES.foreign || rosterDisplayName(l) === ALIAS_NAMES.foreign) && fcanon.has(l.id),
      );
      if (!flearner && mayWriteForeign) {
        flearner = await api.family.createLearner(fs, { firstName: ALIAS_NAMES.foreign, gradeBand: "g35" });
        action = "created";
        // Re-observe AFTER the create: the pre-read above is the honest BEFORE
        // snapshot, and without this the AFTER hash would carry a count this
        // run has already changed.
        observe(
          "foreignRosterCount",
          (await api.family.listLearners(fs)).filter((l) =>
            isE2EManagedName(rosterDisplayName(l) || l.firstName || "", marker),
          ).length,
        );
      }
      if (!flearner) {
        put("learner.foreign", "reused", failedV("no canonical foreign learner exists and this verb does not create (run provision)"));
      } else if (session && fs.tenantId === session.tenantId) {
        put("learner.foreign", action, failedV("foreign learner landed in the SAME tenant as parent.primary — isolation broken"), { learnerId: flearner.id, tenantId: fs.tenantId });
      } else {
        put("learner.foreign", action, verified("foreign learner exists under a different tenant"), { learnerId: flearner.id, tenantId: fs.tenantId }, { tenantIsolation: true });
      }
    } catch (err) {
      put("learner.foreign", "reused", failedV(`foreign family convergence errored: ${err instanceof Error ? err.message : String(err)}`));
    }
  }

  // ── content aliases converged via the staging fixture routes ───────────────
  diagAlias("content-aliases");
  // The /api/__test__ routes are converge-to-state WRITES (no read companion),
  // so provision/reset call them and other verbs report honestly that they do
  // not converge content fixtures — never a silent pass, never a fake read.
  const contentConvergeVerb = verb === "provision" || verb === "reset" || verb === "converge";
  // converge re-arms deterministically like reset (replace-existing semantics),
  // so its content entries read honestly as "reset", not "created".
  const contentAction: FixtureEntry["action"] =
    verb === "reset" || verb === "converge" ? "reset" : "created";

  // quiz.assigned_unsubmitted — family-svc POST /api/__test__/quiz-fixture
  diagAlias("quiz.assigned_unsubmitted");
  if (!api.fixtures) {
    fixturesDark("quiz.assigned_unsubmitted");
  } else if (!sel("quiz.assigned_unsubmitted")) {
    /* excluded by --only — filled in by the exclusion pass below */
  } else if (!session || !alphaId) {
    put("quiz.assigned_unsubmitted", "reused", failedV("blocked: learner.alpha unresolved"));
  } else if (!teacherEmail) {
    put("quiz.assigned_unsubmitted", "reused", failedV("blocked: teacher email unavailable (MAESTRO_TEACHER_EMAIL or parent-derived) — the quiz fixture links a teacher"));
  } else if (!contentConvergeVerb) {
    put("quiz.assigned_unsubmitted", "reused", failedV(`fixture route POST /api/__test__/quiz-fixture is a converge WRITE — verb=${verb} does not converge content fixtures (run provision or reset)`));
  } else if (!mayWrite("quiz.assigned_unsubmitted")) {
    put("quiz.assigned_unsubmitted", "reused", failedV(`blocked: the ${ALIAS_WRITE_LEASES["quiz.assigned_unsubmitted"]![0]} exclusive lease is required to converge this fixture (this run does not hold it)`));
  } else {
    try {
      const q = await api.fixtures.quizFixture({ teacherEmail, learnerId: alphaId });
      if (q.published && q.linked && q.questionCount >= 1 && q.availableToLearner === false) {
        // The rows converged, but the route says the learner's own quiz list
        // does not show this quiz and the take answers 404 for it (Mobile E2E
        // run 43769604940 was reported READY in exactly this state). Fail the
        // alias here, with the cause, instead of at the health gate. A
        // family-svc build that implements the 2026-11-15 decision reports
        // true for a linked teacher of another tenant; "quiz_in_another_tenant"
        // can only come from an older build, which really does refuse it.
        const reason = q.unavailableReason ?? "not_available_to_learner";
        put(
          "quiz.assigned_unsubmitted",
          "reused",
          failedV(
            `quiz fixture converged its rows (published, teacher-linked, ${q.questionCount} question(s)) but learner.alpha cannot open the quiz (${reason}): the learner quiz list does not show it and the take answers 404` +
              (reason === "quiz_in_another_tenant"
                ? " — the fixture teacher's account is in another tenant than learner.alpha, and this family-svc build serves a learner only quizzes of the learner's own tenant (a build with the accepted-link rule of 2026-11-15 opens it)"
                : ""),
          ),
          { quizId: q.quizId },
        );
      } else if (q.published && q.linked && q.questionCount >= 1) {
        put(
          "quiz.assigned_unsubmitted",
          contentAction,
          verified(`quiz fixture converged: published, teacher-linked, ${q.questionCount} question(s), submissions cleared`),
          { quizId: q.quizId },
          { published: true, assigned: true, submitted: false, questionCount: q.questionCount },
        );
      } else {
        put("quiz.assigned_unsubmitted", "reused", failedV(`quiz fixture route answered but did not converge (published=${q.published} linked=${q.linked} questions=${q.questionCount})`), { quizId: q.quizId });
      }
    } catch (err) {
      put("quiz.assigned_unsubmitted", "reused", failedV(darkOr(err, "quiz fixture convergence errored")));
    }
  }

  // homework.ready — tutor-svc POST /api/__test__/homework-assignment
  diagAlias("homework.ready");
  if (!api.fixtures) {
    fixturesDark("homework.ready");
  } else if (!sel("homework.ready")) {
    /* excluded by --only */
  } else if (!session || !alphaId) {
    put("homework.ready", "reused", failedV("blocked: learner.alpha unresolved"));
  } else if (!contentConvergeVerb) {
    put("homework.ready", "reused", failedV(`fixture route POST /api/__test__/homework-assignment is a converge WRITE — verb=${verb} does not converge content fixtures (run provision or reset)`));
  } else if (!mayWrite("homework.ready")) {
    put("homework.ready", "reused", failedV(`blocked: the ${ALIAS_WRITE_LEASES["homework.ready"]![0]} exclusive lease is required to converge this fixture (this run does not hold it)`));
  } else {
    try {
      const hw = await api.fixtures.homeworkAssignment({ learnerId: alphaId, ...(verb === "reset" || verb === "converge" ? { replaceExisting: true } : {}) });
      if (hw.status === "READY" && hw.problemCount >= 1) {
        put("homework.ready", contentAction, verified(`assignment READY with ${hw.problemCount} adapted problem(s)`), { assignmentId: hw.assignmentId }, { ready: true, problemCount: hw.problemCount });
      } else {
        put("homework.ready", "reused", failedV(`homework fixture route answered but did not converge (status=${hw.status} problems=${hw.problemCount})`), { assignmentId: hw.assignmentId });
      }
    } catch (err) {
      put("homework.ready", "reused", failedV(darkOr(err, "homework fixture convergence errored")));
    }
  }

  // lesson_run.beta_not_started — learning-svc POST /api/__test__/lesson-session
  diagAlias("lesson_run.beta_not_started");
  if (!api.fixtures) {
    fixturesDark("lesson_run.beta_not_started");
  } else if (!sel("lesson_run.beta_not_started")) {
    /* excluded by --only */
  } else if (!session || !betaId) {
    put("lesson_run.beta_not_started", "reused", failedV("blocked: learner.beta unresolved"));
  } else if (!contentConvergeVerb) {
    put("lesson_run.beta_not_started", "reused", failedV(`fixture route POST /api/__test__/lesson-session is a converge WRITE — verb=${verb} does not converge content fixtures (run provision or reset)`));
  } else if (!mayWrite("lesson_run.beta_not_started")) {
    put("lesson_run.beta_not_started", "reused", failedV(`blocked: the ${ALIAS_WRITE_LEASES["lesson_run.beta_not_started"]![0]} exclusive lease is required to converge this fixture (this run does not hold it)`));
  } else {
    try {
      // Pass the parent's tenant explicitly: a FRESHLY created learner.beta
      // has no prior lesson session for learning-svc to infer a tenant from,
      // and the route answers 422 "tenantId unresolvable" without it — the
      // exact empty-staging shape converge exists to close.
      const run = await api.fixtures.lessonSession({ learnerId: betaId, ...(session.tenantId ? { tenantId: session.tenantId } : {}) });
      if (run.status === "CONTENT_READY") {
        put("lesson_run.beta_not_started", contentAction, verified("CONTENT_READY (not-started) lesson session addressed to learner.beta"), { sessionId: run.sessionId, learnerId: betaId }, { state: "not-started", status: "CONTENT_READY" });
      } else {
        put("lesson_run.beta_not_started", "reused", failedV(`lesson-session fixture answered status=${run.status}, expected CONTENT_READY`), { sessionId: run.sessionId });
      }
    } catch (err) {
      put("lesson_run.beta_not_started", "reused", failedV(darkOr(err, "lesson-session fixture convergence errored")));
    }
  }

  // brain.approved — a teach-ready brain in BOTH stores the two lesson-shell
  // prepare implementations read: learning-svc POST /api/__test__/brain-state
  // (the backend brain_states the BFF prepare gates on; run 237 proved every
  // fixture learner had zero rows there) AND the web app's own
  // POST /api/__test__/brain-state (the WEB-LOCAL brain_states that the web
  // /api/lesson-shell/prepare gates on — Deploy — Staging #926: the web Focus
  // lane had a backend brain and no web-local one, so prepare answered a
  // non-ready state with no sessionId and four lock journeys never ran).
  // Converges every resolved ready learner: alpha is required, beta when the
  // lane selected it (the web lane converges alpha alone).
  diagAlias("brain.approved");
  if (!api.fixtures) {
    fixturesDark("brain.approved");
  } else if (!sel("brain.approved")) {
    /* excluded by --only */
  } else if (!session || !alphaId) {
    put("brain.approved", "reused", failedV("blocked: learner.alpha unresolved"));
  } else if (!contentConvergeVerb) {
    put("brain.approved", "reused", failedV(`fixture route POST /api/__test__/brain-state is a converge WRITE — verb=${verb} does not converge content fixtures (run provision or reset)`));
  } else if (!mayWrite("brain.approved")) {
    put("brain.approved", "reused", failedV(`blocked: the ${ALIAS_WRITE_LEASES["brain.approved"]![0]} exclusive lease is required to converge this fixture (this run does not hold it)`));
  } else {
    try {
      const targets = [alphaId, ...(betaId ? [betaId] : [])];
      const teachReady = (status: string) => status === "approved" || status === "amended";
      const results = [] as Array<{ learnerId: string; backend: string; web: string; actions: string }>;
      for (const learnerId of targets) {
        const backend = await api.fixtures.brainState({ learnerId, ...(session.tenantId ? { tenantId: session.tenantId } : {}) });
        const web = await api.fixtures.brainStateLocal({ learnerId });
        results.push({
          learnerId,
          backend: backend.approvalStatus,
          web: web.approvalStatus,
          actions: `${backend.reused ? "reused" : "appended"}/${web.reused ? "reused" : "appended"}`,
        });
      }
      const bad = results.filter((r) => !teachReady(r.backend) || !teachReady(r.web));
      if (bad.length === 0) {
        if (!sel("session.completed_alpha") && api.family.thirdPartyAiConsentActive && api.family.grantThirdPartyAiConsent) {
          for (const learnerId of targets) {
            const active = await api.family.thirdPartyAiConsentActive(session, learnerId);
            if (!active) {
              await api.family.grantThirdPartyAiConsent(
                session,
                learnerId,
                `staging-fixture-controller:${opts.namespace}:brain-approved`,
              );
            }
          }
        }
        put(
          "brain.approved",
          contentAction,
          verified(`approved brain_states in learning-svc AND the web mirror for ${results.map((r) => `${r.learnerId.slice(0, 8)} (${r.actions})`).join(", ")}`),
          { alphaLearnerId: alphaId, ...(betaId ? { betaLearnerId: betaId } : {}) },
          { approvalStatus: "approved" },
        );
      } else {
        put("brain.approved", "reused", failedV(`brain-state fixtures answered but did not converge (${bad.map((b) => `${b.learnerId.slice(0, 8)} backend=${b.backend} web=${b.web}`).join(", ")})`));
      }
    } catch (err) {
      put("brain.approved", "reused", failedV(darkOr(err, "brain-state fixture convergence errored")));
    }
  }

  // baseline.completed — learning-svc POST /api/__test__/baseline-profile for
  // BOTH ready learners: the lesson-shell prepare gate refuses
  // baseline_required without a learner_profiles row — the canonical
  // assessment-svc artifact — and the web learner-readiness evidence only
  // covers the WEB mirror's learner_baselines (android shard-3 run
  // 33412259339: the stage rendered the warm-up gate instead of Step 1).
  diagAlias("baseline.completed");
  if (!api.fixtures) {
    fixturesDark("baseline.completed");
  } else if (!sel("baseline.completed")) {
    /* excluded by --only */
  } else if (!session || !alphaId || !betaId) {
    put("baseline.completed", "reused", failedV("blocked: learner.alpha/learner.beta unresolved"));
  } else if (!contentConvergeVerb) {
    put("baseline.completed", "reused", failedV(`fixture route POST /api/__test__/baseline-profile is a converge WRITE — verb=${verb} does not converge content fixtures (run provision or reset)`));
  } else if (!mayWrite("baseline.completed")) {
    put("baseline.completed", "reused", failedV(`blocked: the ${ALIAS_WRITE_LEASES["baseline.completed"]![0]} exclusive lease is required to converge this fixture (this run does not hold it)`));
  } else {
    try {
      const results = [] as Array<{ learnerId: string; baselineCompletedAt: string | null; reused: boolean }>;
      for (const learnerId of [alphaId, betaId]) {
        const r = await api.fixtures.baselineProfile({ learnerId, ...(session.tenantId ? { tenantId: session.tenantId } : {}) });
        results.push({ learnerId, baselineCompletedAt: r.baselineCompletedAt, reused: r.reused });
      }
      const bad = results.filter((r) => !r.baselineCompletedAt);
      if (bad.length === 0) {
        put("baseline.completed", contentAction, verified(`learner_profiles baseline rows for alpha+beta (${results.map((r) => (r.reused ? "reused" : "created")).join("/")})`), { alphaLearnerId: alphaId, betaLearnerId: betaId }, { baselined: true });
      } else {
        put("baseline.completed", "reused", failedV(`baseline-profile fixture answered but did not converge (${bad.map((b) => `${b.learnerId.slice(0, 8)}=null`).join(", ")})`));
      }
    } catch (err) {
      put("baseline.completed", "reused", failedV(darkOr(err, "baseline-profile fixture convergence errored")));
    }
  }

  // ── learner.baseline_handoff — transient, deliberately pre-Setup learner ──
  diagAlias("learner.baseline_handoff");
  if (!sel("learner.baseline_handoff")) {
    /* excluded by --only */
  } else if (!session) {
    put("learner.baseline_handoff", "reused", failedV("blocked: parent.primary session unavailable"));
  } else if (!canonical.transientLearners) {
    put("learner.baseline_handoff", "reused", failedV("required-state.yaml does not define a transient learner pattern"));
  } else if (!api.pin || !pin) {
    put("learner.baseline_handoff", "reused", failedV(
      !api.pin
        ? "unimplemented-api: canonical PIN route is not wired; learner sign-in cannot be made executable"
        : "PIN secret unavailable (MAESTRO_LEARNER_PIN or MAESTRO_LEARNER_PIN_D1..D4); learner sign-in cannot be made executable",
    ));
  } else {
    try {
      let roster = await api.family.listLearners(session);
      const canon = await api.family.canonicalLearnerIds(session);
      const nsDigits = createHash("sha256").update(opts.namespace).digest("hex").replace(/\D/g, "").slice(0, 8).padEnd(8, "0");
      const desiredName = `Ctl${nsDigits}a1-baseline-handoff E2E`;
      const transientRe = canonical.transientLearners.pattern;
      let learner = roster.find((l) => {
        const display = rosterDisplayName(l) || l.firstName || "";
        return canon.has(l.id) && display.includes("baseline-handoff") && transientRe.test(display);
      });
      let action: FixtureEntry["action"] = "reused";
      if (!learner && mutating && mayWrite("learner.baseline_handoff", ROSTER_RESOURCE)) {
        learner = await api.family.createLearner(session, { firstName: desiredName, gradeBand: "k2" });
        action = "created";
      }
      if (!learner) {
        put("learner.baseline_handoff", "reused", failedV("no namespace transient baseline-handoff learner exists and this verb does not create"));
      } else {
        roster = await api.family.listLearners(session);
        const canonicalAfterCreate = await api.family.canonicalLearnerIds(session);
        const observed = roster.find((l) => l.id === learner!.id);
        const display = observed ? rosterDisplayName(observed) || observed.firstName || "" : "";
        const setupNeeded = observed?.setupComplete === false;
        const inNamespace = canonicalAfterCreate.has(learner.id) && transientRe.test(display) && display.includes("baseline-handoff");
        if (!inNamespace || !setupNeeded) {
          put("learner.baseline_handoff", action, failedV(
            `baseline-handoff learner verification failed: namespace=${inNamespace} setup_needed=${setupNeeded}; refusing any readiness/baseline mutation`,
          ), { learnerId: learner.id, learnerName: display }, { setupNeeded, baselineEvidence: false });
        } else {
          // The guardian PIN route UPSERTS the credential and resets its
          // lockout counters — a write. Only the verbs that re-arm mutable
          // state perform it; verify / renew / cleanup READ whether a PIN is
          // configured and report, exactly like learner.pin does.
          // O33: the write also needs the baseline hand-off lease, never the verb alone.
          const mayWritePin = convergesMutable && mayWrite("learner.baseline_handoff", "learner.baseline_handoff.baseline");
          if (mayWritePin) await api.pin.set(session, learner.id, pin);
          const configured = await api.pin.configured(session, learner.id);
          if (!configured) {
            throw new Error(
              mayWritePin
                ? "canonical PIN route did not persist for baseline-handoff learner"
                : convergesMutable
                  ? "no canonical PIN is configured for the baseline-handoff learner and this run does not hold the learner.baseline_handoff.baseline lease, so it writes none"
                : `no canonical PIN is configured for the baseline-handoff learner and verb=${verb} does not write one (run provision or converge)`,
            );
          }
          if (!api.family.baselineReadiness) {
            throw new Error("canonical parent baseline readiness route is not wired");
          }
          let lastReadiness = await api.family.baselineReadiness(session, learner.id);
          const isStartable = (readiness: { status: string; canStart: boolean }) =>
            (readiness.status === "ready" || readiness.status === "ready_optional_pending") &&
            readiness.canStart;
          const maySubmitParentEvidence =
            convergesMutable && mayWrite("learner.baseline_handoff", "learner.baseline_handoff.baseline");
          let guardianConsentGranted = false;
          if (!isStartable(lastReadiness) && maySubmitParentEvidence) {
            if (!api.family.saveAssessmentSection || !api.family.submitAssessment) {
              throw new Error("ordinary parent assessment PATCH/submit routes are not wired");
            }
            // COPPA guardian consent (assessment-svc readiness, BD-1 item 2):
            // readiness blocks START on `required_guardian_consent` until the
            // governance ledger holds an active child_data_collection grant.
            // A real parent records it during activation, right after the
            // learner is created; the fixture's createLearner skipped that, so
            // grant it here through the same ordinary parent route. Grant only
            // when readiness names the blocker AND the web ledger has no active
            // grant: recordConsent inserts a row per call and the governance
            // mirror is asynchronous, so re-runs must never stack consent rows.
            if (lastReadiness.blockerCodes.includes("required_guardian_consent")) {
              if (!api.family.guardianConsentActive || !api.family.grantGuardianConsent) {
                throw new Error("ordinary parent COPPA consent read/grant routes are not wired");
              }
              if (!(await api.family.guardianConsentActive(session, learner.id))) {
                await api.family.grantGuardianConsent(session, learner.id, `e2e-fixture:${opts.namespace}:baseline-handoff`);
                guardianConsentGranted = true;
              }
            }
            await api.family.saveAssessmentSection(session, learner.id, "communicationMode", { mode: "verbal" });
            await api.family.saveAssessmentSection(session, learner.id, "deviceInteraction", { mode: "independent" });
            await api.family.saveAssessmentSection(session, learner.id, "responseMethod", { method: "touch_select" });
            const submission = await api.family.submitAssessment(session, learner.id);
            if (submission.syncStatus === "sync_failed") {
              throw new Error(`parent assessment canonical delivery failed: ${submission.syncError ?? "unknown"}`);
            }

            const readinessDeadline = Date.now() + 60_000;
            const waitForReadiness = deps.sleep ?? ((milliseconds: number, signal?: AbortSignal) =>
              new Promise<void>((resolve, reject) => {
                const timer = setTimeout(resolve, milliseconds);
                signal?.addEventListener("abort", () => {
                  clearTimeout(timer);
                  reject(new Error("aborted"));
                }, { once: true });
              }));
            while (!isStartable(lastReadiness) && Date.now() < readinessDeadline) {
              await waitForReadiness(Math.min(2_000, readinessDeadline - Date.now()), deps.signal);
              lastReadiness = await api.family.baselineReadiness(session, learner.id);
            }
          }
          const ready = isStartable(lastReadiness);
          const readinessDetail = `status=${lastReadiness.status} canStart=${lastReadiness.canStart} blockers=[${lastReadiness.blockerCodes.join(",")}]`;
          postcondition(
            "baseline-handoff.readiness",
            ready,
            `canonical readiness ${readinessDetail}`,
          );
          if (!ready) {
            const readinessFailure = !convergesMutable
              ? `not startable; verb=${verb} does not converge mutable state`
              : !holdsResource("learner.baseline_handoff.baseline")
                ? "not startable; learner.baseline_handoff.baseline lease is not held"
                : "did not become startable within 60s";
            put(
              "learner.baseline_handoff",
              action,
              failedV(`canonical baseline readiness ${readinessFailure}; last ${readinessDetail}`),
              { learnerId: learner.id, learnerName: display },
              { setupNeeded: true, baselineEvidence: false, pinConfigured: true, ...(guardianConsentGranted ? { guardianConsentGranted: true } : {}) },
            );
          } else {
            const finalRoster = await api.family.listLearners(session);
            const finalLearner = finalRoster.find((row) => row.id === learner!.id);
            const baselineAbsent = finalLearner?.setupComplete === false;
            postcondition(
              "baseline-handoff.baseline-absent",
              baselineAbsent,
              baselineAbsent
                ? "ordinary parent roster remains setup_needed after parent assessment; no baseline evidence row was created"
                : `ordinary parent roster setupComplete=${String(finalLearner?.setupComplete)}; baseline absence is not proven`,
            );
            if (!baselineAbsent) {
              put(
                "learner.baseline_handoff",
                action,
                failedV(`baseline-handoff learner no longer reports setup_needed after parent evidence; baseline absence is not established (readiness status=${lastReadiness.status})`),
                { learnerId: learner.id, learnerName: display },
                { setupNeeded: false, baselineEvidence: false, pinConfigured: true, parentAssessmentSubmitted: true },
              );
            } else {
              put(
                "learner.baseline_handoff",
                action,
                verified(`namespace transient learner remains setup_needed after ordinary parent evidence; canonical readiness is startable, no baseline evidence row was created, and canonical PIN is configured${guardianConsentGranted ? "; guardian consent granted via the ordinary parent route" : ""}`),
                { learnerId: learner.id, learnerName: display },
                {
                  setupNeeded: true,
                  baselineEvidence: false,
                  pinConfigured: true,
                  parentAssessmentSubmitted: true,
                  readinessStatus: lastReadiness.status,
                  canStart: lastReadiness.canStart,
                  parentAssessmentSubmittedBy: "parent.primary",
                  parentAssessmentCommunicationMode: "verbal",
                  parentAssessmentDeviceInteraction: "independent",
                  parentAssessmentResponseMethod: "touch_select",
                },
              );
            }
          }
        }
      }
    } catch (err) {
      put("learner.baseline_handoff", "reused", failedV(`baseline-handoff convergence errored: ${err instanceof Error ? err.message : String(err)}`));
    }
  }

  // ── session.completed_alpha — verify first, then prepare + complete ────────
  diagAlias("session.completed_alpha");
  if (!sel("session.completed_alpha")) {
    /* excluded by --only */
  } else if (!session || !alphaId) {
    put("session.completed_alpha", "reused", failedV("blocked: parent.primary session or learner.alpha unresolved"));
  } else if (!api.lessonShell) {
    put("session.completed_alpha", "reused", failedV("unimplemented-api: lesson-shell summaries/prepare/complete routes are not wired"));
  } else {
    try {
      const isCompleted = (row: { summary?: { completed?: boolean } }) => row.summary?.completed === true;
      // Two reads, two id spaces that must agree: the summaries route proves
      // the session COMPLETED; the parent Sessions screen renders the family
      // sessions list (family-svc: the learner's SESSION_LIST_WINDOW most
      // recent sessions by startedAt, newest first, NO paging) and the flow
      // taps `sessions-row-<id>` from THAT list.
      //
      // Invariant (NEWEST-ROW): a MUTATING verb that holds the alias's
      // learner.alpha.progress lease always ends with a completed session
      // that is the NEWEST row of that list — it reuses the top row only
      // when that row is itself completed, and otherwise prepares and
      // completes a fresh one (startedAt=now, so it heads the list). Merely
      // "listed" was half a fix: exact-release 41819158346 lost a session
      // that every later lesson flow had pushed out, and run 43622204165
      // reused one that sat at row 20 at seed time, so the next two lesson
      // runs of learner alpha (its own lane + a concurrent PR lane) pushed
      // it off before session-review tapped it. Heading the list gives the
      // whole run SESSION_LIST_WINDOW - 1 newer sessions of headroom.
      //
      // Read-only verbs never write and report readiness honestly: the
      // newest completed listed session is ready only while it sits within
      // the top SESSION_REACHABLE_DEPTH rows — a session in the bottom half
      // of the window is real and complete but one run's lesson writes away
      // from becoming untappable, so it is NOT called ready.
      const SESSION_LIST_WINDOW = 20;
      const SESSION_REACHABLE_DEPTH = 10;
      const readListed = async (): Promise<string[]> =>
        (await api.lessonShell!.parentSessions(session, alphaId)).map((row) => row.id);
      let summaries = await api.lessonShell.summaries(session, alphaId);
      let listed = await readListed();
      const completedIds = (rows: typeof summaries) => new Set(rows.filter(isCompleted).map((row) => row.sessionId));
      const completedAny = summaries.filter(isCompleted);
      /** Newest completed session the screen lists → { sessionId, rank (1-based) } or null. */
      const newestCompletedListed = (ids: string[], completed: Set<string>) => {
        const index = ids.findIndex((id) => completed.has(id));
        return index < 0 ? null : { sessionId: ids[index]!, rank: index + 1 };
      };
      let found = newestCompletedListed(listed, completedIds(summaries));
      const mayRearm = mutating && mayWrite("session.completed_alpha");
      let action: FixtureEntry["action"] = "reused";
      if (mayRearm && found?.rank !== 1) {
        // Staging enforces AIVO_UNIFIED_ENVELOPE_GATES + WS9 red-team review
        // through the hosted test bridge, which checks per-learner
        // third_party_ai consent before serving. Ensure the fixture learner's
        // guardian consent is active through the ordinary parent route before
        // calling lesson-shell prepare (both mobile/shared and web lanes).
        if (api.family.thirdPartyAiConsentActive && api.family.grantThirdPartyAiConsent) {
          const active = await api.family.thirdPartyAiConsentActive(session, alphaId);
          if (!active) {
            await api.family.grantThirdPartyAiConsent(
              session,
              alphaId,
              `staging-fixture-controller:${opts.namespace}:session-completed-alpha`,
            );
          }
        }
        const prepared = await api.lessonShell.prepare(session, {
          learnerId: alphaId,
          tutorSlug: canonical.lessonTutor?.slug ?? "nova",
          mode: "lesson",
          startFresh: true,
        });
        await api.lessonShell.complete(session, prepared.sessionId);
        summaries = await api.lessonShell.summaries(session, alphaId);
        listed = await readListed();
        const freshRank = listed.indexOf(prepared.sessionId) + 1;
        found = completedIds(summaries).has(prepared.sessionId) && freshRank > 0
          ? { sessionId: prepared.sessionId, rank: freshRank }
          : null;
        action = completedAny.length > 0 ? "reset" : "created";
      }
      const requiredRank = mayRearm ? 1 : SESSION_REACHABLE_DEPTH;
      if (!found || found.rank > requiredRank) {
        const agedOut = completedAny.filter((row) => !listed.includes(row.sessionId)).map((row) => row.sessionId);
        const notRearmed = mutating
          ? "; learner.alpha.progress lease is not held, so it is not re-armed"
          : `; verb=${verb} does not re-arm it (run converge or provision)`;
        put(
          "session.completed_alpha",
          action,
          failedV(
            action !== "reused"
              ? `a fresh completed lesson-shell session did not land as the newest row of the parent Sessions list ` +
                  `(${found ? `rank ${found.rank}` : "not listed or not completed"} of ${listed.length} listed)`
              : found
                ? `the newest completed lesson-shell session for learner.alpha (${found.sessionId}) sits at rank ` +
                  `${found.rank} of the ${listed.length} session(s) the parent Sessions screen lists (family sessions read, ` +
                  `${SESSION_LIST_WINDOW} most recent, no paging) — below the top ${SESSION_REACHABLE_DEPTH} it is ` +
                  `${SESSION_LIST_WINDOW - found.rank + 1} newer session(s) away from becoming untappable, so it is not ready` +
                  notRearmed
                : agedOut.length > 0
                  ? `completed lesson-shell session(s) [${agedOut.join(", ")}] exist for learner.alpha but none is among the ` +
                    `${listed.length} session(s) the parent Sessions screen lists (family sessions read, ${SESSION_LIST_WINDOW} most recent) — ` +
                    `the session-review flow could never tap its row` +
                    notRearmed
                  : "lesson-shell summary re-read did not prove a completed session listed on the parent Sessions screen" +
                    (mayRearm ? "" : notRearmed),
          ),
        );
      } else {
        put(
          "session.completed_alpha",
          action,
          verified(
            "completed lesson-shell summary verified through the parent summaries route AND listed by the parent sessions read the " +
              `Sessions screen renders (rank ${found.rank} of ${listed.length} listed` +
              (mayRearm ? ", the newest row" : `, within the top ${SESSION_REACHABLE_DEPTH}`) +
              ")" +
              (action === "reset" ? " — re-armed: the previous completed session was not the newest row" : ""),
          ),
          { sessionId: found.sessionId, learnerId: alphaId },
          { completed: true, listed: true },
        );
      }
    } catch (err) {
      put("session.completed_alpha", "reused", failedV(`completed lesson-shell convergence errored: ${err instanceof Error ? err.message : String(err)}`));
    }
  }

  // ── notification.destination_rows — fresh rows are the reset mechanism ────
  // Minimum inbox depth the web notification-destinations journey needs for a
  // meaningful departure scroll (≥ 200px at the default 1280×720 viewport
  // with the tasks + recommendations sections above the list).
  const INBOX_MIN_ROWS = 12;
  // FIXTURE AUTHORITY: creating rows is a WRITE to the parent's shared inbox
  // (required-state.yaml: writes [parent.notifications.read-state]). Two gates,
  // both required, both BEFORE the first fixture call: the verb must be a
  // mutating one (provision / converge), and the run must hold that lease
  // exclusively. Every other verb — verify, preflight, reset, renew, cleanup —
  // creates nothing and says so; a mutating lane without the lease is refused.
  diagAlias("notification.destination_rows");
  if (!sel("notification.destination_rows")) {
    /* excluded by --only */
  } else if (!session || !alphaId) {
    put("notification.destination_rows", "reused", failedV("blocked: parent.primary session or learner.alpha unresolved"));
  } else if (entries.get("session.completed_alpha")?.verification.status !== "verified") {
    put("notification.destination_rows", "reused", failedV("blocked: session.completed_alpha must verify before notification destinations"));
  } else if (!mutating) {
    put("notification.destination_rows", "reused", failedV(`fresh notification rows require a converge WRITE — verb=${verb} does not create them (run provision or converge)`));
  } else if (!mayWrite("notification.destination_rows")) {
    put("notification.destination_rows", "reused", failedV("blocked: parent.notifications.read-state exclusive lease is required to create notification rows"));
  } else if (!api.fixtures) {
    fixturesDark("notification.destination_rows");
  } else {
    try {
      const sessionId = entries.get("session.completed_alpha")?.resolvedIds.sessionId;
      if (!sessionId) throw new Error("completed session id was not resolved");
      const markerTitle = `E2E ${opts.namespace} session`;
      // The fixture route has no mark-unread operation; each converge creates
      // fresh unread rows and bridges only those row ids. Older namespace rows
      // remain harmless historical records and are not selected by the lane.
      const linked = await api.fixtures.inAppNotification({
        parentId: session.userId,
        learnerId: alphaId,
        title: markerTitle,
        body: "A lesson session is ready to review.",
        link: `/parent/learners/${alphaId}/sessions/${sessionId}`,
      });
      const legacy = await api.fixtures.inAppNotification({
        parentId: session.userId,
        learnerId: alphaId,
        title: `E2E ${opts.namespace} legacy`,
        body: "This notification has no destination.",
      });
      // Deterministic inbox depth. The notification-destinations journey
      // proves "back preserves inbox context" from a REAL non-zero departure
      // scroll (it scrolls 240px and refuses to certify a page too short to
      // scroll), so the inbox must have enough rows to be scrollable on a
      // fresh environment, not only on one grown by months of runs. Top up
      // once to INBOX_MIN_ROWS informational rows (no destination — they can
      // never be mistaken for the linked or legacy row the journey selects by
      // id); a mature inbox adds nothing.
      // The top-up is a converge-class write: only the mutating verbs
      // (provision / converge) perform it, so verify / preflight / renew /
      // cleanup add nothing. The depth read itself is guarded — an inbox that
      // cannot be measured (BFF 503, relayed 5xx) is REPORTED, never a reason
      // to discard the two rows this run already created.
      let inboxDepth: number | null = null;
      let inboxDepthNote: string | null = null;
      let fillerRows = 0;
      if (api.notifications && mutating) {
        let rows: InboxRow[] | null = null;
        try {
          rows = await api.notifications.list(session);
        } catch (err) {
          inboxDepthNote = `inbox depth not measured: ${err instanceof Error ? err.message : String(err)}`;
        }
        if (rows) {
          inboxDepth = rows.length;
          for (; inboxDepth < INBOX_MIN_ROWS; inboxDepth += 1) {
            fillerRows += 1;
            await api.fixtures.inAppNotification({
              parentId: session.userId,
              learnerId: alphaId,
              title: `E2E ${opts.namespace} filler ${fillerRows}`,
              body: "Historical update kept so the inbox has enough depth to scroll.",
            });
          }
        }
      } else if (!api.notifications) {
        inboxDepthNote = "inbox depth not measured (no notifications read capability)";
      }
      put(
        "notification.destination_rows",
        "created",
        verified(
          "linked and legacy notification rows created; fresh rows are unread and destination resolution is delegated to authenticated read" +
            (inboxDepth !== null
              ? `; inbox depth ${inboxDepth} (minimum ${INBOX_MIN_ROWS}, ${fillerRows} filler row(s) added)`
              : inboxDepthNote
                ? `; ${inboxDepthNote}`
                : `; inbox depth not converged (verb=${verb} is not a mutating verb)`),
        ),
        { sessionId: linked.id, legacyId: legacy.id },
        { linkedDestination: "session", legacyDestination: "none", readAtReset: true },
      );
    } catch (err) {
      put("notification.destination_rows", "reused", failedV(`notification destination convergence errored: ${err instanceof Error ? err.message : String(err)}`));
    }
  }

  const convergePlanEntitlement = async (
    learnerId: string,
    leaseResource: "tenant.entitlements" | "invite.collaboration",
    planId: "pro" | "premium",
  ) => {
    if (!api.billing) throw new Error("ordinary billing subjects read is not wired");
    let subjects = await api.billing.subjects(session!, learnerId);
    let repaired = false;
    if (subjects.planId !== planId && convergesMutable && holdsResource(leaseResource)) {
      if (!api.fixtures?.proEntitlement || !api.fixtures.proEntitlementLocal) {
        throw new Error("Plan fixture operations are not wired (family-svc + web stores)");
      }
      await api.fixtures.proEntitlementLocal({ learnerId, planId });
      await api.fixtures.proEntitlement({ learnerId, planId });
      subjects = await api.billing.subjects(session!, learnerId);
      repaired = true;
    }
    return { subjects, repaired };
  };

  // ── invite.collaboration_existing_account (per-suite lease) ────────────────
  diagAlias("invite.collaboration_existing_account");
  // Minted through the REAL parent product route (family capability group):
  // POST /api/bff/family/api/access/learner/:learnerId/invite/caregiver — the
  // raw token appears ONLY in that 201 response, leaves the manifest as a
  // fingerprint, and reaches consumers only through --secrets-out.
  const otherFixtureAddresses = [
    // Every CONFIGURED value, not only the resolved one: both parent secrets
    // can be set in the same job with different addresses.
    env.E2E_STAGING_PARENT_EMAIL,
    env.MAESTRO_PARENT_EMAIL,
    parentEmail,
    env.E2E_STAGING_FOREIGN_EMAIL,
    foreignEmail,
    env.MAESTRO_TEACHER_EMAIL,
    teacherEmail,
    env.MAESTRO_CAREGIVER_EMAIL,
    parentEmail ? deriveEmail(parentEmail, "e2e-caregiver") : "",
    env.MAESTRO_THERAPIST_EMAIL,
    parentEmail ? deriveEmail(parentEmail, "e2e-therapist") : "",
  ];
  if (!api.invites) {
    put("invite.collaboration_existing_account", "reused", failedV("unimplemented-api: invites list/revoke capability not wired (expected GET /api/access/learner/:learnerId/invitations + DELETE /api/access/invitations/:id via the BFF)"));
  } else if (!sel("invite.collaboration_existing_account")) {
    /* excluded by --only */
  } else if (!session || !collaborationId) {
    put("invite.collaboration_existing_account", "reused", failedV("blocked: learner.collaboration unresolved"));
  } else if (collabEmail && otherFixtureAddresses.some((other) => sameAddress(other, collabEmail))) {
    // The collaboration recipient must be its OWN identity: the lease rotates
    // this address's invitations and releases the grants those invitations
    // produced, so aliasing it onto the parent / caregiver / therapist /
    // teacher / foreign fixture would let that hygiene act on another
    // alias's state (mirrors the learner.alpha/learner.beta distinctness guard).
    put(
      "invite.collaboration_existing_account",
      "reused",
      failedV("E2E_STAGING_COLLAB_EMAIL aliases another fixture identity (parent/foreign/teacher/caregiver/therapist); the collaboration recipient must be a distinct address"),
    );
  } else {
    try {
      // O33: the seeding verbs rotate and mint only under the invitation lease.
      if (mutating && !mayWrite("invite.collaboration_existing_account")) {
        throw new Error("blocked: the invite.collaboration exclusive lease is required to converge the collaboration invitation (this run does not hold it)");
      }
      if (verb !== "cleanup") {
        // Both fixture endpoints update only this learner's assignment; its
        // plan and caregiver seat share the exclusive invitation lease.
        const { subjects } = await convergePlanEntitlement(collaborationId, "invite.collaboration", "pro");
        if (subjects.planId !== "pro") {
          throw new Error(`learner.collaboration requires an active Pro entitlement; ordinary billing read reports ${subjects.planId} (run converge with the invite.collaboration lease)`);
        }
      }
      const deviceRecipient = env.RESOLVED_MAESTRO_COLLAB_KIND;
      const derivedDeviceRecipient = deviceRecipient === "derived";
      const skipCleanup = verb === "cleanup" && !!deps.leaseStore && !cleanupHeldCollaboration;
      let deviceSession: Session | undefined;
      let clerkRecipient: { userId: string; door: string; pinned: boolean } | null = null;
      let invitationLearnerId = collaborationId;
      if (deviceRecipient && !skipCleanup) {
        if (!collabEmail || !collabPassword || !sameAddress(env.RESOLVED_MAESTRO_COLLAB_EMAIL, collabEmail) ||
            (verb !== "cleanup" && ((env.E2E_STAGING_COLLAB_EMAIL && !sameAddress(env.E2E_STAGING_COLLAB_EMAIL, collabEmail)) ||
             (env.E2E_STAGING_COLLAB_PASSWORD && env.E2E_STAGING_COLLAB_PASSWORD !== collabPassword)))) {
          throw new Error("device recipient credentials differ from the invitation lease");
        }
        if (derivedDeviceRecipient && !sameAddress(collabEmail, deriveDeviceCollabEmail(parentEmail))) {
          throw new Error("refusing to seed a recipient outside the dedicated device fixture address");
        }
        if (derivedDeviceRecipient && mutating) {
          if (!api.fixtures) throw new Error("verified device caregiver requires the staging identity fixture");
          await api.fixtures.seedAccount({ email: collabEmail, password: collabPassword, role: "CAREGIVER",
            name: "E2E Collaboration Caregiver", verifyEmail: true });
        }
        // Configured recipients are read-only here. Never reset their credentials,
        // change their role, or infer verification from possessing an invite.
        deviceSession = await api.family.tokenSession(collabEmail, collabPassword);
        if (!await api.family.verifiedInvitationRecipient(deviceSession, collabEmail)) {
          throw new Error("device invitation requires a matching, verified native recipient profile; verify the configured fixture email before leasing");
        }
      } else if (collabClerkTestRequested && verb !== "cleanup") {
        // D3: the recipient must be an EXISTING account that a Clerk test-mode
        // sign-in can reach. Every unmet condition refuses by name; nothing is
        // pinned, repaired or assumed here.
        if (!collabEmail || !collabPassword) {
          throw new Error("collab-recipient-credentials-missing: no collaboration recipient address or password is resolvable for the Clerk test recipient");
        }
        if (!collabEmail.includes(CLERK_TEST_SUBADDRESS)) {
          throw new Error(`collab-recipient-not-clerk-test-address: E2E_STAGING_COLLAB_CLERK_TEST=1 needs a ${CLERK_TEST_SUBADDRESS} recipient; the configured E2E_STAGING_COLLAB_EMAIL is not one`);
        }
        if (!api.fixtures?.clerkAccountPosture) {
          throw new Error("collab-recipient-posture-unreadable: the identity fixture read (clerk-state) is not wired, so the recipient's account and tenant door cannot be verified");
        }
        if (mutating) {
          try {
            await api.fixtures.seedAccount({ email: collabEmail, password: collabPassword, role: "CAREGIVER",
              name: "E2E Collaboration Caregiver", verifyEmail: true });
          } catch (err) {
            if (isRouteDark(err)) throw err;
            throw new Error(`collab-recipient-seed-refused: the identity fixture would not seed the recipient account (${err instanceof Error ? err.message : String(err)})`);
          }
        }
        let doorPinned = false;
        const posture = await api.fixtures.clerkAccountPosture(collabEmail);
        const holders = posture.users.filter((u) => !u.deactivated);
        if (holders.length === 0) {
          throw new Error("collab-recipient-account-missing: no active account holds the collaboration recipient address (run converge, which seeds it)");
        }
        if (holders.length > 1) {
          throw new Error(`collab-recipient-account-ambiguous: ${holders.length} active accounts hold the collaboration recipient address; a verified sign-in could not resolve to one`);
        }
        const doorOf = (read: typeof posture) => read.tenants.find((t) => t.id === holders[0].tenantId)?.authProvider ?? null;
        let door = doorOf(posture);
        // The one repair this branch makes: a recipient tenant still on the
        // `legacy` door is opened to `dual` when the controller is converging.
        // `dual` keeps the password door open, so no other fixture in that
        // tenant loses its sign-in. It never narrows a door (`clerk` is left
        // alone), never touches an unreadable tenant, and never runs on a
        // read-only verb. The door is read again after the pin and anything
        // that still refuses Clerk is refused by name below.
        if (mutating && door === "legacy" && api.fixtures.pinTenantDoor) {
          try {
            await api.fixtures.pinTenantDoor(collabEmail, "dual");
          } catch (err) {
            if (isRouteDark(err)) throw err;
            throw new Error(`collab-recipient-tenant-pin-refused: the identity fixture would not open the recipient's tenant door to dual (${err instanceof Error ? err.message : String(err)})`);
          }
          door = doorOf(await api.fixtures.clerkAccountPosture(collabEmail));
          doorPinned = true;
        }
        if (!door || !CLERK_ACCEPTING_DOORS.includes(door)) {
          throw new Error(`collab-recipient-tenant-refuses-clerk: the recipient's tenant door is ${door ?? "unset"}; a Clerk sign-in needs ${CLERK_ACCEPTING_DOORS.join(" or ")}, so acceptance under account entry v2 cannot be proven with this recipient`);
        }
        clerkRecipient = { userId: holders[0].userId, door, pinned: doorPinned };
      } else if (!deviceRecipient && mutating && collabEmail && collabPassword) {
        // O33: an account that signs in exists, so nothing is registered.
        // Account entry v2 answers every /api/auth/register 410
        // use_family_signup, so registering first would fail a recipient
        // that already exists.
        if (!(await api.family.tokenSignIn(collabEmail, collabPassword)).ok) {
          await api.family.register(collabEmail, collabPassword, "E2E Collab Invitee", "PARENT");
        }
      }
      // The rotation is bound to CAREGIVER invitations for the collaboration
      // address only (sameAddress: family-svc's trimmed/lowercased form) — an
      // open invitation of another relationship is never cancelled here.
      // An old derived recipient can still occupy the dedicated learner's one
      // caregiver seat. Never select cleanup targets from manifest data. Only
      // the default web fixture may rotate its previous Clerk subaddress.
      const formerAddresses = [
        ...(derivedDeviceRecipient || collabClerkTestRequested ? [deriveCollabEmail(parentEmail)] : []),
        ...(collabClerkTestRequested && !nonBlank(env.E2E_STAGING_COLLAB_EMAIL)
          ? [deriveEmail(parentEmail, `e2e-collab${CLERK_TEST_SUBADDRESS}`)] : []),
      ].filter((former) => !sameAddress(collabEmail, former) &&
        !otherFixtureAddresses.some((address) => sameAddress(address, former)));
      const formerCaregiver = (inv: InviteRecord) => inv.relationship === "caregiver" &&
        formerAddresses.some((former) => sameAddress(inv.recipientEmail, former));
      const invitationRows = await api.invites.list(session, collaborationId);
      const existing = invitationRows.filter(
        (inv) =>
          inv.status === "PENDING" &&
          (inv.relationship ?? "caregiver") === "caregiver" &&
          ((!deviceRecipient && !inv.recipientEmail) || sameAddress(inv.recipientEmail, collabEmail)),
      );
      const inTtl = (inv: InviteRecord): boolean =>
        !inv.expiresAt || Date.parse(inv.expiresAt) > now.getTime();
      const usable = existing.filter(inTtl);
      let action: FixtureEntry["action"] = "reused";
      let inviteRef: { id: string; publicRef?: string; expiresAt?: string } | null = usable[0] ?? null;
      let mintedTokenFp: string | null = null;
      let releasedGrants = 0;
      const unreleasedGrants: string[] = [];

      // Lease hygiene — the grant an EARLIER lease's acceptance produced for
      // the collaboration recipient blocks the next acceptance: family-svc
      // allows one active caregiver grant per holder and learner
      // (uniq_lag_active_relationship), so the journey's very first click
      // would read 409 policy.denied_duplicate_grant. Bound to E2E-issued
      // invitations addressed to the configured collaboration address, through
      // the grant each one records (`grantId`) — never a grant produced by
      // another address's invitation, never a grant no E2E invitation
      // produced. "Active" mirrors the index (PENDING/ACCEPTED/SUSPENDED); a
      // grant in any terminal state is skipped, never re-revoked. The parent's
      // own revoke route is the mechanism (idempotent on already-revoked /
      // gone). Per-grant failures are counted, not thrown: the caller decides
      // whether an unreleased grant blocks (a lease about to be offered would
      // 409 on acceptance) or is merely reported (cleanup). Runs only on the
      // verbs that prepare or release a lease; read-only verbs never mutate.
      const ACTIVE_GRANT_STATUSES = ["PENDING", "ACCEPTED", "SUSPENDED"];
      // Grants first, then one exact invitation read per active grant: the
      // learner's invitation listing is bounded to its newest rows, and every
      // lease adds rows, so the invitation behind a still-active grant can be
      // older than the window. The active caregiver grants are few (one per
      // holder), and `grantId` names the one invitation each came from.
      const releaseLeasedGrants = async (): Promise<void> => {
        if (!api.grants?.revoke || !collabEmail) return;
        const active = (await api.grants.list(session!, collaborationId))
          .filter((g) => g.relationship === "caregiver" && ACTIVE_GRANT_STATUSES.includes(g.status ?? "ACCEPTED"));
        const accepted: InviteRecord[] = [];
        for (const grant of active) {
          const producing = (await api.invites!.list(session!, collaborationId, { grantId: grant.id })).find(
            (inv) => inv.grantId === grant.id && inv.status === "ACCEPTED" && (!deviceRecipient || inv.relationship === "caregiver") && (
              sameAddress(inv.recipientEmail, collabEmail) ||
              formerCaregiver(inv)
            ),
          );
          if (producing) accepted.push(producing);
        }
        for (const inv of accepted) {
          try {
            await api.grants.revoke(session!, inv.grantId!);
            releasedGrants += 1;
            log(`[invite.collaboration_existing_account] revoked caregiver grant ${inv.grantId} left by an earlier lease (invitation ${inv.id})`);
          } catch (err) {
            unreleasedGrants.push(inv.grantId!);
            log(`[invite.collaboration_existing_account] caregiver grant ${inv.grantId} (invitation ${inv.id}) could not be released: ${err instanceof Error ? err.message : String(err)}`);
          }
        }
      };
      const hygieneDetail = (label = "left by earlier leases"): string =>
        (releasedGrants > 0 ? `; ${releasedGrants} caregiver grant(s) ${label} released` : "") +
        (unreleasedGrants.length > 0 ? `; ${unreleasedGrants.length} could NOT be released (${unreleasedGrants.join(", ")})` : "");
      /** Machine-readable hygiene outcome for the manifest entry (the summary and the next lane read it). */
      const hygieneIds = (): Record<string, string> => ({
        ...(releasedGrants > 0 ? { releasedGrants: String(releasedGrants) } : {}),
        ...(unreleasedGrants.length > 0 ? { unreleasedGrantIds: unreleasedGrants.join(",") } : {}),
      });

      const clearLegacyLease = async () => {
        // Hygiene FIRST: if a grant cannot be released the acceptance would
        // 409 anyway, and failing here leaves the previous pending lease
        // intact instead of cancelling it and then minting nothing.
        await releaseLeasedGrants();
        if (unreleasedGrants.length > 0) {
          throw new Error(`an active caregiver grant from an earlier lease could not be released (${unreleasedGrants.join(", ")}); the next acceptance would answer 409 policy.denied_duplicate_grant`);
        }
        const priorPending = invitationRows.filter((inv) => inv.status === "PENDING" && formerCaregiver(inv));
        for (const inv of [...existing, ...priorPending]) {
          await api.invites!.remove(session!, inv.id);
        }
      };

      const rotate = async () => {
        await clearLegacyLease();
        const fresh = await api.family.createCaregiverInvite(session!, collaborationId, collabEmail);
        mintedTokenFp = fingerprint(fresh.token);
        leaseSecret("invite.collaboration_existing_account", fresh.token);
        inviteRef = fresh;
        action = "renewed";
      };

      if (verb === "renew" && renewHolds && leaseBlocked !== null) {
        // Round four: this renew was asked to hold invite.collaboration and
        // could not (held elsewhere past the bounded wait, or no store).
        throw new Error(`blocked: renew could not take the ${COLLABORATION_RESOURCE} lease for lane ${lane} — ${leaseBlocked}`);
      }
      if (verb === "renew" && deps.leaseStore) {
        // S8: renew takes no lease of its own unless --lease-resources asks it to hold invite.collaboration, so a shard's rotation could
        // revoke the pending invitation another lane's flow is about to
        // accept. It rotates only while THIS lane (same --lane, same run)
        // holds invite.collaboration — the lease its preflight took for the
        // collaboration flow — read from the store, never assumed.
        const { record } = await deps.leaseStore.read(COLLABORATION_RESOURCE);
        const clock = (opts.now ?? (() => new Date()))();
        if (!mayActOnCollaboration(record, clock, session.tenantId ?? null)) {
          throw new Error(
            (laneBound
              ? `blocked: renew rotates the collaboration invitation only while lane ${lane} holds the ${COLLABORATION_RESOURCE} lease `
              : `blocked: renew without a lane rotates the collaboration invitation only while no other lane holds the ${COLLABORATION_RESOURCE} lease `) +
              (record && !isExpired(record, clock)
                ? `(held by ${record.owner})`
                : "(not held — run this lane's preflight with the collaboration flow's lease scope first)"),
          );
        }
      }
      if (deviceRecipient && !skipCleanup) {
        const journey = api.familyJourney;
        if (!journey || !deviceSession || !api.fixtures) {
          throw new Error("device invitation requires the verified family workspace and identity fixture APIs");
        }
        const source = await ensureDeviceInvitationIssuer({
          primary: session, collaborationLearnerId: collaborationId, parentEmail, parentPassword, recipient: deviceSession, recipientEmail: collabEmail, allowCreate: mutating,
        }, {
          journey, holders: api.fixtures.verifiedIssuerHolders, seedAccount: api.fixtures.seedAccount,
          tokenSession: api.family.tokenSession, verifiedProfile: api.family.verifiedInvitationRecipient,
        });
        invitationLearnerId = source.learnerId;
        const mode = verb === "cleanup" ? "cleanup" : (mutating || verb === "renew") ? "rotate" : "observe";
        // One-time legacy seat cleanup, restricted to this identity's invitation
        // and the explicitly migrated former device fixture on the original roster learner.
        if (mode !== "observe") await clearLegacyLease();
        const result = await deviceFamilyInvitation(journey, { issuer: source.session, learnerId: source.learnerId },
          deviceSession, collabEmail, mode);
        inviteRef = result;
        if (result?.token) {
          mintedTokenFp = fingerprint(result.token);
          leaseSecret("invite.collaboration_existing_account", result.token);
        }
        action = mode === "observe" ? "reused" : mode === "cleanup" ? "reset" : verb === "provision" ? "created" : "renewed";
      } else if (verb === "renew" || verb === "converge") {
        // Renew/converge ALWAYS re-lease: consumed/expired/held tokens are
        // replaced with a fresh one (deterministic invitation reset).
        await rotate();
      } else if (verb === "provision") {
        // A reused pending lease still needs a clean holder: an earlier
        // lease's grant would block ITS acceptance just the same.
        await releaseLeasedGrants();
        if (unreleasedGrants.length > 0) {
          throw new Error(`an active caregiver grant from an earlier lease could not be released (${unreleasedGrants.join(", ")}); the next acceptance would answer 409 policy.denied_duplicate_grant`);
        }
        if (!inviteRef) {
          const fresh = await api.family.createCaregiverInvite(session, collaborationId, collabEmail);
          mintedTokenFp = fingerprint(fresh.token);
          leaseSecret("invite.collaboration_existing_account", fresh.token);
          inviteRef = fresh;
          action = "created";
        }
      } else if (verb === "cleanup" && deps.leaseStore && !cleanupHeldCollaboration) {
        // S8: this run no longer (or never) held invite.collaboration, so a
        // pending invitation may be another lane's, about to be accepted.
        // Leave it; the next lease-holding converge rotates it.
        inviteRef = null;
        action = "reused";
      } else if (verb === "cleanup") {
        // Per-run artifact removal: pending invitations this controller
        // created, and the grant this lease's acceptance produced (so the next
        // lease — this lane's retry or another lane's — starts clean). A grant
        // that cannot be released is REPORTED here, not fatal: the next
        // lease-offering verb retries it and fails loudly if it still blocks.
        for (const inv of usable) {
          await api.invites.remove(session, inv.id);
        }
        await releaseLeasedGrants();
        inviteRef = null;
        action = "reset";
      }

      if (verb === "cleanup" && deps.leaseStore && !cleanupHeldCollaboration) {
        put(
          "invite.collaboration_existing_account",
          action,
          verified(
            `pending invitations left in place: this run did not hold the ${COLLABORATION_RESOURCE} lease at cleanup, so another lane may be ` +
              "about to accept one (the next lease-holding converge rotates them)",
          ),
        );
      } else if (verb === "cleanup") {
        put(
          "invite.collaboration_existing_account",
          action,
          verified(`pending per-run invitations revoked (lease released)${hygieneDetail("this lease produced")}`),
          hygieneIds(),
          { pendingInvitations: 0 },
        );
      } else if (inviteRef) {
        const entry: FixtureEntry = {
          alias: "invite.collaboration_existing_account",
          resolvedIds: {
            invitationId: inviteRef.id,
            learnerId: invitationLearnerId,
            ...(collabEmail ? { recipientEmail: collabEmail } : {}),
            ...(clerkRecipient ? { recipientUserId: clerkRecipient.userId, recipientClerkTestAddress: "true", recipientTenantDoor: clerkRecipient.door, ...(clerkRecipient.pinned ? { recipientTenantDoorOpened: "true" } : {}) } : {}),
            ...(inviteRef.publicRef ? { publicRef: inviteRef.publicRef } : {}),
            ...hygieneIds(),
          },
          expectedState: { relationship: "caregiver", lifecycle: "unconsumed", withinTtl: true,
            ...(deviceRecipient ? { source: "family", flow: "parent-caregiver", scope: "progress", recipientVerified: true } : { planId: "pro" }) },
          fingerprints: mintedTokenFp ? { MAESTRO_COLLAB_INVITE_TOKEN: mintedTokenFp } : {},
          verification: verified((deviceRecipient
            ? "active family invitation resolved by its verified recipient for the exact caregiver scope"
            : clerkRecipient
              ? `collaboration invitation PENDING, addressed to an existing account at a Clerk test address whose tenant door is ${clerkRecipient.door}, inside TTL`
              : "collaboration invitation PENDING, addressed to an existing account, inside TTL") + hygieneDetail()),
          action,
        };
        entries.set("invite.collaboration_existing_account", entry);
      } else {
        put("invite.collaboration_existing_account", "reused", failedV(`no unconsumed collaboration invitation inside TTL and verb=${verb} does not mint one (run provision or renew)`));
      }
    } catch (err) {
      put("invite.collaboration_existing_account", "reused", failedV(`collaboration-invite convergence errored: ${err instanceof Error ? err.message : String(err)}`));
    }
  }

  if (finishDeviceLeaseRelease) await finishDeviceLeaseRelease();

  // ── invite.identity_new_account (per-suite lease via the fixture mint) ─────
  diagAlias("invite.identity_new_account");
  // identity-svc POST /api/__test__/mint-invite, TTL from required-state.yaml
  // leases.inviteTtlMinutes; verified through the REAL preview route
  // (identity-svc GET /api/auth/invite/:token, reached via the BFF proxy).
  // The raw token is leased (--secrets-out) and fingerprinted — never
  // serialized.
  if (!api.fixtures) {
    fixturesDark("invite.identity_new_account");
  } else if (!sel("invite.identity_new_account")) {
    /* excluded by --only */
  } else if (!parentEmail) {
    put("invite.identity_new_account", "reused", failedV("blocked: parent email unavailable to derive a fresh recipient (E2E_STAGING_PARENT_EMAIL)"));
  } else {
    try {
      if (verb === "provision" || verb === "converge" ? !mayWrite("invite.identity_new_account") : false) {
        put("invite.identity_new_account", "reused", failedV("blocked: the invite.collaboration exclusive lease is required to mint the identity invitation on a seeding verb (this run does not hold it)"));
      } else if (verb === "provision" || verb === "renew" || verb === "converge") {
        const minted = await api.fixtures.mintInvite(deriveEmail(parentEmail, `new-${now.getTime()}`), state.inviteTtlMinutes);
        leaseSecret("invite.identity_new_account", minted.token);
        const preview = await api.fixtures.previewInvite(minted.token);
        if (preview.ok) {
          const entry: FixtureEntry = {
            alias: "invite.identity_new_account",
            resolvedIds: {
              ...(minted.publicRef ? { publicRef: minted.publicRef } : {}),
              recipientEmail: deriveEmail(parentEmail, `new-${now.getTime()}`),
            },
            expectedState: { lifecycle: "unconsumed", withinTtl: true, kind: minted.kind, ttlMinutes: state.inviteTtlMinutes },
            fingerprints: { MAESTRO_INVITE_TOKEN: fingerprint(minted.token) },
            verification: verified(`fresh new-account identity invitation minted (ttl ${state.inviteTtlMinutes}m); preview answers the identity-invite contract`),
            action: verb === "renew" || verb === "converge" ? "renewed" : "created",
          };
          entries.set("invite.identity_new_account", entry);
        } else {
          put("invite.identity_new_account", "created", failedV(`minted identity invite does not preview: ${preview.detail}`));
        }
      } else {
        put("invite.identity_new_account", "reused", failedV("per-suite token: only provision/renew mint one — a stored token is never verified as reusable"));
      }
    } catch (err) {
      put("invite.identity_new_account", "reused", failedV(darkOr(err, "identity-invite mint errored")));
    }
  }

  // ── resource.article (read-only content contract) ──────────────────────────
  diagAlias("resource.article");
  const resourceSlug = env.MAESTRO_RESOURCE_SLUG ?? DEFAULT_RESOURCE_SLUG;
  if (!api.resources) {
    put("resource.article", "reused", failedV("unimplemented-api: resources capability not wired (expected GET /api/parent/resources)"));
  } else if (!session) {
    put("resource.article", "reused", failedV("blocked: parent.primary session unavailable"));
  } else {
    try {
      const slugs = await api.resources.slugs(session);
      if (slugs.includes(resourceSlug)) {
        put("resource.article", "reused", verified("guide slug resolves through the resource read API"), { slug: resourceSlug }, { hasArticle: true });
      } else {
        put("resource.article", "reused", failedV(`slug "${resourceSlug}" not present in the resource catalog (deploy/content issue — the catalog is code-shipped)`), { slug: resourceSlug });
      }
    } catch (err) {
      put("resource.article", "reused", failedV(`resource read errored: ${err instanceof Error ? err.message : String(err)}`));
    }
  }

  // ── lesson.servable — a reviewed lesson is stocked for the next lesson start ──
  // Deploy — Staging #1269 to #1286: the web lane reported READY and the Focus
  // journeys then failed in their setup, because the generated lesson they
  // open was refused (generation deadline, red-team review, objective drift).
  // No alias covered "learner.alpha can open a lesson with this tutor". This
  // one reads the learner's reserve of REVIEWED lessons for the lesson tutor.
  // Below the floor, a mutating verb that holds the progress lease opens one
  // lesson through the ordinary prepare (which asks learning-svc to refill the
  // reserve for exactly that plan, whether it serves or refuses) and waits for
  // the reserve to reach the floor. Nothing is bypassed: a reserve row exists
  // only after the served-lesson gate passed it at fill time, and the same
  // gate judges it again when a journey opens it. It runs AFTER
  // session.completed_alpha, whose completion can move the learner's plan.
  // The lesson it opens is left in flight, so the plan it stocked is the plan
  // the journey's own start asks for.
  diagAlias("lesson.servable");
  if (!sel("lesson.servable")) {
    /* excluded by --only */
  } else if (!session || !alphaId) {
    put("lesson.servable", "reused", failedV("blocked: parent.primary session or learner.alpha unresolved"));
  } else if (!api.fixtures?.lessonReserveDepth) {
    put("lesson.servable", "reused", failedV(api.fixtures ? "lesson reserve depth fixture read not wired" : fixturesAbsentDetail));
  } else {
    const tutorSlug = canonical.lessonTutor?.slug ?? "nova";
    try {
      let depth = await api.fixtures.lessonReserveDepth({ learnerId: alphaId, tutorSlug });
      let action: FixtureEntry["action"] = "reused";
      let lastRefusal: string | null = null;
      let prepareSessionNotAbandoned = false;
      let rejectionsSince: string | null = null;
      if (depth.claimable < LESSON_SERVABLE_FLOOR && mutating && mayWrite("lesson.servable") && api.lessonShell) {
        action = "reset";
        rejectionsSince = new Date().toISOString();
        try {
          // The hosted test bridge checks the learner's third_party_ai consent
          // before serving, as session.completed_alpha's own start does.
          if (api.family.thirdPartyAiConsentActive && api.family.grantThirdPartyAiConsent) {
            if (!(await api.family.thirdPartyAiConsentActive(session, alphaId))) {
              await api.family.grantThirdPartyAiConsent(session, alphaId, `staging-fixture-controller:${opts.namespace}:lesson-servable`);
            }
          }
          const prepared = await api.lessonShell.prepare(session, { learnerId: alphaId, tutorSlug, mode: "lesson", startFresh: true });
          if (prepared.sessionId && api.lessonShell.abandon) {
            try {
              prepareSessionNotAbandoned = !(await api.lessonShell.abandon(session, prepared.sessionId)).ok;
            } catch {
              prepareSessionNotAbandoned = true;
            }
          }
        } catch (err) {
          // A refusal still asks for a refill of the plan it refused, so the
          // wait below is not skipped; the refusal is reported if it fails.
          lastRefusal = lessonStartRefusal(err);
        }
        depth = await api.fixtures.lessonReserveDepth({
          learnerId: alphaId,
          tutorSlug,
          atLeast: LESSON_SERVABLE_FLOOR,
          waitSeconds: LESSON_SERVABLE_WAIT_SECONDS,
          ...(rejectionsSince ? { rejectionsSince } : {}),
        });
      }
      const { claimable, readyTotal } = depth;
      const cell = depth.objectiveId ? ` (objective ${depth.objectiveId})` : "";
      const counts = { claimable, readyTotal, readyLessons: claimable };
      const mismatch = Object.entries(depth.mismatch ?? {}).map(([reason, count]) => `${reason}=${count}`).join(", ");
      const mismatchDetail = mismatch ? ` Mismatch counts: ${mismatch}.` : "";
      const prepareAbandonDetail = prepareSessionNotAbandoned ? " Prepare session NOT abandoned." : "";
      if (claimable >= LESSON_SERVABLE_FLOOR) {
        put(
          "lesson.servable",
          action,
          verified(
            `${claimable} reviewed lesson(s) learner.alpha's next lesson start for tutor "${tutorSlug}"${cell} can claim ` +
              `(floor ${LESSON_SERVABLE_FLOOR}; ${readyTotal} ready in the reserve)${prepareAbandonDetail}`,
          ),
          { tutorSlug, learnerId: alphaId },
          counts,
        );
      } else {
        const why =
          action === "reset"
            ? `after one lesson start and a ${LESSON_SERVABLE_WAIT_SECONDS}s wait; last refusal: ${lastRefusal ?? "none (the lesson start served)"}` +
              (rejectionsSince && depth.recentRejections
                ? `; red-team rejections in the tenant since the start: ${depth.recentRejections.length}` +
                  (depth.recentRejections.length
                    ? ` (${rejectionCodeSummary(depth.recentRejections)}; quotes in journey-fixture-diagnostics.json reserveRejections)`
                    : " (a cached rejection stored before the start is not listed)")
                : "")
            : mutating
              ? "learner.alpha.progress lease is not held, so no refill was requested"
              : `verb=${verb} does not request a refill (run converge or provision)`;
        const probe = depth.probe && depth.probe !== "reserve_depth" ? ` learning-svc could not plan the current cell (${depth.probe}).` : "";
        put(
          "lesson.servable",
          action,
          failedV(
            `learner.alpha's next lesson start for tutor "${tutorSlug}"${cell} can claim ${claimable} reviewed lesson(s), below the floor of ` +
              `${LESSON_SERVABLE_FLOOR} (${readyTotal} ready in the reserve, the rest for other cells); ${why}.${probe}${mismatchDetail} ` +
              "A journey that opens a lesson would depend on a live generation and its review. " +
              `This is the lesson pipeline's outcome, not the journey's.${prepareAbandonDetail}`,
          ),
          { tutorSlug, learnerId: alphaId },
          counts,
        );
      }
  } catch (err) {
    put("lesson.servable", "reused", failedV(`lesson reserve depth read errored: ${err instanceof Error ? err.message : String(err)}`));
  }
  }

  // ── lesson.pinned_alpha — reviewed generated content for learner.alpha ─────
  // Runs after lesson.servable so the cell's ordinary prepare and served gate
  // are already qualified. The fixture route itself re-arms only by abandoning
  // in-flight sessions and reviews every pinned copy before inserting it.
  diagAlias("lesson.pinned_alpha");
  if (!sel("lesson.pinned_alpha")) {
    /* excluded by --only */
  } else if (!session || !alphaId) {
    put("lesson.pinned_alpha", "reused", failedV("blocked: parent.primary session or learner.alpha unresolved"));
  } else if (!api.fixtures?.lessonPinnedAlpha) {
    put("lesson.pinned_alpha", "reused", failedV(api.fixtures ? "pinned-alpha fixture route not wired" : fixturesAbsentDetail));
  } else {
    const tutorSlug = canonical.lessonTutor?.slug ?? "nova";
    try {
      let pinned: LessonPinnedAlpha | null = null;
      let depth: LessonReserveDepth | null = null;
      let action: FixtureEntry["action"] = "reused";
      if (mutating && mayWrite("lesson.pinned_alpha")) {
        action = "reset";
        pinned = await api.fixtures.lessonPinnedAlpha({
          learnerId: alphaId,
          tutorSlug,
          expectObjectivePrefix: "ccss-math.4.NF.",
        });
      } else if (api.fixtures.lessonReserveDepth) {
        depth = await api.fixtures.lessonReserveDepth({ learnerId: alphaId, tutorSlug });
      }
      const claimable = pinned?.claimable ?? depth?.claimable ?? 0;
      const objectiveId = pinned?.objectiveId ?? depth?.objectiveId ?? null;
      const cell = objectiveId ? ` (objective ${objectiveId})` : "";
      const mismatch = Object.entries(pinned?.mismatch ?? depth?.mismatch ?? {}).map(([reason, count]) => `${reason}=${count}`).join(", ");
      const mismatchDetail = mismatch ? ` Mismatch counts: ${mismatch}.` : "";
      if (pinned?.status === "reserve_pinned" && claimable >= LESSON_SERVABLE_FLOOR) {
        const hashPrefix = pinned.contentHash?.slice(0, 12) ?? "unknown";
        put(
          "lesson.pinned_alpha",
          action,
          verified(
            `${claimable} reviewed lesson(s) are claimable for learner.alpha's next lesson start for tutor "${tutorSlug}"${cell} ` +
              `(content ${hashPrefix}…, floor ${LESSON_SERVABLE_FLOOR}; stocked ${pinned.stocked ?? 0}, reused ${pinned.reused === true})`,
          ),
          { tutorSlug, learnerId: alphaId },
          { claimable, objectiveId: objectiveId ?? "" },
        );
      } else if (!pinned && depth && claimable >= LESSON_SERVABLE_FLOOR) {
        put(
          "lesson.pinned_alpha",
          "reused",
          verified(
            `${claimable} reviewed lesson(s) are claimable for learner.alpha's next lesson start for tutor "${tutorSlug}"${cell}; ` +
              "the pinned-alpha write route was not called on a read-only or unleased verb",
          ),
          { tutorSlug, learnerId: alphaId },
          { claimable, objectiveId: objectiveId ?? "" },
        );
      } else {
        const refusalCodes = pinned?.refusalCodes?.length ? ` refusalCodes=${pinned.refusalCodes.join(",")}.` : "";
        const errorCode = pinned?.error === "objective_drift"
          ? ` objective_drift${cell}; expected prefix ccss-math.4.NF.`
          : pinned?.error
            ? ` ${pinned.error}.`
            : "";
        const why = pinned
          ? "the pinned-alpha route refused"
          : mutating
            ? "the learner.alpha.progress lease is not held, so no pinned-alpha write was requested"
            : `verb=${verb} does not request a pinned-alpha write`;
        put(
          "lesson.pinned_alpha",
          action,
          failedV(
            `learner.alpha's next lesson start for tutor "${tutorSlug}"${cell} can claim ${claimable} reviewed lesson(s), below the floor of ` +
              `${LESSON_SERVABLE_FLOOR}; ${why}.${errorCode}${refusalCodes}${mismatchDetail}`,
          ),
          { tutorSlug, learnerId: alphaId },
          { claimable, objectiveId: objectiveId ?? "" },
        );
      }
    } catch (err) {
      put("lesson.pinned_alpha", "reused", failedV(`pinned-alpha fixture errored: ${err instanceof Error ? err.message : String(err)}`));
    }
  }

  // ── billing.catalog / billing.pro_upgrade_subject ──────────────────────────
  // ── focus.entitlement — real contract projection + ordinary parent read ────
  diagAlias("focus.entitlement");
  if (!sel("focus.entitlement")) {
    /* excluded by --only */
  } else if (!session || !alphaId) {
    put("focus.entitlement", "reused", failedV("blocked: parent.primary session or learner.alpha unresolved"));
  } else if (!api.fixtures?.focusEntitlement) {
    put("focus.entitlement", "reused", failedV(api.fixtures ? "focus entitlement fixture op not wired" : fixturesAbsentDetail));
  } else {
    try {
      let action: FixtureEntry["action"] = "reused";
      let observed = await api.family.focusEntitlement(session, alphaId);
      if (!observed.granted && convergesMutable && mayWrite("focus.entitlement")) {
        await api.fixtures.focusEntitlement({ learnerId: alphaId });
        observed = await api.family.focusEntitlement(session, alphaId);
        action = "created";
      }
      const focusState: Record<string, string | boolean> = { granted: observed.granted, decision: observed.decision };
      if (observed.source !== null) focusState.source = observed.source;
      if (!observed.granted) {
        put("focus.entitlement", action, failedV(`ordinary parent Focus entitlement read is not granted (${observed.decision})`), { learnerId: alphaId }, focusState);
      } else {
        put(
          "focus.entitlement",
          action,
          verified("ordinary parent Focus entitlement read reports granted"),
          { learnerId: alphaId },
          focusState,
        );
      }
    } catch (err) {
      put("focus.entitlement", "reused", failedV(`Focus entitlement convergence errored: ${err instanceof Error ? err.message : String(err)}`));
    }
  }

  /**
   * Prove the contract's lesson tutor (`canonical.lessonTutor`) has content
   * QUALIFIED for the lesson learner's level, through the same two reads the
   * app makes before it enables a tutor card's start button: the family
   * learner detail (the gradeBand the app sends) and tutor-svc's effective
   * availability for that tutor at that band. `available` and
   * `starter_floor_only` start a lesson; `unavailable` / `unsupported_band`
   * render the fail-closed "still being checked" gate. Reported as the
   * `lesson-tutor.content-qualified` postcondition; the caller fails the
   * alias that publishes MAESTRO_LESSON_TUTOR_SLUG when this is false.
   */
  const verifyLessonTutorContent = async (): Promise<{ ok: boolean; detail: string }> => {
    const lt = canonical.lessonTutor;
    if (!lt) return { ok: true, detail: "" };
    const fail = (detail: string) => {
      postcondition("lesson-tutor.content-qualified", false, detail);
      return { ok: false, detail };
    };
    const learnerId =
      lt.learner === "learner.alpha" ? alphaId : (entries.get(lt.learner as FixtureAlias)?.resolvedIds.learnerId ?? "");
    if (!session || !learnerId) return fail(`blocked: ${lt.learner} unresolved (its learner id is unknown this run)`);
    if (!api.tutors) {
      return fail(
        `unimplemented-api: tutor availability read not wired (expected GET /api/tutors/:key/availability and the family learner detail via the BFF) — ` +
          `cannot prove "${lt.slug}" has content for ${lt.learner}'s level`,
      );
    }
    let gradeBand: string | null;
    try {
      gradeBand = await api.tutors.learnerGradeBand(session, learnerId);
    } catch (err) {
      return fail(`learner detail read for ${lt.learner} errored: ${err instanceof Error ? err.message : String(err)}`);
    }
    let content: { state: string; sources: string[] };
    try {
      content = (await api.tutors.availability(session, { tutorKey: lt.slug, learnerId, gradeBand })).content;
    } catch (err) {
      return fail(`availability read for tutor "${lt.slug}" errored: ${err instanceof Error ? err.message : String(err)}`);
    }
    const bandLabel = gradeBand ?? "(no gradeBand on the learner)";
    if (content.state === "available" || content.state === "starter_floor_only") {
      const detail =
        `tutor "${lt.slug}" content is ${content.state} for ${lt.learner} at gradeBand ${bandLabel} ` +
        `(sources: ${content.sources.join(", ") || "none"}) — the Tutors card can start a lesson`;
      postcondition("lesson-tutor.content-qualified", true, detail);
      return { ok: true, detail };
    }
    return fail(
      `tutor "${lt.slug}" reports content.state=${content.state} for ${lt.learner} at gradeBand ${bandLabel} — ` +
        `the Tutors card renders "Lessons for your level are still being checked" and learner-lesson-complete can never reach lesson-root-welcome. ` +
        `Publish a reviewed ${lt.slug} content pack covering that band (CMS) or add a seeded pack for it; the seed registry is the honest floor ` +
        `(packages/content-pack/src/seeds: Nova/math packs exist for PreK, K, 1 and 2 only). Changing the app gate or the flow is not a fix.`,
    );
  };

  // ── billing.catalog / billing.pro_upgrade_subject ──────────────────────────
  diagAlias("billing.pro_upgrade_subject");
  // Converged BEFORE the care-team relationships (final delta gaps B+C): the
  // learner-team therapist invitation is SEAT-GATED by learner.alpha's
  // canonical plan (Free ships zero therapist seats), so the non-chargeable
  // Pro entitlement must be live first.
  const subjectName = (o: SubjectOption): string => o.name || o.id;
  if (!api.billing) {
    put("billing.catalog", "reused", failedV("unimplemented-api: billing capability not wired (expected billing-svc GET /api/billing/plans via the BFF)"));
    put("billing.pro_upgrade_subject", "reused", failedV("unimplemented-api: billing capability not wired (expected GET/PUT /api/billing/learners/:id/subjects)"));
  } else if (!session) {
    put("billing.catalog", "reused", failedV("blocked: parent.primary session unavailable"));
    put("billing.pro_upgrade_subject", "reused", failedV("blocked: parent.primary session unavailable"));
  } else {
    try {
      const ids = await api.billing.planIds(session);
      const missing = PLAN_IDS.filter((p) => !ids.includes(p));
      if (missing.length === 0) {
        put("billing.catalog", "reused", verified("plan catalog returns free/pro/premium (identity by id, not copy)"), {}, { planIds: PLAN_IDS.join(",") });
      } else {
        put("billing.catalog", "reused", failedV(`plan catalog missing ids: ${missing.join(", ")}`), {}, { planIds: ids.join(",") });
      }
    } catch (err) {
      put("billing.catalog", "reused", failedV(`plan catalog read errored: ${err instanceof Error ? err.message : String(err)}`));
    }
    if (!alphaId) {
      put("billing.pro_upgrade_subject", "reused", failedV("blocked: learner.alpha unresolved"));
    } else {
      try {
        let sub = await api.billing.subjects(session, alphaId);
        let action: FixtureEntry["action"] = "reused";
        // BEFORE snapshot of the one piece of state a device flow rewrites.
        observe("entitlement", { planId: sub.planId });
        // The canonical hash projects the CONTRACT ids (sorted), so the
        // observed snapshot uses ids too — comparing name to id would
        // diverge on every selected subject. Only lanes that selected this
        // alias observe the component at all: lanes are gated on state they
        // select and lease, so a non-selecting lane must not pin
        // state.converged on a selection it cannot write.
        if (sel("billing.pro_upgrade_subject")) {
          observe("subjectSelection", { selected: sub.selected.map((o) => o.id).sort() });
        }

        // 1. ENTITLEMENT: the subjects surface only exists on an ACTIVE Pro
        //    plan. When the ordinary read reports anything else, converge the
        //    non-chargeable staging entitlement in BOTH stores (canonical
        //    family/billing assignment + web-local mirror), then RE-READ the
        //    ordinary API — never assume, never fake the read.
        const wantPlan = canonical.entitlement.planId;
        if (
          sub.planId !== wantPlan &&
          convergesMutable &&
          sel("billing.pro_upgrade_subject") &&
          holdsResource("tenant.entitlements")
        ) {
          if (!api.fixtures?.proEntitlement || !api.fixtures?.proEntitlementLocal) {
            put(
              "billing.pro_upgrade_subject",
              "reused",
              failedV(
                api.fixtures
                  ? "pro-entitlement fixture ops not wired (expected family-svc + web POST /api/__test__/pro-entitlement) — update the live CLI"
                  : fixturesAbsentDetail,
              ),
              {},
              { planId: sub.planId },
            );
            throw null; // handled — skip the shared catch's generic detail
          }
          await api.fixtures.proEntitlement({ learnerId: alphaId, planId: "pro" });
          await api.fixtures.proEntitlementLocal({ learnerId: alphaId, planId: "pro" });
          sub = await api.billing.subjects(session, alphaId);
          action = "created";
          log(`[billing.pro_upgrade_subject] entitlement converged — ordinary read now reports planId=${sub.planId}`);
        }
        if (sub.planId !== wantPlan) {
          // Observed AFTER the convergence attempt: this run may well have
          // written, and the AFTER snapshot must describe what the ordinary
          // read reports now, not what it reported before the write.
          observe("entitlement", { planId: sub.planId });
          postcondition(
            "entitlement.exact",
            false,
            `learner.alpha reports planId=${sub.planId}, contract requires ${wantPlan} (non-chargeable staging entitlement)`,
          );
          put(
            "billing.pro_upgrade_subject",
            action,
            failedV(
              convergesMutable && sel("billing.pro_upgrade_subject")
                ? `entitlement converged but the ordinary subjects read still reports planId=${sub.planId} — the live plan assignment did not take effect`
                : `learner.alpha is on planId=${sub.planId} (subject selection needs an ACTIVE ${wantPlan} plan) and verb=${verb} does not converge the entitlement (run provision, preflight, or converge)`,
            ),
            {},
            { planId: sub.planId },
          );
        } else {
          postcondition("entitlement.exact", true, `learner.alpha holds the non-chargeable ${wantPlan} entitlement (ordinary billing read)`);
          // 2. SUBJECT SELECTION — the ONE mutable fixture, converged to an
          //    EXACT set rather than nudged. Only lanes that selected the
          //    alias evaluate it: lanes are gated on the state they select
          //    and lease, never on mutable state they neither consume nor
          //    hold the subjects lease for.
          if (sel("billing.pro_upgrade_subject")) {
          //
          //    The old code only deselected the PREFERRED subject when it
          //    happened to be selected. That left every OTHER selection a
          //    device flow had made in place, and it ran only on the shared
          //    seeding verbs — so an Android run that saved a subject and died
          //    before its revert step handed that state straight to iOS. The
          //    canonical set (`canonical.subjectSelection.selectedSubjectIds`,
          //    empty by default) is now written whenever the live selection
          //    differs, on every verb that re-arms mutable state — including
          //    `preflight`, which runs seconds before the flow on EACH
          //    platform. The flow therefore always starts with the intended
          //    subject unselected, on Android and on iOS, in every shard and
          //    on every rerun.
          //
          //    MAESTRO_PRO_SUBJECT is a display NAME (the flow taps it); the
          //    write API takes ids — match either, case-insensitively.
          const preferred = (env.MAESTRO_PRO_SUBJECT ?? "").trim().toLowerCase();
          const matches = (o: SubjectOption): boolean =>
            preferred.length > 0 && (o.id.toLowerCase() === preferred || o.name.toLowerCase() === preferred);
          const wanted = canonical.subjectSelection.selectedSubjectIds.map((v) => v.trim().toLowerCase());
          const isWanted = (o: SubjectOption): boolean =>
            wanted.includes(o.id.toLowerCase()) || wanted.includes(o.name.toLowerCase());
          const desiredIds = sub.selectable.filter(isWanted).map((o) => o.id);
          const liveIds = sub.selected.map((o) => o.id);
          const differs =
            liveIds.length !== desiredIds.length || liveIds.some((id) => !desiredIds.includes(id));
          const mayResetSubjects =
            convergesMutable && sel("billing.pro_upgrade_subject") && holdsResource("subjects:learner.alpha");
          if (differs && mayResetSubjects) {
            await api.billing.putSubjects(session, alphaId, desiredIds);
            sub = await api.billing.subjects(session, alphaId);
            subjectReport.reset = true;
            if (action === "reused") action = "reset";
            log(
              `[billing.pro_upgrade_subject] subject selection reset to the canonical set ` +
                `[${desiredIds.join(", ") || "(none selected)"}] — was [${liveIds.join(", ") || "(none)"}]`,
            );
          }

          const selectedIds = new Set(sub.selected.map((o) => o.id));
          const candidates = sub.selectable.filter((o) => !selectedIds.has(o.id));

          // THE TARGET IS THE CONFIGURED SUBJECT when one is configured — the
          // exact subject the flow taps. Falling back to "any unselected one"
          // whenever the configured subject happened to be SELECTED was how the
          // check made itself unfalsifiable: `target` came from `candidates`,
          // which is by definition the unselected set, so `targetUnselected`
          // could never be false. Worse, the silent retarget then published a
          // DIFFERENT subject into resolvedEnv than the flow would tap.
          const configured = preferred.length > 0
            ? [...sub.selectable, ...sub.selected].find(matches) ?? null
            : null;
          const target = configured ?? candidates[0] ?? null;

          // The contract's own equality check, re-read from the ordinary API.
          const finalIds = sub.selected.map((o) => o.id);
          const selectionExact =
            finalIds.length === desiredIds.length && finalIds.every((id) => desiredIds.includes(id));
          // Falsifiable: when MAESTRO_PRO_SUBJECT names a subject that is
          // currently SELECTED, this is false and the lane stops.
          const targetUnselected = target !== null && !selectedIds.has(target.id);
          const configuredMissing = preferred.length > 0 && configured === null;

          evaluatedReports.subjectSelection = true;
          subjectReport.planId = sub.planId;
          subjectReport.selected = sub.selected.map(subjectName).sort();
          subjectReport.targetSubject = target ? subjectName(target) : undefined;
          subjectReport.targetUnselected = targetUnselected;
          observe("subjectSelection", { selected: sub.selected.map((o) => o.id).sort() });
          observe("entitlement", { planId: sub.planId });

          postcondition(
            "subject-selection.exact",
            selectionExact,
            selectionExact
              ? `selected set matches the contract exactly [${subjectReport.selected.join(", ") || "(none selected)"}]` +
                (subjectReport.reset ? " (re-armed this run)" : "")
              : `selected set [${subjectReport.selected.join(", ") || "(none)"}] ≠ contract ` +
                `[${canonical.subjectSelection.selectedSubjectIds.join(", ") || "(none)"}]` +
                (mayResetSubjects
                  ? " — the subjects write did not take effect"
                  : !convergesMutable
                    ? ` — verb=${verb} does not re-arm mutable state (run preflight, reset, or converge)`
                    : " — this lane does not hold the subject lease (subjects:learner.alpha), so nothing was written"),
          );
          postcondition(
            "subject-selection.target-unselected",
            targetUnselected && !configuredMissing && canonical.subjectSelection.targetUnselected,
            configuredMissing
              ? `the configured subject "${env.MAESTRO_PRO_SUBJECT}" is not in this deploy's eligible catalogue ` +
                `[${sub.selectable.map(subjectName).join(", ") || "(empty)"}] — the flow would tap a chip that does not render`
              : targetUnselected
                ? `"${subjectName(target!)}" is eligible and UNSELECTED — the Pro subject-selection flow can start` +
                  (configured ? " (this is the exact subject the flow taps)" : " (no subject configured; first eligible one reported)")
                : target === null
                  ? "no eligible Pro subject exists at all — the flow has nothing to tap"
                  : `"${subjectName(target)}" is already SELECTED: the flow would open with its target chosen ` +
                    "(a previous platform's mutation inherited, or this run could not re-arm it)",
          );

          if (target && selectionExact && targetUnselected && !configuredMissing) {
            put(
              "billing.pro_upgrade_subject",
              action,
              verified(
                `subject "${subjectName(target)}" reads eligible and unselected on an ACTIVE Pro plan; ` +
                  `selection matches the canonical set exactly (ordinary subjects read)`,
              ),
              { subject: subjectName(target), subjectId: target.id },
              {
                eligible: true,
                selected: false,
                planId: "pro",
                selectionExact: true,
                selectionReset: subjectReport.reset,
              },
            );
          } else {
            put(
              "billing.pro_upgrade_subject",
              action,
              failedV(
                target || configuredMissing
                  ? `subject selection did not converge: ${postconditions.filter((pc) => pc.status === "fail" && pc.name.startsWith("subject-selection.")).map((pc) => pc.detail).join("; ")}`
                  : "no eligible Pro subject exists to select (none selectable on this plan)",
              ),
              target ? { subject: subjectName(target), subjectId: target.id } : {},
              { selectableCount: sub.selectable.length, selectedCount: sub.selected.length, planId: sub.planId },
            );
          }
          }
        }
      } catch (err) {
        if (err !== null) {
          put("billing.pro_upgrade_subject", "reused", failedV(darkOr(err, "pro-subject convergence errored")));
        }
      }
    }
  }

  // ── lesson_tutor.content_qualified — the contract's lesson tutor can START ──
  // The Tutors card gates "start" on tutor-svc's effective availability (D02):
  // `content.state: "unavailable"` renders "Lessons for your level are still
  // being checked", the gate learner-lesson-complete died behind in
  // exact-release run 41819158346 (every seeded Nova pack is PreK–2;
  // learner.alpha is grades 3–5). Read with the learner's own gradeBand exactly
  // as the app sends it; an unqualified tutor fails HERE, before a simulator
  // boots, with the reason in the manifest. This is its OWN alias, selected by
  // the alias↔env bridge only for lanes whose flows read
  // MAESTRO_LESSON_TUTOR_SLUG (the lesson journeys): the deploy's web
  // convergence subset selects billing.pro_upgrade_subject for the Pro
  // subject-selection journey and must never inherit a lesson-content gap
  // (Deploy #1095, run 41894826937, failed journey-evidence exactly that way).
  diagAlias("lesson_tutor.content_qualified");
  if (sel("lesson_tutor.content_qualified")) {
    const lt = canonical.lessonTutor;
    if (!lt) {
      put(
        "lesson_tutor.content_qualified",
        "reused",
        failedV("blocked: required-state.yaml names no canonical.lessonTutor — there is no tutor slug to publish"),
      );
    } else if (entries.get("billing.pro_upgrade_subject")?.verification.status !== "verified") {
      put(
        "lesson_tutor.content_qualified",
        "reused",
        failedV(
          "blocked: billing.pro_upgrade_subject must verify before the lesson tutor content check " +
            "(the Pro entitlement is what unlocks the tutor the flow taps)",
        ),
      );
    } else {
      const content = await verifyLessonTutorContent();
      const lessonLearnerId =
        lt.learner === "learner.alpha" ? alphaId : entries.get(lt.learner as FixtureAlias)?.resolvedIds.learnerId;
      put(
        "lesson_tutor.content_qualified",
        "reused",
        content.ok ? verified(content.detail) : failedV(content.detail),
        { tutorSlug: lt.slug, ...(lessonLearnerId ? { learnerId: lessonLearnerId } : {}) },
        { contentQualified: content.ok, learner: lt.learner },
      );
    }
  }

  // ── learner.alpha.entry_check — NO music entry-check session at lane start ──
  // A completed check hides the cadence offer forever and an abandoned open
  // session resumes instead of offering (run 39122462025), so the contract is
  // "no session at all". Verify observes without re-arming; a mutating lane
  // must hold the entry-check lease before evaluating or repairing it.
  diagAlias("learner.alpha.entry_check");
  if (!sel("learner.alpha.entry_check")) {
    /* excluded by --only */
  } else if (verb !== "verify" && !holdsResource("learner.alpha.entry_check")) {
    put("learner.alpha.entry_check", "reused", failedV("blocked: learner.alpha.entry_check exclusive lease is required to evaluate or re-arm this lane"));
  } else if (!session || !alphaId) {
    put("learner.alpha.entry_check", "reused", failedV("blocked: parent.primary session or learner.alpha unresolved"));
  } else if (!api.learning?.adaptiveDomains) {
    put(
      "learner.alpha.entry_check",
      "reused",
      failedV("unimplemented-api: adaptive domains read not wired (GET /api/learning/learners/:id/adaptive/domains via the BFF)"),
    );
  } else {
    try {
      let action: FixtureEntry["action"] = "reused";
      const musicEntryCheck = async (): Promise<{ available: boolean; status: string | null; sessionId: string | null } | null> => {
        const read = await api.learning!.adaptiveDomains(session, alphaId);
        return read.domains.find((d) => d.tutorSlug === "cadence")?.entryCheck ?? null;
      };
      let entryCheck = await musicEntryCheck();
      if (entryCheck?.available !== true) {
        throw new Error("Cadence Music entry-check policy is missing or unavailable in the ordinary domain read");
      }
      if (entryCheck?.sessionId && convergesMutable) {
        if (!api.fixtures?.entryCheckReset) {
          throw new Error("entry-check reset fixture op is not wired (learning-svc POST /api/__test__/entry-check-reset)");
        }
        await api.fixtures.entryCheckReset({ learnerId: alphaId, domain: "music", tenantId: session.tenantId });
        // RE-READ through the ordinary endpoint — the fixture response is
        // never trusted; the postcondition verifies the session is gone.
        entryCheck = await musicEntryCheck();
        action = "created";
      }
      const offerable = entryCheck?.available === true && entryCheck.sessionId === null && entryCheck.status === null;
      postcondition(
        "entry-check.offerable",
        offerable,
        offerable
          ? "learner.alpha has no music entry-check session — the cadence preview offers a fresh check"
          : `Cadence must expose an available Music check with sessionId=null and status=null; observed available=${entryCheck?.available}, sessionId=${entryCheck?.sessionId}, status=${entryCheck?.status} — ` +
              (convergesMutable
                ? "the ordinary domain read did not confirm a fresh offer"
                : `verb "${verb}" does not re-arm mutable fixture state, so the session stays`),
      );
      if (offerable) {
        put(
          "learner.alpha.entry_check",
          action,
          verified(
            `learner.alpha has no music entry-check session${action === "created" ? " — reset cleared the leftover session" : ""} (ordinary adaptive-domains read)`,
          ),
          { learnerId: alphaId },
          { sessionReset: action === "created" },
        );
      } else {
        put(
          "learner.alpha.entry_check",
          action,
          failedV("ordinary Cadence domain read did not confirm an available Music check with no session"),
          { learnerId: alphaId },
        );
      }
    } catch (err) {
      if (err !== null) {
        put(
          "learner.alpha.entry_check",
          "reused",
          failedV(
            isRouteDark(err)
              ? `fixture route POST /api/__test__/entry-check-reset not deployed on staging (${err.message})`
              : `entry-check convergence errored: ${err instanceof Error ? err.message : String(err)}`,
          ),
        );
      }
    }
  }

  // ── care-team.beta.teacher-seat — Premium entitlement + genuinely free seat ────
  diagAlias("care-team.beta.teacher-seat");
  if (!sel("care-team.beta.teacher-seat")) {
    /* excluded by --only */
  } else if (!session || !betaId) {
    put("care-team.beta.teacher-seat", "reused", failedV("blocked: parent.primary session or learner.beta unresolved"));
  } else if (!api.billing || !api.team?.entitlements || !api.team.careMembers || !api.team.revokeCareMember) {
    put("care-team.beta.teacher-seat", "reused", failedV("ordinary billing subjects, team members, seat entitlements, and member removal routes must all be wired"));
  } else {
    try {
      let action: FixtureEntry["action"] = "reused";
      const { subjects, repaired } = await convergePlanEntitlement(betaId, "tenant.entitlements", "premium");
      if (repaired) action = "created";
      const hasPremium = subjects.planId === "premium";
      postcondition(
        "beta.entitlement.exact",
        hasPremium,
        hasPremium
          ? "learner.beta holds the non-chargeable Premium entitlement (ordinary billing subjects read)"
          : `learner.beta ordinary billing subjects read reports planId=${subjects.planId}; requires premium`,
      );

      const configuredEmail = env.MAESTRO_CARE_TEAM_INVITE_EMAIL;
      if (!configuredEmail) throw new Error("MAESTRO_CARE_TEAM_INVITE_EMAIL is required to identify only this fixture invite");
      let members = await api.team.careMembers(session, betaId);
      const staleFixtureMembers = members.filter(
        (member) =>
          String(member.role).toLowerCase() === "teacher" &&
          member.email === configuredEmail &&
          String(member.status ?? "").toLowerCase() !== "revoked",
      );
      if (staleFixtureMembers.length > 0 && convergesMutable && holdsResource("learner.beta.care-team")) {
        for (const member of staleFixtureMembers) {
          await api.team.revokeCareMember(session, betaId, member.id, member.role);
        }
        members = await api.team.careMembers(session, betaId);
      }
      const seat = await api.team.entitlements(session, betaId);
      const occupyingStatuses = new Set(["pending", "accepted", "active", "suspended"]);
      const releasedStatuses = new Set(["declined", "expired", "cancelled", "canceled", "revoked", "removed"]);
      const otherTeacher = members.find((member) => {
        return (
          String(member.role).toLowerCase() === "teacher" &&
          occupyingStatuses.has(String(member.status ?? "").toLowerCase()) &&
          member.email !== configuredEmail
        );
      });
      const unclassifiedTeacher = members.find((member) => {
        const status = String(member.status ?? "").toLowerCase();
        return (
          String(member.role).toLowerCase() === "teacher" &&
          member.email !== configuredEmail &&
          !occupyingStatuses.has(status) &&
          !releasedStatuses.has(status)
        );
      });
      const teacherConflict = otherTeacher ?? unclassifiedTeacher;
      // The label is printed into the manifest and the workflow step summary.
      // A member whose address IS the invite secret in everything but letter
      // case or surrounding whitespace is still a conflict — the contract
      // revokes exact matches only — but its address must not be the label:
      // the manifest's secret scan and GitHub's log masking both compare exact
      // values, so they would let the secret through in its stored spelling.
      // Name the row by id and the cause by the secret's NAME instead.
      const otherTeacherLabel = teacherConflict
        ? sameAddress(teacherConflict.email, configuredEmail)
          ? `member ${teacherConflict.id}, whose address equals MAESTRO_CARE_TEAM_INVITE_EMAIL except for letter case or spacing ` +
            "(only an exact match is revoked: store the secret exactly as staging stores the address)"
          : teacherConflict.email || teacherConflict.userId || teacherConflict.id
        : "";
      const teacherConflictDetail = teacherConflict
        ? unclassifiedTeacher === teacherConflict
          ? `learner.beta teacher ${otherTeacherLabel} has unrecognized status=${String(teacherConflict.status)}`
          : `learner.beta teacher seat is occupied by ${otherTeacherLabel}; refusing to remove any other member`
        : `ordinary CareTeam roles.teacher.availableCount=${String(seat.teacherAvailableCount)}; requires at least 1`;
      const seatFree = seat.teacherAvailableCount !== null && seat.teacherAvailableCount >= 1;
      const seatState: Record<string, string | number> = { planId: subjects.planId };
      if (seat.teacherAvailableCount !== null) seatState.teacherAvailableCount = seat.teacherAvailableCount;
      const noOtherTeacher = !teacherConflict;
      postcondition(
        "care-team.beta.teacher-seat.free",
        seatFree && noOtherTeacher,
        teacherConflict
          ? unclassifiedTeacher === teacherConflict
            ? `${teacherConflictDetail}; refusing to assume the seat is free`
            : teacherConflictDetail
          : teacherConflictDetail,
      );
      if (hasPremium && seatFree && noOtherTeacher) {
        put(
          "care-team.beta.teacher-seat",
          action,
          verified(
            `learner.beta is Premium and has a genuinely free teacher seat (ordinary member and roles.teacher.availableCount reads); removed ${staleFixtureMembers.length} exact-email fixture member(s)`,
          ),
          { learnerId: betaId },
          { ...seatState, exactEmailRowsRemoved: staleFixtureMembers.length },
        );
      } else {
        put(
          "care-team.beta.teacher-seat",
          action,
          failedV(
            teacherConflict
              ? teacherConflictDetail
              : `learner.beta ordinary plan=${subjects.planId}, teacher.availableCount=${String(seat.teacherAvailableCount)}; requires Premium and at least one free seat`,
          ),
          { learnerId: betaId },
          seatState,
        );
      }
    } catch (err) {
      put("care-team.beta.teacher-seat", "reused", failedV(darkOr(err, "Beta care-team teacher-seat convergence errored")));
    }
  }

  // ── caregiver.primary / therapist.primary (accounts + relationships) ───────
  // Accounts seed via identity-svc POST /api/__test__/seed-account (self-serve
  // registration excludes these roles), verified with a native token sign-in.
  // The RELATIONSHIPS to learner.alpha then converge through the REAL product
  // routes (final delta gap B):
  //   caregiver — access invitation minted AS THE PARENT + accepted AS THE
  //               CAREGIVER → the ACCEPTED learner_access_grants row the
  //               mobile caregiver scope reads; never a direct grant insert.
  //   therapist — parent learner-team invitation (auto-accepts for an existing
  //               account; seat-gated → the Pro entitlement above runs first),
  //               verified through the therapist's OWN ordinary caseload read.
  // ── BOUNDED therapist caseload (mobile E2E P06 review) ────────────────────
  // Nightly 35815707186's therapist-journey hierarchy listed 14 "E2E Alpha"
  // clients beside the canonical "Alpha E2E": learners a pre-#182 converge
  // created under the retired canon name and linked to the E2E therapist,
  // never unlinked. The bound classifies the therapist's ORDINARY caseload
  // read and acts only through the parent's own learner-team route:
  //   stale   — a learner of THIS parent (its roster lists it), not
  //             learner.alpha, whose name is E2E-managed or exactly a
  //             declared retired canon name;
  //   foreign — the same kind of name on ANOTHER parent's learner (another
  //             platform's fixture parent): counted, reported, never touched.
  // Only the parent.roster lease holder on a converging verb revokes (soft:
  // status REVOKED, history kept, no learner deleted), and only the E2E
  // therapist's own membership. Everyone asserts the bound.
  const retiredCanon = new Set((canonical.therapistCaseload?.retiredCanonNames ?? []).map((n) => n.toLowerCase()));
  const caseloadE2ENamed = (name: string): boolean =>
    isE2EManagedName(name, marker) || retiredCanon.has(String(name ?? "").trim().toLowerCase());
  const boundTherapistCaseload = async (
    therapistSession: Session,
    therapistEmail: string,
    /**
     * The caller's latest ordinary caseload read, when nothing that changes
     * caseload membership ran since (the therapy-session fixture only adds a
     * session row). Reused instead of reading again; every re-read AFTER a
     * revocation below still goes to the server.
     */
    caseloadSnapshot?: Array<{ id: string; name?: string }>,
  ): Promise<void> => {
    const bound = canonical.therapistCaseload!;
    const facts: string[] = [];
    try {
      const ownIds = new Set((await api.family.listLearners(session!)).map((l) => l.id));
      const notOwnedIds = new Set<string>();
      const classify = (rows: Array<{ id: string; name?: string }>) => {
        const unnamed = rows.filter((r) => typeof r.name !== "string" || r.name.trim() === "");
        const e2e = rows.filter((r) => r.id !== alphaId && caseloadE2ENamed(r.name ?? ""));
        return {
          unnamed,
          stale: e2e.filter((r) => ownIds.has(r.id) && !notOwnedIds.has(r.id)),
          notOwned: e2e.filter((r) => ownIds.has(r.id) && notOwnedIds.has(r.id)),
          foreign: e2e.filter((r) => !ownIds.has(r.id)),
        };
      };
      let rows = caseloadSnapshot ?? (await api.family.therapistCaseload(therapistSession));
      let cls = classify(rows);
      const mayReap = convergesNamespace && mayWrite("therapist.primary", ROSTER_RESOURCE);
      let revoked = 0;
      // Mobile E2E #596: the web roster mirror can list a learner family-svc does not record as this
      // parent's; its 403 decides once learner.alpha's team read proves the route answers this parent.
      type TeamMembers = Awaited<ReturnType<NonNullable<ControllerApi["team"]>["members"]>>;
      const teams = new Map<string, TeamMembers>();
      if (cls.stale.length > 0 && api.team) {
        let routeAnswersParent: boolean | undefined;
        for (const r of cls.stale) {
          try {
            teams.set(r.id, await api.team.members(session!, r.id));
          } catch (err) {
            if (isTeamNotOwner(err)) {
              if (routeAnswersParent === undefined) {
                routeAnswersParent = false;
                if (alphaId) {
                  try {
                    await api.team.members(session!, alphaId);
                    routeAnswersParent = true;
                  } catch (ctlErr) {
                    facts.push(`control read of learner.alpha's team failed — ${ctlErr instanceof Error ? ctlErr.message : String(ctlErr)}`);
                  }
                }
              }
              if (routeAnswersParent) {
                notOwnedIds.add(r.id);
                continue;
              }
            }
            facts.push(`${r.id}: learner-team read failed — ${err instanceof Error ? err.message : String(err)}`);
          }
        }
        cls = classify(rows);
      }
      if (cls.stale.length > 0 && mayReap) {
        if (!api.team) {
          facts.push("unimplemented-api: team capability not wired — stale links can be neither read nor revoked");
        } else {
          for (const r of cls.stale) {
            const members = teams.get(r.id);
            if (!members) continue; // its read failure is already a fact
            try {
              const mine = members.filter(
                (m) =>
                  m.role.toLowerCase() === "therapist" &&
                  ((m.email ?? "").toLowerCase() === therapistEmail.toLowerCase() ||
                    (!!therapistSession.userId && m.userId === therapistSession.userId)) &&
                  !/revoked|removed|declined|cancel|expired/i.test(m.status ?? ""),
              );
              if (mine.length === 0) {
                facts.push(`${r.id}: no live membership of the E2E therapist on this learner's team to revoke`);
                continue;
              }
              for (const m of mine) {
                await api.team.removeMember(session!, r.id, m.id);
                revoked++;
                log(`[therapist.primary] revoked stale caseload link ${m.id} (learner ${r.id}, "${r.name}")`);
              }
            } catch (err) {
              facts.push(`${r.id}: revoke failed — ${err instanceof Error ? err.message : String(err)}`);
            }
          }
          // Derived, never asserted: the ordinary caseload read decides.
          rows = await api.family.therapistCaseload(therapistSession);
          cls = classify(rows);
        }
      }
      const ok = cls.unnamed.length === 0 && (mayReap ? cls.stale.length === 0 : cls.stale.length <= bound.maxStaleResident);
      postcondition(
        "therapist.caseload.bounded",
        ok,
        [
          `${rows.length} client(s) on the E2E therapist's caseload`,
          cls.unnamed.length > 0
            ? `${cls.unnamed.length} caseload row(s) carry no name — stale links cannot be classified`
            : "",
          mayReap
            ? `parent.roster holder revoked ${revoked} stale link(s); ${cls.stale.length} remain`
            : `${cls.stale.length} stale link(s) on this parent's learners (bound ${bound.maxStaleResident}; revoked by the parent.roster lease holder)`,
          cls.stale.length > 0 ? `stale: ${cls.stale.map((r) => `"${r.name}"`).join(", ")}` : "",
          cls.notOwned.length > 0
            ? `${cls.notOwned.length} E2E-named client(s) on this parent's web roster are not its learners in family-svc ` +
              "(parent-owner team route 403; tolerated, never touched)"
            : "",
          cls.foreign.length > 0
            ? `${cls.foreign.length} E2E-named client(s) belong to OTHER parents' rosters (reported, never touched: ` +
              "their own fixture parent's roster-lease holder can revoke them)"
            : "",
          ...facts,
        ]
          .filter(Boolean)
          .join(" · "),
      );
    } catch (err) {
      postcondition(
        "therapist.caseload.bounded",
        false,
        `caseload bound could not be evaluated: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  };

  let caregiverUserId = "";
  let caregiverGrant: GrantRecord | null = null;
  /**
   * Holder binding for the caregiver grant, resolved on EVERY verb (null when
   * the holder could not be resolved — then no grant is ever claimed,
   * repaired or restricted as "the caregiver's"). Shared with the
   * caregiver.restricted block below.
   */
  let caregiverHolderMatches: ((g: GrantRecord) => boolean) | null = null;
  for (const which of [
    { alias: "caregiver.primary" as FixtureAlias, role: "CAREGIVER" as const, tag: "e2e-caregiver", name: "E2E Caregiver", emailEnv: "MAESTRO_CAREGIVER_EMAIL", passwordEnv: "MAESTRO_CAREGIVER_PASSWORD", suffix: "Cg5!" },
    { alias: "therapist.primary" as FixtureAlias, role: "THERAPIST" as const, tag: "e2e-therapist", name: "E2E Therapist", emailEnv: "MAESTRO_THERAPIST_EMAIL", passwordEnv: "MAESTRO_THERAPIST_PASSWORD", suffix: "Th5!" },
  ]) {
    if (!api.fixtures) {
      fixturesDark(which.alias);
      continue;
    }
    if (!sel(which.alias)) continue; // excluded by --only
    diagAlias(which.alias);
    try {
      const email = env[which.emailEnv] ?? (parentEmail ? deriveEmail(parentEmail, which.tag) : "");
      const password = env[which.passwordEnv] ?? (parentPassword ? `${parentPassword}${which.suffix}` : "");
      if (!email || !password) {
        put(which.alias, "reused", failedV(`${which.role.toLowerCase()} credentials unavailable (derive from parent secret or set ${which.emailEnv}/${which.passwordEnv})`));
        continue;
      }
      // O33: accounts, grants and links are written only under the lease.
      const mayWriteRelationship = mutating && mayWrite(which.alias, "learner.alpha.care-team");
      const res = mayWriteRelationship
        ? await api.fixtures.seedAccount({ email, password, role: which.role, name: which.name })
        : { userId: "", created: false };
      const tok = await api.family.tokenSignIn(email, password);
      if (!tok.ok) {
        put(which.alias, "reused", failedV(`${which.role.toLowerCase()} sign-in failed: ${tok.detail}`));
        continue;
      }
      let action: FixtureEntry["action"] = res.created ? "created" : "reused";
      if (!session || !alphaId) {
        put(which.alias, action, failedV(`${which.role.toLowerCase()} account ok but learner.alpha unresolved — the ${which.role.toLowerCase()} relationship cannot converge`), res.userId ? { userId: res.userId } : {}, { role: which.role });
        continue;
      }

      if (which.role === "CAREGIVER") {
        // ACCEPTED caregiver access grant on learner.alpha, via the product
        // invitation + acceptance routes. Idempotent: an existing ACCEPTED
        // grant for THIS account is reused, never duplicated (the live table
        // enforces one active grant per user/learner/relationship/source).
        // Bind to the HOLDER on every verb — never "whichever ACCEPTED
        // caregiver grant sorts first": the collaboration lease's recipient
        // can legitimately hold a coexisting caregiver grant on learner.alpha,
        // and a holder-agnostic pick on reset/preflight would revoke one of
        // the two as a "duplicate" or PATCH the wrong one. Mutating verbs
        // learn the id from seedAccount; the others from the caregiver's own
        // session (an adult sign-in, like tokenSignIn above). When the grants
        // wire carries no userId, the ACCEPTED invitation(s) addressed to this
        // account bind it through their grantId instead. An unresolvable
        // holder claims, repairs and restricts NOTHING.
        caregiverUserId = res.userId;
        if (!caregiverUserId) {
          try {
            caregiverUserId = (await api.family.tokenSession(email, password)).userId ?? "";
          } catch {
            caregiverUserId = "";
          }
        }
        // The set is consulted only for an active canonical grant that the
        // holder id cannot decide, so only those grants are bound here. Each
        // one's invitation is read exactly by grantId: the learner's listing
        // is bounded, and the invitation behind a long-lived grant can be
        // older than its window.
        const boundGrantIds = new Set<string>();
        if (api.invites && api.grants) {
          try {
            const undecided = (await api.grants.list(session, alphaId)).filter(
              (g) =>
                g.relationship === canonical.grants.relationship &&
                (g.status ?? "") === canonical.grants.status &&
                !(caregiverUserId && g.userId),
            );
            for (const grant of undecided) {
              const rows = await api.invites.list(session, alphaId, { grantId: grant.id });
              if (rows.some((inv) => inv.grantId === grant.id && inv.status === "ACCEPTED" && sameAddress(inv.recipientEmail, email))) {
                boundGrantIds.add(grant.id);
              }
            }
          } catch {
            /* invitation binding is the secondary key; the holder id is primary */
          }
        }
        const holderMatches = (g: GrantRecord): boolean =>
          caregiverUserId && g.userId ? g.userId === caregiverUserId : boundGrantIds.has(g.id);
        caregiverHolderMatches = caregiverUserId || boundGrantIds.size > 0 ? holderMatches : null;
        if (!api.grants) {
          put(which.alias, action, failedV("unimplemented-api: grants capability not wired — cannot read or converge the caregiver grant"), res.userId ? { userId: res.userId } : {}, { role: which.role });
          continue;
        }
        if (!caregiverHolderMatches) {
          put(
            which.alias,
            action,
            failedV("caregiver holder unresolvable (no account id from sign-in and no ACCEPTED invitation bound to this address) — refusing to claim, repair or restrict any caregiver grant"),
            {},
            { role: which.role },
          );
          continue;
        }
        const canonicalGrants = (list: GrantRecord[]): GrantRecord[] =>
          list.filter(
            (g) =>
              g.relationship === canonical.grants.relationship &&
              (g.status ?? "") === canonical.grants.status &&
              holderMatches(g),
          );
        const findGrant = (list: GrantRecord[]): GrantRecord | undefined => {
          const matches = canonicalGrants(list);
          return matches.length > 0 ? pickCanonicalSurvivor(matches) : undefined;
        };
        const grantsAtFirstRead = await api.grants.list(session, alphaId);
        // BEFORE snapshot, taken at the first read — ahead of any duplicate
        // revocation or permission PATCH this run performs. Without it the
        // grant component's `before` would be a copy of its `after`, and the
        // audit line would claim a pre-run state nothing had actually read.
        observe("grants", {
          acceptedCaregiverGrants: canonicalGrants(grantsAtFirstRead).length,
          withheldKey: caregiverSectionPermissionKey(
            env.MAESTRO_CAREGIVER_UNGRANTED_SECTION ?? canonical.grants.withheldSection,
          ),
          baselineHeld: canonical.grants.requiredPermissions.every((key) =>
            canonicalGrants(grantsAtFirstRead).some((g) => g.permissions.includes(key)),
          ),
        });
        let grant = findGrant(grantsAtFirstRead);

        // ── EXACT grant convergence: repair DUPLICATES ─────────────────────
        // A retried acceptance (or a hand-run invitation) can leave a SECOND
        // ACCEPTED caregiver grant for the same holder on the same learner.
        // Two grants means two permission sets, and the caregiver-restriction
        // journey then asserts against whichever one the read happened to
        // return first. The contract says exactly `grantCount`, so the surplus
        // is revoked — deterministically, keeping the same survivor findGrant
        // resolves.
        if (grant && convergesNamespace && sel("caregiver.primary") && mayWrite("caregiver.primary")) {
          // The first read above IS the current state: this run has written
          // nothing since, so re-reading it only spent rate-limit budget
          // (Mobile E2E #588 lost a grants read to a 429). The post-revoke
          // re-read below stays: that one follows a write.
          const duplicates = canonicalGrants(grantsAtFirstRead).filter((g) => g.id !== grant!.id);
          for (const dup of duplicates) {
            if (!api.grants.revoke) {
              log(`[caregiver.primary] duplicate grant ${dup.id} found but no revoke capability is wired`);
              break;
            }
            try {
              await api.grants.revoke(session, dup.id);
              grantReport.duplicatesRepaired++;
              log(`[caregiver.primary] revoked duplicate ACCEPTED caregiver grant ${dup.id}`);
            } catch (err) {
              log(`[caregiver.primary] duplicate grant ${dup.id} could not be revoked: ${err instanceof Error ? err.message : String(err)}`);
            }
          }
          if (grantReport.duplicatesRepaired > 0) {
            grant = findGrant(await api.grants.list(session, alphaId));
            if (action === "reused") action = "repaired";
          }
        }
        if (!grant && mayWriteRelationship) {
          const invite = await api.family.createCaregiverInvite(session, alphaId, email);
          const caregiverSession = await api.family.tokenSession(email, password);
          await api.family.acceptAccessInvitation(caregiverSession, invite.id, invite.token);
          grant = findGrant(await api.grants.list(session, alphaId));
          if (grant) action = res.created ? "created" : "repaired";
        }
        if (!grant) {
          put(
            which.alias,
            action,
            failedV(
              mayWriteRelationship
                ? "caregiver invitation was minted and accepted but the grants read still lists no ACCEPTED caregiver grant on learner.alpha"
                : mutating
                  ? "no ACCEPTED caregiver grant on learner.alpha and this run does not hold the learner.alpha.care-team lease, so it converges none"
                  : `no ACCEPTED caregiver grant on learner.alpha and verb=${verb} does not converge relationships (run provision or converge)`,
            ),
            res.userId ? { userId: res.userId } : {},
            { role: which.role },
          );
          continue;
        }
        caregiverGrant = grant;
        // The role the sign-in REPORTED (like parent/teacher), so roles.exact
        // can catch a caregiver account that signs in as something else.
        observedRoles[which.alias] = contractRoleDialect(tok.role ?? which.role);
        put(
          which.alias,
          action,
          verified(`caregiver sign-in ok (${tok.detail}); ACCEPTED caregiver grant on learner.alpha (grants read)`),
          { ...(res.userId ? { userId: res.userId } : {}), grantId: grant.id },
          { role: which.role, grantOnAlpha: true },
        );
      } else {
        // THERAPIST: ACCEPTED caseload link via the parent learner-team
        // invitation (auto-accepts — the account exists), then verified
        // through the therapist's OWN ordinary caseload read.
        const therapistSession = await api.family.tokenSession(email, password);
        let lastCaseload: Array<{ id: string; name?: string }> = [];
        const onCaseload = async (): Promise<boolean> => {
          lastCaseload = await api.family.therapistCaseload(therapistSession);
          return lastCaseload.some((c) => c.id === alphaId);
        };
        let listed = await onCaseload();
        if (!listed && mayWriteRelationship) {
          try {
            const inv = await api.family.inviteTherapistToTeam(session, alphaId, email);
            log(`[therapist.primary] learner-team invite → status=${inv.status}${inv.idempotent ? " (idempotent)" : ""}`);
          } catch (err) {
            put(
              which.alias,
              action,
              failedV(
                `therapist caseload convergence failed: ${err instanceof Error ? err.message : String(err)} — ` +
                  "the learner-team invitation is seat-gated by learner.alpha's plan (Free has zero therapist seats); " +
                  "billing.pro_upgrade_subject converges the Pro entitlement first — select it (or run without --only)",
              ),
              res.userId ? { userId: res.userId } : {},
              { role: which.role },
            );
            continue;
          }
          listed = await onCaseload();
          action = res.created ? "created" : "repaired";
        }
        if (listed) {
          observedRoles[which.alias] = contractRoleDialect(tok.role ?? which.role);
          // A session note belongs to a therapy_sessions row: TherapistNotes
          // renders the composer only when the selected learner has a session
          // (otherwise the honest "A note belongs to a session" empty state —
          // where therapist-journey died on every nightly, caseload present
          // but no session). Converge ONE recent session for learner.alpha so
          // the note-write path the journey proves has a session to write
          // against. Non-blocking on a reader verb; on a converge it must
          // succeed (the flow needs it), so a failure fails the alias.
          let sessionConverged: boolean | undefined;
          if (mayWriteRelationship) {
            if (!api.fixtures?.therapySession) {
              put(
                which.alias,
                action,
                failedV(
                  "therapy-session fixture op not wired (expected family-svc POST /api/__test__/therapy-session) — update the live CLI",
                ),
                res.userId ? { userId: res.userId } : {},
                { role: which.role, caseloadHasAlpha: true },
              );
              continue;
            }
            try {
              const sess = await api.fixtures.therapySession({ therapistEmail: email, learnerId: alphaId });
              sessionConverged = true;
              log(`[therapist.primary] therapy session converged (${sess.reused ? "reused" : "created"}) → ${sess.sessionId}`);
            } catch (err) {
              put(
                which.alias,
                action,
                failedV(darkOr(err, "therapy-session convergence failed — the note-write path has no session to write against")),
                res.userId ? { userId: res.userId } : {},
                { role: which.role, caseloadHasAlpha: true },
              );
              continue;
            }
          }
          if (canonical.therapistCaseload) await boundTherapistCaseload(therapistSession, email, lastCaseload);
          put(
            which.alias,
            action,
            verified(
              `therapist sign-in ok (${tok.detail}); learner.alpha on the caseload (ordinary caseload read)` +
                (sessionConverged ? "; a therapy session is on file (note-write path ready)" : ""),
            ),
            res.userId ? { userId: res.userId } : {},
            { role: which.role, caseloadHasAlpha: true, ...(sessionConverged ? { sessionOnFile: true } : {}) },
          );
        } else {
          put(
            which.alias,
            action,
            failedV(
              mayWriteRelationship
                ? "learner-team invitation completed but the therapist caseload read still does not list learner.alpha"
                : mutating
                  ? "learner.alpha is not on this therapist's caseload and this run does not hold the learner.alpha.care-team lease, so it converges none"
                  : `learner.alpha is not on this therapist's caseload and verb=${verb} does not converge relationships (run provision or converge)`,
            ),
            res.userId ? { userId: res.userId } : {},
            { role: which.role },
          );
        }
      }
    } catch (err) {
      put(which.alias, "reused", failedV(darkOr(err, `${which.role.toLowerCase()} convergence errored`)));
    }
  }

  // ── teacher.primary (self-serve registrable) ───────────────────────────────
  diagAlias("teacher.primary");
  if (!teacherEmail || !teacherPassword) {
    put("teacher.primary", "reused", failedV("teacher credentials unavailable (derive from parent secret or set MAESTRO_TEACHER_EMAIL/PASSWORD)"));
  } else if (!sel("teacher.primary")) {
    /* excluded by --only — filled in by the exclusion pass below; its sign-in would only spend the login cooldown */
  } else {
    try {
      let action: FixtureEntry["action"] = "reused";
      // O33: sign in first; register only an account that cannot sign in
      // (account entry v2 answers every register 410 use_family_signup).
      let tok = await api.family.tokenSignIn(teacherEmail, teacherPassword);
      if (!tok.ok && mutating && sel("teacher.primary") && mayWrite("teacher.primary")) {
        const reg = await api.family.register(teacherEmail, teacherPassword, "E2E Teacher", "TEACHER");
        if (reg === "created") action = "created";
        tok = await api.family.tokenSignIn(teacherEmail, teacherPassword);
      }
      if (tok.ok) {
        observedRoles["teacher.primary"] = contractRoleDialect(tok.role ?? "TEACHER");
        put("teacher.primary", action, verified(`teacher sign-in ok (${tok.detail})`), {}, { role: "TEACHER" });
      } else {
        put("teacher.primary", action, failedV(`teacher sign-in failed: ${tok.detail}`));
      }
    } catch (err) {
      put("teacher.primary", "reused", failedV(`teacher convergence errored: ${err instanceof Error ? err.message : String(err)}`));
    }
  }

  // ── classroom.teacher_primary (teacher-owned classroom context) ───────────
  // The class-sync card needs a classroom the teacher OWNS; learner.alpha's
  // enrollment is best-effort (the fixture route skips it when the learner
  // lives in another tenant — the teacher/parent seeds are not co-tenant).
  diagAlias("classroom.teacher_primary");
  if (!teacherEmail || !teacherPassword) {
    put("classroom.teacher_primary", "reused", failedV("blocked: teacher credentials unavailable"));
  } else if (!sel("classroom.teacher_primary")) {
    /* excluded by --only — filled in by the exclusion pass below; its sign-in would only spend the login cooldown */
  } else if (!mutating || !mayWrite("classroom.teacher_primary")) {
    // Read-only verbs (preflight/verify) — and a mutating run that does not
    // hold the teacher lease (O33) — prove the classroom context already
    // exists through the SAME read the mobile screen renders from.
    try {
      const teacherSession = await api.family.tokenSession(teacherEmail, teacherPassword);
      const contexts = await api.family.teacherLearningContexts(teacherSession);
      const classroom = contexts.find((item) => item.kind === "classroom");
      if (classroom) {
        put("classroom.teacher_primary", "reused", verified(`teacher classroom context present (${classroom.id})`), { classroomId: classroom.id });
      } else {
        put("classroom.teacher_primary", "reused", failedV(mutating ? "teacher has no classroom context — this run does not hold the teacher.curriculum.version lease, so it creates none" : `teacher has no classroom context — verb=${verb} cannot create one (run provision or converge)`));
      }
    } catch (err) {
      put("classroom.teacher_primary", "reused", failedV(darkOr(err, "teacher classroom verification errored")));
    }
  } else if (!api.fixtures) {
    fixturesDark("classroom.teacher_primary");
  } else {
    try {
      const c = await api.fixtures.teacherClassroom({ teacherEmail, learnerId: alphaId || undefined });
      const teacherSession = await api.family.tokenSession(teacherEmail, teacherPassword);
      const contexts = await api.family.teacherLearningContexts(teacherSession);
      const context = contexts.find((item) => item.id === c.classroomId && item.kind === "classroom");
      if (!context) {
        put("classroom.teacher_primary", "reused", failedV(`teacher learning-contexts did not include classroom ${c.classroomId}`), {
          classroomId: c.classroomId,
          schoolId: c.schoolId,
        });
      } else {
        put(
          "classroom.teacher_primary",
          c.reused ? "reused" : "created",
          verified(`teacher classroom context verified (${c.classroomId})`),
          { classroomId: c.classroomId, schoolId: c.schoolId },
          { enrolled: c.enrolled },
        );
      }
    } catch (err) {
      put("classroom.teacher_primary", "reused", failedV(darkOr(err, "teacher classroom convergence errored")));
    }
  }

  // ── learner.iep_canonical (canonical IEP lifecycle learner) ──────────────
  // The mobile IEP wizard writes canonical IEP: iep-svc admits the draft open
  // (`version.create`) only for the learner's ACTIVE case manager, and a case
  // manager must be same-tenant staff of the learner's school. learner.alpha
  // lives in the parent's tenant, so teacher.primary can never manage it;
  // this alias is a school-rostered learner in the TEACHER's tenant, enrolled
  // in the fixture classroom. A mutating verb holding the lease converges it
  // and re-arms the plan (the previous run's draft is archived); every verb
  // then proves, AS THE TEACHER, that the chooser offers the learner and the
  // canonical draft opens (200/201) — a 403/404/409 is the blocked state the
  // flow would hit, so it fails here, before a device boots.
  diagAlias("learner.iep_canonical");
  const iepLearnerDetail = (status: number, code: string | undefined): string =>
    `canonical IEP draft open answered HTTP ${status}${code ? ` ${code}` : ""} for teacher.primary — ` +
    (code === "IEP_CAPABILITY_REQUIRED"
      ? "the teacher is not the learner's active case manager"
      : code === "no_plan_head"
        ? "the learner has no canonical plan head"
        : code === "IEP_CANONICAL_NOT_ENABLED"
          ? "the teacher's tenant is not cut over to canonical IEP"
          : "the wizard would land on a refusal, not an empty draft");
  if (!sel("learner.iep_canonical")) {
    /* excluded by --only */
  } else if (!teacherEmail || !teacherPassword) {
    put("learner.iep_canonical", "reused", failedV("blocked: teacher credentials unavailable"));
  } else if (!api.iep) {
    put(
      "learner.iep_canonical",
      "reused",
      failedV("unimplemented-api: canonical IEP teacher routes are not wired (GET /api/iep/authorable-learners, POST /api/iep-canonical/learners/:id/draft)"),
    );
  } else {
    const iep = api.iep;
    // One learner per platform: iep-lifecycle saves the draft it opens, so the
    // Android and iOS lanes of one run must never share a plan. A platform
    // lane (preflight --platform android|ios) judges only its own learner.
    const platforms: readonly BridgePlatform[] =
      opts.platform === "android" || opts.platform === "ios" ? [opts.platform] : BRIDGE_PLATFORMS;
    try {
      let action: FixtureEntry["action"] = "reused";
      const ids: Record<string, string> = {};
      const converged: Record<string, string | number | boolean> = {};
      const passed: string[] = [];
      let failure = "";
      let teacherSession: Awaited<ReturnType<typeof api.family.tokenSession>> | null = null;
      for (const platform of platforms) {
        const name = iepCanonicalLearnerName(platform);
        const envKey = platformEnvName("MAESTRO_IEP_LEARNER_ID", platform);
        let learnerId =
          nonBlank(env[envKey])?.trim() ??
          (opts.platform === platform ? nonBlank(env.MAESTRO_IEP_LEARNER_ID)?.trim() : undefined) ??
          "";
        if (mutating && mayWrite("learner.iep_canonical", IEP_CANONICAL_LEASE_RESOURCE)) {
          if (!api.fixtures) {
            failure = fixturesAbsentDetail;
            break;
          }
          const c = await api.fixtures.teacherClassroom({ teacherEmail, schoolLearnerName: name });
          if (!c.learnerId) {
            failure = "family-svc teacher-classroom fixture answered without the school learner (deploy family-svc with schoolLearnerName support)";
            break;
          }
          learnerId = c.learnerId;
          const a = await api.fixtures.iepCaseManager({ learnerId, teacherEmail });
          if (c.learnerCreated || !a.idempotent) action = "created";
          converged[`${platform}PlanCreated`] = a.createdPlan;
          converged[`${platform}MembershipCreated`] = a.createdMembership;
          converged[`${platform}ArchivedPlans`] = a.archivedPlanIds.length;
        }
        teacherSession ??= await api.family.tokenSession(teacherEmail, teacherPassword);
        // Re-read after this platform's converge: the chooser must offer it now.
        const offered = await iep.authorableLearners(teacherSession);
        const listed = learnerId ? offered.find((l) => l.id === learnerId) : offered.find((l) => l.name === name);
        if (!listed) {
          if (learnerId) ids[iepCanonicalResolvedIdKey(platform)] = learnerId;
          failure = learnerId
            ? `${platform}: the teacher's IEP chooser does not offer learner ${learnerId} (iep-create-learner-<id> would never render)`
            : mutating
              ? `${platform}: the teacher's IEP chooser offers no "${name}" — this run does not hold the ${IEP_CANONICAL_LEASE_RESOURCE} lease, so it converges none`
              : `${platform}: the teacher's IEP chooser offers no "${name}" — verb=${verb} cannot create one (run provision or converge)`;
          break;
        }
        ids[iepCanonicalResolvedIdKey(platform)] = listed.id;
        const opened = await iep.openDraft(teacherSession, listed.id);
        if (opened.planId) ids[`${platform}PlanId`] = opened.planId;
        if (opened.status !== 200 && opened.status !== 201) {
          failure = `${platform}: ${iepLearnerDetail(opened.status, opened.code)}`;
          break;
        }
        passed.push(`${platform} ${listed.id} (HTTP ${opened.status})`);
      }
      if (failure) {
        put("learner.iep_canonical", "reused", failedV(failure), ids);
      } else {
        put(
          "learner.iep_canonical",
          action,
          verified(`teacher.primary opens the canonical IEP draft for ${passed.join(", ")}`),
          ids,
          converged,
        );
      }
    } catch (err) {
      put("learner.iep_canonical", "reused", failedV(darkOr(err, "canonical IEP learner convergence errored")));
    }
  }

  // ── curriculum.version_publishable — fresh, unpublished fixture drafts ────
  // Each teacher-curriculum flow opens ITS OWN draft from the teacher's Mine
  // list (CURRICULUM_DRAFT_SLOTS: dirty-publish-blocked, revision-publish,
  // web-handoff) and edits objective 1-1; revision-publish PUBLISHES its
  // draft and web-handoff SAVES into its draft. A published version is
  // immutable (family-svc answers 409 "Version is already published"), so a
  // fixed seeded id could satisfy the publish flow exactly once. Un-publishing
  // it would have to undo assignments, supersessions, outbox events and the
  // tamper-evident publication audit — writing around the publish authority —
  // so the re-arm is a NEW draft made the way a teacher makes one: the
  // ordinary pasted-text upload, parsed by the ordinary parse pipeline, owned
  // by the fixture teacher, titled for this namespace, flow slot and platform,
  // and bridged per platform as <slot env>_ANDROID / <slot env>_IOS (manifest
  // adoption exports the lane's own value under the plain name its flow reads).
  //
  // Publishable (the postcondition, every verb, every draft): the teacher
  // reads the version as an editable NEEDS_REVIEW/APPROVED draft whose
  // objective 1-1 exists, still differs from the text the flows type (a draft
  // a previous run saved that text into would never turn dirty), and resolves
  // its source excerpt (web-handoff opens it). One draft per flow
  // (curriculum-version.one-draft-per-flow): no two slots may resolve to the
  // same version, or one flow could consume another's precondition again. A
  // mutating verb holding the teacher.curriculum.version lease re-arms every
  // draft that is not ready (and only those); every other verb writes nothing
  // and reports each draft honestly.
  diagAlias("curriculum.version_publishable");
  if (!sel("curriculum.version_publishable")) {
    /* excluded by --only */
  } else if (!teacherEmail || !teacherPassword) {
    put("curriculum.version_publishable", "reused", failedV("blocked: teacher credentials unavailable"));
  } else if (!api.teacherCurriculum) {
    put(
      "curriculum.version_publishable",
      "reused",
      failedV("unimplemented-api: teacher curriculum workspace routes are not wired (GET/POST /api/teacher/curriculum/* via the BFF)"),
    );
  } else {
    try {
      const curriculum = api.teacherCurriculum;
      const teacherSession = await api.family.tokenSession(teacherEmail, teacherPassword);
      /** Why `versionId` is NOT a publishable fixture draft, or null when it is. */
      const notPublishable = async (versionId: string, slot: string): Promise<string | null> => {
        const detail = await curriculum.version(teacherSession, versionId);
        if (!detail) return `version ${versionId} is not readable by the fixture teacher (404)`;
        if (detail.readOnly || !CURRICULUM_PUBLISHABLE_STATUSES.includes(detail.status)) {
          return `version ${versionId} is ${detail.status}${detail.readOnly ? " (read-only)" : ""} — the flows can only edit and publish an editable NEEDS_REVIEW/APPROVED draft`;
        }
        const objective = detail.units[0]?.objectives[0];
        if (!objective) return `version ${versionId} has no objective 1-1 for the flows to edit`;
        if (objective.text.trim() === CURRICULUM_FLOW_AUTHORED_TEXT) {
          return `version ${versionId}'s objective 1-1 already reads "${CURRICULUM_FLOW_AUTHORED_TEXT}" (a previous run saved it) — typing it again would never make the draft dirty`;
        }
        if (!objective.sourceAnchor) return `version ${versionId}'s objective 1-1 has no source anchor for the web hand-off flow`;
        if (
          slot === "handoff" &&
          detail.omittedCount !== undefined &&
          detail.skillsToConfirm !== undefined &&
          detail.omittedCount === 0 &&
          detail.skillsToConfirm === 0
        ) {
          return `version ${versionId} has 0 omitted sections and 0 skills to confirm — SourceView hides WebHandoffCard (web-handoff-open)`;
        }
        const source = await curriculum.objectiveSource(teacherSession, versionId, objective.id);
        if (!source.ok) return `version ${versionId}'s objective 1-1 source excerpt does not resolve (HTTP ${source.status})`;
        return null;
      };
      // A platform lane (preflight --platform android|ios) judges only its
      // own platform's drafts; the shared converge arms both platforms'.
      const platforms: readonly BridgePlatform[] =
        opts.platform === "android" || opts.platform === "ios" ? [opts.platform] : BRIDGE_PLATFORMS;
      type Draft = {
        slot: string;
        platform: BridgePlatform;
        envKey: string;
        idKey: string;
        title: string;
        versionId: string | null;
        reason: string | null;
        rearmed: boolean;
        previous: string | null;
      };
      let listed: Array<{ id: string; title: string }> | null = null;
      const drafts: Draft[] = [];
      for (const platform of platforms) {
        for (const { slot, env: envName } of CURRICULUM_DRAFT_SLOTS) {
          const envKey = platformEnvName(envName, platform);
          const title = curriculumFixtureTitle(opts.namespace, slot, platform);
          // The id this lane's flows ADOPTED is judged as-is: the
          // platform-qualified manifest name, or (in that platform's lane,
          // after adoption) the plain name the flow reads.
          const pinned =
            nonBlank(env[envKey])?.trim() ?? (opts.platform === platform ? nonBlank(env[envName])?.trim() : undefined);
          let versionId: string | null = pinned ?? null;
          if (!versionId) {
            listed ??= await curriculum.versions(teacherSession);
            versionId = listed.find((v) => v.title === title)?.id ?? null;
          }
          drafts.push({
            slot,
            platform,
            envKey,
            idKey: curriculumResolvedIdKey(slot, platform),
            title,
            versionId,
            reason: versionId ? await notPublishable(versionId, slot) : `no fixture curriculum draft titled "${title}" exists`,
            rearmed: false,
            previous: versionId,
          });
        }
      }
      /** A version two slots share is not ready for the later slot: one flow would consume the other's precondition. */
      const shareReasons = (): number => {
        const owner = new Map<string, Draft>();
        let shared = 0;
        for (const d of drafts) {
          if (!d.versionId) continue;
          const first = owner.get(d.versionId);
          if (!first) {
            owner.set(d.versionId, d);
            continue;
          }
          shared += 1;
          d.reason ??= `version ${d.versionId} is also the ${first.slot} ${first.platform} draft — every teacher-curriculum flow needs its own draft`;
        }
        return shared;
      };
      shareReasons();
      const mayRearm = mutating && mayWrite("curriculum.version_publishable", CURRICULUM_LEASE_RESOURCE);
      const stale = drafts.filter((d) => d.reason !== null);
      let documentsAfterRearm: Awaited<ReturnType<typeof curriculum.documents>> | null = null;
      if (stale.length > 0 && mayRearm) {
        const { prepared: fresh, documents: polled } = await prepareFixtureCurriculumDrafts(
          curriculum,
          teacherSession,
          stale.map((d) => ({ slot: d.slot, title: d.title })),
          deps,
        );
        documentsAfterRearm = polled;
        for (const d of stale) {
          d.versionId = fresh.get(d.title) ?? null;
          d.rearmed = true;
          d.reason = d.versionId ? await notPublishable(d.versionId, d.slot) : `the re-arm produced no draft for "${d.title}"`;
        }
      }
      // PRUNE (D13): every re-arm adds one document and one draft per stale
      // slot, and run namespaces differ, so the fixture teacher's lists grew
      // without bound toward the 100-row cap. After a re-arm, ARCHIVE the
      // teacher's older generated fixture drafts through the teacher's own
      // archive route — never a row write, never a published version (its
      // archive would end live assignments, which is evidence), never a draft
      // this run resolved, and never one young enough that another run's lane
      // could still be about to adopt it.
      let pruneDetail = "";
      let deleteDetail = "";
      if (mayRearm && stale.length > 0) {
        const keep = new Set(drafts.map((d) => d.versionId).filter((id): id is string => !!id));
        let teacherVersions: Awaited<ReturnType<typeof curriculum.versions>> | null = null;
        if (!curriculum.archiveVersion) {
          pruneDetail = "older fixture drafts not pruned: the teacher archive route is not wired";
        } else {
          teacherVersions = await curriculum.versions(teacherSession);
          const candidates = curriculumPruneCandidates(teacherVersions, keep, now);
          let archived = 0;
          const failures: string[] = [];
          for (const v of candidates) {
            try {
              await curriculum.archiveVersion(teacherSession, v.id);
              archived += 1;
            } catch (err) {
              failures.push(`${v.id} (${err instanceof Error ? err.message : String(err)})`);
            }
          }
          pruneDetail =
            `${archived} older generated fixture draft(s) archived through the teacher archive route` +
            (failures.length > 0 ? `; ${failures.length} could not be archived: ${failures.join(", ")}` : "");
          log(`[curriculum.version_publishable] ${pruneDetail}`);
        }
        // SUPERSEDED PUBLICATIONS (D13): a flow publishes its fixture draft,
        // the next re-arm replaces it, and the published version stayed in the
        // teacher's list for good. Archive the older ones through the teacher's
        // own archive route with onlyIfUnassigned, so family-svc refuses any
        // that was ever assigned (archiving ends assignments; an assignment is
        // evidence). Those are kept and named on the entry, never retried as a
        // failure. Bounded per re-arm; a failure is a WARNING, never a failed arm.
        let publicationDetail = "";
        if (!curriculum.archiveUnassignedVersion) {
          publicationDetail = "superseded fixture publications not archived: the unassigned-only archive is not wired";
        } else {
          try {
            teacherVersions = await curriculum.versions(teacherSession);
            const candidates = curriculumSupersededPublicationCandidates(teacherVersions, keep, now);
            const tally = { archived: 0, kept: 0, gone: 0, failed: 0 };
            const keptIds: string[] = [];
            const failed: string[] = [];
            for (const v of candidates) {
              let r: CurriculumArchiveResult;
              try {
                r = await curriculum.archiveUnassignedVersion(teacherSession, v.id);
              } catch (err) {
                r = { outcome: "failed", status: 0, code: err instanceof Error ? err.message : String(err) };
              }
              tally[r.outcome] += 1;
              if (r.outcome === "kept") keptIds.push(v.id);
              if (r.outcome === "failed") failed.push(`${v.id} (HTTP ${r.status}${r.code ? ` ${r.code}` : ""})`);
            }
            publicationDetail =
              `${tally.archived} superseded fixture publication(s) archived (unassigned only)` +
              (tally.gone > 0 ? `, ${tally.gone} already archived or gone` : "") +
              (tally.kept > 0 ? `; ${tally.kept} kept because they have assignments (evidence): ${keptIds.join(", ")}` : "") +
              (tally.failed > 0 ? `; ${tally.failed} failed: ${failed.join(", ")}` : "");
            if (tally.failed > 0) postcondition("curriculum-publications.archived", "warn", publicationDetail);
          } catch (err) {
            publicationDetail = `superseded fixture publications not archived: ${err instanceof Error ? err.message : String(err)}`;
            postcondition("curriculum-publications.archived", "warn", publicationDetail);
          }
        }
        log(`[curriculum.version_publishable] ${publicationDetail}`);
        pruneDetail = pruneDetail ? `${pruneDetail}; ${publicationDetail}` : publicationDetail;
        // DOCUMENT CLEANUP (D13): the archive above leaves every uploaded
        // document (and its stored file) behind, and the documents list caps at
        // 100 rows. Delete the controller's own older uploads, per flow and
        // platform keeping the newest, through the teacher's own delete route
        // (family-svc refuses a document with a published version or a
        // referenced draft). Bounded per re-arm; a failed delete is a WARNING
        // on the result, never a failed arm — the drafts above are armed.
        if (!curriculum.deleteDocument) {
          deleteDetail = "older fixture documents not deleted: the teacher document delete route is not wired";
        } else {
          try {
            // D13: the default list leaves out ARCHIVED versions, and a
            // document whose draft the prune above archived is exactly one to
            // delete, so the archived versions are read too.
            teacherVersions = [
              ...(await curriculum.versions(teacherSession)),
              ...(await curriculum.versions(teacherSession, { status: "ARCHIVED" })),
            ];
            // The re-arm's last parse poll already read the documents.
            const documents = documentsAfterRearm ?? (await curriculum.documents(teacherSession));
            const candidates = curriculumDocumentDeleteCandidates(documents, teacherVersions, keep, now);
            const tally = { deleted: 0, gone: 0, kept: 0, retry: 0, failed: 0, filesLeft: 0 };
            const notes: string[] = [];
            for (const d of candidates) {
              let r: CurriculumDocumentDeleteResult;
              try {
                r = await curriculum.deleteDocument(teacherSession, d.id);
              } catch (err) {
                r = { outcome: "failed", status: 0, code: err instanceof Error ? err.message : String(err) };
              }
              tally[r.outcome] += 1;
              if (r.outcome === "deleted" && r.storedObjectRemoved === false) {
                tally.filesLeft += 1;
                log(`[curriculum.version_publishable] document ${d.id} deleted but its stored file was left behind (storedObjectRemoved=false)`);
              }
              if (r.outcome === "kept" || r.outcome === "retry" || r.outcome === "failed") {
                notes.push(`${d.id} ${r.outcome} (HTTP ${r.status}${r.code ? ` ${r.code}` : ""})`);
              }
            }
            deleteDetail =
              `${tally.deleted} older fixture document(s) deleted through the teacher delete route` +
              (tally.gone > 0 ? `, ${tally.gone} already gone` : "") +
              (tally.filesLeft > 0 ? `, ${tally.filesLeft} stored file(s) left behind` : "") +
              (tally.kept > 0 ? `; ${tally.kept} kept (published or in use)` : "") +
              (tally.retry > 0 ? `; ${tally.retry} left for the next re-arm` : "") +
              (tally.failed > 0 ? `; ${tally.failed} failed` : "") +
              (notes.length > 0 ? `: ${notes.join(", ")}` : "");
            log(`[curriculum.version_publishable] ${deleteDetail}`);
            if (tally.failed > 0 || tally.retry > 0 || tally.filesLeft > 0) {
              postcondition("curriculum-documents.cleaned", "warn", deleteDetail);
            }
          } catch (err) {
            deleteDetail = `older fixture documents not deleted: ${err instanceof Error ? err.message : String(err)}`;
            log(`[curriculum.version_publishable] ${deleteDetail}`);
            postcondition("curriculum-documents.cleaned", "warn", deleteDetail);
          }
        }
      }
      const shared = shareReasons();
      postcondition(
        "curriculum-version.one-draft-per-flow",
        shared === 0,
        shared === 0
          ? `${drafts.length} teacher-curriculum flow draft(s) resolve to ${drafts.length} distinct versions`
          : `${shared} teacher-curriculum flow draft(s) share a version with another flow`,
      );
      const notReady = drafts.filter((d) => d.reason !== null);
      const suffix = mayRearm
        ? ""
        : mutating
          ? "; the teacher.curriculum.version lease is not held, so it is not re-armed"
          : `; verb=${verb} does not re-arm it (run converge or provision)`;
      const explained = notReady.map((d) => `${d.slot} ${d.platform}: ${d.reason}${suffix}`).join("; ");
      postcondition(
        "curriculum-version.publishable",
        notReady.length === 0,
        notReady.length === 0
          ? `curriculum versions ${drafts.map((d) => d.versionId).join(", ")} are editable, unpublished fixture drafts, one per flow and platform`
          : explained,
      );
      const resolvedIds: Record<string, string> = {};
      for (const d of drafts) if (d.versionId) resolvedIds[d.idKey] = d.versionId;
      const rearmed = drafts.filter((d) => d.rearmed);
      const action: FixtureEntry["action"] =
        rearmed.length === 0 ? "reused" : rearmed.some((d) => d.previous) ? "reset" : "created";
      if (notReady.length === 0) {
        put(
          "curriculum.version_publishable",
          action,
          verified(
            `${drafts.length} fixture curriculum draft(s) are publishable, one per flow and platform (teacher detail + source excerpt re-read)` +
              (rearmed.length > 0
                ? ` — re-armed ${rearmed.map((d) => `${d.slot} ${d.platform}`).join(", ")}` +
                  (rearmed.some((d) => d.previous) ? ": the previous fixture version was no longer a publishable draft" : "")
                : "") +
              (pruneDetail ? `; ${pruneDetail}` : "") +
              (deleteDetail ? `; ${deleteDetail}` : ""),
          ),
          resolvedIds,
          { publishable: true, draftsPerFlow: 1 },
        );
      } else {
        put("curriculum.version_publishable", action, failedV(`curriculum version not publishable: ${explained}`), resolvedIds);
      }
    } catch (err) {
      put("curriculum.version_publishable", "reused", failedV(`curriculum fixture convergence errored: ${err instanceof Error ? err.message : String(err)}`));
    }
  }

  // ── caregiver.restricted (policy — the grant withholds ONE section) ────────
  diagAlias("caregiver.restricted");
  // The grant is the one caregiver.primary just converged. The section label
  // (a NAV destination, e.g. "Reports") maps to its catalogue permission key
  // (caregiver.reports.view) — the raw label never appears in a permission
  // array, so comparing it directly produced a FALSE "withheld" on a
  // fully-granted grant (final delta gap B).
  const withheldSection = env.MAESTRO_CAREGIVER_UNGRANTED_SECTION ?? "reports";
  const withheldKey = caregiverSectionPermissionKey(withheldSection);
  const caregiverEntry = entries.get("caregiver.primary");
  if (!api.grants) {
    put("caregiver.restricted", "reused", failedV("unimplemented-api: grants capability not wired (expected family-svc GET /api/access/learner/:learnerId/grants + PATCH /api/access/grants/:id/permissions via the BFF)"));
  } else if (caregiverEntry?.verification.status !== "verified") {
    put(
      "caregiver.restricted",
      "reused",
      failedV(
        "blocked by caregiver.primary: " +
          (caregiverEntry?.verification.status === "failed" ? caregiverEntry.verification.detail : "caregiver account unavailable") +
          " — the restriction PATCH itself is reachable (family-svc PATCH /api/access/grants/:id/permissions)",
      ),
    );
  } else if (!session || !alphaId) {
    put("caregiver.restricted", "reused", failedV("blocked: learner.alpha unresolved"));
  } else {
    try {
      // Holder-bound, never "any accepted caregiver grant": the restriction
      // PATCH must land on caregiver.primary's own grant, not on a coexisting
      // collaboration-holder grant.
      const holderMatches = caregiverHolderMatches;
      const grant =
        caregiverGrant ??
        (holderMatches
          ? (await api.grants.list(session, alphaId)).find(
              (g) => g.relationship === "caregiver" && (g.status ?? "") === "ACCEPTED" && holderMatches(g),
            )
          : undefined) ??
        null;
      if (!grant) {
        put("caregiver.restricted", "reused", failedV(holderMatches ? "no ACCEPTED caregiver grant for the caregiver.primary holder on learner.alpha to restrict (caregiver.primary converges it on provision/converge)" : "caregiver holder unresolvable — refusing to restrict a grant that may belong to another holder"));
      } else if (grant.permissions.includes(withheldKey)) {
        if (convergesMutable && sel("caregiver.restricted") && mayWrite("caregiver.restricted")) {
          await api.grants.patchPermissions(session, grant.id, grant.permissions.filter((p) => p !== withheldKey));
          const after = (await api.grants.list(session, alphaId)).find((g) => g.id === grant.id);
          if (after && !after.permissions.includes(withheldKey) && after.permissions.includes(CAREGIVER_BASELINE_PERMISSION)) {
            put("caregiver.restricted", "repaired", verified(`grant now WITHHOLDS section "${withheldSection}" (${withheldKey} absent; dashboard scope retained — grants re-read)`), { grantId: grant.id, withheldSection, withheldKey }, { sectionWithheld: true });
          } else {
            put("caregiver.restricted", "repaired", failedV(`restriction PATCH did not converge: ${withheldKey} ${after?.permissions.includes(withheldKey) ? "still present" : "absent"} / ${CAREGIVER_BASELINE_PERMISSION} ${after?.permissions.includes(CAREGIVER_BASELINE_PERMISSION) ? "present" : "MISSING"} on re-read`), { grantId: grant.id });
          }
        } else {
          put("caregiver.restricted", "reused", failedV(`grant still includes ${withheldKey} (section "${withheldSection}") and verb=${verb} does not repair`), { grantId: grant.id });
        }
      } else if (!grant.permissions.includes(CAREGIVER_BASELINE_PERMISSION)) {
        put("caregiver.restricted", "reused", failedV(`grant withholds "${withheldSection}" but ALSO lacks ${CAREGIVER_BASELINE_PERMISSION} — the caregiver home cannot render, so the restricted-section journey never reaches its assertion`), { grantId: grant.id });
      } else {
        put("caregiver.restricted", "reused", verified(`grant WITHHOLDS section "${withheldSection}" (${withheldKey} absent; dashboard scope present — policy read)`), { grantId: grant.id, withheldSection, withheldKey }, { sectionWithheld: true });
      }
    } catch (err) {
      put("caregiver.restricted", "reused", failedV(`caregiver-restriction convergence errored: ${err instanceof Error ? err.message : String(err)}`));
    }
  }

  // ── EXACT grant + role postconditions ─────────────────────────────────────
  diagAlias("postconditions");
  // Both are EQUALITIES against the contract, evaluated after every relationship
  // has had its chance to converge.
  // The contract counts caregiver.primary's OWN grants. Without a holder
  // binding, a holder-agnostic count would pass on another holder's grant
  // (1 = 1, wrong holder) or fail on a legitimate coexisting one (2 ≠ 1) —
  // so the equality is reported as not establishable instead.
  const grantHolderMatches = caregiverHolderMatches;
  if (api.grants && session && alphaId && sel("caregiver.primary") && !grantHolderMatches) {
    evaluatedReports.grants = true;
    grantReport.exact = false;
    postcondition(
      "grants.exact",
      false,
      "caregiver holder unresolvable — the ACCEPTED caregiver grant count cannot be bound to caregiver.primary (see caregiver.primary)",
    );
  } else if (api.grants && session && alphaId && sel("caregiver.primary") && grantHolderMatches) {
    try {
      const live = (await api.grants.list(session, alphaId)).filter(
        (g) =>
          g.relationship === canonical.grants.relationship &&
          (g.status ?? "") === canonical.grants.status &&
          grantHolderMatches(g),
      );
      evaluatedReports.grants = true;
      grantReport.actualCount = live.length;
      grantReport.withheldKey = caregiverSectionPermissionKey(
        env.MAESTRO_CAREGIVER_UNGRANTED_SECTION ?? canonical.grants.withheldSection,
      );
      grantReport.exact = live.length === grantReport.expectedCount;
      const survivor = live.length > 0 ? pickCanonicalSurvivor(live) : null;
      const missingRequired = canonical.grants.requiredPermissions.filter(
        (key) => !(survivor?.permissions ?? []).includes(key),
      );
      observe("grants", {
        acceptedCaregiverGrants: live.length,
        withheldKey: grantReport.withheldKey,
        baselineHeld: missingRequired.length === 0,
      });
      postcondition(
        "grants.exact",
        grantReport.exact,
        grantReport.exact
          ? `exactly ${grantReport.expectedCount} ACCEPTED ${canonical.grants.relationship} grant on learner.alpha` +
            (grantReport.duplicatesRepaired > 0 ? ` (${grantReport.duplicatesRepaired} duplicate(s) revoked)` : "")
          : `${live.length} ACCEPTED ${canonical.grants.relationship} grant(s) on learner.alpha, contract requires exactly ` +
            `${grantReport.expectedCount}` +
            (live.length > grantReport.expectedCount
              ? api.grants.revoke
                ? " — the surplus could not be revoked"
                : " — no grant-revoke capability is wired, so duplicates cannot be repaired"
              : ""),
      );
      postcondition(
        "grants.required-scopes",
        missingRequired.length === 0,
        missingRequired.length === 0
          ? `grant carries every required scope (${canonical.grants.requiredPermissions.join(", ")}) and withholds ${grantReport.withheldKey}`
          : `grant is missing required scope(s): ${missingRequired.join(", ")}`,
      );
    } catch (err) {
      postcondition("grants.exact", false, `grant accounting failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // Role memberships: every alias the contract names must have PROVEN its role
  // through a real sign-in this run (an unselected alias is exempt — it was
  // deliberately out of scope, not silently skipped).
  {
    const expectedRoles = Object.entries(canonical.roleMemberships).filter(([alias]) =>
      sel(alias as FixtureAlias),
    );
    const wrong = expectedRoles.filter(([alias, role]) => (observedRoles[alias] ?? role) !== role);
    const proven = expectedRoles.filter(([alias]) => observedRoles[alias]);
    // An unproven role whose alias FAILED this run is a failure, not "not
    // exercised" (Mobile E2E #595 printed "therapist.primary not exercised by
    // this verb" next to a FAILED therapist.primary). It fails roles.exact when
    // the alias is in this verb's blocking scope; outside it (a lane preflight's
    // therapist, say) it is still named as failed, and never counted as a pass.
    const failedEntry = (alias: string) => entries.get(alias as FixtureAlias)?.verification.status === "failed";
    const blocksHere = (alias: string) => aliasBlocksVerb(verb, alias as FixtureAlias);
    const unprovenFailed = expectedRoles.filter(([alias]) => !observedRoles[alias] && failedEntry(alias));
    const failedBlocking = unprovenFailed.filter(([alias]) => blocksHere(alias));
    const failedNonBlocking = unprovenFailed.filter(([alias]) => !blocksHere(alias));
    const unproven = expectedRoles.filter(([alias]) => !observedRoles[alias] && !failedEntry(alias));
    // Only an actually-PROVEN role is evidence — and only the proven ones go
    // into the projection. Filling in the contract's own expectation for an
    // alias nobody signed in as would make the component equal canonical by
    // construction, so `state.converged` could pass on roles this run never
    // exercised. The canonical side is narrowed to the same set below.
    if (proven.length > 0) {
      observe("roles", Object.fromEntries(proven.map(([alias]) => [alias, observedRoles[alias]])));
      for (const [alias] of proven) provenRoleAliases.add(alias);
    }
    const failedText = (list: Array<[string, string]>, suffix: string) =>
      list.length > 0 ? `${list.map(([a, r]) => `${a} (${r}) FAILED — role not proven${suffix}`).join("; ")}` : "";
    const parts = [
      wrong.length > 0
        ? `role mismatch: ${wrong.map(([alias, role]) => `${alias} expected ${role}, signed in as ${observedRoles[alias]}`).join("; ")}`
        : "",
      failedText(failedBlocking, ""),
      proven.length > 0 ? `role memberships proven by a real sign-in: ${proven.map(([a, r]) => `${a}=${r}`).join(", ")}` : "",
      failedText(failedNonBlocking, ` (non-blocking for ${verb})`),
      unproven.length > 0 ? `${unproven.map(([a]) => a).join(", ")} not exercised by this verb` : "",
    ].filter(Boolean);
    postcondition(
      "roles.exact",
      wrong.length === 0 && failedBlocking.length === 0,
      parts.length > 0
        ? parts.join("; ")
        : `no role membership was exercised by this run${
            expectedRoles.length > 0 ? ` (${expectedRoles.map(([a]) => a).join(", ")} were not signed in)` : ""
          } — nothing to contradict, and nothing proven either`,
    );
  }

  // ── generic fingerprints: env secrets per alias bridge ─────────────────────
  for (const entry of entries.values()) {
    for (const bridge of ALIAS_ENV_BRIDGE[entry.alias] ?? []) {
      if (!bridge.secret) continue;
      const value = env[bridge.env];
      if (value) entry.fingerprints[bridge.env] = fingerprint(value);
    }
  }

  // ── --only: unselected aliases are NOT SELECTED, with an explicit reason ───
  // (never a silent pass, never a failure, never blocking — they were not
  // required by this restricted run; readiness lists them as notSelected).
  if (only) {
    const reason = `not selected: --only restricted ${verb} to ${[...only].join(", ")}`;
    for (const alias of FIXTURE_ALIASES) {
      if (!only.has(alias)) {
        entries.set(alias, {
          alias,
          resolvedIds: {},
          expectedState: {},
          fingerprints: {},
          verification: { status: "not-selected", reason },
          action: "reused",
        });
      }
    }
  }

  // ── resolvedEnv: non-secret env bridge for THIS run's verified state ───────
  // CI adopts these over the static repo vars so the health gate and device
  // flows describe the exact records this run converged — after provision the
  // suite targets the canonical E2E Alpha/Beta learners, not whatever legacy
  // ids the vars still carry. Runs after the --only exclusion pass, and only
  // VERIFIED aliases contribute. Secret env names are structurally refused —
  // leased tokens travel only through --secrets-out.
  const resolvedEnv: Record<string, string> = {};
  const putResolvedEnv = (alias: FixtureAlias, values: Record<string, string | undefined>) => {
    if (entries.get(alias)?.verification.status !== "verified") return;
    for (const [envName, value] of Object.entries(values)) {
      if (!value || isSecretEnvName(envName)) continue;
      resolvedEnv[envName] = value;
    }
  };
  const rid = (alias: FixtureAlias, key: string): string | undefined => {
    const v = entries.get(alias)?.resolvedIds[key];
    return typeof v === "string" && v.length > 0 ? v : undefined;
  };
  putResolvedEnv("learner.alpha", {
    MAESTRO_LEARNER_ID: rid("learner.alpha", "learnerId"),
    // NAME vars carry the TILE-FACING first name (the split wire's firstName),
    // because that is the exact string PinGate/LearnerHome interpolate into
    // "Hi {name}!" — the full stored name never renders on-device (#182).
    MAESTRO_LEARNER_A_NAME: tileFirstName(ALIAS_NAMES.alpha),
    MAESTRO_LEARNER_NAME: tileFirstName(ALIAS_NAMES.alpha),
  });
  putResolvedEnv("learner.beta", {
    MAESTRO_LEARNER2_ID: rid("learner.beta", "learnerId"),
    MAESTRO_LEARNER_B_NAME: tileFirstName(ALIAS_NAMES.beta),
  });
  putResolvedEnv("learner.setup_incomplete", {
    MAESTRO_SETUP_LEARNER_ID: rid("learner.setup_incomplete", "learnerId"),
    MAESTRO_SETUP_LEARNER_NAME: tileFirstName(ALIAS_NAMES.setup),
  });
  putResolvedEnv("learner.baseline_handoff", {
    MAESTRO_BASELINE_LEARNER_ID: rid("learner.baseline_handoff", "learnerId"),
    MAESTRO_BASELINE_LEARNER_NAME: rid("learner.baseline_handoff", "learnerName"),
  });
  putResolvedEnv("learner.foreign", {
    MAESTRO_FOREIGN_LEARNER_ID: rid("learner.foreign", "learnerId"),
    MAESTRO_FOREIGN_LEARNER_NAME: tileFirstName(ALIAS_NAMES.foreign),
  });
  putResolvedEnv("quiz.assigned_unsubmitted", { MAESTRO_QUIZ_ID: rid("quiz.assigned_unsubmitted", "quizId") });
  putResolvedEnv("classroom.teacher_primary", { MAESTRO_CLASSROOM_ID: rid("classroom.teacher_primary", "classroomId") });
  // One learner per platform, under the platform-qualified manifest name;
  // adoption exports the lane's own value as the plain MAESTRO_IEP_LEARNER_ID.
  putResolvedEnv(
    "learner.iep_canonical",
    Object.fromEntries(
      BRIDGE_PLATFORMS.map((platform) => [
        platformEnvName("MAESTRO_IEP_LEARNER_ID", platform),
        rid("learner.iep_canonical", iepCanonicalResolvedIdKey(platform)),
      ]),
    ),
  );
  putResolvedEnv("homework.ready", { MAESTRO_ASSIGNMENT_ID: rid("homework.ready", "assignmentId") });
  // The EXACT not-started lesson run this generation provisioned: the health
  // gate re-reads THIS session id (never "any ready run"), and a consumed run
  // therefore fails preflight before a simulator boots.
  putResolvedEnv("lesson_run.beta_not_started", { MAESTRO_LESSON_RUN_ID: rid("lesson_run.beta_not_started", "sessionId") });
  putResolvedEnv("resource.article", { MAESTRO_RESOURCE_SLUG: rid("resource.article", "slug") ?? resourceSlug });
  putResolvedEnv("caregiver.restricted", { MAESTRO_CAREGIVER_UNGRANTED_SECTION: withheldSection });
  putResolvedEnv("billing.pro_upgrade_subject", {
    MAESTRO_PRO_SUBJECT: rid("billing.pro_upgrade_subject", "subject"),
  });
  putResolvedEnv("lesson_tutor.content_qualified", {
    // The contract-selected lesson tutor. Emitted only when the content alias
    // VERIFIED (putResolvedEnv's own gate) — which itself requires the
    // entitlement alias verified — so a flow can never tap a tutor slug the
    // lesson learner cannot start.
    MAESTRO_LESSON_TUTOR_SLUG: rid("lesson_tutor.content_qualified", "tutorSlug"),
  });
  putResolvedEnv("notification.destination_rows", {
    MAESTRO_NOTIF_SESSION_ID: rid("notification.destination_rows", "sessionId"),
    MAESTRO_NOTIF_LEGACY_ID: rid("notification.destination_rows", "legacyId"),
  });
  putResolvedEnv("session.completed_alpha", {
    MAESTRO_SESSION_ID: rid("session.completed_alpha", "sessionId"),
  });
  // One draft per flow AND platform, under the platform-qualified manifest
  // name; adoption exports the lane's own value as the plain name.
  putResolvedEnv(
    "curriculum.version_publishable",
    Object.fromEntries(
      BRIDGE_PLATFORMS.flatMap((platform) =>
        CURRICULUM_DRAFT_SLOTS.map(({ slot, env: envName }) => [
          platformEnvName(envName, platform),
          rid("curriculum.version_publishable", curriculumResolvedIdKey(slot, platform)),
        ]),
      ),
    ),
  );
  putResolvedEnv("focus.entitlement", {
    MAESTRO_FOCUS_ENTITLEMENT_LEARNER_ID: rid("focus.entitlement", "learnerId"),
  });

  // ── manifest assembly ──────────────────────────────────────────────────────
  const ordered: FixtureEntry[] = [];
  for (const alias of FIXTURE_ALIASES) {
    const e = entries.get(alias);
    if (e) ordered.push(e);
    else ordered.push({ alias, resolvedIds: {}, expectedState: {}, fingerprints: {}, verification: failedV("controller produced no result for this alias (internal gap — treat as failed, never unverified)"), action: "reused" });
  }

  const cleanupStatus: JourneyFixtureManifest["cleanup"] =
    verb === "preflight"
      ? {
          status: "pending",
          detail:
            "lane holds its exclusive mutable-identity lease for the flow that follows — run cleanup when the lane finishes " +
            "(an abandoned lease expires on its own and the next lane recovers it)",
        }
      : verb === "provision" || verb === "converge"
      ? { status: "pending", detail: "lease active — run cleanup after the consuming suite" }
      : verb === "verify"
        ? { status: "not-required", detail: "read-only verification" }
        : verb === "reset"
          ? { status: "reset", detail: "mutated content state re-armed where a reset API exists" }
          : verb === "renew" && renewHolds
            ? {
                status: "pending",
                detail:
                  "per-suite tokens re-leased; this lane holds invite.collaboration for the journey that consumes the " +
                  "invitation — run cleanup with the same --lane when it finishes (an abandoned lease expires on its own)",
              }
          : verb === "renew"
            ? { status: "renewed", detail: "per-suite tokens re-leased; lease expiry extended" }
            : { status: "complete", detail: "lease released; per-run artifacts removed; durable family accounts preserved" };

  // ── CYCLE the lease (every converging verb except preflight) ──────────────
  // Held only across this run's writes. `preflight` deliberately keeps its
  // lease — the device flow it precedes is the reason it took one.
  if (leaseManager && verb !== "preflight" && verb !== "cleanup" && !renewHolds) {
    diagAlias("leases");
    for (const { resource, outcome, mode } of await leaseManager.releaseAll()) {
      const entry = leaseEntries.find((l) => l.resource === resource && l.mode === mode && l.status === "held");
      if (!entry) continue;
      entry.status = outcome.released ? "released" : "held";
      const why = outcome.reason === "store-error" && outcome.detail ? `store-error: ${outcome.detail}` : outcome.reason;
      entry.detail = outcome.released
        ? `held across this ${verb}'s writes, then released for the lanes that follow`
        : `RELEASE FAILED after this ${verb} (${why}) — the lease stands until it expires at ${entry.expiresAt}`;
      if (!outcome.released) {
        postcondition(
          "lease.released",
          false,
          `could not release "${resource}" after ${verb} (${why}) — lane preflights will be refused until it expires`,
        );
      }
    }
  }

  // ── State hashes: before / intended-canonical / after ─────────────────────
  // `canonical` comes from the contract alone, so it moves only when
  // required-state.yaml moves. `after === canonical` IS the convergence claim,
  // and two runs against the same converged staging must produce the same
  // `after` — that is the idempotence the lanes depend on.
  // Role memberships are PER-IDENTITY, so a run scoped with `--only` is
  // measured against the scoped contract: an alias this run was told not to
  // touch has no role to prove, and holding it against the full contract would
  // manufacture a divergence. Every OTHER component (the roster above all) is
  // namespace-wide and is never scoped down — a lane restricted to a few
  // aliases must still find the whole E2E namespace exact.
  const canonicalProj = canonicalProjection(canonical);
  canonicalProj.roles = Object.fromEntries(
    Object.entries(canonicalProj.roles).filter(
      ([alias]) => sel(alias as FixtureAlias) && provenRoleAliases.has(alias),
    ),
  );
  const canonicalHash = hashProjection(canonicalProj);
  const scopedBefore = scopeProjection(observedBefore, canonicalProj, seenBefore);
  const scopedAfter = scopeProjection(observedAfter, canonicalProj, seenBefore);
  const afterHash = hashProjection(scopedAfter);
  const stateHashes: FixtureStateHashes = {
    before: hashProjection(scopedBefore),
    canonical: canonicalHash,
    after: afterHash,
    converged: afterHash === canonicalHash,
  };
  const evaluated = PROJECTION_COMPONENTS.filter((c) => seenBefore.has(c));
  const divergent = diffProjections(scopedAfter, canonicalProj);
  // A run that OBSERVED nothing cannot claim convergence: the hashes would match
  // only because every component fell back to the canonical value. On a verb
  // that converges something, "I read nothing" is a failure, not a pass.
  const observedSomething = evaluated.length > 0;
  const convergenceProven = stateHashes.converged && (observedSomething || !(convergesNamespace || convergesMutable));
  postcondition(
    "state.converged",
    convergenceProven,
    !observedSomething
      ? `this run read no contractual state, so convergence is UNPROVEN (the hashes match only because every ` +
        `component fell back to the canonical value) — see the alias failures above for why nothing could be read`
      : stateHashes.converged
      ? `observed E2E-namespace state matches the intended canonical state (${canonicalHash}); ` +
        `components evaluated: ${evaluated.join(", ") || "(none — this verb read nothing contractual)"}`
      : `observed state ${afterHash} ≠ intended canonical state ${canonicalHash} — divergent component(s): ` +
        `${divergent.join(", ")} ` +
        (verb === "verify" || verb === "renew"
          ? `(verb=${verb} only reads; run converge or preflight to repair)`
          : "(see the failing postconditions above for the exact divergence)"),
  );

  const failedPostconditions = postconditions.filter((pc) => pc.status === "fail");

  // The release this manifest was converged against. Local runs without a
  // resolved release carry the all-zeros SHA, which no CI adoption matches —
  // fail-closed by construction, never a silent pass on the wrong release.
  const releaseSha = /^[0-9a-f]{40}$/.test((opts.releaseSha ?? "").toLowerCase())
    ? (opts.releaseSha as string).toLowerCase()
    : "0".repeat(40);
  // Identity block: IDs only. The learner ids come from the entries so a
  // failed alias never contributes a stale id.
  const learnerIds: Record<string, string> = {};
  for (const [alias, key] of [
    ["learner.alpha", "learnerId"],
    ["learner.beta", "learnerId"],
    ["learner.setup_incomplete", "learnerId"],
    ["learner.foreign", "learnerId"],
  ] as const) {
    const value = entries.get(alias)?.resolvedIds[key];
    if (entries.get(alias)?.verification.status === "verified" && value) learnerIds[alias] = value;
  }

  const failures = ordered
    .filter((e) => e.verification.status === "failed")
    .map((e) => ({ alias: e.alias, detail: (e.verification as { detail: string }).detail }));
  const aliasBlocking = failures.filter((f) => aliasBlocksVerb(verb, f.alias));
  // A failed POSTCONDITION blocks every verb that converges anything: the
  // contract could not be established, so the lane must stop BEFORE Maestro.
  // Read-only verbs report them without blocking (they were never asked to
  // repair), except a refused lease, which is always a hard stop.
  const postconditionsBlock = convergesNamespace || convergesMutable;
  const blockingPostconditionList = failedPostconditions.filter((pc) => postconditionsBlock || pc.name.startsWith("lease."));
  const blockingPostconditionNames = blockingPostconditionList.map((pc) => pc.name);
  const blockingPostconditions = blockingPostconditionList.map((pc) => ({
    alias: "parent.primary" as FixtureAlias,
    detail: `postcondition ${pc.name} FAILED — ${pc.detail}`,
  }));
  const seenBlocking = new Set(aliasBlocking.map((f) => `${f.alias}:${f.detail}`));
  const blockingFailures = [
    ...aliasBlocking,
    ...blockingPostconditions.filter((f) => !seenBlocking.has(`${f.alias}:${f.detail}`)),
  ];

  // ── Aggregate READINESS (distinct from stateHashes.converged) ──────────────
  // stateHashes.converged only says the OBSERVED components equal the canonical
  // projection; a component this run never observed takes its canonical value,
  // so it could read true next to a FAILED alias (Mobile E2E #595: converged=true
  // while therapist.primary failed). Readiness is the whole verdict: every alias
  // this verb was required to verify IS verified, and no blocking postcondition
  // failed. It is exactly the CLI's exit decision, carried in the manifest.
  const requiredAliases = FIXTURE_ALIASES.filter((alias) => sel(alias) && aliasBlocksVerb(verb, alias));
  const failedRequired = requiredAliases.filter((alias) => entries.get(alias)?.verification.status !== "verified");
  const readiness: FixtureReadiness = {
    status: blockingFailures.length === 0 && failedRequired.length === 0 ? "ready" : "not-ready",
    required: requiredAliases,
    failedAliases: failedRequired,
    failedPostconditions: [...new Set(blockingPostconditionNames)],
    notSelected: FIXTURE_ALIASES.filter((alias) => !sel(alias)),
  };

  const manifest: JourneyFixtureManifest = {
    schemaVersion: FIXTURE_SCHEMA_VERSION,
    fixtureRevision: revision,
    releaseSha,
    // Fixture generation: strictly increasing per producing run; unique with
    // lease.leaseId + owner. Consumers record it in lane-result.json.
    generation: now.getTime(),
    environment,
    lease: {
      ...lease,
      leaseId: randomUUID(),
      issuedAt: nowIso,
      lane,
      leaseOwner: leaseOwnerId,
      ...(leaseEntries.length > 0 ? { mutable: leaseEntries } : {}),
    },
    owner,
    generatedAt: nowIso,
    ...(session
      ? {
          identity: {
            ...(session.tenantId ? { tenantId: session.tenantId } : {}),
            ...(session.userId ? { parentUserId: session.userId } : {}),
            ...(Object.keys(learnerIds).length > 0 ? { learnerIds } : {}),
          },
        }
      : {}),
    checksums: {
      requiredState: contentChecksum(opts.requiredStateText),
      resolvedEnv: resolvedEnvChecksum(Object.keys(resolvedEnv).length > 0 ? resolvedEnv : undefined),
    },
    entries: ordered,
    ...(Object.keys(resolvedEnv).length > 0 ? { resolvedEnv } : {}),
    stateHashes,
    ...(evaluatedReports.roster ? { roster: rosterReport } : {}),
    ...(evaluatedReports.grants ? { grants: grantReport } : {}),
    ...(evaluatedReports.subjectSelection ? { subjectSelection: subjectReport } : {}),
    postconditions,
    readiness,
    cleanup: cleanupStatus,
  };

  assertValidManifest(manifest);

  // SECRET SELF-CHECK: refuse to hand back a manifest that embeds any secret
  // env value OR any raw token leased this run. This runs on the exact
  // serialization the CLI would write.
  const serializedManifest = JSON.stringify(manifest, null, 2);
  const leaks = scanForSecretLeaks(serializedManifest, env);
  for (const [name, value] of Object.entries(leasedSecrets)) {
    if (value && value.length >= 4 && serializedManifest.includes(value)) leaks.push(`leased:${name}`);
  }
  if (leaks.length > 0) {
    // Name WHERE each leak sits — with every known secret value masked — so a
    // refusal is diagnosable instead of an opaque verdict. Nothing secret is
    // echoed: the snippet passes through the same masking as the scan inputs.
    const allSecretValues = [...Object.values(env), ...Object.values(leasedSecrets)].filter(
      (v): v is string => typeof v === "string" && v.length >= 4,
    );
    const details = leaks.map((name) => {
      const raw = name.startsWith("leased:") ? leasedSecrets[name.slice("leased:".length)] : env[name];
      if (!raw) return `${name}: (value unavailable)`;
      const tokenAt = secretTokenIndex(serializedManifest, raw);
      const at = tokenAt !== -1 ? tokenAt : serializedManifest.indexOf(raw);
      if (at < 0) return `${name}: (occurrence not re-locatable)`;
      let ctx = serializedManifest.slice(Math.max(0, at - 60), Math.min(serializedManifest.length, at + raw.length + 60));
      for (const v of allSecretValues) ctx = ctx.split(v).join("∎".repeat(v.length));
      return `${name} at char ${at}: …${ctx.replace(/\n/g, "\\n")}…`;
    });
    throw new Error(
      `SECRET LEAK REFUSAL: serialized manifest contains the value of secret env var(s) [${leaks.join(", ")}] — refusing to emit it\n  ${details.join("\n  ")}`,
    );
  }

  const audit: AuditEvent = {
    timestamp: nowIso,
    verb,
    base: opts.base,
    namespace: opts.namespace,
    platform: opts.platform,
    lane,
    revision,
    owner,
    aliasesTouched: ordered.filter((e) => e.action !== "reused").map((e) => e.alias),
    verified: ordered.filter((e) => e.verification.status === "verified").length,
    failed: failures.length,
    rosterExtrasRemoved: rosterReport.extraRemoved,
    duplicatesRepaired: rosterReport.duplicatesRepaired + grantReport.duplicatesRepaired,
    subjectSelectionReset: subjectReport.reset,
    leasesHeld: leaseEntries.filter((l) => l.status === "held").map((l) => l.resource),
    leasesReleased: leaseEntries.filter((l) => l.status === "released").map((l) => l.resource),
    beforeStateHash: stateHashes.before,
    afterStateHash: stateHashes.after,
    canonicalStateHash: stateHashes.canonical,
    postconditionsFailed: failedPostconditions.map((pc) => pc.name),
    outcome: blockingFailures.length === 0 ? "converged" : "failed",
  };

  // Best-effort staging audit POST (session-scoped web /api/audit); the local
  // audit log + workflow summary remain the canonical audit record.
  if (api.audit && session) {
    try {
      await api.audit.post(session, {
        action: `e2e_fixture_${verb}`,
        resource: `fixture-lease/${opts.namespace}`,
        subjectId: alphaId || session.userId,
      });
    } catch {
      /* the local audit log is the record when the staging POST is unavailable */
    }
  }

  return { manifest, serializedManifest, failures, blockingFailures, leasedSecrets, postconditions, leases: leaseEntries, audit };
}
