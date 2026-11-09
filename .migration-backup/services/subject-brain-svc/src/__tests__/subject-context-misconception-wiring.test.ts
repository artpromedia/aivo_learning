/**
 * Day-One Workstream 4, BUILD item 3 (second half): the EXISTING math
 * subject-brain topic-lookup path (misconception-store.ts's static
 * findMisconceptionsForTopic, unchanged) now ALSO creates/refreshes
 * learner-specific `considered` hypotheses — reusing its own output, not
 * forking the matching logic.
 */
import { describe, expect, it } from "vitest";
import { buildApp } from "../server.js";
import { InMemoryMisconceptionRepository } from "./support/in-memory-misconception-repository.js";
import { serviceHeaders } from "./support/service-headers.js";

const TENANT = "11111111-1111-1111-1111-111111111111";
const LEARNER = "22222222-2222-2222-2222-222222222222";

describe("POST /api/subject-brain/context — math topic-match creates a `considered` hypothesis", () => {
  it("creates a considered hypothesis (never evidence-backed) for a topic-matched math misconception", async () => {
    const repo = new InMemoryMisconceptionRepository();
    const app = await buildApp({ misconceptionRepository: repo });

    const res = await app.inject({
      method: "POST",
      url: "/api/subject-brain/context",
      headers: serviceHeaders("learning-svc"),
      payload: {
        learnerId: LEARNER,
        subject: "math",
        topic: "area of a rectangle",
        tenantId: TENANT,
        brainContext: {},
      },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.misconceptionRisks.map((r: { id: string }) => r.id)).toContain("perimeter_for_area");

    const list = await app.inject({
      method: "GET",
      url: `/api/subject-brain/misconceptions?tenantId=${TENANT}&learnerId=${LEARNER}`,
      headers: serviceHeaders(),
    });
    const hypotheses = list.json().hypotheses;
    expect(hypotheses).toHaveLength(1);
    expect(hypotheses[0].misconceptionId).toBe("perimeter_for_area");
    expect(hypotheses[0].status).toBe("considered"); // topic match alone, never confirmed
    expect(hypotheses[0].supportingEvidenceIds).toEqual([]);
    expect(hypotheses[0].confidence).toBeNull();

    await app.close();
  });

  it("a second context call for the same topic refreshes, not duplicates, the row", async () => {
    const repo = new InMemoryMisconceptionRepository();
    const app = await buildApp({ misconceptionRepository: repo });
    const payload = {
      learnerId: LEARNER,
      subject: "math",
      topic: "area of a rectangle",
      tenantId: TENANT,
      brainContext: {},
    };
    await app.inject({ method: "POST", url: "/api/subject-brain/context", headers: serviceHeaders(), payload });
    await app.inject({ method: "POST", url: "/api/subject-brain/context", headers: serviceHeaders(), payload });

    const list = await app.inject({
      method: "GET",
      url: `/api/subject-brain/misconceptions?tenantId=${TENANT}&learnerId=${LEARNER}`,
      headers: serviceHeaders(),
    });
    expect(list.json().hypotheses).toHaveLength(1);
    await app.close();
  });

  it("without a tenantId (and no service x-tenant-id), the context response still succeeds but no hypothesis is persisted", async () => {
    const repo = new InMemoryMisconceptionRepository();
    const app = await buildApp({ misconceptionRepository: repo });
    const res = await app.inject({
      method: "POST",
      url: "/api/subject-brain/context",
      // Deliberately no x-tenant-id and no body.tenantId.
      headers: { "x-service-token": "aivo-internal-dev-token", "x-internal-service": "learning-svc" },
      payload: { learnerId: LEARNER, subject: "math", topic: "area of a rectangle", brainContext: {} },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().misconceptionRisks.length).toBeGreaterThan(0);

    const list = await app.inject({
      method: "GET",
      url: `/api/subject-brain/misconceptions?tenantId=${TENANT}&learnerId=${LEARNER}`,
      headers: serviceHeaders(),
    });
    expect(list.json().hypotheses).toEqual([]); // honestly not persisted, never fabricated
    await app.close();
  });

  it("a topic with no misconception match does not touch the repository", async () => {
    const repo = new InMemoryMisconceptionRepository();
    const app = await buildApp({ misconceptionRepository: repo });
    await app.inject({
      method: "POST",
      url: "/api/subject-brain/context",
      headers: serviceHeaders(),
      payload: { learnerId: LEARNER, subject: "math", topic: "addition within 20", tenantId: TENANT, brainContext: {} },
    });
    const list = await app.inject({
      method: "GET",
      url: `/api/subject-brain/misconceptions?tenantId=${TENANT}&learnerId=${LEARNER}`,
      headers: serviceHeaders(),
    });
    expect(list.json().hypotheses).toEqual([]);
    await app.close();
  });
});
