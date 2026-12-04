"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { useParentLearners } from "@/components/parent/ParentLearnerContext";
import { AiUseDisclosure } from "@/components/consent/AiUseDisclosure";
import {
  useThirdPartyAiPrompt,
  type ThirdPartyAiPromptApi,
  type ThirdPartyAiPromptStorage,
} from "@/lib/consent/useThirdPartyAiPrompt";

/**
 * The one-time third-party-AI question for existing families, in the parent
 * shell (product owner decision 2026-12-03). It shows at the parent's next
 * sign-in, above the page, for the first learner whose active guardian
 * consent lacks `third_party_ai` and never carried it — the families who
 * never saw the AI disclosure. Inline, never a blocking dialog.
 *
 *   • "I agree to third-party AI" calls the existing grant path,
 *     setAiProcessingConsent(learnerId, true, evidenceRef), with the surface
 *     and the disclosure text version in the evidenceRef.
 *   • "Not now" records nothing on the server; this browser remembers it
 *     (localStorage, per signed-in parent and learner), so the question does
 *     not come back here. Privacy settings keep the switch.
 */
export const THIRD_PARTY_AI_PROMPT_SURFACE = "web/parent#third-party-ai-prompt";

/** localStorage as the async "Not now" memory; private mode degrades to per-session. */
export const browserThirdPartyAiPromptStorage: ThirdPartyAiPromptStorage = {
  async get(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  async set(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      /* private mode: the question closes for this session only */
    }
  },
};

const promptApi: ThirdPartyAiPromptApi = {
  getThirdPartyAiDecisionStatus: (learnerId) => api.getThirdPartyAiDecisionStatus(learnerId),
  setAiProcessingConsent: (learnerId, allowed, evidenceRef) => api.setAiProcessingConsent(learnerId, allowed, evidenceRef),
};

export function ThirdPartyAiConsentPrompt() {
  const t = useTranslations("parent.aiConsent.prompt");
  const tOnboarding = useTranslations("onboarding");
  const { parentId, learners } = useParentLearners();
  const roster = React.useMemo(
    () => learners.map((l) => ({ id: l.id, name: l.firstName || l.lastName || "" })),
    [learners],
  );
  const prompt = useThirdPartyAiPrompt({
    userId: parentId,
    learners: roster,
    storage: browserThirdPartyAiPromptStorage,
    api: promptApi,
    surface: THIRD_PARTY_AI_PROMPT_SURFACE,
  });
  const titleId = React.useId();
  if (!prompt.learner) return null;
  const name = prompt.learner.name || tOnboarding("yourChild");

  return (
    <section
      data-testid="third-party-ai-prompt"
      data-learner-id={prompt.learner.id}
      aria-labelledby={titleId}
      className="mb-5 max-w-[880px] rounded-lg border border-default bg-card p-5"
    >
      <h2 id={titleId} className="font-heading text-xl font-bold text-ink">
        {t("title", { name })}
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-ink-2">{t("intro", { name })}</p>
      <AiUseDisclosure
        headingLevel={3}
        className="mt-4"
        headingClassName="text-sm font-extrabold text-ink"
        listClassName="mt-2 list-disc space-y-1.5 ps-5 text-sm leading-relaxed text-ink-2"
      />
      <p className="mt-3 text-xs leading-relaxed text-muted">{t("notNowHint")}</p>
      {prompt.error ? (
        <p role="alert" className="mt-3 text-sm font-bold text-rose-700">
          {t("error")}
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          data-testid="third-party-ai-prompt-agree"
          disabled={prompt.busy}
          onClick={() => void prompt.agree()}
          className="rounded-md bg-action px-4 py-2.5 text-sm font-extrabold text-white enabled:hover:bg-action-hover disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
        >
          {prompt.busy ? t("saving") : t("agree")}
        </button>
        <button
          type="button"
          data-testid="third-party-ai-prompt-not-now"
          disabled={prompt.busy}
          onClick={() => void prompt.notNow()}
          className="rounded-md border border-default bg-surface px-4 py-2.5 text-sm font-bold text-ink enabled:hover:bg-card disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
        >
          {t("notNow")}
        </button>
      </div>
    </section>
  );
}
