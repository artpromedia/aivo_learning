import { requireConsole } from "@/lib/auth/console";
import { d05MayView } from "@/lib/platform-api/d05-console-links";
import { readSupportViewState } from "@/lib/platform-api/d05-dependencies-server";
import { SupportViewState } from "./SupportViewState";

export default async function SupportViewStatePage() {
  const session = await requireConsole("impersonation");
  const source = await readSupportViewState();
  return <SupportViewState active={source.active} history={source.history} canAudit={d05MayView(session, "audit")} />;
}
