"use client";

import { Suspense } from "react";
import { SyllabusLinkFlow } from "@/components/teacher/classroom-sync/SyllabusLinkFlow";

/** D03 — /teacher/classroom-sync/link: class pick → source pick → save. */
export default function SyllabusLinkPage() {
  return (
    <Suspense fallback={null}>
      <SyllabusLinkFlow />
    </Suspense>
  );
}
