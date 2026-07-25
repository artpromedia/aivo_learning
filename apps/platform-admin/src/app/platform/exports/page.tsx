import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import { ExportsClient } from "./ExportsClient";

/**
 * /platform/exports — the export job queue (packet A6; board 1d; console ★ in
 * doc 05). Every sensitive extract anywhere in the control plane is an
 * asynchronous, policy-checked, audited job that lands here: status, scope,
 * requester, expiry, short-lived audited download, audit ref. There is no
 * synchronous "download everything" anywhere else, on purpose.
 *
 * Roles (doc 03): super + security manage; finance and support read their own
 * datasets' jobs. Which DATASETS an operator may request is the export policy
 * matrix's decision (@aivo/admin-contracts/export-policy), not this page's.
 */
export default async function ExportsPage() {
  const session = await requireConsole("exports");
  const canManage = mayManage(session, "exports");

  return (
    <>
      <PageHeader
        title="Exports"
        subtitle="Asynchronous, policy-checked export jobs. Downloads are short-lived signed links; every download is recorded on the job."
        actions={canManage ? null : <ReadOnlyPill />}
      />
      <ExportsClient
        role={session.role}
        canManage={canManage}
        operator={operatorOf(session)}
      />
    </>
  );
}
