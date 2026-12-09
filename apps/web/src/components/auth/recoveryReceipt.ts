/** Identity returns ok, older app gateways return a success status. */
export function recoveryConfirmed(body: unknown): boolean {
  if (!body || typeof body !== "object") return false;
  const { ok, status, error } = body as { ok?: unknown; status?: unknown; error?: unknown };
  return !error && ((ok === true && status === undefined) ||
    (status === "success" && (ok === undefined || ok === true)));
}
