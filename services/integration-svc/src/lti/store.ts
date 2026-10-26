/**
 * LTI runtime store — one seam over the two storage modes the service runs in.
 *
 * Production wires a Drizzle `db` handle and everything persists into the
 * migration-0045/0154 tables (see persistence.ts). Stateless dev / unit
 * tests run without a database; mirroring the service's established
 * "no db → in-memory storage" pattern (see server.ts / connectors), the
 * memory store implements the same contract so the OIDC login, nonce
 * single-use, NRPS and token-endpoint logic is exercised identically in
 * both modes. DB-backed behaviour is covered by the DATABASE_URL-gated
 * persistence suite.
 */
import { randomUUID } from "node:crypto";
import {
  persistLaunch,
  findPlatforms,
  issueOidcSecret,
  consumeOidcSecret,
  getContextWithPlatform,
  listContextMemberships,
  UnregisteredPlatformError,
  UnregisteredDeploymentError,
  PlatformOwnedByAnotherTenantError,
  registerPlatform,
  upsertAgsLineitem,
  type LtiDb,
  type RegisterPlatformInput,
  type LaunchPersistInput,
  type LaunchPersistResult,
  type PlatformLookupRecord,
  type OidcSecretKind,
  type OidcConsumeResult,
  type LtiContextRecord,
  type ContextMembershipRecord,
  type LaunchUserInput,
} from "./persistence.js";
import {
  applyLaunchAssignment,
  classroomSchoolId,
  consumeSingleUseKey,
  createDeepLinkAssignments,
  hasLiveStudentDataConsent,
  type AppliedAssignment,
  type DeepLinkAssignmentInput,
  type DeepLinkAssignmentScope,
  type LaunchAssignmentPlan,
  type LaunchUpsertPlan,
  type LaunchAssignmentScope,
} from "./assignment-binding.js";
import type { LmsActivityType, LmsAssignmentStatus, LmsGradingMode } from "@aivo/db";

export interface LtiRuntimeStore {
  findPlatforms(filter: { issuer?: string; clientId?: string }): Promise<PlatformLookupRecord[]>;
  issueOidcSecret(input: {
    kind: OidcSecretKind;
    value: string;
    issuer: string;
    clientId?: string;
    ttlMs: number;
  }): Promise<void>;
  consumeOidcSecret(kind: OidcSecretKind, value: string): Promise<OidcConsumeResult>;
  persistLaunch(input: LaunchPersistInput): Promise<LaunchPersistResult>;
  getContext(contextRowId: string): Promise<LtiContextRecord | null>;
  listMemberships(contextRowId: string): Promise<ContextMembershipRecord[]>;

  // ── IX04 ──────────────────────────────────────────────────────────────
  /** §A6: does the tenant have a live (unrevoked) student-data consent basis? */
  hasLiveStudentDataConsent(tenantId: string): Promise<boolean>;
  /** School of a same-tenant classroom (learner link-user schoolId). */
  classroomSchoolId(tenantId: string, classroomId: string): Promise<string | null>;
  /** §G4: bind / upsert the launch's lms_assignments row. */
  applyLaunchAssignment(
    scope: LaunchAssignmentScope,
    plan: LaunchAssignmentPlan,
  ): Promise<AppliedAssignment | null>;
  /** Track the launch's AGS line item under its resource link (lti_ags_lineitems). */
  trackAgsLineitem(input: {
    resourceLinkRowId: string;
    lineitemUrl: string;
    scoreMaximum: number;
    label?: string;
  }): Promise<void>;
  /** §G5: pending assignments for a deep-link selection; returns their ids in order. */
  createDeepLinkAssignments(
    scope: DeepLinkAssignmentScope,
    selections: DeepLinkAssignmentInput[],
  ): Promise<string[]>;
  /** §G1: register a platform for a tenant (cross-tenant takeover refused). */
  registerTenantPlatform(
    input: RegisterPlatformInput,
  ): Promise<{ platformId: string; deploymentIds: string[] }>;
  /** Single-use key (dynamic-registration token jti). True exactly once. */
  consumeSingleUseKey(input: {
    tenantId: string;
    route: string;
    key: string;
    expiresAt: Date;
  }): Promise<boolean>;
}

