import { describe, expect, it } from "vitest";

import {
  SUPPORT_PERSONA_FIXTURES,
  abuseDisclosureAlertFixture,
  adultAlertFixture,
  avaPlanAccommodationsFixture,
  avaSupportProfileFixture,
  benSupportProfileFixture,
  danielSupportProfileFixture,
  graceSupportProfileFixture,
  lucasSupportProfileFixture,
  mayaSupportProfileFixture,
  niaSupportProfileFixture,
  omarSupportProfileFixture,
  tomiSupportProfileFixture,
  trialRecordFixture,
  typicalSupportProfileFixture,
} from "./learner-support-fixtures.js";
import {
  ACCESS_INPUTS,
  ADULT_ALERT_DEFAULT_URGENCY,
  ADULT_ALERT_REASONS,
  ADULT_ALERT_RECIPIENT_ROLES,
  CHOICE_LOADS,
  COMMUNICATION_MODES,
  CONTENT_EXCLUSION_SOURCES,
  CONTENT_TOPICS,
  EARLY_COMMUNICATION_STAGES,
  EARLY_STAGE_CHOICE_LOAD,
  EARLY_STAGE_READING_LOAD,
  HEARING_STATUSES,
  LEARNER_PRESENTATION_KEYS,
  PROMPT_LEVELS,
  READING_LOADS,
  RECEPTIVE_LEVELS,
  REGULATION_SUPPORTS,
  REGULATION_TRIGGERS,
  REPORTED_CATEGORIES,
  SENSORY_CHANNELS,
  SENSORY_SENSITIVITY_LEVELS,
  SUPPORT_AGE_BANDS,
  SUPPORT_CONTEXT_KEYS,
  SUPPORT_RESPONSE_MODES,
  SUPPORT_TOKENS,
  VISION_STATUSES,
  academicTargetFor,
  adultAlertIssues,
  presentationFor,
  speechRequiredFor,
  subjectsAndTutorsFor,
  supportAgeBandFor,
  supportContextFor,
  trialEvidenceKind,
  HEALTH_SAFETY_FIELDS,
  type LearnerSupportProfile,
} from "./learner-support.js";
import { LEARNER_SAFETY_CATEGORIES } from "./learner-safety.js";
import {
  LEARNER_SUPPORT_SCHEMAS_PARSE_AS_CONTRACT_TYPES,
  adultAlertSchema,
  learnerPresentationSchema,
  learnerSupportProfileSchema,
  supportContextWireSchema,
  trialRecordSchema,
} from "./learner-support-schema.js";

const SUBJECTS = ["math", "reading", "science", "life_skills"] as const;
const ENTITLED = {
  subjects: ["math", "reading", "science", "social_studies", "coding"],
  tutors: ["nova", "sage", "spark", "echo", "harmony", "compass"],
} as const;

type Mutation = { name: string; apply: (profile: LearnerSupportProfile) => LearnerSupportProfile };

/**
 * Every change a non-academic section can take. None of them touches
 * `academic`, `earlyLearning` or `parentAccommodations`, which are the only
 * inputs allowed to move academic demand.
 */
