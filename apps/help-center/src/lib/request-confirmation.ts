import type { AttachmentSummary, SupportRequestRecord } from "@/lib/support";

export type RequestConfirmation =
  | { kind: "verified"; requestId: string; attachments: AttachmentSummary[] }
  | { kind: "missing" | "unverified" | "not_found" | "unavailable" };

/**
 * The contact success page may only confirm a request that is PERSISTED and
 * owned by this browser: the signed owner cookie (expired → null claims) must
 * name the same request id, and the lookup must find the record. Every other
 * path is a non-success state that reveals nothing about the id in the URL.
 */
export async function resolveRequestConfirmation(
  id: string | undefined,
  claims: { rid?: unknown } | null,
  lookup: (requestId: string) => Promise<SupportRequestRecord | undefined>,
): Promise<RequestConfirmation> {
  if (!id) return { kind: "missing" };
  if (!claims || claims.rid !== id) return { kind: "unverified" };
  let record: SupportRequestRecord | undefined;
  try {
    record = await lookup(id);
  } catch {
    return { kind: "unavailable" };
  }
  if (!record || record.requestId !== id) return { kind: "not_found" };
  return { kind: "verified", requestId: record.requestId, attachments: record.attachments ?? [] };
}
