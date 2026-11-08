import { describe, expect, it } from "vitest";
import {
  PREK_OBSERVATION_LEVELS,
  PROGRESSION_POLICY,
  PROGRESSION_POLICY_VERSION,
  classifyPreKEvidence,
  type PreKObservation,
} from "../adaptive/progression-policy.js";

const TODAY = "2026-11-08";
const obs = (level: PreKObservation["level"], date: string, transferSetting = false): PreKObservation => ({ level, date, transferSetting });

describe("PreK observation transition rule (progression-policy/2)", () => {
  it("is the versioned policy, with the four-state ladder", () => {
    expect(PROGRESSION_POLICY_VERSION).toBe("progression-policy/2");
    expect([...PREK_OBSERVATION_LEVELS]).toEqual(["independent", "prompted", "partner_assisted", "not_observed"]);
    expect(PROGRESSION_POLICY.prekMinIndependentObservations).toBe(3);
    expect(PROGRESSION_POLICY.prekMinIndependentDays).toBe(2);
    expect(PROGRESSION_POLICY.prekRequireTransferSetting).toBe(true);
  });

  it("demonstrates only from enough independent observations across days with a transfer setting", () => {
    const result = classifyPreKEvidence(
      [obs("independent", "2026-11-02"), obs("independent", "2026-11-04"), obs("independent", "2026-11-06", true)],
      TODAY,
    );
    expect(result.state).toBe("demonstrated");
    expect(result.reasons).toEqual([]);
  });

  it("never manufactures mastery from prompted, partner-assisted or not-observed records", () => {
    const supported = classifyPreKEvidence(
      [obs("prompted", "2026-11-02"), obs("partner_assisted", "2026-11-03"), obs("prompted", "2026-11-05", true), obs("prompted", "2026-11-06")],
      TODAY,
    );
    expect(supported.state).toBe("supported_only");
    expect(supported.independent).toBe(0);
    const none = classifyPreKEvidence([obs("not_observed", "2026-11-02"), obs("not_observed", "2026-11-03")], TODAY);
    expect(none.state).toBe("not_observed");
    expect(classifyPreKEvidence([], TODAY).state).toBe("not_observed");
  });

  it("stays emerging when independent evidence is thin, same-day or lacks transfer", () => {
    const sameDay = classifyPreKEvidence(
      [obs("independent", "2026-11-06"), obs("independent", "2026-11-06"), obs("independent", "2026-11-06", true)],
      TODAY,
    );
    expect(sameDay.state).toBe("emerging_independent");
    expect(sameDay.reasons.join(" ")).toMatch(/independent days 1 < 2/);
    const noTransfer = classifyPreKEvidence(
      [obs("independent", "2026-11-02"), obs("independent", "2026-11-04"), obs("independent", "2026-11-06")],
      TODAY,
    );
    expect(noTransfer.state).toBe("emerging_independent");
    expect(noTransfer.reasons.join(" ")).toMatch(/transfer setting/);
  });

  it("requires a fresh independent observation after the freshness window", () => {
    const stale = classifyPreKEvidence(
      [obs("independent", "2026-08-02"), obs("independent", "2026-08-04"), obs("independent", "2026-08-06", true)],
      TODAY,
    );
    expect(stale.state).toBe("emerging_independent");
    expect(stale.fresh).toBe(false);
    expect(stale.reasons.join(" ")).toMatch(/older than 30 days/);
  });

  it("honours a policy override without mutating the frozen default", () => {
    const relaxed = { ...PROGRESSION_POLICY, prekRequireTransferSetting: false };
    const result = classifyPreKEvidence(
      [obs("independent", "2026-11-02"), obs("independent", "2026-11-04"), obs("independent", "2026-11-06")],
      TODAY,
      relaxed,
    );
    expect(result.state).toBe("demonstrated");
    expect(PROGRESSION_POLICY.prekRequireTransferSetting).toBe(true);
  });
});
