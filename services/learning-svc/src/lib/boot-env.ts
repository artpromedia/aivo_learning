import { createPrivateKey } from "node:crypto";
import type { BootEnvContract } from "@aivo/security";
import {
  INSTRUCTION_CONTRACT_ENFORCEMENT_ENV,
  validateInstructionContractEnforcementValue,
} from "../services/instruction-contract-enforcement.js";
import { DRAFT_CONCEPT_CONTENT_ENV } from "../services/concepts/registry.js";
import { DRAFT_EXPLANATION_CONTENT_ENV } from "../services/lesson-explanations.js";
import { EXPLAINER_RENDER_DAILY_CAP_ENV, EXPLAINER_RENDER_QUEUE_MAX_ENV } from "../services/explainer-render-jobs.js";
import { isProjectMediaS3Configured } from "../services/projects/media-storage.js";
import { isExplainerMediaS3Configured } from "../services/explainer-media-storage.js";
import { portfolioLinkSigningReadiness } from "../services/projects/sharing.js";
import { manifestSigner, publishedManifestKeys, rawEd25519PublicKey } from "../services/offline/signing.js";

const nonNegativeInt = (name: string) => (v: string) =>
  /^\d+$/.test(v.trim()) ? null : `${name} must be a non-negative integer (got ${JSON.stringify(v)})`;

const S3_BUCKET_RE = /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/;

export function validateS3BucketName(name: string) {
  return (v: string): string | null => {
    const trimmed = v.trim();
    if (!trimmed || !S3_BUCKET_RE.test(trimmed) || trimmed.includes("..")) {
      return `${name} must be a valid S3 bucket name`;
    }
    return null;
  };
}

export function validateOfflineManifestSigningKey(v: string): string | null {
  const pem = v.includes("\\n") ? v.replace(/\\n/g, "\n") : v;
  try {
    const key = createPrivateKey(pem);
    if (key.asymmetricKeyType !== "ed25519") {
      return "AIVO_OFFLINE_MANIFEST_SIGNING_KEY must be an Ed25519 PKCS#8 PEM private key";
    }
    return null;
  } catch {
    return "AIVO_OFFLINE_MANIFEST_SIGNING_KEY must be a valid Ed25519 PKCS#8 PEM private key";
  }
}

export function validateOfflineManifestKeyId(v: string): string | null {
  return /^[A-Za-z0-9._-]{1,64}$/.test(v.trim())
    ? null
    : "AIVO_OFFLINE_MANIFEST_KEY_ID must be 1–64 characters matching [A-Za-z0-9._-]";
}

export function validateOfflineManifestPreviousKeys(v: string): string | null {
  try {
    const parsed = JSON.parse(v);
    if (!Array.isArray(parsed)) {
      return "AIVO_OFFLINE_MANIFEST_PREVIOUS_KEYS must be a JSON array of { keyId, publicKeyPem }";
    }
    for (const entry of parsed) {
      if (
        !entry ||
        typeof entry.keyId !== "string" ||
        !entry.keyId.trim() ||
        typeof entry.publicKeyPem !== "string" ||
        !rawEd25519PublicKey(entry.publicKeyPem)
      ) {
        return "AIVO_OFFLINE_MANIFEST_PREVIOUS_KEYS entries must each provide keyId and a valid Ed25519 publicKeyPem";
      }
    }
    return null;
  } catch {
    return "AIVO_OFFLINE_MANIFEST_PREVIOUS_KEYS must be valid JSON";
  }
}

export function validatePortfolioHmacKey(name: string) {
  return (v: string): string | null =>
    v.trim().length >= 32 ? null : `${name} must be at least 32 characters`;
}

export function validatePortfolioPreviousKeys(v: string): string | null {
  const parts = v
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  if (!parts.length) {
    return "AIVO_PORTFOLIO_LINK_PREVIOUS_KEYS must contain at least one 32+ character key when set";
  }
  for (const part of parts) {
    if (part.length < 32) {
      return "AIVO_PORTFOLIO_LINK_PREVIOUS_KEYS entries must each be at least 32 characters";
    }
  }
  return null;
}

export interface LearningCapabilityReadiness {
  projectMediaS3Configured: boolean;
  projectMediaStorageReady: boolean;
  explainerMediaS3Configured: boolean;
  explainerMediaStorageReady: boolean;
  offlineManifestSigningConfigured: boolean;
  offlineManifestSigningReady: boolean;
  offlineManifestKeyRotationActive: boolean;
  portfolioLinkSigningConfigured: boolean;
  portfolioLinkSigningReady: boolean;
  portfolioKeyRotationActive: boolean;
  malwareScannerConfigured: boolean;
}

/**
 * Safe boolean capability/storage/signing readiness flags for `GET /ready`.
 * Never exposes key material, bucket names, or endpoint URLs.
 */
