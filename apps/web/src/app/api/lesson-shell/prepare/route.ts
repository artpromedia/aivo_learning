/** Local entry points share learning-svc authority; an outage must not mint an unbound lesson. */
import { POST as canonicalPrepare } from "@/app/api/bff/[svc]/[...path]/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return canonicalPrepare(req, { params: Promise.resolve({ svc: "learning", path: ["api", "learning", "lesson-shell", "prepare"] }) });
}
