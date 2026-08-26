// One-shot: localize the four redesigned footer strings (the zip changed their
// EN meaning; locales must follow or footer.rights carries an ICU mismatch).
const fs = require("fs");
const L = {
  es: {
    tagline: "Cada estudiante comprendido. Cada lección adaptada. Cada adulto alineado.",
    rights: "© {year} Aivo Learning, Inc.",
    assurance: "Las declaraciones de garantía se etiquetan con honestidad —",
    assuranceLink: "vea qué está verificado y qué está en curso",
  },
  fr: {
    tagline: "Chaque élève compris. Chaque leçon adaptée. Chaque adulte aligné.",
    rights: "© {year} Aivo Learning, Inc.",
    assurance: "Les déclarations d'assurance sont étiquetées honnêtement —",
    assuranceLink: "voyez ce qui est vérifié et ce qui est en cours",
  },
  de: {
    tagline: "Jeder Lernende verstanden. Jede Lektion angepasst. Alle Erwachsenen abgestimmt.",
    rights: "© {year} Aivo Learning, Inc.",
    assurance: "Zusicherungen werden ehrlich gekennzeichnet —",
    assuranceLink: "sehen Sie, was verifiziert ist und was noch läuft",
  },
  pt: {
    tagline: "Cada aluno compreendido. Cada lição adaptada. Cada adulto alinhado.",
    rights: "© {year} Aivo Learning, Inc.",
    assurance: "As declarações de garantia são rotuladas com honestidade —",
    assuranceLink: "veja o que está verificado e o que está em andamento",
  },
  zh: {
    tagline: "理解每一位学习者。调整每一节课。让每一位成年人协同一致。",
    rights: "© {year} Aivo Learning, Inc.",
    assurance: "保障声明均如实标注——",
    assuranceLink: "查看哪些已验证、哪些正在进行",
  },
  ja: {
    tagline: "すべての学習者を理解し、すべてのレッスンを適応させ、すべての大人が連携する。",
    rights: "© {year} Aivo Learning, Inc.",
    assurance: "保証に関する記載は正直にラベル付けされています —",
    assuranceLink: "検証済みと進行中の項目を見る",
  },
  ko: {
    tagline: "모든 학습자를 이해하고, 모든 수업을 맞추고, 모든 어른이 함께합니다.",
    rights: "© {year} Aivo Learning, Inc.",
    assurance: "보증 관련 표시는 정직하게 라벨링됩니다 —",
    assuranceLink: "검증된 항목과 진행 중인 항목 보기",
  },
  ar: {
    tagline: "كل متعلّم مفهوم. كل درس مُكيَّف. كل بالغ متوافق.",
    rights: "© {year} Aivo Learning, Inc.",
    assurance: "تُوسم بيانات الضمان بصدق —",
    assuranceLink: "اطّلع على ما تم التحقق منه وما هو قيد الإنجاز",
  },
  hi: {
    tagline: "हर शिक्षार्थी को समझा गया। हर पाठ अनुकूलित। हर वयस्क एकजुट।",
    rights: "© {year} Aivo Learning, Inc.",
    assurance: "आश्वासन संबंधी दावे ईमानदारी से चिह्नित किए जाते हैं —",
    assuranceLink: "देखें कि क्या सत्यापित है और क्या प्रगति पर है",
  },
};
for (const [loc, vals] of Object.entries(L)) {
  const p = `apps/web/messages/${loc}.json`;
  const j = JSON.parse(fs.readFileSync(p, "utf8"));
  Object.assign(j.marketing.footer, vals);
  fs.writeFileSync(p, JSON.stringify(j, null, 2) + "\n");
  console.log(loc, "ok");
}
