import { AlertCircle } from "lucide-react";
import { oneProductAccessEnabled } from "@/lib/one-product/area-flags";
import { getSession } from "@/lib/auth/session";
import { isWebTenantFlagEnabled, resolveWebTenantFlags } from "@/server/services/tenant-flags";
import { CourseRefusal, type CourseError } from "../../CourseRefusal";
import { LtiActivityClient } from "./LtiActivityClient";

export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function ServerRefusal({
  code,
  title,
  body,
}: {
  code: CourseError;
  title: string;
  body: string;
}) {
  if (oneProductAccessEnabled()) {
    return <CourseRefusal code={code} testId="lti-activity-error" learner />;
  }
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-12">
      <div
        role="alert"
        data-testid="lti-activity-error"
        data-error-code={code}
        className="mx-auto max-w-xl rounded-2xl border border-amber-300 bg-white p-6 shadow-sm"
      >
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 size-6 shrink-0 text-amber-600" aria-hidden="true" />
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-amber-700">
              LMS Assignment Launch
            </p>
            <h1 className="mt-1 text-lg font-extrabold text-slate-900">{title}</h1>
            <p className="mt-2 text-sm text-slate-600">{body}</p>
          </div>
        </div>
      </div>
    </main>
  );
}

export default async function LtiActivityPage({
  params,
}: {
  params: Promise<{ assignmentId: string }>;
}) {
  const { assignmentId } = await params;

  if (!UUID_RE.test(assignmentId)) {
    return (
      <ServerRefusal
        code="assignment_not_found"
        title="Assignment not found"
        body="The requested LMS assignment identifier is invalid."
      />
    );
  }

  const session = await getSession();
  if (!session) {
    return (
      <ServerRefusal
        code="unauthenticated"
        title="LMS launch required"
        body="Open this assignment directly from your LMS course so AIVO can sign you in automatically."
      />
    );
  }

  if (session.lti?.assignmentId && session.lti.assignmentId !== assignmentId) {
    return (
      <ServerRefusal
        code="assignment_mismatch"
        title="Assignment launch mismatch"
        body="Your active LMS launch session is bound to a different assignment. Please open this assignment directly from your LMS course."
      />
    );
  }

  if (session.lti) {
    const ltiEnabled = await isWebTenantFlagEnabled(session.tenantId, "lti13");
    if (!ltiEnabled) {
      return (
        <ServerRefusal
          code="feature_disabled"
          title="LTI 1.3 isn't enabled for this district"
          body="LTI 1.3 assignment launches are currently disabled for your district."
        />
      );
    }
  } else {
    const flags = await resolveWebTenantFlags(session.tenantId);
    if (!flags.lti13 && !flags.classroomSync) {
      return (
        <ServerRefusal
          code="feature_disabled"
          title="LMS assignments aren't enabled for this district"
          body="Neither LTI 1.3 nor Classroom Sync is enabled for your district."
        />
      );
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10">
      <LtiActivityClient assignmentId={assignmentId} />
    </main>
  );
}
