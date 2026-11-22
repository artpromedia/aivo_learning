import { describe, expect, test } from "vitest";
import { getValidatedCaseStudyPayload } from "../payload";
import {
  PUBLIC_FEATURED_CASE_IDS,
  assertPublicationSafety,
  projectFamilyExperiences,
  type FamilyExperiencesPublication,
  type PublicationChannel,
} from "../publication";
import {
  applyDisplayEdits,
  buildParentAccountRegistry,
  selectPublishableParentAccounts,
  type ParentAccountRecord,
} from "../parent-accounts";

const payload = getValidatedCaseStudyPayload();

function project(
  channel: PublicationChannel = "marketing_web",
  extra: Partial<Parameters<typeof projectFamilyExperiences>[1]> = {}
): FamilyExperiencesPublication {
  return projectFamilyExperiences(payload, { channel, ...extra });
}

/**
 * Test-only registry: six records marked verified and channel-approved so the
 * gate's behaviour can be exercised. The texts and hashes are synthetic test
 * values, not parent statements and not consent records.
 */
function fixtureRegistry(): ParentAccountRecord[] {
  return [1, 2, 3, 4, 5, 6].map((n) => ({
    id: `FX-0${n}`,
    theme: `Fixture theme ${n}`,
    sourceText: `Fixture account ${n}: [my child] finished the reading block without a reminder.`,
    displayText: `Fixture account ${n}: my child finished the reading block without a reminder.`,
    displayEdits: [{ kind: "my_child_substitution" as const, from: "[my child]", to: "my child" }],
    attribution: "Fixture parent",
    verificationStatus:
      n % 2 === 0
        ? ("DEIDENTIFIED_GUARDIAN_RELEASE_ON_FILE" as const)
        : ("VERIFIED_GUARDIAN_CONSENT" as const),
    consentRecordHash: `test-fixture-consent-record-${n}`,
    approvedChannels: ["marketing_web", "social_preview", "download"] as PublicationChannel[],
    withdrawnAt: null,
    withdrawnChannels: [],
  }));
}

const FORBIDDEN_ACCOUNT_KEYS = ["consentRecordHash", "sourceText", "verificationStatus"];

