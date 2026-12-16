import type { ChangeLabels, ChartLabels, StateLabels } from "@aivo/admin-ui";
import { coerceToSupported, type SupportedLocale } from "@aivo/i18n-contract";

type HomeLabels = { states: StateLabels; labels: ChartLabels; change: ChangeLabels };

// A sponsor's paired group can also be withheld. The label must never imply a group size.
const copy: Record<SupportedLocale, HomeLabels> = {
  en: {
    states: {
      partial: "Partial", estimated: "Estimate",
      stale: "Saved snapshot", empty: "No data",
      unavailable: "Unavailable", permission_limited: "Access restricted",
      not_configured: "Not read",
      small_group: "Withheld to protect learner privacy",
      protects_other_group: "Withheld so another group’s result cannot be inferred",
      below_source_threshold: "Not reported in this range",
    },
    labels: {
      chart: "Chart", table: "Table", tableOnly: "Table view only",
      date: "Date", value: "Value", total: "Total",
      category: "Category", empty: "No data for this period.",
      tone: {
        ok: "On track", warn: "Needs attention",
        danger: "Action required", neutral: "For information",
      },
      direction: {
        up_good: "Higher is better", down_good: "Lower is better",
        neutral: "Depends on context",
      },
    },
    change: {
      up: "Increase", down: "Decrease", flat: "No change",
      favorable: "Favorable", adverse: "Unfavorable", neutral: "Neutral",
      omitted: {
        no_historical_snapshot: "This value reflects a single point in time and has no history for comparison.",
        earlier_window_not_read: "The source did not return the earlier period for comparison.",
        missing_earlier_window: "No data was recorded for the earlier period.",
        partial_earlier_window: "The earlier period is incomplete.",
        definition_changed: "The definition of this measure changed between periods.",
        stale_current_value: "The current figure comes from a saved snapshot.",
        window_withheld: "One period is withheld to protect privacy.",
        countdown_metric: "Countdowns cannot be compared across periods.",
        source_unreadable: "The source could not be read.",
      },
    },
  },
  es: {
    states: {
      partial: "Parcial", estimated: "Estimación",
      stale: "Datos guardados", empty: "Sin datos",
      unavailable: "No disponible", permission_limited: "Acceso restringido",
      not_configured: "Sin consultar",
      small_group: "Se oculta para proteger la privacidad del alumnado",
      protects_other_group: "Se oculta para evitar que se deduzca el resultado de otro grupo",
      below_source_threshold: "No se informa en este intervalo",
    },
    labels: {
      chart: "Gráfico", table: "Tabla", tableOnly: "Solo vista de tabla",
      date: "Fecha", value: "Valor", total: "Total",
      category: "Categoría", empty: "No hay datos para este periodo.",
      tone: {
        ok: "En buen camino", warn: "Requiere atención",
        danger: "Se debe actuar", neutral: "Información",
      },
      direction: {
        up_good: "Cuanto más alto, mejor", down_good: "Cuanto más bajo, mejor",
        neutral: "Depende del contexto",
      },
    },
    change: {
      up: "Aumento", down: "Disminución", flat: "Sin cambios",
      favorable: "Favorable", adverse: "Desfavorable", neutral: "Neutral",
      omitted: {
        no_historical_snapshot: "El valor corresponde a un solo momento y no tiene un historial para comparar.",
        earlier_window_not_read: "La fuente no devolvió el periodo anterior para la comparación.",
        missing_earlier_window: "No se registraron datos en el periodo anterior.",
        partial_earlier_window: "El periodo anterior está incompleto.",
        definition_changed: "La definición del indicador cambió entre los dos periodos.",
        stale_current_value: "La cifra actual procede de una captura de datos guardada.",
        window_withheld: "Los datos de uno de los periodos se ocultan por privacidad.",
        countdown_metric: "Las cuentas regresivas no se comparan entre periodos.",
        source_unreadable: "No se pudo consultar la fuente.",
      },
    },
  },
  fr: {
    states: {
      partial: "Partiel", estimated: "Estimation",
      stale: "Données enregistrées", empty: "Aucune donnée",
      unavailable: "Indisponible", permission_limited: "Accès restreint",
      not_configured: "Données non consultées",
      small_group: "Donnée masquée pour protéger la vie privée des élèves",
      protects_other_group: "Donnée masquée pour éviter de déduire le résultat d’un autre groupe",
      below_source_threshold: "Aucun résultat publié dans cette plage",
    },
    labels: {
      chart: "Graphique", table: "Tableau", tableOnly: "Tableau uniquement",
      date: "Date", value: "Valeur", total: "Total",
      category: "Catégorie", empty: "Aucune donnée pour cette période.",
      tone: {
        ok: "En bonne voie", warn: "À surveiller",
        danger: "Action requise", neutral: "Pour information",
      },
      direction: {
        up_good: "Une valeur élevée est préférable", down_good: "Une valeur basse est préférable",
        neutral: "Selon le contexte",
      },
    },
    change: {
      up: "Hausse", down: "Baisse", flat: "Aucun changement",
      favorable: "Favorable", adverse: "Défavorable", neutral: "Neutre",
      omitted: {
        no_historical_snapshot: "Cette valeur ponctuelle ne dispose d’aucun historique de comparaison.",
        earlier_window_not_read: "La source n’a pas fourni la période précédente pour la comparaison.",
        missing_earlier_window: "Aucune donnée n’a été enregistrée pour la période précédente.",
        partial_earlier_window: "La période précédente est incomplète.",
        definition_changed: "La définition de cet indicateur a changé entre les deux périodes.",
        stale_current_value: "La valeur actuelle provient d’un instantané enregistré.",
        window_withheld: "Les données d’une des périodes sont masquées par souci de confidentialité.",
        countdown_metric: "Les comptes à rebours ne se comparent pas d’une période à l’autre.",
        source_unreadable: "Impossible de consulter la source.",
      },
    },
  },
  de: {
    states: {
      partial: "Teilweise", estimated: "Schätzung",
      stale: "Gespeicherter Stand", empty: "Keine Daten",
      unavailable: "Nicht verfügbar", permission_limited: "Zugriff eingeschränkt",
      not_configured: "Nicht abgerufen",
      small_group: "Zum Schutz der Privatsphäre der Lernenden ausgeblendet",
      protects_other_group: "Ausgeblendet, damit sich das Ergebnis einer anderen Gruppe nicht ableiten lässt",
      below_source_threshold: "Für diesen Bereich wird kein Wert angegeben",
    },
    labels: {
      chart: "Diagramm", table: "Tabelle", tableOnly: "Nur Tabellenansicht",
      date: "Datum", value: "Wert", total: "Gesamt",
      category: "Kategorie", empty: "Keine Daten für diesen Zeitraum.",
      tone: {
        ok: "Im Plan", warn: "Aufmerksamkeit nötig",
        danger: "Handlungsbedarf", neutral: "Zur Information",
      },
      direction: {
        up_good: "Höher ist besser", down_good: "Niedriger ist besser",
        neutral: "Kontextabhängig",
      },
    },
    change: {
      up: "Anstieg", down: "Rückgang", flat: "Unverändert",
      favorable: "Günstig", adverse: "Ungünstig", neutral: "Neutral",
      omitted: {
        no_historical_snapshot: "Dieser Wert gilt für einen einzigen Zeitpunkt und hat keine Vergleichswerte.",
        earlier_window_not_read: "Die Quelle hat den vorherigen Zeitraum für den Vergleich nicht geliefert.",
        missing_earlier_window: "Für den vorherigen Zeitraum wurden keine Daten erfasst.",
        partial_earlier_window: "Der vorherige Zeitraum ist unvollständig.",
        definition_changed: "Die Definition der Kennzahl hat sich zwischen den Zeiträumen geändert.",
        stale_current_value: "Der aktuelle Wert stammt aus einem gespeicherten Datenstand.",
        window_withheld: "Die Daten eines Zeitraums sind aus Datenschutzgründen ausgeblendet.",
        countdown_metric: "Verbleibende Zeiten lassen sich nicht über Zeiträume hinweg vergleichen.",
        source_unreadable: "Die Quelle konnte nicht gelesen werden.",
      },
    },
  },
  pt: {
    states: {
      partial: "Parcial", estimated: "Estimativa",
      stale: "Dados salvos", empty: "Sem dados",
      unavailable: "Indisponível", permission_limited: "Acesso restrito",
      not_configured: "Dados não consultados",
      small_group: "Valor oculto para proteger a privacidade dos estudantes",
      protects_other_group: "Valor oculto para impedir que se deduza o resultado de outro grupo",
      below_source_threshold: "Sem resultado divulgado nesta faixa",
    },
    labels: {
      chart: "Gráfico", table: "Tabela", tableOnly: "Apenas tabela",
      date: "Data", value: "Valor", total: "Total",
      category: "Categoria", empty: "Não há dados para este período.",
      tone: {
        ok: "No caminho certo", warn: "Requer atenção",
        danger: "Ação necessária", neutral: "Para informação",
      },
      direction: {
        up_good: "Quanto maior, melhor", down_good: "Quanto menor, melhor",
        neutral: "Depende do contexto",
      },
    },
    change: {
      up: "Aumento", down: "Redução", flat: "Sem alteração",
      favorable: "Favorável", adverse: "Desfavorável", neutral: "Neutro",
      omitted: {
        no_historical_snapshot: "Este valor registra um único momento e não tem histórico para comparação.",
        earlier_window_not_read: "A fonte não retornou o período anterior para comparação.",
        missing_earlier_window: "Nenhum dado foi registrado no período anterior.",
        partial_earlier_window: "O período anterior está incompleto.",
        definition_changed: "A definição do indicador mudou entre os períodos.",
        stale_current_value: "O valor atual vem de um registro salvo anteriormente.",
        window_withheld: "Os dados de um dos períodos estão ocultos por privacidade.",
        countdown_metric: "Não se comparam contagens regressivas entre períodos.",
        source_unreadable: "Não foi possível consultar a fonte.",
      },
    },
  },
  zh: {
    states: {
      partial: "部分数据", estimated: "估算值",
      stale: "已保存的快照", empty: "暂无数据",
      unavailable: "暂不可用", permission_limited: "访问受限",
      not_configured: "未读取",
      small_group: "为保护学生隐私，已隐藏此值",
      protects_other_group: "为防止推算其他群组的结果，已隐藏此值",
      below_source_threshold: "此范围内不公布结果",
    },
    labels: {
      chart: "图表", table: "表格", tableOnly: "仅提供表格视图",
      date: "日期", value: "数值", total: "合计",
      category: "类别", empty: "此期间暂无数据。",
      tone: {
        ok: "进展正常", warn: "需要关注",
        danger: "需要采取行动", neutral: "仅供参考",
      },
      direction: {
        up_good: "越高越好", down_good: "越低越好",
        neutral: "视具体情况而定",
      },
    },
    change: {
      up: "上升", down: "下降", flat: "无变化",
      favorable: "有利", adverse: "不利", neutral: "中性",
      omitted: {
        no_historical_snapshot: "此数值仅反映某一时点，没有可供比较的历史记录。",
        earlier_window_not_read: "数据源未返回上一期间的数据，因此无法比较。",
        missing_earlier_window: "上一期间没有记录任何数据。",
        partial_earlier_window: "上一期间的数据不完整。",
        definition_changed: "两个期间的指标定义发生了变化。",
        stale_current_value: "当前数值来自已保存的快照。",
        window_withheld: "为保护隐私，已隐藏其中一个期间的数据。",
        countdown_metric: "倒计时不适合跨期比较。",
        source_unreadable: "无法读取数据源。",
      },
    },
  },
  ja: {
    states: {
      partial: "一部のデータ", estimated: "推定値",
      stale: "保存済みの記録", empty: "データなし",
      unavailable: "利用不可", permission_limited: "アクセス制限あり",
      not_configured: "未取得",
      small_group: "学習者のプライバシーを守るため非表示",
      protects_other_group: "別のグループの結果を推測できないように非表示",
      below_source_threshold: "この範囲では結果は非公表",
    },
    labels: {
      chart: "グラフ", table: "表", tableOnly: "表のみ表示",
      date: "日付", value: "値", total: "合計",
      category: "分類", empty: "この期間のデータはありません。",
      tone: {
        ok: "順調", warn: "要確認",
        danger: "要対応", neutral: "参考情報",
      },
      direction: {
        up_good: "高いほど良い", down_good: "低いほど良い",
        neutral: "状況による",
      },
    },
    change: {
      up: "増加", down: "減少", flat: "変化なし",
      favorable: "好ましい変化", adverse: "好ましくない変化", neutral: "中立",
      omitted: {
        no_historical_snapshot: "この値は一時点のもので、比較できる履歴がありません。",
        earlier_window_not_read: "データ提供元から比較対象の前の期間のデータが返されませんでした。",
        missing_earlier_window: "前の期間にはデータが記録されていません。",
        partial_earlier_window: "前の期間のデータがそろっていません。",
        definition_changed: "期間の途中で指標の定義が変更されました。",
        stale_current_value: "現在の値は保存済みのスナップショットに基づいています。",
        window_withheld: "プライバシー保護のため、一方の期間のデータは非表示です。",
        countdown_metric: "カウントダウンは期間をまたいで比較できません。",
        source_unreadable: "データ提供元から読み込めませんでした。",
      },
    },
  },
  ko: {
    states: {
      partial: "일부 데이터", estimated: "추정치",
      stale: "저장된 시점의 값", empty: "데이터 없음",
      unavailable: "사용 불가", permission_limited: "접근 제한",
      not_configured: "조회하지 않음",
      small_group: "학습자 개인정보 보호를 위해 숨김",
      protects_other_group: "다른 그룹의 결과를 추론할 수 없도록 숨김",
      below_source_threshold: "이 범위에서는 결과를 공개하지 않음",
    },
    labels: {
      chart: "차트", table: "표", tableOnly: "표로만 보기",
      date: "날짜", value: "값", total: "합계",
      category: "범주", empty: "이 기간에 데이터가 없습니다.",
      tone: {
        ok: "순조로움", warn: "주의 필요",
        danger: "조치 필요", neutral: "참고 정보",
      },
      direction: {
        up_good: "높을수록 좋음", down_good: "낮을수록 좋음",
        neutral: "상황에 따라 다름",
      },
    },
    change: {
      up: "증가", down: "감소", flat: "변동 없음",
      favorable: "긍정적", adverse: "부정적", neutral: "중립",
      omitted: {
        no_historical_snapshot: "특정 시점의 값으로 비교할 과거 기록이 없습니다.",
        earlier_window_not_read: "데이터 출처에서 비교할 이전 기간의 데이터를 반환하지 않았습니다.",
        missing_earlier_window: "이전 기간에 기록된 데이터가 없습니다.",
        partial_earlier_window: "이전 기간의 데이터가 불완전합니다.",
        definition_changed: "두 기간 사이에 지표의 정의가 변경되었습니다.",
        stale_current_value: "현재 수치는 저장된 스냅샷에서 가져왔습니다.",
        window_withheld: "개인정보 보호를 위해 한 기간의 데이터를 숨겼습니다.",
        countdown_metric: "남은 시간은 기간별로 비교할 수 없습니다.",
        source_unreadable: "출처에서 데이터를 읽을 수 없습니다.",
      },
    },
  },
  ar: {
    states: {
      partial: "بيانات جزئية", estimated: "تقدير",
      stale: "لقطة محفوظة", empty: "لا توجد بيانات",
      unavailable: "غير متاح", permission_limited: "الوصول مقيّد",
      not_configured: "لم تُقرأ البيانات",
      small_group: "حُجبت القيمة لحماية خصوصية المتعلمين",
      protects_other_group: "حُجبت القيمة لمنع استنتاج نتيجة مجموعة أخرى",
      below_source_threshold: "لا تُنشر نتائج ضمن هذا النطاق",
    },
    labels: {
      chart: "رسم بياني", table: "جدول", tableOnly: "العرض في جدول فقط",
      date: "التاريخ", value: "القيمة", total: "المجموع",
      category: "الفئة", empty: "لا توجد بيانات لهذه الفترة.",
      tone: {
        ok: "على المسار الصحيح", warn: "يحتاج إلى انتباه",
        danger: "يلزم اتخاذ إجراء", neutral: "للعلم",
      },
      direction: {
        up_good: "القيمة الأعلى أفضل", down_good: "القيمة الأقل أفضل",
        neutral: "يعتمد على السياق",
      },
    },
    change: {
      up: "ارتفاع", down: "انخفاض", flat: "لا تغيير",
      favorable: "إيجابي", adverse: "سلبي", neutral: "محايد",
      omitted: {
        no_historical_snapshot: "تمثّل هذه القيمة لحظة واحدة ولا يتوفر سجل سابق للمقارنة.",
        earlier_window_not_read: "لم يُرجع المصدر بيانات الفترة السابقة للمقارنة.",
        missing_earlier_window: "لم تُسجّل بيانات في الفترة السابقة.",
        partial_earlier_window: "بيانات الفترة السابقة غير مكتملة.",
        definition_changed: "تغيّر تعريف المؤشر بين الفترتين.",
        stale_current_value: "تأتي القيمة الحالية من لقطة محفوظة.",
        window_withheld: "حُجبت بيانات إحدى الفترتين لحماية الخصوصية.",
        countdown_metric: "لا تُقارن قيم العد التنازلي بين الفترات.",
        source_unreadable: "تعذّرت قراءة المصدر.",
      },
    },
  },
  hi: {
    states: {
      partial: "आंशिक डेटा", estimated: "अनुमान",
      stale: "सहेजा गया स्नैपशॉट", empty: "कोई डेटा नहीं",
      unavailable: "उपलब्ध नहीं", permission_limited: "सीमित पहुँच",
      not_configured: "डेटा नहीं पढ़ा गया",
      small_group: "विद्यार्थियों की गोपनीयता के लिए मान छिपाया गया है",
      protects_other_group: "मान छिपाया गया है ताकि दूसरे समूह के परिणाम का अनुमान न लगाया जा सके",
      below_source_threshold: "इस सीमा में परिणाम जारी नहीं किया जाता",
    },
    labels: {
      chart: "चार्ट", table: "तालिका", tableOnly: "केवल तालिका में देखें",
      date: "तारीख", value: "मान", total: "कुल",
      category: "श्रेणी", empty: "इस अवधि का कोई डेटा नहीं है।",
      tone: {
        ok: "सही दिशा में", warn: "ध्यान देना ज़रूरी है",
        danger: "कार्रवाई ज़रूरी है", neutral: "जानकारी के लिए",
      },
      direction: {
        up_good: "अधिक मान बेहतर है", down_good: "कम मान बेहतर है",
        neutral: "संदर्भ पर निर्भर",
      },
    },
    change: {
      up: "बढ़ोतरी", down: "गिरावट", flat: "कोई बदलाव नहीं",
      favorable: "अनुकूल", adverse: "प्रतिकूल", neutral: "तटस्थ",
      omitted: {
        no_historical_snapshot: "यह मान एक समय का है और तुलना के लिए कोई पुराना रिकॉर्ड नहीं है।",
        earlier_window_not_read: "स्रोत ने तुलना के लिए पिछली अवधि का डेटा नहीं भेजा।",
        missing_earlier_window: "पिछली अवधि में कोई डेटा दर्ज नहीं हुआ।",
        partial_earlier_window: "पिछली अवधि का डेटा अधूरा है।",
        definition_changed: "दोनों अवधियों के बीच इस माप की परिभाषा बदल गई।",
        stale_current_value: "मौजूदा मान सहेजे गए स्नैपशॉट से लिया गया है।",
        window_withheld: "गोपनीयता के लिए एक अवधि का डेटा छिपाया गया है।",
        countdown_metric: "अलग-अलग अवधियों की उलटी गिनती की तुलना नहीं की जाती।",
        source_unreadable: "स्रोत से डेटा नहीं पढ़ा जा सका।",
      },
    },
  },
};

export function homeLabels(locale: string): HomeLabels {
  return copy[coerceToSupported(locale)];
}
