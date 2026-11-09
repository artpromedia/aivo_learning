import type { Metadata } from "next";
import { notFound } from "next/navigation";
import DesignSystemView from "./DesignSystemView";
import { designSystemVisible } from "./visibility";

// Internal component gallery: hidden in production unless explicitly enabled (G-094).
export const metadata: Metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function DesignSystemPage() {
  if (!designSystemVisible()) notFound();
  return <DesignSystemView />;
}
