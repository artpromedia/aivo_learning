/**
 * The ask-once third-party-AI question for existing families (product owner
 * decision 2026-12-03), as one hook shared by the web parent shell and the
 * mobile parent home. See ./enrollment-ai-consent.ts for the rules.
 *
 *   • Learners are checked in roster order; the first one that needs the
 *     question (`needsThirdPartyAiPrompt`, read from the consent ledger via
 *     `getThirdPartyAiDecisionStatus`) is shown. One learner at a time.
 *   • Agree calls the existing third-party-AI grant path
 *     (`setAiProcessingConsent(learnerId, true, evidenceRef)`) with an
 *     evidenceRef naming the surface and the disclosure text version. Once
 *     recorded, the ledger itself stops the question everywhere.
 *   • "Not now" records nothing on the server. It is remembered on this
 *     device only (`storage`), keyed by signed-in adult and learner, so the
 *     question does not come back here. Privacy settings keep the switch.
 *   • Fails closed: a consent read that fails, or a server that does not
 *     report the facts, never shows the question.
 */
import * as React from "react";
import type { Result } from "@/lib/contracts/types";
import {
  aiDisclosureEvidenceRef,
  needsThirdPartyAiPrompt,
  thirdPartyAiPromptKey,
  type ThirdPartyAiPromptFacts,
} from "./enrollment-ai-consent";

export interface ThirdPartyAiPromptLearner {
  id: string;
  name: string;
}

/** Device-local memory of "Not now" (localStorage on web, SecureStore on mobile). */
export interface ThirdPartyAiPromptStorage {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
}

/** The two existing consent client calls the question uses. */
export interface ThirdPartyAiPromptApi {
  getThirdPartyAiDecisionStatus(learnerId: string): Promise<Result<ThirdPartyAiPromptFacts>>;
  setAiProcessingConsent(learnerId: string, allowed: boolean, evidenceRef?: string): Promise<Result<{ updated: boolean }>>;
}

export interface ThirdPartyAiPromptState {
  /** The learner the question is about, or null when there is nothing to ask. */
  learner: ThirdPartyAiPromptLearner | null;
  busy: boolean;
  /** The agree call failed; nothing was recorded. */
  error: boolean;
  agree(): Promise<void>;
  notNow(): Promise<void>;
}

/** Value stored for "Not now" (any non-empty stored value means "do not ask"). */
export const THIRD_PARTY_AI_PROMPT_NOT_NOW = "not-now";

export function useThirdPartyAiPrompt(opts: {
  userId: string | null | undefined;
  learners: readonly ThirdPartyAiPromptLearner[];
  storage: ThirdPartyAiPromptStorage;
  api: ThirdPartyAiPromptApi;
  /** Names the surface in the evidenceRef, e.g. "web/parent#third-party-ai-prompt". */
  surface: string;
}): ThirdPartyAiPromptState {
  const { userId, learners } = opts;
  const latest = React.useRef(opts);
  latest.current = opts;
  const [learner, setLearner] = React.useState<ThirdPartyAiPromptLearner | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState(false);
  const [scan, setScan] = React.useState(0);
  // Learners already settled in this session (answered, dismissed, or not
  // needing the question), so a re-scan never asks about them again.
  const settled = React.useRef(new Set<string>());
  const mounted = React.useRef(true);
  React.useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const roster = learners.map((l) => `${l.id}\u0000${l.name}`).join("\u0001");
  React.useEffect(() => {
    settled.current = new Set();
  }, [userId]);

  React.useEffect(() => {
    let alive = true;
    const { storage, api } = latest.current;
    const candidates = latest.current.learners;
    (async () => {
      if (!userId) {
        setLearner(null);
        return;
      }
      for (const candidate of candidates) {
        if (settled.current.has(candidate.id)) continue;
        let remembered: string | null = null;
        try {
          remembered = await storage.get(thirdPartyAiPromptKey(userId, candidate.id));
        } catch {
          remembered = null;
        }
        if (!alive) return;
        if (remembered) {
          settled.current.add(candidate.id);
          continue;
        }
        let read: Result<ThirdPartyAiPromptFacts> | null = null;
        try {
          read = await api.getThirdPartyAiDecisionStatus(candidate.id);
        } catch {
          read = null;
        }
        if (!alive) return;
        if (read?.status === "success" && read.data && needsThirdPartyAiPrompt(read.data)) {
          setLearner(candidate);
          return;
        }
        settled.current.add(candidate.id);
      }
      if (alive) setLearner(null);
    })();
    return () => {
      alive = false;
    };
  }, [userId, roster, scan]);

  const advance = React.useCallback((learnerId: string) => {
    settled.current.add(learnerId);
    if (!mounted.current) return;
    setLearner(null);
    setScan((n) => n + 1);
  }, []);

  const agree = React.useCallback(async () => {
    const current = learner;
    if (!current || busy) return;
    setBusy(true);
    setError(false);
    let res: Result<{ updated: boolean }> | null = null;
    try {
      res = await latest.current.api.setAiProcessingConsent(
        current.id,
        true,
        aiDisclosureEvidenceRef(latest.current.surface),
      );
    } catch {
      res = null;
    }
    if (!mounted.current) return;
    setBusy(false);
    if (res?.status === "success") {
      // updated:false means no guardian consent is active any more: there is
      // nothing to extend, so there is nothing to ask about either.
      advance(current.id);
    } else {
      setError(true);
    }
  }, [learner, busy, advance]);

  const notNow = React.useCallback(async () => {
    const current = learner;
    if (!current || busy || !userId) return;
    setBusy(true);
    setError(false);
    try {
      await latest.current.storage.set(thirdPartyAiPromptKey(userId, current.id), THIRD_PARTY_AI_PROMPT_NOT_NOW);
    } catch {
      // Storage unavailable (private mode): the question still closes for
      // this session; nothing is written anywhere else.
    }
    if (!mounted.current) return;
    setBusy(false);
    advance(current.id);
  }, [learner, busy, userId, advance]);

  return { learner, busy, error, agree, notNow };
}
