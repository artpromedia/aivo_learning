/**
 * AIVO Frontend — Mock API layer (Phase 1)
 * ------------------------------------------------------------------
 * One typed function per data need, NAMED AFTER the real repo call in
 * BACKEND-WIRING.md. Components import ONLY from here. In Phase 3, swap
 * each body for a real fetch — signatures (the contract) stay identical.
 *
 * Each function returns Result<T> so screens render loading/error/empty
 * uniformly. Toggle SCENARIO to exercise empty/error fixtures in dev.
 */
import type {
  Result, Learner, LearnerEngagement, MasteryMap, IEP, IEPGoal, BrainProfile,
  Conversation, Message, Report, Recommendation, TeamMember, Invite,
  Session, CalendarEvent, BillingState, BillingPlan, Invoice,
  Tutor, LessonRun, Notification, ActivityEvent, ParentAssessment,
  Kpi, AdminUser, DistrictRow, RosterStudent, ID,
  LivingIEP, GoalBankItem, AuditEntry, LearnerProgress, IntegrationsData, TrustSafetyData, ContentStudioData,
} from "../contracts/types";
import * as fx from "./fixtures";

/** Dev scenario switch — drives which fixture variant the mocks return. */
export type Scenario = "populated" | "empty" | "error";
export const SCENARIO: Scenario =
  (typeof process !== "undefined" && (process.env.NEXT_PUBLIC_MOCK_SCENARIO as Scenario)) || "populated";

const LATENCY = 350; // ms — exercises loading states

function ok<T>(data: T): Promise<Result<T>> {
  return new Promise((res) => setTimeout(() => res({ status: "success", data }), LATENCY));
}
function fail<T>(): Promise<Result<T>> {
  return new Promise((res) =>
    setTimeout(() => res({ status: "error", error: { code: "MOCK_5XX", message: "Mock error", ref: "AIVO-5XX-mock" } }), LATENCY));
}
/** Resolve per active scenario: error→fail, empty→emptyVal, else→data. */
function resolve<T>(data: T, emptyVal: T): Promise<Result<T>> {
  if (SCENARIO === "error") return fail<T>();
  if (SCENARIO === "empty") return ok(emptyVal);
  return ok(data);
}

/**
 * Phase-3 real-backend call. The enterprise surfaces (IEP, progress, integrations, trust,
 * content) are wired to the Next route handlers under /api/**; the server returns the same
 * { status, data } | { status, error } envelope this layer already exposes. Other Phase-1
 * surfaces remain mock-backed above. Relative URLs — these are invoked from client components.
 */
/**
 * API base URL. Web (same-origin) leaves this empty → relative `/api/**` paths, exactly as before.
 * The mobile app sets `EXPO_PUBLIC_API_URL` (and web may set `NEXT_PUBLIC_API_URL`) to an absolute
 * origin so React Native — which has no implicit origin — reaches the SAME endpoints as the web app.
 */
