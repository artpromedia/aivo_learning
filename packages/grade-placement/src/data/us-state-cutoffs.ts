/**
 * US state kindergarten entry cutoffs, 50 states plus DC. Every row cites its
 * source and the date it was retrieved; sources, the normalisation rules and
 * every disagreement are in docs/onboarding/grade-cutoff-sources.md, and the
 * extracted source tables are in packages/grade-placement/data-sources/.
 *
 * How a row was chosen:
 * - Three tables were retrieved on 2026-11-05: NCES State Education Reforms
 *   Table 5.3 (2018), its newer edition Table 1.3 (2020), and the Education
 *   Commission of the States "State K-3 Policies 2026" cutoff comparison
 *   (September 2026). Both NCES tables are compiled from earlier ECS data.
 * - Where they disagree, the most recent publication (ECS 2026) is used, with
 *   one exception: Utah, where the statute text ECS cites was retrieved and
 *   contradicts the ECS wording (see the row's note).
 * - "on or before", "on or prior to" and "by" a date keep that date; "before"
 *   or "prior to" a date is normalised to the day before it, the last
 *   birthday that still qualifies. Each normalised row says so in its note.
 * - `local_option` rows (district decides, or no statewide date) carry the
 *   default rule's age and date (5 on 09-01) only because the row shape needs
 *   them: they are not a claim about the state, `cutoffFor` substitutes the
 *   default rule, and suggestions report `confidence: "default_rule"`.
 */
import type { CutoffRow } from "../cutoffs.js";

export const US_STATE_CUTOFFS_VERSION = "us-cutoffs/2026-11-05";

const RETRIEVED = "2026-11-05";
const REVIEW_BY = "2027-11-05";

const ECS_2026 =
  'Education Commission of the States, 50-State Comparison: State K-3 Policies 2026, "What is the state\'s kindergarten entrance date cutoff?" (September 2026), https://reports.ecs.org/comparisons/state-k-3-policies-2026-05';
const NCES_2018 =
  "NCES, State Education Reforms, Table 5.3, Types of state and district requirements for kindergarten entrance and attendance, waivers and exemptions for kindergarten entrance, by state: 2018, https://nces.ed.gov/programs/statereform/tab5_3.asp";
const NCES_2020 =
  "NCES, State Education Reforms, Table 1.3, Types of state and district requirements for kindergarten entrance and attendance, by state: 2020, https://nces.ed.gov/programs/statereform/tab1_3-2020.asp";

/** The ECS 2026 row, the statute ECS cites, and how the NCES tables compare. */
function ecs(statute: string | null, crossCheck: "agrees" | "differs"): string {
  const cites = statute ? ` (cites ${statute})` : "";
  const check = crossCheck === "agrees" ? "Agrees with" : "Differs from (see note)";
  return `${ECS_2026}${cites}. ${check} ${NCES_2018}; and ${NCES_2020}.`;
}

function row(jurisdiction: string, cutoff: string, status: "cited" | "local_option", source: string, note?: string): CutoffRow {
  return {
    jurisdiction,
    kindergartenEntryAge: 5,
    cutoff,
    status,
    source,
    retrieved: RETRIEVED,
    reviewBy: REVIEW_BY,
    ...(note ? { note } : {}),
    ...(DISTRICT_MAY_VARY.has(jurisdiction) ? { districtMayVary: true } : {}),
  };
}

/**
 * Cited states where a retrieved source says districts may set a different
 * date (see each row's note): New Jersey and Vermont (NCES 2018/2020 and ECS
 * 2020 read "LEA option"), and Missouri (metropolitan districts may choose a
 * date from 1 August to 1 October). The state date is used and a grade chosen
 * from it asks the parent to check it once.
 */
const DISTRICT_MAY_VARY = new Set(["US-NJ", "US-VT", "US-MO"]);

/** Note for a "before"/"prior to" date normalised to the day before. */
const before = (phrase: string, normalised: string, extra = "") =>
  `ECS 2026: "${phrase}" Normalised to ${normalised}, the last birthday that still qualifies.${extra ? ` ${extra}` : ""}`;

