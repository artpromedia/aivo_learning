import { defaultTeachingGateway } from "./TeacherSetupGateway";
import {
  schoolKey,
  schoolRole,
  usablePreview,
  validateStaffRows,
  type ProvisioningGateway,
  type DirectoryScope,
  type School,
} from "./ProvisioningModel";

type Wire = Record<string, unknown>;
const object = (value: unknown): Wire => {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("The service returned an incomplete record.");
  return value as Wire;
};
const records = (value: unknown) => {
  if (!Array.isArray(value))
    throw new Error("The service did not return the requested list.");
  return value.map(object);
};
const str = (value: unknown) => {
  if (typeof value !== "string" || !value.trim())
    throw new Error("The service did not confirm this record.");
  return value;
};
const optional = (value: unknown) =>
  typeof value === "string" && value ? value : null;
const count = (value: unknown) => {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0)
    throw new Error("The count is unavailable.");
  return value;
};
const e = encodeURIComponent;
const campus = (id: string) => "?schoolId=" + e(str(id));
const school = (row: Wire): School => ({
  id: str(row.id),
  name: str(row.name),
  code: optional(row.code) || undefined,
});
const pathFor = (scope: DirectoryScope) =>
  schoolRole(scope.screen)
    ? "/api/bff/admin/api/admin-svc/teachers/import"
    : "/api/bff/identity/api/district/admins/import";
const identity = "/api/bff/identity/api";
const admin = "/api/bff/admin/admin/schools/";
export class ProvisioningError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

