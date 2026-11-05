/**
 * Seed — realistic RAW data for the demo tenant. Services compute the derived/analytics fields
 * (CBM trend, service delivery %, proposal agreement, completeness) from this, so the surfaces
 * render real computed output, not echoed fixtures. Learner ids match the frontend roster
 * (liam/maya/…) so existing navigation resolves to live data.
 */
import { eq, sql } from "drizzle-orm";
import type { Db } from "./client";
import * as s from "./schema";
import { DEFAULT_TENANT_ID as T } from "../core/rbac";
import { appendAudit } from "../core/audit";
import { hashEnrollToken, policyChecksum, PolicyConfig } from "../services/devices/policy";

const daysFromNow = (d: number) => new Date(Date.now() + d * 86_400_000);

/**
 * SEC-3 (red team 2026-11-04): demo data is written only in an EXPLICITLY
 * local environment — NODE_ENV "development"/"test" (and AIVO_DEPLOY_ENV, if
 * set, also "development"/"test"). Anything else, including an unset
 * NODE_ENV, refuses before a single row is written. client.ts shouldSeedDemo
 * applies the same rule, so this throw is the backstop for direct callers.
 */
export function demoSeedAllowed(env: Record<string, string | undefined> = process.env): boolean {
  const local = new Set(["development", "test"]);
  const deploy = (env.AIVO_DEPLOY_ENV ?? "").trim();
  return local.has((env.NODE_ENV ?? "").trim()) && (deploy === "" || local.has(deploy));
}

function assertDemoSeedAllowed(): void {
  if (!demoSeedAllowed()) {
    throw new Error(
      "web demo seed refused: NODE_ENV (and AIVO_DEPLOY_ENV when set) must be \"development\" or \"test\"",
    );
  }
}

export async function seedIfEmpty(db: Db): Promise<void> {
  assertDemoSeedAllowed();
  const existing = await db.select({ id: s.tenants.id }).from(s.tenants).where(sql`${s.tenants.id} = ${T}`);
  if (existing.length === 0) await seed(db);
  // Blog seeds independently so it also populates databases created before the blog table existed.
  await seedBlogIfEmpty(db);
}

const STARTER_POSTS: { emoji: string; tag: string; title: string; excerpt: string; readMinutes: number; body: string }[] = [
  {
    emoji: "🌙", tag: "Routines", title: "Calmer evenings: turning homework battles into wins", readMinutes: 6,
    excerpt: "Small, sensory-friendly routines that lower the temperature at the kitchen table.",
    body: "Homework time can be the hardest part of the day. The goal isn't more pressure — it's a calmer, more predictable rhythm that helps a child feel safe enough to focus.\n\n## Start with the nervous system\n\nBefore any worksheet, give the body a moment to settle. A short movement break, a glass of water, or two minutes of quiet can do more than another reminder.\n\n- Keep the workspace low-stimulation: soft light, few objects, no background TV.\n- Offer a visual schedule so the child knows what's coming and when it ends.\n- Name the finish line: \"two problems, then a break.\"\n\n## Let AIVO carry the pace\n\nWhen lessons are matched to a child's own level, there's no race to keep up with. AIVO softens the challenge and revisits a skill when answers show it's needed — so the evening stays about progress, not pressure.\n\n> Calm first, content second. A regulated child can learn almost anything.",
  },
  {
    emoji: "📋", tag: "IEP", title: "Reading your child's IEP without the overwhelm", readMinutes: 8,
    excerpt: "A parent-friendly walk through goals, accommodations, and what to ask.",
    body: "An IEP can look like a wall of acronyms. Here's a plain-language way to read it, one section at a time.\n\n## The parts that matter most\n\n1. **Present levels** — where your child is right now, in their strengths and their challenges.\n2. **Goals** — measurable targets for the year, with how progress is checked.\n3. **Accommodations** — the supports that help your child show what they know.\n\n## Questions worth asking\n\n- How will we know this goal is working — and how often will we check?\n- Which accommodations carry over to home and to testing?\n- What happens if progress stalls?\n\nAIVO maps learning to these same goals, so the progress you see at home lines up with the plan at school.",
  },
  {
    emoji: "🫧", tag: "Sensory", title: "Why breaks aren't a distraction — they're the strategy", readMinutes: 5,
    excerpt: "Short, intentional breaks help neurodiverse learners focus longer, not less.",
    body: "It can feel counterintuitive: how can stopping help a child get more done? But for many neurodiverse learners, well-timed breaks are what make sustained attention possible.\n\n## Focus is a budget\n\nAttention isn't infinite. A short reset before the tank is empty protects the next stretch of work.\n\n- Watch for the early signs — fidgeting, sighing, re-reading the same line.\n- Offer a break *before* frustration peaks, not after a meltdown.\n- Keep breaks predictable and bounded, so returning is easy.\n\nAIVO builds breaks into the rhythm of a session and eases the challenge when answers show a learner is struggling, so the pace fits the child instead of the clock.",
  },
  {
    emoji: "🧬", tag: "Product", title: "What a Virtual Brain actually does", readMinutes: 4,
    excerpt: "A look under the hood at the private model that personalizes every AIVO session.",
    body: "Every AIVO learner has a Virtual Brain — a private model of how they learn best. Here's what that means in practice.\n\n## A living profile\n\nThe Virtual Brain captures pace, preferred modalities, and sensory comfort. It's built from a short assessment and a gentle baseline, and it updates as the learner works.\n\n## How tutors use it\n\nAIVO's 14 tutors teach *to* the Virtual Brain. Lessons are matched to the level a child's baseline measured in each subject, difficulty adjusts from their answers, and sensory settings shape every screen. When a child is ready for a higher level, the change waits for a parent's approval.\n\nAnd it stays private: learner data is never sold or used to train third-party AI models.",
  },
];

/** Seed starter blog posts. Idempotent: runs once when the blog table is empty. */
export async function seedBlogIfEmpty(db: Db): Promise<void> {
  const existing = await db.select({ id: s.blogPosts.id }).from(s.blogPosts).limit(1);
  if (existing.length > 0) return;
  const now = Date.now();
  const slug = (str: string) => str.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
  await db.insert(s.blogPosts).values(
    STARTER_POSTS.map((p, i) => ({
      tenantId: T,
      slug: slug(p.title),
      title: p.title,
      excerpt: p.excerpt,
      body: p.body,
      tag: p.tag,
      emoji: p.emoji,
      authorName: "AIVO Team",
      status: "published",
      readMinutes: p.readMinutes,
      publishedAt: new Date(now - i * 5 * 86_400_000),
    })),
  );
}

