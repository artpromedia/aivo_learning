/**
 * Admin metric reads that select the Postgres store or the file store based on
 * DATABASE_URL — so the dashboard and reports show the same numbers in either mode.
 */
import { hasDb } from "@/lib/db/client";
import { dbReadFeedback, dbReadSearchFailures, dbCountSupportRequests } from "@/lib/db/repos";
import { readRecords } from "@/lib/store";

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
