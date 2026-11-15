/**
 * P1 review ("Error objects"): an Error passed to a logger must not carry the
 * bound query parameters (addresses among them) of a drizzle-orm
 * DrizzleQueryError, nor the values a postgres.js error quotes in `detail`.
 * Each case below fails on the sanitize() that copied an Error key by key.
 */
import { describe, expect, it } from "vitest";
import { Writable } from "node:stream";
import { DrizzleQueryError } from "drizzle-orm";
import { pgTable, text, uuid } from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { createLogger, sanitize, scrubLogText, stripSqlLiterals, summarizeError } from "../index.js";

const ADDRESS = "parent.person@example.org";
const NAME = "Avery Quinlan";

function uniqueViolation() {
  // The shape postgres.js gives a 23505 (connection.js: new PostgresError(fields)).
  return new postgres.PostgresError({
    message: 'duplicate key value violates unique constraint "users_email_key"',
    severity_local: "ERROR",
    severity: "ERROR",
    code: "23505",
    detail: `Key (email)=(${ADDRESS}) already exists.`,
    schema_name: "public",
    table_name: "users",
    constraint_name: "users_email_key",
    file: "nbtinsert.c",
    line: "666",
    routine: "_bt_check_unique",
  } as any);
}

function queryError() {
  return new DrizzleQueryError(
    `insert into "users" ("email", "name", "role") values ($1, $2, 'PARENT') returning "id"`,
    [ADDRESS, NAME],
    uniqueViolation(),
  );
}

function leaks(v: unknown): string[] {
  const json = JSON.stringify(v);
  return [ADDRESS, NAME, "PARENT", "already exists", "params"].filter((s) => json.includes(s));
}

describe("summarizeError / sanitize on a DrizzleQueryError", () => {
  it("the raw error does carry the parameters (the leak this guards against)", () => {
    const e = queryError();
    expect(e.message).toContain(ADDRESS);
    expect(Object.keys(e)).toContain("params");
  });

  it("keeps the SQLSTATE and constraint, drops parameter values, detail and statement literals", () => {
    const out = sanitize({ err: queryError(), userId: "u-1" }) as any;
    expect(leaks(out)).toEqual([]);
    expect(out.userId).toBe("u-1");
    expect(out.err.name).toBe("DrizzleQueryError");
    expect(out.err.code).toBe("23505");
    expect(out.err.constraint).toBe("users_email_key");
    expect(out.err.query).toBe(`insert into "users" ("email", "name", "role") values ($1, $2, ?) returning "id"`);
    expect(out.err.cause).toMatchObject({
      name: "PostgresError",
      code: "23505",
      constraint: "users_email_key",
      table: "users",
      routine: "_bt_check_unique",
    });
    expect(out.err.cause.message).toBeUndefined();
    expect(out.err.stack).toMatch(/^\s+at /);
  });

  it("reduces a DrizzleQueryError thrown by a real drizzle query (connection refused)", async () => {
    const users = pgTable("users", { id: uuid("id").primaryKey().defaultRandom(), email: text("email"), name: text("name") });
    const client = postgres("postgres://nobody:nothing@127.0.0.1:1/none", { max: 1, connect_timeout: 2, onnotice: () => {} });
    const db = drizzle(client);
    let thrown: unknown;
    try {
      await db.insert(users).values({ email: ADDRESS, name: NAME });
    } catch (e) {
      thrown = e;
    } finally {
      await client.end({ timeout: 1 }).catch(() => {});
    }
    expect(thrown).toBeInstanceOf(DrizzleQueryError);
    expect((thrown as Error).message).toContain(ADDRESS);
    const out = sanitize({ err: thrown }) as any;
    expect(leaks(out)).toEqual([]);
    expect(out.err.name).toBe("DrizzleQueryError");
    expect(out.err.query).toContain('insert into "users"');
    expect(out.err.code).toBe("ECONNREFUSED");
  });

  it("scrubs a bare error message string passed as { err: e.message }", () => {
    const out = sanitize({ err: queryError().message }) as any;
    expect(leaks(out)).toEqual([]);
    expect(out.err).toBe(`Failed query: insert into "users" ("email", "name", "role") values ($1, $2, ?) returning "id"`);
  });

  it("keeps a plain error's message and code, with any address replaced", () => {
    const e = Object.assign(new Error(`invite to ${ADDRESS} failed`), { code: "SMTP_REJECT" });
    const out = summarizeError(e);
    expect(out).toMatchObject({ name: "Error", code: "SMTP_REJECT", message: "invite to [REDACTED_EMAIL] failed" });
  });

  it("strips string, dollar-quoted and numeric literals but keeps placeholders and identifiers", () => {
    expect(stripSqlLiterals(`select * from t2 where a = 'x''y' and b = 42 and c = $3 and d = $$z$$ and e = E'q'`)).toBe(
      `select * from t2 where a = ? and b = ? and c = $3 and d = ? and e = ?`,
    );
    expect(scrubLogText("no query here")).toBe("no query here");
  });
});

describe("createLogger() emitted lines", () => {
  function capture() {
    const lines: any[] = [];
    const stream = new Writable({
      write(chunk, _enc, cb) {
        for (const l of String(chunk).split("\n").filter(Boolean)) lines.push(JSON.parse(l));
        cb();
      },
    });
    return { lines, stream };
  }

  it("{ err } in the data carries no parameter value", () => {
    const { lines, stream } = capture();
    createLogger("t", undefined, stream).error("write failed", { err: queryError() });
    expect(lines).toHaveLength(1);
    expect(leaks(lines[0])).toEqual([]);
    expect(lines[0].err.code).toBe("23505");
  });

  it("the pino-style logger.error(err, msg) form carries no parameter value", () => {
    const { lines, stream } = capture();
    createLogger("t", undefined, stream).error(queryError(), "write failed");
    expect(lines).toHaveLength(1);
    expect(leaks(lines[0])).toEqual([]);
    expect(lines[0].msg).toBe("write failed");
    expect(lines[0].err.constraint).toBe("users_email_key");
  });
});
