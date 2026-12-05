import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();
const KEY = "curriculum-material-test-key";
const RUN = randomUUID().slice(0, 8);

let shared: { app: any; db: any; schema: any } | null = null;
let teardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (shared) return shared;
  process.env.INTERNAL_SERVICE_KEY = KEY;
  const Fastify = (await import("fastify")).default;
  const schema = await import("@aivo/db");
  const { registerInternalCurriculumMaterialRoutes } = await import("../src/routes/internal-curriculum-material.js");
  const { db, teardown: closeDb } = await schema.provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerInternalCurriculumMaterialRoutes(app);
  await app.ready();
  teardown = async () => {
    await app.close();
    await closeDb();
  };
  shared = { app, db, schema };
  return shared;
}

after(async () => {
  if (teardown) await teardown();
  shared = null;
  teardown = null;
});

const route = (unitId: string, tenantId: string, objectiveId?: string) =>
  `/api/family/internal/curriculum/units/${unitId}/material?tenantId=${tenantId}${objectiveId ? `&objectiveId=${objectiveId}` : ""}`;

test("internal curriculum material: bad internal keys are rejected before database access", async () => {
  process.env.INTERNAL_SERVICE_KEY = KEY;
  const Fastify = (await import("fastify")).default;
  const { registerInternalCurriculumMaterialRoutes } = await import("../src/routes/internal-curriculum-material.js");
  const app = Fastify({ logger: false });
  (app as any).db = {
    transaction() {
      throw new Error("query must not run for a rejected key");
    },
  };
  await registerInternalCurriculumMaterialRoutes(app);
  await app.ready();
  try {
    const url = route("11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222");
    assert.equal((await app.inject({ method: "GET", url })).statusCode, 401);
    assert.equal(
      (
        await app.inject({
          method: "GET",
          url,
          headers: { "x-internal-key": "wrong" },
        })
      ).statusCode,
      401,
    );
  } finally {
    await app.close();
  }
});

test(
  "internal curriculum material: published excerpts are objective-first and capped by the shared contract",
  { skip: SKIP },
  async () => {
    const { app, db, schema } = await bootstrap();
    const [tenant] = await db.insert(schema.tenants).values({ name: `material-${RUN}`, type: "B2C_FAMILY" }).returning();
    const [teacher] = await db
      .insert(schema.users)
      .values({
        tenantId: tenant.id,
        name: "Material Teacher",
        role: "TEACHER",
        email: `material-${RUN}@test.local`,
      } as any)
      .returning();
    const [source] = await db
      .insert(schema.curriculumSources)
      .values({
        tenantId: tenant.id,
        authorityType: "classroom_teacher",
        authorityName: "Material Teacher",
        authorityRef: teacher.id,
        sourceType: "teacher_upload",
        createdBy: teacher.id,
      } as any)
      .returning();
    const text = [
      "Unit 1: Ratio skills",
      "Objective: Understand equivalent ratios",
      "Worked example: map 2:3 to 4:6.",
      "Practice: solve the following ratio problems.",
    ].join("\n");
    const [document] = await db
      .insert(schema.curriculumDocuments)
      .values({
        sourceId: source.id,
        tenantId: tenant.id,
        storageKey: `material/${RUN}/source.txt`,
        originalFileName: "source.txt",
        mimeType: "text/plain",
        byteSize: text.length,
        sha256: "a".repeat(64),
        uploadedBy: teacher.id,
        malwareScanStatus: "clean",
        extractionStatus: "extracted",
        extractedText: text,
      } as any)
      .returning();
    const [version] = await db
      .insert(schema.curriculumVersions)
      .values({
        sourceId: source.id,
        tenantId: tenant.id,
        documentId: document.id,
        title: "Ratios",
        subject: "math",
        status: "PUBLISHED",
        createdBy: teacher.id,
      } as any)
      .returning();
    const [unit] = await db
      .insert(schema.curriculumVersionUnits)
      .values({
        versionId: version.id,
        orderIndex: 0,
        title: "Ratio skills",
        sourceAnchor: { label: "Practice", page: 1, charStart: 0, charEnd: text.length },
        teacherConstraints: [
          "x".repeat(1500),
          "Use ratio tables",
          "Ask learners to explain their reasoning",
          "Compare equivalent ratios",
          "Write a ratio statement",
          "Check for equivalent forms",
        ],
        vocabulary: ["ratio", "equivalent"],
      } as any)
      .returning();
    const objectiveText = "Understand equivalent ratios";
    const [objective] = await db
      .insert(schema.curriculumUnitObjectives)
      .values({
        unitId: unit.id,
        orderIndex: 0,
        objectiveText,
        sourceAnchor: {
          label: "Objective",
          page: 1,
          charStart: text.indexOf(objectiveText),
          charEnd: text.indexOf(objectiveText) + objectiveText.length,
        },
      } as any)
      .returning();

    const response = await app.inject({
      method: "GET",
      url: route(unit.id, tenant.id, objective.id),
      headers: { "x-internal-key": KEY },
    });
    assert.equal(response.statusCode, 200, response.body);
    const body = response.json();
    assert.equal(body.sourceVersionId, version.id);
    assert.equal(body.degradedReason, null);
    assert.equal(body.excerpts[0].objectiveId, objective.id);
    assert.equal(body.excerpts[0].anchor.documentId, document.id);
    assert.equal(body.excerpts[0].anchor.page, 1);
    assert.ok(body.excerpts.some((excerpt: any) => excerpt.kind === "method" && excerpt.objectiveId === null));
    assert.equal(body.excerpts.length, 6);
    assert.equal(body.excerpts[1].text.length > 1200, false);
    assert.ok(body.excerpts.some((excerpt: any) => excerpt.kind === "method" && excerpt.text.length === 1200));
    assert.ok(body.excerpts.every((excerpt: any) => excerpt.text.length <= 1200));
    assert.ok(body.excerpts.every((excerpt: any) => /^[0-9a-f]{64}$/.test(excerpt.contentHash)));

    await db
      .update(schema.curriculumVersionUnits)
      .set({ teacherConstraints: ["Use ratio tables", "Compare equivalent ratios"] } as any)
      .where(eq(schema.curriculumVersionUnits.id, unit.id));
    const compact = await app.inject({
      method: "GET",
      url: route(unit.id, tenant.id),
      headers: { "x-internal-key": KEY },
    });
    assert.equal(compact.statusCode, 200, compact.body);
    assert.ok(compact.json().excerpts.some((excerpt: any) => excerpt.kind === "vocabulary"));
  },
);

