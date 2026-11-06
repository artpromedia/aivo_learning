/**
 * voiceMatch language data (K-T3) — MACHINE-DRAFTED, NEEDS NATIVE REVIEW.
 *
 * One small profile per non-English locale: number words (0-20 where the
 * language says them as one word), common ordinals, filler words a child says
 * around an answer, and the few spelling rules needed to compare a transcript
 * with an expected answer. English keeps its own tables in voiceMatch.ts,
 * unchanged.
 *
 * Every entry is written as the language spells it; voiceMatch.ts runs each
 * one through the same normalisation as the transcript, so accents, Arabic
 * letter variants and the like never need to be listed twice.
 *
 * Reviewers: add or remove words freely; keep each table short. A filler must
 * never be a word a learner could give as an answer on its own.
 */
import type { SupportedLocale } from "@aivo/i18n-contract";

export interface VoiceMatchLocaleData {
  /**
   * `token`: compare words (space-separated languages).
   * `substring`: compare the whole normalised text (zh and ja do not put
   * spaces between words; Han numerals are read as digits).
   */
  mode: "token" | "substring";
  /** Number words and ordinals → digit strings. */
  numbers: Record<string, string>;
  /** Words dropped before matching (token mode) or removed (substring mode). */
  fillers: string[];
  /** Prefixes cut from the start of a word (French elision, Arabic article). */
  prefixes?: string[];
  /** Endings cut from a word (Korean particles and copula). */
  suffixes?: string[];
}

