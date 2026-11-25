/** Applied after signature and issuer verification, before any access or exchange claim can be consumed. */
export function assertWorkforceTokenFamily(payload: Record<string,unknown>, acceptsWorkforce: boolean): void {
  const hasAudience = payload.aud === "aivo:workforce" || (Array.isArray(payload.aud) && payload.aud.includes("aivo:workforce"));
  if (!hasAudience && payload.workforceRealm === undefined) return;
  if (!acceptsWorkforce || payload.aud !== "aivo:workforce" || payload.workforceRealm !== "workforce.v1" ||
      payload.token_use !== "access" || payload.imp !== undefined || payload.act !== undefined ||
      payload.impersonatedBy !== undefined) throw new Error("A workforce access token requires its workforce owner");
}
