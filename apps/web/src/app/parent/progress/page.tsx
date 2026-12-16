import { oneProductFamilyEnabled } from "@/lib/one-product/area-flags";
import { ProgressRoute } from "./ProgressRoute";

export default async function ParentProgressPage() {
  return <ProgressRoute rebuilt={await oneProductFamilyEnabled()} />;
}
