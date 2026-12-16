"use client";

import * as React from "react";
import { useSelectedLayoutSegment } from "next/navigation";
import type { Role } from "@/lib/contracts/types";

/**
 * Segments inside `/teacher/*` that a paraprofessional may open (D15 Choice 7 / E7).
 * Every other segment (root `/teacher`, `gradebook`, `assignments`, `quizzes`,
 * `messages`, `settings`, `iep`, etc.) renders the server-built `RoleDenied`
 * screen and never mounts the teacher page.
 */
export const PARAPROFESSIONAL_ALLOWED_TEACHER_SEGMENTS: ReadonlySet<string> = new Set([
  "students",
]);

export function TeacherRoleGate({
  role,
  denied,
  children,
}: {
  role: Role;
  denied: React.ReactNode;
  children: React.ReactNode;
}) {
  const segment = useSelectedLayoutSegment();
  if (role === "paraprofessional" && (!segment || !PARAPROFESSIONAL_ALLOWED_TEACHER_SEGMENTS.has(segment))) {
    return <>{denied}</>;
  }
  return <>{children}</>;
}
