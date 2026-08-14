/**
 * Malware scan for support attachments via a clamd INSTREAM socket — the SAME
 * protocol + env contract as the repo's approved scanner
 * (services/assessment-svc/src/lib/av-scan.ts; mirrored, like
 * family-svc/curriculum-storage.ts does, because the help center deploys as
 * its own standalone app).
 *
 * Verdicts are honest: no scanner configured or a scanner failure returns
 * "unscanned" — recorded on the attachment row and shown to operators, never
 * silently claimed clean. "infected" uploads are rejected AND their bytes
 * deleted (quarantine-by-refusal: nothing infected is ever associated with a
 * request or served for download).
 */
import net from "node:net";

export type ScanVerdict = "clean" | "infected" | "unscanned";

export async function scanAttachment(body: Buffer): Promise<ScanVerdict> {
  const host = process.env.CLAMAV_HOST || "";
  if (!host) return "unscanned";
  const port = Number.parseInt(process.env.CLAMAV_PORT || "3310", 10);
  const timeout = Number.parseInt(process.env.CLAMAV_TIMEOUT_MS || "15000", 10);
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port, timeout });
    let response = "";
    const finish = (verdict: ScanVerdict) => {
      socket.destroy();
      resolve(verdict);
    };
    socket.on("error", () => finish("unscanned"));
    socket.on("timeout", () => finish("unscanned"));
    socket.on("data", (chunk) => {
      response += chunk.toString();
      if (response.includes("\0") || response.includes("\n")) {
        if (response.includes("FOUND")) return finish("infected");
        if (response.includes("OK")) return finish("clean");
        finish("unscanned");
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