describe("Family experiences publication — featured cases and cohort overview", () => {
  const publication = project();
  const byId = new Map(publication.featuredCases.map((c) => [c.learner_id, c]));

  test("publishes exactly the six featured cases in the approved order", () => {
    expect([...PUBLIC_FEATURED_CASE_IDS]).toEqual([
      "LRN-5BB6",
      "LRN-3D07",
      "LRN-857B",
      "LRN-AF63",
      "LRN-F5B2",
      "LRN-3133",
    ]);
    expect(publication.featuredCases.map((c) => c.learner_id)).toEqual([
      "LRN-5BB6",
      "LRN-3D07",
      "LRN-857B",
      "LRN-AF63",
      "LRN-F5B2",
      "LRN-3133",
    ]);
  });

  test.each([
    ["LRN-5BB6", [45.2, 66.1], [-2.06, -0.56], [53.8, 94.8], [-1.6, -0.5], 11],
    ["LRN-3D07", [35.9, 52.9], [-2.72, -1.51], [43.7, 91.7], [-2.4, -0.9], 15],
    ["LRN-857B", [46.9, 53.2], [-1.94, -1.49], [54.9, 69.7], [-1.5, -1], 5],
    ["LRN-AF63", [47.1, 63.8], [-1.92, -0.73], [52, 93.7], [-1.8, -0.5], 13],
    ["LRN-F5B2", [45.2, 61.5], [-2.06, -0.89], [45.6, 91.7], [-1.6, -0.5], 11],
    ["LRN-3133", [47, 65.7], [-1.93, -0.59], [59.7, 92.7], [-1.3, -0.5], 8],
  ] as const)(
    "%s matches the approved reference values exactly",
    (id, mastery, gap, completion, scaffolding, stepUps) => {
      const item = byId.get(id);
      expect(item).toBeDefined();
      expect([item!.before_mastery, item!.after_mastery]).toEqual([...mastery]);
      expect([item!.before_gle_gap, item!.after_gle_gap]).toEqual([...gap]);
      expect([item!.before_completion_pct, item!.after_completion_pct]).toEqual([...completion]);
      expect([item!.before_scaffolding_gle, item!.after_scaffolding_gle]).toEqual([...scaffolding]);
      expect(item!.rigor_step_ups).toBe(stepUps);
    }
  );

  test("LRN-5BB6 domain table and milestones match the approved reference values", () => {
    const item = byId.get("LRN-5BB6")!;
    expect(item.domain_before_after).toEqual([
      { domain: "ELA", before_mastery: 42, after_mastery: 69.6 },
      { domain: "Math", before_mastery: 50.6, after_mastery: 65.9 },
      { domain: "Science", before_mastery: 46, after_mastery: 64.5 },
      { domain: "SEL", before_mastery: 44.2, after_mastery: 62.3 },
      { domain: "Speech_Fluency", before_mastery: 43.2, after_mastery: 68.2 },
    ]);
    expect(item.milestone_checkpoints.map((m) => m.pilot_week)).toEqual([1, 4, 8, 12]);
    expect(item.milestone_checkpoints.map((m) => m.mastery)).toEqual([45.2, 52.3, 60.2, 66.1]);
  });

  test("cohort overview covers 47 cases and matches the approved reference values", () => {
    expect(publication.cohortOverview).toEqual({
      caseCount: 47,
      before_mastery_mean: 45.3,
      after_mastery_mean: 63.1,
      before_gle_gap_mean: -2.05,
      after_gle_gap_mean: -0.78,
      before_completion_pct_mean: 50.6,
      after_completion_pct_mean: 88.9,
      before_scaffolding_gle_mean: -1.72,
      after_scaffolding_gle_mean: -0.58,
      domain_before_after: [
        { domain: "ELA", before_mastery: 43, after_mastery: 63 },
        { domain: "Math", before_mastery: 48.1, after_mastery: 63.7 },
        { domain: "Science", before_mastery: 48.1, after_mastery: 63.2 },
        { domain: "SEL", before_mastery: 44.8, after_mastery: 62.9 },
        { domain: "Speech_Fluency", before_mastery: 42.5, after_mastery: 62.8 },
      ],
      milestone_checkpoints: [
        { pilot_week: 1, mastery: 45.3, scaffolding_gle: -1.72 },
        { pilot_week: 4, mastery: 49.2, scaffolding_gle: -1.48 },
        { pilot_week: 8, mastery: 56.6, scaffolding_gle: -0.98 },
        { pilot_week: 12, mastery: 63.1, scaffolding_gle: -0.58 },
      ],
    });
  });

  test("labels the data as modeled and states units and method", () => {
    expect(publication.dataLabel).toBe("Modeled pilot data");
    expect(publication.methodNote).toMatch(/modeled digital-twin data calibrated to pilot summaries/i);
    expect(publication.methodNote).toMatch(/parent accounts are a separate source from the modeled cases/i);
    expect(publication.units).toEqual({
      mastery: { unit: "points", scaleMin: 0, scaleMax: 100 },
      gle_gap: { unit: "grade_level_equivalents" },
      scaffolding_gle: { unit: "grade_level_equivalents" },
      completion_pct: { unit: "percent" },
    });
  });

  test("each featured case carries only the allow-listed fields", () => {
    for (const item of publication.featuredCases) {
      expect(Object.keys(item).sort()).toEqual(
        [
          "learner_id",
          "developmental_band",
          "learning_profile",
          "accommodation_summary",
          "before_mastery",
          "after_mastery",
          "net_mastery_gain",
          "before_gle_gap",
          "after_gle_gap",
          "gle_gap_closed",
          "before_scaffolding_gle",
          "after_scaffolding_gle",
          "before_completion_pct",
          "after_completion_pct",
          "rigor_step_ups",
          "domain_before_after",
          "milestone_checkpoints",
        ].sort()
      );
      for (const row of item.domain_before_after) {
        expect(Object.keys(row).sort()).toEqual(["after_mastery", "before_mastery", "domain"]);
      }
      for (const row of item.milestone_checkpoints) {
        expect(Object.keys(row).sort()).toEqual(["mastery", "pilot_week", "scaffolding_gle"]);
      }
    }
  });
});

