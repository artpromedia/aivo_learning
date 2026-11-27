import { redirect } from "next/navigation";

export default async function RedeemLink({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams;
  redirect(code ? "/parent/billing?voucher=" + encodeURIComponent(code) : "/parent/billing");
}
