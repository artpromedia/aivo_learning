import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { canonicalizeDistrictIdSync } from "./district-id-aliases.js";

const US_STATE_FRAMEWORKS: Record<string, { framework: string; standards: string }> = {
  AL: { framework: "Alabama Course of Study", standards: "ACOS" },
  AK: { framework: "Alaska Content Standards", standards: "AK" },
  AZ: { framework: "Arizona Academic Standards", standards: "AAS" },
  AR: { framework: "Arkansas Academic Standards", standards: "ARAS" },
  CA: { framework: "California Common Core + NGSS", standards: "CA-CCSS" },
  CO: { framework: "Colorado Academic Standards", standards: "CAS" },
  CT: { framework: "Connecticut Core Standards", standards: "CT-CCS" },
  DE: { framework: "Delaware Content Standards", standards: "DE" },
  FL: { framework: "Florida B.E.S.T. Standards", standards: "FL-BEST" },
  GA: { framework: "Georgia Standards of Excellence", standards: "GSE" },
  HI: { framework: "Hawaii Common Core", standards: "HI-CC" },
  ID: { framework: "Idaho Content Standards", standards: "ICS" },
  IL: { framework: "Illinois Learning Standards", standards: "ILS" },
  IN: { framework: "Indiana Academic Standards", standards: "IAS" },
  IA: { framework: "Iowa Core", standards: "IA-CORE" },
  KS: { framework: "Kansas Curricular Standards", standards: "KCS" },
  KY: { framework: "Kentucky Academic Standards", standards: "KAS" },
  LA: { framework: "Louisiana Student Standards", standards: "LASS" },
  ME: { framework: "Maine Learning Results", standards: "MLR" },
  MD: { framework: "Maryland College and Career Ready", standards: "MD-CCR" },
  MA: { framework: "Massachusetts Curriculum Frameworks", standards: "MA-CF" },
  MI: { framework: "Michigan Merit Curriculum", standards: "MMC" },
  MN: { framework: "Minnesota Academic Standards", standards: "MAS" },
  MS: { framework: "Mississippi College and Career Ready", standards: "MS-CCR" },
  MO: { framework: "Missouri Learning Standards", standards: "MLS" },
  MT: { framework: "Montana Content Standards", standards: "MCS" },
  NE: { framework: "Nebraska College and Career Ready", standards: "NE-CCR" },
  NV: { framework: "Nevada Academic Content Standards", standards: "NACS" },
  NH: { framework: "New Hampshire College and Career Ready", standards: "NH-CCR" },
  NJ: { framework: "New Jersey Student Learning Standards", standards: "NJSLS" },
  NM: { framework: "New Mexico Content Standards", standards: "NMCS" },
  NY: { framework: "New York State Learning Standards", standards: "NYSLS" },
  NC: { framework: "North Carolina Standard Course of Study", standards: "NCSCOS" },
  ND: { framework: "North Dakota Content Standards", standards: "NDCS" },
  OH: { framework: "Ohio Learning Standards", standards: "OLS" },
  OK: { framework: "Oklahoma Academic Standards", standards: "OAS" },
  OR: { framework: "Oregon Content Standards", standards: "OCS" },
  PA: { framework: "Pennsylvania Core Standards", standards: "PA-CORE" },
  RI: { framework: "Rhode Island Core Standards", standards: "RI-CS" },
  SC: { framework: "South Carolina College and Career Ready", standards: "SC-CCR" },
  SD: { framework: "South Dakota Content Standards", standards: "SDCS" },
  TN: { framework: "Tennessee Academic Standards", standards: "TAS" },
  TX: { framework: "Texas Essential Knowledge and Skills", standards: "TEKS" },
  UT: { framework: "Utah Core Standards", standards: "UCS" },
  VT: { framework: "Vermont Framework of Standards", standards: "VFS" },
  VA: { framework: "Virginia Standards of Learning", standards: "VA-SOL" },
  WA: { framework: "Washington State Learning Standards", standards: "WSLS" },
  WV: { framework: "West Virginia College and Career Readiness", standards: "WV-CCR" },
  WI: { framework: "Wisconsin Academic Standards", standards: "WAS" },
  WY: { framework: "Wyoming Content and Performance Standards", standards: "WCPS" },
  DC: { framework: "DC Common Core State Standards", standards: "DC-CCSS" },
};

// Warm-start cache only. curriculum-svc (ADR 0040) is the authoritative
// registry — see `resolveJurisdictionViaCurriculumSvc`. This map is the
// fallback used when the service is unavailable (dev/CI/cold start) and is
// kept in sync with curriculum-svc's `frameworks.py`.
const INTERNATIONAL_FRAMEWORKS: Record<string, { framework: string; standards: string }> = {
  GB: { framework: "UK National Curriculum", standards: "UK-NC" },
  CA_INT: { framework: "Canadian Provincial Curricula", standards: "CAN" },
  AU: { framework: "Australian Curriculum (ACARA)", standards: "ACARA" },
  NZ: { framework: "New Zealand Curriculum (NZC)", standards: "NZC" },
  IE: { framework: "Irish Primary/Junior Cycle Curriculum", standards: "IE-NC" },
  SG: { framework: "Singapore MOE Syllabus", standards: "SG-MOE" },
  IN: { framework: "Indian CBSE/ICSE Curriculum", standards: "CBSE" },
  AE: { framework: "UAE MOE Curriculum", standards: "UAE-MOE" },
  ZA: { framework: "South African CAPS Curriculum", standards: "ZA-CAPS" },
  PH: { framework: "Philippines K-12 Curriculum", standards: "PH-K12" },
  KE: { framework: "Kenya CBC Curriculum", standards: "KE-CBC" },
  NG: { framework: "Nigeria NERDC Curriculum", standards: "NG-NERDC" },
  JP: { framework: "Japan MEXT Course of Study", standards: "JP-MEXT" },
  KR: { framework: "South Korea National Curriculum", standards: "KR-NC" },
  DE: { framework: "German Bildungsstandards", standards: "DE-KMK" },
  FR: { framework: "French Programme Scolaire", standards: "FR-EN" },
  BR: { framework: "Brazil BNCC (Base Nacional Comum Curricular)", standards: "BR-BNCC" },
  MX: { framework: "Mexico SEP Curriculum", standards: "MX-SEP" },
};

