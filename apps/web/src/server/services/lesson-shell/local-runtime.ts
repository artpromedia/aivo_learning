import { fail, HttpDomainError } from "@/server/core/http";

class LocalLessonRuntimeUnavailable extends HttpDomainError {
  toResponse() { return fail("canonical_learning_required", this.message, 503); }
}

/** Legacy local sessions are only usable by development/test fixtures. */
export function assertLocalLessonRuntime(env: Record<string, string | undefined> = process.env): void {
  const deployment = [env.APP_ENV, env.AIVO_ENV, env.ENVIRONMENT, env.VERCEL_ENV];
  if (!["development", "test"].includes(env.NODE_ENV ?? "") ||
    deployment.some(value => value && !["development", "test", "local"].includes(value.toLowerCase()))) {
    throw new LocalLessonRuntimeUnavailable("Local lesson sessions cannot serve deployed learners. Use canonical learning-svc.");
  }
}
