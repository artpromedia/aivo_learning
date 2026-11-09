/**
 * Admin metric reads that select the Postgres store or the file store based on
 * DATABASE_URL — so the dashboard and reports show the same numbers in either mode.
 */
import { hasDb } from "@/lib/db/client";
import { dbReadFeedback, dbReadSearchFailures, dbCountSupportRequests, dbListSupportRequests } from "@/lib/db/repos";
import { readRecords } from "@/lib/store";
import type { SupportRequestRecord } from "@/lib/support";

export async function readFeedback(): Promise<{ slug: string; helpful: boolean; reason?: string }[]> {
  return hasDb() ? dbReadFeedback() : readRecords<{ slug: string; helpful: boolean; reason?: string }>("help_feedback");
}

export async function readSearchFailures(): Promise<{ query: string }[]> {
  return hasDb() ? dbReadSearchFailures() : readRecords<{ query: string }>("help_search_failures");
}

export async function countSupportRequests(): Promise<number> {
  if (hasDb()) return dbCountSupportRequests();
  return (await readRecords("support_requests")).length;
}

/** Recent support requests for the admin triage view (newest first). */
export async function listSupportRequestsAdmin(limit = 100): Promise<SupportRequestRecord[]> {
  if (hasDb()) return dbListSupportRequests(limit);
  const all = await readRecords<SupportRequestRecord>("support_requests");
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
}
