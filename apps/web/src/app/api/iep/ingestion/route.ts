import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { createIngestion } from "@/server/services/iep/ingestion";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z
  .object({
    learnerId: z.string().min(1),
    fileName: z.string().min(1).max(200),
    text: z.string().max(200_000).optional(),
    fileBase64: z.string().max(15_000_000).optional(), // ~11 MB upload
    mimeType: z.string().max(100).optional(),
  })
  .refine((b) => Boolean(b.text?.trim()) || Boolean(b.fileBase64), { message: "text or fileBase64 required" });

/** POST /api/iep/ingestion — upload an IEP document (pasted text OR a base64 file) → extract → review. */
export async function POST(req: Request) {
  return guard(async () => {
    const auth = await authorize("iep:write");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    try {
      const result = await createIngestion(db, auth.actor, parsed.data);
      if (!result) return fail("FORBIDDEN", "No access to this learner", 403);
      return ok(result);
    } catch (err) {
      if (err instanceof Error && err.message === "ocr_unavailable") {
        return fail("OCR_UNAVAILABLE", "Scanned PDF needs an OCR provider (set OCR_SVC_URL) — or paste the text", 422);
      }
      throw err;
    }
  });
}
