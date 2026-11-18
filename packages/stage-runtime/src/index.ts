export {
  ceremonyFromCompletion, extractGovernedEvidenceOutcome, reduceRecognition, presentationMarkerKey, shouldPlayCeremony, markCeremonyPresented,
} from "./learner/recognition.js";
export type { CompletionRecognitionResult, CeremonyMarkerStore } from "./learner/recognition.js";
export {
  todayTargetHref, todayTargetHrefV2, canLaunchTodayTask, selectTodayTasks, resolveTodaySources, missionToToday,
  todayScopeKey, initialTodayState, beginTodayRequest, reduceToday, createTodayLaunch,
  hydrateTodayCache, TODAY_MISSION_STALE_MS, TODAY_MISSION_MAX_AGE_MS,
  todayDayDisposition, todayCompletedTasks,
} from "./learner/today.js";
export type { TodayScope, TodayState, TodayCache, TodayDayDisposition } from "./learner/today.js";

export {
  SessionMachine,
  type TutorSession,
  type SessionSnapshot,
  type AnswerRecord,
} from "./SessionMachine.js";
export type { AgentTransitionDecision } from "./SessionMachine.js";
export { useSessionFlow, type UseSessionFlowResult } from "./useSessionFlow.js";
export {
  useSensoryAdapter,
  type SensoryAdapterApi,
  type UseSensoryAdapterOptions,
} from "./useSensoryAdapter.js";
export {
  deriveSensoryAdaptations,
  deriveRegulationBreak,
  sensoryCSSVars,
  toStageSensoryProfile,
  toStageFunctioningLevel,
  DEFAULT_SENSORY_PROFILE,
  DEFAULT_SENSORY_ADAPTATIONS,
  type DeriveSensoryOptions,
} from "./derive-sensory-adaptations.js";
export { useTTS, type UseTTSResult, type UseTTSOptions } from "./useTTS.js";
export {
  TUTOR_VOICE_PREFS,
  pickVoice,
  resolveVoiceLang,
  ttsAvailability,
  tutorVoicePrefs,
  voiceLangFor,
  type TutorVoicePrefs,
  type VoiceLike,
} from "./voice-selection.js";
export {
  useSpeechInput,
  HOMEWORK_SPEECH_CAPTURE_BUILD,
  type SpeechInputStatus,
  type SpeechInputError,
  type SpeechInputApi,
  type UseSpeechInputOptions,
} from "./useSpeechInput.js";
export {
  STAGE_CAPTURE_CLIENT_BUILD,
  HOMEWORK_CAPTURE_CLIENT_BUILD,
  DEFAULT_APPROVED_STAGE_CAPTURE_BUILDS,
  isCaptureClientBuildApproved,
} from "./learner/speech.js";
export { matchVoiceAnswer, normalizeAnswer, type MatchResult } from "./voiceMatch.js";
export { VOICE_MATCH_LOCALE_DATA, type VoiceMatchLocaleData } from "./voiceMatch-locales.js";
