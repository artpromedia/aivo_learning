import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { spedIepVersions, spedNotices } from "@aivo/db";
import { createDraftVersion, seedIdentity, setupTestStack, type TestStack } from "./helpers.js";

let stack: TestStack | null;
beforeAll(async () => { stack = await setupTestStack(); }, 120_000);

describe("prior written notice revision binding", () => {
  for (const check of ["plan", "detail plan", "revision", "edit", "review", "issue", "unchanged"] as const) {
    it("checks " + check + " against the notice's plan and learner", async (ctx) => {
      if (!stack) return ctx.skip("AIVO_TEST_DATABASE_URL not set");
      const { app, db } = stack;
      const person = await seedIdentity(db, { app });
      const planId = person.planId!;
      const post = (url: string, payload: Record<string, unknown>, reviewer = false) =>
        app.inject({ method: "POST", url, payload, headers: {
          authorization: "Bearer " + (reviewer ? person.spedLead.token : person.caseManager.token),
        } });
      const create = (plan: string) => post(`/api/iep/learners/${person.learnerId}/notices`, {
        noticeType: "prior_written_notice", planId: plan,
      });
      if (check === "plan") {
        const other = await seedIdentity(db, { app });
        expect((await create(other.planId!)).statusCode).toBe(404);
        return;
      }
      const version = await createDraftVersion(app, person.caseManager.token, planId);
      const head = await create(planId);
      expect(head.statusCode, head.body).toBe(201);
      const noticeId = head.json().id;
      const detail = await post(`/api/iep/notices/${noticeId}/pwn`, {
        planId: check === "detail plan" ? crypto.randomUUID() : planId,
        linkedVersionId: check === "revision" ? crypto.randomUUID() : version,
        actionKind: "proposed", actionDescription: "Increase reading time.",
        explanation: "The last two classroom reports showed a need for additional practice.",
        issuingAgency: "Test District",
        evidenceReliedUpon: [{ evidenceId: crypto.randomUUID(), kind: "goal_observation" }],
        proceduralSafeguardsStatement: "The family received the safeguards statement.",
        assistanceResources: ["Parent resource center"],
        optionsConsidered: [{ option: "No change", rejectedReason: "The current schedule is insufficient." }],
      });
      if (check === "detail plan" || check === "revision") {
        expect(detail.statusCode).toBe(409);
        return;
      }
      expect(detail.statusCode, detail.body).toBe(201);
      const pwn = `/api/iep/pwn/${detail.json().id}`;
      if (check === "edit") {
        const edited = await app.inject({ method: "PATCH", url: pwn, payload: { linkedVersionId: crypto.randomUUID() },
          headers: { authorization: "Bearer " + person.caseManager.token } });
        expect(edited.statusCode).toBe(409);
        return;
      }
      const roster = await post(`/api/iep/plans/${planId}/team`, {
        personId: person.spedLead.id, role: "lea_representative", relationshipBasis: "notice reviewer",
        canApprove: true, canReview: true,
      });
      expect(roster.statusCode, roster.body).toBe(201);
      const supersede = () => db.update(spedIepVersions).set({ state: "superseded", supersededAt: new Date() })
        .where(eq(spedIepVersions.id, version));
      if (check === "review") await supersede();
      const review = await post(pwn + "/countersign", {}, true);
      if (check === "review") {
        expect(review.statusCode).toBe(409);
        return;
      }
      expect(review.statusCode, review.body).toBe(200);
      if (check === "issue") await supersede();
      const issue = await post(`/api/iep/notices/${noticeId}/issue`, {});
      expect(issue.statusCode, issue.body).toBe(check === "issue" ? 409 : 200);
      const [stored] = await db.select().from(spedNotices).where(eq(spedNotices.id, noticeId));
      expect(stored?.deliveryState).toBe(check === "issue" ? "draft" : "issued");
    });
  }
});
