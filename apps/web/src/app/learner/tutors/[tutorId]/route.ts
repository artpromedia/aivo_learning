import { redirect } from "next/navigation";

/**
 * W6 §9 target-route alias: /learner/tutors/:id (tutor preview / locked) →
 * the canonical /learner/stages/:id (route-migration-map.md row 4).
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ tutorId: string }> },
): Promise<never> {
  const { tutorId } = await params;
  redirect(`/learner/stages/${encodeURIComponent(tutorId)}`);
}
