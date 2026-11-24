import { receiptMatches, sameRequest, sameScope } from "./discovery.js";
import {
  PrelearnerError,
  type Capability,
  type PrelearnerApi,
  type Scope,
  type RequestScope,
  type ReceiptRef,
} from "./types.js";

function unavailable(op: Capability): PrelearnerError {
  return new PrelearnerError(
    "unavailable",
    "This assessment service is unavailable. Return to your workspace and try again.",
    op,
    "serviceUnavailable",
  );
}
type Fetcher = (input: string, init: RequestInit) => Promise<Response>;
type ObjectMap = Record<string, unknown>;
const isObject = (v: unknown): v is ObjectMap =>
  !!v && typeof v === "object" && !Array.isArray(v);
const roles = new Set([
  "primary",
  "second",
  "caregiver",
  "teacher",
  "therapist",
  "support",
]);
function isScope(data: unknown): data is Scope {
  return (
    isObject(data) &&
    ["tenantId", "learnerId", "cycleId"].every(
      (key) => typeof data[key] === "string" && data[key],
    ) &&
    (data.source === "family" || data.source === "district")
  );
}
function isRequest(data: unknown): data is RequestScope {
  return (
    isObject(data) &&
    isScope(data) &&
    typeof data.requestId === "string" &&
    !!data.requestId &&
    typeof data.respondentId === "string" &&
    !!data.respondentId &&
    typeof data.revision === "number" &&
    Number.isSafeInteger(data.revision) &&
    data.revision > 0 &&
    typeof data.role === "string" &&
    roles.has(data.role)
  );
}
function wireArgs(op: Capability, args: unknown[]): unknown[] {
  if (op === "findScope" || op === "inspectLink") return args;
  const value = args[0];
  if (!isScope(value))
    throw new PrelearnerError("invalid", "Choose a discovery collection.", op, "chooseCollection");
  const scope: Scope = {
    tenantId: value.tenantId,
    source: value.source,
    learnerId: value.learnerId,
    cycleId: value.cycleId,
  };
  if (
    [
      "task",
      "modify",
      "consent",
      "decline",
      "submit",
      "reopen",
      "followUp",
    ].includes(op)
  ) {
    if (!isRequest(value))
      throw new PrelearnerError(
        "invalid",
        "Choose an assigned assessment.",
        op,
        "chooseAssessment",
      );
    const request: RequestScope = {
      ...scope,
      requestId: value.requestId,
      respondentId: value.respondentId,
      role: value.role,
      revision: value.revision,
    };
    return [request, ...args.slice(1)];
  }
  return [scope, ...args.slice(1)];
}
function allowedLink(data: ObjectMap): boolean {
  const status = data.status;
  if (status === "used" || status === "verified")
    return isRequest(data.request);
  return (
    typeof status === "string" &&
    [
      "sign_in",
      "wrong_account",
      "expired",
      "revoked",
      "replaced",
      "declined",
      "unavailable",
    ].includes(status) &&
    data.request == null
  );
}
function validResponse(
  op: Capability,
  args: unknown[],
  data: unknown,
): boolean {
  if (["followUp", "decline"].includes(op)) return data == null;
  if (!isObject(data)) return false;
  const scope = args[0];
  switch (op) {
    case "findScope":
      return (
        isScope(data) &&
        data.source === args[1] &&
        (data.learnerId === scope ||
          (typeof scope === "string" &&
            !!scope &&
            data.requestedLearnerId === scope))
      );
    case "inspectLink":
      return allowedLink(data);
    case "learner":
      return ["waiting", "ready", "started"].includes(String(data.status));
    case "start":
      return (
        typeof data.title === "string" &&
        typeof data.prompt === "string" &&
        typeof data.display === "string" &&
        typeof data.spoken === "string" &&
        Array.isArray(data.options) &&
        Array.isArray(data.supports)
      );
    case "respond":
      return typeof data.feedback === "string";
    case "board":
    case "request":
    case "modify":
      return (
        isScope(scope) &&
        isScope(data) &&
        sameScope(scope, data) &&
        Array.isArray(data.requests) &&
        Array.isArray(data.eligible) &&
        typeof data.learnerName === "string" &&
        typeof data.coordinatorId === "string" &&
        typeof data.collectionAuthorized === "boolean" &&
        typeof data.started === "boolean" &&
        data.requests.every((row) => isRequest(row) && sameScope(scope, row))
      );
    case "task":
    case "consent":
    case "reopen": {
      if (!isRequest(scope) || !isRequest(data)) return false;
      const expected =
        op === "reopen" ? { ...scope, revision: scope.revision + 1 } : scope;
      return (
        sameRequest(expected, data) &&
        typeof data.collectionAuthorized === "boolean" &&
        typeof data.learnerName === "string" &&
        typeof data.started === "boolean"
      );
    }
    case "submit":
      return (
        isRequest(scope) &&
        isRequest(data) &&
        receiptMatches(scope, data as unknown as ReceiptRef) &&
        isObject(data.answers)
      );
    case "plan":
      return (
        isScope(scope) &&
        isScope(data) &&
        sameScope(scope, data) &&
        Array.isArray(data.reports) &&
        data.reports.every((row) => isRequest(row) && sameScope(scope, row)) &&
        Array.isArray(data.manifest) &&
        Array.isArray(data.disagreements) &&
        Array.isArray(data.evidence)
      );
  }
  return false;
}
function errorForStatus(code: number): PrelearnerError["code"] {
  if (code === 401) return "unauthenticated";
  if (code === 403 || code === 404 || code === 410) return "forbidden";
  if (code === 409 || code === 412) return "conflict";
  if (code === 400 || code === 422) return "invalid";
  return "unavailable";
}
function bind(
  invoke: <T>(op: Capability, args: unknown[]) => Promise<T>,
): PrelearnerApi {
  return {
    findScope: (...a) => invoke("findScope", a),
    board: (...a) => invoke("board", a),
    request: (...a) => invoke("request", a),
    modify: (...a) => invoke("modify", a),
    inspectLink: (...a) => invoke("inspectLink", a),
    task: (...a) => invoke("task", a),
    consent: (...a) => invoke("consent", a),
    decline: (...a) => invoke("decline", a),
    submit: (...a) => invoke("submit", a),
    reopen: (...a) => invoke("reopen", a),
    followUp: (...a) => invoke("followUp", a),
    plan: (...a) => invoke("plan", a),
    learner: (...a) => invoke("learner", a),
    start: (...a) => invoke("start", a),
    respond: (...a) => invoke("respond", a),
  };
}
/** Typed stub for a deployment without the request-scoped service. No earlier unscoped response may satisfy this interface. */
export function unavailablePrelearnerApi(): PrelearnerApi {
  return bind(async (op) => {
    throw unavailable(op);
  });
}
/** The caller supplies the normal authenticated fetch implementation and, for native, its trusted HTTPS base URL. */
export function createPrelearnerApi(
  fetcher: Fetcher,
  endpoint = "/api/prelearner/command",
): PrelearnerApi {
  return bind(async <T>(op: Capability, args: unknown[]): Promise<T> => {
    const wire = wireArgs(op, args);
    let response: Response;
    try {
      response = await fetcher(endpoint, {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ op, args: wire }),
      });
    } catch {
      throw new PrelearnerError(
        "offline",
        "Could not reach the assessment service. Reconnect and try again.",
        op,
        "offline",
      );
    }
    if (!response.ok) {
      const fallback = unavailable(op);
      const data: unknown = await response.json().catch(() => null);
      const code = errorForStatus(response.status);
      throw new PrelearnerError(
        code,
        isObject(data) && typeof data.message === "string"
          ? data.message
          : fallback.message,
        op,
      );
    }
    const data: unknown =
      response.status === 204
        ? undefined
        : await response.json().catch(() => {
            throw unavailable(op);
          });
    if (!validResponse(op, args, data)) throw unavailable(op);
    if (op === "findScope" && isScope(data)) {
      const { tenantId, learnerId, cycleId, source } = data;
      const requestedLearnerId = args[0];
      return {
        tenantId,
        learnerId,
        cycleId,
        source,
        ...(learnerId !== requestedLearnerId &&
        typeof requestedLearnerId === "string"
          ? { requestedLearnerId }
          : {}),
      } as T;
    }
    // Deliberately exclude any unexpected child-facing properties from the readiness state.
    if (op === "learner") return { status: (data as ObjectMap).status } as T;
    return data as T;
  });
}
