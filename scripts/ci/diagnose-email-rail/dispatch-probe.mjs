/**
 * Identity→comms dispatch probe — runs INSIDE the identity-svc pod.
 *
 * POSTs an EMPTY body to comms' internal verify-email endpoint using the
 * identity pod's own COMMS_SVC_URL and internal service key. comms checks the
 * key BEFORE validating the body, so the response cleanly separates:
 *   HTTP 400  → auth accepted + comms reachable (empty body correctly refused;
 *               NO email was sent)
 *   HTTP 401  → INTERNAL KEY MISMATCH between identity-svc and comms-svc
 *   HTTP 503  → comms has no internal key configured at all
 *   fetch err → comms unreachable from identity (bad URL / NetworkPolicy / DNS)
 *
 * Never prints key material — only which env var name supplied it.
 */
const url = process.env.COMMS_SVC_URL || process.env.COMMS_SERVICE_URL;
if (!url) {
  console.log("VERDICT: COMMS_SVC_URL is NOT SET in the identity pod — identity cannot dispatch email at all.");
  process.exit(0);
}
const keySource = process.env.INTERNAL_SERVICE_TOKEN
  ? "INTERNAL_SERVICE_TOKEN"
  : process.env.INTERNAL_SERVICE_KEY
    ? "INTERNAL_SERVICE_KEY"
    : null;
console.log(`comms URL (from identity pod env): ${url}`);
console.log(`internal key sourced from: ${keySource ?? "NEITHER env var is set"}`);
if (!keySource) {
  console.log("VERDICT: identity-svc has no internal service key — every dispatch to comms is rejected 401.");
  process.exit(0);
}
const key = process.env.INTERNAL_SERVICE_TOKEN || process.env.INTERNAL_SERVICE_KEY;
try {
  const res = await fetch(`${url.replace(/\/+$/, "")}/api/comms/internal/verify-email`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-internal-key": key },
    body: "{}",
    signal: AbortSignal.timeout(8000),
  });
  const body = await res.text().catch(() => "");
  console.log(`probe response: HTTP ${res.status} ${body.slice(0, 200)}`);
  if (res.status === 400) console.log("VERDICT: dispatch path HEALTHY — identity reaches comms and its key is accepted.");
  else if (res.status === 401) console.log("VERDICT: INTERNAL KEY MISMATCH — comms rejects identity's key; every verification dispatch 401s.");
  else if (res.status === 503) console.log("VERDICT: comms-svc has NO internal key configured — dispatches cannot authenticate.");
  else console.log("VERDICT: unexpected status — inspect the response above.");
} catch (err) {
  console.log(`probe fetch failed: ${err?.message ?? err}`);
  console.log("VERDICT: comms-svc UNREACHABLE from the identity pod — check COMMS_SVC_URL, service DNS, and NetworkPolicies.");
}
