/** District administrators use the web console. The generic path also opens the mobile app. */
export function staffInviteUrl(role: string, rawToken: string): string {
  const base = (process.env.WEB_BASE_URL || "https://app.aivolearning.com").replace(/\/+$/, "");
  const path = role.toUpperCase() === "DISTRICT_ADMIN" ? "/district-access" : "/accept-invite";
  return base + path + "?token=" + encodeURIComponent(rawToken);
}
