"use client";

import { useParams } from "next/navigation";
import { TeacherTeachReview } from "@/components/learning-experience/ClassroomExperience";

export default function TeacherTeachReviewPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  return <TeacherTeachReview sessionId={sessionId} />;
}
