import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";

export interface EnrollmentRequest {
  operation:
    | "checkout"
    | "free"
    | "subjects"
    | "provider-assignment"
    | "sponsored-seat";
  tenantId: string | null;
  learnerId: string | null;
  planId: string;
  subjects?: readonly string[];
}

export interface EnrollmentPolicy {
  resolveInput(db: any, request: EnrollmentRequest): Promise<unknown>;
  authorize(input: unknown): { allowed: boolean; reason?: string };
}

const policies = new WeakMap<object, EnrollmentPolicy>();
const observations = new WeakMap<
  object,
  {
    workerId: string;
    installedAt: string;
    policySha256: string;
    readerSha256: string;
    configSha256: string;
    env: NodeJS.ProcessEnv;
    identity: {
      candidateSha: string | null;
      repository: string | null;
      environment: string | null;
    };
  }
>();
export const hasEnrollmentPolicy = (db: object) => policies.has(db);

const hash = (bytes: string | Buffer) =>
  createHash("sha256").update(bytes).digest("hex");
const configurationNames = [
  "AIVO_RELEASE_SHA",
  "AIVO_RELEASE_ENVIRONMENT",
  "AIVO_RELEASE_REPOSITORY",
  "AIVO_P11_MAX_AGE_HOURS",
  "AIVO_ENROLLMENT_POLICY_ROOT",
  "AIVO_ENROLLMENT_READER_MODULE",
];
const configurationFiles = [
  "AIVO_P11_CERTIFICATE",
  "AIVO_OFFER_BINDINGS",
  "AIVO_RELEASE_REQUIREMENTS",
  "AIVO_RELEASE_MATRIX",
  "AIVO_LEARNER_SCOPE_READER",
];
async function configurationDigest(env: NodeJS.ProcessEnv) {
  const values = await Promise.all(
    configurationFiles.map(async (name) =>
      env[name] ? hash(await readFile(env[name]!)) : null,
    ),
  );
  return hash(
    JSON.stringify([
      configurationNames.map((name) => env[name] ?? null),
      values,
    ]),
  );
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
  const supplied = Buffer.from(authorization.slice(7));
  const token = Buffer.from(expected);
  return supplied.length === token.length && timingSafeEqual(supplied, token);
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
  try {
    current = await configurationDigest(installed.env);
  } catch {
    /* An unreadable protected source is not ACTIVE. */
  }
  return {
    schema: "aivo.enrollment-runtime/v1",
    state:
      current === installed.configSha256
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
export async function configureEnrollmentPolicy(db: object, env = process.env) {
  const root = env.AIVO_ENROLLMENT_POLICY_ROOT;
  const readerPath = env.AIVO_ENROLLMENT_READER_MODULE;
  if (!root && !readerPath) return false;
  if (!root || !readerPath)
    throw new Error(
      "Enrollment policy requires canonical P11 modules AND an approved server-owned offer/scope reader",
    );
  const canonical = await import(
    /* webpackIgnore: true */ pathToFileURL(
      resolve(root, "launch-enrollment-guard.mjs"),
    ).href
  );
  const readerModule = await import(
    /* webpackIgnore: true */ pathToFileURL(resolve(readerPath)).href
  );
  const reader =
    typeof readerModule.createEnrollmentReader === "function"
      ? await readerModule.createEnrollmentReader({ env, policyRoot: root })
      : readerModule;
  if (
    typeof canonical.authorizeQualifiedEnrollment !== "function" ||
    typeof reader.resolveInput !== "function"
  )
    throw new Error("Canonical P11 enrollment reader contract missing");
  installEnrollmentPolicy(db, {
    resolveInput: reader.resolveInput,
    authorize: canonical.authorizeQualifiedEnrollment,
  });
  observations.set(db, {
    workerId: randomUUID(),
    installedAt: new Date().toISOString(),
    policySha256: hash(
      await readFile(resolve(root, "launch-enrollment-guard.mjs")),
    ),
    readerSha256: hash(await readFile(resolve(readerPath))),
    configSha256: await configurationDigest(env),
    env,
    identity: {
      candidateSha: env.AIVO_RELEASE_SHA ?? null,
      repository: env.AIVO_RELEASE_REPOSITORY ?? null,
      environment: env.AIVO_RELEASE_ENVIRONMENT ?? null,
    },
  });
  return true;
}

export async function authorizeEnrollment(
  db: any,
  request: EnrollmentRequest,
  tx = db,
) {
  const policy = policies.get(db);
  if (!policy) return;
  const input = await policy.resolveInput(
    tx,
    Object.freeze({
      ...request,
      subjects: request.subjects && Object.freeze([...request.subjects]),
    }),
  );
  const inputs = Array.isArray(input) ? input : [input];
  if (!inputs.length) throw new UnsupportedEnrollmentError();
  for (const item of inputs) {
    if (policy.authorize(item)?.allowed !== true)
      throw new UnsupportedEnrollmentError();
  }
}

export async function withEnrollmentTransaction<T>(
  db: any,
  request: EnrollmentRequest,
  mutation: (tx: any) => Promise<T>,
): Promise<T> {
  const run = async (tx: any) => {
    const policy = policies.get(db);
    if (policy) policies.set(tx, policy);
    try {
      await authorizeEnrollment(db, request, tx);
      return await mutation(tx);
    } finally {
      if (policy && tx !== db) policies.delete(tx);
    }
  };
  if (typeof db.transaction === "function") return db.transaction(run);
  if (policies.has(db))
    throw new Error(
      "Qualified enrollment requires a real database transaction",
    );
  return run(db);
}
