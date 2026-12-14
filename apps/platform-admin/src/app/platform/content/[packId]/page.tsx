import { mayManage, requireConsole } from "@/lib/auth/console";
import {
  readContentDetail,
  readContentWorkflow,
} from "@/lib/platform-api/content-lifecycle-server";
import { ContentWorkflowClient } from "./ContentWorkflowClient";

export default async function ContentPackPage({
  params,
}: {
  params: Promise<{ packId: string }>;
}) {
  const session = await requireConsole("content");
  const canManage = mayManage(session, "content");
  const { packId } = await params;
  const [pack, workflow] = await Promise.all([
    readContentDetail(packId),
    readContentWorkflow(packId),
  ]);
  return (
    <ContentWorkflowClient
      key={`${session.operatorId}:${packId}:${canManage}`}
      readOnly={!canManage}
      packId={packId}
      operatorId={session.operatorId}
      tenantId="platform"
      initialPack={pack}
      initialWorkflow={workflow}
    />
  );
}
