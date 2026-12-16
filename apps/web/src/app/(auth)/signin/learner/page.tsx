import { oneProductAccessEnabled } from "@/lib/one-product/area-flags";
import { AccessFrame } from "@/components/auth/AccessFrame";
import styles from "@/components/auth/LearnerAccess.module.css";
import { accessEntryEnabled } from "@/lib/auth/access-entry";
import { signOutAction } from "@/lib/auth/actions";
import { Button } from "@/components/primitives/Button";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";
import { getDb } from "@/server/db/client";
import { resolveDeviceProfiles } from "@/server/auth/device-learner-profiles";
import { AuthAside } from "@/components/auth/AuthShell";
import { InnerAuthShell as AuthShell } from "@/components/auth/InnerAuthShell";
import { AuthAdultLearnerToggle } from "@/components/auth/AuthAdultLearnerToggle";
import { LearnerProfileForm, type LearnerProfileSummary } from "@/components/auth/LearnerProfileForm";

export const dynamic = "force-dynamic";

export default async function LearnerSigninPage() {
  const user = await getCurrentUser();
  // A signed-in LEARNER has nothing to do here and goes to the learner home.
  // A signed-in ADULT stays: the context chooser's learner tile ("Continue to
  // the learner sign-in") sends a parent here to hand the device to a learner
  // at the tile + PIN gate, which is why redirectForwardIfSignedIn
  // (lib/auth/route-guard.ts) is deliberately not applied to this route.
  // Redirecting every signed-in user bounced that parent to /parent/home, so
  // the tile never reached the screen it names.
  if (user?.role === "learner") redirect(roleHome(user.role));

  if (user && accessEntryEnabled()) {
    const t = await getTranslations("auth");
    const Frame = oneProductAccessEnabled() ? AccessFrame : AuthShell;
    return <Frame learner><div className="space-y-4">
      <h1 className="aivo-access-heading font-heading text-3xl font-bold">{t("access.deviceSignoutTitle")}</h1>
      <p className="aivo-access-lede">{t("access.deviceSignoutHint")}</p>
      <form action={signOutAction}><input type="hidden" name="learnerHandoff" value="1"/>
        <Button type="submit" className="aivo-access-primary min-h-16" size="lg" fullWidth>{t("exchange.signOut")}</Button>
      </form>
      <Button className="aivo-access-secondary min-h-16" href={roleHome(user.role)} fullWidth variant="secondary">{t("access.stay")}</Button>
    </div></Frame>;
  }

  const t = await getTranslations("auth.profile");
  // Real per-device learner-profile registry (F-07): the httpOnly device cookie remembers which
  // PIN-enabled learners were set up on this device; resolve them against the live `learners` table so
  // a returning learner can pick their tile. Adding happens at the end of onboarding's Create-PIN step.
  const db = await getDb();
  const { profiles: resolved } = await resolveDeviceProfiles(db);
  if (oneProductAccessEnabled()) {
    const start = await getTranslations("auth.start");
    // Only the resolved symbol travels with a saved profile. No raw avatar field.
    const tiles = resolved.map(({ id, name, pictureKey }) => ({ id, name, pictureKey }));
    return (
      <AccessFrame learner>
        <div className={styles.picker} data-learner-access>
          <LearnerProfileForm profiles={tiles} accessV2 continueLabel={start("continueEmail")} />
        </div>
      </AccessFrame>
    );
  }
  const profiles: readonly LearnerProfileSummary[] = resolved.map((p) => ({
    id: p.id,
    name: p.name,
    initials: p.initials,
  }));

  return (
    <AuthShell learner aside={<AuthAside heading={t("encourage")} body={t("encourageBody")} />}>
      {!accessEntryEnabled() && <AuthAdultLearnerToggle active="learner" />}
      <LearnerProfileForm profiles={profiles} accessV2={accessEntryEnabled()} />
    </AuthShell>
  );
}
