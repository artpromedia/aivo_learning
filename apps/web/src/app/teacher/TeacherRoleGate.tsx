"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import type { Role } from "@/lib/contracts/types";
import { isValidLocale } from "@/i18n/config";

/**
 * The only `/teacher/*` path a paraprofessional may open (D15 Choice 7 / E7):
 * the read-only learner list. Every other path, including the learner pages
 * nested under it (`/teacher/students/[learnerId]/adaptive`, `/work`,
 * `/corrections/...`), renders the server-built `RoleDenied` screen and never
 * mounts the teacher page.
 *
 * The gate reads the FULL pathname, not the layout segment: the segment is
 * `students` for the list and for every nested learner page, and a soft
 * navigation from the list reuses the teacher layout, so its server check does
 * not run again. The nested pages also refuse the role on the server
 * (`students/[learnerId]/layout.tsx`), so admission never rests on this
 * component alone.
 */
export const PARAPROFESSIONAL_ALLOWED_TEACHER_PATHS: ReadonlySet<string> = new Set([
  "/teacher/students",
]);

/** `/es/teacher/students/` → `/teacher/students`. */
export function normalizeTeacherPathname(pathname: string | null | undefined): string {
  if (!pathname) return "";
  let path = pathname.split(/[?#]/, 1)[0] ?? "";
  const first = path.split("/")[1] ?? "";
  if (first && isValidLocale(first)) path = path.slice(first.length + 1) || "/";
  if (path.length > 1) path = path.replace(/\/+$/, "");
  return path;
}

export function isParaprofessionalTeacherPathAllowed(pathname: string | null | undefined): boolean {
  return PARAPROFESSIONAL_ALLOWED_TEACHER_PATHS.has(normalizeTeacherPathname(pathname));
}

export function TeacherRoleGate({
  role,
  denied,
  children,
}: {
  role: Role;
  denied: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  if (role === "paraprofessional" && !isParaprofessionalTeacherPathAllowed(pathname)) {
    return <>{denied}</>;
  }
  return <>{children}</>;
}
