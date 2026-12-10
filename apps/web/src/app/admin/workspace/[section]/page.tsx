import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { orgAdminContext } from "@/lib/admin/org-admin-v2";
import { resolveCustomerAdmin } from "@/lib/admin-dashboard/scope";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { orgSections } from "@/components/admin/v2/sections";
import { Workspace } from "@/components/admin/v2/Workspace";
import { PeoplePanel } from "@/components/admin/v2/people/PeoplePanel";
import { LearningPanel } from "@/components/admin/v2/learning/LearningPanel";
import { SectionSnapshot } from "@/components/admin/v2/SectionSnapshot";

export const dynamic = "force-dynamic";
type Params = Record<string, string | string[] | undefined>;

export default async function SectionPage({ params, searchParams }: {
  params: Promise<{ section: string }>; searchParams: Promise<Params>;
}) {
  // A Next layout is not an authorization boundary. Gate the page before
  // constructing any child that can read an organization or campus source.
  const context = await orgAdminContext();
  if (!context) notFound();
  const { session, identity } = context;
  const [{ section }, query, locale] = await Promise.all([params, searchParams, getLocale()]);
  if (!["setup", "people", "learning", "special-education", "safety"].includes(section)) notFound();
  const selection = query.school;
  const resolved = resolveCustomerAdmin(session, {
    requestedSchoolId: typeof selection === "string" ? selection : null,
  });
  const current = orgSections(session.role, locale).find(item => item.id === section);
  if (!current || !resolved || resolved.campusDenial || Array.isArray(selection) ||
      (resolved.role !== "district_admin" && !resolved.scope.schoolId)) {
    const t = await getTranslations("admin");
    return <PermissionDenied title={t("deniedTitle")} body={t("deniedBody")} />;
  }
  const school = resolved.scope.schoolId ?? undefined;
  const role = resolved.role;
  return (
    <Workspace current={current} role={role} locale={locale} school={school} organization={identity.name}>
      {section === "people" && <PeoplePanel role={role} locale={locale} school={school} params={query} />}
      {section === "learning" && <LearningPanel role={role} locale={locale} school={school} />}
      {(section === "setup" || section === "special-education") &&
        <SectionSnapshot session={session} resolved={resolved} setup={section === "setup"} locale={locale} />}
    </Workspace>
  );
}
