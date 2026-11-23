import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ApprovedFamilySite from "@/components/marketing/approved-family/ApprovedFamilySite";
import { designSystemVisible } from "../../visibility";

export const metadata: Metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const pages = ["index", "how-it-works", "family-stories", "pricing", "educators"];
const routes = Object.fromEntries(pages.map(page => [
  page + ".html", "/design-system/approved-family/" + page
]));

export default async function ApprovedFamilyPreview({ params }: { params: Promise<{page: string}> }) {
  if (!designSystemVisible()) notFound();
  const {page} = await params;
  if (!pages.includes(page)) notFound();
  return <ApprovedFamilySite page={page} routes={routes} />;
}
