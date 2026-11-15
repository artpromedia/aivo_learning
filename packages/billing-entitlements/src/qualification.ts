import { isAbsolute, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Redis } from "ioredis";

export interface EnrollmentRequest {
  operation:
    | "checkout"
    | "free"
    | "subjects"
    | "provider-assignment"
    | "sponsored-seat";
  paymentProvider?: "stripe" | "apple" | "google";
  tenantId: string | null;
  learnerId: string | null;
  planId: string;
  subjects?: readonly string[];
  actorId?: string;
  actorTenantId?: string;
  routeId?: string;
  certificationToken?: string;
}

export interface CertificationReservation {
  permitSha256: string;
  tokenSha256: string;
  candidateSha: string;
  repository: string;
  expiresAt: string;
  actorId: string;
  actorTenantId: string;
  tenantId: string;
  learnerId: string | null;
  routeId: string;
}

type EnrollmentDecision = {
  allowed: boolean;
  reason?: string;
  certificationReservation?: CertificationReservation;
};

export interface EnrollmentPolicy {
  resolveInput(db: any, request: EnrollmentRequest): Promise<unknown>;
  authorize(input: unknown): EnrollmentDecision;
  reserveCertification?(reservation: CertificationReservation): Promise<boolean>;
}

const policies = new WeakMap<object, EnrollmentPolicy>();
const certificationGrants = new WeakMap<object, { request: EnrollmentRequest; reservation: string }>();
const observations = new WeakMap<
  object,
  {
    workerId: string;
    installedAt: string;
    policySha256: string;
    readerSha256: string;
    configSha256: string;
    baselineConfigSha256: string;
    service?: "web" | "billing";
    certificationPermitSha256: string | null;
    env: NodeJS.ProcessEnv;
    identity: {
      candidateSha: string | null;
      repository: string | null;
      environment: string | null;
    };
  }
>();
export const hasEnrollmentPolicy = (db: object) => policies.has(db);

export function certificationRequestContext(
  actor: { id?: string; sub?: string; tenantId?: string | null },
  headers: { get(name: string): string | null } | Record<string, string | string[] | undefined>,
  routeId: string,
) {
  const token = typeof (headers as { get?: unknown }).get === "function"
    ? (headers as { get(name: string): string | null }).get("x-aivo-certification-token")
    : (headers as Record<string, string | string[] | undefined>)["x-aivo-certification-token"];
  return {
    actorId: actor.id ?? actor.sub,
    actorTenantId: actor.tenantId ?? undefined,
    routeId,
    ...(token != null ? { certificationToken: typeof token === "string" ? token : "INVALID" } : {}),
  };
}

const hash = (bytes: string | Buffer) =>
  createHash("sha256").update(bytes).digest("hex");
const configurationNames = [
  "AIVO_RELEASE_SHA",
  "AIVO_RELEASE_ENVIRONMENT",
  "AIVO_RELEASE_REPOSITORY",
  "AIVO_P11_MAX_AGE_HOURS",
  "AIVO_ENROLLMENT_POLICY_ROOT",
  "AIVO_ENROLLMENT_READER_MODULE",
  "AIVO_RELEASE_MANIFEST_SHA256",
  "AIVO_CERTIFICATION_ISSUER_WORKFLOW_ID",
];
const configurationFiles = [
  "AIVO_P11_CERTIFICATE",
  "AIVO_OFFER_BINDINGS",
  "AIVO_RELEASE_REQUIREMENTS",
  "AIVO_RELEASE_MATRIX",
  "AIVO_LEARNER_SCOPE_READER",
  "AIVO_P01_PRE_MUTATION_VERDICT",
  "AIVO_P01_POLICY",
];
export async function enrollmentBaselineConfigDigest(env: NodeJS.ProcessEnv, service?: "web" | "billing") {
  const values = await Promise.all(
    configurationFiles.map(async (name) =>
      env[name] ? hash(await readFile(env[name]!)) : null,
    ),
  );
  return hash(
    JSON.stringify([
      service ?? null,
      configurationNames.map((name) => env[name] ?? null),
      values,
      ["PRODUCTION_CERTIFICATE_HMAC_KEY", "CANDIDATE_EVIDENCE_HMAC_KEY", "AIVO_OFFER_BINDINGS_HMAC_KEY"].map((name) => env[name] ? hash(env[name]!) : null),
    ]),
  );
}

