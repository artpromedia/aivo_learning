import type { Metadata } from "next";
import { LegalPage } from "@/components/marketing/LegalPage";
import { SITE_URL } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Delete Your Account · AIVO",
  description:
    "How to delete your AIVO Learning account and associated data, what is removed, what is retained, and the retention period.",
  alternates: { canonical: `${SITE_URL}/delete-account` },
};

export default function DeleteAccountPage() {
  return <LegalPage pageKey="delete-account" />;
}
