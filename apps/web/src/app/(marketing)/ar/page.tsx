import { notFound } from "next/navigation";
import { flag } from "@/lib/marketing/flags";

/**
 * Arabic entry route. Unpublished by design until `locale.ar.published` flips
 * (partner launch approval + translation and legal review): while the flag is
 * off this route answers 404, and the header/drawer toggles that link here are
 * hidden behind the same flag. No `noindex` theater — an unpublished locale
 * simply does not exist yet.
 */
export const dynamic = "force-dynamic";

export default function ArabicEntryPage() {
  if (!flag("locale.ar.published")) notFound();
  return (
    <section className="@container bg-canvas" dir="rtl" lang="ar">
      <div className="mx-auto max-w-marketing-narrow px-6 py-hero-y-sub">
        <h1 className="font-heading text-page-h1 font-bold text-ink">أيفو ليرنينغ</h1>
        <p className="mt-4 font-body text-hero-body text-muted-strong">
          النسخة العربية قيد الإعداد مع شركائنا الإقليميين.
        </p>
      </div>
    </section>
  );
}
