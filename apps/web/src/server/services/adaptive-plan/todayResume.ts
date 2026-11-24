/**
 * today-resume/v1 — the Today composer's read of the learner's saved work
 * and confirmed rewards.
 *
 * The records live with the service that runs lesson sessions (learning-svc:
 * the session cursor, the learner-work/v1 saved work, the recognition
 * grants). This module asks it for the SIGNED-IN learner's own source and
 * hands it to `withTodayResume`, which joins it onto that learner's tasks.
 *
 * Same auth as `readDayContext`: the BFF's session-bound token. No learner
 * id is sent, so the service can only answer for the learner the session
 * belongs to; `withTodayResume` then also refuses a source that names any
 * other learner.
 *
 * Closed on every failure: no learning service here (the self-contained
 * web-local topology keeps no saved-work records), no session, a timeout, a
 * refusal or a body that is not today-resume-source/v1 all return null, and
 * Today is served exactly as it would be without the field.
 */
import { TodayResumeSourceSchema, type TodayResumeSource } from "@aivo/tutor-surface-protocol";
import { buildUpstreamUrl, serviceBaseUrl } from "@/lib/services/registry";

const READ_TIMEOUT_MS = 2_500;

export async function readTodayResumeSource(): Promise<TodayResumeSource | null> {
  const base = serviceBaseUrl("learning");
  if (!base) return null;
  try {
    const { getSession } = await import("@/lib/auth/session");
    const { mintServiceToken } = await import("@/lib/services/auth");
    const session = await getSession();
    if (!session) return null;
    const token = session.accessToken ?? (await mintServiceToken(session));
    if (!token) return null;
    const response = await fetch(
      buildUpstreamUrl(base, ["api", "learning", "lesson-shell", "today-resume"], ""),
      {
        headers: { authorization: `Bearer ${token}`, accept: "application/json" },
        signal: AbortSignal.timeout(READ_TIMEOUT_MS),
        cache: "no-store",
      },
    );
    if (!response.ok) return null;
    const parsed = TodayResumeSourceSchema.safeParse(await response.json());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/**
 * Whether a Today request asks for today-resume/v1 (`?resume=1` or
 * `x-aivo-today-resume: 1`). A client built before the field existed sends
 * neither and receives the Today shapes it has always parsed.
 */
export function wantsTodayResume(req: Request): boolean {
  return (
    new URL(req.url).searchParams.get("resume") === "1" ||
    req.headers.get("x-aivo-today-resume") === "1"
  );
}
