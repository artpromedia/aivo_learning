import Institutions from "@/components/gate3/Institutions";
import { PartnersHub } from "@/components/public-site/Partners";
import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";
import type { Metadata } from "next";
import { getTranslations, getLocale } from "next-intl/server";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { gtmMetadata, GtmStructuredData } from "@/components/marketing/gtm/GtmSubPage";
import { InnerPage } from "@/components/marketing/inner/InnerPage";

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action";

export const generateMetadata = (): Promise<Metadata> => gtmMetadata("partners", "/partners");

/**
 * Partner hub — six roles, each leading to a discussion, never to self-service
 * signup (§9). Named relationships and logos stay absent until
 * `partners.namedRelationships.enabled` flips with legal sign-off.
 */
async function RoleGrid() {
  const t = await getTranslations("marketing.gtm.partners");
  const roles = t.raw("roles") as { title: string; body: string; href: string }[];
  return (
    <section className="@container bg-surface">
      <div className="mx-auto max-w-marketing-page px-6 py-section-y-sub">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-4">
          {roles.map((role) => (
            <Link
              key={role.title}
              href={role.href}
              className={`group rounded-card border border-default bg-card p-5 transition-colors hover:bg-surface motion-reduce:transition-none ${FOCUS}`}
            >
              <h3 className="flex items-center gap-1.5 font-body text-base font-extrabold text-ink">
                {role.title}
                <ArrowRight
                  className="size-4 shrink-0 text-ink transition group-hover:translate-x-0.5 rtl:rotate-180 motion-reduce:transition-none"
                  aria-hidden
                />
              </h3>
              <p className="mt-2 font-body text-sm leading-relaxed text-muted-strong">{role.body}</p>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

export default async function PartnersHubPage() {
  if (oneProductPublicSiteEnabled()) {
    return (
      <>
        <GtmStructuredData ns="partners" path="/partners" />
        {await PartnersHub()}
      </>
    );
  }
  const locale = await getLocale();
  if (locale === "en") return <><GtmStructuredData ns="partners" path="/partners" /><Institutions path="/partners" locale={locale} /></>;
  return (
    <InnerPage ns="partners" path="/partners" audience="partner" surface="dark">
      <RoleGrid />
    </InnerPage>
  );
}
