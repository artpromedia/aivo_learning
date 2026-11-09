"use client";

import { useRouter } from "next/navigation";
import { buttonClass } from "@/components/page-kit";

export function StatusRetryButton({ label }: { label: string }) {
  const router = useRouter();
  return (
    <button type="button" onClick={() => router.refresh()} className={`${buttonClass("primary")} mt-4`}>
      {label}
    </button>
  );
}
