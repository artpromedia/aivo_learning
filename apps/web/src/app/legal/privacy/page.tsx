import { redirect } from "next/navigation";

/**
 * Legacy alias URL kept for external links in shipped documents; the
 * canonical policy page lives at /privacy (marketing group). A permanent
 * redirect declares the aliasing instead of serving duplicate content.
 */
export default function LegalPrivacyAliasPage() {
  redirect("/privacy");
}
