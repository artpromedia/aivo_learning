"use client";

/**
 * Last-resort boundary for failures in the root layout itself. It renders its
 * own <html>/<body> and cannot rely on providers (next-intl may not have
 * mounted), so the copy is intentionally static English — the same wording as
 * common.states.errorTitle/errorBody.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", display: "grid", placeItems: "center", minHeight: "100vh", margin: 0, background: "#FAF8F4", color: "#2A2440" }}>
        <div style={{ maxWidth: 420, padding: 24, textAlign: "center" }}>
          <h1 style={{ fontSize: 22, marginBottom: 8 }}>Something went wrong</h1>
          <p style={{ fontSize: 14, color: "#6E6488", lineHeight: 1.5 }}>
            We couldn’t load this right now. Your data is safe — please try again.
          </p>
          {error.digest && (
            <p style={{ fontSize: 11, color: "#9A92B0", fontFamily: "monospace" }}>Ref: {error.digest}</p>
          )}
          <button
            type="button"
            onClick={reset}
            style={{ marginTop: 16, padding: "10px 22px", borderRadius: 999, border: "none", background: "var(--brand-600)", color: "var(--fg-inverse)", fontWeight: 700, cursor: "pointer" }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
