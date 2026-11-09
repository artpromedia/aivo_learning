/**
 * BX08 — brain-svc `curriculum-context` payloads for one teacher-assigned
 * grade-5 math learner (delivery level 3) on three days, in the shapes the
 * resolver emits (`services/curriculum_resolver.py`):
 *
 *   - SCHOOL_DAY: the class's current published unit.
 *   - TEACHER_SYLLABUS_BREAK: a break previewing the teacher's own next unit
 *     (`nextTermSource: "teacher_syllabus"`, still `published` with the
 *     preview unit's pins).
 *   - SKILL_GRAPH_BREAK: a break with no next-term syllabus, so the preview
 *     is catalogue content at band 4 (`nextTermSource: "skill_graph"`). The
 *     context keeps the CURRENT assignment (course, authority, provenance
 *     assignmentId) but pins no version: `sourceStatus` is
 *     `standards_catalogue` and `curriculumVersionId` is null.
 */

export const LEARNER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
export const CURRENT_VERSION_ID = "12121212-1212-4212-8212-121212121212";
export const NEXT_VERSION_ID = "13131313-1313-4313-8313-131313131313";
export const CURRENT_ASSIGNMENT_ID = "14141414-1414-4414-8414-141414141414";
export const NEXT_ASSIGNMENT_ID = "15151515-1515-4515-8515-151515151515";
export const CURRENT_UNIT_ID = "16161616-1616-4616-8616-161616161616";
export const NEXT_UNIT_ID = "17171717-1717-4717-8717-171717171717";
export const CURRENT_OBJECTIVE_ID = "18181818-1818-4818-8818-181818181818";
export const NEXT_OBJECTIVE_ID = "19191919-1919-4919-8919-191919191919";

/** The class's course and its teacher — never named on a skill-graph break day. */
export const CLASS_COURSE_NAME = "Ms. Rivera's 5th Grade Math";
export const CLASS_AUTHORITY = "Ms. Rivera";
export const CURRENT_UNIT = "Unit 3: Volume";
export const NEXT_UNIT = "Unit 4: Decimal Operations";
export const PREVIEW_SKILLS = [
  "Multiply multi-digit whole numbers",
  "Divide four-digit numbers by one-digit divisors",
];

const base = {
  learnerId: LEARNER_ID,
  subject: "math",
  schoolingMode: "in_school",
  curriculumSource: "teacher_uploaded_plan",
  curriculumSourceTier: "teacher",
  curriculumSourceId: "teacher-src-1",
  sourceAuthority: CLASS_AUTHORITY,
  framework: "Common Core State Standards",
  gradeLevel: "5",
  academicYear: "2026-2027",
  termNumber: 1,
  fallbackUsed: false,
  degradationReason: null,
  resolutionState: "resolved",
};

export const SCHOOL_DAY_CONTEXT = {
  ...base,
  deliveryMode: "school_sync",
  curriculumVersionId: CURRENT_VERSION_ID,
  sourceStatus: "published",
  course: { id: CURRENT_VERSION_ID, code: "MATH-5", name: CLASS_COURSE_NAME },
  calendarState: "in_term",
  activeUnit: CURRENT_UNIT,
  activeUnitId: CURRENT_UNIT_ID,
  objectives: ["Find the volume of a rectangular prism"],
  objectiveDetails: [
    {
      id: CURRENT_OBJECTIVE_ID,
      text: "Find the volume of a rectangular prism",
      requirement: "required",
      standardCodes: ["5.MD.C.5"],
    },
  ],
  standards: ["5.MD.C.5"],
  breakTarget: null,
  provenance: {
    curriculumSource: "teacher_uploaded_plan",
    curriculumVersionId: CURRENT_VERSION_ID,
    assignmentId: CURRENT_ASSIGNMENT_ID,
    unitId: CURRENT_UNIT_ID,
    objectiveIds: [CURRENT_OBJECTIVE_ID],
    unit: CURRENT_UNIT,
    gradeLevel: "5",
  },
};

