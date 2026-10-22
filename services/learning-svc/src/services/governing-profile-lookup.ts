/**
 * Governing-profile lookup with typed outcomes (Child-Profile Adaptive
 * Teaching pack, Oct 2026 — finding A07, prompt B2).
 *
 * The lesson shell used to catch an approved-profile read failure, log
 * "planning without access-profile evidence", and continue — so a database
 * hiccup was indistinguishable from "this learner has no approved profile",
 * and REQUIRED accommodations recorded on the approved revision could be
 * silently lost from the lesson. This module keeps the cases apart:
 *
 *   approved                — the governing revision (shared selector,
 *                             tenant-scoped) plus its required accommodations;
 *   none_on_file            — truthfully no approved revision: planning
 *                             proceeds from brain/baseline evidence only;
 *   authority_withdrawn     — positive evidence the revision may not govern
 *                             new processing (guardian requested changes;
 *                             child_data_collection consent withdrawn or
 *                             expired). Never revived as "last known good";
 *   temporarily_unavailable — the reads failed (after one retry): the caller
 *                             returns a recoverable state instead of serving
 *                             a lesson that may be missing accommodations.
 */
// The implementation is shared from @aivo/db (Profile Visibility & Recap
// pack): the homework helper and chat guards answer the same four outcomes
// through the same code, so no entrypoint can drift from this one.
export {
  lookupGoverningProfile,
  requiredAccommodationsOf,
  requiredAccommodationSourcesOf,
  type GoverningProfileLookup,
  type GoverningProfileStatus,
  type RequiredAccommodationAuthority,
  type RequiredAccommodationSource,
} from "@aivo/db";
