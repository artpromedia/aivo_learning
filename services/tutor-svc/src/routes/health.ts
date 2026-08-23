import { FastifyInstance } from "fastify";
import { tutorHealthRootSchema, getTutorsHealthSchema } from "./schemas.js";

/**
 * Sprint 08 production certification stamp.
 *
 * The values are captured at module-load and surfaced via
 * `GET /api/tutors/version`. `BUILD_COMMIT` and `BUILD_TIMESTAMP` are
 * baked in at image-build time by the deploy script; defaults are
 * provided so local dev still returns a meaningful response. The
 * `SPRINT_VERSION` constant is the source of truth for what the
 * production smoke harness expects.
 */
const SPRINT_VERSION = "sprint-08";
const BUILD_COMMIT = process.env.BUILD_COMMIT ?? "dev";
const BUILD_TIMESTAMP = process.env.BUILD_TIMESTAMP ?? new Date().toISOString();

export function registerHealthRoutes(app: FastifyInstance) {
  // `sha` — the running build's commit (docker/Dockerfile.service bakes
  // GIT_SHA from GIT_COMMIT); the mobile E2E release gate compares it to the
  // intended release before fixture convergence. Discloses nothing sensitive.
  const handler = async () => ({
    status: "ok",
    service: "tutor-svc",
    sha: process.env.GIT_SHA || process.env.AGENT_BUILD_SHA || BUILD_COMMIT,
  });
  app.get("/health", { schema: tutorHealthRootSchema }, handler);
  app.get("/api/tutors/health", { schema: getTutorsHealthSchema }, handler);

  // Public version stamp — readable without auth so the production
  // smoke harness can certify the deployed image without provisioning
  // a learner JWT. Allowlisted in `lib/tenant.ts`.
  app.get("/api/tutors/version", async () => ({
    service: "tutor-svc",
    sprint: SPRINT_VERSION,
    commit: BUILD_COMMIT,
    builtAt: BUILD_TIMESTAMP,
  }));
}
