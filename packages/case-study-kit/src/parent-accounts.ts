import {
  FORBIDDEN_TESTIMONIAL_PII_RE,
  type ParentTestimonial,
  type TestimonialVerificationStatus,
} from "./types";
import type { PublicationChannel } from "./publication";

/**
 * Parent accounts — an INDEPENDENT source from the modeled case data.
 *
 * A parent account is a statement attributed to a real person, so it is
 * governed per record (verification, consent, channel approval, withdrawal)
 * and never by the k-anonymity gates that cover the modeled digital twins.
 * Nothing in this module links an account to a learner, a pathway, or a
 * grade band, and nothing here reads the modeled case data.
 *
 * Pure: no React, no fs, no clock. Every decision is a function of the
 * records passed in.
 */

/** The only display edit kind that may separate source text from display text. */
export interface ParentAccountDisplayEdit {
  kind: "my_child_substitution";
  from: string;
  to: string;
}

export interface ParentAccountRecord {
  id: string;
  theme: string;
  /** The text exactly as the source of record holds it. */
  sourceText: string;
  /** The wording shown on a public surface. */
  displayText: string;
  /** Every difference between sourceText and displayText, in order. */
  displayEdits: ParentAccountDisplayEdit[];
  attribution: string;
  verificationStatus: TestimonialVerificationStatus;
  consentRecordHash: string;
  approvedChannels: PublicationChannel[];
  /** ISO timestamp of a withdrawal covering every channel, or null. */
  withdrawnAt: string | null;
  /** Channels the account has been withdrawn from individually. */
  withdrawnChannels: PublicationChannel[];
}

/** The only shape that leaves this module for a public surface. */
export interface PublishedParentAccount {
  id: string;
  theme: string;
  displayText: string;
  attribution: string;
}

export interface ParentAccountWithdrawal {
  id: string;
  /** Omitted or empty: the account is withdrawn from every channel. */
  channels?: PublicationChannel[];
  withdrawnAt: string;
}

export type ParentAccountExclusionReason =
  | "malformed_record"
  | "duplicate_id"
  | "not_verified"
  | "placeholder_consent_record"
  | "channel_not_approved"
  | "withdrawn"
  | "invalid_display_edit"
  | "unexplained_display_difference"
  | "forbidden_token";

export interface ParentAccountExclusion {
  id: string;
  reason: ParentAccountExclusionReason;
  detail: string;
}

export interface ParentAccountSelection {
  accounts: PublishedParentAccount[];
  /** Records held back, with the reason. Never part of a publication. */
  excluded: ParentAccountExclusion[];
}

export type ParentAccountsState = "published" | "partial" | "awaiting_verified_records";

export interface ParentAccountsStatus {
  state: ParentAccountsState;
  required: number;
  publishable: number;
}

/** The public page presents six accounts; fewer is reported, never padded. */
export const REQUIRED_PARENT_ACCOUNT_COUNT = 6;

export const PUBLICATION_CHANNELS: readonly PublicationChannel[] = [
  "marketing_web",
  "social_preview",
  "download",
];

/**
 * The two statuses (defined in types.ts) under which a parent account may be
 * published. COMPOSITE_PILOT_FEEDBACK_PREVIEW is deliberately absent: a
 * composite is not a parent's account.
 */
export const PUBLISHABLE_VERIFICATION_STATUSES: ReadonlySet<TestimonialVerificationStatus> =
  new Set<TestimonialVerificationStatus>([
    "VERIFIED_GUARDIAN_CONSENT",
    "DEIDENTIFIED_GUARDIAN_RELEASE_ON_FILE",
  ]);

const PLACEHOLDER_CONSENT_HASH_RE = /^preview-/i;
const MY_CHILD_PLACEHOLDER_RE = /^\[(my child)\]$/i;

/**
 * A "my child" substitution only removes the redaction brackets around the
 * placeholder: "[my child]" -> "my child". Any other from/to pair is not a
 * my-child substitution, whatever its `kind` says, and is rejected so the
 * edit list cannot be used to explain away a rewording.
 */
export function isMyChildSubstitution(edit: ParentAccountDisplayEdit): boolean {
  if (!edit || edit.kind !== "my_child_substitution") return false;
  if (typeof edit.from !== "string" || typeof edit.to !== "string") return false;
  const match = MY_CHILD_PLACEHOLDER_RE.exec(edit.from);
  return match !== null && match[1] === edit.to;
}

