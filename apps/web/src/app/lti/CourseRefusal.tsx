import { accessStatusLabels, AccessStatus } from "@/components/auth/AccessStatus";

// Preserve the route's error code, but keep tokens and configuration details
// out of the explanation a learner or instructor sees.
const reason = {
  unauthenticated: "signIn",
  feature_disabled: "disabled",
  assignment_not_found: "missing",
  assignment_mismatch: "assignment",
  wrong_role: "instructor",
  missing_deep_link_session: "reopen",
  invalid_deep_link_session: "reopen",
  user_mismatch: "account",
  tenant_mismatch: "district",
  lti_unconfigured: "setupCourse",
} as const;

export type CourseError = keyof typeof reason;

export async function CourseRefusal({
  code,
  testId,
  learner,
}: {
  code: CourseError;
  testId: string;
  learner?: boolean;
}) {
  const text = await accessStatusLabels();
  return (
    <AccessStatus
      kind="refused"
      learner={learner}
      title={text.refused}
      body={text[reason[code]]}
      testId={testId}
      errorCode={code}
    />
  );
}
