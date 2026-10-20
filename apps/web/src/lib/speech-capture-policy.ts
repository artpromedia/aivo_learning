/** Document capability is separate from product consent and session eligibility. */
export function speechPermissionsPolicy(canonicalPath: string): string {
  const stage = /^\/learner\/stage\/[a-z][a-z0-9-]*\/?$/.test(canonicalPath);
  const homework = /^\/learner\/homework(?:\/[A-Za-z0-9][A-Za-z0-9_-]*)?\/?$/.test(canonicalPath);
  return `camera=(), microphone=${stage || homework ? "(self)" : "()"}, geolocation=(), browsing-topics=()`;
}
export function captureEligibility(facts: {
  organizationEnabled: boolean;
  purposeConsented: boolean;
  sessionEligible: boolean;
  apiSupported: boolean;
  permission: "unknown" | "granted" | "denied";
  responseLanguage: string | null;
}) {
  const productEligible =
    facts.organizationEnabled &&
    facts.purposeConsented &&
    facts.sessionEligible &&
    !!facts.responseLanguage;
  return {
    productEligible,
    mayRequestPermission:
      productEligible && facts.apiSupported && facts.permission === "unknown",
    mayStart:
      productEligible && facts.apiSupported && facts.permission === "granted",
  };
}
