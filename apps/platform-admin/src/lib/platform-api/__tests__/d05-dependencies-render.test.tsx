import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import messages from "../../../../messages/en.json";
vi.mock("server-only", () => ({}));
import { SupportViewState, SupportSessionFacts } from "@/app/platform/impersonation/support-view-state/SupportViewState";
import { PolicyDependencies, PolicyApproval } from "@/app/platform/compliance/PolicyDependencies";
import { d05MayView } from "../d05-console-links";
import type { PlatformSessionView } from "@/lib/auth/console";
import { Permission } from "@aivo/security/permissions";
const readAt = "2026-10-01T12:00:00Z";
const renderSupport = (node: ReactNode) => renderToStaticMarkup(
  <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>{node}</NextIntlClientProvider>,
);
const view = (role: PlatformSessionView["role"], permissions: string[]): PlatformSessionView => ({
  role, permissions, operatorId: "o", name: "Operator", email: "o@example.com", wireRole: "SUPPORT", stepUpUntil: 0, mfaVerified: true,
});
describe("D05 visibility and read-only rendering", () => {
  it("matches role visibility AND effective permission, including Care exclusion", () => {
    expect(d05MayView(view("care", [Permission.PlatformRead, Permission.ImpersonationStart]), "impersonation")).toBe(false);
    expect(d05MayView(view("support", []), "impersonation")).toBe(false);
    expect(d05MayView(view("support", [Permission.PlatformRead]), "impersonation")).toBe(true);
    expect(d05MayView(view("support", [Permission.ImpersonationStart]), "impersonation")).toBe(false);
    expect(d05MayView(view("support", [Permission.AuditRead]), "audit")).toBe(false);
    expect(d05MayView(view("security", [Permission.AuditRead]), "audit")).toBe(true);
  });
  it("never renders impersonation/end/start controls or unauthorized audit links", () => {
    const html = renderSupport(<SupportViewState active={{ state: "permission_limited", data: null, readAt }} history={{ state: "unavailable", data: null, readAt }} canAudit={false} />);
    expect(html).toContain("Permission-limited");
    expect(html).toContain("Unavailable");
    expect(html).toContain(messages.platformB.supportViewState.subtitle);
    expect(html).not.toContain("no active session");
    expect(html).not.toContain('href="/platform/audit"');
    expect(html).toContain('href="/platform/impersonation"');
    expect(html).not.toMatch(/<button|<form|impersonation\/start|sessions\/.*\/end/);
  });
  it("renders real empty reads separately and authorized audit navigation", () => {
    const html = renderSupport(<SupportViewState active={{ state: "ok", data: null, readAt }} history={{ state: "ok", data: [], readAt }} canAudit />);
    expect(html).toContain("Server returned no active session for this caller");
    expect(html).toContain("No sessions returned");
    expect(html).toContain('href="/platform/audit"');
  });
  it("shows expiration, all fields, consent uncertainty and wire write warning", () => {
    const html = renderSupport(<SupportSessionFacts now={Date.parse(readAt)} session={{
      id: "s", actorId: "actor", subjectId: "subject", tenantId: "tenant", startedAt: "2026-10-01T11:00:00Z", endsAt: readAt, reason: "help", justificationTicketId: "ticket", consentId: "consent", consentBasis: "basis", allowWrites: true,
    }} />);
    for (const text of ["expired-unrecorded", "server did not record an end", "actor", "subject", "tenant", "ticket", "basis", "Unknown — not readable by operators", "not current validity", "wire allowWrites is true", "read-only"]) expect(html).toContain(text);
  });
  it("draft never renders approved; active requires independent approval evidence", () => {
    const render = (status: string, extra = {}) => renderToStaticMarkup(<PolicyApproval policy={{ version: "v", status, ...extra }} />);
    expect(render("draft")).toBe("Proposed — pending independent approval");
    expect(render("draft").toLowerCase()).not.toContain("approved");
    expect(render("active")).toContain("approval evidence missing");
    expect(render("active", { proposed_by: "a", approved_by: "a", approved_at: readAt })).toContain("approval evidence missing");
    expect(render("active", { proposed_by: "a", approved_by: "b", approved_at: "bad" })).toContain("approval evidence missing");
    expect(render("active", { proposed_by: "a", approved_by: "b", approved_at: readAt })).toContain("Approved (proposer");
    expect(render("retired")).toBe("Retired");
    expect(render("other")).toContain("Unknown policy state");
  });
  it("hides unauthorized dependency links and preserves refusal", () => {
    const html = renderToStaticMarkup(<PolicyDependencies billing={{ state: "permission_limited", data: null, readAt }} canModels={false} canStatus={false} canRights={false} canSessions={false} />);
    expect(html).toContain("Permission-limited: PLATFORM_ADMIN only");
    expect(html).not.toContain("href=");
    expect(html).not.toContain("<button");
    expect(html).toContain("pending_second_approval remains pending");
  });
  it("shows authorized links, proposal presence and versions without approval inflation", () => {
    const html = renderToStaticMarkup(<PolicyDependencies billing={{ state: "ok", readAt, data: { proposedDefaultPresent: true, policies: [{ version: "v-draft", status: "draft" }] } }} canModels canStatus canRights canSessions />);
    expect(html).toContain("proposal, not approval");
    expect(html).toContain("v-draft: Proposed");
    for (const path of ["/platform/model-readiness", "/platform/intel/campaigns", "/platform/intel/licenses", "/platform/impersonation/support-view-state"]) expect(html).toContain(path);
  });
  it("distinguishes unavailable and genuine empty policy reads", () => {
    const render = (billing: Parameters<typeof PolicyDependencies>[0]["billing"]) => renderToStaticMarkup(<PolicyDependencies billing={billing} canModels={false} canStatus={false} canRights={false} canSessions={false} />);
    expect(render({ state: "unavailable", data: null, readAt })).toContain("Unavailable — needs a successful billing");
    expect(render({ state: "ok", data: { policies: [], proposedDefaultPresent: false }, readAt })).toContain("No policy versions returned; no approval inferred");
  });
});