/**
 * Applies the declared edits to the source text, in order, each replacing
 * exactly one occurrence. Returns null when an edit is not a my-child
 * substitution or its `from` text is not present.
 */
export function applyDisplayEdits(
  sourceText: string,
  edits: ParentAccountDisplayEdit[]
): string | null {
  let text = sourceText;
  for (const edit of edits) {
    if (!isMyChildSubstitution(edit)) return null;
    const at = text.indexOf(edit.from);
    if (at === -1) return null;
    text = text.slice(0, at) + edit.to + text.slice(at + edit.from.length);
  }
  return text;
}

function isChannelList(value: unknown): value is PublicationChannel[] {
  return (
    Array.isArray(value) &&
    value.every((c) => (PUBLICATION_CHANNELS as readonly string[]).includes(c as string))
  );
}

function isWellFormed(record: ParentAccountRecord): boolean {
  return (
    !!record &&
    typeof record.id === "string" &&
    record.id.length > 0 &&
    typeof record.theme === "string" &&
    record.theme.length > 0 &&
    typeof record.sourceText === "string" &&
    record.sourceText.length > 0 &&
    typeof record.displayText === "string" &&
    record.displayText.length > 0 &&
    typeof record.attribution === "string" &&
    record.attribution.length > 0 &&
    typeof record.consentRecordHash === "string" &&
    Array.isArray(record.displayEdits) &&
    isChannelList(record.approvedChannels) &&
    isChannelList(record.withdrawnChannels) &&
    (record.withdrawnAt === null || typeof record.withdrawnAt === "string")
  );
}

/**
 * A withdrawal on record is honoured unless `at` is supplied and the
 * withdrawal is dated strictly after it. An unreadable date on either side
 * counts as withdrawn.
 */
function isWithdrawnFromAllChannels(withdrawnAt: string | null, at?: string): boolean {
  if (withdrawnAt === null) return false;
  if (at === undefined) return true;
  const withdrawnMs = Date.parse(withdrawnAt);
  const atMs = Date.parse(at);
  if (Number.isNaN(withdrawnMs) || Number.isNaN(atMs)) return true;
  return withdrawnMs <= atMs;
}

/**
 * Returns the accounts that may be shown on `channel`. A record is published
 * only when ALL of these hold; otherwise it is excluded and reported:
 *
 *   1. verificationStatus is one of PUBLISHABLE_VERIFICATION_STATUSES, and
 *      the consent record hash is not a preview placeholder;
 *   2. `channel` is in approvedChannels;
 *   3. it is not withdrawn: withdrawnAt is null AND `channel` is not in
 *      withdrawnChannels;
 *   4. applying displayEdits to sourceText yields displayText exactly, and
 *      every edit is a my-child substitution;
 *   5. none of the published strings carries a forbidden identifying token.
 *
 * The published shape is built field by field: id, theme, displayText,
 * attribution. sourceText, verificationStatus and consentRecordHash never
 * leave this function.
 */
