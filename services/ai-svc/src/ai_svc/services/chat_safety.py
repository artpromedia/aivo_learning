# ruff: noqa: RUF001 — fullwidth punctuation is correct inside the zh/ja lines.
"""Safe deterministic fallback lines for child-facing chat.

When a tutor-chat generation fails the safety/PII quality gate, the reply is
REPLACED with one of these lines — raw flagged model output must never reach a
child, and safety failures are moderation events, not retry fodder (the same
rule `/generate` applies). Lines exist for every locale in
``prompt_builder.LANGUAGE_NAMES`` so the safety floor is language-aware, like
the web runtime's canned degradation floor. English is the source of truth;
unknown locales fall back to English via ``_resolve_locale``.
"""

from .prompt_builder import _resolve_locale

_SAFE_CHAT_LINES: dict[str, str] = {
    "en": "Hmm, let me think about that a different way. Let's keep working on this step together — what part should we look at first?",
    "es": "Mmm, déjame pensarlo de otra manera. Sigamos trabajando en este paso juntos — ¿qué parte miramos primero?",
    "fr": "Hmm, laisse-moi y réfléchir autrement. Continuons cette étape ensemble — quelle partie regardons-nous en premier ?",
    "de": "Hmm, lass mich das anders überlegen. Machen wir gemeinsam mit diesem Schritt weiter — welchen Teil schauen wir uns zuerst an?",
    "pt": "Hmm, deixa eu pensar nisso de outro jeito. Vamos continuar este passo juntos — que parte olhamos primeiro?",
    "zh": "嗯，让我换个方式想一想。我们一起继续这个步骤吧——先看哪一部分呢？",
    "ja": "うーん、別の考え方をしてみるね。この ステップを一緒に続けよう — まずどこを見てみようか？",
    "ko": "음, 다른 방법으로 생각해 볼게. 이 단계를 같이 계속해 보자 — 어느 부분부터 볼까?",
    "ar": "همم، دعني أفكر في ذلك بطريقة أخرى. لنواصل هذه الخطوة معًا — أي جزء ننظر إليه أولًا؟",
    "hi": "हम्म, मुझे इसे दूसरे तरीके से सोचने दो। चलो इस चरण पर साथ मिलकर काम करते रहें — पहले किस हिस्से को देखें?",
}


def safe_chat_fallback(locale: str | None) -> str:
    """The deterministic, child-safe line served instead of gated chat output."""
    return _SAFE_CHAT_LINES.get(_resolve_locale(locale), _SAFE_CHAT_LINES["en"])


# Served (without an LLM call) when the injection guard flags homework input —
# a calm redirect back to the work, never an accusation.
_INJECTION_REDIRECT_LINES: dict[str, str] = {
    "en": "Let's keep our focus on your homework. Which problem should we work on together?",
    "es": "Mantengamos el enfoque en tu tarea. ¿En qué problema trabajamos juntos?",
    "fr": "Restons concentrés sur tes devoirs. Sur quel exercice travaillons-nous ensemble ?",
    "de": "Bleiben wir bei deinen Hausaufgaben. An welcher Aufgabe arbeiten wir zusammen?",
    "pt": "Vamos manter o foco na sua lição de casa. Em qual problema trabalhamos juntos?",
    "zh": "我们继续专注在你的作业上吧。我们一起做哪道题呢？",
    "ja": "宿題に集中しよう。どの問題を一緒にやろうか？",
    "ko": "숙제에 집중하자. 어떤 문제를 같이 풀어 볼까?",
    "ar": "لنُبقِ تركيزنا على واجبك. أي مسألة نحلّها معًا؟",
    "hi": "चलो अपने होमवर्क पर ध्यान रखें। हम साथ में किस सवाल पर काम करें?",
}


def injection_redirect(locale: str | None) -> str:
    """The deterministic redirect served when homework input trips the
    prompt-injection guard."""
    return _INJECTION_REDIRECT_LINES.get(_resolve_locale(locale), _INJECTION_REDIRECT_LINES["en"])