export const API_BASE: string = (() => {
  try {
    // Direct member access is required — Expo (babel-preset-expo) and Next inline `process.env.*`
    // statically at build time; aliasing process.env to a local defeats that replacement.
    const expo = typeof process !== "undefined" ? process.env.EXPO_PUBLIC_API_URL : undefined;
    const next = typeof process !== "undefined" ? process.env.NEXT_PUBLIC_API_URL : undefined;
    return String(expo || next || "").replace(/\/+$/, "");
  } catch { return ""; }
})();
const apiUrl = (path: string) => (/^https?:\/\//.test(path) ? path : API_BASE + path);

async function call<T>(path: string, init?: RequestInit, fallback?: () => Promise<Result<T>>): Promise<Result<T>> {
  try {
    const res = await fetch(apiUrl(path), init?.body ? { method: "POST", ...init, headers: { "content-type": "application/json", ...(init?.headers ?? {}) } } : init);
    const json = (await res.json()) as Result<T>;
    // Honor any valid server envelope — including error envelopes (auth/permission) — unchanged.
    if (json && (json.status === "success" || json.status === "error")) return json;
    throw new Error("bad envelope");
  } catch {
    // Genuine failure: fetch threw (offline / native has no origin) or the body wasn't an envelope
    // (e.g. a 404 from a missing route). Fall back to the fixture so the app still renders; when a
    // real API_BASE is configured and the route exists, its envelope response is used above.
    if (fallback) return fallback();
    return { status: "error", error: { code: "NETWORK", message: "Network error", ref: "AIVO-NET" } };
  }
}
/** GET an endpoint with an optional fixture fallback. */
const read = <T>(path: string, fallback?: () => Promise<Result<T>>) => call<T>(path, undefined, fallback);

// ---------- parent / learner reads ----------
// Parent-scoped: only returns learners the parent guards (no cross-parent leakage).
export const listLearnersForParent = (parentId: ID) =>
  resolve<Learner[]>(fx.learners.filter((l) => l.guardianIds.includes(parentId)), []);
export const getLearner = (id: ID) => ok<Learner | undefined>(fx.learners.find((l) => l.id === id));
/** Access-control predicate enforced before any learner-scoped read. */
export const parentCanAccessLearner = (parentId: ID, learnerId: ID) =>
  ok<boolean>(fx.learners.some((l) => l.id === learnerId && l.guardianIds.includes(parentId)));
export const getLearnerEngagement = (id: ID) => resolve<LearnerEngagement>(fx.engagement(id), fx.engagementEmpty(id));
export const getMasteryMap = (id: ID) => resolve<MasteryMap>(fx.mastery(id), fx.masteryEmpty(id));
export const getIEPForLearner = (id: ID) => resolve<IEP>(fx.iep(id), fx.iepEmpty(id));
export const getBrainProfile = (id: ID) => ok<BrainProfile>(fx.brain(id));
export const listLessonRuns = (id: ID) => resolve<LessonRun[]>(fx.lessonRuns(id), []);

// ---------- tutors ----------
export const listTutorsForLearner = (_id: ID) => ok<Tutor[]>(fx.tutors);

// ---------- assessment ----------
export const getOrCreateParentAssessment = (id: ID) => ok<ParentAssessment>(fx.assessment(id));
export const patchAssessmentSection = (id: ID, section: string, data: unknown) =>
  ok<{ saved: true }>({ saved: true });

// ---------- messaging ----------
export const listConversations = () => resolve<Conversation[]>(fx.conversations, []);
export const listMessages = (cid: ID) => resolve<Message[]>(fx.messages(cid), []);
export const sendMessage = (cid: ID, body: string) =>
  ok<Message>({ id: "m" + Date.now(), conversationId: cid, authorId: "me", mine: true, body, sentAt: new Date().toISOString(), readReceipt: false });

// ---------- reports ----------
export const listReports = (id: ID) => resolve<Report[]>(fx.reports(id), []);
export const requestReport = (_id: ID, _type: string) => ok<{ requested: true }>({ requested: true });

// ---------- recommendations ----------
export const listRecommendations = (id: ID) => resolve<Recommendation[]>(fx.recommendations(id), []);
export const respondToRecommendation = (rid: ID, action: "applied" | "context_added" | "declined") =>
  ok<{ id: ID; status: string }>({ id: rid, status: action });

// ---------- team & invites ----------
export const listTeamMembers = (id: ID) => resolve<TeamMember[]>(fx.team(id), []);
export const sendInvite = (i: Partial<Invite>) => ok<{ sent: true }>({ sent: true });
export const remindTeamMember = (_id: ID) => ok<{ reminded: true }>({ reminded: true });
export const revokeTeamMember = (_id: ID) => ok<{ revoked: true }>({ revoked: true });
export const getInvite = (token: ID) => ok<Invite>(fx.invite(token));
export const respondToInvite = (token: ID, accept: boolean) => ok<{ accepted: boolean }>({ accepted: accept });

// ---------- sessions / calendar ----------
export const listSessions = (id: ID) => resolve<Session[]>(fx.sessions(id), []);
export const listCalendarEvents = (id: ID, _month: string) => resolve<CalendarEvent[]>(fx.calendar(id), []);

// ---------- billing ----------
export const getBilling = (tid: ID) => ok<BillingState>(fx.billing(tid));
export const listPlans = () => ok<BillingPlan[]>(fx.plans);
export const listInvoices = (_tid: ID) => resolve<Invoice[]>(fx.invoices, []);
export const changePlan = (_tid: ID, _plan: string) => ok<{ changed: true }>({ changed: true });
export const cancelSubscription = (_tid: ID, _reason: string) => ok<{ cancelled: true }>({ cancelled: true });
export const updatePaymentMethod = (_tid: ID) => ok<{ updated: true }>({ updated: true });

// ---------- notifications / live ----------
export const listNotifications = () => resolve<Notification[]>(fx.notifications, []);
export const getActivityFeed = (id: ID, _cursor?: string) => resolve<ActivityEvent[]>(fx.activity(id), []);
// PHASE-3: replace getActivityFeed polling with SSE/WebSocket subscription.

// ---------- teacher (Step 9) ----------
export const getTeacherKpis = (_tid: ID) => ok<Kpi[]>(fx.teacherKpis);
export const listStudentsForTeacher = (_tid: ID) => resolve<RosterStudent[]>(fx.students, []);
export const getTeacherReportKpis = (_tid: ID) => ok<Kpi[]>(fx.teacherReportKpis);
export const listTeacherReports = (_tid: ID) => resolve<Report[]>(fx.teacherReports, []);
export const uploadSyllabus = (_tid: ID, _name: string) => ok<{ uploaded: true }>({ uploaded: true });

// ---------- therapist (Step 9) ----------
export const getTherapistKpis = (_tid: ID) => ok<Kpi[]>(fx.therapistKpis);
export const listTodaySessions = (_tid: ID) => resolve<RosterStudent[]>(fx.todaySessions, []);
export const listCaseload = (_tid: ID) => resolve<RosterStudent[]>(fx.caseload, []);
export const listTherapyGoals = (clientId: ID) => resolve<IEPGoal[]>(fx.therapyGoals(clientId), []);
export const listTherapySessions = (_tid: ID) => resolve<Session[]>(fx.therapySessions, []);
export const listTherapistReports = (_tid: ID) => resolve<Report[]>(fx.therapistReports, []);
export const contributeToIep = (_clientId: ID) => ok<{ contributed: true }>({ contributed: true });

// ---------- admin ----------
export const getAdminKpis = () => ok<Kpi[]>(fx.adminKpis);
export const listAdminUsers = () => resolve<AdminUser[]>(fx.adminUsers, []);
export const listDistricts = () => resolve<DistrictRow[]>(fx.districts, []);
export const provisionPilot = (_d: unknown) => ok<{ provisioned: true }>({ provisioned: true });
export const onboardEnterprise = (_d: unknown) => ok<{ onboarded: true }>({ onboarded: true });
export const impersonateUser = (_id: ID) => ok<{ token: string }>({ token: "mock-imp-token" });
export const addSchool = (_d: unknown) => ok<{ added: true }>({ added: true });
export const addTeacher = (_d: unknown) => ok<{ added: true }>({ added: true });
// Step 10 — additional admin console data (presentational row types from fixtures).
export const listTenants = () => resolve(fx.adminTenants, []);
export const listPilots = () => resolve(fx.adminPilots, []);
export const listAdminLearners = () => resolve(fx.adminLearners, []);
export const listAdminBilling = () => resolve(fx.adminBilling, []);
export const listServices = () => resolve(fx.adminServices, []);
export const listAdminTeam = () => resolve(fx.adminTeam, []);
export const listRoleCards = () => ok(fx.adminRoleCards);
export const listFeatureFlags = () => ok(fx.adminFlags);
export const getAdminActivity = () => ok(fx.adminActivity);

// ---------- Living IEP (IEPLifecycle.dc.html) — REAL backend ----------
// Staff + read-scoped parent. null = no access / no IEP on file → PermissionDenied.
export const getLivingIep = (id: ID) => read<LivingIEP | null>(`/api/iep/${encodeURIComponent(id)}`, () => ok(fx.livingIep(id)));
export const listGoalBank = (query?: string) => read<GoalBankItem[]>(`/api/goal-bank${query ? `?q=${encodeURIComponent(query)}` : ""}`, () => ok(fx.goalBank));
/** Record an N-of-M team agreement on an AIVO-proposed update; applies at N (server-enforced). */
export const agreeProposal = (iepId: ID, proposalId: ID) =>
  call<{ agreed: number; needed: number; status: string; applied: boolean }>(`/api/iep/${encodeURIComponent(iepId)}/proposal/${encodeURIComponent(proposalId)}/agree`, { method: "POST", body: "{}" });
export const requestSignature = (iepId: ID, signerId: ID) =>
  call<{ requested: true }>(`/api/iep/${encodeURIComponent(iepId)}/signature`, { method: "POST", body: JSON.stringify({ signerId }) });
export const generatePwn = (iepId: ID) => call<{ generated: true; url: string }>(`/api/iep/${encodeURIComponent(iepId)}/pwn`, { method: "POST", body: "{}" });
export const exportIep = (iepId: ID) => call<{ url: string }>(`/api/iep/${encodeURIComponent(iepId)}/export`, { method: "POST", body: "{}" });
/** Append-only audit trail — every sensitive child-record read/write is logged (Phase E). */
export const auditLog = (entry: AuditEntry) => call<{ logged: true }>(`/api/audit`, { method: "POST", body: JSON.stringify(entry) });

// ---------- Standards & progress monitoring (StandardsProgress.dc.html) — REAL backend ----------
// Staff + read-scoped parent. null = no access / no monitoring series on file.
export const getLearnerProgress = (id: ID) => read<LearnerProgress | null>(`/api/progress/${encodeURIComponent(id)}`, () => ok(fx.learnerProgress(id)));
export const flagDecision = (subjectId: ID, decisionId: ID) =>
  call<{ flagged: true }>(`/api/progress/${encodeURIComponent(subjectId)}/trace/${encodeURIComponent(decisionId)}/flag`, { method: "POST", body: "{}" });
export const overrideDecision = (subjectId: ID, decisionId: ID) =>
  call<{ overridden: true }>(`/api/progress/${encodeURIComponent(subjectId)}/trace/${encodeURIComponent(decisionId)}/override`, { method: "POST", body: "{}" });
export const exportTrace = (subjectId: ID) =>
  call<{ url: string }>(`/api/progress/${encodeURIComponent(subjectId)}/trace/export`, { method: "POST", body: "{}" });
/** Record a CBM probe — drives the 4-point rule and the Living-IEP dynamic-update engine. */
export const recordProbe = (subjectId: ID, seriesId: ID, score: number, task?: string) =>
  call<{ week: number; score: number }>(`/api/progress/${encodeURIComponent(subjectId)}/probe`, { method: "POST", body: JSON.stringify({ seriesId, score, task }) });

// ---------- Integrations & data (Integrations.dc.html) — REAL backend ----------
// Admin-only. KPIs computed from synced roster + IEP service-compliance + decision-trace growth.
export const getIntegrations = () => read<IntegrationsData>(`/api/integrations`, () => ok(fx.integrationsData));
export const connectIntegration = (id: ID) =>
  call<{ connected: true }>(`/api/integrations/${encodeURIComponent(id)}/connect`, { method: "POST", body: "{}" });
export const exportData = (kind: ID) =>
  call<{ url: string }>(`/api/integrations/export`, { method: "POST", body: JSON.stringify({ kind }) });
/** Run a roster sync — maps a OneRoster CSV / Clever / OneRoster user payload through the connectors. */
export const runRosterSync = (id: ID, payload: { csv?: string; cleverUsers?: unknown[]; oneRosterUsers?: unknown[] } = {}) =>
  call<{ added: number; updated: number; errors: number }>(`/api/integrations/${encodeURIComponent(id)}/sync`, { method: "POST", body: JSON.stringify(payload) });
/** LTI 1.3 AGS grade passback to a platform line item. */
export const postLtiScore = (lineItemId: ID, userId: ID, scoreGiven: number, comment?: string) =>
  call<{ posted: true; url: string; envelope: Record<string, unknown> }>(`/api/integrations/lti/${encodeURIComponent(lineItemId)}/score`, { method: "POST", body: JSON.stringify({ userId, scoreGiven, comment }) });

// ---------- Trust, safety & accessibility (TrustSafety.dc.html) — REAL backend ----------
// Admin-only. KPIs computed from live safety counters + the human-review queue.
export const getTrustSafety = () => read<TrustSafetyData>(`/api/trust`, () => ok(fx.trustSafety));
export const setGuardrail = (id: ID, enabled: boolean) =>
  call<{ saved: true }>(`/api/trust/guardrail/${encodeURIComponent(id)}`, { method: "POST", body: JSON.stringify({ enabled }) });
export const exportAuditLog = () => call<{ url: string; count: number }>(`/api/trust/audit/export`, { method: "POST", body: "{}" });
export const downloadVpat = () => call<{ url: string; markdown: string; supports: number; total: number }>(`/api/trust/vpat`, { method: "POST", body: "{}" });

// ---------- Compliance — COPPA consent + FERPA data rights (REAL backend) ----------
/** Grant/revoke a learner's verifiable parental consent (gates child-facing AI). */
export const grantConsent = (learnerId: ID, guardianId: ID, method: "signed_form" | "credit_card" | "gov_id" | "district_authority" = "district_authority") =>
  call<{ id: string; status: string }>(`/api/compliance/consent`, { method: "POST", body: JSON.stringify({ action: "grant", learnerId, guardianId, method }) });
export const revokeConsent = (learnerId: ID) =>
  call<{ revoked: boolean }>(`/api/compliance/consent`, { method: "POST", body: JSON.stringify({ action: "revoke", learnerId }) });
/** FERPA data-subject rights: export / correct / erase a learner's education record. */
export const exportLearnerData = (learnerId: ID) =>
  call<unknown>(`/api/learners/${encodeURIComponent(learnerId)}/data-rights`, { method: "POST", body: JSON.stringify({ action: "export" }) });
export const correctLearnerData = (learnerId: ID, field: string, value: string) =>
  call<{ corrected: boolean }>(`/api/learners/${encodeURIComponent(learnerId)}/data-rights`, { method: "POST", body: JSON.stringify({ action: "correct", field, value }) });
export const eraseLearnerData = (learnerId: ID) =>
  call<{ erased: boolean; tables: number }>(`/api/learners/${encodeURIComponent(learnerId)}/data-rights`, { method: "POST", body: JSON.stringify({ action: "erase" }) });

// ---------- Content Studio (ContentStudio.dc.html) — REAL backend ----------
// Admin-only. Versioned draft → review → published, gated on curriculum + a11y reviewer checks.
export const getContentStudio = () => read<ContentStudioData>(`/api/content`, () => ok(fx.contentStudio));
export const createLesson = (lesson: { title?: string; objective?: string; tutorId?: string; subject?: string; standardCode?: string; surface?: string; activeLevels?: number[] } = {}) =>
  call<{ id: string }>(`/api/content`, { method: "POST", body: JSON.stringify({ title: "Untitled lesson", ...lesson }) });
export const submitLessonForReview = (id: ID) =>
  call<{ submitted: true }>(`/api/content/lesson/${encodeURIComponent(id)}/review`, { method: "POST", body: "{}" });
/** Reviewer sign-off on a curriculum | accessibility check (both must pass to publish). */
export const reviewLessonCheck = (id: ID, reviewer: "curriculum" | "accessibility", ok: boolean) =>
  call<{ saved: true }>(`/api/content/lesson/${encodeURIComponent(id)}/review`, { method: "POST", body: JSON.stringify({ reviewer, ok }) });
export const publishLesson = (id: ID) =>
  call<{ published: boolean; blocked?: string }>(`/api/content/lesson/${encodeURIComponent(id)}/publish`, { method: "POST", body: "{}" });

// ---------- Bucket B mutations (mock — settle successfully after LATENCY) ----------
// account / security
export const updateProfile = (_patch: { name?: string; email?: string; phone?: string }) => ok<{ updated: true }>({ updated: true });
export const changePassword = (_current: string, _next: string) => ok<{ changed: true }>({ changed: true });
export const setupTwoFactor = () => ok<{ secret: string; otpauthUrl: string }>({ secret: "JBSWY3DPEHPK3PXP", otpauthUrl: "otpauth://totp/AIVO?secret=JBSWY3DPEHPK3PXP&issuer=AIVO" });
export const setTwoFactor = (enabled: boolean) => ok<{ enabled: boolean }>({ enabled });
export const signOutSession = (_sessionId: ID) => ok<{ signedOut: true }>({ signedOut: true });
export const signOutAllSessions = () => ok<{ signedOut: true }>({ signedOut: true });
export const connectAccount = (provider: string) => ok<{ connected: true; provider: string }>({ connected: true, provider });
export const disconnectAccount = (provider: string) => ok<{ disconnected: true; provider: string }>({ disconnected: true, provider });
export const inviteGuardian = (_email: string, _role: string) => ok<{ sent: true }>({ sent: true });
export const requestDataExport = (_opts: { include: string[]; format: string }) => ok<{ requested: true }>({ requested: true });
// calendar
export const createCalendarEvent = (evt: { title: string; date: string; kind?: string }) => ok<{ id: ID } & typeof evt>({ id: `evt-${Date.now()}`, ...evt });
// admin
export const runReports = (_tid: ID) => ok<{ started: true }>({ started: true });
export const setAuditLogging = (enabled: boolean) => ok<{ enabled: boolean }>({ enabled });
export const setScheduledExports = (enabled: boolean) => ok<{ enabled: boolean }>({ enabled });
export const inviteRole = (role: string, _email?: string) => ok<{ sent: true; role: string }>({ sent: true, role });
export const escalateIncident = (_id: ID) => ok<{ escalated: true }>({ escalated: true });
export const viewTenant = (id: ID) => ok<{ id: ID; opened: true }>({ id, opened: true });
export const addActivityStep = (_lessonId: ID) => ok<{ id: ID }>({ id: `step-${Date.now()}` });
export const addStandard = (code: string) => ok<{ added: true; code: string }>({ added: true, code });
// onboarding brain review
export const sendContextToAivo = (_text: string) => ok<{ sent: true }>({ sent: true });
export const submitChangeRequest = (_text: string) => ok<{ submitted: true }>({ submitted: true });