export function selectPublishableParentAccounts(
  records: ParentAccountRecord[],
  channel: PublicationChannel,
  at?: string
): ParentAccountSelection {
  const accounts: PublishedParentAccount[] = [];
  const excluded: ParentAccountExclusion[] = [];
  const seen = new Set<string>();

  const exclude = (id: string, reason: ParentAccountExclusionReason, detail: string) => {
    excluded.push({ id, reason, detail });
  };

  for (const record of records) {
    const id = typeof record?.id === "string" && record.id ? record.id : "unknown";

    if (!isWellFormed(record)) {
      exclude(id, "malformed_record", "record is missing a required field or has a wrong type");
      continue;
    }
    if (seen.has(record.id)) {
      exclude(record.id, "duplicate_id", "an earlier record already uses this id");
      continue;
    }
    seen.add(record.id);

    if (!PUBLISHABLE_VERIFICATION_STATUSES.has(record.verificationStatus)) {
      exclude(record.id, "not_verified", `verificationStatus is ${String(record.verificationStatus)}`);
      continue;
    }
    if (!record.consentRecordHash || PLACEHOLDER_CONSENT_HASH_RE.test(record.consentRecordHash)) {
      exclude(record.id, "placeholder_consent_record", "consent record hash is empty or a preview placeholder");
      continue;
    }
    if (!record.approvedChannels.includes(channel)) {
      exclude(record.id, "channel_not_approved", `not approved for ${channel}`);
      continue;
    }
    if (isWithdrawnFromAllChannels(record.withdrawnAt, at) || record.withdrawnChannels.includes(channel)) {
      exclude(record.id, "withdrawn", `withdrawn from ${channel}`);
      continue;
    }

    const invalidEdit = record.displayEdits.find((edit) => !isMyChildSubstitution(edit));
    if (invalidEdit) {
      exclude(record.id, "invalid_display_edit", "a declared edit is not a my-child substitution");
      continue;
    }
    if (applyDisplayEdits(record.sourceText, record.displayEdits) !== record.displayText) {
      exclude(
        record.id,
        "unexplained_display_difference",
        "displayText differs from sourceText beyond the declared edits"
      );
      continue;
    }

    const forbidden = [record.theme, record.displayText, record.attribution]
      .map((text) => FORBIDDEN_TESTIMONIAL_PII_RE.exec(text))
      .find((match) => match !== null);
    if (forbidden) {
      exclude(record.id, "forbidden_token", `forbidden token "${forbidden[0]}"`);
      continue;
    }

    accounts.push({
      id: record.id,
      theme: record.theme,
      displayText: record.displayText,
      attribution: record.attribution,
    });
  }

  return { accounts, excluded };
}

/**
 * Applies withdrawals on top of a registry without mutating it. A withdrawal
 * with channels adds those channels to withdrawnChannels; one without
 * channels sets withdrawnAt, which withdraws the account everywhere. A
 * withdrawal naming an id that is not in the registry throws: silently
 * ignoring it could leave a withdrawn account on a public page.
 */
export function applyParentAccountWithdrawals(
  records: ParentAccountRecord[],
  withdrawals: ParentAccountWithdrawal[] = []
): ParentAccountRecord[] {
  const next = records.map((record) => ({
    ...record,
    displayEdits: record.displayEdits.map((edit) => ({ ...edit })),
    approvedChannels: [...record.approvedChannels],
    withdrawnChannels: [...record.withdrawnChannels],
  }));

  for (const withdrawal of withdrawals) {
    if (!withdrawal || typeof withdrawal.id !== "string" || typeof withdrawal.withdrawnAt !== "string" || !withdrawal.withdrawnAt) {
      throw new Error("Parent account withdrawal requires an id and a withdrawnAt timestamp");
    }
    if (withdrawal.channels !== undefined && !isChannelList(withdrawal.channels)) {
      throw new Error(`Parent account withdrawal for ${withdrawal.id} names an unknown channel`);
    }
    const targets = next.filter((record) => record.id === withdrawal.id);
    if (targets.length === 0) {
      throw new Error(`Parent account withdrawal names an unknown record: ${withdrawal.id}`);
    }
    for (const target of targets) {
      if (withdrawal.channels && withdrawal.channels.length > 0) {
        for (const channel of withdrawal.channels) {
          if (!target.withdrawnChannels.includes(channel)) target.withdrawnChannels.push(channel);
        }
      } else if (target.withdrawnAt === null) {
        target.withdrawnAt = withdrawal.withdrawnAt;
      }
    }
  }

  return next;
}

export function getParentAccountsStatus(publishable: number): ParentAccountsStatus {
  const state: ParentAccountsState =
    publishable >= REQUIRED_PARENT_ACCOUNT_COUNT
      ? "published"
      : publishable > 0
        ? "partial"
        : "awaiting_verified_records";
  return { state, required: REQUIRED_PARENT_ACCOUNT_COUNT, publishable };
}

const MY_CHILD_EDIT: ParentAccountDisplayEdit = {
  kind: "my_child_substitution",
  from: "[my child]",
  to: "my child",
};

interface ParentAccountDisplaySpec {
  theme: string;
  attribution: string;
  displayText: string;
  displayEdits: ParentAccountDisplayEdit[];
}

const REFERENCE_ATTRIBUTION = "Parent in the Aivo pilot";

/**
 * Display wording for PT-01..PT-06, transcribed from the approved reference
 * page (section "Parents on learning at home"): the theme label, the
 * attribution line, and the quote text. The quote text was compared
 * character for character with `redacted_quote` in the payload; the only
 * differences are the bracket removals declared in displayEdits (PT-01,
 * PT-02, PT-04, PT-05). PT-03 and PT-06 are identical to the payload.
 *
 * The source text is NOT duplicated here. It is read from the payload when
 * the registry is built, so a later change to either side makes the
 * edit check fail and the record drops out instead of publishing a wording
 * nobody compared.
 */
