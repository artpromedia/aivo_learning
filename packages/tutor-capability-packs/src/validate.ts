/**
 * Catalogue-level validation over the built packs (issue-list convention —
 * an audit sees every problem at once).
 *
 * Schema validation of each individual pack is the contract package's job
 * (`tutorCapabilityPackSchema`); this module checks the properties that
 * only hold ACROSS packs: full tutor coverage, every canonical subject
 * covered exactly once, no fabricated capability kinds, and no capability
 * claiming `ready` while its underlying product state says otherwise.
 */

import {
  SUBJECT_IDS,
  TUTOR_KEYS,
  type TutorCapabilityPack,
} from "@aivo/aivo-intelligence-contracts";
import { tutorCapabilityPackSchema } from "@aivo/aivo-intelligence-contracts/schema";

import { CONTRACT_READINESS_BY_PRODUCT_STATE } from "./build-packs.js";

export function validatePackCatalogue(
  packs: readonly TutorCapabilityPack[],
): string[] {
  const issues: string[] = [];

  // Every pack validates against the frozen contract schema.
  for (const pack of packs) {
    const parsed = tutorCapabilityPackSchema.safeParse(pack);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        issues.push(
          `${pack.tutorKey}: schema: ${issue.path.join(".")}: ${issue.message}`,
        );
      }
    }
  }

  // Exactly one pack per canonical tutor.
  const byTutor = new Map<string, number>();
  for (const pack of packs) {
    byTutor.set(pack.tutorKey, (byTutor.get(pack.tutorKey) ?? 0) + 1);
  }
  for (const tutorKey of TUTOR_KEYS) {
    const count = byTutor.get(tutorKey) ?? 0;
    if (count !== 1) issues.push(`tutor-coverage:${tutorKey}:${count}-packs`);
  }

  // Every canonical subject is covered by exactly one tutor's pack.
  const subjectOwners = new Map<string, string[]>();
  for (const pack of packs) {
    for (const subject of pack.subjects) {
      subjectOwners.set(subject, [
        ...(subjectOwners.get(subject) ?? []),
        pack.tutorKey,
      ]);
    }
  }
  for (const subject of SUBJECT_IDS) {
    const owners = subjectOwners.get(subject) ?? [];
    if (owners.length !== 1) {
      issues.push(`subject-coverage:${subject}:[${owners.join(",")}]`);
    }
  }

  for (const pack of packs) {
    for (const capability of pack.capabilities) {
      // A ready state must be backed by a product state the mapping table
      // agrees is ready — a pack cannot upgrade itself past its source.
      if (capability.readiness.state === "ready") {
        const productCode = capability.readiness.reasonCodes.find((c) =>
          c.startsWith("product:"),
        );
        const productState = productCode?.slice("product:".length);
        const backed =
          productState !== undefined &&
          CONTRACT_READINESS_BY_PRODUCT_STATE[
            productState as keyof typeof CONTRACT_READINESS_BY_PRODUCT_STATE
          ] === "ready";
        if (!backed) {
          issues.push(
            `${pack.tutorKey}:${capability.capabilityId}:ready-without-backing-product-state`,
          );
        }
      }
      // No capability may claim a response-mode vocabulary of zero — a
      // capability nobody can respond to is a build bug, not a pack.
      if (capability.supportedResponseModes.length === 0) {
        issues.push(
          `${pack.tutorKey}:${capability.capabilityId}:no-contract-response-modes`,
        );
      }
    }
  }

  return issues;
}
