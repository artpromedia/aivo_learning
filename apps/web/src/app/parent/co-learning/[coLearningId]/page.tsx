import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { ParentCoLearningSession } from "@/components/learning-experience/ParentCoLearning";

export default async function ParentCoLearningSessionPage({ params }: { params: Promise<{ coLearningId: string }> }) {
  const { coLearningId } = await params;
  const flags = resolveEnterpriseFlags(process.env as Record<string, string | undefined>);
  return <ParentCoLearningSession coLearningId={coLearningId} enabled={flags.coLearningCoach} />;
}
