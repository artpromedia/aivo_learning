export type LadderLineKey = "reread" | "prompt" | "scaffold" | "review_chat" | "parallel";

/**
 * Deterministic ladder lines, one set per locale. Byte-identical to the
 * Python twin's `_LADDER_LINES` — both are pinned to
 * fixtures/ladder-lines.json by their test suites.
 */
export const LADDER_LINES: Readonly<Record<string, Readonly<Record<LadderLineKey, string>>>> = {
  en: {
    reread: "Let's read the problem again slowly. What is it asking you to find?",
    prompt: "What do you already know from the problem? Try writing down the numbers or words that matter most.",
    scaffold: "Let's try a smaller one like it first. What would you do if the numbers were easier?",
    review_chat: "Show me how you got your answer, and we'll check each step together.",
    parallel: "Here's one like it: {example}. Now try yours the same way — what's your first step?",
  },
  es: {
    reread: "Leamos el problema otra vez, despacio. ¿Qué te pide encontrar?",
    prompt: "¿Qué sabes ya por el problema? Intenta escribir los números o las palabras más importantes.",
    scaffold: "Probemos primero uno más pequeño parecido. ¿Qué harías si los números fueran más fáciles?",
    review_chat: "Muéstrame cómo llegaste a tu respuesta y revisamos cada paso juntos.",
    parallel: "Aquí tienes uno parecido: {example}. Ahora intenta el tuyo de la misma manera — ¿cuál es tu primer paso?",
  },
  fr: {
    reread: "Relisons l'énoncé lentement. Qu'est-ce qu'on te demande de trouver ?",
    prompt: "Que sais-tu déjà grâce à l'énoncé ? Essaie d'écrire les nombres ou les mots les plus importants.",
    scaffold: "Essayons d'abord un exercice plus petit qui lui ressemble. Que ferais-tu si les nombres étaient plus simples ?",
    review_chat: "Montre-moi comment tu as trouvé ta réponse, et vérifions chaque étape ensemble.",
    parallel: "En voici un qui lui ressemble : {example}. Maintenant, essaie le tien de la même façon — quelle est ta première étape ?",
  },
  de: {
    reread: "Lesen wir die Aufgabe noch einmal langsam. Was sollst du herausfinden?",
    prompt: "Was weißt du schon aus der Aufgabe? Schreib die wichtigsten Zahlen oder Wörter auf.",
    scaffold: "Probieren wir zuerst eine kleinere, ähnliche Aufgabe. Was würdest du tun, wenn die Zahlen einfacher wären?",
    review_chat: "Zeig mir, wie du auf deine Antwort gekommen bist, dann prüfen wir jeden Schritt gemeinsam.",
    parallel: "Hier ist eine ähnliche Aufgabe: {example}. Versuch deine jetzt genauso — was ist dein erster Schritt?",
  },
  pt: {
    reread: "Vamos ler o problema de novo, devagar. O que ele pede para você descobrir?",
    prompt: "O que você já sabe pelo problema? Tente anotar os números ou as palavras mais importantes.",
    scaffold: "Vamos tentar primeiro um parecido, mais simples. O que você faria se os números fossem mais fáceis?",
    review_chat: "Mostre como você chegou à sua resposta e vamos conferir cada passo juntos.",
    parallel: "Aqui está um parecido: {example}. Agora tente o seu do mesmo jeito — qual é o seu primeiro passo?",
  },
  zh: {
    reread: "我们再慢慢读一遍题目。它要你找出什么？",
    prompt: "从题目里你已经知道了什么？试着把最重要的数字或词写下来。",
    scaffold: "我们先试一道类似的、更简单的题。如果数字更简单，你会怎么做？",
    review_chat: "给我看看你是怎么得到答案的，我们一起检查每一步。",
    parallel: "这里有一道类似的题：{example}。现在用同样的方法试试你的题——你的第一步是什么？",
  },
  ja: {
    reread: "もう一度ゆっくり問題を読んでみよう。何を見つけるように言っているかな？",
    prompt: "問題からもう分かっていることは何かな？大事な数字や言葉を書き出してみよう。",
    scaffold: "まず、似ている簡単な問題をやってみよう。数字がもっと簡単だったらどうする？",
    review_chat: "どうやって答えを出したか見せてね。一緒に一つずつ確かめよう。",
    parallel: "似ている問題だよ：{example}。同じやり方で自分の問題をやってみよう — 最初のステップは何かな？",
  },
  ko: {
    reread: "문제를 다시 천천히 읽어 보자. 무엇을 찾으라고 하고 있니?",
    prompt: "문제에서 이미 알고 있는 것은 뭐니? 가장 중요한 숫자나 단어를 적어 보자.",
    scaffold: "먼저 비슷하고 더 쉬운 문제를 풀어 보자. 숫자가 더 쉬웠다면 어떻게 했을까?",
    review_chat: "어떻게 답을 구했는지 보여 줘. 함께 한 단계씩 확인해 보자.",
    parallel: "비슷한 문제야: {example}. 이제 같은 방법으로 네 문제를 풀어 보자 — 첫 단계는 뭘까?",
  },
  ar: {
    reread: "لنقرأ المسألة مرة أخرى ببطء. ما الذي تطلب منك أن تجده؟",
    prompt: "ماذا تعرف بالفعل من المسألة؟ حاول أن تكتب أهم الأرقام أو الكلمات.",
    scaffold: "لنجرب أولًا مسألة أصغر تشبهها. ماذا كنت ستفعل لو كانت الأرقام أسهل؟",
    review_chat: "أرني كيف وصلت إلى إجابتك، وسنتحقق من كل خطوة معًا.",
    parallel: "إليك مسألة تشبهها: {example}. الآن جرّب مسألتك بالطريقة نفسها — ما خطوتك الأولى؟",
  },
  hi: {
    reread: "चलो सवाल को फिर से धीरे-धीरे पढ़ें। यह तुमसे क्या पता करने को कह रहा है?",
    prompt: "सवाल से तुम्हें पहले से क्या पता है? सबसे ज़रूरी संख्याएँ या शब्द लिखकर देखो।",
    scaffold: "पहले इसके जैसा एक छोटा सवाल करके देखें। अगर संख्याएँ आसान होतीं तो तुम क्या करते?",
    review_chat: "मुझे दिखाओ कि तुमने अपना जवाब कैसे निकाला, और हम हर चरण साथ में जाँचेंगे।",
    parallel: "यह रहा इसके जैसा एक सवाल: {example}। अब अपना सवाल इसी तरह करके देखो — तुम्हारा पहला कदम क्या है?",
  },
};
