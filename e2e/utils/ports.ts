/**
 * Loopback port allocation for the real-service E2E stacks.
 *
 * The launchers bind their services on 127.0.0.1 at ports chosen HERE, in the
 * spec process, and handed over through env. The previous helper returned
 * `20000 + random(20000)` with no bookkeeping, which failed two ways in CI:
 *
 *   • birthday collision between the draws of one stack — E2E run
 *     34709503705 (api-e2e, golden journey): comms-svc listened on 31284,
 *     then the sidecar was told to listen on 31284 as well → EADDRINUSE, the
 *     launcher died and G1–G6 never ran;
 *   • overlap with Linux's ephemeral range (32768–60999 by default), where an
 *     unrelated outgoing socket — the harness' own fetches, psql, the scratch
 *     cluster — may already own the port at bind time.
 *
 * allocatePort() draws from BELOW the ephemeral floor, never hands out the
 * same port twice in a process, and proves each candidate bindable on
 * 127.0.0.1 before returning it. The check-then-use window is real but
 * small: with the ephemeral range excluded only another harness drawing the
 * same random port could race it, and both real-service suites run with
 * `workers: 1`.
 */
import { createServer } from "node:net";

/** Inclusive candidate range: above well-known/dev ports, below ip_local_port_range. */
const RANGE_START = 20000;
const RANGE_END = 32767;
const MAX_ATTEMPTS = 200;

/** Ports already handed out by this process, so one stack never gets a duplicate. */
const handedOut = new Set<number>();

function isBindable(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = createServer();
    probe.unref();
    probe.once("error", () => resolve(false));
    probe.listen(port, "127.0.0.1", () => {
      probe.close(() => resolve(true));
    });
  });
}

/** One free, not-yet-handed-out loopback port. */
export async function allocatePort(): Promise<number> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const port = RANGE_START + Math.floor(Math.random() * (RANGE_END - RANGE_START + 1));
    if (handedOut.has(port)) continue;
    if (await isBindable(port)) {
      handedOut.add(port);
      return port;
    }
  }
  throw new Error(
    `allocatePort: no free loopback port in ${RANGE_START}-${RANGE_END} after ${MAX_ATTEMPTS} attempts`,
  );
}

/** Distinct free ports keyed by the given names, e.g. allocatePorts(["sidecar", "family"]). */
export async function allocatePorts<K extends string>(names: readonly K[]): Promise<Record<K, number>> {
  const out = {} as Record<K, number>;
  for (const name of names) out[name] = await allocatePort();
  return out;
}