const ZIP_PREFIX_TO_STATE: Record<string, string> = {
  "006": "PR",
  "007": "PR",
  "008": "PR",
  "009": "PR",
  "010": "MA",
  "011": "MA",
  "012": "MA",
  "013": "MA",
  "014": "MA",
  "015": "MA",
  "016": "MA",
  "017": "MA",
  "018": "MA",
  "019": "MA",
  "020": "MA",
  "021": "MA",
  "022": "MA",
  "023": "MA",
  "024": "MA",
  "025": "MA",
  "026": "MA",
  "027": "MA",
  "028": "RI",
  "029": "RI",
  "030": "NH",
  "031": "NH",
  "032": "NH",
  "033": "NH",
  "034": "NH",
  "035": "NH",
  "036": "NH",
  "037": "NH",
  "038": "NH",
  "039": "ME",
  "040": "ME",
  "041": "ME",
  "042": "ME",
  "043": "ME",
  "044": "ME",
  "045": "ME",
  "046": "ME",
  "047": "ME",
  "048": "ME",
  "049": "ME",
  "050": "VT",
  "051": "VT",
  "052": "VT",
  "053": "VT",
  "054": "VT",
  "055": "VT",
  "056": "VT",
  "057": "VT",
  "058": "VT",
  "059": "VT",
  "060": "CT",
  "061": "CT",
  "062": "CT",
  "063": "CT",
  "064": "CT",
  "065": "CT",
  "066": "CT",
  "067": "CT",
  "068": "CT",
  "069": "CT",
  "070": "NJ",
  "071": "NJ",
  "072": "NJ",
  "073": "NJ",
  "074": "NJ",
  "075": "NJ",
  "076": "NJ",
  "077": "NJ",
  "078": "NJ",
  "079": "NJ",
  "080": "NJ",
  "081": "NJ",
  "082": "NJ",
  "083": "NJ",
  "084": "NJ",
  "085": "NJ",
  "086": "NJ",
  "087": "NJ",
  "088": "NJ",
  "089": "NJ",
  "100": "NY",
  "101": "NY",
  "102": "NY",
  "103": "NY",
  "104": "NY",
  "105": "NY",
  "106": "NY",
  "107": "NY",
  "108": "NY",
  "109": "NY",
  "110": "NY",
  "111": "NY",
  "112": "NY",
  "113": "NY",
  "114": "NY",
  "115": "NY",
  "116": "NY",
  "117": "NY",
  "118": "NY",
  "119": "NY",
  "120": "NY",
  "121": "NY",
  "122": "NY",
  "123": "NY",
  "124": "NY",
  "125": "NY",
  "126": "NY",
  "127": "NY",
  "128": "NY",
  "129": "NY",
  "130": "NY",
  "131": "NY",
  "132": "NY",
  "133": "NY",
  "134": "NY",
  "135": "NY",
  "136": "NY",
  "137": "NY",
  "138": "NY",
  "139": "NY",
  "140": "NY",
  "141": "NY",
  "142": "NY",
  "143": "NY",
  "144": "NY",
  "145": "NY",
  "146": "NY",
  "147": "NY",
  "148": "NY",
  "149": "NY",
  "150": "PA",
  "151": "PA",
  "152": "PA",
  "153": "PA",
  "154": "PA",
  "155": "PA",
  "156": "PA",
  "157": "PA",
  "158": "PA",
  "159": "PA",
  "160": "PA",
  "161": "PA",
  "162": "PA",
  "163": "PA",
  "164": "PA",
  "165": "PA",
  "166": "PA",
  "167": "PA",
  "168": "PA",
  "169": "PA",
  "170": "PA",
  "171": "PA",
  "172": "PA",
  "173": "PA",
  "174": "PA",
  "175": "PA",
  "176": "PA",
  "177": "PA",
  "178": "PA",
  "179": "PA",
  "180": "PA",
  "181": "PA",
  "182": "PA",
  "183": "PA",
  "184": "PA",
  "185": "PA",
  "186": "PA",
  "187": "PA",
  "188": "PA",
  "189": "PA",
  "190": "PA",
  "191": "PA",
  "192": "PA",
  "193": "PA",
  "194": "PA",
  "195": "PA",
  "196": "PA",
  "197": "DE",
  "198": "DE",
  "199": "DE",
  "200": "DC",
  "201": "VA",
  "202": "DC",
  "203": "DC",
  "204": "DC",
  "205": "DC",
  "206": "MD",
  "207": "MD",
  "208": "MD",
  "209": "MD",
  "210": "MD",
  "211": "MD",
  "212": "MD",
  "214": "MD",
  "215": "MD",
  "216": "MD",
  "217": "MD",
  "218": "MD",
  "219": "MD",
  "220": "VA",
  "221": "VA",
  "222": "VA",
  "223": "VA",
  "224": "VA",
  "225": "VA",
  "226": "VA",
  "227": "VA",
  "228": "VA",
  "229": "VA",
  "230": "VA",
  "231": "VA",
  "232": "VA",
  "233": "VA",
  "234": "VA",
  "235": "VA",
  "236": "VA",
  "237": "VA",
  "238": "VA",
  "239": "VA",
  "240": "VA",
  "241": "VA",
  "242": "VA",
  "243": "VA",
  "244": "VA",
  "245": "WV",
  "246": "WV",
  "247": "WV",
  "248": "WV",
  "249": "WV",
  "250": "WV",
  "251": "WV",
  "252": "WV",
  "253": "WV",
  "254": "WV",
  "255": "WV",
  "256": "WV",
  "257": "WV",
  "258": "WV",
  "259": "WV",
  "260": "WV",
  "261": "WV",
  "262": "WV",
  "263": "WV",
  "264": "WV",
  "265": "WV",
  "266": "WV",
  "267": "WV",
  "268": "WV",
  "270": "NC",
  "271": "NC",
  "272": "NC",
  "273": "NC",
  "274": "NC",
  "275": "NC",
  "276": "NC",
  "277": "NC",
  "278": "NC",
  "279": "NC",
  "280": "NC",
  "281": "NC",
  "282": "NC",
  "283": "NC",
  "284": "NC",
  "285": "NC",
  "286": "NC",
  "287": "NC",
  "288": "NC",
  "289": "NC",
  "290": "SC",
  "291": "SC",
  "292": "SC",
  "293": "SC",
  "294": "SC",
  "295": "SC",
  "296": "SC",
  "297": "SC",
  "298": "SC",
  "299": "SC",
  "300": "GA",
  "301": "GA",
  "302": "GA",
  "303": "GA",
  "304": "GA",
  "305": "GA",
  "306": "GA",
  "307": "GA",
  "308": "GA",
  "309": "GA",
  "310": "GA",
  "311": "GA",
  "312": "GA",
  "313": "GA",
  "314": "GA",
  "315": "GA",
  "316": "GA",
  "317": "GA",
  "318": "GA",
  "319": "GA",
  "320": "FL",
  "321": "FL",
  "322": "FL",
  "323": "FL",
  "324": "FL",
  "325": "FL",
  "326": "FL",
  "327": "FL",
  "328": "FL",
  "329": "FL",
  "330": "FL",
  "331": "FL",
  "332": "FL",
  "333": "FL",
  "334": "FL",
  "335": "FL",
  "336": "FL",
  "337": "FL",
  "338": "FL",
  "339": "FL",
  "340": "FL",
  "350": "AL",
  "351": "AL",
  "352": "AL",
  "354": "AL",
  "355": "AL",
  "356": "AL",
  "357": "AL",
  "358": "AL",
  "359": "AL",
  "360": "AL",
  "361": "AL",
  "362": "AL",
  "363": "AL",
  "364": "AL",
  "365": "AL",
  "366": "AL",
  "367": "AL",
  "368": "AL",
  "369": "AL",
  "370": "TN",
  "371": "TN",
  "372": "TN",
  "373": "TN",
  "374": "TN",
  "375": "TN",
  "376": "TN",
  "377": "TN",
  "378": "TN",
  "379": "TN",
  "380": "TN",
  "381": "TN",
  "382": "TN",
  "383": "TN",
  "384": "TN",
  "385": "TN",
  "386": "MS",
  "387": "MS",
  "388": "MS",
  "389": "MS",
  "390": "MS",
  "391": "MS",
  "392": "MS",
  "393": "MS",
  "394": "MS",
  "395": "MS",
  "396": "MS",
  "397": "MS",
  "400": "KY",
  "401": "KY",
  "402": "KY",
  "403": "KY",
  "404": "KY",
  "405": "KY",
  "406": "KY",
  "407": "KY",
  "408": "KY",
  "409": "KY",
  "410": "KY",
  "411": "KY",
  "412": "KY",
  "413": "KY",
  "414": "KY",
  "415": "KY",
  "416": "KY",
  "417": "KY",
  "418": "KY",
  "420": "KY",
  "421": "KY",
  "422": "KY",
  "423": "KY",
  "424": "KY",
  "425": "KY",
  "426": "KY",
  "427": "KY",
  "430": "OH",
  "431": "OH",
  "432": "OH",
  "433": "OH",
  "434": "OH",
  "435": "OH",
  "436": "OH",
  "437": "OH",
  "438": "OH",
  "439": "OH",
  "440": "OH",
  "441": "OH",
  "442": "OH",
  "443": "OH",
  "444": "OH",
  "445": "OH",
  "446": "OH",
  "447": "OH",
  "448": "OH",
  "449": "OH",
  "450": "OH",
  "451": "OH",
  "452": "OH",
  "453": "OH",
  "454": "OH",
  "455": "OH",
  "456": "OH",
  "457": "OH",
  "458": "OH",
  "459": "OH",
  "460": "IN",
  "461": "IN",
  "462": "IN",
  "463": "IN",
  "464": "IN",
  "465": "IN",
  "466": "IN",
  "467": "IN",
  "468": "IN",
  "469": "IN",
  "470": "IN",
  "471": "IN",
  "472": "IN",
  "473": "IN",
  "474": "IN",
  "475": "IN",
  "476": "IN",
  "477": "IN",
  "478": "IN",
  "479": "IN",
  "480": "MI",
  "481": "MI",
  "482": "MI",
  "483": "MI",
  "484": "MI",
  "485": "MI",
  "486": "MI",
  "487": "MI",
  "488": "MI",
  "489": "MI",
  "490": "MI",
  "491": "MI",
  "492": "MI",
  "493": "MI",
  "494": "MI",
  "495": "MI",
  "496": "MI",
  "497": "MI",
  "498": "MI",
  "499": "MI",
  "500": "IA",
  "501": "IA",
  "502": "IA",
  "503": "IA",
  "504": "IA",
  "505": "IA",
  "506": "IA",
  "507": "IA",
  "508": "IA",
  "509": "IA",
  "510": "IA",
  "511": "IA",
  "512": "IA",
  "513": "IA",
  "514": "IA",
  "515": "IA",
  "516": "IA",
  "520": "IA",
  "521": "IA",
  "522": "IA",
  "523": "IA",
  "524": "IA",
  "525": "IA",
  "526": "IA",
  "527": "IA",
  "528": "IA",
  "530": "WI",
  "531": "WI",
  "532": "WI",
  "534": "WI",
  "535": "WI",
  "537": "WI",
  "538": "WI",
  "539": "WI",
  "540": "MN",
  "541": "MN",
  "543": "WI",
  "544": "WI",
  "545": "WI",
  "546": "WI",
  "547": "WI",
  "548": "WI",
  "549": "WI",
  "550": "MN",
  "551": "MN",
  "553": "MN",
  "554": "MN",
  "555": "MN",
  "556": "MN",
  "557": "MN",
  "558": "MN",
  "559": "MN",
  "560": "MN",
  "561": "MN",
  "562": "MN",
  "563": "MN",
  "564": "MN",
  "565": "MN",
  "566": "MN",
  "567": "MN",
  "570": "SD",
  "571": "SD",
  "572": "SD",
  "573": "SD",
  "574": "SD",
  "575": "SD",
  "576": "SD",
  "577": "SD",
  "580": "ND",
  "581": "ND",
  "582": "ND",
  "583": "ND",
  "584": "ND",
  "585": "ND",
  "586": "ND",
  "587": "ND",
  "588": "ND",
  "590": "MT",
  "591": "MT",
  "592": "MT",
  "593": "MT",
  "594": "MT",
  "595": "MT",
  "596": "MT",
  "597": "MT",
  "598": "MT",
  "599": "MT",
  "600": "IL",
  "601": "IL",
  "602": "IL",
  "603": "IL",
  "604": "IL",
  "605": "IL",
  "606": "IL",
  "607": "IL",
  "608": "IL",
  "609": "IL",
  "610": "IL",
  "611": "IL",
  "612": "IL",
  "613": "IL",
  "614": "IL",
  "615": "IL",
  "616": "IL",
  "617": "IL",
  "618": "IL",
  "619": "IL",
  "620": "IL",
  "621": "IL",
  "622": "IL",
  "623": "IL",
  "624": "IL",
  "625": "IL",
  "626": "IL",
  "627": "IL",
  "628": "IL",
  "629": "IL",
  "630": "MO",
  "631": "MO",
  "633": "MO",
  "634": "MO",
  "635": "MO",
  "636": "MO",
  "637": "MO",
  "638": "MO",
  "639": "MO",
  "640": "KS",
  "641": "KS",
  "644": "MO",
  "645": "MO",
  "646": "MO",
  "647": "MO",
  "648": "MO",
  "649": "MO",
  "650": "MO",
  "651": "MO",
  "652": "MO",
  "653": "MO",
  "654": "MO",
  "655": "MO",
  "656": "MO",
  "657": "MO",
  "658": "MO",
  "660": "KS",
  "661": "KS",
  "662": "KS",
  "664": "KS",
  "665": "KS",
  "666": "KS",
  "667": "KS",
  "668": "KS",
  "669": "KS",
  "670": "KS",
  "671": "KS",
  "672": "KS",
  "673": "KS",
  "674": "KS",
  "675": "KS",
  "676": "KS",
  "677": "KS",
  "678": "KS",
  "679": "KS",
  "680": "NE",
  "681": "NE",
  "683": "NE",
  "684": "NE",
  "685": "NE",
  "686": "NE",
  "687": "NE",
  "688": "NE",
  "689": "NE",
  "690": "NE",
  "691": "NE",
  "692": "NE",
  "693": "NE",
  "700": "LA",
  "701": "LA",
  "703": "LA",
  "704": "LA",
  "705": "LA",
  "706": "LA",
  "707": "LA",
  "708": "LA",
  "710": "LA",
  "711": "LA",
  "712": "LA",
  "713": "LA",
  "714": "LA",
  "716": "AR",
  "717": "AR",
  "718": "AR",
  "719": "AR",
  "720": "AR",
  "721": "AR",
  "722": "AR",
  "723": "AR",
  "724": "AR",
  "725": "AR",
  "726": "AR",
  "727": "AR",
  "728": "AR",
  "729": "AR",
  "730": "OK",
  "731": "OK",
  "733": "TX",
  "734": "OK",
  "735": "OK",
  "736": "OK",
  "737": "OK",
  "738": "OK",
  "739": "OK",
  "740": "OK",
  "741": "OK",
  "743": "OK",
  "744": "OK",
  "745": "OK",
  "746": "OK",
  "747": "OK",
  "748": "OK",
  "749": "OK",
  "750": "TX",
  "751": "TX",
  "752": "TX",
  "753": "TX",
  "754": "TX",
  "755": "TX",
  "756": "TX",
  "757": "TX",
  "758": "TX",
  "759": "TX",
  "760": "TX",
  "761": "TX",
  "762": "TX",
  "763": "TX",
  "764": "TX",
  "765": "TX",
  "766": "TX",
  "767": "TX",
  "768": "TX",
  "769": "TX",
  "770": "TX",
  "771": "TX",
  "772": "TX",
  "773": "TX",
  "774": "TX",
  "775": "TX",
  "776": "TX",
  "777": "TX",
  "778": "TX",
  "779": "TX",
  "780": "TX",
  "781": "TX",
  "782": "TX",
  "783": "TX",
  "784": "TX",
  "785": "TX",
  "786": "TX",
  "787": "TX",
  "788": "TX",
  "789": "TX",
  "790": "TX",
  "791": "TX",
  "792": "TX",
  "793": "TX",
  "794": "TX",
  "795": "TX",
  "796": "TX",
  "797": "TX",
  "798": "TX",
  "799": "TX",
  "800": "CO",
  "801": "CO",
  "802": "CO",
  "803": "CO",
  "804": "CO",
  "805": "CO",
  "806": "CO",
  "807": "CO",
  "808": "CO",
  "809": "CO",
  "810": "CO",
  "811": "CO",
  "812": "CO",
  "813": "CO",
  "814": "CO",
  "815": "CO",
  "816": "CO",
  "820": "WY",
  "821": "WY",
  "822": "WY",
  "823": "WY",
  "824": "WY",
  "825": "WY",
  "826": "WY",
  "827": "WY",
  "828": "WY",
  "829": "WY",
  "830": "WY",
  "831": "WY",
  "832": "ID",
  "833": "ID",
  "834": "ID",
  "835": "ID",
  "836": "ID",
  "837": "ID",
  "838": "ID",
  "840": "UT",
  "841": "UT",
  "842": "UT",
  "843": "UT",
  "844": "UT",
  "845": "UT",
  "846": "UT",
  "847": "UT",
  "850": "AZ",
  "851": "AZ",
  "852": "AZ",
  "853": "AZ",
  "855": "AZ",
  "856": "AZ",
  "857": "AZ",
  "859": "AZ",
  "860": "AZ",
  "863": "AZ",
  "864": "AZ",
  "865": "AZ",
  "870": "NM",
  "871": "NM",
  "872": "NM",
  "873": "NM",
  "874": "NM",
  "875": "NM",
  "877": "NM",
  "878": "NM",
  "879": "NM",
  "880": "NM",
  "881": "NM",
  "882": "NM",
  "883": "NM",
  "884": "NM",
  "885": "TX",
  "889": "NV",
  "890": "NV",
  "891": "NV",
  "893": "NV",
  "894": "NV",
  "895": "NV",
  "896": "NV",
  "897": "NV",
  "898": "NV",
  "900": "CA",
  "901": "CA",
  "902": "CA",
  "903": "CA",
  "904": "CA",
  "905": "CA",
  "906": "CA",
  "907": "CA",
  "908": "CA",
  "910": "CA",
  "911": "CA",
  "912": "CA",
  "913": "CA",
  "914": "CA",
  "915": "CA",
  "916": "CA",
  "917": "CA",
  "918": "CA",
  "919": "CA",
  "920": "CA",
  "921": "CA",
  "922": "CA",
  "923": "CA",
  "924": "CA",
  "925": "CA",
  "926": "CA",
  "927": "CA",
  "928": "CA",
  "930": "CA",
  "931": "CA",
  "932": "CA",
  "933": "CA",
  "934": "CA",
  "935": "CA",
  "936": "CA",
  "937": "CA",
  "938": "CA",
  "939": "CA",
  "940": "CA",
  "941": "CA",
  "942": "CA",
  "943": "CA",
  "944": "CA",
  "945": "CA",
  "946": "CA",
  "947": "CA",
  "948": "CA",
  "949": "CA",
  "950": "CA",
  "951": "CA",
  "952": "CA",
  "953": "CA",
  "954": "CA",
  "955": "CA",
  "956": "CA",
  "957": "CA",
  "958": "CA",
  "959": "CA",
  "960": "CA",
  "961": "CA",
  "967": "HI",
  "968": "HI",
  "970": "OR",
  "971": "OR",
  "972": "OR",
  "973": "OR",
  "974": "OR",
  "975": "OR",
  "976": "OR",
  "977": "OR",
  "978": "OR",
  "979": "OR",
  "980": "WA",
  "981": "WA",
  "982": "WA",
  "983": "WA",
  "984": "WA",
  "985": "WA",
  "986": "WA",
  "988": "WA",
  "989": "WA",
  "990": "WA",
  "991": "WA",
  "992": "WA",
  "993": "WA",
  "994": "WA",
  "995": "AK",
  "996": "AK",
  "997": "AK",
  "998": "AK",
  "999": "AK",
};