export async function seed(db: Db): Promise<void> {
  assertDemoSeedAllowed();
  await db.insert(s.tenants).values({ id: T, name: "Oakland Unified", type: "district", plan: "district" });

  // people (signers / providers)
  await db.insert(s.people).values([
    { id: "ppl-sarah", tenantId: T, name: "Sarah Hill", email: "sarah.hill@example.com", role: "parent", avatarColor: "#10B981" },
    { id: "ppl-lee", tenantId: T, name: "Grandma Lee", email: "lee.family@email.com", role: "caregiver", avatarColor: "#6366F1" },
    { id: "ppl-alvarez", tenantId: T, name: "Ms. Alvarez", email: "alvarez@oakland.k12", role: "teacher", avatarColor: "#0D9488" },
    { id: "ppl-reyes", tenantId: T, name: "D. Reyes, SLP", email: "d.reyes@therapy.co", role: "therapist", avatarColor: "#BE185D" },
    { id: "ppl-obi", tenantId: T, name: "K. Obi, OT", email: "k.obi@therapy.co", role: "therapist", avatarColor: "#0EA5E9" },
    { id: "ppl-okafor", tenantId: T, name: "J. Okafor", email: "okafor@oakland.k12", role: "district_admin", avatarColor: "#7C3AED" },
    { id: "ppl-grant", tenantId: T, name: "Principal Grant", email: "grant@oakland.k12", role: "school_admin", avatarColor: "#F59E0B" },
  ]);

  // learners (ids match the frontend roster fixtures)
  // Both the legacy person ids AND the sign-in user ids (ppl-*) guard the
  // demo learners: assertCanReadLearner matches guardianIds against the
  // SESSION actor id, so the seeded parent (ppl-sarah) / caregiver (ppl-lee)
  // must appear here for read-scoped dashboard reads (and black-box e2e).
  const guardians = ["sarah", "grandma-lee", "ppl-sarah", "ppl-lee"];
  await db.insert(s.learners).values([
    { id: "liam", tenantId: T, firstName: "Liam", lastName: "Hill", grade: "Grade 3", caseManager: "Ms. Alvarez", functioningLevel: "SUPPORTED", avatarColor: "#0D9488", guardianIds: guardians },
    // Stored languages so "Auto" on the Stage demonstrates per-learner language
    // (German was only the example). The default learner sign-in is "noah" (es).
    { id: "maya", tenantId: T, firstName: "Maya", lastName: "Chen", grade: "Grade 3", caseManager: "Ms. Alvarez", functioningLevel: "SUPPORTED", avatarColor: "#7C3AED", guardianIds: guardians, preferredLanguage: "fr" },
    { id: "ava", tenantId: T, firstName: "Ava", lastName: "Singh", grade: "Grade 2", caseManager: "Ms. Alvarez", functioningLevel: "LOW_VERBAL", avatarColor: "#EC4899", guardianIds: guardians, preferredLanguage: "ar" },
    // Zoe stays K-2: she is the one Premium learner, so Echo's workbench e2e
    // coverage (W2 a11y + goldens) runs through her, and Echo's authored
    // catalogue is K-2 content — the B23 grade guard honestly refuses it to
    // an older learner (eli keeps the Grade 4 story).
    { id: "zoe", tenantId: T, firstName: "Zoe", lastName: "Diaz", grade: "Grade 2", caseManager: "Ms. Alvarez", functioningLevel: "STANDARD", avatarColor: "#6366F1", guardianIds: guardians, preferredLanguage: "ja" },
    { id: "noah", tenantId: T, firstName: "Noah", lastName: "Park", grade: "Grade 3", caseManager: "", functioningLevel: "STANDARD", avatarColor: "#0EA5E9", guardianIds: guardians, preferredLanguage: "es" },
    { id: "eli", tenantId: T, firstName: "Eli", lastName: "Brooks", grade: "Grade 4", caseManager: "", functioningLevel: "STANDARD", avatarColor: "#F59E0B", guardianIds: guardians, preferredLanguage: "hi" },
    // kai has NO brain_states row and NO learner_baselines row ON PURPOSE: he is the
    // seeded "just enrolled" learner the Adaptive Lesson Shell e2e uses to exercise the
    // missing_brain prepare state (and, once a clone exists, baseline_required). Do not
    // seed brain/baseline data for him.
    { id: "kai", tenantId: T, firstName: "Kai", lastName: "Nguyen", grade: "Grade 3", caseManager: "", functioningLevel: "STANDARD", avatarColor: "#84CC16", guardianIds: guardians },
  ]);

  // Teacher ↔ learner links — Ms. Alvarez's class (Track-1 district enrollment). The
  // scoping spine the teacher roster + invite-parent flows resolve against
  // (teacherCanAccessLearner). noah/eli are unassigned, so they stay out of her caseload.
  await db.insert(s.learnerTeachers).values(
    ["liam", "maya", "ava", "zoe"].map((learnerId) => ({
      tenantId: T,
      learnerId,
      teacherId: "ppl-alvarez",
      status: "ACCEPTED",
      source: "district",
    })),
  );

  // Brain Clone state for liam (approved → may teach)
  await db.insert(s.brainStates).values({
    tenantId: T, learnerId: "liam", version: 1, functioningLevel: "SUPPORTED",
    masteryLevels: { reading: 0.71, math: 0.45, speech: 0.72, sel: 0.6 },
    accommodations: ["extended_time", "text_to_speech", "visual_schedule", "sensory_breaks"],
    activeTutors: ["sage", "nova", "echo", "harmony"],
    sensoryProfile: { pattern: "sound-sensitive", focusWindowMin: 10 },
    approvalStatus: "approved",
    xaiExplanation: { source: "baseline+parent_assessment", reasoning: "Functioning level derived from communication mode + device interaction." },
  });

  // Brain Clones for the rest of the demo roster (approved → teachable), so the
  // learner Stage drives a real, language-aware tutor turn for any signed-in
  // learner (the default learner sign-in is "noah").
  await db.insert(s.brainStates).values(
    [
      { learnerId: "maya", functioningLevel: "SUPPORTED", masteryLevels: { reading: 0.6, math: 0.52, sel: 0.58 } },
      { learnerId: "ava", functioningLevel: "LOW_VERBAL", masteryLevels: { reading: 0.4, sel: 0.55 } },
      { learnerId: "zoe", functioningLevel: "STANDARD", masteryLevels: { math: 0.7, reading: 0.68, science: 0.62 } },
      { learnerId: "noah", functioningLevel: "STANDARD", masteryLevels: { math: 0.55, reading: 0.62, science: 0.5, sel: 0.7 } },
      { learnerId: "eli", functioningLevel: "STANDARD", masteryLevels: { science: 0.6, math: 0.58 } },
    ].map((c) => ({
      tenantId: T, learnerId: c.learnerId, version: 1, functioningLevel: c.functioningLevel,
      masteryLevels: c.masteryLevels, activeTutors: ["nova", "sage", "spark", "harmony"],
      approvalStatus: "approved" as const,
      xaiExplanation: { source: "baseline", reasoning: "Seed demo Brain Clone (approved for the Stage demo)." },
    })),
  );

  // Baseline (discovery-quiz) results — the Adaptive Lesson Shell's baseline gate reads
  // this store (learner_baselines row OR brain_states.source_baseline_id = complete).
  // eli keeps a Brain Clone but NO baseline row on purpose → prepare answers
  // baseline_required for him; kai has neither (missing_brain fires first).
  await db.insert(s.learnerBaselines).values(
    [
      { id: "baseline-liam", learnerId: "liam", score: 4, total: 6 },
      { id: "baseline-maya", learnerId: "maya", score: 4, total: 6 },
      { id: "baseline-ava", learnerId: "ava", score: 3, total: 6 },
      { id: "baseline-zoe", learnerId: "zoe", score: 5, total: 6 },
      { id: "baseline-noah", learnerId: "noah", score: 4, total: 6 },
    ].map((b) => ({ ...b, tenantId: T, responses: [] })),
  );

  // Plan entitlements: zoe's family is on Premium (all tutors unlocked) so the
  // demo tenant carries BOTH consumer stories — liam stays truthfully on Free
  // (his Echo lock is the W1 ask-a-grown-up upgrade path), while zoe exercises
  // every entitled workbench (the W2 goldens capture Echo through her). Same
  // row shape the billing PROVISION consumer upserts on a real activation.
  await db.insert(s.learnerPlanAssignments).values({
    tenantId: T,
    learnerId: "zoe",
    planId: "premium",
    status: "active",
    subscriptionId: "seed-sub-zoe-premium",
    gatewayRef: "seed",
    selectedSubjects: [],
    source: "seed",
    effectiveAt: new Date("2026-01-05T00:00:00Z"),
    canceledAt: null,
  });

  // ---- Living IEP for liam ----
  await db.insert(s.iepProfiles).values({
    id: "iep-liam", tenantId: T, learnerId: "liam", status: "active", lifecycleState: "active", schoolYear: "2025–26",
    reviewDate: daysFromNow(34), reevalDue: "Mar 2028",
    eligibilityPrimary: "Autism (AUT)", eligibilitySecondary: "Speech/Lang (SLI)", signLangs: "EN · ES · ZH",
    lastAutoUpdateAt: new Date(), lastAutoUpdateSource: "live reading session",
  });

  const plaafp = [
    { id: "p1", area: "Reading", icon: "reading", text: "Liam reads CVC words and matches 9/10 letter sounds with calm focus. He decodes single-syllable words but loses stamina past ~6 minutes. Comprehension of main idea is emerging (65% across 8 probes)." },
    { id: "p2", area: "Mathematics", icon: "math", text: "Liam solves addition facts to 10 with 78% accuracy and is fluent with the number line. Subtraction with regrouping is not yet established. Responds well to visual/manipulative supports." },
    { id: "p3", area: "Communication", icon: "speech", text: "Uses 3–4 word phrases; articulation of /r/ and /s/ blends in progress (72% in therapy). Benefits from visual schedules and processing time before responding." },
    { id: "p4", area: "Social / Behavioral", icon: "social", text: "Engages 1:1 and in pairs; transitions are challenging without a warning. Uses a self-regulation strategy when prompted in 4/5 opportunities. No significant behaviors of concern this period." },
  ];
  await db.insert(s.iepPlaafp).values(plaafp.map((p) => ({ ...p, tenantId: T, profileId: "iep-liam" })));
  await db.insert(s.iepPlaafpEvidence).values([
    { tenantId: T, plaafpId: "p1", label: "48 lesson runs" }, { tenantId: T, plaafpId: "p1", label: "8 CBM probes" },
    { tenantId: T, plaafpId: "p2", label: "32 lesson runs" }, { tenantId: T, plaafpId: "p2", label: "6 probes" },
    { tenantId: T, plaafpId: "p3", label: "SLP notes" }, { tenantId: T, plaafpId: "p3", label: "12 sessions" },
    { tenantId: T, plaafpId: "p4", label: "ABC logs" }, { tenantId: T, plaafpId: "p4", label: "Harmony data" },
  ]);

  await db.insert(s.iepGoals).values([
    { id: "g1", tenantId: T, profileId: "iep-liam", learnerId: "liam", domain: "Reading", standard: "CCSS.RF.3.3", statusKind: "on_track", statusLabel: "On track", text: "By May 2026, given a grade-2 passage, Liam will decode multisyllabic words with 80% accuracy across 3 consecutive probes.", pct: 80, baseline: "55%", target: "80%", measure: "CBM oral reading", probesLabel: "12 of 15", objectives: 3 },
    { id: "g2", tenantId: T, profileId: "iep-liam", learnerId: "liam", domain: "Math", standard: "CCSS.3.OA.C.7", statusKind: "monitor", statusLabel: "Monitor", text: "By May 2026, Liam will solve single-digit subtraction with regrouping with 80% accuracy in 4/5 trials.", pct: 45, baseline: "20%", target: "80%", measure: "Work samples", probesLabel: "9 of 20", objectives: 2 },
    { id: "g3", tenantId: T, profileId: "iep-liam", learnerId: "liam", domain: "Speech", standard: "ASHA SLI", statusKind: "on_track", statusLabel: "On track", text: "Liam will produce /r/ and /s/ blends in structured tasks with 80% accuracy across 3 sessions.", pct: 72, baseline: "40%", target: "80%", measure: "Therapy probes", probesLabel: "8 of 12", objectives: 2 },
  ]);

  await db.insert(s.iepAccommodations).values([
    { tenantId: T, profileId: "iep-liam", kind: "accommodation", name: "Extended time (1.5×)", detail: "On assignments and assessments", enabled: true },
    { tenantId: T, profileId: "iep-liam", kind: "accommodation", name: "Text-to-speech / read-aloud", detail: "Non-reading content only", enabled: true },
    { tenantId: T, profileId: "iep-liam", kind: "accommodation", name: "Visual schedule", detail: "Posted + in-app", enabled: true },
    { tenantId: T, profileId: "iep-liam", kind: "accommodation", name: "Frequent sensory breaks", detail: "Every 10–15 minutes", enabled: true },
    { tenantId: T, profileId: "iep-liam", kind: "accommodation", name: "Small-group setting", detail: "For new instruction", enabled: true },
    { tenantId: T, profileId: "iep-liam", kind: "modification", name: "Reduced item count (50%) on assessments" },
    { tenantId: T, profileId: "iep-liam", kind: "modification", name: "Grade 2 reading-level texts for Grade 3 content" },
    { tenantId: T, profileId: "iep-liam", kind: "modification", name: "Alternate SEL curriculum (Harmony track)" },
  ]);

  await db.insert(s.iepServices).values([
    { id: "svc1", tenantId: T, profileId: "iep-liam", name: "Specialized academic instruction", freq: "300 min/wk", setting: "Resource", providerId: "ppl-alvarez", providerName: "Ms. Alvarez", minutesPerWeek: 300, medicaidBillable: false, cptCode: "" },
    { id: "svc2", tenantId: T, profileId: "iep-liam", name: "Speech-language therapy", freq: "60 min/wk", setting: "Pull-out", providerId: "ppl-reyes", providerName: "D. Reyes, SLP", minutesPerWeek: 60, medicaidBillable: true, cptCode: "92507" },
    { id: "svc3", tenantId: T, profileId: "iep-liam", name: "Occupational therapy", freq: "30 min/wk", setting: "Pull-out", providerId: "ppl-obi", providerName: "K. Obi, OT", minutesPerWeek: 30, medicaidBillable: true, cptCode: "97530" },
    { id: "svc4", tenantId: T, profileId: "iep-liam", name: "Counseling (SEL)", freq: "30 min/wk", setting: "Push-in", providerId: "", providerName: "Harmony + staff", minutesPerWeek: 30, medicaidBillable: false, cptCode: "" },
  ]);
  // delivered minutes (planned-vs-delivered): seed 4 recent weeks per service at varying fidelity
  const delivery: (typeof s.iepServiceDelivery.$inferInsert)[] = [];
  const fidelity: Record<string, number> = { svc1: 0.96, svc2: 0.92, svc3: 0.8, svc4: 1.0 };
  const planned: Record<string, number> = { svc1: 300, svc2: 60, svc3: 30, svc4: 30 };
  const cpt: Record<string, string> = { svc1: "", svc2: "92507", svc3: "97530", svc4: "" };
  const medi: Record<string, boolean> = { svc1: false, svc2: true, svc3: true, svc4: false };
  for (const svc of ["svc1", "svc2", "svc3", "svc4"]) {
    for (let w = 1; w <= 4; w++) {
      delivery.push({ tenantId: T, serviceId: svc, deliveredMinutes: Math.round(planned[svc] * fidelity[svc]), deliveredOn: daysFromNow(-7 * w), cptCode: cpt[svc], medicaidClaimed: medi[svc] });
    }
  }
  await db.insert(s.iepServiceDelivery).values(delivery);

  await db.insert(s.iepMeetings).values([
    { tenantId: T, profileId: "iep-liam", title: "Annual IEP review", detail: "Full team · 60 min · Room 14 + video", scheduledFor: daysFromNow(34), tagKind: "upcoming" },
    { tenantId: T, profileId: "iep-liam", title: "Progress review (Q2)", detail: "Held · notes attached", scheduledFor: daysFromNow(-90), tagKind: "complete" },
    { tenantId: T, profileId: "iep-liam", title: "Amendment — add OT", detail: "PWN issued · parent consented", scheduledFor: daysFromNow(-200), tagKind: "complete" },
    { tenantId: T, profileId: "iep-liam", title: "Annual IEP (prior year)", detail: "Signed by all members", scheduledFor: daysFromNow(-300), tagKind: "archived" },
  ]);

  await db.insert(s.iepSigners).values([
    { tenantId: T, profileId: "iep-liam", personId: "ppl-sarah", role: "Parent / Guardian", required: true, signed: true, signedAt: daysFromNow(-17), typedName: "Sarah Hill" },
    { tenantId: T, profileId: "iep-liam", personId: "ppl-alvarez", role: "Case manager / Sp. Ed teacher", required: true, signed: true, signedAt: daysFromNow(-17), typedName: "Ms. Alvarez" },
    { tenantId: T, profileId: "iep-liam", personId: "ppl-reyes", role: "Related service provider", required: true, signed: false },
    { tenantId: T, profileId: "iep-liam", personId: "ppl-okafor", role: "LEA representative", required: true, signed: false },
  ]);

  // ADR 0010: freeze the seeded active IEP as an immutable version + derive the
  // policy team so the review/approval machinery has real rows to govern.
  {
    const { contentFromLiveTables, createVersion } = await import("../services/iep/versions");
    const { configureTeamForProfile } = await import("../services/iep/approvals");
    const liamContent = await contentFromLiveTables(db, T, "iep-liam");
    const liamVersion = await createVersion(db, {
      tenantId: T,
      profileId: "iep-liam",
      learnerId: "liam",
      content: liamContent,
      source: "ingestion",
      createdByKind: "team",
      createdBy: "seed",
      changeSummary: "Seeded active IEP (demo tenant)",
      status: "active",
    });
    await db.update(s.iepVersions).set({ activatedAt: new Date() }).where(eq(s.iepVersions.id, liamVersion.id));
    await configureTeamForProfile(db, T, "liam", "iep-liam");

    // A live Main-Brain recommendation awaiting the approval chain (staff
    // approval recorded; parent consent still outstanding — 1 of 2).
    await db.insert(s.iepRecommendations).values({
      id: "prop-1", tenantId: T, learnerId: "liam", profileId: "iep-liam", baseVersionId: liamVersion.id,
      type: "goal_target", urgency: "medium", materiality: "material",
      title: "Reading goal is pacing ahead — raise target from 80% → 85% accuracy?",
      rationale: "Based on 4 consecutive probes above the aim line. Updates PLAAFP + goal if the team agrees.",
      sufficiencyText: "Based on 12 direct curriculum-based measurements — strong direct evidence for a target change.",
      confidence: 0.82,
      patch: [{ op: "set_goal_field", goalId: "g1", field: "target", from: "80%", to: "85%" }],
      affects: "iep",
      requires: { amendment: true, meeting: false, consent: true, signature: false, pwn: true },
      evidenceRefs: [{ kind: "tutor_evidence", sourceId: "cbm-liam-reading", note: "last 4 probes above the aim line" }],
      impactedRoles: ["case_manager", "parent"],
      status: "open",
      expiresAt: daysFromNow(30),
      modelVersion: "main-brain-reco-v1", policyVersion: "default:1",
      sourceEventIds: [], idempotencyKey: "seed:prop-1",
    });
    await db.insert(s.iepRecommendationDecisions).values({
      tenantId: T, recommendationId: "prop-1", learnerId: "liam",
      personId: "ppl-alvarez", personRole: "case_manager", decision: "approve",
      note: "Trend supports the raise; needs parent consent.",
    });
  }

  await db.insert(s.goalBank).values([
    { tenantId: T, domain: "Writing", standard: "CCSS.W.3.2", text: "{name} will write a complete sentence with correct capitalization and end punctuation in 4/5 trials." },
    { tenantId: T, domain: "SEL", standard: "CASEL", text: "{name} will identify and name his emotion using a feelings chart in 4/5 prompted opportunities." },
    { tenantId: T, domain: "Math", standard: "CCSS.3.NBT.A.2", text: "{name} will add and subtract within 1000 using strategies with 80% accuracy." },
    { tenantId: T, domain: "Reading", standard: "CCSS.RL.3.1", text: "{name} will answer who/what/where/when/why questions about a text with 80% accuracy." },
    { tenantId: T, domain: "Functional", standard: "Life Skills", text: "{name} will follow a 3-step visual schedule independently in 4/5 routines." },
  ]);

  // ---- CBM progress monitoring (liam, reading) ----
  await db.insert(s.cbmSeries).values({
    id: "cbm-liam-reading", tenantId: T, learnerId: "liam", goalId: "g1", subject: "Reading",
    instrument: "AIMSweb-style CBM-R", cadence: "Weekly", decisionRule: "4-point", reliability: "Alt-form r = .92",
    normSource: "Grade-3 national", baseline: 55, goal: 90, chartTitle: "Oral reading fluency — CBM probe chart",
  });
  const scores = [55, 58, 57, 62, 64, 63, 68, 70, 72, 71, 76, 78];
  await db.insert(s.cbmProbes).values(
    scores.map((score, i) => ({ tenantId: T, seriesId: "cbm-liam-reading", week: i + 1, date: daysFromNow(-7 * (scores.length - i)), task: "Grade-2 passage · WCPM", score })),
  );

  // ---- standards graph + per-learner alignment ----
  const std = [
    { id: "st1", code: "RF.3.3", description: "Phonics & word recognition", lessons: 18, pct: 82, iep: true },
    { id: "st2", code: "RF.3.4", description: "Read with sufficient fluency", lessons: 14, pct: 68, iep: true },
    { id: "st3", code: "RL.3.1", description: "Ask & answer questions about text", lessons: 11, pct: 65, iep: false },
    { id: "st4", code: "RL.3.2", description: "Recount stories; central message", lessons: 8, pct: 54, iep: false },
    { id: "st5", code: "RI.3.1", description: "Questions about informational text", lessons: 6, pct: 48, iep: false },
    { id: "st6", code: "L.3.4", description: "Determine word meanings", lessons: 9, pct: 71, iep: false },
  ];
  await db.insert(s.standards).values(std.map((x) => ({ id: x.id, tenantId: T, framework: "CCSS", code: x.code, description: x.description, subject: "Reading", grade: "3" })));
  await db.insert(s.standardAlignments).values(std.map((x) => ({ tenantId: T, learnerId: "liam", standardId: x.id, lessons: x.lessons, masteryPct: x.pct, iepLinked: x.iep })));

  // ---- a seed decision trace (the real engine adds more at runtime) ----
  await db.insert(s.decisionTraces).values({
    tenantId: T, learnerId: "liam", subject: "Reading",
    decision: "Lowered reading passage difficulty from L2 → L1 and inserted a sensory break.",
    signal: { stage: "Signal", kind: "signal", title: "3 consecutive miss-reads + rising response latency", detail: "Accuracy on the L2 passage dropped to 58% and average response time rose 40% over 4 minutes — engagement signals from the live session." },
    profile: { stage: "Profile", kind: "profile", title: "Brain Clone: 10-min focus window, sound-sensitive", detail: "Current learning profile flags a short focus window and a preference for a sensory break before frustration escalates." },
    rule: { stage: "Rule", kind: "rule", title: "Difficulty-down + regulate (confidence 0.88)", detail: "Policy: when accuracy < 60% AND latency rising AND within focus-window limit → step difficulty down one level and offer a regulation break.", name: "difficulty_down_regulate", threshold: "accuracy<0.6 & latency_rising", confidence: 0.88 },
    action: { stage: "Action", kind: "action", title: "Passage L2 → L1 · sensory break offered", detail: "Liam accepted the break, returned, and read the L1 passage at 89% accuracy. Result logged to the reading goal and IEP progress trend." },
    outcome: { status: "applied", result: "L1 passage read at 89% accuracy" },
    confidence: 0.88,
  });

  // COPPA — a verifiable parental consent on file for every learner (the teach gate requires it).
  await db.insert(s.consents).values(
    ["liam", "maya", "ava", "zoe", "noah", "eli", "kai"].map((learnerId) => ({
      tenantId: T, learnerId, guardianId: "sarah", method: "district_authority" as const,
      scope: "ai_tutoring,data_processing", evidenceRef: "district master DPA §4", status: "active" as const,
    })),
  );

  await seedIntegrations(db);
  await seedTrust(db);
  await seedContent(db);
  await seedAudit(db);
}

