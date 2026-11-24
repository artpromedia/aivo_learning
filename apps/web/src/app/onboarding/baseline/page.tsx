import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** Preserve bookmarked onboarding URLs without rendering an ungated client-scored quiz. */
export default async function BaselinePage({
  searchParams,
}: {
  searchParams: Promise<{ learnerId?: string | string[] }>;
}) {
  const { learnerId } = await searchParams;
  if (typeof learnerId === "string" && learnerId.trim()) {
    redirect(`/discovery-preparation/${encodeURIComponent(learnerId)}`);
  }
  redirect("/onboarding/baseline-adaptive");
}
