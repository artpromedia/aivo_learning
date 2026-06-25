import { describe, expect, it } from "vitest";
import {
  decideBrainMutationAccess,
  decideDistrictAnalyticsAccess,
  decideParentPrivateNoteAccess,
  decideRosterAccess,
  decideTenantProvisioning,
  decideTenantRead,
} from "../services/tenant-policy.js";

describe("tenant policy", () => {
  it("parent retains brain mutation access", () => {
    expect(decideBrainMutationAccess("parent").allowed).toBe(true);
  });

  it("teacher cannot mutate brain", () => {
    expect(decideBrainMutationAccess("teacher").allowed).toBe(false);
  });

  it("district admin can view aggregate analytics", () => {
    expect(decideDistrictAnalyticsAccess("district_admin").allowed).toBe(true);
  });

  it("district admin cannot read parent private notes", () => {
    expect(decideParentPrivateNoteAccess("district_admin").allowed).toBe(false);
  });

  it("school admin cannot read parent private notes", () => {
    expect(decideParentPrivateNoteAccess("school_admin").allowed).toBe(false);
  });

  it("parent can read parent private notes", () => {
    expect(decideParentPrivateNoteAccess("parent").allowed).toBe(true);
  });

  it("parent cannot access roster import", () => {
    expect(decideRosterAccess("parent").allowed).toBe(false);
  });

  it("district admin can access roster import", () => {
    expect(decideRosterAccess("district_admin").allowed).toBe(true);
  });

  it("school admin can import its roster but cannot provision the hierarchy", () => {
    expect(decideRosterAccess("school_admin").allowed).toBe(true);
    expect(decideTenantProvisioning("school_admin").allowed).toBe(false);
  });

  it("district/platform/service may provision districts, schools, classes", () => {
    expect(decideTenantProvisioning("district_admin").allowed).toBe(true);
    expect(decideTenantProvisioning("platform_admin").allowed).toBe(true);
    expect(decideTenantProvisioning("service").allowed).toBe(true);
  });

  it("teacher/parent cannot provision the tenant hierarchy", () => {
    expect(decideTenantProvisioning("teacher").allowed).toBe(false);
    expect(decideTenantProvisioning("parent").allowed).toBe(false);
  });

  it("missing role rejects everything", () => {
    expect(decideRosterAccess(undefined).allowed).toBe(false);
    expect(decideDistrictAnalyticsAccess(undefined).allowed).toBe(false);
    expect(decideBrainMutationAccess(undefined).allowed).toBe(false);
    expect(decideTenantProvisioning(undefined).allowed).toBe(false);
    expect(decideTenantRead(undefined).allowed).toBe(false);
  });

  it("tenant-read admits admins (incl. school) but excludes parents/learners", () => {
    expect(decideTenantRead("school_admin").allowed).toBe(true);
    expect(decideTenantRead("district_admin").allowed).toBe(true);
    expect(decideTenantRead("platform_admin").allowed).toBe(true);
    expect(decideTenantRead("service").allowed).toBe(true);
    expect(decideTenantRead("parent").allowed).toBe(false);
    expect(decideTenantRead("learner").allowed).toBe(false);
    expect(decideTenantRead("teacher").allowed).toBe(false);
  });
});
