"use client";

import * as React from "react";
import type { ReviewOwner } from "@/lib/onboarding/use-pending-official-review";

export const OfficialReviewOwner = React.createContext<ReviewOwner | null>(null);

export function ReviewOwnerBoundary({ owner, children }: { owner: ReviewOwner | null; children: React.ReactNode }) {
  return (
    <OfficialReviewOwner.Provider key={JSON.stringify([owner?.tenantId, owner?.userId, owner?.role])} value={owner}>
      {children}
    </OfficialReviewOwner.Provider>
  );
}

export const browserReviewStore = {
  async digest(input: string) {
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
    return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
  },
  async getItem(key: string) { return sessionStorage.getItem(key); },
  async setItem(key: string, value: string) { sessionStorage.setItem(key, value); },
  async removeItem(key: string) { sessionStorage.removeItem(key); },
};
