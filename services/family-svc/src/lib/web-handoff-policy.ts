/**
 * Web hand-off purposes and the web routes each may open (round 2 / D2).
 *
 * The mobile WebHandoff screen opens exactly these web routes (its own
 * WEB_ROUTE_ALLOWLIST in apps/mobile/src/screens/WebHandoff.tsx). The server
 * keeps its own copy, keyed by purpose, so a hand-off can only ever point at a
 * route the mobile app would open, for the role whose task it is. A target
 * path that does not match its purpose's pattern is refused at mint time.
 */

export const WEB_HANDOFF_PURPOSES = [
  "quiz_submission_review",
  "access_grant_review",
  "iep_input",
  "review_queue",
] as const;
export type WebHandoffPurpose = (typeof WEB_HANDOFF_PURPOSES)[number];

const SEGMENT = "[A-Za-z0-9_-]{1,128}";
const UUID = "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";

interface PurposeRule {
  /** Upper-case roles whose task this purpose is. */
  roles: readonly string[];
  patterns: readonly RegExp[];
}

export const WEB_HANDOFF_RULES: Record<WebHandoffPurpose, PurposeRule> = {
  quiz_submission_review: {
    roles: ["TEACHER"],
    patterns: [new RegExp(`^/teacher/quizzes/${SEGMENT}/submissions/${SEGMENT}(?:\\?learner=(${UUID}))?$`)],
  },
  access_grant_review: {
    roles: ["TEACHER"],
    patterns: [
      new RegExp(`^/teacher/access\\?learner=(${UUID})&grant=${SEGMENT}$`),
      /^\/teacher\/access$/,
    ],
  },
  iep_input: {
    roles: ["THERAPIST"],
    patterns: [new RegExp(`^/therapist/iep-input/${SEGMENT}\\?learner=(${UUID})$`)],
  },
  review_queue: {
    roles: ["TEACHER"],
    patterns: [new RegExp(`^/teacher/review-queue(?:\\?learner=(${UUID})(?:&pendingOnly=1)?|\\?pendingOnly=1)?$`)],
  },
};

export type TargetCheck =
  | { ok: true; learnerInPath: string | null }
  | { ok: false; code: "invalid_purpose" | "invalid_target_path" };

/** Does `targetPath` match one of `purpose`'s routes? Returns the learner id the path carries, if any. */
export function checkHandoffTarget(purpose: unknown, targetPath: unknown): TargetCheck {
  if (typeof purpose !== "string" || !(WEB_HANDOFF_PURPOSES as readonly string[]).includes(purpose)) {
    return { ok: false, code: "invalid_purpose" };
  }
  if (typeof targetPath !== "string" || targetPath.length > 512) return { ok: false, code: "invalid_target_path" };
  for (const pattern of WEB_HANDOFF_RULES[purpose as WebHandoffPurpose].patterns) {
    const m = pattern.exec(targetPath);
    if (m) return { ok: true, learnerInPath: m[1] ? m[1].toLowerCase() : null };
  }
  return { ok: false, code: "invalid_target_path" };
}

export function purposeAllowsRole(purpose: WebHandoffPurpose, role: unknown): boolean {
  return WEB_HANDOFF_RULES[purpose].roles.includes(String(role ?? "").toUpperCase());
}

/** The web URL path the mobile app opens: the target plus the hand-off id. */
export function handoffWebPath(targetPath: string, handoffId: string): string {
  return `${targetPath}${targetPath.includes("?") ? "&" : "?"}handoff=${encodeURIComponent(handoffId)}`;
}

/** Hand-off lifetime. Long enough to sign in on the web, short enough to be a one-off. */
export const WEB_HANDOFF_TTL_MS = 30 * 60_000;
