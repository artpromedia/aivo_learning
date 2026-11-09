import { redirect } from "next/navigation";

/**
 * /learner/settings now redirects to /learner/setup (design handoff D4).
 *
 * The learner-facing settings page used to render LearnerSettingsClient: an
 * adult-style profile form (name, email) writing to identity-svc, plus the
 * language section. A learner's setup is how lessons look, sound and listen
 * to them, not an account record, so the profile form is retired from the
 * learner surface and My Learning Setup takes the route. The language section
 * moved WITH the learner (it is rendered by MyLearningSetup), so nothing the
 * learner could legitimately change here has been taken away.
 *
 * The route itself stays because links to it do: the shell's avatar menu, the
 * nav registry deep link, saved bookmarks and the mobile route-parity table
 * all resolve through this redirect. LearnerSettingsClient stays on disk for
 * non-learner use; it simply has no learner entry point any more.
 */
export default async function LearnerSettingsPage() {
  redirect("/learner/setup");
}