/**
 * HISTORICAL (BX10): identity-svc's old warm-start prefix map named 13 metro
 * districts by home-grown ids ("HISD", "NYC-DOE", …) and wrote them to
 * `learners.district_id` whenever a ZIP missed the NCES tables — a guess by
 * 3-digit ZIP prefix, in an id family no other service could resolve. The
 * guess is gone (a miss now resolves to the state only, and real ZIPs reach
 * NCES LEAIDs through the bundled directory + ZIP→ZCTA crosswalk). The ids
 * live on only as aliases: migration 0349 maps each to its NCES LEAID in
 * `district_id_aliases` and rewrites any persisted row. This list exists so
 * tests can prove every legacy id has an alias.
 */
export const LEGACY_STATIC_DISTRICT_IDS: readonly string[] = [
  "NYC-DOE",
  "LAUSD",
  "HISD",
  "CPS",
  "MDCPS",
  "DISD",
  "PUHSD",
  "SDP",
  "SAISD",
  "SDUSD",
  "FWISD",
  "MPS-MN",
  "SPPS-MN",
];

export interface CurriculumResult {
  country: string;
  state?: string;
  region?: string;
  districtId?: string;
  districtName?: string;
  curriculumFramework: string;
  standards: string;
  curriculumAlignment: {
    framework: string;
    standards: string;
    state?: string;
    districtId?: string;
    districtName?: string;
    /** BX10: the curriculum-svc catalogue slug a canonical LEAID came from. */
    catalogueDistrictId?: string;
    source: string;
  };
  /**
   * True when the jurisdiction could NOT be resolved to a real framework and
   * this result is a manual-review placeholder rather than an authoritative
   * mapping (F-43). Callers persisting a learner MUST NOT write
   * `curriculumFramework` from a pending result — they leave it NULL so the
   * learner surfaces in the district manual-review (unmapped) queue.
   */
  pending?: boolean;
  /**
   * Human-readable location label ("US / CA / 94016") set on a pending result
   * so the manual-review queue can show reviewers what to map. Persisted to the
   * learner's `jurisdiction` column.
   */
  jurisdiction?: string;
  /**
   * CC-12 authority pins from curriculum-svc's versioned authority graph
   * (`/jurisdictions/resolve`): the exact authority and edition that govern
   * this learner, and how far the served catalogue has proven its coverage.
   * `coverageState === "registered"` means the authority exists in the
   * registry and NOTHING more — never read it as seeded curriculum.
   */
  authorityId?: string;
  authorityVersionId?: string;
  coverageState?: string;
  /** Scope of the governing standards, independent of any catalogue content scope. */
  frameworkScope?: "country" | "region";
  /**
   * Set on a pending result when curriculum-svc answered with an explicit
   * unresolved body: the closed reason (`selection_required`,
   * `postal_code_not_mapped`, …) and the candidate authorities a reviewer
   * or parent must choose between. Nothing was inferred from the location.
   */
  unresolvedReason?: string;
  candidateAuthorityIds?: string[];
  /** BX10: the ZIP lookup's typed status when a ZIP was resolved. */
  zipResolutionStatus?: string;
  /**
   * BX10: set when the ZIP spans districts — every candidate ranked by EDGE
   * area weight. No `districtId` is set alongside it: nothing was picked.
   */
  districtCandidates?: Array<{ districtId: string; districtName: string; state: string; weight: number }>;
}

