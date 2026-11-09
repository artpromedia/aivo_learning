import { scopeActorToLearner } from "@/server/core/scope";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { exportIep, renderIepExport } from "@/server/services/iep/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST — returns the real same-origin download URL + filename (the button navigates to it). */
export async function POST(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    const actor = await scopeActorToLearner(db, auth.actor, learnerId);
    return ok(await exportIep(db, actor, learnerId));
  });
}

/** GET — streams the server-rendered IEP document as a downloadable, print-to-PDF-ready HTML file. */
export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    const actor = await scopeActorToLearner(db, auth.actor, learnerId);
    const doc = await renderIepExport(db, actor, learnerId);
    if (!doc) return fail("NOT_FOUND", "No IEP on file for this learner", 404);
    return new NextResponse(doc.html, {
      status: 200,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "content-disposition": `attachment; filename="${doc.filename}"`,
        "cache-control": "no-store",
      },
    });
  });
}
