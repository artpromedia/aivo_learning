/**
 * today-lesson-studio/v1 — the Today composer's read of which of the
 * learner's Today occurrences the served Lesson Studio opens.
 *
 * The records live with the service that authorizes studio assignments
 * (learning-svc: `lesson_studio_assignments`). This module asks it for the
 * SIGNED-IN learner's own source and the route joins it onto that learner's
 * tasks with `withTodayLessonStudio`.
 *
 * Same auth as `readTodayResumeSource`: the BFF's session-bound token. No
 * learner id is sent, so the service can only answer for the learner the
 * session belongs to; the join then also refuses a source that names any
 * other learner.
 *
 * Closed on every failure: no learning service (the self-contained
 * web-local topology authorizes no studio assignments), no session, a
 * timeout, a refusal or a body that is not today-lesson-studio-source/v1
 * all return null, and Today is served exactly as it would be without the
 * field — every task opens on the stage it always opened on.
 */
import { TodayLessonStudioSourceSchema, type TodayLessonStudioSource } from "@aivo/tutor-surface-protocol";
import { buildUpstreamUrl, serviceBaseUrl } from "@/lib/services/registry";

const READ_TIMEOUT_MS = 2_500;

export async function readTodayLessonStudioSource(): Promise<TodayLessonStudioSource | null> {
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
      buildUpstreamUrl(base, ["api", "learning", "lesson-studio", "today-source"], ""),
      {
        headers: { authorization: `Bearer ${token}`, accept: "application/json" },
        signal: AbortSignal.timeout(READ_TIMEOUT_MS),
        cache: "no-store",
      },
    );
    if (!response.ok) return null;
    const parsed = TodayLessonStudioSourceSchema.safeParse(await response.json());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/**
 * Whether a Today request asks for today-lesson-studio/v1 (`?lessonStudio=1`
 * or `x-aivo-today-lesson-studio: 1`). A client built before the field
 * existed sends neither and receives the Today shapes it has always parsed.
 */
export function wantsTodayLessonStudio(req: Request): boolean {
  return (
    new URL(req.url).searchParams.get("lessonStudio") === "1" ||
    req.headers.get("x-aivo-today-lesson-studio") === "1"
  );
}
