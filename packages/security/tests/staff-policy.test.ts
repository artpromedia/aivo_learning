import { test } from "node:test";
import assert from "node:assert/strict";
import { decideStaffAccess, projectStaffFields, staffRoleScope, STAFF_ACTIONS, STAFF_RESOURCES, STAFF_ROLES, STAFF_POLICY_VERSION, type StaffAccessInput, type StaffPermission, type StaffRole, type StaffScope } from "../src/staff-policy.js";

// Independently oriented by staff role and scope so a policy edit requires an explicit expectation change.
const EXPECTED: Record<StaffRole, Partial<Record<StaffScope, readonly StaffPermission[]>>> = {
  sys: {
    A: [
      "progress.view",
    ],
    D: [
      "districts.view", "schools.view",
    ],
    G: [
      "staff.view", "staff.create", "staff.edit", "roles.view",
      "roles.create", "roles.edit", "roles.approve", "assignments.view",
      "assignments.create", "assignments.edit", "assignments.delete", "assignments.approve",
      "accessRequests.view", "accessRequests.edit", "sessions.view", "sessions.delete",
      "reviews.view", "reviews.create", "reviews.edit", "reviews.export",
      "emergency.view", "emergency.create", "emergency.delete", "emergency.approve",
      "auditEvents.view", "auditEvents.export", "settings.view", "settings.edit",
      "settings.approve", "featureFlags.view", "featureFlags.create", "featureFlags.edit",
      "featureFlags.approve", "integrations.view", "integrations.edit", "integrations.approve",
      "health.view", "privacyCases.view", "privacyCases.approve", "retention.view",
      "retention.edit", "retention.approve", "deletionRequests.view", "deletionRequests.approve",
    ],
    I: [
      "accessRequests.create", "savedViews.view", "savedViews.create", "savedViews.edit",
      "savedViews.delete",
    ],
    R: [
      "reports.view", "reports.export", "schedules.view", "schedules.create",
      "schedules.edit", "schedules.delete",
    ],
  },
  sales: {
    A: [
      "progress.view",
    ],
    D: [
      "districts.view", "schools.view", "licenses.view", "contracts.view",
      "trials.view", "trials.create", "trials.edit", "handoffs.view",
      "handoffs.create", "subscriptions.view",
    ],
    I: [
      "accessRequests.view", "accessRequests.create", "accessRequests.edit", "sessions.view",
      "sessions.delete", "savedViews.view", "savedViews.create", "savedViews.edit",
      "savedViews.delete",
    ],
    R: [
      "reports.view", "reports.export", "schedules.view", "schedules.create",
      "schedules.edit", "schedules.delete",
    ],
  },
  marketing: {
    A: [
      "progress.view",
    ],
    I: [
      "accessRequests.view", "accessRequests.create", "accessRequests.edit", "sessions.view",
      "sessions.delete", "savedViews.view", "savedViews.create", "savedViews.edit",
      "savedViews.delete",
    ],
    M: [
      "consentContacts.view", "consentContacts.export", "consentContacts.approve",
    ],
    R: [
      "reports.view", "reports.export", "schedules.view", "schedules.create",
      "schedules.edit", "schedules.delete",
    ],
  },
  support: {
    C: [
      "districts.view", "schools.view", "classes.view", "familyAccounts.view",
      "users.view", "learners.view", "learnerEvidence.view", "progress.view",
      "licenses.view", "supportCases.view", "supportCases.create", "supportCases.edit",
      "invites.view", "invites.edit", "authRecovery.create", "viewAs.view",
      "viewAs.create", "viewAs.delete", "rosterSync.view", "userErrors.view",
      "integrations.view", "health.view",
    ],
    I: [
      "accessRequests.view", "accessRequests.create", "accessRequests.edit", "sessions.view",
      "sessions.delete", "savedViews.view", "savedViews.create", "savedViews.edit",
      "savedViews.delete",
    ],
    R: [
      "reports.view", "reports.export", "schedules.view", "schedules.create",
      "schedules.edit", "schedules.delete",
    ],
  },
  finance: {
    A: [
      "progress.view",
    ],
    F: [
      "districts.view", "licenses.view", "licenses.edit", "contracts.view",
      "contracts.edit", "handoffs.view", "subscriptions.view", "subscriptions.edit",
      "invoices.view", "invoices.create", "invoices.edit", "payments.view",
      "refunds.view", "refunds.create", "refunds.approve",
    ],
    I: [
      "accessRequests.view", "accessRequests.create", "accessRequests.edit", "sessions.view",
      "sessions.delete", "savedViews.view", "savedViews.create", "savedViews.edit",
      "savedViews.delete",
    ],
    R: [
      "reports.view", "reports.export", "schedules.view", "schedules.create",
      "schedules.edit", "schedules.delete",
    ],
  },
  audit: {
    I: [
      "accessRequests.create", "accessRequests.edit", "sessions.delete", "savedViews.view",
    ],
    R: [
      "reports.view", "reports.export",
    ],
    U: [
      "staff.view", "roles.view", "assignments.view", "accessRequests.view",
      "sessions.view", "reviews.view", "reviews.export", "emergency.view",
      "progress.view", "viewAs.view", "schedules.view", "auditEvents.view",
      "auditEvents.export", "settings.view", "modelOversight.view", "retention.view",
    ],
  },
  ops: {
    A: [
      "classes.view", "progress.view",
    ],
    I: [
      "accessRequests.view", "accessRequests.create", "accessRequests.edit", "sessions.view",
      "sessions.delete", "savedViews.view", "savedViews.create", "savedViews.edit",
      "savedViews.delete",
    ],
    O: [
      "districts.view", "schools.view", "rosterSync.view", "userErrors.view",
      "settings.view", "featureFlags.view", "integrations.view", "health.view",
      "health.edit", "modelOversight.view", "modelOversight.edit", "modelOversight.approve",
      "content.view", "content.edit", "content.approve", "announcements.view",
      "announcements.create", "announcements.edit", "announcements.approve",
    ],
    R: [
      "reports.view", "reports.export", "schedules.view", "schedules.create",
      "schedules.edit", "schedules.delete",
    ],
  },
  privacy: {
    I: [
      "accessRequests.view", "accessRequests.create", "accessRequests.edit", "sessions.view",
      "sessions.delete", "savedViews.view", "savedViews.create", "savedViews.edit",
      "savedViews.delete",
    ],
    P: [
      "districts.view", "schools.view", "classes.view", "familyAccounts.view",
      "users.view", "learners.view", "learnerEvidence.view", "progress.view",
      "settings.view", "privacyCases.view", "privacyCases.create", "privacyCases.edit",
      "privacyCases.export", "privacyCases.approve", "retention.view", "deletionRequests.view",
      "deletionRequests.create", "deletionRequests.edit", "deletionRequests.approve",
    ],
    R: [
      "reports.view", "reports.export", "schedules.view", "schedules.create",
      "schedules.edit", "schedules.delete",
    ],
  },
};

