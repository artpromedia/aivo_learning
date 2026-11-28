import type { SupportedLocale } from "@aivo/i18n-contract";

type Copy = { slow: string; offline: string; reconnect: string; failed: string; restore: string; retry: string; signIn: string };
export const launchCopy: Record<SupportedLocale, Copy> = {
  en: { slow: "Getting things ready…", offline: "You’re offline", reconnect: "Connect to the internet, then try again.", failed: "Let’s try that again", restore: "We couldn’t restore your session.", retry: "Try again", signIn: "Sign in again" },
  ar: { slow: "جارٍ التجهيز…", offline: "لا يوجد اتصال بالإنترنت", reconnect: "اتصل بالإنترنت، ثم حاول مرة أخرى.", failed: "لنحاول مرة أخرى", restore: "تعذّرت استعادة جلستك.", retry: "إعادة المحاولة", signIn: "تسجيل الدخول مجددًا" },
  de: { slow: "Wir bereiten alles vor…", offline: "Du bist offline", reconnect: "Stelle eine Internetverbindung her und versuche es erneut.", failed: "Versuchen wir es noch einmal", restore: "Deine Sitzung konnte nicht wiederhergestellt werden.", retry: "Erneut versuchen", signIn: "Erneut anmelden" },
  es: { slow: "Preparando todo…", offline: "No tienes conexión", reconnect: "Conéctate a internet y vuelve a intentarlo.", failed: "Intentémoslo de nuevo", restore: "No pudimos restaurar tu sesión.", retry: "Volver a intentar", signIn: "Volver a iniciar sesión" },
  fr: { slow: "Préparation en cours…", offline: "Vous êtes hors ligne", reconnect: "Connectez-vous à Internet, puis réessayez.", failed: "Réessayons", restore: "Nous n’avons pas pu restaurer votre session.", retry: "Réessayer", signIn: "Se reconnecter" },
  hi: { slow: "तैयारी हो रही है…", offline: "आप ऑफ़लाइन हैं", reconnect: "इंटरनेट से कनेक्ट करें और फिर कोशिश करें।", failed: "आइए फिर से कोशिश करें", restore: "आपका सत्र बहाल नहीं हो सका।", retry: "फिर कोशिश करें", signIn: "फिर से साइन इन करें" },
  ja: { slow: "準備しています…", offline: "オフラインです", reconnect: "インターネットに接続して、もう一度お試しください。", failed: "もう一度お試しください", restore: "セッションを復元できませんでした。", retry: "再試行", signIn: "もう一度サインイン" },
  ko: { slow: "준비하고 있어요…", offline: "오프라인 상태예요", reconnect: "인터넷에 연결한 후 다시 시도해 주세요.", failed: "다시 시도해 주세요", restore: "세션을 복원하지 못했어요.", retry: "다시 시도", signIn: "다시 로그인" },
  pt: { slow: "Preparando tudo…", offline: "Você está sem conexão", reconnect: "Conecte-se à internet e tente novamente.", failed: "Vamos tentar novamente", restore: "Não foi possível restaurar sua sessão.", retry: "Tentar novamente", signIn: "Entrar novamente" },
  zh: { slow: "正在准备…", offline: "当前处于离线状态", reconnect: "请连接互联网后重试。", failed: "请再试一次", restore: "无法恢复你的会话。", retry: "重试", signIn: "重新登录" },
};
