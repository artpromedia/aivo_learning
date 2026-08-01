import type { Metadata } from "next";
import { PlatformPage, platformMetadata } from "@/components/marketing/PlatformPage";

export const generateMetadata = (): Promise<Metadata> => platformMetadata("focus", "/focus");

export default function FocusPage() {
  return <PlatformPage ns="focus" path="/focus" />;
}
