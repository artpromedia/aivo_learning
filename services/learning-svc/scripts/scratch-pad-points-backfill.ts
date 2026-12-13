import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { eq, inArray } from "drizzle-orm";
import {
  closeDb,
  createDb,
  scratchPadPages,
  scratchPadSessions,
  scratchPadStrokes,
} from "@aivo/db";
import { computePayloadDigest } from "../src/services/scratch-pad-store.js";
import {
  isPointsRef,
  writeLedgerPayload,
  writePageSnapshot,
} from "../src/services/scratch-pad-points.js";

type PointPage = {
  id: string;
  sessionId: string;
  strokesJson: unknown;
  objectsJson: unknown;
};

type LedgerRow = {
  id: string;
  seq: number;
  payloadJson: unknown;
  payloadDigest: string | null;
};

export interface ScratchPadPointsBackfillPlan {
  pages: number;
  ledgerRows: number;
  bytes: number;
}

export interface ScratchPadPointsBackfillOptions {
  apply?: boolean;
  pageIds?: string[];
}

function isRecord(value: unknown): value is Record<string, any> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function rejectMalformedRef(value: unknown): void {
  if (isRecord(value) && "$ref" in value && !isPointsRef(value)) {
    throw new Error("scratch_pad_points_unavailable");
  }
}

function inlinePageSnapshot(page: PointPage): { strokes: unknown[]; objects: unknown[] } | null {
  rejectMalformedRef(page.strokesJson);
  rejectMalformedRef(page.objectsJson);
  const hasReference =
    isPointsRef(page.strokesJson) || isPointsRef(page.objectsJson);
  if (hasReference) {
    const hasInlinePoints =
      (Array.isArray(page.strokesJson) && page.strokesJson.length > 0) ||
      (Array.isArray(page.objectsJson) && page.objectsJson.length > 0);
    if (hasInlinePoints) throw new Error("scratch_pad_points_unavailable");
    return null;
  }
  if (!Array.isArray(page.strokesJson) || !Array.isArray(page.objectsJson)) {
    throw new Error("scratch_pad_points_unavailable");
  }
  if (page.strokesJson.length === 0 && page.objectsJson.length === 0) return null;
  return { strokes: page.strokesJson, objects: page.objectsJson };
}

function inlineLedgerPayload(row: LedgerRow): Record<string, any> | null {
  rejectMalformedRef(row.payloadJson);
  if (
    isPointsRef(row.payloadJson) ||
    !isRecord(row.payloadJson) ||
    !Array.isArray(row.payloadJson.strokes) ||
    !Array.isArray(row.payloadJson.objects)
  ) {
    return null;
  }
  return row.payloadJson;
}

export function planScratchPadPointsBackfill(
  pages: PointPage[],
  ledgerRows: LedgerRow[],
): ScratchPadPointsBackfillPlan {
  const inlinePages = pages
    .map((page) => inlinePageSnapshot(page))
    .filter((snapshot): snapshot is { strokes: unknown[]; objects: unknown[] } => snapshot !== null);
  const inlineLedger = ledgerRows
    .map((row) => inlineLedgerPayload(row))
    .filter((payload): payload is Record<string, any> => payload !== null);
  const pageBytes = inlinePages.reduce(
    (total, snapshot) => total + Buffer.byteLength(JSON.stringify(snapshot), "utf8"),
    0,
  );
  const ledgerBytes = inlineLedger.reduce(
    (total, payload) => total + Buffer.byteLength(JSON.stringify(payload), "utf8"),
    0,
  );
  return { pages: inlinePages.length, ledgerRows: inlineLedger.length, bytes: pageBytes + ledgerBytes };
}