export const VOICE_MATCH_LOCALE_DATA: Readonly<Record<Exclude<SupportedLocale, "en">, VoiceMatchLocaleData>> = {
  es: {
    mode: "token",
    numbers: {
      cero: "0", uno: "1", una: "1", un: "1", dos: "2", tres: "3", cuatro: "4", cinco: "5",
      seis: "6", siete: "7", ocho: "8", nueve: "9", diez: "10", once: "11", doce: "12",
      trece: "13", catorce: "14", quince: "15", dieciséis: "16", diecisiete: "17",
      dieciocho: "18", diecinueve: "19", veinte: "20",
      primero: "1", primera: "1", primer: "1", segundo: "2", segunda: "2", tercero: "3",
      tercera: "3", tercer: "3", cuarto: "4", cuarta: "4", quinto: "5", quinta: "5",
      sexto: "6", sexta: "6", séptimo: "7", séptima: "7", octavo: "8", octava: "8",
      noveno: "9", novena: "9", décimo: "10", décima: "10",
    },
    fillers: ["el", "la", "los", "las", "lo", "es", "eh", "este", "pues", "bueno", "creo", "que", "pienso", "digo", "respuesta", "mmm", "vale", "ok", "okay", "yo"],
  },
  fr: {
    mode: "token",
    numbers: {
      zéro: "0", un: "1", une: "1", deux: "2", trois: "3", quatre: "4", cinq: "5", six: "6",
      sept: "7", huit: "8", neuf: "9", dix: "10", onze: "11", douze: "12", treize: "13",
      quatorze: "14", quinze: "15", seize: "16", "dix-sept": "17", "dix-huit": "18",
      "dix-neuf": "19", vingt: "20",
      premier: "1", première: "1", deuxième: "2", second: "2", seconde: "2", troisième: "3",
      quatrième: "4", cinquième: "5", sixième: "6", septième: "7", huitième: "8",
      neuvième: "9", dixième: "10",
    },
    fillers: ["le", "la", "les", "est", "euh", "ben", "bah", "alors", "donc", "je", "pense", "crois", "que", "dis", "réponse", "voilà", "ok", "okay", "hum"],
    prefixes: ["l'", "d'", "j'", "qu'", "c'", "s'", "n'", "m'", "t'"],
  },
  de: {
    mode: "token",
    numbers: {
      null: "0", eins: "1", ein: "1", eine: "1", zwei: "2", zwo: "2", drei: "3", vier: "4",
      fünf: "5", sechs: "6", sieben: "7", acht: "8", neun: "9", zehn: "10", elf: "11",
      zwölf: "12", dreizehn: "13", vierzehn: "14", fünfzehn: "15", sechzehn: "16",
      siebzehn: "17", achtzehn: "18", neunzehn: "19", zwanzig: "20",
      erste: "1", erster: "1", ersten: "1", zweite: "2", zweiter: "2", dritte: "3",
      dritter: "3", vierte: "4", fünfte: "5", sechste: "6", siebte: "7", achte: "8",
      neunte: "9", zehnte: "10",
    },
    fillers: ["der", "die", "das", "den", "dem", "ist", "es", "äh", "ähm", "also", "na", "ja", "halt", "ich", "glaube", "denke", "sage", "antwort", "okay", "ok", "genau"],
  },
  pt: {
    mode: "token",
    numbers: {
      zero: "0", um: "1", uma: "1", dois: "2", duas: "2", três: "3", quatro: "4", cinco: "5",
      seis: "6", sete: "7", oito: "8", nove: "9", dez: "10", onze: "11", doze: "12",
      treze: "13", catorze: "14", quatorze: "14", quinze: "15", dezesseis: "16",
      dezessete: "17", dezoito: "18", dezenove: "19", vinte: "20",
      primeiro: "1", primeira: "1", segundo: "2", segunda: "2", terceiro: "3",
      terceira: "3", quarto: "4", quarta: "4", quinto: "5", quinta: "5", sexto: "6",
      sexta: "6", sétimo: "7", sétima: "7", oitavo: "8", oitava: "8", nono: "9",
      nona: "9", décimo: "10", décima: "10",
    },
    fillers: ["o", "a", "os", "as", "é", "eh", "hum", "tipo", "então", "bom", "acho", "que", "eu", "penso", "digo", "resposta", "né", "ok", "okay"],
  },
  zh: {
    mode: "substring",
    // Han numerals (零-九, 十, 两, compounds to 99, the 第 ordinal prefix) are
    // converted by voiceMatch.ts; only extra spellings are listed here.
    numbers: {},
    fillers: ["我觉得", "我想", "答案是", "应该是", "那个", "就是", "这个", "嗯", "呃", "啊", "是", "吧", "呢", "了"],
  },
  ja: {
    mode: "substring",
    numbers: {},
    fillers: ["だと思います", "と思います", "えーと", "えっと", "ええと", "あのー", "あの", "うーん", "答えは", "うん", "まあ", "です", "だよ", "かな"],
  },
  ko: {
    mode: "token",
    numbers: {
      영: "0", 공: "0", 하나: "1", 한: "1", 둘: "2", 두: "2", 셋: "3", 세: "3", 넷: "4",
      다섯: "5", 여섯: "6", 일곱: "7", 여덟: "8", 아홉: "9", 열: "10", 스물: "20",
      일: "1", 이: "2", 삼: "3", 사: "4", 오: "5", 육: "6", 칠: "7", 팔: "8", 구: "9", 십: "10",
      첫째: "1", 둘째: "2", 셋째: "3", 넷째: "4", 다섯째: "5",
    },
    // "네" means "yes" far more often than "four" in an answer.
    fillers: ["음", "어", "아", "그", "저", "그러니까", "제", "생각에는", "답은", "네", "그게"],
    suffixes: ["이에요", "예요", "입니다", "이야", "이요", "야", "요", "은", "는", "이", "가", "을", "를", "도"],
  },
  ar: {
    mode: "token",
    numbers: {
      صفر: "0", واحد: "1", واحدة: "1", اثنان: "2", اثنين: "2", اثنتان: "2", اثنتين: "2",
      ثلاثة: "3", ثلاث: "3", أربعة: "4", أربع: "4", خمسة: "5", خمس: "5", ستة: "6", ست: "6",
      سبعة: "7", سبع: "7", ثمانية: "8", ثماني: "8", ثمان: "8", تسعة: "9", تسع: "9",
      عشرة: "10", عشر: "10", عشرون: "20", عشرين: "20",
      أول: "1", أولى: "1", ثاني: "2", ثانية: "2", ثالث: "3", ثالثة: "3", رابع: "4",
      رابعة: "4", خامس: "5", خامسة: "5", سادس: "6", سابع: "7", ثامن: "8", تاسع: "9", عاشر: "10",
    },
    fillers: ["يعني", "اه", "امم", "ام", "طيب", "هو", "هي", "هذا", "هذه", "أعتقد", "أظن", "الجواب", "الإجابة"],
    // The definite article is written onto the word ("التفاحة").
    prefixes: ["ال"],
  },
  hi: {
    mode: "token",
    numbers: {
      शून्य: "0", एक: "1", दो: "2", तीन: "3", चार: "4", पाँच: "5", पांच: "5", छह: "6",
      छः: "6", छे: "6", सात: "7", आठ: "8", नौ: "9", दस: "10", ग्यारह: "11", बारह: "12",
      तेरह: "13", चौदह: "14", पंद्रह: "15", पन्द्रह: "15", सोलह: "16", सत्रह: "17",
      अठारह: "18", उन्नीस: "19", बीस: "20",
      पहला: "1", पहली: "1", पहले: "1", दूसरा: "2", दूसरी: "2", दूसरे: "2", तीसरा: "3",
      तीसरी: "3", चौथा: "4", चौथी: "4",
    },
    fillers: ["अं", "हम्म", "मतलब", "तो", "यह", "वह", "है", "हैं", "मुझे", "लगता", "जवाब", "उत्तर", "मेरा", "शायद", "ओके"],
  },
};
