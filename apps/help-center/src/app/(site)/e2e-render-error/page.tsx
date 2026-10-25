import { notFound } from "next/navigation";

/**
 * Test-only route for the help-center error-boundary e2e: throws during render
 * so the boundary can be proven end to end. A 404 in production builds.
 */
export default function E2eRenderErrorPage(): never {
  if (process.env.NODE_ENV === "production") notFound();
  throw new Error("e2e: intentional render error");
}
