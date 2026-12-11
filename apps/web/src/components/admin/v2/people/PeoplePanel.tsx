import { getTranslations } from "next-intl/server";
import { orgAdminContext } from "@/lib/admin/org-admin-v2";
import { Directory } from "./Directory";
import {
  readDirectory,
  staffScope,
  type DirectoryQuery,
  type DirectoryResult,
} from "./read-directory";

interface Props {
  role: string;
  locale: string;
  school?: string;
  params?: Record<string, string | string[] | undefined>;
}

export async function PeoplePanel({ role, locale, school }: Props) {
  const context = await orgAdminContext();
  const scope = context && staffScope(context.session, role, school);
  if (!scope || !context) {
    const t = await getTranslations("admin");
    return <p role="status">{t("deniedTitle")}</p>;
  }
  // A Server Action keeps names and emails out of browser URLs and history.
  // Never capture the session or service credential in the action closure.
  const bound = scope;
  async function searchAction(query: DirectoryQuery): Promise<DirectoryResult> {
    "use server";
    const verified = await orgAdminContext();
    if (!verified) return { state: "permission_limited" };
    return readDirectory(verified.session, bound, query);
  }
  const initial = await readDirectory(context.session, bound, { search: "", page: 1, cursor: null });
  return (
    <Directory
      key={JSON.stringify([role, scope.campus, initial.state, "readAt" in initial && initial.readAt])}
      initial={initial}
      district={role === "district_admin"}
      locale={locale}
      searchAction={searchAction}
    />
  );
}