function nonAcademicMutations(): Mutation[] {
  const mutations: Mutation[] = [];
  const add = (name: string, apply: Mutation["apply"]): void => {
    mutations.push({ name, apply });
  };

  for (const mode of COMMUNICATION_MODES) {
    add(`communication.primary=${mode}`, (p) => ({
      ...p,
      communication: { ...p.communication, primary: mode, expressive: [mode] },
    }));
  }
  add("communication.expressive=all", (p) => ({
    ...p,
    communication: { ...p.communication, expressive: [...COMMUNICATION_MODES] },
  }));
  for (const receptive of RECEPTIVE_LEVELS) {
    add(`communication.receptive=${receptive}`, (p) => ({ ...p, communication: { ...p.communication, receptive } }));
  }
  add("communication.aac=set", (p) => ({
    ...p,
    communication: { ...p.communication, aac: { system: "board", symbolSet: "mulberry", gridSize: 8, vocabularyRef: null } },
  }));
  add("communication.signLanguage=ASL", (p) => ({ ...p, communication: { ...p.communication, signLanguage: "ASL" } }));
  add("communication.communicationLocale=es", (p) => ({
    ...p,
    communication: { ...p.communication, communicationLocale: "es" },
  }));
  for (const flag of ["speechOptional", "speechIntelligibilitySupport", "fluencySupport", "vocalTics"] as const) {
    add(`communication.${flag}=true`, (p) => ({ ...p, communication: { ...p.communication, [flag]: true } }));
  }

  for (const input of ACCESS_INPUTS) {
    add(`access.primary=${input}`, (p) => ({ ...p, access: { ...p.access, primary: input, inputs: [input] } }));
  }
  add("access.inputs=all", (p) => ({ ...p, access: { ...p.access, inputs: [...ACCESS_INPUTS] } }));
  add("access.timing", (p) => ({
    ...p,
    access: { ...p.access, scanDelayMs: 4000, dwellMs: 1500, minTargetPx: 96, oneHanded: true, reviewAt: "2027-01-01" },
  }));
  add("access.confirmBeforeSubmit=true", (p) => ({ ...p, access: { ...p.access, confirmBeforeSubmit: true } }));

  for (const vision of VISION_STATUSES) {
    add(`sensory.vision=${vision}`, (p) => ({ ...p, sensory: { ...p.sensory, vision } }));
  }
  for (const hearing of HEARING_STATUSES) {
    add(`sensory.hearing=${hearing}`, (p) => ({ ...p, sensory: { ...p.sensory, hearing } }));
  }
  for (const channel of SENSORY_CHANNELS) {
    for (const level of SENSORY_SENSITIVITY_LEVELS) {
      add(`sensory.sensitivities.${channel}=${level}`, (p) => ({
        ...p,
        sensory: { ...p.sensory, sensitivities: { ...p.sensory.sensitivities, [channel]: level } },
      }));
    }
  }
  for (const flag of ["photosensitive", "lowStimulation", "tactileOutput"] as const) {
    add(`sensory.${flag}=true`, (p) => ({ ...p, sensory: { ...p.sensory, [flag]: true } }));
  }
  add("sensory.readAloudRate=0.7", (p) => ({ ...p, sensory: { ...p.sensory, readAloudRate: 0.7 } }));

  add("regulation.triggers=all", (p) => ({ ...p, regulation: { ...p.regulation, triggers: [...REGULATION_TRIGGERS] } }));
  add("regulation.supports=all", (p) => ({ ...p, regulation: { ...p.regulation, supports: [...REGULATION_SUPPORTS] } }));
  add("regulation.sessionMinutes=5", (p) => ({
    ...p,
    regulation: { ...p.regulation, sessionMinutes: { value: 5, source: "adult_report" }, breakPreference: "calm" },
  }));
  add("regulation.demandStyle=declarative", (p) => ({ ...p, regulation: { ...p.regulation, demandStyle: "declarative" } }));

  add("energy.fatigueSensitive=true", (p) => ({ ...p, energy: { ...p.energy, fatigueSensitive: true } }));
  add("energy.returnToLearn=set", (p) => ({
    ...p,
    energy: { ...p.energy, returnToLearn: { maxMinutes: 10, until: "2027-02-01" } },
  }));

  add("healthSafety=all", (p) => ({ ...p, healthSafety: { seizurePlanOnFile: true, checkWhenUnresponsive: true } }));

  add("contentExclusions=all", (p) => ({
    ...p,
    contentExclusions: CONTENT_TOPICS.flatMap((topic) => CONTENT_EXCLUSION_SOURCES.map((source) => ({ topic, source }))),
  }));
  for (const topic of CONTENT_TOPICS) {
    add(`contentExclusions=${topic}`, (p) => ({ ...p, contentExclusions: [{ topic, source: "parent" }] }));
  }

  add("reportedContext=all", (p) => ({ ...p, reportedContext: { categories: [...REPORTED_CATEGORIES] } }));
  for (const category of REPORTED_CATEGORIES) {
    add(`reportedContext=${category}`, (p) => ({ ...p, reportedContext: { categories: [category] } }));
  }

  return mutations;
}