/** Drizzle-backed store — thin adapter over persistence.ts. */
export function createDbLtiStore(db: LtiDb): LtiRuntimeStore {
  return {
    findPlatforms: (filter) => findPlatforms(db, filter),
    issueOidcSecret: (input) => issueOidcSecret(db, input),
    consumeOidcSecret: (kind, value) => consumeOidcSecret(db, kind, value),
    persistLaunch: (input) => persistLaunch(db, input),
    getContext: (contextRowId) => getContextWithPlatform(db, contextRowId),
    listMemberships: (contextRowId) => listContextMemberships(db, contextRowId),
    hasLiveStudentDataConsent: (tenantId) => hasLiveStudentDataConsent(db, tenantId),
    classroomSchoolId: (tenantId, classroomId) => classroomSchoolId(db, tenantId, classroomId),
    applyLaunchAssignment: (scope, plan) => applyLaunchAssignment(db, scope, plan),
    trackAgsLineitem: async (input) => {
      await upsertAgsLineitem(db, input);
    },
    createDeepLinkAssignments: (scope, selections) => createDeepLinkAssignments(db, scope, selections),
    registerTenantPlatform: (input) => registerPlatform(db, input),
    consumeSingleUseKey: (input) => consumeSingleUseKey(db, input),
  };
}

interface MemorySecret {
  issuer: string;
  clientId?: string;
  expiresAt: number;
  consumedAt?: number;
}

export interface MemoryPlatformInput {
  issuer: string;
  clientId: string;
  jwksUrl: string;
  authTokenUrl: string;
  authLoginUrl: string;
  tenantId?: string;
  /** Registered deployment ids; when non-empty, launches must name one. */
  deployments?: string[];
  /** Extra https origins AGS line items may live on. */
  agsEndpoints?: string[];
}

/** Memory-mode lms_assignments row (the columns the LTI legs read/write). */
export interface MemoryAssignment {
  id: string;
  tenantId: string;
  provider: "lti";
  platformId: string;
  issuer: string;
  resourceLinkId: string | null;
  lineitemUrl: string | null;
  externalCourseId: string;
  classroomId: string | null;
  activityType: LmsActivityType;
  activityId: string;
  title: string;
  gradingMode: LmsGradingMode;
  scoreMaximum: number;
  createdByUserId: string | null;
  status: LmsAssignmentStatus;
}

/** In-memory store for stateless dev + unit tests. */
export class MemoryLtiStore implements LtiRuntimeStore {
  private platforms: PlatformLookupRecord[] = [];
  private deployments = new Map<string, Set<string>>();
  private secrets = new Map<string, MemorySecret>();
  private contexts = new Map<
    string,
    LtiContextRecord & { deploymentId: string; resourceLinks: Map<string, string> }
  >();
  private memberships = new Map<string, Map<string, ContextMembershipRecord>>();

  /** Register a platform (the memory-mode analogue of POST /api/lti/platforms). */
  registerPlatform(input: MemoryPlatformInput): PlatformLookupRecord {
    const existing = this.platforms.find(
      (p) => p.issuer === input.issuer && p.clientId === input.clientId,
    );
    if (existing) {
      const { deployments, ...fields } = input;
      Object.assign(existing, fields);
      if (deployments) this.deployments.set(existing.id, new Set(deployments));
      return existing;
    }
    const record: PlatformLookupRecord = {
      id: randomUUID(),
      tenantId: input.tenantId ?? "",
      issuer: input.issuer,
      clientId: input.clientId,
      jwksUrl: input.jwksUrl,
      authTokenUrl: input.authTokenUrl,
      authLoginUrl: input.authLoginUrl,
      agsEndpoints: input.agsEndpoints ?? [],
    };
    this.platforms.push(record);
    if (input.deployments) this.deployments.set(record.id, new Set(input.deployments));
    return record;
  }

