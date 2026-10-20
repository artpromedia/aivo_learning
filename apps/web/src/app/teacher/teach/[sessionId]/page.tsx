"use client";

import { useParams } from "next/navigation";
import { TeacherTeachLive } from "@/components/learning-experience/ClassroomExperience";

export default function TeacherTeachSessionPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  return <TeacherTeachLive sessionId={sessionId} />;
}
