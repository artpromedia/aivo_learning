import { requireConsole } from "@/lib/auth/console";
import { EvidenceClient } from "./EvidenceClient";
export default async function LearningEvidencePage() {
  await requireConsole("learning-evidence");
  return <EvidenceClient />;
}
