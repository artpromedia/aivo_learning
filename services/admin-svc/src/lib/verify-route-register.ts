import { adminRouteReview } from "./legacy-route-register.js";

/** Function identity is supplied by the owner. A string resembling a guard never authorizes a route. */
export interface MountedStaffRoute {
  method: string | readonly string[];
  url: string;
  handler: unknown;
  preHandler?: unknown;
}

type Disposition = "pending" | "retired" | "flagInventory" | "configRegistry" | "configValidation" | "districtCompliance" | "runtimePolicy" | "probe" | "testOnly";
type Guards = Partial<Record<"retired" | "flagInventory" | "configRegistry" | "configValidation" | "runtimePolicy" | "districtCompliance", unknown>>;
export function verifyRouteRegister(routes: readonly MountedStaffRoute[], guards: Guards, options: {
  testMode: boolean; release: boolean; expected?: Readonly<Record<string, Disposition>>;
}): { errors: string[]; pending: string[]; checked: number } {
  const expected: Readonly<Record<string, Disposition>> = options.expected ?? adminRouteReview;
  const seen = new Set<string>();
  const errors: string[] = [], pending: string[] = [];
  const head: MountedStaffRoute[] = [];
  const gets = new Map<string, MountedStaffRoute>();
  for (const route of routes) {
    for (const method of typeof route.method === "string" ? [route.method] : route.method) {
      if (method === "HEAD" && !Object.hasOwn(expected, `HEAD ${route.url}`)) {
        head.push(route);
        continue;
      }
      const key = `${method} ${route.url}`;
      if (method === "GET") gets.set(route.url, route);
      if (seen.has(key)) errors.push(`Duplicate registration: ${key}`);
      seen.add(key);
      if (!Object.hasOwn(expected, key)) { errors.push(`Unclassified registration: ${key}`); continue; }
      const disposition = expected[key];
      if (disposition === "retired" || disposition === "flagInventory" || disposition === "configRegistry" || disposition === "configValidation" || disposition === "runtimePolicy" || disposition === "districtCompliance") {
        const chain = Array.isArray(route.preHandler) ? route.preHandler : [route.preHandler];
        if (!guards[disposition] || (disposition !== "retired" && disposition !== "districtCompliance" ? route.handler !== guards[disposition] :
          !chain.includes(guards[disposition]) && route.handler !== guards[disposition]))
          errors.push(`Missing owner check: ${key} (${disposition})`);
      } else if (disposition === "testOnly" && !options.testMode) {
        errors.push(`Test-only registration in release mode: ${key}`);
      } else if (disposition === "pending") pending.push(key);
    }
  }
  for (const route of head) {
    const get = gets.get(route.url);
    if (!get || route.handler !== get.handler || route.preHandler !== get.preHandler)
      errors.push(`Unclassified HEAD: ${route.url}`);
  }
  for (const [key, disposition] of Object.entries(expected)) {
    if (!seen.has(key) && !(disposition === "testOnly" && !options.testMode)) errors.push(`Missing registration: ${key}`);
  }
  if (options.release) for (const key of pending) errors.push(`Unverified owner policy: ${key}`);
  return { errors, pending, checked: seen.size };
}
