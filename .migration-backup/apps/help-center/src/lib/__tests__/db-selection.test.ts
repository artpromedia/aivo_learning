import { describe, it, expect, afterEach } from "vitest";
import { hasDb } from "@/lib/db/client";
import { hasDatabase } from "@/lib/store";

/**
 * The store layer selects Postgres vs. the file store purely on DATABASE_URL.
 * (Actual Postgres I/O is covered by integration tests against a real DB; here we
 * verify the selection gate so the app stays file-backed by default.)
 */
describe("store selection", () => {
  const original = process.env.DATABASE_URL;
  afterEach(() => {
    if (original === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = original;
  });

  it("defaults to the file store when DATABASE_URL is unset", () => {
    delete process.env.DATABASE_URL;
    expect(hasDb()).toBe(false);
    expect(hasDatabase()).toBe(false);
  });

  it("selects Postgres when DATABASE_URL is set", () => {
    process.env.DATABASE_URL = "postgres://user:pass@localhost:5432/aivo";
    expect(hasDb()).toBe(true);
    expect(hasDatabase()).toBe(true);
  });
});
