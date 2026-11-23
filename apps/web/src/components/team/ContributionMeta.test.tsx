// @vitest-environment jsdom
/**
 * WS3 regression: the family-svc `/contributions` payload (informantConflicts
 * / touchedFields / versions) was dropped between the API and the care-team
 * surface. This test starts from the REAL wire shape and asserts all three
 * conflict states, touched fields and versions render — and that a
 * submitter the server marked `sharedWithViewer: false` never has its value
 * rendered.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import enMessages from "../../../messages/en.json";
import { adaptContributions, adaptTeamMembers, conflictValues, type ContributionsWire, type MembersWire } from "@/lib/api/wire/family";
import { mapContributorRow } from "@/lib/journey/contributor-row";
import { ContributionMeta } from "./ContributionMeta";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>(
      (acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined),
      enMessages as Record<string, unknown>,
    );
  return {
    useTranslations: (ns?: string) => {
      const fn = (key: string, vals?: Record<string, unknown>) => {
        const raw = lookup(ns ? `${ns}.${key}` : key);
        if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
        return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
      };
      return fn;
    },
  };
});

/** Real-shaped family-svc /contributions payload: two parents, conflicting
 *  communicationMode (speech vs aac), one value shared, one withheld. */
const WIRE: ContributionsWire = {
  members: [
    {
      id: "m1", kind: "parent", displayName: "Pat", email: "pat@x.test", status: "ACCEPTED",
      contributed: true, lastContributionAt: "2026-10-01T00:00:00Z",
      touchedFields: ["communicationMode"],
      versions: [{ version: 2, createdAt: "2026-10-02T00:00:00Z", touchedFields: ["communicationMode"] }],
      informantConflicts: [
        { field: "communicationMode", submitters: [
          { submittedBy: "u1", sharedWithViewer: true, value: "speech" },
          { submittedBy: "u2", sharedWithViewer: false },
        ] },
      ],
    },
    {
      id: "m2", kind: "teacher", displayName: null, email: "t@x.test", status: "PENDING",
      contributed: false, lastContributionAt: null,
      touchedFields: null, versions: [], informantConflicts: null,
    },
  ],
};

function renderInto(node: React.ReactNode): HTMLElement {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => root.render(node as never));
  return host;
}