export async function runScratchPadPointsBackfill(
  db: any,
  options: ScratchPadPointsBackfillOptions = {},
): Promise<ScratchPadPointsBackfillPlan> {
  const pageQuery = db.select().from(scratchPadPages);
  const pages: PointPage[] = options.pageIds?.length
    ? await pageQuery.where(inArray(scratchPadPages.id, options.pageIds))
    : await pageQuery;
  const report: ScratchPadPointsBackfillPlan = { pages: 0, ledgerRows: 0, bytes: 0 };

  for (const page of pages) {
    if (!options.apply) {
      const ledgerRows: LedgerRow[] = await db
        .select({
          id: scratchPadStrokes.id,
          seq: scratchPadStrokes.seq,
          payloadJson: scratchPadStrokes.payloadJson,
          payloadDigest: scratchPadStrokes.payloadDigest,
        })
        .from(scratchPadStrokes)
        .where(eq(scratchPadStrokes.pageId, page.id));
      const plan = planScratchPadPointsBackfill([page], ledgerRows);
      report.pages += plan.pages;
      report.ledgerRows += plan.ledgerRows;
      report.bytes += plan.bytes;
      continue;
    }

    const applied = await db.transaction(async (tx: any) => {
      const [lockedPage] = await tx
        .select()
        .from(scratchPadPages)
        .where(eq(scratchPadPages.id, page.id))
        .for("update");
      if (!lockedPage) return { pages: 0, ledgerRows: 0, bytes: 0 };
      const [session] = await tx
        .select()
        .from(scratchPadSessions)
        .where(eq(scratchPadSessions.id, lockedPage.sessionId))
        .limit(1);
      if (!session) throw new Error("scratch_pad_session_not_found");
      const lockedLedger: LedgerRow[] = await tx
        .select({
          id: scratchPadStrokes.id,
          seq: scratchPadStrokes.seq,
          payloadJson: scratchPadStrokes.payloadJson,
          payloadDigest: scratchPadStrokes.payloadDigest,
        })
        .from(scratchPadStrokes)
        .where(eq(scratchPadStrokes.pageId, lockedPage.id))
        .for("update");
      const snapshot = inlinePageSnapshot(lockedPage);
      const ledgerPayloads = lockedLedger
        .map((row) => ({ row, payload: inlineLedgerPayload(row) }))
        .filter((entry): entry is { row: LedgerRow; payload: Record<string, any> } =>
          Boolean(entry.payload),
        );
      let bytes = 0;
      let migratedPages = 0;
      if (snapshot) {
        const seq = Math.max(0, ...lockedLedger.map((row) => row.seq));
        const reference = await writePageSnapshot(session, lockedPage, snapshot, seq);
        await tx
          .update(scratchPadPages)
          .set({ strokesJson: reference, objectsJson: [] })
          .where(eq(scratchPadPages.id, lockedPage.id));
        bytes += Buffer.byteLength(JSON.stringify(snapshot), "utf8");
        migratedPages = 1;
      }
      for (const { row, payload } of ledgerPayloads) {
        const normalizedPayload = {
          ...payload,
          pageId: lockedPage.id,
          seq: row.seq,
          strokes: payload.strokes as unknown[],
          objects: payload.objects as unknown[],
        };
        const reference = await writeLedgerPayload(session, normalizedPayload);
        await tx
          .update(scratchPadStrokes)
          .set({
            payloadJson: reference,
            payloadDigest:
              row.payloadDigest ??
              computePayloadDigest(payload as any),
          })
          .where(eq(scratchPadStrokes.id, row.id));
        bytes += Buffer.byteLength(JSON.stringify(payload), "utf8");
      }
      return { pages: migratedPages, ledgerRows: ledgerPayloads.length, bytes };
    });
    report.pages += applied.pages;
    report.ledgerRows += applied.ledgerRows;
    report.bytes += applied.bytes;
  }

  return report;
}

async function main(): Promise<void> {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
  const db = createDb(process.env.DATABASE_URL);
  try {
    const apply = process.argv.includes("--apply");
    const result = await runScratchPadPointsBackfill(db, { apply });
    process.stdout.write(
      JSON.stringify({ mode: apply ? "apply" : "dry-run", ...result }) + "\n",
    );
  } finally {
    await closeDb(db);
  }
}

if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === resolve(process.argv[1])
) {
  await main();
}
