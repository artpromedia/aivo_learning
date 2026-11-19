/**
 * Wave 3 lesson sources — Social Studies Grade 6 Part A (`social-studies-g6a`, Chrono).
 *
 * Covers 43 Grade 6 Social Studies skills across ancient world civilizations,
 * civics, economics, geography in social studies, personal finance, and C3
 * Dimensions 1 & 2 (inquiry, civics, economics). Compiles with `social-studies-g6b`
 * into `social-studies-g6-lessons-fall-2026`.
 */

export const lessons = {
  // =========================================================================
  // PART 1: AIVO GRADE 6 WORLD HISTORY, CIVICS, ECONOMICS, GEOGRAPHY & FINANCE (14 skills)
  // =========================================================================

  "aivo.social-studies.6.ancient-citizenship-today": {
    materials: "Athenian population breakdown chart, U.S. Fourteenth Amendment excerpt card, and a two-column civic comparison organizer",
    stimulus:
      "Comparative Civic Record — Classical Athens (c. 450 BCE) vs. Modern U.S. Constitutional Citizenship\n• Athens (estimated population ~300,000 in Attica): Roughly 40,000 free adult men whose mother and father were both Athenian held full citizenship, voting in the Ekklesia and serving on juries. Women (~40,000 free Athenian women), resident foreigners called metics (~30,000), and enslaved people (~100,000+) were excluded from voting and holding office.\n• Modern U.S. Rule (Fourteenth Amendment, 1868; Nineteenth Amendment, 1920; Voting Rights Act, 1965): Persons born or naturalized in the United States are citizens regardless of gender, ancestry, or wealth, and adult citizens hold equal legal protection and ballot access.",
    teach:
      "Ancient Athens pioneered direct citizen self-government, yet its legal boundary around who counted as a citizen was remarkably narrow. Under Pericles's citizenship law of 451 BCE, only free adult men born to two Athenian parents could speak in the assembly, sit on juries, or own land freely. That meant free Athenian women, foreign-born artisans and merchants known as metics, and the large enslaved workforce were barred from political power even though the city relied on their labor and taxes. By contrast, modern constitutional democracies define citizenship through birthright or legal naturalization open to people of every gender and family background, extending equal civic standing far beyond a small hereditary minority.",
    guided: {
      prompt: "Examine the Classical Athens population record in the stimulus. Which group held voting rights and eligibility for public office in the Athenian assembly?",
      choices: [
        "Free adult men born to two Athenian citizen parents",
        "All free residents of Attica who paid market taxes, including metics and women",
        "Any adult homeowner living inside Athens's walls regardless of birthplace",
      ],
      correct: 0,
      hint: "Look closely at the first bullet of the stimulus to see which three requirements — legal freedom, gender, and parentage — Athens combined.",
    },
    practice: {
      prompt: "A museum exhibit labels Classical Athens 'a society where every resident shared political power equally.' Based on historical evidence from Attica around 450 BCE, which correction is most accurate?",
      choices: [
        "Only wealthy fleet-owning landowners held assembly votes, while poorer free Athenian artisans and small farmers were legally barred from voting.",
        "Resident foreign metics controlled a majority of assembly seats because Athens relied on merchant guilds to direct maritime diplomacy and trade.",
        "Only free adult men born to two Athenian parents held political rights, while women, metics, and enslaved people were excluded.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Classify each person living in fifth-century BCE Athens or a modern constitutional democracy by their legal citizenship standing.",
      pairs: [
        ["A free Athenian weaver's wife born to two Athenian parents in 440 BCE", "Excluded from voting in ancient Athens"],
        ["A Syrian-born bronze merchant paying resident taxes as a metic in Piraeus", "Excluded from voting in ancient Athens"],
        ["A free adult potter born to two Athenian parents attending the Ekklesia", "Full voting citizen in ancient Athens"],
        ["An immigrant engineer who completes the legal naturalization oath in the United States", "Full citizen under modern constitutional rules"],
      ],
    },
    check: {
      prompt: "How does the modern U.S. pathway to citizenship through naturalization differ fundamentally from Pericles's 451 BCE Athenian citizenship law?",
      choices: [
        "Modern U.S. naturalization restricts citizenship to applicants whose grandparents were born in the United States and who own residential property.",
        "Naturalization lets eligible foreign-born residents of any gender become citizens, whereas Athens required Athenian parentage and barred women.",
        "Pericles's 451 BCE law granted full voting citizenship to foreign merchants and craftworkers after five years of paying Piraeus port duties.",
      ],
      correct: 1,
    },
    reteach:
      "Think of citizenship as a circle of legal membership that has widened dramatically over time. In ancient Athens, draw a small inner circle labeled 'Free adult men with two Athenian parents' — roughly one-seventh of the people living in Attica — and place women, metics, and enslaved people outside that political circle. Then draw a much wider modern circle governed by birthright and naturalization, where gender, family origin, and property ownership no longer bar a resident from holding citizenship.",
    transfer: {
      setting: "Naturalization ceremony at courthouse",
      prompt: "At a city courthouse, 65 people born in twelve different countries — including women, teachers, and small-business owners — take the oath to become U.S. citizens. Which historical contrast best highlights what has changed since ancient Athens?",
      choices: [
        "Ancient Athens awarded automatic assembly citizenship every summer to visiting merchants from allied Mediterranean ports who paid residency taxes.",
        "Ancient Athens allowed free women from outside Attica to join the assembly once they completed a separate public oath before city magistrates.",
        "Unlike modern naturalization, ancient Athens barred foreign-born metics and women from joining the voting citizen body.",
      ],
      correct: 2,
    },
    show: {
      prompt: "A sixth-grade history panel asks you to compare ancient Athenian citizenship with citizenship in the United States today. Which response accurately identifies who Athens included, who it left out, and how today's rules differ?",
      choices: [
        "Athens restricted citizenship to free adult men of Athenian parentage — excluding women, metics, and enslaved people — while U.S. rules grant citizenship by birth or naturalization regardless of gender or ancestry.",
        "Athens granted full voting citizenship to all free men and women born anywhere in Greece, whereas modern U.S. constitutional rules limit ballot citizenship to property owners born inside the capital.",
        "Athens allowed enslaved workers and foreign metics to earn assembly votes after military service, whereas modern constitutional democracies prohibit naturalization for adult newcomers born abroad.",
      ],
      correct: 0,
      rubric: {
        what: "comparing ancient Athenian citizenship rules and exclusions with modern constitutional citizenship",
        notYet: "Treats ancient Athens as including all residents or omits the major excluded groups when contrasting it with modern citizenship.",
        partly: "Names who counted as a citizen in Athens or notes one modern difference, but leaves out either an excluded Athenian group or the birthright/naturalization contrast.",
        yes: "Accurately states Athens's narrow criteria, identifies excluded groups (women, metics, enslaved people), and explains how modern birthright and naturalization rules differ.",
      },
    },
  },

  "aivo.social-studies.6.athens-rome-decisions": {
    materials: "two-column Athenian Ekklesia vs. Roman Republic flowchart, magistracy role cards, and civic procedure checklist",
    stimulus:
      "Institutional Comparison — Public Decision-Making in Athens and the Roman Republic\n• Athenian Direct Democracy (c. 450 BCE): Adult male citizens gathered outdoors on the Pnyx hill in the Ekklesia (Assembly) to debate laws, alliances, and war directly; decisions passed by a simple show of hands, and many administrative posts were filled by lottery (sortition).\n• Roman Republic (c. 250 BCE): Citizens elected magistrates — including two Consuls with mutual veto power and Tribunes of the Plebs who could block laws harming commoners — while the Senate advised on treaties and treasury spending, and citizen assemblies voted in group blocs.",
    teach:
      "Both classical Athens and the Roman Republic rejected rule by a single hereditary king, yet they built very different engines for settling public questions. In Athens, citizens practiced direct democracy: they walked up the Pnyx hill, listened to speeches in person, and voted directly on whether to build ships or sign a truce, while filling council seats by lottery so wealth alone could not buy office. The Roman Republic instead relied on representative magistrates and institutional checks: citizens elected two Consuls for one-year terms so either could veto the other, Tribunes of the Plebs could halt decrees unfair to common citizens, and the Senate weighed long-term foreign policy. Comparing both systems reveals a lasting civic trade-off between direct citizen voting and elected checks and balances.",
    guided: {
      prompt: "Based on the Institutional Comparison stimulus, what distinctive feature separated how the Roman Republic settled major public questions from the Athenian Ekklesia?",
      choices: [
        "Rome selected its two annual Consuls by drawing random lottery tiles from every neighborhood household each morning.",
        "Rome relied on elected magistrates like Consuls and Tribunes with veto checks alongside an advisory Senate.",
        "Rome required every registered citizen across the Italian peninsula to vote in person by show of hands on each treaty.",
      ],
      correct: 1,
      hint: "Compare the bullet for the Roman Republic with Athens's show-of-hands assembly: notice who carried out daily decisions and held veto power in Rome.",
    },
    practice: {
      prompt: "Suppose a Mediterranean city-state grows to cover hundreds of miles so most citizens can no longer travel weekly to one hilltop meeting. Which civic design drawn from our comparison addresses that scale problem?",
      choices: [
        "Adopting Rome's model of electing accountable representatives and magistrates with limited terms and veto checks.",
        "Requiring every farmer across distant provinces to travel weekly to the capital hilltop for a direct show-of-hands assembly.",
        "Replacing all citizen assemblies with a single hereditary monarch who appoints lifetime provincial judges without review.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each ancient political practice to whether it belonged to the Athenian direct democracy or the Roman Republic.",
      pairs: [
        ["Citizens gathering on the Pnyx hill to vote directly on war or peace by show of hands", "Athenian Assembly (direct democracy)"],
        ["Selecting Boule council members by random lottery (sortition)", "Athenian Assembly (direct democracy)"],
        ["Electing two annual Consuls who could each veto the other's orders", "Roman Republic (representative checks)"],
        ["Empowering Tribunes of the Plebs to block actions that harmed common citizens", "Roman Republic (representative checks)"],
      ],
    },
    check: {
      prompt: "Why did Athens use a lottery (sortition) for many council seats while Rome paired two Consuls with one-year terms and veto power?",
      choices: [
        "Both republics structured executive offices so wealthy generals could hold lifetime commands without interference from common citizens.",
        "Athens used sortition to stop ordinary citizens from speaking in public, whereas Rome paired Consuls because it banned annual elections.",
        "Each republic built a check against one-person rule — using random rotation in Athens and divided, time-limited offices in Rome.",
      ],
      correct: 2,
    },
    reteach:
      "Picture two different rooms where a big decision gets made. Room 1 is Athens's outdoor hilltop: every eligible citizen walks in and raises a hand directly on the proposal itself — no representative votes on their behalf. Room 2 is the Roman Forum: citizens elect officials like Consuls and Tribunes to act for them, while the Senate advises and officials check one another with vetoes. Whenever you compare Athens and Rome, ask two quick questions: 'Did citizens vote on the law directly, or elect officers to act?' and 'How was power checked?'",
    transfer: {
      setting: "Middle school student governance redesign",
      prompt: "A middle school of 900 students is deciding whether to vote on every club budget in an all-school town hall or elect homeroom delegates plus two co-presidents who must both sign spending bills. Which historical pairing matches those two proposals?",
      choices: [
        "The all-school town hall mirrors Athens's direct assembly, while delegates with dual co-presidents mirror Rome's republic.",
        "The all-school town hall mirrors the Roman Senate's lifetime debates, while dual co-presidents mirror Athens's random citizen lottery.",
        "Both school proposals imitate the Roman Consulate directly because neither plan lets ordinary students review club budgets.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which comparison accurately captures one defining decision-making feature of the Athenian Assembly and one defining feature of the Roman Republic?",
      choices: [
        "The Athenian Assembly elected a permanent Senate of wealthy landowners to pass decrees, while the Roman Republic selected its annual Consuls strictly by random lottery.",
        "In Athens, eligible citizens debated and voted directly on laws in the Ekklesia, whereas in Rome citizens elected veto-wielding Consuls alongside an advisory Senate.",
        "Both Athens and the Roman Republic prohibited public citizen voting and delegated every domestic tax decision to hereditary military commanders.",
      ],
      correct: 1,
      rubric: {
        what: "comparing decision-making in the Athenian Assembly and the Roman Republic with one defining feature of each",
        notYet: "Mixes up direct assembly voting with Roman magistracies or describes both governments as identical.",
        partly: "Identifies an accurate feature of either Athens or Rome, but leaves the second government vague or incomplete.",
        yes: "Clearly contrasts Athens's direct citizen voting in the Ekklesia with Rome's elected magistrates, veto checks, and advisory Senate.",
      },
    },
  },

  "aivo.social-studies.6.checking-vs-savings": {
    materials: "side-by-side bank account disclosure cards, mock monthly ledger sheet, and fee-alert highlighter strips",
    stimulus:
      "Account Disclosure Summary — Oakridge Community Credit Union\n• Everyday Checking Account: 0.05% APY; includes debit card, online bill pay, and paper checks; unlimited daily transactions; $10 monthly maintenance fee (waived with $300 average balance or direct deposit); $30 overdraft fee if a purchase exceeds the balance.\n• Goal-Builder Savings Account: 4.10% APY; no paper checks or everyday debit card; designed for emergency funds and multi-month goals; up to 6 free electronic transfers per month ($5 fee per additional transfer); $25 minimum opening deposit.",
    teach:
      "Checking and savings accounts are built for two distinct financial jobs, and matching each dollar to the right account prevents unnecessary fees while helping your money grow. A checking account acts like an everyday transaction hub: you deposit paychecks there and use a debit card, online bill pay, or checks to cover recurring expenses like rent and groceries, watching closely for overdraft fees if you spend past zero or monthly maintenance fees if your balance dips below the waiver threshold. A savings account acts like a protected vault for emergency reserves and future goals: it pays a noticeably higher interest rate (4.10% APY versus 0.05% APY at Oakridge), yet it limits frequent withdrawals — charging $5 after six transfers in a month — to discourage impulse spending.",
    guided: {
      prompt: "Review Oakridge Community Credit Union's disclosure summary. Which fee or rule must a checking-account holder monitor most closely when making daily debit purchases?",
      choices: [
        "A $5 excess-transfer charge applied after moving funds electronically more than six times in a calendar month",
        "A strict credit-union rule barring members from paying neighborhood groceries or utility bills electronically",
        "A $30 overdraft fee whenever a debit purchase exceeds the money currently in the account",
      ],
      correct: 2,
      hint: "Scan the Everyday Checking bullet for what happens when spending exceeds the available balance.",
    },
    practice: {
      prompt: "Jordan works a weekend lawn-care route and wants one place to hold $650 he is setting aside for a refurbished laptop next spring without touching it for snacks, while earning meaningful interest. Which account fits that goal, and what limit should he keep in mind?",
      choices: [
        "Everyday Checking, because it pays 4.10% APY on stored balances and waives all fees even if the balance drops below zero.",
        "Goal-Builder Savings, which earns 4.10% APY on stored goals while limiting free electronic transfers to six per month.",
        "Everyday Checking, because Goal-Builder Savings refuses deposits from weekend cash earnings and caps balances at $300.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each banking feature, purpose, or fee alert to whether it typically belongs to a checking account or a savings account.",
      pairs: [
        ["Paying monthly rent, transit passes, and groceries with a debit card or online bill pay", "Checking account"],
        ["Watching for a $30 overdraft fee when a debit purchase exceeds the available balance", "Checking account"],
        ["Earning a higher APY on an emergency reserve or future college/equipment fund", "Savings account"],
        ["Watching for an excess-withdrawal fee after more than six monthly transfers", "Savings account"],
      ],
    },
    check: {
      prompt: "Priya keeps her entire $420 monthly grocery and bus budget inside her savings account and transfers $15 to her card ten different times in March. Using Oakridge's rules, what predictable cost does her setup trigger?",
      choices: [
        "She pays $20 in excess-transfer fees (four transfers beyond six free at $5 each) because savings accounts restrict frequent withdrawals.",
        "She triggers four separate $30 overdraft penalties ($120 total) because Goal-Builder Savings rejects any transfer below $25 automatically.",
        "She forfeits her 4.10% interest rate permanently and Oakridge converts her savings balance into a high-interest credit-card account.",
      ],
      correct: 0,
    },
    reteach:
      "Think of a checking account as your 'front pocket' and a savings account as your 'locked shelf.' Money you need this week for bills, lunch, and bus fare belongs in checking, where debit cards and bill pay move easily — just keep a cushion above $0 to avoid overdraft fees and meet any minimum-balance waiver. Money you want to protect and grow belongs in savings, where higher interest rewards patience and monthly transfer caps remind you not to raid it every other day.",
    transfer: {
      setting: "Opening a teen youth bank account",
      prompt: "When Maya starts a part-time tutoring job earning $240 a month, she plans to spend $90 on monthly supplies and set aside $150 toward a summer robotics camp. What account setup matches both needs cleanly?",
      choices: [
        "Deposit all $240 into savings and make twenty small debit transfers from savings each month so every dollar earns 4.10% interest.",
        "Put the $90 spending allowance in checking for daily purchases and transfer $150 monthly to savings for higher interest.",
        "Leave all $240 inside checking even with the $10 monthly maintenance fee, since savings accounts cannot hold tuition goals.",
      ],
      correct: 1,
    },
    show: {
      prompt: "A friend asks how checking and savings accounts differ before visiting a credit union. Which explanation accurately states each account's purpose and names a real fee or limit to watch on each?",
      choices: [
        "Checking accounts are built for long-term goals with high interest and six-transfer limits, while savings accounts handle daily checks and carry $30 overdraft penalties.",
        "Checking and savings accounts pay identical 4.10% interest rates with unlimited check-writing, so the only cost to watch is a $10 fee for mailed paper statements.",
        "Checking handles daily spending and bills — watching for overdraft or maintenance fees — while savings stores goals at higher interest with monthly transfer limits.",
      ],
      correct: 2,
      rubric: {
        what: "comparing the purpose and key fees or limits of checking versus savings accounts",
        notYet: "Reverses the purposes of checking and savings accounts or omits concrete fees and limits.",
        partly: "Correctly states what each account is used for, but names a fee or limit for only one of the two accounts.",
        yes: "Accurately distinguishes everyday transaction use (checking) from interest-earning storage (savings) and identifies a realistic fee or limit for each.",
      },
    },
  },

  "aivo.social-studies.6.compound-beats-simple": {
    materials: "five-year interest comparison table, calculator, and two-color growth graph grid",
    stimulus:
      "Five-Year Growth Table — Same $1,000.00 Deposit at 10% Annual Interest\n• Year 0: Simple = $1,000.00 | Compound = $1,000.00\n• Year 1: Simple = $1,100.00 (+$100.00) | Compound = $1,100.00 (+$100.00)\n• Year 2: Simple = $1,200.00 (+$100.00) | Compound = $1,210.00 (+$110.00)\n• Year 3: Simple = $1,300.00 (+$100.00) | Compound = $1,331.00 (+$121.00)\n• Year 4: Simple = $1,400.00 (+$100.00) | Compound = $1,464.10 (+$133.10)\n• Year 5: Simple = $1,500.00 (+$100.00) | Compound = $1,610.51 (+$146.41)",
    teach:
      "Simple interest and compound interest look identical at the end of Year 1, which fools many savers into thinking they behave the same. Look closely at the five-year table for a $1,000 deposit at 10% annual interest: simple interest pays 10% of the original $1,000 principal every single year, adding a flat $100 each time to finish at $1,500.00. Compound interest instead calculates each new year's 10% on the entire updated balance — your original deposit plus all past interest! Because Year 2 earns 10% of $1,100 ($110) and Year 5 earns 10% of $1,464.10 ($146.41), the compound balance climbs to $1,610.51, beating simple interest by $110.51 on the exact same deposit.",
    guided: {
      prompt: "Look at Year 2 and Year 3 in the five-year table for the $1,000 deposit at 10%. Why does the compound account earn $121.00 during Year 3 while the simple account still earns $100.00?",
      choices: [
        "Compound interest applies 10% to the $1,210.00 Year 2 balance, while simple interest applies 10% only to the original $1,000.00.",
        "The bank automatically raised the compound account's annual percentage rate from 10% up to 12.1% at the start of Year 3.",
        "The simple-interest saver withdrew $210.00 of accumulated earnings right before Year 3 interest was calculated.",
      ],
      correct: 0,
      hint: "Compute 10% of $1,210.00 and compare it with 10% of the starting $1,000.00 deposit.",
    },
    practice: {
      prompt: "Suppose two savers each deposit $500.00 at 10% annual interest for 3 years. Saver A earns simple interest; Saver B earns interest compounded annually. What are their exact Year 3 balances?",
      choices: [
        "Saver A ends with $650.00, and Saver B also ends with $650.00 because compounding never adds extra dollars until after Year 4.",
        "Saver A ends with $650.00, while Saver B reaches $665.50 — pulling ahead by $15.50.",
        "Saver A reaches $665.50, while Saver B ends with $650.00 because simple interest pays a larger percentage during the opening three years.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each milestone on a $1,000 deposit earning 10% annually to the exact dollar figure or comparison it represents.",
      pairs: [
        ["Year 1 balance for BOTH simple and compound accounts", "$1,100.00 (tie after one year)"],
        ["Year 5 ending balance under simple interest (+$100 per year)", "$1,500.00"],
        ["Year 5 ending balance under annual compound interest", "$1,610.51"],
        ["Extra interest earned by compounding over five years ($1,610.51 - $1,500.00)", "$110.51 compound advantage"],
      ],
    },
    check: {
      prompt: "An investor puts $2,000.00 into an account earning 5% annual interest for 2 years. How much more does annual compounding generate by the end of Year 2 compared with simple interest?",
      choices: [
        "$100.00 more ($2,300.00 vs. $2,200.00), because annual compounding doubles the 5% interest rate to 10% during the second year.",
        "$0.00 more ($2,200.00 for both accounts), because compounding produces the exact same total as simple interest during the first two years.",
        "$5.00 more ($2,205.00 vs. $2,200.00), because Year 2 earns 5% on Year 1's $100.00 interest.",
      ],
      correct: 2,
    },
    reteach:
      "Use a step-by-step table rule whenever you compare simple and compound growth. For the Simple column, freeze the base: calculate interest once from Year 0 and add that same fixed dollar step down every row. For the Compound column, update the base every row: multiply the previous year's total balance by `(1 + rate)` so last year's interest starts working alongside your original deposit. Watching the gap widen row by row — $0 in Year 1, $10 in Year 2, $31 in Year 3, $64.10 in Year 4, $110.51 in Year 5 — makes the curve unmistakable.",
    transfer: {
      setting: "Youth credit union savings plan",
      prompt: "Elena deposits $400.00 of babysitting earnings into a youth certificate paying 10% annually for 3 years. If the certificate compounds annually instead of paying simple interest, how will her Year 3 total compare?",
      choices: [
        "Both certificates finish at $520.00 because Elena never adds extra deposits beyond her initial $400.00 principal.",
        "Annual compounding reaches $532.40 versus $520.00 under simple interest — $12.40 more from interest-on-interest.",
        "Simple interest reaches $544.00 by Year 3 while annual compounding stalls at $484.00 due to a compounding reset.",
      ],
      correct: 1,
    },
    show: {
      prompt: "A classmate builds a three-year table for an $800.00 deposit at 10% annual interest. Which pair of Year 3 totals correctly demonstrates compound interest pulling ahead of simple interest?",
      choices: [
        "Simple interest reaches $1,040.00 ($80/year × 3), while compounding reaches $1,064.80 ($880 → $968 → $1,064.80), $24.80 ahead.",
        "Simple interest reaches $1,040.00 across three years, while compounding reaches $1,048.00 because only Year 1's $80 earns extra interest.",
        "Simple interest reaches $1,064.80 across three years, while compounding ends at $1,040.00 because the bank deducts an annual rollover charge.",
      ],
      correct: 0,
      rubric: {
        what: "building and verifying a multi-year table showing compound interest outgrowing simple interest on the same deposit",
        notYet: "Applies the same flat annual dollar gain to compound interest or computes balances that invert simple and compound totals.",
        partly: "Calculates simple interest accurately across years, but miscalculates one compound year's updated base.",
        yes: "Computes both simple and compound balances accurately year by year and explains that compounding pulls ahead by earning interest on prior interest.",
      },
    },
  },

  "aivo.social-studies.6.economic-systems-sort": {
    materials: "three economic-system criterion cards (traditional, command, market) and four society case-study briefs",
    stimulus:
      "Three Core Economic Questions Every Society Answers: (1) What goods and services will be produced? (2) How will they be produced? (3) For whom will they be produced?\n• Society X (Andean Highland Ayllu): Families farm terraced potatoes and weave alpaca cloth using inherited methods passed down by elders; harvests are shared through customary kin obligations.\n• Society Y (State Five-Year Ministry): Central government planners set steel and tractor quotas for every factory, assign workers to state plants, and distribute apartments through official ration lists.\n• Society Z (Coastal Port Guilds & Shops): Independent bakers, shipwrights, and buyers negotiate prices freely; shops expand popular goods when customers are willing to pay more.",
    teach:
      "Every society — ancient or modern — faces scarcity and must decide what to make, how to make it, and who receives the output. Economists sort those systems into three classic models based on who holds decision-making authority. In a traditional economy like Society X, inherited custom, ancestry, and community norms guide farming, craft methods, and sharing. In a command economy like Society Y, central government authorities issue production quotas, set wages, and allocate goods by official plan. In a market economy like Society Z, decentralized buyers and sellers coordinate through voluntary trade and price signals — though most real nations today operate mixed economies combining market exchange with public rules.",
    guided: {
      prompt: "Using the three society briefs in the stimulus, which classification and justification accurately identifies Society Y?",
      choices: [
        "Traditional economy, because state factories pass down ancestral metalworking habits and divide apartments through kin obligations.",
        "Market economy, because tractor buyers negotiate prices directly with independent plant owners who expand profitable lines.",
        "Command economy, because central planners set quotas, assign workers, and distribute housing by official lists.",
      ],
      correct: 2,
      hint: "Ask who decides 'what, how, and for whom' in Society Y — elders, individual buyers, or a central ministry?",
    },
    practice: {
      prompt: "In an Arctic village, hunting crews follow ancestral seasonal calendars, divide seal and caribou catches among elders and households by long-standing custom, and teach teenagers traditional kayak-building skills. Which economic system describes this village, and why?",
      choices: [
        "A traditional economy, because inherited customs and community norms guide what is produced, how it is made, and who receives it.",
        "A command economy, because a national parliament issues five-year kayak production quotas and regulates daily caribou rations.",
        "A market economy, because elders auction hunting rights to the highest outside commercial bidders and adjust fees by weekly demand.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each real or historical economic arrangement into the economic system it best illustrates.",
      pairs: [
        ["Central ministry fixing annual shoe quotas and uniform state store prices", "Command economy"],
        ["Village potters inheriting family kiln designs and trading wares by festival custom", "Traditional economy"],
        ["Competing cafés adjusting pastry menus and prices based on customer demand", "Market economy"],
        ["Government board assigning graduating engineers to state power plants", "Command economy"],
      ],
    },
    check: {
      prompt: "A bustling riverside town has twelve rival bicycle shops that lower prices during slow winter months, introduce e-bikes when commuters ask for them, and hire extra mechanics when orders surge. Which evidence justifies classifying this town's bicycle sector as a market economy?",
      choices: [
        "A municipal ministry publishes five-year bicycle output quotas and fixes identical winter clearance prices for every mechanic.",
        "Decentralized buyers and competing sellers coordinate output, hiring, and prices through voluntary exchange.",
        "Ancestral guild rules restrict wheel repairs strictly to eldest sons of master blacksmiths following inherited seasonal norms.",
      ],
      correct: 1,
    },
    reteach:
      "When classifying any society, run a quick 'Who's Holding the Steering Wheel?' test on the three economic questions. If **custom and ancestry** hold the wheel (people make what their grandparents made and share by tradition), label it **traditional**. If **central officials** hold the wheel (a ministry sets quotas, prices, and worker assignments), label it **command**. If **buyers, sellers, and price signals** hold the wheel (firms chase profit and shoppers choose freely), label it **market**.",
    transfer: {
      setting: "Evaluating a historical trade kingdom",
      prompt: "In ancient Inca highland provinces, imperial storehouses directed by royal officials collected tribute grain, assigned rotating mita labor teams to build roads, and distributed food during droughts according to state census rolls. How should a historian classify that imperial tribute sector?",
      choices: [
        "Command-oriented, because central imperial officials directed labor assignments, tribute production, and state distribution.",
        "Pure market, because private merchants auctioned imperial road-maintenance contracts and priced census grain at open exchanges.",
        "Pure market, because travelers bid competitively on royal storehouse rations whenever highland droughts reduced regional harvests.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Review three short profiles: (1) A highland herding clan divides wool by elder custom; (2) A national planning board sets grain prices and factory targets; (3) Private bakeries compete for shoppers by testing new recipes and discounts. Which choice classifies all three societies accurately with sound economic justifications?",
      choices: [
        "(1) Market (rural wool trade), (2) Traditional (state farming targets), and (3) Command (bakeries setting daily discount rules for shoppers).",
        "(1) Command (elders enforcing strict wool quotas), (2) Market (planning boards pricing grain), and (3) Traditional (bakeries keeping ancient recipes).",
        "(1) Traditional (guided by custom), (2) Command (directed by central planners), and (3) Market (coordinated by competing sellers and buyers).",
      ],
      correct: 2,
      rubric: {
        what: "classifying described societies as traditional, command, or market economies and justifying each label",
        notYet: "Assigns economic-system labels based on the goods produced (such as wool vs. factories) rather than who answers what, how, and for whom.",
        partly: "Classifies two of the three societies accurately or names the right labels without citing the decision-making mechanism.",
        yes: "Accurately classifies all three societies and justifies each placement by citing custom, central planning, or voluntary price signals.",
      },
    },
  },

  "aivo.social-studies.6.flood-farming-civilizations": {
    materials: "layered Nile and Tigris-Euphrates physical relief maps, seasonal flood calendar strip, and silt-deposit diagram",
    stimulus:
      "Physical Map Brief — Two Early River-Valley Floodplains\n• Nile River Valley (Egypt): Summer monsoon rains in the Ethiopian Highlands swelled the Nile predictably between July and October, spreading dark, nutrient-rich black silt (kemet) across narrow valley fields surrounded by protective desert.\n• Tigris & Euphrates Rivers (Mesopotamia): Melting snow from the Taurus and Zagros Mountains caused fast, less predictable spring floods across a flat plain, depositing fertile alluvial soil that Sumerian farmers managed through dikes, levees, and branching irrigation canals.",
    teach:
      "At first glance, river floods sound purely destructive, yet physical maps of Egypt and Mesopotamia show why seasonal flooding launched the world's earliest farming civilizations. Both regions sit in arid or semi-arid climate zones where rainfall alone could not grow enough wheat or barley to feed large towns. Each year, high water from distant mountain rains or snowmelt overflowed riverbanks and left behind mineral-rich silt — fresh natural fertilizer that renewed exhausted topsoil without chemical inputs. Because the Nile flooded gently on a reliable summer schedule while the Tigris and Euphrates surged less predictably in spring, Egyptian farmers timed planting right after waters receded, whereas Mesopotamian cities engineered levees and canal networks to tame surges and carry river water to dry fields.",
    guided: {
      prompt: "Using the Physical Map Brief, what shared physical benefit did seasonal river flooding deliver to farmers along both the Nile and the Tigris-Euphrates?",
      choices: [
        "Year-round coastal rainstorms that watered inland fields directly and removed any need for river canals",
        "Fresh deposits of nutrient-rich silt and water that turned arid valley land into fertile cropland",
        "Dense upland pine forests along both valleys that shielded crops from desert windstorms all summer",
      ],
      correct: 1,
      hint: "Look for the soil material mentioned in both bullets that made desert-bordered fields fertile.",
    },
    practice: {
      prompt: "Physical maps show Mesopotamia sitting on a wide, flat plain fed by spring snowmelt from northern mountains, while Egypt's Nile flows through a narrow valley fed by regular East African summer rains. How did that geographic difference shape farming infrastructure?",
      choices: [
        "Egyptian villages abandoned valley grain agriculture altogether and relied on cedar timber imports from northern highland mountains.",
        "Mesopotamian villages built zero canals or dikes because flat alluvial plains naturally hold standing rainwater throughout the summer.",
        "Mesopotamian cities built levees and canals to tame erratic spring surges, while Egyptians timed basins to regular summer floods.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each physical-map feature or farming adaptation into whether it describes Ancient Egypt (Nile) or Ancient Mesopotamia (Tigris-Euphrates).",
      pairs: [
        ["Predictable July–October floods fed by Ethiopian Highland summer rains", "Ancient Egypt (Nile Valley)"],
        ["Dark fertile floodplain silt called 'kemet' bordered tightly by desert cliffs", "Ancient Egypt (Nile Valley)"],
        ["Less predictable spring floods driven by Taurus and Zagros mountain snowmelt", "Ancient Mesopotamia (Tigris-Euphrates)"],
        ["Extensive network of levees, dikes, and canals across a flat alluvial plain", "Ancient Mesopotamia (Tigris-Euphrates)"],
      ],
    },
    check: {
      prompt: "Why does a physical map of Egypt show dense ancient settlements clustered within a few miles of the Nile River rather than spread evenly across the surrounding Sahara?",
      choices: [
        "Only the river's annual flood zone received the water and fresh silt needed for reliable crops in an arid desert.",
        "Old Kingdom pharaohs issued strict royal decrees prohibiting villages from digging wells more than ten miles from the riverbanks.",
        "The outer Sahara Desert received far heavier summer storms than the Nile Delta, washing away young wheat and flax seeds.",
      ],
      correct: 0,
    },
    reteach:
      "Connect three map clues in a chain whenever you study ancient river-valley farming: **Dry climate + Distant mountain runoff = Lifeline floodplain.** Without annual floods, dry desert soils could not support thousands of people. With annual floods, rivers delivered both irrigation moisture and fresh silt fertilizer right onto the valley floor, rewarding communities that built basins, levees, and calendars to capture the water safely.",
    transfer: {
      setting: "Indus Valley physical map analysis",
      prompt: "A physical map of South Asia shows the Indus River carrying Himalayan snowmelt and monsoon runoff across a dry northwestern plain where Harappan farmers grew wheat, barley, and cotton. Which geographic explanation aligns with Egypt and Mesopotamia?",
      choices: [
        "Harappan cities avoided the floodplain completely and grew their staple grains on irrigated glacier slopes in the high Himalayas.",
        "Saltwater tides from the Arabian Sea surged upstream each winter to fertilize inland Harappan barley and cotton fields.",
        "Seasonal runoff from distant mountains flooded dry valley flats with fresh silt and irrigation water, enabling stable crop harvests.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Using physical-map evidence from two ancient river civilizations, which explanation best accounts for how river flooding supported large-scale farming?",
      choices: [
        "Seasonal floods stripped away topsoil down to bedrock so Egyptian and Mesopotamian engineers could lay stone trade roads rather than plowed grain fields.",
        "Along both the Nile and Tigris-Euphrates, floods delivered water and fresh silt across arid land, managed via Egyptian basins and Mesopotamian dikes and canals.",
        "River flooding aided agriculture primarily by trapping monsoon moisture inside northern mountain valleys so dry lowland barley crops never got waterlogged.",
      ],
      correct: 1,
      rubric: {
        what: "explaining how seasonal river flooding supported farming in two ancient civilizations using physical-map evidence",
        notYet: "Describes flooding solely as a disaster or omits how water and silt enabled farming in two named civilizations.",
        partly: "Explains the role of silt and water in one civilization accurately, or mentions two civilizations without linking them to physical geography.",
        yes: "Uses physical geography of two ancient river civilizations to explain how floodwater, renewed silt, and human water management made large-scale agriculture possible.",
      },
    },
  },

  "aivo.social-studies.6.law-codes-fairness": {
    materials: "side-by-side primary-source rule excerpts (Code of Hammurabi and Ashoka's Rock Edicts) and a fairness-criteria matrix",
    stimulus:
      "Primary-Source Rule Excerpts on Fair Treatment\n• Code of Hammurabi (Babylon, c. 1754 BCE, carved on public stone stele):\n  – Law 196: 'If a man put out the eye of another [noble] man, his eye shall be put out.'\n  – Law 198: 'If he put out the eye of a freed commoner, he shall pay one mina of silver.'\n• Rock Edicts of Ashoka (Mauryan Empire, c. 260 BCE, carved on pillars across India):\n  – Pillar Edict IV: 'There should be uniformity in judicial procedure and uniformity in punishment.'\n  – Rock Edict XI: 'Proper behavior toward servants and employees, respect for mother and father, generosity to friends and ascetics.'",
    teach:
      "Ancient societies carved laws and moral codes onto stone steles and pillars so people could know what counted as fair treatment — yet different civilizations defined fairness in striking, contrasting ways. Babylon's Code of Hammurabi introduced clear, written, proportional retaliation ('an eye for an eye') to stop endless blood feuds, but Laws 196 and 198 show that fairness depended heavily on social rank: harming a noble drew physical retaliation, whereas harming a commoner brought a silver fine. Over a millennium later, Mauryan Emperor Ashoka's Rock and Pillar Edicts grounded fairness in *dhamma* — moral duty, compassion toward servants and prisoners, and 'uniformity in judicial procedure and punishment' across the empire. Reading specific rules side by side lets historians test how each society balanced order, hierarchy, and equal dignity.",
    guided: {
      prompt: "Compare Law 196 and Law 198 from the Code of Hammurabi in the stimulus. What do those two rules reveal about how Babylon defined fair treatment?",
      choices: [
        "Penalties depended on the victim's social rank: equal retaliation for nobles versus a silver fine when a commoner was injured.",
        "Every resident of Babylon — noble, freed commoner, or enslaved laborer — faced identical physical retaliation in royal courts.",
        "Hammurabi outlawed all silver fines in Babylon and required private families to forgive accidental eye injuries without trial.",
      ],
      correct: 0,
      hint: "Contrast the consequence in Law 196 (when another noble is injured) with Law 198 (when a freed commoner is injured).",
    },
    practice: {
      prompt: "Look closely at Ashoka's Pillar Edict IV ('uniformity in judicial procedure and uniformity in punishment') and Rock Edict XI ('proper behavior toward servants'). How did Ashoka's vision of fairness differ from Hammurabi's rank-based scale?",
      choices: [
        "Ashoka dissolved royal courts across the Mauryan Empire and allowed noble families to settle every property dispute by private revenge.",
        "Ashoka restricted uniform courtroom procedures strictly to imperial tax collectors while exempting employers from humane obligations.",
        "Ashoka promoted uniform judicial procedures and humane conduct toward servants rather than scaling penalties by noble rank.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each specific ancient rule or principle to the law code or belief system that established it.",
      pairs: [
        ["Scaling retaliation versus silver fines according to whether the victim was noble or commoner", "Code of Hammurabi (Babylon)"],
        ["Publishing a written stone stele to curb private revenge with proportional penalties", "Code of Hammurabi (Babylon)"],
        ["Demanding uniformity in courtroom procedure and humane care for servants through dhamma", "Ashoka's Edicts (Mauryan Empire)"],
        ["Teaching reciprocal fairness ('Do not impose on others what you yourself do not desire')", "Confucian Analects (Ancient China)"],
      ],
    },
    check: {
      prompt: "In ancient Rome (c. 450 BCE), plebeians forced patricians to engrave the Twelve Tables in the public Forum so unwritten customs could no longer be twisted in secret. What idea of fairness did both Hammurabi's stele and Rome's Twelve Tables share, despite later limits?",
      choices: [
        "Both engraved codes abolished social hierarchies immediately and granted full legal equality to enslaved residents and women.",
        "Both codes published laws visibly in writing so judges could not invent secret penalties on the spot.",
        "Both engraved codes prohibited independent merchants from signing written grain contracts or collecting silver debts in court.",
      ],
      correct: 1,
    },
    reteach:
      "When comparing two ancient codes on fairness, ask three sharp evidence questions and cite one rule for each: (1) **Was the rule written in public?** (2) **Did the rule treat every social class the same, or adjust penalties by status?** (3) **Did fairness aim mainly at strict proportional punishment, or at moral care and uniform courts?** Citing one concrete line — like Hammurabi's Law 196/198 alongside Ashoka's Pillar Edict IV — turns a vague opinion into strong historical proof.",
    transfer: {
      setting: "Curating a museum civics exhibit",
      prompt: "A museum asks sixth graders to write a plaque contrasting the Babylonian stele of Hammurabi with Confucius's Analects on how to build a fair community. Which plaque text accurately cites a rule from each tradition?",
      choices: [
        "Both Hammurabi's stele and Confucius's Analects argued that written codes and moral duties are unnecessary once merchants fix fair silver prices.",
        "Hammurabi urged rulers to abolish courtroom penalties through personal mercy, while Confucius prescribed strict eye-for-an-eye retaliation between nobles.",
        "Hammurabi set rank-graded punishments (eye-for-eye for nobles vs. silver fines for commoners), while Confucius taught reciprocal duty ('do not impose on others what you do not desire').",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which comparative analysis accurately explains how two ancient law codes defined fair treatment and cites a specific rule from each?",
      choices: [
        "Hammurabi used class-based penalties — equal retaliation for nobles (Law 196) versus silver fines for commoners (Law 198) — while Ashoka's Pillar Edict IV urged uniform judicial procedure and humane care for servants.",
        "Hammurabi's Law 196 mandated identical silver fines across every Babylonian social rank, whereas Ashoka's Pillar Edict IV prescribed harsher physical retaliation whenever a royal noble was injured.",
        "Neither Hammurabi's stone stele nor Ashoka's Mauryan pillar edicts addressed courtroom fairness or treatment of workers, focusing strictly on temple offerings and royal road mileage markers.",
      ],
      correct: 0,
      rubric: {
        what: "comparing how two ancient law codes or belief systems defined fair treatment with one cited rule from each",
        notYet: "Summarizes fairness in general terms without comparing two specific traditions or citing a rule from either.",
        partly: "Accurately describes one ancient code with a rule, but omits a concrete rule or contrast for the second code.",
        yes: "Contrasts how two ancient codes or belief systems defined fair treatment and supports both sides with accurate cited rules.",
      },
    },
  },

  "aivo.social-studies.6.product-web-interdependence": {
    materials: "supply-web node cards (materials, workers, transport), yarn connectors, and a smartphone/notebook supply-chain diagram",
    stimulus:
      "Product Supply Web — One Spiral School Notebook ($2.50)\n• Raw Materials: Pine timber harvested in Oregon; bauxite mined for aluminum/steel wire; petroleum-based ink pigments; starch adhesive from Midwest corn.\n• Specialized Workers: Loggers, pulp-mill technicians, chemical engineers, wire-drawers, printing-press operators, graphic designers, warehouse packers, retail clerks.\n• Transport Links: Logging trucks → freight rail to paper mill → cargo containers & highway semis → regional distribution hub → neighborhood stationery store.",
    teach:
      "Even a $2.50 spiral notebook on your desk is virtually impossible for one person to manufacture alone from scratch. Behind that single item sits a vast web of **specialization** — where workers and regions focus on the narrow task they perform most efficiently, from forestry and pulp milling to metal wire drawing and press operation. Because each specialist produces only one piece of the puzzle, every link creates **economic interdependence**: the printing plant relies on loggers and freight rail, retail shelves rely on warehouse teams, and students rely on all of them at once. Mapping materials, specialized workers, and transport routes reveals why a disruption at just one node ripples across the entire product web.",
    guided: {
      prompt: "Examine the Spiral School Notebook supply web in the stimulus. How do the workers and transport links demonstrate economic interdependence?",
      choices: [
        "One single stationery-store clerk harvests Oregon timber, draws steel wire, mixes cornstarch glue, and prints every notebook independently.",
        "Specialists in forestry, pulp mills, wire plants, printing, and freight each rely on other stages to deliver the finished notebook.",
        "Regional distribution hubs manufacture finished notebooks completely indoors without relying on timber harvesters, metal mills, or retail stores.",
      ],
      correct: 1,
      hint: "Trace the arrows from raw materials through specialized jobs and freight links to see whether any single group completes the whole notebook alone.",
    },
    practice: {
      prompt: "Suppose a winter mudslide closes the freight rail line connecting Oregon pulp mills to the paper-cutting factory for three weeks. What does the concept of interdependence predict?",
      choices: [
        "Downstream paper-cutters, binders, and stationery stores face delays or higher costs because they rely on steady pulp deliveries.",
        "Neighborhood stationery stores immediately harvest pine timber behind their parking lots and mill fresh paper sheets with zero supply delay.",
        "Only Oregon logging trucks feel any slowdown, because modern notebook factories cut ruled sheets without receiving wood pulp from rail lines.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each element in the supply web of a pair of canvas sneakers into its exact category: raw material, specialized worker, or transport link.",
      pairs: [
        ["Natural rubber latex tapped in Southeast Asian groves", "Raw material"],
        ["Industrial pattern-maker calibrating outsole molds", "Specialized worker"],
        ["Container ship crossing the Pacific to a West Coast port", "Transport link"],
        ["Quality-control seamstress stitching reinforced eyelets", "Specialized worker"],
      ],
    },
    check: {
      prompt: "Why does specializing into separate roles — miners, mill technicians, machinists, truck drivers, and store clerks — allow a society to make far more notebooks at $2.50 than if every family built its own from scratch?",
      choices: [
        "Specialization eliminates raw-material extraction and long-distance shipping completely so factories pay zero input costs.",
        "Specialization rotates every employee evenly across forestry, bauxite mining, printing, and retail checkouts every week.",
        "Focusing on one narrow stage lets workers master specialized tools and produce high volume that trade then combines.",
      ],
      correct: 2,
    },
    reteach:
      "Pick any everyday object on your desk — a pencil, a cotton hoodie, or a granola bar — and draw three rings around it. In Ring 1, list the **raw materials** (wood, graphite, rubber, metal). In Ring 2, list the **specialized workers** who transform each ingredient (foresters, miners, factory operators, designers). In Ring 3, draw the **transport arrows** (trucks, trains, ships) linking every ring together. Once those rings connect, you can immediately see specialization (everyone handles one piece) and interdependence (everyone needs the other links to succeed).",
    transfer: {
      setting: "School cafeteria lunch tray audit",
      prompt: "A sixth grader traces a cafeteria cheese sandwich back to Wisconsin dairy farmers, Kansas wheat harvesters, commercial bakers, refrigerated freight drivers, and school nutrition staff. What economic principle does her diagram capture?",
      choices: [
        "Specialization and interdependence, because distinct regional growers, processors, and haulers must coordinate to serve one lunch.",
        "Self-sufficient local isolation, because the school kitchen grows its own Kansas wheat, milks dairy cows, and mills flour onsite.",
        "Central command rationing, because refrigerated highway freight drivers dictate weekly nutrition menus for every school district.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which product-web analysis accurately links raw materials, specialized workers, and transport to explain specialization and interdependence?",
      choices: [
        "A cotton T-shirt illustrates independent production because a single artisan harvests bolls, dyes cloth, drives freight trucks, and runs store checkouts alone.",
        "A graphite pencil unites cedar wood, mined graphite, and brass shaped by separate mill, kiln, and assembly specialists linked by rail and trucks.",
        "A stainless water bottle relies exclusively on retail store clerks, since finished insulated metal cylinders are stocked directly without mining or cargo transport.",
      ],
      correct: 1,
      rubric: {
        what: "diagramming workers, materials, and transport behind an everyday product to explain specialization and interdependence",
        notYet: "Names only the final store or one material without connecting specialized labor and transport into an interdependent web.",
        partly: "Lists two elements (such as materials and workers) but omits transport links or does not explain how specialization creates interdependence.",
        yes: "Connects raw materials, specialized workers, and transport networks cleanly and explains how divided tasks create economic interdependence.",
      },
    },
  },

  "aivo.social-studies.6.river-valley-map-timeline": {
    materials: "blank Afro-Eurasia physical map with four major river basins, BCE timeline strip (4000 BCE–1000 BCE), and civilization locator pins",
    stimulus:
      "Reference Atlas & Chronology — Four Early River-Valley Civilizations\n1. Mesopotamia (Tigris & Euphrates Rivers, Southwest Asia / Fertile Crescent): Sumerian city-states such as Uruk emerged around 3500–3000 BCE.\n2. Ancient Egypt (Nile River, Northeast Africa): Upper and Lower Egypt unified under one pharaoh around 3100 BCE.\n3. Indus Valley (Indus River, South Asia): Planned brick cities of Harappa and Mohenjo-Daro flourished around 2600–1900 BCE.\n4. Ancient China (Huang He / Yellow River, East Asia): Early Bronze Age dynastic states — notably the Shang Dynasty — consolidated around 2000–1600 BCE.",
    teach:
      "Mapping and dating the four classic river-valley civilizations together shows both geographic patterns and historical sequence across Afro-Eurasia. Moving from west to east across the map, you pass Northeast Africa's **Nile** (Egypt), Southwest Asia's **Tigris and Euphrates** (Mesopotamia), South Asia's **Indus** (Harappa and Mohenjo-Daro), and East Asia's **Huang He / Yellow River** (early dynastic China). Remembering how BCE dates count *down* toward year 1 is essential for ordering their rise on a timeline: Mesopotamia's Sumerian cities came first (~3500 BCE), followed by unified Egypt (~3100 BCE), the urban peak of the Indus Valley (~2600 BCE), and Bronze Age Shang China (~1600 BCE). Knowing both *where* and *when* prevents mixing up continents or reversing BCE chronology.",
    guided: {
      prompt: "Using the Reference Atlas & Chronology stimulus, which timeline lists the rise of the four river-valley civilizations in accurate chronological order from earliest to latest?",
      choices: [
        "Shang China (~1600 BCE) → Indus Valley (~2600 BCE) → Egypt (~3100 BCE) → Mesopotamia (~3500 BCE)",
        "Egypt (~3100 BCE) → Shang China (~1600 BCE) → Mesopotamia (~3500 BCE) → Indus Valley (~2600 BCE)",
        "Mesopotamia (~3500 BCE) → Egypt (~3100 BCE) → Indus Valley (~2600 BCE) → Shang China (~1600 BCE)",
      ],
      correct: 2,
      hint: "Remember that larger BCE numbers happened farther back in time, so start with ~3500 BCE and count downward.",
    },
    practice: {
      prompt: "A blank outline map places Pin A in Northeast Africa along a northward-flowing river, Pin B between twin rivers in Southwest Asia, Pin C in northwestern South Asia, and Pin D in northern East Asia. Which set matches Pins A, B, C, and D?",
      choices: [
        "A = Mesopotamia (Tigris-Euphrates), B = Egypt (Nile), C = Ancient China (Huang He), D = Indus Valley (Indus)",
        "A = Egypt (Nile), B = Mesopotamia (Tigris-Euphrates), C = Indus Valley (Indus), D = Ancient China (Huang He)",
        "A = Indus Valley (Indus), B = Ancient China (Huang He), C = Egypt (Nile), D = Mesopotamia (Tigris-Euphrates)",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Pair each early river-valley civilization with its exact river system and Afro-Eurasian region.",
      pairs: [
        ["Mesopotamia (Sumerian city-states like Uruk)", "Tigris & Euphrates — Southwest Asia"],
        ["Ancient Egypt (Old Kingdom pharaohs)", "Nile River — Northeast Africa"],
        ["Indus Valley (Harappa & Mohenjo-Daro)", "Indus River — South Asia"],
        ["Ancient China (Shang Dynasty)", "Huang He (Yellow River) — East Asia"],
      ],
    },
    check: {
      prompt: "A student places 'Indus Valley cities (~2600 BCE)' to the LEFT of 'Mesopotamia (~3500 BCE)' on a left-to-right timeline because 2600 is smaller than 3500. What timeline error occurred?",
      choices: [
        "In BCE dates, larger numbers are earlier in time, so ~3500 BCE belongs to the left of ~2600 BCE.",
        "BCE dates count upward from Year 1 toward 4000, so 2600 BCE actually occurred nine centuries earlier than 3500 BCE.",
        "Sumerian city-states and Harappan brick towns both emerged after Year 1 CE, so BCE numbering does not apply to them.",
      ],
      correct: 0,
    },
    reteach:
      "Lock in both the map and the timeline with two quick anchors. For the **map** (west to east), trace a single finger sweep across the 20°–40° North belt: **Nile (Africa) → Tigris/Euphrates (Southwest Asia) → Indus (South Asia) → Yellow River (East Asia).** For the **timeline**, picture a countdown rocket approaching Year 1: **3500 (Mesopotamia) → 3100 (Egypt) → 2600 (Indus) → 1600 (Shang China).** Checking the countdown direction every time catches BCE ordering slips instantly.",
    transfer: {
      setting: "Designing a hallway history mural",
      prompt: "Your social studies class is painting a four-panel hallway mural arranged chronologically from left to right, each labeled with its river and continent. Which panel sequence is both geographically and chronologically accurate?",
      choices: [
        "Panel 1: Nile (Southwest Asia, ~1600 BCE) → Panel 2: Huang He (Northeast Africa, ~2600 BCE) → Panel 3: Indus (Europe, ~3100 BCE) → Panel 4: Tigris-Euphrates (Asia, ~3500 BCE)",
        "Panel 1: Tigris-Euphrates (Southwest Asia, ~3500 BCE) → Panel 2: Nile (Northeast Africa, ~3100 BCE) → Panel 3: Indus (South Asia, ~2600 BCE) → Panel 4: Huang He (East Asia, ~1600 BCE)",
        "Panel 1: Huang He (East Asia, ~3500 BCE) → Panel 2: Indus (South Asia, ~3100 BCE) → Panel 3: Tigris-Euphrates (Northeast Africa, ~2600 BCE) → Panel 4: Nile (Europe, ~1600 BCE)",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which statement accurately places all four early river-valley civilizations on the map AND orders their emergence on a BCE timeline?",
      choices: [
        "Egypt emerged earliest in Southwest Asia (~3500 BCE), followed by Mesopotamia in Northeast Africa (~3100 BCE), Shang China on the Indus (~2600 BCE), and Harappa on the Nile (~1600 BCE).",
        "Shang China along the Huang He (~1600 BCE) and Harappa along the Indus (~2600 BCE) emerged earlier than Egypt (~3100 BCE) and Mesopotamia (~3500 BCE) because smaller BCE numbers come earlier.",
        "Mesopotamia rose first on the Tigris-Euphrates (~3500 BCE), followed by Egypt on the Nile (~3100 BCE), the Indus Valley in South Asia (~2600 BCE), and Shang China on the Huang He (~1600 BCE).",
      ],
      correct: 2,
      rubric: {
        what: "locating Mesopotamia, Egypt, Indus, and China on a map and ordering their rise chronologically in BCE",
        notYet: "Swaps river-region locations or reverses BCE timeline order by treating smaller BCE numbers as earlier.",
        partly: "Matches all four civilizations to their rivers or orders the timeline accurately, but makes an error on either geography or chronology.",
        yes: "Accurately pairs all four river-valley civilizations with their rivers and regions and places their rise in proper BCE sequence.",
      },
    },
  },

  "aivo.social-studies.6.rule-of-law-sort": {
    materials: "two-column civic sorting mat (Rule of Law vs. Rule by One Person), Magna Carta & modern court case cards, and justification stems",
    stimulus:
      "Case File — Four Historical and Modern Governance Scenarios\n• Case 1 (Magna Carta, England, 1215): English barons forced King John to sign Clause 39, declaring that no free person could be imprisoned or stripped of property except by lawful judgment and the law of the land.\n• Case 2 (Absolute Royal Decree, 1680s): A monarch imposes a new salt tax overnight by personal word alone and jails critics without a hearing.\n• Case 3 (Modern Municipal Traffic Citation): A sitting city mayor receives the same speeding ticket and court fine as any other driver after running a red light.\n• Case 4 (Unchecked Personal Dictatorship): A ruler dismisses every judge who questions his family's private contracts and rewrites criminal penalties secretly after arrests.",
    teach:
      "One of the sharpest dividing lines in civics separates **rule of law** from **rule by one person**. Under rule of law, laws are written clearly in advance, known to the public, enforced by independent courts, and binding on *everyone* — including presidents, mayors, monarchs, and lawmakers themselves. Notice how Case 1 (Magna Carta limiting King John) and Case 3 (a mayor paying the same red-light fine as any resident) hold power-holders inside the law. Under rule by one person, by contrast, a single ruler stands *above* the rules — issuing sudden taxes, altering punishments after the fact, or firing judges who disagree, as in Cases 2 and 4.",
    guided: {
      prompt: "Examine Case 1 (Magna Carta Clause 39) and Case 3 (the municipal traffic citation) in the stimulus. What shared principle places both scenarios in the rule-of-law category?",
      choices: [
        "Leaders and government officials are bound by publicly established legal rules rather than standing above them.",
        "Hereditary kings and elected mayors are automatically exempted from local statutes whenever public emergencies arise.",
        "Local judges must seek a single chief executive's private approval before issuing any courtroom judgment or traffic fine.",
      ],
      correct: 0,
      hint: "Ask who had to obey legal limits in both Case 1 (King John) and Case 3 (the city mayor).",
    },
    practice: {
      prompt: "In a modern province, a governor directs police to lock up a newspaper editor who uncovered missing road-repair funds, even though the editor broke no written statute and no judge signed a warrant. How should this action be classified and justified?",
      choices: [
        "Rule of law, because an elected provincial governor holds automatic power to detain critical journalists whenever highway budgets are questioned.",
        "Rule by one person, because an official uses personal power to jail a critic outside written law and court warrants.",
        "Rule of law, because provincial police followed direct verbal instructions issued from the elected governor's executive office.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each historical or modern scenario into either Rule of Law or Rule by One Person.",
      pairs: [
        ["Independent court striking down a cabinet official's order that violated the constitution", "Rule of law"],
        ["Ancient Roman Tribunes enforcing published Twelve Tables statutes equally on magistrates", "Rule of law"],
        ["Emperor seizing merchants' ships by personal whim without trial or published statute", "Rule by one person"],
        ["Dictator replacing elected judges with relatives so his friends avoid prosecution", "Rule by one person"],
      ],
    },
    check: {
      prompt: "Why does the rule of law require laws to be published *before* people act — rather than invented afterward by a ruler?",
      choices: [
        "Publishing laws in advance ensures that monarchs, governors, and mayors remain exempt from paying ordinary municipal fines.",
        "Publishing laws in advance prevents ordinary citizens from petitioning independent courts or questioning unclear administrative fees.",
        "Advance public laws let everyone know the rules beforehand and stop officials from inventing surprise punishments against rivals.",
      ],
      correct: 2,
    },
    reteach:
      "Run the **'Does the Rule Apply to the Boss?'** test on any historical or modern clip. If the written law applies equally to the king, president, governor, or principal — and an independent court can check them — put it in **Rule of Law**. If one person's whim overrides written rules, fires judges, or invents secret penalties, put it in **Rule by One Person**. Always back up your sort by naming the specific safeguard present or missing.",
    transfer: {
      setting: "Reviewing a school club charter",
      prompt: "The robotics club's written bylaws say any member missing three unexcused builds loses competition travel eligibility. When the club president misses three builds, the club votes that the written rule applies to the president just like everyone else. Which civic principle is being practiced?",
      choices: [
        "Rule by one person, because elected club presidents should rewrite eligibility bylaws whenever a competition deadline arrives.",
        "Rule of law, because the pre-written bylaw binds the club's president equally alongside every other member.",
        "Absolute monarchy, because enforcing published club charters removes student voting from future officer elections.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Consider two scenes: (A) A state auditor charges a senator under the same public anti-bribery statute applied to private contractors; (B) A military ruler bans public trials and dictates sentences from his palace. Which classification and justification is completely accurate?",
      choices: [
        "Scene A is rule of law (a published statute binds a senator equally through legal process), while Scene B is rule by one person (a ruler bypasses courts to dictate sentences).",
        "Scene A is rule by one person (a single state auditor decided to bring charges against an elected senator), while Scene B is rule of law (palace decrees resolve cases without delay).",
        "Both Scene A and Scene B illustrate rule of law equally, because uniformed military rulers and state auditors both hold official authority inside their respective capitals.",
      ],
      correct: 0,
      rubric: {
        what: "sorting historical and modern examples into rule-of-law versus rule-by-one-person categories with clear justifications",
        notYet: "Treats any order issued by an official as rule of law without checking whether written rules and courts bind leaders.",
        partly: "Sorts both examples into the right categories, but gives a concrete justification for only one placement.",
        yes: "Accurately classifies both examples and defends each placement by referencing equal application of published law and independent legal checks.",
      },
    },
  },

  "aivo.social-studies.6.scenario-budget": {
    materials: "monthly budget worksheet, essential-vs.-discretionary category cards, and scenario expense slips",
    stimulus:
      "Monthly Budget Scenario — Maya's First Apartment (Take-Home Pay: $2,400/month)\n• Essential Fixed & Variable Needs: Rent $1,050 | Utilities & Internet $170 | Groceries $360 | City Bus Pass $90 | Health Copay Reserve $80 (Essentials Subtotal = $1,750)\n• Remaining After Essentials: $2,400 − $1,750 = $650\n• Proposed Allocation of Remaining $650: Emergency Savings $300 | Clothing & Household Supplies $150 | Dining & Entertainment $200 (Total Spending + Savings = $2,400)",
    teach:
      "A workable monthly budget always follows two disciplined rules: cover essential needs first, and make sure total outflows never exceed actual take-home income. In Maya's $2,400 scenario, her non-negotiable essentials — rent ($1,050), utilities ($170), groceries ($360), transit ($90), and health copays ($80) — add up to $1,750. Subtracting $1,750 from $2,400 reveals that she has exactly $650 left for savings and discretionary wants, NOT $2,400! By directing $300 to emergency savings, $150 to household supplies, and $200 to dining and entertainment, Maya accounts for every dollar ($1,750 + $650 = $2,400), protects her housing and food, and avoids going into debt.",
    guided: {
      prompt: "Check Maya's $2,400 monthly budget in the stimulus. If Maya decides to spend $320 on concerts and dining while keeping every other line unchanged, what happens to her monthly budget?",
      choices: [
        "She still breaks even at $2,400 because optional concert and dining spending sits outside her fixed monthly apartment budget.",
        "Her emergency savings climbs automatically from $300 to $420 because extra entertainment activity raises take-home pay.",
        "Her outflows hit $2,520 — a $120 deficit above her $2,400 pay — unless she cuts another discretionary line.",
      ],
      correct: 2,
      hint: "Compare her new $320 dining/entertainment line against the $200 budgeted, then add the difference to $2,400.",
    },
    practice: {
      prompt: "Devon brings home $2,000 per month. His essentials are rent ($900), groceries ($320), utilities ($140), and transit ($80), totaling $1,440. Which allocation for his remaining money keeps every essential paid and stays within $2,000?",
      choices: [
        "Savings $260, clothing/care $120, and leisure $180 — totaling $560 ($1,440 + $560 = $2,000).",
        "Savings $350, video-game subscriptions $220, and dining out $180 — totaling $750 ($1,440 + $750 = $2,190).",
        "Reduce rent to $600 and groceries to $120 (cutting essentials by $500) so he can put $840 into concert tickets.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each monthly household expense as either an Essential Need (fund first) or a Discretionary Want (adjust to fit remaining income).",
      pairs: [
        ["Monthly apartment rent and basic electric/water bills", "Essential need"],
        ["Weekly staple groceries and public transit commute pass", "Essential need"],
        ["Streaming sports add-ons and restaurant takeout lunches", "Discretionary want"],
        ["New sneaker drops and weekend movie tickets", "Discretionary want"],
      ],
    },
    check: {
      prompt: "Maya's landlord raises her rent by $150 starting next month (from $1,050 to $1,200), while her take-home pay remains $2,400. Which adjustment keeps her budget balanced without risking food or housing?",
      choices: [
        "Skip paying her $170 electric and internet utility bill each month so her $200 dining and entertainment fund remains untouched.",
        "Cut $100 from dining/entertainment and $50 from clothing/supplies to cover the $150 rent hike within $2,400.",
        "Charge the extra $150 monthly rent onto a credit card indefinitely while keeping every discretionary category at its old level.",
      ],
      correct: 1,
    },
    reteach:
      "Build every scenario budget in three clean steps using a 'Top-Down Bucket' check. **Step 1:** Lock in take-home income (the hard ceiling). **Step 2:** Sum every essential need (housing, food, utilities, transport, healthcare) and subtract that subtotal from income. **Step 3:** Divide *only* the leftover amount across savings and wants, then verify that `Essentials + Savings + Wants <= Take-Home Pay`. If a surprise bill arrives, adjust discretionary wants first before touching shelter or groceries.",
    transfer: {
      setting: "Yearbook club monthly funds",
      prompt: "The middle-school yearbook club has a $300 monthly budget from dues and photo sales. Essential monthly bills are the printer proof deposit ($160), photo-editing license ($50), and supplies ($40), totaling $250. Which plan keeps the club solvent?",
      choices: [
        "Set aside $30 for an equipment reserve and $20 for meeting snacks, keeping total spending at $300.",
        "Order $90 in club hoodies and $40 in pizza on top of the $250 bills, reaching $380 and carrying an $80 debt.",
        "Postpone the $160 essential printer proof deposit indefinitely so the club can order $210 in hallway banners.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Elena earns $1,800 per month take-home pay. Her essential expenses are rent ($820), groceries ($290), utilities ($130), and bus fare ($60) — totaling $1,300. Which complete monthly plan covers every essential and stays within her income?",
      choices: [
        "Fund all $1,300 in essentials, deposit $350 into emergency savings, and allocate $300 to weekend outings and clothing ($1,950 total).",
        "Pay $1,000 toward essentials by skipping groceries ($290), deposit $400 into savings, and budget $400 for new electronics ($1,800 total).",
        "Cover all $1,300 in essentials first, then allocate $250 to savings, $150 to household supplies, and $100 to leisure ($1,800 total).",
      ],
      correct: 2,
      rubric: {
        what: "building a monthly budget from a scenario income that covers essentials first and stays within income",
        notYet: "Exceeds monthly take-home pay or cuts essential housing, food, or utility costs to fund discretionary wants.",
        partly: "Covers essential expenses accurately, but makes an arithmetic error or forgets to verify that total allocations stay within income.",
        yes: "Funds all essential needs first, allocates remaining income responsibly across savings and wants, and verifies that total spending does not exceed income.",
      },
    },
  },

  "aivo.social-studies.6.silk-road-exchange": {
    materials: "Eurasian Silk Road route map (Chang'an to Mediterranean), goods-and-ideas token cards, and cause-and-effect organizer",
    stimulus:
      "Exchange Ledger — The Overland Silk Road Network (c. 130 BCE–1450 CE)\n• Trade Goods Moving West & East: Chinese silk bolts, porcelain, and tea moved westward; Central Asian horses, Roman blown glass, Mediterranean wool, and Indian spices moved eastward.\n• Ideas, Technologies & Beliefs Moving Along Caravans: Papermaking technology spread from Han China through Samarkand to Baghdad and Europe; Buddhism traveled from northern India along oasis towns into China, Korea, and Japan; astronomical charts and medical treatises circulated across oasis scholars.",
    teach:
      "The Silk Road was never a single paved highway, nor did merchants carry only luxury silk. It was a relay network of caravan trails linking East Asia, South Asia, Central Asia, Persia, and the Mediterranean through thriving oasis cities like Dunhuang, Kashgar, and Samarkand. Alongside prized physical goods — Chinese silk and porcelain traveling west, Roman glassware, Central Asian horses, and Indian spices moving east — travelers, monks, and translators carried transformative ideas and technologies. When Chinese papermaking reached Central Asia and the Islamic world, book production became far cheaper than parchment, accelerating science and scholarship; likewise, Buddhist monasteries built along caravan oases reshaped art, architecture, and philosophy across China.",
    guided: {
      prompt: "Using the Silk Road Exchange Ledger, which choice accurately names TWO physical goods and ONE idea or technology that traveled the network?",
      choices: [
        "Goods: Atlantic corn and Peruvian potatoes; Idea/Technology: coal-fired steam engines",
        "Goods: Chinese silk and Roman blown glass; Idea/Technology: papermaking (or Buddhism)",
        "Goods: papermaking skills and Buddhist philosophy; Idea/Technology: glazed porcelain bowls",
      ],
      correct: 1,
      hint: "Pull two tangible traded items from the first bullet and one belief system or technical skill from the second bullet.",
    },
    practice: {
      prompt: "How did the spread of Chinese papermaking along the Silk Road into Samarkand and Baghdad change societies far to the west of China?",
      choices: [
        "It led Samarkand scholars to abandon written libraries completely because baked clay tablets proved lighter than plant-fiber paper.",
        "It halted overland spice and wool caravans across Central Asia because imperial tolls permitted merchants to pack only blank scrolls.",
        "Cheaper paper cut the cost of copying books, expanding libraries, record-keeping, and scientific scholarship across Afro-Eurasia.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Classify each item moving along Silk Road caravan hubs as a Physical Trade Good or a Cultural Idea / Technology.",
      pairs: [
        ["Woven Chinese silk cloth and glazed porcelain", "Physical trade good"],
        ["Blown Mediterranean glassware and Indian black pepper", "Physical trade good"],
        ["Buddhist teachings and cave-temple art moving from India into China", "Cultural idea or technology"],
        ["Techniques for making paper sheets from plant fibers", "Cultural idea or technology"],
      ],
    },
    check: {
      prompt: "Oasis cities like Samarkand and Kashgar grew wealthy even though they produced neither Roman glass nor Chinese silk themselves. What Silk Road effect explains their growth?",
      choices: [
        "Acting as relay hubs where caravans rested, traded goods in stages, and shared technologies generated steady commerce and cultural exchange.",
        "Oasis governors outlawed foreign camel caravans and built their wealth entirely through long-distance ocean fishing fleets.",
        "Silk Road treaties forced every single merchant to march nonstop from Rome to Chang'an without buying food or lodging in oasis towns.",
      ],
      correct: 0,
    },
    reteach:
      "Remember the Silk Road with the **'Saddlebags + Minds'** rule. Inside a merchant's saddlebags rode physical **goods** — silk, spices, glassware, tea, horses. Inside travelers' notebooks and memories rode **ideas and technologies** — Buddhism, papermaking, printing, medicine, and math. Always pair your examples with a real **effect**: cheaper paper expanded libraries, oasis cities blended architectural styles, and distant empires learned one another's crops and inventions.",
    transfer: {
      setting: "Comparing ancient caravans with modern exchanges",
      prompt: "A museum curator compares ancient Silk Road oasis bazaars with modern international port cities. Which parallel accurately reflects how trade routes transform cultures?",
      choices: [
        "Long-distance trade corridors transfer strictly raw ores and spices while keeping languages, arts, and inventions sealed inside home borders.",
        "Modern container ports mirror Silk Road bazaar decrees by forbidding ships from carrying printed books, blueprints, or technical manuals.",
        "Like Silk Road caravans moving silk and spices alongside Buddhism and papermaking, modern trade moves both goods and cultural or technical ideas.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which summary accurately names two Silk Road goods, one Silk Road idea or technology, and a real historical effect of that exchange?",
      choices: [
        "Caravans carried silk cloth and blown glass strictly inside eastern China, keeping Central Asian and Mediterranean empires completely isolated from Asian paper or art.",
        "Caravans moved Chinese silk and Indian spices alongside papermaking and Buddhism — cutting book costs in Samarkand and Baghdad while inspiring Buddhist art in China.",
        "Silk Road camel trains carried New World cacao and silver across Asia while introducing industrial steam locomotives to classical Roman and Han cities.",
      ],
      correct: 1,
      rubric: {
        what: "naming two Silk Road goods, one idea or technology, and explaining a historical effect of the exchange",
        notYet: "Names anachronistic items (such as New World crops or modern machines) or lists goods without any idea or historical effect.",
        partly: "Names two accurate goods and an idea, but leaves the concrete effect of the exchange unstated or vague.",
        yes: "Names two historically accurate Silk Road goods, one idea or technology, and explains a verifiable cultural, economic, or intellectual effect.",
      },
    },
  },

  "aivo.social-studies.6.surplus-to-cities": {
    materials: "four-link cause-and-effect chain strip (Surplus → Population/Cities → Specialization → Writing) and Uruk clay-tablet replica card",
    stimulus:
      "Archaeological Case Study — Uruk in Ancient Sumer (Mesopotamia, c. 3400–3000 BCE)\n1. Irrigated barley and wheat fields along the Euphrates produced reliable grain **surpluses** — far more food than the farming families themselves could eat.\n2. Stored surplus grain supported tens of thousands of residents packed inside walled **cities** like Uruk.\n3. Because not every adult had to farm, people entered **specialized jobs**: potters, bronze-smiths, weavers, brickmakers, priests, and tax officials.\n4. Tracking thousands of barley sacks, sheep herds, and temple wages grew too complex for memory alone, prompting Sumerians to press wedge-shaped **cuneiform** accounting marks into wet clay tablets.",
    teach:
      "Cities, skilled trades, and writing did not appear out of thin air — they grew out of a concrete chain reaction triggered by **agricultural surplus**. When Mesopotamian irrigation along the Euphrates allowed farmers to harvest far more barley than their own households needed, grain storehouses could finally feed people who spent zero hours plowing fields. That reliable surplus allowed settlements like Uruk to swell into dense cities where residents specialized as potters, metalworkers, weavers, and builders. As urban storehouses and trade grew massive, officials could no longer keep track of rations, land boundaries, and grain taxes in their heads — directly sparking the invention of cuneiform writing on clay tablets.",
    guided: {
      prompt: "Trace the four-step Uruk case study in the stimulus. Why was an agricultural surplus the essential first step before specialized crafts like bronze-smithing could develop?",
      choices: [
        "Extra stored grain freed part of the population from full-time farming so specialists could craft tools, pottery, or textiles.",
        "Full-time bronze-smiths invented cuneiform tablets inside Uruk first and only later trained nomadic herders to plant irrigated barley.",
        "Walled cities emerged mainly when multi-year droughts wiped out grain harvests and pushed scattered villages into central temples.",
      ],
      correct: 0,
      hint: "Ask how a full-time potter or brickmaker gets dinner if they do not spend their day growing food.",
    },
    practice: {
      prompt: "Archaeologists excavating ancient Uruk find that the oldest surviving cuneiform clay tablets are mostly tallies of barley bushels, beer rations, and livestock counts rather than poetry. What does that discovery prove about the link between surplus and writing?",
      choices: [
        "Sumerian scribes developed wedge-shaped writing primarily for palace entertainment centuries before farmers harvested surplus barley.",
        "Early scripts were designed by nomadic cave painters far from river valleys to record seasonal migration routes across mountains.",
        "Tracking stored surpluses, rations, and urban trade created the practical need that drove the invention of writing.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Place each development in ancient Mesopotamia onto the exact link it represents in the chain from farming surplus to complex civilization.",
      pairs: [
        ["Irrigated Euphrates fields yielding extra barley stored in temple granaries", "1. Farming surplus"],
        ["Tens of thousands of residents gathering in walled urban centers like Uruk", "2. Rise of cities"],
        ["Adults working full time as bronze-smiths, wheel-potters, and weavers", "3. Specialized jobs"],
        ["Scribes pressing cuneiform wedges into clay to track grain rations and taxes", "4. Invention of writing"],
      ],
    },
    check: {
      prompt: "In ancient Egypt, Nile grain surpluses funded stonecutters, astronomers, boatbuilders, and royal scribes who recorded tax harvests in hieroglyphs. How does Egypt confirm the same pattern seen in Sumer?",
      choices: [
        "Egypt demonstrates that large stone monuments and cities developed best where kingdoms banned written tax accounts completely.",
        "Reliable surplus grain freed specialists into urban roles and created administrative record-keeping that spurred writing.",
        "Egypt proves that full-time boatbuilders and stonecutters operated independently without relying on grain harvested by farmers.",
      ],
      correct: 1,
    },
    reteach:
      "Picture a four-domino row standing on a desk. Domino 1 is **Extra Grain (Surplus)** — irrigation yields more food than farmers eat. When Domino 1 falls, it knocks over Domino 2: **Cities**, because granaries can feed large permanent crowds. Domino 2 tips Domino 3: **Specialized Jobs**, because non-farmers can trade pots, cloth, or bricks for grain. Finally, Domino 3 tips Domino 4: **Writing**, because big urban trade and tax ledgers outgrow human memory.",
    transfer: {
      setting: "Analyzing Indus Valley seals",
      prompt: "Excavations at Mohenjo-Daro uncover massive brick granaries, standard stone weights, bead-maker workshops, and carved steatite seals carrying an undeciphered script. Which historical chain links those four artifacts?",
      choices: [
        "Harappan bead-makers constructed massive brick granaries to vault polished jewelry after royal decrees outlawed wheat farming.",
        "Carved steatite script seals and standard weights spread across South Asia centuries before any village grew surplus wheat or barley.",
        "Stored grain surpluses fed specialized urban bead-makers and merchants who used standard weights and script seals to manage trade.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Using one ancient civilization as concrete evidence, which explanation correctly traces how farming surpluses produced cities, specialized jobs, and writing?",
      choices: [
        "In Sumer, irrigated barley surpluses fed cities like Uruk, freed non-farmers into crafts like pottery and bronze-smithing, and drove scribes to invent cuneiform clay accounting.",
        "In Sumer, temple scribes invented cuneiform poetry and standard bricks first, which attracted nomadic hunters to irrigate Euphrates fields and plant surplus barley later.",
        "In Sumer, every household inside Uruk farmed full time on personal plots, so neither specialized craft workshops nor written clay grain ledgers ever became necessary.",
      ],
      correct: 0,
      rubric: {
        what: "explaining the causal link from farming surplus to cities, specialized jobs, and writing using one ancient civilization",
        notYet: "Reverses the causal chain (placing cities or writing before surplus food) or lists features without explaining how each enabled the next.",
        partly: "Connects surplus to cities and specialized jobs in an ancient civilization, but omits how surplus administration drove writing.",
        yes: "Uses one concrete ancient civilization to trace how food surplus enabled urban populations, freed specialized workers, and created the record-keeping need behind writing.",
      },
    },
  },

  "aivo.social-studies.6.trade-route-why-there": {
    materials: "three transparent map overlays (terrain elevation, climate/precipitation, and natural resources) for Afro-Eurasia and West Africa",
    stimulus:
      "Layered Map Brief — Trans-Saharan Gold-and-Salt Caravan Routes (c. 800–1400 CE)\n• Resource Layer: Rich rock-salt mines lay in the arid northern Sahara (Taghaza); major alluvial goldfields lay in savanna and forest belts south of the Niger River (Bambuk, Buré).\n• Climate & Water Layer: Scorching desert spans over 1,000 miles with < 2 inches of annual rain; caravans chained strictly between rare desert oases and wells spaced within camel range.\n• Terrain Layer: Routes skirted impassable sand-dune seas (ergs) and steep Atlas Mountain peaks, funneling through lower mountain passes into market hubs like Timbuktu and Sijilmasa.",
    teach:
      "Ancient trade routes never ran in straight ruler lines across a map — they bent around mountains, jumped from oasis to oasis, and bridged regions with mismatched natural resources. When you stack three geographic map layers together, the logic of any route clicks into focus. On the Trans-Saharan map, the **resource layer** explains *why* traders risked the crossing at all: northern desert mines held abundant salt vital for preserving food and health, while West African savannas held rich goldfields. The **climate layer** explains the stopping points: blistering drought forced caravans onto oasis chains within a camel's water endurance. Finally, the **terrain layer** explains the exact bends: traders steered around towering Atlas ridges and deep dune seas toward lower passes and navigable bends of the Niger River.",
    guided: {
      prompt: "Stack the three layers in the Trans-Saharan Map Brief. Why did caravan routes curve through oases and lower mountain passes instead of cutting straight across the Sahara?",
      choices: [
        "Caravan leaders chose winding upland routes mainly because camels traveled faster across icy Atlas summits than flat savanna plains.",
        "Arid climate kept caravans on oasis chains, while rugged terrain funneled them through lower passes around deep dune seas.",
        "West African gold was mined high along snowy Atlas Mountain peaks, while rock salt was harvested from rainy southern forests.",
      ],
      correct: 1,
      hint: "Check both the Climate & Water Layer and the Terrain Layer to see what hazards blocked a straight line.",
    },
    practice: {
      prompt: "A layered map of Central Asia's Silk Road shows the Taklamakan Desert ('you go in and do not come out') in the center, snow-capped Kunlun and Tian Shan mountains to the south and north, and glacial meltwater oasis towns ringing the desert rim. Where did caravans travel, and why?",
      choices: [
        "They split along northern and southern oasis rims, using meltwater stops while avoiding the dry desert core and sheer peaks.",
        "They marched directly across the center of the Taklamakan dune sea during peak summer to trim travel distance between capitals.",
        "They hauled shallow-draft wooden river barges straight over snow-capped Tian Shan mountain summits to bypass desert tariffs.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each geographic clue to the specific map layer (Resource, Climate/Water, or Terrain) that reveals why a trade route ran there.",
      pairs: [
        ["Northern Saharan salt deposits paired with southern West African goldfields", "Resource map layer"],
        ["Locations of desert oasis wells and predictable seasonal monsoon winds", "Climate / water map layer"],
        ["Low mountain passes through the Atlas range and navigable Niger River bends", "Terrain map layer"],
        ["Silk-producing mulberry valleys in eastern China paired with Central Asian horse pastures", "Resource map layer"],
      ],
    },
    check: {
      prompt: "Indian Ocean maritime maps show steady monsoon winds blowing northeast toward India in summer and reversing southwest toward East Africa in winter, linking ivory-rich Swahili ports with Indian spice and cotton markets. Which two map layers best explain the timing and pull of that sea route?",
      choices: [
        "Only the elevation and terrain layer, because inland mountain heights directly reverse open-ocean monsoon sailing schedules.",
        "Only the political-boundary layer, because royal treaties controlled seasonal winds while merchants ignored regional spice or ivory shortages.",
        "The climate layer (reversing monsoon winds timing voyages) and the resource layer (complementary African ivory/gold and Indian textiles/spices).",
      ],
      correct: 2,
    },
    reteach:
      "When a map shows a winding ancient trade path, peel it open into three stacked questions: **1. Resource layer — Why go?** (Each end owns something scarce at the other end, like salt and gold.) **2. Climate layer — Where can you survive?** (Oasis wells, rainfall belts, or seasonal monsoon winds dictate safe corridors.) **3. Terrain layer — Where can pack animals or ships actually pass?** (River valleys, flat steppes, and low mountain passes beat cliffs and dune seas every time.)",
    transfer: {
      setting: "Planning a historical museum route exhibit",
      prompt: "A curator designs an interactive map explaining why Timbuktu became a major crossroads near the northern bend of the Niger River. Which combination of map-layer evidence makes the strongest geographic case?",
      choices: [
        "Terrain/water layers show camel trails meeting Niger River canoes, while the resource layer links northern salt with southern gold and grain.",
        "The climate layer shows Timbuktu sitting inside a wet tropical cloud forest where camel caravans could never safely unload salt.",
        "The resource layer shows Timbuktu mining virtually all of Eurasia's porcelain clay and silk cocoons right along the northern desert rim.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Using climate, resource, and terrain map layers together, which explanation best accounts for why the Trans-Saharan trade routes followed their exact historical corridors?",
      choices: [
        "Royal surveyors laid out ruler-straight caravan highways directly across the deepest Saharan dune seas regardless of oasis wells, mountain passes, or salt mines.",
        "Uneven resources (northern salt, southern gold) drove trade, arid climate tied paths to oasis wells, and terrain funneled caravans via Atlas passes to Niger hubs.",
        "Abundant desert rainstorms kept grasslands green across the entire Sahara, leaving regional gold shortages as the only geographic layer shaping caravan routes.",
      ],
      correct: 1,
      rubric: {
        what: "using climate, resource, and terrain map layers to explain why an ancient trade route ran where it did",
        notYet: "Cites a single surface feature or claims routes followed straight paths without connecting climate, resources, and terrain.",
        partly: "Uses two of the three map layers accurately, but omits either climate/water limits, terrain barriers, or the resource pull.",
        yes: "Synthesizes climate, resource, and terrain map evidence clearly to explain both the incentive for trade and the physical path the route took.",
      },
    },
  },

  // =========================================================================
  // PART 2: C3 DIMENSION 1 INQUIRY (5 skills) & C3 CIVICS PART A (5 skills)
  // =========================================================================

  "c3.6.d1.q1": {
    materials: "disciplinary concept anchor cards (history, civics, economics, geography), compelling-vs.-recall sorting strip, and Roman Republic inquiry brief",
    stimulus:
      "Inquiry Board — Candidate Questions on the Roman Republic\n• Question A: 'In what year did Rome defeat Carthage in the Third Punic War?'\n• Question B: 'Did Rome's expansion across the Mediterranean strengthen or weaken its republican institutions?'\n• Question C: 'What colors did Roman senators wear on the edges of their togas?'",
    teach:
      "A strong compelling question in social studies does far more than fish for a single date or trivia fact — it opens the core concepts of an entire discipline. Look at the three candidate questions on the Inquiry Board. Question A (146 BCE) and Question C (purple stripe) close down in five seconds with one lookup because they never ask *why*, *how*, or *with what trade-offs*. Question B ('Did Rome's expansion across the Mediterranean strengthen or weaken its republican institutions?') captures major disciplinary concepts right inside its wording: historians weigh **causation** and **continuity versus change**, political scientists analyze **power, representation, and civic stability**, and economists examine **wealth inequality and enslaved labor**. Learning to spot how a question unlocks disciplinary ideas is the first step of authentic middle-school inquiry.",
    guided: {
      prompt: "Compare Questions A, B, and C on the Roman Republic Inquiry Board. Why does Question B best capture key ideas of history and civics?",
      choices: [
        "It closes down immediately with a single verified date from a reference book, leaving no competing historical evidence to weigh.",
        "It focuses exclusively on Roman senatorial clothing customs, avoiding wider disagreements over citizenship, wealth, or political power.",
        "It centers on enduring disciplinary concepts — expansion, power, and civic stability — requiring evidence and reasoned debate.",
      ],
      correct: 2,
      hint: "Test each question by asking: does it end after one fact lookup, or does it pull in major civic and historical concepts?",
    },
    practice: {
      prompt: "A geography class is designing an inquiry on modern river deltas. Which candidate question captures central geographic concepts — human-environment interaction, hazard risk, and settlement patterns — rather than isolated recall?",
      choices: [
        "How many miles long is the Mississippi River from its northern Minnesota headwaters down to the Louisiana coastline?",
        "How should delta cities balance economic shipping benefits against rising flood and wetland-loss risks?",
        "Which exact state abbreviation and alphabet letter begin the official name of Egypt's longest northward-flowing river?",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each compelling inquiry question to the core social studies discipline and key concepts it opens.",
      pairs: [
        ["'How did silk and spice caravans reshape cultural identities across oasis cities?'", "History & Geography: cultural diffusion and spatial networks"],
        ["'When should a city government restrict private water use during a prolonged drought?'", "Civics: public good versus individual liberty"],
        ["'Do citywide minimum-wage increases help or hurt teen and family workers overall?'", "Economics: incentives, labor markets, and trade-offs"],
        ["'Why did Athens exclude metics and women while celebrating citizen self-rule?'", "Civics & History: citizenship boundaries and power"],
      ],
    },
    check: {
      prompt: "Why does a sixth-grade teacher revise the draft question 'What goods did medieval Ghana sell?' into 'How did control over gold-and-salt trade routes build political power in medieval Ghana?'",
      choices: [
        "The revision links economic resources to political power and causation, turning a shopping list into a disciplinary inquiry.",
        "The revision removes any need for sixth graders to inspect West African trade maps, primary chronicles, or archaeological gold weights.",
        "The revision guarantees that every group arrives at the exact same two-word memorized answer without comparing rival interpretations.",
      ],
      correct: 0,
    },
    reteach:
      "Test any inquiry question with the **'Key-Concept Magnifier.'** Ask two questions about the prompt itself: (1) Can someone close the case with a single dictionary lookup or date? If yes, it is a recall prompt, not a compelling disciplinary question. (2) Which big disciplinary lenses — like *causation, scarcity, trade-offs, citizenship, rule of law, or human-environment interaction* — does the question force investigators to apply? When a question demands those big lenses, it opens the whole field.",
    transfer: {
      setting: "National History Day project pitch",
      prompt: "Two sixth graders are pitching a History Day exhibit on the printing press. Which research question best opens major historical and civic ideas for their project board?",
      choices: [
        "Which exact ratios of lead, tin, and antimony did Johannes Gutenberg melt to cast movable type in Mainz?",
        "How did affordable printed books transform who held religious, scientific, and political authority in Europe?",
        "How many total double-column parchment pages appeared inside the first complete Latin Bible printed in 1455?",
      ],
      correct: 1,
    },
    show: {
      prompt: "An economics unit asks: 'Should our town subsidize electric buses or expand protected bike lanes first?' Why does this question effectively capture key ideas of economics and civics?",
      choices: [
        "It settles municipal transportation debates immediately because every electric bus and bike lane carries the exact same cost nationwide.",
        "It concentrates strictly on street-paint colors and bus seating upholstery so students never have to examine local budgets or public priorities.",
        "It places scarcity, opportunity cost, budget trade-offs, and community equity at the heart of the inquiry rather than isolated recall.",
      ],
      correct: 2,
      rubric: {
        what: "explaining how a compelling question captures central disciplinary concepts rather than isolated facts",
        notYet: "Prefers single-fact recall questions or describes a compelling question merely as 'interesting' without linking it to disciplinary concepts.",
        partly: "Identifies the stronger compelling question accurately, but names only vague reasons instead of specific disciplinary concepts.",
        yes: "Accurately distinguishes compelling questions from recall questions and names the core disciplinary concepts (such as causation, scarcity, power, or trade-offs) the question unlocks.",
      },
    },
  },

  "c3.6.d1.q2": {
    materials: "two-column Consensus-vs.-Debate chart, Classic Maya archaeological summary cards, and disciplinary glossary strip",
    stimulus:
      "Archaeological Inquiry Brief — Compelling Question: 'Why did many Classic Maya lowland cities depopulate around 800–900 CE?'\n• Where Historians, Archaeologists, and Geographers Agree: They share common definitions of *carrying capacity* (how many people local land and water can feed), *drought proxies* (lake-sediment rainfall records), and *political fragmentation* (rival kingdoms competing for tribute), and they agree that multiple stresses overlapped — no single event erased the Maya people, whose descendants live in Mesoamerica today.\n• Where Experts Still Debate: Scholars argue over which trigger weighed heaviest in specific cities — prolonged megadroughts, intensive deforestation and soil erosion, or escalating inter-city warfare that disrupted trade.",
    teach:
      "When middle-schoolers encounter a lively compelling question, they sometimes assume experts disagree about *everything* — or that history is just personal guesswork. In reality, disciplined debate stands on a sturdy floor of **expert consensus** about core concepts and verified evidence. Look at the Classic Maya inquiry brief: archaeologists and geographers agree on what *carrying capacity*, *drought proxies*, and *political fragmentation* mean, and they agree that the Maya people did not mysteriously vanish — their lowland political centers shifted as overlapping stresses hit. Naming that shared conceptual ground first lets investigators see precisely where the genuine scholarly debate begins: weighing how much drought, land clearing, or warfare mattered in each city.",
    guided: {
      prompt: "Read the Classic Maya Inquiry Brief in the stimulus. Which statement accurately identifies a point where experts ALREADY agree before debating the main cause?",
      choices: [
        "Scholars share definitions of carrying capacity and sediment drought evidence, and agree overlapping stresses hit lowland centers.",
        "Scholars agree unanimously that every Classic Maya lowland capital emptied on the same day after a single highland volcanic blast.",
        "Scholars agree that inter-city warfare and broken trade links played zero measurable role anywhere across Mesoamerican kingdoms.",
      ],
      correct: 0,
      hint: "Look at the first bullet ('Where Historians, Archaeologists, and Geographers Agree') to separate shared conceptual definitions from open scholarly debates.",
    },
    practice: {
      prompt: "In an inquiry asking 'Did early factory industrialization improve ordinary workers' lives?', economists and historians agree on how to define *real wages* (pay adjusted for living costs) and *urbanization*, yet they debate whether rising long-term wages outweighed harsh early factory hours and pollution. What does this pattern illustrate?",
      choices: [
        "Whenever historians disagree on a broad historical verdict, core economic concepts like real wages lose any shared disciplinary meaning.",
        "Experts stand on agreed disciplinary definitions even while debating how to weigh competing human outcomes.",
        "Economic historians refuse to consult wage or urbanization statistics whenever a compelling question examines living standards.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each statement about the compelling question 'Why did the Western Roman Empire fall in 476 CE?' into either Shared Expert Conceptual Ground or Active Scholarly Debate.",
      pairs: [
        ["Defining 'fiscal crisis' as tax revenues falling below military and administrative costs", "Shared expert conceptual ground"],
        ["Agreeing that the Eastern Roman (Byzantine) Empire continued for another thousand years", "Shared expert conceptual ground"],
        ["Arguing whether Germanic migrations mattered more than internal civil wars and coin debasement", "Active scholarly debate"],
        ["Weighing whether climate cooling or administrative overstretch was the decisive tipping point", "Active scholarly debate"],
      ],
    },
    check: {
      prompt: "Why is it essential to map where experts agree on disciplinary concepts BEFORE debating a compelling question in class?",
      choices: [
        "Mapping agreed concepts forces every middle-school student in the class to write down the exact same concluding historical argument.",
        "Mapping agreed concepts lets investigators skip primary sources completely and rely on a list of uncontested personal opinions.",
        "Shared definitions stop groups from talking past one another and focus debate on evidence rather than basic terms.",
      ],
      correct: 2,
    },
    reteach:
      "Picture a compelling question like a courtroom trial on a solid floor. The **floor** is where experts agree: everyone uses the same definitions of disciplinary concepts (like *carrying capacity*, *real wages*, or *fiscal crisis*) and accepts well-corroborated facts. The **debate table** standing on top of that floor is where scholars weigh which cause mattered most or which policy trade-off is better. Always name the agreed floor first so your class debates the evidence, not mismatched definitions.",
    transfer: {
      setting: "Town watershed planning forum",
      prompt: "A town debates the compelling question: 'Should we restrict lawn watering or raise commercial water rates to protect our aquifer?' Hydrologists and economists agree on what *aquifer recharge rate* and *price elasticity* mean, while residents debate which policy is fairer. Which summary spots the agreed conceptual ground?",
      choices: [
        "Because neighborhood residents disagree over policy fairness, hydrologists cannot agree on how to define or measure aquifer recharge.",
        "Experts share definitions of aquifer recharge and price incentives, giving residents common ground to debate fairness.",
        "Hydrologists settle questions of fairness and municipal rate equity automatically without hearing residents' cost trade-offs.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Regarding the compelling question 'Why did Classic Maya lowland cities depopulate around 900 CE?', which response accurately distinguishes where experts agree on disciplinary concepts from what they continue to debate?",
      choices: [
        "Experts agree on carrying capacity, sediment drought records, and overlapping stresses (without Maya people vanishing), while debating the weight of drought, deforestation, and war.",
        "Experts disagree fundamentally on whether prolonged droughts can shrink maize yields or carrying capacity, so researchers share no accepted archaeological concepts on the question.",
        "Experts agree completely that one single lowland battle emptied every Classic Maya city overnight, leaving zero remaining scholarly questions about rainfall, soil, or politics.",
      ],
      correct: 0,
      rubric: {
        what: "explaining where experts agree on interpreting and applying disciplinary concepts tied to a compelling question versus where debate remains",
        notYet: "Treats a compelling question as either pure opinion with no agreed concepts or a settled trivia item with no debate.",
        partly: "Identifies either an area of expert consensus or an area of debate, but does not clearly tie consensus to disciplinary concepts.",
        yes: "Clearly identifies the shared disciplinary concepts and established evidence experts agree on while pinpointing the specific interpretive debates built on that ground.",
      },
    },
  },

  "c3.6.d1.q3": {
    materials: "supporting-question concept map, Mali Empire customs ledger brief, and disciplinary vocabulary verification cards",
    stimulus:
      "Supporting-Question Breakdown — Compelling Question: 'How did trade make the Mali Empire a powerhouse of West Africa?'\n• Supporting Question: 'How did gold-and-salt customs tariffs fund Mali's royal administration and Timbuktu's centers of learning?'\n• Agreed Disciplinary Concepts Under This Supporting Question:\n  1. Tariff (Economics): A government tax collected on goods entering, crossing, or leaving controlled territory.\n  2. Public Revenue & Provision (Civics/Economics): Tax income used by rulers to pay cavalry protection, road upkeep, and stipends for judges and scholars.\n  3. Scarcity & Regional Value (Economics/Geography): Salt carried high value in interior savannas while gold was scarce in Mediterranean North Africa.",
    teach:
      "Even a narrow **supporting question** rests on disciplinary concepts that economists, historians, and geographers interpret the same way. Look at the Mali Empire supporting question: 'How did gold-and-salt customs tariffs fund Mali's royal administration and Timbuktu's centers of learning?' Before students dig into Ibn Battuta's travel account or royal chronicles, they need the agreed concepts underneath that question. Experts agree that a **tariff** is a state tax on traded goods, that **public revenue** finances security and institutions like Sankore's scholarly mosques, and that **regional scarcity** explains why caravans willingly paid tolls to reach safe markets. Knowing the agreed definitions prevents false detours — like confusing a customs tariff with private robbery — and guides accurate note-taking.",
    guided: {
      prompt: "Look at the Mali Empire Supporting-Question Breakdown in the stimulus. Which expert-agreed concept explains why Mali's rulers could fund cavalry guards and Timbuktu scholars from caravan traffic?",
      choices: [
        "Caravan merchants handed gold dust over to Mali's kings purely as irregular festival gifts with no organized customs system.",
        "Tariffs are customs penalties levied only when merchants turn back at desert borders and refuse to enter savanna markets.",
        "Experts agree customs tariffs supply public revenue that funds administration, route security, and scholarly patronage.",
      ],
      correct: 2,
      hint: "Review Agreed Disciplinary Concepts #1 and #2 in the stimulus to connect taxes on traded goods to royal spending.",
    },
    practice: {
      prompt: "In a civics unit, the supporting question asks: 'How does the U.S. Senate's advice-and-consent power limit presidential appointments?' Which agreed constitutional concept must students apply consistently to answer that supporting question?",
      choices: [
        "Checks and balances: scholars agree Senate confirmation shares appointment power between executive and legislative branches.",
        "Absolute executive prerogative: scholars agree the president confirms federal judges and cabinet officers with zero Senate review.",
        "Direct popular recall: scholars agree registered voters nationwide cast individual ballots on every federal cabinet nominee.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each supporting question to the expert-agreed disciplinary concept that anchors how researchers interpret evidence for it.",
      pairs: [
        ["'How did Nile flood-height markers (Nilometers) help Egyptian pharaohs estimate annual grain taxes?'", "Tax base & agricultural yield forecasting (Economics/Geography)"],
        ["'How did Rome's veto let one Consul halt another Consul's military decree?'", "Institutional check on executive authority (Civics)"],
        ["'How did monsoon wind reversals schedule voyages between Kilwa and Calicut?'", "Seasonal climate pattern shaping maritime routes (Geography)"],
        ["'Why did guilds in medieval Flanders require apprenticeships before opening a weaving shop?'", "Credential barrier & quality control in labor markets (Economics)"],
      ],
    },
    check: {
      prompt: "Suppose a student researching the Mali supporting question claims, 'Tariffs meant merchants gave away their salt for free because salt was worthless in West Africa.' Which agreed concept from the stimulus corrects that error?",
      choices: [
        "Regional scarcity meant rock salt was plentiful inside Mali's southern savannas and extremely rare near northern desert mines.",
        "Experts agree regional scarcity made northern salt valuable in savannas, and tariffs taxed a share of profitable trade.",
        "Economic historians agree medieval West African kingdoms never collected customs duties on salt or gold crossing their borders.",
      ],
      correct: 1,
    },
    reteach:
      "Before answering any supporting question, run a 30-second **'Underline the Technical Words'** check. Circle the disciplinary terms baked into the supporting question — words like *tariff*, *checks and balances*, *monsoon*, or *watershed*. Ask: 'How do experts in economics, civics, or geography define and apply this term?' Locking in that agreed meaning keeps your evidence notes sharp and factually sound.",
    transfer: {
      setting: "Preparing for a class geography brief",
      prompt: "Your team's supporting question asks: 'How did mountain rain shadows limit farming in western China's Tarim Basin?' Which agreed geographic concept anchors your team's investigation?",
      choices: [
        "Geographers agree mountains drop rain on windward slopes, leaving dry air and arid basins on the leeward rain-shadow side.",
        "Geographers agree high mountain chains generate heavier year-round monsoons behind inland peaks than along moist ocean coasts.",
        "Geographers agree the technical phrase 'rain shadow' refers solely to afternoon tree shade cooling small terraced garden plots.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Look at this supporting question: 'How did the Roman Republic's twelve-month term limit for Consuls restrict individual ambition?' Which explanation correctly identifies the expert-agreed disciplinary concept it stands on?",
      choices: [
        "Political scientists still debate whether an ancient Roman calendar year actually lasted twelve months, so no shared civic concept applies.",
        "Historians agree that Roman term limits guaranteed former Consuls retained permanent personal command of frontier armies after leaving office.",
        "Civics experts agree on limited, rotating executive power: fixed short terms force leaders to hand over office and face accountability.",
      ],
      correct: 2,
      rubric: {
        what: "identifying and explaining the expert-agreed disciplinary concepts underlying a supporting question",
        notYet: "Ignores the core disciplinary term in the supporting question or redefines it inaccurately.",
        partly: "Names the relevant disciplinary term (such as tariff or term limit) but gives an incomplete explanation of how experts apply it.",
        yes: "Clearly identifies the expert-agreed disciplinary concept behind the supporting question and explains accurately how scholars apply it to gather evidence.",
      },
    },
  },

  "c3.6.d1.q4": {
    materials: "two-way inquiry feedback diagram (Compelling ↔ Supporting arrows) and Sui/Tang Grand Canal evidence dossier",
    stimulus:
      "Two-Way Inquiry Map — China's Grand Canal (Sui & Tang Dynasties, c. 605–900 CE)\n• Compelling Question: 'Was building China's Grand Canal worth its enormous human and financial cost?'\n• Supporting Question 1: 'How many conscripted laborers worked under harsh corvée deadlines to link the Yellow and Yangtze rivers?'\n• Supporting Question 2: 'How much southern rice reached northern capitals and frontier armies via canal barges each year?'\n• Feedback Loop: Answering SQ1 uncovered peasant uprisings that toppled the Sui Dynasty in 618 CE — prompting students to refine their compelling inquiry to weigh *short-term dynastic collapse* against *centuries of Tang and Song economic unity*.",
    teach:
      "Compelling questions and supporting questions do not work down a one-way street — they **reinforce each other in both directions**. Going downward, the compelling question ('Was China's Grand Canal worth its cost?') gives every supporting question a clear purpose so students don't collect random facts; SQ1 measures the human toll of forced labor, while SQ2 measures rice shipments and trade integration. Going back upward, evidence from supporting questions sharpens and deepens the compelling question itself: discovering that brutal canal deadlines helped topple the Sui Dynasty within thirteen years while enriching Tang China for centuries forces investigators to add a crucial time-scale lens (*short-term human cost versus long-term unity*). Strong inquiries keep looping both ways.",
    guided: {
      prompt: "Trace the Two-Way Inquiry Map for China's Grand Canal. How did answering Supporting Question 1 reinforce and reshape the compelling question?",
      choices: [
        "It showed that supporting questions work best when students research facts completely separate from the main compelling inquiry.",
        "Evidence of harsh labor and Sui uprisings led students to weigh short-term collapse against long-term Tang unity.",
        "It replaced the compelling cost-benefit question with a short mileage recall quiz on the total length of the Yangtze River.",
      ],
      correct: 1,
      hint: "Look at the Feedback Loop bullet at the bottom of the stimulus to see how SQ1's evidence changed how students approached the big question.",
    },
    practice: {
      prompt: "Suppose a civics class asks the compelling question: 'Should our city convert two downtown car lanes into a dedicated bus lane?' Which supporting question reinforces that compelling question constructively — AND how could its findings feed back into the main question?",
      choices: [
        "SQ: 'Which shade of blue paint do regional transit garages apply to commuter buses?' — which immediately resolves downtown traffic safety.",
        "SQ: 'Which European engineer patented the four-stroke internal combustion engine in 1876?' — which determines downtown sidewalk widths.",
        "SQ: 'How do ambulance response times and store deliveries shift on bus-only blocks?' — data that can sharpen the city's lane design.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each inquiry move in a study of Ancient Athens's Delian League to the exact direction of reinforcement it shows.",
      pairs: [
        ["Using the big question ('Did the Delian League protect Greece or build an Athenian empire?') to draft focused sub-questions on treasury funds", "Compelling question directing supporting questions"],
        ["Cutting a trivia sub-question about marble quarry tools because it doesn't help evaluate league power", "Compelling question filtering supporting questions"],
        ["Finding that Athens moved the alliance treasury from Delos to the Parthenon, which strengthens the evidence for an 'empire' argument", "Supporting evidence answering the compelling question"],
        ["Discovering revolts by island allies like Naxos, prompting a deeper compelling angle on consent versus coercion", "Supporting findings refining the compelling question"],
      ],
    },
    check: {
      prompt: "A student writes three supporting questions that have nothing to do with their compelling question ('How did the printing press change European society?'), focusing instead on medieval castle drawbridges. What broke in the two-way relationship?",
      choices: [
        "The compelling question did not guide or filter the supporting questions, so the findings cannot build an answer to it.",
        "Supporting questions are designed to jump into unrelated historical eras so a student's research folder covers extra vocabulary.",
        "Medieval drawbridge engineering plans are the primary surviving source explaining Johannes Gutenberg's movable-type workshops in Mainz.",
      ],
      correct: 0,
    },
    reteach:
      "Think of a compelling question as a **research compass** and supporting questions as **field probes**. Going from compass to probes, the big question tells you *which* narrow facts, numbers, and primary accounts to investigate so you don't wander off topic. Coming back from probes to compass, what the probes uncover doesn't just pile up — it tests, narrows, and sometimes upgrades your big question when surprising evidence appears.",
    transfer: {
      setting: "Investigating a neighborhood park renovation",
      prompt: "Students investigating 'Will adding evening lights to Maple Park benefit the whole neighborhood?' ask a supporting question about energy bills and wildlife glare. When an ecologist shows that downward-shielded LED fixtures cut glare by 80%, how does that supporting answer reinforce the compelling question?",
      choices: [
        "It requires the student committee to cancel the Maple Park renovation immediately without sharing lighting evidence with neighbors.",
        "It demonstrates that technical evidence about lamp fixtures should stay separated from community debates over park safety.",
        "It reshapes the compelling debate from 'lights vs. no lights' into how shielded fixtures balance safety, wildlife, and neighbor comfort.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which explanation best captures how compelling questions and supporting questions reinforce each other in BOTH directions during a social studies inquiry?",
      choices: [
        "Investigators pick supporting questions at random first, and the compelling question merely echoes whichever single fact showed up earliest.",
        "The compelling question focuses which supporting questions matter, while supporting evidence builds the answer and refines the compelling question.",
        "Once a compelling question is posted on the board, supporting evidence may never add nuance or reshape how the compelling question is framed.",
      ],
      correct: 1,
      rubric: {
        what: "explaining the two-way reinforcement between compelling questions and supporting questions",
        notYet: "Describes compelling and supporting questions as separate lists or notes only one direction without showing how evidence feeds back.",
        partly: "Explains how the compelling question directs supporting questions, but omits how supporting findings deepen or refine the compelling question.",
        yes: "Clearly explains both directions: the compelling question focuses supporting inquiry, and supporting evidence answers, tests, and refines the compelling question.",
      },
    },
  },

  "c3.6.d1.q5": {
    materials: "multi-perspective source planner matrix, stakeholder viewpoint cards, and primary/secondary source menu",
    stimulus:
      "Inquiry Question: 'How did the opening of a regional toll canal in 1835 affect communities along the river valley?'\n• Available Source Types:\n  1. Canal Company Annual Report (stockholder profits, tonnage hauled)\n  2. Diaries and Letters of Canal Boatmen and Irish Construction Laborers (wages, working conditions, winter layoffs)\n  3. Inland Farmers' Grain-Price Ledgers (market access and crop income changes)\n  4. Town Council Tax Rolls & Stagecoach Drivers' Petitions (boom in canal towns vs. lost livelihoods along bypassed turnpike roads)",
    teach:
      "Every source reflects a particular vantage point — what its author experienced, valued, or hoped to persuade others to believe. If an investigator trying to evaluate the 1835 toll canal read *only* the Canal Company Annual Report, the story would sound like uninterrupted triumph. Reading *only* bypassed stagecoach drivers' petitions would paint the canal as pure ruin. A disciplined social studies source plan purposefully selects **diverse source types representing multiple points of view** — company ledgers, laborers' diaries, farmers' price books, and displaced turnpike towns' petitions — so the final evidence base covers economic gains, harsh labor conditions, and uneven regional impacts fairly.",
    guided: {
      prompt: "Review the four source types in the 1835 Toll Canal Inquiry stimulus. Why would relying exclusively on Source 1 (Canal Company Annual Report) produce a skewed investigation?",
      choices: [
        "Stockholder reports highlight company profits while omitting laborers, inland farmers, and bypassed stagecoach towns.",
        "Company annual reports are unusable in historical research because quantitative tonnage tables cannot verify any real events.",
        "Nineteenth-century canal charters required every corporation to print displaced stagecoach drivers' petitions inside its shareholder report.",
      ],
      correct: 0,
      hint: "Compare what Source 1 measures against the voices captured in Sources 2, 3, and 4.",
    },
    practice: {
      prompt: "A sixth-grade team is investigating 'How did Spanish silver mining at Potosí reshape colonial Andean society?' They already have a Spanish royal treasury tax ledger. Which TWO additional source types best balance the viewpoints in their source plan?",
      choices: [
        "Two additional Spanish royal treasury tax ledgers copied from adjacent accounting months at the same imperial mint office.",
        "A contemporary tourist brochure advertising high-altitude Bolivian hiking trails paired with a two-paragraph textbook date chart.",
        "Accounts recording Indigenous Quechua mita laborers' experiences alongside local market records from Potosí merchants and households.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each research need in an inquiry on a proposed city bike-highway to the specific source type that supplies the missing viewpoint.",
      pairs: [
        ["Measuring how commuting times and crash rates actually shifted in peer cities", "Municipal transportation safety & traffic data report"],
        ["Hearing concerns about delivery-truck loading zones from local storefronts", "Small-business owners' public-hearing testimonies"],
        ["Understanding daily safety barriers faced by middle-school cyclists and pedestrians", "Student and parent neighborhood survey responses"],
        ["Checking long-term maintenance costs against the city's paved-street budget", "City engineer's capital budget analysis"],
      ],
    },
    check: {
      prompt: "A student says, 'I picked five sources for my Silk Road inquiry: five different travel diaries written exclusively by male palace envoys.' How should a peer reviewer help strengthen that source plan?",
      choices: [
        "Cut four of the five palace envoy diaries and rely on a single diplomat's account so the viewpoints never contradict one another.",
        "Add merchant contracts, oasis archaeology, and pilgrims' accounts so women, artisans, traders, and travelers are also heard.",
        "Discard all five primary travel diaries and replace them with anonymous travel-forum reviews posted online earlier this week.",
      ],
      correct: 1,
    },
    reteach:
      "Use the **'Who's Missing From the Table?'** check whenever you build a source plan. First, list every group affected by your inquiry question (for example: officials, workers, merchants, local residents, neighboring regions). Second, match at least one credible primary or secondary source to each group's perspective. If an entire stakeholder group has zero seats at your source table, your plan has a blind spot waiting to be filled.",
    transfer: {
      setting: "School lunch schedule redesign",
      prompt: "A middle school committee asks: 'Should we move to a single 45-minute open lunch period?' They have already interviewed the principal and checked hallway space maps. Which pair of additional sources completes a fair multi-viewpoint plan?",
      choices: [
        "Follow-up interviews with two administrators from neighboring districts who share the exact same scheduling preferences as the principal.",
        "A general encyclopedia entry tracing the invention of public-school cafeteria steam tables during the 1920s and 1930s.",
        "Cafeteria kitchen-staff capacity feedback paired with student and teacher surveys on supervision, clubs, and eating time.",
      ],
      correct: 2,
    },
    show: {
      prompt: "For the inquiry question 'How did the expansion of ancient Roman roads affect provinces outside Italy?', which source plan best gathers helpful source types representing multiple points of view?",
      choices: [
        "Pair Roman road decrees and maps with provincial tax complaints, archaeological trade finds in Gaul or Britain, and local resistance accounts.",
        "Assemble three triumphal speeches delivered by Roman generals in the Forum celebrating their own frontier road marches across Gaul and Britain.",
        "Consult a single modern sightseeing guidebook describing scenic Roman stone arches and paved carriageways preserved across northern Italy today.",
      ],
      correct: 0,
      rubric: {
        what: "selecting helpful kinds of sources that fairly represent multiple points of view on an inquiry question",
        notYet: "Chooses sources representing only a single actor's perspective or picks off-topic materials unrelated to the question.",
        partly: "Includes at least two distinct source types, but leaves out an important affected group's viewpoint.",
        yes: "Builds a purposeful multi-source plan pairing varied primary/secondary evidence that fairly represents multiple stakeholders and viewpoints.",
      },
    },
  },

  "c3.6.d2.civ.1": {
    materials: "four-quadrant civic actor matrix (Citizens, Political Parties, Interest Groups, Media) and Riverdale Transit Debate brief",
    stimulus:
      "Civic Context Brief — The Riverdale Crosstown Bus Proposal\n• Individual Citizens: Testify at Tuesday's open transit hearing, circulate a neighborhood petition, and cast ballots in November's county board race.\n• Political Parties (Northside Civic Party & River Valley Reform Party): Nominate competing county-board candidates, publish full multi-issue county platforms (covering transit, schools, and taxes), and organize voter turnout.\n• Interest Group (Safe Transit Riders Coalition): Focuses specifically on bus frequency and accessible ramps, lobbying board members and publishing route-gap studies without running its own party candidates.\n• Independent Local Media (Riverdale Chronicle): Investigates contractor bids, fact-checks ridership claims from both sides, and publishes transparent coverage so voters can hold officials accountable.",
    teach:
      "Public life in a democracy involves far more actors than just mayors and lawmakers — citizens, political parties, interest groups, and independent media each wield distinct powers and carry distinct civic responsibilities. Look at the Riverdale Crosstown Bus Proposal. **Citizens** hold ultimate sovereignty through voting, petitioning, and public testimony, paired with the responsibility to stay informed. **Political parties** recruit candidates and assemble broad governing platforms spanning many issues to win elections. **Interest groups** like the Safe Transit Riders Coalition do not run candidates under a party label; instead, they concentrate expertise and lobbying pressure on one targeted policy arena. Meanwhile, **independent media** cannot pass laws or cast board votes, yet plays a vital watchdog role by investigating public spending and verifying claims for the whole community.",
    guided: {
      prompt: "Using the Riverdale Civic Context Brief, what key institutional difference separates a political party from an interest group like the Safe Transit Riders Coalition?",
      choices: [
        "Interest groups pass binding county bus ordinances directly during hearings, whereas political parties are barred from campaigning for office.",
        "Parties nominate candidates on broad multi-issue platforms to win office, while interest groups lobby on targeted issues without running a party ticket.",
        "Political parties act strictly as investigative newspapers uncovering contractor bids, whereas interest groups manage and certify county ballots.",
      ],
      correct: 1,
      hint: "Compare the second bullet (Political Parties) with the third bullet (Interest Group) on nominating candidates and issue scope.",
    },
    practice: {
      prompt: "During a state debate over clean-drinking-water rules, which action demonstrates the distinct civic power AND responsibility of independent news media?",
      choices: [
        "Reviewing water-lead records, interviewing scientists and utility officials, and publishing verified facts for residents.",
        "Casting formal roll-call votes on the state Senate floor to enact and fund an environmental drinking-water statute.",
        "Nominating an entire statewide ticket of legislative and gubernatorial candidates under a clean-water party ballot line.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each real-world civic action to the specific actor — Citizen, Political Party, Interest Group, or Independent Media — exercising its characteristic role.",
      pairs: [
        ["Signing a neighborhood ballot petition and questioning candidates at a town hall", "Individual citizen"],
        ["Recruiting candidates for mayor and council under a broad multi-issue election platform", "Political party"],
        ["Submitting pediatric air-quality briefs to lobby lawmakers on school-bus emissions without running candidates", "Interest group"],
        ["Investigating public procurement contracts and verifying competing campaign statistics for readers", "Independent media"],
      ],
    },
    check: {
      prompt: "A sixth grader claims, 'Interest groups and newspapers can both sign laws into effect if enough residents agree with their websites.' What boundary of civic power corrects this claim?",
      choices: [
        "Only independent local newspapers hold authority to sign county ordinances, while interest groups enforce municipal traffic citations.",
        "Neither interest groups nor media can enact laws; both inform or persuade voters and elected officials, who alone hold lawmaking power.",
        "Single-issue interest groups can place state statutes directly into force once their online petitions gather one thousand verified emails.",
      ],
      correct: 1,
    },
    reteach:
      "Keep all four non-official civic actors sharp with four quick job tags: **Citizens = Voters & Petitioners** (ultimate voice and accountability), **Political Parties = Candidate Builders** (broad platforms aiming to win and run government), **Interest Groups = Issue Advocates** (focused lobbying and expertise without running a party ticket), and **Media = Public Watchdogs** (reporting facts and checking claims). None of the four can unilaterally pass a statute, yet democracy stalls whenever any one of them stops doing its job.",
    transfer: {
      setting: "State park funding campaign",
      prompt: "When a state legislature considers cutting park-ranger budgets, the Trails Alliance publishes visitor-safety data and meets with committee chairs, the Capitol Dispatch audits park-maintenance contracts, and voters email their representatives. Which actor is acting as an interest group?",
      choices: [
        "The Trails Alliance, because it leads focused advocacy and research on park funding without running a party slate.",
        "The Capitol Dispatch, because investigating public park contracts turns an independent newspaper into a formal lobbying coalition.",
        "Individual voters emailing representatives, because sending constituent letters automatically creates a registered political party.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which summary accurately distinguishes the powers and responsibilities of citizens, political parties, interest groups, and independent media in a democratic system?",
      choices: [
        "Citizens, parties, interest groups, and independent media all exercise equal statutory power to enact ordinances, levy local taxes, and issue binding court orders.",
        "Citizens vote and petition; parties nominate candidates on broad platforms; interest groups lobby on targeted issues without party tickets; and media verify and report facts.",
        "Political parties function strictly as neutral investigative watchdogs, while independent media outlets nominate county candidates and lobby exclusively for single-issue tax breaks.",
      ],
      correct: 1,
      rubric: {
        what: "distinguishing the powers, limits, and responsibilities of citizens, political parties, interest groups, and media",
        notYet: "Blurs the roles of parties, interest groups, and media or attributes official lawmaking power to non-governmental actors.",
        partly: "Accurately distinguishes two or three actors, but merges political parties with interest groups or omits media's watchdog role.",
        yes: "Clearly differentiates the distinct powers, boundaries, and responsibilities of citizens, political parties, interest groups, and independent media in context.",
      },
    },
  },

  "c3.6.d2.civ.10": {
    materials: "three-lens debate organizer (Personal Interests, Civic Virtues, Democratic Principles) and Cedar Creek Skatepark Brief",
    stimulus:
      "Community Issue Brief — Cedar Creek Evening Skatepark & Quiet Hours\n• Neighborhood Homeowners (bordering the park): Concerned about late-evening wheel noise and parking overflow affecting sleep and property quietness (personal interest).\n• Middle- and High-School Skaters: Need a safe, well-lit evening space after school sports and jobs end at 6:00 PM so youth aren't skating on busy roads (personal interest & safety).\n• Civic Virtues & Democratic Principles in Action: Both sides attend a mediated listening session (civility and open-mindedness), examine decibel measurements rather than rumors (respect for evidence), and propose a compromise — acoustic sound-baffle fencing plus lights automatically dimming at 8:30 PM — approved through a transparent public hearing (equal voice and common good).",
    teach:
      "Almost every real public issue pulls people in two directions at once: **personal interests** (what directly helps or costs your own household, job, or schedule) alongside **civic virtues** (habits like fairness, empathy, patience, and compromise) and **democratic principles** (equal voice, open hearings, rule of law, and the common good). In the Cedar Creek Skatepark debate, neither homeowners wanting quiet sleep nor teens needing a safe evening space are villains — both hold legitimate personal interests. When communities rely *only* on raw self-interest, meetings collapse into shouting matches. When participants bring civic virtues and democratic principles into the room, they can hear each other's stakes honestly and craft balanced solutions like acoustic fencing and an 8:30 PM curfew.",
    guided: {
      prompt: "Examine the Cedar Creek Skatepark Brief. Which choice accurately pairs one personal interest with one civic virtue or democratic principle shaping the outcome?",
      choices: [
        "Personal interest: building acoustic sound-baffle fencing around the park; Democratic principle: canceling open public hearings to avoid noise",
        "Personal interest: protecting equal voting access for neighboring districts; Civic virtue: shouting over teenagers who disagree during forums",
        "Personal interest: bordering homeowners protecting evening quiet; Civic virtue & principle: mediated listening and decibel evidence in an open hearing",
      ],
      correct: 2,
      hint: "Look at what directly affects one group's daily comfort (personal interest) versus the fair habits and open procedures that helped both sides agree.",
    },
    practice: {
      prompt: "A coastal town debates banning single-use foam bait coolers to protect bay wildlife. Tackle-shop owners worry reusable coolers cost more upfront, while local fishers want healthy fish populations long term. How do civic virtues and democratic principles bear on resolving this clash?",
      choices: [
        "Democratic principles require councilors to withhold cooler cost studies from the public so tackle-shop owners cannot testify during hearings.",
        "Open hearings let each group share facts, while compromise and concern for the common good support phased rollouts or bulk rebates.",
        "Legitimate business or family personal interests automatically override democratic procedures, making it impossible to pass coastal rules.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Classify each element in a school-district rezoning debate as a Personal Interest, a Civic Virtue, or a Democratic Principle.",
      pairs: [
        ["A parent wanting to keep their household's five-minute walk to the nearest elementary school", "Personal interest"],
        ["Listening carefully to overcrowded neighboring schools' needs before speaking", "Civic virtue"],
        ["Ensuring every neighborhood receives equal notice and public comment time before the board votes", "Democratic principle"],
        ["A shop owner hoping foot traffic stays high near a corner crossing", "Personal interest"],
      ],
    },
    check: {
      prompt: "Why do civic thinkers distinguish a legitimate *personal interest* from pure *selfishness* during a public policy debate?",
      choices: [
        "Voicing real household impacts honestly gives leaders vital facts — provided speakers also weigh civic virtues and the common good.",
        "State open-meeting statutes prohibit homeowners and students from mentioning their own neighborhood impacts at city council hearings.",
        "Democratic principles require every resident to claim that local tax or park policies have zero effect on their own daily routine.",
      ],
      correct: 0,
    },
    reteach:
      "Analyze any community disagreement using a **Three-Color Triangle**. Corner 1 is **Personal Interest**: 'What does each group gain or lose directly?' Corner 2 is **Civic Virtue**: 'What personal habits — honesty, respectful listening, willingness to compromise — help people work together?' Corner 3 is **Democratic Principle**: 'What shared rules — equal voice, transparency, minority protection, common good — make the final decision legitimate?' Strong civic analysis names all three corners rather than reducing a debate to heroes versus villains.",
    transfer: {
      setting: "School library funding vote",
      prompt: "At a middle-school budget forum, band students lobby for new percussion stands while robotics members lobby for sensor kits. Both teams agree to share a transparent rubric scoring how many students each purchase serves and accept a split allocation. What forces interacted to resolve the issue?",
      choices: [
        "Personal club interests disappeared entirely because neither band students nor robotics members cared about getting new supplies.",
        "Both teams voiced their own stakes openly, then used democratic transparency and compromise to serve the wider student common good.",
        "Robotics officers held secret closed-door committee ballots to block band students from presenting instrument-usage counts.",
      ],
      correct: 1,
    },
    show: {
      prompt: "A city debates whether to build protected bike lanes along Main Street, which would remove 18 street-side parking spaces in front of cafes while making middle-school bike commutes safer. Which explanation best shows how personal interests, civic virtues, and democratic principles bear on this debate?",
      choices: [
        "Cafe owners and student cyclists should be barred from testifying about Main Street because personal stakes automatically disqualify residents from civic hearings.",
        "Only cafe owners' personal interests should carry weight in municipal zoning decisions because commercial sales taxes always outweigh student commute safety.",
        "Cafe owners (parking access) and cyclists (safe routes) bring real stakes; respectful evidence-sharing and open hearings can pair bike lanes with side-street loading zones.",
      ],
      correct: 2,
      rubric: {
        what: "explaining how personal interests, civic virtues, and democratic principles all bear on a public issue",
        notYet: "Treats a public debate as simply 'good side versus bad side' without identifying personal interests, civic virtues, or democratic principles.",
        partly: "Names stakeholders' personal interests accurately, but leaves out either civic virtues or democratic principles in explaining how the issue can be addressed.",
        yes: "Clearly explains how legitimate personal interests, civic virtues (such as civility and compromise), and democratic principles (such as transparency and common good) interact on a concrete public issue.",
      },
    },
  },

  "c3.6.d2.civ.11": {
    materials: "decision-procedure comparison deck (Consensus, Majority Vote, Representative Vote, Emergency Command) and four setting cards",
    stimulus:
      "Procedure-Fit Matrix — Four Civic Settings and Their Decision Procedures\n1. Small 6th-Grade Lab Group (4 students): Uses **consensus** — talking until every member signs off on a fair task split, maximizing buy-in.\n2. Whole School Spirit Theme (750 students): Uses **direct majority ballot** — quick, equal one-person-one-vote tally when 750 people cannot negotiate word by word.\n3. City Sewer & Bridge Budget ($40 million): Uses **elected council hearings + roll-call vote** — accountable specialists study engineering reports, hear public comment, and record transparent votes.\n4. School Fire Alarm Evacuation: Uses **pre-planned safety authority** — trained staff direct exits immediately because debating routes during smoke endangers lives.",
    teach:
      "No single decision-making procedure fits every human setting — a fair, workable method always depends on the **civic purpose**, the group's size, and the stakes. Look at the Procedure-Fit Matrix. Consensus builds deep trust inside a four-person lab team, yet trying to win 100% unanimous agreement among 750 students picking a spirit theme would stall forever. Direct majority voting handles a schoolwide spirit ballot cleanly, while a complex $40 million city bridge budget needs elected representatives who hold public hearings, review engineering audits, and cast accountable roll-call votes. Meanwhile, during a fire alarm, pre-authorized safety command protects human life instantly. Judging a procedure by its fit is an essential Grade 6 civic skill.",
    guided: {
      prompt: "Using the Procedure-Fit Matrix in the stimulus, why is an elected city council's public hearing and roll-call vote a stronger fit for a $40 million bridge budget than an informal four-person consensus circle?",
      choices: [
        "Major budgets affect thousands of taxpayers and require technical review, public comment, and recorded council votes.",
        "Municipal council charters forbid elected lawmakers from reading outside engineering audits or inviting residents to testify.",
        "Informal four-person consensus circles are banned under state open-meeting laws even inside small neighborhood committees.",
      ],
      correct: 0,
      hint: "Compare Setting 1 (4-student lab group) with Setting 3 ($40 million city budget) on scale, technical complexity, and public accountability.",
    },
    practice: {
      prompt: "A neighborhood community garden has 18 volunteer plot-holders deciding how to share one compost bin and tool shed. Which procedure best fits the civic purpose of keeping long-term volunteer trust high?",
      choices: [
        "Letting one self-appointed senior plot-holder padlock the tool shed and text sudden weekly chore assignments to everyone else.",
        "Structured consensus or supermajority discussion where all 18 gardeners shape the shared chore schedule together.",
        "Petitioning the U.S. Congress to pass a uniform national federal statute regulating neighborhood compost turns and garden rakes.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each real-world scenario to the decision-making procedure whose civic purpose fits it best.",
      pairs: [
        ["Five yearbook editors choosing a cover layout everyone feels proud to print", "Small-group consensus"],
        ["800 middle schoolers picking one mascot design from three finalist sketches", "Direct majority ballot"],
        ["A state deciding complex highway funding and clean-air standards across 60 counties", "Representative legislative debate and roll-call vote"],
        ["A lifeguard clearing swimmers from a pool immediately when lightning strikes nearby", "Pre-authorized emergency safety command"],
      ],
    },
    check: {
      prompt: "Suppose a middle school principal switches from letting students vote on the spring field-day music playlist to announcing emergency tornado-shelter routes without a vote. Why is skipping a student vote appropriate for the tornado plan but unnecessary for the music playlist?",
      choices: [
        "State education laws mandate schoolwide student majority ballots during every severe-weather tornado warning before hallways open.",
        "Selecting outdoor field-day songs poses severe physical safety risks that trained administrators must handle without student ballots.",
        "Tornado routes require immediate safety authority to protect lives, while a music playlist is a low-stakes fit for student voting.",
      ],
      correct: 2,
    },
    reteach:
      "Evaluate any decision process with the **'3 S Fit Check': Size, Stakes, and Speed.** Small group + ongoing teamwork? **Consensus** builds buy-in. Large group + clear, simple choices? **Direct majority vote** gives equal voice cleanly. Large community + complex technical trade-offs? **Elected representatives with public hearings** balance expertise and accountability. Immediate physical danger? **Authorized emergency command** protects life first — followed by open public review afterward.",
    transfer: {
      setting: "Youth soccer league rule update",
      prompt: "A regional youth soccer league with 40 teams wants to revise its lightning-delay policy and snack-stand schedule. Which pairing matches the right procedure to each task?",
      choices: [
        "Settle sideline lightning evacuations by a quick captain coin flip while letting one league director assign every team's snack-stand shifts unilaterally.",
        "Enforce medical lightning-delay standards immediately through referees, while elected team captains vote on the snack-stand schedule.",
        "Gather all 600 youth players at midfield to debate until 100% unanimous consensus is reached every time distant thunder rumbles.",
      ],
      correct: 1,
    },
    show: {
      prompt: "A civic panel compares four settings: a 5-person service club, a 600-student schoolwide ballot, a municipal zoning board, and a fire drill. Which analysis accurately differentiates these decision-making procedures by their intended civic purposes?",
      choices: [
        "Consensus builds buy-in for the 5-person club; majority ballots give 600 students equal voice; representative hearings fit zoning; and safety command protects lives in a fire drill.",
        "Direct majority voting should replace pre-planned fire-drill evacuation authority so every hallway classroom can take a fair democratic poll on which exit door to use.",
        "Every democratic institution — regardless of group size, technical zoning complexity, or immediate fire hazard — must require 100% unanimous consensus to remain legitimate.",
      ],
      correct: 0,
      rubric: {
        what: "differentiating decision-making procedures across classroom, school, civil society, and government settings by their civic purposes",
        notYet: "Claims one procedure fits every setting or selects procedures that conflict with safety, scale, or accountability needs.",
        partly: "Matches two or three settings accurately, but leaves out why the procedure fits the civic purpose.",
        yes: "Accurately differentiates decision procedures across varied settings and explains how scale, complexity, safety, and accountability determine fit.",
      },
    },
  },

  "c3.6.d2.civ.12": {
    materials: "rule-assessment scorecard (Target Problem, Mechanism, Enforcement, Unintended Gaps) and Oak Creek Bike Safety Brief",
    stimulus:
      "Public Problem Brief — Afternoon Traffic Congestion & Near-Misses Outside Oak Creek Middle School\n• Observed Problem: Between 3:05 and 3:25 PM, 140 parent cars double-park along a narrow two-lane street, blocking crosswalk sightlines and forcing student cyclists into moving car lanes.\n• Proposal 1: Post a tiny sign reading 'Please Drive Carefully' with no physical lane markings or crossing guard.\n• Proposal 2: Ban all bicycles from campus completely.\n• Proposal 3: Designate a one-way staggered pickup loop two blocks north, paint high-visibility curb-protected bike lanes, and station trained crossing guards at both school crosswalks.",
    teach:
      "A rule or law only deserves support if it actually **addresses the root cause of the public problem** fairly and workably — not just because it sounds tough or polite on paper. Civics analysts test every proposed rule against four hard questions: (1) Does it target the real cause? (2) Can it actually be enforced fairly? (3) Are its side costs reasonable? (4) Does it treat affected groups equitably? Look at Oak Creek Middle School's traffic hazard. Proposal 1 ('Please Drive Carefully') changes nothing about double-parking sightlines; Proposal 2 punishes safe cyclists while leaving 140 double-parked cars blocking walkers! Proposal 3 tackles the exact cause — moving vehicle congestion into a staggered loop while physically protecting crosswalks and bike riders.",
    guided: {
      prompt: "Assess the three proposals in the Oak Creek Middle School Traffic Brief. Why does Proposal 3 address the public problem far more effectively than Proposals 1 and 2?",
      choices: [
        "Proposal 3 permanently bans every private passenger vehicle from driving anywhere inside the surrounding county limits.",
        "Proposal 3 costs less solely because painted bike-lane stripes remove any need for trained crossing guards at dismissal.",
        "Proposal 3 fixes the root causes — double-parking congestion and blocked sightlines — while protecting both walkers and cyclists.",
      ],
      correct: 2,
      hint: "Test each proposal against the observed problem in line 1: 140 double-parked cars blocking crosswalk sightlines and squeezing cyclists.",
    },
    practice: {
      prompt: "A city faces litter clogging storm drains after weekend park festivals. One councilor proposes a $5,000 fine for dropping a napkin, even though the park currently has only two overflowing trash cans across 20 acres and no weekend sanitation patrol. What weakness does a civic rule assessment uncover?",
      choices: [
        "Without adequate trash cans and steady enforcement, an extreme fine misses the root cause and risks arbitrary enforcement.",
        "A $5,000 penalty resolves festival storm-drain litter immediately without adding extra park waste bins or weekend collection.",
        "Festival paper waste never obstructs municipal storm drains, so public parks need neither bins nor sanitation rules.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Evaluate each proposed school or city rule and sort it by its primary assessment result.",
      pairs: [
        ["Adding shaded water-refill stations plus a reusable-bottle policy to cut single-use plastic waste", "Targets root cause with workable support"],
        ["Banning all backpacks permanently because three students forgot gym lockers", "Overbroad rule penalizing unrelated people"],
        ["Posting an honor-system reminder with no lighting or crosswalk paint at a dark intersection", "Too weak to change physical hazard"],
        ["Funding staggered pickup lanes and crossing guards to relieve dismissal gridlock", "Targets root cause with workable support"],
      ],
    },
    check: {
      prompt: "A state passes a law requiring landlords to repair broken heating within 48 hours during winter, paired with a quick municipal inspection hotline and clear daily penalties for non-compliance. Which feature makes this law assess strongly as a public-problem fix?",
      choices: [
        "It shifts furnace repair obligations directly onto renters while barring tenants from contacting building inspectors.",
        "It pairs a clear 48-hour repair standard with accessible inspection verification and consistent enforcement.",
        "It restricts heating-repair inspections exclusively to July and August when apartment furnaces are shut down.",
      ],
      correct: 1,
    },
    reteach:
      "Before endorsing or rejecting any real or proposed rule, run the **'4-Point Rule Stress Test'**: (1) **Root-Cause Match** — does it touch what actually caused the trouble? (2) **Workability** — do people have the infrastructure or tools to follow it? (3) **Fairness** — does it target the problem without punishing innocent bystanders? (4) **Enforceability** — how will the community verify compliance consistently? A rule that scores weakly on even one point needs revision before passing.",
    transfer: {
      setting: "Evaluating a city scooter ordinance",
      prompt: "Pedestrians complain that rented electric scooters are left blocking wheelchair ramps on downtown sidewalks. Which proposed city rule best addresses the problem fairly and workably?",
      choices: [
        "Require rental apps to use GPS-verified painted parking corrals away from curb ramps, backed by small user fees.",
        "Ban every bicycle, baby stroller, delivery cart, and personal mobility device from entering downtown commercial streets.",
        "Require app riders to tap through an unposted etiquette promise without creating designated corrals or verification checks.",
      ],
      correct: 0,
    },
    show: {
      prompt: "A town's library notices that 40% of checked-out young-adult books are returned more than three weeks late, mostly because working families struggle to reach the branch before its 5:00 PM closing time. Which assessment best evaluates two competing rule changes?",
      choices: [
        "Tripling overdue charges to $5 per day solves late returns cleanly because afternoon branch closing hours never restrict working households.",
        "Shutting the public branch on Saturdays as well as weekday evenings eliminates late returns by shrinking overall youth circulation.",
        "A 24-hour drop-box and automatic renewals fix the real schedule barrier, while steep fines alone penalize families without opening return access.",
      ],
      correct: 2,
      rubric: {
        what: "assessing actual and proposed rules or laws on whether they workably and fairly solve a targeted public problem",
        notYet: "Judges a proposed rule solely on how strict it sounds without checking root causes, workability, or unintended impacts.",
        partly: "Identifies the stronger rule accurately, but omits either why the weaker rule misses the root cause or how the stronger rule works in practice.",
        yes: "Evaluates proposed rules systematically against root causes, workability, fairness, and enforcement to explain which policy genuinely solves the public problem.",
      },
    },
  },

  "c3.6.d2.civ.13": {
    materials: "three-stage policy tracker (Purpose → Implementation → Consequences) and municipal policy case-study briefs",
    stimulus:
      "Policy Case Study — Citywide Universal School Breakfast After the Bell (Maplewood District)\n• Stated Purpose: Reduce morning student hunger, improve classroom focus, and eliminate stigma tied to free-meal lines.\n• Implementation: Switched from pre-bell cafeteria pickup (7:15 AM, missed by late buses) to grabbing packaged breakfast carts inside homeroom during the first 10 minutes of period 1, funded through federal community-eligibility reimbursements.\n• Observed Consequences:\n  – Intended: Daily breakfast participation jumped from 34% to 81%; nurse visits for morning headaches fell 28%.\n  – Unintended (requiring adjustment): Hallway wrapper trash increased during month 1, prompting custodial teams to add hallway recycling bins and switch to bulk low-wrapper fruit bowls.",
    teach:
      "Passing a policy is only chapter one — middle-school civic analysts follow a public policy across all three chapters: **purpose** (what problem leaders aimed to solve), **implementation** (how agencies actually carry it out on the ground), and **consequences** (both intended gains and unintended side effects). In Maplewood's breakfast policy, moving meal carts from 7:15 AM cafeterias into homeroom was the *implementation* breakthrough that jumped participation from 34% to 81%. Just as important, tracking real outcomes spotted an *unintended consequence* — extra hallway packaging waste — allowing the district to refine operations with recycling bins and low-wrapper fruit rather than scrapping a policy that cut student hunger.",
    guided: {
      prompt: "Follow Maplewood District's school-breakfast policy in the stimulus. Why did the change in *implementation* matter so much to achieving the policy's stated purpose?",
      choices: [
        "The district canceled first-period academic classes across every middle school so buses could unload directly in the cafeteria.",
        "Moving grab-and-go carts into homeroom removed late-bus and stigma barriers, raising participation from 34% to 81%.",
        "Switching federal reimbursement forms eliminated every plastic wrapper and hallway recycling need before month 1 even started.",
      ],
      correct: 1,
      hint: "Compare the old 7:15 AM cafeteria setup with the homeroom-cart delivery method described under Implementation.",
    },
    practice: {
      prompt: "A dry western city installs household water meters with tiered pricing to curb lawn waste (purpose). Water use drops 22% in year one (intended outcome), yet elderly low-income renters in older buildings with leaky pipes see sharp bill spikes (unintended consequence). Which policy analysis is most thorough?",
      choices: [
        "The metering program fell short of its conservation goal completely because total municipal water use dropped by only 22%.",
        "The tiered water policy requires zero follow-up adjustment because unintended bill spikes in leaky rental apartments fall outside city review.",
        "Metering met its conservation goal while revealing a leaky-pipe equity side effect that free rental leak-repair grants can fix.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each detail from a city's curbside composting ordinance into its exact policy-analysis stage: Purpose, Implementation, Intended Consequence, or Unintended Consequence.",
      pairs: [
        ["Diverting kitchen food scraps from overcrowded landfills to cut methane emissions", "Policy purpose"],
        ["Distributing lidded green bins to every household and training Tuesday collection crews", "Policy implementation"],
        ["Landfill food-waste tonnage declining 35% within eighteen months", "Intended consequence"],
        ["Summer odor complaints in alleys where collection bins lacked latch locks, leading to a latch upgrade", "Unintended consequence"],
      ],
    },
    check: {
      prompt: "During ancient Han China, Emperor Wu established state granaries ('ever-normal granaries') to buy surplus grain in bumper years and sell it cheaply during famines. If local corrupt officials overcharged desperate villagers during a drought, which policy stage broke down?",
      choices: [
        "Implementation broke down: weak oversight of local officials undermined a sound famine-relief policy on the ground.",
        "Policy purpose broke down: Han imperial edicts never aimed to stabilize grain harvests or relieve famine shortages.",
        "Geographic drought broke down: once imperial granary laws were inscribed on bamboo slips, crop failures could not happen.",
      ],
      correct: 0,
    },
    reteach:
      "Read every public policy like a **three-box movie strip**. Box 1 (**Purpose**): Why did leaders create it? Box 2 (**Implementation**): How was it actually funded, staffed, and delivered day to day? Box 3 (**Consequences**): What *intended* gains occurred, and what *unintended* ripples showed up afterward? Great policy analysts never stop at Box 1 — they check Boxes 2 and 3 to see how reality compares with promises.",
    transfer: {
      setting: "State plastic-bag fee review",
      prompt: "A state adds a 10-cent fee on single-use checkout bags to cut shoreline litter, trains cashiers to ask before bagging, and finds thin-bag litter drops 60% — though some shoppers buy thicker plastic bags and discard them after one trip. What does this full policy trace show?",
      choices: [
        "State checkout pricing ordinances produce zero measurable shifts in customer bagging habits or coastal shoreline litter.",
        "Careful cashier training and per-bag pricing fees never trigger any unintended consumer substitutions at grocery checkouts.",
        "The policy achieved big thin-bag litter drops alongside an unintended shift to thicker bags that updated thickness rules can fix.",
      ],
      correct: 2,
    },
    show: {
      prompt: "A city eliminates public-library late fines to bring low-income readers back (purpose), updates its computer catalog and mails welcome-back cards (implementation), and sees active cardholders rise 25% while waitlists for the ten newest bestsellers stretch two weeks longer (outcomes). Which analysis accurately traces all three stages?",
      choices: [
        "Because holds on ten new bestsellers stretched two weeks longer, the fine-free policy completely missed its access purpose and brought back zero borrowers.",
        "Clear catalog and outreach implementation achieved a 25% rebound in readers, while revealing longer bestseller holds solvable by buying extra popular copies.",
        "The municipal reform bypassed implementation entirely because canceling overdue charges happens automatically without catalog updates or neighborhood outreach.",
      ],
      correct: 1,
      rubric: {
        what: "analyzing a public policy's purpose, implementation, and intended plus unintended consequences",
        notYet: "Evaluates a policy solely by its stated intention or ignores how implementation shaped real-world outcomes.",
        partly: "Identifies the policy's purpose and one outcome accurately, but omits either implementation mechanics or unintended consequences.",
        yes: "Traces purpose, concrete implementation steps, intended benefits, and unintended consequences accurately and suggests grounded follow-up evaluation.",
      },
    },
  },

  // =========================================================================
  // PART 3: C3 CIVICS PART B (9 skills) & C3 ECONOMICS START (1 skill)
  // =========================================================================

  "c3.6.d2.civ.14": {
    materials: "historical-vs.-contemporary civic action timeline cards, tactic-comparison Venn organizer, and primary-source leaflet excerpts",
    stimulus:
      "Civic Change Toolkit Comparison — Past and Present\n• Historical Methods:\n  – 1790s–1830s Abolitionist Movement: Printed broadsides, hand-signed paper petitions carried to parliaments and Congress, and consumer boycotts of plantation sugar.\n  – 1955–1956 Montgomery Bus Boycott: Sustained carpool networks, mimeographed neighborhood flyers, peaceful legal challenges in federal court, and mass withdrawal of bus fares.\n• Contemporary Methods:\n  – 2020s Youth & Community Coalitions: Online petition drives, open-data municipal budget maps, livestreamed public-hearing testimony, ballot initiatives, and hybrid neighborhood mutual-aid networks.",
    teach:
      "Ordinary people have worked for centuries to reform unfair rules and advance the common good, and comparing historical and contemporary toolkits reveals both deep continuity and new reach. Across eras, the core engines of peaceful civic change remain recognizable: organizing neighbors, building coalitions, using economic leverage like boycotts, petitioning lawmakers, and challenging unlawful rules in court. What has shifted dramatically is the **speed and medium of coordination**: where nineteenth-century abolitionists spent months riding horseback with stitched paper petitions and Montgomery organizers hand-cranked mimeograph flyers overnight, modern civic groups share public-budget datasets, organize carpools or hearings online, and publish livestreamed evidence within minutes — though digital clicks still require patient real-world organizing and legal follow-through to change laws.",
    guided: {
      prompt: "Compare the historical and contemporary civic toolkits in the stimulus. Which core strategy appears in BOTH eras, even though the communication tools changed?",
      choices: [
        "Organizing collective petitions, public persuasion, and coordinated community pressure to push institutions toward reform",
        "Broadcasting encrypted smartphone livestreams to notify nineteenth-century abolitionist sugar shoppers of boycotts",
        "Waiting quietly for hereditary European monarchs to redesign municipal public-transit rules without local petitions",
      ],
      correct: 0,
      hint: "Look for a shared civic tactic — such as petitions, boycotts, or community organizing — that bridges the 1790s, 1955, and the 2020s.",
    },
    practice: {
      prompt: "In ancient Rome (494 BCE), common plebeians walked out of the city to the Sacred Mount (a collective labor strike) until patricians created the office of Tribune to protect their rights. Which modern civic tactic applies a comparable collective-leverage strategy for the common good?",
      choices: [
        "Erasing local voter-registration calendars online so fewer neighborhood households turn out for municipal elections.",
        "Hiring private armed contractors to forcibly lock elected representatives out of city council chambers permanently.",
        "Organizing a lawful union strike or coordinated consumer boycott backed by open negotiations for safer working conditions.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each method of promoting the common good to whether it represents a Primary Historical Tool, a Contemporary Digital-Era Tool, or an Enduring Strategy Shared Across Both Eras.",
      pairs: [
        ["Hand-cranked mimeograph flyers and stitched parchment petitions sent by stagecoach", "Primary historical communication tool"],
        ["Interactive municipal open-data dashboards and livestreamed city-council testimony", "Contemporary digital-era tool"],
        ["Filing test cases in independent courts to strike down discriminatory rules", "Enduring strategy across both eras"],
        ["Coordinating consumer boycotts and neighborhood mutual-aid carpools", "Enduring strategy across both eras"],
      ],
    },
    check: {
      prompt: "A student argues, 'Posting a viral hashtag automatically changes a city policy faster than the 1955 Montgomery Bus Boycott ever could.' What realistic limitation separates online visibility from lasting civic change?",
      choices: [
        "Viral online posts automatically become legally binding municipal statutes once ten thousand local residents click 'like.'",
        "Digital campaigns spread awareness fast, yet lasting reform still requires offline organizing, hearings, ballots, or court rulings.",
        "The 1955 Montgomery Bus Boycott operated without neighborhood coordination because organizers could not print flyers back then.",
      ],
      correct: 1,
    },
    reteach:
      "Sort civic change toolkits using two columns: **What Stays the Same** (coalitions, petitions, boycotts, court challenges, mutual aid, voting) and **What Evolved** (woodblock pamphlets and town criers → newspapers and mimeographs → smartphones, open-data maps, and online petitions). Comparing both columns shows that technology accelerates how people share facts and gather allies, while democratic persistence and fair institutions still do the heavy lifting.",
    transfer: {
      setting: "Planning a clean-creek student campaign",
      prompt: "Middle-school students want the county to stop storm-drain runoff into Willow Creek. They map water-test readings on a shared website, gather signatures, and testify at a county hearing. How does their toolkit build on historical civic traditions?",
      choices: [
        "It replaces verified field data with anonymous online rumors because earlier civic reformers never documented factual evidence.",
        "It eliminates any need to attend county commissioner hearings because interactive maps automatically pass environmental rules.",
        "It pairs contemporary digital mapping with classic historical methods of formal petitioning and in-person public testimony.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which comparison accurately contrasts historical and contemporary methods of changing societies and promoting the common good?",
      choices: [
        "Both historical movements (abolitionist petitions, Montgomery Boycott) and modern coalitions use organized persuasion and collective leverage, while today's groups add digital tools that still need offline follow-through.",
        "Historical citizens relied strictly on armed rebellion to reform local laws, whereas contemporary citizens rely solely on instant social-media polls without entering hearings, ballot booths, or courts.",
        "Contemporary democracies permanently replaced formal petitions, consumer boycotts, and constitutional court challenges the moment hand-cranked printing presses went out of everyday use.",
      ],
      correct: 0,
      rubric: {
        what: "comparing historical and contemporary methods of promoting the common good and changing societies",
        notYet: "Describes only one era or claims that online tools completely replaced organized civic and legal action.",
        partly: "Names valid historical and modern examples accurately, but omits either what endures across eras or what new tools changed.",
        yes: "Accurately compares concrete historical and modern methods, highlighting both enduring democratic strategies and how modern communication tools expand reach while still needing real-world follow-through.",
      },
    },
  },

  "c3.6.d2.civ.2": {
    materials: "seven citizen-role badges (voter, juror, taxpayer, service member, petitioner, protester, office-holder) and Harborview Civic Week dossier",
    stimulus:
      "Civic Week Snapshot — Seven Residents of Harborview County\n• Elena casts her ballot on a county library-renovation bond (Voter).\n• Marcus spends three days listening to trial testimony and weighing guilt beyond a reasonable doubt (Juror).\n• Nadia's paycheck withholding and local sales taxes fund paved streets, firefighters, and public schools (Taxpayer).\n• Sergeant Ortiz trains with the state National Guard to deliver emergency flood sandbags (Service Member).\n• Coach Patel gathers 400 signatures asking the city council to add a crosswalk near Field 4 (Petitioner).\n• High-schoolers carry signs peacefully outside City Hall opposing park-hour cuts (Protester).\n• Councilwoman Reyes drafts the crosswalk ordinance and votes in open session (Office-Holder).",
    teach:
      "Citizenship is never a once-every-four-years spectator sport — a healthy republic depends on residents wearing **many distinct civic hats**. Look across Harborview County's Civic Week Snapshot. **Voters** choose representatives and decide ballot measures, while **office-holders** bear direct legal responsibility for drafting budgets and statutes. **Jurors** safeguard impartial justice by testing government accusations against real courtroom evidence, and **taxpayers** pool the public revenue that keeps fire trucks, roads, and schools running. **Service members** defend the community during national or disaster emergencies, while **petitioners** and peaceful **protesters** use First Amendment freedoms to spotlight overlooked problems between elections.",
    guided: {
      prompt: "Review Harborview County's Civic Week Snapshot. Which citizen role directly protects fair courtroom trials by evaluating evidence independently from judges and prosecutors?",
      choices: [
        "Taxpayer, because paying county sales and property taxes automatically authorizes residents to sign courtroom verdicts",
        "Juror, because ordinary citizens weigh trial evidence impartially to decide criminal or civil verdicts",
        "Protester, because carrying signs outside City Hall legally reverses rulings issued by a county trial judge",
      ],
      correct: 1,
      hint: "Look closely at Marcus's three-day civic duty in the second bullet of the stimulus.",
    },
    practice: {
      prompt: "Between election cycles, residents notice an unlit bridge where two cyclists were hurt. Which pair of citizen roles lets ordinary residents push the issue onto the city's official agenda before the next election?",
      choices: [
        "Petitioner and peaceful protester — requesting council action with signatures while visibly raising public awareness.",
        "Juror and service member — convening a sidewalk traffic tribunal to enforce lighting orders without holding municipal office.",
        "Taxpayer alone — withholding bridge-safety concerns quietly until five full election cycles have passed.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each specific civic contribution to the exact citizen role performing it.",
      pairs: [
        ["Funding public water systems, libraries, and emergency services through shared legal contributions", "Taxpayer"],
        ["Presenting formal written signatures asking lawmakers to repair a dangerous intersection", "Petitioner"],
        ["Taking an oath to draft ordinances, manage public budgets, and cast accountable legislative votes", "Office-holder"],
        ["Volunteering or serving in armed or reserve forces to protect national security and disaster response", "Service member"],
      ],
    },
    check: {
      prompt: "How do the roles of *voter*, *taxpayer*, and *office-holder* connect in a continuous democratic cycle?",
      choices: [
        "Elected office-holders pick which households pay county taxes and postpone future ballot cycles whenever budgets tighten.",
        "Taxpayers serve exclusively inside county jury rooms, whereas voters hold zero formal connection to municipal spending decisions.",
        "Voters elect office-holders to manage revenue funded by taxpayers, and voters can replace officials who misuse funds.",
      ],
      correct: 2,
    },
    reteach:
      "Sort the seven citizen hats into three memorable groups: **Deciding & Governing** (*voter*, *office-holder*, *juror* — choosing leaders, writing laws, deciding verdicts), **Sustaining & Defending** (*taxpayer*, *service member* — funding shared infrastructure and protecting safety), and **Speaking Up Between Elections** (*petitioner*, *protester* — spotlighting problems and urging reform). Seeing all three buckets makes clear why a democracy needs every hat, not just voting.",
    transfer: {
      setting: "County civic-fair booth planning",
      prompt: "At a middle-school Civic Fair, a student invites an Air National Guard rescuer, a county jury commissioner, and a local neighborhood-petition organizer to speak. Which civic insight does inviting all three guests highlight?",
      choices: [
        "Citizenship involves varied practical contributions — emergency defense, impartial justice, and public advocacy — beyond voting alone.",
        "Only residents holding active military commissions or county courthouse credentials are legally permitted to petition city councils.",
        "County jury service and neighborhood sidewalk petitions are identical civic procedures conducted inside the same courtroom.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which statement accurately explains the distinct contributions of at least four specific citizen roles — juror, taxpayer, petitioner/protester, and office-holder?",
      choices: [
        "Jurors levy county sales taxes, taxpayers march outside courthouses to enter criminal verdicts, protesters draft federal budgets, and office-holders serve permanently without facing voters.",
        "Jurors ensure impartial verdicts; taxpayers fund shared public services; petitioners and protesters spotlight grievances between elections; and office-holders enact laws under public accountability.",
        "Every single citizen role carries the exact same statutory duty of drafting municipal ordinances and signing budgets directly inside City Hall.",
      ],
      correct: 1,
      rubric: {
        what: "explaining specific contributions of distinct citizen roles (voter, juror, taxpayer, service member, petitioner, protester, office-holder)",
        notYet: "Limits citizenship strictly to voting or confuses legal authority across roles (such as assigning lawmaking to protesters or verdicts to taxpayers).",
        partly: "Accurately defines two or three citizen roles, but leaves other roles blurred or incomplete.",
        yes: "Clearly explains the distinct civic contribution and boundary of multiple specific citizen roles and how they support democratic self-government.",
      },
    },
  },

  "c3.6.d2.civ.3": {
    materials: "three-tier legal instrument chart (Constitution, Statutory Law, Treaty/International Agreement) and historical document cards",
    stimulus:
      "Three Legal Instruments Across History and Today\n• Constitution (U.S. Constitution, drafted 1787 after the weak Articles of Confederation): Establishes the supreme framework of government, divides branch powers, and guarantees fundamental rights that ordinary statutes cannot violate.\n• Statutory Law (U.S. Clean Water Act, passed by Congress in 1972 after polluted rivers like the Cuyahoga caught fire): Sets enforceable national water-quality standards and pollution permits under constitutional authority.\n• Treaty / International Agreement (Ancient Egyptian-Hittite Treaty of Kadesh, c. 1259 BCE, AND Modern Montreal Protocol, 1987): Formal agreements between sovereign nations — ending ancient imperial warfare in 1259 BCE, and phasing out ozone-destroying chemicals across 190+ nations since 1987.",
    teach:
      "Not every written rule carries the same origin, purpose, or legal reach. **Constitutions** sit at the top of a nation's legal pyramid: born out of foundational political crises (like replacing the weak Articles of Confederation in 1787), they design the branches of government and set durable limits on state power. **Laws (statutes)** are enacted by legislatures to solve concrete public problems — like the 1972 Clean Water Act curbing industrial river dumping — and must stay faithful to the constitution above them. **Treaties and international agreements** tackle problems no single country can solve alone: from the ancient Egyptian-Hittite Treaty of Kadesh halting imperial war in 1259 BCE to the 1987 Montreal Protocol uniting nearly every nation on Earth to heal the stratospheric ozone layer.",
    guided: {
      prompt: "Examine the Three Legal Instruments stimulus. Why did restoring Earth's upper-atmosphere ozone layer in 1987 require an international agreement (the Montreal Protocol) rather than just a single town ordinance?",
      choices: [
        "Local municipal ordinances hold legal jurisdiction to shut down chemical plants located across foreign continents.",
        "National constitutions prohibit elected legislatures from enacting domestic clean-air or clean-water environmental statutes.",
        "Ozone-depleting gases crossed every border, so sovereign nations needed coordinated commitments to phase them out globally.",
      ],
      correct: 2,
      hint: "Compare the reach of one local or national law with a global atmospheric problem shared by 190+ countries.",
    },
    practice: {
      prompt: "Suppose Congress passes a new federal statute banning peaceful newspaper editorials criticizing tax rates. Based on the relationship between constitutions and ordinary laws, what happens?",
      choices: [
        "The new federal statute automatically cancels the First Amendment because recently passed laws outrank older constitutions.",
        "Courts can strike down the statute because a constitution is supreme law that ordinary statutes cannot violate.",
        "Two foreign nations must sign an international treaty before federal judges may review the U.S. Constitution.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each legal document to its exact category (Constitution, Statutory Law, or Treaty / International Agreement) based on its origin and purpose.",
      pairs: [
        ["Foundational 1787 charter defining three federal branches, elections, and constitutional rights", "Constitution"],
        ["1972 Clean Water Act passed by Congress to regulate industrial discharges into rivers", "Statutory law"],
        ["1259 BCE Egyptian-Hittite peace pact carved in silver and clay ending decades of imperial border war", "Treaty / international agreement"],
        ["1987 Montreal Protocol coordinating 190+ countries to phase out ozone-depleting chemicals", "Treaty / international agreement"],
      ],
    },
    check: {
      prompt: "What historical origin prompted delegates in Philadelphia to draft the U.S. Constitution in 1787?",
      choices: [
        "The Articles of Confederation proved too weak to levy taxes, settle interstate trade disputes, or run national courts and an executive.",
        "The thirteen newly independent states wanted to invite European monarchs back to appoint hereditary colonial governors and judges.",
        "The ancient Treaty of Kadesh expired in 1786 and forced Atlantic coastal ports to draft an emergency maritime peace charter.",
      ],
      correct: 0,
    },
    reteach:
      "Remember the three legal instruments by **who writes them and how wide they reach**: a **Constitution** is the *master blueprint* of a nation or state (hard to amend, limits all other laws); a **Law/Statute** is a *working rule* passed by lawmakers under that blueprint to tackle a specific issue (like clean water or highway safety); and a **Treaty or International Agreement** is a *cross-border pact* among sovereign countries tackling shared peace, trade, or environmental challenges.",
    transfer: {
      setting: "Model United Nations climate committee",
      prompt: "In a Model UN simulation, five nations sharing one major river basin notice upstream factories polluting downstream drinking water in neighboring states. Which legal instrument matches the scale of this problem, and why?",
      choices: [
        "A single municipal parking ordinance, because local police departments hold authority to inspect factories inside neighboring sovereign nations.",
        "A cross-border river-basin treaty, because sovereign nations must agree on mutual water standards and monitoring across borders.",
        "Replacing all five sovereign nations' national constitutions overnight with one identical municipal river-fishing handbook.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which comparative explanation accurately examines the origins, purposes, and real-world impacts of constitutions, statutory laws, and treaties?",
      choices: [
        "Constitutions regulate strictly foreign diplomacy, statutory laws bind only international treaties, and cross-border agreements carry zero real-world environmental or peace impacts.",
        "Statutory laws routinely outrank national constitutions whenever legislatures want rapid pollution enforcement without independent judicial review or constitutional protections.",
        "Constitutions set supreme frameworks (1787 U.S. Constitution), statutory laws tackle domestic problems within them (1972 Clean Water Act), and treaties unite sovereign nations (Treaty of Kadesh, 1987 Montreal Protocol).",
      ],
      correct: 2,
      rubric: {
        what: "examining the origins, purposes, and impacts of constitutions, statutory laws, and treaties or international agreements",
        notYet: "Blurs constitutions, statutory laws, and treaties into identical rules or omits real-world impacts.",
        partly: "Correctly distinguishes two of the three legal instruments, but gives a vague origin or impact for the third.",
        yes: "Clearly differentiates constitutions, statutory laws, and treaties/international agreements by origin, legal authority, purpose, and concrete historical or modern impact.",
      },
    },
  },

  "c3.6.d2.civ.4.officials-levels": {
    materials: "multi-level U.S. & Japan authority-and-limits chart (local, state/prefectural, national) and agency oversight case cards",
    stimulus:
      "Authority & Limits Comparison — U.S. Multi-Level Agencies & Japan's Parliamentary System\n• U.S. Federal Agency (Food & Drug Administration — FDA): Evaluates medicine safety and enforces labeling standards authorized by Congress; CANNOT invent unrelated criminal statutes or ignore federal court rulings.\n• U.S. State & Local Officials: A state governor and Department of Transportation maintain state highways under state statutes (checked by the state legislature and courts), while a city mayor and local health inspectors inspect restaurant kitchens under city/state codes — neither may print national currency or negotiate foreign treaties.\n• Comparative Case — Japan: The Prime Minister and national ministries (like the Ministry of the Environment) carry out policies authorized by the elected National Diet, while prefectural governors manage local schools and disaster prep; Japan's Supreme Court and Diet committees check ministry overreach.",
    teach:
      "Many people think only presidents and parliaments exercise government power — yet day-to-day governance also runs through **public officials and specialized bureaucracies (agencies)** at local, state/provincial, and national levels. Equally crucial: **every official and agency operates inside strict legal limits**. In the United States, federal agencies like the FDA issue safety regulations *only* where Congress granted statutory authority, and judges can strike down rules that go beyond that statute; similarly, state governors and city mayors cannot usurp national powers like declaring war or printing currency. Comparing the U.S. with another constitutional democracy — such as Japan, where national ministries answer to the elected Diet and prefectural governors manage regional services under judicial review — proves that checking agencies and officials is a core safeguard worldwide.",
    guided: {
      prompt: "Study the Authority & Limits Comparison stimulus. What keeps a U.S. federal bureaucracy like the FDA within constitutional bounds when issuing safety rules?",
      choices: [
        "It may act only within authority granted by Congress, with budgets set by lawmakers and rules reviewable by courts.",
        "Federal agency directors may privately rewrite criminal statutes whenever they believe Congress moved too slowly on health issues.",
        "Municipal city mayors across the country directly appoint, fund, and dismiss federal FDA laboratory scientists every four years.",
      ],
      correct: 0,
      hint: "Look closely at the first bullet to see which two branches bound what the FDA is allowed to do.",
    },
    practice: {
      prompt: "Suppose a U.S. city mayor tries to sign a private military defense treaty with a foreign country, while a county restaurant inspector tries to raise federal income-tax rates. Why would courts immediately block both actions?",
      choices: [
        "Municipal mayors are constitutionally permitted to sign foreign defense treaties only when a county inspector co-signs the pact.",
        "Both cross level-of-government limits: foreign treaties and federal taxes belong to national branches, not city or county offices.",
        "City mayors and county health inspectors hold zero statutory authority over any public matter, even restaurant kitchen sanitation.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each official or government agency to the accurate pair describing its legitimate power AND its legal limit.",
      pairs: [
        ["U.S. Food and Drug Administration (federal agency)", "Tests medication safety under Congress's statutes; cannot create unauthorized crimes"],
        ["State Governor & State Highway Department", "Manages state roads and emergency declarations; checked by state legislature and courts"],
        ["City Mayor & Municipal Health Inspectors", "Enforces local kitchen sanitation and zoning codes; cannot print currency or sign foreign treaties"],
        ["Japan's Ministry of the Environment (national ministry)", "Carries out environmental laws under the National Diet; answerable to Diet oversight and courts"],
      ],
    },
    check: {
      prompt: "Comparing the United States with Japan in the stimulus, what structural principle do BOTH countries share regarding government bureaucracies and officials at different levels?",
      choices: [
        "Both nations allow national environmental ministries to dissolve elected state or prefectural governments whenever budgets tighten.",
        "Both nations eliminate independent supreme courts so executive cabinet agencies can enforce rules without outside legal review.",
        "Both divide duties across national and regional/local officials while keeping agencies checked by elected legislatures and courts.",
      ],
      correct: 2,
    },
    reteach:
      "When evaluating *any* official or agency — local, state, federal, or abroad — ask two linked questions: **'What job were they legally handed?'** and **'Where is the fence they cannot cross?'** A local health inspector enforces restaurant cleanliness (job) but cannot pass national immigration law (fence). A federal agency writes technical rules authorized by Congress (job) but gets stopped by courts or lawmakers if it invents power Congress never gave it (fence). Checking both the U.S. and a partner country like Japan shows how constitutional fences protect citizens everywhere.",
    transfer: {
      setting: "Reviewing a provincial transit dispute in Canada",
      prompt: "In Canada, an elected provincial ministry regulates highway speed limits and provincial driver's licenses, while the federal parliament oversees national defense and currency; independent courts review disputes over jurisdiction. How does Canada compare with U.S. multi-level limits?",
      choices: [
        "Canada authorizes municipal mayors to direct national military defense while each province prints its own independent currency.",
        "Like the U.S., Canada divides powers across national and provincial levels and uses courts and legislatures to bound officials.",
        "Canada prohibits provincial administrative agencies from issuing driver's licenses or enforcing highway safety regulations.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which explanation accurately lays out both the powers and legal limits of elected officials and government agencies across more than one U.S. level AND in one other country?",
      choices: [
        "In the U.S., agencies like the FDA enforce Congress's laws under judicial review while mayors/governors stay inside local/state bounds; in Japan, ministries follow Diet statutes and governors run regional duties under court oversight.",
        "In the U.S., federal regulatory agencies exercise unlimited lawmaking authority above Congress and federal courts, whereas in Japan local prefectural governors direct the national defense forces without Diet oversight.",
        "Neither the United States nor Japan delegates technical inspection duties to agencies, because national presidents and prime ministers personally inspect every restaurant kitchen, highway bridge, and medicine bottle.",
      ],
      correct: 0,
      rubric: {
        what: "explaining powers and limits of branches, public officials, and bureaucracies across U.S. levels and one other country",
        notYet: "Describes officials or agencies as having unchecked authority or omits either multi-level U.S. limits or the international comparison.",
        partly: "Explains powers and limits accurately for U.S. officials and agencies across levels, but omits or blurs the comparison with another country.",
        yes: "Clearly explains both authorized powers and legal checks on officials and agencies across multiple U.S. government levels and accurately compares them with another country.",
      },
    },
  },

  "c3.6.d2.civ.5": {
    materials: "constitutional architecture blueprints (U.S. Constitution, State Constitution, UK Parliamentary System) and structure comparison grid",
    stimulus:
      "Comparative Blueprints of Government\n• U.S. Federal Constitution (1787): Written supreme document creating a **federal republic** with **separate** legislative (Congress), executive (independently elected President), and judicial (Supreme Court) branches so power checks power.\n• U.S. State Constitutions (e.g., Massachusetts 1780, California 1879): Written charters establishing state legislatures, governors, state courts, and public-school mandates — generally longer and easier for voters to amend than the federal Constitution.\n• United Kingdom Parliamentary System: Built on historic statutes and constitutional conventions (like Magna Carta 1215 & Bill of Rights 1689) where the **executive (Prime Minister and Cabinet) sits inside and depends on the confidence of the elected Parliament (House of Commons)**.",
    teach:
      "A government's day-to-day structure is never accidental — it flows directly from the origins and design of its **founding documents**. In 1787, Americans who feared both a tyrannical monarch and a chaotic weak confederation wrote the U.S. Constitution to split power vertically (federalism between nation and states) and horizontally (three separate federal branches, with a President elected outside Congress). State constitutions operate alongside it as detailed regional blueprints governing schools, roads, and state courts. By contrast, the United Kingdom evolved out of centuries of historic charters curbing royal power into a **parliamentary system**: rather than electing a separate president, voters elect members of Parliament, and the leader of the House of Commons majority becomes Prime Minister — fusing legislative and executive action while allowing Parliament to remove a Prime Minister through a no-confidence vote.",
    guided: {
      prompt: "Compare the U.S. Federal Constitution and the United Kingdom Parliamentary System in the stimulus. How does the executive branch's structural tie to the legislature differ between these two blueprints?",
      choices: [
        "Both the U.S. President and the British Prime Minister receive lifetime executive appointments selected solely by supreme court justices.",
        "The U.S. President is chosen from inside the House of Representatives, while British voters elect a separate president every four years.",
        "The U.S. separates an independently elected President from Congress, whereas the UK draws the Prime Minister and Cabinet from Parliament.",
      ],
      correct: 2,
      hint: "Look closely at how the President (bullet 1) versus the Prime Minister (bullet 3) relates to the elected legislature.",
    },
    practice: {
      prompt: "Why are U.S. state constitutions typically much longer and amended far more often than the 1787 U.S. Federal Constitution?",
      choices: [
        "State constitutions detail local services — public schools, municipal charters, state courts — and offer simpler amendment paths.",
        "State constitutions regularly supersede the U.S. Bill of Rights whenever a state legislature revises its annual public-school calendar.",
        "The 1787 U.S. Federal Constitution contains no legal amendment clause, whereas state assemblies rewrite their charters each session.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each structural feature to the governing blueprint — U.S. Federal Constitution, U.S. State Constitution, or UK Parliamentary System — where it originates.",
      pairs: [
        ["Single written 1787 charter separating an independently elected President from a bicameral Congress", "U.S. Federal Constitution"],
        ["Detailed regional charter outlining state public-education guarantees, governor duties, and county structures", "U.S. State Constitution"],
        ["Prime Minister and Cabinet drawn from and accountable to the elected House of Commons majority", "UK Parliamentary System"],
        ["Constitutional framework rooted in historic charters (Magna Carta, 1689 Bill of Rights) and parliamentary statutes", "UK Parliamentary System"],
      ],
    },
    check: {
      prompt: "If a Prime Minister in a parliamentary system like the United Kingdom or Canada loses majority support in the elected lower house on a major vote, what structural mechanism follows — unlike in the U.S. presidential system?",
      choices: [
        "The Prime Minister may immediately suspend the national court system and postpone parliamentary elections for an additional ten years.",
        "A parliamentary executive must resign or call a new election after losing legislative confidence, whereas a U.S. President serves a fixed four-year term.",
        "The U.S. President must automatically resign and hand office to the Speaker whenever the opposing party wins a House majority.",
      ],
      correct: 1,
    },
    reteach:
      "Think of founding documents as **architectural blueprints**. The U.S. Federal blueprint builds **three separate towers** connected by check-and-balance bridges, standing alongside **50 state blueprints** that handle regional schools, roads, and courts. A parliamentary blueprint like the UK's builds **one central legislative hall** where the executive team (Prime Minister and Cabinet) sits right on the front bench — speeding up lawmaking when they hold a majority, yet letting Parliament replace leadership immediately if confidence evaporates.",
    transfer: {
      setting: "Drafting a comparative civics explainer",
      prompt: "A student podcast compares how a nationwide healthcare or infrastructure bill moves faster in Britain's Parliament than in the U.S. Congress. Which blueprint difference accurately explains that contrast?",
      choices: [
        "Britain's Prime Minister leads the Commons majority directly, whereas the U.S. divides power across a separate President, House, and Senate.",
        "Britain's parliamentary system has zero elected lawmakers, enabling the monarch to sign national infrastructure statutes without open debate.",
        "The U.S. Constitution restricts Congress strictly to foreign treaties and prohibits federal debates over national highways or healthcare.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which comparative analysis accurately explains how government structure follows from founding documents using the U.S. Constitution, state constitutions, and one other system?",
      choices: [
        "The 1787 U.S. Constitution copied Britain's parliamentary design by seating the President inside Congress, while state constitutions hold no legal force over schools or courts.",
        "Modern constitutional democracies worldwide all follow one identical written blueprint pairing fixed four-year presidential terms with fifty regional state assemblies.",
        "The U.S. Constitution creates a federal separation-of-powers republic, state constitutions detail regional governance, and UK charters fuse the Prime Minister with the Commons.",
      ],
      correct: 2,
      rubric: {
        what: "explaining origins, functions, and structure of government using the U.S. Constitution, state constitutions, and another country's system",
        notYet: "Describes all democratic governments as sharing identical structures or omits state constitutions and international comparison.",
        partly: "Accurately describes the U.S. Constitution and one other layer, but leaves out either state constitutions or how the foreign system's structure differs.",
        yes: "Clearly explains how the U.S. Constitution, state constitutions, and a comparative system (such as the UK parliamentary model) generate distinct institutional structures and functions.",
      },
    },
  },

  "c3.6.d2.civ.6": {
    materials: "three-column organization-impact chart (Political, Civil Society, Economic) and Brookside Community Map cards",
    stimulus:
      "Community Map — How Three Types of Organizations Shape Daily Life in Brookside\n• Political Organization (Brookside Civic Precinct & Youth Voter League): Hosts candidate debates, registers new 18-year-old voters, and shapes which transit and school priorities appear on local party platforms.\n• Civil Society Organization (Brookside Mutual Aid Food Pantry & Neighborhood Trail Stewards): Non-governmental volunteer groups that distribute weekly produce boxes, repair hiking bridges, and host free after-school tutoring.\n• Economic Organization (Valley Teachers' Labor Union, Regional Farmers' Cooperative & Local Credit Union): Negotiates fair classroom working conditions, pools small farms' harvests for grocery contracts, and provides low-fee auto and home loans to members.",
    teach:
      "Ordinary people rarely face daily problems all by themselves — three kinds of organizations constantly shape what families can access, earn, and influence. **Political organizations** (such as party precincts and voter leagues) connect residents to elections, debates, and public platforms. **Civil society organizations** (nonprofits, charities, faith groups, volunteer trail crews, and neighborhood associations) meet community needs independently of government profit or partisan campaigns — running food pantries, youth sports, and tutoring centers. **Economic organizations** (businesses, labor unions, cooperatives, and credit unions) shape paychecks, workplace safety, credit access, and consumer choices. Recognizing all three shows how vibrant communities rely on far more than government buildings alone.",
    guided: {
      prompt: "Examine the Brookside Community Map stimulus. Which example illustrates a **civil society organization** shaping daily life outside both government office and profit-seeking business?",
      choices: [
        "A regional commercial bank raising loan rates on warehouse mortgages to boost quarterly shareholder dividends",
        "The Brookside Food Pantry and Trail Stewards distributing produce boxes and maintaining trails via volunteer service",
        "A county tax assessor mailing annual residential property-tax valuation notices to Brookside homeowners",
      ],
      correct: 1,
      hint: "Look at the middle bullet for non-governmental, non-profit community associations serving neighbors directly.",
    },
    practice: {
      prompt: "Twelve independent orchard farmers in a rural valley struggle to afford refrigerated delivery trucks alone, so they form a joint **agricultural cooperative** to share one cold-storage warehouse and negotiate fair contracts with regional grocers. What kind of organization did they create, and how does it shape their lives?",
      choices: [
        "A political party, because pooling cold-storage equipment automatically lets valley orchard growers pass state highway statutes.",
        "A voluntary civil trail club, because member-owned cooperatives never sell harvests or negotiate commercial grocery contracts.",
        "An economic organization, because pooling resources gives small growers bargaining power and lower shipping costs.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Classify each organization shaping residents' daily lives as a Political, Civil Society, or Economic Organization.",
      pairs: [
        ["Nonpartisan League of Women Voters publishing plain-language ballot guides and hosting debates", "Political / civic participation organization"],
        ["Volunteer watershed restoration club planting native trees along town creek banks", "Civil society organization"],
        ["Hospital nurses' labor union bargaining for safe patient-to-nurse staffing ratios", "Economic organization"],
        ["Member-owned neighborhood credit union offering low-interest small-business and car loans", "Economic organization"],
      ],
    },
    check: {
      prompt: "How can a single neighborhood problem — such as affordable healthy food access — involve political, civil, and economic organizations working alongside one another?",
      choices: [
        "Voter leagues raise nutrition policy (political), volunteer pantries share produce (civil), and grocery co-ops stock affordable food (economic).",
        "Municipal charters permit only one category of non-governmental organization to operate inside a neighborhood during any given year.",
        "Commercial grocery chains and credit unions legally replace every volunteer food pantry and nonpartisan voter league in modern towns.",
      ],
      correct: 0,
    },
    reteach:
      "Picture a community held up by **three sturdy legs** outside city hall. Leg 1 (**Political**) organizes voices for elections and public policy (parties, voter leagues). Leg 2 (**Civil Society**) brings neighbors together voluntarily to serve, mentor, or protect shared spaces without selling for profit (food pantries, youth clubs, trail stewards). Leg 3 (**Economic**) organizes work, wages, production, and finance (businesses, labor unions, farm cooperatives, credit unions). Ask what each organization *does* for an ordinary family to classify it quickly.",
    transfer: {
      setting: "Disaster recovery after a summer storm",
      prompt: "After a windstorm knocks out power in Oakton, a neighborhood faith center opens a free phone-charging and hot-meal shelter, utility-line workers' crews restore downed cables, and civic advocacy groups petition regulators for underground grid upgrades. Which option matches all three roles accurately?",
      choices: [
        "The faith center operates as a political party, utility line crews operate as volunteer charities, and grid petitioners operate as a credit union.",
        "All three responding Oakton groups operate as branches of the federal judicial system enforcing emergency storm statutes.",
        "The faith center is civil society (volunteer shelter), utility crews are economic organizations (power infrastructure), and advocates engage politics (grid policy).",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which description accurately explains how political, civil, and economic organizations each shape ordinary people's everyday opportunities and choices?",
      choices: [
        "Political organizations run neighborhood grocery chains, civil charities print national bank notes, and economic credit unions tally local ballots.",
        "Political groups organize voters and platforms; civil groups mobilize voluntary community aid; and economic groups (firms, unions, co-ops) shape jobs, credit, and goods.",
        "Everyday households rely exclusively on federal agencies because neighborhood nonprofits, farmers' cooperatives, and labor unions have zero measurable effect on daily life.",
      ],
      correct: 1,
      rubric: {
        what: "describing how political, civil, and economic organizations shape ordinary people's daily lives",
        notYet: "Treats all organizations as branches of government or names organizations without explaining how they affect everyday life.",
        partly: "Accurately distinguishes and illustrates two of the three organization types, leaving the third unclear.",
        yes: "Clearly distinguishes political, civil society, and economic organizations with concrete examples showing how each changes what ordinary people can access or accomplish.",
      },
    },
  },

  "c3.6.d2.civ.7": {
    materials: "civic-virtue & democratic-principle field cards (Fairness, Service, Respect for Evidence, Inclusion, Accountability) and community dilemma cards",
    stimulus:
      "School & Community Field Scenarios — Civic Virtues in Action\n• Scenario A (Science Fair Judging Dispute): A sixth grader notices a rival team's solar-oven data chart was misread by a hasty scorekeeper and speaks up politely to correct the record even though it boosts the rival's score (Fairness & Integrity).\n• Scenario B (Creek Trash Audit): Middle-school volunteers log 140 pounds of plastic wrappers along Sycamore Creek and present mapped counts — not exaggerated guesses — to the parks board (Service & Respect for Evidence).\n• Scenario C (Student Council Accessibility Check): Before voting on an eighth-grade field trip, council reps confirm the museum bus has a wheelchair lift and scholarship funds so no classmate is excluded (Inclusion & Equal Dignity).",
    teach:
      "Civic virtues and democratic principles are not museum words locked inside 18th-century parchment — they are practical daily habits tested in hallways, labs, and neighborhood parks. In Scenario A, correcting a scorekeeper's mistake for a rival team practices **fairness and integrity** even when personal advantage pulls the other way. In Scenario B, weighing creek litter honestly before addressing the parks board combines **community service** with **respect for evidence**. In Scenario C, checking wheelchair lifts and scholarships before locking in a trip puts the democratic principle of **equal inclusion** into action. Applying civic virtues means naming the principle clearly and choosing the action that strengthens trust for everyone.",
    guided: {
      prompt: "Read Scenario B (the Sycamore Creek Trash Audit) in the stimulus. Which pairing of civic virtues is demonstrated when students weigh and map actual litter counts before presenting to the parks board?",
      choices: [
        "Community service paired with respect for verified evidence",
        "Partisan election campaigning paired with personal commercial profit",
        "Closed-door secrecy paired with bypassing public parks-board hearings",
      ],
      correct: 0,
      hint: "Notice both *what* the students volunteered to do for the creek and *how* they backed up their report to the parks board.",
    },
    practice: {
      prompt: "During a sixth-grade debate on starting an after-school chess club, two loud speakers keep interrupting quieter classmates who want to propose a beginner bracket. Which action best applies democratic principles to the meeting?",
      choices: [
        "Let only the two loudest experienced players write the bracket bylaws so the after-school meeting finishes ahead of schedule.",
        "Cancel the proposed middle-school chess club permanently because spoken disagreements show democratic meetings cannot function.",
        "Set a fair speaking turn list giving quieter students and new players equal floor time before voting on the club format.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each concrete school or community action to the exact civic virtue or democratic principle it puts into practice.",
      pairs: [
        ["Checking that a neighborhood block-party flyer is printed in both English and Spanish so every household is invited", "Inclusion and equal access"],
        ["Admitting a miscalculation in club treasury notes and posting corrected receipts for members", "Transparency and accountability"],
        ["Spending Saturday morning clearing invasive weeds at a senior center garden", "Community service"],
        ["Double-checking bus-ridership numbers before arguing for a new after-school transit route", "Respect for evidence"],
      ],
    },
    check: {
      prompt: "A classmate asks why *respect for evidence* counts as a civic virtue rather than just a science-lab rule. Which explanation best connects evidence to democratic life?",
      choices: [
        "Evidence standards belong strictly inside school chemistry labs and play no constructive role in town-council policy meetings.",
        "Communities solve shared problems fairly only when residents check claims against facts rather than rumors or exaggerations.",
        "Practicing respect for evidence means ignoring ordinary residents whenever they share personal stories at public meetings.",
      ],
      correct: 1,
    },
    reteach:
      "When you face a messy group dilemma at school or in your neighborhood, run the **'Virtue Lens Check'**: ask (1) **Is everyone's voice included fairly?** (*inclusion / equal voice*), (2) **Are we relying on honest facts instead of rumors?** (*respect for evidence*), (3) **Does this action serve the shared community rather than just one clique?** (*service / common good*). Naming the virtue aloud helps teammates recognize *why* the fair move matters.",
    transfer: {
      setting: "Neighborhood youth advisory board",
      prompt: "You serve on a town library's youth advisory board deciding how to spend a $500 graphic-novel grant. Rather than picking only your own favorite series, you survey middle schoolers across all three local schools and share the tally publicly before ordering. Which virtues and principles did you apply?",
      choices: [
        "Personal favoritism toward your own favorite titles paired with closed-door decision-making.",
        "Unchecked reliance on hallway rumors without gathering real input from middle-school library readers.",
        "Fairness, respect for evidence, and democratic accountability to the whole student community.",
      ],
      correct: 2,
    },
    show: {
      prompt: "A middle-school yearbook staff discovers that their draft sports section includes twelve pages on varsity basketball but zero photos of unified adaptive track or girls' robotics. Which response best applies civic virtues and democratic principles AND accurately names the virtue at work?",
      choices: [
        "Rebalance page space and photograph adaptive track and girls' robotics before printing — applying fairness, inclusion, and equal representation.",
        "Keep all twelve varsity basketball pages unchanged because only varsity captains visited the yearbook room — applying respect for seniority.",
        "Delete every club, robotics, and athletic photograph across the entire middle-school yearbook — applying community service and transparency.",
      ],
      correct: 0,
      rubric: {
        what: "applying civic virtues and democratic principles in school and community settings and accurately naming the virtue at work",
        notYet: "Chooses exclusionary or convenience-driven actions or mislabels self-interest as a civic virtue.",
        partly: "Chooses a fair, community-minded action accurately, but omits or misnames the specific civic virtue or democratic principle involved.",
        yes: "Selects a concrete, equitable action for a school or community scenario and accurately names the civic virtue and democratic principle guiding it.",
      },
    },
  },

  "c3.6.d2.civ.8": {
    materials: "annotated excerpts of the Declaration of Independence (1776), U.S. Constitution Preamble (1787), and Bill of Rights (1791), plus historical-reach timeline",
    stimulus:
      "Founding Principles & Their Long Historical Reach\n• Declaration of Independence (1776): 'all men are created equal... endowed with certain unalienable Rights... deriving their just powers from the consent of the governed.'\n• U.S. Constitution (1787): 'We the People of the United States...' — establishes popular sovereignty, limited government, separation of powers, and an amendment path (Article V).\n• Bill of Rights (1791): Guarantees free speech, press, peaceful assembly, petition, and due process.\n• Ongoing Constitutional Influence: Although the original 1787 text excluded enslaved people, women, and Native nations from full political rights, reformers cited these founding promises directly to win the 13th, 14th (equal protection), 15th, and 19th Amendments and the 1965 Voting Rights Act.",
    teach:
      "The ideas written into the Declaration of Independence, the U.S. Constitution, and the Bill of Rights did not freeze in 1791 — they shaped an ongoing blueprint that Americans continually invoked to expand justice and check power. **Consent of the governed** and **popular sovereignty** ('We the People') replaced hereditary royal authority with accountable elections. **Unalienable rights** and the **Bill of Rights** protected free speech, assembly, and fair trials against government abuse. Crucially, middle-school historians also trace the tension honestly: while the founding era left slavery intact and barred women from voting, later abolitionists, suffragists like Elizabeth Cady Stanton and Frederick Douglass, and civil rights leaders held the nation directly to its own founding ideals to pass the 14th and 19th Amendments.",
    guided: {
      prompt: "Examine the Founding Principles stimulus. What does the Declaration's phrase 'deriving their just powers from the consent of the governed' mean for how a government earns legitimacy?",
      choices: [
        "Hereditary rulers claim rightful authority strictly through royal bloodlines regardless of whether ordinary residents approve.",
        "Government power is legitimate only when grounded in the people's approval via elections and constitutional accountability.",
        "Ordinary residents must obey unpublished royal decrees quietly without ever voting, assembling, or petitioning officials.",
      ],
      correct: 1,
      hint: "Focus on the words 'consent of the governed' alongside 'We the People' in the first two bullets.",
    },
    practice: {
      prompt: "In 1848, the Seneca Falls Convention issued the Declaration of Sentiments declaring 'all men and women are created equal,' and in 1963 Martin Luther King Jr. called the Declaration and Constitution a 'promissory note.' What do both historical moments show about founding ideas?",
      choices: [
        "Reformers invoked founding promises of equality and unalienable rights to challenge exclusions and expand constitutional protections.",
        "Nineteenth- and twentieth-century reformers rejected equality and free speech completely because those phrases were penned in 1776.",
        "The original 1787 U.S. Constitution already guaranteed equal ballot access nationwide for every adult woman and enslaved worker.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each founding principle to the concrete way it operates in the U.S. political and social system today.",
      pairs: [
        ["Consent of the governed (Declaration of Independence)", "Voters elect and can vote out local, state, and federal representatives"],
        ["Separation of powers (U.S. Constitution, Articles I–III)", "Congress writes laws, the President enforces them, and independent courts interpret them"],
        ["First Amendment speech, press, and petition (Bill of Rights)", "Journalists investigate public budgets and residents march peacefully without government arrest"],
        ["Constitutional equality extended via Article V amendments (14th & 19th Amendments)", "Guaranteeing equal legal protection and women's suffrage nationwide"],
      ],
    },
    check: {
      prompt: "Why was including an amendment mechanism (Article V) inside the 1787 Constitution critical to the long-term reach of American founding ideals?",
      choices: [
        "Article V locked the original 1787 text permanently in place so no additional rights or suffrage protections could pass after 1791.",
        "Article V empowered presidents to erase individual constitutional amendments unilaterally without consulting Congress or state legislatures.",
        "Article V gave later generations a lawful path to abolish slavery, establish equal protection, and expand voting rights peacefully.",
      ],
      correct: 2,
    },
    reteach:
      "Trace every U.S. founding principle along a **Then → Now bridge**. On the 'Then' bank stand the core words: *unalienable rights*, *consent of the governed*, *We the People*, *separation of powers*, and *Bill of Rights protections*. On the 'Now' bank stand living institutions — free elections, open press, due-process trials, and constitutional amendments (like the 14th and 19th) fought for by citizens demanding that the country live up to its founding promises.",
    transfer: {
      setting: "Student newspaper censorship dispute",
      prompt: "When a town council threatens to shut down a community blog that published true statistics about slow pothole repairs, residents cite the First Amendment's press and petition clauses. Which founding principle are residents invoking?",
      choices: [
        "Limited government and protected liberties — the Bill of Rights shields peaceful criticism of officials so residents stay informed.",
        "Hereditary executive privilege — municipal councils may silence critical local reporters whenever street-repair budgets fall behind.",
        "Article V unilateral repeal — neighborhood bloggers hold constitutional authority to suspend municipal property-tax elections.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which historical analysis accurately explains a key idea from U.S. founding documents AND traces its concrete influence on American civic and political life?",
      choices: [
        "The Declaration and 1787 Constitution created unchecked royal executive authority so ordinary citizens would never debate public laws or seek constitutional amendments.",
        "Consent of the governed, separation of powers, and Bill of Rights liberties built accountable government and later powered movements winning the 14th and 19th Amendments.",
        "Founding ideals shaped political life strictly during the 1780s ratification debates and bear zero legal connection to modern courts, press freedom, or voting access.",
      ],
      correct: 1,
      rubric: {
        what: "analyzing core ideas in U.S. founding documents and tracing their influence on the U.S. social and political system",
        notYet: "Names a document title without explaining its core principle or claims founding rules left no gaps and never evolved.",
        partly: "Accurately defines a founding principle like consent of the governed, but offers only a vague link to modern institutions or later rights expansions.",
        yes: "Accurately analyzes key principles from founding documents and traces both their institutional design and their ongoing influence on expanding constitutional rights.",
      },
    },
  },

  "c3.6.d2.civ.9": {
    materials: "deliberative-process comparison table (Court Jury, Legislative Committee, Town Meeting, Haudenosaunee Grand Council) and discussion transcript cards",
    stimulus:
      "Four Deliberative Bodies — How Different Groups Reason Toward a Decision\n• Criminal Trial Jury (12 citizens): Listens silently during testimony, then deliberates privately using ONLY admitted courtroom evidence until reaching a unanimous verdict.\n• Legislative Committee Hearing (elected lawmakers): Calls expert witnesses and public commenters on the record, questions trade-offs, and debates line-by-line bill amendments before voting.\n• New England Town Meeting (registered voters): Gathers residents face to face in an open hall following structured floor rules (motions, time limits, moderated Q&A) before voting on town budgets.\n• Haudenosaunee (Iroquois) Grand Council: Representatives from member nations deliberate sequentially across Elder and Younger Brothers, seeking reflective consensus grounded in long-term well-being.",
    teach:
      "Deliberation means far more than just counting hands — it is the structured way a group **listens, weighs evidence, questions assumptions, and talks its way to a reasoned decision**. Notice how dramatically deliberative rules shift across settings in the stimulus. A **trial jury** shields its discussion in private and restricts reasoning strictly to verified trial evidence to protect an accused person's fairness. A **legislative committee**, by contrast, holds public testimony and edits bill wording line by line so citizens can watch lawmakers refine policy. Meanwhile, a **New England town meeting** uses moderated floor motions for direct resident debate, and the **Haudenosaunee Grand Council** passes proposals across nations in structured stages to build durable consensus across generations. Comparing these deliberative methods teaches us how talk itself can be engineered for fairness and wisdom.",
    guided: {
      prompt: "Compare the Criminal Trial Jury and the Legislative Committee Hearing in the stimulus. How do their rules for *who participates in deliberation* and *what evidence counts* differ?",
      choices: [
        "Trial juries invite outside news reporters into deliberation rooms to amend criminal verdicts clause by clause during testimony.",
        "Legislative committees must reach unanimous verdicts behind locked doors without calling technical witnesses or public speakers.",
        "Juries weigh strictly admitted evidence privately toward unanimity, while committees hear public witnesses and amend bills openly.",
      ],
      correct: 2,
      hint: "Contrast bullet 1 (privacy, admitted evidence, unanimity) with bullet 2 (open witnesses, public comment, line-by-line bill edits).",
    },
    practice: {
      prompt: "Why does the Haudenosaunee Grand Council's staged multi-nation deliberation take more time than a quick show-of-hands vote, and what deliberative strength does that extra reflection produce?",
      choices: [
        "Staged deliberation moves slowly because member nations refuse to weigh long-term consequences for future community generations.",
        "Passing proposals across council groups ensures smaller nations are heard and builds durable shared commitment over narrow splits.",
        "Staged deliberation removes any requirement for council delegates to listen to viewpoints raised by neighboring confederacy nations.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each specific deliberative feature to the group or institution that uses it to reason toward a decision.",
      pairs: [
        ["Discussing strictly admitted evidence in a private room until all twelve citizens agree on a verdict", "Criminal trial jury"],
        ["Questioning technical witnesses publicly and marking up draft statute wording clause by clause", "Legislative committee hearing"],
        ["Moderated open-floor motions and time-limited resident speeches in a local public hall", "New England town meeting"],
        ["Sequential multi-nation discussion striving for shared consensus with long-term community stewardship", "Haudenosaunee Grand Council"],
      ],
    },
    check: {
      prompt: "Why do New England town meetings rely on a neutral moderator and formal speaking rules (such as one motion at a time and equal time limits) during open deliberation?",
      choices: [
        "Structured speaking norms keep debate on one motion at a time, stop loud voices from dominating, and protect quieter speakers.",
        "Town moderators enforce time limits primarily to prevent local taxpayers from asking clarifying questions about municipal budgets.",
        "New England town meetings enforce closed-door secrecy rules so neighboring residents cannot hear one another's reasons before voting.",
      ],
      correct: 0,
    },
    reteach:
      "When comparing how any two bodies deliberate, ask four concrete questions about their **conversation rules**: (1) **Open or private?** (Public hearing vs. private jury room), (2) **Who gets the microphone?** (All residents at a town hall vs. sworn witnesses before a committee), (3) **What evidence is allowed?** (Only admitted court exhibits vs. broad policy research), and (4) **How does talk close?** (Unanimous verdict, structured consensus, or majority roll call). Comparing those four rules reveals how each group shapes careful thinking.",
    transfer: {
      setting: "Restorative peer-mediation circle at school",
      prompt: "A middle school's restorative peer-mediation circle uses a talking piece so each student speaks uninterrupted while both sides build a shared repair agreement, unlike a formal mock-trial jury weighing guilt on exhibits. What key deliberative contrast separates them?",
      choices: [
        "Both restorative peer circles and criminal trial juries require sworn police exhibits and closed-door unanimous criminal verdicts.",
        "Peer mediation centers on direct dialogue and collaborative repair, while a jury weighs filtered trial exhibits separately for an impartial verdict.",
        "Mock-trial juries encourage witnesses and opposing attorneys to interrupt freely during deliberations until both sides compromise.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which comparison accurately contrasts the deliberative processes of at least three different bodies — such as a trial jury, a legislative committee, and a town meeting or Haudenosaunee council?",
      choices: [
        "Trial juries, legislative committees, and New England town meetings all deliberate privately behind closed doors using identical unanimous verdicts and zero outside public testimony.",
        "Legislative committees prohibit expert witnesses, town meetings ban spoken motions, and courtroom juries encourage jurors to poll neighborhood social-media groups before voting.",
        "Juries weigh admitted evidence privately for unanimity; committees question experts openly to edit bills; and town meetings or the Haudenosaunee Council structure broad community dialogue.",
      ],
      correct: 2,
      rubric: {
        what: "comparing how varied bodies deliberate (rules for speaking, evidence, openness, and reaching agreement)",
        notYet: "Describes deliberation merely as 'talking and voting' without distinguishing how different bodies structure evidence, openness, or consensus.",
        partly: "Accurately contrasts two deliberative bodies, but omits key process rules (such as privacy vs. public hearings or evidence limits).",
        yes: "Clearly compares distinct deliberative processes across varied bodies, explaining how each structures speaking rules, evidence, openness, and agreement.",
      },
    },
  },

  "c3.6.d2.eco.1": {
    materials: "three-ring ripple organizer (Individual, Business, Society) and Metroville Electric Commuter Rail case brief",
    stimulus:
      "Economic Ripple Brief — Expanding the Metroville Electric Commuter Rail Line\n• Decision: Metroville approves a $120 million rail extension connecting suburban towns to downtown jobs, financed partly by a small 0.25% regional sales tax.\n• Ripple 1 — Individuals & Households: Commuters save an average of $180/month on gasoline and parking and gain 40 minutes of daily family/study time, while shoppers pay an extra 25 cents per $100 taxed purchase.\n• Ripple 2 — Businesses: Cafes and bookstores near the three new rail stations see 30% higher weekday foot traffic, whereas two downtown private parking garages lose monthly pass revenue and adjust pricing.\n• Ripple 3 — Wider Society: Regional rush-hour highway gridlock and tailpipe carbon emissions drop measurably, improving metropolitan air quality and expanding job access for non-driving residents.",
    teach:
      "Every major economic choice sends out **three distinct ripples** — touching individuals, businesses, and wider society in uneven ways. Look at Metroville's commuter rail extension. At the **individual** level, daily commuters keep $180 more per month and spend less time stuck in traffic, while shoppers pay a slight regional sales tax. At the **business** level, station-side cafes win surging foot traffic even as private parking garages face lower demand and must adapt. At the **societal** level, cleaner regional air, fewer highway crashes, and wider job access for residents without cars benefit even people who never buy a train ticket. Tracing all three ripples prevents one-sided economic thinking.",
    guided: {
      prompt: "Trace the three ripples in the Metroville Commuter Rail Brief. Which option accurately captures an impact on **businesses** alongside an impact on **wider society**?",
      choices: [
        "Businesses: station cafes gain foot traffic while parking garages lose revenue; Society: regional air improves and non-drivers gain job access.",
        "Businesses: regional highway air quality improves across all counties; Society: one suburban commuter saves $180 on monthly gasoline.",
        "Businesses: every bookstore and cafe near new stations closes down; Society: rush-hour highway tailpipe emissions double overnight.",
      ],
      correct: 0,
      hint: "Pull one clear effect from Ripple 2 (Businesses) and one community-wide effect from Ripple 3 (Wider Society).",
    },
    practice: {
      prompt: "A major appliance manufacturer decides to replace 120 manual assembly stations with automated robotic welders at its Riverbend plant. Which analysis traces the three ripples — individual, business, and society — realistically?",
      choices: [
        "Only the plant's corporate stockholders notice any shift; factory employees, appliance shoppers, and Riverbend's tax base remain completely unchanged.",
        "Individuals: displaced assemblers retrain while shoppers see lower prices; Business: defects fall and output climbs; Society: tax bases shift and colleges expand tech training.",
        "Individuals: all 120 displaced assemblers immediately double their hourly pay; Business: per-unit costs triple; Society: municipal power grids fail across the county.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each consequence of a household switching from a gas car to an electric cargo bike for neighborhood errands into the exact ripple layer it represents.",
      pairs: [
        ["The family saves $95/month on fuel and oil changes", "Individual / household well-being"],
        ["A local bicycle shop hires an extra e-bike mechanic while a corner gas station sells slightly less fuel", "Business well-being"],
        ["Neighborhood streets experience less traffic noise and lower tailpipe exhaust for all pedestrians", "Societal well-being"],
        ["A teenager gains affordable independent transport to an after-school tutoring job", "Individual / household well-being"],
      ],
    },
    check: {
      prompt: "Why can an economic decision that increases profit for one individual factory simultaneously reduce well-being for wider society?",
      choices: [
        "Higher quarterly factory profits automatically guarantee cleaner downstream drinking water and lower healthcare expenses for nearby towns.",
        "Wider society remains completely insulated from private manufacturing methods regardless of how chemical byproducts are discharged.",
        "Cutting private costs by dumping untreated dye into a river creates a negative spillover raising cleanup and health costs downstream.",
      ],
      correct: 2,
    },
    reteach:
      "Whenever you analyze an economic decision — whether made by a shopper, a firm, or a city — drop a pebble into **three concentric rings**: Ring 1 (**Individual**: household wallet, job, time, health), Ring 2 (**Business**: sales, production costs, hiring, competition — noting both winning and losing firms), and Ring 3 (**Society**: air/water quality, public budgets, traffic, community equity). Checking all three rings catches gains *and* hidden side effects every time.",
    transfer: {
      setting: "Local grocery chain sourcing locally",
      prompt: "A regional supermarket chain shifts 40% of its produce purchases to farms within 60 miles instead of shipping lettuce 2,000 miles. Which summary correctly maps the three ripples?",
      choices: [
        "Households get fresher seasonal produce; nearby farms gain steady orders while long-haul brokers lose some freight; and society sees lower shipping emissions.",
        "Only nearby 60-mile growers experience any change because grocery shoppers, interstate trucking brokers, and regional air quality remain unaffected.",
        "Cross-country refrigerated trucking revenues triple immediately while local 60-mile vegetable farms lose all wholesale orders from regional stores.",
      ],
      correct: 0,
    },
    show: {
      prompt: "A city requires all new commercial warehouses to install rooftop solar panels and shade trees along adjacent sidewalks. Which economic analysis accurately traces how this decision lands across individuals, businesses, and wider society?",
      choices: [
        "Individuals pay higher afternoon electric rates during sunny months, solar contractors lay off installers, and citywide summer heat climbs sharply.",
        "Individuals get cooler walks and cleaner air; businesses face higher upfront costs but lower utility bills while solar firms grow; and society gains lower peak grid strain.",
        "Only elected city councilors experience any measurable economic impact because commercial warehouses operate outside residential neighborhoods.",
      ],
      correct: 1,
      rubric: {
        what: "explaining how one economic decision affects the well-being of individuals, businesses, and wider society",
        notYet: "Describes only one stakeholder group (such as only shopper prices or only business costs) without tracing all three levels.",
        partly: "Traces realistic impacts on two levels (for example, individuals and businesses), but leaves societal effects vague or missing.",
        yes: "Traces concrete benefits and costs of one economic decision clearly across individuals, businesses, and wider society.",
      },
    },
  },

  // =========================================================================
  // PART 4: C3 ECONOMICS (9 skills)
  // =========================================================================

  "c3.6.d2.eco.10": {
    materials: "interest-rate comparison ledger (4% vs. 7% loan payments), saver-vs.-borrower arrow cards, and bakery expansion case brief",
    stimulus:
      "Interest-Rate Shift Brief — Benchmark Lending Rates Rise by 3 Percentage Points\n• Household Borrowing (Home Mortgage): On a $250,000 30-year mortgage, jumping from 4% to 7% interest adds roughly $470 every month to the family's required payment.\n• Business Capital Investment (Sunburst Bakery): Borrowing $60,000 to buy a second commercial bread oven now costs noticeably more in annual loan interest, prompting the owner to delay expansion until rates ease.\n• Saving & Yield (Certificates of Deposit): Meanwhile, 1-year bank CDs climb from 1.5% to 5.0% APY, encouraging households with spare cash to park more money in safe interest-bearing accounts.",
    teach:
      "An **interest rate** is simply the price of borrowing money — and the reward for lending or saving it. Because interest acts as a two-sided price tag, raising or lowering rates pushes borrowing, investing, and saving in predictable directions. Look at the Interest-Rate Shift Brief: when rates climb 3 percentage points, borrowing becomes much more expensive, so homebuyers qualify for smaller mortgages and firms like Sunburst Bakery postpone taking loans for new ovens or factories (cooling business capital investment). At the exact same time, higher CD and savings yields reward savers for holding cash instead of spending immediately. Conversely, when interest rates drop, cheaper loans encourage families to finance homes or cars and encourage businesses to borrow and expand equipment.",
    guided: {
      prompt: "Using the Interest-Rate Shift Brief, how does a 3-percentage-point jump in interest rates affect BOTH a small bakery considering an equipment loan AND a household holding spare savings?",
      choices: [
        "Both Sunburst Bakery and the household immediately take out twice as many bank loans because rising interest rates make borrowing cheaper.",
        "Sunburst Bakery builds two extra shops right away while 1-year bank CD yields drop automatically down to 0% APY across credit unions.",
        "Higher loan costs discourage the bakery from financing a new oven, while higher CD yields reward households for saving more cash.",
      ],
      correct: 2,
      hint: "Compare Sunburst Bakery's decision in bullet 2 with the CD yield shift in bullet 3.",
    },
    practice: {
      prompt: "Suppose a central bank cuts interest rates sharply during a slow economy so commercial equipment loans drop from 8% to 4.5%. How are businesses and homebuyers most likely to respond?",
      choices: [
        "Cheaper loans encourage more families to finance home purchases and encourage businesses to borrow for new equipment and expansion.",
        "Manufacturing firms cancel planned machinery upgrades immediately because 4.5% commercial loans cost far more each year than 8% loans.",
        "First-time homebuyers postpone applying for residential mortgages until central-bank lending rates climb back above 10% annually.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each economic reaction to whether it is typically triggered by Rising Interest Rates or Falling Interest Rates.",
      pairs: [
        ["A family postpones financing a minivan because monthly auto-loan interest payments jumped", "Triggered by rising interest rates"],
        ["Retirees move extra cash into 1-year bank CDs paying 5.0% instead of spending immediately", "Triggered by rising interest rates"],
        ["A regional manufacturer borrows at a low rate to install two automated assembly lines", "Triggered by falling interest rates"],
        ["First-time homebuyers qualify for a larger mortgage because monthly interest charges declined", "Triggered by falling interest rates"],
      ],
    },
    check: {
      prompt: "Why do economists say interest rates influence **business investment** (buying new machines, warehouses, or software) even when a firm is considering spending its own cash reserves?",
      choices: [
        "Federal banking statutes prohibit private companies from spending their own retained cash reserves whenever benchmark interest rates shift.",
        "When safe bonds and CDs pay high interest, spending cash on a risky new factory carries a higher opportunity cost.",
        "Higher central-bank interest rates directly alter steel prices and make commercial assembly machinery physically lighter to ship.",
      ],
      correct: 1,
    },
    reteach:
      "Picture interest rates as a **seesaw with Borrowers on one seat and Savers on the other**. When interest rates go **UP**, the price of loans rises: borrowing and capital expansion slow down, while safe savings yields grow more attractive. When interest rates go **DOWN**, the price of loans falls: borrowing for homes, cars, and business equipment speeds up, while safe bank savings earn less. Checking which side of the seesaw a person stands on — borrower or saver — tells you immediately how a rate move shifts their choices.",
    transfer: {
      setting: "City municipal school-bond timing",
      prompt: "A school district plans to borrow $18 million through municipal bonds to renovate middle-school science labs. If municipal bond interest rates fall by 2 percentage points before the sale, how does that rate drop affect the district's investment?",
      choices: [
        "Lower interest rates trim total repayment costs over the bond's life, making the science-lab upgrade more affordable for taxpayers.",
        "Lower municipal bond rates double the school district's annual repayment bill and force trustees to cancel all science-lab upgrades.",
        "Benchmark interest rates never affect school construction bonds because public districts do not repay borrowed bond principal or interest.",
      ],
      correct: 0,
    },
    show: {
      prompt: "A central bank lowers interest rates by 2.5 percentage points to stimulate a sluggish economy. Which explanation accurately traces how that drop alters borrowing, saving, and business investment?",
      choices: [
        "Lower rates impose bank fees on households who spend checking balances and stop factories from financing commercial equipment loans.",
        "Lower rates raise monthly 30-year mortgage bills so fewer families buy homes, while lifting 1-year bank CD yields to record highs.",
        "Lower rates make loans cheaper — boosting home financing and business equipment investment — while lowering yields on safe savings.",
      ],
      correct: 2,
      rubric: {
        what: "explaining how interest-rate rises and cuts shift borrowing, saving, and business investment decisions",
        notYet: "Reverses the relationship between interest rates and borrowing costs or ignores how rate changes affect saving and business investment.",
        partly: "Explains how rate shifts change household borrowing accurately, but leaves out either business investment or saver incentives.",
        yes: "Clearly explains how interest-rate changes act as the price of borrowing and reward for saving, accurately tracing opposing effects on loans, business capital investment, and savings.",
      },
    },
  },

  "c3.6.d2.eco.11": {
    materials: "macroeconomic dashboard printout (unemployment, CPI inflation, Real GDP growth, median income) and three-year comparison chart",
    stimulus:
      "National Economic Dashboard — Republic of Meridian (Three Consecutive Years)\n• Year 1: Unemployment 7.9% | Real GDP Growth −1.4% | Annual CPI Inflation 1.2% | Median Household Income $61,200\n• Year 2: Unemployment 4.2% | Real GDP Growth +3.1% | Annual CPI Inflation 2.2% | Median Household Income $65,800\n• Year 3: Unemployment 3.8% | Real GDP Growth +1.1% | Annual CPI Inflation 7.6% | Median Household Income $66,400",
    teach:
      "Economists evaluate an entire economy the way pilots read an instrument panel — never staring at just one dial in isolation. Look at Meridian's four core gauges across three years. **Unemployment** tracks the share of job-seekers without work; **Real GDP growth** measures whether total production of goods and services expanded or shrank; **CPI inflation** measures how rapidly average consumer prices rose; and **median household income** tracks typical family earnings. In Year 1, negative GDP growth (−1.4%) paired with 7.9% unemployment signals a **recession**. Year 2 shows balanced **healthy expansion** (4.2% unemployment, +3.1% output growth, steady 2.2% inflation, rising income). Year 3 reveals a classic trap: jobs stayed strong (3.8% unemployment), yet 7.6% inflation far outpaced the small 0.9% income bump ($65,800 to $66,400), eroding families' real buying power!",
    guided: {
      prompt: "Read all four gauges in the Republic of Meridian Dashboard. Which year represents the healthiest overall economic performance — combining strong job growth, solid output, rising income, and mild inflation?",
      choices: [
        "Year 1, because −1.4% Real GDP growth and 7.9% unemployment signal booming factory orders and rising typical wages",
        "Year 2, because unemployment fell to 4.2%, Real GDP grew +3.1%, income hit $65,800, and inflation stayed at 2.2%",
        "Year 3, because 7.6% annual CPI inflation automatically lets Meridian households buy 7.6% more groceries per paycheck",
      ],
      correct: 1,
      hint: "Compare unemployment, Real GDP growth, CPI inflation, and median income side by side across Years 1, 2, and 3.",
    },
    practice: {
      prompt: "Look closely at Meridian's Year 3 data: median household income rose about 0.9% (from $65,800 to $66,400), while annual CPI inflation jumped 7.6%. What does combining those two indicators tell an economist about typical families' standard of living?",
      choices: [
        "Typical Meridian families enjoyed a large jump in real buying power because $66,400 is higher in dollar terms than $65,800.",
        "Consumer price inflation gauges track strictly wholesale factory steel and never alter how far a household paycheck stretches.",
        "Despite plentiful jobs and a tiny 0.9% pay bump, 7.6% inflation far outpaced paychecks and eroded real buying power.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each economic indicator gauge to the exact question it measures about a nation's economy.",
      pairs: [
        ["Unemployment rate (e.g., 4.2%)", "What share of people actively looking for jobs do not currently have work?"],
        ["Real GDP growth rate (e.g., +3.1%)", "Is the inflation-adjusted total production of goods and services growing or shrinking?"],
        ["Consumer Price Index (CPI) inflation rate (e.g., 7.6%)", "How quickly are average prices of everyday goods and services rising?"],
        ["Median household income (e.g., $65,800)", "What does the typical family right in the middle of the earnings distribution earn?"],
      ],
    },
    check: {
      prompt: "A news headline celebrates 'Country X's inflation fell to 0.5%!' — yet the full data table shows Country X's Real GDP fell −2.8% and unemployment surged from 4.5% to 9.1%. What evaluation best uses ALL the data?",
      choices: [
        "Low inflation alone is not economic health; −2.8% GDP and 9.1% unemployment signal a serious recession with job losses.",
        "Country X is experiencing an ideal economic boom because 0.5% inflation proves factories are hiring every available worker.",
        "Shrinking Real GDP (−2.8%) always signals rising median family incomes and expanding factory shifts across the economy.",
      ],
      correct: 0,
    },
    reteach:
      "Read every macroeconomic data table like a **4-Gauge Dashboard Check**: (1) **Jobs gauge (Unemployment)** — lower usually means people seeking work can find it; (2) **Output gauge (Real GDP)** — positive means the economy is making more, negative signals contraction; (3) **Price gauge (CPI Inflation)** — low and steady (~2%) keeps prices predictable, while sharp spikes squeeze budgets; (4) **Paycheck gauge (Median Income)** — always compare income growth *against* inflation to tell if families truly moved ahead.",
    transfer: {
      setting: "Reviewing a state economic forecast",
      prompt: "A state governor's quarterly report shows: Employment up 45,000 jobs, Unemployment steady at 3.9%, Real Gross State Product up +2.7%, CPI inflation at 2.4%, and Median Income up +4.1%. Which summary uses the full dataset accurately?",
      choices: [
        "The state is sliding into a deep economic recession because keeping unemployment below 4.0% signals falling business production.",
        "State consumer prices (+2.4%) are climbing far faster than median earnings (+4.1%), pushing typical households' living standards down.",
        "The state shows healthy expansion: jobs and output are growing, unemployment is 3.9%, and +4.1% income growth beats +2.4% inflation.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Compare two countries' yearly gauges — Country P: Unemployment 8.6%, Real GDP −2.1%, CPI Inflation 1.5%, Income −3.0%; Country Q: Unemployment 4.0%, Real GDP +2.9%, CPI Inflation 2.1%, Income +3.8%. Which evaluation interprets all four indicators accurately?",
      choices: [
        "Country P is outperforming Country Q overall because its 1.5% inflation rate sits slightly below Country Q's 2.1% consumer price rate.",
        "Country P faces a downturn (shrinking output, 8.6% joblessness, falling income), while Country Q shows healthy growth and real income gains.",
        "Both Country P and Country Q display identical macroeconomic strength because neither country recorded annual inflation above 5.0%.",
      ],
      correct: 1,
      rubric: {
        what: "using multi-indicator data (employment, unemployment, inflation, production, income, growth) to evaluate economic health",
        notYet: "Bases an economic judgment on a single metric (such as low inflation alone) or misreads negative GDP and high unemployment as healthy.",
        partly: "Reads two or three indicators accurately, but skips comparing income growth against inflation or omits output growth.",
        yes: "Synthesizes employment, unemployment, inflation, production (GDP), and income indicators accurately to give a balanced, evidence-based evaluation.",
      },
    },
  },

  "c3.6.d2.eco.12": {
    materials: "four-household impact cards (retiree, fixed-rate borrower, cash saver, laid-off worker) and inflation/deflation/unemployment chart",
    stimulus:
      "Household Impact Profiles — Uneven Effects of Inflation, Deflation, and Unemployment\n• Profile 1 — Mr. Alvarez (Retiree on a fixed $2,800/month pension): When annual inflation jumps to 8%, his rent and grocery costs surge while his monthly pension stays frozen at $2,800, shrinking what he can afford.\n• Profile 2 — The Chen Family (Fixed-rate 5% mortgage + wages rising with inflation): High inflation lets them repay their fixed dollar loan using dollars that are easier to earn — whereas unexpected **deflation** (falling prices and wages) makes that fixed $1,600 monthly loan *harder* to pay!\n• Profile 3 — Samira (Holds $10,000 in a 1% savings account): Under 8% inflation, her saved cash loses about 7% of its real buying power in a single year.\n• Profile 4 — Devon (Recently hired hourly assembly worker): During a spike in **unemployment**, entry-level and hourly workers often face layoffs first while families with specialized tenure or emergency savings absorb the shock more easily.",
    teach:
      "Inflation, deflation, and unemployment never hit every person in an economy equally — who wins, who loses, and who gets squeezed hardest depends on how someone earns, saves, and owes money. **Unexpected inflation** (broadly rising prices) hits retirees on fixed pensions and cash savers hardest because each dollar buys fewer groceries and medicines, while borrowers with fixed-rate loans actually repay debt in cheaper dollars. **Deflation** (broadly falling prices) sounds pleasant to shoppers at first, yet it hurts borrowers whose fixed loan payments grow heavier as wages fall, and causes businesses and consumers to delay purchases — often worsening **unemployment**. Meanwhile, joblessness falls heaviest on younger, entry-level, and cyclical-industry workers who lack big savings cushions.",
    guided: {
      prompt: "Review the four Household Impact Profiles in the stimulus. Which TWO households lose real purchasing power most directly when unexpected 8% inflation strikes?",
      choices: [
        "Mr. Alvarez (living on a fixed $2,800 pension) and Samira (holding cash in a 1% savings account)",
        "The Chen Family (repaying a fixed-rate mortgage as wages climb) and commercial landlords raising apartment rents",
        "Only high-interest credit-card lenders, while fixed-pension retirees gain extra real grocery purchasing power",
      ],
      correct: 0,
      hint: "Check whose income or savings rate stays stuck below the 8% price jump in Profiles 1 and 3.",
    },
    practice: {
      prompt: "Why does prolonged **deflation** (falling average prices across the whole economy) often harm borrowers AND slow down hiring rather than simply making everyone richer?",
      choices: [
        "Economy-wide deflation automatically cancels existing mortgage and farm loan balances so no borrower ever repays debt.",
        "Falling retail prices double factory profits overnight, pushing businesses to hire twice as many hourly assembly workers.",
        "Fixed-dollar debts grow heavier as wages fall, and shoppers who delay buying for cheaper prices tomorrow push firms to cut jobs.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each economic shift to the specific group most vulnerable to losing ground under it.",
      pairs: [
        ["Sudden 8% annual inflation when pension checks stay unchanged", "Retirees on fixed incomes and low-yield cash savers"],
        ["Prolonged economy-wide deflation pulling down crop prices and wages while loan payments stay fixed", "Farmers and homeowners carrying large fixed-dollar debts"],
        ["Sharp recessionary rise in unemployment across manufacturing and retail", "Entry-level hourly workers and recent graduates without emergency reserves"],
        ["Unexpected high inflation while wages adjust upward and loan payments stay fixed", "Lenders repaid in less-valuable dollars (while fixed-rate borrowers benefit)"],
      ],
    },
    check: {
      prompt: "During the Great Depression of the 1930s, crop prices plunged by more than half (severe deflation) while farmers' bank mortgage payments stayed fixed in nominal dollars. What happened to mortgaged farm families?",
      choices: [
        "Farm families retired their bank mortgages twice as fast because collapsing wheat prices automatically halved their debt contracts.",
        "Farmers had to sell over twice as many bushels just to meet the same fixed mortgage payment, driving widespread foreclosures.",
        "Fixed-rate rural borrowers always come out ahead during severe deflation while fixed-pension savers lose all purchasing power.",
      ],
      correct: 1,
    },
    reteach:
      "Use the **'Fixed vs. Flexible' Rule** to predict who gets squeezed by inflation, deflation, and unemployment. Under **inflation**, anyone stuck with a *fixed dollar inflow* (fixed pension, low-interest cash) loses buying power, whereas someone owing a *fixed dollar outflow* (fixed mortgage) gets relief. Flip it for **deflation**: fixed debts grow heavier and falling revenues trigger layoffs. Under **unemployment**, groups with the smallest savings buffers and newest job tenure absorb the sharpest immediate shock.",
    transfer: {
      setting: "Family budget talk during rising grocery prices",
      prompt: "An older aunt on a non-indexed pension says 7% inflation is pinching her groceries and heating bill, while her nephew says his fixed student-loan payment feels slightly smaller after his hourly wage rose 7%. Why are both reactions economically accurate?",
      choices: [
        "Broad 7% inflation always shifts real purchasing power identically in the exact same direction for every household regardless of debt.",
        "Consumer inflation affects only federal student-loan contracts while retail grocery and winter heating bills stay legally fixed.",
        "Her fixed pension buys less as prices climb, while his inflation-adjusted wage makes repaying a fixed-dollar loan lighter.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which comparative explanation accurately describes how inflation, deflation, and unemployment weigh differently on savers, fixed-income retirees, borrowers, and workers?",
      choices: [
        "Inflation squeezes fixed-income retirees and cash savers while easing fixed debts; deflation makes fixed debts heavier and can slow hiring; unemployment hits entry-level workers without reserves hardest.",
        "High inflation always raises real buying power for low-yield cash savers and fixed-pension retirees, while prolonged deflation always lets heavily indebted farmers clear mortgages with half as many crops.",
        "Inflation, deflation, and sudden layoffs distribute financial burdens completely evenly across every age group, income type, savings cushion, and household mortgage balance.",
      ],
      correct: 0,
      rubric: {
        what: "explaining how inflation, deflation, and unemployment affect distinct groups (savers, retirees, borrowers, workers) differently",
        notYet: "Claims price changes or unemployment affect everyone equally or reverses who gains and loses under inflation versus deflation.",
        partly: "Explains uneven impacts of inflation accurately, but omits or misstates how deflation or unemployment affects distinct groups.",
        yes: "Accurately distinguishes how inflation, deflation, and unemployment create uneven burdens and relief across retirees, savers, borrowers, and workers.",
      },
    },
  },

  "c3.6.d2.eco.13": {
    materials: "productivity-per-hour comparison chart (1950 vs. 2020 grain & clinic output) and living-standards cause-chain cards",
    stimulus:
      "Productivity & Living Standards Comparison — Two Sectors Over Time\n• Grain Farming (Midwest County Record):\n  – 1950: 1 worker hour with older tractors produced 12 bushels of wheat; average families spent ~25% of household income just on basic food.\n  – 2020: 1 worker hour with precision seeders, irrigation sensors, and trained agronomy produced 48 bushels of wheat (4× higher productivity); basic food takes a far smaller share of family budgets, freeing income and workers for schools, medicine, and technology.\n• Medical Diagnostic Lab:\n  – Manual glass-slide testing: 5 blood panels per technician hour.\n  – Automated analyzer + trained specialist: 25 blood panels per technician hour (5× higher productivity), lowering per-test cost and expanding patient access.",
    teach:
      "Why do people today enjoy wider access to healthcare, books, safe refrigeration, and education than average households a century ago? Economists trace long-run gains in average **living standards** directly to **labor productivity** — the amount of useful goods and services produced per worker hour. Look at the stimulus: when better tools, scientific knowledge, and worker training quadruple wheat output from 12 to 48 bushels per hour, society produces abundant food using far fewer labor hours. That higher output per hour does two transformative things at once: it raises the total pool of goods available per person (supporting higher real wages and lower relative prices), and it frees human hours to build hospitals, schools, clean water systems, and new inventions.",
    guided: {
      prompt: "Examine the Productivity & Living Standards stimulus. Why did raising wheat output from 12 to 48 bushels per worker hour lift average living standards far beyond wheat farms alone?",
      choices: [
        "Higher farm productivity forced every regional household to spend nearly 90% of its annual earnings on basic bread and flour.",
        "Producing 4× more grain per hour lowered real food costs and freed workers and income for healthcare, schools, and other goods.",
        "Higher grain output per hour removed any economic payoff from training agricultural technicians or upgrading irrigation tools.",
      ],
      correct: 1,
      hint: "Look at both the share of income spent on food and what freed-up workers and dollars can go toward once farming becomes 4× more productive.",
    },
    practice: {
      prompt: "Two neighboring nations have identical populations of 5 million workers, each working 40 hours a week. Nation Alpha invests in vocational education, reliable electricity grids, and modern factory machinery so each worker hour yields $55 of output; Nation Beta lacks reliable power and training, yielding $18 per worker hour. Why is Nation Alpha's average standard of living substantially higher?",
      choices: [
        "Nation Alpha produces far more real goods and services per hour, supporting higher real incomes, public services, and affordable goods.",
        "Nation Alpha simply printed triple the supply of paper banknotes without expanding factory machinery, electricity, or real hourly output.",
        "Nation Beta actually enjoys higher living standards because producing only $18 per hour keeps local food and housing permanently cheaper.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each factor by whether it directly **Raises Labor Productivity** (driving living standards up) or **Hinders Labor Productivity**.",
      pairs: [
        ["Expanding vocational engineering training and digital diagnostic equipment for technicians", "Raises labor productivity"],
        ["Upgrading reliable freight rail and high-speed broadband connecting rural producers to markets", "Raises labor productivity"],
        ["Frequent daily power blackouts halting sewing machines and cold-storage units", "Hinders labor productivity"],
        ["Withholding basic literacy and tool-safety training from new workshop employees", "Hinders labor productivity"],
      ],
    },
    check: {
      prompt: "A student says, 'Printing twice as much paper money will raise a country's standard of living just as well as doubling worker productivity.' What economic reality corrects this misconception?",
      choices: [
        "Printing double the supply of paper bills automatically constructs twice as many clinics, apartment buildings, and classroom computers.",
        "Worker productivity per hour has zero statistical connection to real household wages or the nationwide supply of food and medicine.",
        "Living standards depend on real output per person — printing money without higher productivity raises prices rather than real wealth.",
      ],
      correct: 2,
    },
    reteach:
      "Think of a whole society's living standard as **'Real Pie Divided by People.'** You cannot feed everyone larger slices just by printing new menu cards (extra money) — you have to bake a bigger real pie! **Productivity** (better tools, smarter processes, reliable energy, and skilled education per worker hour) is literally the oven that bakes a bigger pie of food, medicine, homes, and leisure per person.",
    transfer: {
      setting: "Comparing ancient watermills to hand grinding",
      prompt: "In ancient and medieval towns, shifting from hand-turning stone querns to water-powered grain mills multiplied the flour one miller could grind per hour by tenfold. How did that historical jump in productivity change community living standards?",
      choices: [
        "It cut the labor hours needed to feed a town, making bread more abundant and freeing human hours for crafts, learning, and trade.",
        "It forced ten times as many medieval villagers to spend every daylight hour turning heavy stone hand-querns by riverbanks.",
        "It lowered hourly wheat-flour output across river valleys and triggered repeated regional bread shortages throughout the winter.",
      ],
      correct: 0,
    },
    show: {
      prompt: "Which explanation accurately connects rising worker productivity (through tools, technology, infrastructure, and human capital) to higher average living standards?",
      choices: [
        "Higher labor productivity pushes average living standards down because generating more output per worker hour leaves households with scarcer basic essentials.",
        "When better tools, education, and infrastructure raise output per worker hour, societies gain more real goods per person, higher real wages, and freed labor for health and education.",
        "Average national living standards improve solely from stockpiling gold bullion inside central vaults regardless of how much food, medicine, or housing workers produce per hour.",
      ],
      correct: 1,
      rubric: {
        what: "explaining why average living standards rise when labor productivity improves",
        notYet: "Confuses real living standards with printing more money or claims productivity lowers the supply of goods.",
        partly: "Defines productivity as more output per hour accurately, but gives only a brief link to real wages, prices, or freed resources.",
        yes: "Clearly explains how gains in output per worker hour expand real goods and services per person, support higher real incomes, and free time and resources for broader well-being.",
      },
    },
  },

  "c3.6.d2.eco.14": {
    materials: "international trade barrier cards (Tariff, Quota, Embargo, Regulatory Standard) and import-price calculation strip",
    stimulus:
      "Cross-Border Trade Flow Brief — Three Types of Trade Barriers\n• Tariff (Import Tax): Country L places a 25% tariff on imported solar panels priced at $200 overseas, raising the landed import price to $250 ($200 + $50 tax) and steering buyers toward domestic factories or tariff-free partner countries.\n• Import Quota (Quantity Cap): Country M caps imported electric scooters at 15,000 units per year; once the 15,000th scooter clears port, no more may legally enter that year regardless of buyer demand.\n• Embargo (Complete Trade Ban): Country N bans all timber imports from a region engaged in illegal deforestation, cutting trade to zero and redirecting lumber buyers to certified suppliers.",
    teach:
      "Countries rarely let every product cross borders completely unhindered — governments frequently erect **trade barriers** that redirect what nations buy, sell, and manufacture. Three major barriers operate through different mechanisms. A **tariff** is a tax collected at the border: taxing a $200 imported solar panel at 25% lifts its price to $250, making domestic panels or imports from tariff-free allies more price-competitive while generating government revenue. An **import quota** sets a strict physical ceiling — like 15,000 scooters per year — directly capping supply without taxing each unit. An **embargo** halts trade in targeted goods or with a specific country altogether, typically for foreign-policy, human-rights, or environmental enforcement. Every barrier reshapes international supply chains and price signals.",
    guided: {
      prompt: "Using the Cross-Border Trade Flow Brief, how does a 25% tariff on $200 imported solar panels redirect trade differently from a 15,000-unit import quota?",
      choices: [
        "Both border barriers permanently outlaw 100% of foreign solar panels and electric scooters from entering domestic commercial ports.",
        "An import quota collects a 25% border tax on unlimited shipments, while a tariff enforces a rigid annual ceiling of 15,000 units.",
        "The tariff allows unlimited imports at a taxed price ($250 vs. $200), while the quota caps physical quantity at 15,000 units.",
      ],
      correct: 2,
      hint: "Compare how a price-based border tax (bullet 1) works differently from a hard physical ceiling (bullet 2).",
    },
    practice: {
      prompt: "Country K imposes a 30% tariff on cotton shirts imported from Country R, while signing a free-trade agreement with Country V (0% tariff). How does that barrier redirect international trade flows?",
      choices: [
        "Retail chains in Country K order dramatically more cotton shirts from Country R because the 30% border duty lowers wholesale prices.",
        "Retailers in Country K shift shirt orders from Country R toward tariff-free Country V or domestic mills, shrinking Country R's exports.",
        "Under the 0% free-trade pact, Country V must immediately pay Country K a 30% quota surcharge on every cotton shirt exported.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each real-world border restriction to the exact trade-barrier tool it illustrates.",
      pairs: [
        ["Charging a 15% customs duty on every imported steel beam entering national ports", "Tariff"],
        ["Limiting foreign sugar shipments to a maximum of 100,000 metric tons per year", "Import quota"],
        ["Legally blocking all commercial imports and exports with a nation over severe treaty violations", "Embargo"],
        ["Requiring every imported children's toy to pass independent lead-paint safety certification before sale", "Product safety / regulatory standard"],
      ],
    },
    check: {
      prompt: "When Country A places a strict annual quota of 10,000 imported mountain bikes — even though local cyclists want to buy 25,000 — what predictable effect occurs in Country A's bike market once the quota fills?",
      choices: [
        "Restricted import supply pushes domestic mountain-bike prices upward and encourages local factories to fill remaining demand.",
        "Retail mountain-bike prices plummet toward zero across Country A because strict annual quotas flood domestic ports with surplus bikes.",
        "Customs officers require local bicycle shops to distribute all 10,000 imported mountain bikes free of charge once the quota closes.",
      ],
      correct: 0,
    },
    reteach:
      "Distinguish the three classic trade barriers with three plain traffic signs at the border: a **Tariff** is a **Toll Booth** (goods can still cross if importers pay the border tax, raising prices); a **Quota** is a **Parking-Lot Full Gate** (only *N* units get through this year, then the gate closes); and an **Embargo** is a **Road Closed Barricade** (zero trade allowed with that target). Each sign pushes global buyers and sellers onto new trade detours.",
    transfer: {
      setting: "Tracking global electronics supply shifts",
      prompt: "After one nation raises tariffs on imported tablet components from 5% to 25%, electronics assemblers move circuit-board sourcing to two neighboring countries that face 0% tariffs. Which trade-barrier effect is taking place?",
      choices: [
        "Border tariffs exerted zero measurable pull on global electronics sourcing because assembly factories ignored the 20-point tax jump.",
        "Higher border tariffs redirected supply chains away from the taxed exporter toward lower-tariff trading partners.",
        "Raising component duties from 5% to 25% operated as a total trade embargo outlawing domestic tablet ownership completely.",
      ],
      correct: 1,
    },
    show: {
      prompt: "Which explanation accurately defines tariffs, quotas, and embargoes AND explains how they reshape trade among nations?",
      choices: [
        "Tariffs cap annual physical unit shipments, quotas outlaw all diplomatic treaties, and embargoes cut retail prices on imported factory goods.",
        "International trade barriers apply strictly to local neighborhood farmers' markets and never alter which countries supply global manufactured goods.",
        "Tariffs tax imports (raising prices), quotas cap import volume, and embargoes halt targeted trade — redirecting buyers to domestic or lower-barrier partners.",
      ],
      correct: 2,
      rubric: {
        what: "explaining trade barriers (tariffs, quotas, embargoes) and how they redirect international trade flows",
        notYet: "Confuses tariffs with quotas or embargoes, or claims trade barriers lower import prices without shifting trade patterns.",
        partly: "Defines two barriers accurately, but omits the third barrier or leaves out how barriers redirect trade between nations.",
        yes: "Clearly distinguishes tariffs, quotas, and embargoes and accurately explains how each changes prices, quantities, and trading-partner flows.",
      },
    },
  },

  "c3.6.d2.eco.15": {
    materials: "trade-policy benefit-and-cost scorecard (Shoppers, Protected Workers, Downstream Firms, Exporters) and Sheet-Steel Tariff Brief",
    stimulus:
      "Trade Policy Scorecard — Country A Enacts a 20% Tariff on Imported Sheet Steel\n• Domestic Steel Mills & Mill Workers (Gain): Protected from cheaper foreign steel, domestic mills expand output, boost profits, and keep 2,500 steelworkers employed.\n• Downstream U.S./Domestic Manufacturers (Cost): Local bicycle, washing-machine, and trailer factories that *buy* sheet steel as an input pay 20% more for metal, squeezing profits and risking layoffs.\n• Everyday Shoppers (Cost): Higher steel input costs pass through into slightly higher retail prices on appliances, bicycles, and cars.\n• Export Farmers & Retaliation Risk (Societal Cost): Trading partners respond with retaliatory tariffs on Country A's exported soybeans and apples, hurting export-oriented farmers even as the treasury collects tariff revenue.",
    teach:
      "Trade policies rarely produce pure winners or pure losers — scoring any tariff or free-trade deal honestly requires weighing **both benefits and costs across individuals, businesses, and wider society**. Look at Country A's 20% sheet-steel tariff. Benefits concentrate visibly in domestic steel mills (saved jobs, strategic industrial capacity, and customs tax revenue). Costs spread widely across downstream manufacturers (who now pay more for steel inputs), everyday families (paying slightly more for appliances and bikes), and export farmers hit by foreign retaliatory tariffs. Likewise, dropping tariffs lowers prices for shoppers and expands export markets, yet exposes higher-cost local factories to tough competition. Good economic citizens lay out the complete scorecard before judging.",
    guided: {
      prompt: "Examine Country A's Sheet-Steel Tariff Scorecard in the stimulus. Why can a tariff designed to help domestic steel mills simultaneously create real costs for OTHER domestic businesses?",
      choices: [
        "Domestic bike, appliance, and trailer factories buy sheet steel as an input, so a 20% tariff raises their material costs.",
        "Domestic washing-machine and bicycle factories automatically earn 20% wider profit margins whenever sheet steel becomes pricier.",
        "International trade treaties strictly forbid foreign trading partners from enacting retaliatory tariffs on Country A's exported farm crops.",
      ],
      correct: 0,
      hint: "Look closely at bullet 2 (Downstream Manufacturers) and bullet 4 (Export Farmers) to see which domestic businesses pay the cost.",
    },
    practice: {
      prompt: "Now flip the scenario: Country B signs a **free-trade agreement** removing all tariffs on imported clothing and footwear while gaining tariff-free access abroad for its medical devices. Which scorecard lays out BOTH benefits and costs honestly?",
      choices: [
        "Only benefits occur across Country B: shoppers pay lower shoe prices while every higher-cost domestic garment plant triples its payroll overnight.",
        "Benefits: lower clothing prices for shoppers and growing medical-device exports; Costs: intense import competition and retraining needs for domestic garment workers.",
        "Only costs occur across Country B: retail shoe prices double for local households while overseas medical-device exports drop completely to zero.",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each outcome of a new 25% tariff on imported aluminum cans into whether it is a Benefit or a Cost on the trade-policy scorecard.",
      pairs: [
        ["Domestic aluminum smelters retain skilled foundry jobs and expand production", "Benefit of the tariff"],
        ["National treasury collects customs revenue on remaining imported aluminum shipments", "Benefit of the tariff"],
        ["Domestic beverage bottlers and shoppers pay higher prices for canned sparkling water and soup", "Cost of the tariff"],
        ["Foreign trading partners levy retaliatory tariffs that shrink domestic orchard apple exports", "Cost of the tariff"],
      ],
    },
    check: {
      prompt: "Why do domestic steelmakers often lobby much louder for a 20% steel tariff than millions of individual washing-machine shoppers lobby against it?",
      choices: [
        "Household washing-machine shoppers receive direct federal cash rebate checks whenever national sheet-steel import duties pass.",
        "Ordinary retail households rarely purchase appliances, bicycles, or automobiles that rely on sheet steel as a production input.",
        "Tariff gains concentrate sharply on specific mills and workers, while costs spread thinly across millions of households — making concentrated gains easier to organize around.",
      ],
      correct: 2,
    },
    reteach:
      "Score every trade policy — whether a **new tariff** or a **free-trade deal** — on a **4-Box Scorecard** before casting judgment: (1) **Shoppers** (do everyday prices rise or fall?), (2) **Import-Competing Workers & Firms** (protected from foreign rivals, or facing tougher competition?), (3) **Input-Using Businesses** (are their raw materials cheaper or costlier?), and (4) **Exporters & Society** (do foreign partners open markets or retaliate?). Almost every policy puts gains in two boxes and costs in the other two.",
    transfer: {
      setting: "Evaluating a regional free-trade pact",
      prompt: "During a class debate on lowering tariffs on imported solar panels, one team argues only about cheaper rooftop electricity for families while the other argues only about competition for local panel assemblers. How can a moderator score the policy completely?",
      choices: [
        "Rule household rooftop electricity bills off-topic so the committee scores the solar tariff strictly on local factory wages.",
        "Weigh both sides together: lower tariffs help households, installers, and clean energy via cheaper panels while challenging higher-cost local panel makers.",
        "Conclude that removing solar tariffs simultaneously pushes rooftop panel prices upward while protecting every domestic factory from foreign rivals.",
      ],
      correct: 1,
    },
    show: {
      prompt: "A nation debates raising tariffs on imported electric-vehicle batteries from 5% to 35%. Which policy evaluation thoroughly lays out benefits and costs for individuals, businesses, and society before reaching a reasoned judgment?",
      choices: [
        "Benefits: shields domestic battery startups and boosts customs revenue; Costs: raises car prices and automaker input costs and risks slower clean-vehicle adoption or retaliation.",
        "Raising battery tariffs from 5% to 35% imposes zero financial costs on electric-car buyers or domestic auto factories because imported batteries never go into locally assembled vehicles.",
        "Raising battery tariffs to 35% immediately closes every domestic battery startup while cutting showroom prices for family electric vehicles by more than half.",
      ],
      correct: 0,
      rubric: {
        what: "explaining both benefits and costs of a trade policy across individuals, businesses, and society before judging it",
        notYet: "Lists only gains or only harms of a trade policy without acknowledging trade-offs across shoppers, workers, and firms.",
        partly: "Identifies one benefit and one cost accurately, but omits downstream businesses, exporters, or broader societal impacts.",
        yes: "Builds a balanced trade-policy scorecard weighing concrete benefits and costs for consumers, protected firms, input-using firms, exporters, and society.",
      },
    },
  },

  "c3.6.d2.eco.2": {
    materials: "alternative-solutions evaluation grid (Benefits, Costs, Who Gains, Who Pays) and Pinecrest City Housing Brief",
    stimulus:
      "Economic Issue Brief — Rising Apartment Rents in Pinecrest City (+24% in 4 Years)\n• Option 1 — Transit-Zone Supply Reform: Allow duplexes and 4-story apartments near rail stops. Gains: boosts long-term housing supply and moderates future rents while adding construction jobs; Costs: takes 3–5 years to build and strains neighborhood street parking.\n• Option 2 — Targeted Rental Vouchers: Use municipal budget funds to subsidize rent for qualifying low-income households. Gains: delivers immediate relief to families in crisis; Costs: funded by local taxpayers and does not add new apartments on its own.\n• Option 3 — Strict Citywide Rent Freeze: Cap all rent increases at 0% with no new-building exemptions. Gains: shields current leaseholders right away; Costs: can discourage builders from adding new units or investing in building repairs.",
    teach:
      "Complex economic problems rarely have a magic wand — they have **competing solutions**, each carrying a distinct mix of benefits, costs, timelines, and distributional effects. Look at Pinecrest City's housing crunch. Option 1 (zoning reform) tackles the root housing shortage over 3–5 years but brings zero help to a family facing eviction *this Friday*. Option 2 (rental vouchers) rescues vulnerable households right away but demands ongoing tax funding without expanding total apartments. Option 3 (strict freeze) shields today's renters immediately yet risks shrinking tomorrow's supply and upkeep. Evaluating rival solutions carefully lets communities compare trade-offs honestly — or combine complementary tools like short-term vouchers plus long-term supply growth.",
    guided: {
      prompt: "Compare Options 1, 2, and 3 in the Pinecrest City Housing Brief. Why might a city economist evaluate combining Option 1 (transit-zone apartments) with Option 2 (targeted vouchers) as stronger than relying on Option 3 alone?",
      choices: [
        "A strict citywide 0% rent freeze automatically motivates private builders to construct thousands of new duplexes near rail stations every quarter.",
        "Combining transit-zone apartments with targeted vouchers eliminates every taxpayer funding commitment and neighborhood street-parking trade-off.",
        "Vouchers deliver immediate relief to low-income families while transit-zone building expands long-term supply without discouraging construction.",
      ],
      correct: 2,
      hint: "Look at the timing and supply trade-offs listed under each option in the stimulus.",
    },
    practice: {
      prompt: "A city faces severe rush-hour highway gridlock. Rival Fix A widens the freeway by two lanes ($300 million, eases congestion briefly before induced traffic returns, increases neighborhood noise). Rival Fix B introduces peak-hour tolling paired with frequent express buses ($45 million, trims peak car volume and funds transit, costs peak solo drivers $3/trip). Which evaluation weighs benefits and costs fairly?",
      choices: [
        "Fix B costs far less upfront and funds express buses while charging peak solo drivers $3, whereas Fix A avoids tolls at high taxpayer, noise, and induced-traffic costs.",
        "Fix A carries zero long-term financial or environmental trade-offs because wider concrete freeway lanes generate automatic tax surpluses and silence street noise.",
        "Fix B requires every individual bus rider to pay $300 million upfront while prohibiting public express buses from operating during peak highway hours.",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Evaluate each proposed fix for a regional shortage of pediatric nurses by matching it to the primary trade-off (benefit vs. cost) it creates.",
      pairs: [
        ["Offering state tuition-forgiveness scholarships for nursing students who serve three years in local clinics", "Expands nurse pipeline over 2–4 years; requires taxpayer scholarship funding"],
        ["Hiring high-cost short-term traveling agency nurses immediately", "Fills clinic shifts this week; strains hospital operating budgets heavily"],
        ["Expanding childcare grants and flexible shifts to retain experienced local nurses", "Cuts burnout and keeps skilled staff; increases clinic HR benefit expenses"],
        ["Cutting clinic hours by half without recruiting new staff", "Avoids immediate payroll spending; reduces patient care access for families"],
      ],
    },
    check: {
      prompt: "During a summer drought, a town compares two economic fixes: (A) raising tiered water rates on heavy lawn irrigation while keeping basic indoor drinking water cheap, versus (B) charging every resident a flat $100 surcharge regardless of how much water they use. Which economic evaluation accurately contrasts who pays under each fix?",
      choices: [
        "The flat $100 surcharge gives estates watering huge lawns a much stronger gallon-by-gallon incentive to conserve than tiered water rates.",
        "Tiered rates focus conservation incentives on heavy lawn use while protecting basic indoor water, whereas a flat $100 fee hits frugal and heavy users alike.",
        "Neither rate plan alters household monthly spending because municipal water departments are prohibited from billing families by usage.",
      ],
      correct: 1,
    },
    reteach:
      "Never pick an economic fix by reading only its sales pitch — line up rival fixes side by side in a **4-Row Decision Table**: Row 1 **Short-term vs. Long-term Gain**, Row 2 **Who Gains Most**, Row 3 **Who Pays the Cost (taxpayers, consumers, firms, or neighbors)**, and Row 4 **Unintended Side Risk**. Seeing every rival fix across those exact same four rows makes clear trade-offs jump off the page.",
    transfer: {
      setting: "Reducing middle-school lunch food waste",
      prompt: "A school district weighs two fixes for cafeteria food waste: Fix X installs a share-table + student-tested menu rotation (modest staff prep time, keeps lunches appetizing and reduces waste), while Fix Y cuts portion sizes in half for every student (saves grocery spending, risks hungry growing teens). Which evaluation accurately compares them?",
      choices: [
        "Fix X cuts waste while protecting nutrition at modest prep effort, whereas Fix Y trims grocery costs by risking underfed growing teens.",
        "Fix Y carries zero nutritional drawbacks because halving cafeteria lunch portions automatically gives active middle schoolers more daily energy.",
        "Fix X costs more than demolishing and rebuilding the entire school kitchen while leaving daily cafeteria plate waste completely unchanged.",
      ],
      correct: 0,
    },
    show: {
      prompt: "A coastal county faces declining wild oyster harvests. Solution 1 imposes a two-year harvest pause paired with temporary job-retraining stipends; Solution 2 lets unlimited harvesting continue with no limits. Which comparative evaluation accurately weighs benefits and costs for groups and society?",
      choices: [
        "Solution 2 rebuilds depleted wild oyster reefs fastest while guaranteeing coastal boat crews steadily rising catches across every future decade.",
        "Solution 1 eliminates every short-term cost for seafood restaurants and county taxpayers while doubling this weekend's commercial oyster landings.",
        "Solution 1 carries short-term harvest and stipend costs to rebuild lasting reefs and livelihoods, while Solution 2 preserves this season's catch at risk of permanent collapse.",
      ],
      correct: 2,
      rubric: {
        what: "evaluating alternative solutions to an economic issue by comparing benefits, costs, who gains, and who pays across groups and society",
        notYet: "Endorses one solution as 'all good' and rejects alternatives as 'all bad' without weighing concrete costs and distributional trade-offs.",
        partly: "Identifies a real benefit and cost for one proposed fix, but leaves the competing solution unevaluated.",
        yes: "Systematically compares alternative economic solutions across groups and society, clearly weighing short- and long-term benefits, costs, and trade-offs.",
      },
    },
  },

  "c3.6.d2.eco.3.market-roles": {
    materials: "circular-flow three-market mat (Product Market, Labor Market, Financial Market) and buyer/seller role flip cards",
    stimulus:
      "Three Markets in Oakridge Town — Notice How Roles Flip!\n• 1. Product Market (Goods & Services): Households are **BUYERS** (purchasing bread, haircuts, laptops); Businesses are **SELLERS** (supplying finished goods and services for sales revenue).\n• 2. Labor Market (Jobs & Skills): Roles FLIP! Households/workers are **SELLERS** (supplying work hours and skills); Employers/businesses are **BUYERS** (hiring labor in exchange for wages and salaries).\n• 3. Financial Market (Saving, Investing & Borrowing): Savers and investors are **SELLERS / SUPPLIERS OF FUNDS** (depositing money in banks or buying bonds to earn interest/returns); Borrowers — families seeking mortgages and businesses seeking expansion loans — are **BUYERS / DEMANDERS OF FUNDS** (paying interest to use capital today).",
    teach:
      "Most people think of households as *only* buyers and businesses as *only* sellers — yet watching all three markets in an economy shows those roles flipping depending on **what is being traded**. In the **product market**, households buy finished goods and services while firms sell them. In the **labor market**, the roles reverse: workers *sell* their time, effort, and skills, while employers *buy* labor by paying wages. In the **financial market**, what's traded is **loanable money itself**: savers and investors supply funds through credit unions, banks, stocks, and bonds in exchange for interest or dividends, while borrowers (homebuyers, college borrowers, and expanding firms) demand those funds and pay interest to use them now.",
    guided: {
      prompt: "Look closely at Market 2 (Labor Market) and Market 3 (Financial Market) in the Oakridge Town stimulus. Who acts as the **seller/supplier** in the labor market, and who acts as the **supplier of funds** in the financial market?",
      choices: [
        "Employers sell labor hours directly to workers in the labor market, while mortgage borrowers supply funds in the financial market.",
        "Workers sell their skills and hours in the labor market, while savers and investors supply loanable funds in the financial market.",
        "Commercial banks sell finished bread in the labor market, while grocery shoppers print business mortgages in the financial market.",
      ],
      correct: 1,
      hint: "Check who brings work hours to employers in bullet 2 and who supplies the money borrowers use in bullet 3.",
    },
    practice: {
      prompt: "Maria works 35 hours a week as a solar-panel technician for SunGrid Inc., buys weekly groceries at FreshMart, and deposits $300 every month into a credit-union certificate that helps fund local small-business loans. Which option accurately names Maria's role in all three markets?",
      choices: [
        "Product market: Seller (retail groceries); Labor market: Buyer (hiring SunGrid Inc.); Financial market: Borrower of small-business loans.",
        "Product market: Buyer (groceries); Labor market: Buyer (purchasing solar hours); Financial market: Borrower of credit-union funds.",
        "Product market: Buyer (groceries); Labor market: Seller (technician hours); Financial market: Supplier/saver of loanable funds.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Classify each transaction in Oakridge Town by the specific market it occurs in AND whether the named actor is acting as a Buyer/Demander or Seller/Supplier.",
      pairs: [
        ["A teenager purchasing a refurbished tablet from an electronics shop", "Product market — household as buyer"],
        ["A bakery hiring a skilled pastry chef at $24/hour", "Labor market — business as buyer of labor"],
        ["A nurse depositing $5,000 into a credit-union savings certificate that backs home loans", "Financial market — saver as supplier of funds"],
        ["A startup taking out a $40,000 bank loan to purchase CNC woodworking equipment", "Financial market — business as borrower/demander of funds"],
      ],
    },
    check: {
      prompt: "Why is it essential to understand that **savers and investors** — not magical bank vaults — supply the funds borrowers use in the financial market?",
      choices: [
        "Banks and bond markets channel money from savers and investors (earning interest) to households and firms needing upfront loans.",
        "Commercial credit unions refuse to accept savings deposits from families and lend exclusively using printed federal postage stamps.",
        "Homeowners and startups never pay loan interest because savers and bondholders donate capital to borrowers without expecting returns.",
      ],
      correct: 0,
    },
    reteach:
      "Stop and ask one question before labeling anyone 'buyer' or 'seller': **'What exact thing is changing hands?'** If it's a **shoe or pizza** (Product Market), the *shopper* buys and the *firm* sells. If it's **work hours and skill** (Labor Market), the *worker* sells and the *employer* buys. If it's **loanable money/capital** (Financial Market), *savers and investors* supply the funds and *borrowers* pay interest to use them. One person wears all three hats in the same week!",
    transfer: {
      setting: "Tracking a small coffee roaster's week",
      prompt: "In one week, Apex Coffee Roasters sells 800 bags of beans to cafes, hires two new delivery drivers at $22/hour, and borrows $50,000 from a regional bank funded by local depositors to buy a larger roaster. How does Apex participate across the three markets?",
      choices: [
        "Apex acts exclusively as a buyer across all three Oakridge markets because local coffee roasters never act as sellers of goods.",
        "Apex acts as a fund supplier in the financial market and a labor seller in the product market while borrowing coffee beans from cafes.",
        "Apex is a seller in the product market (beans), a buyer in the labor market (hiring drivers), and a borrower in the financial market.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which summary accurately explains who acts as buyers and sellers across product, labor, and financial markets?",
      choices: [
        "Households act solely as buyers and business firms act solely as sellers across product, labor, and financial markets without roles ever reversing.",
        "In product markets households buy from firms; in labor markets workers sell labor to employers; and in financial markets savers and investors supply funds to borrowers.",
        "In labor markets employers sell job skills to households, while in financial markets mortgage borrowers supply cash deposits for savers to borrow at interest.",
      ],
      correct: 1,
      rubric: {
        what: "explaining the roles of buyers and sellers across product, labor, and financial markets, including savers supplying funds to borrowers",
        notYet: "Labels households exclusively as buyers across all three markets or leaves out how savers and borrowers interact in financial markets.",
        partly: "Correctly explains buyer and seller roles in two markets (such as product and labor), but leaves financial-market roles vague.",
        yes: "Clearly and accurately distinguishes buyers and sellers across product, labor, and financial markets, highlighting how roles flip and how savers/investors supply capital to borrowers.",
      },
    },
  },

  "c3.6.d2.eco.4": {
    materials: "two-market competition data cards (Northport Fiber Internet & Regional Dental Clinics) and price/wage arrow strips",
    stimulus:
      "Competition Case File — Two Markets in Northport\n• Product-Market Competition (Home Internet): For six years, only one monopoly cable provider served Northport, charging $95/month with slow customer repairs. When two rival fiber companies built competing lines, all three providers slashed plans to $55/month and upgraded reliability to keep subscribers.\n• Labor-Market Competition (Dental Hygienists): When three new community dental clinics opened in Northport competing to hire from the same limited pool of licensed hygienists, clinics raised starting wages from $34/hour to $41/hour and added paid training to attract applicants.",
    teach:
      "In a market economy, **competition** is the unseen tug-of-war that pushes prices toward cost and pushes wages toward what workers' skills are worth. Notice how competition works in *both* directions across Northport's two cases! In the **product market**, when rival sellers compete for the same buyers — like three fiber companies chasing home-internet customers — firms have strong incentives to cut prices ($95 down to $55) and raise quality so buyers don't switch. In the **labor market**, when rival employers compete to hire scarce skilled workers — like three new clinics seeking licensed hygienists — employers raise wages ($34 to $41/hour) and improve benefits to win talent. Conversely, when *buyers* compete for a scarce good (bidding up home prices) or many workers compete for few jobs, prices rise and wage growth slows.",
    guided: {
      prompt: "Analyze Northport's Home Internet case in the stimulus. Why did monthly internet bills fall from $95 to $55 after two rival fiber providers entered the city?",
      choices: [
        "Rivalry among three providers for the same subscribers pushed each firm to cut prices and raise reliability to keep buyers.",
        "Northport's city mayor issued an emergency price decree ordering all three internet companies to supply fiber connections at zero profit.",
        "Northport families canceled home internet service completely the moment two competing fiber companies finished laying neighborhood lines.",
      ],
      correct: 0,
      hint: "Ask what choices Northport households gained once they were no longer locked into a single monopoly provider.",
    },
    practice: {
      prompt: "In a summer beach town, only one bicycle-rental shack operates on the boardwalk, charging $28/hour. The next summer, four competing rental shops open along the same block with comparable cruisers. Meanwhile, all five shops compete to hire the limited pool of local teen bike mechanics. What twin market shifts does competition predict?",
      choices: [
        "Boardwalk bicycle-rental rates double to $56/hour while local teen mechanic wages get cut in half as five shops split repair work.",
        "Hourly cruiser prices and mechanic pay both stay frozen at $28/hour because market rivalry never alters retail rates or wages.",
        "Seller rivalry pushes hourly rental prices down (or boosts quality), while employer rivalry pushes teen mechanic wages upward.",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each competitive shift in a market economy to its predictable direction on prices or wages.",
      pairs: [
        ["Four new neighborhood pizzerias open competing for the same lunch customers", "Pushes pizza prices down or boosts quality/deals"],
        ["Five expanding robotics firms compete to hire a small graduating class of certified machinists", "Pushes machinist wages and benefits upward"],
        ["Twenty families bid aggressively against one another to buy two available starter homes", "Pushes home purchase prices upward"],
        ["One town factory closes, leaving hundreds of workers competing for very few local openings", "Pushes downward pressure on local wage offers"],
      ],
    },
    check: {
      prompt: "Why do economists worry when a single monopoly firm controls an entire local market with zero rivals — or when one sole employer controls every job in a company town?",
      choices: [
        "Single-firm monopolies consistently charge the lowest possible prices and offer the highest hourly wages to keep local towns happy.",
        "Without rival sellers checking prices or rival employers bidding for workers, a lone firm can charge more, lower quality, and hold pay down.",
        "Adding a second rival employer inside a county automatically reduces hourly wages to zero across both competing companies.",
      ],
      correct: 1,
    },
    reteach:
      "Predict every competition effect by asking: **'Who is competing with whom?'** When **Sellers compete for Buyers** (multiple internet firms, bakeries, or airlines chasing shoppers), buyers win — **prices drop** and quality improves. When **Buyers compete for Scarce Goods** (housing bidding wars), **prices rise**. Flip it into jobs: when **Employers compete for Workers** (several clinics chasing scarce hygienists), **wages rise**; when **Many Workers compete for Few Jobs**, wage offers stay flat or fall.",
    transfer: {
      setting: "Opening a new neighborhood farmers' market",
      prompt: "After a town opens a Saturday farmers' market where twelve regional berry growers set up booths side by side instead of one lone roadside stand, shoppers notice fresh pint prices drop from $7 to $4.50 and berry freshness rises. What market force produced that shift?",
      choices: [
        "A county agricultural embargo blocking regional strawberry growers from transporting fresh pints across neighboring farm roads.",
        "A sudden collapse in Saturday shopper appetite for summer berries right when twelve regional growers opened downtown booths.",
        "Seller competition among twelve growers chasing the same Saturday shoppers lowered pint prices and rewarded higher berry quality.",
      ],
      correct: 2,
    },
    show: {
      prompt: "Which description accurately explains how competition moves BOTH product prices AND worker wages in a market economy?",
      choices: [
        "Rival sellers competing for buyers push prices down and quality up (while rival buyers bid scarce goods up); rival employers competing for workers push wages up (while scarce jobs hold pay down).",
        "Rivalry among competing retail sellers consistently drives everyday grocery prices upward, while rivalry among employers chasing scarce skilled technicians consistently forces hourly wages lower.",
        "Retail prices and hourly worker wages in a market economy are assigned through random municipal lottery draws regardless of how many competing sellers or employers enter the town.",
      ],
      correct: 0,
      rubric: {
        what: "describing how competition among sellers, buyers, employers, and workers determines prices and wages in a market economy",
        notYet: "Reverses the effect of seller or employer competition on prices and wages, or describes only product prices without addressing wages.",
        partly: "Explains how seller competition moves product prices accurately, but leaves employer/worker competition on wages incomplete.",
        yes: "Clearly explains how competition drives both product prices (sellers competing for buyers vs. buyers competing for scarce goods) and wages (employers competing for workers vs. workers competing for jobs).",
      },
    },
  },
};
