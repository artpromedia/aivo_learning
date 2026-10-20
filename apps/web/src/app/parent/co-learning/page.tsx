import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { ParentCoLearningJoin } from "@/components/learning-experience/ParentCoLearning";

export default function ParentCoLearningPage() {
  const flags = resolveEnterpriseFlags(process.env as Record<string, string | undefined>);
  return <ParentCoLearningJoin enabled={flags.coLearningCoach} />;
}
