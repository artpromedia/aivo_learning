/**
 * Operations alerts to comms-svc (service down, ops-alerts outbox not
 * draining). comms-svc's /api/comms/internal/ops-alert mails the on-call
 * mailbox (OPS_ALERT_EMAIL); the body never names a recipient.
 *
 * Contract (asserted by tests on both sides):
 *   POST {COMMS_SVC_URL}/api/comms/internal/ops-alert
 *   header x-internal-key: <INTERNAL_SERVICE_TOKEN>
 *   body { severity: "info"|"warning"|"critical", title, message, source: "status-page-svc" }
 */
export const OPS_ALERT_PATH = "/api/comms/internal/ops-alert";

export interface OpsAlert {
  severity: "info" | "warning" | "critical";
  title: string;
  message: string;
}

export type OpsAlertResult =
  | { sent: true; status: number }
  | { sent: false; reason: "no_comms_url" | "no_token" | "rejected" | "unreachable"; status?: number; error?: string };

export async function sendOpsAlert(
  alert: OpsAlert,
  opts: { fetchImpl?: typeof fetch; env?: NodeJS.ProcessEnv } = {},
): Promise<OpsAlertResult> {
  const env = opts.env ?? process.env;
  const fetchImpl = opts.fetchImpl ?? fetch;
  const base = (env.COMMS_SVC_URL || (env.NODE_ENV === "production" ? "" : "http://localhost:3010")).replace(/\/+$/, "");
  if (!base) return { sent: false, reason: "no_comms_url" };
  const token = env.INTERNAL_SERVICE_TOKEN || env.INTERNAL_SERVICE_KEY || "";
  if (!token) return { sent: false, reason: "no_token" };
  try {
    const res = await fetchImpl(`${base}${OPS_ALERT_PATH}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-internal-key": token },
      body: JSON.stringify({
        severity: alert.severity,
        title: alert.title.slice(0, 200),
        message: alert.message.slice(0, 2000),
        source: "status-page-svc",
      }),
      signal: AbortSignal.timeout(5000),
    });
    return res.ok ? { sent: true, status: res.status } : { sent: false, reason: "rejected", status: res.status };
  } catch (err) {
    return { sent: false, reason: "unreachable", error: err instanceof Error ? err.message : String(err) };
  }
}