  async findPlatforms(filter: {
    issuer?: string;
    clientId?: string;
  }): Promise<PlatformLookupRecord[]> {
    if (!filter.issuer && !filter.clientId) return [];
    return this.platforms.filter(
      (p) =>
        (!filter.issuer || p.issuer === filter.issuer) &&
        (!filter.clientId || p.clientId === filter.clientId),
    );
  }

  async issueOidcSecret(input: {
    kind: OidcSecretKind;
    value: string;
    issuer: string;
    clientId?: string;
    ttlMs: number;
  }): Promise<void> {
    // TTL cleanup, mirroring the DB store's opportunistic prune.
    const staleBefore = Date.now() - 60 * 60 * 1000;
    for (const [key, secret] of this.secrets) {
      if (secret.expiresAt < staleBefore) this.secrets.delete(key);
    }
    this.secrets.set(`${input.kind}:${input.value}`, {
      issuer: input.issuer,
      clientId: input.clientId,
      expiresAt: Date.now() + input.ttlMs,
    });
  }

  async consumeOidcSecret(kind: OidcSecretKind, value: string): Promise<OidcConsumeResult> {
    const secret = this.secrets.get(`${kind}:${value}`);
    if (!secret) return { status: "unknown" };
    if (secret.consumedAt) return { status: "replayed", issuer: secret.issuer };
    if (secret.expiresAt <= Date.now()) return { status: "expired", issuer: secret.issuer };
    secret.consumedAt = Date.now();
    return { status: "ok", issuer: secret.issuer, clientId: secret.clientId ?? null };
  }

  async persistLaunch(input: LaunchPersistInput): Promise<LaunchPersistResult> {
    const [platform] = await this.findPlatforms({
      issuer: input.issuer,
      clientId: input.clientId,
    });
    if (!platform) throw new UnregisteredPlatformError(input.issuer, input.clientId);
    const registered = this.deployments.get(platform.id);
    if (registered && registered.size > 0 && !registered.has(input.deploymentId)) {
      throw new UnregisteredDeploymentError(input.issuer, input.deploymentId);
    }

    let contextRowId: string | null = null;
    let resourceLinkRowId: string | null = null;
    if (input.context?.id) {
      let context = [...this.contexts.values()].find(
        (c) =>
          c.platformId === platform.id &&
          c.deploymentId === input.deploymentId &&
          c.ltiContextId === input.context!.id,
      );
      if (!context) {
        context = {
          id: randomUUID(),
          ltiContextId: input.context.id,
          label: input.context.label ?? null,
          title: input.context.title ?? null,
          platformId: platform.id,
          tenantId: platform.tenantId,
          deploymentId: input.deploymentId,
          resourceLinks: new Map(),
        };
        this.contexts.set(context.id, context);
      } else {
        context.label = input.context.label ?? context.label;
        context.title = input.context.title ?? context.title;
      }
      contextRowId = context.id;
      if (input.resourceLink?.id) {
        const known = context.resourceLinks.get(input.resourceLink.id);
        resourceLinkRowId = known ?? randomUUID();
        context.resourceLinks.set(input.resourceLink.id, resourceLinkRowId);
      }
      if (input.user?.sub) this.upsertMembership(contextRowId, input.user);
    }

    return {
      platformId: platform.id,
      tenantId: platform.tenantId || null,
      deploymentRowId: randomUUID(),
      contextRowId,
      resourceLinkRowId,
    };
  }

  private upsertMembership(contextRowId: string, user: LaunchUserInput): void {
    const roster = this.memberships.get(contextRowId) ?? new Map();
    roster.set(user.sub, {
      ltiUserId: user.sub,
      email: user.email ?? null,
      name: user.name ?? null,
      roles: user.roles ?? [],
      aivoRole: user.aivoRole ?? null,
      lastLaunchAt: new Date().toISOString(),
    });
    this.memberships.set(contextRowId, roster);
  }

  async getContext(contextRowId: string): Promise<LtiContextRecord | null> {
    const context = this.contexts.get(contextRowId);
    if (!context) return null;
    const { deploymentId: _d, resourceLinks: _r, ...record } = context;
    return record;
  }

  async listMemberships(contextRowId: string): Promise<ContextMembershipRecord[]> {
    return [...(this.memberships.get(contextRowId)?.values() ?? [])];
  }

