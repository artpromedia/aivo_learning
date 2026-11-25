import { ButtonLink, PageHeader } from "@/components/primitives";
import { requireConsole } from "@/lib/auth/console";
import { ContractRegister } from "./ContractRegister";

export default async function SignedContractsPage() {
  await requireConsole("leads");
  return <>
    <PageHeader eyebrow="OPS1" title="Signed contracts" subtitle="Review the sale and start the district handoff."
      actions={<ButtonLink href="/platform/leads" variant="secondary">Sales inbox</ButtonLink>} />
    <ContractRegister />
  </>;
}
