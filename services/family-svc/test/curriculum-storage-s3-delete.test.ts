/**
 * D13: deleteCurriculumDocument against S3, with a stubbed client. The
 * document delete route (routes/curriculum-workspace.ts) removes the stored
 * object after its rows commit and reports storedObjectRemoved; in deployed
 * pods the store is S3 (SYLLABUS_S3_BUCKET), so the DeleteObject path is the
 * one that runs there:
 *
 *   - a curriculum/ key is sent as one DeleteObject for that bucket and key,
 *     and resolves true;
 *   - a store refusal resolves false (the route logs it and answers
 *     storedObjectRemoved=false) instead of throwing after the commit;
 *   - a key outside curriculum/, or one with "..", sends nothing.
 *
 * No network: S3Client.prototype.send is replaced for the whole file.
 * curriculum-storage reads SYLLABUS_S3_BUCKET at import, so the env is set
 * before the dynamic import (node:test runs each file in its own process).
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { S3Client, DeleteObjectCommand } from "@aws-sdk/client-s3";

process.env.SYLLABUS_S3_BUCKET = "d13-test-bucket";
process.env.SYLLABUS_S3_ACCESS_KEY_ID = "test";
process.env.SYLLABUS_S3_SECRET_ACCESS_KEY = "test";

const sent: unknown[] = [];
let refuse: Error | null = null;
const realSend = S3Client.prototype.send;
(S3Client.prototype as any).send = async function (command: unknown) {
  sent.push(command);
  if (refuse) throw refuse;
  return {};
};
after(() => {
  (S3Client.prototype as any).send = realSend;
});

test("D13: an S3 curriculum key is removed with one DeleteObject", async () => {
  const { deleteCurriculumDocument } = await import("../src/lib/curriculum-storage.js");
  sent.length = 0;
  refuse = null;
  const key = "curriculum/tenant-1/teacher-1/abc-plan.txt";
  assert.equal(await deleteCurriculumDocument(key), true);
  assert.equal(sent.length, 1);
  const cmd = sent[0] as DeleteObjectCommand;
  assert.ok(cmd instanceof DeleteObjectCommand, "a DeleteObjectCommand was sent");
  assert.deepEqual(cmd.input, { Bucket: "d13-test-bucket", Key: key });
});

test("D13: an S3 refusal resolves false instead of throwing", async () => {
  const { deleteCurriculumDocument } = await import("../src/lib/curriculum-storage.js");
  sent.length = 0;
  refuse = Object.assign(new Error("AccessDenied"), { name: "AccessDenied" });
  try {
    assert.equal(await deleteCurriculumDocument("curriculum/tenant-1/teacher-1/abc-plan.txt"), false);
    assert.equal(sent.length, 1);
  } finally {
    refuse = null;
  }
});

test("D13: a key outside curriculum/ is never sent to S3", async () => {
  const { deleteCurriculumDocument } = await import("../src/lib/curriculum-storage.js");
  sent.length = 0;
  for (const key of ["syllabi/tenant-1/x.pdf", "curriculum/../secrets/x", "", "/curriculum/x"]) {
    assert.equal(await deleteCurriculumDocument(key), false, key);
  }
  assert.equal(sent.length, 0);
});
