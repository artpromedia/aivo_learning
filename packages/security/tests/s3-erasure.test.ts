import assert from "node:assert/strict";
import test from "node:test";
import { eraseS3Object } from "../src/s3-erasure.js";

class Command {
  constructor(public input: Record<string, unknown>) {}
}
const api = {
  GetBucketVersioningCommand: class Versioning extends Command {},
  ListObjectVersionsCommand: class Versions extends Command {},
  DeleteObjectCommand: class Delete extends Command {},
  HeadObjectCommand: class Head extends Command {},
};
test("erase removes all versions behind a delete marker without touching another key with that prefix", async () => {
  const versions = new Set(["v1", "v2", "marker"]);
  const client = {
    async send(cmd: Command) {
      if (cmd instanceof api.GetBucketVersioningCommand) return { Status: "Suspended" };
      if (cmd instanceof api.ListObjectVersionsCommand)
        return {
          Versions: [
            ...[...versions].filter((v) => v !== "marker").map((VersionId) => ({ Key: "ink", VersionId })),
            { Key: "ink2", VersionId: "sibling" },
          ],
          DeleteMarkers: versions.has("marker") ? [{ Key: "ink", VersionId: "marker" }] : [],
        };
      if (cmd instanceof api.DeleteObjectCommand) {
        assert.equal(cmd.input.Key, "ink");
        assert.ok(versions.delete(String(cmd.input.VersionId)));
        return {};
      }
      throw Object.assign(new Error(), { name: "NotFound" });
    },
  };
  assert.equal(await eraseS3Object(client, api, "private", "ink"), "deleted");
  assert.equal(await eraseS3Object(client, api, "private", "ink"), "absent");
});
test("refused deletes or a newly surviving version cannot confirm physical erasure", async () => {
  const client = {
    async send(cmd: Command) {
      if (cmd instanceof api.GetBucketVersioningCommand) return { Status: "Enabled" };
      if (cmd instanceof api.ListObjectVersionsCommand)
        return { Versions: [{ Key: "photo", VersionId: "1" }] };
      return {};
    },
  };
  await assert.rejects(eraseS3Object(client, api, "private", "photo"), /versions_remain/);
  await assert.rejects(
    eraseS3Object(
      {
        async send() {
          throw Error("denied");
        },
      },
      api,
      "private",
      "photo",
    ),
    /denied/,
  );
});
