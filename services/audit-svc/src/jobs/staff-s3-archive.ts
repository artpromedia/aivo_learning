import { createHash } from "node:crypto";
import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import type {
  IndependentAuditArchive,
  StaffCheckpoint,
} from "./staff-checkpoint.js";

const identifier = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const prefix = "workforce/checkpoints/v1/";
const day = 86_400_000;

export class StaffS3Archive implements IndependentAuditArchive {
  constructor(
    private readonly client: S3Client,
    private readonly bucket: string,
    private readonly account: string,
    private readonly days: number,
  ) {
    if (
      !/^[0-9]{12}$/.test(account) ||
      !/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket) ||
      !Number.isSafeInteger(days) ||
      days < 1 ||
      days > 36500
    )
      throw Error("Invalid workforce custody agreement");
  }

  async seal(c: StaffCheckpoint) {
    if (!identifier.test(c.checkpointRef))
      throw Error("Invalid checkpoint reference");
    const body = JSON.stringify(c);
    const ref = prefix + c.checkpointRef + ".json";
    const response = await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        ExpectedBucketOwner: this.account,
        Key: ref,
        Body: body,
        ContentType: "application/json",
        ChecksumSHA256: createHash("sha256").update(body).digest("base64"),
        ObjectLockMode: "COMPLIANCE",
        ObjectLockRetainUntilDate: new Date(Date.now() + this.days * day),
      }),
    );
    if (!response.VersionId || response.VersionId === "null")
      throw Error("Unversioned workforce archive");
    return {
      immutableVersionRef: ref + "#" + encodeURIComponent(response.VersionId),
    };
  }

  async readVerified(immutableVersionRef: string): Promise<StaffCheckpoint> {
    const match =
      /^workforce\/checkpoints\/v1\/([0-9a-f-]{36})\.json#([^#]{1,2048})$/.exec(
        immutableVersionRef,
      );
    if (!match || !identifier.test(match[1]))
      throw Error("Invalid archive version");
    const version = decodeURIComponent(match[2]);
    if (!version || version === "null") throw Error("Missing archive version");
    const object = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        ExpectedBucketOwner: this.account,
        Key: prefix + match[1] + ".json",
        VersionId: version,
        ChecksumMode: "ENABLED",
      }),
    );
    const locked = object.ObjectLockRetainUntilDate?.getTime() ?? 0,
      created = object.LastModified?.getTime();
    if (
      object.VersionId !== version ||
      object.DeleteMarker ||
      object.ObjectLockMode !== "COMPLIANCE" ||
      !created ||
      locked <= Date.now() ||
      locked - created < this.days * day - 60_000 ||
      !object.Body ||
      !object.ContentLength ||
      object.ContentLength > 2048
    )
      throw Error("Checkpoint custody could not be verified");
    const body = await object.Body.transformToString("utf-8");
    if (
      Buffer.byteLength(body) !== object.ContentLength ||
      createHash("sha256").update(body).digest("base64") !==
        object.ChecksumSHA256
    )
      throw Error("Archive checksum mismatch");
    const c = JSON.parse(body);
    if (
      c.version !== 1 ||
      c.checkpointRef !== match[1] ||
      !/^[1-9][0-9]{0,18}$/.test(c.sequence) ||
      !/^[a-f0-9]{64}$/.test(c.eventHash)
    )
      throw Error("Archive checkpoint mismatch");
    return c;
  }
}

export function configuredStaffArchive() {
  if (process.env.WORKFORCE_AUDIT_ARCHIVE !== "s3") return null;
  return new StaffS3Archive(
    new S3Client({ region: process.env.AWS_REGION }),
    process.env.WORKFORCE_ARCHIVE_BUCKET ?? "",
    process.env.WORKFORCE_ARCHIVE_ACCOUNT ?? "",
    Number(process.env.WORKFORCE_ARCHIVE_RETENTION_DAYS),
  );
}
