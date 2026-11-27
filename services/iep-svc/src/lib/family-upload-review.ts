import { createHash } from "node:crypto";

interface ReviewItem {
  id: string;
  kind: string;
  decision: string;
  text: string;
  editedText: string;
}

/** Bind school adoption to the exact accepted item ids, types and text shown to the guardian. */
export function familyUploadReview(items: ReviewItem[]) {
  const accepted = items
    .filter((i) => i.decision === "accepted" || i.decision === "amended")
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((i) => ({ id: i.id, kind: i.kind, text: (i.decision === "amended" ? i.editedText : i.text).trim() }));
  if (!accepted.length || accepted.some((i) => !i.text) || items.some((i) => i.decision === "pending"))
    return null;
  return {
    body: accepted.map((i) => i.text).join("\n\n"),
    hash: createHash("sha256").update(JSON.stringify(accepted)).digest("hex"),
  };
}