/** A school location lookup may supply standards without confirming a district. */
export function frameworkScopeOf(result: CurriculumResult): "country" | "region" | "unresolved" {
  if (result.pending || !result.curriculumFramework) return "unresolved";
  return result.frameworkScope ?? (result.state || result.region ? "region" : "country");
}

/** Residential ZIP evidence can select state standards while district affiliation awaits the parent. */
export function withoutDistrictAffiliation(result: CurriculumResult): CurriculumResult {
  const { districtId, districtName, curriculumAlignment, ...rest } = result;
  const { districtId: _id, districtName: _name, catalogueDistrictId, ...alignment } = curriculumAlignment;
  if (alignment.source === "nces_zip_district") alignment.source = "state_match";
  return { ...rest, curriculumAlignment: alignment };
}

/** State standards for an NCES candidate state. The lesson resolver handles governed content. */
export function curriculumForConfirmedUsDistrict(state: string): CurriculumResult | null {
  const fw = US_STATE_FRAMEWORKS[state];
  return fw ? {
    country: "US",
    state,
    curriculumFramework: fw.framework,
    standards: fw.standards,
    curriculumAlignment: { framework: fw.framework, standards: fw.standards, state, source: "nces_zip_district" },
  } : null;
}

/**
 * Countries whose curriculum is set sub-nationally (states, nations,
 * provinces, Länder, boards, emirates). The warm-start cache's single
 * `country_match` row for these ("UK National Curriculum" for all of GB,
 * "CBSE/ICSE" for all of India) is a GUESS that curriculum-svc's authority
 * graph refuses to make; when the service is unreachable the fallback must
 * route such learners to manual review rather than persist the guess.
 *
 * This is a copy of the LOSSY aliases in curriculum-svc's committed graph
 * (`services/curriculum-svc/src/curriculum_svc/data/curriculum_authorities.json`,
 * `aliases[].lossy`, also served by `GET /jurisdictions/aliases`). It is
 * only consulted when that service is unreachable, so it cannot be fetched
 * at that moment; `tests/curriculum-review-routing.test.ts` asserts the two
 * sets are identical so a graph change cannot silently leave this behind.
 */
