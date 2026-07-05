/**
 * Deterministic child-safe replacement line for blocked chat output.
 *
 * When responsible-AI evaluation returns `allowed: false` for a tutor chat
 * reply, the flagged text must be REPLACED before it reaches the learner —
 * logging a warning while still returning the output made the block verdict
 * advisory. Locale set mirrors ai-svc `services/chat_safety.py` (the model
 * path's safety floor); keep the two in sync.
 */

const SAFE_CHAT_LINES: Record<string, string> = {
  en: "Hmm, let me think about that a different way. Let's keep working on this step together — what part should we look at first?",
  es: "Mmm, déjame pensarlo de otra manera. Sigamos trabajando en este paso juntos — ¿qué parte miramos primero?",
  fr: "Hmm, laisse-moi y réfléchir autrement. Continuons cette étape ensemble — quelle partie regardons-nous en premier ?",
  de: "Hmm, lass mich das anders überlegen. Machen wir gemeinsam mit diesem Schritt weiter — welchen Teil schauen wir uns zuerst an?",
  pt: "Hmm, deixa eu pensar nisso de outro jeito. Vamos continuar este passo juntos — que parte olhamos primeiro?",
  zh: "嗯，让我换个方式想一想。我们一起继续这个步骤吧——先看哪一部分呢？",
  ja: "うーん、別の考え方をしてみるね。この ステップを一緒に続けよう — まずどこを見てみようか？",
  ko: "음, 다른 방법으로 생각해 볼게. 이 단계를 같이 계속해 보자 — 어느 부분부터 볼까?",
  ar: "همم، دعني أفكر في ذلك بطريقة أخرى. لنواصل هذه الخطوة معًا — أي جزء ننظر إليه أولًا؟",
  hi: "हम्म, मुझे इसे दूसरे तरीके से सोचने दो। चलो इस चरण पर साथ मिलकर काम करते रहें — पहले किस हिस्से को देखें?",
};

/** The safe line for a learner locale ("es-MX" → "es"); English fallback. */
export function safeChatFallback(locale?: string | null): string {
  const base = String(locale ?? "")
    .trim()
    .toLowerCase()
    .replace(/_/g, "-")
    .split("-")[0];
  return SAFE_CHAT_LINES[base] ?? SAFE_CHAT_LINES.en;
}
