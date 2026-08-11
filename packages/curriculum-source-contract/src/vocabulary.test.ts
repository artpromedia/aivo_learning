import { describe, expect, it } from "vitest";
import {
  CONNECTOR_KINDS,
  REFRESH_CADENCE_HOURS,
  REFRESH_CADENCES,
  SOURCE_VERIFICATION_STATES,
  SYNC_RUN_STATUSES,
  alignmentAuthorityTypeFor,
  isConnectorKind,
} from "./vocabulary.js";

describe("vocabularies", () => {
  it("connector kinds are exactly the implemented set", () => {
    expect([...CONNECTOR_KINDS]).toEqual([
      "json_api",
      "downloadable_json",
      "csv",
      "xml",
      "html_publication",
      "pdf_publication",
      "one_roster",
      "manual_upload",
    ]);
    expect(isConnectorKind("json_api")).toBe(true);
    expect(isConnectorKind("web_crawler")).toBe(false);
  });

  it("verification states mirror curriculum_sources.verification_status exactly", () => {
    // Pinned against services/identity-svc platform-curriculum-sources.ts
    // VERIFICATION_STATUSES — the DB vocabulary this contract carries.
    expect([...SOURCE_VERIFICATION_STATES]).toEqual([
      "unverified",
      "verified",
      "disputed",
      "revoked",
    ]);
  });

  it("run statuses have no state that could represent automated verification or publication", () => {
    for (const s of SYNC_RUN_STATUSES) {
      expect(s).not.toMatch(/verif|approv|publish/);
    }
  });

  it("every cadence has an interval and manual never self-schedules", () => {
    for (const c of REFRESH_CADENCES) {
      expect(REFRESH_CADENCE_HOURS[c] !== undefined).toBe(true);
    }
    expect(REFRESH_CADENCE_HOURS.manual).toBeNull();
    expect(REFRESH_CADENCE_HOURS.daily).toBe(24);
  });

  it("authority types project onto the alignment-domain vocabulary", () => {
    expect(alignmentAuthorityTypeFor("national_ministry")).toBe("jurisdiction");
    expect(alignmentAuthorityTypeFor("standards_consortium")).toBe("jurisdiction");
    expect(alignmentAuthorityTypeFor("district_authority")).toBe("district");
  });
});