const NOW = 1_800_000_000_000;
const minute = 60_000;
function example(role: StaffRole, action: StaffPermission, scope: StaffScope): StaffAccessInput {
  return {
    nowMs: NOW,
    principal: { realm: "workforce", staffId: "actor", sessionId: "sid", assignmentId: "grant",
      epoch: 2, policyVersion: STAFF_POLICY_VERSION, authenticatedAtMs: NOW - 10 * minute,
      lastActiveAtMs: NOW - 2 * minute, expiresAtMs: NOW + 60 * minute, mfaAtMs: NOW - minute,
      phishingResistant: true, active: true },
    assignment: { id: "grant", staffId: "actor", role, currentEpoch: 2, policyVersion: STAFF_POLICY_VERSION,
      startsAtMs: NOW - 2 * minute, expiresAtMs: null, active: true, kind: "permanent", scopeKeys: ["school:district-17"], permissions: [action] },
    action, resource: { id: "test-object", scopeKey: "school:district-17", purpose: "permitted-job",
      subjectId: "subject", ownerStaffId: "actor", targetStaffId: "target", requesterStaffId: "requester",
      affectedStaffIds: ["target"], level: "district", reasonRef: "verified-reason",
      evidence: { scope, scopeKey: "school:district-17", assignmentId: "grant", staffId: "actor", epoch: 2,
        action, resourceId: "test-object", purpose: "permitted-job", subjectId: "subject",
        checkedAtMs: NOW - 1000, expiresAtMs: NOW + minute, allowedFields: ["status", "enrolledGrade", "email"] } },
  };
}