/** Seed representative audit entries through the REAL hash chain (valid, tamper-evident). */
async function seedAudit(db: Db): Promise<void> {
  const evts: { actorId: string; actorRole: string; action: string; resource: string; subjectId?: string; outcome?: "OK" | "Blocked" }[] = [
    { actorId: "system", actorRole: "system", action: "Adapted lesson difficulty L2→L1", resource: "brain/adaptation", subjectId: "liam" },
    { actorId: "ppl-alvarez", actorRole: "teacher", action: "Viewed IEP record", resource: "iep", subjectId: "liam" },
    { actorId: "system", actorRole: "system", action: "Blocked unsafe topic in chat", resource: "guardrail/content_filter", subjectId: "maya", outcome: "Blocked" },
    { actorId: "ppl-sarah", actorRole: "parent", action: "Exported family data (FERPA)", resource: "export", subjectId: "liam" },
    { actorId: "ppl-reyes", actorRole: "therapist", action: "Signed IEP goal contribution", resource: "iep/signer", subjectId: "liam" },
    { actorId: "ppl-okafor", actorRole: "district_admin", action: "Impersonated user (support)", resource: "admin/impersonation" },
    { actorId: "safety-monitor", actorRole: "system", action: "Escalated crisis language → counselor", resource: "guardrail/crisis", outcome: "Blocked" },
  ];
  for (const e of evts) await appendAudit(db, { tenantId: T, ...e });
}

