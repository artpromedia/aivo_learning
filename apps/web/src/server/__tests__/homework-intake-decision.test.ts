import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { readFileSync } from "node:fs";
import * as schema from "../db/schema";
import {
  confirmLocalHomeworkIntake, createLocalHomeworkIntake, getLocalHomeworkIntake,
  rejectLocalHomeworkIntake, resolveConfirmedLocalHomeworkIntake,
} from "../services/lesson-shell/store";

const client = new PGlite();
const db = drizzle(client, { schema });
beforeAll(async () => {
  await client.exec(readFileSync("src/server/db/migrations/0036_lesson_shell.sql", "utf8"));
}, 30_000);
afterAll(() => client.close());

const scope = { tenantId: "school", learnerId: "child" };
async function pending() {
  const { intakeId } = await createLocalHomeworkIntake(db, {
    ...scope, tutorSlug: "spark", detectedSubject: "Science", confidence: "chip",
    taskText: "Which parts of the plant cell store water?",
  });
  return { ...scope, intakeId };
}
describe("local homework decisions", () => {
  it("does not accept a client override of the detected tutor or instructional policy", async () => {
    const args = await pending();
    const result = await confirmLocalHomeworkIntake(db, {
      ...args, objective: { title: "Cells", tutorSlug: "nova", subject: "math", standardCode: "unverified" },
    });
    expect(result?.tutorSlug).toBe("spark");
    expect(result?.objective).toMatchObject({ title: "Cells", objectiveText: "Which parts of the plant cell store water?" });
    expect(result?.objective).not.toHaveProperty("standardCode");
    expect(result?.objective).not.toHaveProperty("subject", "math");
  });
  it("cannot confirm a discarded task", async () => {
    const args = await pending();
    await rejectLocalHomeworkIntake(db, args);
    expect(await confirmLocalHomeworkIntake(db, { ...args, objective: null })).toBeNull();
    expect(await resolveConfirmedLocalHomeworkIntake(db, args)).toEqual({ kind: "unconfirmed" });
  });
  it("a late rejection or changed confirmation cannot replace the first decision", async () => {
    const args = await pending();
    await confirmLocalHomeworkIntake(db, { ...args, objective: null });
    const first = await getLocalHomeworkIntake(db, args);
    expect(await rejectLocalHomeworkIntake(db, args)).toBeNull();
    expect(await confirmLocalHomeworkIntake(db, { ...args, objective: { objectiveText: "other" } })).toBeNull();
    expect(await getLocalHomeworkIntake(db, args)).toEqual(first);
  });
  it("commits only one of two concurrent decisions", async () => {
    const args = await pending();
    const replies = await Promise.all([
      confirmLocalHomeworkIntake(db, { ...args, objective: null }),
      rejectLocalHomeworkIntake(db, args),
    ]);
    expect(replies.filter(Boolean)).toHaveLength(1);
    expect((await getLocalHomeworkIntake(db, args))?.payload).toMatchObject({ status: replies.find(Boolean)?.status });
  });
  it("keeps tenants isolated and binds a corrected question to the original subject", async () => {
    const args = await pending();
    expect(await rejectLocalHomeworkIntake(db, { ...args, tenantId: "other" })).toBeNull();
    await confirmLocalHomeworkIntake(db, { ...args, objective: { objectiveText: "Describe the nucleus." } });
    expect(await resolveConfirmedLocalHomeworkIntake(db, args)).toEqual({
      kind: "confirmed", tutorSlug: "spark", taskText: "Describe the nucleus.",
    });
  });
});