describe("Family experiences publication — nothing else leaves the payload", () => {
  const serialized = JSON.stringify(project());

  test("contains none of the other 41 learner ids", () => {
    const featured = new Set<string>(PUBLIC_FEATURED_CASE_IDS);
    const others = payload.blended_learner_summaries
      .map((l) => l.learner_id)
      .filter((id) => !featured.has(id));
    expect(others).toHaveLength(41);
    for (const id of others) {
      expect(serialized).not.toContain(id);
    }
    expect(new Set(serialized.match(/LRN-[0-9A-Z]+/gi))).toEqual(featured);
  });

  test("contains no region, partner, channel-size card or check-in feed content", () => {
    expect(serialized).not.toMatch(/qatar|mena|rewired/i);

    for (const card of payload.pilot_footprint_summary_cards) {
      expect(serialized).not.toContain(card.segment_title);
      expect(serialized).not.toContain(card.primary_strength_observed);
    }
    expect(serialized).not.toMatch(
      /pilot_footprint_summary_cards|segment_title|learners_count|primary_strength_observed/
    );

    expect(serialized).not.toMatch(
      /monitoring_checkins_feed|prompt_type|review_time_seconds|baseline_at_prompt|post_4wk_lift_pts/
    );
    for (const event of payload.monitoring_checkins_feed) {
      expect(serialized).not.toContain(event.prompt_type);
    }

    expect(serialized).not.toMatch(
      /governance_notice|disclosure_badge|safety_verification|headline_metrics|disability_profile_outcomes|context_note|stage_label|net_gain|mean_assisted_accuracy|mean_active_minutes/
    );
  });

  test("the top level holds only the publication sections", () => {
    expect(Object.keys(project()).sort()).toEqual(
      [
        "channel",
        "dataLabel",
        "methodNote",
        "units",
        "featuredCases",
        "cohortOverview",
        "parentAccounts",
        "parentAccountsStatus",
      ].sort()
    );
  });

  test("a field added to a source learner later does not reach the publication", () => {
    const widened = structuredClone(payload);
    for (const learner of widened.blended_learner_summaries) {
      const open = learner as unknown as Record<string, unknown>;
      open.site_region = "Region A";
      (learner.domain_before_after[0] as unknown as Record<string, unknown>).teacher_note = "note";
      (learner.milestone_checkpoints[0] as unknown as Record<string, unknown>).session_date = "2026-01-05";
    }
    (widened.before_after_cohort_overview as unknown as Record<string, unknown>).site_count = 3;

    const out = JSON.stringify(projectFamilyExperiences(widened, { channel: "marketing_web" }));
    expect(out).not.toMatch(/site_region|Region A|teacher_note|session_date|site_count/);
    expect(out).toBe(serialized);
  });

  test("refuses a payload that is not 47 cases or lacks a featured case", () => {
    const short = structuredClone(payload);
    short.blended_learner_summaries.pop();
    expect(() => projectFamilyExperiences(short, { channel: "marketing_web" })).toThrow(
      /expected 47 cases/i
    );

    const swapped = structuredClone(payload);
    const target = swapped.blended_learner_summaries.find((l) => l.learner_id === "LRN-857B")!;
    target.learner_id = "LRN-0000";
    expect(() => projectFamilyExperiences(swapped, { channel: "marketing_web" })).toThrow(
      /featured case LRN-857B is missing/i
    );
  });
});

