export type { TenantContext, TenantRole } from "./tenant-context.js";
export {
  ALL_TENANT_ROLES,
  MissingTenantContextError,
  requireTenantContext,
  isFamilyOnlyTenant,
} from "./tenant-context.js";

export type { RequestContext, CreateRequestContextInput } from "./request-context.js";
export { createRequestContext } from "./request-context.js";

export type { AuditContext, BuildAuditContextInput } from "./audit-context.js";
export { buildAuditContext } from "./audit-context.js";

export { registerEnterpriseAuthHook, DEFAULT_PUBLIC_PATHS } from "./fastify-auth.js";
export type {
  EnterpriseAuthOptions,
  ImpersonatedRequestAuditEvent,
  ServiceIdentityResolution,
  ServiceIdentityResolver,
} from "./fastify-auth.js";

export { registerEnterpriseHealth } from "./fastify-health.js";
export type { HealthResponse } from "./fastify-health.js";

export {
  isImpersonation,
  isWriteMethod,
  isImpersonationExpired,
  isRouteWriteAllowlisted,
  createImpWriteAllowlist,
  decideImpersonatedRequest,
} from "./impersonation-guard.js";
export type {
  ImpersonationClaimView,
  ImpWriteAllowEntry,
  ImpWriteAllowlist,
  ImpWriteDecision,
} from "./impersonation-guard.js";

export { verifyFamilyErasureProof, type FamilyErasureProof } from "./family-erasure-proof.js";
export {
  registerGovernanceSubscriber,
  GOVERNANCE_RECEIPT_VERSION,
} from "./governance-subscriber.js";
export {
  SENSITIVE_FIELD_EXCEPTIONS,
  SENSITIVE_FIELD_PATTERNS,
  SensitiveExportFieldError,
  assertNoSensitiveFields,
  exportProjection,
  findSensitiveFields,
  isSensitiveFieldName,
  mapExportRows,
  pickExportFields,
} from "./governance-export-dto.js";
export type { SensitiveFieldFinding } from "./governance-export-dto.js";
export type {
  GovernanceHandlers,
  GovernanceSubjectRequest,
  GovernanceOperation,
  GovernanceReceipt,
  EraseResult,
  ExportResult,
} from "./governance-subscriber.js";

export {
  canReadLearnerProfile,
  canMutateLearnerProfile,
  canApproveProfileRecommendation,
  explainProfileRecommendationApprovalRefusal,
  DEFAULT_RECOMMENDATION_APPROVAL_POLICY,
  TEACHER_APPROVABLE_RECOMMENDATION_TYPES,
  CAREGIVER_APPROVABLE_RECOMMENDATION_TYPES,
  canViewDistrictAnalytics,
  canReadParentPrivateNotes,
  canSubmitTeacherObservation,
  canMutateBrainGovernanceFields,
  canManageDistrictHierarchy,
  canManageSchoolRoster,
  canViewClassLearners,
  canRunSisImport,
  canAcceptDpa,
  canExportDistrictCompliance,
} from "./role-policy.js";
export type {
  ProfileRecommendationApprovalRefusal,
  ProfileRecommendationApprovalRefusalCode,
  RecommendationApprovalContext,
  RecommendationApprovalPolicy,
} from "./role-policy.js";

export { resolveStrictCorsOrigins } from "./cors.js";
export type { StrictCorsOptions } from "./cors.js";

export { assertBootEnv } from "./boot-env.js";
export type { EnvRule, EnvKind, AssertBootEnvOptions } from "./boot-env.js";