async function configurationDigest(env: NodeJS.ProcessEnv, service?: "web" | "billing") {
  return hash(JSON.stringify([
    await enrollmentBaselineConfigDigest(env, service),
    env.AIVO_CERTIFICATION_NONCE_REDIS_URL ? hash(env.AIVO_CERTIFICATION_NONCE_REDIS_URL) : null,
    env[service === "web" ? "AIVO_CERTIFICATION_WEB_PERMIT_HMAC_KEY" : "AIVO_CERTIFICATION_BILLING_PERMIT_HMAC_KEY"]
      ? hash(env[service === "web" ? "AIVO_CERTIFICATION_WEB_PERMIT_HMAC_KEY" : "AIVO_CERTIFICATION_BILLING_PERMIT_HMAC_KEY"]!)
      : null,
  ]));
}

async function mountedPermitSha256(env: NodeJS.ProcessEnv) {
  const path = env.AIVO_CERTIFICATION_PERMIT_FILE;
  if (!path) return null;
  if (!isAbsolute(path)) throw new Error("AIVO_CERTIFICATION_PERMIT_FILE must be absolute");
  try {
    const permit = JSON.parse(await readFile(path, "utf8"));
    if (!permit || typeof permit !== "object" || typeof permit.integrity?.sha256 !== "string")
      throw new Error("Mounted certification permit is malformed");
    return permit.integrity.sha256;
  } catch (error: any) {
    if (error?.code === "ENOENT") return null;
    throw error;
  }
}

/** SET-NX and its hash-only audit are atomic across workers; no failed product mutation releases the claim. */
export async function reserveCertificationNonce(redis: Pick<Redis, "eval">, reservation: CertificationReservation) {
  const ttl = Date.parse(reservation.expiresAt) - Date.now();
  if (!Number.isSafeInteger(ttl) || ttl <= 0 || ttl > 300_000) return false;
  const namespace = `aivo:certification:${hash(reservation.repository)}:${reservation.candidateSha}`;
  const result = await redis.eval(
    `local kind=redis.call('TYPE',KEYS[2]).ok
     if kind~='none' and kind~='stream' then return 0 end
     if not redis.call('SET',KEYS[1],ARGV[1],'PX',ARGV[2],'NX') then return 0 end
     redis.call('XADD',KEYS[2],'*','reservation',ARGV[1])
     return 1`,
    2,
    `${namespace}:${reservation.permitSha256}:${reservation.tokenSha256}`,
    `${namespace}:audit`,
    JSON.stringify(reservation),
    ttl,
  );
  return result === 1;
}

export function enrollmentObserverAuthorized(
  authorization: string | undefined,
  env = process.env,
) {
  const expected = env.AIVO_ENROLLMENT_OBSERVER_TOKEN;
  if (
    !expected ||
    expected.length < 32 ||
    !authorization?.startsWith("Bearer ")
  )
    return false;
  // SHA-256 digests are a fixed length, so the compare is constant time and
  // does not reveal the configured token's length either.
  const digest = (value: string) => createHash("sha256").update(value, "utf8").digest();
  return timingSafeEqual(digest(authorization.slice(7)), digest(expected));
}

/** Reads only the policy installed on the serving database object; never initializes a diagnostic database. */
export async function enrollmentRuntimeSnapshot(db: object) {
  const installed = observations.get(db);
  if (!installed || !policies.has(db))
    return {
      schema: "aivo.enrollment-runtime/v1",
      state: "LEGACY" as const,
      observedAt: new Date().toISOString(),
    };
  let current: string | null = null;
  let permitSha256: string | null = null;
  let permitReadable = true;
  try {
    current = await configurationDigest(installed.env, installed.service);
    permitSha256 = await mountedPermitSha256(installed.env);
  } catch {
    permitReadable = false;
  }
  return {
    schema: "aivo.enrollment-runtime/v1",
    state:
      current === installed.configSha256 && permitReadable
        ? ("ACTIVE" as const)
        : ("STALE" as const),
    observedAt: new Date().toISOString(),
    workerId: installed.workerId,
    installedAt: installed.installedAt,
    ...installed.identity,
    policySha256: installed.policySha256,
    readerSha256: installed.readerSha256,
    configSha256: installed.configSha256,
    currentConfigSha256: current,
    baselineConfigSha256: installed.baselineConfigSha256,
    certificationPermitSha256: permitSha256,
    service: installed.service,
  };
}