export const SUBNATIONAL_AUTHORITY_COUNTRIES: ReadonlySet<string> = new Set([
  "US",
  "GB",
  "CA",
  "CA_INT",
  "AU",
  "DE",
  "IN",
  "AE",
]);

/**
 * Build the manual-review placeholder returned when a jurisdiction cannot be
 * resolved to a real curriculum (F-43). It carries a human-readable
 * `jurisdiction` label (what the reviewer needs to map) and a `pending_review`
 * source, but NO framework — persisting code leaves `curriculum_framework` NULL
 * so the learner lands in the district unmapped/review queue instead of being
 * silently assigned a possibly-wrong default.
 */
export function pendingReviewCurriculum(opts: {
  zipCode?: string;
  country?: string;
  region?: string;
}): CurriculumResult {
  const country = (opts.country || "US").toUpperCase();
  const jurisdiction = [country, opts.region, opts.zipCode]
    .filter((p) => typeof p === "string" && p.trim().length > 0)
    .join(" / ");
  return {
    country,
    region: opts.region,
    curriculumFramework: "",
    standards: "",
    pending: true,
    jurisdiction,
    curriculumAlignment: {
      framework: "",
      standards: "",
      source: "pending_review",
    },
  };
}

/**
 * Synchronous static-map zip lookup. Returns the STATE-level resolution for
 * the zip's 3-digit prefix (no district — BX10); otherwise null.
 *
 * This is the warm-start cache layer: it serves dev / CI / freshly-
 * provisioned environments where the NCES seed has not been run, and
 * it tail-covers any zip we never see in the DB. Prefer
 * `lookupCurriculumByZipAsync` for production paths — it consults the
 * DB-backed NCES resolver first and falls back here on miss.
 */
