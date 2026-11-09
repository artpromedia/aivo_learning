"use client";

import { RouteErrorBoundary } from "@/components/ui/RouteErrorBoundary";

/** Root error boundary: a render error outside /platform (login, MFA) lands here. */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="platform-main" className="flex min-h-screen items-start justify-center bg-plane-50 px-4">
      <RouteErrorBoundary error={error} reset={reset} />
    </main>
  );
}