const breakBlock = {
  mode: "holiday_prep",
  subject: "math",
  breakId: "brk-winter",
  breakName: "Winter Break",
  breakKind: "winter",
  breakStart: "2026-12-21",
  breakEnd: "2027-01-01",
  firstSchoolDay: "2027-01-04",
  timezone: "America/Chicago",
  previewBand: "4",
  deliveryLevel: "3",
  enrolledGrade: "5",
  capped: false,
  basis: "delivery_level",
  reviewTopics: [],
  reviewStandards: [],
  summerBridgeOptIn: false,
};

export const TEACHER_SYLLABUS_BREAK_CONTEXT = {
  ...base,
  deliveryMode: "holiday_prep",
  curriculumVersionId: NEXT_VERSION_ID,
  sourceStatus: "published",
  course: { id: NEXT_VERSION_ID, code: "MATH-5", name: CLASS_COURSE_NAME },
  calendarState: "holiday",
  activeUnit: NEXT_UNIT,
  activeUnitId: NEXT_UNIT_ID,
  objectives: ["Add and subtract decimals to hundredths"],
  objectiveDetails: [
    {
      id: NEXT_OBJECTIVE_ID,
      text: "Add and subtract decimals to hundredths",
      requirement: "required",
      standardCodes: ["5.NBT.B.7"],
    },
  ],
  standards: ["5.NBT.B.7"],
  breakTarget: {
    ...breakBlock,
    nextTermSource: "teacher_syllabus",
    curriculumVersionId: NEXT_VERSION_ID,
    assignmentId: NEXT_ASSIGNMENT_ID,
    unitId: NEXT_UNIT_ID,
    unitTitle: NEXT_UNIT,
    objectives: [
      {
        id: NEXT_OBJECTIVE_ID,
        text: "Add and subtract decimals to hundredths",
        standardCodes: ["5.NBT.B.7"],
        focusStandardCodes: ["5.NBT.B.7"],
        skillRefs: [],
        mappingStatus: null,
      },
    ],
    standards: ["5.NBT.B.7"],
    focusStandardCodes: ["5.NBT.B.7"],
    skillRefs: [],
  },
  provenance: {
    curriculumSource: "teacher_uploaded_plan",
    curriculumVersionId: NEXT_VERSION_ID,
    assignmentId: NEXT_ASSIGNMENT_ID,
    unitId: NEXT_UNIT_ID,
    objectiveIds: [NEXT_OBJECTIVE_ID],
    unit: NEXT_UNIT,
    gradeLevel: "5",
  },
};

export const SKILL_GRAPH_BREAK_CONTEXT = {
  ...base,
  deliveryMode: "holiday_prep",
  // The live assignment stays in provenance; no version is pinned.
  curriculumVersionId: null,
  sourceStatus: "standards_catalogue",
  course: { id: null, code: "MATH-5", name: CLASS_COURSE_NAME },
  calendarState: "holiday",
  activeUnit: null,
  activeUnitId: null,
  objectives: [...PREVIEW_SKILLS],
  objectiveDetails: [],
  standards: ["4.NBT.B.5", "4.NBT.B.6"],
  breakTarget: {
    ...breakBlock,
    nextTermSource: "skill_graph",
    curriculumVersionId: null,
    assignmentId: null,
    unitId: null,
    unitTitle: null,
    objectives: PREVIEW_SKILLS.map((text, i) => ({
      id: null,
      text,
      standardCodes: [i === 0 ? "4.NBT.B.5" : "4.NBT.B.6"],
      focusStandardCodes: [i === 0 ? "4.NBT.B.5" : "4.NBT.B.6"],
      skillRefs: [],
      mappingStatus: null,
    })),
    standards: ["4.NBT.B.5", "4.NBT.B.6"],
    focusStandardCodes: ["4.NBT.B.5", "4.NBT.B.6"],
    skillRefs: [],
  },
  provenance: {
    curriculumSource: "teacher_uploaded_plan",
    curriculumVersionId: null,
    assignmentId: CURRENT_ASSIGNMENT_ID,
    unitId: null,
    objectiveIds: [],
    unit: null,
    gradeLevel: "5",
  },
};