for (const role of STAFF_ROLES) {
  test(`${role}: every resource and verb honors the approved matrix and narrowed assigned ceiling`, () => {
    for (const resource of STAFF_RESOURCES) {
      for (const verb of STAFF_ACTIONS) {
        const action: StaffPermission = `${resource}.${verb}`;
        const entries = Object.entries(EXPECTED[role]) as [StaffScope, StaffPermission[]][];
        const scoped = entries.find(([, keys]) => keys.includes(action))?.[0] ?? null;
        const input = example(role, action, scoped ?? "G");
        if (role === "marketing" && action === "progress.view") input.resource.level = "platform";
        assert.equal(staffRoleScope(role, action), scoped, role + " " + action);
        assert.equal(decideStaffAccess(input).allowed, scoped !== null, role + " " + action);
        input.assignment!.permissions = [];
        assert.equal(decideStaffAccess(input).allowed, false, "empty grant " + role + " " + action);
      }
    }
  });
}

test("unknown catalog entries, alternate audiences and wildcard ceilings are denied", () => {
  assert.equal(STAFF_RESOURCES.length * STAFF_ACTIONS.length, 264);
  assert.equal(STAFF_ROLES.length, 8);
  for (const name of ["toString", "constructor", "__proto__", "PLATFORM_ADMIN", "district_admin", "*"]) {
    assert.equal(staffRoleScope(name, "staff.view"), null);
    assert.equal(staffRoleScope("sys", name), null);
  }
  const x = example("sys","staff.view","G");
  x.assignment!.permissions = ["*" as StaffPermission];
  assert.equal(decideStaffAccess(x).allowed, false);
  x.assignment!.permissions = ["staff.view"];
  x.principal!.realm = "customer" as "workforce";
  assert.equal(decideStaffAccess(x).allowed, false);
});

test("denies stale, revoked, foreign and non-MFA contexts before sensitive release", () => {
  const changes: ((x: StaffAccessInput) => void)[] = [
    x => { x.principal = null; }, x => { x.assignment = null; },
    x => { x.principal!.active = false; }, x => { x.assignment!.active = false; },
    x => { x.principal!.phishingResistant = false; }, x => { x.principal!.epoch = 1; },
    x => { x.assignment!.staffId = "other"; }, x => { x.principal!.assignmentId = "other"; },
    x => { x.assignment!.policyVersion = "old"; }, x => { x.principal!.policyVersion = "older"; },
    x => { x.principal!.expiresAtMs = NOW; }, x => { x.assignment!.expiresAtMs = NOW; },
    x => { x.assignment!.startsAtMs = NOW + 1; }, x => { x.principal!.lastActiveAtMs = NOW - 15 * minute; },
    x => { x.principal!.authenticatedAtMs = NOW - 8 * 60 * minute; },
    x => { x.principal!.mfaAtMs = NOW + 1; }, x => { x.principal!.mfaAtMs = NOW - 5 * minute; },
    x => { x.assignment!.scopeKeys = []; }, x => { x.assignment!.scopeKeys = ["*"]; },
    x => { x.assignment!.scopeKeys = ["home:family-17"]; },
    x => { x.resource.evidence = null; }, x => { x.resource.evidence!.scopeKey = "home:family-17"; },
    x => { x.resource.evidence!.resourceId = "sibling"; }, x => { x.resource.evidence!.expiresAtMs = NOW; },
    x => { x.resource.evidence!.checkedAtMs = NOW + 1; }, x => { x.resource.evidence!.action = "learners.view"; },
    x => { x.resource.evidence!.epoch = 1; }, x => { x.resource.evidence!.assignmentId = "grant-2"; },
    x => { x.resource.evidence!.staffId = "someone-else"; }, x => { x.resource.evidence!.purpose = "other"; },
    x => { x.resource.evidence!.subjectId = "peer"; }, x => { x.resource.evidence!.scope = "D"; },
    x => { x.resource.reasonRef = ""; }, x => { x.resource.subjectId = null; },
  ];
  changes.forEach((change, i) => {
    const x = example("support","learnerEvidence.view","C"); change(x);
    assert.equal(decideStaffAccess(x).allowed, false, "case " + i);
  });
});

