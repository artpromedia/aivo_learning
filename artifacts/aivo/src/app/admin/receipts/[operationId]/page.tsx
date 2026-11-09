import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getSession } from "@/lib/auth/session";
import { OperationReceipt } from "@/components/admin/OperationReceipt";
import { getOperationReceipt } from "@/lib/admin-dashboard/sources/operation-receipt";
import { SectionRetry } from "@/components/admin/SectionRetry";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";

/**
 * Durable operation receipt — /admin/receipts/[operationId].
 *
 * The whole route is four lines of logic and one existing component, which is
 * the point: nothing about the receipt needed redesigning. It needed an
 * address, so that a receipt can be linked in a ticket, quoted to a district,
 * and reopened after the tab that created it is gone.
 *
 * Every mutation in the estate ends by navigating here, which is also what
 * makes the "no success toast unless persistence AND delivery AND audit are
 * all complete" rule enforceable: the receipt is the success state.
 */
export default async function OperationReceiptPage({
  params,
}: {
  params: Promise<{ operationId: string }>;
}) {
  const { operationId } = await params;
  const session = await getSession();
  const t = await getTranslations("admin.receipt");
  const ts = await getTranslations("admin.schoolConsole");
  const crumbs = [{ label: t("backToActivity"), href: "/admin" }, { label: ts("receipt.crumb") }];

  if (!session) redirect("/signin");

  const read = await getOperationReceipt(session, operationId);

  if (read.status === "notFound") notFound();

  if (read.status === "failed") {
    return (
      <div className="mx-auto max-w-3xl">
        <AdminPageHeader crumbs={crumbs} crumbsLabel={t("breadcrumb")} title={ts("receipt.crumb")} />
        <div role="status" data-state-id="data.unavailable" className="flex flex-col items-center gap-2 rounded-lg border border-default bg-card px-4 py-9 text-center">
        <p className="text-base font-bold text-ink">{t("unavailableTitle")}</p>
        <p className="mt-2 text-sm text-ink-2">{t("unavailableBody")}</p>
        <p className="mt-2 font-mono text-xs text-ink-2">{read.reasonCode}</p>
        {read.supportReference ? (
          <p className="mt-1 text-xs font-bold text-ink-2">
            {t("supportReference", { reference: read.supportReference })}
          </p>
        ) : null}
        {read.retryable ? <SectionRetry className="mt-4" /> : null}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      {/* The command center is the one activity surface every customer
          admin role may open; the district activity console is
          district-only and a back link that 403s for principals is a
          dead end. */}
      <AdminPageHeader crumbs={crumbs} crumbsLabel={t("breadcrumb")} title={ts("receipt.crumb")} />
      {/* The component is unchanged. Only its address is new. */}
      <OperationReceipt receipt={read.receipt} />
    </div>
  );
}
