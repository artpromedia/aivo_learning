/**
 * Wave 3 lesson sources — Social Studies Grades 7–8 (`social-studies-g7-8`, Chrono).
 *
 * Covers 26 Grades 7–8 Social Studies skills (13 Grade 7 + 13 Grade 8) across
 * world and U.S. history, constitutional civics, micro- and macroeconomics,
 * spatial geography in social studies, and personal finance. Compiles into
 * `social-studies-g7-lessons-fall-2026` and `social-studies-g8-lessons-fall-2026`.
 */

export const lessons = {
  // =========================================================================
  // GRADE 7 SOCIAL STUDIES (13 skills)
  // =========================================================================

  "aivo.social-studies.7.banks-connect": {
    materials: "bank-intermediary flow diagram, saver/borrower rate cards, and dry-erase arrows",
    stimulus:
      "Community Bank Flow Diagram — Cedar Valley Savings Bank (Annual Snapshot)\n• Savers -> Bank (Deposits): Local families deposit $100,000 in savings accounts; the bank pays savers 2.5% APY ($2,500 per year in deposit interest).\n• Bank Reserves: The bank keeps 10% ($10,000) in cash reserves to cover everyday withdrawals.\n• Bank -> Borrowers (Loans): The bank lends the remaining $90,000 to local homebuyers and small businesses at 7.5% APR ($6,750 per year in loan interest).\n• Interest Rate Spread: 7.5% loan rate minus 2.5% deposit rate = 5.0 percentage points; net interest margin ($6,750 - $2,500 = $4,250) helps cover staff, branches, default risk, and bank earnings.",
    teach:
      "A bank does not simply lock your deposits inside a silent vault until you return; it operates as a financial intermediary standing between people who have extra money today (savers) and people who need money now for large purchases or business projects (borrowers). Savers deposit funds and receive a lower interest rate — 2.5% APY in the Cedar Valley diagram — in exchange for safety and easy access. After holding back required reserves for withdrawals, the bank lends out most of those pooled deposits to borrowers at a higher interest rate, such as 7.5% APR. The gap between the higher loan rate and the lower deposit rate — called the interest rate spread — pays for bank operations, absorbs occasional unpaid loans, and generates the bank's profit.",
    guided: {
      prompt: "Trace the arrows in the Cedar Valley Savings Bank flow diagram. Why does the bank charge borrowers 7.5% APR while paying savers 2.5% APY?",
      choices: [
        "The 5.0-percentage-point spread between the loan rate and deposit rate covers operating expenses, default risk, and earnings.",
        "Federal banking rules forbid banks from paying any interest on savings deposits unless borrowers pay double the loan principal.",
        "The bank charges borrowers 7.5% only to build up a 100% cash vault and refuses to lend out funds deposited by local savers.",
      ],
      correct: 0,
      hint: "Look at the bottom line of the diagram labeled Interest Rate Spread and see what the $4,250 net interest margin pays for.",
    },
    practice: {
      prompt: "Harbor Credit Union collects $200,000 in member deposits paying 3.0% annual interest, keeps $20,000 in reserves, and lends $180,000 for auto loans at 8.0% annual interest. Which calculation correctly shows the two annual interest flows and the bank's net interest margin?",
      choices: [
        "The credit union pays savers $16,000, collects $5,400 from borrowers, and absorbs a $10,600 annual loss on its loan portfolio.",
        "The credit union pays savers $6,000, collects $16,000 from borrowers on the full $200,000, and earns a $10,000 net interest margin.",
        "The credit union pays savers $6,000, collects $14,400 from borrowers on the $180,000 lent, and keeps $8,400 in net interest income.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each label on a bank-intermediary diagram to its exact role in connecting savers and borrowers.",
      pairs: [
        ["Money moving from households into checking or savings accounts", "Deposits flowing into the bank"],
        ["Lower percentage paid by the bank to account holders for storing money", "Deposit interest rate (APY)"],
        ["Higher percentage paid by businesses or homebuyers for using borrowed money", "Loan interest rate (APR)"],
        ["Portion of deposits kept readily available rather than lent out", "Bank cash reserves"],
      ],
    },
    check: {
      prompt: "Suppose a local bank raises the interest rate it pays savers from 2.0% to 4.5% to attract more deposits, while keeping its loan rate unchanged at 6.5%. How does that change affect the bank's interest rate spread?",
      choices: [
        "The spread widens from 4.5 percentage points to 11.0 percentage points because both interest rates are added together.",
        "The spread narrows from 4.5 percentage points to 2.0 percentage points, leaving less margin per lent dollar.",
        "The spread stays fixed at 4.5 percentage points because savings deposits and business loans sit in separate ledgers.",
      ],
      correct: 1,
    },
    reteach:
      "Picture a bank as a two-sided bridge with money flowing across both lanes. On the left lane, savers bring deposits onto the bridge and earn a modest interest rate — say 2.5% — for parking their cash safely. In the center booth, the bank sets aside a safety reserve so savers can withdraw cash anytime, then sends the rest across the right lane as loans to borrowers who pay a higher rate — say 7.5%. Always label four parts on your diagram: Deposits in, Reserves held, Loans out, and the Two Interest Rates (lower rate to savers, higher rate from borrowers), with the bank earning the difference.",
    transfer: {
      setting: "Neighborhood bakery expansion loan",
      prompt: "A neighborhood bakery borrows $50,000 from a regional bank at 8.5% APR to buy a commercial oven, while fifty local teenagers each hold $1,000 in youth savings accounts earning 3.0% APY at the same bank. Which statement accurately explains how those accounts connect?",
      choices: [
        "The bank pools small savings deposits to fund larger business loans and earns the 5.5-percentage-point rate difference.",
        "Each teenager personally signs a separate legal contract with the bakery and collects 8.5% directly from bread sales.",
        "The bakery's oven loan comes solely from municipal tax revenue because banks cannot lend out money held in youth savings.",
      ],
      correct: 0,
    },
    show: {
      prompt: "A seventh-grade civics and economics team must label a blank bank diagram connecting savers and borrowers. Which explanation accurately places deposits, reserves, loans, and the two interest rates?",
      choices: [
        "Borrowers send deposits into the bank at a 2% rate, the bank stores 100% in reserves, and savers borrow funds at 7% to finance household savings.",
        "Savers deposit cash at a 7% rate while borrowers take loans at a 2% rate, allowing the bank to earn its operating revenue from government grants.",
        "Savers put deposits in at a lower interest rate, the bank holds reserves and lends the rest at a higher rate, earning the spread.",
      ],
      correct: 2,
      rubric: {
        what: "diagramming how a bank connects savers and borrowers using deposits, reserves, loans, and both interest rates",
        notYet: "Reverses the flow between savers and borrowers or labels the deposit interest rate higher than the loan rate.",
        partly: "Shows deposits entering and loans leaving the bank, but leaves out reserves or how the two interest rates create the bank's spread.",
        yes: "Accurately connects savers' deposits at a lower rate and borrowers' loans at a higher rate, notes reserves, and explains the interest-rate spread.",
      },
    },
  },

  "aivo.social-studies.7.bill-to-law-diagram": {
    materials: "bicameral legislative pathway flowchart, committee markup cards, and Article I Section 7 reference sheet",
    stimulus:
      "U.S. Federal Legislative Path — Article I, Section 7 Summary\n1. Introduction: A Representative introduces a bill in the House (or a Senator in the Senate; revenue bills must originate in the House).\n2. Committee Stage: The relevant standing committee holds hearings, amends (marks up) the draft, and votes whether to report it to the floor — most bills stall here.\n3. Floor Debate & Vote: The full chamber debates amendments and votes; a simple majority sends the bill to the second chamber.\n4. Second Chamber & Conference Committee: The other chamber repeats committee review and floor voting. If the House and Senate pass different wording, a joint conference committee negotiates one identical text that both chambers must re-approve.\n5. Presidential Action: The President may sign the bill into law, veto it (Congress may override with a two-thirds vote in BOTH chambers), or leave it unsigned for 10 days excluding Sundays (law if Congress stays in session; pocket veto if Congress adjourns).",
    teach:
      "Turning a proposed bill into a U.S. federal statute requires surviving a deliberate multi-stage obstacle course designed under Article I, Section 7 of the Constitution. After a member of Congress introduces a bill, it goes to a specialized standing committee where lawmakers hold hearings, revise language, and vote — filtering out the vast majority of bills before they ever reach a full floor vote. Even if one chamber passes the bill by majority vote, the other chamber must pass the exact same wording, often requiring a joint conference committee to resolve competing edits. Finally, the identical bill reaches the President, who can sign it into law or issue a veto that Congress can overturn only with a two-thirds supermajority in both the House and the Senate.",
    guided: {
      prompt: "Follow Step 4 of the Article I, Section 7 summary. Suppose the House passes a clean-water funding bill at $400 million, while the Senate passes its version of the same bill at $320 million. What must happen next before the bill can go to the President?",
      choices: [
        "The President chooses whichever funding amount is preferred and signs that single chamber's version directly into federal law.",
        "A joint conference committee reconciles the differences so both the House and Senate vote to pass one identical bill text.",
        "The Supreme Court averages the two funding numbers to $360 million and certifies the compromise as an active statute.",
      ],
      correct: 1,
      hint: "Read Step 4 carefully to see what happens when the House and Senate pass different versions of the same bill.",
    },
    practice: {
      prompt: "During a congressional session, a federal youth-apprenticeship bill passes the House 240–190 and passes the Senate 58–42 with identical language, but the President vetoes it. Under the Constitution, which vote is required for the bill to still become federal law?",
      choices: [
        "At least a two-thirds supermajority vote to override the veto in both the House and the Senate.",
        "A second simple-majority vote in the House of Representatives combined with approval from the Vice President.",
        "A unanimous vote inside the Senate standing committee that originally held public hearings on the proposal.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Place each legislative action into its proper stage along the federal bill-to-law pathway.",
      pairs: [
        ["Lawmakers hold expert hearings and revise clauses before a full chamber ever votes", "Standing committee markup"],
        ["House and Senate negotiators blend two differing versions into identical wording", "Conference committee"],
        ["The President refuses to sign a bill and returns it to Congress with written objections", "Executive veto"],
        ["Both chambers muster a two-thirds majority to enact a bill despite presidential rejection", "Congressional override"],
      ],
    },
    check: {
      prompt: "Thousands of bills are introduced in each Congress, yet fewer than ten percent ever become federal law. At which point in the legislative diagram do most proposed bills stop moving forward?",
      choices: [
        "At the Supreme Court review desk, where justices screen every newly introduced bill before floor debate begins.",
        "At the presidential pocket-veto stage, because presidents automatically reject over ninety percent of all enrolled bills.",
        "Inside standing committees, where chairs and members table bills or choose not to advance them to the full floor.",
      ],
      correct: 2,
    },
    reteach:
      "Sketch the federal bill-to-law path as a five-gate relay track where a runner must clear every gate cleanly. Gate 1 is Introduction in the House or Senate. Gate 2 is Standing Committee review and markup — the tightest bottleneck. Gate 3 is Floor Debate and majority vote in Chamber 1, followed by Gate 4: the exact same Committee + Floor process in Chamber 2 (plus a Conference Committee if the two texts differ by even one word). Gate 5 is the President's desk: Signature creates a law right away, while a Veto sends the bill back for a steep two-thirds climb in BOTH chambers.",
    transfer: {
      setting: "Model Congress committee simulation",
      prompt: "In a seventh-grade Model Congress, your committee finishes revising a National Park Trail Safety Bill and votes 9–3 to advance it, and the full House then passes it 230–200. Which step comes directly next on the constitutional diagram?",
      choices: [
        "The Speaker of the House mails the passed House text straight to the President for signature or veto.",
        "The bill moves to the Senate for its own committee review, floor debate, and vote on identical wording.",
        "The bill becomes federal law immediately because any bill clearing a House committee and floor vote is complete.",
      ],
      correct: 1,
    },
    show: {
      prompt: "A civics museum asks you to verify a wall plaque summarizing how a bill becomes a U.S. federal law. Which sequence accurately traces the entire constitutional path from start to finish?",
      choices: [
        "Introduction -> standing committee -> floor vote -> second chamber and identical text -> presidential signature or veto (2/3 override in both chambers).",
        "Introduction -> presidential pre-approval -> Senate committee hearing -> single-chamber majority vote -> immediate federal enforcement.",
        "Committee hearings -> Supreme Court sign-off -> House majority vote -> conference committee with governors -> mandatory presidential signature.",
      ],
      correct: 0,
      rubric: {
        what: "diagramming the complete constitutional path of a bill through Congress to presidential action or override",
        notYet: "Skips bicameral approval or committee review, or inserts the Supreme Court into the bill-passage workflow.",
        partly: "Places introduction, voting, and presidential signature in order, but omits committee markup, identical bicameral text, or the two-thirds override rule.",
        yes: "Accurately traces introduction, committee review, bicameral passage of identical text, presidential signature or veto, and two-thirds override in both chambers.",
      },
    },
  },

  "aivo.social-studies.7.black-death-effects": {
    materials: "1347–1351 plague diffusion map, English manor wage and population ledger, and cause-effect organizer",
    stimulus:
      "Historical Evidence Sheet — The Black Death in Europe (1347–1365)\n• Spread & Cause: Caused by the bacterium Yersinia pestis transmitted primarily by fleas living on rodents; reached Mediterranean ports like Messina in late 1347 aboard merchant ships sailing from Black Sea trading posts linked to Central Asian overland routes.\n• Population Record (Sample English Manor, Cuxham, Oxfordshire): Pre-plague tenant households in 1348 = 24 free and customary tenants; by late 1349, 12 of those households had died (50% loss), mirroring broader European mortality estimates of 30%–50%.\n• Wage & Rent Evidence: Average daily pay for an English agricultural harvest laborer rose from about 2 pence/day in 1347 to 4–5 pence/day in the 1350s–1360s, despite Parliament's Statute of Labourers (1351) attempting to freeze wages at pre-plague levels.",
    teach:
      "Between 1347 and 1351, the Black Death reshaped medieval Afro-Eurasia with staggering demographic speed and lasting social consequences. Driven by the bacterium Yersinia pestis carried by fleas on ship- and caravan-borne rodents, the plague followed the very commercial arteries — Central Asian trade corridors, Black Sea ports, and Mediterranean merchant fleets — that had knit regions together. Mortality across Europe averaged roughly one-third to one-half of the population, as seen on English manors like Cuxham where half the tenant households died within two years. Because land and tools remained intact while workers became suddenly scarce, surviving farm laborers and artisans demanded double the pre-plague wages and negotiated cash leases instead of unpaid feudal labor — eroding manorial serfdom even as terrified communities also experienced deserted villages, religious questioning, and violent scapegoating of minority groups.",
    guided: {
      prompt: "Examine the Cuxham manor and wage evidence in the stimulus. How did the 30%–50% population drop directly drive the rise in English harvest wages from 2 pence to 4–5 pence per day?",
      choices: [
        "European monarchs discovered new silver mines in 1348 and voluntarily doubled every farmworker's daily pay out of royal treasuries.",
        "Parliament passed the Statute of Labourers in 1351 specifically to force landlords to pay double wages to every surviving peasant.",
        "With far fewer workers available to harvest the same acreage, landlords competed for scarce labor by paying higher wages.",
      ],
      correct: 2,
      hint: "Connect the 50% drop in tenant households to basic labor scarcity: when crops still need harvesting and half the workers are gone, who holds bargaining leverage?",
    },
    practice: {
      prompt: "In 1351, England's Parliament enacted the Statute of Labourers to freeze peasant wages at 1346 levels, yet manor accounts from the 1360s still show landlords paying 4 to 5 pence per day or converting feudal duties into cash rents. What historical conclusion does this evidence support?",
      choices: [
        "Medieval landlords willingly abandoned all farming in 1351 and imported grain entirely from East Asian sea fleets.",
        "Severe labor scarcity gave surviving peasants enough economic leverage to weaken manorial serfdom despite legal wage caps.",
        "The Statute of Labourers successfully prevented any peasant wages from rising anywhere in Europe after 1351.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Classify each statement about the Black Death (1347–1365) as a cause/transmission vector, a demographic/economic effect, or a social/cultural effect.",
      pairs: [
        ["Fleas carrying Yersinia pestis traveling on rodents along overland routes and merchant ships", "Cause and transmission pathway"],
        ["Harvest wages rising from 2 pence to 4–5 pence per day as surviving laborers became scarce", "Demographic and economic effect"],
        ["Landlords switching from unpaid feudal labor dues to negotiated cash leases to keep tenants", "Demographic and economic effect"],
        ["Communities questioning traditional authority while tragically scapegoating Jewish neighbors", "Social and cultural effect"],
      ],
    },
    check: {
      prompt: "Why did bustling port cities such as Messina, Genoa, and Venice suffer outbreaks of the Black Death before isolated upland mountain villages in northern Europe?",
      choices: [
        "Maritime trade routes carried infected rodents and fleas quickly between busy Mediterranean ports before reaching inland valleys.",
        "Mountain villages had already discovered modern antibiotics in the 1340s and distributed medicine through local monasteries.",
        "Yersinia pestis could survive only in saltwater harbors and died instantly once travelers moved more than five miles inland.",
      ],
      correct: 0,
    },
    reteach:
      "Build a three-link evidence chain to keep the Black Death clear: Cause -> Numbers -> Ripples. First, the Cause: fleas carrying Yersinia pestis moved along major trade networks and merchant vessels from Black Sea ports into Mediterranean harbors in 1347. Second, the Numbers: roughly 30%–50% of Europe's people died, shrinking a manor like Cuxham from 24 tenant households to 12. Third, Two Linked Ripples: economically, scarce workers earned higher wages (2 pence climbing to 4–5 pence/day) and loosened feudal bonds; socially, villages emptied, landlords shifted grain fields to pasture, and fear fueled religious upheaval and unjust persecution of minorities.",
    transfer: {
      setting: "Medieval European manor ledger audit",
      prompt: "A historian opens a Tuscan estate ledger showing 40 tenant families paying heavy unpaid labor dues in 1345, but only 21 tenant families by 1355 — now keeping half the harvest under share-lease contracts. Which analysis best matches this primary-source shift?",
      choices: [
        "Tuscan lords punished tenants for leaving by cutting their harvest shares in half after population numbers doubled in 1350.",
        "A sudden flood wiped out all Tuscan crops in 1346, forcing farmers to sell their tools to Venetian shipbuilders permanently.",
        "Plague mortality cut the workforce nearly in half, compelling landlords to offer fairer lease terms to retain surviving families.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Your history seminar asks for an evidence-based summary naming one cause of the Black Death's spread and two distinct effects backed by medieval data. Which statement meets all three criteria?",
      choices: [
        "Severe winter frosts caused the Black Death in 1347, which doubled European populations and forced medieval artisans to work for lower daily wages.",
        "Plague-bearing fleas traveled trade routes and ships, killing 30%–50% of Europeans, raising farm wages sharply, and weakening feudal serfdom.",
        "Medieval monarchs imported the Black Death intentionally to end city guilds, leaving farm rents unchanged while closing all Mediterranean trade for two centuries.",
      ],
      correct: 1,
      rubric: {
        what: "explaining one cause of the Black Death and two societal effects supported by population or wage evidence",
        notYet: "Attributes the plague to unrelated weather events or states that population loss lowered wages for surviving laborers.",
        partly: "Identifies how trade spread the plague or states one effect, but omits numerical evidence or a second distinct societal consequence.",
        yes: "Accurately links trade-borne Yersinia pestis transmission to quantitative mortality (30%–50%) and two grounded effects such as rising wages and weakening serfdom.",
      },
    },
  },

  "aivo.social-studies.7.checks-balances-examples": {
    materials: "three-branch triangle board, constitutional power-check cards, and Federalist No. 51 excerpt",
    stimulus:
      "Constitutional Principle & Historical Chains — Checks and Balances\n• Guiding Idea (James Madison, Federalist No. 51, 1788): \"Ambition must be made to counteract ambition.\" Separating legislative, executive, and judicial powers prevents any single branch from exercising unchecked authority.\n• Chain A (Lawmaking Check): Congress passes a federal bill -> President vetoes it (Executive checks Legislative) -> Congress overrides the veto with a 2/3 vote in both chambers (Legislative checks Executive).\n• Chain B (Judicial & Appointment Check): President nominates a federal judge (Executive checks Judicial) -> Senate votes to confirm or reject the nominee (Legislative checks Executive & Judicial) -> Supreme Court strikes down an unconstitutional statute or executive order through judicial review (Judicial checks Legislative & Executive).",
    teach:
      "The framers of the U.S. Constitution did not just divide federal government into three separate branches — legislative, executive, and judicial — they intentionally braided overlapping checks so each branch can restrain the other two. Congress writes laws and controls federal spending, yet the President can veto bills and the Supreme Court can strike down laws that violate the Constitution. In return, Congress checks the President by overriding vetoes with a two-thirds vote in both chambers, rejecting nominees or treaties in the Senate, and holding impeachment power, while the President and Senate together check the courts by choosing and confirming federal judges. As James Madison argued in Federalist No. 51, pitting institutional powers against one another protects citizens' liberties from concentrated rule.",
    guided: {
      prompt: "Review Chain B in the stimulus. Which constitutional pairing shows BOTH the Legislative and Executive branches exercising a check on the Judicial branch?",
      choices: [
        "The President nominates federal judges while the Senate holds authority to confirm or reject those judicial nominations.",
        "The Supreme Court writes federal tax statutes while the President signs them without consulting either house of Congress.",
        "State governors appoint all Supreme Court justices while the House of Representatives retries local criminal cases.",
      ],
      correct: 0,
      hint: "Look at the opening two arrows of Chain B to see which two branches decide who serves on the federal courts.",
    },
    practice: {
      prompt: "Suppose the President signs an executive order seizing privately owned steel mills during a labor dispute without authorization from Congress, and the Supreme Court rules the order unconstitutional (as happened in Youngstown Sheet & Tube Co. v. Sawyer, 1952). Which constitutional check is operating?",
      choices: [
        "The Legislative branch checking the Judicial branch by overturning a Supreme Court precedent via simple resolution.",
        "The Judicial branch checking the Executive branch by exercising judicial review over an unauthorized presidential action.",
        "The Executive branch checking the Legislative branch by using a pocket veto after Congress adjourns its annual session.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each real U.S. constitutional action to the exact branch-on-branch check it illustrates.",
      pairs: [
        ["The President vetoes a federal transportation bill passed by Congress", "Executive checks Legislative"],
        ["The Senate votes down a President's Cabinet secretary nominee or foreign treaty", "Legislative checks Executive"],
        ["The Supreme Court strikes down a federal statute that violates the First Amendment", "Judicial checks Legislative"],
        ["Congress impeaches and removes a federal judge for bribery after a Senate trial", "Legislative checks Judicial"],
      ],
    },
    check: {
      prompt: "Why did James Madison write in Federalist No. 51 that 'ambition must be made to counteract ambition' rather than relying solely on electing virtuous leaders?",
      choices: [
        "Madison wanted the federal government to operate slowly enough that no taxes or national defense laws could ever pass.",
        "Madison believed only hereditary kings possessed enough ambition to check elected judges in a large federal republic.",
        "Madison argued that structural checks ensure each branch defends its constitutional role if another branch overreaches.",
      ],
      correct: 2,
    },
    reteach:
      "Draw a triangle with Congress (makes laws), President (enforces laws), and Courts (interprets laws) at the three corners, then draw arrows going BOTH ways along every edge. Between Congress and President: the President vetoes bills, while Congress overrides vetoes (2/3), approves budgets, and confirms nominees. Between President and Courts: the President nominates judges, while Courts strike down unconstitutional executive orders. Between Congress and Courts: Congress confirms judges, sets court structure, and can amend the Constitution, while Courts strike down unconstitutional laws. Every branch has a real constitutional brake on the other two.",
    transfer: {
      setting: "Statehouse civic press briefing",
      prompt: "A city news commentator claims, 'Once Congress passes a law and the President signs it, nobody inside the federal government can challenge whether that law violates the Bill of Rights.' Which constitutional check refutes that claim?",
      choices: [
        "Federal courts can review a challenged statute in a legal case and strike down provisions that violate the Constitution.",
        "The Vice President can unilaterally cancel any signed federal statute during the first thirty days after enactment.",
        "The Cabinet can hold a private vote to suspend the Bill of Rights whenever Congress passes a bipartisan spending law.",
      ],
      correct: 0,
    },
    show: {
      prompt: "A seventh-grade civics panel asks for one concrete example of each U.S. branch limiting another branch plus the purpose of splitting power. Which answer is completely accurate?",
      choices: [
        "Congress signs treaties to check the President, the President interprets laws to check Congress, and courts write budgets to check the Senate so one branch dominates.",
        "The President vetoes bills, Congress confirms nominees and overrides vetoes, and courts use judicial review — preventing unchecked power.",
        "The Supreme Court vetoes bills before debate, Congress appoints Cabinet officers directly, and the President overturns Supreme Court verdicts to speed up lawmaking.",
      ],
      correct: 1,
      rubric: {
        what: "giving concrete checks by each of the three federal branches and explaining why power is divided",
        notYet: "Assigns constitutional powers to a different branch than the Constitution specifies or lists checks for only one branch without explaining power-sharing.",
        partly: "Gives accurate checks for two branches or omits the constitutional rationale for dividing and balancing authority.",
        yes: "Provides an accurate, real check exercised by the legislative, executive, and judicial branches and explains how mutual limits prevent concentrated power.",
      },
    },
  },

  "aivo.social-studies.7.credit-balance-cost": {
    materials: "monthly credit statement worksheet, calculator, and APR-to-monthly-rate conversion card",
    stimulus:
      "Three-Month Credit Card Balance Ledger — $1,000.00 Unpaid Balance at 24% APR (No New Charges or Payments)\n• Step 1 (Monthly Periodic Rate): 24% APR / 12 months = 2.0% per month (0.02).\n• Month 1: $1,000.00 x 0.02 = $20.00 interest -> Ending Balance = $1,020.00\n• Month 2: $1,020.00 x 0.02 = $20.40 interest -> Ending Balance = $1,040.40\n• Month 3: $1,040.40 x 0.02 = $20.81 interest -> Ending Balance = $1,061.21\n• Three-Month Interest Cost: $20.00 + $20.40 + $20.81 = $61.21 (note: compounding adds $1.21 above simple $20 x 3 = $60.00).",
    teach:
      "When you pay a credit card statement in full by its due date, you owe zero interest — but carrying an unpaid balance across months triggers monthly compounding charges that grow larger every billing cycle. First, convert the card's Annual Percentage Rate (APR) into a monthly rate by dividing by 12: a 24% APR equals 2.0% each month. On a $1,000.00 carried balance with no payments, Month 1 adds $20.00, raising the balance to $1,020.00; Month 2 charges 2.0% on $1,020.00 ($20.40) to reach $1,040.40; and Month 3 charges 2.0% on $1,040.40 ($20.81) to finish at $1,061.21. Computing month by month reveals both the true dollar cost ($61.21 in just three months) and why interest starts earning interest on itself.",
    guided: {
      prompt: "Look at Month 2 and Month 3 in the $1,000.00 balance ledger at 24% APR. Why does Month 3 add $20.81 in interest instead of repeating Month 1's $20.00 charge?",
      choices: [
        "The card issuer automatically raised the annual percentage rate from 24% to 25% at the start of the third billing cycle.",
        "Each new month's 2.0% interest applies to the updated balance that already includes earlier months' unpaid interest.",
        "Credit card companies legally add a flat $0.40 late surcharge every month even when interest is calculated simply.",
      ],
      correct: 1,
      hint: "Check what dollar amount Month 3 multiplies by 0.02: it is $1,040.40 rather than the starting $1,000.00.",
    },
    practice: {
      prompt: "A cardholder carries a $500.00 balance for three months on a credit card charging 24% APR (2.0% per month, compounded monthly) with no new purchases and no payments. What is the exact ending balance and total three-month interest cost?",
      choices: [
        "Ending balance of $530.00 with $30.00 in interest, because 2.0% applies strictly to the initial $500.00 principal each month.",
        "Ending balance of $860.00 with $360.00 in interest, because the 24% APR is charged in full during every single month.",
        "Ending balance of $530.60 with $30.60 in interest ($10.00 in Month 1, $10.20 in Month 2, and $10.40 in Month 3).",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each calculation step for a $1,000.00 balance carried three months at 24% APR (no payments) to its exact value.",
      pairs: [
        ["Monthly periodic interest rate (24% APR divided by 12)", "2.0% per month"],
        ["Balance after Month 1 ($1,000.00 + $20.00 interest)", "$1,020.00"],
        ["Balance after Month 2 ($1,020.00 + $20.40 interest)", "$1,040.40"],
        ["Total three-month compounded interest cost ($1,061.21 - $1,000.00)", "$61.21"],
      ],
    },
    check: {
      prompt: "Maya carries an $800.00 car-repair balance for three months at 18% APR (1.5% per month, compounded monthly) with no payments or new charges. How much total interest accumulates over those three months?",
      choices: [
        "$36.54 in interest ($12.00 + $12.18 + $12.36), bringing the balance to $836.54.",
        "$36.00 in interest ($12.00 each month), bringing the ending balance to $836.00.",
        "$432.00 in interest ($144.00 each month), bringing the ending balance to $1,232.00.",
      ],
      correct: 0,
    },
    reteach:
      "Always follow a three-step recipe when computing a three-month credit card balance cost. Step 1: Divide the annual APR by 12 to find the monthly decimal rate (for example, 18% / 12 = 1.5% = 0.015; 12% / 12 = 1.0% = 0.01). Step 2: Run three short rows — Month 1, Month 2, Month 3 — where each row multiplies the PREVIOUS ending balance by the monthly rate, rounds to the nearest cent, and adds that interest to create the new balance. Step 3: Subtract the starting balance from the Month 3 ending balance to see the exact three-month borrowing cost.",
    transfer: {
      setting: "Family appliance repair budget review",
      prompt: "A household puts a $2,000.00 refrigerator repair on a credit card charging 12% APR (1.0% per month, compounded monthly) and leaves the balance unpaid for three full months with no new charges. What is the ending balance after Month 3?",
      choices: [
        "$2,720.00, because 12% applies separately during Month 1, Month 2, and Month 3 on the $2,000.00 charge.",
        "$2,060.60 ($20.00 + $20.20 + $20.40 = $60.60 in compounded interest across the three billing cycles).",
        "$2,020.00, because credit cards charge interest only during the first month and waive interest during Months 2 and 3.",
      ],
      correct: 1,
    },
    show: {
      prompt: "A consumer-math benchmark asks you to compute the three-month cost of carrying a $1,500.00 balance at 24% APR (2.0% monthly, compounded monthly, no payments). Which breakdown gives the exact ending balance and total interest?",
      choices: [
        "Month 1 adds $360.00, Month 2 adds $446.40, and Month 3 adds $553.54, ending at $2,859.94 ($1,359.94 total interest).",
        "Month 1 adds $30.00, Month 2 adds $30.00, and Month 3 adds $30.00, ending at $1,590.00 ($90.00 total interest).",
        "Month 1 adds $30.00, Month 2 adds $30.60, and Month 3 adds $31.21, ending at $1,591.81 ($91.81 total interest).",
      ],
      correct: 2,
      rubric: {
        what: "computing a three-month carried credit card balance and total interest cost from a stated APR",
        notYet: "Applies the annual APR directly each month instead of dividing by 12, or adds unrounded figures without tracking monthly balances.",
        partly: "Converts APR to the monthly rate accurately, but calculates flat simple interest instead of compounding each month's updated balance.",
        yes: "Divides APR by 12, compounds interest accurately across all three monthly rows, and reports both the ending balance and total interest cost.",
      },
    },
  },

  "aivo.social-studies.7.debit-or-credit-when": {
    materials: "debit-vs-credit consumer protection comparison chart, four scenario decision cards, and justification frame",
    stimulus:
      "Payment Tool Comparison — Debit Card vs. Credit Card (Used Responsibly)\n• Debit Card (Linked Directly to Checking): Pulls cash immediately from your checking balance; cannot build revolving interest debt if overdraft is turned off; strong tool for sticking to a tight everyday cash budget; if fraudulent charges occur, your actual checking cash is missing while the bank investigates (and statutory liability rises if reported late).\n• Credit Card (Short-Term Credit Line Billed Monthly): Never touches your checking account at checkout; offers strong federal dispute and fraud protection ($50 statutory cap, typically $0 issuer liability) and handles hotel or car-rental security holds without freezing rent cash; builds credit history with zero interest ONLY when paid in full every month — carrying a balance triggers high APR costs.",
    teach:
      "Choosing between a debit card and a credit card is not about one card being universally better; it depends on matching the purchase risk and your own spending discipline to how each card actually works. A debit card withdraws money straight from your checking account right away, making it ideal for daily budget discipline, ATM cash access, or anyone who wants zero temptation to spend past available cash. A credit card borrows the issuer's money temporarily — making it stronger for online shopping, travel bookings, and hotel security holds because federal billing-dispute rights protect your checking cash from being drained during fraud investigations, provided you pay the statement in full every month to avoid high interest.",
    guided: {
      prompt: "Consult the Payment Tool Comparison table. Why do financial educators generally advise using a credit card (paid in full monthly) rather than a debit card when reserving a hotel room that places a $300 security hold?",
      choices: [
        "Hotels legally refuse to accept checking-account payments from customers under the age of thirty.",
        "Credit cards automatically waive the $300 hotel security deposit and erase any incidental room charges.",
        "A security hold on a credit card ties up unused credit limit instead of freezing $300 of actual checking cash needed for bills.",
      ],
      correct: 2,
      hint: "Compare what happens to your everyday checking balance during a hold or dispute on a debit card versus a credit card.",
    },
    practice: {
      prompt: "Devon has $180 in checking for groceries this week and knows he tends to overspend when he cannot see his balance drop immediately. Which card best fits his grocery trip, and why?",
      choices: [
        "A debit card (with overdraft protection off), because deducting each purchase immediately enforces his $180 cash budget without borrowing.",
        "A credit card carrying a 26% APR, because paying minimum balances over several months lowers the total price of weekly groceries.",
        "A credit card cash advance at the store ATM, because ATM advances carry zero fees and build savings interest automatically.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each real-world purchase scenario to the payment card (Debit or Credit paid in full) that best fits its risk and budget profile.",
      pairs: [
        ["Booking airline tickets and a hotel room requiring a refundable security hold", "Credit card (paid in full monthly)"],
        ["Ordering a refurbished tablet from an unfamiliar online merchant", "Credit card (paid in full monthly)"],
        ["Withdrawing $40 cash from your bank's ATM without triggering cash-advance fees", "Debit card"],
        ["Sticking strictly to a weekly $65 lunch and transit cap without borrowing", "Debit card"],
      ],
    },
    check: {
      prompt: "Sofia notices an unauthorized $420 electronics charge on her card statement. How does the immediate impact on her rent money differ depending on whether the fraud happened on a debit card versus a credit card?",
      choices: [
        "On a credit card, the $420 vanishes immediately from her checking account, whereas on a debit card the bank fronts the money automatically.",
        "On a debit card, $420 is already out of her checking account during the investigation; on a credit card, her checking cash stays untouched while disputed.",
        "There is zero difference in cash flow because both debit and credit cards withdraw funds thirty days after every store purchase.",
      ],
      correct: 1,
    },
    reteach:
      "Run a quick two-question test for every purchase scenario: (1) 'Could a hold, scam, or merchant dispute freeze money I need for rent or bills?' If yes — like online orders, travel bookings, or gas-pump/hotel holds — a credit card protects your checking cash, as long as you pay the full statement balance on time. (2) 'Do I need cash from an ATM or strict live guardrails so I never spend beyond what is in my account today?' If yes — like daily coffee, groceries on a strict cash cap, or avoiding high-interest debt — a debit card fits better.",
    transfer: {
      setting: "First apartment move-in shopping",
      prompt: "Moving into her first apartment, Elena has $900 saved in checking. She needs $60 in cash from an ATM for a neighborhood moving helper and wants to order a $450 sofa online from a new furniture site (she will pay the bill immediately from her $900). Which pairing matches both needs best?",
      choices: [
        "Use a credit card for the $60 ATM cash advance to avoid bank fees, and use a debit card for the unfamiliar online furniture site.",
        "Use a credit card for both the ATM cash withdrawal and the sofa order while paying only $25 per month to preserve checking funds.",
        "Use a debit card at her bank's ATM for the $60 cash, and use a credit card paid in full for the $450 online sofa for dispute protection.",
      ],
      correct: 2,
    },
    show: {
      prompt: "A personal-finance case asks you to choose and justify debit versus credit across two situations: (A) an online laptop purchase from a small retailer and (B) daily snack spending for a teen working to avoid overspending. Which justification is sound for both?",
      choices: [
        "Use credit (paid in full) for the online laptop to gain stronger fraud/dispute protection, and debit for daily snacks to stay strictly inside checking cash.",
        "Use debit for the online laptop so checking cash covers disputes instantly, and credit for daily snacks because revolving interest strengthens budgets.",
        "Use debit for both situations because federal law denies fraud protection on all credit card purchases made through online websites.",
      ],
      correct: 0,
      rubric: {
        what: "deciding between debit and credit across purchase scenarios with clear risk and budget justifications",
        notYet: "Picks one card for every scenario without linking the choice to fraud protection, security holds, cash-advance fees, or debt risk.",
        partly: "Chooses the right card for both scenarios, but gives a clear justification for only one of the two decisions.",
        yes: "Selects the appropriate card for each scenario and defends each call using concrete mechanisms such as dispute protection, holds, fees, or spending guardrails.",
      },
    },
  },

  "aivo.social-studies.7.expansion-compare-1400s": {
    materials: "1400s Afro-Eurasian maritime and land expansion map, three-power comparison matrix, and primary chronicle excerpts",
    stimulus:
      "Comparative Expansion Matrix — Three Powers in the 1400s\n• Ming China (1405–1433, then retrenchment): Emperor Yongle dispatched seven monumental treasure fleets led by Admiral Zheng He across the South China Sea and Indian Ocean to Calicut, Hormuz, and East Africa to project imperial prestige and enroll tributary partners. After 1433, court officials halted state voyages and curbed private overseas trade (haijin) to fund northern frontier defense against Mongol raids and domestic canal projects.\n• Ottoman Empire (1400s): Expanded primarily across contiguous Anatolian, Balkan, and Eastern Mediterranean territories — capturing Constantinople in 1453 under Mehmed II — to control crossroads between Europe and Asia, levy customs tariffs on overland Silk Road luxuries, and project galley naval power in the Mediterranean and Black Seas.\n• Kingdom of Portugal (1415–1498): Perched on Europe's Atlantic rim and priced out of overland spice routes by Ottoman and Venetian intermediaries, Portugal invested in caravels, navigational charts, and phased West African voyages — rounding the Cape of Good Hope (Bartolomeu Dias, 1488) and reaching India (Vasco da Gama, 1498) to build fortified coastal trading posts (feitorias).",
    teach:
      "In the fifteenth century, Ming China, the Ottoman Empire, and Portugal all faced choices about outward expansion, yet geography, finances, and strategic goals led each state down a dramatically different path. Ming China initially commanded the world's largest oceangoing fleets under Admiral Zheng He to showcase imperial majesty and collect diplomatic tribute across the Indian Ocean — before court leaders chose after 1433 to pull back from overseas voyages and focus tax revenues on defending the northern steppe frontier. Meanwhile, the Ottoman Empire expanded outward by land and eastern seas, taking Constantinople in 1453 to sit directly astride lucrative Afro-Eurasian trade corridors and collect customs duties. Portugal, small and geographically blocked from eastern overland access, bet heavily on Atlantic shipbuilding and African coastal exploration to bypass middlemen and claim direct sea routes to Asian spices and gold.",
    guided: {
      prompt: "Using the Comparative Expansion Matrix, why did Portugal invest heavily in Atlantic caravels and West African sea routes in the 1400s while the Ottoman Empire prioritized land and eastern Mediterranean expansion?",
      choices: [
        "Portugal sought a direct oceanic bypass around Ottoman and Venetian intermediaries, whereas the Ottomans already controlled key overland crossroads.",
        "Portugal had no access to timber for land armies, whereas the Ottoman Empire lacked any ports on the Mediterranean or Black Seas.",
        "Portugal wanted to conquer Ming China's inland canals, whereas the Ottomans signed a 1453 treaty abandoning all Mediterranean commerce.",
      ],
      correct: 0,
      hint: "Compare each power's geographic position relative to existing Silk Road and spice-trade middlemen in the matrix.",
    },
    practice: {
      prompt: "A student claims, 'Ming China stopped sending fleets into the Indian Ocean after 1433 because Chinese shipbuilders lacked the technology to sail past Southeast Asia.' Which evidence from the 1400s directly refutes that claim?",
      choices: [
        "Portuguese caravels captured Ming shipyards in 1420 and removed all compasses from Chinese coastal cities.",
        "Ottoman galleys blockaded the South China Sea in 1433, physically preventing Ming ships from leaving harbor.",
        "Zheng He's massive fleets had already sailed to India, Arabia, and East Africa; Ming officials halted voyages to shift funds to northern frontier defense.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each fifteenth-century expansion choice or milestone to the power that pursued it.",
      pairs: [
        ["Launching seven giant Indian Ocean tribute fleets under Zheng He before halting state voyages in 1433", "Ming China"],
        ["Capturing Constantinople in 1453 and taxing overland and eastern Mediterranean trade corridors", "Ottoman Empire"],
        ["Sailing caravels down the West African coast and rounding the Cape of Good Hope in 1488", "Kingdom of Portugal"],
        ["Redirecting imperial budgets from overseas voyages toward northern frontier walls and internal canals", "Ming China"],
      ],
    },
    check: {
      prompt: "How did the primary goal of Zheng He's Ming voyages (1405–1433) differ from Portugal's late-1400s voyages along Africa toward India?",
      choices: [
        "Zheng He's expeditions aimed to colonize permanent European farming settlements, while Portugal sought only ceremonial tribute gifts.",
        "Ming fleets prioritized diplomatic prestige and tributary relationships without seizing permanent overseas colonies, whereas Portugal sought fortified trading monopolies.",
        "Both Ming China and Portugal refused to conduct any trade in Indian Ocean ports, focusing exclusively on mapping Arctic sea lanes.",
      ],
      correct: 1,
    },
    reteach:
      "Remember the three 1400s powers with three directional verbs: Ming China = Showcased, then Pivoted Inward; Ottoman Empire = Consolidated the Crossroads; Portugal = Sailed Around the Middlemen. Ming China proved it had unmatched maritime reach with Zheng He (1405–1433), then made a budget choice to guard its northern border instead. The Ottomans took Constantinople (1453) and profited by ruling the land-and-sea hinge between Asia and Europe. Portugal sat on the Atlantic edge, so its only path to West African gold and Asian spices was building agile ships to round Africa.",
    transfer: {
      setting: "Global history documentary storyboard",
      prompt: "A documentary team is filming a 1490 scene explaining why European spice prices rose after the Ottoman conquest of Constantinople and how Lisbon responded. Which script note keeps the three powers' roles historically accurate?",
      choices: [
        "Show Ottoman customs control raising overland costs, Portuguese navigators rounding southern Africa by sea, and Ming China already retired from Indian Ocean state fleets.",
        "Show Ming treasure fleets racing Portuguese caravels around the Cape of Good Hope in 1490 while Ottoman fleets abandoned Constantinople for the Atlantic.",
        "Show Portugal signing an overland Silk Road union with the Ottomans in 1490 while Ming China conquered Mediterranean ports with tributary galleys.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which comparative thesis accurately contrasts the overseas expansion choices of Ming China, the Ottoman Empire, and Portugal during the 1400s?",
      choices: [
        "Ming China colonized West Africa permanently, the Ottoman Empire isolated itself behind inland walls with no navy, and Portugal dismantled its ships after 1433.",
        "All three empires pursued identical trans-Atlantic colonial conquests in the 1400s after abandoning Indian Ocean and Mediterranean commerce completely.",
        "Ming China launched prestige voyages then pivoted to land defense, the Ottomans expanded across Afro-Eurasian crossroads, and Portugal built Atlantic sea routes around intermediaries.",
      ],
      correct: 2,
      rubric: {
        what: "comparing the 1400s outward expansion goals and methods of Ming China, the Ottoman Empire, and Portugal",
        notYet: "Treats all three powers as having identical expansion strategies or confuses which power halted state voyages versus rounded Africa.",
        partly: "Accurately characterizes two of the three powers, but omits either the third power's motive or how its method differed.",
        yes: "Clearly contrasts Ming China's prestige voyages and retrenchment, Ottoman land/eastern-sea crossroads control, and Portugal's Atlantic maritime bypass.",
      },
    },
  },

  "aivo.social-studies.7.find-market-price": {
    materials: "supply-and-demand schedule cards, dry-erase coordinate grid, and shift-arrow strips",
    stimulus:
      "Weekly Supply & Demand Schedule — Local Farmers' Market Strawberry Baskets\n• Price $2: Quantity Demanded (Qd) = 180 baskets | Quantity Supplied (Qs) = 40 baskets\n• Price $4: Quantity Demanded (Qd) = 140 baskets | Quantity Supplied (Qs) = 80 baskets\n• Price $6: Quantity Demanded (Qd) = 100 baskets | Quantity Supplied (Qs) = 100 baskets\n• Price $8: Quantity Demanded (Qd) = 60 baskets | Quantity Supplied (Qs) = 120 baskets\n• Price $10: Quantity Demanded (Qd) = 20 baskets | Quantity Supplied (Qs) = 140 baskets",
    teach:
      "A supply and demand schedule lets you locate the market-clearing (equilibrium) price without guessing: scan down the rows until Quantity Demanded equals Quantity Supplied. In the Saturday strawberry market table, buyers want 100 baskets and growers bring 100 baskets at $6 — so $6 is the market-clearing price where no baskets sit unsold and no buyers walk away empty-handed. At $4, buyers want 140 baskets while growers bring only 80, creating a 60-basket shortage that pushes prices upward; at $8, growers bring 120 while buyers want 60, leaving a 60-basket surplus that pushes prices down. When an outside event shifts one entire column — like a sudden frost shrinking supply at every price, or a festival boosting demand at every price — you adjust that column and locate the brand-new row where Qd equals Qs.",
    guided: {
      prompt: "Scan the Strawberry Baskets schedule in the stimulus. What happens if sellers try to charge $8 per basket before any shift occurs?",
      choices: [
        "A 60-basket shortage develops because shoppers want 120 baskets while farmers bring only 60 baskets.",
        "A 60-basket surplus develops (Qs = 120 vs. Qd = 60), pressuring sellers to lower prices toward $6.",
        "The market clears cleanly because $8 sits right between the $6 midpoint and the $10 maximum price.",
      ],
      correct: 1,
      hint: "Compare Quantity Supplied (120) against Quantity Demanded (60) on the $8 row to see whether sellers have extra baskets left over.",
    },
    practice: {
      prompt: "A summer street festival comes to town and boosts strawberry demand by +60 baskets at every single price in the stimulus table (while supply stays unchanged). What is the new market-clearing price and equilibrium quantity?",
      choices: [
        "Price rises to $8 per basket, where new Quantity Demanded (60 + 60 = 120) equals Quantity Supplied (120).",
        "Price drops to $4 per basket, where Quantity Demanded falls to 80 baskets to match grower supply.",
        "Price stays fixed at $6 per basket, while farmers automatically supply 160 baskets without needing a higher price.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each market condition or shift in the strawberry schedule (starting equilibrium: $6, 100 baskets) to its exact outcome.",
      pairs: [
        ["Price set at $2 (Qd = 180, Qs = 40)", "Shortage of 140 baskets; upward price pressure"],
        ["Price set at $10 (Qd = 20, Qs = 140)", "Surplus of 120 baskets; downward price pressure"],
        ["Late spring frost cuts Quantity Supplied by 60 at every price", "New clearing price rises to $8 (Q = 60)"],
        ["Bumper harvest raises Quantity Supplied by 60 at every price", "New clearing price falls to $4 (Q = 140)"],
      ],
    },
    check: {
      prompt: "Suppose a sudden hailstorm damages local berry farms, reducing Quantity Supplied by 60 baskets at every price in the original table while buyer demand stays unchanged. Where does the market clear now?",
      choices: [
        "At $4 per basket (Q = 20), because reduced farm output always forces prices lower so shoppers keep buying.",
        "At $6 per basket (Q = 40), because a supply drop lowers quantity sold without ever changing the equilibrium price.",
        "At $8 per basket (Q = 60), where reduced Quantity Supplied (120 - 60 = 60) matches Quantity Demanded (60).",
      ],
      correct: 2,
    },
    reteach:
      "Treat a supply-and-demand schedule like a balance scale with two steps. Step 1 (Find the Match): Look row by row for the price where Qd = Qs. If Qd > Qs, buyers outnumber goods (shortage -> price pushed UP). If Qs > Qd, goods sit unsold (surplus -> price pushed DOWN). Step 2 (Apply a Shift): When an event changes demand or supply at EVERY price, write the new numbers in that column first, then look for the new row where Qd = Qs. Demand up or Supply down -> equilibrium price rises; Demand down or Supply up -> equilibrium price falls.",
    transfer: {
      setting: "School spirit hoodie pre-order",
      prompt: "At a middle-school hoodie sale, equilibrium starts at $25 (90 hoodies). Then a cheaper screen-printing vendor lets the booster club increase Quantity Supplied by 30 hoodies at every price, while student demand stays the same. How will the market-clearing price and quantity sold move?",
      choices: [
        "The market-clearing price will rise above $25 while fewer hoodies are purchased overall.",
        "The market-clearing price will fall below $25 while the equilibrium quantity of hoodies sold increases.",
        "Both the market-clearing price and the equilibrium quantity sold will stay completely unchanged at $25 and 90.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Using the original strawberry schedule ($6 clearing price, Q = 100), suppose a nearby orchard slashes peach prices, causing shoppers to demand 60 fewer strawberry baskets at every price. Which statement correctly identifies both the original market-clearing rule and the post-shift equilibrium?",
      choices: [
        "Equilibrium occurs where Qd equals Qs ($6, Q = 100); after demand drops by 60 at every price, the new clearing price falls to $4 (Q = 80).",
        "Equilibrium occurs at the highest total sales row ($2, Q = 180); after demand drops by 60, the new clearing price rises to $8 (Q = 120).",
        "Equilibrium occurs where surplus is largest ($10, Q = 140); after demand drops by 60, the clearing price stays at $6 with a permanent surplus.",
      ],
      correct: 0,
      rubric: {
        what: "identifying market-clearing price from a schedule and predicting the new equilibrium after a supply or demand shift",
        notYet: "Picks a price with a surplus or shortage as equilibrium, or moves the equilibrium price in the opposite direction of a shift.",
        partly: "Finds the initial clearing price accurately, but miscalculates either the new price or the new quantity after the shift.",
        yes: "Locates equilibrium where Qd = Qs, adjusts the shifted schedule column accurately, and states the new market-clearing price and quantity.",
      },
    },
  },

  "aivo.social-studies.7.first-amendment-scenarios": {
    materials: "Five Freedoms First Amendment pocket chart, civic case-study cards, and one-sentence justification frame",
    stimulus:
      "The Five Freedoms of the First Amendment (Ratified 1791)\n• Religion: Bars government from establishing an official religion (Establishment Clause) and protects individuals' right to practice — or decline to practice — a faith peacefully (Free Exercise Clause).\n• Speech: Protects spoken, written, and symbolic expression of ideas and political criticism without government punishment (subject to narrow limits like true threats or incitement).\n• Press: Protects journalists, publishers, and independent news outlets from government censorship or prior restraint when reporting on public affairs.\n• Assembly: Protects citizens' right to gather peacefully in public spaces for rallies, marches, vigils, or community meetings.\n• Petition: Protects citizens' right to formally ask government officials to fix grievances or change policies via signed petitions, letters, or public testimony.",
    teach:
      "In just forty-five words, the First Amendment packs five distinct civic freedoms that work together to keep a constitutional democracy open and self-correcting: religion, speech, press, assembly, and petition. Each freedom plays a specific role in public life. Freedom of religion shields both personal conscience and church-state independence; freedom of speech covers spoken debate and symbolic protest; freedom of the press lets reporters investigate officials without government censorship; freedom of assembly lets people gather peacefully in parks or plazas; and the right to petition lets citizens formally submit signatures, letters, or requests asking lawmakers to address a public problem. Identifying which specific freedom fits a real scenario sharpens your civic analysis because the legal protection often hinges on the exact action taking place.",
    guided: {
      prompt: "Read the Five Freedoms reference in the stimulus. A neighborhood youth coalition collects 1,400 resident signatures requesting a crosswalk signal at a dangerous intersection and delivers the formal request to the city council. Which First Amendment freedom is primarily at work?",
      choices: [
        "Freedom of the press, because the coalition printed copies of a neighborhood map on paper flyers.",
        "Freedom of religion, because several volunteers met inside a community room before walking to city hall.",
        "Right to petition the government, because residents formally requested officials to remedy a public safety grievance.",
      ],
      correct: 2,
      hint: "Look closely at the exact civic action: collecting signatures and formally asking city officials to change a local policy.",
    },
    practice: {
      prompt: "An investigative reporter at a local weekly paper obtains public contracting records showing overbilling by a county agency, and a county commissioner threatens to shut down the paper's website before the story publishes. Which First Amendment protection directly bars that censorship?",
      choices: [
        "Right of peaceful assembly, because readers might gather outside county offices after reading the story.",
        "Freedom of the press, which shields journalists and news outlets from government prior restraint when reporting on public officials.",
        "Free Exercise of religion, which allows private citizens to hold personal moral beliefs about county spending.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each community scenario to the exact First Amendment freedom it primarily involves.",
      pairs: [
        ["Two hundred residents hold a peaceful Saturday candlelight vigil on the public courthouse lawn", "Freedom of assembly"],
        ["A seventh grader wears a black armband to quietly protest an environmental zoning bill", "Freedom of speech"],
        ["A town council stops a rule that required all residents to attend one official denominational service", "Freedom of religion"],
        ["An independent local newsroom publishes an audit of city water-pipe contracts without official approval", "Freedom of the press"],
      ],
    },
    check: {
      prompt: "How do the First Amendment's freedoms of assembly and petition differ when citizens organize around a public park renovation?",
      choices: [
        "Assembly protects gathering peacefully together in public to show support, while petition protects formally submitting requests or signatures to government officials.",
        "Assembly applies only to registered news reporters, while petition applies exclusively to members of Congress debating federal budgets.",
        "Assembly allows citizens to ignore city noise and safety rules indefinitely, while petition prohibits writing letters to elected mayors.",
      ],
      correct: 0,
    },
    reteach:
      "Use a quick five-verb anchor to separate the five First Amendment freedoms instantly: Religion = Worship (or decline to worship) freely without a state church; Speech = Express opinions through words or symbols; Press = Publish news and investigations without government pre-censorship; Assembly = Gather peacefully with others in public spaces; Petition = Ask officials formally (via signatures, letters, or testimony) to fix a problem. Match the main verb in any scenario to the exact freedom, then explain the link in one crisp sentence.",
    transfer: {
      setting: "Public library board dispute",
      prompt: "A town passes an ordinance banning residents from holding peaceful weekend rallies in the central public plaza after a group criticizes town transit cuts. Which First Amendment freedom is most directly challenged, and why?",
      choices: [
        "Freedom of the press, because residents had not yet printed an official newspaper edition before entering the plaza.",
        "Establishment of religion, because public plazas can be used only for municipal holiday ceremonies.",
        "Freedom of peaceful assembly (alongside speech), because government cannot ban peaceful public gatherings simply to silence criticism.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which pairing correctly identifies the primary First Amendment freedom and gives a clear one-sentence explanation for BOTH scenarios: (1) a town bars a minority faith from opening a house of worship, and (2) students submit 600 signed requests asking the school board to restore bus routes?",
      choices: [
        "Scenario 1 involves freedom of the press (protecting printed pamphlets), and Scenario 2 involves freedom of speech (banning all school board debates).",
        "Scenario 1 involves freedom of religion (protecting peaceful Free Exercise), and Scenario 2 involves the right to petition (formally asking officials to address a grievance).",
        "Scenario 1 involves freedom of assembly (requiring state-run churches), and Scenario 2 involves freedom of the press (requiring journalists to sign petitions).",
      ],
      correct: 1,
      rubric: {
        what: "matching civic scenarios to specific First Amendment freedoms with accurate one-sentence justifications",
        notYet: "Confuses distinct freedoms such as press, assembly, and petition, or leaves out why the selected freedom applies.",
        partly: "Identifies the right First Amendment freedom for one scenario, or names both freedoms without clearly tying each to the scenario's specific action.",
        yes: "Accurately names the exact First Amendment freedom for each scenario and explains the constitutional link concisely.",
      },
    },
  },

  "aivo.social-studies.7.geography-spread-barriers": {
    materials: "physical relief map of Afro-Eurasia (600–1500), corridor/barrier legend stickers, and route analysis chart",
    stimulus:
      "Medieval Physical Geography & Movement Table (c. 600–1500)\n• Eurasian Steppe (Mongolia to Hungary): Vast flat grassland belt supporting horse herds -> acted as a high-mobility corridor for mounted messengers (Mongol yam relay system), overland caravans, and steppe-borne pathogens.\n• Seas & Monsoon Lanes (Mediterranean Sea & Indian Ocean): Open sea lanes and predictable seasonal monsoon winds -> carried heavy bulk cargoes (grain, timber, ceramics, spices) far more cheaply than pack animals, while also transmitting rats, fleas, and disease swiftly between port cities.\n• High Mountains & Hyper-Arid Deserts (Himalayas, Pamirs, Alps, Sahara): Steep elevation, snowbound passes, or waterless stretches -> blocked mass wagon transport, funneled travel through narrow passes or oasis chains, raised shipping costs, and favored compact high-value goods (silk, gold, salt, manuscripts).",
    teach:
      "In the medieval world, before paved highways or aircraft, physical terrain acted as both an open door and a locked gate for commerce, armies, ideas, and disease. Vast open corridors like the Eurasian Steppe allowed mounted riders and Mongol postal relays to cross thousands of miles of grassland, while sea lanes across the Mediterranean and the Indian Ocean's predictable seasonal monsoons moved bulky cargoes like porcelain, timber, and grain efficiently from harbor to harbor. Yet those same corridors carried hidden risks — shipping ports and caravan stations spread the Black Death along the exact paths merchants used. By contrast, formidable mountain chains such as the Himalayas and Pamirs or hyper-arid stretches of the Sahara slowed movement, forced travelers onto narrow passes or oasis chains, and restricted overland trade largely to lightweight, high-value luxuries.",
    guided: {
      prompt: "Consult the Medieval Physical Geography table. Why did Indian Ocean merchant ships carry heavy porcelain, timber, and grain while overland caravans crossing the Pamir Mountains mainly carried lightweight silk, spices, and gems?",
      choices: [
        "Ships riding seasonal monsoon winds hauled bulky weight cheaply across open water, whereas steep mountain passes made heavy loads prohibitively expensive.",
        "Medieval Indian Ocean rulers banned silk from all ships, while Pamir mountain kingdoms required every traveler to carry only stone jars.",
        "Seasonal monsoons blew strictly over the Himalayas, preventing pack animals from carrying anything heavier than copper coins.",
      ],
      correct: 0,
      hint: "Compare how seas versus high mountains affected transport costs and cargo weight in rows two and three of the table.",
    },
    practice: {
      prompt: "Between 1206 and 1350, Mongol rulers linked China to Eastern Europe through the yam relay network of horse stations while also inadvertently speeding the westward movement of Yersinia pestis. Which geographic feature most directly enabled both developments?",
      choices: [
        "The glacier-covered peaks of the Himalayan range, which provided flat pasture for large horse relays year-round.",
        "The continuous grassland corridor of the Eurasian Steppe, which sustained horses and rapid overland riders across the continent.",
        "The dense mangrove swamps of the West African coast, which connected Beijing directly to Venice by canoe.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Classify each medieval landform or body of water by how it primarily shaped movement of goods, people, and disease.",
      pairs: [
        ["Indian Ocean seasonal monsoon winds linking East Africa, Arabia, and India", "Corridor accelerating bulk maritime trade and port contact"],
        ["Eurasian Steppe grasslands stretching from Mongolia toward the Black Sea", "Corridor enabling mounted armies, relays, and overland diffusion"],
        ["Himalayan and Pamir mountain ranges bordering South and Central Asia", "Barrier funneling travel into narrow, costly high passes"],
        ["Hyper-arid Sahara interior outside established oasis chains", "Barrier requiring specialized camel caravans and water planning"],
      ],
    },
    check: {
      prompt: "During the medieval period, how did the Alps affect movement between northern Italian city-states and German towns across the mountains?",
      choices: [
        "The Alps completely sealed off Italy so zero goods, pilgrims, or ideas crossed into central Europe until modern airplanes.",
        "The Alps offered a wide, flat prairie road where fleets of river barges traveled year-round without weather delays.",
        "The Alps acted as a seasonal barrier that concentrated trade through specific passes like the Brenner Pass, raising transport time and cost.",
      ],
      correct: 2,
    },
    reteach:
      "When reading a medieval map, ask two geographic questions about every feature: 'Does this terrain lower friction or raise friction?' Seas with predictable winds (Mediterranean, Indian Ocean) and open grasslands (Eurasian Steppe) lowered friction — speeding ships, mounted riders, bulk goods, cultural exchange, and unfortunately port-to-port epidemics. High mountain walls (Himalayas, Pamirs, Alps) and waterless deserts (Sahara, Taklamakan) raised friction — slowing movement, shrinking travel to narrow passes or oasis routes, and limiting cargo to compact luxury goods.",
    transfer: {
      setting: "Museum Silk Road exhibit planning",
      prompt: "A museum curator wants to explain why medieval Indian Ocean ports like Calicut and Kilwa developed diverse multi-lingual merchant quarters earlier than landlocked Himalayan valleys. Which geographic explanation fits the evidence?",
      choices: [
        "Predictable monsoon sea lanes connected coastal harbors regularly across vast distances, whereas towering mountains isolated high valleys.",
        "Himalayan valleys sat directly on open monsoon sea currents, whereas Calicut and Kilwa were completely walled off by glaciers.",
        "Coastal ports prohibited all local farmers from settling nearby, whereas Himalayan valleys welcomed ships from both Egypt and China.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which historical analysis accurately explains how mountains, seas, and steppes shaped the movement of goods, people, and disease across the medieval world?",
      choices: [
        "Mountains sped bulk grain shipping and sea storms blocked all Indian Ocean travel, while the Eurasian Steppe completely stopped horse-based communication.",
        "Seas and steppes opened corridors that sped bulk commerce, mounted travel, and disease spread, while high mountains blocked or funneled routes into costly passes.",
        "Physical landforms had virtually no effect on medieval travel because every Afro-Eurasian kingdom maintained identical paved highways over mountains and deserts.",
      ],
      correct: 1,
      rubric: {
        what: "analyzing how medieval mountains, seas, and steppes accelerated or constrained the movement of goods, people, and disease",
        notYet: "Describes high mountains as low-cost bulk corridors or omits how terrain affected disease or movement.",
        partly: "Explains how one or two landforms affected trade, but leaves out the third feature or omits people and disease movement.",
        yes: "Accurately distinguishes corridors (seas, steppes) from barriers (high mountains/deserts) and connects them to goods, people, and disease diffusion.",
      },
    },
  },

  "aivo.social-studies.7.spread-trace-map": {
    materials: "annotated trans-Saharan & Silk Road diffusion map, carrier-role tokens, and route sequence cards",
    stimulus:
      "Mapped Diffusion Case — Trans-Saharan Trade & Spread of Islam into West Africa (c. 750–1500)\n• Northern Starting Hubs: Sijilmasa (Morocco) and Kairouan (Tunisia) — North African Berber and Arab Muslim merchants assembled camel caravans loaded with rock salt (mined at Taghaza), woven textiles, copperware, and Arabic books.\n• Desert Crossing & Sahel Entrepots: Caravans moved south across Sahara oasis stations to Sahel market cities along the Niger River bend — Koumbi Saleh (Ghana), Djenné, Timbuktu, and Gao (Mali and Songhai) — trading salt and manufactures for West African gold dust and kola nuts.\n• Cultural & Institutional Carriers: Muslim merchants, legal scholars (ulama), and Sufi teachers introduced Arabic script, Islamic commercial contract law, and madrasa learning (such as Sankore in Timbuktu), while West African rulers like Mali's Mansa Musa patronized mosques and blended Islamic scholarship with local traditions.",
    teach:
      "Religions and trade networks did not spread across medieval maps like abstract paint; specific human carriers moved them step by step along mapped corridors. Along the trans-Saharan network between 750 and 1500, North African Berber merchants guided camel caravans southward from hubs like Sijilmasa through salt-mining oases such as Taghaza into West African Sahel cities including Koumbi Saleh, Timbuktu, and Gao. Those caravans carried rock salt, textiles, and manuscripts south in exchange for West African gold — and because merchants relied on shared Islamic commercial law and Arabic literacy to write binding contracts across long distances, Islam took root first among urban traders and royal courts before flourishing in university mosques like Sankore in Timbuktu. Tracing a diffusion map always means identifying the starting region, the intermediate nodes, the direction of travel, and the people who carried goods and beliefs together.",
    guided: {
      prompt: "Trace the trans-Saharan sequence in the stimulus from north to south. Which chain correctly orders the hubs and explains what carried Islam into West African market cities?",
      choices: [
        "European Atlantic caravels sailed inland up the Sahara dunes from Lisbon to Taghaza, forcing Mali's farmers to abandon salt mining.",
        "Berber and North African Muslim camel caravans linked Sijilmasa and Taghaza to Sahel hubs like Timbuktu and Gao, bringing trade, Arabic literacy, and Islamic law.",
        "Chinese treasure fleets sailed westward from Chang'an directly across the Niger River to Koumbi Saleh carrying porcelain and Buddhist scrolls.",
      ],
      correct: 1,
      hint: "Check the three bullets in the stimulus for the northern starting cities, the desert oasis stop, the Sahel river hubs, and the merchants/scholars who traveled between them.",
    },
    practice: {
      prompt: "Why did West African kings in Ghana, Mali, and Songhai frequently adopt Arabic script and welcome Muslim jurists even while many rural villages kept local ancestral traditions?",
      choices: [
        "North African empires militarily annexed every rural village south of the Niger River by the year 800.",
        "West African rulers banned gold mining unless every rural resident relocated permanently to Morocco.",
        "Shared Arabic literacy and Islamic legal norms smoothed long-distance trade contracts, tax record-keeping, and diplomacy across the Sahara.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each mapped medieval network or node to the primary goods and cultural traditions carried along it.",
      pairs: [
        ["Sijilmasa -> Taghaza -> Timbuktu and Gao (Trans-Saharan routes)", "Salt, gold, Arabic literacy, and Islamic scholarship"],
        ["Chang'an -> Dunhuang -> Kashgar -> Samarkand (Overland Silk Road)", "Silk, papermaking, and Buddhist monastic traditions"],
        ["Oman & Gujarat -> Kilwa & Mombasa (Indian Ocean Swahili Coast)", "Monsoon trade, Islam, and Swahili coastal architecture"],
        ["Sankore Mosque and libraries in Timbuktu (Mali & Songhai)", "Center of Islamic jurisprudence, astronomy, and manuscripts"],
      ],
    },
    check: {
      prompt: "If you trace the overland Silk Road westward from Chang'an (China) across Central Asia toward the Mediterranean, which cultural diffusion pattern parallels the trans-Saharan spread of Islam?",
      choices: [
        "Merchants, pilgrims, and monks moved along connected oasis cities — carrying Buddhism and papermaking alongside silk and spices.",
        "Both networks spread solely through ocean battles without any participation from merchants, oasis towns, or scholars.",
        "Neither network crossed desert oases, because medieval caravans traveled strictly across forested European riverbanks.",
      ],
      correct: 0,
    },
    reteach:
      "When tracing any religion or trade network across a map, mark four concrete tags directly on your route: (1) Origin (where the movement starts, such as North African hubs like Sijilmasa for trans-Saharan Islam, or Chang'an for Silk Road exports), (2) Stepping-Stones (oases and junction cities like Taghaza -> Timbuktu -> Gao, or Dunhuang -> Kashgar -> Samarkand), (3) Goods Exchanged (salt for gold; silk for glass and horses), and (4) Human Carriers (merchants, scholars, pilgrims, and rulers who brought literacy, law, and faith alongside trade).",
    transfer: {
      setting: "World history interactive atlas caption",
      prompt: "An interactive atlas shows arrows curving from Arabia and Gujarat across the Indian Ocean to East African coastal towns like Kilwa and Lamu around 1100–1400. Which caption best explains how Islam and commerce spread together along those mapped arrows?",
      choices: [
        "Desert camel caravans crossed the Indian Ocean floor during droughts, replacing East African gold with European wheat.",
        "Monsoon-driven merchant ships connected Arab, Persian, and Indian ports with East African harbors, spreading trade goods, Islamic practice, and Swahili culture.",
        "Overland armies marched from Samarkand down the Nile cataracts to forbid East African towns from building stone harbors.",
      ],
      correct: 1,
    },
    show: {
      prompt: "A map-skills prompt asks you to trace the trans-Saharan spread of trade and Islam across West Africa and identify what carried it. Which response is geographically and historically accurate?",
      choices: [
        "Roman legions marched south from Britain across the Sahara to Djenné in 1400, replacing camel caravans with paved stone aqueducts.",
        "West African gold flowed strictly south into Antarctica while North African cities imported rice from the Niger Delta without using oases.",
        "Camel caravans led by Muslim merchants linked North African cities through salt oases like Taghaza to Sahel hubs like Timbuktu, spreading gold-salt commerce, Arabic literacy, and Islam.",
      ],
      correct: 2,
      rubric: {
        what: "tracing a medieval religion or trade network across mapped nodes and identifying its carriers",
        notYet: "Names inaccurate regions or directions, or omits the human carriers who moved trade goods and beliefs.",
        partly: "Identifies the general region and one good or belief traded, but skips mapped intermediate hubs or how merchants/scholars carried the network.",
        yes: "Accurately sequences origin, intermediate hubs, and destination on the map while explaining the goods and human carriers that drove diffusion.",
      },
    },
  },

  "aivo.social-studies.7.trade-winners-costs": {
    materials: "two-partner trade case brief, stakeholder gains-and-costs T-chart, and evidence chips",
    stimulus:
      "Trade Partnership Case — Riverland & Harboria Open Trade Agreement\n• Before Trade: Riverland's fertile plains produce wheat cheaply ($4/bushel) while its small workshops build bicycles expensively ($320/bike). Harboria's port factories build bicycles cheaply ($180/bike) while its rocky hills grow wheat expensively ($9/bushel).\n• After Removing Tariffs: Riverland exports wheat to Harboria at $6/bushel; Harboria exports bicycles to Riverland at $220/bike.\n• Observed Impacts:\n  – Consumers: Riverland shoppers save $100 per bicycle; Harboria households pay $3 less per bushel of wheat for bread.\n  – Expanding Industries: Riverland grain farms and Harboria bicycle factories hire 1,400 new workers combined.\n  – Contracting Industries: Three Riverland bicycle workshops close (350 workers lose jobs) and several Harboria hillside wheat farms shrink (280 workers need new jobs).",
    teach:
      "Voluntary trade between two partners almost always raises total combined wealth because each partner specializes in what it produces at lower opportunity cost — yet honest economic analysis never stops at total gains alone. Look closely at the Riverland–Harboria agreement: consumers in both regions win lower prices ($220 bikes in Riverland; $6 wheat in Harboria), and export producers expand payrolls. At the exact same time, real people bear concentrated adjustment costs: the 350 Riverland bicycle-workshop workers and 280 Harboria hillside wheat farmers lose sales to cheaper imports and face unemployment or retraining hurdles. Weighing a trade case accurately means naming both the broad winners and the specific groups carrying the costs.",
    guided: {
      prompt: "Review the Riverland and Harboria case brief. Which group inside Riverland gains from the open-trade agreement, and which group inside Riverland bears direct adjustment costs?",
      choices: [
        "Riverland bicycle workshop owners gain new exports, while Riverland wheat farmers lose all foreign buyers.",
        "Every single worker and business in Riverland loses income because Riverland pays $220 for imported bicycles.",
        "Riverland bicycle shoppers and exporting wheat farmers gain, while Riverland's 350 local bicycle-workshop workers face job losses.",
      ],
      correct: 2,
      hint: "Check Riverland's before-and-after prices and the bullet labeled Contracting Industries to see who expands and who shrinks inside Riverland.",
    },
    practice: {
      prompt: "In Harboria, why might hillside wheat farmers strongly oppose the trade deal even though Harboria's overall population saves money on bread and gains factory jobs?",
      choices: [
        "Their losses are heavily concentrated on their own farms and livelihoods, whereas the consumer savings on bread are spread thinly across millions of shoppers.",
        "Harboria wheat farmers prefer paying $320 for bicycles rather than exporting $220 bicycles from their own port factories.",
        "Open trade forces Harboria's wheat price up from $9 to $15 per bushel, making domestic wheat farming illegal.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each stakeholder in the Riverland–Harboria trade agreement as primarily gaining from the deal or bearing adjustment costs.",
      pairs: [
        ["Riverland families buying $220 imported bicycles instead of $320 domestic models", "Gains from trade"],
        ["Harboria port bicycle factories expanding payrolls to meet export demand", "Gains from trade"],
        ["350 workers at Riverland's high-cost bicycle workshops losing sales to imports", "Bears adjustment costs"],
        ["Harboria hillside wheat growers unable to compete with $6 imported wheat", "Bears adjustment costs"],
      ],
    },
    check: {
      prompt: "A city councillor argues that trade between Riverland and Harboria must be unfair because 'one country always wins and the other country always loses.' How does the case evidence correct that claim?",
      choices: [
        "It shows Riverland wins everything while Harboria loses everything because wheat is more valuable than bicycles.",
        "It shows BOTH countries contain winners (consumers and export industries) and specific groups bearing costs (import-competing workers).",
        "It proves neither country gains anything unless both countries close their borders and produce every good alone.",
      ],
      correct: 1,
    },
    reteach:
      "When evaluating any trade partnership, split your notebook page into four quick boxes instead of just 'Good' or 'Bad': Partner A Winners, Partner A Cost-Bearers, Partner B Winners, Partner B Cost-Bearers. Consumers usually land in the Winners box (lower prices, wider choices), along with workers in industries that export what their region produces efficiently. Workers and firms in industries competing directly against cheaper imports land in the Cost-Bearers box — which is why communities often pair trade agreements with job retraining or transition aid.",
    transfer: {
      setting: "Regional textile trade hearing",
      prompt: "Two neighboring states remove trade barriers so State X supplies low-cost solar panels while State Y supplies low-cost recycled aluminum frames. State X's small aluminum recyclers cut shifts, while solar installers and homeowners across both states save 20%. Which stakeholder summary is most balanced?",
      choices: [
        "Only State Y gains anything from the agreement because solar panels never benefit homeowners in State X.",
        "Everyone in both states loses money because lower prices on solar panels reduce total factory output everywhere.",
        "Homeowners, solar installers, State X panel makers, and State Y recyclers gain, while State X's higher-cost aluminum recyclers bear job-displacement costs.",
      ],
      correct: 2,
    },
    show: {
      prompt: "A seventh-grade economics panel asks you to audit the Riverland–Harboria wheat-and-bicycle trade case. Which evaluation accurately weighs both gains and costs across the two partners?",
      choices: [
        "Consumers in both regions gain lower prices and export sectors expand, while import-competing bicycle workers in Riverland and wheat growers in Harboria bear job losses.",
        "Riverland farmers and Harboria bicycle workers both lose their jobs, leaving only shipping clerks with benefits while retail prices rise in both regions.",
        "Both regions eliminate every job loss automatically because displaced wheat farmers immediately step into urban bicycle plants with zero retraining costs.",
      ],
      correct: 0,
      rubric: {
        what: "weighing benefits and adjustment costs of trade between two partners by identifying specific winners and cost-bearers",
        notYet: "Describes trade as purely beneficial with zero losers or claims one entire country loses while the other wins.",
        partly: "Names who gains from lower prices or exports, but leaves out the specific import-competing workers who bear adjustment costs.",
        yes: "Accurately identifies consumer and export-sector gains in both partner regions alongside concentrated job or income costs in import-competing industries.",
      },
    },
  },

  "aivo.social-studies.7.two-maps-one-conclusion": {
    materials: "transparent thematic map overlays (rainfall/water & population density), regional legend key, and claim-evidence strip",
    stimulus:
      "Two-Layer Thematic Map Overlay — Egypt & the Nile Basin (Modern Geographic Profile)\n• Map Layer A (Annual Precipitation & Surface Water): Nile River Valley & Delta = permanent freshwater river and irrigated floodplain despite <100 mm/yr rainfall; Western & Eastern Deserts = <50 mm/yr rainfall with rare isolated oases; Mediterranean Coast = 150–200 mm/yr.\n• Map Layer B (Human Population Density): Nile River Valley & Delta = >1,000 people/km² (roughly 95% of Egypt's population concentrated on ~4% of total land area); Western & Eastern Deserts = <5 people/km² except small oasis settlements; Suez & Mediterranean Ports = 200–500 people/km².",
    teach:
      "A single thematic map shows one geographic pattern — like annual rainfall or population density — but overlaying two aligned thematic maps of the same region lets geographers test how physical environment and human settlement interact. When you place Egypt's Surface Water & Rainfall map directly beneath its Population Density map, a striking spatial match jumps out: across a country where rainfall is under 100 millimeters almost everywhere, over 95% of residents live packed tightly along the permanent freshwater ribbon of the Nile Valley and Delta, while the hyper-arid deserts hold fewer than five people per square kilometer. Disciplined map-overlay reasoning also enforces an evidence boundary: state only conclusions supported by BOTH layers together, without inventing claims about minerals, languages, or politics that neither map displays.",
    guided: {
      prompt: "Overlay Map Layer A and Map Layer B for Egypt and the Nile Basin. Which settlement conclusion is directly supported by combining BOTH thematic maps?",
      choices: [
        "In an overwhelmingly arid region, human settlement clusters densely along permanent freshwater corridors like the Nile Valley and Delta.",
        "Egypt's population spreads evenly across the Western Desert because low rainfall attracts dense farming towns everywhere.",
        "Most Egyptians settle in the Eastern Desert mountains because annual rainfall there exceeds 2,000 millimeters per year.",
      ],
      correct: 0,
      hint: "Compare where Map Layer A shows permanent freshwater against where Map Layer B shows >1,000 people/km².",
    },
    practice: {
      prompt: "A student overlays Map Layer A (Water & Rainfall) and Map Layer B (Population Density) for Egypt and writes: 'The Nile Delta is crowded because ancient gold mines and high-speed railroads run through the Delta.' Why should a geographer reject that conclusion based on these two maps?",
      choices: [
        "Because Map Layer B proves that fewer than 5 people per square kilometer live anywhere inside the Nile Delta.",
        "Because neither map layer shows gold mines or railroads; the overlay only supports conclusions linking water availability and settlement density.",
        "Because geographers are never allowed to compare two thematic maps of the same country at the same scale.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Evaluate each claim made from the Egypt Water + Population Density map overlay as Supported by both maps, Contradicted by the maps, or Beyond what these two maps show.",
      pairs: [
        ["Roughly 95% of Egypt's population lives tightly along the permanent freshwater Nile Valley and Delta", "Supported by both maps"],
        ["Desert zones receiving under 50 mm of annual rainfall have densities below 5 people/km² outside oases", "Supported by both maps"],
        ["Population density is highest in the dry Western Desert interior far from the Nile", "Contradicted by the maps"],
        ["Cairo's textile factories pay higher hourly wages than factories in Mediterranean port cities", "Beyond what these two maps show"],
      ],
    },
    check: {
      prompt: "Imagine overlaying two thematic maps of China: Map 1 shows Elevation (western Tibetan Plateau >4,000 m; eastern river plains <500 m) and Map 2 shows Population Density (very sparse in the west; dense across eastern river plains). Which supported conclusion follows from the overlay?",
      choices: [
        "Most of China's population clusters on high-altitude mountain plateaus above 4,000 meters because flat plains are uninhabitable.",
        "Elevation and population density have zero spatial relationship because China's western plateau holds 90% of its cities.",
        "Human settlement concentrates heavily on lower-elevation eastern river plains while very high western plateaus remain sparsely populated.",
      ],
      correct: 2,
    },
    reteach:
      "Think of a two-map overlay like shining a flashlight through two clear transparencies stacked on top of each other. First, read Layer A's legend alone (where is water, flat land, or mild climate?). Second, read Layer B's legend alone (where do most people live?). Third, look at the overlapping hotspot and finish one evidence-bound sentence: 'Where Map A shows ___, Map B shows ___.' Finally, run a quick guard check: cut out any extra factor — like trade treaties, wages, or minerals — that does not appear in either map's legend.",
    transfer: {
      setting: "Regional water-planning council brief",
      prompt: "An urban planner overlays an Annual Rainfall map and a Population Density map of Australia. Layer 1 shows moist coastal bands in the southeast and east (>600 mm/yr) and an arid central interior (<250 mm/yr); Layer 2 shows dense cities along the southeast/east coast and very sparse settlement inland. Which conclusion is tightly supported by both layers?",
      choices: [
        "Australia's interior deserts contain the densest metropolitan corridors because low humidity keeps highway construction inexpensive.",
        "Population concentrates along the wetter eastern and southeastern coastal belts while the arid interior remains sparsely settled.",
        "Southeast coastal cities grew solely because Australia's federal constitution outlawed building residential neighborhoods inland.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Your geography team overlays Egypt's Water/Rainfall map with its Population Density map. Which written conclusion uses BOTH layers accurately without claiming unproven facts?",
      choices: [
        "Because rainfall is scarce across Egypt, roughly 95% of residents cluster densely (>1,000 people/km²) along the Nile's permanent freshwater valley and delta while arid deserts stay sparse (<5/km²).",
        "Egypt's deserts receive heavy coastal monsoons, allowing equal population density across the Western Desert, Eastern Desert, and Nile River Valley.",
        "Over 95% of Egyptians settle along the Nile solely because ancient laws taxed desert tourism and modern software firms built offices beside every oasis.",
      ],
      correct: 0,
      rubric: {
        what: "overlaying two thematic maps of the same region to state one evidence-supported settlement conclusion",
        notYet: "Misreads a map legend, contradicts the data, or states an opinion unrelated to the two map layers.",
        partly: "Accurately describes one map layer (such as rainfall or density alone), but does not combine both layers into a single spatial relationship.",
        yes: "Synthesizes specific patterns from both thematic map layers into one clear, bounded conclusion about where people settled.",
      },
    },
  },

  // =========================================================================
  // GRADE 8 SOCIAL STUDIES (13 skills)
  // =========================================================================

  "aivo.social-studies.8.civil-war-causes": {
    materials: "two-column primary-source corroboration sheet, 1854–1861 timeline strip, and quote-evidence highlighters",
    stimulus:
      "Primary-Source Pairing — Slavery's Expansion and Secession (1858–1860)\n• Source A — Abraham Lincoln, 'House Divided' Speech (Springfield, Illinois, June 16, 1858) [Source note: Public domain speech following the Kansas-Nebraska Act of 1854 and Dred Scott v. Sandford of 1857]: \"Either the opponents of slavery, will arrest the further spread of it, and place it where the public mind shall rest in the belief that it is in the course of ultimate extinction; or its advocates will push it forward, till it shall become alike lawful in all the States, old as well as new — North as well as South.\"\n• Source B — South Carolina Declaration of the Immediate Causes Which Induce and Justify the Secession of South Carolina from the Federal Union (December 24, 1860) [Source note: Public domain state convention ordinance adopted four days after secession]: \"A geographical line has been drawn across the Union, and all the States north of that line have united in the election of a man to the high office of President of the United States, whose opinions and purposes are hostile to slavery... He has declared that 'Government cannot endure permanently half slave, half free,' and that the public mind must rest in the belief that slavery is in the course of ultimate extinction.\"",
    teach:
      "By the late 1850s, the fiercest constitutional crisis in the United States centered on whether Congress could block the expansion of slavery into newly organized western territories. Following the Kansas-Nebraska Act (1854) and the Supreme Court's Dred Scott decision (1857), Abraham Lincoln warned in his 1858 'House Divided' speech that opponents of slavery must halt its spread so it would sit 'in the course of ultimate extinction' rather than expand nationwide. Two years later, when Lincoln won the 1860 presidential election on the Republican platform opposing slavery's territorial expansion, South Carolina's secession convention directly quoted Lincoln's own 'ultimate extinction' phrase as its primary reason for leaving the Union. Reading both primary sources side by side proves that disputes over slavery's western expansion — and the future political balance of free versus slave states — directly drove Southern secession.",
    guided: {
      prompt: "Compare Source A (Lincoln, 1858) and Source B (South Carolina, 1860) in the stimulus. How does South Carolina's convention connect Lincoln's position on slavery's spread directly to its decision to secede?",
      choices: [
        "South Carolina explicitly quotes Lincoln's 'ultimate extinction' speech, arguing that electing a president opposed to slavery's expansion threatens slavery's future inside the Union.",
        "South Carolina praises Lincoln's 1858 speech for protecting Southern cotton tariffs and states that secession was caused solely by disputes over railroad gauge widths.",
        "South Carolina argues that Northern states violated the Missouri Compromise by refusing to purchase Alaska from Russia in 1860.",
      ],
      correct: 0,
      hint: "Look at the direct quotation embedded inside Source B and match it to the exact phrase Lincoln spoke in Source A.",
    },
    practice: {
      prompt: "Why did conflicts over whether western territories like Kansas and Nebraska would allow slavery alarm Southern political leaders so deeply even before Congress proposed abolishing slavery in existing Southern states?",
      choices: [
        "Western territories contained the only deepwater seaports capable of exporting Southern cotton across the Atlantic Ocean.",
        "Federal law already required Southern states to free all enslaved people automatically if California joined the Union.",
        "Admitting new free states would permanently tip Senate and Electoral College majorities against slaveholding interests, threatening slavery long term.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each pre-Civil War event or primary source (1854–1860) to how it escalated the crisis over slavery's expansion.",
      pairs: [
        ["Kansas-Nebraska Act (1854) repealing the Missouri Compromise line via popular sovereignty", "Triggered violent clashes in 'Bleeding Kansas' over territorial slavery"],
        ["Dred Scott v. Sandford (1857) ruling Congress could not ban slavery in federal territories", "Invalidated compromise limits and deepened Northern antislavery opposition"],
        ["Lincoln's 1858 'House Divided' speech calling to halt slavery's further spread", "Defined the Republican containment stance quoted later by secessionists"],
        ["South Carolina's December 1860 Declaration of Immediate Causes", "Cited Northern hostility to slavery and Lincoln's election to justify secession"],
      ],
    },
    check: {
      prompt: "A classmate insists, 'Southern states in 1860 never mentioned slavery in their official secession documents; they only talked about shipping regulations.' Which primary-source evidence directly refutes that claim?",
      choices: [
        "Lincoln's 1858 speech never mentioned slavery anywhere in Illinois because Republicans focused exclusively on western postal roads.",
        "South Carolina's own December 1860 Declaration explicitly names Northern hostility to slavery and Lincoln's opposition to its spread as immediate causes of secession.",
        "The Supreme Court's 1857 Dred Scott ruling banned Southern state conventions from discussing tariffs or property rights.",
      ],
      correct: 1,
    },
    reteach:
      "Use a three-step corroboration bridge whenever two primary sources speak directly to each other. Step 1 (Source A — The Spark): Lincoln and the 1860 Republican platform vowed to stop slavery from expanding into western territories — not yet immediate abolition in the South, but containment placing slavery 'in the course of ultimate extinction.' Step 2 (The Stakes): Blocking new slave states meant Southern slaveholders would steadily lose veto power in the U.S. Senate. Step 3 (Source B — The Reaction): South Carolina's 1860 secession declaration literally quoted Lincoln's words back as proof that staying in the Union endangered slavery, launching the wave of secession that brought on the Civil War.",
    transfer: {
      setting: "Historical archive exhibit caption review",
      prompt: "An archive curator pairs the 1860 Republican Platform ('the normal condition of all the territory of the United States is that of freedom') with Mississippi's January 1861 secession declaration ('Our position is thoroughly identified with the institution of slavery'). Which exhibit caption synthesizes both sources accurately?",
      choices: [
        "Together, the two documents show that Northern efforts to block slavery in federal territories and Southern determination to safeguard slavery collided directly in 1860–1861.",
        "Together, the two documents demonstrate that both Northern Republicans and Mississippi secessionists agreed to expand slavery peacefully across western territories.",
        "Together, the two documents prove that western territorial debates had no connection to why Deep South states withdrew from the Union.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Using evidence from both Lincoln's 1858 speech and South Carolina's 1860 secession declaration, which historical explanation accurately connects disputes over slavery's expansion to secession?",
      choices: [
        "Both documents confirm that South Carolina seceded strictly over coastal lighthouse fees after Lincoln pledged to expand plantation slavery into Illinois and Kansas.",
        "Lincoln urged immediate war against England in 1858, prompting South Carolina to leave the Union in 1860 solely to preserve neutral Atlantic trade.",
        "Lincoln called to halt slavery's territorial spread toward 'ultimate extinction,' and South Carolina quoted that stance after the 1860 election to justify seceding to protect slavery.",
      ],
      correct: 2,
      rubric: {
        what: "connecting disputes over slavery's territorial expansion to secession using evidence from two primary sources",
        notYet: "Attributes secession exclusively to unrelated issues or summarizes only one source without linking slavery's expansion to secession.",
        partly: "Cites slavery as a cause of secession, but relies on general statements instead of connecting evidence from both primary sources.",
        yes: "Corroborates specific claims from both Lincoln's containment position and South Carolina's secession declaration to explain how territorial slavery disputes triggered secession.",
      },
    },
  },

  "aivo.social-studies.8.constitution-from-articles": {
    materials: "Articles-vs-Constitution side-by-side matrix, 1787 convention problem cards, and constitutional clause index",
    stimulus:
      "Constitutional Redesign Table — Articles of Confederation (1781–1789) vs. U.S. Constitution (1787)\n• Taxation Power: Articles = Congress could only request funds (requisitions) from states, leaving war debts unpaid | Constitution (Art. I, Sec. 8) = Congress directly levies and collects taxes, duties, and imposts.\n• Trade & Currency: Articles = Congress could not regulate interstate or foreign commerce; states taxed each other's goods and printed rival currencies | Constitution (Art. I, Sec. 8 & 10) = Congress regulates interstate and foreign commerce and coins uniform national money.\n• Enforcement & Courts: Articles = Single unicameral Congress with no independent executive or national judiciary; 9 of 13 states needed to pass major laws and 13 of 13 to amend | Constitution (Arts. I–III, V) = Bicameral Congress (simple majority), independent President to enforce laws, Supreme Court to settle federal/interstate disputes, and amendments by 2/3 Congress + 3/4 states.",
    teach:
      "After winning independence, the United States initially governed itself under the Articles of Confederation (1781–1789), which deliberately kept the central government weak out of fear of royal tyranny. Within five years, that weakness produced severe national paralysis: Congress could not collect taxes to pay Revolutionary War veterans, could not stop states from slapping competing tariffs on neighboring states' goods, and had neither a national executive nor federal courts to enforce treaties or respond to crises like Shays' Rebellion (1786–1787). Delegates at the 1787 Constitutional Convention engineered targeted structural fixes for each breakdown — granting Congress taxation and interstate commerce powers, establishing an executive branch and Supreme Court, and replacing unanimous amendment rules with a workable supermajority.",
    guided: {
      prompt: "Consult the Constitutional Redesign Table. Under the Articles of Confederation, New Jersey merchants complained that New York taxed New Jersey produce crossing the Hudson River. Which constitutional fix solved that exact weakness?",
      choices: [
        "Eliminating state governors altogether so the U.S. Senate appointed local town mayors across all thirteen states.",
        "Granting Congress power under the Commerce Clause to regulate interstate trade and barring states from levying rival interstate tariffs.",
        "Requiring a unanimous 13-of-13 state vote before any merchant could ship agricultural crops across a state river.",
      ],
      correct: 1,
      hint: "Look at the second row of the table labeled Trade & Currency to see how Article I, Sections 8 and 10 fixed competing state tariffs.",
    },
    practice: {
      prompt: "In 1785, Congress owed millions in Revolutionary War bonds to soldiers and foreign allies like France, yet states sent less than one-quarter of the funds Congress requested. How did the 1787 Constitution fix this specific fiscal failure?",
      choices: [
        "Article I, Section 8 empowered Congress to lay and collect federal taxes and import duties directly instead of relying on voluntary state requisitions.",
        "The Constitution canceled all Revolutionary War debts permanently and prohibited Congress from borrowing or collecting revenue.",
        "The Constitution let the Supreme Court print separate state currencies whenever state legislatures declined to fund national armies.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Pair each structural weakness of the Articles of Confederation with the specific fix enacted in the U.S. Constitution.",
      pairs: [
        ["Congress could only request money from states and lacked authority to tax", "Article I, Section 8 direct federal taxing power"],
        ["States erected rival trade tariffs and issued conflicting paper currencies", "Commerce Clause and uniform national currency power"],
        ["No national executive existed to enforce federal laws or treaties", "Article II Presidency to execute federal law"],
        ["All 13 states had to agree unanimously to make even a small amendment", "Article V amendment path (2/3 Congress + 3/4 states)"],
      ],
    },
    check: {
      prompt: "Why did Shays' Rebellion (1786–1787) in western Massachusetts convince leaders such as George Washington and James Madison that merely tweaking the Articles of Confederation was not enough?",
      choices: [
        "It showed the federal army under the Articles was too large and aggressively taxed Massachusetts farmers without representation.",
        "It proved that the U.S. Supreme Court had too much authority over rural county courthouses in New England.",
        "It exposed that the Confederation Congress lacked taxation revenue and executive capacity to maintain national stability or aid states in crisis.",
      ],
      correct: 2,
    },
    reteach:
      "Line up the Articles-to-Constitution shift as four exact 'Broken Gear -> Replacement Part' pairs. Broken Gear 1: No federal taxing power (empty treasury) -> Fix: Article I, Section 8 federal taxation. Broken Gear 2: No interstate commerce control (state tariff wars) -> Fix: Commerce Clause + single national currency. Broken Gear 3: No President or federal courts (laws unenforceable, state disputes unsettled) -> Fix: Article II Executive + Article III Judiciary. Broken Gear 4: Unanimous 13/13 amendment lock -> Fix: Article V (2/3 Congress + 3/4 states). Whenever you answer a question on this topic, always pair the exact 1781 flaw with its matching 1787 fix.",
    transfer: {
      setting: "Interstate dispute simulation at 1787 convention",
      prompt: "Two neighboring states under the Articles of Confederation clash over fishing rights along a shared border river, and neither state accepts the other's county court verdict. Which new constitutional institution was specifically built to resolve disputes between states?",
      choices: [
        "A rotating committee of city mayors chosen by lottery whenever two states disagreed over river maps.",
        "An independent federal judiciary headed by the Supreme Court with jurisdiction over controversies between states.",
        "A permanent prohibition on fishing or commercial shipping along any river touching more than one state.",
      ],
      correct: 1,
    },
    show: {
      prompt: "An eighth-grade history essay prompt asks you to explain two concrete weaknesses of the Articles of Confederation and match each to its exact fix in the U.S. Constitution. Which response is completely accurate?",
      choices: [
        "Under the Articles, Congress could neither levy taxes nor regulate interstate commerce; the Constitution fixed both by granting Congress direct taxing power and Commerce Clause authority alongside executive and judicial branches.",
        "Under the Articles, an all-powerful President taxed states heavily and closed the Supreme Court; the Constitution fixed both by removing the presidency and requiring unanimous state consent for every tax bill.",
        "Under the Articles, Congress controlled all state schools and local roads; the Constitution fixed both by banning federal taxes and letting each state coin separate currencies.",
      ],
      correct: 0,
      rubric: {
        what: "explaining two weaknesses of the Articles of Confederation and matching each to its specific fix in the U.S. Constitution",
        notYet: "Describes the Articles as creating a strong national executive/tax power or does not match weaknesses to constitutional fixes.",
        partly: "Identifies two weaknesses of the Articles accurately, or pairs only one weakness with its corresponding constitutional solution.",
        yes: "Clearly explains two genuine structural flaws of the Articles and matches each to the exact institutional remedy built into the U.S. Constitution.",
      },
    },
  },

  "aivo.social-studies.8.credit-score-actions": {
    materials: "five-factor credit score pie chart, borrower habit sorting cards, and lender risk-pricing table",
    stimulus:
      "Standard Credit Score Breakdown & Lender Pricing Impact (300–850 Scale)\n• What Builds the Score: Payment History (~35% — paying every bill on time) | Credit Utilization / Amounts Owed (~30% — keeping balances well under 30% of credit limits) | Length of Credit History (~15% — age of oldest & average accounts) | New Credit (~10% — avoiding clusters of hard inquiries) | Credit Mix (~10% — managing installment & revolving accounts).\n• Sample 60-Month $15,000 Auto Loan Pricing by Score Tier:\n  – 760+ (Strong): ~6.0% APR -> $289.99/month ($2,399 total interest)\n  – 640 (Fair): ~11.5% APR -> $329.89/month ($4,793 total interest)\n  – 560 (Low): ~16.5% APR -> $368.77/month ($7,126 total interest)",
    teach:
      "A credit score is not a measure of how much money you earn or how much sits in savings; it is a statistical snapshot summarizing how reliably you have repaid borrowed money in the past. Roughly two-thirds of a standard score comes from just two habits: payment history (about 35% — paying on time every month) and credit utilization (about 30% — keeping credit card balances low relative to total limits, ideally under 30% and even better under 10%). Maintaining older well-managed accounts and avoiding sudden bursts of new credit applications raise a score over time, while missed payments, maxed-out cards, collections, and frequent hard credit applications pull it down. Lenders track scores closely to gauge default risk — and as the auto-loan table shows, a higher score can save thousands of dollars in interest on the exact same car.",
    guided: {
      prompt: "Look at the Standard Credit Score Breakdown in the stimulus. Which two borrowing habits together account for roughly 65% of a consumer's credit score?",
      choices: [
        "Weekly checking-account balance totals and whether the borrower works full-time in a salaried profession.",
        "The number of debit cards held in a wallet and how often cash is withdrawn from neighborhood ATMs.",
        "On-time monthly payment history (~35%) and credit utilization / amounts owed relative to credit limits (~30%).",
      ],
      correct: 2,
      hint: "Add the two largest percentage slices in the first bullet of the stimulus to see which two habits dominate a credit score.",
    },
    practice: {
      prompt: "Jordan has a $1,000 credit limit on his only credit card. Last month he charged $920 (92% utilization), missed the due date by 35 days, and applied for four store credit cards in the same week. How will lenders interpret his resulting lower credit score?",
      choices: [
        "Lenders will offer him a lower promotional APR automatically because frequent applications show enthusiasm for credit.",
        "Lenders will view him as a higher repayment risk and likely charge a much higher interest rate or decline new loan applications.",
        "Lenders will ignore all three habits because credit scores reflect only how much cash sits inside a checking account.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each financial action by whether it typically raises a credit score over time or lowers a credit score.",
      pairs: [
        ["Paying every credit card and installment loan bill on or before the due date each month", "Raises credit score"],
        ["Keeping monthly credit card balances below 10%–30% of available credit limits", "Raises credit score"],
        ["Paying a credit card bill 45 days late or letting an unpaid medical bill enter collections", "Lowers credit score"],
        ["Maxing out a card to 95% of its limit while applying for five new cards in two weeks", "Lowers credit score"],
      ],
    },
    check: {
      prompt: "Using the $15,000 auto-loan table in the stimulus, why does the borrower with a 560 score pay roughly $4,727 more in total interest ($7,126 vs. $2,399) than the borrower with a 760+ score for the exact same vehicle?",
      choices: [
        "Lenders price loans according to statistical default risk, charging a higher APR to offset the greater chance of late or missed payments.",
        "Federal banking rules require dealerships to raise the sticker price of the car itself by $5,000 for lower-score buyers.",
        "Borrowers with scores above 760 are legally excused from repaying the original $15,000 loan principal.",
      ],
      correct: 0,
    },
    reteach:
      "Sort credit-score actions into 'Green Lights' (build trust with lenders) and 'Red Flags' (signal repayment stress). Three Green Lights: (1) Pay on time every single cycle, (2) Keep card balances small compared to your credit limit (under 30%), and (3) Keep long-standing, no-fee accounts open in good standing while spacing out new applications. Three Red Flags: (1) Late or missed payments (30+ days), (2) Maxing out cards near 100% utilization, and (3) Submitting multiple rapid credit applications or defaulting into collections. Lenders track these signals because past repayment reliability predicts future default risk — directly determining approval and interest cost.",
    transfer: {
      setting: "Young adult apartment lease & car financing",
      prompt: "Two recent graduates earn the exact same $48,000 salary and apply for identical apartment leases and car loans. Taylor pays bills automatically on time and keeps card balances at 8% of limits; Sam pays several weeks late twice a year and keeps cards at 88% of limits. What real-world difference will they encounter?",
      choices: [
        "Both will receive identical loan rates and security deposits because lenders evaluate annual salary and ignore credit reports.",
        "Sam will receive a cheaper auto loan APR because carrying an 88% balance demonstrates active experience with debt.",
        "Taylor will qualify for lower interest rates and smoother lease approval, while Sam faces steeper borrowing costs or higher deposits.",
      ],
      correct: 2,
    },
    show: {
      prompt: "A personal-finance review asks you to list three actions that build a credit score, three that lower it, and explain why lenders care. Which summary covers all three requirements accurately?",
      choices: [
        "Closing your oldest card, maxing out limits, and paying late raise a score; paying early, saving cash, and using debit lower it; lenders track scores to count household savings.",
        "Paying on time, keeping utilization low, and maintaining older accounts raise a score; late payments, high utilization, and multiple rapid applications lower it; lenders track scores to measure repayment risk and set APRs.",
        "Checking your own credit report, earning overtime wages, and avoiding loans raise a score to 850 instantly; paying off loans early lowers it; lenders track scores only for tax reporting.",
      ],
      correct: 1,
      rubric: {
        what: "identifying actions that raise versus lower a credit score and explaining why lenders track credit scores",
        notYet: "Confuses income or debit use with credit-score factors, or reverses which habits raise versus lower a score.",
        partly: "Lists accurate score-raising and score-lowering habits, but omits why lenders use the score to assess default risk and price loans.",
        yes: "Accurately names three score-building habits, three score-lowering habits, and clearly connects credit scores to lender risk assessment and interest rates.",
      },
    },
  },

  "aivo.social-studies.8.federal-state-powers": {
    materials: "three-column federalism Venn mat (Federal / Shared / State), constitutional clause cards, and Tenth Amendment strip",
    stimulus:
      "Constitutional Division of Power — U.S. Federalism Chart\n• Federal (Enumerated) Powers — Article I, Sec. 8 & Art. II: Coin uniform currency, declare war and maintain armed forces, negotiate foreign treaties, regulate interstate and foreign commerce, operate the U.S. Postal Service, and set immigration/naturalization rules.\n• State (Reserved) Powers — Tenth Amendment (\"powers not delegated to the United States... are reserved to the States\"): Establish and run public K–12 school systems, issue driver's and marriage licenses, administer local and state elections, regulate strictly intrastate business, and oversee local policing and zoning.\n• Shared (Concurrent) Powers — Exercised by BOTH Federal and State Governments: Levy and collect taxes, borrow money, build and maintain roads/infrastructure, establish court systems, and make/enforce laws for public health and safety.",
    teach:
      "Federalism is the U.S. Constitution's vertical sharing of power between one national government and fifty state governments — separate from the horizontal checks among Congress, the President, and the courts. Under Article I, Section 8, the national government holds enumerated powers that require one unified nationwide rule, such as coining currency, negotiating foreign treaties, declaring war, and regulating interstate commerce. Under the Tenth Amendment, powers not delegated to the nation — like organizing public schools, issuing driver's licenses, and overseeing local zoning — remain reserved to the states so policies can reflect local needs. In the overlapping middle sit concurrent (shared) powers such as taxing, building highways, and operating courts, which both levels need to govern effectively.",
    guided: {
      prompt: "Consult the U.S. Federalism Chart in the stimulus. Why did the framers place coining money and negotiating foreign treaties in the Federal column while leaving driver's licenses and public school governance in the State column?",
      choices: [
        "Nationwide currency and foreign diplomacy require one uniform national policy, whereas local licensing and schooling fit state-level administration under the Tenth Amendment.",
        "The Constitution prohibited state governments from collecting taxes or running schools until Congress passed separate state budgets each year.",
        "The Tenth Amendment gave state governors sole authority to print state currencies and sign separate military treaties with foreign countries.",
      ],
      correct: 0,
      hint: "Compare the first bullet (enumerated national duties) with the second bullet (Tenth Amendment reserved state powers).",
    },
    practice: {
      prompt: "A resident pays federal income taxes to the IRS and state income or sales taxes to their state treasury, drives on both U.S. interstate highways and state routes, and can serve on either a county court jury or a federal district court jury. Which category of constitutional powers do taxation, roads, and courts represent?",
      choices: [
        "Exclusive federal enumerated powers reserved solely to Congress under Article I, Section 10.",
        "Concurrent (shared) powers exercised simultaneously by both the federal government and state governments.",
        "Reserved state-only powers that Congress is barred from exercising under the Tenth Amendment.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each government power into the Federal (Enumerated), State (Reserved), or Shared (Concurrent) column as divided by the U.S. Constitution.",
      pairs: [
        ["Coining U.S. currency and negotiating international trade treaties", "Federal (Enumerated) power"],
        ["Issuing driver's licenses and organizing public K–12 school curricula", "State (Reserved) power"],
        ["Collecting taxes and operating courts to enforce criminal and civil laws", "Shared (Concurrent) power"],
        ["Declaring war and maintaining the U.S. armed forces", "Federal (Enumerated) power"],
      ],
    },
    check: {
      prompt: "Suppose one state legislature passes a law attempting to print its own paper dollars and sign a separate defense treaty with a European nation. Why would federal courts immediately strike down that state statute?",
      choices: [
        "Because printing money and signing foreign treaties are shared concurrent powers that require unanimous approval from all fifty city councils.",
        "Because the Tenth Amendment reserves currency and foreign defense exclusively to county sheriffs rather than state legislatures.",
        "Because Article I, Section 10 explicitly bars states from coining money or entering foreign treaties, reserving those powers to the federal government.",
      ],
      correct: 2,
    },
    reteach:
      "Use a quick three-question test to place any government power in the right column. Question 1: 'Would fifty different versions of this create national chaos (like 50 currencies, 50 foreign treaties, or 50 declarations of war)?' -> Federal (Enumerated). Question 2: 'Is it everyday community governance not delegated to Congress (like driver's licenses, marriage certificates, or local school districts)?' -> State (Reserved under the 10th Amendment). Question 3: 'Do BOTH Washington, D.C. and your state capital need this power to function (like taxing, borrowing, building roads, and running courts)?' -> Shared (Concurrent).",
    transfer: {
      setting: "Statehouse town hall civic Q&A",
      prompt: "At a middle-school civic Q&A, a speaker asks why sixteen-year-olds in one state can get a restricted driver's license while another state requires waiting longer, yet a $20 bill works identically in all fifty states. Which constitutional explanation answers both halves?",
      choices: [
        "Driver's licensing is a reserved state power under the Tenth Amendment, whereas coining uniform currency is an enumerated federal power.",
        "Both driver's licenses and paper currency are controlled exclusively by local city councils without constitutional rules.",
        "Driver's licensing is an enumerated federal power set by Congress, whereas each state prints its own version of the $20 bill.",
      ],
      correct: 0,
    },
    show: {
      prompt: "An eighth-grade civics rubric asks you to sort six powers accurately across Federal, State, and Shared columns with constitutional backing. Which grouping places all six powers in the exact right columns?",
      choices: [
        "Federal: public schools, marriage licenses | State: coining money, declaring war | Shared: negotiating treaties, running the postal service.",
        "Federal: coining money, declaring war | State: public schools, driver's licenses | Shared: levying taxes, establishing courts.",
        "Federal: levying taxes, establishing courts | State: regulating interstate commerce, postal service | Shared: declaring war, issuing driver's licenses.",
      ],
      correct: 1,
      rubric: {
        what: "sorting government powers into federal, state, and shared columns with accurate constitutional justification",
        notYet: "Places core national powers like currency or war in the state column, or treats all six powers as exclusively federal.",
        partly: "Sorts most powers accurately across two columns, but misplaces concurrent powers like taxation or courts.",
        yes: "Accurately classifies all six powers into federal (enumerated), state (reserved/10th Amendment), and shared (concurrent) columns.",
      },
    },
  },

  "aivo.social-studies.8.landmark-case-effects": {
    materials: "Supreme Court three-part case brief template (Question / Ruling / Effect) and excerpt cards for Brown, Tinker, and Gideon",
    stimulus:
      "Supreme Court Case Brief — Brown v. Board of Education of Topeka (1954)\n• Constitutional Question: Does state-mandated racial segregation in public schools violate the Equal Protection Clause of the Fourteenth Amendment (even if physical buildings are claimed to be equal)?\n• Ruling & Reasoning (9–0, Chief Justice Earl Warren) [Source note: Public domain Supreme Court opinion, 347 U.S. 483 (1954)]: \"We conclude that, in the field of public education, the doctrine of 'separate but equal' has no place. Separate educational facilities are inherently unequal.\" Overturned Plessy v. Ferguson (1896) as applied to public schools.\n• Historical Effect: Ended the constitutional legitimacy of de jure (by-law) public school segregation nationwide, sparked federal desegregation enforcement crises (such as Little Rock Central High School in 1957), and energized broader Civil Rights Movement legal challenges against Jim Crow statutes.",
    teach:
      "Every landmark Supreme Court decision can be analyzed clearly using a three-part anatomy: (1) the Constitutional Question before the justices, (2) the Court's Ruling and constitutional reasoning, and (3) at least one concrete Effect on American law and daily life. In Brown v. Board of Education (1954), Black families in Kansas, South Carolina, Virginia, and Delaware challenged legally segregated public schools under the Fourteenth Amendment's Equal Protection Clause. A unanimous 9–0 Court led by Chief Justice Earl Warren ruled that 'separate educational facilities are inherently unequal,' striking down Plessy v. Ferguson's 1896 'separate but equal' doctrine in public schooling. Though full integration met fierce resistance and took years of organizing and federal enforcement, Brown stripped segregation by law of constitutional protection and propelled the broader Civil Rights Movement.",
    guided: {
      prompt: "Examine the Brown v. Board of Education case brief in the stimulus. Which constitutional clause formed the core of the legal question, and what earlier precedent did the Court reject in public education?",
      choices: [
        "The Second Amendment militia clause, overturning Marbury v. Madison's doctrine of federal judicial review.",
        "The Fourteenth Amendment's Equal Protection Clause, rejecting Plessy v. Ferguson's (1896) 'separate but equal' rule in public schools.",
        "The Tenth Amendment state-licensing clause, affirming that states could keep segregated schools whenever budgets matched.",
      ],
      correct: 1,
      hint: "Read the first two bullets of the case brief to find the exact constitutional amendment and the 1896 ruling Brown overturned.",
    },
    practice: {
      prompt: "Apply the three-part landmark-case anatomy to Tinker v. Des Moines Independent Community School District (1969), where students wore black armbands to protest the Vietnam War without disrupting classes. Which summary correctly pairs Question, Ruling, and Effect?",
      choices: [
        "Question: Can states tax school supplies? Ruling: Yes, under the Commerce Clause. Effect: All student political expression was prohibited inside public buildings.",
        "Question: Must schools provide free defense attorneys to students? Ruling: Yes, under the Sixth Amendment. Effect: School districts banned dress codes nationwide.",
        "Question: Does peaceful symbolic student protest fall under the First Amendment? Ruling: Yes, unless it causes substantial disruption. Effect: Protected non-disruptive student speech nationwide.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each component of Brown v. Board of Education (1954) to its exact role in a Supreme Court case brief.",
      pairs: [
        ["Whether state-mandated racial segregation in public schools violates the 14th Amendment's Equal Protection Clause", "Constitutional question"],
        ["Unanimous 9–0 decision holding that 'separate educational facilities are inherently unequal'", "Court ruling and reasoning"],
        ["Rejection of Plessy v. Ferguson's (1896) 'separate but equal' precedent in public schooling", "Court ruling and reasoning"],
        ["Federal desegregation orders (including Little Rock, 1957) and momentum for dismantling Jim Crow laws", "Lasting historical effect"],
      ],
    },
    check: {
      prompt: "Why do historians emphasize that Brown v. Board of Education (1954) was a turning point even though many Southern school districts remained segregated for over a decade afterward?",
      choices: [
        "It stripped legal segregation of constitutional sanction, giving civil rights advocates and federal courts binding precedent to challenge Jim Crow laws nationwide.",
        "It immediately closed every segregated school in the United States within forty-eight hours of the May 1954 announcement without opposition.",
        "It applied strictly to one elementary school in Topeka, Kansas, and had zero legal bearing on other states or public facilities.",
      ],
      correct: 0,
    },
    reteach:
      "Use the Q-R-E (Question -> Ruling -> Effect) frame to summarize any landmark Supreme Court case cleanly in three sentences. Q (Question): Name the constitutional text at stake — for Brown, the 14th Amendment's Equal Protection Clause; for Tinker, the 1st Amendment; for Gideon v. Wainwright (1963), the 6th Amendment right to counsel. R (Ruling): State how the Court decided and why (e.g., Brown ruled 9–0 that separate schools are inherently unequal). E (Effect): Identify one verifiable real-world change that followed (e.g., ending de jure school segregation and propelling federal civil rights enforcement — or establishing public defender offices after Gideon).",
    transfer: {
      setting: "Youth mock appellate court briefing",
      prompt: "A mock-court team must summarize Gideon v. Wainwright (1963), in which Clarence Earl Gideon was denied a court-appointed lawyer in a Florida felony trial because he could not afford one. Which Q-R-E summary is accurate?",
      choices: [
        "Question: Does the First Amendment protect courtroom press coverage? Ruling: No, 7–2. Effect: States closed criminal felony trials to newspapers.",
        "Question: Must states provide counsel to indigent felony defendants under the 6th Amendment? Ruling: Yes, 9–0. Effect: States expanded public defender offices.",
        "Question: Can federal courts review local state highway speed limits? Ruling: Yes, 6–3. Effect: Florida replaced county sheriffs with federal marshals.",
      ],
      correct: 1,
    },
    show: {
      prompt: "An eighth-grade civics assessment asks you to summarize Brown v. Board of Education (1954) by naming its constitutional question, its ruling, and one lasting effect. Which brief covers all three elements accurately?",
      choices: [
        "Question: Did public school dress codes violate the First Amendment? Ruling: 5–4 upholding segregation. Effect: Expanded Plessy v. Ferguson across northern high schools nationwide.",
        "Question: Could Congress abolish state property taxes for schools? Ruling: 9–0 allowing separate facilities if funding matched. Effect: Ended all federal involvement in public schooling.",
        "Question: Did segregated public schools violate 14th Amendment Equal Protection? Ruling: 9–0 separate is inherently unequal. Effect: Ended de jure school segregation and spurred civil rights.",
      ],
      correct: 2,
      rubric: {
        what: "summarizing a landmark Supreme Court case's constitutional question, ruling, and real-world effect",
        notYet: "Confuses the constitutional clause or reverses the Court's ruling, or omits two of the three required case-brief parts.",
        partly: "Accurately states two of the three parts (question, ruling, or effect), but leaves the third part vague or missing.",
        yes: "Clearly and accurately states the constitutional question, the Court's ruling/reasoning, and a grounded historical or legal effect.",
      },
    },
  },

  "aivo.social-studies.8.loan-total-cost": {
    materials: "two-offer auto-loan disclosure sheet, calculator, and monthly-vs-total repayment worksheet",
    stimulus:
      "Side-by-Side Used Car Loan Comparison — Borrowing $12,000.00 Principal\n• Offer A (Credit Union — Shorter Term, Lower APR): 6.0% APR for 36 months -> Monthly Payment = $365.06\n  Total Repayment = $365.06 x 36 = $13,142.16 | Total Interest Paid = $13,142.16 - $12,000.00 = $1,142.16\n• Offer B (Dealer Financing — Longer Term, Higher APR): 7.5% APR for 60 months -> Monthly Payment = $240.46\n  Total Repayment = $240.46 x 60 = $14,427.60 | Total Interest Paid = $14,427.60 - $12,000.00 = $2,427.60\n• Trade-Off Snapshot: Offer B lowers the monthly payment by $124.60/month, BUT adds $1,285.44 in extra total interest over the life of the loan.",
    teach:
      "Borrowers often make an expensive mistake by looking only at a loan's monthly payment instead of computing its total repayment across the entire term. To find the real price tag of an installment loan, multiply the monthly payment by the total number of months, then subtract the original principal to isolate total interest paid. In the $12,000 used-car example, Offer B looks tempting at $240.46 per month — $124.60 less each month than Offer A's $365.06 — yet stretching repayment to 60 months at 7.5% APR pushes total repayment to $14,427.60 ($2,427.60 in interest), costing $1,285.44 MORE than Offer A's $13,142.16. A smart financial decision checks BOTH numbers: total lifetime cost AND whether the monthly payment fits safely inside the household's realistic monthly budget.",
    guided: {
      prompt: "Review the $12,000.00 auto-loan comparison in the stimulus. How much more total interest does Offer B charge over 60 months compared with Offer A over 36 months?",
      choices: [
        "$124.60 more in total interest, because the monthly payment difference equals the entire lifetime cost gap.",
        "$180.00 more in total interest, because 7.5% minus 6.0% equals 1.5% of $12,000 charged once.",
        "$1,285.44 more in total interest ($2,427.60 under Offer B minus $1,142.16 under Offer A).",
      ],
      correct: 2,
      hint: "Subtract Offer A's total interest ($1,142.16) from Offer B's total interest ($2,427.60) — or subtract $13,142.16 from $14,427.60.",
    },
    practice: {
      prompt: "Elena is borrowing $8,000.00 for a reliable commuter hatchback and can comfortably afford up to $380 per month. Loan 1 is 6.0% APR for 24 months at $354.56/month; Loan 2 is 9.0% APR for 48 months at $199.08/month. What are the exact total repayments, and which pick is best defended for Elena?",
      choices: [
        "Loan 1 totals $8,509.44 ($509.44 interest) while Loan 2 totals $9,555.84 ($1,555.84 interest); Loan 1 fits her $380 budget and saves $1,046.40.",
        "Loan 1 totals $9,555.84 while Loan 2 totals $8,509.44; Loan 2 is cheaper overall because its monthly payment is $155.48 smaller.",
        "Both loans total exactly $8,000.00 in repayment, so Elena should pick Loan 2 simply to stretch her payments across four full years.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each figure from the $12,000 used-car comparison (Offer A: $365.06 x 36 vs. Offer B: $240.46 x 60) to what it measures.",
      pairs: [
        ["$13,142.16 ($365.06 x 36 months)", "Offer A total repayment"],
        ["$14,427.60 ($240.46 x 60 months)", "Offer B total repayment"],
        ["$1,142.16 ($13,142.16 - $12,000.00)", "Offer A total interest cost"],
        ["$1,285.44 ($2,427.60 - $1,142.16)", "Extra interest paid by choosing Offer B over Offer A"],
      ],
    },
    check: {
      prompt: "A bank offers two loans for $15,000.00 at the EXACT SAME 6.0% APR: Plan X runs 36 months at $456.33/month ($16,427.88 total), while Plan Y runs 60 months at $289.99/month ($17,399.40 total). Why does Plan Y cost $971.52 more even though the APR is identical?",
      choices: [
        "Because 60-month loans automatically charge double the stated APR during the final two years.",
        "Because unpaid principal sits longer over 60 months, accruing interest across twenty-four additional monthly cycles.",
        "Because Plan X waives the final six monthly payments automatically whenever the APR is 6.0%.",
      ],
      correct: 1,
    },
    reteach:
      "Always run a three-line calculator audit on any two loan offers before choosing. Line 1 (Total Paid): `Monthly Payment x Months`. Line 2 (Real Borrowing Cost): `Total Paid - Original Principal = Total Interest`. Line 3 (Budget Check + Defense): Compare the interest savings of the shorter/lower-APR loan against the monthly cash-flow room in your budget. If you can afford the shorter loan's monthly payment safely (with room left for emergencies), pick it to save hundreds or thousands in interest; if that higher payment would cause missed rent or bills, either choose a less expensive item or weigh the extra interest explicitly before taking a longer term.",
    transfer: {
      setting: "Small-business delivery van financing",
      prompt: "A landscaping startup borrows $10,000.00 for equipment with $350/month budgeted for debt service. Offer 1 charges 6.0% APR for 36 months ($304.22/month); Offer 2 charges 8.0% APR for 60 months ($202.76/month). Which analysis accurately compares total cost and recommends a defensible choice?",
      choices: [
        "Offer 1 costs $12,165.60 while Offer 2 costs $10,951.92, making Offer 2 both cheaper overall and cheaper per month.",
        "Both offers cost $10,600.00 in total repayment because the startup borrows the exact same $10,000.00 principal.",
        "Offer 1 totals $10,951.92 ($951.92 interest) vs. Offer 2's $12,165.60 ($2,165.60 interest); Offer 1 fits the $350 budget and saves $1,213.68.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Compare two offers to borrow $6,000.00 for technical-school tools when your safe monthly payment limit is $280: Offer Alpha is 5.0% APR for 24 months ($263.23/month); Offer Beta is 8.0% APR for 36 months ($188.02/month). Which response computes both exact totals and defends the best choice?",
      choices: [
        "Alpha totals $6,317.52 ($317.52 interest) and Beta totals $6,768.72 ($768.72 interest); choosing Alpha stays under the $280 cap and saves $451.20.",
        "Alpha totals $6,768.72 and Beta totals $6,317.52; choosing Beta saves $451.20 while lowering the monthly bill by $75.21.",
        "Alpha totals $6,300.00 and Beta totals $6,480.00; choosing Beta is always smarter because longer terms reduce lifetime interest.",
      ],
      correct: 0,
      rubric: {
        what: "computing total repayment and interest for two loan offers and defending one choice using cost and budget evidence",
        notYet: "Compares only monthly payments without multiplying by loan term, or claims a longer, higher-APR loan costs less overall.",
        partly: "Computes total repayment accurately for both offers, but omits total interest or gives no budget-based defense for the selected loan.",
        yes: "Accurately computes total repayment and interest for both offers, states the exact dollar difference, and defends one offer using both total cost and monthly affordability.",
      },
    },
  },

  "aivo.social-studies.8.policy-gains-costs": {
    materials: "economic policy audit grid (Who Gains / Who Pays / Side Effect) and three policy brief cards (tariff, wage floor, excise tax)",
    stimulus:
      "Economic Policy Audit Case — Proposed 25% Tariff on Imported Steel\n• Policy Mechanism: Federal government levies a 25% import tax (tariff) on foreign steel arriving at U.S. ports, raising imported steel's price from $800/ton to $1,000/ton.\n• Intended Winners: Domestic steel mills and their unionized workers gain market share and pricing power against cheaper foreign steel; the federal treasury collects customs revenue on steel still imported.\n• Who Bears Direct Costs: Domestic steel-using manufacturers (automakers, appliance plants, bridge builders) face higher input costs, and consumers pay slightly higher prices for cars, tools, and construction.\n• Secondary Ripple / Side Effect: Trading partner countries may impose retaliatory tariffs on unrelated U.S. exports such as soybeans, fruit, or aircraft parts, hurting domestic exporters.",
    teach:
      "In economics, no major public policy — whether an import tariff, a city minimum-wage hike, or a local sales tax — delivers pure benefits with zero costs. A rigorous C3 policy audit tracks three distinct lanes: (1) Who gains directly? (2) Who pays or absorbs higher costs? and (3) What secondary side effect or ripple can follow? Take a 25% steel tariff: domestic steel mills and steelworkers gain protection from lower-priced foreign steel and the treasury collects tariff revenue, yet domestic automakers, builders, and consumers pay higher prices for steel-based goods — and foreign trading partners may retaliate with tariffs targeting American farmers. Applying the same three-lane audit to taxes and wage laws equips citizens to weigh real trade-offs rather than slogans.",
    guided: {
      prompt: "Review the 25% Steel Tariff audit in the stimulus. Besides consumers paying higher prices for metal goods, which domestic U.S. group bears direct input costs from the tariff?",
      choices: [
        "Domestic manufacturers that buy steel as a raw material — such as automakers, appliance makers, and construction builders.",
        "Domestic steel mills that produce steel inside the United States and sell directly to local buyers.",
        "Foreign steel exporters who automatically receive federal customs rebates from the U.S. Treasury.",
      ],
      correct: 0,
      hint: "Read the third bullet labeled Who Bears Direct Costs to see which U.S. firms use steel as an input.",
    },
    practice: {
      prompt: "A city raises its local minimum wage from $12 to $15 per hour. Applying the three-lane policy audit (gains, costs, side effect), which analysis captures all three dimensions evenly?",
      choices: [
        "Only city hall gains extra tax revenue from the wage hike, while every hourly worker immediately loses take-home pay and local grocery prices drop by half.",
        "Every small restaurant doubles its evening staff automatically with zero change in payroll budgets, shift schedules, or customer menu prices across the city.",
        "Hourly workers keeping schedules gain take-home pay, labor-intensive firms bear higher payroll costs, and side effects can include pricier menus or trimmed hours.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Classify each outcome of a 25% import tariff on foreign steel into Who Gains, Who Pays, or Secondary Side Effect.",
      pairs: [
        ["Domestic steel mills and their workers facing less low-cost foreign competition", "Who gains directly"],
        ["Federal treasury collecting customs duty revenue on imported steel shipments", "Who gains directly"],
        ["Domestic automakers, builders, and shoppers paying more for steel and vehicles", "Who bears direct costs"],
        ["Trading partners placing retaliatory tariffs on U.S. soybean and agricultural exports", "Secondary side effect"],
      ],
    },
    check: {
      prompt: "Suppose a county adds a 1% retail sales tax on everyday purchases to fund expanded bus routes and wheelchair-accessible transit stops. What is a predictable distributional cost economists highlight for a flat sales tax?",
      choices: [
        "A flat retail sales tax charges zero dollars to shoppers who spend their entire weekly paycheck on household goods.",
        "Because lower-income households spend a higher share of income on taxable goods, a flat sales tax is regressive.",
        "A county retail sales tax is paid strictly by out-of-state factories and never appears on local store receipts.",
      ],
      correct: 1,
    },
    reteach:
      "Never audit an economic policy with a single column. Draw three equal columns on your sheet: Column 1 = Direct Winners (who gets higher pay, protection, or public services?), Column 2 = Direct Payers (whose taxes, input costs, payroll bills, or retail prices go up?), and Column 3 = Unintended Ripple (how might businesses, shoppers, or foreign governments respond — such as retaliatory tariffs, automation, or cross-border shopping?). Checking all three columns ensures your evaluation is balanced, specific, and grounded in economic cause and effect.",
    transfer: {
      setting: "City council beverage tax hearing",
      prompt: "A city proposes a $0.02-per-ounce excise tax on sugary sodas to fund neighborhood youth sports fields and parks. Which three-part policy audit best informs the city council?",
      choices: [
        "Winners: families using funded parks and residents reducing sugar intake; Payers: soda buyers and local beverage retailers; Side effect: shoppers driving to neighboring suburbs without the tax.",
        "Winners: suburban soda bottlers paying lower wages; Payers: city park visitors paying entrance fees; Side effect: neighboring cities lowering local property taxes to zero.",
        "Winners: every local grocery store doubling soda profit margins; Payers: federal highway agencies; Side effect: complete elimination of all park maintenance costs.",
      ],
      correct: 0,
    },
    show: {
      prompt: "An eighth-grade economics brief asks you to audit one economic policy — the 25% imported steel tariff — naming who gains, who pays, and one side effect. Which response completes all three parts accurately?",
      choices: [
        "Domestic builders gain cheaper steel, foreign exporters pay all retail price hikes inside U.S. stores, and the main side effect is immediate zero-cost expansion of U.S. soybean exports.",
        "Consumers gain 25% lower vehicle prices, domestic steelworkers bear all financial costs, and the side effect is elimination of customs revenue at U.S. ports.",
        "Domestic steel mills, steelworkers, and treasury revenue gain; steel-buying manufacturers and consumers pay higher prices; and a side effect is retaliatory tariffs hurting domestic agricultural exports.",
      ],
      correct: 2,
      rubric: {
        what: "auditing an economic policy (tariff, tax, or minimum wage) by identifying who gains, who pays, and one realistic side effect",
        notYet: "Claims a policy has only benefits or only harms without identifying concrete stakeholder groups or secondary effects.",
        partly: "Accurately names who gains and who pays, but omits a realistic secondary side effect or ripple.",
        yes: "Identifies specific beneficiaries, specific cost-bearers, and a plausible economic side effect backed by clear cause-and-effect reasoning.",
      },
    },
  },

  "aivo.social-studies.8.rails-redraw-map": {
    materials: "before-and-after 1820 vs. 1870 U.S. transport & urban-growth maps, freight-cost chart, and regional shift organizer",
    stimulus:
      "Before-and-After Spatial Shift — Canals & Railroads in the United States (1820 vs. 1870)\n• 1820 (Pre-Canal / Pre-Rail Map): Dense population hugged Atlantic coastal ports and major navigable rivers (Hudson, Ohio, Mississippi). Overland wagon freight from Buffalo to New York City cost ~$100/ton and took 20 days; Chicago was a tiny frontier outpost (~200 people).\n• 1825 Erie Canal Impact: Linked Lake Erie (Buffalo) to the Hudson River (Albany -> NYC), slashing freight cost from ~$100/ton to under $10/ton and trip time to 6–8 days. Interior canal ports (Rochester, Syracuse, Buffalo) boomed and New York City vaulted ahead of Philadelphia and New Orleans as the premier Atlantic export port.\n• 1870 (Railroad Network Map — >52,000 miles of track including the 1869 Transcontinental Railroad): Rails crossed dry land away from rivers. Rail-hub cities exploded — Chicago surged from 4,470 residents (1840) to 298,977 (1870), while Atlanta and Omaha grew as key junctions — whereas river-only landings and bypassed turnpike towns stagnated.",
    teach:
      "Comparing U.S. maps from 1820 and 1870 reveals how transportation revolutions physically redrew where Americans lived, farmed, and built factories. Before 1825, moving heavy wheat, lumber, or iron overland by horse wagon was ruinously expensive — about $100 per ton from Lake Erie to New York — keeping cities clustered along oceans and navigable rivers. Opening the Erie Canal in 1825 slashed shipping costs by roughly ninety percent, turning interior canal towns like Rochester and Buffalo into booming milling centers and routing Great Lakes grain straight to New York Harbor. Then railroads went even further: iron tracks climbed grades and crossed prairies where no river flowed, transforming rail junctions like Chicago and Atlanta into industrial powerhouses while leaving bypassed river landings and stagecoach towns behind.",
    guided: {
      prompt: "Compare the 1820 and 1825–1870 spatial evidence in the stimulus. Why did Chicago's population leap from 4,470 in 1840 to nearly 299,000 by 1870?",
      choices: [
        "Gold deposits discovered beneath Lake Michigan drew prospectors exclusively from coastal Florida in 1841.",
        "Chicago became the dominant Great Lakes–railroad junction linking Midwestern farms and livestock to eastern industrial markets.",
        "Federal law relocated the U.S. capital from Washington, D.C., to Illinois immediately after the Erie Canal opened.",
      ],
      correct: 1,
      hint: "Look at the 1870 bullet in the stimulus to see what transportation role Chicago played between western farms and eastern buyers.",
    },
    practice: {
      prompt: "Before the Erie Canal opened in 1825, most Ohio Valley and Great Lakes farmers floated surplus grain south down the Mississippi River to New Orleans. How did the Erie Canal and later east-west railroads alter that geographic trade pattern?",
      choices: [
        "They redirected huge volumes of Midwestern grain and timber eastward to Great Lakes ports and New York City, boosting northern port growth.",
        "They dried up the Mississippi River entirely, halting all steamboat shipping out of St. Louis and New Orleans by 1830.",
        "They raised shipping costs from $10 per ton to $100 per ton, convincing Midwestern farmers to stop selling grain to eastern cities.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each 19th-century settlement or economic change to whether it grew rapidly or faded as canals and railroads redrew the U.S. map.",
      pairs: [
        ["Erie Canal corridor cities (Buffalo, Rochester, Syracuse) and New York Harbor", "Grew rapidly along new transport links"],
        ["Major railroad junctions like Chicago, Atlanta, and Omaha", "Grew rapidly along new transport links"],
        ["Inland stagecoach turnpike towns bypassed by new rail lines", "Faded or stagnated relative to hubs"],
        ["Isolated riverboat landings lacking rail spurs after the 1860s", "Faded or stagnated relative to hubs"],
      ],
    },
    check: {
      prompt: "What crucial geographic limit did railroads overcome in the 1850s–1880s that even successful canals like the Erie Canal could not fully solve?",
      choices: [
        "Railroads eliminated the need for coal, timber, or iron anywhere in the United States.",
        "Railroads operated solely during summer months when northern canal water was warm enough for steam engines.",
        "Railroads operated year-round without freezing in winter and crossed dry plains and mountain passes far from natural waterways.",
      ],
      correct: 2,
    },
    reteach:
      "Read before-and-after transportation maps with a simple geographic rule: 'Where shipping cost drops, jobs and people cluster.' On the 1820 'Before' map, dots crowd tightly along Atlantic ports and big rivers because wagons cost ~$100/ton. On the 1825–1870 'After' map, follow the blue Erie Canal line (boom towns: Buffalo, Rochester, NYC) and then the spiderweb of black railroad tracks (boom junctions: Chicago, Atlanta, Omaha, plus western railheads). Towns wired into the new network exploded with mills, stockyards, and factories; towns skipped by the tracks often stayed small or shrank.",
    transfer: {
      setting: "Midwestern county museum map exhibit",
      prompt: "A county historical society displays two maps of an Indiana valley: in 1845, Riverbend Ferry has 1,800 residents while Oak Crossing six miles inland has 150; in 1860 a trunk railroad passes directly through Oak Crossing and skips Riverbend Ferry; by 1885 Oak Crossing has 9,400 residents and Riverbend has 900. Which explanation fits the map evidence?",
      choices: [
        "Riverbend Ferry lost residents solely because local farmers stopped growing grain across Indiana after 1860.",
        "Railroad access lowered freight costs and attracted grain elevators, factories, and workers to Oak Crossing while bypassing Riverbend Ferry.",
        "Oak Crossing grew because canal barges dug a river channel uphill into the town after the railroad closed.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Comparing U.S. settlement maps before 1825 and after 1870, which statement best explains how canals and railroads shifted where Americans lived and worked?",
      choices: [
        "Canals and railroads slashed inland freight costs and freed commerce from natural rivers, fueling massive urban growth at canal ports and rail junctions like NYC and Chicago while bypassed river and turnpike towns faded.",
        "Canals and railroads drove most Americans away from inland cities back onto isolated mountain farms because rail tickets cost ten times more than overland horse wagons.",
        "Canals and railroads kept U.S. population patterns completely identical between 1820 and 1870 because factories could operate only beside Atlantic ocean beaches.",
      ],
      correct: 0,
      rubric: {
        what: "comparing before-and-after maps to explain how canals and railroads shifted U.S. settlement and work patterns",
        notYet: "States that canals or railroads raised freight costs or had minimal effect on where cities grew or faded.",
        partly: "Names a city or region that grew (such as New York or Chicago), but omits freight-cost mechanisms or which kinds of places stagnated.",
        yes: "Connects dramatic freight-cost drops and off-river rail reach to both booming canal/rail hubs and bypassed declining towns.",
      },
    },
  },

  "aivo.social-studies.8.read-economy-graphs": {
    materials: "ten-year BLS unemployment line graph (2007–2016), CPI inflation comparison card, and pattern-cause sentence frame",
    stimulus:
      "Ten-Year Economic Indicator Series — U.S. Annual Average Unemployment Rate (2007–2016, BLS Data)\n• 2007: 4.6% | 2008: 5.8% | 2009: 9.3% | 2010: 9.6% (10-year peak)\n• 2011: 8.9% | 2012: 8.1% | 2013: 7.4% | 2014: 6.2% | 2015: 5.3% | 2016: 4.9%\n• Economic Context Note: The 2008–2009 financial and housing crisis sharply contracted credit, construction, and consumer spending, followed by a prolonged hiring recovery from 2011 through 2016.",
    teach:
      "Economic graphs compress a decade of millions of household decisions into a single line, and reading them like an economist requires separating what the line directly shows (the pattern) from what might explain it (a plausible cause). Look closely at the 2007–2016 U.S. unemployment series: the rate jumped sharply from 4.6% in 2007 to a peak of 9.6% in 2010 — an increase of 5.0 percentage points in three years — before declining steadily for six consecutive years down to 4.9% in 2016. Pairing that visual pattern with historical context points to a plausible cause: the 2008–2009 housing and financial crisis cut spending and hiring sharply, and gradual credit stabilization supported recovery afterward. Remember also to check the y-axis label carefully — unemployment measures the share of the labor force seeking work, whereas inflation (CPI) measures how quickly overall consumer prices are rising.",
    guided: {
      prompt: "Inspect the 2007–2016 U.S. unemployment data series in the stimulus. Which description accurately captures the ten-year pattern using exact numbers from the graph?",
      choices: [
        "Unemployment dropped steadily every year from 9.6% in 2007 down to 4.6% in 2016 without any upward spike.",
        "Unemployment remained flat near 5.0% across the entire decade except for a one-year dip to 4.6% in 2010.",
        "Unemployment surged by 5.0 percentage points from 4.6% (2007) to a 9.6% peak (2010), then fell steadily for six straight years to 4.9% (2016).",
      ],
      correct: 2,
      hint: "Track the starting value (2007), the peak year and value (2010), and the steady direction from 2011 through 2016.",
    },
    practice: {
      prompt: "Why did unemployment continue edging up slightly from 9.3% in 2009 to 9.6% in 2010 even after the worst months of the 2008 financial panic had begun stabilizing?",
      choices: [
        "Because the Bureau of Labor Statistics stopped counting unemployed workers in 2009 and added them twice in 2010.",
        "Because hiring typically lags behind early economic recovery as cautious firms wait for steady customer demand before adding payroll.",
        "Because every U.S. business shut down permanently in 2010 before reopening all at once in January 2011.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Classify each statement about a ten-year macroeconomic graph as a Direct Graph Pattern, a Plausible Economic Cause, or an Unsupported Overclaim.",
      pairs: [
        ["The unemployment rate rose from 4.6% in 2007 to a peak of 9.6% in 2010 before falling to 4.9% in 2016", "Direct graph pattern"],
        ["Tight credit and falling home construction during the 2008–2009 crisis likely drove sharp layoffs", "Plausible economic cause"],
        ["Supply-chain bottlenecks combined with surging household demand can push annual CPI inflation sharply upward", "Plausible economic cause"],
        ["The 2007–2016 unemployment line proves that one single city ordinance caused every layoff nationwide", "Unsupported overclaim"],
      ],
    },
    check: {
      prompt: "Suppose you examine a different ten-year line graph labeled 'Annual U.S. Consumer Price Index (CPI) Inflation Rate, 2014–2023' showing rates hovering between 0.1% and 2.4% from 2014–2020, jumping to 8.0% in 2022, and easing to 4.1% in 2023. What does that 8.0% spike mean?",
      choices: [
        "Average consumer prices rose roughly 8% in one year, likely fueled by supply bottlenecks and strong household demand.",
        "Eight percent of U.S. workers lost jobs in 2022 while average grocery and gasoline prices dropped by 8.0%.",
        "The federal government cut overall consumer prices in half in 2023 when the CPI rate eased from 8.0% to 4.1%.",
      ],
      correct: 0,
    },
    reteach:
      "Read every ten-year economic graph using the 3-S Routine: Scope, Shape, Story. (1) Scope: Read the title and axis units first — is it Unemployment (% of labor force out of work and looking) or Inflation (% annual change in overall prices)? (2) Shape: Name the start point, the major peak or trough with exact years/numbers, and the overall trend (spike-and-recovery, steady climb, or cycle). (3) Story: Offer one plausible, context-grounded economic cause using careful language ('likely driven by...' or 'consistent with...'), because a line graph shows timing rather than proving a single isolated cause by itself.",
    transfer: {
      setting: "Student newspaper economy explainer",
      prompt: "A student reporter sees a 2014–2023 inflation graph where annual CPI inflation drops from 8.0% (2022) to 4.1% (2023) and writes the headline: 'Prices Fell Back to 2019 Levels in 2023!' What correction should the editor make?",
      choices: [
        "Confirm the headline, because any drop in the inflation percentage means grocery prices became cheaper than in 2019.",
        "Change the headline to say unemployment doubled in 2023, since CPI measures the share of jobless adults.",
        "Correct the headline: a drop from 8.0% to 4.1% inflation means overall prices were still rising — just more slowly than in 2022.",
      ],
      correct: 2,
    },
    show: {
      prompt: "An eighth-grade economics checkpoint gives you the 2007–2016 U.S. unemployment graph (4.6% -> 9.6% peak in 2010 -> 4.9% in 2016) and asks for one quantitative pattern plus one plausible cause. Which response meets both criteria accurately?",
      choices: [
        "Pattern: Consumer prices doubled from 4.6% to 9.6% in 2010 and turned negative by 2016; Cause: Factories closed permanently across all ten years.",
        "Pattern: Unemployment jumped from 4.6% (2007) to 9.6% (2010), then fell to 4.9% (2016); Cause: The 2008–2009 housing crisis cut hiring before recovery.",
        "Pattern: Unemployment stayed constant near 9% across the whole decade; Cause: Population growth automatically raises unemployment every year.",
      ],
      correct: 1,
      rubric: {
        what: "interpreting a ten-year unemployment or inflation graph to state one data-backed pattern and one plausible economic cause",
        notYet: "Confuses unemployment with inflation, misreads peak years or direction, or gives an implausible cause contradicted by the data.",
        partly: "Accurately describes the ten-year visual trend with numbers, but omits a plausible economic cause (or vice versa).",
        yes: "Describes the ten-year pattern precisely with values and years from the graph and offers a coherent, context-supported possible cause.",
      },
    },
  },

  "aivo.social-studies.8.reconstruction-gains-rollbacks": {
    materials: "Reconstruction timeline ledger (1865–1896), two-column Gains vs. Rollbacks organizer, and primary-source amendment excerpts",
    stimulus:
      "Evidence Dossier — Reconstruction Gains and Post-1877 Rollbacks (1865–1896)\n• Constitutional & Civic Gains (1865–1877): Ratification of the 13th (abolished slavery, 1865), 14th (birthright citizenship & equal protection, 1868), and 15th (barred racial denial of voting rights, 1870) Amendments; Freedmen's Bureau opened over 1,000 schools and helped negotiate labor contracts; Black literacy surged and over 1,500 African American men served in local, state, and federal offices (including U.S. Senators Hiram Revels and Blanche K. Bruce).\n• Rollbacks & Backlash (1870s–1890s): Following the Compromise of 1877 withdrawing federal troops from the South, Southern state legislatures imposed Jim Crow segregation laws, poll taxes, biased literacy tests, and grandfather clauses that stripped Black voting registration; sharecropping debt cycles restricted economic independence; white supremacist violence (such as the Ku Klux Klan) intimidated Black voters and leaders; Plessy v. Ferguson (1896) upheld 'separate but equal.'",
    teach:
      "Evaluating Reconstruction (1865–1877) honestly requires holding two historical realities side by side: extraordinary constitutional and civic breakthroughs for formerly enslaved African Americans, followed by systematic legal, economic, and violent rollbacks. During Reconstruction, the 13th, 14th, and 15th Amendments rewrote the Constitution to abolish slavery, establish birthright citizenship and equal protection, and guarantee voting rights regardless of race — enabling Black communities to build thousands of schools, found churches and colleges, and elect over 1,500 African American officeholders, including U.S. Senators Hiram Revels and Blanche K. Bruce. Yet after federal enforcement ended with the Compromise of 1877, Southern state laws erected Jim Crow segregation, poll taxes, and biased literacy tests alongside sharecropping debt and terrorist intimidation — reversing political participation for generations even though the Reconstruction Amendments remained in the Constitution to anchor the twentieth-century Civil Rights Movement.",
    guided: {
      prompt: "Review the Reconstruction Evidence Dossier. Which pair of facts accurately cites ONE verifiable gain for freed African Americans during Reconstruction and ONE rollback that followed?",
      choices: [
        "Gain: The 14th and 15th Amendments plus over 1,500 Black elected officials; Rollback: Post-1877 poll taxes, biased literacy tests, and Jim Crow segregation laws.",
        "Gain: Plessy v. Ferguson integrated Southern railways in 1896; Rollback: The Freedmen's Bureau closed every public school across the North in 1866.",
        "Gain: The Compromise of 1877 permanently doubled federal troops in Southern states; Rollback: Congress repealed the 13th Amendment in 1880.",
      ],
      correct: 0,
      hint: "Select one concrete achievement from the first bullet (1865–1877) and one specific backlash measure from the second bullet (1870s–1890s).",
    },
    practice: {
      prompt: "If the 15th Amendment (1870) explicitly barred states from denying the vote based on race, how did Southern state legislatures still eliminate most Black voting by the 1890s?",
      choices: [
        "Southern states formally ratified a new federal constitutional amendment in 1882 repealing the entire 15th Amendment nationwide.",
        "States enacted poll taxes, biased literacy tests, and grandfather clauses backed by violent intimidation once federal troops withdrew.",
        "Freed African Americans voluntarily stopped registering to vote in 1877 after Congress abolished all state and county elections.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Classify each Reconstruction-era development as a Gain for Freed African Americans or a Rollback/Backlash.",
      pairs: [
        ["Ratification of the 13th, 14th, and 15th Amendments defining abolition, citizenship, and voting rights", "Gain for freed African Americans"],
        ["Freedmen's Bureau schools, rising Black literacy, and election of Senators Hiram Revels and Blanche K. Bruce", "Gain for freed African Americans"],
        ["Compromise of 1877 removing federal troops, followed by Jim Crow segregation and poll taxes", "Rollback and backlash"],
        ["Sharecropping crop-lien debt cycles and Ku Klux Klan intimidation targeting Black voters", "Rollback and backlash"],
      ],
    },
    check: {
      prompt: "Why do historians describe Reconstruction as an 'unfinished revolution' rather than either a complete triumph or a total failure with no legacy?",
      choices: [
        "Because Reconstruction made zero constitutional changes while immediately giving every freed family 40 acres of federal land permanently.",
        "Because Reconstruction abolished slavery only inside northern states while leaving the 13th Amendment unratified across the nation until 1954.",
        "Because post-1877 rollbacks curbed Black voting, yet Black institutions endured and the 14th and 15th Amendments anchored later civil rights.",
      ],
      correct: 2,
    },
    reteach:
      "Balance your Reconstruction evaluation on a two-pan historical scale so neither half disappears. Left Pan (Real Gains, 1865–1877): 13th/14th/15th Amendments, Freedmen's Bureau schools and HBCUs, soaring literacy, and >1,500 elected Black officials (including Senators Revels and Bruce). Right Pan (Real Rollbacks, 1877–1896): Withdrawal of federal troops (Compromise of 1877), Black Codes/Jim Crow laws, poll taxes and literacy tests blocking Black votes, sharecropping debt, Klan violence, and Plessy v. Ferguson (1896). Citing concrete evidence from BOTH pans produces a rigorous eighth-grade historical judgment.",
    transfer: {
      setting: "State history museum panel review",
      prompt: "A museum draft plaque about Mississippi between 1868 and 1895 shows Black voter turnout above 70% in 1870 (electing Hiram Revels to the U.S. Senate) plunging below 10% after Mississippi's 1890 state constitution introduced poll taxes and 'understanding' tests. What conclusion do these data support?",
      choices: [
        "Reconstruction produced real, rapid Black civic participation that was later rolled back deliberately through state disenfranchisement laws once federal enforcement receded.",
        "Black citizens in Mississippi had no interest in voting in 1870 and only began registering after the 1890 poll tax passed.",
        "Mississippi's 1890 state constitution expanded federal protections under the Freedmen's Bureau and doubled Black Senate representation.",
      ],
      correct: 0,
    },
    show: {
      prompt: "An eighth-grade U.S. history prompt asks you to evaluate Reconstruction by citing at least one concrete gain for freed African Americans and one concrete rollback that followed. Which evaluation is historically accurate and balanced?",
      choices: [
        "Reconstruction achieved no gains for freedpeople because Congress rejected the 14th Amendment, and no rollbacks occurred because federal troops governed the South until 1965.",
        "Reconstruction won the 13th–15th Amendments, Freedmen's schools, and >1,500 Black officials, but post-1877 Jim Crow laws, poll taxes, and sharecropping rolled back political gains.",
        "Reconstruction immediately granted permanent land titles and full voting enforcement to all freed families with zero legal rollbacks anywhere until the Great Depression of the 1930s.",
      ],
      correct: 1,
      rubric: {
        what: "evaluating Reconstruction by weighing concrete gains for freed African Americans against specific rollbacks that followed",
        notYet: "Presents Reconstruction as completely one-sided without concrete historical evidence of both gains and rollbacks.",
        partly: "Cites a solid gain (such as the Reconstruction Amendments) or a solid rollback (such as Jim Crow), but leaves the other side vague or missing.",
        yes: "Evaluates Reconstruction with specific, historically accurate evidence of both real breakthroughs for freedpeople and the legal, economic, or violent rollbacks that followed.",
      },
    },
  },

  "aivo.social-studies.8.technology-changes-work": {
    materials: "two-case economic innovation chart (Cotton Gin 1793 & Moving Assembly Line 1913) and production-vs-workforce matrix",
    stimulus:
      "Technology, Production Cost, and Workers' Lives — Two Historical Cases\n• Case 1 — Cotton Gin (Eli Whitney, 1793): Wire-toothed drum separated sticky seeds from short-staple upland cotton -> output jumped from ~1 lb/day by hand to ~50 lbs/day per worker. Production cost per pound plunged, turning cotton into America's dominant export — which EXPANDED enslaved labor from ~700,000 (1790) to nearly 4 million (1860), fueling forced domestic migration across the Deep South and harsher picking quotas.\n• Case 2 — Moving Assembly Line (Ford Highland Park Plant, 1913): Conveyor moved standardized chassis past stationary workers repeating one specialized task -> Model T assembly time fell from ~12.5 hours to ~1.5 hours and retail price dropped from ~$850 (1908) to under $300 (1920s). Work shifted from skilled craft assembly to repetitive machine-paced tasks with high early turnover, prompting Ford's 1914 '$5 Day' wage and 8-hour shift to retain workers.",
    teach:
      "Major production technologies almost always cut unit costs dramatically, yet their impact on workers' daily lives is never simple or automatic — it depends on who owns the machine and what labor system surrounds it. Eli Whitney's 1793 cotton gin multiplied seed-cleaning productivity fiftyfold, lowering cotton costs so dramatically that plantation profits soared; instead of reducing forced labor, the machine massively expanded plantation slavery across the Deep South and intensified grueling harvest quotas for enslaved people. Over a century later, Henry Ford's 1913 moving assembly line slashed Model T build time from 12.5 hours to 1.5 hours and made cars affordable for ordinary families — while replacing broad skilled craftwork with repetitive, machine-paced tasks that initially drove massive worker turnover until Ford introduced higher $5 daily wages and eight-hour shifts.",
    guided: {
      prompt: "Examine Case 1 (Cotton Gin, 1793) in the stimulus. Why did a labor-saving machine that cleaned cotton fifty times faster end up EXPANDING enslaved labor instead of reducing it?",
      choices: [
        "Because cotton gins could be operated only by European immigrant factory mechanics working inside New England textile mills.",
        "Because cheaper seed cleaning made upland cotton hugely profitable, prompting planters to expand forced labor across Deep South fields.",
        "Because Congress passed a 1794 tariff outlawing hand-picked cotton unless every plantation tripled its farm acreage.",
      ],
      correct: 1,
      hint: "Trace the economic chain in Case 1: cheaper seed cleaning -> booming upland cotton profits -> greater demand for field labor.",
    },
    practice: {
      prompt: "In Case 2 (Ford's 1913 moving assembly line), how did the new production system change BOTH the cost of building a Model T and the daily experience of factory workers?",
      choices: [
        "Assembly time tripled to 36 hours per car, raising prices above $2,500 while requiring every worker to complete a ten-year blacksmith apprenticeship.",
        "Assembly time stayed unchanged at 12.5 hours, but Ford eliminated all wages and moved factory work into small rural farm workshops across Michigan.",
        "Assembly time fell from ~12.5 to ~1.5 hours (slashing prices), while repetitive paced tasks caused heavy turnover until Ford offered the $5 Day.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each economic or workplace transformation to whether it stemmed from the 1793 Cotton Gin or the 1913 Moving Assembly Line.",
      pairs: [
        ["Raised daily seed-cleaning output from ~1 lb to ~50 lbs and expanded Deep South plantation slavery", "Cotton Gin (1793)"],
        ["Triggered harsher plantation picking quotas and forced domestic sales of enslaved families westward", "Cotton Gin (1793)"],
        ["Cut Model T build time from ~12.5 hours to ~1.5 hours and dropped retail car prices below $300", "Moving Assembly Line (1913)"],
        ["Replaced skilled craft car-building with repetitive paced tasks and prompted the 1914 '$5 Day' retention wage", "Moving Assembly Line (1913)"],
      ],
    },
    check: {
      prompt: "Why did Henry Ford announce the '$5 Day' wage (roughly double prevailing factory pay) and an 8-hour shift in January 1914 — just months after launching the moving assembly line?",
      choices: [
        "Relentless assembly-line pacing sparked massive worker turnover, making higher pay and 8-hour shifts profitable for retaining trained staff.",
        "The assembly line made Model T production so unprofitable that Ford raised wages hoping workers would quit and close the Highland Park plant.",
        "Federal minimum-wage law in 1914 already mandated $5 per day across every single farm, mine, and factory operating in the United States.",
      ],
      correct: 0,
    },
    reteach:
      "Analyze any workplace technology with a two-track lens: Track A = Production Cost & Output (What happened to cost per unit and speed/volume of output?), Track B = Workers' Daily Lives (Who controlled the pace, did skill demands rise or shrink, and did pay, autonomy, or coercion change?). For the Cotton Gin (1793): cost plunged & cotton output exploded -> enslaved population surged from ~700,000 to ~4 million under brutal quotas. For the Moving Assembly Line (1913): assembly time plunged from 12.5 hrs to 1.5 hrs & prices dropped -> craft autonomy gave way to repetitive paced tasks, met eventually with higher $5 wages and 8-hour shifts.",
    transfer: {
      setting: "Modern warehouse automation briefing",
      prompt: "A regional fulfillment center installs barcode scanners and conveyor-sorting robots, cutting per-package shipping costs by 35%. Packing clerks no longer walk miles hunting shelves, yet their work shifts to tightly monitored stationary packing quotas while the firm hires fewer pickers and more robotics technicians. Which historical parallel best mirrors this trade-off?",
      choices: [
        "The 1793 cotton gin, because barcode scanners eliminated all wage labor and converted urban warehouses into cash-crop plantations.",
        "The 1913 moving assembly line, where lower unit costs and standardized flow paired with machine-paced, closely monitored work and shifting skill roles.",
        "Medieval manor farming, because automation increased unit shipping costs by 35% and ended long-distance retail commerce.",
      ],
      correct: 1,
    },
    show: {
      prompt: "An eighth-grade economics rubric asks you to explain how ONE major technology — either the cotton gin or the moving assembly line — changed both production costs and workers' lives. Which explanation covers both dimensions accurately?",
      choices: [
        "The cotton gin raised cotton cleaning costs sharply and peacefully ended Southern slavery by 1810 because planters no longer needed field hands.",
        "Ford's moving assembly line doubled Model T retail prices to $1,700 and turned every factory job into slow, self-paced handmade carriage craftsmanship.",
        "Ford's assembly line cut Model T build time from ~12.5 to ~1.5 hours (dropping prices) while turning craft work into repetitive tasks offset by the $5 Day.",
      ],
      correct: 2,
      rubric: {
        what: "explaining how one historical technology (cotton gin or assembly line) changed both production costs and workers' lives",
        notYet: "States inaccurately that the technology raised production costs or ignores how workers' daily conditions changed.",
        partly: "Explains the drop in production cost or output jump accurately, but leaves the human impact on workers vague or incomplete.",
        yes: "Clearly explains how the chosen technology lowered unit production costs and details concrete changes to workers' labor conditions, pace, or freedom.",
      },
    },
  },

  "aivo.social-studies.8.territorial-growth-map": {
    materials: "1803–1853 U.S. territorial acquisition map, Indigenous and resident-community impact cards, and Treaty of Guadalupe Hidalgo excerpt",
    stimulus:
      "U.S. Territorial Expansion Map Data & Impact on Existing Inhabitants (1803 & 1848)\n• Louisiana Purchase (1803 — from France, $15 million): ~828,000 square miles stretching from the Mississippi River west to the Rocky Mountains and from the Gulf of Mexico to the Canadian border (roughly doubling U.S. territory).\n  – Peoples Already There: Dozens of sovereign Indigenous nations (including Osage, Lakota, Pawnee, Mandan, Caddo, and Comanche) plus French/Spanish Creoles and free & enslaved Black communities in Louisiana. France sold imperial claim without Indigenous consent; expanding U.S. settlement, treaties, and removal policies eroded Indigenous sovereignty, hunting lands, and foodways.\n• Mexican Cession (1848 — Treaty of Guadalupe Hidalgo after the U.S.–Mexican War, $15 million): ~529,000 square miles covering present-day California, Nevada, Utah, most of Arizona and New Mexico, and parts of Colorado and Wyoming.\n  – Peoples Already There: Roughly 75,000–100,000 Mexican citizens (Californios, Nuevo Mexicanos) and numerous Indigenous nations (Diné/Navajo, Apache, Pueblo, Miwok, Yurok). Despite treaty clauses promising civil rights and land-title protection, English-only courts, costly land-grant challenges (California Land Act of 1851), and Gold Rush squatting stripped many Mexican-origin families of ancestral land, while California and Southwestern Indigenous peoples endured severe displacement and violence.",
    teach:
      "Nineteenth-century maps often shade the Louisiana Purchase (1803) and the Mexican Cession (1848) as blank territories added neatly to the United States, yet neither region was empty land. The Louisiana Purchase transferred roughly 828,000 square miles between the Mississippi River and the Rocky Mountains from France without consulting the dozens of sovereign Indigenous nations — such as the Osage, Lakota, Pawnee, and Mandan — who governed and lived across those plains, opening decades of land loss and federal removal pressure. Similarly, the 1848 Mexican Cession transferred 529,000 square miles of the Southwest from Mexico to the United States; even though the Treaty of Guadalupe Hidalgo promised to honor existing residents' property and citizenship rights, costly English-language land courts and Gold Rush migration dispossessed many Californio and Nuevo Mexicano families while inflicting devastating displacement on Southwestern and California Indigenous nations.",
    guided: {
      prompt: "Locate both acquisitions in the stimulus data. Which geographic boundaries accurately map the Louisiana Purchase (1803) and the Mexican Cession (1848)?",
      choices: [
        "Louisiana Purchase: Florida and Georgia from Spain; Mexican Cession: Oregon, Idaho, and Washington from Great Britain.",
        "Louisiana Purchase: Maine to Ohio from Great Britain; Mexican Cession: Alaska and Hawaii across the Pacific Ocean.",
        "Louisiana Purchase: Mississippi River to the Rockies (France); Mexican Cession: California to New Mexico across the Southwest (Mexico).",
      ],
      correct: 2,
      hint: "Check the boundary lines and present-day states listed in the opening sentence of each bullet in the stimulus.",
    },
    practice: {
      prompt: "Under the Treaty of Guadalupe Hidalgo (1848), Mexican citizens living inside the Mexican Cession were promised protection of their land grants and civil rights if they stayed. What actually happened to many Californio and Nuevo Mexicano landowners over the next two decades?",
      choices: [
        "Costly English-language court proceedings, burdensome proof requirements under laws like the 1851 California Land Act, and Gold Rush squatting caused many families to lose their ancestral ranchos.",
        "Federal surveyors doubled every Mexican land grant automatically and paid permanent gold royalties to all Californio ranch families.",
        "Every resident of California and New Mexico returned to central Mexico immediately in 1848, leaving no Spanish-speaking communities in the Southwest.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each territorial boundary or human-impact fact to either the Louisiana Purchase (1803) or the Mexican Cession (1848).",
      pairs: [
        ["~828,000 square miles bought from France stretching from the Mississippi River to the Rocky Mountains", "Louisiana Purchase (1803)"],
        ["France transferred imperial claim without consulting Plains nations like the Osage, Lakota, and Pawnee", "Louisiana Purchase (1803)"],
        ["~529,000 square miles ceded by Mexico under the Treaty of Guadalupe Hidalgo (CA, NV, UT, most of AZ/NM)", "Mexican Cession (1848)"],
        ["Californio/Nuevo Mexicano families faced land-title court losses while Diné, Apache, and California tribes faced severe displacement", "Mexican Cession (1848)"],
      ],
    },
    check: {
      prompt: "Why do historians emphasize that France sold the United States an 'imperial claim' rather than unpopulated land in the 1803 Louisiana Purchase?",
      choices: [
        "Because French royal armies already governed every plains village between St. Louis and Montana from paved stone forts.",
        "Because sovereign Indigenous nations actively lived across and controlled most of the land, making U.S. rule unfold through later treaties and pressure.",
        "Because Great Britain actually owned the Rocky Mountains in 1803 and refused to let U.S. explorers cross the Mississippi River.",
      ],
      correct: 1,
    },
    reteach:
      "Anchor both acquisitions on your mental U.S. map with 'Where + Who Was Already There.' Map Block 1 — Louisiana Purchase (1803, France): giant center swath from the Mississippi River west to the Rockies -> already home to sovereign Plains and river nations (Osage, Lakota, Pawnee, Mandan, Caddo) plus New Orleans Creoles; U.S. expansion brought treaty pressure, removal, and bison/homeland loss. Map Block 2 — Mexican Cession (1848, Mexico, Treaty of Guadalupe Hidalgo): Southwest block from New Mexico/Arizona to Utah/Nevada/California -> already home to ~75,000–100,000 Mexican citizens plus Diné, Pueblo, Apache, and California Native peoples; despite treaty pledges, land-court costs, squatting, and violence stripped vast lands.",
    transfer: {
      setting: "Eighth-grade museum map redesign",
      prompt: "An old textbook map shades the 1803 Louisiana Purchase and 1848 Mexican Cession in solid blank colors labeled 'Unsettled Frontier Acquired.' How should a middle-school curatorial team revise the map for historical accuracy?",
      choices: [
        "Remove the boundary lines of the Louisiana Purchase and Mexican Cession completely because neither treaty changed U.S. borders.",
        "Label both regions 'Empty Farmland Donated Voluntarily by European Settlers' to keep the legend simple.",
        "Overlay the homelands of Indigenous nations and Mexican/Creole communities already living there, noting how U.S. expansion reshaped their land titles and sovereignty.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which summary accurately maps BOTH the Louisiana Purchase (1803) and the Mexican Cession (1848) AND describes a documented impact of each on peoples already living in those territories?",
      choices: [
        "The 1803 Louisiana Purchase ran from the Mississippi to the Rockies — eroding Indigenous Plains sovereignty — while the 1848 Mexican Cession added the Southwest (CA–NM), displacing tribes and stripping many Mexican land grants.",
        "The 1803 Louisiana Purchase added California from Spain with zero residents affected, while the 1848 Mexican Cession added Maine and Vermont from Britain and immediately returned all western ranches to Mexican courts.",
        "Both the Louisiana Purchase and the Mexican Cession occurred strictly east of the Mississippi River and guaranteed permanent, undisturbed land titles to every Indigenous nation and Mexican family living inside those borders.",
      ],
      correct: 0,
      rubric: {
        what: "mapping the Louisiana Purchase and Mexican Cession and describing documented effects on peoples already living there",
        notYet: "Places either acquisition in an inaccurate geographic region or describes acquired territories as uninhabited land.",
        partly: "Maps both acquisitions accurately, but describes impacts on existing Indigenous or Mexican/Creole residents for only one of the two regions.",
        yes: "Accurately locates both the 1803 Louisiana Purchase and 1848 Mexican Cession and explains specific, historically grounded effects on existing Indigenous and resident communities.",
      },
    },
  },

  "aivo.social-studies.8.voting-rights-amendments": {
    materials: "constitutional voting-rights timeline (1870 / 1920 / 1971), primary amendment text cards, and ballot-expansion tracker",
    stimulus:
      "Constitutional Expansion of U.S. Voting Rights — Three Milestone Amendments\n• 15th Amendment (Ratified 1870) [Source note: Public domain U.S. Constitution text]: \"The right of citizens of the United States to vote shall not be denied or abridged by the United States or by any State on account of race, color, or previous condition of servitude.\" -> Constitutionally enfranchised African American men (though poll taxes, literacy tests, and violence later blocked full enforcement until the 24th Amendment of 1964 and Voting Rights Act of 1965).\n• 19th Amendment (Ratified 1920) [Source note: Public domain U.S. Constitution text]: \"The right of citizens of the United States to vote shall not be denied or abridged by the United States or by any State on account of sex.\" -> Enfranchised women nationwide after decades of suffrage organizing (while many Native American, Asian American, and Southern Black women still faced separate citizenship or Jim Crow barriers until later reforms).\n• 26th Amendment (Ratified 1971) [Source note: Public domain U.S. Constitution text]: \"The right of citizens of the United States, who are eighteen years of age or older, to vote shall not be denied or abridged... on account of age.\" -> Lowered the voting age nationwide from 21 to 18 amid Vietnam War military draft debates.",
    teach:
      "When the U.S. Constitution took effect in 1789, most states restricted voting primarily to white adult men who owned property, leaving out the vast majority of residents. Over the next two centuries, citizen movements reshaped the Constitution through key voting-rights amendments that steadily widened the electorate. The 15th Amendment (1870) barred denying the ballot based on race or previous enslavement — enfranchising African American men (though full enforcement required the 24th Amendment in 1964 and Voting Rights Act of 1965). Fifty years later, the 19th Amendment (1920) secured women's constitutional right to vote nationwide after generations of suffragist advocacy. Finally, in 1971, the 26th Amendment lowered the voting age from 21 to 18 in record ratification time after youth activists argued that citizens old enough to be drafted during the Vietnam War were old enough to vote.",
    guided: {
      prompt: "Read the three milestone amendment texts in the stimulus. Which chronological sequence matches each amendment number to its ratification year and the group constitutionally enfranchised?",
      choices: [
        "15th (1870, African American men / racial bar lifted) -> 19th (1920, women nationwide) -> 26th (1971, citizens aged 18 to 20).",
        "19th (1870, citizens aged 18 to 20) -> 15th (1920, women nationwide) -> 26th (1971, African American men).",
        "15th (1920, propertyless male taxpayers) -> 26th (1964, women nationwide) -> 19th (1971, citizens aged 18 to 20).",
      ],
      correct: 0,
      hint: "Check the ratification years (1870, 1920, 1971) and exact protected categories ('race', 'sex', 'eighteen years of age') in the stimulus.",
    },
    practice: {
      prompt: "Why did the 26th Amendment achieve ratification in roughly 100 days in 1971 — the fastest ratification in U.S. history — lowering the voting age from 21 to 18 across all elections?",
      choices: [
        "Because Congress had just abolished high school civics classes and wanted eighteen-year-olds to replace elected city mayors.",
        "Because eighteen-year-olds faced the Vietnam War draft without ballot rights, rallying bipartisan support for lowering the voting age.",
        "Because the Supreme Court ruled in 1970 that citizens over age 21 could no longer vote in state or local municipal elections.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each voting-rights milestone or enforcement law to who gained constitutional protection or ballot access through it.",
      pairs: [
        ["15th Amendment (1870) banning voting denial based on race, color, or previous servitude", "African American men constitutionally enfranchised"],
        ["19th Amendment (1920) banning voting denial on account of sex", "Women nationwide gained constitutional ballot rights"],
        ["26th Amendment (1971) barring age-based denial for citizens 18 and older", "Young adult citizens aged 18–20 gained the vote"],
        ["24th Amendment (1964) & Voting Rights Act (1965) banning poll taxes and biased literacy tests", "Enforced 15th Amendment promise against Jim Crow barriers"],
      ],
    },
    check: {
      prompt: "An encyclopedia draft says, 'Once the 15th Amendment passed in 1870 and the 19th Amendment passed in 1920, every adult citizen in the United States could immediately cast a ballot freely.' What vital historical nuance is missing?",
      choices: [
        "Both amendments applied strictly to federal presidential primaries and barred newly eligible citizens from voting in local elections.",
        "Neither amendment took legal effect until 1971 because three-fourths of U.S. states waited a full century to certify ratification.",
        "Jim Crow poll taxes, literacy tests, and citizenship bars still blocked many Black, Native, and Asian voters until later federal laws.",
      ],
      correct: 2,
    },
    reteach:
      "Lock in the constitutional voting-rights ladder with three clean milestones: 15-19-26 (1870 -> 1920 -> 1971). Step 1: 15th Amendment (1870, Reconstruction) = Race / previous servitude barred as a voting obstacle (enfranchised Black men, later backed up by the 1964 24th Amendment and 1965 VRA). Step 2: 19th Amendment (1920, Women's Suffrage movement) = Sex barred as a voting obstacle (enfranchised women nationwide). Step 3: 26th Amendment (1971, Vietnam War draft era) = Age lowered from 21 to 18 nationwide. Notice the shared democratic pattern: each amendment removed a specific barrier so more citizens could participate in self-government.",
    transfer: {
      setting: "High school voter pre-registration drive",
      prompt: "At a high school voter registration drive, an eighteen-year-old woman registers to cast her first ballot in an upcoming congressional election. Which two constitutional amendments specifically prohibit states from turning her away based on her gender or her age?",
      choices: [
        "The 13th Amendment (gender) and the 14th Amendment (age eighteen).",
        "The 19th Amendment (prohibiting denial based on sex, 1920) and the 26th Amendment (lowering the voting age to 18, 1971).",
        "The 15th Amendment (prohibiting denial based on age, 1870) and the 24th Amendment (granting women's suffrage, 1964).",
      ],
      correct: 1,
    },
    show: {
      prompt: "An eighth-grade civics panel asks you to trace the constitutional growth of U.S. voting rights across the 15th, 19th, and 26th Amendments, naming who gained the vote in each. Which summary is completely accurate?",
      choices: [
        "The 15th Amendment (1870) barred racial denial of voting (enfranchising Black men, later enforced by the 1965 VRA), the 19th Amendment (1920) enfranchised women nationwide, and the 26th Amendment (1971) lowered the voting age from 21 to 18.",
        "The 15th Amendment (1870) enfranchised women nationwide, the 19th Amendment (1920) lowered the voting age to 18 during World War I, and the 26th Amendment (1971) eliminated property requirements for landowning men.",
        "The 15th, 19th, and 26th Amendments were all ratified together in 1865 immediately after the Civil War to grant voting rights to eighteen-year-olds, women, and freedmen simultaneously.",
      ],
      correct: 0,
      rubric: {
        what: "tracing U.S. voting-rights expansion through the 15th, 19th, and 26th Amendments and identifying who gained the vote in each",
        notYet: "Mixes up the amendment numbers, eras, or groups enfranchised across the 15th, 19th, and 26th Amendments.",
        partly: "Accurately identifies who gained voting rights in two of the three amendments, or omits the chronological progression and enforcement context.",
        yes: "Accurately traces the 15th (1870, race/Black men), 19th (1920, sex/women), and 26th (1971, age 18+) Amendments in sequence with clear civic precision.",
      },
    },
  },
};