test("self-service scope does not authorize another employee; account or role switching cannot make approval independent", () => {
  const own = example("sales","sessions.delete","I");
  own.resource.ownerStaffId = "another-person";
  assert.equal(decideStaffAccess(own).allowed, false);
  for (const operation of ["assignments.create","assignments.edit","assignments.delete","assignments.approve","emergency.approve"] as const) {
    const input = example("sys",operation,"G"); input.resource.targetStaffId = "actor";
    assert.equal(decideStaffAccess(input).allowed, false, operation);
    delete input.resource.targetStaffId;
    assert.equal(decideStaffAccess(input).allowed, false, "absent beneficiary " + operation);
  }
  for (const [role,operation,scope] of [["finance","refunds.approve","F"],["sys","assignments.approve","G"],
      ["privacy","privacyCases.approve","P"],["marketing","consentContacts.approve","M"]] as const) {
    const x = example(role,operation,scope); x.resource.requesterStaffId = "actor";
    assert.equal(decideStaffAccess(x).allowed, false, role);
    delete x.resource.requesterStaffId; assert.equal(decideStaffAccess(x).allowed, false);
  }
  const changeRole = example("sys","roles.edit","G");
  changeRole.resource.affectedStaffIds = ["target","actor"];
  assert.equal(decideStaffAccess(changeRole).allowed, false);
});

test("temporary and emergency ceilings apply at the exact deadline and do not grant sensitive operations", () => {
  const a = example("ops","health.view","O");
  a.assignment!.kind = "emergency"; a.assignment!.startsAtMs = NOW - minute;
  a.assignment!.expiresAtMs = NOW + 29 * minute;
  assert.equal(decideStaffAccess(a).allowed, true);
  a.assignment!.expiresAtMs++; assert.equal(decideStaffAccess(a).allowed, false);
  a.assignment!.expiresAtMs = null; assert.equal(decideStaffAccess(a).allowed, false);
  a.assignment!.kind = "temporary"; a.assignment!.expiresAtMs = a.assignment!.startsAtMs + 8 * 60 * minute;
  assert.equal(decideStaffAccess(a).allowed, true);
  a.assignment!.expiresAtMs++; assert.equal(decideStaffAccess(a).allowed, false);
  a.assignment!.expiresAtMs = NOW; assert.equal(decideStaffAccess(a).allowed, false);
  const b = example("sys","assignments.create","G");
  b.assignment!.kind = "emergency"; b.assignment!.expiresAtMs = NOW + minute;
  assert.equal(decideStaffAccess(b).allowed, false);
});

test("aggregate depth is checked per seat and every individual opens through a separate case decision", () => {
  for (const role of STAFF_ROLES) {
    const scope = staffRoleScope(role,"progress.view")!;
    const x = example(role,"progress.view",scope);
    for (const depth of ["platform","district","school","class","learner"] as const) {
      x.resource.level = depth;
      const allowed = depth !== "learner" && (role !== "marketing" || depth === "platform") &&
        (!["sales","finance"].includes(role) || !["school","class"].includes(depth));
      assert.equal(decideStaffAccess(x).allowed, allowed, role + " " + depth);
    }
  }
});

