import assert from "node:assert/strict";
import test from "node:test";
import { createHash, randomUUID } from "node:crypto";
import { advanceFamilyDeletion } from "../src/services/family-deletion-queue.js";
import { createDb } from "@aivo/db";
import {
  GetObjectCommand,
  GetBucketVersioningCommand,
  PutObjectCommand,
  DeleteObjectCommand,
  ListObjectVersionsCommand,
  S3Client,
} from "@aws-sdk/client-s3";

// Start the real services on loopback against a freshly migrated family_live DB and
// a version-enabled IEP document bucket. Supply the fixture operator's B2C tenant,
// access token and a current TOTP. Leave the external model owner unconfirmed.
// This test creates its own sibling accounts, content, history and elapsed request.
function required(name: string): string {
  const value = process.env[name];
  assert.ok(value, name + " is required");
  return value;
}

function loopback(name: string): URL {
  const url = new URL(required(name));
  assert.ok(["127.0.0.1", "[::1]", "localhost"].includes(url.hostname), name + " must be loopback");
  return url;
}

test(
  "a stepped-up family DSAR erases scoped records and object versions across live owners",
  {
    skip: process.env.AIVO_FAMILY_ERASURE_LIVE_TEST !== "1",
    timeout: 120_000,
  },
  async (t) => {
    const database = loopback("AIVO_DELETION_TEST_DB");
    assert.match(database.pathname, /^\/family_live(?:_[a-z0-9]+)?$/);
    const governance = loopback("GOVERNANCE_SVC_URL");
    const identity = loopback("IDENTITY_SVC_URL");
    const endpoint = loopback("IEP_DOCS_S3_ENDPOINT");
    const bucket = required("IEP_DOCS_S3_BUCKET");
    const access = required("AIVO_ERASURE_TEST_OPERATOR_TOKEN");
    const code = required("AIVO_ERASURE_TEST_TOTP");
    const tenantId = required("AIVO_ERASURE_TEST_TENANT_ID");
    loopback("BILLING_SVC_URL");
    const databaseClient = createDb(database.href, { max: 4 });
    const db = databaseClient.$client;
    const requestId = randomUUID(),
      guardian = randomUUID(),
      childId = randomUUID(),
      sibling = randomUUID();
    const s3 = new S3Client({
      endpoint: endpoint.href,
      region: "us-east-1",
      forcePathStyle: true,
    });
    t.after(async () => {
      s3.destroy();
      await db.end();
    });

    async function post(base: URL, path: string, body: object = {}, grant?: string) {
      const response = await fetch(new URL(path, base), {
        method: "POST",
        redirect: "error",
        headers: {
          authorization: "Bearer " + access,
          "content-type": "application/json",
          ...(grant ? { "x-step-up-token": grant } : {}),
        },
        body: JSON.stringify(body),
      });
      const data = (await response.json()) as {
        factor?: string;
        challengeToken?: string;
        stepUpToken?: string;
        failedServices?: string[];
      };
      return { status: response.status, data };
    }
    async function versions(key: string) {
      const result = await s3.send(new ListObjectVersionsCommand({ Bucket: bucket, Prefix: key }));
      assert.ok(
        !result.IsTruncated,
        "expected one synthetic document with a bounded version history",
      );
      return {
        versions: (result.Versions ?? [])
          .filter((v) => v.Key === key)
          .map((v) => v.VersionId)
          .sort(),
        markers: (result.DeleteMarkers ?? [])
          .filter((v) => v.Key === key)
          .map((v) => v.VersionId)
          .sort(),
      };
    }
    async function contents(key: string) {
      const object = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
      assert.ok(object.Body);
      return object.Body.transformToByteArray();
    }

    const [family] = await db`SELECT id FROM tenants WHERE id=${tenantId} AND type='B2C_FAMILY'`;
    assert.ok(family, "fixture operator needs a B2C family tenant");
    const eligible = await db`SELECT id FROM account_deletion_requests
      WHERE scope IN ('learner','account') AND status IN ('pending','held','processing')
        AND requested_at+interval '30 days' <= now() AND next_check_at <= now() LIMIT 1`;
    assert.equal(eligible.length, 0, "start from a fresh fixture with no eligible work");
    assert.equal(
      (await s3.send(new GetBucketVersioningCommand({ Bucket: bucket }))).Status,
      "Enabled",
    );
    await db`INSERT INTO users(id,tenant_id,name,role,email,email_verified)
      VALUES(${guardian},${tenantId},'Fixture guardian','PARENT',${guardian + "@fixture.invalid"},true)`;
    for (const learner of [childId, sibling]) {
      const login = randomUUID(),
        document = randomUUID(),
        draft = randomUUID();
      await db`INSERT INTO users(id,tenant_id,name,role,email,email_verified)
        VALUES(${login},${tenantId},'Fixture learner','LEARNER',${login + "@fixture.invalid"},true)`;
      await db`INSERT INTO learners(id,tenant_id,user_id,parent_id,name)
        VALUES(${learner},${tenantId},${login},${guardian},'Fixture learner')`;
      const key = `iep-documents/${tenantId}/${document}`;
      const body = Buffer.from("Synthetic document " + document);
      await s3.send(
        new PutObjectCommand({ Bucket: bucket, Key: key, Body: "First synthetic revision" }),
      );
      await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
      await s3.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body }));
      await db`INSERT INTO iep_source_documents
        (id,tenant_id,learner_id,uploaded_by,file_name,mime_type,size_bytes,sha256,storage_key,scan_status,extraction_status,retention_mode)
        VALUES(${document},${tenantId},${learner},${guardian},'fixture.txt','text/plain',
        ${body.length},${createHash("sha256").update(body).digest("hex")},${key},'clean','complete','retain_30d')`;
      await db`INSERT INTO sped_family_drafts(id,tenant_id,learner_id,owner_person_id,title,body,client_draft_id)
        VALUES(${draft},${tenantId},${learner},${guardian},'Fixture draft','Private family note',${draft})`;
      for (const scope of learner === childId
        ? ["family_b2c", "school_governed"]
        : ["family_b2c"]) {
        const recommendation = randomUUID();
        await db`INSERT INTO profile_recommendations_v2(id,tenant_id,learner_id,type,title,parent_summary,confidence,decision_scope)
          VALUES(${recommendation},${tenantId},${learner},'adjust','Fixture plan','Fixture summary',0.8,${scope})`;
        await db`INSERT INTO profile_recommendation_snapshots(recommendation_id,learner_id) VALUES(${recommendation},${learner})`;
      }
    }
    await db.begin(async (tx) => {
      await tx`INSERT INTO account_deletion_requests(id,user_id,tenant_id,learner_id,scope,requested_at)
        VALUES(${requestId},${guardian},${tenantId},${childId},'learner',now()-interval '31 days')`;
      await tx`INSERT INTO family_deletion_subjects(request_id,subject_id,subject_type) VALUES(${requestId},${childId},'learner')`;
    });
    assert.equal(await advanceFamilyDeletion(databaseClient), true);
    const [subject] = await db`
    SELECT s.dsar_id AS dsar, q.tenant_id AS tenant, q.learner_id AS child, q.billing_receipt
      FROM family_deletion_subjects s
      JOIN account_deletion_requests q ON q.id=s.request_id AND q.learner_id=s.subject_id
      JOIN tenants t ON t.id=q.tenant_id AND t.type='B2C_FAMILY'
      JOIN users u ON u.id=q.user_id AND u.tenant_id=t.id AND u.email LIKE '%@fixture.invalid'
      JOIN learners a ON a.id=q.learner_id AND a.parent_id=u.id AND a.tenant_id=t.id
      JOIN learners b ON b.id=${sibling} AND b.id<>a.id AND b.parent_id=u.id AND b.tenant_id=t.id
     WHERE q.id=${requestId} AND q.scope='learner' AND s.dsar_id IS NOT NULL`;
    assert.ok(subject, "expected a worker-enrolled synthetic same-household request");
    assert.equal(subject.billing_receipt?.status, "no_subscription");
    const { dsar, tenant, child } = subject;
    async function state(id: string) {
      const documents =
        await db`SELECT storage_key FROM iep_source_documents WHERE tenant_id=${tenant} AND learner_id=${id} ORDER BY storage_key`;
      const drafts =
        await db`SELECT id FROM sped_family_drafts WHERE tenant_id=${tenant} AND learner_id=${id} ORDER BY id`;
      const recommendations = await db`
      SELECT r.id,r.decision_scope AS scope,s.recommendation_id AS snapshot
        FROM profile_recommendations_v2 r LEFT JOIN profile_recommendation_snapshots s ON s.recommendation_id=r.id
       WHERE r.tenant_id=${tenant} AND r.learner_id=${id} ORDER BY r.id,s.recommendation_id`;
      return {
        documents: documents.map((r) => String(r.storage_key)),
        drafts: drafts.map((r) => r.id),
        recommendations: recommendations.map((r) => ({
          id: r.id,
          scope: r.scope,
          snapshot: r.snapshot,
        })),
      };
    }

    const before = await state(child);
    const siblingBefore = await state(sibling);
    for (const person of [before, siblingBefore]) {
      assert.equal(person.documents.length, 1);
      assert.ok(person.drafts.length > 0);
      assert.ok(person.recommendations.some((r) => r.scope === "family_b2c" && r.snapshot));
    }
    const retained = before.recommendations.filter((r) => r.scope === "school_governed");
    assert.ok(retained.some((r) => r.snapshot));
    const childKey = before.documents[0]!;
    const siblingKey = siblingBefore.documents[0]!;
    const [childHistory, siblingHistory, siblingBody] = await Promise.all([
      versions(childKey),
      versions(siblingKey),
      contents(siblingKey),
    ]);
    for (const history of [childHistory, siblingHistory]) {
      assert.ok(history.versions.length >= 2 && history.markers.length > 0);
    }

    const path = "/dsar/" + dsar + "/";
    assert.equal((await post(governance, path + "verify-identity")).status, 200);
    assert.equal((await post(governance, path + "approve")).status, 200);
    assert.equal((await post(governance, path + "fulfill")).status, 403);
    const challenge = await post(identity, "/api/auth/step-up/initiate", {
      scope: "data:erase",
      factor: "totp",
    });
    assert.equal(challenge.status, 200);
    assert.equal(challenge.data.factor, "totp");
    assert.ok(challenge.data.challengeToken);
    const answer = await post(identity, "/api/auth/step-up/verify", {
      challengeToken: challenge.data.challengeToken,
      totpCode: code,
    });
    assert.equal(answer.status, 200);
    assert.ok(answer.data.stepUpToken);
    const result = await post(governance, path + "fulfill", {}, answer.data.stepUpToken);
    assert.equal(result.status, 502);
    assert.ok(Array.isArray(result.data.failedServices));
    assert.ok(result.data.failedServices.includes("external-model-processors"));

    const [record] =
      await db`SELECT owner_receipts FROM family_deletion_subjects WHERE dsar_id=${dsar}`;
    const receipts = record?.owner_receipts as Array<{
      service: string;
      ok: boolean;
      counts: Record<string, number>;
    }>;
    for (const [owner, counter] of [
      ["assessment-svc", "iep_source_documents"],
      ["iep-svc", "sped_family_drafts"],
      ["recommendation-svc", "profile_recommendations_v2"],
    ] as const) {
      assert.ok(
        receipts.some((r) => r.service === owner && r.ok && (r.counts[counter] ?? 0) > 0),
        owner,
      );
    }
    t.diagnostic(
      "Confirmed owners: " +
        receipts
          .filter((r) => r.ok)
          .map((r) => r.service)
          .join(", "),
    );
    t.diagnostic("Pending owners: " + result.data.failedServices.join(", "));
    assert.deepEqual(await state(child), {
      documents: [],
      drafts: [],
      recommendations: retained,
    });
    const removedIds = before.recommendations
      .filter((r) => r.scope === "family_b2c")
      .map((r) => r.id);
    const [orphans] =
      await db`SELECT count(*)::int AS n FROM profile_recommendation_snapshots WHERE recommendation_id IN ${db(removedIds)}`;
    assert.equal(orphans?.n, 0);
    assert.deepEqual(await state(sibling), siblingBefore);
    assert.deepEqual(await versions(childKey), { versions: [], markers: [] });
    assert.deepEqual(await versions(siblingKey), siblingHistory);
    assert.deepEqual(await contents(siblingKey), siblingBody);
    const [identityReceipt] =
      await db`SELECT count(*)::int AS n FROM family_identity_erasure_receipts WHERE dsar_id=${dsar}`;
    assert.equal(identityReceipt?.n, 0);
  },
);
