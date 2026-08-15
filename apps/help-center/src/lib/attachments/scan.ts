/**
 * Malware scan for support attachments via a clamd INSTREAM socket — the SAME
 * protocol + env contract as the repo's approved scanner
 * (services/assessment-svc/src/lib/av-scan.ts; mirrored, like
 * family-svc/curriculum-storage.ts does, because the help center deploys as
 * its own standalone app).
 *
 * Outcomes are honest and QUARANTINE-shaped (WS8):
 *   · "clean" / "infected"  → a real verdict from clamd.
 *   · "unavailable"         → no scanner configured, connection error, or
 *     timeout. The caller records the row as `pending_scan` — the bytes are
 *     stored but NEVER downloadable until a later rescan returns clean.
 * Infected uploads are rejected at upload time and their bytes are never
 * stored; nothing infected is ever associated with a request or served.
 */
import net from "node:net";

/** Result of one scanner round-trip (not a row state). */
export type ScanOutcome = "clean" | "infected" | "unavailable";

/**
 * Row lifecycle states. Legacy rows may still carry "unscanned" (pre-WS8);
 * reads normalize it to "pending_scan". "deleted" exists for parity with the
 * platform-wide scan vocabulary — the help-center sweep deletes rows outright
 * (matching its pre-existing sweep semantics), so it is tolerated on read but
 * never written here.
 */
export type ScanStatus = "pending_scan" | "clean" | "infected" | "scan_failed" | "deleted";

/** Whether a clamd endpoint is configured at all. */
export function scannerConfigured(): boolean {
  return Boolean(process.env.CLAMAV_HOST);
}

/**
 * Whether this deployment must treat unverified uploads as quarantined WITH
 * operator-visible urgency: staging + production (both run NODE_ENV=production
 * builds — the repo has no separate staging discriminator), or an explicit
 * HELP_ATTACH_AV_REQUIRED=true override for testing the strict mode locally.
 * Note the storage behavior is the same everywhere (unverified ⇒ pending_scan,
 * no download until clean); this flag only selects the log severity/copy.
 */
export function avRequired(): boolean {
  return process.env.NODE_ENV === "production" || process.env.HELP_ATTACH_AV_REQUIRED === "true";
}

export async function scanAttachment(body: Buffer): Promise<ScanOutcome> {
  const host = process.env.CLAMAV_HOST || "";
  if (!host) return "unavailable";
  const port = Number.parseInt(process.env.CLAMAV_PORT || "3310", 10);
  const timeout = Number.parseInt(process.env.CLAMAV_TIMEOUT_MS || "15000", 10);
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port, timeout });
    let response = "";
    const finish = (outcome: ScanOutcome) => {
      socket.destroy();
      resolve(outcome);
    };
    socket.on("error", () => finish("unavailable"));
    socket.on("timeout", () => finish("unavailable"));
    socket.on("data", (chunk) => {
      response += chunk.toString();
      if (response.includes("\0") || response.includes("\n")) {
        if (response.includes("FOUND")) return finish("infected");
        if (response.includes("OK")) return finish("clean");
        finish("unavailable");
      }
    });
    socket.on("connect", () => {
      socket.write("zINSTREAM\0");
      const size = Buffer.alloc(4);
      size.writeUInt32BE(body.length, 0);
      socket.write(size);
      socket.write(body);
      socket.write(Buffer.alloc(4));
    });
  });
}