export function lookupCurriculumByZip(zipCode: string): CurriculumResult | null {
  const clean = zipCode.replace(/\D/g, "").slice(0, 5);
  if (clean.length < 3) return null;

  const prefix = clean.slice(0, 3);
  const state = ZIP_PREFIX_TO_STATE[prefix];
  if (!state) return null;

  const fw = US_STATE_FRAMEWORKS[state];
  if (!fw) return null;

  // State only: a 3-digit prefix says which state's post office serves the
  // ZIP, never which district the family lives in (BX10 — no district guess).
  return {
    country: "US",
    state,
    curriculumFramework: fw.framework,
    standards: fw.standards,
    curriculumAlignment: {
      framework: fw.framework,
      standards: fw.standards,
      state,
      source: "state_match",
    },
  };
}

/**
 * DB-backed zip → district + curriculum lookup. Consults the NCES-
 * seeded `zip_nces_district` table (bundled fallback, ZIP→ZCTA crosswalk);
 * a ZIP inside ONE district yields that LEAID, a ZIP spanning districts
 * yields the state framework plus every ranked candidate and NO district.
 * Falls back to the state-level static map. Never throws.
 */
export async function lookupCurriculumByZipAsync(
  zipCode: string,
): Promise<CurriculumResult | null> {
  const { resolveZipToDistricts } = await import("./zip-district-resolver.js");
  const resolution = await resolveZipToDistricts(zipCode);
  // "bundled" is the same NCES artifact the DB is seeded from, read in-process
  // when the tables have no rows — an equally real district identity.
  if (resolution.status === "single_candidate" && resolution.dominant) {
    const state = resolution.dominant.state;
    const fw = US_STATE_FRAMEWORKS[state];
    if (fw) {
      return {
        country: "US",
        state,
        districtId: resolution.dominant.ncesId,
        districtName: resolution.dominant.name,
        curriculumFramework: fw.framework,
        standards: fw.standards,
        zipResolutionStatus: resolution.status,
        curriculumAlignment: {
          framework: fw.framework,
          standards: fw.standards,
          state,
          districtId: resolution.dominant.ncesId,
          districtName: resolution.dominant.name,
          source: "nces_zip_district",
        },
      };
    }
  }
  if (resolution.status === "multiple_candidates") {
    // The ZIP spans districts: the state is certain when every candidate
    // shares it, the district is NOT — no district is written; the family
    // picks one at affiliation confirm (FX10).
    const states = new Set(resolution.candidates.map((c) => c.state));
    const [state] = [...states];
    const fw = states.size === 1 && state ? US_STATE_FRAMEWORKS[state] : undefined;
    if (state && fw) {
      return {
        country: "US",
        state,
        curriculumFramework: fw.framework,
        standards: fw.standards,
        zipResolutionStatus: resolution.status,
        districtCandidates: resolution.candidates.map((c) => ({
          districtId: c.ncesId,
          districtName: c.name,
          state: c.state,
          weight: c.weight,
        })),
        curriculumAlignment: {
          framework: fw.framework,
          standards: fw.standards,
          state,
          source: "nces_zip_multiple_candidates",
        },
      };
    }
  }
  return lookupCurriculumByZip(zipCode);
}

