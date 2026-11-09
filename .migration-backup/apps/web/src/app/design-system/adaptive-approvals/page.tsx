import { notFound } from "next/navigation";
import { designSystemVisible } from "../visibility";
import AdaptiveApprovalsGallery from "./AdaptiveApprovalsGallery";
import { captureCases } from "./specimens";

export const metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdaptiveApprovalsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!designSystemVisible()) notFound();
  const params = await searchParams;
  const selected = captureCases.find(c => c.id === params.case);
  return <AdaptiveApprovalsGallery {...selected} locale={params.mode === "ar" ? "ar" : "en"} low={params.mode === "low"} />;
}
