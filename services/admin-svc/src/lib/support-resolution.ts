const terminal = new Set(["resolved", "closed"]);

/** Validate the resulting ticket, not just whether this PATCH changed status. */
export function supportResolution(
  current: { status: string; resolution: string | null },
  patch: { status?: string; resolution?: unknown },
): string | null {
  const status = patch.status ?? current.status;
  if (patch.resolution !== undefined && typeof patch.resolution !== "string") {
    throw new Error("resolution must be a string");
  }
  if (terminal.has(current.status) && !terminal.has(status)) return null;
  const note = patch.resolution !== undefined ? (patch.resolution as string).trim() : current.resolution?.trim() ?? "";
  if (terminal.has(status) && !note) throw new Error("a resolution note is required to resolve or close a case");
  return note || null;
}
