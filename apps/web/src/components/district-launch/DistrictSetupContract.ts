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
export async function getDistrictRecord(
  path:
    | "schools"
    | "settings"
    | "staff?role=DISTRICT_ADMIN&status=active&pageSize=1",
  signal: AbortSignal,
): Promise<unknown> {
  const options: RequestInit = {
    signal,
    credentials: "same-origin",
    cache: "no-store",
    headers: { Accept: "application/json" },
  };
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
  if (!res.ok)
    throw new DistrictSetupError(
      res.status,
      res.status === 401
        ? "Sign in to your district account."
        : res.status === 403
          ? "Your account does not have permission to view this district."
          : "The district service could not return this information.",
    );
  return res.json();
}
export const districtSetupGateway: DistrictSetupGateway = {
  async readiness(signal) {
    return readSchoolCount(await getDistrictRecord("schools", signal));
  },
  async settings(signal) {
    return readSettings(await getDistrictRecord("settings", signal));
  },
  async continuity(signal) {
    const [settings, staff] = await Promise.all([
      getDistrictRecord("settings", signal),
      getDistrictRecord(
        "staff?role=DISTRICT_ADMIN&status=active&pageSize=1",
        signal,
      ),
    ]);
    const total = object(staff).total;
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
    return {
      settings: readSettings(settings),
      administrators: total,
      revision: null,
      handoff: null,
      exitCase: null,
      canPropose: false,
      canOpenExit: false,
    };
  },
};
