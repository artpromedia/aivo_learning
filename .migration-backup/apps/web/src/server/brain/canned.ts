/**
 * Localized deterministic tutor utterances (the degradation-ladder floor).
 *
 * These are the safe, canned lines the orchestrator delivers when the model is
 * unavailable, the turn is degraded, or guardrails block a generation. They are
 * provided for every SUPPORTED language so the deterministic floor is language-
 * aware too — not just the model path (which honours the language directive for
 * any of these). English is the source of truth; an unpopulated locale falls
 * back to English.
 *
 * Keep `en` byte-identical to the legacy inline templates so existing behaviour
 * (and tests) are unchanged when no language is selected.
 */
import type { AgentAction } from "./tutors";
import { DEFAULT_LOCALE, normalizeLocale } from "./language";

type CannedSet = Record<AgentAction, (name: string) => string>;

const en: CannedSet = {
  offer_break: (n) => `Nice effort, ${n}. Let's take a quick movement break and come back fresh. 🌿`,
  insert_scaffold: () => `Let's break this into a smaller step. Watch how I start, then you try the next part.`,
  switch_modality: () => `Let's try this a different way — here's a picture-based version.`,
  remediate: () => `Let's revisit this one together. We'll go slower and use what you already know.`,
  advance: (n) => `You've got this, ${n}! Ready for the next one? ⭐`,
  present_surface: () => `Here's your next practice. Take your time.`,
  end_early: (n) => `Great work today, ${n}. We'll pick this up next time.`,
  say: (n) => `Keep going, ${n} — you're doing great.`,
};

const de: CannedSet = {
  offer_break: (n) => `Schöne Arbeit, ${n}. Machen wir eine kurze Bewegungspause und kommen frisch zurück. 🌿`,
  insert_scaffold: () => `Teilen wir das in einen kleineren Schritt auf. Schau zu, wie ich anfange, und versuch dann den nächsten Teil.`,
  switch_modality: () => `Probieren wir es einmal anders — hier ist eine bildbasierte Version.`,
  remediate: () => `Schauen wir uns das gemeinsam noch einmal an. Wir gehen langsamer vor und nutzen, was du schon kannst.`,
  advance: (n) => `Das schaffst du, ${n}! Bereit für die nächste Aufgabe? ⭐`,
  present_surface: () => `Hier ist deine nächste Übung. Lass dir ruhig Zeit.`,
  end_early: (n) => `Großartige Arbeit heute, ${n}. Wir machen beim nächsten Mal weiter.`,
  say: (n) => `Weiter so, ${n} — du machst das großartig.`,
};

const es: CannedSet = {
  offer_break: (n) => `¡Buen esfuerzo, ${n}! Tomemos una pausa corta para movernos y volvamos con energía. 🌿`,
  insert_scaffold: () => `Dividamos esto en un paso más pequeño. Mira cómo empiezo y luego intentas la siguiente parte.`,
  switch_modality: () => `Probemos esto de otra manera — aquí tienes una versión con imágenes.`,
  remediate: () => `Repasemos esto juntos. Iremos más despacio y usaremos lo que ya sabes.`,
  advance: (n) => `¡Tú puedes, ${n}! ¿Seguimos con la siguiente? ⭐`,
  present_surface: () => `Aquí está tu siguiente práctica. Tómate tu tiempo.`,
  end_early: (n) => `¡Gran trabajo hoy, ${n}! Lo retomamos la próxima vez.`,
  say: (n) => `Sigue así, ${n} — lo estás haciendo muy bien.`,
};

const fr: CannedSet = {
  offer_break: (n) => `Bel effort, ${n}. Faisons une petite pause pour bouger, puis revenons en pleine forme. 🌿`,
  insert_scaffold: () => `Découpons cela en une étape plus petite. Regarde comment je commence, puis essaie la suite.`,
  switch_modality: () => `Essayons autrement — voici une version avec des images.`,
  remediate: () => `Revoyons cela ensemble. On ira plus lentement en utilisant ce que tu sais déjà.`,
  advance: (n) => `Tu gères, ${n} ! On passe à la suivante ? ⭐`,
  present_surface: () => `Voici ton prochain exercice. Prends ton temps.`,
  end_early: (n) => `Beau travail aujourd'hui, ${n}. On reprendra la prochaine fois.`,
  say: (n) => `Continue, ${n} — tu fais du très bon travail.`,
};

const pt: CannedSet = {
  offer_break: (n) => `Belo esforço, ${n}. Vamos fazer uma pausa rápida para nos movimentar e voltar com energia. 🌿`,
  insert_scaffold: () => `Vamos dividir isto num passo menor. Veja como eu começo e depois você tenta a próxima parte.`,
  switch_modality: () => `Vamos tentar de outra forma — aqui está uma versão com imagens.`,
  remediate: () => `Vamos rever isto juntos. Vamos mais devagar e usar o que você já sabe.`,
  advance: (n) => `Você consegue, ${n}! Vamos para a próxima? ⭐`,
  present_surface: () => `Aqui está a sua próxima prática. Vá com calma.`,
  end_early: (n) => `Ótimo trabalho hoje, ${n}. Continuamos da próxima vez.`,
  say: (n) => `Continue assim, ${n} — você está indo muito bem.`,
};