  // ── IX04 (memory mode) ────────────────────────────────────────────────
  private consent = new Map<string, boolean>();
  private classroomSchools = new Map<string, { tenantId: string; schoolId: string }>();
  private assignments = new Map<string, MemoryAssignment>();
  private singleUse = new Set<string>();
  /** Line items tracked by launches (lti_ags_lineitems analogue). */
  readonly trackedLineitems: Array<{ resourceLinkRowId: string; lineitemUrl: string; scoreMaximum: number }> = [];

  /** Test helper — record (or revoke) a tenant's student-data consent basis. */
  setStudentDataConsent(tenantId: string, live = true): void {
    this.consent.set(tenantId, live);
  }

  /** Test helper — the school a classroom belongs to. */
  setClassroomSchool(tenantId: string, classroomId: string, schoolId: string): void {
    this.classroomSchools.set(classroomId, { tenantId, schoolId });
  }

  async hasLiveStudentDataConsent(tenantId: string): Promise<boolean> {
    return this.consent.get(tenantId) === true;
  }

  async classroomSchoolId(tenantId: string, classroomId: string): Promise<string | null> {
    const row = this.classroomSchools.get(classroomId);
    return row && row.tenantId === tenantId ? row.schoolId : null;
  }

  async applyLaunchAssignment(
    scope: LaunchAssignmentScope,
    plan: LaunchAssignmentPlan,
  ): Promise<AppliedAssignment | null> {
    if (plan.kind === "none") return null;
    if (plan.kind === "bind") {
      // Mirrors the Postgres plan: a refused bind runs the fallback upsert
      // for this resource link; the named row is never re-targeted.
      const bound = this.bindLaunchAssignment(scope, plan);
      if (bound || !plan.fallback) return bound;
      return this.upsertLaunchAssignment(scope, plan.fallback);
    }
    return this.upsertLaunchAssignment(scope, plan);
  }

  private bindLaunchAssignment(
    scope: LaunchAssignmentScope,
    plan: { assignmentId: string; lineitemUrl: string | null },
  ): AppliedAssignment | null {
    const row = this.assignments.get(plan.assignmentId);
    if (!row || row.tenantId !== scope.tenantId || row.platformId !== scope.platformId) return null;
    if (row.externalCourseId !== scope.contextId) return null;
    if (row.resourceLinkId && row.resourceLinkId !== scope.resourceLinkRowId) return null;
    const owner = [...this.assignments.values()].find(
      (a) => a.id !== row.id && a.tenantId === scope.tenantId && a.resourceLinkId === scope.resourceLinkRowId,
    );
    if (owner) return null;
    const lineitemUrl = plan.lineitemUrl ?? row.lineitemUrl;
    row.resourceLinkId = row.resourceLinkId ?? scope.resourceLinkRowId;
    row.lineitemUrl = lineitemUrl;
    row.classroomId = row.classroomId ?? scope.classroomId;
    if (row.status !== "archived" && lineitemUrl) row.status = "active";
    return { assignmentId: row.id, status: row.status };
  }

  private upsertLaunchAssignment(scope: LaunchAssignmentScope, plan: LaunchUpsertPlan): AppliedAssignment {
    const existing = [...this.assignments.values()].find(
      (a) => a.tenantId === scope.tenantId && a.provider === "lti" && a.resourceLinkId === scope.resourceLinkRowId,
    );
    if (existing) {
      existing.lineitemUrl = plan.lineitemUrl;
      existing.classroomId = existing.classroomId ?? scope.classroomId;
      if (existing.status !== "archived") existing.status = "active";
      return { assignmentId: existing.id, status: existing.status };
    }
    const row: MemoryAssignment = {
      id: randomUUID(),
      tenantId: scope.tenantId,
      provider: "lti",
      platformId: scope.platformId,
      issuer: scope.issuer,
      resourceLinkId: scope.resourceLinkRowId,
      lineitemUrl: plan.lineitemUrl,
      externalCourseId: scope.contextId,
      classroomId: scope.classroomId,
      activityType: plan.activityType,
      activityId: plan.activityId,
      title: plan.title,
      gradingMode: plan.gradingMode,
      scoreMaximum: plan.scoreMaximum,
      createdByUserId: null,
      status: "active",
    };
    this.assignments.set(row.id, row);
    return { assignmentId: row.id, status: row.status };
  }

