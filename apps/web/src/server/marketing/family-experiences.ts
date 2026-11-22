import "server-only";

import { getValidatedCaseStudyPayload } from "@aivo/case-study-kit/payload";
import {
  assertPublicationSafety,
  projectFamilyExperiences,
  type FamilyExperiencesPublication,
  type PublicationChannel,
} from "@aivo/case-study-kit/publication";

/**
 * Server-side source for the public "Family experiences" page.
 *
 * The full case-study payload (47 modeled learners, channel-size cards, the
 * check-in feed, six testimonials) stays on the server. A page receives only
 * the publication for its channel: six featured cases, the cohort overview,
 * and the parent accounts the parent-account gate releases for that channel.
 * Pass the returned object to client components, never the payload.
 *
 * Parent accounts publish only as verified, channel-approved, non-withdrawn
 * records. Until such records exist `parentAccounts` is empty and
 * `parentAccountsStatus.state` is "awaiting_verified_records"; the page must
 * render that state rather than fall back to the payload's testimonials.
 */
export function getFamilyExperiencesPublication(
  channel: PublicationChannel,
): FamilyExperiencesPublication {
  const payload = getValidatedCaseStudyPayload();
  const publication = projectFamilyExperiences(payload, { channel });
  assertPublicationSafety(publication);
  return publication;
}
