/**
 * Sprint 12.7 — LIS (LTI) -> AIVO role mapping.
 *
 * IMS Global publishes the role vocabulary at
 * https://purl.imsglobal.org/spec/lti/v1p3/users/. Platforms typically
 * include both a short form (`Instructor`) and the full URI in the
 * `https://purl.imsglobal.org/spec/lti/claim/roles` claim. We accept
 * either.
 *
 * Mapping rules (most-privileged-wins):
 *   - Administrator / SysAdmin                          -> TEACHER (never an
 *                                                          AIVO admin: BX11 —
 *                                                          district roles come
 *                                                          only from AIVO's own
 *                                                          tenant records, an
 *                                                          LMS-asserted role
 *                                                          must not grant
 *                                                          DISTRICT_ADMIN)
 *   - Instructor / TeachingAssistant / ContentDeveloper -> TEACHER
 *   - Learner / Student                                 -> LEARNER (mapped to a
 *                                                          STUDENT shadow user)
 *   - Mentor / Parent / Guardian                        -> CAREGIVER
 *   - anything else                                     -> LEARNER (least-priv)
 */

export type AivoRole = "TEACHER" | "CAREGIVER" | "LEARNER";

const ADMIN_VOCAB = [
  "Administrator",
  "SysAdmin",
  "AccountAdmin",
  "http://purl.imsglobal.org/vocab/lis/v2/institution/person#Administrator",
  "http://purl.imsglobal.org/vocab/lis/v2/system/person#SysAdmin",
];

const TEACHER_VOCAB = [
  "Instructor",
  "TeachingAssistant",
  "ContentDeveloper",
  "http://purl.imsglobal.org/vocab/lis/v2/membership#Instructor",
  "http://purl.imsglobal.org/vocab/lis/v2/membership#TeachingAssistant",
  "http://purl.imsglobal.org/vocab/lis/v2/membership#ContentDeveloper",
];

const LEARNER_VOCAB = [
  "Learner",
  "Student",
  "http://purl.imsglobal.org/vocab/lis/v2/membership#Learner",
];

const CAREGIVER_VOCAB = [
  "Mentor",
  "Parent",
  "Guardian",
  "http://purl.imsglobal.org/vocab/lis/v2/membership#Mentor",
];

function any(haystack: string[], needles: string[]): boolean {
  for (const h of haystack) {
    for (const n of needles) {
      if (h === n) return true;
      // Some platforms send `urn:lti:role:ims/lis/Instructor`. We treat
      // a substring match on the short form as authoritative provided
      // the substring is a complete URL path segment.
      if (h.endsWith(`#${n}`) || h.endsWith(`/${n}`)) return true;
    }
  }
  return false;
}

export function mapLisRolesToAivoRole(roles: string[] | undefined): AivoRole {
  const safe = roles ?? [];
  // An LMS "Administrator" is staff in that LMS, so TEACHER is the ceiling —
  // AIVO admin roles are granted only by AIVO's own tenant records, never by
  // a platform-asserted claim (a forged or over-broad LMS role must not be
  // able to administer a district).
  if (any(safe, ADMIN_VOCAB)) return "TEACHER";
  if (any(safe, TEACHER_VOCAB)) return "TEACHER";
  if (any(safe, CAREGIVER_VOCAB)) return "CAREGIVER";
  if (any(safe, LEARNER_VOCAB)) return "LEARNER";
  return "LEARNER";
}