describe("vocabularies", () => {
  it("spells the reported categories as the IEP federal baseline pack spells them", () => {
    expect(REPORTED_CATEGORIES.slice(0, 14)).toEqual([
      "autism",
      "deaf_blindness",
      "deafness",
      "emotional_disturbance",
      "hearing_impairment",
      "intellectual_disability",
      "multiple_disabilities",
      "orthopedic_impairment",
      "other_health_impairment",
      "specific_learning_disability",
      "speech_or_language_impairment",
      "traumatic_brain_injury",
      "visual_impairment",
      "developmental_delay",
    ]);
    expect(REPORTED_CATEGORIES.slice(14)).toEqual([
      "adhd",
      "anxiety",
      "epilepsy_or_photosensitivity",
      "gifted_or_twice_exceptional",
    ]);
  });

  it("has seven early communication stages and the D16 topic list", () => {
    expect(EARLY_COMMUNICATION_STAGES).toHaveLength(7);
    expect(CONTENT_TOPICS).toEqual([
      "food_and_eating",
      "body_and_weight",
      "death_and_grief",
      "suicide_and_self_harm",
      "abuse_and_personal_safety",
      "family_structure",
      "romance",
      "violence",
    ]);
  });

  it("keeps every closed list free of duplicates", () => {
    for (const list of [
      COMMUNICATION_MODES,
      ACCESS_INPUTS,
      REGULATION_TRIGGERS,
      REGULATION_SUPPORTS,
      EARLY_COMMUNICATION_STAGES,
      CONTENT_TOPICS,
      REPORTED_CATEGORIES,
      SUPPORT_TOKENS,
      SUPPORT_RESPONSE_MODES,
      PROMPT_LEVELS,
      ADULT_ALERT_REASONS,
      ADULT_ALERT_RECIPIENT_ROLES,
      SUPPORT_AGE_BANDS,
      LEARNER_SAFETY_CATEGORIES,
    ]) {
      expect(new Set<string>(list).size).toBe(list.length);
    }
  });

  it("orders the prompt hierarchy from least to most support", () => {
    expect(PROMPT_LEVELS[0]).toBe("independent");
    expect(PROMPT_LEVELS.at(-1)).toBe("full_physical");
  });
});

describe("D1: non-academic sections never move academic demand", () => {
  const mutations = nonAcademicMutations();

  it("covers every non-academic section", () => {
    for (const section of ["communication", "access", "sensory", "regulation", "energy", "healthSafety", "contentExclusions", "reportedContext"]) {
      expect(mutations.some((m) => m.name.startsWith(section))).toBe(true);
    }
    expect(mutations.length).toBeGreaterThan(100);
  });

  for (const persona of SUPPORT_PERSONA_FIXTURES) {
    it(`${persona.name}: the academic target, subjects, tutors, choice load and reading load do not change`, () => {
      for (const subject of SUBJECTS) {
        const target = academicTargetFor(persona.profile, subject);
        const base = presentationFor(persona.profile, subject, persona.adult);
        for (const mutation of mutations) {
          const changed = mutation.apply(persona.profile);
          const label = `${persona.name} / ${subject} / ${mutation.name}`;
          expect(academicTargetFor(changed, subject), label).toEqual(target);
          expect(subjectsAndTutorsFor(changed, ENTITLED), label).toEqual({
            subjects: [...ENTITLED.subjects],
            tutors: [...ENTITLED.tutors],
          });
          const presentation = presentationFor(changed, subject, persona.adult);
          expect(presentation.choiceLoad, label).toBe(base.choiceLoad);
          expect(presentation.readingLoad, label).toBe(base.readingLoad);
        }
      }
    });
  }

  it("a learner whose only change is eye gaze or switch access keeps the same academic presentation", () => {
    for (const input of ["eye_gaze", "switch_1", "switch_2", "head_pointer"] as const) {
      const changed: LearnerSupportProfile = {
        ...typicalSupportProfileFixture,
        access: { ...typicalSupportProfileFixture.access, primary: input, inputs: [input] },
      };
      for (const subject of SUBJECTS) {
        expect(academicTargetFor(changed, subject)).toEqual(academicTargetFor(typicalSupportProfileFixture, subject));
        const before = presentationFor(typicalSupportProfileFixture, subject);
        const after = presentationFor(changed, subject);
        expect(after.choiceLoad).toBe(before.choiceLoad);
        expect(after.readingLoad).toBe(before.readingLoad);
        expect(after.speechRequired).toBe(before.speechRequired);
      }
    }
  });

  it("a placed subject is presented at full choice and grade reading load whatever the communication mode", () => {
    for (const profile of [mayaSupportProfileFixture, danielSupportProfileFixture, niaSupportProfileFixture, benSupportProfileFixture, omarSupportProfileFixture]) {
      const presentation = presentationFor(profile, "math");
      expect(presentation.choiceLoad).toBe(6);
      expect(presentation.readingLoad).toBe("grade");
      expect(academicTargetFor(profile, "math").kind).toBe("grade_level");
    }
  });

  it("the presentation carries no subject, tutor or grade key", () => {
    for (const persona of SUPPORT_PERSONA_FIXTURES) {
      expect(Object.keys(presentationFor(persona.profile, "math", persona.adult)).sort()).toEqual([...LEARNER_PRESENTATION_KEYS].sort());
    }
  });
});

