import { notFound } from "next/navigation";

/**
 * Test-only route for e2e/tests/plane/platform-error-boundary.spec.ts: throws
 * during render so the console error boundary can be proven end to end. Exists
 * only in the non-production fixture harness; everywhere else it is a 404.
 */
export default function E2eRenderErrorPage(): never {
  // Same logic as before, written the way check-platform-admin-no-fixtures
  // verifies: the fixture flag is ANDed with NODE_ENV !== "production" in the
  // one expression, so a mis-set flag can never reach a production build.
  const fixturesOn = process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_PLATFORM_FIXTURES === "true";
  if (!fixturesOn) notFound();
  throw new Error("e2e: intentional render error");
}