export function learningCapabilityReadiness(): LearningCapabilityReadiness {
  const isProd = process.env.NODE_ENV === "production";
  const projectS3 = isProjectMediaS3Configured();
  const explainerS3 = isExplainerMediaS3Configured();
  const signer = manifestSigner();
  const publishedKeys = publishedManifestKeys();
  const portfolio = portfolioLinkSigningReadiness();

  return {
    projectMediaS3Configured: projectS3,
    projectMediaStorageReady: isProd ? projectS3 : true,
    explainerMediaS3Configured: explainerS3,
    explainerMediaStorageReady: isProd ? explainerS3 : true,
    offlineManifestSigningConfigured: Boolean(signer && !signer.ephemeral),
    offlineManifestSigningReady: signer !== null,
    offlineManifestKeyRotationActive: publishedKeys.some((k) => k.status === "previous"),
    portfolioLinkSigningConfigured: portfolio.configured,
    portfolioLinkSigningReady: portfolio.ready,
    portfolioKeyRotationActive: portfolio.rotationKeysActive,
    malwareScannerConfigured: Boolean((process.env.CLAMAV_HOST ?? "").trim()),
  };
}

/**
 * Boot environment contract (validated via @aivo/security assertBootEnv
 * before the server binds a port; fatal in production/staging).
 */
export const bootEnvContract: BootEnvContract = {
  service: "learning-svc",
  vars: [
    // Sessions, assignments, usage ledger, and progress are relational.
    { name: "DATABASE_URL", kind: "postgres-url" },
    // Best-effort peer integrations (mastery signals, recommendations,
    // scratch-pad recognition, ledger, RAI checks) — validated when set.
    { name: "MASTERY_SVC_URL", kind: "url", required: false },
    { name: "RECOMMENDATION_SVC_URL", kind: "url", required: false },
    { name: "MATH_RECOGNIZER_URL", kind: "url", required: false },
    // INK-04: the name the aivo-svc-urls ConfigMap sets; read after the one above.
    { name: "MATH_RECOGNIZER_SVC_URL", kind: "url", required: false },
    { name: "PROBLEM_SESSION_SVC_URL", kind: "url", required: false },
    { name: "RESPONSIBLE_AI_SVC_URL", kind: "url", required: false },
    { name: "SUBJECT_BRAIN_SVC_URL", kind: "url", required: false },
    {
      name: INSTRUCTION_CONTRACT_ENFORCEMENT_ENV,
      kind: "string",
      required: false,
      validate: validateInstructionContractEnforcementValue,
    },
    {
      name: DRAFT_CONCEPT_CONTENT_ENV,
      kind: "string",
      required: false,
      validate: (v) =>
        ["allow", "deny"].includes(v.trim().toLowerCase())
          ? null
          : `${DRAFT_CONCEPT_CONTENT_ENV} must be "allow" or "deny" (got ${JSON.stringify(v)})`,
    },
    {
      name: DRAFT_EXPLANATION_CONTENT_ENV,
      kind: "string",
      required: false,
      validate: (v) =>
        ["allow", "deny"].includes(v.trim().toLowerCase())
          ? null
          : `${DRAFT_EXPLANATION_CONTENT_ENV} must be "allow" or "deny" (got ${JSON.stringify(v)})`,
    },
    { name: EXPLAINER_RENDER_DAILY_CAP_ENV, kind: "string", required: false, validate: nonNegativeInt(EXPLAINER_RENDER_DAILY_CAP_ENV) },
    { name: EXPLAINER_RENDER_QUEUE_MAX_ENV, kind: "string", required: false, validate: nonNegativeInt(EXPLAINER_RENDER_QUEUE_MAX_ENV) },
    // E2 project media & explainer media private S3 buckets (local disk refused in production).
    { name: "PROJECT_MEDIA_S3_BUCKET", kind: "string", required: false, validate: validateS3BucketName("PROJECT_MEDIA_S3_BUCKET") },
    { name: "PROJECT_MEDIA_S3_ENDPOINT", kind: "url", required: false },
    { name: "EXPLAINER_MEDIA_S3_BUCKET", kind: "string", required: false, validate: validateS3BucketName("EXPLAINER_MEDIA_S3_BUCKET") },
    { name: "EXPLAINER_MEDIA_S3_ENDPOINT", kind: "url", required: false },
    // E4 offline manifest signing & rotation keys.
    { name: "AIVO_OFFLINE_MANIFEST_SIGNING_KEY", kind: "string", required: false, validate: validateOfflineManifestSigningKey },
    { name: "AIVO_OFFLINE_MANIFEST_KEY_ID", kind: "string", required: false, validate: validateOfflineManifestKeyId },
    { name: "AIVO_OFFLINE_MANIFEST_PREVIOUS_KEYS", kind: "string", required: false, validate: validateOfflineManifestPreviousKeys },
    // E2 portfolio link HMAC signing & rotation key ring.
    { name: "AIVO_PORTFOLIO_LINK_SIGNING_KEY", kind: "string", required: false, validate: validatePortfolioHmacKey("AIVO_PORTFOLIO_LINK_SIGNING_KEY") },
    { name: "AIVO_PORTFOLIO_LINK_KEY", kind: "string", required: false, validate: validatePortfolioHmacKey("AIVO_PORTFOLIO_LINK_KEY") },
    { name: "AIVO_PORTFOLIO_LINK_PREVIOUS_KEYS", kind: "string", required: false, validate: validatePortfolioPreviousKeys },
  ],
};
