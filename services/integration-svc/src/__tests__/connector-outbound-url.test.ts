/**
 * G-017: tenant-supplied connector instance URLs never receive a credential
 * unless they are public https hosts (no loopback / RFC 1918 / link-local /
 * metadata address, no cluster DNS name). DNS is faked by the vitest setup:
 * `*.private-dns.test` resolves to 10.20.30.40.
 */
import { describe, expect, it } from "vitest";
import { canvasInstructional } from "../instructional/canvas.js";
import { InstructionalError, type ConnectorContext } from "../instructional/contract.js";
import { syncCanvasLMS, syncPowerSchool } from "../routes/connectors.js";

const UNSAFE = [
  "https://10.0.0.5",
  "https://169.254.169.254",
  "https://[::1]",
  "https://canvas.aivo.svc.cluster.local",
  "https://lms.private-dns.test",
];

function canvasCtx(canvasUrl: string, calls: string[]): ConnectorContext {
  return {
    tenantId: "t1",
    connectionId: "c1",
    credentials: { accessToken: "secret-token" },
    config: { canvasUrl },
    fetchImpl: (async (url: string) => {
      calls.push(String(url));
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => [] } as unknown as Response;
    }) as unknown as typeof fetch,
  } as any;
}

describe("connector outbound URL guard (G-017)", () => {
  it("Canvas instructional adapter refuses unsafe instance URLs before any request", async () => {
    for (const base of UNSAFE) {
      const calls: string[] = [];
      await expect(canvasInstructional.listCourses(canvasCtx(base, calls))).rejects.toBeInstanceOf(
        InstructionalError,
      );
      expect(calls, base).toHaveLength(0);
    }
    const calls: string[] = [];
    await canvasInstructional.listCourses(canvasCtx("https://district.instructure.com", calls));
    expect(calls.length).toBeGreaterThan(0);
  });

  it("Canvas and PowerSchool roster sync refuse unsafe hosts without sending the token", async () => {
    for (const base of UNSAFE) {
      const calls: string[] = [];
      const fetchImpl = (async (url: string) => {
        calls.push(url);
        return { ok: true, status: 200, json: async () => [] };
      }) as any;
      const canvas = await syncCanvasLMS({} as any, { id: "c", config: { canvasUrl: base } }, { apiToken: "tok" }, fetchImpl);
      expect(canvas.errors[0]?.message, base).toMatch(/refused/);
      const ps = await syncPowerSchool({} as any, { id: "p", config: { powerschoolUrl: base } }, { accessToken: "tok" }, fetchImpl);
      expect(ps.errors[0]?.message, base).toMatch(/refused/);
      expect(calls, base).toHaveLength(0);
    }
  });
});
