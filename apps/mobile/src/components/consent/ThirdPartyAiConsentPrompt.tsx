import * as React from "react";
import { View } from "react-native";
import { Text } from "../ApprovedType";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api, type Learner } from "@mobile/shared";
import { useSessionUserId } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { MobileButton, MobileCard } from "@mobile/components/mobile-foundation";
import { secureKeyValueStore } from "@mobile/lib/secureStorage";
import type { KeyValueStore } from "@/lib/offline/storage";
import {
  useThirdPartyAiPrompt,
  type ThirdPartyAiPromptApi,
  type ThirdPartyAiPromptStorage,
} from "@/lib/consent/useThirdPartyAiPrompt";
import { AiUseDisclosureNative } from "./AiUseDisclosureNative";

/**
 * The one-time third-party-AI question for existing families on the parent
 * home (product owner decision 2026-12-03); the native mirror of web
 * components/parent/privacy/ThirdPartyAiConsentPrompt. It shows at the
 * parent's next sign-in for the first learner whose active guardian consent
 * lacks `third_party_ai` and never carried it. Inline after the home content,
 * never a blocking modal.
 *
 *   • "I agree to third-party AI" calls the existing grant path,
 *     setAiProcessingConsent(learnerId, true, evidenceRef), with the surface
 *     and the disclosure text version in the evidenceRef.
 *   • "Not now" records nothing on the server; this device remembers it
 *     (SecureStore, per signed-in parent and learner), so the question does
 *     not come back here. Privacy settings keep the switch.
 */
export const THIRD_PARTY_AI_PROMPT_SURFACE = "mobile/parent-home#third-party-ai-prompt";

/** Adapts a KeyValueStore (SecureStore on device) to the prompt's memory. */
export function keyValuePromptStorage(store: KeyValueStore): ThirdPartyAiPromptStorage {
  return {
    get: (key) => store.getItem(key),
    set: (key, value) => store.setItem(key, value),
  };
}

const secureStorePromptStorage = keyValuePromptStorage(secureKeyValueStore);

const promptApi: ThirdPartyAiPromptApi = {
  getThirdPartyAiDecisionStatus: (learnerId) => api.getThirdPartyAiDecisionStatus(learnerId),
  setAiProcessingConsent: (learnerId, allowed, evidenceRef) => api.setAiProcessingConsent(learnerId, allowed, evidenceRef),
};

export function ThirdPartyAiConsentPrompt({ storage = secureStorePromptStorage }: { storage?: ThirdPartyAiPromptStorage } = {}) {
  const t = useTranslations("parent.aiConsent.prompt");
  const tOnboarding = useTranslations("onboarding");
  const parentId = useSessionUserId();
  const learners = useData<Learner[]>(() => api.listLearnersForParent(parentId), [parentId], []);
  const loaded = learners.status === "success" ? learners.data : null;
  const roster = React.useMemo(
    () => (loaded ?? []).map((l) => ({ id: l.id, name: l.firstName || l.lastName || "" })),
    [loaded],
  );
  const prompt = useThirdPartyAiPrompt({
    userId: parentId,
    learners: roster,
    storage,
    api: promptApi,
    surface: THIRD_PARTY_AI_PROMPT_SURFACE,
  });
  if (!prompt.learner) return null;
  const name = prompt.learner.name || tOnboarding("yourChild");

  return (
    <MobileCard testID="third-party-ai-prompt" style={{ marginTop: 16, gap: 10 }}>
      <Text accessibilityRole="header" style={{ fontFamily: FONT.heading, fontSize: 18, lineHeight: 24, color: C.ink }}>
        {t("title", { name })}
      </Text>
      <Text style={{ fontSize: 14, lineHeight: 21, color: C.ink2 }}>{t("intro", { name })}</Text>
      <AiUseDisclosureNative
        testID="third-party-ai-prompt-disclosure"
        style={{ backgroundColor: C.slateSurface, borderRadius: RADIUS.md, padding: 12 }}
      />
      <Text style={{ fontSize: 12.5, lineHeight: 18, color: C.muted }}>{t("notNowHint")}</Text>
      {prompt.error ? (
        <Text accessibilityLiveRegion="polite" accessibilityRole="alert" style={{ fontSize: 13, fontWeight: "700", color: C.dangerInk }}>
          {t("error")}
        </Text>
      ) : null}
      <View style={{ gap: 8 }}>
        <MobileButton
          label={prompt.busy ? t("saving") : t("agree")}
          onPress={() => void prompt.agree()}
          busy={prompt.busy}
          testID="third-party-ai-prompt-agree"
        />
        <MobileButton
          label={t("notNow")}
          onPress={() => void prompt.notNow()}
          variant="outline"
          disabled={prompt.busy}
          testID="third-party-ai-prompt-not-now"
        />
      </View>
    </MobileCard>
  );
}
