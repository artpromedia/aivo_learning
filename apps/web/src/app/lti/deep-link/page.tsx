import { cookies } from "next/headers";
import * as jose from "jose";
import { AlertCircle } from "lucide-react";
import { oneProductAccessEnabled } from "@/lib/one-product/area-flags";
import { getSession } from "@/lib/auth/session";
import { isWebTenantFlagEnabled } from "@/server/services/tenant-flags";
import { CourseRefusal, type CourseError } from "../CourseRefusal";
import { DeepLinkPickerClient } from "./DeepLinkPickerClient";

export const dynamic = "force-dynamic";

const LTI_SESSION_DEV_SECRET = "lti-launch-dev-secret";
const INSTRUCTOR_ROLES = new Set(["TEACHER", "SCHOOL_ADMIN", "DISTRICT_ADMIN"]);

function ltiSessionSecret(): Uint8Array | null {
  const configured = process.env.LTI_SESSION_SECRET;
  if (configured) return new TextEncoder().encode(configured);
  if (process.env.NODE_ENV === "production") return null;
  return new TextEncoder().encode(LTI_SESSION_DEV_SECRET);
}

interface DeepLinkJwtClaims extends jose.JWTPayload {
  use?: unknown;
  platform_iss?: unknown;
  client_id?: unknown;
  deployment_id?: unknown;
  return_url?: unknown;
  tenant_id?: unknown;
  context_id?: unknown;
  classroom_id?: unknown;
  aivo_user_id?: unknown;
}

function RefusalPanel({
  code,
  title,
  body,
}: {
  code: CourseError;
  title: string;
  body: string;
}) {
  if (oneProductAccessEnabled()) {
    return <CourseRefusal code={code} testId="lti-deep-link-error" />;
  }
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-12">
      <div
        role="alert"
        data-testid="lti-deep-link-error"
        data-error-code={code}
        className="mx-auto max-w-lg rounded-2xl border border-amber-300 bg-white p-6 shadow-sm"
      >
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 size-6 shrink-0 text-amber-600" aria-hidden="true" />
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-amber-700">
              LTI 1.3 Deep Linking
            </p>
            <h1 className="mt-1 text-lg font-extrabold text-slate-900">{title}</h1>
            <p className="mt-2 text-sm text-slate-600">{body}</p>
          </div>
        </div>
      </div>
    </main>
  );
}

export default async function LtiDeepLinkPage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string; aivo_lti_deep_link?: string }>;
}) {
  const resolvedParams = await searchParams;
  const cookieStore = await cookies();
  const deepLinkToken =
    resolvedParams.session ??
    resolvedParams.aivo_lti_deep_link ??
    cookieStore.get("aivo_lti_deep_link")?.value ??
    null;

  const session = await getSession();
  if (!session) {
    return (
      <RefusalPanel
        code="unauthenticated"
        title="LMS launch session required"
        body="No active AIVO session was found. Launch the AIVO content selector directly from your LMS course to continue."
      />
    );
  }

  if (!INSTRUCTOR_ROLES.has(session.role)) {
    return (
      <RefusalPanel
        code="wrong_role"
        title="Instructor role required"
        body="Only course instructors and authorized school or district staff can select and link AIVO activities for an LMS course."
      />
    );
  }

  if (!deepLinkToken) {
    return (
      <RefusalPanel
        code="missing_deep_link_session"
        title="Missing deep-linking session"
        body="This page requires a signed LTI 1.3 Deep Linking launch token. Please start again from your LMS assignment or module picker."
      />
    );
  }

  const secret = ltiSessionSecret();
  if (!secret) {
    return (
      <RefusalPanel
        code="lti_unconfigured"
        title="LTI session verification unavailable"
        body="LTI_SESSION_SECRET is not configured for this environment."
      />
    );
  }

  let claims: DeepLinkJwtClaims;
  try {
    const verified = await jose.jwtVerify(deepLinkToken, secret, { algorithms: ["HS256"] });
    claims = verified.payload as DeepLinkJwtClaims;
  } catch {
    return (
      <RefusalPanel
        code="invalid_deep_link_session"
        title="Expired or invalid deep-linking session"
        body="Your LMS deep-linking launch token has expired or could not be verified. Please relaunch the AIVO picker from your LMS."
      />
    );
  }

  if (claims.use !== "lti_deep_link") {
    return (
      <RefusalPanel
        code="invalid_deep_link_session"
        title="Invalid deep-linking token type"
        body="The supplied token is not a valid LTI 1.3 deep-linking session."
      />
    );
  }

  if (typeof claims.aivo_user_id === "string" && claims.aivo_user_id !== session.userId) {
    return (
      <RefusalPanel
        code="user_mismatch"
        title="Session identity mismatch"
        body="This deep-linking token belongs to a different instructor account. Please relaunch the picker from your LMS."
      />
    );
  }

  const tokenTenantId = typeof claims.tenant_id === "string" ? claims.tenant_id : null;
  if (tokenTenantId && session.tenantId && tokenTenantId !== session.tenantId) {
    return (
      <RefusalPanel
        code="tenant_mismatch"
        title="Cross-district launch blocked"
        body="Your active AIVO session belongs to a different district than this LMS deployment."
      />
    );
  }

  const effectiveTenantId = tokenTenantId ?? session.tenantId ?? null;
  const ltiEnabled = await isWebTenantFlagEnabled(effectiveTenantId, "lti13");
  if (!ltiEnabled) {
    return (
      <RefusalPanel
        code="feature_disabled"
        title="LTI 1.3 isn't enabled for this district"
        body="LTI 1.3 deep linking is currently disabled for your district deployment."
      />
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8">
      <DeepLinkPickerClient
        deepLinkSession={deepLinkToken}
        initialReturnUrl={typeof claims.return_url === "string" ? claims.return_url : null}
        contextId={typeof claims.context_id === "string" ? claims.context_id : null}
        deploymentId={typeof claims.deployment_id === "string" ? claims.deployment_id : null}
        classroomId={typeof claims.classroom_id === "string" ? claims.classroom_id : null}
      />
    </main>
  );
}