describe("what does set choice load and reading load", () => {
  it("an early learning stage sets both, only for a subject with no placement", () => {
    for (const stage of EARLY_COMMUNICATION_STAGES) {
      const profile: LearnerSupportProfile = {
        ...tomiSupportProfileFixture,
        earlyLearning: { stage, assessedAt: "2026-12-05T12:00:00Z", source: "observational_baseline" },
      };
      const presentation = presentationFor(profile, "math");
      expect(presentation.choiceLoad).toBe(EARLY_STAGE_CHOICE_LOAD[stage]);
      expect(presentation.readingLoad).toBe(EARLY_STAGE_READING_LOAD[stage]);
      expect(academicTargetFor(profile, "math")).toEqual({ kind: "early_learning", subject: "math", stage });
    }
  });

  it("a measured placement wins over a recorded early stage", () => {
    const profile: LearnerSupportProfile = {
      ...mayaSupportProfileFixture,
      earlyLearning: { stage: "concrete_symbols", assessedAt: "2026-12-05T12:00:00Z", source: "team_report" },
    };
    expect(academicTargetFor(profile, "math").kind).toBe("grade_level");
    expect(presentationFor(profile, "math").choiceLoad).toBe(6);
    expect(presentationFor(profile, "math").readingLoad).toBe("grade");
    expect(academicTargetFor(profile, "life_skills")).toEqual({
      kind: "early_learning",
      subject: "life_skills",
      stage: "concrete_symbols",
    });
  });

  it("a subject with no placement and no early stage is honestly not placed", () => {
    expect(academicTargetFor(typicalSupportProfileFixture, "life_skills")).toEqual({
      kind: "not_placed",
      subject: "life_skills",
    });
  });

  it("only an explicit adult choice reduces a placed subject", () => {
    const parentChoice: LearnerSupportProfile = {
      ...typicalSupportProfileFixture,
      parentAccommodations: ["reduced_choices", "simplified_language"],
    };
    expect(presentationFor(parentChoice, "math").choiceLoad).toBe(3);
    expect(presentationFor(parentChoice, "math").readingLoad).toBe("short");
    const planChoice = presentationFor(typicalSupportProfileFixture, "math", { accommodations: ["reduced_choices"] });
    expect(planChoice.choiceLoad).toBe(3);
    expect(planChoice.readingLoad).toBe("grade");
    expect(academicTargetFor(parentChoice, "math")).toEqual(academicTargetFor(typicalSupportProfileFixture, "math"));
  });

  it("an adult choice never raises an early learner's load", () => {
    const profile: LearnerSupportProfile = { ...tomiSupportProfileFixture, parentAccommodations: ["reduced_choices"] };
    expect(presentationFor(profile, "math").choiceLoad).toBe(2);
  });

  it("orders the loads from least to most", () => {
    expect([...CHOICE_LOADS]).toEqual([2, 3, 4, 6]);
    expect([...READING_LOADS]).toEqual(["none", "symbols", "short", "grade"]);
  });
});

