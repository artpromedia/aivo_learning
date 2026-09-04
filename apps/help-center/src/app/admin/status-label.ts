/** Shared translated labels for workflow enums the admin tables render. */

type StatusTranslator = (key: "draft" | "inReview" | "published" | "archived") => string;

/** Translated label for a workflow status; unknown values fall back to the raw code. */
export function statusLabel(tStatus: StatusTranslator, status: string): string {
  if (status === "draft") return tStatus("draft");
  if (status === "in_review") return tStatus("inReview");
  if (status === "published") return tStatus("published");
  if (status === "archived") return tStatus("archived");
  return status;
}

type ActionTranslator = (
  key:
    | "actionCreated"
    | "actionUpdated"
    | "actionSubmitted"
    | "actionApproved"
    | "actionPublished"
    | "actionArchived"
    | "actionRestored",
  values?: Record<string, number>,
) => string;

/** Translated label for a version-history action; unknown values fall back to the raw code. */
export function versionActionLabel(tDraft: ActionTranslator, action: string): string {
  if (action === "created") return tDraft("actionCreated");
  if (action === "updated") return tDraft("actionUpdated");
  if (action === "submitted_for_review") return tDraft("actionSubmitted");
  if (action === "approved") return tDraft("actionApproved");
  if (action === "published") return tDraft("actionPublished");
  if (action === "archived") return tDraft("actionArchived");
  const restored = /^restored_v(\d+)$/.exec(action);
  if (restored) return tDraft("actionRestored", { version: Number(restored[1]) });
  return action;
}
