import type { Metadata } from "next";
import { notFound } from "next/navigation";
import DesignSystemView from "./DesignSystemView";

// Internal component gallery: hidden in production unless explicitly enabled (G-094).
export const metadata: Metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export function designSystemVisible(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV !== "production" || env.AIVO_SHOW_DESIGN_SYSTEM === "1";
}

export default function DesignSystemPage() {
  if (!designSystemVisible()) notFound();
  return <DesignSystemView />;
}
