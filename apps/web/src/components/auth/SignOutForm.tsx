"use client";

import type { ReactNode } from "react";
import { signOutAction } from "@/lib/auth/actions";
import { purgeLessonShellClientStores } from "@/lib/lesson-shell/clientStoreScope";

export function SignOutForm({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <form action={signOutAction} className={className} onSubmit={() => { void purgeLessonShellClientStores(); }}>
      {children}
    </form>
  );
}
