import { LaunchPage, type LaunchPageProps } from "@/components/district-launch/LaunchPage";

export const dynamic = "force-dynamic";
export const metadata = { referrer: "no-referrer" } as const;

export default function Page(props: LaunchPageProps) {
  return <LaunchPage area="district" {...props} />;
}
