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
  type LtiDb,
  type LaunchPersistInput,
  type LaunchPersistResult,
  type PlatformLookupRecord,
  type OidcSecretKind,
  type OidcConsumeResult,
  type LtiContextRecord,
  type ContextMembershipRecord,
  type LaunchUserInput,
} from "./persistence.js";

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
