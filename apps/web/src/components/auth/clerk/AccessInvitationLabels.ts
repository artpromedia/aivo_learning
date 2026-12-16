import { coerceToSupported, type SupportedLocale } from "@aivo/i18n-contract";

type InvitationLabels = { family: string; school: string; district: string; offline: string };

const labels: Record<SupportedLocale, InvitationLabels> = {
  ar: {
    family: "دعوة عائلية",
    school: "دعوة لموظفي المدرسة",
    district: "دعوة من المنطقة التعليمية",
    offline: "تعذّر الوصول إلى Aivo Learning",
  },
  de: {
    family: "Einladung für die Familie",
    school: "Einladung für Schulpersonal",
    district: "Einladung des Schulbezirks",
    offline: "Aivo Learning ist nicht erreichbar",
  },
  en: {
    family: "Family invitation",
    school: "School staff invitation",
    district: "District invitation",
    offline: "Can't reach Aivo Learning",
  },
  es: {
    family: "Invitación para la familia",
    school: "Invitación para el personal escolar",
    district: "Invitación del distrito escolar",
    offline: "No podemos conectar con Aivo Learning",
  },
  fr: {
    family: "Invitation pour la famille",
    school: "Invitation pour le personnel scolaire",
    district: "Invitation du district scolaire",
    offline: "Impossible de joindre Aivo Learning",
  },
  hi: {
    family: "परिवार के लिए आमंत्रण",
    school: "स्कूल के कर्मचारियों के लिए आमंत्रण",
    district: "स्कूल ज़िले का आमंत्रण",
    offline: "Aivo Learning से संपर्क नहीं हो पा रहा",
  },
  ja: {
    family: "ご家族への招待",
    school: "教職員への招待",
    district: "学区からの招待",
    offline: "Aivo Learningに接続できません",
  },
  ko: {
    family: "가족 초대",
    school: "교직원 초대",
    district: "교육구 초대",
    offline: "Aivo Learning에 연결할 수 없습니다",
  },
  pt: {
    family: "Convite para a família",
    school: "Convite para a equipe escolar",
    district: "Convite do distrito escolar",
    offline: "Não foi possível conectar ao Aivo Learning",
  },
  zh: {
    family: "家庭邀请",
    school: "教职员工邀请",
    district: "学区邀请",
    offline: "无法连接 Aivo Learning",
  },
};

export function invitationLabels(locale: string) {
  return labels[coerceToSupported(locale)];
}