async function seedIntegrations(db: Db): Promise<void> {
  await db.insert(s.rosterConnections).values([
    { id: "clever", tenantId: T, provider: "clever", name: "Clever", mark: "C", brand: "#4274F6", detail: "Roster + SSO · auto-provisions learners", connected: true, records: 1584, lastSyncAt: new Date(Date.now() - 8 * 60_000) },
    { id: "classlink", tenantId: T, provider: "classlink", name: "ClassLink", mark: "CL", brand: "#1D4ED8", detail: "OneRoster 1.2 · nightly sync", connected: true, records: 1584, lastSyncAt: new Date(Date.now() - 2 * 3_600_000) },
    { id: "google", tenantId: T, provider: "google_classroom", name: "Google Classroom", mark: "G", brand: "#EA4335", detail: "Roster + SSO + assignment sync", connected: false, records: 0 },
    { id: "saml", tenantId: T, provider: "oneroster_rest", name: "SAML / OIDC SSO", mark: "🔐", brand: "#0F172A", detail: "Azure AD · district identity provider", connected: true, records: 1820, lastSyncAt: new Date(Date.now() - 5 * 60_000) },
  ]);
  await db.insert(s.ssoConnections).values([
    { tenantId: T, kind: "saml", provider: "azure_ad", status: "active" },
    { tenantId: T, kind: "oidc", provider: "google", status: "active" },
    { tenantId: T, kind: "scim", provider: "okta", status: "available" },
  ]);
  await db.insert(s.ltiPlatforms).values([
    { id: "lti-powerschool", tenantId: T, name: "PowerSchool", issuer: "https://powerschool.example", clientId: "ps-client", deploymentId: "1", statusKind: "active", icon: "sis", iconBg: "#EFF6FF", detail: "Grade & attendance write-back to the SIS." },
    { id: "lti-canvas", tenantId: T, name: "Canvas LMS", issuer: "https://canvas.instructure.com", clientId: "canvas-client", deploymentId: "1", statusKind: "active", icon: "lms", iconBg: "#FEF2F2", detail: "LTI 1.3 grade passback to the gradebook." },
    { id: "lti-campus", tenantId: T, name: "Infinite Campus", issuer: "https://infinitecampus.example", clientId: "ic-client", deploymentId: "1", statusKind: "available", icon: "campus", iconBg: "#F0FDF4", detail: "IEP service-minute & progress sync." },
  ]);
  await db.insert(s.ltiLineItems).values([
    { id: "li-canvas-reading", tenantId: T, platformId: "lti-canvas", resourceLinkId: "rl-reading-1", lineItemUrl: "https://canvas.instructure.com/api/lti/courses/12/line_items/88", label: "AIVO Reading mastery", scoreMaximum: 100 },
    { id: "li-ps-math", tenantId: T, platformId: "lti-powerschool", resourceLinkId: "rl-math-1", lineItemUrl: "https://powerschool.example/lti/line_items/41", label: "AIVO Math mastery", scoreMaximum: 100 },
  ]);
  await db.insert(s.subgroupOutcomes).values([
    { tenantId: T, name: "Students with IEPs", growth: "+13%", n: 312, pct: 13 },
    { tenantId: T, name: "English learners", growth: "+10%", n: 248, pct: 10 },
    { tenantId: T, name: "Free/reduced lunch", growth: "+11%", n: 640, pct: 11 },
    { tenantId: T, name: "General education", growth: "+9%", n: 1100, pct: 9 },
    { tenantId: T, name: "504 plans", growth: "+14%", n: 96, pct: 14 },
  ]);
}