test(
  "internal curriculum material: drafts and cross-tenant units are indistinguishable 404s",
  { skip: SKIP },
  async () => {
    const { app, db, schema } = await bootstrap();
    const tenant = async (name: string) =>
      (await db.insert(schema.tenants).values({ name: `${name}-${RUN}`, type: "B2C_FAMILY" }).returning())[0];
    const makeDraftUnit = async (tenantId: string, suffix: string) => {
      const [teacher] = await db
        .insert(schema.users)
        .values({ tenantId, name: suffix, role: "TEACHER", email: `${suffix}-${RUN}@test.local` } as any)
        .returning();
      const [source] = await db
        .insert(schema.curriculumSources)
        .values({
          tenantId,
          authorityType: "classroom_teacher",
          authorityName: suffix,
          authorityRef: teacher.id,
          sourceType: "teacher_upload",
          createdBy: teacher.id,
        } as any)
        .returning();
      const [version] = await db
        .insert(schema.curriculumVersions)
        .values({ sourceId: source.id, tenantId, title: suffix, subject: "math", status: "DRAFT", createdBy: teacher.id } as any)
        .returning();
      const [unit] = await db
        .insert(schema.curriculumVersionUnits)
        .values({ versionId: version.id, orderIndex: 0, title: suffix } as any)
        .returning();
      return unit;
    };
    const firstTenant = await tenant("material-draft-a");
    const secondTenant = await tenant("material-draft-b");
    const draft = await makeDraftUnit(firstTenant.id, "draft");
    const foreignDraft = await makeDraftUnit(secondTenant.id, "foreign");
    const own = await app.inject({
      method: "GET",
      url: route(draft.id, firstTenant.id),
      headers: { "x-internal-key": KEY },
    });
    const crossTenant = await app.inject({
      method: "GET",
      url: route(foreignDraft.id, firstTenant.id),
      headers: { "x-internal-key": KEY },
    });
    assert.equal(own.statusCode, 404);
    assert.equal(crossTenant.statusCode, 404);
    assert.equal(own.json().degradedReason, "no_published_version");
    assert.equal(crossTenant.json().degradedReason, "no_published_version");
    assert.deepEqual(own.json().excerpts, []);
    assert.deepEqual(crossTenant.json().excerpts, []);
  },
);

