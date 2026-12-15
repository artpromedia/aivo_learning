import { notFound } from "next/navigation";
import { designSystemVisible } from "../visibility";
import DashboardGallery from "./DashboardGallery";

export const metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function DashboardComponentsPage() {
  if (!designSystemVisible()) notFound();
  return <DashboardGallery />;
}
