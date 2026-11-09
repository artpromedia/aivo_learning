import { redirect } from "next/navigation";

/**
 * /learner/classwork redirects to /learner/work (design handoff D10).
 *
 * Classwork is no longer its own learner destination: synced classwork, AIVO
 * homework and quizzes are one list now, because three lists made the learner
 * hold "where do I look?" in their head before they could start anything.
 *
 * The route itself stays, because links to it do: teacher and parent
 * messages, notification deep links, saved bookmarks and the mobile
 * route-parity table all resolve through this redirect. The item detail at
 * /learner/classwork/[itemId] is unchanged and still the destination every
 * feed row opens.
 */
export default async function LearnerClassworkPage() {
  redirect("/learner/work");
}
