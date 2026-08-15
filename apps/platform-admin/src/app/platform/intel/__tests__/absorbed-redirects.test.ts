import { describe, expect, it } from "vitest";
import DatasetsRedirect from "../datasets/page";
import CampaignsRedirect from "../campaigns/page";
import EvalsRedirect from "../evals/page";
import DeploymentsRedirect from "../deployments/page";

/**
 * The four intel consoles absorbed by Model Operations (spec 01) must keep
 * their old routes working via server redirects — old links and bookmarks
 * land on the model-ops equivalent, never a 404 and never a stale console.
 * Next's redirect() throws NEXT_REDIRECT with the target in the digest.
 */

function redirectTargetOf(page: () => never): string {
  try {
    page();
  } catch (err) {
    return String((err as { digest?: string }).digest ?? err);
  }
  throw new Error("page did not redirect");
}

describe("absorbed intel routes redirect to Model Operations", () => {
  it("intel/datasets → /platform/model-ops/datasets", () => {
    expect(redirectTargetOf(DatasetsRedirect)).toContain("/platform/model-ops/datasets");
  });

  it("intel/campaigns → /platform/model-ops/campaigns", () => {
    expect(redirectTargetOf(CampaignsRedirect)).toContain("/platform/model-ops/campaigns");
  });

  it("intel/evals → /platform/model-ops/evaluations", () => {
    expect(redirectTargetOf(EvalsRedirect)).toContain("/platform/model-ops/evaluations");
  });

  it("intel/deployments → /platform/model-ops/deployments", () => {
    expect(redirectTargetOf(DeploymentsRedirect)).toContain("/platform/model-ops/deployments");
  });
});
