import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { GtmSubPage, gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";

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
              className="group rounded-card border border-subtle bg-card p-6 shadow-card transition duration-fast ease-out hover:-translate-y-0.5 hover:shadow-lg"
            >
              <h3 className="flex items-center gap-1.5 font-body text-[15px] font-extrabold text-ink">
                {role.title}
                <ArrowRight
                  className="size-4 shrink-0 text-primary transition group-hover:translate-x-0.5 rtl:rotate-180"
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

export default function PartnersHubPage() {
  return (
    <GtmSubPage ns="partners" path="/partners" audience="partner" surface="dark">
      <RoleGrid />
    </GtmSubPage>
  );
}