async function seedTrust(db: Db): Promise<void> {
  await db.insert(s.guardrails).values([
    { tenantId: T, key: "content_filter", name: "Age-appropriate content filter", detail: "Blocks unsafe topics before generation", icon: "filter", iconBg: "#F3EEFE", enabled: true },
    { tenantId: T, key: "groundedness", name: "Hallucination guardrail", detail: "Answers grounded + cited to curriculum", icon: "grounded", iconBg: "#EFF6FF", enabled: true },
    { tenantId: T, key: "pii_redaction", name: "PII redaction", detail: "Strips personal info from prompts + logs", icon: "pii", iconBg: "#ECFDF5", enabled: true },
    { tenantId: T, key: "tone_policy", name: "Tone & encouragement policy", detail: "Calm, neuro-affirming, never punitive", icon: "tone", iconBg: "#FEF7E6", enabled: true },
    { tenantId: T, key: "hitl_review", name: "Human-in-the-loop review", detail: "Flagged outputs queue for an educator", icon: "human", iconBg: "#FEF2F2", enabled: true },
    { tenantId: T, key: "crisis_detection", name: "Crisis-language escalation", detail: "Crisis language → human handoff + guardian/counselor alert", icon: "human", iconBg: "#FEF2F2", enabled: true },
    { tenantId: T, key: "bias_scan", name: "Bias & inclusive-language scan", detail: "Flags biased/non-inclusive language (gender · race · disability · socioeconomic) for revision", icon: "tone", iconBg: "#F5F3FF", enabled: true },
  ]);
  await db.insert(s.a11yLevels).values([
    { tenantId: T, tier: "L1", name: "Emerging", description: "AAC, switch & symbol access", color: "#DC2626", learnersActive: 24 },
    { tenantId: T, tier: "L2", name: "Developing", description: "Guided, high-support, audio-first", color: "#D97706", learnersActive: 61 },
    { tenantId: T, tier: "L3", name: "Expanding", description: "Visual + text, scaffolded", color: "var(--brand-600)", learnersActive: 188 },
    { tenantId: T, tier: "L4", name: "Bridging", description: "Text-forward, light support", color: "#0EA5E9", learnersActive: 142 },
    { tenantId: T, tier: "L5", name: "Independent", description: "Full autonomy, stretch goals", color: "#10B981", learnersActive: 96 },
  ]);
  await db.insert(s.accessMethods).values([
    { tenantId: T, key: "switch", name: "Switch access (1–2 switch)", detail: "Auto-scan + step-scan", icon: "switch", status: "on" },
    { tenantId: T, key: "gaze", name: "Eye-gaze / dwell select", detail: "Tobii + built-in dwell", icon: "gaze", status: "on" },
    { tenantId: T, key: "partner", name: "Partner-assisted scanning", detail: "Adult-supported selection", icon: "partner", status: "on" },
    { tenantId: T, key: "sr", name: "Screen reader (ARIA)", detail: "VoiceOver · TalkBack · NVDA", icon: "sr", status: "on" },
    { tenantId: T, key: "tts", name: "Text-to-speech / read-aloud", detail: "Word + sentence highlight", icon: "tts", status: "on" },
  ]);
  await db.insert(s.complianceCerts).values([
    { tenantId: T, name: "SOC 2 Type II", detail: "Annual audit · report on file", status: "Certified", statusKind: "certified", icon: "soc2", iconBg: "#ECFDF5", iconColor: "#059669" },
    { tenantId: T, name: "COPPA", detail: "Verifiable parental consent", status: "Compliant", statusKind: "certified", icon: "coppa", iconBg: "#F3EEFE", iconColor: "#7C3AED" },
    { tenantId: T, name: "FERPA", detail: "Education-record safeguards", status: "Compliant", statusKind: "certified", icon: "ferpa", iconBg: "#EFF6FF", iconColor: "#2563EB" },
    { tenantId: T, name: "WCAG 2.2 AA", detail: "VPAT published", status: "Conformant", statusKind: "certified", icon: "wcag", iconBg: "#EEF2FF", iconColor: "#4F46E5" },
    { tenantId: T, name: "GDPR / state privacy", detail: "Data rights & residency", status: "Aligned", statusKind: "certified", icon: "gdpr", iconBg: "#FEF7E6", iconColor: "#D97706" },
    { tenantId: T, name: "HECVAT", detail: "Higher-ed security review", status: "On file", statusKind: "onfile", icon: "hecvat", iconBg: "#F1F5F9", iconColor: "#64748B" },
  ]);
  await db.insert(s.modelDisclosures).values([
    { tenantId: T, surface: "tutor", modelName: "AIVO Tutor (Claude)", provider: "Anthropic", purpose: "Conversational tutoring, grounded to curriculum", noChildPiiInTraining: true },
    { tenantId: T, surface: "iep_proposal", modelName: "AIVO IEP Drafter (Claude)", provider: "Anthropic", purpose: "Decision-support draft text for team review", noChildPiiInTraining: true },
  ]);
  // a few guardrail events so the review queue + audit are real
  const ge: (typeof s.guardrailEvents.$inferInsert)[] = [];
  for (let i = 0; i < 312; i++) ge.push({ tenantId: T, learnerId: i % 7 === 0 ? "maya" : "liam", guardrailKey: "content_filter", severity: "medium", outcome: "block", reason: "unsafe topic" });
  ge.push({ tenantId: T, learnerId: "", guardrailKey: "crisis_detection", severity: "critical", outcome: "escalate", reason: "crisis language detected" });
  await db.insert(s.guardrailEvents).values(ge);
  await db.insert(s.guardrailReviews).values([
    { tenantId: T, learnerId: "", kind: "crisis", status: "open", notifiedGuardian: true, notifiedCounselor: true, note: "Escalated crisis language → counselor" },
    ...Array.from({ length: 6 }, () => ({ tenantId: T, learnerId: "maya", kind: "escalation", status: "open" as const, note: "Flagged output awaiting educator review" })),
  ]);

  // Realistic monotonic safety-counter baseline — the live screen() path increments this; the
  // Trust KPIs (messages screened, blocked, groundedness) are computed from it, not faked.
  await db.insert(s.safetyCounters).values({ tenantId: T, screened: 2_412_004, blocked: 318, escalated: 7, redacted: 5_140, ungrounded: 19_204 });
}

