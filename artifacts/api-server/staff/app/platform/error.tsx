"use client";

import { RouteErrorBoundary } from "@/components/ui/RouteErrorBoundary";

/** Console error boundary: renders inside the platform shell, so the nav stays usable. */
export default function PlatformError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <RouteErrorBoundary error={error} reset={reset} />;
}
