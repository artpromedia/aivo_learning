import { afterEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import {
  GOVERNANCE_OWNERS,
  governanceSubscribers,
  httpGovernanceFetch,
  INTERNAL_KEY,
  purgeSpeechEvalSubscriberOnWithdrawal,
  type GovernanceFetch,
  type Subscriber,
} from "../orchestrator/subscribers.js";
import { runErasureFanout } from "../orchestrator/erasure.js";
import { runExportFanout, validateArt20Bundle } from "../orchestrator/export.js";
import { getDataClass } from "../services/catalog-store.js";
import {
  InMemoryConsentStore,
  PostgresConsentStore,
  purposesForConsentType,
} from "../services/consent-store.js";

describe("speech_capture purpose & speech_eval_attempts governance", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.SPEECH_EVAL_SVC_URL;
  });

  it("maps speech_capture consent to speech-evaluation purpose and allows recording/revoking", async () => {
    expect(purposesForConsentType("speech_capture")).toEqual(["speech-evaluation"]);

    const store = new InMemoryConsentStore();
    const subjectId = randomUUID();
    const granted = await store.record({
      tenantId: randomUUID(),
      subjectId,
      consentType: "speech_capture",
      granted: true,
      purpose: "speech-evaluation",
    });
    expect(granted.purpose).toBe("speech-evaluation");
    expect((await store.current(subjectId)).speech_capture).toBe(true);

    await store.revoke({ subjectId, consentType: "speech_capture" });
    expect((await store.current(subjectId)).speech_capture).toBe(false);
  });

  it("registers speech_eval_attempts in DATA_CATALOG and speech-eval-svc in GOVERNANCE_OWNERS", () => {
    const cls = getDataClass("speech_eval_attempts");
    expect(cls).toBeDefined();
    expect(cls!.owningService).toBe("speech-eval-svc");
    expect(cls!.sensitivity).toBe("restricted");
    expect(cls!.defaultRetentionDays).toBe(365);
    expect(cls!.erasable).toBe(true);

    const owner = GOVERNANCE_OWNERS.find((o) => o.name === "speech-eval-svc");
    expect(owner).toEqual({
      name: "speech-eval-svc",
      envVar: "SPEECH_EVAL_SVC_URL",
      devPort: 3080,
      dataClasses: ["speech_eval_attempts"],
    });

    const sub = governanceSubscribers().find((s) => s.name === "speech-eval-svc");
    expect(sub).toBeDefined();
    expect(sub!.baseUrl).toBe("http://localhost:3080");
  });

  it("includes speech-eval-svc in DSAR export and erasure fan-outs and dispatches withdrawal purge", async () => {
    const subscribers: Subscriber[] = [
      { name: "learning-svc", baseUrl: "http://learning" },
      { name: "speech-eval-svc", baseUrl: "http://speech-eval:3080" },
    ];
    const fetchImpl: GovernanceFetch = async (sub, path) => {
      if (sub.name === "speech-eval-svc") {
        return path === "/__governance/export"
          ? {
              service: sub.name,
              ok: true,
              counts: { speech_eval_attempts: 2 },
              bundle: {
                attempts: [
                  { id: "a1", targetLang: "en-US", status: "accepted" },
                  { id: "a2", targetLang: "es-ES", status: "accepted" },
                ],
              },
            }
          : { service: sub.name, ok: true, counts: { speech_eval_attempts: 2 } };
      }
      return { service: sub.name, ok: true, counts: { chat_logs: 1 }, bundle: { chatLogs: [] } };
    };

    const exportBundle = await runExportFanout(
      { subjectId: "learner-1", tenantId: "tenant-1" },
      { subscribers, fetchImpl, requiredServices: ["learning-svc", "speech-eval-svc"] },
    );
    expect(exportBundle.manifest.complete).toBe(true);
    expect(exportBundle.manifest.services).toContain("speech-eval-svc");
    expect(exportBundle.manifest.recordCounts["speech-eval-svc"]).toBe(2);
    expect(validateArt20Bundle(exportBundle).valid).toBe(true);

    const erasure = await runErasureFanout(
      { subjectId: "learner-1", tenantId: "tenant-1" },
      { subscribers, fetchImpl, requiredServices: ["learning-svc", "speech-eval-svc"] },
    );
    expect(erasure.allConfirmed).toBe(true);
    expect(erasure.totalErased).toBe(3);

    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            receiptVersion: 1,
            service: "speech-eval-svc",
            operation: "erase",
            ok: true,
            subjectId: "learner-1",
            subjectType: "learner",
            tenantId: "tenant-1",
            dsarId: null,
            counts: { speech_eval_attempts: 2 },
          }),
          { status: 200 },
        ),
    );
    vi.stubGlobal("fetch", fetchMock);
    process.env.SPEECH_EVAL_SVC_URL = "http://speech-eval:3080";

    const withdrawal = await purgeSpeechEvalSubscriberOnWithdrawal({
      subjectId: "learner-1",
      tenantId: "tenant-1",
    });
    expect(withdrawal?.ok).toBe(true);
    expect(withdrawal?.counts).toEqual({ speech_eval_attempts: 2 });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://speech-eval:3080/__governance/erase");
    expect((init.headers as Record<string, string>)["x-internal-key"]).toBe(INTERNAL_KEY);

    const direct = await httpGovernanceFetch(
      { name: "speech-eval-svc", baseUrl: "http://speech-eval:3080" },
      "/__governance/erase",
      { subjectId: "learner-1", tenantId: "tenant-1" },
    );
    expect(direct.ok).toBe(true);
  });

  it.skipIf(!process.env.DATABASE_URL)(
    "immediately purges persisted speech_eval_attempts rows in Postgres when speech_capture consent is revoked",
    async () => {
      const { createDb, closeDb, tenants, users, learners, consents, speechEvalAttempts } = await import("@aivo/db");
      const { eq } = await import("drizzle-orm");
      const db = createDb(process.env.DATABASE_URL!);
      const store = new PostgresConsentStore(db);
      const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;

      const [tenant] = await db
        .insert(tenants)
        .values({ name: `gov-sp-${stamp}`, type: "B2C_FAMILY" } as any)
        .returning();
      const [parent] = await db
        .insert(users)
        .values({ tenantId: tenant.id, name: "Gov Parent", email: `gov-p-${stamp}@test.local`, role: "PARENT" } as any)
        .returning();
      const [child] = await db
        .insert(users)
        .values({ tenantId: tenant.id, name: "Gov Child", email: `gov-c-${stamp}@test.local`, role: "LEARNER" } as any)
        .returning();
      const [learner] = await db
        .insert(learners)
        .values({ tenantId: tenant.id, userId: child.id, parentId: parent.id, name: "Gov Child" } as any)
        .returning();

      try {
        await store.record({
          tenantId: tenant.id,
          subjectId: learner.id,
          consentType: "speech_capture",
          granted: true,
          actorId: parent.id,
          actorRole: "parent",
          purpose: "speech-evaluation",
        });

        await db.insert(speechEvalAttempts).values({
          tenantId: tenant.id,
          learnerId: learner.id,
          sessionId: randomUUID(),
          stepId: "step-1",
          targetLang: "en-US",
          attemptKey: `gov-k-${stamp}`,
          status: "accepted",
          evidence: { participation: true, semantic: { match: true, confidence: 1 }, articulation: null },
          transcript: "hello world",
          provider: "ai-svc-transcribe",
        } as any);

        const beforeRows = await db
          .select()
          .from(speechEvalAttempts)
          .where(eq(speechEvalAttempts.learnerId, learner.id));
        expect(beforeRows).toHaveLength(1);

        // Revoking via child.id (users.id) OR learner.id must purge speech_eval_attempts immediately!
        await store.revoke({
          tenantId: tenant.id,
          subjectId: child.id,
          consentType: "speech_capture",
          actorId: parent.id,
          actorRole: "parent",
        });

        const afterRows = await db
          .select()
          .from(speechEvalAttempts)
          .where(eq(speechEvalAttempts.learnerId, learner.id));
        expect(afterRows).toHaveLength(0);
      } finally {
        await db.delete(speechEvalAttempts).where(eq(speechEvalAttempts.learnerId, learner.id));
        await db.delete(consents).where(eq(consents.tenantId, tenant.id));
        await closeDb(db);
      }
    },
  );
});
