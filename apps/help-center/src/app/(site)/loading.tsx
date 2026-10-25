import { getTranslations } from "next-intl/server";
import { Container } from "@/components/ui";

/** Route skeleton for article, category and search pages while content loads. */
export default async function SiteLoading() {
  const tc = await getTranslations("help.common");
  return (
    <Container className="py-10">
      <div role="status" aria-live="polite" aria-busy="true" data-testid="help-route-loading">
        <span className="sr-only">{tc("loading")}</span>
        <div aria-hidden className="space-y-6">
          <div className="h-9 w-1/2 animate-pulse rounded-lg bg-surface motion-reduce:animate-none" />
          <div className="h-28 animate-pulse rounded-card bg-surface motion-reduce:animate-none" />
          <div className="h-28 animate-pulse rounded-card bg-surface motion-reduce:animate-none" />
          <div className="h-28 animate-pulse rounded-card bg-surface motion-reduce:animate-none" />
        </div>
      </div>
    </Container>
  );
}
