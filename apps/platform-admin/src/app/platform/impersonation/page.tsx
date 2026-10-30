import Link from "next/link";
import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { readImpersonationSource } from "@/lib/platform-api/server";
import { ImpersonationClient } from "./ImpersonationClient";

/**
 * /platform/impersonation — read-only audit view of impersonation sessions.
 * Follows the tenants template: server page (auth + fetch) → StatStrip +
 * PageHeader → client island.
 */
export default async function ImpersonationPage() {
  const session = await requireConsole("impersonation");
  const canManage = mayManage(session, "impersonation");
  // The stat strip reads the CURRENT summary server-side; the list itself is
  // fetched by the grid through the cursor endpoint one page at a time.
  const src = await readImpersonationSource();
  const rows = src.data ?? [];
  const v = (n: number) => (src.data == null ? null : String(n));

  const active = rows.filter((r) => r.status === "active").length;
  const ended = rows.filter((r) => r.status === "ended").length;
  const today = new Date().toISOString().slice(0, 10);
  const todayCount = rows.filter((r) => r.startedAt.slice(0, 10) === today).length;

  return (
    <>
      <PageHeader
        title="Impersonation"
        subtitle="Step-up gated. Every session is audited."
        actions={
          canManage ? (
            // Starting a session requires choosing a subject (tenant or learner);
            // the audited, step-up-gated start flow lives in the Tenants / Learners
            // drawers. Route the admin there instead of shipping an inert button.
            <Link
              href="/platform/tenants"
              className="inline-flex items-center justify-center rounded-xl bg-aivo-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-aivo-primary-dark hover:shadow-purple focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary"
            >
              Start session
            </Link>
          ) : (
            <ReadOnlyPill />
          )
        }
      />
      <p className="my-4">
        <Link href="/platform/impersonation/support-view-state" className="font-semibold text-aivo-primary hover:underline">
          Read-only support-view consent and session evidence
        </Link>
      </p>
      <StatStrip
        provenance={src}
        items={[
          { label: "Sessions", value: v(rows.length), foot: "across the platform" },
          { label: "Active", value: v(active), tone: "warn" },
          { label: "Ended", value: v(ended), tone: "neutral" },
          { label: "Today", value: v(todayCount), tone: "info" },
        ]}
      />
      <ImpersonationClient canManage={canManage} operator={operatorOf(session)} />
    </>
  );
}