describe("response modes and speech", () => {
  it("typing is a response mode for any learner who types", () => {
    expect(presentationFor(mayaSupportProfileFixture, "math").responseModes).toContain("typing");
    expect(presentationFor(danielSupportProfileFixture, "math").responseModes).toContain("typing");
    expect(presentationFor(omarSupportProfileFixture, "math").responseModes[0]).toBe("typing");
  });

  it("AAC is a response mode at every level", () => {
    for (const persona of SUPPORT_PERSONA_FIXTURES) {
      for (const subject of SUBJECTS) {
        expect(presentationFor(persona.profile, subject, persona.adult).responseModes).toContain("aac");
      }
    }
  });

  it("puts the learner's primary access route first and never returns an unknown mode", () => {
    expect(presentationFor(danielSupportProfileFixture, "math").responseModes[0]).toBe("eye_gaze");
    expect(presentationFor(tomiSupportProfileFixture, "math").responseModes[0]).toBe("switch");
    expect(presentationFor(benSupportProfileFixture, "math").responseModes[0]).toBe("partner_assisted");
    for (const persona of SUPPORT_PERSONA_FIXTURES) {
      for (const mode of presentationFor(persona.profile, "math").responseModes) {
        expect(SUPPORT_RESPONSE_MODES).toContain(mode);
      }
    }
  });

  it("speech is required only when it is the primary mode and not optional", () => {
    expect(speechRequiredFor(typicalSupportProfileFixture)).toBe(true);
    expect(speechRequiredFor(lucasSupportProfileFixture)).toBe(false);
    for (const mode of COMMUNICATION_MODES) {
      const profile: LearnerSupportProfile = {
        ...typicalSupportProfileFixture,
        communication: { ...typicalSupportProfileFixture.communication, primary: mode, expressive: [mode] },
      };
      expect(speechRequiredFor(profile)).toBe(mode === "speech");
      expect(
        speechRequiredFor({ communication: { ...profile.communication, speechOptional: true } }),
      ).toBe(false);
    }
  });
});

describe("presentation from the sensory, access and energy sections", () => {
  it("a Deaf signer gets captions, no required audio, and no reduction", () => {
    const presentation = presentationFor(niaSupportProfileFixture, "reading");
    expect(presentation.captionsRequired).toBe(true);
    expect(presentation.audioRequired).toBe(false);
    expect(presentation.speechRequired).toBe(false);
    expect(presentation.readingLoad).toBe("grade");
    expect(presentation.choiceLoad).toBe(6);
  });

  it("a blind learner requires audio", () => {
    expect(presentationFor(omarSupportProfileFixture, "math").audioRequired).toBe(true);
  });

  it("an early learner who can hear gets spoken prompts, and a deaf-blind learner is never required to hear", () => {
    expect(presentationFor(tomiSupportProfileFixture, "math").audioRequired).toBe(true);
    expect(presentationFor(benSupportProfileFixture, "math").audioRequired).toBe(false);
    expect(presentationFor(benSupportProfileFixture, "math").captionsRequired).toBe(true);
  });

  it("photosensitivity, CVI and sound or light sensitivity turn low stimulation on", () => {
    expect(presentationFor(graceSupportProfileFixture, "math").stimulation).toBe("low");
    expect(presentationFor(graceSupportProfileFixture, "math").cviPresentation).toBe(true);
    expect(presentationFor(mayaSupportProfileFixture, "math").stimulation).toBe("low");
    expect(presentationFor(tomiSupportProfileFixture, "math").stimulation).toBe("low");
    expect(presentationFor(typicalSupportProfileFixture, "math").stimulation).toBe("standard");
  });

  it("slower access routes and AAC get extended pacing", () => {
    expect(presentationFor(danielSupportProfileFixture, "math").pacing).toBe("extended");
    expect(presentationFor(mayaSupportProfileFixture, "math").pacing).toBe("extended");
    expect(presentationFor(typicalSupportProfileFixture, "math").pacing).toBe("standard");
  });

  it("plan accommodations reach presentation without touching the target", () => {
    const presentation = presentationFor(avaSupportProfileFixture, "reading", avaPlanAccommodationsFixture);
    expect(presentation.confirmBeforeSubmit).toBe(true);
    expect(presentation.stimulation).toBe("low");
    expect(presentation.choiceLoad).toBe(6);
    expect(academicTargetFor(avaSupportProfileFixture, "reading")).toMatchObject({ kind: "grade_level", targetGrade: "3" });
  });

  it("never throws on a profile with missing optional collections", () => {
    const sparse = {
      ...typicalSupportProfileFixture,
      contentExclusions: undefined,
      parentAccommodations: undefined,
    } as unknown as LearnerSupportProfile;
    expect(() => presentationFor(sparse, "math")).not.toThrow();
    expect(() => supportContextFor(sparse, "math", { ageBand: null })).not.toThrow();
  });
});

