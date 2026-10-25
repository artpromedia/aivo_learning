/**
 * B14 (G-009): createDb must disable postgres.js prepared statements when the
 * DATABASE_URL points at a transaction-mode pooler (PG_POOLER=transaction).
 * Prepared statements assume a session-stable server connection; PgBouncer /
 * CNPG Pooler in transaction mode hand consecutive statements to different
 * server backends, so `prepare: true` breaks with "prepared statement ...
 * does not exist" the moment the pooler is in front.
 *
 * No connection is opened: postgres.js is lazy, so inspecting the parsed
 * client options is side-effect free.
 */
import { afterEach, describe, expect, it } from "vitest";
import { createDb } from "../index.js";

const URL = "postgres://user:pass@127.0.0.1:5432/aivo_pooler_opts_test";

const originalPooler = process.env.PG_POOLER;

afterEach(() => {
  if (originalPooler === undefined) delete process.env.PG_POOLER;
  else process.env.PG_POOLER = originalPooler;
});

function clientOptions(db: ReturnType<typeof createDb>): { prepare: boolean } {
  // drizzle exposes the underlying postgres.js client; its parsed options
  // carry the effective `prepare` flag.
  return (db as unknown as { $client: { options: { prepare: boolean } } }).$client.options;
}

describe("createDb pooler mode (PG_POOLER)", () => {
  it("PG_POOLER=transaction sets prepare: false", () => {
    process.env.PG_POOLER = "transaction";
    const db = createDb(URL);
    expect(clientOptions(db).prepare).toBe(false);
  });

  it("unset PG_POOLER keeps prepared statements on (pre-pooler behaviour)", () => {
    delete process.env.PG_POOLER;
    const db = createDb(URL);
    expect(clientOptions(db).prepare).toBe(true);
  });

  it("any other PG_POOLER value keeps prepared statements on", () => {
    process.env.PG_POOLER = "session";
    const db = createDb(URL);
    expect(clientOptions(db).prepare).toBe(true);
  });
});