  async trackAgsLineitem(input: {
    resourceLinkRowId: string;
    lineitemUrl: string;
    scoreMaximum: number;
  }): Promise<void> {
    const known = this.trackedLineitems.find(
      (l) => l.resourceLinkRowId === input.resourceLinkRowId && l.lineitemUrl === input.lineitemUrl,
    );
    if (known) known.scoreMaximum = input.scoreMaximum;
    else this.trackedLineitems.push({ ...input });
  }

  async createDeepLinkAssignments(
    scope: DeepLinkAssignmentScope,
    selections: DeepLinkAssignmentInput[],
  ): Promise<string[]> {
    return selections.map((s) => {
      const row: MemoryAssignment = {
        id: randomUUID(),
        tenantId: scope.tenantId,
        provider: "lti",
        platformId: scope.platformId,
        issuer: scope.issuer,
        resourceLinkId: null,
        lineitemUrl: null,
        externalCourseId: scope.contextId,
        classroomId: scope.classroomId,
        activityType: s.activityType,
        activityId: s.activityId,
        title: s.title,
        gradingMode: s.gradingMode,
        scoreMaximum: s.scoreMaximum,
        createdByUserId: scope.createdByUserId,
        status: "pending_link",
      };
      this.assignments.set(row.id, row);
      return row.id;
    });
  }

  async registerTenantPlatform(
    input: RegisterPlatformInput,
  ): Promise<{ platformId: string; deploymentIds: string[] }> {
    const existing = this.platforms.find(
      (p) => p.issuer === input.issuer && p.clientId === input.clientId,
    );
    if (existing && existing.tenantId !== input.tenantId) {
      throw new PlatformOwnedByAnotherTenantError();
    }
    const deploymentIds = (input.deployments ?? []).map((d) => d.deploymentId);
    const prior = existing ? [...(this.deployments.get(existing.id) ?? [])] : [];
    const record = this.registerPlatform({
      issuer: input.issuer,
      clientId: input.clientId,
      jwksUrl: input.jwksUrl,
      authTokenUrl: input.authTokenUrl,
      authLoginUrl: input.authLoginUrl,
      tenantId: input.tenantId,
      agsEndpoints: input.agsEndpoints ?? existing?.agsEndpoints ?? [],
      ...(deploymentIds.length > 0 ? { deployments: [...new Set([...prior, ...deploymentIds])] } : {}),
    });
    return { platformId: record.id, deploymentIds: deploymentIds.map(() => randomUUID()) };
  }

  /** Test helper — the deployments a platform registration lists. */
  debugDeployments(platformId: string): string[] {
    return [...(this.deployments.get(platformId) ?? [])];
  }

  async consumeSingleUseKey(input: {
    tenantId: string;
    route: string;
    key: string;
    expiresAt: Date;
  }): Promise<boolean> {
    const k = `${input.tenantId}|${input.route}|${input.key}`;
    if (this.singleUse.has(k)) return false;
    this.singleUse.add(k);
    return true;
  }

  /** Test helper — enumerate lms_assignments rows. */
  debugAssignments(): MemoryAssignment[] {
    return [...this.assignments.values()].map((a) => ({ ...a }));
  }

  /** Test helper — enumerate persisted contexts (memory mode has no SQL to query). */
  debugContexts(): LtiContextRecord[] {
    return [...this.contexts.values()].map(({ deploymentId: _d, resourceLinks: _r, ...c }) => c);
  }
}

export function createMemoryLtiStore(): MemoryLtiStore {
  return new MemoryLtiStore();
}

/** Resolve the store for a route-registration call: db-backed when wired, memory otherwise. */
export function resolveLtiStore(db?: LtiDb, store?: LtiRuntimeStore): LtiRuntimeStore {
  if (store) return store;
  if (db) return createDbLtiStore(db);
  return createMemoryLtiStore();
}
