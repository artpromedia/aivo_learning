/**
 * Live verification-send trigger — runs INSIDE the identity-svc pod.
 * argv[2] = recipient address (must belong to an EXISTING, UNVERIFIED user —
 * identity's enumeration guard sends nothing otherwise, by design).
 *
 * Hits identity's own public resend endpoint so the test exercises the real
 * end-to-end path: identity → comms → outbox → worker → provider. The HTTP
 * response is deliberately generic; the outbox report afterwards carries the
 * provider verdict.
 */
const email = (process.env.LIVE_SEND_EMAIL ?? process.argv[2] ?? "").trim();
if (!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email)) {
  console.error("live-send: invalid or missing email argument");
  process.exit(1);
}
const port = process.env.PORT || "3000";
const res = await fetch(`http://localhost:${port}/api/auth/send-verification-email`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ email }),
  signal: AbortSignal.timeout(15000),
});
console.log(`send-verification-email → HTTP ${res.status} (generic by design; provider verdict lands in the outbox)`);
