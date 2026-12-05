import test from "node:test";
import assert from "node:assert/strict";
import { isTeacherLearnerScopeTenantAllowed } from "../src/routes/curriculum-workspace.js";
import { CURRICULUM_ACCEPTED_FORMATS_MESSAGE, validateCurriculumFile } from "../src/lib/curriculum-storage.js";
import { extractSyllabusText } from "../src/lib/syllabus-alignment.js";
import {
  CURRICULUM_HANDOFF_FIXTURE_FILENAME,
  curriculumFixtureHandoffDocx,
  curriculumFixtureSource,
} from "../../../scripts/ops/staging-fixture-controller-core.mts";

const TEACHER_TENANT = "11111111-1111-4111-8111-111111111111";
const FAMILY_TENANT = "22222222-2222-4222-8222-222222222222";

test("isTeacherLearnerScopeTenantAllowed: parent_invited_teacher may publish across tenants", () => {
  assert.equal(isTeacherLearnerScopeTenantAllowed("parent_invited_teacher", TEACHER_TENANT, FAMILY_TENANT), true);
  assert.equal(isTeacherLearnerScopeTenantAllowed("parent_invited_teacher", TEACHER_TENANT, TEACHER_TENANT), true);
});

test("isTeacherLearnerScopeTenantAllowed: district_teacher remains strictly same-tenant", () => {
  assert.equal(isTeacherLearnerScopeTenantAllowed("district_teacher", TEACHER_TENANT, TEACHER_TENANT), true);
  assert.equal(isTeacherLearnerScopeTenantAllowed("district_teacher", TEACHER_TENANT, FAMILY_TENANT), false);
  assert.equal(isTeacherLearnerScopeTenantAllowed("district_teacher", TEACHER_TENANT, null), false);
});

test("isTeacherLearnerScopeTenantAllowed: unknown relationship stays strictly same-tenant", () => {
  assert.equal(isTeacherLearnerScopeTenantAllowed(undefined, TEACHER_TENANT, FAMILY_TENANT), false);
  assert.equal(isTeacherLearnerScopeTenantAllowed(undefined, TEACHER_TENANT, TEACHER_TENANT), true);
});

test("curriculumFixtureHandoffDocx passes file validation and extracts authored text plus one omitted embedded image", async () => {
  const title = "E2E test-ns curriculum handoff android";
  const docx = curriculumFixtureHandoffDocx(title);
  const mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

  const validation = validateCurriculumFile(CURRICULUM_HANDOFF_FIXTURE_FILENAME, mime, docx);
  assert.deepEqual(validation, { ok: true, ext: ".docx" });
  assert.deepEqual(validateCurriculumFile("legacy.doc", "application/msword", Buffer.from([0xd0, 0xcf, 0x11, 0xe0])), {
    ok: false,
    code: "unsupported_type",
  });
  assert.match(CURRICULUM_ACCEPTED_FORMATS_MESSAGE, /DOCX/);
  assert.match(CURRICULUM_ACCEPTED_FORMATS_MESSAGE, /Legacy \.doc files are not supported/);

  const extracted = await extractSyllabusText(docx, mime, CURRICULUM_HANDOFF_FIXTURE_FILENAME);
  assert.equal(extracted.status, "partial");
  assert.equal(extracted.origin, "text");
  assert.equal(extracted.bodyText, curriculumFixtureSource(title).trim());
  assert.deepEqual(extracted.omitted, [{ label: "Embedded images (1)", reason: "images_not_read" }]);
});