export function lookupCurriculumByCountry(countryCode: string): CurriculumResult | null {
  const code = countryCode.toUpperCase();

  if (code === "US") {
    return {
      country: "US",
      curriculumFramework: "Common Core State Standards",
      standards: "CCSS",
      curriculumAlignment: {
        framework: "Common Core State Standards",
        standards: "CCSS",
        source: "country_default",
      },
    };
  }

  const fw = INTERNATIONAL_FRAMEWORKS[code];
  if (!fw) {
    return {
      country: code,
      curriculumFramework: "International Curriculum",
      standards: "INTL",
      curriculumAlignment: {
        framework: "International Curriculum",
        standards: "INTL",
        source: "country_fallback",
      },
    };
  }

  return {
    country: code,
    curriculumFramework: fw.framework,
    standards: fw.standards,
    curriculumAlignment: {
      framework: fw.framework,
      standards: fw.standards,
      source: "country_match",
    },
  };
}

const CURRICULUM_SVC_URL = process.env.CURRICULUM_SVC_URL ?? "http://localhost:3013";

/**
 * Resolve a jurisdiction against curriculum-svc — the single authoritative
 * curriculum source (ADR 0040). The `INTERNATIONAL_FRAMEWORKS` / US static
 * maps in this file are now only a warm-start cache, consulted when this
 * call is unavailable. Returns null on any failure (so callers fall back to
 * the cache) and never throws.
 */
