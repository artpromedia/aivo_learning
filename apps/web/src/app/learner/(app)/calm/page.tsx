import styles from "@/app/learner/inner-pages.module.css";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { RegulationHub } from "@/components/learner/regulation/RegulationHub";

/**
 * /learner/calm, the Calm Space (design handoff D5, board 3b).
 *
 * The route and the navigation id "calm" are unchanged; what lives here is
 * not. The single fixed breathing screen, with its four-count hold and its
 * sixty-second countdown, is gone. This is the regulation hub: nine
 * plain-language options, a low-stimulation switch, and a way back that is
 * never disabled and never counts anything down.
 *
 * The query parameters are read HERE rather than with useSearchParams so the
 * hub itself needs no Suspense boundary and no client-side URL read:
 *
 *   ?from=   which surface sent the learner here (analytics only, validated
 *            against the closed surface vocabulary inside the hub).
 *   ?return= the lesson path to go back to. Its presence is also what earns
 *            the "your lesson is saved" line: without it the hub says the
 *            plain thing, because there is no saved lesson to point at.
 *   ?tool=   open one tool straight away, e.g. the "I need…" board.
 */
export default async function CalmPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; return?: string; tool?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const { from, return: returnHref, tool } = await searchParams;
  return (
    <div className={styles.page}>
    <RegulationHub
      learnerId={user.id}
      from={from ?? null}
      returnHref={returnHref ?? null}
      initialTool={tool ?? null}
    />
      </div>
  );
}
