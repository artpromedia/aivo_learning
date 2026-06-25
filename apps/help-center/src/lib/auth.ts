/**
 * Read the shared AIVO session (the `aivo_session` cookie set by the main apps:
 * base64-encoded JSON with userId/role/email/tenantId). The help center never
 * mints sessions — it only reads role context to personalize shortcuts and to
 * gate authenticated/internal articles and the admin area. Public content never
 * depends on this.
 */
import { cookies } from "next/headers";
import type { HelpAudience } from "@/content/types";
import type { Viewer } from "@/content/source";
import { PUBLIC_VIEWER } from "@/content/source";

const SESSION_COOKIE = "aivo_session";

/** Canonical AIVO roles (mirrors @aivo/security Role; drift-gated in roles.drift.test.ts). */
export type AivoRole =
  | "PARENT" | "LEARNER" | "TEACHER" | "CAREGIVER" | "THERAPIST"
  | "PLATFORM_ADMIN" | "DISTRICT_ADMIN" | "SCHOOL_ADMIN" | "SPED_LEAD"
  | "SALES" | "MARKETING" | "CUSTOMER_CARE" | "SUPPORT" | "FINANCE" | "DEVOPS" | "ENGINEERING";

export interface AivoSession {
  userId: string;
  role: AivoRole;
  email?: string;
  name?: string;
  tenantId?: string;
  permissions?: string[];
}

const ROLE_TO_AUDIENCE: Partial<Record<AivoRole, HelpAudience>> = {
  PARENT: "parent",
  LEARNER: "learner",
  TEACHER: "teacher",
  CAREGIVER: "caregiver",
  THERAPIST: "therapist",
  SCHOOL_ADMIN: "school_admin",
  SPED_LEAD: "sped_lead",
  DISTRICT_ADMIN: "district_admin",
  PLATFORM_ADMIN: "platform_admin",
  SUPPORT: "support",
};

/** Staff roles that may see internal operational articles + the admin area. */
const INTERNAL_ROLES: AivoRole[] = ["PLATFORM_ADMIN", "SUPPORT", "CUSTOMER_CARE", "MARKETING", "ENGINEERING"];

/** Roles allowed into the help-center admin (content management). */
const ADMIN_ROLES: AivoRole[] = ["PLATFORM_ADMIN", "SUPPORT", "MARKETING"];

export async function getSession(): Promise<AivoSession | null> {
  try {
    const raw = (await cookies()).get(SESSION_COOKIE)?.value;
    if (!raw) return null;
    const json = JSON.parse(Buffer.from(raw, "base64").toString("utf8"));
    if (json && typeof json.userId === "string" && typeof json.role === "string") return json as AivoSession;
    return null;
  } catch {
    return null;
  }
}

export function sessionToViewer(session: AivoSession | null): Viewer {
  if (!session) return PUBLIC_VIEWER;
  const audience = ROLE_TO_AUDIENCE[session.role];
  return {
    authenticated: true,
    audiences: audience ? [audience] : [],
    internal: INTERNAL_ROLES.includes(session.role),
  };
}

export async function getViewer(): Promise<Viewer> {
  return sessionToViewer(await getSession());
}

export function roleAudience(role: AivoRole): HelpAudience | undefined {
  return ROLE_TO_AUDIENCE[role];
}

export function canManageHelp(session: AivoSession | null): boolean {
  return !!session && ADMIN_ROLES.includes(session.role);
}