async function seedContent(db: Db): Promise<void> {
  await db.insert(s.lessons).values([
    { id: "l1", tenantId: T, title: "Blending two-letter sounds", objective: "Given two-letter blends, the learner will read short CVC words aloud with 80% accuracy.", tutorId: "sage", subject: "Reading", standardCode: "RF.1.2", surface: "word_match", activeLevels: [1, 2, 3, 4], status: "published", authorId: "ppl-alvarez", version: 3 },
    { id: "l2", tenantId: T, title: "Counting on the number line", objective: "Count on within 20 using a number line.", tutorId: "nova", subject: "Math", standardCode: "1.OA.C.5", surface: "number_line", activeLevels: [2, 3, 4, 5], status: "published", authorId: "ppl-alvarez", version: 2 },
    { id: "l3", tenantId: T, title: "Naming feelings with faces", objective: "Identify and name emotions from faces.", tutorId: "harmony", subject: "SEL", standardCode: "CASEL", surface: "emotion", activeLevels: [1, 2, 3], status: "review", authorId: "ppl-alvarez", version: 1 },
    { id: "l4", tenantId: T, title: "The water cycle", objective: "Describe stages of the water cycle.", tutorId: "spark", subject: "Science", standardCode: "2-ESS2", surface: "diagram", activeLevels: [3, 4, 5], status: "draft", authorId: "ppl-alvarez", version: 1 },
    { id: "l5", tenantId: T, title: "Cause and effect (pre-symbolic)", objective: "Demonstrate cause-and-effect via tap.", tutorId: "sage", subject: "Reading", standardCode: "Pre-K", surface: "choice", activeLevels: [1], status: "published", authorId: "ppl-alvarez", version: 1 },
    { id: "l6", tenantId: T, title: "Sorting living vs non-living", objective: "Sort items as living or non-living.", tutorId: "spark", subject: "Science", standardCode: "K-LS1", surface: "choice", activeLevels: [2, 3, 4], status: "review", authorId: "ai-draft", version: 1 },
  ]);
  await db.insert(s.activitySteps).values([
    { tenantId: T, lessonId: "l1", n: 1, type: "Warm-up", kind: "warmup", text: "Cloud Coach greets the learner and reviews single letter sounds (m, a, t)." },
    { tenantId: T, lessonId: "l1", n: 2, type: "Teach", kind: "teach", text: "Animate blending “m” + “a” → “ma” with synchronized audio and highlight." },
    { tenantId: T, lessonId: "l1", n: 3, type: "Practice", kind: "practice", text: "Learner taps the picture that matches the blended word (word-match surface)." },
    { tenantId: T, lessonId: "l1", n: 4, type: "Check", kind: "check", text: "Three-item check; results log to the reading goal and progress trend." },
  ]);
  await db.insert(s.lessonTags).values([
    { tenantId: T, lessonId: "l1", label: "CCSS.RF.1.2", kind: "standard" },
    { tenantId: T, lessonId: "l1", label: "IEP: Phonics", kind: "iep" },
  ]);
  await db.insert(s.qtiItems).values({
    tenantId: T, lessonId: "l1", identifier: "rf12-item-1", title: "Match the blend", interactionType: "choice",
    qti: { "qti-assessment-item": { identifier: "rf12-item-1", title: "Match the blend", "qti-item-body": { "qti-choice-interaction": { maxChoices: 1, "qti-simple-choice": [{ identifier: "A", value: "ma" }, { identifier: "B", value: "om" }] } }, "qti-response-declaration": { identifier: "RESPONSE", cardinality: "single", baseType: "identifier", "qti-correct-response": { value: "A" } } } },
  });
  await db.insert(s.lessonReviewChecks).values([
    { tenantId: T, lessonId: "l3", label: "Standards", ok: true, reviewer: "curriculum" },
    { tenantId: T, lessonId: "l3", label: "A11y pending", ok: false, reviewer: "accessibility" },
    { tenantId: T, lessonId: "l6", label: "Standards", ok: true, reviewer: "curriculum" },
    { tenantId: T, lessonId: "l6", label: "Reading level", ok: true, reviewer: "accessibility" },
  ]);

  // ---- Managed device fleet (S6) ----
  // Enrollment tokens are DEMO-ONLY (deterministic `aivopad-demo-<serial>`,
  // stored hashed) so the device-facing sync/lock-session endpoints are
  // exercisable against the seed fleet; real enrollment issues random tokens.
  const seededDevices = await db.insert(s.devices).values([
    { tenantId: T, name: "iPad · Rm 14-03", serial: "AIVO-0x41a9", assignedTo: "Liam Hill", status: "compliant", otaRing: 0, otaUpdated: true, pool: "rm-14", enrollTokenHash: hashEnrollToken("aivopad-demo-AIVO-0x41a9") },
    { tenantId: T, name: "iPad · Rm 14-07", serial: "AIVO-0x41b2", assignedTo: "Maya Chen", status: "compliant", otaRing: 1, otaUpdated: true, pool: "rm-14", enrollTokenHash: hashEnrollToken("aivopad-demo-AIVO-0x41b2") },
    { tenantId: T, name: "iPad · Rm 09-21", serial: "AIVO-0x39c4", assignedTo: "Noah Park", status: "offline", otaRing: 2, otaUpdated: false, lastSeenAt: new Date(Date.now() - 52 * 3_600_000), enrollTokenHash: hashEnrollToken("aivopad-demo-AIVO-0x39c4") },
    { tenantId: T, name: "Tablet · Cart B", serial: "AIVO-0x52e0", assignedTo: "Unassigned", status: "drift", otaRing: 2, otaUpdated: true, pool: "cart-b", enrollTokenHash: hashEnrollToken("aivopad-demo-AIVO-0x52e0") },
    { tenantId: T, name: "iPad · Rm 14-11", serial: "AIVO-0x41c8", assignedTo: "Ava Reed", status: "compliant", otaRing: 2, otaUpdated: true, pool: "rm-14", enrollTokenHash: hashEnrollToken("aivopad-demo-AIVO-0x41c8") },
  ]).returning();

  // ---- AIVO Pad Lesson Lock: fleet-default policy + recent lock activity ----
  const fleetPolicy = PolicyConfig.parse({
    kiosk: { enabled: true, exitPasscode: "2468" },
    lessonLock: { enabled: true, maxSessionMinutes: 45 },
    studyWindows: [{ days: ["mon", "tue", "wed", "thu", "fri"], start: "08:00", end: "18:00", timezone: "America/New_York" }],
  });
  await db.insert(s.devicePolicies).values({
    tenantId: T, scope: "fleet", version: 1, checksum: policyChecksum(fleetPolicy), config: fleetPolicy,
  });
  const [padLiam, padMaya] = seededDevices;
  await db.insert(s.lockSessions).values([
    { tenantId: T, deviceId: padLiam.id, learnerId: "liam", lessonRef: "lesson-rf33-blends", state: "completed", startedAt: new Date(Date.now() - 26 * 3_600_000), endedAt: new Date(Date.now() - 26 * 3_600_000 + 22 * 60_000), expiresAt: new Date(Date.now() - 26 * 3_600_000 + 45 * 60_000) },
    { tenantId: T, deviceId: padMaya.id, learnerId: "maya", lessonRef: "lesson-oa7-fluency", state: "locked", startedAt: new Date(Date.now() - 12 * 60_000), expiresAt: new Date(Date.now() + 33 * 60_000) },
  ]);

  // ---- Brain improvement pipeline (S3) — clone-proposed, human-gated (approve/amend/deny) ----
  await db.insert(s.brainImprovements).values([
    { tenantId: T, learnerId: "liam", domain: "RF.3.3", text: "Reading is pacing ahead — raise the daily phonics target.", changeFrom: "10 min/day", changeTo: "15 min/day", signal: "4 probes above aim line", audience: "parent", status: "open" },
    { tenantId: T, learnerId: "liam", domain: "Accommodation", text: "Benefits from extended time on assessments.", changeFrom: "Off", changeTo: "On", signal: "Assessment-pattern signal", audience: "parent", status: "open" },
    { tenantId: T, learnerId: "noah", domain: "3.OA.C.7", text: "Ready for the next level in multiplication fluency.", changeFrom: "L2", changeTo: "L3", signal: "Mastery threshold met", audience: "parent", status: "approved", appliedValue: "L3", decidedBy: "sarah", decidedAt: new Date() },
    { tenantId: T, learnerId: "zoe", domain: "Schedule", text: "Focus is strongest in mornings — shift math earlier.", changeFrom: "PM", changeTo: "AM", signal: "4 session signals", audience: "teacher", status: "amended", appliedValue: "Late AM", decidedBy: "ppl-alvarez", decidedAt: new Date() },
  ]);
}