describe("adaptContributions + ContributionMeta (WS3)", () => {
  it("maps the real wire payload keyed by member id", () => {
    const map = adaptContributions(WIRE);
    expect(map.get("m1")?.informantConflicts?.[0]?.field).toBe("communicationMode");
    expect(map.get("m2")?.informantConflicts).toBeNull();
  });

  it("renders a real conflict with the shared value and no withheld value", () => {
    const member = adaptContributions(WIRE).get("m1")!;
    const host = renderInto(<ContributionMeta member={member} />);
    const text = host.textContent ?? "";
    // Known fixed-value fields render the localized label, never the raw key.
    expect(text).toContain(enMessages.team.hub.conflicts.fieldLabels.communicationMode);
    expect(text).not.toMatch(/\bcommunicationMode\b.*:·|communicationMode · speech/);
    expect(text).toContain("speech");
    expect(text).not.toContain("aac");
    expect(text).toContain(enMessages.team.hub.conflicts.notShared);
    expect(text).toContain(enMessages.team.hub.fieldsTouched.replace("{fields}", "communicationMode"));
    expect(text).toContain(enMessages.team.hub.versions.replace("{count}", "1"));
  });

  it("falls back to the raw key for an unknown conflict field", () => {
    const member = adaptContributions(WIRE).get("m1")!;
    const unknown = { ...member, informantConflicts: [{ field: "someFutureField", submitters: [{ submittedBy: "a", sharedWithViewer: true, value: "x" }] }] };
    const host = renderInto(<ContributionMeta member={unknown} />);
    expect(host.textContent).toContain("someFutureField");
  });

  it("null informantConflicts renders the single-submitter unavailable copy", () => {
    const member = adaptContributions(WIRE).get("m2")!;
    const host = renderInto(<ContributionMeta member={member} />);
    expect(host.textContent).toContain(enMessages.team.hub.conflicts.unavailable);
    expect(host.textContent).not.toContain(enMessages.team.hub.conflicts.none);
  });

  it("[] informantConflicts renders the compared-none copy", () => {
    const member = { ...adaptContributions(WIRE).get("m2")!, informantConflicts: [] };
    const host = renderInto(<ContributionMeta member={member} />);
    expect(host.textContent).toContain(enMessages.team.hub.conflicts.none);
  });

  it("the wire→mapper join keeps the three states distinct", () => {
    const member = adaptContributions(WIRE).get("m1")!;
    const row = mapContributorRow({
      informantConflicts: member.informantConflicts!.map((c) => ({ field: c.field, values: conflictValues(c) })),
      touchedFields: member.touchedFields,
      versions: member.versions,
    });
    expect(row.conflicts?.[0]?.values).toEqual([
      { informant: "u1", sharedWithViewer: true, value: "speech" },
      { informant: "u2", sharedWithViewer: false },
    ]);
    expect(row.touchedFields).toEqual(["communicationMode"]);
    expect(row.versions?.[0]?.version).toBe(2);
    // null stays null — unavailable is never [].
    expect(mapContributorRow({ informantConflicts: null }).conflicts).toBeNull();
  });

  it("both parents are members: the primary seat is not dropped and carries versions", () => {
    // members join — the owning parent's seat used to be filtered out.
    const membersWire: MembersWire = {
      parents: [
        { id: "seat-primary", parentEmail: "pat@x.test", isPrimary: true, status: "ACTIVE", acceptedAt: "2026-09-01T00:00:00Z" },
        { id: "seat-co", parentEmail: "co@x.test", isPrimary: false, status: "ACCEPTED", acceptedAt: "2026-09-02T00:00:00Z" },
      ],
    };
    const team = adaptTeamMembers(membersWire);
    expect(team.map((m) => m.id).sort()).toEqual(["seat-co", "seat-primary"]);
    expect(team.find((m) => m.id === "seat-primary")?.isPrimary).toBe(true);
    expect(team.find((m) => m.id === "seat-primary")?.status).toBe("accepted");

    // hub join — a real-shaped payload with both parents' versions.
    const wire: ContributionsWire = {
      members: [
        {
          id: "seat-primary", kind: "parent", displayName: "Pat", email: "pat@x.test", status: "ACTIVE", isPrimary: true,
          contributed: true, lastContributionAt: "2026-10-02T00:00:00Z",
          touchedFields: ["review.note"],
          versions: [{ version: 1, createdAt: "2026-10-02T00:00:00Z", touchedFields: ["review.note"] }],
          informantConflicts: [
            { field: "communicationMode", submitters: [
              { submittedBy: "u1", sharedWithViewer: true, value: "speech" },
              { submittedBy: "u2", sharedWithViewer: true, value: "aac" },
            ] },
          ],
        },
        {
          id: "seat-co", kind: "parent", displayName: "Co", email: "co@x.test", status: "ACCEPTED",
          contributed: true, lastContributionAt: "2026-10-03T00:00:00Z",
          touchedFields: ["review.note"],
          versions: [{ version: 1, createdAt: "2026-10-03T00:00:00Z", touchedFields: ["review.note"] }],
          informantConflicts: [
            { field: "communicationMode", submitters: [
              { submittedBy: "u1", sharedWithViewer: true, value: "speech" },
              { submittedBy: "u2", sharedWithViewer: true, value: "aac" },
            ] },
          ],
        },
      ],
    };
    const byId = adaptContributions(wire);
    for (const id of ["seat-primary", "seat-co"]) {
      const member = byId.get(id)!;
      expect(member).toBeTruthy();
      expect(member.versions?.length).toBe(1);
      const host = renderInto(<ContributionMeta member={member} />);
      expect(host.textContent).toContain("review.note");
    }
    expect(byId.get("seat-primary")?.isPrimary).toBe(true);
  });

  it("displays conflict status (Pending vs Resolved), contributor role, and date", () => {
    const member = adaptContributions(WIRE).get("m1")!;
    const withStatuses = {
      ...member,
      informantConflicts: [
        {
          field: "communicationMode",
          status: "pending",
          createdAt: "2026-10-01T12:00:00Z",
          submitters: [
            { submittedBy: "u1", role: "parent", sharedWithViewer: true, value: "speech" },
            { submittedBy: "u2", role: "teacher", sharedWithViewer: false, value: "aac" },
          ],
        },
        {
          field: "responseMethod",
          status: "resolved",
          createdAt: "2026-10-02T12:00:00Z",
          submitters: [{ submittedBy: "u1", role: "parent", sharedWithViewer: true, value: "touch" }],
        },
      ],
    };
    const host = renderInto(<ContributionMeta member={withStatuses} />);
    const text = host.textContent ?? "";
    expect(text).toContain("Pending");
    expect(text).toContain("Resolved");
    expect(text).toContain("Parent");
    expect(text).toContain("2026-10-01");
    expect(text).toContain("2026-10-02");
    expect(text).not.toContain("aac");
  });
});