const PARENT_ACCOUNT_DISPLAY: Readonly<Record<string, ParentAccountDisplaySpec>> = {
  "PT-01": {
    theme: "Homework routines",
    attribution: REFERENCE_ATTRIBUTION,
    displayText:
      "When visual clutter stayed muted and transitions followed the same predictable sequence, homework stopped triggering evening overwhelm. Once comfort settled in, the Virtual Brain gradually stepped up task complexity without throwing off my child's sensory rhythm.",
    displayEdits: [MY_CHILD_EDIT],
  },
  "PT-02": {
    theme: "Reading support",
    attribution: REFERENCE_ATTRIBUTION,
    displayText:
      "Paired audio narration and syllable chunking gave my child a way to unpack dense passages without waiting for an adult to read every line aloud. Within two months, structured audio hints tapered down as decoding stamina caught up.",
    displayEdits: [MY_CHILD_EDIT],
  },
  "PT-03": {
    theme: "Getting started",
    attribution: REFERENCE_ATTRIBUTION,
    displayText:
      "Breaking assignments into focused six-minute sprints removed the wall of dread that used to stall a fifteen-minute text lesson right at the start. Now checklists get cleared in one sitting while scaffolding fades in the background.",
    displayEdits: [],
  },
  "PT-04": {
    theme: "Visual math",
    attribution: REFERENCE_ATTRIBUTION,
    displayText:
      "Interactive number-line visuals and short expressive prompts helped turn abstract word problems into concrete steps my child could talk through. Fewer adult rescues are needed because the pacing waits for real comprehension before advancing.",
    displayEdits: [MY_CHILD_EDIT],
  },
  "PT-05": {
    theme: "Bilingual learning",
    attribution: REFERENCE_ATTRIBUTION,
    displayText:
      "Having first-language academic bridges right beside English science and ELA terms stopped vocabulary barriers from hiding what my child already knew. Over the term those translation supports gently stepped back as independent reading fluency grew.",
    displayEdits: [MY_CHILD_EDIT],
  },
  "PT-06": {
    theme: "Parent check-ins",
    attribution: REFERENCE_ATTRIBUTION,
    displayText:
      "That Week 5 mobile check-in took under a minute between evening errands—just one tap to confirm a shorter visual warm-up instead of a long lecture. Seeing completion rebound right afterward made support feel sustainable at home.",
    displayEdits: [],
  },
};

export const PARENT_ACCOUNT_IDS: readonly string[] = Object.keys(PARENT_ACCOUNT_DISPLAY);

/**
 * Builds the registry from the payload's parent_testimonials (PT-01..PT-06).
 *
 * verificationStatus and consentRecordHash are carried over exactly as the
 * payload holds them. Today every record is COMPOSITE_PILOT_FEEDBACK_PREVIEW
 * with a preview placeholder hash, so none of them is publishable. This
 * function never upgrades a status and never supplies a hash.
 *
 * approvedChannels is empty for every record: the repository holds no
 * channel approval record for any parent account, so no channel is approved.
 * Approval has to arrive with the verified record, not be assumed here.
 */
export function buildParentAccountRegistry(
  testimonials: ParentTestimonial[]
): ParentAccountRecord[] {
  if (!Array.isArray(testimonials)) {
    throw new Error("Parent account registry requires the parent_testimonials array");
  }

  return PARENT_ACCOUNT_IDS.map((id) => {
    const source = testimonials.find((t) => t.testimonial_id === id);
    if (!source) {
      throw new Error(`Parent account registry: ${id} is missing from parent_testimonials`);
    }
    const display = PARENT_ACCOUNT_DISPLAY[id];
    return {
      id,
      theme: display.theme,
      sourceText: source.redacted_quote,
      displayText: display.displayText,
      displayEdits: display.displayEdits.map((edit) => ({ ...edit })),
      attribution: display.attribution,
      verificationStatus: source.verification_status,
      consentRecordHash: source.consent_record_hash,
      approvedChannels: [],
      withdrawnAt: null,
      withdrawnChannels: [],
    };
  });
}
