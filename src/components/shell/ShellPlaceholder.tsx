import * as React from "react";
import { getTranslations } from "next-intl/server";
import type { User } from "@/lib/contracts/types";
import { Card } from "@/components/primitives/Card";
import { Eyebrow } from "@/components/primitives/Eyebrow";
import { Avatar } from "@/components/primitives/Avatar";

/**
 * Step 2 stand-in for a role home: proves the guarded shell + identity render.
 * Real surfaces (Parent Home is first, Step 3) replace these per the build order.
 */
export async function ShellPlaceholder({ user, areaLabel }: { user: User; areaLabel: string }) {
  const t = await getTranslations();
  return (
    <div className="mx-auto max-w-2xl">
      <Card padding="lg" className="text-center">
        <img
          src="/assets/cloud-coach.png"
          alt=""
          className="mx-auto mb-2 h-[112px] w-auto"
          aria-hidden
        />
        <Eyebrow className="mb-2">{areaLabel}</Eyebrow>
        <h1 className="font-heading text-2xl font-bold text-ink">
          {t("auth.shell.comingSoonTitle", { area: areaLabel })}
        </h1>
        <p className="mx-auto mt-2 max-w-md text-[15px] leading-relaxed text-muted">
          {t("auth.shell.comingSoonBody", { area: areaLabel })}
        </p>
        <div className="mt-5 inline-flex items-center gap-2.5 rounded-pill border border-default bg-surface px-3.5 py-2">
          <Avatar src={user.avatarUrl} initials={user.initials} alt="" size="xs" />
          <span className="text-sm font-bold text-muted-strong">
            {t("auth.shell.signedInAs", { name: user.name })}
          </span>
        </div>
      </Card>
    </div>
  );
}
