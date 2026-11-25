import { adminRouteReview } from "./legacy-route-register.js";

/** Function identity is supplied by the owner. A string resembling a guard never authorizes a route. */
export interface MountedStaffRoute {
  method: string | readonly string[];
  url: string;
  handler: unknown;
  preHandler?: unknown;
}

type PreHandlerDisposition =
  | "retired"
  | "districtCompliance"
  | "internalService"
  | "schoolAdmin"
  | "districtAdmin"
  | "platformCapability"
  | "platformPermission"
  | "dualAdmin";
type HandlerDisposition = "flagInventory" | "configRegistry" | "configValidation" | "configChange" | "runtimePolicy";
type GuardedDisposition = PreHandlerDisposition | HandlerDisposition;
type Disposition = "pending" | GuardedDisposition | "probe" | "testOnly";
type Guards = Partial<Record<GuardedDisposition, unknown>>;

const PREHANDLER_DISPOSITIONS = new Set<string>([
  "retired",
  "districtCompliance",
  "internalService",
  "schoolAdmin",
  "districtAdmin",
  "platformCapability",
  "platformPermission",
  "dualAdmin",
]);
const HANDLER_DISPOSITIONS = new Set<string>([
  "flagInventory",
  "configRegistry",
  "configValidation",
  "configChange",
  "runtimePolicy",
]);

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
      if (HANDLER_DISPOSITIONS.has(disposition) || PREHANDLER_DISPOSITIONS.has(disposition)) {
        const guarded = disposition as GuardedDisposition;
        const chain = Array.isArray(route.preHandler) ? route.preHandler : [route.preHandler];
        const ok = HANDLER_DISPOSITIONS.has(disposition)
          ? route.handler === guards[guarded]
          : chain.includes(guards[guarded]) || route.handler === guards[guarded];
        if (!guards[guarded] || !ok)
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
