"use client";

import { Suspense, useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { completeWebHandoff } from "@/lib/api";
import { HANDOFF_ID } from "@/lib/handoff-destination";

function Completion() {
  const params = useSearchParams();
  const id = params.get("handoff");
  const sent = useRef(new Set<string>());
  useEffect(() => {
    if (!id || !HANDOFF_ID.test(id) || sent.current.has(id)) return;
    sent.current.add(id);
    void completeWebHandoff(id);
  }, [id]);
  return null;
}
export function HandoffCompletion() {
  return <Suspense fallback={null}><Completion /></Suspense>;
}
