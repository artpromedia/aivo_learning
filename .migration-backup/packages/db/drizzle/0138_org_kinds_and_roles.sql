-- §12.3 / §4 — distinct nonprofit & foundation org types + their admin roles.
-- Nonprofit/foundation sponsors share the B2B seat/entitlement mechanics with
-- districts but are their own tenant category with their own admin role, so the
-- platform can provision, scope, and report on them distinctly instead of
-- folding them into B2B_DISTRICT. Additive + idempotent (IF NOT EXISTS); on
-- PostgreSQL 12+ ADD VALUE is transaction-safe as long as the value is not used
-- in the same transaction (it is not — only consumed by later migrations/code).
ALTER TYPE "tenant_type" ADD VALUE IF NOT EXISTS 'B2B_NONPROFIT';
--> statement-breakpoint
ALTER TYPE "tenant_type" ADD VALUE IF NOT EXISTS 'B2B_FOUNDATION';
--> statement-breakpoint
ALTER TYPE "user_role" ADD VALUE IF NOT EXISTS 'NONPROFIT_ADMIN';
--> statement-breakpoint
ALTER TYPE "user_role" ADD VALUE IF NOT EXISTS 'FOUNDATION_ADMIN';
