import type { FastifyInstance } from "fastify";
import { platformPilotParamsSchema, platformPilotDecisionSchema } from "@aivo/admin-contracts";
import { Permission } from "@aivo/security/permissions";
import { billingControl } from "./billing-control.js";
import { readPilot, checkPilotDecision } from "../lib/pilot-lifecycle.js";

export function registerPilotLifecycle(app: FastifyInstance, db: any) {
  billingControl(app, db, {
    path: "/api/billing/admin/tenants/:tenantId/pilot-lifecycle",
    prefix: "pilot.", readKey: "pilot.lifecycle.read",
    params: platformPilotParamsSchema, command: platformPilotDecisionSchema,
    permissions: [Permission.TenantRead], writes: [Permission.TenantWrite, Permission.BillingManage],
    read: readPilot, check: checkPilotDecision,
  });
}
