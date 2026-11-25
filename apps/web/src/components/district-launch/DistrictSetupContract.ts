/** Web-only district administration. Read scope comes from the signed BFF session. */
export type SetupScreen = "DA1" | "DA2" | "DA3" | "DA7";
export type DistrictLinkScreen = SetupScreen | "DA4" | "DA5" | "DA6" | "DA8";
export const districtLaunchHref = (screen: DistrictLinkScreen) =>
  "/admin/district/launch/" + screen.toLowerCase();

export type DistrictInviteView =
  | {
      state: "pending";
      token: string;
      email: string;
      districtName: string | null;
      expiresAt: string;
      sessionEmail: string | null;
    }
  | { state: "expired" | "revoked" | "used" | "declined" | "unknown" };
export type PasswordAction = (
  previous: { error?: string },
  form: FormData,
) => Promise<{ error?: string }>;

export const milestones = [
  ["contract", "Contract signed", "AIVO finance"],
  ["provision", "District and first invitation created", "AIVO implementation"],
  ["daAccept", "District administrator accepted", "District administrator"],
  [
    "config",
    "Sign-in and district policies confirmed",
    "District administrator",
  ],
  [
    "school",
    "School added and school administrator invited",
    "District administrator",
  ],
  [
    "saAccept",
    "School administrator accepted and school set up",
    "School administrator",
  ],
  ["teacherInv", "Teacher invitation delivered", "School administrator"],
  ["roster", "Class and roster reconciled", "School administrator"],
  ["tAccept", "Teacher accepted and signed in", "Teacher"],
  ["classConfirm", "Teacher verified class and learner assignments", "Teacher"],
  ["ready", "Eligible learners can start discovery", "Teacher"],
  ["started", "First learner start recorded", "Assessment service"],
] as const;
export type MilestoneId = (typeof milestones)[number][0];
export type MilestoneEvidence = {
  status: "confirmed" | "pending" | "blocked";
  detail: string;
};
export interface LaunchReadiness {
  schoolCount: number;
  evidence: Partial<Record<MilestoneId, MilestoneEvidence>>;
}

export const policyOptions = {
  signIn: [
    ["password_sso", "Password and SSO"],
    ["sso", "District SSO"],
    ["password", "Verified password"],
  ],
  roster: [
    ["csv", "Reviewed CSV import"],
    ["oneroster", "OneRoster"],
    ["clever", "Clever"],
    ["classlink", "ClassLink"],
  ],
  personalized: [
    ["enabled", "Enabled after profile approval"],
    ["review", "Hold pending district review"],
  ],
  homework: [
    ["socratic", "Socratic coaching"],
    ["disabled", "Disabled"],
  ],
  parentRequests: [
    ["allowed", "Teachers may invite verified parents"],
    ["review", "District review required"],
    ["disabled", "Disabled by district"],
  ],
} as const;
export type PolicyValues = {
  [K in keyof typeof policyOptions]: (typeof policyOptions)[K][number][0];
};
export interface EffectivePolicies {
  revision: string;
  values: PolicyValues;
  canEdit: boolean;
  signInVerified: boolean;
  agreementVerified: boolean;
  source: string;
}
export interface SettingsView {
  districtName: string | null;
  sso: string | null;
  subscriptionStatus: string | null;
  periodEnd: string | null;
  policies: EffectivePolicies | null;
}
export type DistrictAction = "accept" | "decline";
export type HandoffAction = "accept" | "decline" | "cancel";
export type CaseAction = "requestArchive" | "recordNonrenewal";
export interface Continuity {
  administrators: number;
  settings: SettingsView;
  revision: string | null;
  handoff: null | {
    status: string;
    recipient: string;
    id: string;
    actions: HandoffAction[];
  };
  exitCase: null | {
    id: string;
    status: string;
    hold: boolean | null;
    nextOwner: string;
    actions: CaseAction[];
  };
  canPropose: boolean;
  canOpenExit: boolean;
}
export interface Receipt {
  id: string;
  state: string;
}
export interface DistrictSetupGateway {
  readiness(signal: AbortSignal): Promise<LaunchReadiness>;
  settings(signal: AbortSignal): Promise<SettingsView>;
  continuity(signal: AbortSignal): Promise<Continuity>;
  // Optional ports require the named versioned server contracts. Legacy endpoints do not emulate them.
  decideInvite?: (
    token: string,
    decision: DistrictAction,
    operationId: string,
  ) => Promise<Receipt>; // B03
  savePolicies?: (input: {
    expectedRevision: string;
    values: PolicyValues;
    operationId: string;
  }) => Promise<Receipt>; // B02/B05/B06
  proposeHandoff?: (
    successorEmail: string,
    expectedRevision: string,
    operationId: string,
  ) => Promise<Receipt>; // B17
  decideHandoff?: (
    id: string,
    decision: HandoffAction,
    expectedRevision: string,
    operationId: string,
  ) => Promise<Receipt>;
  openExit?: (
    reason: string,
    expectedRevision: string,
    operationId: string,
  ) => Promise<Receipt>; // B19
  decideExit?: (
    id: string,
    decision: CaseAction,
    expectedRevision: string,
    operationId: string,
  ) => Promise<Receipt>;
}