const zh: CannedSet = {
  offer_break: (n) => `做得很好，${n}。我们先起来活动一下，休息片刻再继续。🌿`,
  insert_scaffold: () => `我们把它拆成更小的一步。先看我怎么开始，然后你来试下一部分。`,
  switch_modality: () => `我们换一种方式试试——这里有一个图片版本。`,
  remediate: () => `我们一起再看一遍。慢慢来，用上你已经会的知识。`,
  advance: (n) => `你做得到，${n}！准备好下一题了吗？⭐`,
  present_surface: () => `这是你的下一个练习。慢慢来，别着急。`,
  end_early: (n) => `${n}，今天做得很棒。我们下次继续。`,
  say: (n) => `继续加油，${n}——你做得很好。`,
};

const ja: CannedSet = {
  offer_break: (n) => `よくがんばったね、${n}。少し体を動かして、リフレッシュしてから続けよう。🌿`,
  insert_scaffold: () => `小さなステップに分けてみよう。まず私のやり方を見て、次の部分をやってみてね。`,
  switch_modality: () => `別のやり方で試してみよう——こちらは絵を使ったバージョンだよ。`,
  remediate: () => `いっしょにもう一度見てみよう。ゆっくり進めて、知っていることを使おうね。`,
  advance: (n) => `きみならできるよ、${n}！次にいく準備はいい？⭐`,
  present_surface: () => `次の練習だよ。あせらず、ゆっくりやってね。`,
  end_early: (n) => `${n}、今日はよくがんばったね。次回また続けよう。`,
  say: (n) => `その調子だよ、${n}——とても上手にできているよ。`,
};

const ko: CannedSet = {
  offer_break: (n) => `잘했어요, ${n}. 잠깐 몸을 움직이며 쉬었다가 다시 시작해요. 🌿`,
  insert_scaffold: () => `더 작은 단계로 나눠 볼게요. 제가 시작하는 걸 보고, 다음 부분을 해 봐요.`,
  switch_modality: () => `다른 방법으로 해 볼까요 — 그림으로 된 버전이에요.`,
  remediate: () => `같이 다시 살펴봐요. 천천히, 이미 아는 것을 활용해 봐요.`,
  advance: (n) => `할 수 있어요, ${n}! 다음 문제 준비됐나요? ⭐`,
  present_surface: () => `다음 연습이에요. 천천히 해도 괜찮아요.`,
  end_early: (n) => `${n}, 오늘 정말 잘했어요. 다음에 이어서 해요.`,
  say: (n) => `계속 해 봐요, ${n} — 아주 잘하고 있어요.`,
};

const ar: CannedSet = {
  offer_break: (n) => `مجهود رائع يا ${n}. لنأخذ استراحة قصيرة للحركة ثم نعود بنشاط. 🌿`,
  insert_scaffold: () => `لنقسّم هذا إلى خطوة أصغر. انظر كيف أبدأ، ثم جرّب الجزء التالي.`,
  switch_modality: () => `لنجرّب بطريقة أخرى — إليك نسخة بالصور.`,
  remediate: () => `لنراجع هذا معًا. سنتقدّم ببطء ونستخدم ما تعرفه بالفعل.`,
  advance: (n) => `أنت قادر على ذلك يا ${n}! هل أنت مستعد للسؤال التالي؟ ⭐`,
  present_surface: () => `إليك التمرين التالي. خذ وقتك.`,
  end_early: (n) => `عمل رائع اليوم يا ${n}. سنُكمل في المرة القادمة.`,
  say: (n) => `واصل يا ${n} — أنت تبلي بلاءً حسنًا.`,
};

const hi: CannedSet = {
  offer_break: (n) => `बहुत अच्छी कोशिश, ${n}। चलो थोड़ी देर हिलते-डुलते हैं और तरोताज़ा होकर लौटते हैं। 🌿`,
  insert_scaffold: () => `इसे एक छोटे कदम में बाँटते हैं। देखो मैं कैसे शुरू करता हूँ, फिर तुम अगला हिस्सा करना।`,
  switch_modality: () => `चलो इसे दूसरे तरीके से करते हैं — यह चित्रों वाला रूप है।`,
  remediate: () => `चलो इसे साथ मिलकर फिर से देखते हैं। हम धीरे चलेंगे और जो तुम पहले से जानते हो उसका उपयोग करेंगे।`,
  advance: (n) => `तुम कर सकते हो, ${n}! अगले के लिए तैयार हो? ⭐`,
  present_surface: () => `यह रहा तुम्हारा अगला अभ्यास। आराम से करो।`,
  end_early: (n) => `आज बहुत बढ़िया काम, ${n}। हम अगली बार आगे बढ़ेंगे।`,
  say: (n) => `लगे रहो, ${n} — तुम बहुत अच्छा कर रहे हो।`,
};

const CANNED_BY_LOCALE: Record<string, CannedSet> = { en, de, es, fr, pt, zh, ja, ko, ar, hi };

/**
 * The canned utterance for `action` in `locale`, interpolating the learner's
 * name. Unknown actions fall back to `say`; unpopulated locales fall back to
 * English. `locale` is normalised first so "de-DE"/"German"-derived codes work.
 */
export function cannedUtterance(locale: string, action: string, name: string): string {
  const set = CANNED_BY_LOCALE[normalizeLocale(locale)] ?? CANNED_BY_LOCALE[DEFAULT_LOCALE];
  const fn = (set as Record<string, (n: string) => string>)[action] ?? set.say;
  return fn(name);
}

/** Locales with a fully-populated canned set (English fallback covers any others). */
export const CANNED_LOCALES = Object.keys(CANNED_BY_LOCALE);