export class UnsupportedEnrollmentError extends Error {
  readonly statusCode = 409;
  readonly code = "UNSUPPORTED_FEATURE";
  constructor() {
    super("This offer is not authorized for the learner's release scope");
  }
}

export function installEnrollmentPolicy(db: object, policy: EnrollmentPolicy) {
  if (
    typeof policy?.resolveInput !== "function" ||
    typeof policy?.authorize !== "function"
  )
    throw new Error("Invalid enrollment policy installation");
  const previous = policies.get(db);
  policies.set(db, policy);
  return () => {
    if (policies.get(db) !== policy)
      throw new Error("Enrollment policy changed before restoration");
    if (previous) policies.set(db, previous);
    else policies.delete(db);
  };
}

/** Both modules are operator-owned server configuration, never request-supplied or local certificate JSON. */
export async function configureEnrollmentPolicy(db: object, env = process.env, options: {
  reserveCertification?: EnrollmentPolicy["reserveCertification"];
  service?: "web" | "billing";
} = {}) {
  const root = env.AIVO_ENROLLMENT_POLICY_ROOT;
  const readerPath = env.AIVO_ENROLLMENT_READER_MODULE;
  if (!root && !readerPath) return false;
  if (!root || !readerPath)
    throw new Error(
      "Enrollment policy requires canonical P11 modules AND an approved server-owned offer/scope reader",
    );
  if (env.AIVO_CERTIFICATION_PERMIT_FILE && !isAbsolute(env.AIVO_CERTIFICATION_PERMIT_FILE))
    throw new Error("AIVO_CERTIFICATION_PERMIT_FILE must be absolute");
  const canonical = await import(
    /* webpackIgnore: true */ pathToFileURL(
      resolve(root, "launch-enrollment-guard.mjs"),
    ).href
  );
  const readerModule = await import(
    /* webpackIgnore: true */ pathToFileURL(resolve(readerPath)).href
  );
  const policySha256 = hash(await readFile(resolve(root, "launch-enrollment-guard.mjs")));
  const readerSha256 = hash(await readFile(resolve(readerPath)));
  const baselineConfigSha256 = await enrollmentBaselineConfigDigest(env, options.service);
  const reader =
    typeof readerModule.createEnrollmentReader === "function"
      ? await readerModule.createEnrollmentReader({ env, policyRoot: root, policySha256, readerSha256, baselineConfigSha256, service: options.service })
      : readerModule;
  if (
    typeof canonical.authorizeQualifiedEnrollment !== "function" ||
    typeof reader.resolveInput !== "function"
  )
    throw new Error("Canonical P11 enrollment reader contract missing");
  let reserveCertification = options.reserveCertification;
  if (env.AIVO_CERTIFICATION_PERMIT_FILE && !reserveCertification) {
    if (env.AIVO_RELEASE_ENVIRONMENT !== "production" || !env.AIVO_CERTIFICATION_NONCE_REDIS_URL || new URL(env.AIVO_CERTIFICATION_NONCE_REDIS_URL).protocol !== "rediss:")
      throw new Error("Production certification requires protected TLS shared nonce storage");
    const redis = new Redis(env.AIVO_CERTIFICATION_NONCE_REDIS_URL, {
      lazyConnect: true, maxRetriesPerRequest: 0, enableOfflineQueue: false, retryStrategy: () => null,
    });
    await redis.connect();
    reserveCertification = (reservation) => reserveCertificationNonce(redis, reservation);
  }
  installEnrollmentPolicy(db, {
    resolveInput: reader.resolveInput,
    authorize: canonical.authorizeQualifiedEnrollment,
    reserveCertification,
  });
  observations.set(db, {
    workerId: randomUUID(),
    installedAt: new Date().toISOString(),
    policySha256,
    readerSha256,
    baselineConfigSha256,
    configSha256: await configurationDigest(env, options.service),
    service: options.service,
    certificationPermitSha256: await mountedPermitSha256(env),
    env,
    identity: {
      candidateSha: env.AIVO_RELEASE_SHA ?? null,
      repository: env.AIVO_RELEASE_REPOSITORY ?? null,
      environment: env.AIVO_RELEASE_ENVIRONMENT ?? null,
    },
  });
  return true;
}

