/**
 * Shared helpers for the WS2 console-read tests (addendum C6).
 *
 * `capture` writes a server-produced response to $WS2_CAPTURE_DIR when set,
 * so the published fixtures in docs/redesign/addendum/ws2-admin-console-reads.md
 * are real route output, never hand-written. It is a no-op otherwise.
 *
 * `throwingDb` is a db stand-in whose every query rejects — the fail-closed
 * probe (a read that cannot reach its store must answer 503).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

export function capture(name: string, res: { statusCode: number; body: string }): void {
  const dir = process.env.WS2_CAPTURE_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  let body: unknown = res.body;
  try {
    body = JSON.parse(res.body);
  } catch {
    /* non-JSON stays raw */
  }
  writeFileSync(
    path.join(dir, `${name}.json`),
    JSON.stringify({ status: res.statusCode, body }, null, 2) + "\n",
  );
}

/** Every chained call returns the same proxy; awaiting it rejects. */
export function throwingDb(): any {
  const fail = () => Promise.reject(new Error("db down (test)"));
  const handler: ProxyHandler<any> = {
    get(_t, prop) {
      if (prop === "then") return (_res: unknown, rej: (e: unknown) => void) => rej(new Error("db down (test)"));
      if (prop === "execute" || prop === "transaction") return fail;
      return () => proxy;
    },
  };
  const proxy: any = new Proxy({}, handler);
  return proxy;
}

export async function bearer(claims: Record<string, unknown>): Promise<{ authorization: string }> {
  const { signJWT } = await import("@aivo/security");
  return { authorization: `Bearer ${await signJWT(claims as never)}` };
}
