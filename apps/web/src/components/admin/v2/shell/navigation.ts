export interface Section {
  id: string;
  href: string;
  label: string;
  items: readonly { href: string; label: string }[];
}

export interface Campus {
  id: string;
  name: string;
}

// The caller supplies only IDs the server's canonical resolver accepted. An
// invalid selection must never drop the person into the primary campus.
export function currentCampus(primary: string | null, allowed: readonly string[], requested: string | null) {
  const preference = requested?.trim();
  if (!preference) return primary;
  return allowed.includes(preference) || preference === primary ? preference : null;
}

// Keep the campus preference only on routes which actually consume it.
// A dashboard period must never replace the meaning of a legacy page filter.
export function scopedHref(href: string, campus: string | null, period?: string | null) {
  const [pathAndQuery, hash] = href.split("#");
  const [path, query] = pathAndQuery.split("?");
  if (path !== "/admin" && !path.startsWith("/admin/school/") && !path.startsWith("/admin/workspace/")) return href;
  const params = new URLSearchParams(query);
  if (campus) params.set("school", campus);
  if (period && ["7d", "30d", "90d", "term", "year"].includes(period)) params.set("period", period);
  return path + (params.size ? "?" + params.toString() : "") + (hash ? "#" + hash : "");
}

// Work from the same role-filtered list as the rail. Detail routes inherit
// the closest visible parent. Shared pages need no guessed destination.
export function activeSection(sections: readonly Section[], pathname: string) {
  const path = pathname.replace(/\/$/, "") || "/";
  if (path === "/admin/district/overview" || path === "/admin") return "home";
  let match: string | undefined;
  let longest = 0;
  for (const section of sections) {
    for (const { href } of [section, ...section.items]) {
      const target = href.split(/[?#]/)[0].replace(/\/launch\/[^/]+$/, "/launch");
      if (target === "/admin" || target.length <= longest) continue;
      if (path === target || path.startsWith(target + "/")) {
        longest = target.length;
        match = section.id;
      }
    }
  }
  return match;
}

export function commands(sections: readonly Section[]) {
  const unique = new Map<string, { href: string; label: string }>();
  for (const section of sections) {
    for (const { href, label } of [section, ...section.items]) {
      if (!href.startsWith("/admin/") && href !== "/admin") continue;
      if (!href.includes("[") && !unique.has(href)) unique.set(href, { href, label });
    }
  }
  return Array.from(unique.values());
}