async function authorizeInputs(
  db: any,
  request: EnrollmentRequest,
  tx = db,
  previousReservation: string | null = null,
) {
  const policy = policies.get(db);
  if (!policy) {
    if (request.certificationToken) throw new UnsupportedEnrollmentError();
    return null;
  }
  const grant = certificationGrants.get(db);
  if (grant) {
    if (request.operation !== grant.request.operation || request.tenantId !== grant.request.tenantId || request.learnerId !== grant.request.learnerId || request.planId !== grant.request.planId || JSON.stringify([...(request.subjects ?? [])].sort()) !== JSON.stringify([...(grant.request.subjects ?? [])].sort())) throw new UnsupportedEnrollmentError();
    request = { ...request, actorId: grant.request.actorId, actorTenantId: grant.request.actorTenantId, routeId: grant.request.routeId, certificationToken: grant.request.certificationToken };
    previousReservation = grant.reservation;
  }
  const input = await policy.resolveInput(
    tx,
    Object.freeze({
      ...request,
      subjects: request.subjects && Object.freeze([...request.subjects]),
    }),
  );
  const inputs = Array.isArray(input) ? input : [input];
  if (!inputs.length) throw new UnsupportedEnrollmentError();
  const decisions = inputs.map((item) => policy.authorize(item));
  if (decisions.some((decision) => decision?.allowed !== true)) throw new UnsupportedEnrollmentError();
  const reservations = decisions.map((decision) => decision.certificationReservation);
  if (reservations.some(Boolean)) {
    if (reservations.some((reservation) => !reservation)) throw new UnsupportedEnrollmentError();
    const reservation = reservations[0]!;
    const identity = JSON.stringify(reservation);
    if (reservations.some((entry) => JSON.stringify(entry) !== identity)) throw new UnsupportedEnrollmentError();
    if (previousReservation !== null) {
      if (previousReservation !== identity) throw new UnsupportedEnrollmentError();
    } else {
      try {
        if (!policy.reserveCertification || await policy.reserveCertification(reservation) !== true) throw new UnsupportedEnrollmentError();
      } catch {
        throw new UnsupportedEnrollmentError();
      }
    }
    return identity;
  }
  if (request.certificationToken) throw new UnsupportedEnrollmentError();
  return null;
}

export async function authorizeEnrollment(db: any, request: EnrollmentRequest, tx = db) {
  await authorizeInputs(db, request, tx);
}

/** A private per-request capability preserves exact rechecks across the provider's ledger, projection and reconciliation. */
export async function withEnrollmentAuthorization<T>(db: any, request: EnrollmentRequest, mutation: (authorizedDb: any) => Promise<T>): Promise<T> {
  const reservation = await authorizeInputs(db, request, db);
  if (!reservation) return mutation(db);
  const authorizedDb = new Proxy(db, {
    get(target, property) {
      const value = Reflect.get(target, property, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  policies.set(authorizedDb, policies.get(db)!);
  certificationGrants.set(authorizedDb, { request: Object.freeze({ ...request, subjects: request.subjects && Object.freeze([...request.subjects]) }), reservation });
  try {
    return await mutation(authorizedDb);
  } finally {
    certificationGrants.delete(authorizedDb);
  }
}

export async function withEnrollmentTransaction<T>(
  db: any,
  request: EnrollmentRequest,
  mutation: (tx: any) => Promise<T>,
): Promise<T> {
  const reservation = request.certificationToken ? await authorizeInputs(db, request, db) : null;
  const run = async (tx: any) => {
    const policy = policies.get(db);
    if (policy) policies.set(tx, policy);
    const grant = certificationGrants.get(db);
    if (grant) certificationGrants.set(tx, grant);
    try {
      await authorizeInputs(db, request, tx, reservation);
      return await mutation(tx);
    } finally {
      if (policy && tx !== db) policies.delete(tx);
      if (grant && tx !== db) certificationGrants.delete(tx);
    }
  };
  if (typeof db.transaction === "function") return db.transaction(run);
  if (policies.has(db))
    throw new Error(
      "Qualified enrollment requires a real database transaction",
    );
  return run(db);
}

export async function withEnrollmentPolicyTransaction<T>(
  db: any,
  mutation: (tx: any) => Promise<T>,
): Promise<T> {
  const run = async (tx: any) => {
    const policy = policies.get(db);
    if (policy) policies.set(tx, policy);
    const grant = certificationGrants.get(db);
    if (grant) certificationGrants.set(tx, grant);
    try {
      return await mutation(tx);
    } finally {
      if (policy && tx !== db) policies.delete(tx);
      if (grant && tx !== db) certificationGrants.delete(tx);
    }
  };
  if (typeof db.transaction === "function") return db.transaction(run);
  return run(db);
}