describe("support_context", () => {
  it("has exactly the wire keys and validates", () => {
    for (const persona of SUPPORT_PERSONA_FIXTURES) {
      for (const subject of SUBJECTS) {
        const context = supportContextFor(persona.profile, subject, { ageBand: persona.ageBand, adult: persona.adult });
        expect(Object.keys(context)).toEqual([...SUPPORT_CONTEXT_KEYS]);
        expect(supportContextWireSchema.safeParse(context).success).toBe(true);
      }
    }
  });

  it("carries no id, diagnosis, reported category or health flag", () => {
    for (const persona of SUPPORT_PERSONA_FIXTURES) {
      const wire = JSON.stringify(supportContextFor(persona.profile, "math", { ageBand: persona.ageBand }));
      expect(wire).not.toContain(persona.profile.learnerId);
      for (const category of REPORTED_CATEGORIES) expect(wire).not.toContain(`"${category}"`);
      expect(wire).not.toMatch(/seizure|diagnos|iep|medication|reported/i);
    }
  });

  it("content exclusions are topic codes only, without their source", () => {
    const context = supportContextFor(lucasSupportProfileFixture, "reading", { ageBand: "8_10" });
    expect(context.content_exclusions).toEqual(["death_and_grief"]);
    expect(context.speech_optional).toBe(true);
    expect(context.fluency_support).toBe(true);
  });

  it("speech is optional on the wire for every learner whose primary mode is not speech", () => {
    expect(supportContextFor(mayaSupportProfileFixture, "math", { ageBand: "8_10" }).speech_optional).toBe(true);
    expect(supportContextFor(typicalSupportProfileFixture, "math", { ageBand: "8_10" }).speech_optional).toBe(false);
  });

  it("names the early stage only for a subject taught from the early learning graph", () => {
    expect(supportContextFor(tomiSupportProfileFixture, "math", { ageBand: "14_17" }).early_learning_stage).toBe("pre_intentional");
    expect(supportContextFor(mayaSupportProfileFixture, "math", { ageBand: "8_10" }).early_learning_stage).toBeNull();
  });

  it("puts the age-band boundary at 8", () => {
    expect(supportAgeBandFor(7)).toBe("3_7");
    expect(supportAgeBandFor(8)).toBe("8_10");
    expect(supportAgeBandFor(13)).toBe("11_13");
    expect(supportAgeBandFor(17)).toBe("14_17");
    expect(supportAgeBandFor(19)).toBe("18_21");
    expect(supportAgeBandFor(null)).toBeNull();
    expect(supportAgeBandFor(Number.NaN)).toBeNull();
  });
});

describe("trial records", () => {
  it("only an unprompted learner response is accuracy evidence", () => {
    expect(trialEvidenceKind({ source: "learner_response", promptLevel: "independent" })).toBe("accuracy");
    for (const promptLevel of PROMPT_LEVELS.slice(1)) {
      expect(trialEvidenceKind({ source: "learner_response", promptLevel })).toBe("prompt_level");
    }
    for (const promptLevel of PROMPT_LEVELS) {
      expect(trialEvidenceKind({ source: "adult_observation", promptLevel })).toBe("observational");
    }
  });

  it("validates the fixture and rejects an unknown prompt level", () => {
    expect(trialRecordSchema.safeParse(trialRecordFixture).success).toBe(true);
    expect(trialRecordSchema.safeParse({ ...trialRecordFixture, promptLevel: "hand_over_hand" }).success).toBe(false);
    expect(trialRecordSchema.safeParse({ ...trialRecordFixture, score: 1 }).success).toBe(false);
  });
});