export class DistrictSetupError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
function object(value: unknown): Record<string, unknown> {
  if (!value || Array.isArray(value) || typeof value !== "object") {
    throw new DistrictSetupError(
      502,
      "The district service returned an unreadable record.",
    );
  }
  return value as Record<string, unknown>;
}
function nullableText(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}
function optionalObject(value: unknown): Record<string, unknown> {
  return value == null ? {} : object(value);
}
export function readSettings(raw: unknown): SettingsView {
  const row = object(raw);
  if (
    !(
      "profile" in row ||
      "sso" in row ||
      "license" in row ||
      "ssoConfig" in row
    )
  ) {
    throw new DistrictSetupError(
      502,
      "The district settings record is incomplete.",
    );
  }
  const profile = optionalObject(row.profile),
    sso = optionalObject(row.sso),
    license = optionalObject(row.license);
  return {
    districtName: nullableText(profile.name),
    sso:
      nullableText(sso.status) === null
        ? null
        : [
            nullableText(sso.provider),
            nullableText(sso.status)?.replace(/_/g, " "),
          ]
            .filter(Boolean)
            .join(" · "),
    subscriptionStatus: nullableText(license.status),
    periodEnd: nullableText(license.periodEnd),
    // The current district settings document has no revisioned effective B06 policies.
    policies: null,
  };
}
export function readSchoolCount(value: unknown): LaunchReadiness {
  const schools = object(value).schools;
  if (
    !Array.isArray(schools) ||
    schools.some((s) => !nullableText(object(s).id))
  ) {
    throw new DistrictSetupError(502, "The school directory is unavailable.");
  }
  // A campus record alone proves neither delivery of its administrator invite nor an active class.
  return { schoolCount: schools.length, evidence: {} };
}
function parseReceipt(raw: unknown): Receipt {
  const row = object(raw);
  const id = nullableText(row.id);
  const state = nullableText(row.state);
  if (!id || !state) {
    throw new DistrictSetupError(502, "The district service returned an incomplete receipt.");
  }
  return { id, state };
}
function isOptionValue<K extends keyof typeof policyOptions>(
  key: K,
  value: unknown,
): value is PolicyValues[K] {
  return (policyOptions[key] as readonly (readonly [string, string])[]).some(([k]) => k === value);
}
export function parseEffectivePolicies(raw: unknown): EffectivePolicies | null {
  if (raw == null) return null;
  const outer = object(raw);
  const row = "policies" in outer && outer.policies != null ? object(outer.policies) : outer;
  const revision = nullableText(row.revision);
  const valuesObj = optionalObject(row.values);
  if (
    !revision ||
    !isOptionValue("signIn", valuesObj.signIn) ||
    !isOptionValue("roster", valuesObj.roster) ||
    !isOptionValue("personalized", valuesObj.personalized) ||
    !isOptionValue("homework", valuesObj.homework) ||
    !isOptionValue("parentRequests", valuesObj.parentRequests)
  ) {
    return null;
  }
  return {
    revision,
    values: {
      signIn: valuesObj.signIn,
      roster: valuesObj.roster,
      personalized: valuesObj.personalized,
      homework: valuesObj.homework,
      parentRequests: valuesObj.parentRequests,
    },
    canEdit: row.canEdit === true,
    signInVerified: row.signInVerified === true,
    agreementVerified: row.agreementVerified === true,
    source: nullableText(row.source) ?? "district_launch_policy",
  };
}
function parseLaunchReadiness(raw: unknown): LaunchReadiness {
  const row = object(raw);
  const schoolCount = row.schoolCount;
  if (typeof schoolCount !== "number" || !Number.isSafeInteger(schoolCount) || schoolCount < 0) {
    throw new DistrictSetupError(502, "Launch readiness evidence is unavailable.");
  }
  const evRaw = optionalObject(row.evidence);
  const evidence: Partial<Record<MilestoneId, MilestoneEvidence>> = {};
  const validIds = new Set<string>(milestones.map(([id]) => id));
  for (const [k, v] of Object.entries(evRaw)) {
    if (!validIds.has(k) || !v || typeof v !== "object" || Array.isArray(v)) continue;
    const item = v as Record<string, unknown>;
    if (
      (item.status === "confirmed" || item.status === "pending" || item.status === "blocked") &&
      typeof item.detail === "string"
    ) {
      evidence[k as MilestoneId] = { status: item.status, detail: item.detail };
    }
  }
  return { schoolCount, evidence };
}
async function readResponseJson(res: Response): Promise<unknown> {
  if (!res.ok) {
    throw new DistrictSetupError(
      res.status,
      res.status === 401
        ? "Sign in to your district account."
        : res.status === 403
          ? "Your account does not have permission to perform this district action."
          : res.status === 409
            ? "This district record changed while you were editing. Refresh and try again."
            : res.status === 410
              ? "This invitation or request is no longer active."
              : "The district service could not complete this request.",
    );
  }
  return res.json();
}
function jsonRequest(method: "POST" | "PUT", body: object, operationId: string): RequestInit {
  return {
    method,
    credentials: "same-origin",
    cache: "no-store",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "Idempotency-Key": operationId,
    },
    body: JSON.stringify(body),
  };
}
const readOpts = (signal: AbortSignal): RequestInit => ({
  signal,
  credentials: "same-origin",
  cache: "no-store",
  headers: { Accept: "application/json" },
});
function safeIdSegment(id: string): string {
  if (!id.trim() || id === "." || id === ".." || /[/\\?#\u0000-\u001f]/.test(id)) {
    throw new DistrictSetupError(400, "Invalid record identifier.");
  }
  return encodeURIComponent(id);
}
export async function getDistrictRecord(
  path:
    | "schools"
    | "settings"
    | "staff?role=DISTRICT_ADMIN&status=active&pageSize=1",
  signal: AbortSignal,
): Promise<unknown> {
  const options = readOpts(signal);
  let res: Response;
  switch (path) {
    case "schools":
      res = await fetch("/api/bff/identity/api/district/schools", options);
      break;
    case "settings":
      res = await fetch("/api/bff/identity/api/district/settings", options);
      break;
    case "staff?role=DISTRICT_ADMIN&status=active&pageSize=1":
      res = await fetch(
        "/api/bff/identity/api/district/staff?role=DISTRICT_ADMIN&status=active&pageSize=1",
        options,
      );
      break;
    default:
      throw new DistrictSetupError(
        400,
        "Unrecognized district information request.",
      );
  }
  return readResponseJson(res);
}
export const districtSetupGateway: DistrictSetupGateway = {
  async readiness(signal) {
    const res = await fetch(
      "/api/bff/identity/api/district/launch/readiness",
      readOpts(signal),
    );
    return parseLaunchReadiness(await readResponseJson(res));
  },
  async settings(signal) {
    const [settingsRaw, policyRes] = await Promise.all([
      getDistrictRecord("settings", signal),
      fetch("/api/bff/identity/api/district/launch/policies", readOpts(signal)),
    ]);
    const base = readSettings(settingsRaw);
    const policies = policyRes.ok ? parseEffectivePolicies(await policyRes.json()) : null;
    return { ...base, policies };
  },
  async continuity(signal) {
    const [settingsRaw, contRes] = await Promise.all([
      getDistrictRecord("settings", signal),
      fetch("/api/bff/identity/api/district/launch/continuity", readOpts(signal)),
    ]);
    const data = object(await readResponseJson(contRes));
    const total = data.administrators;
    if (
      typeof total !== "number" ||
      !Number.isSafeInteger(total) ||
      total < 0
    ) {
      throw new DistrictSetupError(
        502,
        "Active administrator count is unavailable.",
      );
    }
    const rawHandoff = data.handoff ? object(data.handoff) : null;
    const handoff =
      rawHandoff &&
      nullableText(rawHandoff.id) &&
      nullableText(rawHandoff.status) &&
      nullableText(rawHandoff.recipient) &&
      Array.isArray(rawHandoff.actions)
        ? {
            id: String(rawHandoff.id),
            status: String(rawHandoff.status),
            recipient: String(rawHandoff.recipient),
            actions: rawHandoff.actions.filter(
              (a): a is HandoffAction => a === "accept" || a === "decline" || a === "cancel",
            ),
          }
        : null;
    const rawExit = data.exitCase ? object(data.exitCase) : null;
    const exitCase =
      rawExit &&
      nullableText(rawExit.id) &&
      nullableText(rawExit.status) &&
      nullableText(rawExit.nextOwner) &&
      Array.isArray(rawExit.actions)
        ? {
            id: String(rawExit.id),
            status: String(rawExit.status),
            hold: typeof rawExit.hold === "boolean" ? rawExit.hold : null,
            nextOwner: String(rawExit.nextOwner),
            actions: rawExit.actions.filter(
              (a): a is CaseAction => a === "requestArchive" || a === "recordNonrenewal",
            ),
          }
        : null;
    return {
      settings: readSettings(settingsRaw),
      administrators: total,
      revision: nullableText(data.revision),
      handoff,
      exitCase,
      canPropose: data.canPropose === true,
      canOpenExit: data.canOpenExit === true,
    };
  },
  async decideInvite(token, decision, operationId) {
    const res = await fetch(
      "/api/bff/identity/api/staff/district-invitations/decide",
      jsonRequest("POST", { token, decision, operationId }, operationId),
    );
    return parseReceipt(await readResponseJson(res));
  },
  async savePolicies({ expectedRevision, values, operationId }) {
    const res = await fetch(
      "/api/bff/identity/api/district/launch/policies",
      jsonRequest("PUT", { expectedRevision, values, operationId }, operationId),
    );
    return parseReceipt(await readResponseJson(res));
  },
  async proposeHandoff(successorEmail, expectedRevision, operationId) {
    const res = await fetch(
      "/api/bff/identity/api/district/launch/handoffs",
      jsonRequest("POST", { successorEmail, expectedRevision, operationId }, operationId),
    );
    return parseReceipt(await readResponseJson(res));
  },
  async decideHandoff(id, decision, expectedRevision, operationId) {
    const res = await fetch(
      `/api/bff/identity/api/district/launch/handoffs/${safeIdSegment(id)}/decide`,
      jsonRequest("POST", { decision, expectedRevision, operationId }, operationId),
    );
    return parseReceipt(await readResponseJson(res));
  },
  async openExit(reason, expectedRevision, operationId) {
    const res = await fetch(
      "/api/bff/identity/api/district/launch/exit-cases",
      jsonRequest("POST", { reason, expectedRevision, operationId }, operationId),
    );
    return parseReceipt(await readResponseJson(res));
  },
  async decideExit(id, decision, expectedRevision, operationId) {
    const res = await fetch(
      `/api/bff/identity/api/district/launch/exit-cases/${safeIdSegment(id)}/decide`,
      jsonRequest("POST", { decision, expectedRevision, operationId }, operationId),
    );
    return parseReceipt(await readResponseJson(res));
  },
};