describe("Family experiences publication — assertPublicationSafety", () => {
  const tamper = (mutate: (p: Record<string, any>) => void): FamilyExperiencesPublication => {
    const clone = structuredClone(project()) as unknown as Record<string, any>;
    mutate(clone);
    return clone as unknown as FamilyExperiencesPublication;
  };

  test("accepts the projection", () => {
    expect(() => assertPublicationSafety(project())).not.toThrow();
  });

  test("rejects a key outside the allow-lists at any depth", () => {
    expect(() =>
      assertPublicationSafety(tamper((p) => (p.pilot_footprint_summary_cards = [])))
    ).toThrow(/outside the allow-list/i);
    expect(() =>
      assertPublicationSafety(tamper((p) => (p.featuredCases[2].site = "A")))
    ).toThrow(/outside the allow-list/i);
    expect(() =>
      assertPublicationSafety(tamper((p) => (p.featuredCases[0].domain_before_after[4].net_gain = 25)))
    ).toThrow(/outside the allow-list/i);
    expect(() =>
      assertPublicationSafety(tamper((p) => (p.cohortOverview.milestone_checkpoints[2].context_note = "x")))
    ).toThrow(/outside the allow-list/i);
    expect(() =>
      assertPublicationSafety(tamper((p) => (p.units.mastery.source = "x")))
    ).toThrow(/outside the allow-list/i);
  });

  test("rejects a wrong case set, order or count", () => {
    expect(() =>
      assertPublicationSafety(tamper((p) => p.featuredCases.push(structuredClone(p.featuredCases[0]))))
    ).toThrow(/exactly 6 entries/i);
    expect(() => assertPublicationSafety(tamper((p) => p.featuredCases.pop()))).toThrow(
      /exactly 6 entries/i
    );
    expect(() => assertPublicationSafety(tamper((p) => p.featuredCases.reverse()))).toThrow(
      /must be LRN-5BB6/i
    );
    expect(() =>
      assertPublicationSafety(tamper((p) => (p.featuredCases[1].learner_id = "LRN-1531")))
    ).toThrow(/Publication Safety Violation/i);
    expect(() => assertPublicationSafety(tamper((p) => (p.cohortOverview.caseCount = 27)))).toThrow(
      /Publication Safety Violation/i
    );
  });

  test("rejects region and partner tokens and any other learner id anywhere in the output", () => {
    expect(() =>
      assertPublicationSafety(tamper((p) => (p.featuredCases[0].accommodation_summary = "QATAR cohort")))
    ).toThrow(/forbidden token/i);
    expect(() =>
      assertPublicationSafety(tamper((p) => (p.featuredCases[3].learning_profile = "Mena regional")))
    ).toThrow(/forbidden token/i);
    expect(() =>
      assertPublicationSafety(tamper((p) => (p.featuredCases[5].developmental_band = "ReWired")))
    ).toThrow(/forbidden token/i);
    expect(() =>
      assertPublicationSafety(
        tamper((p) => (p.featuredCases[4].accommodation_summary = "Compare with LRN-1531"))
      )
    ).toThrow(/not one of the six featured cases/i);
  });

  test("rejects parent accounts carrying record internals or disagreeing with the status", () => {
    const withAccounts = () =>
      structuredClone(
        project("marketing_web", { parentAccountRecords: fixtureRegistry() })
      ) as unknown as Record<string, any>;

    const leaked = withAccounts();
    leaked.parentAccounts[0].consentRecordHash = "x";
    expect(() => assertPublicationSafety(leaked as unknown as FamilyExperiencesPublication)).toThrow(
      /outside the allow-list/i
    );

    const padded = withAccounts();
    padded.parentAccounts.pop();
    expect(() => assertPublicationSafety(padded as unknown as FamilyExperiencesPublication)).toThrow(
      /parentAccountsStatus does not match/i
    );
  });
});

describe("Parent accounts — registry built from the payload", () => {
  const registry = buildParentAccountRegistry(payload.parent_testimonials);

  test("keeps verification status and consent record hash exactly as the payload holds them", () => {
    expect(registry.map((r) => r.id)).toEqual(["PT-01", "PT-02", "PT-03", "PT-04", "PT-05", "PT-06"]);
    for (const record of registry) {
      const source = payload.parent_testimonials.find((t) => t.testimonial_id === record.id)!;
      expect(record.verificationStatus).toBe(source.verification_status);
      expect(record.consentRecordHash).toBe(source.consent_record_hash);
      expect(record.sourceText).toBe(source.redacted_quote);
      expect(record.approvedChannels).toEqual([]);
      expect(record.withdrawnAt).toBeNull();
      expect(record.withdrawnChannels).toEqual([]);
    }
  });

  test("every difference between source and display text is a declared my-child edit", () => {
    for (const record of registry) {
      expect(applyDisplayEdits(record.sourceText, record.displayEdits)).toBe(record.displayText);
      for (const edit of record.displayEdits) {
        expect(edit).toEqual({ kind: "my_child_substitution", from: "[my child]", to: "my child" });
      }
      expect(record.displayText).not.toMatch(/[\[\]]/);
    }
    expect(registry.filter((r) => r.displayEdits.length === 0).map((r) => r.id)).toEqual([
      "PT-03",
      "PT-06",
    ]);
  });

  test.each(["marketing_web", "social_preview", "download"] as const)(
    "publishes zero parent accounts on %s today and reports awaiting_verified_records",
    (channel) => {
      const publication = project(channel);
      expect(publication.parentAccounts).toEqual([]);
      expect(publication.parentAccountsStatus).toEqual({
        state: "awaiting_verified_records",
        required: 6,
        publishable: 0,
      });

      const { accounts, excluded } = selectPublishableParentAccounts(registry, channel);
      expect(accounts).toEqual([]);
      expect(excluded.map((e) => [e.id, e.reason])).toEqual(
        registry.map((r) => [r.id, "not_verified"])
      );

      const serialized = JSON.stringify(publication);
      for (const testimonial of payload.parent_testimonials) {
        expect(serialized).not.toContain(testimonial.redacted_quote);
        expect(serialized).not.toContain(testimonial.consent_record_hash);
        expect(serialized).not.toContain(testimonial.testimonial_id);
      }
      for (const record of registry) {
        expect(serialized).not.toContain(record.displayText);
      }
    }
  );

  test("channel approval alone does not publish an unverified record", () => {
    const approvedOnly = registry.map((r) => ({
      ...r,
      approvedChannels: ["marketing_web"] as PublicationChannel[],
    }));
    expect(selectPublishableParentAccounts(approvedOnly, "marketing_web").accounts).toEqual([]);
  });
});

