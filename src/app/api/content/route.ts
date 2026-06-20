import { z } from "zod";
import { authorize, ok, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { getContentStudio, createLesson } from "@/server/services/content/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NewLessonBody = z.object({
  title: z.string().min(1).max(200).optional(),
  objective: z.string().max(1000).optional(),
  tutorId: z.string().max(40).optional(),
  subject: z.string().max(40).optional(),
  standardCode: z.string().max(40).optional(),
  surface: z.string().max(40).optional(),
  activeLevels: z.array(z.number().int().min(1).max(5)).max(5).optional(),
});

export async function GET() {
  return guard(async () => {
    const auth = await authorize("content:manage");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    return ok(await getContentStudio(db, auth.actor));
  });
}

/** Create a new draft lesson. */
export async function POST(req: Request) {
  return guard(async () => {
    const auth = await authorize("content:manage");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, NewLessonBody);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    return ok(await createLesson(db, auth.actor, { title: parsed.data.title ?? "Untitled lesson", ...parsed.data }));
  });
}
