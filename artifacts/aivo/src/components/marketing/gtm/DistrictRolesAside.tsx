import * as React from "react";
import { getTranslations } from "next-intl/server";
import { PRODUCT_FRAME_OVERRIDES } from "@/components/marketing/inner/sharedOverrides";
import { CloudCoach, ProductFrame } from "@/components/marketing/primitives/Editorial";

/**
 * Hero visual for /institutions/schools-districts: who is involved in a
 * typical pilot. Cloud Coach is present but scaled down — the institutional
 * page leads with roles and process, not the companion.
 */
export async function DistrictRolesAside() {
  const t = await getTranslations("marketing.gtm.schoolsDistricts.editorial.aside");
  const roles = t.raw("roles") as { title: string; body: string }[];
  return (
    <figure className={`relative w-full max-w-[440px] ${PRODUCT_FRAME_OVERRIDES.aside}`}>
      <ProductFrame label={t("label")} className={PRODUCT_FRAME_OVERRIDES.frame}>
        <ul className="flex flex-col divide-y divide-default">
          {roles.map((role) => (
            <li key={role.title} className="py-3 first:pt-0 last:pb-0">
              <p className="font-body text-sm font-extrabold text-ink">{role.title}</p>
              <p className="mt-1 font-body text-sm leading-relaxed text-muted-strong">{role.body}</p>
            </li>
          ))}
        </ul>
      </ProductFrame>
      <div className="mt-3 flex items-center justify-between gap-3">
        <figcaption className="font-body text-xs font-semibold leading-snug text-muted-strong">{t("caption")}</figcaption>
        <CloudCoach alt="" size="small" className="shrink-0" />
      </div>
    </figure>
  );
}
