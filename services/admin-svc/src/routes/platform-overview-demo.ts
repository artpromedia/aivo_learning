import type { FastifyInstance } from "fastify";
import { retiredStaffAlias } from "../lib/legacy-staff-boundary.js";

/** Retain method and path during cutover. No demonstration fixtures run against customer tables. */
export function registerPlatformOverviewDemoRoutes(app: FastifyInstance) {
  app.get("/api/admin/overview/kpis", retiredStaffAlias);
  app.get("/api/admin/overview/users", retiredStaffAlias);
  app.get("/api/admin/overview/districts", retiredStaffAlias);
  app.get("/api/admin/overview/tenants", retiredStaffAlias);
  app.get("/api/admin/overview/learners", retiredStaffAlias);
  app.get("/api/admin/overview/team", retiredStaffAlias);
  app.get("/api/admin/overview/activity", retiredStaffAlias);
  app.get("/api/admin/overview/role-cards", retiredStaffAlias);
  app.get("/api/admin/overview/flags", retiredStaffAlias);
  app.get("/api/admin/overview/pilots-list", retiredStaffAlias);
  app.get("/api/admin/overview/billing", retiredStaffAlias);
  app.get("/api/admin/overview/billing-kpis", retiredStaffAlias);
  app.post("/api/admin/overview/pilots", retiredStaffAlias);
  app.post("/api/admin/overview/enterprises", retiredStaffAlias);
  app.post("/api/admin/overview/schools", retiredStaffAlias);
  app.post("/api/admin/overview/teachers", retiredStaffAlias);
}
