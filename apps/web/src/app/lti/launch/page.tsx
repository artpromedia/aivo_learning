import { redirect } from "next/navigation";
import Link from "next/link";
import { AlertCircle, ArrowRight, CheckCircle2 } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";
import { isWebTenantFlagEnabled } from "@/server/services/tenant-flags";

export const dynamic = "force-dynamic";

export default async function LtiLaunchHandoffPage() {
  const session = await getSession();

  if (!session) {
    return (
      <main className="min-h-screen bg-slate-50 px-4 py-12">
        <div
          role="alert"
          data-testid="lti-launch-error"
          data-error-code="unauthenticated"
          className="mx-auto max-w-lg rounded-2xl border border-amber-300 bg-white p-6 shadow-sm"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 size-6 shrink-0 text-amber-600" aria-hidden="true" />
            <div>
              <h1 className="text-lg font-extrabold text-slate-900">LMS launch session required</h1>
              <p className="mt-2 text-sm text-slate-600">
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
    return (
      <main className="min-h-screen bg-slate-50 px-4 py-12">
        <div
          role="alert"
          data-testid="lti-launch-error"
          data-error-code="feature_disabled"
          className="mx-auto max-w-lg rounded-2xl border border-amber-300 bg-white p-6 shadow-sm"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 size-6 shrink-0 text-amber-600" aria-hidden="true" />
            <div>
              <h1 className="text-lg font-extrabold text-slate-900">
                LTI 1.3 isn&apos;t enabled for this district
              </h1>
              <p className="mt-2 text-sm text-slate-600">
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

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-12">
      <div
        data-testid="lti-launch-ready"
        className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div className="flex items-center gap-2.5 text-emerald-700">
          <CheckCircle2 className="size-5 shrink-0" aria-hidden="true" />
          <p className="text-xs font-extrabold uppercase tracking-wider">Verified LTI 1.3 Launch</p>
        </div>
        <h1 className="mt-2 text-xl font-extrabold text-slate-900">Connected from your LMS</h1>
        <p className="mt-2 text-sm text-slate-600">
          Your LMS course session is active. Continue to your AIVO workspace below.
        </p>
        <div className="mt-6">
          <Link
            href={destination}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-extrabold text-white hover:bg-indigo-700"
          >
            Open AIVO Workspace
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </main>
  );
}