export async function resolveJurisdictionViaCurriculumSvc(opts: {
  country: string;
  region?: string;
  postalCode?: string;
  districtId?: string;
}): Promise<CurriculumResult | null> {
  const params = new URLSearchParams({ country: opts.country.toUpperCase() });
  if (opts.region) params.set("region", opts.region);
  if (opts.postalCode) params.set("postalCode", opts.postalCode);
  if (opts.districtId) params.set("districtId", opts.districtId);
  const token = internalSenderSecret("INTERNAL_SERVICE_TOKEN");
  try {
    const res = await fetch(
      `${CURRICULUM_SVC_URL}/api/curriculum/jurisdictions/resolve?${params.toString()}`,
      { headers: { "X-Service-Token": token } },
    );
    if (!res.ok) {
      // CC-12: curriculum-svc answers an EXPLICIT unresolved body (409 when a
      // selection is required, 404/400 otherwise) instead of guessing. That
      // is an authoritative "cannot resolve" — route the learner to manual
      // review with the reason and candidates; never fall back to the
      // country-level cache, which would reintroduce the guess.
      type UnresolvedBody = {
        status?: string;
        reason?: string;
        candidates?: Array<{ authorityId?: string }>;
      };
      let unresolved: UnresolvedBody | null;
      try {
        unresolved = (await res.json()) as UnresolvedBody;
      } catch {
        unresolved = null;
      }
      if (unresolved && unresolved.status === "unresolved" && unresolved.reason) {
        const pending = pendingReviewCurriculum({
          country: opts.country,
          region: opts.region,
          zipCode: opts.postalCode,
        });
        pending.unresolvedReason = unresolved.reason;
        pending.candidateAuthorityIds = (unresolved.candidates ?? [])
          .map((c) => c.authorityId)
          .filter((id): id is string => typeof id === "string" && id.length > 0);
        return pending;
      }
      return null;
    }
    const body = (await res.json()) as {
      country: string | null;
      region?: string | null;
      districtId: string | null;
      districtName: string | null;
      frameworkCode: string;
      frameworkName: string;
      authority?: {
        authorityId?: string;
        authorityVersionId?: string;
        jurisdictionPath?: string[];
      } | null;
      coverage?: { state?: string } | null;
    };
    const country = (body.country ?? opts.country).toUpperCase();
    // `region` is the legacy CODE ("MN") — curriculum-svc keeps it as the
    // district's state / ISO-3166-2 suffix; the subdivision's display name
    // is `resolvedJurisdiction.subdivisionName` and is never persisted here.
    const state = country === "US" ? (body.region ?? undefined) : undefined;
    // BX10 one district id: curriculum-svc answers with its catalogue slug
    // ("tx-houston-isd"); persist the canonical NCES LEAID instead and keep
    // the slug as provenance. An unaliased slug stays as-is (never guessed).
    const catalogueDistrictId = body.districtId ?? undefined;
    const canonical = canonicalizeDistrictIdSync(catalogueDistrictId);
    const districtId = canonical?.canonicalNcesId ?? catalogueDistrictId;
    const districtName = body.districtName ?? undefined;
    const jurisdictionPath = body.authority?.jurisdictionPath;
    return {
      country,
      region: body.region ?? undefined,
      state,
      districtId,
      districtName,
      curriculumFramework: body.frameworkName,
      standards: body.frameworkCode,
      authorityId: body.authority?.authorityId,
      authorityVersionId: body.authority?.authorityVersionId,
      coverageState: body.coverage?.state,
      ...(jurisdictionPath?.length
        ? { frameworkScope: jurisdictionPath.length === 1 ? "country" : "region" }
        : {}),
      curriculumAlignment: {
        framework: body.frameworkName,
        standards: body.frameworkCode,
        state,
        districtId,
        districtName,
        ...(catalogueDistrictId && catalogueDistrictId !== districtId ? { catalogueDistrictId } : {}),
        source: "curriculum_svc",
      },
    };
  } catch {
    return null;
  }
}

/**
 * Synchronous curriculum lookup. Uses the static major-district map
 * only. Retained for legacy callers (sync hot paths and tests); new
 * code should prefer `lookupCurriculumAsync`, which consults
 * curriculum-svc (authoritative) and the NCES-seeded DB resolver first.
 */
export function lookupCurriculum(opts: { zipCode?: string; country?: string }): CurriculumResult {
  if (opts.zipCode) {
    const result = lookupCurriculumByZip(opts.zipCode);
    if (result) return result;
  }

  if (opts.country) {
    const result = lookupCurriculumByCountry(opts.country);
    if (result) return result;
  }

  return {
    country: opts.country || "US",
    curriculumFramework: "Common Core State Standards",
    standards: "CCSS",
    curriculumAlignment: {
      framework: "Common Core State Standards",
      standards: "CCSS",
      source: "default",
    },
  };
}

/**
 * Async curriculum lookup. DB-backed NCES zip → district resolver
 * first, static major-district map second, country-level default
 * last. This is the entry point for new code (request handlers,
 * BFF routes); old sync callers are migrated as they are touched.
 */
export async function lookupCurriculumAsync(opts: {
  zipCode?: string;
  country?: string;
  region?: string;
}): Promise<CurriculumResult> {
  const country = opts.country?.trim().toUpperCase();
  if (opts.zipCode && (!country || country === "US")) {
    const result = await lookupCurriculumByZipAsync(opts.zipCode);
    if (result) return result;
  }
  if (country) {
    // Authoritative source first (ADR 0040); static map is warm-start cache.
    const svc = await resolveJurisdictionViaCurriculumSvc({
      country,
      region: opts.region,
      postalCode: country === "US" ? opts.zipCode : undefined,
    });
    if (svc) return svc;
    const result = lookupCurriculumByCountry(country);
    // F-43: `country_match` is a real, jurisdiction-specific framework for a
    // GENUINELY NATIONAL system (Nigeria → NERDC) — keep it. But
    // `country_default` (US → CCSS with NO location specificity) and
    // `country_fallback` (unknown country → generic "International
    // Curriculum") are guesses, not resolutions: when curriculum-svc is
    // unreachable these are all we can produce, and silently persisting them
    // assigns a possibly-wrong curriculum. Route those to manual review.
    //
    // CC-12: a `country_match` for a country whose curriculum is set
    // sub-nationally (GB → "UK National Curriculum" for a Scottish learner,
    // IN → "CBSE/ICSE" for a Maharashtra state-board learner) is the same
    // kind of guess — the authority graph refuses it, and so does this
    // fallback.
    const source = result?.curriculumAlignment.source;
    const guessed =
      !result ||
      UNRESOLVED_SOURCES.has(source ?? "") ||
      (source === "country_match" && SUBNATIONAL_AUTHORITY_COUNTRIES.has(country));
    if (result && !guessed) {
      return result;
    }
  }
  // F-43: the jurisdiction could not be resolved to a real framework. Do NOT
  // silently assign a possibly-wrong default — return a manual-review
  // placeholder so the persisting caller leaves the framework NULL and the
  // learner lands in the district unmapped/review queue.
  return pendingReviewCurriculum({ ...opts, country });
}

/**
 * Alignment `source` values that are generic guesses rather than authoritative
 * jurisdiction resolutions. When `lookupCurriculumAsync` can only produce one
 * of these, it routes the learner to manual review (F-43) instead of persisting
 * a possibly-wrong default framework.
 */
const UNRESOLVED_SOURCES = new Set(["country_default", "country_fallback", "default"]);
