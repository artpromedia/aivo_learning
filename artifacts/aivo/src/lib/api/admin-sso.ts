/**
 * Org SSO administration API (admin design doc 09; packet A7).
 *
 * Rides identity-svc through the BFF. The org is server-derived from the
 * verified session. Endpoints (identity-svc org-SSO management — the packet's
 * flagged backend requirement; the platform's own /api/auth/sso/* exists, the
 * ORG-level management surface is net-new):
 *
 *   GET  /api/org/sso                         → OrgSsoState
 *   PUT  /api/org/sso/config                  save config (validates server-side)
 *   POST /api/org/sso/domains                 add domain → TXT record
 *   POST /api/org/sso/domains/:domain/verify  verify DNS
 *   PUT  /api/org/sso/mappings                save mappings (diff server-side)
 *   POST /api/org/sso/test                    start test sign-in → result
 *   POST /api/org/sso/enforce                 step-up `org:sso`; server re-checks gates
 *   POST /api/org/sso/suspend                 step-up `org:sso`; back to grace
 *
 * Security gates live SERVER-side (identity-svc re-validates verified domain +
 * green test + break-glass before enforcing); this client renders the same
 * gates so the operator sees why the button is disabled, not just that it is.
 * No fixtures: an SSO console that fakes state is a lockout machine.
 */
import type { Result } from "@/lib/contracts/types";
import { viaService, viaServiceWrite } from "./wire/transport";

export type SsoProtocol = "oidc" | "saml";
export type SsoStatus = "off" | "testing" | "grace" | "enforced";

export interface SsoDomain {
  domain: string;
  verified: boolean;
  txtRecord: string;
}

export interface SsoCertificate {
  subject: string;
  expiresAt: string;
  daysLeft: number;
}

export interface SsoMappingRow {
  claim: string;
  field: string;
  required: boolean;
}

export interface SsoTestResultData {
  passed: boolean;
  at: string;
  claims: { name: string; value: string }[];
  mappedRole: string | null;
  mappedSchool: string | null;
  failures: { claim: string; message: string }[];
}

export interface BreakGlassAccount {
  email: string;
  mfa: boolean;
}

export interface OrgSsoState {
  status: SsoStatus;
  statusSince: string | null;
  protocol: SsoProtocol;
  issuer: string;
  clientId: string;
  /** Never the secret itself — only whether one is stored. */
  clientSecretSet: boolean;
  metadataUrl: string;
  entityId: string;
  acsUrl: string;
  certificates: SsoCertificate[];
  domains: SsoDomain[];
  mappings: SsoMappingRow[];
  defaultRole: string;
  unmappedPolicy: "reject" | "default";
  lastTest: SsoTestResultData | null;
  breakGlass: BreakGlassAccount[];
  affectedStaff: number;
  history: { at: string; actor: string; action: string; diff: string }[];
}

const noFallback = <T>(): Promise<Result<T>> =>
  Promise.resolve({
    status: "error",
    error: { code: "SERVICE_UNCONFIGURED", message: "Org SSO management is not configured", ref: "AIVO-SSO-503" },
  });

export const getOrgSso = () =>
  viaService<OrgSsoState, OrgSsoState>("identity", "/api/org/sso", (w) => w, noFallback);

export const saveOrgSsoConfig = (config: {
  protocol: SsoProtocol;
  issuer?: string;
  clientId?: string;
  /** Write-only: present only when replacing. */
  clientSecret?: string;
  metadataUrl?: string;
  entityId?: string;
}) =>
  viaServiceWrite<{ ok?: boolean }, boolean>(
    "identity", "/api/org/sso/config", { method: "PUT", body: config }, (w) => w?.ok === true, noFallback,
  );

export const addOrgSsoDomain = (domain: string) =>
  viaServiceWrite<SsoDomain, SsoDomain>(
    "identity", "/api/org/sso/domains", { method: "POST", body: { domain } }, (w) => w, noFallback,
  );

export const verifyOrgSsoDomain = (domain: string) =>
  viaServiceWrite<{ verified?: boolean }, boolean>(
    "identity", `/api/org/sso/domains/${encodeURIComponent(domain)}/verify`, { method: "POST" },
    (w) => w?.verified === true, noFallback,
  );

export const saveOrgSsoMappings = (body: {
  mappings: SsoMappingRow[];
  defaultRole: string;
  unmappedPolicy: "reject" | "default";
}) =>
  viaServiceWrite<{ ok?: boolean }, boolean>(
    "identity", "/api/org/sso/mappings", { method: "PUT", body }, (w) => w?.ok === true, noFallback,
  );

export const runOrgSsoTest = () =>
  viaServiceWrite<SsoTestResultData, SsoTestResultData>(
    "identity", "/api/org/sso/test", { method: "POST" }, (w) => w, noFallback,
  );

export const enforceOrgSso = (body: {
  when: "now" | string;
  graceDays: number;
  reason: string;
  stepUpToken: string;
}) =>
  viaServiceWrite<{ ok?: boolean }, boolean>(
    "identity", "/api/org/sso/enforce",
    { method: "POST", body },
    (w) => w?.ok === true, noFallback,
  );

export const suspendOrgSso = (body: { reason: string; stepUpToken: string }) =>
  viaServiceWrite<{ ok?: boolean }, boolean>(
    "identity", "/api/org/sso/suspend", { method: "POST", body }, (w) => w?.ok === true, noFallback,
  );

/** The client-side view of the enforcement gates — the server re-checks all three. */
export function enforcementGates(state: OrgSsoState): { domain: boolean; test: boolean; breakGlass: boolean } {
  const dayMs = 24 * 60 * 60 * 1000;
  return {
    domain: state.domains.some((d) => d.verified),
    test: !!state.lastTest?.passed && Date.now() - new Date(state.lastTest.at).getTime() < dayMs,
    breakGlass: state.breakGlass.some((account) => account.mfa),
  };
}
