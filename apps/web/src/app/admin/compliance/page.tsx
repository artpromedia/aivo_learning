import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight, ClipboardCheck, Globe2 } from "lucide-react";
import { requireRole } from "@/lib/auth/session";
import { RoleDenied } from "@/components/shell/RoleDenied";

/**
 * /admin/compliance — a link hub over the existing compliance consoles (R4).
 * It reads nothing and shows no figures: each card names the console and
 * opens it. Cards render only for roles that console admits (residency:
 * district + school admins; transition: + SPED leads — the same sets their
 * pages enforce).
 */
const HUB = [
  {
    id: "residency",
    href: "/admin/compliance/residency",
    icon: Globe2,
    roles: ["district_admin", "school_admin"],
  },
  {
    id: "transition",
    href: "/admin/compliance/transition",
    icon: ClipboardCheck,
    roles: ["district_admin", "school_admin", "sped_lead"],
  },
] as const;

export default async function AdminComplianceHubPage() {
  const { user, allowed } = await requireRole(["district_admin", "school_admin", "sped_lead"]);
  if (!allowed) return <RoleDenied user={user} />;
  const t = await getTranslations("admin.complianceHub");
  const cards = HUB.filter((card) => (card.roles as readonly string[]).includes(user.role));
  return (
    <div className="flex flex-col gap-4">
      <header>
        <h1 className="font-heading text-3xl font-bold text-ink">{t("title")}</h1>
        <p className="mt-1 max-w-prose text-base text-ink-2">{t("lede")}</p>
      </header>
      <ul className="grid grid-cols-1 gap-3 min-[834px]:grid-cols-2">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <li key={card.id}>
              <Link
                href={card.href}
                className="flex h-full items-start gap-3 rounded-lg border border-default bg-card p-4 transition-colors hover:bg-ws-pill-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <Icon className="mt-0.5 size-5 shrink-0 text-ink" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block font-heading text-lg font-bold text-ink">{t(`${card.id}.title`)}</span>
                  <span className="mt-0.5 block text-sm text-ink-2">{t(`${card.id}.body`)}</span>
                </span>
                <ArrowRight className="mt-1 size-4 shrink-0 text-ink rtl:rotate-180" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