// AIVO's web BFF authenticates the same-origin session cookie and attaches the service credentials.
async function request(
  path: string,
  method = "GET",
  body?: unknown,
  key?: string,
): Promise<Wire> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetch(path, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "x-aivo-surface": "web",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(key ? { "Idempotency-Key": key } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const problem = data && typeof data === "object" ? (data as Wire) : {};
      const message =
        optional(problem.message) ||
        optional(problem.error) ||
        optional((problem.error as Wire | undefined)?.message);
      const messages: Record<number, string> = {
        401: "Sign in again to continue.",
        403: "Your current assignment does not allow this action.",
        404: "This record or service is unavailable in your current scope.",
        409: "This record changed or already exists. Refresh before continuing.",
        410: "The invitation or preview expired. Refresh it before continuing.",
        428: "Verify your identity in the existing administration console, then retry.",
        429: "Please wait before trying again.",
      };
      throw new ProvisioningError(
        response.status,
        message ||
          messages[response.status] ||
          "The service could not complete the request.",
      );
    }
    return object(data);
  } catch (error) {
    if (
      error instanceof TypeError ||
      (error instanceof Error && error.name === "AbortError")
    ) {
      throw new ProvisioningError(
        0,
        method === "GET"
          ? "The service did not respond. Retry the read."
          : "The service did not confirm the change. Refresh the register before retrying.",
      );
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export const liveProvisioning: ProvisioningGateway = {
  schoolSetup(scope) {
    return defaultTeachingGateway.schoolSetup(
      scope,
      new AbortController().signal,
    );
  },
  async schools() {
    return records((await request(identity + "/district/schools")).schools).map(
      school,
    );
  },
  async schoolStaff(id) {
    const data = await request(
      identity + "/school/teachers" + campus(id) + "&limit=1",
    );
    const target = school(object(data.school));
    return {
      school: target,
      invites: records(data.pendingInvites).map((row) => ({
        id: str(row.id),
        email: str(row.email),
        role: "TEACHER",
        school: target.name,
        status: str(row.state),
        expiresAt: optional(row.expiresAt),
      })),
    };
  },
  async invitations(scope, page) {
    const data = await request(
      identity +
        "/district/invitations?pageSize=25&page=" +
        page +
        (scope.screen === "DA4" ? "&role=SCHOOL_ADMIN" : ""),
    );
    return {
      rows: records(data.invitations)
        .filter((r) => scope.screen !== "DA4" || r.role === "SCHOOL_ADMIN")
        .map((r) => ({
          id: str(r.id),
          email: str(r.email),
          role: str(r.role),
          school: optional(r.schoolName) || optional(r.schoolId) || "District",
          status: str(r.status),
          expiresAt: optional(r.expiresAt),
        })),
      total: count(data.total),
      pageSize: count(data.pageSize),
    };
  },
  async districtStaff(page) {
    const data = await request(
      identity + "/district/staff?pageSize=25&page=" + page,
    );
    return {
      rows: records(data.staff).map((r) => ({
        id: str(r.id),
        name: str(r.name),
        email: str(r.email),
        role: str(r.role),
        campuses: records(r.schoolAssignments).map((a) => str(a.schoolName)),
      })),
      total: count(data.total),
      pageSize: count(data.pageSize),
    };
  },
  async license() {
    const l = object((await request(identity + "/district/settings")).license);
    return {
      used: l.seatsUsed == null ? null : count(l.seatsUsed),
      total: l.seatsTotal == null ? null : count(l.seatsTotal),
      source: str(l.source),
      status: str(l.status),
      ends: optional(l.periodEnd),
    };
  },
  async classes(scope) {
    const data = await request(admin + e(str(scope)) + "/classrooms");
    return records(data.classrooms).map((r) => {
      if (![r.teacherIds, r.coTeacherIds, r.learnerIds].every(Array.isArray))
        throw new Error("Class assignments are unavailable.");
      return {
        id: str(r.id),
        name: str(r.name),
        grade: optional(r.grade),
        learners: new Set(r.learnerIds as string[]).size,
        instructors: new Set([
          ...(r.teacherIds as string[]),
          ...(r.coTeacherIds as string[]),
        ]).size,
      };
    });
  },
  async createSchool(name) {
    return school(
      object(
        (await request(identity + "/district/schools", "POST", { name }))
          .school,
      ),
    );
  },
  async invite(scope, person, key) {
    const sc = schoolRole(scope.screen);
    const data = await request(
      sc
        ? identity + "/school/teachers" + campus(scope.scopeId)
        : identity + "/district/staff",
      "POST",
      {
        email: person.email.trim().toLowerCase(),
        name: person.name.trim(),
        ...(sc ? {} : { role: "SCHOOL_ADMIN", schoolId: person.schoolId }),
      },
      key,
    );
    const row = object(data.invite);
    if (
      row.role !== (sc ? "TEACHER" : "SCHOOL_ADMIN") ||
      row.schoolId !== person.schoolId ||
      String(row.email).toLowerCase() !== person.email.trim().toLowerCase()
    ) {
      throw new Error(
        "The service did not confirm the intended membership. Refresh invitations before retrying.",
      );
    }
    const delivery =
      optional((data.emailDelivery as Wire | undefined)?.status) ||
      optional((data.operation as Wire | undefined)?.deliveryStatus);
    return {
      id: str(row.id),
      description:
        "Invitation recorded. Email " +
        (delivery || "delivery unconfirmed") +
        ". Acceptance is pending.",
    };
  },
  async invitationAction(scope, row, action, key) {
    const sc = schoolRole(scope.screen),
      revoke = action === "revoke";
    let data: Wire;
    if (sc && revoke) {
      data = await request(
        identity +
          "/school/teachers/invites/" +
          e(row.id) +
          campus(scope.scopeId),
        "DELETE",
        undefined,
        key,
      );
    } else if (sc) {
      data = await request(
        identity +
          "/school/teachers/invites/" +
          e(row.id) +
          "/resend" +
          campus(scope.scopeId),
        "POST",
        {},
        key,
      );
    } else if (revoke) {
      data = await request(
        identity + "/district/invitations/" + e(row.id) + "/revoke",
        "POST",
        {},
        key,
      );
    } else {
      data = await request(
        identity + "/district/invitations/" + e(row.id) + "/resend",
        "POST",
        {},
        key,
      );
    }
    if (
      data.success !== true &&
      data.ok !== true &&
      data.alreadyRevoked !== true
    )
      throw new Error("Refresh the invitation to verify its status.");
    const delivery = optional(
      (data.operation as Wire | undefined)?.deliveryStatus,
    );
    return {
      id: row.id,
      description: revoke
        ? "Invitation revoked."
        : data.emailed === true
          ? "New invitation email sent."
          : delivery
            ? "Invitation email " + delivery + "."
            : "Invitation renewed. Email delivery is unconfirmed.",
    };
  },
  async previewBatch(scope, rows, schools) {
    if (
      !rows.length ||
      validateStaffRows(rows, schools).some((messages) => messages.length)
    )
      throw new Error("Correct each row before checking it with the server.");
    const data = await request(pathFor(scope) + "/validate", "POST", {
      scopeId: scope.scopeId,
      role: schoolRole(scope.screen) ? "TEACHER" : "SCHOOL_ADMIN",
      templateVersion: 1,
      rows: rows.map((r) => ({
        line: r.line,
        name: r.name.trim(),
        email: r.email.trim().toLowerCase(),
        schoolId: schools.find((s) => schoolKey(s) === r.school_code.trim())
          ?.id,
      })),
    });
    // Legacy validators return unbound counts. Never use those counts to authorize the older raw-CSV mutation.
    if (
      !data.previewId ||
      !data.contentHash ||
      !data.revision ||
      !Array.isArray(data.rows)
    )
      throw new Error(
        "This service does not issue a scope-bound import receipt yet. Nothing has been imported.",
      );
    const issues: string[] = [],
      included: number[] = [];
    for (const row of records(data.rows)) {
      const line = count(row.line);
      if (row.status === "valid" || row.status === "eligible")
        included.push(line);
      else
        issues.push(
          "Line " +
            line +
            ": " +
            (optional(row.message) || "Needs server review."),
        );
    }
    return {
      id: str(data.previewId),
      hash: str(data.contentHash),
      revision: str(data.revision),
      expiresAt: str(data.expiresAt),
      included,
      issues,
    };
  },
  async commitBatch(scope, preview, key) {
    if (!usablePreview(preview, preview.included))
      throw new Error("Check the corrected file with the server again.");
    const body = {
      previewId: preview.id,
      contentHash: preview.hash,
      expectedRevision: preview.revision,
      selectedRows: preview.included,
    };
    const data = schoolRole(scope.screen)
      ? await request(
          "/api/bff/admin/api/admin-svc/teachers/import/run",
          "POST",
          body,
          key,
        )
      : await request(
          "/api/bff/identity/api/district/admins/import/commit",
          "POST",
          body,
          key,
        );
    return {
      id: str(data.batchId),
      description:
        "Batch accepted for processing. Row outcomes are available in provisioning history.",
    };
  },
  async discrepancies(scope) {
    const data = await request(
      admin + e(str(scope)) + "/roster-discrepancies?status=open",
    );
    return records(data.items).map((r) => ({
      id: str(r.id),
      classId: str(r.classId),
      category: str(r.category),
      status: str(r.status),
      revision: str(r.revision),
      readbackRef: optional(r.readbackRef) || undefined,
    }));
  },
  async resolve(scope, issue, key) {
    if (!issue.readbackRef)
      throw new Error(
        "Verify the teacher-visible roster before closing the discrepancy.",
      );
    const data = await request(
      admin + e(str(scope)) + "/roster-discrepancies/" + e(issue.id),
      "PATCH",
      {
        state: "resolved",
        expectedRevision: issue.revision,
        reasonCode: "teacher_readback_reconciled",
        readbackRef: issue.readbackRef,
      },
      key,
    );
    if (data.state !== "resolved" && data.status !== "resolved")
      throw new Error(
        "The service has not confirmed resolution. Refresh this case.",
      );
    return {
      id: issue.id,
      description:
        "Reconciliation recorded. The teacher can now verify the roster.",
    };
  },
};
