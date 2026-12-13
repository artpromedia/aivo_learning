import { createHash } from "node:crypto";
import {
  buildArtifactKey,
  getScratchPadObject,
  isValidArtifactKey,
  keyBelongsTo,
  putScratchPadObject,
} from "../lib/scratch-pad-storage.js";

const POINTS_REF = "scratch-pad-object/1";

export interface ScratchPadPointsRef {
  $ref: typeof POINTS_REF;
  key: string;
  digest: `sha256:${string}`;
  byteSize: number;
  strokeCount: number;
  objectCount: number;
}

interface SessionScope {
  id: string;
  tenantId: string;
  learnerId: string;
}

interface PageSnapshotRow {
  id: string;
  sessionId: string;
  tenantId: string;
  learnerId: string;
  strokesJson: unknown;
  objectsJson: unknown;
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isPointsRef(value: unknown): value is ScratchPadPointsRef {
  return (
    record(value) &&
    value.$ref === POINTS_REF &&
    typeof value.key === "string" &&
    /^sha256:[0-9a-f]{64}$/.test(String(value.digest)) &&
    Number.isInteger(value.byteSize) &&
    Number(value.byteSize) >= 0 &&
    Number.isInteger(value.strokeCount) &&
    Number(value.strokeCount) >= 0 &&
    Number.isInteger(value.objectCount) &&
    Number(value.objectCount) >= 0
  );
}

function hasPointsRefMarker(value: unknown): boolean {
  return record(value) && "$ref" in value;
}

function unavailable(): never {
  throw new Error("scratch_pad_points_unavailable");
}

async function writeObject(
  key: string,
  value: unknown,
  strokeCount: number,
  objectCount: number,
): Promise<ScratchPadPointsRef> {
  const body = JSON.stringify(value);
  const bytes = Buffer.from(body, "utf8");
  const stored = await putScratchPadObject(key, bytes, "application/json");
  return {
    $ref: POINTS_REF,
    key,
    digest: `sha256:${createHash("sha256").update(bytes).digest("hex")}`,
    byteSize: stored.byteSize,
    strokeCount,
    objectCount,
  };
}

export function writePageSnapshot(
  session: SessionScope,
  page: Pick<PageSnapshotRow, "id">,
  snapshot: { strokes: unknown[]; objects: unknown[] },
  seq: number,
): Promise<ScratchPadPointsRef> {
  const key = buildArtifactKey(
    session.tenantId,
    session.learnerId,
    session.id,
    `page-${page.id}-s${seq}.json`,
  );
  return writeObject(key, snapshot, snapshot.strokes.length, snapshot.objects.length);
}

export function writeLedgerPayload(
  session: SessionScope,
  payload: { pageId: string; seq: number; strokes: unknown[]; objects: unknown[] },
): Promise<ScratchPadPointsRef> {
  const key = buildArtifactKey(
    session.tenantId,
    session.learnerId,
    session.id,
    `autosave-${payload.pageId}-s${payload.seq}.json`,
  );
  return writeObject(key, payload, payload.strokes.length, payload.objects.length);
}

async function readRef(
  session: SessionScope,
  ref: ScratchPadPointsRef,
): Promise<Record<string, unknown>> {
  const sessionPrefix = buildArtifactKey(
    session.tenantId,
    session.learnerId,
    session.id,
    "",
  );
  if (
    !isValidArtifactKey(ref.key) ||
    !keyBelongsTo(ref.key, session.tenantId, session.learnerId) ||
    !ref.key.startsWith(sessionPrefix)
  ) {
    throw new Error("scratch_object_scope_unverified");
  }
  const stored = await getScratchPadObject(ref.key);
  if (!stored || stored.contentType !== "application/json") return unavailable();
  const digest = `sha256:${createHash("sha256").update(stored.body).digest("hex")}`;
  if (digest !== ref.digest || stored.body.byteLength !== ref.byteSize) return unavailable();
  let value: unknown;
  try {
    value = JSON.parse(stored.body.toString("utf8"));
  } catch {
    return unavailable();
  }
  if (!record(value)) return unavailable();
  const strokes = value.strokes;
  const objects = value.objects;
  if (
    !Array.isArray(strokes) ||
    !Array.isArray(objects) ||
    strokes.length !== ref.strokeCount ||
    objects.length !== ref.objectCount
  ) {
    return unavailable();
  }
  return value;
}

export async function loadPageSnapshot(
  page: PageSnapshotRow,
): Promise<{ strokes: unknown[]; objects: unknown[] }> {
  const refs = [page.strokesJson, page.objectsJson].filter(isPointsRef);
  if (refs.length > 1 && (refs[0].key !== refs[1].key || refs[0].digest !== refs[1].digest)) {
    return unavailable();
  }
  if (refs.length) {
    const other = page.strokesJson === refs[0] ? page.objectsJson : page.strokesJson;
    if (Array.isArray(other) && other.length > 0) return unavailable();
    if (hasPointsRefMarker(other) && !isPointsRef(other)) return unavailable();
    const sessionPrefix = buildArtifactKey(
      page.tenantId,
      page.learnerId,
      page.sessionId,
      "",
    );
    const filename = refs[0].key.slice(sessionPrefix.length);
    const expectedPagePrefix = buildArtifactKey(
      page.tenantId,
      page.learnerId,
      page.sessionId,
      `page-${page.id}-s`,
    ).slice(sessionPrefix.length);
    if (
      !refs[0].key.startsWith(sessionPrefix) ||
      !filename.startsWith(expectedPagePrefix) ||
      !/^\d+\.json$/.test(filename.slice(expectedPagePrefix.length))
    ) {
      throw new Error("scratch_object_scope_unverified");
    }
    const value = await readRef(
      {
        id: page.sessionId,
        tenantId: page.tenantId,
        learnerId: page.learnerId,
      },
      refs[0],
    );
    return { strokes: value.strokes as unknown[], objects: value.objects as unknown[] };
  }
  if (hasPointsRefMarker(page.strokesJson) || hasPointsRefMarker(page.objectsJson)) {
    return unavailable();
  }
  if (!Array.isArray(page.strokesJson) || !Array.isArray(page.objectsJson)) {
    return unavailable();
  }
  return { strokes: page.strokesJson, objects: page.objectsJson };
}

export async function loadLedgerPayload(
  session: SessionScope,
  payloadJson: unknown,
): Promise<unknown> {
  if (isPointsRef(payloadJson)) return readRef(session, payloadJson);
  if (hasPointsRefMarker(payloadJson)) return unavailable();
  return payloadJson;
}
