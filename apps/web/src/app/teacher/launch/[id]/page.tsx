import { LaunchPage, type LaunchPageProps } from "@/components/district-launch/LaunchPage";

export const dynamic = "force-dynamic";
export const metadata = { referrer: "no-referrer" } as const;

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: LaunchPageProps["searchParams"];
}) {
  const { id } = await params;
  return <LaunchPage area="teacher" params={Promise.resolve({ screen: id })} searchParams={searchParams} />;
}
