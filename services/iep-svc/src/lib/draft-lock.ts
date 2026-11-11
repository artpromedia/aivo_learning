/**
 * Draft-write serialization.
 *
 * Every content route checked `version.state === "draft"` on a plain read
 * BEFORE opening its transaction. An activation committing between that
 * read and the write let the write land on a version that had just become
 * the ACTIVE legal record — a child row added to, and the content hash
 * restamped on, a version that was signed, consented to and activated as
 * different content.
 *
 * Every draft content write now ends, inside its own transaction, in
 * `refreshDraftContentHash`: it takes the version row `FOR UPDATE` — the
 * same lock, in the same position (version before plan), that the
 * activation commit, signature capture and consent binding take — and
 * re-validates the state under it. A version that is no longer a draft
 * throws `VersionNotDraftError`; the transaction (the child write included)
 * rolls back and the caller gets a 409. Whichever of {edit, activation}
 * takes the lock first wins cleanly: an edit first is seen by the
 * activation as content drift; an activation first refuses the edit.
 */
import { eq } from "drizzle-orm";
import { spedIepVersions } from "@aivo/db";
import { computeVersionContentHash } from "./version-content.js";

export class VersionNotDraftError extends Error {
  readonly statusCode = 409;
  readonly code = "version_not_draft";
  constructor(readonly versionState: string) {
    super(`Version is "${versionState}" — its content may only change while it is a draft.`);
    this.name = "VersionNotDraftError";
  }
}

/** Take the version row `FOR UPDATE` and require it to still be a draft. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function holdDraftVersion(tx: any, versionId: string): Promise<void> {
  const [held] = await tx.select({ state: spedIepVersions.state }).from(spedIepVersions).where(eq(spedIepVersions.id, versionId)).for("update");
  if (!held || held.state !== "draft") throw new VersionNotDraftError(held?.state ?? "missing");
}

/**
 * Close a draft content write: hold the version, require it to still be a
 * draft, and restamp its content hash from the typed rows as they now are.
 * MUST be called inside the transaction that made the write.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function refreshDraftContentHash(tx: any, versionId: string): Promise<string> {
  await holdDraftVersion(tx, versionId);
  const hash = await computeVersionContentHash(tx, versionId);
  await tx.update(spedIepVersions).set({ contentHash: hash }).where(eq(spedIepVersions.id, versionId));
  return hash;
}