test("joint field mask rejects a foreign case, nested payload or classification beyond this job", () => {
  const x = example("support","learnerEvidence.view","C"), decision = decideStaffAccess(x);
  assert.equal(decision.allowed, true);
  const row = { resourceId: x.resource.id, scopeKey: x.resource.scopeKey, subjectId: x.resource.subjectId,
    values: {status:"assigned",enrolledGrade:4,email:"held",notes:"restricted",raw:{status:"assigned"}} };
  const schema = [{name:"status",classification:"status"},{name:"enrolledGrade",classification:"learnerProgress"},
    {name:"email",classification:"adultDelivery"},{name:"notes",classification:"privacySubject"},
    {name:"raw",classification:"diagnostic"}] as const;
  assert.deepEqual({...projectStaffFields(decision,row,schema,NOW)}, {status:"assigned",enrolledGrade:4});
  assert.deepEqual({...projectStaffFields(decision,{...row,subjectId:"peer"},schema,NOW)},{});
  assert.deepEqual({...projectStaffFields(decision,{...row,scopeKey:"home:other"},schema,NOW)},{});
  x.resource.evidence!.allowedFields = ["raw"];
  assert.deepEqual({...projectStaffFields(decideStaffAccess(x),row,schema,NOW)}, {});
  x.principal = null;
  assert.deepEqual({...projectStaffFields(decideStaffAccess(x),row,schema,NOW)}, {});
});

test("delivery respects the earliest evidence, assignment, session or step-up deadline", () => {
  for (const ceiling of ["evidence","assignment","session","idle","absolute","step-up"] as const) {
    const input = example("support","learnerEvidence.view","C");
    const until = NOW + 100;
    if (ceiling === "evidence") input.resource.evidence!.expiresAtMs = until;
    if (ceiling === "assignment") input.assignment!.expiresAtMs = until;
    if (ceiling === "session") input.principal!.expiresAtMs = until;
    if (ceiling === "idle") {
      input.principal!.authenticatedAtMs = NOW - 60 * minute;
      input.principal!.lastActiveAtMs = until - 15 * minute;
    }
    if (ceiling === "absolute") input.principal!.authenticatedAtMs = until - 8 * 60 * minute;
    if (ceiling === "step-up") input.principal!.mfaAtMs = until - 5 * minute;
    const d = decideStaffAccess(input);
    assert.equal(d.allowed, true, ceiling);
    const row = { resourceId: input.resource.id, scopeKey: input.resource.scopeKey, subjectId: input.resource.subjectId,
      values: { status: "ready" } };
    const rule = [{ name: "status", classification: "status" }] as const;
    assert.deepEqual({ ...projectStaffFields(d, row, rule, until - 1) }, { status: "ready" }, ceiling);
    assert.deepEqual({ ...projectStaffFields(d, row, rule, until) }, {}, ceiling);
    assert.deepEqual({ ...projectStaffFields(d, row, rule, NOW - 1) }, {}, ceiling);
  }
});
test("case-based progress explorer cannot identify an individual even if its evidence lists those fields", () => {
  for (const [role, scope] of [["support","C"], ["privacy","P"]] as const) {
    const x = example(role,"progress.view",scope);
    x.resource.evidence!.allowedFields = ["coverage","caseRef","learnerRef"];
    const row = { resourceId: x.resource.id, scopeKey: x.resource.scopeKey, subjectId: x.resource.subjectId,
      values: { coverage: 12, caseRef: "case", learnerRef: "child" } };
    const rules = [{ name: "coverage", classification: "aggregate" }, { name: "caseRef", classification: "caseReference" },
      { name: "learnerRef", classification: "privacySubject" }] as const;
    assert.deepEqual({ ...projectStaffFields(decideStaffAccess(x),row,rules,NOW) }, { coverage: 12 });
  }
});
