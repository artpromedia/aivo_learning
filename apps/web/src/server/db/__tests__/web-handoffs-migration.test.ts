import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { createTestDb } from "../client";

describe("0069_web_handoffs up/down/up", () => {
  it("applies through the journal, drops only the handoff table, and reapplies", async () => {
    const db = await createTestDb();
    const exists = async () => (await db.execute(sql`SELECT table_name FROM information_schema.tables WHERE table_name = 'web_handoffs'`)).rows.length;
    expect(await exists()).toBe(1);
    await db.execute(sql`INSERT INTO web_handoffs (id, tenant_id, actor_user_id, destination, expires_at) VALUES ('test', 'tenant', 'teacher', '/teacher/access', now() + interval '30 minutes')`);
    const result = await db.execute(sql`SELECT issued_at, completed_at FROM web_handoffs WHERE id = 'test'`);
    expect(result.rows[0]).toMatchObject({ completed_at: null });
    expect(result.rows[0].issued_at).toBeTruthy();
    const run = async (file: string) => {
      for (const part of fs.readFileSync(path.join(process.cwd(), "src/server/db/migrations", file), "utf8").split("--> statement-breakpoint").filter((part) => part.trim())) await db.execute(sql.raw(part));
    };
    await run("down/0069_web_handoffs.down.sql");
    expect(await exists()).toBe(0);
    expect((await db.execute(sql`SELECT table_name FROM information_schema.tables WHERE table_name = 'learners'`)).rows).toHaveLength(1);
    await run("0069_web_handoffs.sql");
    expect(await exists()).toBe(1);
    expect((await db.execute(sql`SELECT * FROM web_handoffs`)).rows).toHaveLength(0);
    expect((await db.execute(sql`SELECT indexname FROM pg_indexes WHERE tablename = 'web_handoffs' AND indexname = 'web_handoffs_actor_issued_idx'`)).rows).toHaveLength(1);
  });
});
