import { redirect } from "next/navigation";
import Link from "next/link";
import { AlertCircle, ArrowRight, CheckCircle2 } from "lucide-react";
import { oneProductAccessEnabled } from "@/lib/one-product/area-flags";
import { accessStatusLabels, AccessStatus, statusAction } from "@/components/auth/AccessStatus";
import { getSession } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";
import { isWebTenantFlagEnabled } from "@/server/services/tenant-flags";
import { CourseRefusal } from "../CourseRefusal";

export const dynamic = "force-dynamic";

export default async function LtiLaunchHandoffPage() {
  const session = await getSession();

  if (!session) {
    if (oneProductAccessEnabled()) {
      return <CourseRefusal code="unauthenticated" testId="lti-launch-error" />;
    }
    return (
      <main className="min-h-screen bg-surface px-4 py-8 sm:py-12">
        <div
          role="alert"
          data-testid="lti-launch-error"
          data-error-code="unauthenticated"
          className="mx-auto max-w-lg rounded-card border border-default bg-card p-6 shadow-auth"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 size-6 shrink-0 text-amber-600" aria-hidden="true" />
            <div>
              <h1 className="font-heading text-2xl font-bold text-ink">LMS launch session required</h1>
              <p className="mt-2 text-base text-muted">
                Launch AIVO from your LMS course navigation or assignment link to start a verified session.
              </p>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const ltiEnabled = await isWebTenantFlagEnabled(session.tenantId, "lti13");
  if (!ltiEnabled) {
    if (oneProductAccessEnabled()) {
      return (
        <CourseRefusal
          code="feature_disabled"
          testId="lti-launch-error"
          learner={session.role === "learner"}
        />
      );
    }
    return (
      <main className="min-h-screen bg-surface px-4 py-8 sm:py-12">
        <div
          role="alert"
          data-testid="lti-launch-error"
          data-error-code="feature_disabled"
          className="mx-auto max-w-lg rounded-card border border-default bg-card p-6 shadow-auth"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 size-6 shrink-0 text-amber-600" aria-hidden="true" />
            <div>
              <h1 className="font-heading text-2xl font-bold text-ink">
                LTI 1.3 isn&apos;t enabled for this district
              </h1>
              <p className="mt-2 text-base text-muted">
                LTI 1.3 launches are currently turned off for your district deployment.
              </p>
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (session.lti?.assignmentId) {
    redirect(`/lti/activities/${encodeURIComponent(session.lti.assignmentId)}`);
  }

  const destination = roleHome(session.role);
  if (oneProductAccessEnabled()) {
    const text = await accessStatusLabels();
    return (
      <AccessStatus
        kind="course"
        title={text.course}
        body={text.continueCourse}
        testId="lti-launch-ready"
        learner={session.role === "learner"}
      >
        <Link href={destination} className={statusAction}>{text.openWorkspace}</Link>
      </AccessStatus>
    );
  }

  return (
    <main className="min-h-screen bg-surface px-4 py-8 sm:py-12">
      <div
        data-testid="lti-launch-ready"
        className="mx-auto max-w-lg rounded-card border border-default bg-card p-6 shadow-auth"
      >
        <div className="flex items-center gap-2.5 text-emerald-700">
          <CheckCircle2 className="size-5 shrink-0" aria-hidden="true" />
          <p className="text-xs font-extrabold uppercase tracking-wider">Verified LTI 1.3 Launch</p>
        </div>
        <h1 className="mt-2 font-heading text-2xl font-bold text-ink">Connected from your LMS</h1>
        <p className="mt-2 text-base text-muted">
          Your LMS course session is active. Continue to your AIVO workspace below.
        </p>
        <div className="mt-6">
          <Link
            href={destination}
            className="inline-flex min-h-[64px] w-full items-center justify-center gap-2 rounded-input bg-primary px-5 py-3 text-center text-base font-extrabold text-white hover:bg-primary-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Open AIVO Workspace
            <ArrowRight className="size-5 shrink-0 rtl:rotate-180" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </main>
  );
}
