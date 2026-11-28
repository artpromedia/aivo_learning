// Service storage adapters supply their configured S3 SDK. An ordinary DELETE
// can leave every byte recoverable behind a delete marker on versioned stores.
type S3Command = new (input: any) => any;
interface Commands {
  GetBucketVersioningCommand: S3Command;
  ListObjectVersionsCommand: S3Command;
  DeleteObjectCommand: S3Command;
  HeadObjectCommand: S3Command;
}
export async function eraseS3Object(
  client: { send(command: any): Promise<any> },
  api: Commands,
  bucket: string,
  key: string,
): Promise<"absent" | "deleted"> {
  const send = (command: S3Command, input: Record<string, unknown>) =>
    client.send(new command({ Bucket: bucket, ...input }));
  const visible = async () => {
    try {
      await send(api.HeadObjectCommand, { Key: key });
      return true;
    } catch (err) {
      const error = err as { name?: string };
      if (error.name === "NotFound" || error.name === "NoSuchKey")
        return false;
      throw err;
    }
  };
  async function versions() {
    const data: string[] = [],
      markers: string[] = [];
    let cursor: Record<string, unknown> = {};
    for (;;) {
      const page = await send(api.ListObjectVersionsCommand, { Prefix: key, ...cursor });
      for (const [items, ids] of [
        [page.Versions, data],
        [page.DeleteMarkers, markers],
      ] as const) {
        for (const item of items ?? []) {
          if (item.Key !== key) continue;
          if (!item.VersionId) throw new Error("object_version_unidentified");
          ids.push(item.VersionId);
        }
      }
      if (!page.IsTruncated) return [...data, ...markers];
      if (
        !page.NextKeyMarker ||
        (page.NextKeyMarker === cursor.KeyMarker && page.NextVersionIdMarker === cursor.VersionIdMarker)
      )
        throw new Error("object_version_cursor_invalid");
      cursor = { KeyMarker: page.NextKeyMarker, VersionIdMarker: page.NextVersionIdMarker };
    }
  }
  const { Status } = await send(api.GetBucketVersioningCommand, {});
  let deleted = false;
  if (Status === "Enabled" || Status === "Suspended") {
    for (const VersionId of await versions()) {
      await send(api.DeleteObjectCommand, { Key: key, VersionId });
      deleted = true;
    }
    if ((await versions()).length) throw new Error("object_versions_remain");
  } else if (Status != null) {
    throw new Error("object_versioning_unknown");
  } else if (await visible()) {
    await send(api.DeleteObjectCommand, { Key: key });
    deleted = true;
  }
  if (await visible()) throw new Error("object_still_present");
  return deleted ? "deleted" : "absent";
}
