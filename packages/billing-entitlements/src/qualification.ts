import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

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
export const hasEnrollmentPolicy = (db: object) => policies.has(db);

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