describe("adult alerts", () => {
  it("every reason has a default urgency, and help calls outrank comfort requests", () => {
    for (const reason of ADULT_ALERT_REASONS) expect(ADULT_ALERT_DEFAULT_URGENCY[reason]).toBeDefined();
    expect(ADULT_ALERT_DEFAULT_URGENCY.get_my_adult).toBe("immediate");
    for (const reason of ["too_loud", "break", "quiet"] as const) {
      expect(ADULT_ALERT_DEFAULT_URGENCY[reason]).toBe("soon");
    }
    for (const reason of ["unresponsive", "feel_sick", "safety_concern"] as const) {
      expect(ADULT_ALERT_DEFAULT_URGENCY[reason]).toBe("immediate");
    }
  });

  it("validates the fixtures", () => {
    expect(adultAlertSchema.safeParse(adultAlertFixture).success).toBe(true);
    expect(adultAlertSchema.safeParse(abuseDisclosureAlertFixture).success).toBe(true);
    expect(adultAlertIssues(abuseDisclosureAlertFixture)).toEqual([]);
  });

  it("an abuse disclosure delivered to a parent or co-learning adult is invalid", () => {
    for (const role of ["parent", "co_learning_adult"] as const) {
      const alert = { ...abuseDisclosureAlertFixture, deliveredTo: [{ role, status: "sent" as const }] };
      expect(adultAlertIssues(alert)).toEqual([`abuse_disclosure_sent_to_${role}`]);
      expect(adultAlertSchema.safeParse(alert).success).toBe(false);
    }
  });

  it("a safety concern must name its category, and no other reason may", () => {
    expect(adultAlertSchema.safeParse({ ...abuseDisclosureAlertFixture, safetyCategory: null }).success).toBe(false);
    expect(adultAlertSchema.safeParse({ ...adultAlertFixture, safetyCategory: "distress" }).success).toBe(false);
  });

  it("has no field that could carry the child's words", () => {
    for (const key of ["text", "message", "excerpt", "transcript", "words"]) {
      expect(adultAlertSchema.safeParse({ ...abuseDisclosureAlertFixture, [key]: "x" }).success).toBe(false);
    }
  });
});

describe("profile schema", () => {
  it("accepts every persona profile", () => {
    for (const persona of SUPPORT_PERSONA_FIXTURES) {
      const parsed = learnerSupportProfileSchema.safeParse(persona.profile);
      expect(parsed.success, persona.name).toBe(true);
    }
  });

  it("holds no health field beyond the two D15 flags, which the database also enforces", () => {
    for (const persona of SUPPORT_PERSONA_FIXTURES) {
      expect(Object.keys(persona.profile.healthSafety).sort(), persona.name).toEqual([...HEALTH_SAFETY_FIELDS].sort());
    }
    const base = SUPPORT_PERSONA_FIXTURES[0]!.profile;
    expect(
      learnerSupportProfileSchema.safeParse({ ...base, healthSafety: { ...base.healthSafety, medication: "x" } }).success,
    ).toBe(false);
  });

  it("accepts the presentation of every persona", () => {
    for (const persona of SUPPORT_PERSONA_FIXTURES) {
      expect(learnerPresentationSchema.safeParse(presentationFor(persona.profile, "math", persona.adult)).success).toBe(true);
    }
  });

  it("refuses medical detail on the health flags (D15)", () => {
    for (const key of ["medications", "diagnosis", "seizurePlan", "clinicianNotes", "medicalRecord"]) {
      const profile = {
        ...typicalSupportProfileFixture,
        healthSafety: { ...typicalSupportProfileFixture.healthSafety, [key]: "x" },
      };
      expect(learnerSupportProfileSchema.safeParse(profile).success, key).toBe(false);
    }
  });

  it("refuses an unknown stage, topic, category, token and exclusion source", () => {
    const base = typicalSupportProfileFixture;
    const bad = [
      { ...base, earlyLearning: { stage: "symbolic", assessedAt: "2026-12-05T12:00:00Z", source: "team_report" } },
      { ...base, contentExclusions: [{ topic: "religion", source: "parent" }] },
      { ...base, contentExclusions: [{ topic: "romance", source: "teacher" }] },
      { ...base, reportedContext: { categories: ["dyslexia"] } },
      { ...base, parentAccommodations: ["extra_recess"] },
      { ...base, functioningLevel: "NON_VERBAL" },
    ];
    for (const profile of bad) expect(learnerSupportProfileSchema.safeParse(profile).success).toBe(false);
  });

  it("requires the primary mode and input to be among the learner's own", () => {
    const base = typicalSupportProfileFixture;
    expect(
      learnerSupportProfileSchema.safeParse({ ...base, communication: { ...base.communication, primary: "sign" } }).success,
    ).toBe(false);
    expect(learnerSupportProfileSchema.safeParse({ ...base, access: { ...base.access, primary: "eye_gaze" } }).success).toBe(false);
  });

  it("the compile-time schema guards hold", () => {
    for (const holds of Object.values(LEARNER_SUPPORT_SCHEMAS_PARSE_AS_CONTRACT_TYPES)) expect(holds).toBe(true);
  });
});
