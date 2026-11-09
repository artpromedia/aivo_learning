/**
 * Dashboard navigation context (UX pack 2026-10-19, A-1). Pure.
 *
 * Two facts must survive a click from the customer-admin dashboard:
 *
 *   1. WHICH CAMPUS. A multi-campus administrator who selected campus B
 *      (`?school=B`) must land on campus B's record, not their primary
 *      campus. Every `/admin/school/**` link therefore carries `?school=`
 *      when — and only when — the campus was explicitly selected. The
 *      destination re-validates it against the session's durable
 *      assignments (resolveSchoolPageScope); this only says what to ask for.
 *   2. HOW TO GET BACK. Record links and attention items carry `?from=` —
 *      the dashboard URL at the same period and campus — validated by the
 *      destination with `safeReturnPath(…, CUSTOMER_RETURN_PREFIXES)`.
 *
 * Builders emit canonical record PATHS (recordPath); this module decorates
 * the finished view model once, so no builder re-implements scope plumbing.
 */
import { RETURN_PARAM, isSafeRecordId, withParams, type AcademicPeriod } from "@aivo/admin-contracts";
import type { CustomerAdminDashboardViewModel, CustomerAdminScope, QueueView } from "./types";

/** The role-switched customer-admin dashboard. */
export const CUSTOMER_DASHBOARD_PATH = "/admin";

/** Prefixes a customer-console `?from=` may return to (same app, same session). */
export const CUSTOMER_RETURN_PREFIXES: readonly string[] = ["/admin"];

const SCHOOL_CONSOLE_PREFIX = "/admin/school";

/** `?school=` value to carry, or null when the campus was not explicitly selected. */
export function campusParam(scope: CustomerAdminScope): string | null {
  return scope.schoolIdSource === "selected" && scope.schoolId ? scope.schoolId : null;
}

/** The dashboard URL to return to — same period, same selected campus. */
export function dashboardReturnPath(scope: CustomerAdminScope, period: AcademicPeriod): string {
  return withParams(CUSTOMER_DASHBOARD_PATH, { period, school: campusParam(scope) });
}

/**
 * Canonical record path `${base}/${id}${suffix}`, or undefined when the id fails the
 * shape check — the row then renders WITHOUT a link rather than a guessed URL.
 */
export function recordPath(base: string, id: unknown, suffix = ""): string | undefined {
  return isSafeRecordId(id) ? `${base}/${encodeURIComponent(id)}${suffix}` : undefined;
}

function isSchoolConsoleHref(href: string): boolean {
  return href === SCHOOL_CONSOLE_PREFIX || href.startsWith(`${SCHOOL_CONSOLE_PREFIX}/`) || href.startsWith(`${SCHOOL_CONSOLE_PREFIX}?`);
}

/** Add the selected campus to a school-console href; anything else is unchanged. */
export function scopedHref(href: string, scope: CustomerAdminScope): string {
  const campus = campusParam(scope);
  return campus && isSchoolConsoleHref(href) ? withParams(href, { school: campus }) : href;
}

type Body = Pick<
  CustomerAdminDashboardViewModel,
  "attention" | "kpis" | "panels" | "queue" | "activity" | "signals" | "quickActions" | "inheritedPolicies"
>;

/**
 * Decorate every dashboard link with campus scope, and record links +
 * attention items with return context. Pure; returns a new body.
 */
export function withDashboardNavigation<T extends Body>(body: T, scope: CustomerAdminScope, period: AcademicPeriod): T {
  const from = dashboardReturnPath(scope, period);
  const scoped = (href: string) => scopedHref(href, scope);
  const withReturn = (href: string) => withParams(scoped(href), { [RETURN_PARAM]: from });

  const queue: QueueView | null = body.queue
    ? {
        ...body.queue,
        console: { ...body.queue.console, href: scoped(body.queue.console.href) },
        rows: body.queue.rows.map((row) => (row.href ? { ...row, href: withReturn(row.href) } : row)),
      }
    : null;

  return {
    ...body,
    attention: body.attention.map((a) => ({ ...a, href: withReturn(a.href) })),
    kpis: body.kpis.map((k) => ({
      ...k,
      ...(k.href ? { href: scoped(k.href) } : {}),
      ...(k.setup ? { setup: { ...k.setup, href: scoped(k.setup.href) } } : {}),
    })),
    panels: body.panels.map((p) => (p.drill ? { ...p, drill: { ...p.drill, href: scoped(p.drill.href) } } : p)),
    queue,
    activity: body.activity?.href ? { ...body.activity, href: scoped(body.activity.href) } : body.activity,
    signals: body.signals.map((s) => (s.href ? { ...s, href: scoped(s.href) } : s)),
    quickActions: body.quickActions.map((q) => ({ ...q, href: scoped(q.href) })),
    inheritedPolicies: body.inheritedPolicies.map((p) => ({ ...p, href: scoped(p.href) })),
  };
}