/** The default rule's age and date; see the header (not a claim about the state). */
const LOCAL = "09-01";
const localNote = (detail: string) =>
  `Local option: no statewide cutoff date. ${detail} The default rule (age 5 on 09-01) applies and suggestions say default_rule.`;

export const US_STATE_CUTOFFS: readonly CutoffRow[] = [
  row("US-AL", "09-01", "cited", ecs("Ala. Code § 16-28-4", "agrees")),
  row("US-AK", "09-01", "cited", ecs("Alaska Stat. Ann. § 14.03.080", "agrees")),
  row("US-AZ", "08-31", "cited", ecs("Ariz. Rev. Stat. Ann. §15-821", "agrees"), before("Age 5 prior to September 1.", "08-31", 'NCES 2018: "5 before 9/01"; NCES 2020: "5 on or before 8/31".')),
  row("US-AR", "08-01", "cited", ecs("Ark. Code Ann. § 6-18-207", "agrees")),
  row("US-CA", "09-01", "cited", ecs("Cal. Educ. Code § 48000", "agrees")),
  row("US-CO", "10-01", "cited", ecs("Colo. Rev. Stat. Ann. § 22-54-103", "agrees")),
  row(
    "US-CT",
    "09-01",
    "cited",
    ecs("Conn. Gen. Stat. Ann. § 10-15c", "differs"),
    'Disagreement: ECS 2026 "Age 5 on or prior to September 1."; NCES 2018 and NCES 2020 "5 on or before 1/1" (ECS 2020: "Age 5 on or before January"). Used ECS 2026, the more recent publication. The statute text was not retrieved (cga.ct.gov failed TLS from the retrieval environment).',
  ),
  row("US-DE", "08-31", "cited", ecs("Del. Code Ann. tit. 14, § 2702", "agrees")),
  row("US-DC", "09-30", "cited", ecs("D.C. Code Ann. § 38-202", "agrees")),
  row("US-FL", "09-01", "cited", ecs("Fla. Stat. Ann. § 1003.21", "agrees")),
  row("US-GA", "09-01", "cited", ecs("Ga. Code Ann. § 20-2-150", "agrees"), 'NCES 2018/2020 say "5 by 9/1", read as on or before.'),
  row("US-HI", "07-31", "cited", ecs("Haw. Rev. Stat. Ann. § 302A-411", "agrees")),
  row("US-ID", "09-01", "cited", ecs("Idaho Code Ann. §33-201", "agrees")),
  row("US-IL", "09-01", "cited", ecs("105 Ill. Comp. Stat. Ann. 5/10-20.12", "agrees")),
  row("US-IN", "08-01", "cited", ecs("Ind. Code Ann. § 20-33-2-7", "agrees"), 'NCES 2018 says "5 on 8/01"; ECS 2026 and NCES 2020 say on or before 1 August.'),
  row("US-IA", "09-15", "cited", ecs("Iowa Code Ann. § 282.3", "agrees"), 'NCES 2018/2020 say "5 by 9/15", read as on or before.'),
  row("US-KS", "08-31", "cited", ecs("Kan. Stat. Ann. § 72-3118", "agrees")),
  row(
    "US-KY",
    "07-31",
    "cited",
    ecs("Ky. Rev. Stat. Ann. § 158.030", "differs"),
    before("Age 5 before August 1.", "07-31", 'Agrees with NCES 2020 ("5 on or before 7/31"). Disagreement: NCES 2018 "5 by 8/01" (08-01). Used ECS 2026, the more recent publication.'),
  ),
  row("US-LA", "09-30", "cited", ecs("La. Stat. Ann. § 17:151.3", "agrees"), 'NCES 2018/2020 say "5 by 9/30", read as on or before.'),
  row("US-ME", "10-15", "cited", ecs("Me. Rev. Stat. tit. 20-A, § 5201", "agrees")),
  row("US-MD", "09-01", "cited", ecs("Md. Code Regs. 13A.08.01.02", "agrees"), 'NCES 2018/2020 say "5 by 9/1", read as on or before.'),
  row(
    "US-MA",
    LOCAL,
    "local_option",
    ecs("603 Mass. Code Regs. 8.02", "agrees"),
    localNote('ECS 2026 and NCES 2020: "Each district may establish its own minimum permissible age for school attendance"; NCES 2018: "Local Education Agency (LEA) option".'),
  ),
  row("US-MI", "09-01", "cited", ecs("M.C.L.A. 380.1147", "agrees"), 'NCES 2018/2020 say "5 by 9/1", read as on or before.'),
  row("US-MN", "09-01", "cited", ecs("Minn. Stat. Ann. § 120A.20", "agrees"), "NCES 2018 footnote: school boards may adopt an early admissions policy."),
  row("US-MS", "09-01", "cited", ecs("Miss. Code. Ann. § 37-15-9", "agrees")),
  row(
    "US-MO",
    "07-31",
    "cited",
    ecs("Mo. Ann. Stat. § 160.053", "agrees"),
    before(
      "Age five prior to August 1.",
      "07-31",
      'NCES 2018: "5 before 8/01"; NCES 2020: "5 on or before 7/31". NCES footnote: metropolitan districts can set a cutoff on any date between 1 August and 1 October.',
    ),
  ),
  row("US-MT", "09-10", "cited", ecs("Mont. Code Ann. § 20-7-117", "agrees")),
  row(
    "US-NE",
    "07-31",
    "cited",
    ecs("Neb. Rev. Stat. § 79-214", "differs"),
    'Disagreement: NCES 2020 "5 on or before 9/30"; ECS 2026 and NCES 2018 "on or before 7/31". The ECS 2020 Nebraska row (the source of NCES 2020) shows Nevada\'s date and cites Nev. Rev. Stat. § 392.040, an apparent copy error. Neb. Rev. Stat. § 79-214(1)(a), retrieved from nebraskalegislature.gov, says "on or before July 31"; (1)(b) admits children who turn 5 from 1 August to 15 October on a parent affidavit. Used ECS 2026, the more recent publication.',
  ),
  row(
    "US-NV",
    "08-01",
    "cited",
    ecs("Nev. Rev. Stat. Ann. § 392.040", "differs"),
    'Disagreement: NCES 2018 and NCES 2020 "5 on or before 9/30"; ECS 2026 "Age 5 on or prior to August 1." NRS 392.040, retrieved from leg.state.nv.us, says "5 years of age on or before August 1 of the school year". Used ECS 2026, the more recent publication.',
  ),
  row(
    "US-NH",
    LOCAL,
    "local_option",
    ecs(null, "agrees"),
    localNote('ECS 2026 and NCES 2020: "Not specified in statute or regulation"; NCES 2018: not applicable.'),
  ),
  row(
    "US-NJ",
    "10-01",
    "cited",
    ecs("N.J. Stat. Ann. § 18A:38-5", "differs"),
    'Disagreement, review: ECS 2026 "Age 5 on or prior to October 1."; NCES 2018 and NCES 2020 "LEA option" (districts must admit children aged 5 to 6 and the cutoff date must be after October 1), as did ECS 2020. Used ECS 2026, the more recent publication; the older tables mean a district may set a later date.',
  ),
  row(
    "US-NM",
    "08-31",
    "cited",
    ecs("N.M. Stat. Ann. § 22-1-2", "differs"),
    before(
      "Age 5 prior to September 1.",
      "08-31",
      'Agrees with NCES 2018 ("5 before 9/01"). Disagreement: NCES 2020 "5 on or before 9/1" (ECS 2020 gave no statutory source). Used ECS 2026, the more recent publication.',
    ),
  ),
  row(
    "US-NY",
    LOCAL,
    "local_option",
    ecs("N.Y. Comp. Codes R. & Regs. tit. 8, § 125.9", "agrees"),
    localNote('ECS 2026: "Age set by the school district."; NCES 2018/2020: "LEA option" (students must be between the ages of 4 and 6).'),
  ),
  row("US-NC", "08-31", "cited", ecs("N.C. Gen. Stat. Ann. § 115C-364", "agrees")),
  row("US-ND", "07-31", "cited", ecs("N.D. Cent. Code Ann. § 15.1-06-01", "agrees"), before("Age 5 prior to August 1.", "07-31", 'NCES 2018: "5 before 8/01"; NCES 2020: "5 on or before 7/31".')),
  row(
    "US-OH",
    LOCAL,
    "local_option",
    ecs("Ohio Rev. Code Ann. § 3321.01", "agrees"),
    localNote(
      'ECS 2026: "Age 5 by the first day of school." (a district date, not a statewide one); NCES 2018/2020: "LEA option" (districts may adopt 1 August instead of 30 September as the date by which students must reach the age).',
    ),
  ),
  row("US-OK", "09-01", "cited", ecs("Okla. Stat. Ann. tit. 70, § 18-108", "agrees")),
  row("US-OR", "09-01", "cited", ecs("Or. Rev. Stat. Ann. § 336.092", "agrees")),
  row(
    "US-PA",
    LOCAL,
    "local_option",
    ecs("22 Pa Code § 11.14", "agrees"),
    localNote(
      'ECS 2026: "Districts may set their own entry age as long as it is more than 4 years old prior to the first day of school."; NCES 2018/2020: "LEA option" (minimum entrance age 4 years 7 months before the first day of the school year).',
    ),
  ),
  row("US-RI", "09-01", "cited", ecs("16 R.I. Gen. Laws Ann. § 16-2-27", "agrees")),
  row("US-SC", "09-01", "cited", ecs("S.C. Code Ann. § 59-63-20", "agrees")),
  row("US-SD", "09-01", "cited", ecs("S.D. Codified Laws § 13-28-2", "agrees")),
  row("US-TN", "08-15", "cited", ecs("Tenn. Code Ann. § 49-6-201", "agrees")),
  row("US-TX", "09-01", "cited", ecs("Tex. Educ. Code Ann. § 29.151", "agrees")),
  row(
    "US-UT",
    "09-01",
    "cited",
    "Utah Code § 53G-4-402(8)(a), version C53G-4-S402_2026050620260701 (effective 2026-07-01), https://le.utah.gov/xcode/Title53G/Chapter4/C53G-4-S402_2026050620260701.html. Agrees with " +
      `${NCES_2018}; and ${NCES_2020}. Differs from (see note) ${ECS_2026}.`,
    'Disagreement: ECS 2026 "Age 5 on or prior to September 2." (09-02); NCES 2018 "5 before 9/02", NCES 2020 "5 on or before 9/1" and ECS 2020 "Age 5 before September 2" (all 09-01). The statute ECS cites, retrieved from le.utah.gov, says "at least five years old before September 2", normalised to 09-01, the last birthday that still qualifies. Used the statute text over the ECS 2026 wording.',
  ),
  row(
    "US-VT",
    "12-31",
    "cited",
    ecs("Vt. Stat. Ann. tit. 16, § 1073", "differs"),
    before(
      "Age 5 before January 1.",
      "12-31",
      'Disagreement, review: NCES 2018 and NCES 2020 give "5" with the footnote "LEA may require students admitted to kindergarten to attain the age of 5 on or before August 31 and January 1" (ECS 2020 the same). Used ECS 2026, the more recent publication; the older tables mean a district may set an earlier date.',
    ),
  ),
  row("US-VA", "09-30", "cited", ecs("Va. Code Ann. § 22.1-199", "agrees")),
  row("US-WA", "08-31", "cited", ecs("Wash. Admin. Code 392-335-010", "agrees")),
  row("US-WV", "08-31", "cited", ecs("W. Va. Code Ann. § 18-5-18", "agrees"), before("Age 5 prior to September 1.", "08-31", 'NCES 2018: "5 prior to 9/01"; NCES 2020: "5 on or before 8/31".')),
  row(
    "US-WI",
    "09-01",
    "cited",
    ecs("Wis. Stat. Ann. § 118.14", "agrees"),
    "NCES footnote: 5 on or before 1 September for 5-year-old kindergarten, 4 on or before 1 September for 4-year-old kindergarten (K here means 5-year-old kindergarten).",
  ),
  row(
    "US-WY",
    "08-01",
    "cited",
    ecs("Wyo. Stat. Ann. § 21-4-302", "differs"),
    'Disagreement: NCES 2018 and NCES 2020 "5 on or before 9/15" (ECS 2020 the same); ECS 2026 "Age 5 on or prior to August 1." Used ECS 2026, the more recent publication. The statute text was not retrieved.',
  ),
];
