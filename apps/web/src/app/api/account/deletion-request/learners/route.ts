import { guard } from "@/server/core/http";
import { governanceDeletion } from "@/server/services/compliance/governanceDeletion";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  return guard(async () => governanceDeletion("GET", "learners"));
}