test(
  "internal curriculum material: non-clean scans and missing anchors retain method and vocabulary excerpts",
  { skip: SKIP },
  async () => {
    const { app, db, schema } = await bootstrap();
    const [tenant] = await db.insert(schema.tenants).values({ name: `material-scan-${RUN}`, type: "B2C_FAMILY" }).returning();
    const [teacher] = await db
      .insert(schema.users)
      .values({ tenantId: tenant.id, name: "Scan Teacher", role: "TEACHER", email: `scan-${RUN}@test.local` } as any)
      .returning();
    const [source] = await db
      .insert(schema.curriculumSources)
      .values({
        tenantId: tenant.id,
        authorityType: "classroom_teacher",
        authorityName: "Scan Teacher",
        authorityRef: teacher.id,
        sourceType: "teacher_upload",
        createdBy: teacher.id,
      } as any)
      .returning();
    const addDocument = async (suffix: string, malwareScanStatus: string) =>
      (
        await db
          .insert(schema.curriculumDocuments)
          .values({
            sourceId: source.id,
            tenantId: tenant.id,
            storageKey: `material/${RUN}/${suffix}.txt`,
            originalFileName: `${suffix}.txt`,
            mimeType: "text/plain",
            sha256: "b".repeat(64),
            uploadedBy: teacher.id,
            malwareScanStatus,
            extractionStatus: "extracted",
            extractedText: "Unit contents that must not be exposed until anchored and clean.",
          } as any)
          .returning()
      )[0];
    const addVersion = async (documentId: string, suffix: string, sourceAnchor: unknown) => {
      const [version] = await db
        .insert(schema.curriculumVersions)
        .values({
          sourceId: source.id,
          tenantId: tenant.id,
          documentId,
          title: suffix,
          subject: "math",
          status: "PUBLISHED",
          createdBy: teacher.id,
        } as any)
        .returning();
      const [unit] = await db
        .insert(schema.curriculumVersionUnits)
        .values({
          versionId: version.id,
          orderIndex: 0,
          title: suffix,
          sourceAnchor,
          teacherConstraints: ["Use a ratio table"],
          vocabulary: ["ratio"],
        } as any)
        .returning();
      return unit;
    };
    const pendingDocument = await addDocument("pending", "pending");
    const pendingUnit = await addVersion(pendingDocument.id, "Pending scan", {
      label: "Unit",
      page: 1,
      charStart: 0,
      charEnd: 20,
    });
    const cleanDocument = await addDocument("no-anchor", "clean");
    const noAnchorUnit = await addVersion(cleanDocument.id, "No anchor", {});

    const pending = await app.inject({
      method: "GET",
      url: route(pendingUnit.id, tenant.id),
      headers: { "x-internal-key": KEY },
    });
    assert.equal(pending.statusCode, 200);
    assert.equal(pending.json().degradedReason, "scan_pending");
    assert.ok(pending.json().excerpts.some((excerpt: any) => excerpt.kind === "method"));
    assert.ok(pending.json().excerpts.some((excerpt: any) => excerpt.kind === "vocabulary"));
    assert.ok(
      pending.json().excerpts.every(
        (excerpt: any) => !["passage", "worked_example", "practice_item"].includes(excerpt.kind),
      ),
    );

    const noAnchor = await app.inject({
      method: "GET",
      url: route(noAnchorUnit.id, tenant.id),
      headers: { "x-internal-key": KEY },
    });
    assert.equal(noAnchor.statusCode, 200);
    assert.equal(noAnchor.json().degradedReason, "no_anchors");
    assert.ok(noAnchor.json().excerpts.some((excerpt: any) => excerpt.kind === "method"));
    assert.ok(noAnchor.json().excerpts.some((excerpt: any) => excerpt.kind === "vocabulary"));
    assert.ok(
      noAnchor.json().excerpts.every(
        (excerpt: any) => !["passage", "worked_example", "practice_item"].includes(excerpt.kind),
      ),
    );
    assert.ok(
      noAnchor.json().excerpts.every(
        (excerpt: any) =>
          excerpt.anchor.documentId === cleanDocument.id &&
          excerpt.anchor.page === null &&
          excerpt.anchor.section === noAnchorUnit.title,
      ),
    );
  },
);
