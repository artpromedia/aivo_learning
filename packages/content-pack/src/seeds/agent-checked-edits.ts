/**
 * Seed activities an agent edited after the owner's review attestation of
 * their pack, each checked by a separate agent run (D5 as amended
 * 2026-12-06). `sealSeedPack` tags each with `agent-checked-edit:<batch>`,
 * so an adult surface can say that no person reviewed the edit. The batch's
 * record (what changed, who wrote it, who checked it) is in
 * docs/release/special-needs-fix/COORDINATION.md.
 */
export interface AgentCheckedEdit {
  batch: string;
}

const CX11_EYE_CONTACT_AND_MASKING: AgentCheckedEdit = { batch: "cx11-eye-contact-masking-2026-12-06" };

/**
 * CX11 (2026-12-06): eye-contact demands, masking scored as correct and
 * listening tied to a still body, removed from 20 lessons (skills) in 15
 * packs. Written by Claude Code; checked over five rounds by a separate
 * agent run until every edit passed. No person has reviewed these edits.
 */
export const AGENT_CHECKED_EDITS: Readonly<Record<string, AgentCheckedEdit>> = {
  "music-g1-aivo-music-1-compose-rhythm-cards-guided": CX11_EYE_CONTACT_AND_MASKING,
  "music-g11-aivo-music-11-lead-rhythm-group-check": CX11_EYE_CONTACT_AND_MASKING,
  "music-g11-aivo-music-11-lead-rhythm-group-guided": CX11_EYE_CONTACT_AND_MASKING,
  "music-g11-aivo-music-11-lead-rhythm-group-independent": CX11_EYE_CONTACT_AND_MASKING,
  "music-g11-aivo-music-11-lead-rhythm-group-instruction": CX11_EYE_CONTACT_AND_MASKING,
  "music-g11-aivo-music-11-lead-rhythm-group-match": CX11_EYE_CONTACT_AND_MASKING,
  "music-g11-aivo-music-11-lead-rhythm-group-reteach": CX11_EYE_CONTACT_AND_MASKING,
  "music-g11-aivo-music-11-lead-rhythm-group-show": CX11_EYE_CONTACT_AND_MASKING,
  "music-g11-aivo-music-11-lead-rhythm-group-transfer": CX11_EYE_CONTACT_AND_MASKING,
  "pe-health-g12-aivo-physical-education-12-coordinate-bystander-response-check": CX11_EYE_CONTACT_AND_MASKING,
  "pe-health-g12-aivo-physical-education-12-coordinate-bystander-response-guided": CX11_EYE_CONTACT_AND_MASKING,
  "pe-health-g12-aivo-physical-education-12-coordinate-bystander-response-independent": CX11_EYE_CONTACT_AND_MASKING,
  "pe-health-g12-aivo-physical-education-12-coordinate-bystander-response-instruction": CX11_EYE_CONTACT_AND_MASKING,
  "pe-health-g12-aivo-physical-education-12-coordinate-bystander-response-match": CX11_EYE_CONTACT_AND_MASKING,
  "pe-health-g12-aivo-physical-education-12-coordinate-bystander-response-reteach": CX11_EYE_CONTACT_AND_MASKING,
  "pe-health-g12-aivo-physical-education-12-coordinate-bystander-response-show": CX11_EYE_CONTACT_AND_MASKING,
  "pe-health-g12-aivo-physical-education-12-coordinate-bystander-response-transfer": CX11_EYE_CONTACT_AND_MASKING,
  "pe-health-g4-aivo-physical-education-4-pass-to-everyone-check": CX11_EYE_CONTACT_AND_MASKING,
  "pe-health-g7-aivo-physical-education-7-strength-improvement-feedback-transfer": CX11_EYE_CONTACT_AND_MASKING,
  "pe-health-g8-aivo-physical-education-8-conflict-routine-play-match": CX11_EYE_CONTACT_AND_MASKING,
  "pe-health-k-aivo-physical-education-k-stop-start-signal-check": CX11_EYE_CONTACT_AND_MASKING,
  "pe-health-k-aivo-physical-education-k-stop-start-signal-guided": CX11_EYE_CONTACT_AND_MASKING,
  "pe-health-k-aivo-physical-education-k-stop-start-signal-independent": CX11_EYE_CONTACT_AND_MASKING,
  "pe-health-k-aivo-physical-education-k-stop-start-signal-instruction": CX11_EYE_CONTACT_AND_MASKING,
  "pe-health-k-aivo-physical-education-k-stop-start-signal-match": CX11_EYE_CONTACT_AND_MASKING,
  "pe-health-k-aivo-physical-education-k-stop-start-signal-reteach": CX11_EYE_CONTACT_AND_MASKING,
  "pe-health-k-aivo-physical-education-k-stop-start-signal-show": CX11_EYE_CONTACT_AND_MASKING,
  "pe-health-k-aivo-physical-education-k-wait-for-turn-instruction": CX11_EYE_CONTACT_AND_MASKING,
  "sel-g1-aivo-sel-1-words-not-grabbing-guided": CX11_EYE_CONTACT_AND_MASKING,
  "sel-g1-aivo-sel-1-words-not-grabbing-independent": CX11_EYE_CONTACT_AND_MASKING,
  "sel-g1-aivo-sel-1-words-not-grabbing-instruction": CX11_EYE_CONTACT_AND_MASKING,
  "sel-g1-aivo-sel-1-words-not-grabbing-reteach": CX11_EYE_CONTACT_AND_MASKING,
  "sel-g1-aivo-sel-1-words-not-grabbing-transfer": CX11_EYE_CONTACT_AND_MASKING,
  "sel-g9-aivo-social-9-analyze-own-conflict-role-match": CX11_EYE_CONTACT_AND_MASKING,
  "sel-k-aivo-sel-k-ask-to-join-play-instruction": CX11_EYE_CONTACT_AND_MASKING,
  "sel-k-aivo-sel-k-ask-to-join-play-reteach": CX11_EYE_CONTACT_AND_MASKING,
  "sel-k-aivo-sel-k-ask-to-join-play-show": CX11_EYE_CONTACT_AND_MASKING,
  "sel-k-aivo-sel-k-switch-on-signal-reteach": CX11_EYE_CONTACT_AND_MASKING,
  "social-studies-g3-c3-3-d4-act-7-transfer": CX11_EYE_CONTACT_AND_MASKING,
  "social-studies-k-c3-k2-d2-civ-12-check": CX11_EYE_CONTACT_AND_MASKING,
  "social-studies-k-c3-k2-d2-civ-12-instruction": CX11_EYE_CONTACT_AND_MASKING,
  "social-studies-k-c3-k2-d2-civ-12-reteach": CX11_EYE_CONTACT_AND_MASKING,
  "social-studies-k-c3-k2-d2-civ-12-show": CX11_EYE_CONTACT_AND_MASKING,
  "social-studies-k-c3-k2-d4-act-8-guided": CX11_EYE_CONTACT_AND_MASKING,
  "social-studies-k-c3-k2-d4-act-8-match": CX11_EYE_CONTACT_AND_MASKING,
  "social-studies-k-c3-k2-d4-act-8-reteach": CX11_EYE_CONTACT_AND_MASKING,
  "speech-early-reteach-02": CX11_EYE_CONTACT_AND_MASKING,
  "speech-early-trans-02": CX11_EYE_CONTACT_AND_MASKING,
  "speech-k-aivo-speech-k-sort-voice-habits-reteach": CX11_EYE_CONTACT_AND_MASKING,
  "speech-k-ccss-ela-k-sl-1a-instruction": CX11_EYE_CONTACT_AND_MASKING,
  "speech-k-ccss-ela-k-sl-1a-reteach": CX11_EYE_CONTACT_AND_MASKING,
  "ss-prek-rules-guided": CX11_EYE_CONTACT_AND_MASKING,
  "ss-prek-rules-independent-match": CX11_EYE_CONTACT_AND_MASKING,
  "ss-prek-rules-instruction": CX11_EYE_CONTACT_AND_MASKING,
  "ss-prek-rules-reteach": CX11_EYE_CONTACT_AND_MASKING,
};