describe("Parent accounts — gate behaviour with a verified fixture registry", () => {
  test("all six publish on marketing_web and the status is published", () => {
    const publication = project("marketing_web", { parentAccountRecords: fixtureRegistry() });
    expect(publication.parentAccounts.map((a) => a.id)).toEqual([
      "FX-01",
      "FX-02",
      "FX-03",
      "FX-04",
      "FX-05",
      "FX-06",
    ]);
    expect(publication.parentAccountsStatus).toEqual({
      state: "published",
      required: 6,
      publishable: 6,
    });
    expect(publication.parentAccounts[0]).toEqual({
      id: "FX-01",
      theme: "Fixture theme 1",
      displayText: "Fixture account 1: my child finished the reading block without a reminder.",
      attribution: "Fixture parent",
    });
  });

  test("a record not approved for social_preview is absent there and present on marketing_web", () => {
    const records = fixtureRegistry();
    records[2].approvedChannels = ["marketing_web", "download"];

    const social = project("social_preview", { parentAccountRecords: records });
    expect(social.parentAccounts.map((a) => a.id)).toEqual([
      "FX-01",
      "FX-02",
      "FX-04",
      "FX-05",
      "FX-06",
    ]);
    expect(social.parentAccountsStatus).toEqual({ state: "partial", required: 6, publishable: 5 });

    const web = project("marketing_web", { parentAccountRecords: records });
    expect(web.parentAccounts).toHaveLength(6);

    expect(
      selectPublishableParentAccounts(records, "social_preview").excluded
    ).toEqual([
      { id: "FX-03", reason: "channel_not_approved", detail: "not approved for social_preview" },
    ]);
  });

  test("a withdrawal removes only that account and flips the status to partial", () => {
    const records = fixtureRegistry();
    const publication = project("marketing_web", {
      parentAccountRecords: records,
      withdrawals: [{ id: "FX-04", withdrawnAt: "2026-11-20T09:00:00Z" }],
    });
    expect(publication.parentAccounts.map((a) => a.id)).toEqual([
      "FX-01",
      "FX-02",
      "FX-03",
      "FX-05",
      "FX-06",
    ]);
    expect(publication.parentAccountsStatus).toEqual({
      state: "partial",
      required: 6,
      publishable: 5,
    });
    expect(JSON.stringify(publication)).not.toContain("Fixture account 4");

    // The registry passed in is not mutated by the withdrawal.
    expect(records[3].withdrawnAt).toBeNull();
    expect(project("marketing_web", { parentAccountRecords: records }).parentAccounts).toHaveLength(6);
  });

  test("a channel-scoped withdrawal removes the account from that channel only", () => {
    const withdrawals = [
      { id: "FX-02", channels: ["social_preview"] as PublicationChannel[], withdrawnAt: "2026-11-20T09:00:00Z" },
    ];
    const social = project("social_preview", { parentAccountRecords: fixtureRegistry(), withdrawals });
    expect(social.parentAccounts.map((a) => a.id)).toEqual([
      "FX-01",
      "FX-03",
      "FX-04",
      "FX-05",
      "FX-06",
    ]);
    expect(social.parentAccountsStatus.state).toBe("partial");

    const web = project("marketing_web", { parentAccountRecords: fixtureRegistry(), withdrawals });
    expect(web.parentAccounts).toHaveLength(6);
    expect(web.parentAccountsStatus.state).toBe("published");
  });

  test("a withdrawal naming an unknown record is an error, not a no-op", () => {
    expect(() =>
      project("marketing_web", {
        parentAccountRecords: fixtureRegistry(),
        withdrawals: [{ id: "FX-99", withdrawnAt: "2026-11-20T09:00:00Z" }],
      })
    ).toThrow(/unknown record: FX-99/i);
  });

  test("a record withdrawn in the registry itself is not published", () => {
    const records = fixtureRegistry();
    records[0].withdrawnAt = "2026-11-01T00:00:00Z";
    records[1].withdrawnChannels = ["marketing_web"];
    const { accounts, excluded } = selectPublishableParentAccounts(records, "marketing_web");
    expect(accounts.map((a) => a.id)).toEqual(["FX-03", "FX-04", "FX-05", "FX-06"]);
    expect(excluded.map((e) => [e.id, e.reason])).toEqual([
      ["FX-01", "withdrawn"],
      ["FX-02", "withdrawn"],
    ]);
    // With an evaluation time, a withdrawal dated later than it is not yet in effect.
    expect(
      selectPublishableParentAccounts(records, "marketing_web", "2026-10-01T00:00:00Z").accounts.map(
        (a) => a.id
      )
    ).toEqual(["FX-01", "FX-03", "FX-04", "FX-05", "FX-06"]);
  });

  test("a record whose display text differs beyond its declared edits is excluded and reported", () => {
    const reworded = fixtureRegistry();
    reworded[4].displayText = reworded[4].displayText.replace("finished", "loved");

    const undeclared = fixtureRegistry();
    undeclared[1].displayEdits = [];

    const disguised = fixtureRegistry();
    disguised[5].displayEdits = [
      { kind: "my_child_substitution", from: "[my child]", to: "my child" },
      { kind: "my_child_substitution", from: "finished", to: "loved" },
    ];
    disguised[5].displayText = disguised[5].displayText.replace("finished", "loved");

    for (const [records, id, reason] of [
      [reworded, "FX-05", "unexplained_display_difference"],
      [undeclared, "FX-02", "unexplained_display_difference"],
      [disguised, "FX-06", "invalid_display_edit"],
    ] as const) {
      const { accounts, excluded } = selectPublishableParentAccounts(records, "marketing_web");
      expect(accounts.map((a) => a.id)).not.toContain(id);
      expect(accounts).toHaveLength(5);
      expect(excluded.map((e) => [e.id, e.reason])).toEqual([[id, reason]]);

      const publication = project("marketing_web", { parentAccountRecords: records });
      expect(publication.parentAccounts.map((a) => a.id)).not.toContain(id);
      expect(publication.parentAccountsStatus).toEqual({
        state: "partial",
        required: 6,
        publishable: 5,
      });
    }
  });

  test("unverified, placeholder-consent and identifying records are held back", () => {
    const records = fixtureRegistry();
    records[0].verificationStatus = "COMPOSITE_PILOT_FEEDBACK_PREVIEW";
    records[1].consentRecordHash = "preview-sha256-pt02-4b8c";
    records[2].sourceText = "Fixture account 3: my son finished the reading block.";
    records[2].displayText = records[2].sourceText;
    records[2].displayEdits = [];

    const { accounts, excluded } = selectPublishableParentAccounts(records, "marketing_web");
    expect(accounts.map((a) => a.id)).toEqual(["FX-04", "FX-05", "FX-06"]);
    expect(excluded.map((e) => [e.id, e.reason])).toEqual([
      ["FX-01", "not_verified"],
      ["FX-02", "placeholder_consent_record"],
      ["FX-03", "forbidden_token"],
    ]);
  });

  test("published parent accounts never carry consentRecordHash, sourceText or verificationStatus", () => {
    const records = fixtureRegistry();
    for (const channel of ["marketing_web", "social_preview", "download"] as const) {
      const publication = project(channel, { parentAccountRecords: records });
      expect(publication.parentAccounts).toHaveLength(6);
      for (const account of publication.parentAccounts) {
        expect(Object.keys(account).sort()).toEqual(["attribution", "displayText", "id", "theme"]);
        for (const key of FORBIDDEN_ACCOUNT_KEYS) {
          expect(account).not.toHaveProperty(key);
        }
      }
      const serialized = JSON.stringify(publication);
      expect(serialized).not.toMatch(/consentRecordHash|sourceText|verificationStatus/);
      expect(serialized).not.toMatch(/displayEdits|approvedChannels|withdrawnAt|withdrawnChannels/);
      for (const record of records) {
        expect(serialized).not.toContain(record.consentRecordHash);
        expect(serialized).not.toContain(record.sourceText);
        expect(serialized).not.toContain(record.verificationStatus);
      }
    }
  });
});
