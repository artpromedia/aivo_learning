"use client";

import { useParams } from "next/navigation";
import { ParentCoLearningSession } from "@/components/learning-experience/ParentCoLearning";

export default function ParentCoLearningSessionPage() {
  const { coLearningId } = useParams<{ coLearningId: string }>();
  return <ParentCoLearningSession coLearningId={coLearningId} />;
}
