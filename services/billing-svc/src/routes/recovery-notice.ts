import type { FastifyInstance } from "fastify";
import { platformRecoveryParamsSchema, platformRecoveryCommandSchema } from "@aivo/admin-contracts";
import { Permission } from "@aivo/security/permissions";
import { billingControl } from "./billing-control.js";
import { readNotice, checkNoticeCommand } from "../lib/recovery-notice.js";

export function registerRecoveryNotice(app: FastifyInstance, db: any) {
  billingControl(app, db, {
    path: "/api/billing/admin/tenants/:tenantId/subscriptions/:subscriptionId/recovery-notice",
    prefix: "billing.recovery.", readKey: "billing.recovery.read",
    params: platformRecoveryParamsSchema, command: platformRecoveryCommandSchema,
    permissions: [Permission.BillingRead], writes: [Permission.BillingManage],
    read: readNotice, check: checkNoticeCommand,
  });
}
