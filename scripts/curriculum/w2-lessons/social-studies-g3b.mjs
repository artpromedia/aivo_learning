/**
 * Wave 2 Grade 3 Social Studies skill lessons — Part B (`social-studies-g3b`, Chrono).
 *
 * Covers 41 Grade 3 C3 Social Studies skills across economics (5),
 * geography-in-social-studies (12), history (13), and inquiry-and-sources (11).
 * Compiles with `social-studies-g3a` into `social-studies-g3-lessons-fall-2026`.
 */

export const lessons = {
  // =========================================================================
  // ECONOMICS (5 skills)
  // =========================================================================

  "c3.3.d2.eco.5": {
    materials: "barter-vs-money trade cards, play dollar bills and coins, and a step-counter mat",
    stimulus:
      "Cedar Creek Market Trade Board\n• Elena brings 4 jars of plum jam and wants 1 soccer ball.\n• Omar brings 1 soccer ball and wants 1 pair of knit wool mittens.\n• Priya brings 1 pair of knit wool mittens and wants 4 jars of plum jam.\nPrices with money: 4 jars of jam = $12 | 1 soccer ball = $12 | 1 pair of mittens = $12.",
    teach:
      "Swapping goods directly without money is called barter, and it often hits two big snags. First is matching wants: on the Cedar Creek Market Trade Board, Elena cannot swap jam directly with Omar because Omar wants wool mittens, not jam, so Elena must first trade with Priya and then trade mittens to Omar—a chain of two extra searches. Second is splitting value: if a woodworker brings a $24 cedar bench and only wants one $3 loaf of bread, you cannot saw a bench into eighths without ruining it. Money fixes both snags because everyone accepts dollars and coins, and small bills let buyers pay exact amounts in one direct step.",
    guided: {
      prompt: "Look at the Cedar Creek Market Trade Board. Why can Elena NOT complete a direct barter trade with Omar for his soccer ball?",
      choices: [
        "Omar wants wool mittens rather than Elena's jars of plum jam, so their wants do not match",
        "Elena's four jars of plum jam weigh more on a scale than a leather soccer ball",
        "Market rules forbid trading homemade fruit preserves on Saturday mornings",
      ],
      correct: 0,
      hint: "Compare what Elena brought to the market with the exact item Omar listed as wanting.",
    },
    practice: {
      prompt: "On the Cedar Creek Market Trade Board, Elena wants Omar's soccer ball. Using barter, Elena first finds Priya to trade jam for mittens, then carries the mittens to Omar for the ball, while Priya still had to wait for Elena. With money, Elena sells her jam to Priya for $12 and hands $12 straight to Omar. What practical problem does money solve for a neighbor bringing a $30 guitar who only wants a $5 bushel of apples?",
      choices: [
        "Dollars turn the wooden guitar into a heavier instrument so it travels safely",
        "Divisible bills let the guitar seller pay an exact $5 without breaking the instrument apart",
        "Paper money forces the apple farmer to accept a single guitar string instead of cash",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each Cedar Creek trading situation to the economic idea it illustrates.",
      pairs: [
        ["Elena has jam, Omar wants mittens, so they cannot swap directly", "Problem of matching wants"],
        ["A baker cannot cut a live dairy goat into tiny pieces to buy one candle", "Problem of splitting value"],
        ["Every booth accepts dollar bills even when sellers want different items later", "Money as a shared medium of exchange"],
        ["Paying $3 out of a $20 bill and receiving $17 in change", "Money dividing value cleanly"],
      ],
    },
    check: {
      prompt: "In a barter village, Marcus has 2 baskets of tomatoes and wants a hammer. The blacksmith has a hammer but wants fresh fish. The fisher has fish and wants firewood. The woodcutter has firewood and wants tomatoes. How does using money shorten Marcus's path to getting the hammer?",
      choices: [
        "Marcus must still visit the fisher and the woodcutter before the blacksmith can take cash",
        "Money lowers the weight of the tomatoes so Marcus can carry five baskets at once",
        "Marcus sells tomatoes to any buyer for cash and pays the blacksmith directly, cutting out the middle swaps",
      ],
      correct: 2,
    },
    reteach:
      "Lay three market cards across the table: Seller A, Seller B, and Seller C. Draw arrows to see how barter forces a long loop whenever Person A does not hold what Person B wants. Next, try splitting a big item like a $20 bicycle into $2 slices—you cannot cut a bike in pieces and still ride it! Now put play dollars in the middle of the mat. Every seller accepts dollars because dollars can be divided into exact small amounts and spent at any booth right away, cutting a tangled chain down to one simple sale and one simple purchase.",
    transfer: {
      setting: "School book swap",
      prompt: "At a neighborhood book-and-craft fair, Jayden brings a $16 board game and hopes to leave with a $4 comic book and a $4 sketchpad. The comic seller does not play board games. Why would using $1 fair tokens work better than straight swapping?",
      choices: [
        "Jayden can sell the game for 16 tokens, buy both $4 items separately, and keep 8 tokens for later",
        "Fair tokens make the comic seller want board games even though she prefers sketching",
        "Tokens require Jayden to give away the entire $16 game just to take home one $4 comic",
      ],
      correct: 0,
    },
    show: {
      prompt: "Compare two versions of a farm-stand trade: In Barter Version, Nadia trades honey to Sam for yarn, then yarn to Leo for eggs, taking three separate agreements. In Money Version, Nadia sells honey for $8 and buys eggs from Leo for $5, keeping $3. Which explanation best sums up both advantages of money shown here?",
      choices: [
        "Money removes the need for farmers to grow honey or raise hens in their own yards",
        "Money removes the chain of matching wants with Sam and lets Nadia keep $3 in exact change",
        "Money guarantees that every jar of honey always costs the exact same price as every carton of eggs",
      ],
      correct: 1,
      rubric: {
        what: "explaining how money solves barter's matching-wants and value-splitting problems while saving trade steps",
        notYet: "Names that money is easier without explaining either the matching-wants snag or the value-splitting snag from the scenario.",
        partly: "Identifies one barter problem such as matching wants or change-making, needing a cue to connect the second advantage or step reduction.",
        yes: "Clearly explains both matching wants and divisible value, and traces how money reduces steps compared with barter.",
      },
    },
  },

  "c3.3.d2.eco.6": {
    materials: "worker training profile cards, skill-to-output flowcharts, and a human-capital t-chart",
    stimulus:
      "Oakview Bike Shop Worker Log — Mateo\n• Month 1 (Basic skills): Pumps tires and washes frames; finishes 3 tune-ups a day; earns $14 per hour.\n• Month 4 (After evening brake-and-gear repair class): Adjusts brakes, replaces chains, and trues bent wheels; finishes 6 full repairs a day; earns $21 per hour.",
    teach:
      "Economists call the knowledge, training, and practiced abilities inside a worker 'human capital.' Just like a carpenter buys sharper saws, people invest in their own human capital when they take classes, study with an experienced mentor, or practice a craft steadily. Look at Mateo's log at Oakview Bike Shop: after spending evenings in a brake-and-gear repair course, he could solve harder mechanical problems and complete twice as many full jobs each day. Because higher skill makes a worker more productive and valuable to customers, investing time in learning today often leads to stronger work quality and higher income later.",
    guided: {
      prompt: "Read Mateo's log from Oakview Bike Shop. What happened to Mateo's productivity and pay after he invested in the evening repair class?",
      choices: [
        "He worked fewer days each month and stopped handling customer bicycles",
        "He repaired more bikes with advanced skills each day and increased his hourly earnings from $14 to $21",
        "He charged customers $21 just for pumping tires without learning new repairs",
      ],
      correct: 1,
      hint: "Compare Mateo's Month 1 numbers with his Month 4 numbers on the Oakview Bike Shop log.",
    },
    practice: {
      prompt: "Keiko works as a junior baker who frosts plain cupcakes. She enrolls in a weekend pastry-piping workshop and practices cake lettering for two months. Soon the bakery assigns her custom wedding and birthday orders that earn a higher wage. Which economic link does Keiko's story demonstrate?",
      choices: [
        "Switching to a larger oven automatically teaches a baker how to draw fine sugar flowers",
        "Skipping workshops keeps more spare hours free so customers pay extra for plain frosting",
        "Building specialized baking abilities raises what a worker can create and lifts future pay",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each investment in learning or practice to the future workplace ability it builds.",
      pairs: [
        ["Completing a pediatric first-aid and CPR course", "Responding safely to medical emergencies as a camp nurse"],
        ["Practicing blueprint reading with a master electrician", "Wiring home circuits accurately to safety code"],
        ["Studying Spanish conversation every morning for a year", "Helping bilingual families open accounts at a city clinic"],
        ["Taking a software spreadsheet workshop at the library", "Tracking warehouse inventory cleanly for a local distributor"],
      ],
    },
    check: {
      prompt: "Darius wants to earn more at his family's greenhouse next summer. Currently he waters seedlings by hand. Which action is a direct investment in Darius's human capital?",
      choices: [
        "Taking a soil-testing and plant-grafting workshop at the county extension center",
        "Painting the greenhouse wooden sign a brighter shade of forest green",
        "Waiting for rainy weeks so he has fewer pots to water each afternoon",
      ],
      correct: 0,
    },
    reteach:
      "Picture a three-box chain on your desk: Box 1 is 'Invest in Learning' (classes, coaching, steady practice). Box 2 is 'Higher Productivity' (doing harder tasks better or completing more quality work). Box 3 is 'Future Income' (earning more because customers or employers rely on those rare skills). Notice that buying a shiny jacket or moving to a bigger desk is not human capital—human capital lives inside your brain and hands, and you carry it with you from job to job.",
    transfer: {
      setting: "Community woodshop apprenticeship",
      prompt: "A neighborhood furniture maker offers teenagers an unpaid Saturday apprenticeship to learn dovetail joinery and lathe turning. Why might a student choose to spend Saturday mornings practicing these techniques?",
      choices: [
        "Practicing joinery guarantees they will receive free lumber without ever selling a table",
        "Spending Saturdays in the shop lets them avoid learning how to measure boards accurately",
        "Mastering skilled woodworking lets them craft sturdy custom pieces that command stronger earnings later",
      ],
      correct: 2,
    },
    show: {
      prompt: "Compare two lifeguards at Pine Lake Pool. Andre spends spring break earning a swim-instructor certificate so he can teach lessons in addition to watching the deck. Devon skips the course and only checks pool passes at the gate. By July, Andre leads four paid swim classes daily and earns $5 more per hour. What best explains the difference?",
      choices: [
        "Andre invested in training that expanded his capabilities, making his work more productive and higher-paid",
        "Devon worked at the front gate, where pool directors never allow lifeguards to take classes",
        "Andre arrived at Pine Lake Pool earlier in the summer, so seniority alone created his teaching certificate",
      ],
      correct: 0,
      rubric: {
        what: "connecting worker training and skill practice (human capital) to higher productivity and future income",
        notYet: "Attributes higher earnings to luck or age without linking training or practiced skill to what the worker can produce.",
        partly: "Notes that training helped the worker earn more, needing a cue to explain how the new skill increased productivity or value.",
        yes: "Clearly connects specific learning or practice investments to new workplace capabilities, higher output or quality, and stronger future earnings.",
      },
    },
  },

  "c3.3.d2.eco.7": {
    materials: "farmers-market sales ledgers, play money, and profit-or-loss balance mats",
    stimulus:
      "Tessa's Saturday Market Ledger\n• Soft Pretzels: $48 in sales | $30 spent on flour, yeast, salt, and booth fee\n• Ginger Muffins: $14 in sales | $22 spent on ginger, butter, and baking cups",
    teach:
      "Sellers stay in business by tracking profit and loss. Profit is the money left over after subtracting all production costs from total sales; a loss happens when costs are higher than sales. Check Tessa's Saturday Market Ledger: her soft pretzels brought in $48 and cost $30 to make, leaving a $18 profit ($48 − $30 = $18). Her ginger muffins brought in only $14 but cost $22, creating an $8 loss ($22 − $14 = $8). Profits act like a steering wheel: next Saturday, Tessa will bake extra soft pretzels where buyers rewarded her, and cut back or drop ginger muffins so she stops losing money.",
    guided: {
      prompt: "Sam runs a weekend lemonade cart. He spends $21 on lemons, cane sugar, ice, and paper cups, and customers pay him $36 in total sales. What is Sam's financial result?",
      choices: [
        "A $57 profit from adding his costs and his sales together",
        "A $15 loss because he spent $21 before opening the cart",
        "A $15 profit because $36 in sales minus $21 in costs leaves $15",
      ],
      correct: 2,
      hint: "Subtract Sam's $21 in supply costs from his $36 in sales to find what remains.",
    },
    practice: {
      prompt: "At the Maple Street Craft Fair, Lin sells painted cedar birdhouses for $45 total after spending $28 on wood and paint. At the same table, she spends $19 on glass beads for bookmarks and only collects $12 in bookmark sales. Guided by these numbers, what is Lin's smartest plan for the autumn fair?",
      choices: [
        "Craft extra birdhouses because they earned $17 profit, and drop or rethink bookmarks after their $7 loss",
        "Double her order of glass beads because bookmarks had lower supply costs than birdhouses",
        "Stop selling birdhouses because $28 in wood costs is higher than $19 in glass beads",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each seller's weekly sales and costs to the exact profit or loss outcome.",
      pairs: [
        ["$40 in berry jam sales minus $26 in berries and jars", "$14 profit"],
        ["$18 in knit scarf sales minus $25 in wool yarn", "$7 loss"],
        ["$55 in bike repair fees minus $31 in spare parts", "$24 profit"],
        ["$20 in popcorn sales minus $29 in kernels and oil", "$9 loss"],
      ],
    },
    check: {
      prompt: "Jamal sells mango smoothies at a park concert. He spends $25 on mangoes, yogurt, and cups, and takes in $42 from concertgoers. Which statement accurately reports Jamal's outcome?",
      choices: [
        "Jamal had a $17 loss because fruit costs came out of his wallet first",
        "Jamal earned a $17 profit, encouraging him to bring smoothies to the next park concert",
        "Jamal broke even with $0 left because $42 only covers concert tickets",
      ],
      correct: 1,
    },
    reteach:
      "Set up two labeled cups on your table: 'Money In (Sales)' and 'Money Out (Costs).' Put play bills for total sales in the first cup, then pay back every dollar of costs from that pile. If bills still sit in the Sales cup afterward, you earned a profit—that green light tells a seller to stock more of that item. If you run out of Sales bills before covering all Costs, you took a loss—that red light warns a seller to lower costs, adjust the price, or switch to a product shoppers actually want.",
    transfer: {
      setting: "Third-grade school store",
      prompt: "The student council runs a hallway supply cart. Pencils-and-eraser packs cost $18 to buy wholesale and bring in $30 in sales. Scented rulers cost $16 wholesale and bring in $11 in sales. How should the council adjust next month's supply order?",
      choices: [
        "Order twice as many scented rulers to make up for the $5 gap in sales",
        "Restock eraser packs that cleared $12 profit and stop reordering rulers that lost $5",
        "Raise the wholesale cost of eraser packs so both items spend the same $16",
      ],
      correct: 1,
    },
    show: {
      prompt: "Rosa's bakery stall tracks two weekend recipes: Peach Scones cost $34 for flour, fruit, and boxes and generate $52 in sales; Lime Tarts cost $24 for limes and cream and bring in $18 in sales. Which report correctly calculates both items and predicts Rosa's next baking decision?",
      choices: [
        "Peach scones lost $18 and lime tarts earned $6, so Rosa will bake only lime tarts next week",
        "Both recipes earned $70 combined profit, so Rosa should keep identical tray counts",
        "Peach scones made $18 profit while lime tarts had a $6 loss, so Rosa will bake extra scones and cut lime tarts",
      ],
      correct: 2,
      rubric: {
        what: "computing simple profit or loss from sales and costs and predicting how a seller adjusts inventory",
        notYet: "Adds sales and costs together or predicts inventory without referencing whether an item earned a profit or took a loss.",
        partly: "Computes one profit or loss accurately, needing support to connect the calculation to stocking more or less next time.",
        yes: "Accurately calculates profit ($18) and loss ($6) from sales and costs and predicts the seller will offer more profitable items and fewer money-losing items.",
      },
    },
  },

  "c3.3.d2.eco.8": {
    materials: "neighborhood spillover scenario cards, two-column bystander T-chart, and green/amber highlighters",
    stimulus:
      "Pine Street Block Notes\n• Case A: Cedar Bakery plants six shade maples and pollinator flower boxes along the front sidewalk. Shoppers did not pay for the trees, yet people waiting at the bus stop stay cool and nearby bookshop visitors enjoy the blossoms.\n• Case B: A shipping depot runs unmuffled diesel engines at 2:00 AM behind Maple Apartments. Residents had no say in the depot's schedule, yet the roar wakes families on three floors.",
    teach:
      "Sometimes a person or business makes a choice, and the effects spill over onto bystanders who were never part of the bargain. Economists call helpful spillovers 'external benefits' and harmful spillovers 'external costs.' On Pine Street, Cedar Bakery paid for shade maples and flowers, yet bus riders and neighboring shops receive cooler sidewalks and brighter views for free—that is an external benefit. By contrast, when the shipping depot runs roaring trucks at 2:00 AM, nearby apartment residents lose sleep even though they never ordered those deliveries—that is an external cost.",
    guided: {
      prompt: "In Case A of Pine Street Block Notes, Cedar Bakery pays for shade maples along the public sidewalk. Who receives an external benefit from the bakery's choice?",
      choices: [
        "Bus riders and neighboring shop visitors who enjoy cooler shade without paying for the trees",
        "Only the tree nursery owner who collected payment from Cedar Bakery for six saplings",
        "Truck drivers delivering flour sacks to the back alley of Maple Apartments",
      ],
      correct: 0,
      hint: "Look for people outside the tree purchase who still enjoy a pleasant effect from those maples.",
    },
    practice: {
      prompt: "A corner print shop installs a bright flashing neon billboard right across from an elementary school library window, making it hard for afternoon readers to concentrate inside. Neither the students nor the librarian hired the sign company. How should an economist classify this glare on the library?",
      choices: [
        "As an external benefit because extra window light saves the print shop money",
        "As an external cost because the shop's choice harms nearby readers who were not part of it",
        "As a private trade profit because students agreed to read under flashing neon bulbs",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each neighborhood spillover into an external benefit for neighbors or an external cost for neighbors.",
      pairs: [
        ["Homeowners install rain gardens that keep storm puddles off the public sidewalk", "External benefit for neighbors"],
        ["A construction crew leaves sawdust blowing across nearby porch furniture", "External cost for neighbors"],
        ["A community orchard shares blooming apple blossoms that feed neighborhood honeybees", "External benefit for neighbors"],
        ["A factory discharges smoky soot that coats clothes hanging on nearby laundry lines", "External cost for neighbors"],
      ],
    },
    check: {
      prompt: "Mrs. Chen gets her yearly flu vaccine at the clinic so she stays healthy at work. Because she does not catch or spread the flu, two elderly neighbors who share her apartment elevator also stay healthy all winter. Why is her neighbors' protection an external benefit?",
      choices: [
        "The apartment neighbors paid half of Mrs. Chen's clinic bill in advance",
        "Mrs. Chen's clinic gave free bandages to everyone riding the bus that afternoon",
        "People outside the clinic appointment gained health protection from her choice",
      ],
      correct: 2,
    },
    reteach:
      "Ask two simple questions about any neighborhood story: First, 'Who made the deal or choice?' Circle those decision-makers. Second, 'Did the result spill over onto someone OUTSIDE the circle?' If bystanders outside the circle are helped—like shade from a neighbor's oak tree or cleaner air from a bus switching to electric motors—mark it an external benefit. If bystanders outside the circle are harmed—like late-night hammering or litter blowing from an overflowing dumpster—mark it an external cost.",
    transfer: {
      setting: "Town lakefront dock",
      prompt: "A boat rental company switches its fleet from noisy oil-leaking motors to quiet electric boats. Swimmers and birdwatchers along the shoreline—who never rent boats—suddenly enjoy calm water and clear views of nesting herons. What effect landed on the shoreline visitors?",
      choices: [
        "An external benefit, because bystanders outside the boat rental gained cleaner water and quiet skies",
        "An external cost, because quiet motors make it harder to hear boats arriving from across town",
        "A direct rental fee, because swimmers must now buy tickets to watch herons from public sand",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read two local headlines: Headline 1 — 'New Cafe Leaves Grease Cans Open; Alley Raccoons Scatter Trash Across Three Yards.' Headline 2 — 'Corner Hardware Store Restores Broken Streetlamp; Evening Walkers Cross Safely.' Which classification matches both headlines accurately?",
      choices: [
        "Headline 1 shows an external benefit for raccoons, and Headline 2 shows an external cost for store owners",
        "Headline 1 shows an external cost spilling onto neighbors, and Headline 2 shows an external benefit helping evening walkers",
        "Both headlines show private choices with zero impact on anyone outside the two businesses",
      ],
      correct: 1,
      rubric: {
        what: "identifying external benefits and external costs and naming the bystanders affected outside a decision",
        notYet: "Focuses only on the buyer or business owner without naming how bystanders outside the decision are helped or harmed.",
        partly: "Correctly spots one spillover as helpful or harmful, needing a cue to distinguish external benefits from external costs across both cases.",
        yes: "Accurately names the affected bystanders and sorts real scenarios into external benefits and external costs.",
      },
    },
  },

  "c3.3.d2.eco.9": {
    materials: "financial-institution directory cards (bank, credit union, insurance company) and family-need scenarios",
    stimulus:
      "Riverview Financial Guide\n• Harbor National Bank: For-profit institution open to the public; offers checking, savings, and business or home loans.\n• Valley Teachers Credit Union: Member-owned nonprofit cooperative for school staff and families; returns earnings to members through lower loan rates.\n• Shield Mutual Insurance: Collects steady monthly payments (premiums) from policyholders and helps pay large repair bills after hailstorms, fires, or collisions.",
    teach:
      "Commercial banks are well known, yet other financial institutions also keep a community's economy steady. A credit union handles savings accounts and loans just like a bank, but it is owned by its members—often workers in one school district or town—so profits go back to members as lower interest rates or higher savings returns. An insurance company works differently: many families pay small regular premiums into a shared pool so that if a sudden tornado damages one roof or a tree falls on a car, the insurer pays the major repair cost. Knowing each organization's job helps families pick the right partner for each financial goal.",
    guided: {
      prompt: "Using the Riverview Financial Guide, which organization is owned by its members and aims to pass savings back through lower loan rates?",
      choices: [
        "Shield Mutual Insurance, because policyholders collect money after storms",
        "Valley Teachers Credit Union, because it operates as a member-owned cooperative",
        "Harbor National Bank, because it prints paper dollars for local stores",
      ],
      correct: 1,
      hint: "Look for the institution in the guide described as a member-owned nonprofit cooperative.",
    },
    practice: {
      prompt: "A heavy hailstorm cracks twenty skylights and dents the roof of the Ortiz family's bakery van. They have been paying a monthly premium every month for three years to protect against sudden weather damage. Which type of financial institution will help cover their van's repair bill?",
      choices: [
        "A neighborhood credit union that only tracks student lunch accounts",
        "A downtown post office that sells stamped envelopes and money orders",
        "An insurance company that pools premiums to pay for unexpected covered damage",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each financial institution to the primary service it provides in a local economy.",
      pairs: [
        ["Commercial bank", "For-profit public checking, savings, and business loans"],
        ["Credit union", "Member-owned cooperative offering savings and lower-rate member loans"],
        ["Insurance company", "Collects regular premiums to help pay big bills after accidents or storms"],
        ["Savings-and-loan / mortgage lender", "Specializes in long-term loans to help families purchase homes"],
      ],
    },
    check: {
      prompt: "Mr. Alvarez is a third-grade custodian eligible to join his district's credit union. He wants a fair-rate loan to buy a dependable used hatchback for commuting. Why might he choose the credit union for this car loan?",
      choices: [
        "As a member-owned nonprofit, the credit union often offers lower interest rates on loans to its members",
        "Credit unions give away used cars without requiring borrowers to repay the borrowed money",
        "Credit unions are the only places legally allowed to insure automobiles against hail damage",
      ],
      correct: 0,
    },
    reteach:
      "Think of three distinct doorways on Main Street. Door 1 says 'Commercial Bank': open to anyone, earns profit for owners while holding deposits and making loans. Door 2 says 'Credit Union': looks similar inside—savings, checking, car loans—except the customers themselves own it together as members. Door 3 says 'Insurance Company': you do not go there for a checking account or car loan; you pay small steady premiums so a huge emergency repair bill does not wipe out your savings.",
    transfer: {
      setting: "Family budget meeting",
      prompt: "The Patel family is moving into their first house. They want protection in case a winter oak branch crashes onto the roof, AND they want a checking account open to any town resident to pay weekly groceries. Which pair of institutions matches these two needs?",
      choices: [
        "Two different insurance companies—one for checking and one for grocery coupons",
        "A credit union for storm repairs and a grocery store vault for long-term home mortgages",
        "An insurance company to protect against roof damage and a commercial bank for everyday checking",
      ],
      correct: 2,
    },
    show: {
      prompt: "Three neighbors walk down Center Street with different errands: (1) Nora, a city bus driver, wants a lower-rate auto loan from her workers' cooperative; (2) Devon wants to protect his home against fire loss by paying monthly premiums; (3) Maya wants a public business checking account for her flower shop. Which matching set sends every neighbor to the right institution?",
      choices: [
        "Nora → credit union; Devon → insurance company; Maya → commercial bank",
        "Nora → insurance company; Devon → commercial bank; Maya → credit union",
        "Nora → commercial bank; Devon → credit union; Maya → insurance company",
      ],
      correct: 0,
      rubric: {
        what: "distinguishing the services of banks, credit unions, and insurance companies and matching family needs to each",
        notYet: "Treats all money organizations as identical banks without distinguishing member-owned credit unions or risk-sharing insurance.",
        partly: "Matches one or two institutions accurately, needing a prompt to separate how a credit union differs from a commercial bank or insurer.",
        yes: "Accurately distinguishes banks, credit unions, and insurance companies and selects the right organization for specific family financial needs.",
      },
    },
  },

  // =========================================================================
  // GEOGRAPHY IN SOCIAL STUDIES (12 skills)
  // =========================================================================

  "c3.3.d2.geo.1": {
    materials: "blank grid map templates, colored symbol stamps, compass rose cards, and land-use bar-graph strips",
    stimulus:
      "Field Notes for Willow Bend Island\n• Tall red lighthouse stands at the northern tip.\n• Pine forest covers the western ridge.\n• Ferry dock sits on the southern shore.\n• Reedy marshland stretches along the eastern cove.\nIsland Land Use: Forest 50% | Marsh 25% | Meadow 15% | Village 10%.",
    teach:
      "Geographers can construct clear maps and charts even for places they have never visited in person by reading careful descriptions and tables. Every usable map needs three anchor tools: a clear title telling what place is shown, a compass rose marking north, south, east, and west, and a key (legend) explaining what each symbol or color stands for. Using the Field Notes for Willow Bend Island, we draw a triangle symbol at the top for the northern lighthouse, pine-tree icons along the left side for the western ridge, and a small boat dock at the bottom south shore. Alongside the map, we can draw a bar graph from the land-use percentages so readers immediately see that forest covers half the island.",
    guided: {
      prompt: "You are drawing a map of Willow Bend Island with north at the top. Based on the Field Notes, where should you place the reedy marshland symbol and why?",
      choices: [
        "At the top northern tip, right beside the red lighthouse",
        "Across the bottom southern shore, directly underneath the ferry dock",
        "Along the right-hand eastern cove, matching the compass rose direction",
      ],
      correct: 2,
      hint: "When north points straight up on a compass rose, east sits on the right side of the page.",
    },
    practice: {
      prompt: "A third-grade mapmaker sketches Willow Bend Island with green tree icons, wavy marsh tufts, and a boat anchor, then draws a tall bar for Forest (50%) and a medium bar for Marsh (25%). When a classmate looks at the map, she cannot tell which icon means lighthouse and which means ferry dock. Which essential map element did the mapmaker forget?",
      choices: [
        "A map key (legend) explaining what each drawn symbol represents",
        "A weather forecast telling whether rain fell on Tuesday",
        "A list of every bird species that flew over the island last spring",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each geographic graphic part to the specific job it performs for a reader.",
      pairs: [
        ["Map title ('Willow Bend Island Features')", "Names the exact place and topic the map displays"],
        ["Compass rose (N, S, E, W arrows)", "Shows cardinal directions so readers orient landmarks accurately"],
        ["Map key (green triangle = pine forest)", "Decodes the meaning of colors and icons drawn on the map"],
        ["Land-use bar graph (50% Forest, 25% Marsh)", "Compares how much area each ground type covers numerically"],
      ],
    },
    check: {
      prompt: "Look at the Willow Bend Island land-use data: Forest 50%, Marsh 25%, Meadow 15%, Village 10%. If you construct a bar graph of this data, how should the Forest bar compare with the Marsh bar?",
      choices: [
        "The Marsh bar should rise higher because marshes hold water",
        "The Forest bar should be exactly twice as tall as the Marsh bar",
        "All four bars should have equal height to keep the page balanced",
      ],
      correct: 1,
    },
    reteach:
      "Build any map of an unfamiliar place in four steady steps using the checklist T-C-K-S. Step 1 (Title): write the place name cleanly across the top. Step 2 (Compass): stamp a compass rose in one corner so north is fixed before placing a single landmark. Step 3 (Key): design simple symbols in a neat box first—one icon per feature. Step 4 (Sketch & Graph): read each sentence of the description one direction at a time to place every icon, then turn any land-use numbers into neat matching bars.",
    transfer: {
      setting: "Designing a park visitor guide",
      prompt: "Park rangers hand you written notes for unfamiliar Silver Rock Canyon: 'Trailhead parking lies on the south edge; Silver Waterfall drops on the north cliff; campgrounds sit along the west creek; eagle overlook perches on the east rim.' Which draft map follows the notes accurately?",
      choices: [
        "A map without a compass rose that places the waterfall and parking lot side by side in the middle",
        "A titled map with north up, waterfall at top, parking at bottom, creek camps left, overlook right, plus a symbol key",
        "A colorful drawing of an eagle with no labels, no north arrow, and no key for the creek or trails",
      ],
      correct: 1,
    },
    show: {
      prompt: "A student builds two graphics for unfamiliar Coral Key from a field report: a map showing the harbor on the west bay and coral reefs off the east shore (with title, compass rose, and key) plus a bar graph showing 60% Reef Preserve, 30% Sandy Beach, and 10% Harbor Town. Which feature proves BOTH graphics accurately represent the unfamiliar place?",
      choices: [
        "The student left out the harbor town bar because 10% seemed small compared with 60%",
        "The student guessed where coral reefs belonged based on a beach near their own home",
        "Every mapped direction and symbol is decoded by a compass rose and key, and the bar heights match the 60-30-10 data",
      ],
      correct: 2,
      rubric: {
        what: "constructing accurate maps (title, key, compass rose) and land-use charts of unfamiliar places from descriptions and data",
        notYet: "Draws landmarks in random locations or omits essential map parts such as the title, compass rose, or symbol key.",
        partly: "Includes most landmarks or chart bars accurately, needing a prompt to add a missing key, compass orientation, or accurate bar proportion.",
        yes: "Constructs an accurate, well-oriented map with title, compass rose, and key and pairs it with a faithful graph of the place's feature data.",
      },
    },
  },

  "c3.3.d2.geo.10": {
    materials: "world climate region cards, globe with equator band, mountain rain-shadow diagram, and ocean-breeze strips",
    stimulus:
      "Four World Region Cards\n• Card 1 — Amazon Lowlands (0° near Equator): Direct overhead sun all year; hot and rainy every month.\n• Card 2 — Northern Tundra (70°N far from Equator): Slanted sunlight; long frozen winters and brief cool summers.\n• Card 3 — Olympic Coast (Beside Pacific Ocean): Moist ocean winds keep winters mild and bring heavy rain.\n• Card 4 — Cascade East Basin (Inland behind tall mountains): Mountains block wet ocean clouds, leaving dry sagebrush valleys.",
    teach:
      "World regions do not look alike because three big geographic drivers shape their climates: distance from the equator, closeness to oceans, and mountain barriers. Places near the equator receive direct overhead sunlight year-round, staying warm like the Amazon Lowlands, while polar tundra far from the equator receives low, slanted rays and stays frozen much of the year. Oceans heat up and cool down slowly, keeping coastal towns milder and wetter than inland deserts. Tall mountain ranges push moist ocean clouds upward to drop rain on the ocean side, casting a dry 'rain shadow' over inland valleys on the far side.",
    guided: {
      prompt: "Compare Card 1 (Amazon Lowlands) and Card 2 (Northern Tundra). What geographic factor best explains why the Amazon stays hot all year while the tundra stays frozen for most of the year?",
      choices: [
        "Distance from the equator changes how directly sunlight warms each region",
        "The Northern Tundra has too many tall tropical palm trees blocking the sun",
        "The Amazon Lowlands sit closer to freezing ocean icebergs than the tundra does",
      ],
      correct: 0,
      hint: "Look at the latitude notes on Card 1 and Card 2 to see how close each region sits to the equator.",
    },
    practice: {
      prompt: "Two cities sit at the exact same distance from the equator. Coastal Astoria receives 68 inches of rain each year and rarely freezes, while inland Yakima—sitting just east of the high Cascade Mountains—gets only 8 inches of rain and grows dry sagebrush. What explains the stark difference between these two neighbors?",
      choices: [
        "Yakima sits much closer to the North Pole than Astoria does",
        "Tall mountains wring moisture out of ocean winds before clouds reach inland Yakima",
        "Astoria residents water their lawns every evening while Yakima banned garden hoses",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each labeled world region clue to the environmental characteristic it creates.",
      pairs: [
        ["Lowland sitting right along the equator", "Warm temperatures year-round from direct sunlight"],
        ["High-latitude plain near the Arctic Circle", "Long frozen winters and low-growing tundra moss"],
        ["Harbor town bordering a wide temperate ocean", "Mild winters and damp air moderated by seawater"],
        ["Valley tucked behind a tall coastal mountain wall", "Dry rain-shadow desert with sparse rainfall"],
      ],
    },
    check: {
      prompt: "A classmate says, 'Every place in North America must have the same cold winter because they are on the same continent.' Which piece of evidence best corrects this claim?",
      choices: [
        "All cities on one continent share identical temperatures because maps draw them in one color",
        "Continents only change climate when highways are repaved across state lines",
        "Regions on the same continent vary widely depending on distance from the equator, ocean winds, and mountain ranges",
      ],
      correct: 2,
    },
    reteach:
      "Put three climate-clue cards beside a globe: Equator, Ocean, and Mountains. Before guessing what a region looks like, ask three quick questions in order. First: 'How close is it to the equator?' Closer means stronger sunlight and warmer air; closer to the poles means colder air. Second: 'Is an ocean right next door?' Oceans bring moisture and gentle temperatures. Third: 'Do high mountains block wet winds?' If yes, expect green wet slopes on the ocean side and dry basins on the shielded inland side.",
    transfer: {
      setting: "Travel pen-pal exchange",
      prompt: "Your third-grade class writes to pen pals in two South American towns: coastal Lima beside the Pacific and high-Andes Cusco miles up in the mountains, plus tropical Manaus near the equator. Why does Manaus experience steamy rainforest showers while dry coastal plains behind tall Andean ridges get almost no rain?",
      choices: [
        "Manaus sits in warm equatorial air full of moisture, whereas mountain barriers block wet air from reaching shielded valleys",
        "Manaus lies much closer to the South Pole than high-mountain towns in Peru",
        "Andean mountain peaks pull ocean water underground so rivers flow backward into the sky",
      ],
      correct: 0,
    },
    show: {
      prompt: "Look at two region pairs: Pair X compares Singapore (1°N near the equator) with Fairbanks, Alaska (64°N); Pair Y compares rainy coastal Hilo with dry leeward Kailua on opposite sides of Hawaii's towering volcanoes. Which explanation accurately accounts for BOTH regional differences?",
      choices: [
        "Pair X differs because of mountain rain shadows, while Pair Y differs because Hilo sits near the Arctic Circle",
        "Pair X differs mainly in distance from the equator, while Pair Y differs because high volcanic mountains block moist trade winds from the dry side",
        "Both pairs differ only because people planted forests in Singapore and Hilo while cutting trees in Alaska",
      ],
      correct: 1,
      rubric: {
        what: "explaining regional climate and environmental variation using distance from the equator, oceans, and mountains",
        notYet: "Describes what two regions look like without connecting the difference to equator distance, ocean proximity, or mountain barriers.",
        partly: "Accurately links one geographic driver such as equator distance to climate, needing a cue to apply ocean or mountain effects to a second pair.",
        yes: "Clearly explains why multiple world regions vary by citing distance from the equator, ocean moderation, and mountain rain-shadow barriers.",
      },
    },
  },

  "c3.3.d2.geo.11": {
    materials: "paired 1910-and-2020 economic maps of Milltown Harbor, activity dot stickers, and change-arrow cards",
    stimulus:
      "Milltown Harbor Economic Shifts\n• 1910 Map: Sawmill yards, log rafts, and timber wharves clustered tightly along the fast Cedar River bend beside dense old-growth pine slopes; river barges carried lumber to coastal shipyards.\n• 2020 Map: Timber mills closed after easily reached forests shrank and regional highways opened; kayak outfitters, trailhead inns, and seafood cafes now cluster along the harbor boardwalk and the Cedar Forest State Park entrance.",
    teach:
      "The kinds of jobs in a town—and exactly where on the map those businesses cluster—shift over time as people use their environment differently and connect with distant places. Look at Milltown Harbor in 1910: businesses clustered along the rushing river bend because water power and floating log rafts were the easiest ways to saw and ship tall timber. By 2020, remaining forests became a protected state park and a paved highway brought weekend visitors from cities two hours away. Economic life did not vanish; instead, jobs shifted from logging mills along the river bend to tourism lodges and kayak shops clustered at the harbor boardwalk and park trailhead.",
    guided: {
      prompt: "According to the Milltown Harbor Economic Shifts notes, why did new businesses in 2020 cluster near the harbor boardwalk and park entrance instead of the old sawmill bend?",
      choices: [
        "The fast river bend dried up completely and turned into a sand dune",
        "Highway travelers now come for recreation, so outfitters and inns gathered where visitors launch kayaks and enter forest trails",
        "Town leaders banned any business from opening within five miles of the state park",
      ],
      correct: 1,
      hint: "Think about who Milltown's 2020 customers are and which spots on the map they visit first.",
    },
    practice: {
      prompt: "In 1895, Red Mesa Town sat beside rich copper veins, so mine shafts, ore rail spurs, and tool shops packed the steep eastern canyon. After the copper ore ran low in 1965 and nearby cities grew hungrier for clean electricity, solar engineers noticed Red Mesa's 310 sunny days a year and built wide solar arrays and repair depots across the flat southern basin. How did Red Mesa's spatial pattern of work change?",
      choices: [
        "Mining companies moved copper veins down into the southern basin to catch extra sun",
        "All residents moved away permanently because sunny deserts cannot support modern jobs",
        "Economic activity shifted from copper mining in the steep eastern canyon to solar energy facilities across the sunny flat southern basin",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each town's changing environmental link to where its new economic cluster formed.",
      pairs: [
        ["Logging mills closed; protected forest draws highway hikers", "Trailhead lodges and gear shops cluster at park entrance"],
        ["River steamboat docks faded; interstate trucks connect farms nationwide", "Cold-storage packing hubs cluster near the highway interchange"],
        ["Coal pier shut down; waterfront cleaned up for ferries and parks", "Restaurants and sailing schools cluster along the restored bayfront"],
        ["Deep iron mines depleted; windy ridges attract regional power buyers", "Wind-turbine assembly and service shops cluster on the western plateau"],
      ],
    },
    check: {
      prompt: "On two maps of Harbor Point, orange dots mark 1920 fish-canning factories packed along the industrial rail pier. Blue dots mark 2020 marine research labs and whale-watching boats gathered near the clean marina cove. What does comparing the orange and blue dot clusters show?",
      choices: [
        "As Harbor Point shifted from canning to ocean tourism and science, workplaces moved from the freight rail pier to the scenic marina",
        "Harbor Point stopped interacting with distant cities once fish canneries closed their doors",
        "Both maps prove that every job in a coastal town must stay on the exact same block forever",
      ],
      correct: 0,
    },
    reteach:
      "Place an 'Old Map' and a 'New Map' side by side and circle where most job symbols huddle on each one. Next, ask two connecting questions: 'What natural feature mattered most THEN?' (like swift river water for logs or underground coal seams) and 'What natural feature or distant connection matters most NOW?' (like scenic trails for highway tourists or steady winds for regional power grids). Drawing one arrow from the old cluster to the new cluster makes the shift visible at a glance.",
    transfer: {
      setting: "State history museum exhibit",
      prompt: "An exhibit compares 1870 Prairie Crossing—where grain elevators clustered right beside the steam-rail depot—with 2025 Prairie Crossing, where farm-robotics workshops and shipping centers line the interstate exit two miles north. What interaction with distant places explains this shift?",
      choices: [
        "Farmers stopped growing wheat and turned the old rail depot into an ocean lighthouse",
        "Steam locomotives began traveling along interstate lanes instead of metal tracks",
        "Long-distance freight moved largely to highway trucks, pulling modern farm businesses toward the interstate exit",
      ],
      correct: 2,
    },
    show: {
      prompt: "In 1900, Granite Falls thrived on quarrying heavy building stone along its northern cliffs and shipping blocks downriver by barge. By 2015, steel builders bought fewer stone blocks, while distant city cyclists discovered the scenic river gorge; bike shops, inns, and a rock-climbing center opened along the southern river path. Which summary best explains this spatial economic change?",
      choices: [
        "Work shifted from stone quarrying on the northern cliffs to recreation services along the southern river trail as distant demand changed how people used the gorge",
        "Granite Falls moved its cliffs from the north side to the south side so barges could pick up bicycles",
        "Because stone quarrying ended in Granite Falls, the river gorge no longer plays any role in local jobs",
      ],
      correct: 0,
      rubric: {
        what: "describing how a place's main economic activities and map clusters shift over time through environmental use and outside connections",
        notYet: "Names an old or new job without connecting the shift to changes in land use, resources, or links to nearby and distant places.",
        partly: "Identifies the change in main work (such as logging to tourism), needing a cue to link where old and new activities clustered on the map.",
        yes: "Clearly explains both how main work changed and why new activity clusters formed in different spots tied to the environment and outside links.",
      },
    },
  },

  "c3.3.d2.geo.12": {
    materials: "cause-and-ripple chain strips, regional connection cards (trade, travel, shared air/water), and a U.S. map",
    stimulus:
      "Ripple-Effect Case Cards\n• Case 1: A hurricane floods Port Gulfview's container cranes for 14 days; grocery stores 900 miles inland run short of bananas and raise prices.\n• Case 2: A forest fire burns dry pines in Mountain County; easterly winds carry smoky haze into three lowland cities 200 miles away, moving recess indoors.\n• Case 3: A winter blizzard buries a hub airport in snow; families waiting in sunny southern terminals face canceled flights.",
    teach:
      "Places across the country and the world are tightly linked, so when a natural or human-made catastrophe strikes one spot, the trouble often travels far beyond the disaster zone. Geographers trace these distant ripples through three main pathways: trade routes that carry food and parts, travel networks like airports and highways, and shared physical systems like rivers and moving air. In Case 1, inland grocery shoppers stayed dry during the hurricane, yet a closed coastal port cut off cargo shipments and drove fruit prices upward. Tracing the pathway lets us explain exactly how a distant event reaches everyday life at home.",
    guided: {
      prompt: "Look at Case 1 on the Ripple-Effect Case Cards. Which connection carried the impact of the coastal hurricane at Port Gulfview to grocery shoppers 900 miles inland?",
      choices: [
        "Shared ocean waves that splashed directly onto inland grocery shelves",
        "Passenger tour buses driving fruit pickers between mountain lodges",
        "Trade networks disrupted when flooded cranes could not unload cargo ships",
      ],
      correct: 2,
      hint: "Ask how bananas normally travel from a coastal container port to stores 900 miles away.",
    },
    practice: {
      prompt: "An accidental chemical leak from a hillside plant enters the Clearwater River near Upstream Town. Two days later, fishermen in Riverside Village—60 miles downstream—must close their market and boil drinking water. Which connection carried this human-made catastrophe to Riverside Village?",
      choices: [
        "Shared flowing river water carrying pollutants downstream from one town to another",
        "Airline flight delays keeping fish trucks parked at a distant mountain runway",
        "Postal service closures preventing Upstream Town from mailing weather maps",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each distant catastrophe ripple to the connection pathway that carried it.",
      pairs: [
        ["Wildfire smoke drifts across two state borders, triggering air-quality alerts", "Shared air and wind currents"],
        ["An earthquake cracks a microchip factory, slowing laptop deliveries nationwide", "Trade and supply routes"],
        ["Volcanic ash closes northern airspace, stranding passengers at southern airports", "Travel networks"],
        ["Damaged wastewater pipes upstream force downstream beaches to close", "Shared river watershed"],
      ],
    },
    check: {
      prompt: "A major bridge collapses along an interstate freight corridor in River County. Within five days, a bicycle assembly shop in a neighboring state runs out of steel handlebars and pauses production. Which chain accurately traces this ripple?",
      choices: [
        "Bridge collapse → river stops flowing → bicycle shop loses tap water for drinking",
        "Bridge collapse → freight trucks detoured and delayed → neighboring factory runs low on parts",
        "Bridge collapse → wind shifts eastward → shoppers decide to stop riding bicycles",
      ],
      correct: 1,
    },
    reteach:
      "Draw three stepping-stones across your paper to trace how trouble travels: Stone 1 is 'Disaster Here' (flood, fire, spill, blizzard). Stone 2 is 'The Bridge Between Places'—pick Trade (trucks/ships), Travel (flights/rails), or Shared Nature (rivers/wind). Stone 3 is 'Effect Far Away' (shortages, higher prices, hazy air, delayed visitors). Whenever a headline sounds distant, filling in Stone 2 reveals why people hundreds of miles away still feel the shock.",
    transfer: {
      setting: "School lunchroom menu update",
      prompt: "A sudden spring freeze ruins orange groves in a southern farming valley. Two weeks later, your northern school cafeteria notices orange juice cartons cost much more and swaps in locally grown apple slices. Which pathway explains how the southern freeze reached your cafeteria tray?",
      choices: [
        "Freezing southern winds froze the milk cooler inside your northern cafeteria",
        "Farm trade connections carried lower orange harvests into higher juice prices across distant regions",
        "Snowstorms closed the walking path between your classroom and the lunchroom door",
      ],
      correct: 1,
    },
    show: {
      prompt: "Compare two distant impacts: (A) Heavy ash from a Pacific Northwest volcanic eruption grounds flights connecting Chicago to Tokyo; (B) A drought dries up a major canal locks system, delaying cargo ships carrying coffee beans to Midwest roasters. Which explanation accurately names BOTH connection pathways?",
      choices: [
        "Event A spread through shared river currents, while Event B spread through passenger highway buses",
        "Both events affected only people living within five miles of the volcano and the canal",
        "Event A spread through air-travel networks, while Event B spread through maritime trade routes",
      ],
      correct: 2,
      rubric: {
        what: "tracing cause-and-effect chains from a natural or human-made catastrophe to distant effects via trade, travel, or shared air/water",
        notYet: "States that distant people are unaffected or guesses a link without tracing a logical pathway from the disaster.",
        partly: "Describes a plausible distant effect, needing a prompt to name the exact pathway (trade, travel, or shared air/water) carrying the impact.",
        yes: "Accurately traces multi-step chains from a catastrophe to distant impacts and identifies whether trade, travel, or shared air/water carried the effect.",
      },
    },
  },

  "c3.3.d2.geo.2": {
    materials: "Riverdale regional map sheets, inch ruler strips, compass rose overlay, and map-key cards",
    stimulus:
      "Riverdale Regional Map Reference\n• Scale: 1 inch = 2 miles | Compass: North is up.\n• Key: Blue wavy line = Clear River | Green pine = Oakwood Park | Red H = County Hospital | Gold star = Town Hall | Barn icon = Red Barn Farm.\n• Positions: Oakwood Park sits at the map center. Clear River runs east–west just north of Oakwood Park. County Hospital sits 2 inches east of Oakwood Park. Town Hall sits 1.5 inches south of Oakwood Park. Red Barn Farm sits 3 inches west of Oakwood Park.",
    teach:
      "Reading a regional map smoothly means combining three tools together: the key, the compass rose, and the scale bar. On the Riverdale Regional Map, the key translates symbols like the red H (County Hospital) and green pine (Oakwood Park). The compass rose lets us describe relative directions accurately—Clear River flows directly north of Oakwood Park, while Town Hall sits south of the park. Finally, the scale bar turns map inches into real-world miles: since 1 inch equals 2 miles, County Hospital at 2 inches east of the park is really 4 miles away (2 × 2 = 4 miles).",
    guided: {
      prompt: "Check the Riverdale Regional Map Reference. What landmark lies directly north of Oakwood Park, and how far east of Oakwood Park is County Hospital in real miles?",
      choices: [
        "Clear River lies north of Oakwood Park, and County Hospital is 4 miles east",
        "Town Hall lies north of Oakwood Park, and County Hospital is 2 miles east",
        "Red Barn Farm lies north of Oakwood Park, and County Hospital is 8 miles east",
      ],
      correct: 0,
      hint: "Find what sits above the park for north, then multiply County Hospital's 2 inches by the scale of 2 miles per inch.",
    },
    practice: {
      prompt: "Using the Riverdale Regional Map Reference (1 inch = 2 miles), a delivery van leaves Oakwood Park and drives straight west to Red Barn Farm, which measures 3 inches away on the map. Which description correctly gives both the distance and direction of the trip?",
      choices: [
        "The van travels 3 miles east toward County Hospital",
        "The van travels 6 miles west from Oakwood Park to Red Barn Farm",
        "The van travels 5 miles north along the edge of Clear River",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each Riverdale Regional Map reading question to the exact map tool that answers it.",
      pairs: [
        ["What does the gold star symbol stand for?", "Map key (legend)"],
        ["How many real miles separate Oakwood Park and Town Hall?", "Scale bar (1 inch = 2 miles)"],
        ["Does Red Barn Farm lie east or west of Oakwood Park?", "Compass rose"],
        ["Which landmark sits closest to the blue wavy Clear River?", "Map symbols paired with directions"],
      ],
    },
    check: {
      prompt: "On the Riverdale Regional Map Reference, Town Hall sits 1.5 inches south of Oakwood Park, and the scale is 1 inch = 2 miles. A student claims Town Hall is 1.5 miles south of the park. What mistake did the student make?",
      choices: [
        "The student mixed up north and south on the compass rose",
        "The student read the barn icon instead of the gold star symbol",
        "The student forgot to multiply the 1.5 map inches by the scale of 2 miles per inch to get 3 miles",
      ],
      correct: 2,
    },
    reteach:
      "Treat every map question like a three-step lock. Step 1 (Decode with the Key): find both symbols in the key so you know for certain which points you are reading. Step 2 (Point with the Compass): place your finger on the starting spot and slide toward the destination to read north, south, east, or west. Step 3 (Measure with the Scale): count map inches with your ruler strip and skip-count by the scale number—for 1 inch = 2 miles, count 2, 4, 6 miles—so you never confuse paper inches with real miles.",
    transfer: {
      setting: "County trailhead kiosk",
      prompt: "At Pine Ridge Park, a trail map uses the scale 1 inch = 4 miles with north at the top. A blue tent symbol marks Cedar Camp, and a brown bridge marks Eagle Crossing 2 inches south of Cedar Camp. Which trail direction matches the map?",
      choices: [
        "Hike 8 miles south from Cedar Camp to reach Eagle Crossing",
        "Hike 2 miles north from Cedar Camp to reach Eagle Crossing",
        "Hike 6 miles east from Cedar Camp to reach Eagle Crossing",
      ],
      correct: 0,
    },
    show: {
      prompt: "A classmate needs directions from Red Barn Farm (3 inches west of Oakwood Park) to County Hospital (2 inches east of Oakwood Park) on the Riverdale Regional Map (1 inch = 2 miles). Which statement gives the exact direction and total real-world distance?",
      choices: [
        "Head west for 5 miles because the two places are 5 inches apart",
        "Head east for 10 miles, since the 5-inch straight path across the park equals 10 miles",
        "Head south for 6 miles across Clear River to reach the gold star",
      ],
      correct: 1,
      rubric: {
        what: "using map keys, compass directions, and scale bars to locate places and calculate distances in a region",
        notYet: "Reports paper inches as miles or confuses cardinal directions when describing relative locations on the map.",
        partly: "Reads symbols and directions accurately, needing a cue to apply the scale ratio cleanly when calculating distance.",
        yes: "Combines the map key, compass rose, and scale bar accurately to answer regional location and distance questions.",
      },
    },
  },

  "c3.3.d2.geo.3": {
    materials: "paired street-level and country-level maps, zoom-level choice cards, and transparent scale overlays",
    stimulus:
      "Two Map Zoom Levels\n• Map A — Old Town Street Map (Scale: 1 inch = 2 city blocks): Shows sidewalks, bus stops, crosswalks, Pueblo Heritage Museum entrance on 3rd Street, and Cedar Bakery.\n• Map B — Southwest U.S. Regional Map (Scale: 1 inch = 150 miles): Shows Rocky Mountains, Rio Grande River, state borders, interstate highways, and the city dot of Santa Fe.",
    teach:
      "Different map scales—or zoom levels—are built to answer very different questions. A zoomed-in, large-scale street map like Map A covers a small neighborhood in rich detail, letting you spot individual crosswalks, bus stops, and which side of 3rd Street the Pueblo Heritage Museum sits on. A zoomed-out, small-scale regional or country map like Map B leaves out tiny streets so you can see the big picture: mountain ranges, long rivers, state borders, and which highway links two distant cities. Smart geographers always pick the zoom level that matches the size of their question, and sometimes pair both maps to locate a landmark at home and inside its wider region.",
    guided: {
      prompt: "Look at the Two Map Zoom Levels. You want to see whether the Rio Grande flows west or east of Santa Fe and how far Santa Fe sits from Denver. Which map should you choose, and why?",
      choices: [
        "Map A, because individual crosswalks show the full course of the Rio Grande",
        "Map B, because a zoomed-out regional scale displays rivers, state borders, and distant cities together",
        "Map A, because 2 city blocks is wide enough to fit two neighboring states",
      ],
      correct: 1,
      hint: "Decide whether your question asks about a few neighborhood blocks or hundreds of miles across states.",
    },
    practice: {
      prompt: "A visiting family just stepped off a bus downtown and wants to walk safely from Cedar Bakery to the front entrance of the Pueblo Heritage Museum using crosswalks. Why is Map B (1 inch = 150 miles) unhelpful for this task, and which map fits instead?",
      choices: [
        "Map B shows too many sidewalks, so they should switch to a world globe",
        "Map B works fine because 150 miles equals a short walk past two bakeries",
        "Map B zooms out too far to display individual streets, so they need the close-up street scale of Map A",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each geographic question to the map zoom level best suited to answer it.",
      pairs: [
        ["Which corner has the wheelchair ramp into the public library?", "Close-up street-level map"],
        ["Which three states border Lake Michigan?", "Zoomed-out country or regional map"],
        ["How many blocks north of Oak Avenue is the fire station?", "Close-up street-level map"],
        ["Where do the Appalachian Mountains stretch from Georgia to Maine?", "Zoomed-out country or regional map"],
      ],
    },
    check: {
      prompt: "Using BOTH Map A and Map B together, how can you describe the location of the Pueblo Heritage Museum at two different scales?",
      choices: [
        "At street scale it sits on 3rd Street near Cedar Bakery; at regional scale it sits in Santa Fe near the Rio Grande and southern Rockies",
        "At street scale it covers four states; at regional scale it shows which hallway holds pottery bowls",
        "Both scales give the exact same list of sidewalk bus stops and continental coastlines",
      ],
      correct: 0,
    },
    reteach:
      "Think of map scale like the zoom buttons on a camera. Tap 'Zoom In' (street-level map) when you need fine local clues—bike lanes, school doors, park benches, and street names—because you only need to view a few blocks. Tap 'Zoom Out' (state or country map) when you need wide patterns—rivers crossing states, mountain chains, or highways between cities—because tiny streets would clutter the entire page. Match the camera zoom to the size of the question!",
    transfer: {
      setting: "Planning a class field trip",
      prompt: "Your teacher plans a field trip to the State Capitol in another city 90 miles away. You need to answer two questions: (1) Which interstate highway connects our town to the capitol city? (2) Which door lets our school bus drop students closest to the capitol plaza? Which map pairing answers both?",
      choices: [
        "Use a neighborhood bike map for the 90-mile interstate and a world map for the bus drop-off door",
        "Use a country map for both questions so every hallway door appears beside the oceans",
        "Use a state-level map for the 90-mile highway route and a close-up downtown street map for the capitol drop-off door",
      ],
      correct: 2,
    },
    show: {
      prompt: "Elena is studying the Golden Gate Bridge. She writes: 'On the neighborhood waterfront map, the bridge's south walkway starts right next to Fort Point parking lot; on the California state map, the bridge spans the narrow mouth of San Francisco Bay along the Pacific coast.' Why is using both map scales stronger than using only one?",
      choices: [
        "Together the two scales locate both the bridge's exact local access point and its larger coastal landform setting",
        "Using two scales lets Elena avoid reading a compass rose or map key on either map",
        "The state map proves that Fort Point parking lot stretches across half of California",
      ],
      correct: 0,
      rubric: {
        what: "choosing appropriate map scales for different questions and describing a feature's location across two zoom levels",
        notYet: "Picks a street map for country-wide distances or a country map for neighborhood crosswalks without explaining scale fit.",
        partly: "Chooses the right scale for simple questions, needing support to combine both scales when describing one landmark.",
        yes: "Selects street-level versus regional/country-level maps accurately for varied questions and describes features coherently across two scales.",
      },
    },
  },

  "c3.3.d2.geo.4": {
    materials: "cultural landscape photo cards, building-and-foodways comparison charts, and adaptation sorting strips",
    stimulus:
      "Two Dry-Valley Communities\n• Community A (Mesa Valley): Uses centuries-old sun-dried adobe brick construction with shaded central courtyards and shared acequia ditches that guide snowmelt to traditional corn, bean, and squash plots.\n• Community B (Canyon Rim): Raises drought-hardy sheep on rotating summer pastures and builds portable timber-and-canvas shade shelters near seasonal spring basins.",
    teach:
      "Two communities can live in nearly identical climates and still shape the land in noticeably different ways because culture—their foodways, building customs, and family traditions—guides their choices. Look at the Two Dry-Valley Communities in our notes: both live where rainfall is scarce and afternoons grow hot. Community A's tradition of village farming and multi-family courtyards shows up in thick adobe walls and carefully maintained irrigation ditches watering corn, beans, and squash. Community B's herding heritage shows up in open grazing lanes and movable shade shelters near seasonal springs. Studying both nature and culture reveals why human landscapes look so rich and varied.",
    guided: {
      prompt: "Compare Community A and Community B in the Two Dry-Valley Communities notes. How do their different cultural traditions show up in how each group uses the same dry valley?",
      choices: [
        "Both groups built identical glass skyscrapers because dry valleys allow only one style of housing",
        "Community A ignored the dry climate completely while Community B created heavy summer rainfall",
        "Community A's farming traditions led to adobe courtyards and irrigation ditches, while Community B's herding traditions led to rotating pastures and movable shelters",
      ],
      correct: 2,
      hint: "Look closely at the foodways and building habits described for each community in the same dry environment.",
    },
    practice: {
      prompt: "In two steep mountain valleys with rich volcanic soil, Village North holds a long culinary tradition of steamed rice, so families carved stair-step flooded terraces down the hillsides. Village South holds a dairy-cheese tradition, so families kept grassy highland slopes open for grazing goats and built stone milking huts. What geographic principle does this pair show?",
      choices: [
        "Different cultural foodways lead communities to modify similar mountain slopes in distinct ways",
        "Mountain slopes always turn into flooded terraces regardless of what foods residents eat",
        "Goats can only live on southern slopes while rice grows exclusively inside stone milking huts",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each community's cultural tradition to the visible way it shapes the local environment.",
      pairs: [
        ["Three Sisters planting tradition (corn, beans, squash)", "Irrigated garden mounds and shared water ditches"],
        ["Extended-family adobe building heritage", "Thick mud-brick homes wrapped around cool shared courtyards"],
        ["Coastal cedar-carving and salmon-smoking heritage", "Timber plank houses and wooden drying racks along riverbanks"],
        ["Highland wool-weaving and alpaca-herding tradition", "Stone-walled corrals and high-meadow grazing trails"],
      ],
    },
    check: {
      prompt: "A museum placard displays photos of wide porch roofs in New Orleans alongside narrow whitewashed alleyways in southern Spain, noting both regions face hot sunny summers. What explains why the two places built different cooling designs?",
      choices: [
        "Only one of the two regions actually gets hot sunlight during July and August",
        "Each community drew on its own architectural traditions and neighborhood gathering customs to adapt to summer heat",
        "Builders in New Orleans did not know that shady alleys existed anywhere else in the world",
      ],
      correct: 1,
    },
    reteach:
      "When you examine any town or farm photo, wear two pairs of glasses: Nature Glasses and Culture Glasses. Nature Glasses show you the land and weather—steep hills, dry soil, heavy snow, or wide rivers. Culture Glasses show you what the community values, eats, celebrates, and knows how to build. Put both together: 'Because the land here is ___ AND this community's tradition is ___, they shaped their fields, water, or homes like ___.' That sentence explains why similar landscapes look different across cultures.",
    transfer: {
      setting: "Neighborhood community garden",
      prompt: "Two neighboring blocks share the same clay city soil and summer climate. Families on Oak Block follow Vietnamese and Mexican cooking traditions, building trellises for bitter melon, tomatillos, and cilantro. Families on Birch Block come from Polish and Italian gardening traditions, staking tall plum tomatoes, dill, and cabbages. Why do the two gardens look so different despite sharing identical soil?",
      choices: [
        "Clay city soil changes into ocean sand halfway across Birch Street",
        "Each block's culinary heritage shapes which crops, trellises, and planting layouts gardeners create",
        "Gardeners on Birch Block forgot to water their beds during June and July",
      ],
      correct: 1,
    },
    show: {
      prompt: "Two communities settle along freezing subarctic rivers lined with spruce trees. Community X follows an ancestral dog-sled and smoked-fish tradition, clearing riverside sled trails and erecting spruce-pole fish racks. Community Y follows a modern timber-mill and rail-freight heritage, laying steel rail sidings and insulated log bunkhouses. Which statement best explains this contrast?",
      choices: [
        "Community Y lived in a warm tropical valley while Community X lived along a frozen river",
        "Neither community modified the spruce forest because freezing weather stops all building",
        "Even in matching subarctic river settings, each community's traditions and livelihoods guided distinct ways of adapting to and modifying the land",
      ],
      correct: 2,
      rubric: {
        what: "explaining how cultural traditions, foodways, and building customs shape how communities modify and adapt to their environments",
        notYet: "Attributes land use solely to weather or soil without noticing how cultural traditions create distinct adaptations in similar places.",
        partly: "Describes one cultural land use accurately, needing a cue to compare how two communities adapted differently to a shared environment.",
        yes: "Clearly explains how foodways, architecture, and livelihoods shape fields, homes, and water use and compares distinct cultural adaptations in similar settings.",
      },
    },
  },

  "c3.3.d2.geo.5": {
    materials: "paired 1925-and-2025 photographs of Maple Creek, magnifying lenses, and an environmental-vs-cultural change organizer",
    stimulus:
      "Maple Creek Town Archive — Two Photographs\n• 1925 Photograph: Unpaved dirt wagon road, a one-room wooden schoolhouse, open marshy banks along Maple Creek, horse barns behind a single general store, and hand-painted English storefront sign.\n• 2025 Photograph: Paved four-lane boulevard with crosswalks, stone creek seawall lined with native rain gardens, a brick bilingual public library (English/Spanish), apartment buildings, and an electric commuter rail stop.",
    teach:
      "No place stays frozen in amber—both the environmental characteristics (waterways, vegetation, ground surfaces) and the cultural characteristics (buildings, languages, transport, public spaces) of a place change over time. Compare the 1925 and 2025 photographs of Maple Creek: environmentally, marshy creek banks and dirt roads became paved streets alongside a stone seawall and engineered rain gardens. Culturally, horse barns and a one-room schoolhouse gave way to apartments, an electric rail stop, and a bilingual library. Visible clues like the new rail stop and bilingual signage also help us infer likely reasons behind the shift, such as population growth and new families moving into town.",
    guided: {
      prompt: "Study the two Maple Creek photographs. Which pair accurately names ONE environmental change and ONE cultural change between 1925 and 2025?",
      choices: [
        "Environmental: open marshy creek banks gained a stone seawall and rain gardens; Cultural: horse barns and a one-room school were replaced by apartments and a bilingual library",
        "Environmental: the bilingual library replaced the general store; Cultural: Maple Creek dried into a desert canyon",
        "Environmental: English signs changed to brick walls; Cultural: unpaved dirt roads turned back into wild marshes",
      ],
      correct: 0,
      hint: "Sort changes to land, water, and greenery into the environmental box, and changes to buildings, transport, and languages into the cultural box.",
    },
    practice: {
      prompt: "In the 2025 photograph of Maple Creek, we spot an electric commuter rail station, multi-story apartment buildings, and a bilingual English/Spanish library sign that did not exist in 1925. Based on these visible clues, what is the most likely reason Maple Creek changed so noticeably?",
      choices: [
        "All town residents moved away to remote mountain cabins after 1925",
        "More diverse families moved in and commuted to nearby work, increasing demand for housing, transit, and bilingual services",
        "A volcanic eruption buried the horse barns and left a commuter train track behind",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each observed change in a growing river town into an environmental change or a cultural change.",
      pairs: [
        ["Draining a riverside wetland and planting a flood-control park", "Environmental change"],
        ["Adding Vietnamese, Arabic, and English signs along Market Street", "Cultural change"],
        ["Replacing gravel lanes with dark asphalt streets and storm drains", "Environmental change"],
        ["Converting an old brick carriage stable into a community theater", "Cultural change"],
      ],
    },
    check: {
      prompt: "Two dated aerial maps of Sunburst Bay show 1950 (wide sand dunes, wooden fishing shacks, two-lane gravel coastal track) and 2020 (concrete seawall protecting eroded beach, high-rise beachfront hotels, widened four-lane highway). Which explanation cites a visible clue to explain one change?",
      choices: [
        "The concrete seawall appeared because sand dunes grew twice as tall every year",
        "The wooden fishing shacks stayed completely unchanged because the map shows high-rise hotels",
        "The widened four-lane highway and beachfront hotels point to rising coastal tourism bringing heavier visitor traffic",
      ],
      correct: 2,
    },
    reteach:
      "Place the older picture on the left and the newer picture on the right, then run a two-color scan. With a green pencil, circle what changed in NATURE—trees, water banks, wetlands, soil, or paved ground. With a blue pencil, circle what changed in PEOPLE'S WAYS—languages on signs, school buildings, roads, trains, shops, or neighborhoods. Finally, point to one circled clue and ask, 'Why did people make that change?' Clues like new bridges, apartments, or seawalls reveal the story behind the shift.",
    transfer: {
      setting: "Local history walking tour",
      prompt: "On a walking tour of Cedar District, your guide holds up a 1930 postcard showing open apple orchards, a creek footbridge, and one brick church. Looking at the same corner today, you see solar-roofed townhomes, a restored native prairie corridor along the creek, and three cultural cafes serving Ethiopian, Korean, and Italian dishes. Which observation correctly pairs both types of change?",
      choices: [
        "Orchards shifting to townhomes and a restored creek prairie shows environmental change; new multicultural cafes reflect cultural change",
        "Both the native prairie and the Korean cafe are purely natural changes caused by river flooding",
        "Cedar District showed neither environmental nor cultural change because the creek still runs in the same valley",
      ],
      correct: 0,
    },
    show: {
      prompt: "Compare two dated snapshots of Harbor Bluff: 1940 shows dense coastal hemlock woods, a single wooden ferry landing, and small cedar cottages; 2024 shows cleared hillside lots with terraced retaining walls, a steel suspension bridge carrying steady traffic, and a multicultural waterfront market pavilion. Which analysis best explains both changes and cites a clue for why they happened?",
      choices: [
        "Hemlock woods grew denser by 2024 while the ferry landing turned into an underground subway",
        "Cleared hillside terraces reflect environmental change and the bridge plus multicultural market reflect cultural change—likely spurred by the steel bridge linking Harbor Bluff to wider regional growth",
        "The steel suspension bridge is an environmental change caused by natural rock erosion along the bluff",
      ],
      correct: 1,
      rubric: {
        what: "using dated visual evidence to describe both environmental and cultural changes in a place and infer likely causes",
        notYet: "Lists a detail from one picture without contrasting older and newer dates or separating environmental from cultural shifts.",
        partly: "Identifies either an environmental or cultural change accurately, needing a prompt to supply both kinds plus a visible clue for the reason.",
        yes: "Accurately identifies both environmental and cultural changes across dated visuals and supports a plausible reason with visible clues.",
      },
    },
  },

  "c3.3.d2.geo.6.cultural-reasons": {
    materials: "family settlement story cards, Environmental-vs-Cultural sorting board, and population dot maps",
    stimulus:
      "Settlement Story — The Alvarez Family\nWhen the Alvarez family chose a new hometown, they picked Southside District in River City. Three facts sealed their choice: Aunt Rosa and two cousins already lived three blocks away, Oak Street Elementary offered a Spanish–English dual-language program, and a clean-energy battery plant nearby was hiring skilled technicians.",
    teach:
      "People do not choose where to live solely because of rivers, fertile soil, or mild winters—cultural features pull populations together just as powerfully. Family ties, job centers, shared languages, trusted schools, and neighborhood places of worship encourage newcomers to settle near people they can lean on and work with. In the Alvarez family's story, Aunt Rosa's neighborhood, the dual-language school, and nearby plant jobs are all cultural pulls rather than natural landforms. By sorting settlement clues into environmental reasons and cultural reasons, geographers see the full picture of why neighborhoods grow where they do.",
    guided: {
      prompt: "Read the Settlement Story of the Alvarez family. Which of the following is a cultural reason that pulled them to Southside District?",
      choices: [
        "A wide limestone canyon that sheltered the town from arctic blizzards",
        "Living near Aunt Rosa's family and enrolling in a Spanish–English dual-language school",
        "Volcanic topsoil along the riverbank that drained rainwater rapidly",
      ],
      correct: 1,
      hint: "Look for people-made community ties—such as relatives, shared language programs, or jobs—rather than landforms or weather.",
    },
    practice: {
      prompt: "A population map shows a dense cluster of residents around University Hill, even though the hilltop is rocky and far from any river port or mine. Local interviews reveal that thousands of students, lab staff, librarians, and family-run bookstores moved there for classes, campus jobs, and lively music venues. What best explains this population cluster?",
      choices: [
        "Deep ocean harbors hidden beneath the rocky hilltop drew fishing fleets",
        "Rich flat prairie loam on the rocky slope made wheat farming effortless",
        "Cultural pulls—higher education, campus jobs, and arts venues—attracted people despite rocky ground",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each reason a family settled in a town into an environmental reason or a cultural reason.",
      pairs: [
        ["Moving to be two blocks from grandparents and cousins", "Cultural reason"],
        ["Settling beside a freshwater spring and flat fertile riverbank", "Environmental reason"],
        ["Choosing a neighborhood with a shared language community and familiar grocery shops", "Cultural reason"],
        ["Picking a coastal bay sheltered from winter storms with abundant fish", "Environmental reason"],
      ],
    },
    check: {
      prompt: "In 1910, dozens of Finnish families settled in the same northern Michigan neighborhood after the first three families wrote letters home about timber-mill jobs, a Finnish-language newspaper, and a community hall. Which cultural pulls drew later arrivals to that exact neighborhood?",
      choices: [
        "Factory jobs, shared language support, and existing ties to friends and community spaces",
        "Tropical palm groves and year-round warm swimming beaches along Lake Superior",
        "A law requiring all newcomers to live at least fifty miles from anyone speaking their language",
      ],
      correct: 0,
    },
    reteach:
      "Test every settlement clue with one quick question: 'Was this here BEFORE people built a community, or did PEOPLE create it?' Rivers, soil, harbors, mild winters, and forests were there naturally—drop them in the Environmental column. Relatives, jobs, factories, schools, shared languages, festivals, and houses of worship are created by people—drop them in the Cultural column. Real families often weigh both columns, and people frequently settle where community ties make daily life welcoming.",
    transfer: {
      setting: "New-neighbor welcome interview",
      prompt: "At a city council welcome night, three newly arrived families explain why they moved to Eastgate: the Kims came because Mrs. Kim's sister lives nearby and runs a Korean bakery; the Hassans chose Eastgate for its respected robotics magnet school and nearby hospital jobs; the Brooks family wanted to garden in the sunny river bottomland. Which families cited primarily cultural reasons?",
      choices: [
        "Only the Brooks family, because gardening depends on river soil and sunshine",
        "None of the three families, because moving to a new city is always an environmental decision",
        "Both the Kim and Hassan families, because family ties, shared cultural businesses, schools, and hospital jobs are cultural pulls",
      ],
      correct: 2,
    },
    show: {
      prompt: "A student sorts four settlement notes into two columns. Column 1 (Environmental): 'deep natural harbor' and 'mild rainy climate.' Column 2 (Cultural): 'high-paying tech offices,' 'relatives living on Maple Lane,' and 'warm river valley soil.' Which edit makes the student's chart completely accurate?",
      choices: [
        "Move 'warm river valley soil' from Cultural to Environmental because soil and valleys are natural features, while offices and relatives stay Cultural",
        "Move 'relatives living on Maple Lane' to Environmental because relatives live outdoors near trees",
        "Move 'deep natural harbor' to Cultural because ships sail across harbors carrying mail",
      ],
      correct: 0,
      rubric: {
        what: "identifying cultural reasons for human settlement (jobs, family, language, institutions) and distinguishing them from environmental reasons",
        notYet: "Mixes landforms or climate into cultural reasons or ignores jobs, family ties, and language communities when explaining settlement.",
        partly: "Names one cultural draw from a story, needing a cue to sort mixed environmental and cultural settlement factors accurately.",
        yes: "Consistently identifies cultural pulls such as jobs, relatives, language communities, and schools and separates them cleanly from environmental factors.",
      },
    },
  },

  "c3.3.d2.geo.7": {
    materials: "topographic corridor maps, trade-route yarn strings, and barrier-vs-connector sorting cards",
    stimulus:
      "Silver Ridge Regional Route Map\n• Granite Peaks rise 11,000 feet straight down the center with steep snowy cliffs.\n• Red River Valley curves smoothly around the southern foot of the mountains with flat ground and gentle river barges.\n• Towns along Red River Valley share a common trade language, standardized bridge tolls, and weekly market days.",
    teach:
      "People, goods, and ideas do not drift evenly in straight lines across a map—physical features and cultural connections steer where movement flows and where it hits a wall. On the Silver Ridge Regional Route Map, heavy wagons and modern freight rail follow the low, level Red River Valley instead of climbing the 11,000-foot Granite Peaks because flat valleys save fuel, effort, and danger. Cultural features matter just as much: when towns along the valley share a common language, clear road signs, and coordinated market schedules, merchants trade wares and share inventions far more smoothly than across borders where travelers face unfamiliar rules or locked gates.",
    guided: {
      prompt: "Look at the Silver Ridge Regional Route Map. Why do grain trucks and pottery traders curve through Red River Valley instead of taking a shorter straight line over Granite Peaks?",
      choices: [
        "Truck drivers prefer snowy cliffs because steep drop-offs cool down engine radiators",
        "Red River Valley has no roads, so barges carry trucks straight up the 11,000-foot summit",
        "The flat valley and gentle river make travel safer and less costly than hauling heavy loads over steep, snowy mountains",
      ],
      correct: 2,
      hint: "Compare the effort and safety of moving heavy cargo across flat valley ground versus steep, snowy 11,000-foot cliffs.",
    },
    practice: {
      prompt: "Two coastal island towns sit ten miles apart across a calm sheltered bay. Both towns speak the same language, use the same ferry passes, and hold joint school science fairs each spring. How do these cultural features affect the flow of ideas and goods between the islands?",
      choices: [
        "Shared language, matching ferry passes, and joint events make exchanging books, goods, and ideas smooth and frequent",
        "Shared ferry passes block students from talking about science across the sheltered bay",
        "Speaking the same language raises waves in the bay so cargo ferries must stay docked",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Classify each environmental or cultural feature as either helping movement flow or acting as a barrier that slows movement.",
      pairs: [
        ["Low coastal plain with deep calm river channels", "Speeds movement (environmental corridor)"],
        ["Jagged 12,000-foot snowbound mountain wall", "Slows movement (environmental barrier)"],
        ["Shared regional language and matching highway signs", "Speeds movement (cultural connector)"],
        ["Strict border tolls and incompatible rail track widths", "Slows movement (cultural barrier)"],
      ],
    },
    check: {
      prompt: "Historians notice that a new fruit-canning recipe invented in Harbor Town spread quickly up the coastal highway to six nearby towns, yet took twelve years to reach an inland mountain village only twenty miles away. Which pair of factors best explains this pattern?",
      choices: [
        "Coastal towns banned fruit trees while mountain residents hated canned peaches",
        "The flat coastal road and daily trade contact carried ideas easily, while steep ridges isolated the mountain village",
        "Inland mountain villages cannot receive ideas unless ships sail across mountain lakes",
      ],
      correct: 1,
    },
    reteach:
      "Lay a strip of blue yarn across a bumpy relief map to trace how a delivery truck or traveler gets from Town A to Town B. Notice how the yarn naturally snakes through flat river valleys, gentle mountain passes, and smooth coastlines—avoiding steep cliffs, raging rapids, and waterless deserts. Then add green paper clips along the yarn for cultural boosters: shared language, paved bridges, welcoming markets, and matching rules. Whenever movement speeds up, look for an open physical path OR a friendly cultural bridge!",
    transfer: {
      setting: "Designing a regional bikeway",
      prompt: "Planners want to connect three valley towns with a regional bike trail so commuters and weekend shoppers can ride easily between downtown libraries. Should they route the trail along an abandoned flat railroad grade beside Clear Creek with bilingual trail signs, or straight over Pine Knob Ridge with unmarked dirt paths?",
      choices: [
        "Route over Pine Knob Ridge because steep rocky climbs and unmarked forks attract casual shoppers",
        "Route along the flat former railroad grade with bilingual signs because level terrain and clear shared signage encourage steady movement",
        "Skip signage completely so only riders who already memorized Pine Knob Ridge can find the libraries",
      ],
      correct: 1,
    },
    show: {
      prompt: "A regional map shows busy shipping routes hugging the flat eastern coastline while crossing inland only through one low canyon pass; meanwhile, two border towns on opposite sides of the canyon pass use matching rail tracks and share a bustling weekend market. Which explanation best summarizes both environmental and cultural influences on movement?",
      choices: [
        "Mountains speed up heavy freight trains while shared weekend markets keep travelers away from the pass",
        "Only ocean tides matter for trade routes; rail widths and market customs have zero effect on travel",
        "Flat coastlines and the low canyon pass offer easier physical corridors, while matching rail tracks and a shared market culturally boost the flow of goods and ideas",
      ],
      correct: 2,
      rubric: {
        what: "explaining how environmental corridors/barriers and cultural connectors/barriers shape movement of people, goods, and ideas",
        notYet: "Claims routes always run in straight lines or overlooks either physical landforms or cultural links in explaining movement.",
        partly: "Explains why a route follows a valley or coast, needing a prompt to add how a cultural feature like shared language aids movement.",
        yes: "Clearly explains how physical features channel or block routes and gives concrete cultural examples that speed up or slow down trade and ideas.",
      },
    },
  },

  "c3.3.d2.geo.8": {
    materials: "paired Horizon Bay resource and population maps, resource tokens (soil, fish, timber, water), and overlay grids",
    stimulus:
      "Horizon Bay Paired Maps\n• Resource Map: Western Delta holds deep alluvial farmland and fresh river water; Cape Harbor holds sheltered deep-water cod fisheries; Northern Plateau consists of dry, rocky limestone with no surface streams.\n• Population Map: 72% of Horizon Bay's towns cluster across the Western Delta and along Cape Harbor; under 5% live scattered across the Northern Plateau.",
    teach:
      "Where people decide to settle—and where groups move across history—follows the location of useful natural resources. Look at the Horizon Bay Paired Maps: if you only examined the Resource Map first, you could predict heavy settlement in the Western Delta (fresh water and rich crop soil) and at Cape Harbor (sheltered fishing waters), and sparse settlement on the dry, rocky Northern Plateau. Checking the Population Map confirms that prediction—nearly three-quarters of residents live beside fertile soil, fresh water, and fishing bays. Across history, families have likewise moved toward prairie farmland, timber rivers, safe harbors, and rich mineral deposits.",
    guided: {
      prompt: "Compare the Horizon Bay Resource Map and Population Map. Why did 72% of Horizon Bay's towns cluster in the Western Delta and Cape Harbor instead of the Northern Plateau?",
      choices: [
        "The Western Delta and Cape Harbor provide vital farmland, fresh water, and fishing waters that support daily life and livelihoods",
        "The Northern Plateau had too many shady oak forests for builders to clear home lots",
        "Town founders drew locations randomly out of a hat without looking at water or soil",
      ],
      correct: 0,
      hint: "Match the natural resources listed for each zone on the Resource Map against the population percentages.",
    },
    practice: {
      prompt: "On a resource map of West Valley, Zone 1 shows an underground freshwater aquifer beneath flat prairie loam; Zone 2 shows steep barren gravel beds with bitter salty ponds; Zone 3 shows a navigable river mouth next to thick cedar timber. Where would you predict settlements to cluster when checking a population map?",
      choices: [
        "Almost entirely inside Zone 2 because salty gravel beds grow the tallest wheat",
        "Strongly in Zone 1 and Zone 3 where fresh water, fertile loam, timber, and river access support communities",
        "Evenly spread across all three zones regardless of whether drinking water exists",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each natural resource to the type of human settlement or historical movement it commonly pulled.",
      pairs: [
        ["Deep, fertile prairie soil along gentle creeks", "Homestead farming towns and grain-mill crossroads"],
        ["Rich coastal salmon and cod banks in a calm bay", "Harbor fishing villages and boat-building docks"],
        ["Gold-bearing mountain streams in 1849 California", "Rapid boomtowns of miners and supply merchants"],
        ["Steady canyon wind corridors and high sunshine", "Modern renewable-energy technician communities"],
      ],
    },
    check: {
      prompt: "In the 1870s, hundreds of families traveled west by covered wagon and rail to settle along Nebraska's Platte River Valley. Which resource-based reason best explains this historical movement?",
      choices: [
        "Families hoped to harvest tropical pineapples and mine coral reefs along the Platte River",
        "Families moved there specifically to avoid flat soil and look for rocky mountain cliffs",
        "Flat prairie land and accessible river water offered space to grow crops and water livestock",
      ],
      correct: 2,
    },
    reteach:
      "Lay a transparent Population Map right on top of a Resource Map and watch the clusters line up like puzzle pieces. Humans need drinking water, food-growing land or fisheries, building materials, and ways to earn a living. Wherever a map shows freshwater rivers, rich farmland, coastal fish stocks, or valuable minerals and energy, expect dots of towns to gather nearby. Wherever water is missing or ground cannot support farms or trade, expect far fewer dots.",
    transfer: {
      setting: "Analyzing an ancient river valley",
      prompt: "An archaeologist shows your class a resource map of ancient Egypt: a narrow green ribbon of fertile silt watered by the Nile River surrounded on both sides by vast, dry Sahara sand dunes. Where would you predict almost every ancient Egyptian town and farm sat?",
      choices: [
        "Tightly clustered along the fertile banks and delta of the Nile River where fresh water and rich flood silt supported crops",
        "Evenly dotted across the driest central dunes far away from river water",
        "Perched exclusively on dry cliff tops fifty miles from any drinking source",
      ],
      correct: 0,
    },
    show: {
      prompt: "A resource map of Pine Sound marks: (A) Clearwater Cove—calm harbor, salmon runs, cedar forests; (B) Shale Ridge—dry rocky ledges, no streams; (C) Sun Meadow—river irrigation and rich loam. A student predicts towns will cluster at Clearwater Cove and Sun Meadow, then checks a population map showing 85% of residents living in those two spots. What makes this prediction and verification strong?",
      choices: [
        "It assumes people always settle on dry rocky ledges first before looking for fresh water",
        "It links specific natural resources—water, fish, timber, and loam—to settlement clusters and verifies the pattern against population data",
        "It ignores the population map completely because resource maps never relate to where people move",
      ],
      correct: 1,
      rubric: {
        what: "connecting human settlement patterns and migration movements to the location and use of natural resources",
        notYet: "Predicts settlement locations without referencing available water, soil, fish, timber, or other natural resources on the map.",
        partly: "Links one resource like water to settlement, needing a prompt to check predictions against population patterns or explain a resource-driven move.",
        yes: "Accurately predicts settlement clusters from resource maps, verifies against population patterns, and explains historical or current moves toward resources.",
      },
    },
  },

  "c3.3.d2.geo.9": {
    materials: "disaster case-study folders (Cedar Flats flood, Silver Creek spill), Natural-vs-Technological T-chart, and town-plan cards",
    stimulus:
      "Two Catastrophe Case Files\n• Case A — Cedar Flats Flood (Natural): Five days of heavy spring rain pushed Cedar River over its banks, submerging 90 riverside homes and washing out Main Street bridge. Afterward, the town relocated 60 homes to higher Elm Bluff and turned the soggy lowland into a flood-absorbing river park.\n• Case B — Silver Creek Tank-Car Spill (Technological): A derailed freight car leaked industrial solvent into Silver Creek, contaminating local well water. Residents relocated temporarily to neighboring towns while crews cleaned the soil and laid clean municipal water pipes from Oak Reservoir.",
    teach:
      "Severe disasters—both natural events like floods, earthquakes, and hurricanes, and technological events caused by human machines or systems like chemical spills, dam breaks, or oil leaks—can reshape where people live. In the Cedar Flats flood, swollen river water made low-lying streets unsafe, prompting families to rebuild on higher ground and leave the floodplain as an open park. In the Silver Creek tank-car spill, a human-made freight accident poisoned well water, pushing residents to relocate until clean piped water made homes livable again. Analyzing both how a catastrophe damages a settlement and how people adapt or move helps communities plan more resilient towns.",
    guided: {
      prompt: "Compare Case A and Case B in the Two Catastrophe Case Files. How does the Silver Creek tank-car spill differ in origin from the Cedar Flats flood?",
      choices: [
        "Silver Creek was a natural weather event caused by spring rain, while Cedar Flats was a railroad equipment malfunction",
        "Silver Creek was a technological catastrophe triggered by a human-made freight derailment, while Cedar Flats was a natural river flood",
        "Both catastrophes were natural storms because both happened beside flowing creeks",
      ],
      correct: 1,
      hint: "Ask whether each event began in Earth's natural weather/geology or in human-built machinery and transport systems.",
    },
    practice: {
      prompt: "After a major coastal earthquake cracked unreinforced brick apartments and broke underground gas mains in Bayview Town, 400 residents could not safely return to damaged blocks. Which response shows a realistic rebuilding and settlement adaptation after this natural catastrophe?",
      choices: [
        "Rebuilding identical brittle brick buildings on the exact fault line with no safety upgrades",
        "Declaring that earthquakes are technological accidents caused by bicycle traffic",
        "Relocating displaced families to temporary housing while rebuilding with flexible earthquake-braced frames and automatic gas shutoff valves",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Classify each catastrophic event into either a natural environmental disaster or a technological (human-system) disaster.",
      pairs: [
        ["Category 4 hurricane flooding a low-lying barrier island", "Natural environmental event"],
        ["Pipeline rupture spilling crude oil across marsh beaches", "Technological event"],
        ["Magnitude 6.8 earthquake buckling downtown bridges", "Natural environmental event"],
        ["Factory storage-tank leak releasing toxic fumes over nearby blocks", "Technological event"],
      ],
    },
    check: {
      prompt: "Look back at the Cedar Flats Flood case file. After river water submerged 90 lowland homes, why did the town both rebuild homes up on Elm Bluff AND turn the old lowland into a flood-absorbing park?",
      choices: [
        "Moving homes to higher ground protects families from future floods while the open park safely absorbs rising river water",
        "Cedar Flats residents wanted to store sunken houses underwater as fish habitats",
        "Elm Bluff had no paved roads, so building a park forced the river to stop flowing forever",
      ],
      correct: 0,
    },
    reteach:
      "When studying any disaster case, complete a three-box tracker: Box 1 (Type) — Ask 'Did nature trigger it (quake, wildfire, hurricane, flood) OR did human technology break down (oil spill, chemical leak, power-plant accident)?' Box 2 (Damage) — Name the concrete harm to homes, water, bridges, or air. Box 3 (Human Response) — Name whether people relocated temporarily, moved permanently to safer land, or rebuilt with sturdier designs like stilts, seawalls, or clean water pipes.",
    transfer: {
      setting: "Town emergency planning meeting",
      prompt: "After a summer wildfire destroys thirty wooded hillside cabins in Pine Ridge (a natural catastrophe made worse by dry winds), residents gather to decide next steps. Some families move permanently to the nearby valley town; others rebuild on Pine Ridge using metal roofs, stone siding, and wide cleared firebreaks. What does this show about how catastrophes affect settlements?",
      choices: [
        "Disasters never change where people live or how neighborhoods are designed",
        "Every single resident is legally forced to leave their state after any wildfire",
        "Catastrophes can trigger both migration to safer areas and rebuilt designs adapted to reduce future risk",
      ],
      correct: 2,
    },
    show: {
      prompt: "Read this case: 'An aging mine tailings dam burst above Copper Creek (a technological failure), sending muddy heavy-metal sludge across thirty creekside yards and closing the town's drinking well. Twenty families moved permanently to Valley View; the remaining residents rebuilt homes a half-mile uphill once clean county water lines arrived.' Which analysis is complete and accurate?",
      choices: [
        "It was a technological event that contaminated yards and water, leading some families to migrate away and others to rebuild uphill with clean piped water",
        "It was a natural hurricane that improved creekside gardening soil so families built closer to the mud",
        "It was a technological event that caused zero damage because county water lines were already built on every roof",
      ],
      correct: 0,
      rubric: {
        what: "analyzing how natural and technological catastrophes damage settlements and trigger relocation or safer rebuilding",
        notYet: "Confuses natural and technological events or omits how the catastrophe altered where or how people lived afterward.",
        partly: "Correctly classifies the disaster type or names one damage detail, needing a cue to connect both damage and human relocation or rebuilding.",
        yes: "Accurately distinguishes natural from technological catastrophes, names specific settlement damage, and explains resulting relocation or safer rebuilding.",
      },
    },
  },

  // =========================================================================
  // HISTORY (13 skills)
  // =========================================================================

  "c3.3.d2.his.1": {
    materials: "dated Brookside Town Square photo cards (1890, 1955, 2020), yarn timeline strip, and Change-vs-Continuity markers",
    stimulus:
      "Brookside Town Square Timeline Cards\n• Card A (1890): Dirt Main Street, horse hitching posts, red brick courthouse holding town council meetings, Saturday Farmers Market tents on the square.\n• Card B (1955): Paved asphalt Main Street, city buses replacing streetcars, red brick courthouse still hosting council meetings, Saturday Farmers Market still operating.\n• Card C (2020): Protected bike lanes and solar streetlights along Main Street, restored red brick courthouse still serving as civic hall, Saturday Farmers Market celebrating its 130th year.",
    teach:
      "Historians study timelines not only to put events in chronological order from earliest to most recent, but also to spot two patterns side by side: change (what became different) and continuity (what stayed steady across decades). On the Brookside Town Square cards, ordering 1890 → 1955 → 2020 shows clear transportation change: dirt horse roads gave way to paved bus lanes and later protected bike lanes with solar lights. Yet look closely for continuity: across all 130 years, the red brick courthouse still anchors civic meetings and neighbors still gather at the Saturday Farmers Market. Naming both change and continuity tells a truer story of a community's past.",
    guided: {
      prompt: "Place the Brookside Town Square cards in chronological order (1890, 1955, 2020). Which feature represents continuity—something that stayed the same across all three eras?",
      choices: [
        "Horse hitching posts lining an unpaved dirt street every Saturday",
        "Solar streetlights shining down onto protected bicycle lanes",
        "The red brick courthouse hosting civic meetings and the weekly Saturday Farmers Market",
      ],
      correct: 2,
      hint: "Check every card—1890, 1955, and 2020—for community traditions or landmarks that appear on all three.",
    },
    practice: {
      prompt: "A third-grade class arranges three dated snapshots of Oak Harbor School: 1915 (coal stove, slate chalkboards, annual autumn harvest picnic on the lawn), 1970 (electric heaters, green chalkboards, annual autumn harvest picnic on the lawn), and 2024 (heat-pump climate control, digital smartboards, annual autumn harvest picnic on the lawn). Which statement accurately describes one dated change and one continuity?",
      choices: [
        "Classroom heating and boards changed from coal stoves and slates in 1915 to smartboards by 2024, while the autumn harvest picnic stayed a steady tradition",
        "Everything stayed frozen since 1915 because students still bring coal shovels to heat the smartboards",
        "Nothing stayed the same across the three dates because the school canceled the autumn picnic in 1970",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each observation from Brookside's 1890–2020 timeline into either a change over time or a continuity over time.",
      pairs: [
        ["Dirt road with hitching posts shifting to asphalt and bike lanes", "Change over time"],
        ["Red brick courthouse serving as the town meeting hall in every era", "Continuity over time"],
        ["Oil street lanterns replaced by electric and then solar streetlights", "Change over time"],
        ["Local growers selling produce at the Saturday square market since 1890", "Continuity over time"],
      ],
    },
    check: {
      prompt: "Four shuffled town notes read: (W) 1998 — Town opens public fiber-optic computer lab in library; (X) 1904 — First wooden library cabin opens with 400 books; (Y) 1952 — Brick wing added to library with children's reading room; (Z) 2023 — Library adds solar roof while continuing free Saturday story hours started in 1904. What is the correct chronological order?",
      choices: [
        "W (1998) → X (1904) → Y (1952) → Z (2023)",
        "X (1904) → Y (1952) → W (1998) → Z (2023)",
        "Z (2023) → W (1998) → Y (1952) → X (1904)",
      ],
      correct: 1,
    },
    reteach:
      "Lay your dated cards along a yarn strip from the smallest year on the left to the largest year on the right—just like a number line! Now run two fingers down every card together. Put a green star sticker on anything that appears on EVERY card—that is continuity (what endured). Put an orange arrow sticker between two cards wherever something new replaced something old—that is change, and the date on the newer card tells you roughly when the shift happened.",
    transfer: {
      setting: "Family photo album timeline",
      prompt: "Mia lines up three photos of her neighborhood park: 1938 (wooden seesaws, dirt path, stone fountain in center), 1982 (metal slide, paved walking loop, same stone fountain), and 2025 (wheelchair-accessible rubber playground, paved loop, same stone fountain). How should Mia explain both change and continuity at her class showcase?",
      choices: [
        "Say the park never changed at all because the stone fountain is still standing in 2025",
        "Explain that playground equipment and paths became safer and accessible between 1938 and 2025, while the central stone fountain remained a continuity across all three dates",
        "Put 2025 before 1938 so the newest wheelchair-accessible playground sits at the beginning of history",
      ],
      correct: 1,
    },
    show: {
      prompt: "Study three dated harbor records for Pineport: 1885 (wooden sailing schooners unload lumber at Pier 1; annual July boat parade begins); 1948 (diesel freighters unload lumber at concrete Pier 1; annual July boat parade continues); 2019 (electric passenger ferries dock at restored Pier 1; annual July boat parade welcomes 5,000 spectators). Which summary accurately captures order, change, and continuity?",
      choices: [
        "In 2019 → 1948 → 1885 order, boats shifted from ferries back to sailing schooners while the parade stopped",
        "From 1885 to 2019, Pineport changed its parade month every decade and kept wooden sailing schooners as its only vessels",
        "Ordered 1885 → 1948 → 2019, vessels shifted from wooden schooners to diesel freighters to electric ferries, while Pier 1's waterfront role and the July boat parade stayed continuous",
      ],
      correct: 2,
      rubric: {
        what: "ordering dated community events chronologically and distinguishing what changed from what stayed continuous over time",
        notYet: "Places dates out of chronological order or names only changes without identifying anything that remained continuous across eras.",
        partly: "Orders cards accurately and spots one change, needing a prompt to identify a continuity spanning all time periods or note when a change occurred.",
        yes: "Orders dated records accurately from earliest to latest, describes specific changes with approximate timing, and identifies clear continuities across eras.",
      },
    },
  },

  "c3.3.d2.his.10": {
    materials: "paired 1912 Cedar Valley Bridge source cards, Venn diagram mat, and source-comparison highlighters",
    stimulus:
      "Opening of the Cedar Valley Bridge — Two Sources\n• Source A (City Engineer's Ledger, June 1912): 'Bridge completed June 14, 1912. Used 420 tons of steel beams and 16 stone piers. Total construction cost: $18,000. Load tested with two steam rollers.'\n• Source B (Diary of 10-year-old Clara Morales, June 14, 1912): 'Today our new bridge finally opened! A brass band played marches while Mayor Lin snipped a red silk ribbon. My brother and I rode Papa's apple wagon across first and waved to boats below.'",
    teach:
      "Rarely does one single historical source tell the entire story of a past event. Comparing two sources side by side lets us build a much fuller picture by sorting facts into three spaces: details found ONLY in Source A, details found ONLY in Source B, and shared details confirmed by BOTH. On the Cedar Valley Bridge cards, both sources agree that the bridge opened on June 14, 1912. Yet only the Engineer's Ledger gives exact building figures—420 tons of steel and $18,000 cost—while only Clara's diary captures the brass band, silk ribbon, and excitement of crossing by wagon. Matching your research question to the right source saves time and builds sharper answers.",
    guided: {
      prompt: "Compare Source A and Source B about the Cedar Valley Bridge. Which fact appears in BOTH sources, and which fact appears ONLY in Clara's diary?",
      choices: [
        "Both confirm the bridge opened on June 14, 1912; only Clara's diary mentions the brass band and Mayor Lin snipping a red silk ribbon",
        "Both list the $18,000 construction cost; only Clara's diary mentions the two steam rollers",
        "Both describe Papa's apple wagon; only the Engineer's Ledger describes the red silk ribbon",
      ],
      correct: 0,
      hint: "Check the date line in both sources, then scan Clara's entry for celebration details absent from the ledger.",
    },
    practice: {
      prompt: "A classmate asks: 'How much money did the town spend to build the Cedar Valley Bridge, and how heavy was the steel used?' Which source from our pair answers this question better, and why?",
      choices: [
        "Source B (Clara's diary), because Clara stood near Mayor Lin during the ribbon cutting",
        "Source A (City Engineer's Ledger), because it specifically records the $18,000 budget and 420 tons of steel beams",
        "Neither source works because both documents were written a hundred years after the opening",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each detail about the 1912 Cedar Valley Bridge into Source A only, Source B only, or Both sources.",
      pairs: [
        ["The bridge officially opened on June 14, 1912", "Found in both Source A and Source B"],
        ["Construction required 420 tons of steel and 16 stone piers", "Found only in Source A (Engineer's Ledger)"],
        ["A brass band played while families crossed in an apple wagon", "Found only in Source B (Clara's Diary)"],
        ["Two steam rollers tested the bridge's weight capacity", "Found only in Source A (Engineer's Ledger)"],
      ],
    },
    check: {
      prompt: "Now look at two sources on the 1929 County Fair: Source 1 (Fairground Ticket Receipt: 'Admission 10 cents; 3,200 tickets sold Saturday, Sept. 7, 1929') and Source 2 (Grandfather's Letter: 'Sept. 7, 1929—Our neighbor's pumpkin won blue ribbon and we stayed until fireworks lit the Ferris wheel!'). Which question does Source 2 answer that Source 1 leaves out?",
      choices: [
        "How many total tickets were sold at the fairground gate on Saturday",
        "What the admission price in cents was for a single visitor",
        "What memorable exhibits and evening sights fairgoers enjoyed inside the grounds",
      ],
      correct: 2,
    },
    reteach:
      "Draw two overlapping circles—a Venn diagram—labeled Source A on the left and Source B on the right. Read Source A sentence by sentence: if a fact also shows up in Source B, write it in the middle overlap; if it appears only in A, put it on the left. Do the same for Source B on the right. Now when a teacher asks a specific question—like cost, feelings, music, or weather—glance straight at the circle holding that clue and explain why that source fits best.",
    transfer: {
      setting: "School centennial display",
      prompt: "Preparing a display on your school's 1954 playground opening, you hold two sources: a School Board Invoice listing 4 steel swings ($320) and 20 tons of pea gravel, and a 1954 Student Newspaper clipping describing fourth-graders cheering as the principal took the first turn down the tall slide. If a visitor asks 'How did students feel on opening day?', which source should you point them to?",
      choices: [
        "The 1954 Student Newspaper clipping, because it captures students' reactions and celebration details absent from the cost invoice",
        "The School Board Invoice, because the $320 swing price explains why fourth-graders cheered",
        "Neither source, because invoices and student newspapers never describe real school events",
      ],
      correct: 0,
    },
    show: {
      prompt: "Compare two sources about the 1899 Harbor Lighthouse lighting: Source X (Coast Guard Log, Oct. 3, 1899: 'Oil wick lit at 6:15 PM; Fresnel lens visible 14 miles at sea; 2 keepers assigned') and Source Y (Fisherman's Postcard, Oct. 3, 1899: 'Saw the bright new beam from our cod boat tonight—my crew clapped with relief in the thick fog!'). Which comparison accurately captures unique and shared facts plus source choice?",
      choices: [
        "Only Source Y mentions Oct. 3, 1899, while Source X is the better source for how fishermen felt in the fog",
        "Both confirm the lighthouse lit on Oct. 3, 1899; only Source X gives visibility distance and staffing, only Source Y shares the crew's relief, and Source X better answers technical lighting specs",
        "Both sources give identical technical lens measurements and leave out any human reactions",
      ],
      correct: 1,
      rubric: {
        what: "comparing two historical sources to identify shared facts, unique details in each, and which source best answers a specific question",
        notYet: "Summarizes only one source or treats both sources as saying the exact same facts without noting what each adds or omits.",
        partly: "Identifies one unique detail or one shared fact, needing support to justify which source better fits a target question.",
        yes: "Accurately identifies facts unique to Source A, unique to Source B, and shared by both, and justifies which source answers a specific question.",
      },
    },
  },

  "c3.3.d2.his.11": {
    materials: "historical poster, letter, and ad cards, Audience-and-Purpose clue detective mat, and highlighter tape",
    stimulus:
      "1918 Community Flyer — Elm Ward\n'NEIGHBORS OF ELM WARD! Turn your sunny back lot into crisp carrots, pole beans, and squash! Pick up FREE seed packets Saturday at 9:00 AM at School #4. Sign the garden pledge today and help keep every table in town well fed this summer!'",
    teach:
      "Every historical source was created by someone FOR a particular audience and FOR a clear purpose—such as to inform, to persuade, to sell a product, or to record personal memories. We do not have to guess wildly; we hunt for textual clues right inside the source itself. Look at the 1918 Community Flyer: the opening call 'NEIGHBORS OF ELM WARD!' and the phrase 'Turn your sunny back lot' prove its intended audience is local Elm Ward residents with yard space. Meanwhile, action verbs like 'Sign the garden pledge today' and 'FREE seed packets' show its purpose is to persuade families to plant wartime victory gardens.",
    guided: {
      prompt: "Read the 1918 Community Flyer closely. Who was the intended audience, and which exact clue inside the flyer proves it?",
      choices: [
        "Overseas ocean captains, shown by the words '9:00 AM'",
        "Local Elm Ward residents with yard space, shown by 'NEIGHBORS OF ELM WARD!' and 'your sunny back lot'",
        "Wholesale tractor factories in another state, shown by the words 'crisp carrots'",
      ],
      correct: 1,
      hint: "Look at who the flyer greets in the very first line and what property it asks them to use.",
    },
    practice: {
      prompt: "Examine this 1909 newspaper box: 'TRY DR. HARPER'S PEPPERMINT TOOTH POWDER! Sparkling teeth in one week! Only 15 cents a tin at Maple Pharmacy—buy two tins today and receive a free cedar toothbrush!' What is the primary purpose of this source, and what clue signals it?",
      choices: [
        "To record a private diary memory, signaled by the word 'week'",
        "To inform city lawmakers about street repairs, signaled by 'Maple Pharmacy'",
        "To sell a commercial product to shoppers, signaled by the 15-cent price, promotional promise, and 'buy two tins today'",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each short historical source excerpt to its primary purpose (inform, persuade, sell, or share personal news).",
      pairs: [
        ["'Train #4 departs Oak Station daily at 7:15 AM and arrives at River City at 8:40 AM.'", "To inform travelers of a schedule"],
        ["'Vote YES Tuesday for a clean public park—our children deserve safe green grass!'", "To persuade voters to support a measure"],
        ["'Finest wool winter coats—$4.50 while supplies last at Grant's Dry Goods!'", "To sell merchandise to shoppers"],
        ["'Dear Aunt Bea, Our baby calf was born at dawn and already wobbled across the barn!'", "To share personal family news"],
      ],
    },
    check: {
      prompt: "A 1924 printed card reads: 'RULES FOR THIRD-GRADE BORROWERS: Wash hands before turning pages. Return all books within 14 days. Place bookmarks gently—never fold corners! —Miss Alvarez, Children's Desk.' Who is the intended audience, and what is the card's purpose?",
      choices: [
        "Audience: young library borrowers; Purpose: to inform and guide children on caring for borrowed books",
        "Audience: paper-mill owners; Purpose: to sell folding machines to bookstores",
        "Audience: Miss Alvarez's grandmother; Purpose: to share family summer travel plans",
      ],
      correct: 0,
    },
    reteach:
      "Be a source detective with two spotlight questions. Spotlight 1 (Audience — WHO?): Check the greeting, pronouns, and places mentioned—does it say 'Dear Sister,' 'Voters of Ward 2,' 'Shoppers,' or 'Young Readers'? Spotlight 2 (Purpose — WHY?): Check the action it asks for. Prices and bargains mean SELL; strong arguments and calls to sign or vote mean PERSUADE; plain dates, rules, or timetables mean INFORM. Always quote one exact phrase from the source to back your deduction.",
    transfer: {
      setting: "Museum archive sorting table",
      prompt: "An archivist hands you a 1936 pamphlet titled 'Farmers of Valley County: Stop Dust Storms With Shelterbelt Trees!' Inside, diagrams show how rows of elm trees block wind, and the final line urges: 'Apply for free saplings at the county office before April 10.' Who was the intended audience, and what was the pamphlet's purpose?",
      choices: [
        "Audience: city apartment renters; Purpose: to sell decorative indoor houseplants",
        "Audience: train conductors; Purpose: to inform riders of April departure times",
        "Audience: Valley County farmers; Purpose: to persuade them to plant windbreak tree rows to protect soil",
      ],
      correct: 2,
    },
    show: {
      prompt: "Review three short 1915 artifacts: (1) A railroad timetable listing arrival minutes for six towns; (2) A soap wrapper shouting 'Brite-Suds melts dirt effortlessly—5 cents a bar!'; (3) A handbill saying 'Citizens of Pineville: Sign our petition tonight to build a crosswalk by Oak School!' Which labeling accurately identifies the purpose of all three?",
      choices: [
        "(1) Inform, (2) Sell, (3) Persuade—each backed by timetable data, pricing/claims, and a petition call",
        "(1) Persuade, (2) Inform, (3) Sell—because all printed papers aim to advertise trains",
        "(1) Sell, (2) Persuade, (3) Inform—because petitions never try to change people's actions",
      ],
      correct: 0,
      rubric: {
        what: "inferring a historical source's intended audience and purpose using direct clues inside the source",
        notYet: "Guesses an audience or purpose that contradicts the text or gives no textual clue from the source itself.",
        partly: "Correctly names either the audience or the purpose, needing a prompt to quote a supporting clue or classify across all three source types.",
        yes: "Accurately infers intended audience and classifies purpose (inform, persuade, sell) while citing specific phrases from inside each source.",
      },
    },
  },

  "c3.3.d2.his.12": {
    materials: "paired 1934 School Recess Debate sources, Question-Stems mat, and Missing-Source detective cards",
    stimulus:
      "1934 Oak Street School Recess Debate\n• Source A (Principal's Bulletin, Oct. 1934): 'Students enjoy the crisp new gravel play yard and return to class with tidy shoes after autumn showers.'\n• Source B (Fourth-Grade Student Petition, Oct. 1934): 'Loose sharp gravel scrapes our knees when we play tag; 48 students ask to bring back our grassy field!'",
    teach:
      "When historians place two or more sources side by side, good questions jump straight off the page. One powerful type of question highlights disagreement between sources—for example, comparing the 1934 Principal's Bulletin and the Student Petition leads us to ask: 'Did students truly enjoy the new gravel yard, or did they dislike it?' A second powerful type of question spots a gap that NEITHER source answers—such as 'How much money did the school board pay to spread the gravel?' Once you spot an open question, you can decide which additional source, like a school-district contractor receipt or nurse's first-aid log, would help settle it.",
    guided: {
      prompt: "Examine both sources from the 1934 Oak Street School Recess Debate. Which question do Source A and Source B answer in OPPOSITE ways?",
      choices: [
        "What month and year was the new gravel play yard discussed?",
        "How many classrooms stood on the second floor of Oak Street School?",
        "Did Oak Street students actually enjoy playing on the new gravel yard?",
      ],
      correct: 2,
      hint: "Look for a topic where the principal claims one thing and the 48 students claim the exact opposite.",
    },
    practice: {
      prompt: "Still using the 1934 Oak Street School Recess Debate sources, a student asks: 'How many skinned knees did the school nurse actually treat in October 1934 compared with October 1933?' Why is this a strong open question across the source set, and what new source could settle it?",
      choices: [
        "Neither source gives injury counts, and checking the school nurse's 1933–1934 first-aid logbook could settle it",
        "Source A already lists every single bandage used in 1933, so no additional source is needed",
        "Only a 1934 town map of grocery stores could tell how many knees were scraped at recess",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each open question left unanswered by two recess-debate sources to the additional historical source most likely to settle it.",
      pairs: [
        ["How much did the district spend to install the gravel yard?", "School board budget ledger or contractor invoice"],
        ["Did scraped-knee visits rise after the gravel arrived?", "School nurse's daily first-aid logbook"],
        ["Did the school board later vote to replant grass?", "November 1934 school board meeting minutes"],
        ["What did parents think about muddy shoes vs. scraped knees?", "PTA meeting letters or parent survey cards"],
      ],
    },
    check: {
      prompt: "Two 1898 sources describe a town streetcar line: Source 1 (Streetcar Company Flyer) says 'Riders reach downtown smoothly in ten pleasant minutes!'; Source 2 (Merchant's Letter) says 'The noisy streetcar bells scare delivery horses and jam Main Street!' Which question is left UNANSWERED by BOTH sources?",
      choices: [
        "Whether the streetcar company viewed the line positively or negatively",
        "How many total passengers bought streetcar tickets during its first full year",
        "Whether the merchant worried about delivery horses on Main Street",
      ],
      correct: 1,
    },
    reteach:
      "Lay two sources next to each other and ask two detective questions. Question 1 (The Clash): 'Where do these two voices bump heads?' Turn that clash into a question starting with 'Did...' or 'Why did...' Question 2 (The Blank Space): 'What important fact did BOTH writers leave out?' Turn that blank space into an open question, then brainstorm one real record—a budget sheet, attendance log, map, or photograph—that would hold the missing proof.",
    transfer: {
      setting: "Local park history project",
      prompt: "For a project on the 1972 Cedar Creek Swimming Pool, you read a Parks Brochure calling the pool 'a quiet, uncrowded oasis' and a 1972 teenager's postcard complaining 'we waited forty minutes just to jump off the diving board!' Which pair shows (1) a clash question and (2) an additional source that could check crowding objectively?",
      choices: [
        "Clash question: 'What color was the diving board?' Additional source: a 1972 cookbook",
        "Clash question: 'Was Cedar Creek Pool actually uncrowded or packed with swimmers?' Additional source: daily pool attendance gate logs from summer 1972",
        "Clash question: 'What year was the brochure printed?' Additional source: an atlas of ocean tides",
      ],
      correct: 1,
    },
    show: {
      prompt: "Two 1910 sources discuss a new factory whistle in Riverbend: Source 1 (Factory Manager's Memo) says 'The 6:00 AM whistle helps workers arrive promptly and keeps the whole town organized'; Source 2 (Neighbor's Editorial) says 'The shrieking dawn whistle wakes babies across six blocks!' Which response identifies one clash question, one unanswered question, and the right source to settle the unanswered question?",
      choices: [
        "Clash: 'What time did the whistle blow?' Unanswered: 'Did the manager like the whistle?' Settling source: a 2020 phone book",
        "Both sources agree completely about the whistle, so historians have no questions left to investigate",
        "Clash: 'Did Riverbend residents see the whistle as helpful or disruptive?' Unanswered: 'Did the town council restrict morning whistle hours?' Settling source: 1910 town council ordinance minutes",
      ],
      correct: 2,
      rubric: {
        what: "generating questions that probe disagreements and gaps across multiple historical sources and identifying additional sources to settle open questions",
        notYet: "Asks only a simple recall question answered by a single word or cannot suggest a fitting additional source for an open gap.",
        partly: "Identifies either a disagreement or a missing fact across sources, needing a prompt to pair both with a realistic follow-up source.",
        yes: "Generates focused questions about both source disagreements and shared gaps, and names an appropriate additional source to settle the open question.",
      },
    },
  },

  "c3.3.d2.his.13": {
    materials: "five-point usefulness checklist cards (Maker, Date, Origin, Audience, Purpose) and paired Oregon Trail source slips",
    stimulus:
      "Research Question: 'What daily chores did children do on Oregon Trail wagon trains in 1848?'\n• Source 1: Trail diary written in June 1848 along the Platte River by 11-year-old Hannah Reed for her grandmother back in Ohio, describing gathering firewood, watching younger brothers, and churning butter.\n• Source 2: Color tourist pamphlet printed in 1995 by Sunset Souvenir Museum in Portland to attract highway visitors to its gift shop and covered-wagon photo booth.",
    teach:
      "Not every source that mentions your topic is equally useful for answering a specific historical question. Historians test every source with a five-point usefulness checklist: Maker (who created it?), Date (when?), Origin (where?), Audience (for whom?), and Purpose (why?). Look at our research question about children's daily chores on 1848 Oregon Trail wagon trains. Source 1 scores high on every checklist line: its maker was an 11-year-old actually on the trail, its date is 1848, its origin is the Platte River trail, and its purpose was recording honest daily life for her grandmother. Source 2 was printed 147 years later by a souvenir shop to attract tourists—useful for planning a 1995 museum visit, yet far weaker for 1848 children's chores.",
    guided: {
      prompt: "Check the five-point usefulness checklist for our research question on 1848 Oregon Trail children's chores. Why does Source 1 (Hannah Reed's 1848 diary) rank higher than Source 2 (1995 souvenir pamphlet)?",
      choices: [
        "Its maker was an 11-year-old eyewitness on the trail in 1848 recording real chores for her grandmother, whereas Source 2 was created 147 years later to sell tourist visits",
        "Source 1 has brighter glossy photographs of gift-shop souvenirs than Source 2",
        "Source 2 was written in Ohio while Source 1 was printed by a highway department in 1995",
      ],
      correct: 0,
      hint: "Compare the maker, date, origin, and purpose of Hannah's diary against the 1995 souvenir pamphlet.",
    },
    practice: {
      prompt: "Now suppose your research question CHANGES to: 'How did Oregon museums advertise historic trail exhibits to road-trip tourists in the 1990s?' How does the usefulness verdict on Source 2 (the 1995 Sunset Souvenir Museum pamphlet) change?",
      choices: [
        "Source 2 stays completely useless for every historical question ever asked",
        "Source 2 becomes highly useful because its 1995 date, museum maker, and tourist-advertising purpose match the new question directly",
        "Hannah Reed's 1848 diary becomes the best source for 1990s highway advertising",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each item on the five-point source usefulness checklist to the exact detective question it asks.",
      pairs: [
        ["Maker", "Who created this source, and were they close to the event?"],
        ["Date", "Was it produced at the time of the event or decades later?"],
        ["Origin", "Where was the source written, drawn, or published?"],
        ["Audience & Purpose", "Who was meant to see it, and was it made to record, persuade, or sell?"],
      ],
    },
    check: {
      prompt: "Research Question: 'What foods were served at the 1904 St. Louis World's Fair?' Compare Source A (an original 1904 paper menu printed at a St. Louis Fair pavilion for fairgoers) and Source B (a 2018 mystery novel set loosely at the fair written to entertain young readers). Which ranking and defense uses checklist evidence best?",
      choices: [
        "Rank Source B higher because 2018 books have more exciting mystery chapters than menus",
        "Rank both sources equal because both mention the city of St. Louis on the cover",
        "Rank Source A higher because its 1904 date, fairground origin, and informational menu purpose directly document real foods served there, while Source B is later fiction made to entertain",
      ],
      correct: 2,
    },
    reteach:
      "Remember the golden rule of source usefulness: a source is never just 'good' or 'bad' in a vacuum—it is useful FOR A SPECIFIC QUESTION! Run the five-finger check on one hand: Thumb = Maker, Pointer = Date, Middle = Origin, Ring = Audience, Pinky = Purpose. Hold those five answers up beside your question. When Maker, Date, Origin, and Purpose line up closely with what you want to find out, give the source top rank and cite two fingers from your hand to explain why.",
    transfer: {
      setting: "Town library research desk",
      prompt: "You are researching: 'How did local residents react on the day the 1969 Apollo 11 Moon landing aired on television?' Which of these two sources ranks higher using Maker, Date, Origin, Audience, and Purpose?",
      choices: [
        "A July 21, 1969 hometown newspaper article quoting six neighbors who watched together at the firehouse, because its date, local origin, and reporting purpose directly capture community reactions",
        "A 2024 toy-store catalog selling plastic rocket kits to birthday shoppers, because it includes glossy pictures of astronauts",
        "A 1951 science textbook published eighteen years before Apollo 11, because textbooks always rank above newspapers",
      ],
      correct: 0,
    },
    show: {
      prompt: "Research Question: 'What tools did shipbuilders use at Mystic Seaport in 1875?' Compare Source Alpha (an 1875 shipyard tool inventory ledger written in Mystic by the head carpenter to track workshop gear) with Source Beta (a 1988 travel magazine ad encouraging families to book harbor cruises). Which verdict best defends the ranking with checklist entries?",
      choices: [
        "Source Beta ranks first because 1988 magazine ads are easier to find online than handwritten ledgers",
        "Source Alpha ranks first because its 1875 date, Mystic shipyard origin, carpenter maker, and practical tracking purpose directly verify tools used, whereas Source Beta was made 113 years later to sell tourist cruises",
        "Neither source can be judged because a usefulness checklist only looks at how long a document is",
      ],
      correct: 1,
      rubric: {
        what: "applying maker, date, origin, audience, and purpose to evaluate and rank sources' usefulness for a specific historical question",
        notYet: "Picks a source by length, neatness, or topic keyword alone without citing maker, date, origin, audience, or purpose.",
        partly: "Ranks the stronger source accurately and cites one checklist clue such as date, needing support to weigh purpose or audience against the question.",
        yes: "Evaluates sources using maker, date, origin, audience, and purpose and clearly defends rankings for a specific historical inquiry.",
      },
    },
  },

  "c3.3.d2.his.14": {
    materials: "Cause-Event-Effect arrow mats, Pine Grove 1882 source excerpts, and Likely-vs-Just-Possible sorting tokens",
    stimulus:
      "Pine Grove 1882 Railroad Station Source Notes\n• 1880 Farmers' Petition: 'Hauling apple barrels over twenty miles of muddy wagon roads spoils half our harvest before reaching city markets.'\n• 1881 Rail Surveyor's Report: 'Pine Grove sits on a flat valley floor requiring zero mountain tunnels.'\n• 1884 County Directory: 'Two years after the Pine Grove station opened in 1882, three apple-packing sheds, a boarding hotel, and a box factory opened beside the depot.'",
    teach:
      "History is woven together by chains of cause and effect, yet historians stay careful and speak of 'probable' causes and 'probable' effects backed by real source evidence rather than wild guesses. Look at the 1882 opening of Pine Grove's railroad station. The 1880 Farmers' Petition and 1881 Rail Surveyor's Report document two likely causes: orchard growers urgently needed reliable shipping and the flat valley made track-laying practical. Then the 1884 County Directory shows probable effects that followed—three new apple-packing sheds, a hotel, and a box factory clustered by the tracks. By contrast, guessing 'maybe the rail president loved red apples' is only 'just possible' because no source supports it.",
    guided: {
      prompt: "Use the Pine Grove 1882 Railroad Station Source Notes to fill a Cause → Event → Effect organizer. Which pair correctly names one probable cause and one probable effect backed by the sources?",
      choices: [
        "Cause: three apple-packing sheds opened in 1884; Effect: farmers wrote a petition in 1880",
        "Cause: flat valley ground and farmers needing reliable shipping; Effect: three packing sheds, a hotel, and a box factory opened near the depot",
        "Cause: the station opened in 1882; Effect: muddy wagon roads were paved with solid marble in 1880",
      ],
      correct: 1,
      hint: "Causes happen BEFORE the 1882 station opens (1880–1881 notes), and effects happen AFTER it opens (1884 directory).",
    },
    practice: {
      prompt: "Review these two proposed causes for why the railroad chose Pine Grove in 1882: Proposal 1 — 'Pine Grove offered a flat valley floor that needed no costly mountain tunnels.' Proposal 2 — 'The mayor probably wore a lucky brass pocket watch during the meeting.' How should a historian label these two proposals?",
      choices: [
        "Both proposals are equally likely causes because pocket watches were common in 1882",
        "Proposal 2 is a likely cause while Proposal 1 is just possible because tunnels never cost extra money",
        "Proposal 1 is a likely cause directly backed by the surveyor's report, while Proposal 2 is only just possible with no source evidence",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each historical detail from a 1905 town streetcar opening into Probable Cause, Probable Effect, or Just-Possible Guess.",
      pairs: [
        ["1903 commuter petition noting horse-drawn buses jammed Main Street daily", "Probable cause (backed by source)"],
        ["1907 census showing 200 new homes built along the eastern streetcar stop", "Probable effect (backed by source)"],
        ["Perhaps the streetcar engineer liked painting trolley roofs canary yellow", "Just-possible guess (no source support)"],
        ["1904 town bond vote approving $15,000 for electric rail wires", "Probable cause (backed by source)"],
      ],
    },
    check: {
      prompt: "Event: In 1936, Oak Valley built a stone floodwall along Clear Creek. A 1935 town newspaper recorded three spring floods submerging downtown shops, and a 1939 business ledger showed two new bakeries opening on lower Creek Street without water damage. Which statement accurately separates cause from effect?",
      choices: [
        "Repeated 1935 shop floods were a probable cause for building the floodwall, and drier lower streets encouraging two new bakeries in 1939 were a probable effect",
        "Opening two new bakeries in 1939 caused the 1935 spring floods along Clear Creek",
        "Building the stone floodwall in 1936 happened after 1939 so bakers could admire the wet creek",
      ],
      correct: 0,
    },
    reteach:
      "Lay three colored boxes in a left-to-right row on your desk: Yellow (CAUSE — before the event), Blue (EVENT — in the center), and Green (EFFECT — after the event). First check the dates: a cause must happen BEFORE the event, and an effect must happen AFTER it. Second, check the proof: if a real source connects the item directly to the event, stamp it 'Likely.' If someone is only speculating without a single source clue, set it in a separate tray marked 'Just Possible.'",
    transfer: {
      setting: "School museum timeline wall",
      prompt: "In 1920, Harbor City opened its first free public high school. Sources show: (1) 1918 factory and office employers reported needing more trained bookkeepers; (2) 1919 parent petitions requested local classes so teens did not have to board trains to another county; (3) by 1924, local graduation rates tripled and downtown shops hired twenty graduates. Which summary distinguishes causes, effects, and a just-possible idea?",
      choices: [
        "Tripling graduation rates in 1924 caused parents to sign petitions back in 1919",
        "Saying 'the school builder favored red brick' is the strongest proven cause of the 1920 opening",
        "Employer demand and 1919 parent petitions are probable causes, tripled graduations and local hires by 1924 are probable effects, and guessing the architect's favorite brick color is just possible",
      ],
      correct: 2,
    },
    show: {
      prompt: "Event: The 1894 Bicycle Boom in Maple City. Source clues: (A) Inventors introduced pneumatic air-filled rubber tires and chain-driven safety bicycles in 1890; (B) By 1896, Maple City opened four bicycle repair shops, formed a women's cycling club, and paved five miles of smooth gravel paths; (C) A student guesses 'maybe Maple City people just got tired of walking dogs.' Which analysis is historically sound?",
      choices: [
        "Safer rubber-tired bicycles in 1890 are a probable cause, new repair shops and paved paths by 1896 are probable effects, and the dog-walking guess is just possible without evidence",
        "Forming a women's cycling club in 1896 caused inventors to build pneumatic tires back in 1890",
        "The dog-walking guess is the most likely cause because bicycles cannot be ridden past pet dogs",
      ],
      correct: 0,
      rubric: {
        what: "identifying source-backed probable causes and effects of historical events and separating likely causes from unsupported possibilities",
        notYet: "Reverses causes and effects across time or treats unsupported guesses as equally likely to source-backed causes.",
        partly: "Places one cause and one effect in order, needing a cue to tie each to a source detail or distinguish likely from just-possible ideas.",
        yes: "Accurately organizes source-backed probable causes and effects around an event and clearly justifies why evidence-backed causes outrank just-possible guesses.",
      },
    },
  },

  "c3.3.d2.his.16": {
    materials: "Oakridge 1906 Library source strips, Claim-and-Evidence bridge mat, and red cross-out chips",
    stimulus:
      "Sources on the 1906 Oakridge Public Library Opening\n• Source 1 (Library Borrowing Log, May 1906): '640 books checked out in our first 30 days; 180 borrower cards issued to children ages 7–12.'\n• Source 2 (Oakridge Gazette, May 2, 1906): 'Families lined Elm Street before the oak doors unlocked at nine, and every evening reading table stayed filled until closing.'\n• Source 3 (Town Paint Receipt, April 1906): 'Purchased four gallons of pale gray porch paint for the west railing.'",
    teach:
      "A historical claim is an arguable, one-sentence conclusion about the past—and it only stands up when solid source evidence holds it from underneath. Study our sources on the 1906 Oakridge Public Library Opening. Suppose we make the claim: 'Oakridge residents welcomed the new public library eagerly in May 1906.' Source 1 backs that claim with numbers (640 books borrowed and 180 kids' cards in month one), and Source 2 backs it with eyewitness detail (lines down Elm Street and packed evening tables). Meanwhile, we must reject Source 3—the gray porch paint receipt—not because it is false, but because railing color does not prove whether residents welcomed the library.",
    guided: {
      prompt: "Claim: 'Oakridge residents welcomed the new public library enthusiastically in May 1906.' Which detail from our stimulus should you REJECT as evidence for this claim, and why?",
      choices: [
        "Source 1's count of 640 books borrowed, because book totals never show whether people used a library",
        "Source 2's report of families lining Elm Street, because waiting outside shows dislike of books",
        "Source 3's pale gray porch paint receipt, because railing paint color does not show how residents responded to the library",
      ],
      correct: 2,
      hint: "Even a true historical fact does not work as evidence unless it directly proves the claim you are making.",
    },
    practice: {
      prompt: "You are building a historical claim about the 1906 Oakridge Library using Source 1 and Source 2. Which one-sentence claim is best backed by TWO specific source details?",
      choices: [
        "Children and families quickly embraced the 1906 library—shown by 180 children's cards, 640 first-month checkouts, and full evening reading tables",
        "Only adult librarians ever stepped inside the Oakridge Library during its opening month in May 1906",
        "The Oakridge Library closed after one week because residents disliked the pale gray porch railings",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Claim: 'Winter storms disrupted 1890 stagecoach mail across Pine Pass.' Sort each source detail into Supports the Claim or Does Not Support the Claim.",
      pairs: [
        ["Postmaster ledger: 'Four January mail coaches delayed by six-foot snowdrifts'", "Supports the claim"],
        ["Stage driver's diary: 'Horses could not pull through iced ruts above Pine Creek'", "Supports the claim"],
        ["Blacksmith invoice: 'Painted stagecoach wheels bright crimson in July'", "Does not support the claim"],
        ["Town Almanac: 'Maple syrup tapped in March tasted unusually sweet'", "Does not support the claim"],
      ],
    },
    check: {
      prompt: "A classmate writes the claim: 'Early electric streetlamps made Pineville's downtown busier at night in 1908.' She attaches three notes: (1) Grocer's ledger shows evening sales rose 35% after lamps turned on; (2) Newspaper reports families strolled Main Street after dusk for the first time; (3) Hardware bill says light poles were delivered on Tuesday. Which note should she drop?",
      choices: [
        "Note 1, because rising evening grocery sales contradict the idea of a busier downtown",
        "Note 3, because the weekday poles were delivered does not show whether downtown grew busier at night",
        "Note 2, because newspaper accounts of evening strollers are unrelated to nighttime activity",
      ],
      correct: 1,
    },
    reteach:
      "Think of a historical claim like a tabletop held up by sturdy wooden legs. Put your one-sentence claim on top of the mat. Then test each source strip before sliding it under the table as a leg by asking: 'Does this exact fact make my claim MORE believable?' If yes, snap it in place and tag its source! If it is merely an interesting side detail—like paint color or delivery day—push it off the mat so your claim rests only on tightly connected proof.",
    transfer: {
      setting: "Local museum exhibit caption",
      prompt: "You are writing a short plaque for a 1943 Victory Garden exhibit with the claim: 'Third-graders at River School grew significant food during the 1943 harvest.' Three archive scraps sit on your desk: (A) School garden log counting 320 pounds of tomatoes and beans harvested by Room 8; (B) Cafeteria cook's thank-you note praising third-graders' fresh salad greens; (C) Custodian's receipt for a brass flagpole hook. Which two scraps support your plaque claim?",
      choices: [
        "Scraps B and C, because a brass flagpole hook proves how heavy the tomato baskets were",
        "Scraps A and B, because harvest weight totals and the cook's note directly prove students' food production, while Scrap C is unrelated",
        "Scraps A and C, because cafeteria salads have no connection to school gardens",
      ],
      correct: 1,
    },
    show: {
      prompt: "Study three notes on the 1879 Harbor Ferry: Note 1 — Ferry Ticket Book records 1,400 weekly commuters crossing from West Island to Milltown jobs; Note 2 — Island Merchant Letter says 'Without the steam ferry, our island bakery could not ship loaves to downtown each dawn'; Note 3 — Shipyard Paint Bill lists blue anchor stencils on the cabin door. Which package pairs a strong claim, two supporting pieces of evidence, and a reasoned rejection?",
      choices: [
        "Claim: 'Nobody rode the 1879 ferry'; Evidence: Note 1 and Note 3; Reject Note 2 because bakeries never open at dawn",
        "Claim: 'Blue anchor stencils doubled ferry speed'; Evidence: Note 3 only; Reject Notes 1 and 2 as off-topic",
        "Claim: 'The 1879 steam ferry linked West Island residents and businesses closely to Milltown'; Evidence: Notes 1 and 2 (1,400 commuters and daily bread shipments); Reject Note 3 because cabin door stencils do not measure economic connection",
      ],
      correct: 2,
      rubric: {
        what: "developing a clear one-sentence claim about the past supported by two relevant source details while rejecting non-supporting details",
        notYet: "States an opinion unsupported by sources or includes unrelated facts as if they proved the historical claim.",
        partly: "Selects a fitting claim and one supporting detail, needing a prompt to add a second source detail or explain why an unrelated detail is rejected.",
        yes: "Pairs a clear historical claim with two directly relevant source details and clearly explains why an off-target detail does not support the claim.",
      },
    },
  },

  "c3.3.d2.his.17": {
    materials: "secondary history mini-passages, central-claim underline strips, and Main-Point-vs-Detail sorting cards",
    stimulus:
      "How Canals Remade Inland Towns — by Dr. Alicia Chen\n(1) Canals transformed small inland farm villages into bustling trading hubs during the 1830s. (2) Before flat-bottomed canal barges arrived, hauling a single ton of flour over rutted dirt roads cost almost as much as growing the wheat itself. (3) Once wooden locks and mule towpaths linked inland valleys to coastal rivers, boat crews moved grain, lumber, and woven cloth smoothly between farms and port cities. (4) As trade expanded, towns along the water built flour mills, barrel shops, and warehouses, tripling their populations within a decade.",
    teach:
      "When historians write books or articles—called secondary works of history—they do not just toss random dates onto a page; they organize the passage around one central claim, which is the main point they are arguing. Supporting sentences give concrete examples, costs, or statistics to prove that central claim. Read Dr. Alicia Chen's passage carefully: sentences (2), (3), and (4) supply supporting details about flour hauling costs, mule towpaths, and barrel shops. Sentence (1)—'Canals transformed small inland farm villages into bustling trading hubs during the 1830s'—is the umbrella sentence that states her central claim.",
    guided: {
      prompt: "Read Dr. Alicia Chen's secondary history passage above. Which numbered sentence best states the author's central claim?",
      choices: [
        "Sentence (1): 'Canals transformed small inland farm villages into bustling trading hubs during the 1830s.'",
        "Sentence (2): about hauling flour over rutted dirt roads before barges arrived",
        "Sentence (4): mentioning barrel shops standing beside flour mills",
      ],
      correct: 0,
      hint: "Find the umbrella statement that every other sentence in the paragraph works to explain and prove.",
    },
    practice: {
      prompt: "Read this short secondary passage by historian Carlos Mendez: 'Public parks became essential community classrooms during the late 1800s. City families living in crowded brick blocks had few yards where children could watch birds or study trees. Landscape planners therefore designed open meadows, labeled botanical gardens, and built nature pavilions where teachers led weekly science walks.' Which one-sentence summary accurately captures Mendez's central claim?",
      choices: [
        "Crowded brick apartment buildings in the late 1800s were taller than city pine trees",
        "Late-1800s public parks served as vital outdoor learning spaces for urban communities and students",
        "Landscape planners banned teachers from leading weekly walks inside city botanical gardens",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Using Dr. Alicia Chen's canal passage, sort each sentence part into either the Historian's Central Claim or a Supporting Detail.",
      pairs: [
        ["Canals turned small 1830s inland villages into busy trading hubs", "Historian's central claim"],
        ["Hauling flour over rutted dirt roads previously cost nearly as much as the wheat", "Supporting detail"],
        ["Boat crews moved grain, lumber, and cloth along wooden locks and towpaths", "Supporting detail"],
        ["Waterfront towns added flour mills, barrel shops, and warehouses", "Supporting detail"],
      ],
    },
    check: {
      prompt: "Read historian Dr. Nina Patel's paragraph: 'Many people assume lighthouses only helped giant ocean liners, yet small neighborhood lighthouses actually saved everyday coastal fishing towns. In thick Maine fog, rocky shoals could shatter wooden dories returning with the day's catch. Steady harbor beacons guided local crews safely home and kept coastal markets supplied with fresh fish.' Which sentence in the passage states Dr. Patel's central claim?",
      choices: [
        "The sentence noting that rocky shoals appeared in Maine fog",
        "The sentence explaining that coastal markets sold fresh fish",
        "The opening sentence arguing that small neighborhood lighthouses saved everyday coastal fishing towns",
      ],
      correct: 2,
    },
    reteach:
      "Use the Umbrella Test to find a historian's central claim in any secondary passage. Draw a simple umbrella outline on scrap paper. Inside the wide canopy, write the ONE big argument the author wants you to believe after reading. Underneath the umbrella, hang the smaller raindrops—specific costs, places, objects, and numbers that back up the canopy. If a sentence is just one narrow example (like 'barrel shops' or 'mule towpaths'), it is a raindrop, not the umbrella!",
    transfer: {
      setting: "Social studies book club",
      prompt: "Your reading group discusses a history article: 'Although early telegraph lines looked like simple iron wires strung on poles, they reshaped how Americans shared urgent news in the 1850s. Previously, news of a distant flood or election traveled by horse courier or steamboat over many days. Morse code operators sent messages across hundreds of miles in minutes, helping newspapers print timely reports and train dispatchers prevent collisions.' How should you summarize the author's main point in one sentence?",
      choices: [
        "Early 1850s telegraph lines dramatically transformed long-distance communication by sending urgent news and railway warnings in minutes instead of days",
        "Iron wires on wooden poles looked plain compared with painted steamboats along nineteenth-century rivers",
        "Horse couriers and newspaper printers completely stopped operating once Morse code appeared in the 1850s",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read this secondary passage by historian Owen Brooks: 'Women's civic clubs played a leading role in creating free public libraries across small Midwest towns around 1900. Club members raised funds through bake sales and book drives, persuaded town councils to donate corner lots, and cataloged the first shelves by hand. Without their persistent organizing, dozens of rural counties would have waited decades for public reading rooms.' Which answer BOTH picks the central-claim sentence and summarizes it cleanly?",
      choices: [
        "Pick the bake-sale sentence; summary: Midwest civic clubs mainly wanted to share pie recipes in 1900",
        "Pick the opening sentence; summary: Around 1900, women's civic clubs led the effort to fund, organize, and open small-town Midwest public libraries",
        "Pick the hand-cataloging phrase; summary: Rural counties disliked free reading rooms and closed every library shelf",
      ],
      correct: 1,
      rubric: {
        what: "identifying and summarizing the central claim of a short secondary work of history",
        notYet: "Copies a single narrow example or unrelated detail instead of stating the overarching point the historian argues.",
        partly: "Identifies the general topic of the passage, needing a cue to state the author's specific argument or distinguish the claim sentence from supporting details.",
        yes: "Selects the exact central-claim sentence and accurately summarizes the historian's main argument in one clear sentence.",
      },
    },
  },

  "c3.3.d2.his.2": {
    materials: "1880s-vs-Today Then-and-Now four-row chart (School, Work, Travel, Communication) and trade-off reflection cards",
    stimulus:
      "Then & Now Chart — 1880s Prairie Town vs. Today\n• School: One-room schoolhouse with mixed ages, chalk slates, and wood stove → Multi-grade classrooms, textbooks, tablets, and central climate control.\n• Work: Drawing well water by hand, chopping stove wood, sewing clothes at home → Piped tap water, electric appliances, specialized jobs outside the home.\n• Travel: Horse-drawn wagon (about 5 miles per hour on dirt roads) → School buses, cars, paved highways, and passenger trains.\n• Communication: Handwritten letters taking weeks by rail mail → Instant text, voice, and video calls across continents.",
    teach:
      "Comparing everyday life in a specific historical period—like an 1880s prairie town—with life today goes deeper than saying 'old times were hard and today is easy.' Using a structured four-row chart covering school, work, travel, and communication lets us spot real improvements side by side with real trade-offs. Modern buses and paved highways cut an all-day wagon trip to twenty minutes, yet they also bring highway traffic, fuel costs, and air pollution. Instant smartphones let families chat across oceans in seconds, yet screens can pull attention away from quiet face-to-face porch visits. Weighing both gains and trade-offs builds thoughtful historical comparison.",
    guided: {
      prompt: "Look at the Then & Now Chart for an 1880s Prairie Town vs. Today. Which row pair correctly compares one aspect of daily life between the 1880s and today?",
      choices: [
        "School: 1880s students used tablets with video calls while modern students write only on chalk slates",
        "Communication: 1880s families waited days or weeks for mailed letters while today's families can reach relatives instantly by phone or video",
        "Travel: 1880s prairie towns rode electric subway trains while modern towns rely mostly on horse-drawn wagons",
      ],
      correct: 1,
      hint: "Read across one matching row of the Then & Now Chart to pair the 1880s practice with today's practice.",
    },
    practice: {
      prompt: "Modern washing machines and piped hot water save families hours of scrubbing laundry by hand over outdoor iron kettles, as 1880s families had to do. What is one realistic trade-off that came along with modern electric appliances?",
      choices: [
        "Families must now chop twice as much firewood every winter morning to power electric washers",
        "Clean clothes can no longer be worn indoors once electric appliances enter a town",
        "Households now rely on paid electricity, water infrastructure, and complex repairs when parts wear out",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each daily-life category to the accurate comparison between an 1880s prairie town and life today.",
      pairs: [
        ["School", "Mixed-age one-room slates then vs. grade-level rooms and digital tools now"],
        ["Household work", "Hand-pumped well water and wood stoves then vs. piped water and electric appliances now"],
        ["Travel", "Dirt-road horse wagons then vs. paved roads, school buses, and cars now"],
        ["Communication", "Weekly postal letters then vs. instant messages and video calls now"],
      ],
    },
    check: {
      prompt: "A student compares 1920s neighborhood life with today: 'Automobiles let people visit distant grandparents much more easily than horse buggies did, AND one trade-off is busier streets with exhaust and less safe space for kids to play in the road.' Why is this a strong historical comparison?",
      choices: [
        "It identifies both a clear improvement in travel convenience and a realistic trade-off that accompanied the change",
        "It claims that 1920s families never wanted to visit relatives in neighboring towns",
        "It argues that cars have zero benefits compared with horse buggies on muddy roads",
      ],
      correct: 0,
    },
    reteach:
      "Fold a sheet of paper into four horizontal strips labeled School, Work, Travel, and Communication, and draw a vertical line down the middle for 'Then (Named Period)' and 'Now.' Fill both sides of all four strips first so you compare apples to apples—travel with travel, school with school. Then add two quick sticky notes at the bottom: a green '+' note for one clear improvement, and a yellow '↔' note for one honest trade-off (such as noise, screen distraction, energy bills, or traffic).",
    transfer: {
      setting: "Interviewing an older relative",
      prompt: "Your grandfather describes growing up in a 1960s mill town: kids walked to corner grocers, watched only three black-and-white TV channels together in the living room, and typed school reports on noisy manual typewriters. Compared with today's streaming devices and word processors, which pair names one improvement and one trade-off?",
      choices: [
        "Improvement: manual typewriters never needed paper; Trade-off: today's students have zero books in libraries",
        "Improvement: three TV channels offered unlimited worldwide channels; Trade-off: walking to grocers caused heavy highway traffic",
        "Improvement: digital word processors make revising school essays far easier; Trade-off: separate screens can mean less shared family viewing time in one room",
      ],
      correct: 2,
    },
    show: {
      prompt: "Compare daily life in a 1770s colonial port town with daily life today across work and communication. Colonial artisans worked by daylight and tallow candles while overseas letters traveled six weeks by sailing ship; today's workers have bright LED lighting and instant email. Which reflection best names both an improvement and a trade-off?",
      choices: [
        "Electric lighting and instant email extend safe working hours and connect people across oceans in seconds, yet trade-offs include higher electricity use, night light pollution, and pressure to answer messages around the clock",
        "Colonial ships delivered letters quicker than modern email, while LED lighting forces shops to close before sunset",
        "Daily life in 1770s port towns was identical to today in work lighting and overseas messaging",
      ],
      correct: 0,
      rubric: {
        what: "comparing everyday life in a named historical period with life today across school, work, travel, and communication, including improvements and trade-offs",
        notYet: "Gives a vague statement like 'the past was boring' without comparing concrete daily-life categories or noting trade-offs.",
        partly: "Compares two daily-life categories accurately and notes an improvement, needing a prompt to explain a balanced trade-off.",
        yes: "Accurately compares a named period with today across school, work, travel, and communication and explains both a concrete improvement and a realistic trade-off.",
      },
    },
  },

  "c3.3.d2.his.3": {
    materials: "1968 Maplewood Bike-Lane source brief, Change-Maker question cards, and Answerable-vs-Needs-More-Sources sorting board",
    stimulus:
      "1968 Maplewood Cedar Avenue Bike-Lane Summary\nIn March 1968, third- through sixth-grade students and neighborhood bike-shop owner Mrs. Sato collected 300 signatures asking City Council to paint Maplewood's first protected bike lane on Cedar Avenue. At the April public hearing, two grocery delivery drivers and a dry-cleaning owner opposed the plan, worrying that losing curb loading spaces would hurt morning deliveries. In May 1968, City Council voted 4–3 to test a six-month trial bike lane on the east side of Cedar Avenue.",
    teach:
      "Big historical changes rarely just happen by magic—real individuals and groups push for change while other groups hesitate, worry, or push back, and still others help craft compromises. Historians start inquiries by asking sharp questions about those change-makers: 'Who pushed for the 1968 Cedar Avenue bike lane and why?' and 'Who resisted it, and what worried them?' After drafting our questions, we sort them into two trays: questions we CAN answer right now from our summary (like who collected the 300 signatures) and deeper questions that NEED MORE SOURCES (like whether the six-month trial lane actually lowered bicycle crashes or hurt dry-cleaner sales).",
    guided: {
      prompt: "Read the 1968 Maplewood Bike-Lane Summary. Which question is a strong change-maker question that NEEDS MORE SOURCES beyond this summary to answer?",
      choices: [
        "Who partnered with students to collect 300 signatures for the Cedar Avenue bike lane?",
        "What was the exact City Council vote count in May 1968?",
        "How did the dry-cleaning shop's morning deliveries actually change during the six-month trial lane?",
      ],
      correct: 2,
      hint: "Check which question CANNOT be answered from the three sentences already printed in the summary.",
    },
    practice: {
      prompt: "A class studies how local families and librarians pushed in 1975 to add wheelchair ramps to town buildings while some taxpayers worried about renovation costs. Which pair of questions best probes BOTH the people pushing for change and the people resisting it?",
      choices: [
        "'What arguments did families and disability advocates bring to council meetings, and what specific cost worries led some residents to resist?'",
        "'What day of the week was January 1, 1975, and how tall is the town flagpole?'",
        "'Why did everybody in town agree immediately with zero discussion in 1975?'",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Using the 1968 Maplewood Bike-Lane Summary, sort each inquiry question into Answerable From Our Source or Needs More Sources.",
      pairs: [
        ["Which local business owner helped students gather 300 signatures?", "Answerable from our source"],
        ["Why did two delivery drivers oppose the Cedar Avenue bike lane?", "Answerable from our source"],
        ["Which three City Council members voted no, and what reasons did they give?", "Needs more sources"],
        ["Did City Council make the Cedar Avenue bike lane permanent after six months?", "Needs more sources"],
      ],
    },
    check: {
      prompt: "While studying the 1913 creation of River City's first free public kindergarten, Jordan writes two questions: Q1 — 'Who organized neighborhood mothers to petition the school board?' Q2 — 'Which groups argued against funding kindergarten, and why?' Why are Jordan's questions strong historical inquiry questions?",
      choices: [
        "They ask only for yes-or-no guesses about how many desks fit inside a room",
        "They investigate both the groups pushing for historical change and the groups resisting it, opening deeper source research",
        "They avoid naming any individuals or groups so the history stays completely impersonal",
      ],
      correct: 1,
    },
    reteach:
      "When you read about any historical turning point, place two magnifying glasses on the story: one labeled 'Pushers' (who wanted change or worked to preserve something important?) and one labeled 'Pushback' (who resisted, raised concerns, or proposed another path?). Draft one question for each magnifying glass. Then test each question against the passage in front of you: if you can underline the exact answer right now, drop it in 'Answered Here'; if the text stays silent, move it to 'Needs More Sources' for your next library hunt!",
    transfer: {
      setting: "Community park archive visit",
      prompt: "A 1984 newspaper clipping explains that teen skateboarders and parents campaigned to convert a vacant tennis court into Pinewood's first skatepark, while nearby apartment residents spoke against evening noise, and the parks board compromised with a 7:00 PM closing gate. Which question belongs in the 'Needs More Sources' column?",
      choices: [
        "What closing time did the parks board choose as a compromise in 1984?",
        "How did apartment residents feel one year later after the 7:00 PM closing gate took effect?",
        "Which two groups campaigned to turn the vacant tennis court into a skatepark?",
      ],
      correct: 1,
    },
    show: {
      prompt: "A short 1958 report says: 'Shopkeepers on Oak Street petitioned to keep angle parking, while Traffic Safety Club parents asked for wider crosswalks near Oak Elementary; the council widened two crosswalks and kept half the spaces.' Which student response demonstrates BOTH strong change-maker questioning and accurate source sorting?",
      choices: [
        "Asks 'What color were the crosswalk stripes?' and says the report answers every question anyone could ever ask",
        "Asks only about traffic cones and assumes shopkeepers and parents wanted the exact same layout",
        "Asks 'Why did Traffic Safety Club parents prioritize wider crosswalks?' (answerable in part/expandable) and 'Did Oak Street shop sales change after half the parking spaces were removed?' (needs more sources, such as merchant records)",
      ],
      correct: 2,
      rubric: {
        what: "generating focused questions about groups pushing for and resisting historical change and sorting questions by source availability",
        notYet: "Asks trivial off-topic questions or cannot tell whether a question is answered by the given text or requires more sources.",
        partly: "Writes a solid question about either supporters or opponents, needing a cue to probe both sides or sort accurately into source trays.",
        yes: "Generates probing questions about both advocates and resisters of a historical change and accurately sorts them into answerable-now vs. needs-more-sources.",
      },
    },
  },

  "c3.3.d2.his.5": {
    materials: "historical-context backdrop cards (1904 cobblestone streets, 1840s mills, 1950s radio), past-figure quote strips, and context-connector arrows",
    stimulus:
      "Historical Context Card — City Streets in 1904\n• Almost all delivery wagons, milk carts, and family carriages were pulled by live horses.\n• Horses startled easily at loud, backfiring early automobiles.\n• Most narrow cobblestone lanes had dim gas streetlamps, no electric traffic lights, and no painted crosswalks.\nQuote (1904 Carriage Driver Henry Moss): 'These rattling horseless machines frighten my team on Narrow Lane and threaten every baker's wagon in town!'",
    teach:
      "People in the past did not think inside today's world—they reacted to events and inventions using the beliefs, tools, risks, and daily realities of THEIR own time, which historians call 'historical context.' Read 1904 carriage driver Henry Moss's worried letter about early automobiles. If you picture modern wide highways and traffic signals, his worry might look odd. Once you step into the 1904 context—narrow cobblestone alleys packed with easily spooked delivery horses and zero traffic lights—his perspective makes complete logical sense. Linking people's viewpoints to their historical context lets us understand the past accurately without mocking people for not knowing the future.",
    guided: {
      prompt: "Read the 1904 Historical Context Card and Henry Moss's quote. Which condition of 1904 best explains why Henry Moss reacted with alarm to early automobiles?",
      choices: [
        "Streets were narrow cobblestone lanes filled with live horses that startled at loud engines and had no traffic lights",
        "Henry Moss preferred modern six-lane electric highways over cobblestone streets",
        "In 1904 every town banned delivery wagons from carrying fresh bread to markets",
      ],
      correct: 0,
      hint: "Look at the three bullet points describing what 1904 streets were actually like when Henry drove his wagon.",
    },
    practice: {
      prompt: "In 1869, many prairie shopkeepers cheered loudly when the first steam railroad reached their isolated county, even though trains puffed thick black coal smoke. Knowing the 1869 context—where dirt roads turned to impassable mud every spring and winter food shipments took weeks by wagon—why did those shopkeepers welcome smoky trains so warmly?",
      choices: [
        "Shopkeepers in 1869 had never seen clean air and wanted extra soot inside their stores",
        "In a time of muddy isolated roads, dependable year-round rail shipments meant survival and fresh goods despite the smoke",
        "They mistakenly believed steam locomotives ran silently on rooftop solar panels",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each statement by a person from the past to the historical-period condition that best explains their viewpoint.",
      pairs: [
        ["1904 driver: 'Rattling horseless cars spook my delivery team!'", "Streets relied on live horses with no traffic lights"],
        ["1835 farm parent: 'Children must help bring in the September wheat harvest!'", "Family farms lacked motorized harvesters and needed all hands before frost"],
        ["1922 homeowner: 'Turning one wall switch beats trimming smoky kerosene wicks nightly!'", "Indoor electric wiring was newly replacing dim oil lamps"],
        ["1790 sea captain: 'A bright granite lighthouse on Rocky Point will save our crew!'", "Sailing ships navigated coastal rocks without GPS or radar"],
      ],
    },
    check: {
      prompt: "In 1955, a rural doctor wrote enthusiastically in her diary about families lining up at the school gym for the brand-new polio vaccine. Which 1955 historical condition explains her strong relief?",
      choices: [
        "Every American school gym in 1955 served free ice cream cones during summer checkups",
        "Doctors in 1955 wanted to close neighborhood swimming pools permanently every July",
        "Before 1955, summer polio outbreaks regularly paralyzed thousands of children and terrified parents with no cure",
      ],
      correct: 2,
    },
    reteach:
      "Before judging anyone from history, step into a Time-Machine Check with three questions: (1) What tools or machines did they HAVE—and NOT have yet? (2) What everyday problems or dangers worried families in THAT year? (3) How did this new event or invention touch their daily work or safety? Connect the quote straight to the background with the sentence frame: 'Because in [year] people faced ___, it makes sense that [person] viewed [event] as ___.'",
    transfer: {
      setting: "Reading a 1928 family letter",
      prompt: "You read a 1928 Montana ranch letter saying: 'Having a battery-powered radio on our kitchen table feels like a miracle—we heard snowstorm warnings and orchestra music tonight!' Knowing the 1928 rural context (isolated ranches miles from paved roads, no television or internet, mail arriving twice a week), why did a crackly tabletop radio feel miraculous to this rancher?",
      choices: [
        "For an isolated 1928 ranch cut off by distance and slow mail, instant weather alerts and live music bridged deep isolation for the first time",
        "Ranchers in 1928 preferred battery radios over high-speed internet video streams",
        "Mail carriers in 1928 refused to deliver letters to ranches that lacked orchestra concerts",
      ],
      correct: 0,
    },
    show: {
      prompt: "In 1883, some clockmakers and small towns resisted adopting four standardized national time zones, insisting 'noon should happen when the sun stands directly over our own courthouse!' Knowing the 1883 context—before railroads linked distant towns, every community set its clocks by its own local sundial—which explanation best connects context to perspective?",
      choices: [
        "Those towns resisted because they wanted trains to miss their stations every afternoon",
        "Because communities had always measured noon by their local sun before long-distance railroads demanded synchronized timetables, changing to railroad time zones felt unnatural to traditional residents",
        "Clockmakers in 1883 already owned smartphones synced to satellites and disliked sundials",
      ],
      correct: 1,
      rubric: {
        what: "explaining how historical conditions and beliefs of a period shaped people's perspectives and reactions at the time",
        notYet: "Judges past figures by modern technology or labels them foolish without referencing the conditions of their historical period.",
        partly: "States how a past person reacted, needing a cue to tie that reaction directly to specific background conditions of their era.",
        yes: "Clearly links statements and reactions of past figures to concrete technological, economic, or social conditions of their own historical time.",
      },
    },
  },

  "c3.3.d2.his.6": {
    materials: "paired 1922 Millview Textile Mill accounts, Maker-Position lens cards, and Third-Observer prediction strips",
    stimulus:
      "1922 Opening of Millview Textile Mill — Two Makers\n• Account 1 (Speech by Mr. Vance, Mill Owner, printed in Business Weekly): 'Our gleaming brick mill features 120 modern steel looms, brings 200 steady paychecks to Millview, and ships crisp cotton cloth across five states!'\n• Account 2 (Letter home from 15-year-old Rosa Diaz, Loom Operator): 'The clatter of 120 looms makes our ears ring all evening, white cotton lint settles on our shoulders, and standing on concrete for ten hours leaves my feet aching—though my Friday wages help buy winter coats for my little brothers.'",
    teach:
      "Every historical source carries the fingerprints of its maker's position and perspective. Look at two accounts of the exact same 1922 Millview Textile Mill: Mr. Vance, the mill owner speaking to business readers, emphasizes modern machinery, total jobs created, and five-state shipments—leaving out ear-ringing noise and aching feet. Rosa Diaz, a teenage loom operator writing home privately, emphasizes deafening clatter, floating cotton lint, and ten-hour concrete shifts alongside her pride in helping her family. Understanding who stood where also helps us predict what a third observer—like a downtown shoe seller or a town doctor—would notice and record.",
    guided: {
      prompt: "Compare Account 1 (Mill Owner Mr. Vance) and Account 2 (Loom Operator Rosa Diaz). Why did Rosa include deafening loom noise and aching feet while Mr. Vance left those details out?",
      choices: [
        "Mr. Vance did not know there were 120 steel looms inside his own textile mill",
        "Rosa worked ten-hour shifts right beside the noisy looms on concrete floors, whereas Mr. Vance stood in the owner's role promoting business growth and shipments",
        "Rosa made up the ten-hour shifts because Business Weekly forbade mentioning cotton cloth",
      ],
      correct: 1,
      hint: "Connect each detail included or left out directly to where each maker stood—owner promoting the mill versus worker running the looms.",
    },
    practice: {
      prompt: "Suppose a third 1922 Millview observer—Mrs. Kwon, who owns the corner grocery store two blocks from the textile mill—writes in her shop journal on Friday evening. Based on her position as a local grocer, what detail is she MOST likely to emphasize?",
      choices: [
        "The exact technical alloy used to forge the mill's 120 steel loom gears",
        "Whether cotton farms five states away received enough April rainfall",
        "How 200 newly employed mill workers boosted Friday grocery sales of bread, apples, and soup ingredients",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Event: A city replaces a wooden drawbridge with a tall concrete highway bridge in 1958. Match each source maker to the detail their perspective would most likely highlight.",
      pairs: [
        ["Bridge construction company brochure", "Sturdy concrete engineering and sleek modern lanes"],
        ["Sailboat captain passing underneath", "Higher clearance letting tall masts glide through without waiting"],
        ["Neighborhood bait-shop owner beneath the ramp", "Construction dust and lost street parking for morning anglers"],
        ["City mayor's ribbon-cutting speech", "Shorter daily commutes connecting Eastside and downtown"],
      ],
    },
    check: {
      prompt: "Two accounts describe the same 1892 snowstorm: Account A (Railroad Superintendent's Telegram) logs six stalled coal trains and $900 in snowplow crew wages; Account B (Nine-Year-Old Sam's Diary) describes building a snow fort taller than the porch and drinking hot cocoa after school closed. How did each maker's role shape their source?",
      choices: [
        "The superintendent focused on freight delays and costs tied to his job, while Sam focused on school closing and snow play tied to his daily life as a child",
        "Sam forgot that railroads existed in 1892, while the superintendent never noticed snow falling outside",
        "Both accounts prove that one of the two writers must be lying about whether it snowed",
      ],
      correct: 0,
    },
    reteach:
      "Imagine three people standing around the same parade float: the Parade Organizer on the microphone, a Kid Sitting on the Curb, and the Street Sweeper behind the last band. All three saw the exact same parade, yet each writes a different story because of WHERE they stood and WHAT mattered to their role! Whenever you compare two sources, underline one detail Maker A put in and Maker B left out, then draw a line straight to each maker's job, age, or goal.",
    transfer: {
      setting: "School newspaper reporting",
      prompt: "Your school opens a brand-new turf soccer field next to the cafeteria. You read the Principal's Newsletter praising durable year-round drainage and lower mowing bills, and a Fourth-Grader's Letter complaining that black turf pellets stick inside sneakers and feel hot in September. What would a third observer—the school custodian—likely emphasize in a maintenance memo?",
      choices: [
        "Which fourth-grade team scored the winning goal during Friday recess",
        "Whether the soccer field matches the grass color of fields in another country",
        "How much mowing time was saved alongside how often turf pellets get tracked into hallways and need sweeping",
      ],
      correct: 2,
    },
    show: {
      prompt: "Two 1931 sources cover a new paved highway bypassing Oakdale's old Main Street: (1) Highway Engineer's Report celebrates smoother freight routing that cuts truck trips by 15 minutes; (2) Main Street Diner Owner's Letter worries that passing travelers no longer stop for lunch, leaving empty booths. What does comparing them show, and what might a third observer—an ambulance driver—highlight?",
      choices: [
        "Each maker highlighted details tied to their role (freight efficiency vs. lost diner customers); an ambulance driver would likely highlight quicker, unobstructed emergency routes to the regional hospital",
        "The engineer and the diner owner stood in the exact same position so their accounts have zero differences; an ambulance driver would care only about diner pie recipes",
        "The diner owner invented the bypass highway because travelers still drove right through Main Street",
      ],
      correct: 0,
      rubric: {
        what: "explaining how a source maker's role and perspective shape what details they include or omit, and predicting what a third observer would emphasize",
        notYet: "Treats differences between accounts as mistakes or lies without linking included or omitted details to each maker's position.",
        partly: "Connects one account's focus to its maker's role, needing support to contrast omissions or predict a third observer's emphasis with a reason.",
        yes: "Accurately links specific included and omitted details to each maker's position and gives a well-reasoned prediction for a third observer.",
      },
    },
  },

  "c3.3.d2.his.9": {
    materials: "four historical-source-type cards (Letters/Diaries, Photographs, Maps, Artifacts) and 1895 Harbor Town inquiry cards",
    stimulus:
      "Four Historical Source Types — 1895 Harbor Town Kit\n• Letters & Diaries: Written personal entries capturing thoughts, worries, hopes, and daily conversations.\n• Photographs: Captured moments showing real clothing styles, street scenes, signage, and building designs.\n• Maps: Bird's-eye spatial layouts showing street grids, harbor docks, borders, and distances.\n• Artifacts (Physical Objects): Real items like a dented brass ship lantern or worn chalk slate revealing materials, size, craftsmanship, and wear.",
    teach:
      "Historians keep a whole toolbox of different source types—letters and diaries, photographs, maps, artifacts, and official records—because each type unlocks a different kind of historical question. If you want to know how a young sailor FELT leaving home in 1895, turn to his letters or diary; a map cannot show feelings. If you want to see what hats shoppers wore on Wharf Street, inspect a photograph; if you want to trace how far the cannery stood from the ferry pier, read a period map; and if you want to test how heavy a real fishing lantern felt in your hands, examine the physical artifact itself.",
    guided: {
      prompt: "You are studying 1895 Harbor Town and ask: 'What everyday winter coats and boots did dockworkers wear on Wharf Street?' Which source type from our kit answers this question best?",
      choices: [
        "A bird's-eye street map marking dock boundaries and railroad tracks",
        "A brass ship lantern artifact hanging inside a museum case",
        "An 1895 dockside photograph showing workers loading crates in their winter gear",
      ],
      correct: 2,
      hint: "Choose the source type that captures visual appearances like clothing and street scenes at a specific moment.",
    },
    practice: {
      prompt: "Match your source type to this question: 'How did 12-year-old Nora feel during her first winter working in her aunt's coastal bakery in 1895?' Why is a personal diary or letter far stronger here than a town street map?",
      choices: [
        "Letters and diaries preserve inner thoughts, emotions, and personal reactions that a spatial street map cannot record",
        "Town street maps never show coastal bakeries or neighborhood streets from the 1890s",
        "Personal letters always include exact mileage scales and compass directions to every harbor pier",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each historical question about an 1895 harbor town to the source type that reveals the answer best.",
      pairs: [
        ["How homesick did young sailors feel on long cod voyages?", "Letters and diaries"],
        ["What hairstyles and shop signs lined Main Street in 1895?", "Photographs"],
        ["How many blocks separated the shipyard from the train station?", "Historical maps"],
        ["How heavy and worn were the iron hand tools ship carpenters gripped?", "Physical artifacts"],
      ],
    },
    check: {
      prompt: "A museum curator shows third-graders a real 1888 wooden school slate with chipped corners and faint multiplication scratches etched in the surface. What does this physical artifact reveal best that a written textbook summary might miss?",
      choices: [
        "The exact names and birthdays of every teacher in the county in 1888",
        "The slate's real size, weight, sturdy frame materials, and physical marks of daily student use",
        "The layout of every farm road connecting the schoolhouse to downtown",
      ],
      correct: 1,
    },
    reteach:
      "Memorize four quick jobs for four classic source tools: (1) Letters & Diaries = HEARTS & MINDS (feelings, reasons, personal memories). (2) Photographs = EYES (exact looks, clothes, faces, buildings). (3) Maps = WHERE (routes, borders, neighborhoods, distances). (4) Artifacts = HANDS (weight, materials, construction, wear-and-tear). Read the question first, spot whether it asks about feelings, looks, location, or physical make, and grab the matching tool!",
    transfer: {
      setting: "Planning a county heritage display",
      prompt: "Your team must answer three visitor questions about 1910 Orchard Town: (Q1) Where were the apple orchards located compared with the train depot? (Q2) What did wooden picking ladders feel like and how were rungs joined? (Q3) How did pickers describe a busy October harvest day? Which three source types answer Q1, Q2, and Q3 in order?",
      choices: [
        "Q1: diary; Q2: street map; Q3: wooden ladder artifact",
        "Q1: historical map; Q2: wooden ladder artifact; Q3: picker's letter or diary",
        "Q1: photograph of a coat; Q2: diary entry; Q3: town boundary map",
      ],
      correct: 1,
    },
    show: {
      prompt: "A classmate summarizes three source types for a poster: 'Letters reveal personal thoughts and perspectives; photographs reveal visual details of clothing, crowds, and buildings at a moment in time; artifacts reveal materials, size, and marks of real everyday use.' Now a student asks which source best tells how far the 1900 firehouse sat from the river. What should the classmate add?",
      choices: [
        "Keep only the three types because letters always replace maps for exact street distances",
        "Use a photograph of a firefighter's brass helmet to measure how many blocks wide the town was",
        "Add historical maps—because maps reveal spatial locations, layouts, and distances across a place better than letters, photos, or artifacts",
      ],
      correct: 2,
      rubric: {
        what: "matching historical questions to the right source type (letters, photographs, maps, artifacts) and summarizing what each reveals best",
        notYet: "Picks one favorite source type for every question without explaining what different types of sources can or cannot show.",
        partly: "Matches two source types accurately, needing a prompt to summarize clearly what letters, photographs, maps, and artifacts each reveal uniquely.",
        yes: "Accurately selects the best source type for varied historical questions and clearly summarizes the unique strengths of letters, photographs, maps, and artifacts.",
      },
    },
  },

  // =========================================================================
  // INQUIRY AND SOURCES (11 skills)
  // =========================================================================

  "c3.3.d3.evi.3": {
    materials: "three-source Rail-Yard Park evidence packet, tagged evidence-chart mat, and red strike-through strips",
    stimulus:
      "Compelling Question: 'Should our town convert the unused East Rail Yard into a community park?'\n• Source 1 (County Parks Walkability Survey): '78% of Eastside families live more than a 15-minute walk from any public playground or green lawn.'\n• Source 2 (City Stormwater Map & Report): 'Replacing three acres of cracked rail-yard pavement with grass and rain gardens absorbs 40% more storm runoff, reducing basement flooding on Oak Street.'\n• Source 3 (1951 Railroad History Flyer): 'The brick rail-yard tool shed was painted maroon in May 1951 to match the depot's wooden shutters.'",
    teach:
      "Strong social studies researchers never rely on just one article—they pull specific evidence notes from MULTIPLE sources and tag every note with where it came from so readers can verify it. Just as important, researchers filter out off-topic facts that do not actually bear on the compelling question. For our question about turning the unused East Rail Yard into a park, Source 1 gives family-access data (78% lack a nearby playground) and Source 2 gives flood-prevention data (40% more runoff absorbed). Meanwhile, Source 3's note about 1951 maroon shutter paint is an interesting trivia scrap that we cross off our evidence chart because it does not help decide whether to build a park today.",
    guided: {
      prompt: "Look at the East Rail Yard evidence packet. Which gathered note should you CROSS OUT of your evidence chart because it does not bear on whether the town should build a park?",
      choices: [
        "Source 3's note that the rail-yard tool shed was painted maroon in May 1951",
        "Source 1's finding that 78% of Eastside families lack a playground within a 15-minute walk",
        "Source 2's finding that grass and rain gardens would absorb 40% more storm runoff",
      ],
      correct: 0,
      hint: "Keep notes that give real reasons for or against building the park; cross out trivia that has no bearing on the decision.",
    },
    practice: {
      prompt: "A student builds an evidence chart for the compelling question 'How does our town's public bus system help residents?' She writes two notes from the Transit Agency Schedule (serves 4 schools; runs every 15 minutes at rush hour) and wants a third note from a SECOND source. Which note best strengthens her multi-source chart?",
      choices: [
        "From a Cooking Blog: 'Blueberry muffins taste delicious right out of a warm oven'",
        "From the Downtown Senior Center Survey: '62% of older riders depend on Route 4 buses to reach grocery stores and doctor clinics'",
        "Repeating the exact same Transit Agency Schedule line about running every 15 minutes a second time",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Compelling Question: 'Should our school replace single-use plastic water bottles with hallway refill fountains?' Sort each note into Relevant Multi-Source Evidence or Off-Topic Detail to Cross Out.",
      pairs: [
        ["Custodian Audit: 'Cafeteria bins collect 1,100 empty plastic bottles weekly'", "Relevant evidence (keep & tag source)"],
        ["District Facilities Quote: 'Two filtered refill stations cost $2,400 once and save $1,800 yearly'", "Relevant evidence (keep & tag source)"],
        ["Yearbook 2019: 'The school gym walls were repainted light blue during spring break'", "Off-topic detail (cross out)"],
        ["Science Club Poll: '84% of students already own reusable water bottles at home'", "Relevant evidence (keep & tag source)"],
      ],
    },
    check: {
      prompt: "Why should every note placed onto a class evidence chart include a source tag—such as '[Parks Survey]' or '[Stormwater Report]'—instead of just writing floating facts with no labels?",
      choices: [
        "Source tags make charts longer so teachers cannot see which facts are missing",
        "Source tags prove you only opened one website instead of multiple sources",
        "Source tags confirm evidence draws from more than one source and let anyone check where each fact came from",
      ],
      correct: 2,
    },
    reteach:
      "Build a two-column Evidence Catcher on your paper: Column 1 says 'Relevant Fact' and Column 2 says 'Exact Source Name.' Pin your Compelling Question at the very top in bold letters. Before copying ANY sentence into Column 1, tap the Compelling Question and ask: 'Does this fact directly help answer THAT question?' If yes, copy it and tag its source—aiming for at least two DIFFERENT source names in Column 2. If no, draw a neat line through it so your chart stays sharp and focused.",
    transfer: {
      setting: "City library committee board",
      prompt: "Your class investigates: 'Should Cedar Library stay open on Sunday afternoons?' You pull Note A from the Library Visitor Counter (Saturday attendance hits full capacity by 11:00 AM), Note B from the Parent & Worker Poll (140 working families requested Sunday hours), and Note C from a 1998 Almanac (Cedar Library has 14 oak reading tables). Which chart decision is strongest?",
      choices: [
        "Keep Notes A and B tagged to their two distinct sources, and cross out Note C because table count from 1998 does not measure demand for Sunday hours",
        "Keep only Note C because counting oak tables settles Sunday staffing completely",
        "Remove all source tags so readers have to guess which document reported the 140 working families",
      ],
      correct: 0,
    },
    show: {
      prompt: "Compelling Question: 'Should our town add protected bike racks and safety cones outside Maple Elementary?' Review four tagged notes: (1) Crossing Guard Log — '35 students lock bikes to chain-link fences because current racks overflow'; (2) Police Traffic Report — 'Morning car drop-off lines back up three blocks along Maple Street'; (3) School Menu — 'Thursday lunch features roasted carrots and rice'; (4) Parent Survey — '42 more families say kids would bike if safe racks existed.' Which curation builds the best evidence chart?",
      choices: [
        "Keep only Note 3 and Note 1 so the chart includes lunch variety alongside bikes",
        "Keep Notes 1, 2, and 4 from three distinct tagged sources and cross out Note 3 because Thursday's lunch menu does not bear on bike racks or traffic safety",
        "Keep all four notes without source tags because every fact from Maple Elementary belongs on the same chart",
      ],
      correct: 1,
      rubric: {
        what: "collecting relevant, source-tagged evidence notes from multiple sources for a compelling question and crossing out irrelevant details",
        notYet: "Pulls notes from only one source without tags or keeps unrelated trivia alongside relevant evidence.",
        partly: "Gathers relevant notes from two sources, needing a prompt to tag each source clearly or strike an off-topic note.",
        yes: "Collects at least three relevant, source-tagged notes across multiple distinct sources and accurately removes off-topic details.",
      },
    },
  },

  "c3.3.d3.evi.4": {
    materials: "Playground Shade Trees evidence cards, Claim-Draft strips, and New-Evidence revision mats",
    stimulus:
      "Compelling Question: 'Should Maple School plant shade trees across its playground?'\n• Initial Note 1 (Thermometer Lab): 'Benches under existing oaks measured 9°F cooler at 1:00 PM than sunny asphalt benches.'\n• Initial Note 2 (Student Recess Poll): '82% of students reported playing longer on warm May days when shade was nearby.'\n• New Conflicting Note 3 (Facilities Engineer Inspection): 'Tree roots planted right beside the narrow basketball court could buckle the concrete, and the north fence is already shaded by the gym wall.'",
    teach:
      "Once you gather evidence from multiple sources, the next inquiry step is turning that evidence into a clear, defensible claim that directly answers your compelling question. From Notes 1 and 2 alone, a student might draft: 'Maple School should plant shade trees everywhere on the playground because shaded benches stay 9°F cooler and 82% of students play longer.' Yet skilled thinkers never freeze a claim when conflicting evidence arrives! Reading Note 3 from the Facilities Engineer—warning about basketball-court roots and existing north-wall shade—pushes us to REVISE our claim into a smarter, evidence-faithful one: 'Maple School should plant shade trees around the sunny south lawn while keeping trees away from the basketball court and already-shaded north fence.'",
    guided: {
      prompt: "Look at Initial Notes 1 and 2, then read New Conflicting Note 3 about basketball-court roots and north-wall shade. How should you revise the initial claim 'Plant shade trees everywhere on the playground'?",
      choices: [
        "Throw away Notes 1 and 2 and claim that shade trees never cool playground benches",
        "Refine the claim to recommend planting shade trees around the open sunny lawn while keeping roots away from the basketball court and already-shaded north fence",
        "Hide Note 3 inside your folder so you do not have to change a single word of the original claim",
      ],
      correct: 1,
      hint: "Keep what Notes 1 and 2 proved while adjusting WHERE to plant so you respect the engineer's warning in Note 3.",
    },
    practice: {
      prompt: "Compelling Question: 'Does keeping a classroom compost bin reduce cafeteria waste?' Initial notes: (A) Compost scale weighed 18 pounds of apple cores diverted in one week; (B) Garden teacher used the compost on radish beds. Conflicting new note: (C) Custodian noticed fruit flies when lids were left open on Friday afternoons. Which revised claim accounts honestly for ALL three notes?",
      choices: [
        "Classroom compost bins fail completely and never divert any apple cores from trash cans",
        "Leaving compost lids open every Friday is the smartest way to grow classroom radishes",
        "Classroom compost bins cut weekly food waste and enrich garden beds when students seal lids tightly before weekends to prevent fruit flies",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each piece of new conflicting evidence to the smartest way a third-grade researcher revises the original claim.",
      pairs: [
        ["Original: 'Start school an hour earlier.' New note: 'Buses would pick up kids in winter pitch darkness.'", "Revise claim to keep current start time during dark winter months"],
        ["Original: 'Switch all library books to e-books.' New note: '30% of families lack reliable home Wi-Fi.'", "Revise claim to offer both print books and optional e-books"],
        ["Original: 'Pave the whole park meadow for parking.' New note: 'Meadow absorbs storm water for nearby homes.'", "Revise claim to add compact edge parking while preserving the flood-absorbing meadow"],
        ["Original: 'Ban all classroom pets.' New note: 'Only furry rodents triggered allergies; class fish caused zero issues.'", "Revise claim to allow low-allergen aquatic pets while limiting furry animals"],
      ],
    },
    check: {
      prompt: "A classmate says: 'Revising my claim after reading a conflicting source means I did a bad job the first time.' Why is this mindset off base in social studies inquiry?",
      choices: [
        "Updating a claim to fit new valid evidence makes the final conclusion more accurate, honest, and trustworthy",
        "Good researchers always stick to their very first guess even when measurements contradict it",
        "Conflicting evidence is only allowed in science class and never occurs in social studies",
      ],
      correct: 0,
    },
    reteach:
      "Write your draft claim on a whiteboard strip—NOT carved in stone! Under it, clip two evidence cards that answer your compelling question. When a new conflicting card lands on your desk, do NOT panic and erase everything; instead, check whether a qualifier word like 'in certain areas,' 'with a safeguard,' or 'except when...' lets your revised claim honor BOTH the original proof AND the new caution. A claim that survives conflicting evidence is far sturdier than one that ignores it.",
    transfer: {
      setting: "Town bike-safety hearing",
      prompt: "Compelling Question: 'Should River Street add a painted bike lane?' Initial claim backed by 2 notes: 'Add a bike lane down all of River Street because 40 students ride daily and crash studies show fewer collisions.' New conflicting evidence arrives: 'The narrow one-block bridge at North River Street is too tight for both buses and a painted bike lane.' Which revised claim best fits all evidence?",
      choices: [
        "Delete the bike lane everywhere because buses cross a single narrow bridge at the north end",
        "Paint a bike lane across the narrow bridge anyway and ask school buses to drive on the sidewalk",
        "Add the painted bike lane along wide River Street blocks and install 'Bikes May Use Full Lane' warning signs across the narrow one-block bridge",
      ],
      correct: 2,
    },
    show: {
      prompt: "Compelling Question: 'Should Oak School extend recess by 10 minutes?' Notes: (1) Teacher log shows sharper afternoon math focus after longer outdoor play; (2) Health report links extra movement to stronger mood; (3) New bus-schedule note shows dismissing 10 minutes later would make Route 7 miss its middle-school transfer. Which answer presents a claim backed by two notes AND revised cleanly for Note 3?",
      choices: [
        "Oak School should extend recess by 10 minutes—backed by improved math focus and health benefits—by trimming transition wait time midday rather than pushing back afternoon bus dismissal",
        "Oak School should push dismissal 10 minutes later and let Route 7 miss its transfer because Note 3 does not matter",
        "Oak School should cancel recess completely because bus transfers happen every afternoon",
      ],
      correct: 0,
      rubric: {
        what: "developing an evidence-backed claim answering a compelling question and revising the claim thoughtfully when conflicting evidence appears",
        notYet: "States an unsupported opinion or refuses to adjust an initial claim even when valid conflicting evidence directly challenges it.",
        partly: "Drafts a claim citing two evidence notes, needing support to integrate a new conflicting piece of evidence smoothly into a revised claim.",
        yes: "Drafts a clear claim citing multiple gathered notes and revises it thoughtfully with nuance when conflicting evidence is introduced.",
      },
    },
  },

  "c3.3.d3.src.2": {
    materials: "paired Heron Pond source cards, yellow (Fact) and blue (Opinion) highlighters, and Credibility-Scale mats",
    stimulus:
      "Investigating: 'How clean and healthy is Heron Pond?'\n• Source A (County Water Lab Report, June 2025): 'Water tests at four stations measured pH 7.1, dissolved oxygen 8.4 mg/L, and nitrate 0.2 mg/L—all within safe state wildlife limits. Biologists recorded 14 native green frogs and 2 painted turtles along the east reeds.'\n• Source B (Anonymous 'PondFans' Blog Post): 'Heron Pond is the most gorgeous, magical hangout in the whole universe! Anyone who worries about water tests is totally silly—the sunsets here are pure perfection!'",
    teach:
      "Judging which source to trust more starts with separating facts from opinions. A fact can be checked and verified through measurements, observations, or official records—like 'pH 7.1' or '14 native green frogs recorded.' An opinion expresses a personal taste, feeling, or judgment—like 'most gorgeous, magical hangout' or 'totally silly.' Look at our two Heron Pond sources: Source A rests on verifiable measurements collected by trained lab biologists, whereas Source B consists almost entirely of exaggerated personal opinions from an unnamed blogger. Checking the fact-to-opinion balance shows clearly why Source A is far more credible for checking water health.",
    guided: {
      prompt: "Compare Source A and Source B in the Heron Pond packet. Which source ranks higher in credibility for checking water health, and why?",
      choices: [
        "Source B, because exclamation marks show the writer cares deeply about pond sunsets",
        "Both sources are equally credible because both use the name 'Heron Pond' twice",
        "Source A, because it relies on verifiable water measurements and biologist wildlife counts rather than personal opinions",
      ],
      correct: 2,
      hint: "Count how many verifiable measurements appear in Source A versus how many personal judgment words appear in Source B.",
    },
    practice: {
      prompt: "A student highlights sentences in a town park newsletter: (1) 'Cedar Park opened three new tennis courts on April 12, 2025.' (2) 'Tennis is way more exciting than boring soccer.' (3) 'Each court has LED overhead lights that shut off at 9:00 PM.' Which highlighting accurately separates facts from opinions?",
      choices: [
        "Sentences (1) and (3) are verifiable facts; Sentence (2) is a personal opinion",
        "Sentence (2) is a verifiable fact; Sentences (1) and (3) are personal opinions",
        "All three sentences are opinions because they appear in a neighborhood newsletter",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Sort each statement from two local transit articles into Verifiable Fact or Personal Opinion.",
      pairs: [
        ["Route 9 electric buses carried 1,240 passengers last Tuesday", "Verifiable fact"],
        ["Riding the blue electric bus feels like the coolest adventure in town", "Personal opinion"],
        ["City maintenance logs show Route 9 arrived within 2 minutes of schedule 94% of trips", "Verifiable fact"],
        ["Anyone who still drives a pickup truck downtown makes a terrible mistake", "Personal opinion"],
      ],
    },
    check: {
      prompt: "You want to answer: 'Which school lunch side dish gets eaten most often—apple slices or carrot sticks?' Source X is a 5-day cafeteria compost audit weighing leftover trays; Source Y is a classmate's poster declaring 'Crunchy apples rule and carrots taste awful!' How should you rank them for credibility?",
      choices: [
        "Rank Source Y first because posters with bold slogans always prove what every student eats",
        "Rank Source X first because weighed 5-day leftover data provides verifiable facts, whereas Source Y shares one personal opinion",
        "Reject both sources because facts and opinions cannot be distinguished in a school lunchroom",
      ],
      correct: 1,
    },
    reteach:
      "Give every sentence the Check-It Test using two highlighters: Yellow for FACT, Blue for OPINION. Ask yourself: 'Could two people who disagree still verify this sentence with a thermometer, clock, counter, or official record?' If YES—paint it yellow! Does it lean on judgment words like 'best,' 'awful,' 'boring,' 'silly,' or 'everyone loves'? Paint it blue! Now lay two sources side by side: the source glowing mostly yellow with clear checkable facts earns the higher credibility spot for answering factual questions.",
    transfer: {
      setting: "Choosing a bicycle helmet",
      prompt: "Before buying a new bike helmet, you check two pages: Page 1 (Consumer Safety Testing Lab) lists impact-drop test scores, chin-strap strength tests, and federal certification dates; Page 2 (Toy Fan Video Comment) says 'Neon Spark helmets look super cool and win every style contest ever!' Which page is more credible for judging helmet safety, and why?",
      choices: [
        "Page 2, because looking cool in a video comment proves a helmet absorbs pavement impacts",
        "Page 1, because documented lab impact scores and certification records are verifiable facts, while Page 2 gives only style opinions",
        "Neither page can be ranked because safety labs and style comments contain the exact same kind of evidence",
      ],
      correct: 1,
    },
    show: {
      prompt: "Investigating: 'Did the new Main Street crosswalk lights lower speeding?' Compare Source 1 (Town Police Radar Summary: 'Average vehicle speeds dropped from 34 mph to 23 mph across 500 tracked cars in October; 96% yielded to walkers') with Source 2 (Social-Media Rant: 'Those annoying flashing yellow lights ruin downtown's vibe and slow down the coolest avenue in the county!'). Which credibility ranking and reason is strongest?",
      choices: [
        "Source 2 ranks higher because strong emotional words like 'annoying' and 'ruin' show honesty",
        "Both sources tie because Source 1 uses numbers while Source 2 describes downtown's vibe",
        "Source 1 ranks much higher in credibility because it cites verifiable radar speeds and yield counts from 500 vehicles, while Source 2 relies purely on unsupported personal opinions",
      ],
      correct: 2,
      rubric: {
        what: "distinguishing verifiable facts from personal opinions across sources and ranking source credibility using fact-opinion balance",
        notYet: "Treats emotional opinions as checkable facts or ranks a source more credible just because it sounds enthusiastic or agrees with them.",
        partly: "Separates facts from opinions in single sentences, needing a prompt to rank two competing sources using their overall fact-opinion balance.",
        yes: "Accurately distinguishes facts from opinions across sources and defends credibility rankings by citing each source's fact-to-opinion balance.",
      },
    },
  },

  "c3.3.d4.act.6": {
    materials: "Four-Lens Local Problem wheel (Civics, Economics, Geography, History), Schoolhouse Road case cards, and Challenge-vs-Opportunity strips",
    stimulus:
      "Local Problem Case — Flooding & Missing Sidewalks on Schoolhouse Road\n• Geography Lens: Schoolhouse Road crosses a low creek basin where heavy storms pool water across the unpaved shoulder.\n• Economics Lens: Installing concrete sidewalks and storm drains costs $45,000 from the town public-works budget.\n• Civics Lens: Parents and students petitioned City Council, attended public budget hearings, and helped pass a neighborhood safety grant.\n• History Lens: The road was originally paved narrow in 1940 for farm grain trucks—38 years before Oak Elementary opened along it in 1978.",
    teach:
      "Real community problems rarely have just one single dimension; viewing a problem through all four social studies lenses—civics, economics, geography, and history—reveals both the challenges people faced and the opportunities they spotted. Look at Schoolhouse Road: geography explains why storm puddles block walkers in the low creek basin, history explains why a 1940 farm-truck lane lacked sidewalks when the school arrived in 1978, economics highlights the $45,000 construction cost challenge, and civics shows the opportunity residents used by petitioning City Council for a shared safety grant. Combining at least two lenses helps us explain problems clearly and plan fairer fixes.",
    guided: {
      prompt: "Look at the Schoolhouse Road case file. Which pair of disciplinary lenses explains BOTH why the road originally lacked sidewalks AND why fixing it required a $45,000 town budget decision?",
      choices: [
        "History (built narrow in 1940 for farm trucks before the 1978 school) and Economics (funding $45,000 in sidewalks and drains from the town budget)",
        "Only Geography, because low creek basins automatically print concrete sidewalks and budgets",
        "Neither Civics nor Economics, because sidewalks never involve public money or council hearings",
      ],
      correct: 0,
      hint: "Match the 1940-vs-1978 timeline clue to one lens and the $45,000 budget clue to another lens.",
    },
    practice: {
      prompt: "In Pine Harbor, residents worked to clean up an abandoned riverside boatyard. They faced a steep challenge—removing rusted fuel tanks cost $80,000 and tides kept washing silt into the bay—yet saw an exciting opportunity: volunteers, city leaders, and a state river grant teamed up to turn the clean shoreline into a kayak dock and nature classroom. Which two disciplinary lenses best explain the silt/tides and the $80,000 cleanup cost?",
      choices: [
        "History for tides and Civics for rusted fuel-tank chemistry",
        "Geography for tidal bay location and Economics for the $80,000 cleanup cost and state grant funding",
        "Economics for kayak paddle color and History for tomorrow's tide forecast",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each angle on a town's clean-drinking-water project to the social studies disciplinary lens it uses.",
      pairs: [
        ["Testing which hillside watershed feeds the town reservoir", "Geography lens"],
        ["Comparing bond financing costs against monthly household water fees", "Economics lens"],
        ["Holding open town meetings so residents vote on pipe upgrades", "Civics lens"],
        ["Checking 1930s city blueprints to locate the oldest lead-joint mains", "History lens"],
      ],
    },
    check: {
      prompt: "When explaining how Cedar Valley addressed a summer heatwave in its older brick apartments, a student writes: 'Challenge: narrow downtown streets left little room for planting big trees and air-conditioning raised electric bills. Opportunity: neighbors partnered with the public library and city buses to run free cool-down centers.' What makes this explanation strong?",
      choices: [
        "It uses only one lens and leaves out both obstacles and opportunities",
        "It pretends the heatwave had zero cost or space challenges for older neighborhoods",
        "It combines geographic and economic challenges with a civic opportunity for community cooperation",
      ],
      correct: 2,
    },
    reteach:
      "Place a four-slice pizza wheel on your desk labeled C (Civics: rules, leaders, citizens acting together), E (Economics: costs, budgets, jobs, trade-offs), G (Geography: land, water, location, climate), and H (History: how the past shaped today). Pick any local problem—like a crowded bus corner or littered creek—and tap at least TWO slices to explain it. Then add one Challenge card (what made fixing it tough?) and one Opportunity card (what opening or partnership helped people make progress?).",
    transfer: {
      setting: "Neighborhood park renovation forum",
      prompt: "Neighbors want to restore an old 1920s brick bandstand sitting on a windy hilltop in Maple Park. A steep rocky slope makes wheelchair ramps tricky to build (challenge), yet a county heritage grant plus weekend student carpenters can add both a gentle switchback ramp and summer concerts (opportunity). Which two lenses highlight the rocky slope and the heritage grant/budget?",
      choices: [
        "Geography (steep windy hilltop terrain) and Economics (county grant funding and building costs)",
        "History (wind direction on Tuesday) and Civics (slope angle of granite rocks)",
        "Economics (1920s bandstand music tempo) and Geography (voting rules for grants)",
      ],
      correct: 0,
    },
    show: {
      prompt: "Local Problem: Downtown Riverfront shops suffered repeated losses after a 1955 concrete canal narrowed the creek, leaving narrow lots prone to flooding (Challenge: tight geography and high flood-repair costs). Residents organized a watershed coalition and won state park funds to restore upstream wetlands that protect shops and draw hikers (Opportunity). Which explanation best uses disciplinary concepts?",
      choices: [
        "Only history matters because once a 1955 canal is built, geography, money, and civic groups cannot change anything",
        "Combining history (1955 canal), geography (upstream wetlands and narrow lots), economics (repair costs and park funds), and civics (watershed coalition) explains both the flood challenge and the restoration opportunity",
        "There was no challenge or opportunity because wetlands always replace downtown shops automatically",
      ],
      correct: 1,
      rubric: {
        what: "explaining local problems through at least two social studies lenses (civics, economics, geography, history) and naming challenges and opportunities",
        notYet: "Describes a problem loosely without applying disciplinary angles such as location, cost, rules, or past decisions, or omits challenges and opportunities.",
        partly: "Applies one disciplinary angle or names a challenge, needing support to connect a second lens and an opportunity people leveraged.",
        yes: "Clearly explains a local problem through two or more social studies lenses and identifies both a concrete challenge and a realistic opportunity.",
      },
    },
  },

  "c3.3.d4.act.7": {
    materials: "Solo-vs-Group strategy planner cards, Predicted-Result arrow mats, and School-Issue scenario slips",
    stimulus:
      "Cafeteria Plastic-Fork Waste Case\n• Problem: Our elementary cafeteria throws away about 220 single-use plastic forks every school day (nearly 40,000 forks a year).\n• Individual Strategy: Bring one washable stainless fork from home every day (saves ~180 forks/year right away with zero meetings needed).\n• Group Strategy: Organize a third-grade Eco-Team to survey students, meet the nutrition director, and request washable steel forks schoolwide (takes several weeks of teamwork, could prevent ~40,000 forks/year).",
    teach:
      "When you spot a problem at school or in your community, you have two complementary ways to take action: working SOLO as an individual and working TOGETHER as a group. Each strategy carries different timelines and predicted results. Look at the Cafeteria Plastic-Fork Waste Case: bringing your own reusable fork starts tomorrow with no permission delays and saves 180 forks a year, yet it cannot change the other 219 trays. Teaming up with classmates to propose washable cafeteria utensils takes extra planning and meetings, yet if approved it could eliminate tens of thousands of plastic forks annually. Planning both strategies—and deciding which to launch first—turns concern into smart civic action.",
    guided: {
      prompt: "Compare the Individual Strategy and Group Strategy in the Cafeteria Plastic-Fork Waste Case. What is the key predicted difference between their results?",
      choices: [
        "The individual strategy immediately stops all 40,000 schoolwide forks on Day 1 without talking to anyone",
        "The individual strategy cuts personal waste immediately (~180 forks/year), whereas the group strategy requires planning meetings yet could achieve a much larger schoolwide reduction (~40,000 forks/year)",
        "The group strategy requires zero teamwork and only affects one student's lunchbox",
      ],
      correct: 1,
      hint: "Weigh how quickly each option starts against how many total forks each strategy is predicted to save.",
    },
    practice: {
      prompt: "Problem: Litter keeps piling up along the walking path beside Cedar Creek Park. Maya plans a solo strategy (carrying a trash grabber and filling one bag each Saturday walk) and a group strategy (inviting neighbors and scouts to a Saturday cleanup AND petitioning the Parks Board for two extra lidded trash bins). Which prediction best compares the two strategies?",
      choices: [
        "Maya's solo Saturday walk will automatically install two bolted steel park trash bins",
        "Organizing a neighborhood group and petitioning the Parks Board takes less coordination than walking solo",
        "Maya's solo walk improves the trail immediately right now, while the group cleanup and bin petition takes more organizing yet can solve the missing-bin root cause long-term",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each civic action plan into an Individual Strategy or a Group Strategy.",
      pairs: [
        ["Turning off your bedroom lights and unplugging chargers when leaving home", "Individual strategy"],
        ["Partnering with twenty classmates to propose motion-sensor lights to the school board", "Group strategy"],
        ["Donating three outgrown winter coats from your own closet to the library bin", "Individual strategy"],
        ["Co-hosting a multi-class winter coat drive with posters, collection boxes, and delivery vans", "Group strategy"],
      ],
    },
    check: {
      prompt: "For a noisy school hallway during library reading time, Leo says: 'I will try my solo strategy FIRST—walking quietly myself and holding the door softly—while also recruiting hallway ambassadors for our group poster plan next week.' Why is starting with the solo strategy right away a reasonable choice?",
      choices: [
        "He can model quiet behavior immediately today with zero wait while preparing the larger group effort for broader impact",
        "Walking quietly alone forces every other class in the building to read minds without posters",
        "Starting alone guarantees he will never have to talk with classmates or librarians later",
      ],
      correct: 0,
    },
    reteach:
      "Draw two lanes side by side on your action board: Lane 1 = SOLO ('What can ONE person do starting today?'), Lane 2 = TOGETHER ('What can a TEAM accomplish by pooling voices and hands?'). Under each lane, write a realistic 'Predicted Result' box—how big is the change, and how much coordination does it take? Finally, circle which lane you would start first (often Solo for instant momentum, or Group when only a shared rule or big crew can move the needle) and give one clear reason why.",
    transfer: {
      setting: "Neighborhood crosswalk safety",
      prompt: "Drivers often block the painted crosswalk outside Oak Library at 3:00 PM. Individual strategy: wearing a bright vest and waiting for each driver to stop every time you cross. Group strategy: gathering 60 parent and student signatures to ask City Traffic Engineering for a flashing pedestrian beacon. Why might you pick the GROUP strategy as your main fix while still practicing the solo habit?",
      choices: [
        "A solo bright vest immediately wires electricity into a flashing street beacon",
        "Gathering 60 signatures means pedestrians no longer need to look both ways before crossing",
        "Only collective civic action can persuade City Traffic Engineering to install permanent flashing beacons that protect every walker, while the solo habit keeps you safer right away",
      ],
      correct: 2,
    },
    show: {
      prompt: "Problem: Younger students on the K–2 playground often feel left out during recess games. Compare Option 1 (Solo: you personally invite a quiet classmate to join your four-square game today) and Option 2 (Group: your third-grade council sets up a 'Buddy Bench' and trains rotating recess game-leaders for the whole school). Which plan and priority choice is most thoughtful?",
      choices: [
        "Solo immediately helps one student feel welcome today, while the Group Buddy Bench and game-leaders can include dozens of students weekly; starting Solo today builds immediate kindness while organizing the Group bench plan for lasting reach",
        "Option 1 and Option 2 produce the exact same schoolwide result, so organizing a Buddy Bench has zero added value",
        "Skip Option 1 completely because helping one classmate today prevents you from ever joining a group council",
      ],
      correct: 0,
      rubric: {
        what: "planning individual and group strategies for a problem, predicting each strategy's results, and justifying which to try first",
        notYet: "Lists only one action without comparing solo vs. group efforts or gives unrealistic predictions about what one person can accomplish alone.",
        partly: "Names both a solo and a group strategy with one predicted outcome, needing support to justify which strategy to launch first and why.",
        yes: "Clearly pairs one individual and one group strategy with realistic predicted results and offers a well-reasoned choice of which to try first.",
      },
    },
  },

  "c3.3.d4.act.8": {
    materials: "Room 14 Democratic Process role lanyards (Proposer, Facilitator, Note-Taker, Timekeeper, Vote Counter) and 4-step decision log",
    stimulus:
      "Room 14 Civic Decision Log — Choosing Our Quiet Reading Corner Rule\n• Step 1 (Proposals): Three students submit written options—Silent Cushion Zone, Whisper Partner Zone, or Rotating Silent/Whisper Schedule.\n• Step 2 (Deliberation): Facilitator calls on speakers fairly; Timekeeper gives each speaker 1 minute; Note-Taker writes pros and cons on the chart.\n• Step 3 (Fair Vote): Every student drops one secret paper ballot in the box; two Vote Counters tally results openly (Rotating Schedule wins 15–6–3).\n• Step 4 (Follow-Through): Class posts the Rotating Schedule sign Monday and agrees to review how it works in two weeks.",
    teach:
      "Solving a shared classroom or school issue democratically means far more than shouting out the loudest opinion—it follows a fair, transparent process where every voice is heard and everyone knows what happens after the vote. Study Room 14's four-step Decision Log: first gather clear proposals, then hold structured deliberation using shared roles (Proposer, Facilitator, Timekeeper, Note-Taker), next conduct a fair ballot counted openly by Vote Counters, and finally carry out concrete follow-through so the winning decision actually turns into action. Documenting each step and outcome shows a community that the process was fair even to students whose first choice did not win.",
    guided: {
      prompt: "Look at Room 14's Civic Decision Log. During Step 2 (Deliberation), what specific jobs keep the discussion fair so one loud speaker does not take over the meeting?",
      choices: [
        "Vote Counters hide half the paper ballots before anyone speaks",
        "Students skip Step 1 proposals and guess what rule the teacher prefers",
        "The Facilitator ensures balanced turn-taking, the Timekeeper gives each speaker equal time, and the Note-Taker records pros and cons visibly",
      ],
      correct: 2,
      hint: "Read the three named roles working together during Step 2 on Room 14's Decision Log.",
    },
    practice: {
      prompt: "After a third-grade class votes 18–5 to plant native milkweed and zinnias in the courtyard planter box, the bell rings and nobody assigns watering days or buys seeds for a whole month, leaving the box full of weeds. Which crucial step of a democratic decision process did the class leave unfinished?",
      choices: [
        "Follow-through—turning the vote result into assigned tasks, materials, and a check-in date",
        "Collecting initial proposals from students before discussing flower choices",
        "Counting paper ballots accurately at the end of Step 3",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each democratic meeting role to its exact responsibility during a classroom or school decision.",
      pairs: [
        ["Proposer", "Presents a clear idea and explains how it solves the class issue"],
        ["Facilitator", "Calls on raised hands fairly and keeps discussion respectful and on topic"],
        ["Timekeeper", "Tracks speaking turns evenly so every perspective gets a fair slot"],
        ["Vote Counter", "Tallies ballots openly with a partner and announces the verified totals"],
      ],
    },
    check: {
      prompt: "Why does Room 14 use TWO Vote Counters tallying secret ballots aloud in front of the class instead of letting one proposer count raised hands silently in the hallway?",
      choices: [
        "Counting in the hallway prevents students from learning how to add numbers above ten",
        "Secret ballots counted openly by two counters make double-checking transparent and reduce peer pressure on voters",
        "Having two vote counters ensures the proposer's favorite option always receives extra points",
      ],
      correct: 1,
    },
    reteach:
      "Keep our four-step Democratic Ladder taped beside the class meeting rug: Rung 1 = Propose (put clear choices on the board). Rung 2 = Deliberate (weigh pros and cons with Facilitator, Timekeeper, and Note-Taker). Rung 3 = Decide Fairly (secret ballot or consensus check tallied transparently by Vote Counters). Rung 4 = Follow Through (assign who does what by when, and schedule a check-in). Skipping Rung 2 silences good ideas; skipping Rung 4 turns a great vote into empty air!",
    transfer: {
      setting: "Schoolwide spirit-day council",
      prompt: "Five elementary classes disagree about whether Friday Spirit Day should be Pajama Day, Book-Character Day, or Twin Day. Your teacher asks you to design a fair decision process for the student council meeting. Which sequence follows democratic procedures cleanly?",
      choices: [
        "Let the student who raised their hand first choose Twin Day immediately with no discussion or vote",
        "List all three proposals, run timed pro/con deliberation with a facilitator and note-taker, hold an equal ballot vote across classes counted by two representatives, and publish the winning date with reminder flyers",
        "Hold a vote before telling students what the three options are, then forget to announce the winner",
      ],
      correct: 1,
    },
    show: {
      prompt: "A student documents Room 9's decision on playground ball-sharing: '1) Proposals: Sign-out clipboard vs. Free bin; 2) Deliberation: Maya facilitated, Devon kept 1-minute turns, Priya recorded pros/cons; 3) Vote: Two counters tallied 14 for clipboard, 9 for bin; 4) Follow-Through: Clipboard hung by Door B Tuesday with rotating equipment monitors and a 2-week check-in.' Why does this documentation demonstrate strong democratic procedure?",
      choices: [
        "It skipped deliberation so the vote finished in thirty seconds without hearing minority concerns",
        "It allowed only the two vote counters to choose the playground rule for all 23 students",
        "It clearly documents shared roles, structured proposals and deliberation, a fair transparent vote, and concrete follow-through action",
      ],
      correct: 2,
      rubric: {
        what: "using and documenting democratic roles and procedures (proposals, deliberation, fair vote, follow-through) on classroom and school issues",
        notYet: "Relies on one person deciding or skips deliberation, transparent voting, or concrete follow-through action.",
        partly: "Identifies two steps or meeting roles accurately, needing a prompt to include fair deliberation safeguards or post-vote follow-through.",
        yes: "Applies and documents all four democratic stages—proposals, role-guided deliberation, fair voting, and concrete follow-through action.",
      },
    },
  },

  "c3.3.d4.com.1": {
    materials: "Claim-Reason-Source argument cards, Riverbend Library source packet, and Challenge-Response practice strips",
    stimulus:
      "Argument Source Packet — Opening Riverbend Library 20 Minutes Before Morning Bell\n• Source 1 (District Bus Schedule): 'Early routes 3 and 8 drop 65 students on campus at 7:40 AM—20 minutes before classroom doors open at 8:00 AM.'\n• Source 2 (Third-Grade Librarian Survey): '74% of surveyed students said they would rather read quietly indoors than wait on windy blacktop benches.'\n• Source 3 (PTA Morning Volunteer Roster): 'Twelve background-checked parent volunteers signed up to staff a 7:40–8:00 AM reading supervision shift alongside one aide.'",
    teach:
      "Constructing a persuasive social studies argument means linking EVERY single reason directly back to a named source—and staying ready to answer a tough challenge question with evidence too. Study our Riverbend Library source packet. Our claim is: 'Riverbend Elementary should open the library 20 minutes before the morning bell.' Reason 1 points straight to the District Bus Schedule (65 early-bus students already arrive at 7:40 AM); Reason 2 points straight to the Librarian Survey (74% want quiet indoor reading). If someone challenges us—'Wait, who will supervise 65 children before teachers finish prep?'—we do not shrug; we point straight to Source 3, the PTA Morning Volunteer Roster showing twelve trained parent volunteers ready to rotate shifts.",
    guided: {
      prompt: "You present the argument to open Riverbend Library at 7:40 AM. A skeptical listener asks: 'Who will supervise students safely before classroom teachers start at 8:00 AM?' Which response answers this challenge by pointing to a supporting source?",
      choices: [
        "Point to the PTA Morning Volunteer Roster (Source 3), which shows twelve background-checked parents signed up to supervise alongside one aide",
        "Say 'Kids are probably quiet enough that nobody needs adult supervision in the library'",
        "Repeat the District Bus Schedule arrival time louder without answering the supervision concern",
      ],
      correct: 0,
      hint: "Look inside the Argument Source Packet for the exact document that addresses adult supervision from 7:40 to 8:00 AM.",
    },
    practice: {
      prompt: "A student drafts this argument: 'Our town should build a shaded bus shelter at Oak & 5th. First, it gets super wet when it rains, and I hate wet socks. Second, everybody wishes there was a roof there.' How should the student upgrade this argument using multiple sources?",
      choices: [
        "Add three extra exclamation marks so town leaders hear how much the student hates wet socks",
        "Tie each reason to named sources—such as County Weather Data showing 42 rainy school mornings and the Transit Rider Count logging 90 daily commuters at Oak & 5th",
        "Remove the claim completely and read random weather dates with no conclusion",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each part of a strong multi-source argument to the concrete example from the Riverbend Library case.",
      pairs: [
        ["Clear main claim", "Riverbend Elementary should open the library at 7:40 AM daily"],
        ["Reason 1 tied to named source", "District Bus Schedule shows 65 students already wait on campus at 7:40 AM"],
        ["Reason 2 tied to named source", "Librarian Survey shows 74% of students want quiet indoor morning reading"],
        ["Evidence-backed reply to challenge", "PTA Volunteer Roster lists 12 approved parent helpers for supervision"],
      ],
    },
    check: {
      prompt: "During a class debate on planting a native butterfly garden beside the gym, Hannah states her claim and backs Reason 1 with the Science Department Pollinator Guide and Reason 2 with the School Grounds Water-Saving Report. A classmate challenges: 'Won't butterflies sting kids during PE?' What is Hannah's best evidence-based reply?",
      choices: [
        "Tell the classmate to stop asking questions during her presentation",
        "Agree to replace the garden with concrete immediately without checking any facts",
        "Point to the County Entomology Fact Sheet confirming native monarch and swallowtail butterflies do not sting people",
      ],
      correct: 2,
    },
    reteach:
      "Build your argument like a sturdy three-legged stool with labeled source tags on every leg. Seat = Your Claim (one crisp sentence answering the question). Leg 1 = Reason #1 + 'according to [Source A].' Leg 2 = Reason #2 + 'as shown in [Source B].' Leg 3 = Challenge Shield (think ahead to the #1 question a skeptic will ask, and clip [Source C] ready to answer it!). Never let a reason stand barefoot without its source tag.",
    transfer: {
      setting: "City parks youth advisory pitch",
      prompt: "You are pitching a claim to the City Parks Board: 'Cedar Park should add two wheelchair-accessible picnic tables near the splash pad.' You cite the Parks Accessibility Audit (zero accessible tables currently exist within 200 feet) and the Family Feedback Box (28 families requested wheelchair-friendly seating). A board member asks: 'Can the park budget afford them this spring?' Which source reply closes your pitch cleanly?",
      choices: [
        "Cite the Parks Maintenance Reserve Sheet showing $1,800 set aside for spring seating upgrades, covering both $750 tables with $300 left over",
        "Reply that families can simply stand beside the splash pad while eating lunch if tables cost money",
        "Change your claim to ask for ten swimming pools instead of two picnic tables",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read two student arguments claiming 'Oak Elementary should start a weekly Bike-Bus riding group.' Student A says: 'Biking is fun and my cousin loves helmets, so everyone should join!' Student B says: 'First, the Crossing Guard Traffic Log shows 45 cars idling at drop-off daily; second, the Parent Interest Poll found 26 riders ready to join; and regarding route safety, the City Bike Map marks low-traffic Cedar Lane with two adult volunteer captains from the PTA sign-up.' Why is Student B's argument far stronger?",
      choices: [
        "Student B made the argument longer by repeating personal opinions about bike helmets",
        "Student B supports the claim with multiple reasons tied directly to named sources and anticipates a safety challenge with concrete source proof",
        "Student A's argument is actually stronger because personal feelings never need named sources",
      ],
      correct: 1,
      rubric: {
        what: "constructing an argument with a clear claim, two or more reasons tied to named sources, and a source-backed answer to a challenge question",
        notYet: "Gives personal preferences or unsupported reasons without naming sources or addressing reasonable challenge questions.",
        partly: "States a claim and links one reason to a named source, needing a prompt to add a second source-tied reason or answer a challenge with evidence.",
        yes: "Constructs a coherent argument tying at least two reasons to distinct named sources and answers a challenge directly using supporting source evidence.",
      },
    },
  },

  "c3.3.d4.com.2": {
    materials: "Step-by-step sequence cards (Wool Blanket Mill process), Relevant-Example strips, and Off-Topic scissors markers",
    stimulus:
      "Draft Explanation — How an 1870s Mill Town Turned Wool Into Blankets\n(A) First, shepherds sheared thick wool fleeces from sheep each warm spring.\n(B) Next, mill workers washed out burrs and combed the clean wool straight using metal carding paddles.\n(C) The mill owner's orange cat loved napping beside the sunny south window.\n(D) Then, spinning frames twisted the carded fibers into strong, even strands of yarn.\n(E) Finally, power looms wove cross-threads of yarn into warm striped blankets shipped to winter towns.",
    teach:
      "A clear social studies explanation does not argue an opinion—it teaches a reader HOW or WHY a development worked by putting steps in logical sequence, weaving in concrete examples and data, and trimming away off-topic distractions. Read the Draft Explanation of 1870s wool blankets: sentences (A), (B), (D), and (E) follow the exact chronological production sequence from shearing to washing/carding to spinning to weaving, enriched with examples like metal carding paddles and striped blankets. Sentence (C)—about the mill owner's orange cat napping—is cute, yet it breaks the sequence and adds zero understanding of blanket making, so a careful editor cuts it right out.",
    guided: {
      prompt: "Read the Draft Explanation of how an 1870s mill town made wool blankets. Which sentence should you CUT because it is irrelevant to explaining the blanket-making process?",
      choices: [
        "Sentence (B), because washing and carding raw wool comes before spinning yarn",
        "Sentence (C), because the mill owner's napping orange cat does not help explain how wool becomes blankets",
        "Sentence (E), because power looms weaving yarn into blankets belongs at the end",
      ],
      correct: 1,
      hint: "Spot the one sentence that distracts from the actual steps of turning sheep fleece into woven blankets.",
    },
    practice: {
      prompt: "A student writes four step cards to explain how a local town builds a public bridge: (1) Engineers inspect soil and draw load blueprints; (2) Drivers cross the finished span after safety tests; (3) Crews pour deep concrete piers into the riverbed; (4) Ironworkers lift steel girders onto the cured piers and pave the deck. What is the correct logical sequence for this explanation?",
      choices: [
        "(2) → (4) → (1) → (3), starting with drivers crossing before blueprints exist",
        "(3) → (1) → (2) → (4), pouring piers before engineers test the riverbed",
        "(1) → (3) → (4) → (2), moving logically from design to piers to steel deck to safety opening",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each quality of a strong social studies explanation to the concrete editing check that verifies it.",
      pairs: [
        ["Correct logical sequence", "Steps flow in time or cause-and-effect order using First, Next, Then, Finally"],
        ["Relevant examples and data", "Includes concrete facts like 'metal carding paddles' or '40% drop in travel time'"],
        ["Clear reasoning links", "Explains WHY one step leads into the next instead of listing disconnected facts"],
        ["Cutting irrelevant details", "Removes cute or random trivia that strays from the central process"],
      ],
    },
    check: {
      prompt: "Devon writes an explanation of how refrigerated rail cars changed 1880s American diets: 'First, inventors insulated wooden boxcars and packed ice bunkers inside the roofs. Next, meatpackers and California orchard growers loaded fresh beef and peaches without spoilage. As a result, winter shoppers in Chicago and Boston could buy fresh western fruit for the first time.' Which concrete feature strengthens Devon's explanation?",
      choices: [
        "He ordered the steps from invention to shipping to shopper impact and backed them with concrete examples like ice bunkers, peaches, Chicago, and Boston",
        "He scrambled the sequence so Boston winter shoppers ate peaches before insulated cars were invented",
        "He added three sentences describing what color socks the rail conductors preferred",
      ],
      correct: 0,
    },
    reteach:
      "Lay your explanation out on four numbered index cards—1, 2, 3, 4—before writing a single final paragraph. Read them aloud from 1 to 4 and test every bridge: 'Does Card 1 have to happen BEFORE Card 2?' Swap any cards that jumped ahead in time. Next, underline at least TWO specific examples or data points (names, tools, numbers) that make your explanation concrete. Last, play 'Red Scissors': snip out any sentence that would still leave the explanation 100% clear if it disappeared!",
    transfer: {
      setting: "Explaining town water recycling",
      prompt: "For a science-and-civics fair, you explain how your city purifies river water for home taps. Draft lines: 'First, intake screens block leaves and sticks from entering pipes. Next, settling tanks and sand filters trap fine silt, and safe disinfection removes germs. My cousin caught a shiny bass near the pier last summer. Finally, pressurized towers send tested clean water to neighborhood faucets.' Which edit improves this explanation most?",
      choices: [
        "Move 'pressurized towers send clean water' ahead of blocking leaves and sticks",
        "Delete the sand filters and disinfection details so the explanation stays vague",
        "Cut the off-topic sentence about your cousin catching a bass so the sequenced water-treatment steps stay focused",
      ],
      correct: 2,
    },
    show: {
      prompt: "Examine this draft explaining why harbor lighthouses reduced 1800s shipwrecks: '(1) First, coastal towns identified hidden reefs where winter fog trapped cargo schooners. (2) Next, masons built tall stone towers fitted with curved Fresnel lenses visible 15 miles offshore. (3) Lighthouse keepers sometimes played checkers on rainy Sundays. (4) Because captains spotted the steady beam early, crews steered cleanly around reefs and cut harbor losses sharply.' Which revision verdict is strongest?",
      choices: [
        "Keep the logical sequence (1) → (2) → (4) with its concrete examples (schooners, Fresnel lenses, 15 miles) and cut Sentence (3) because playing checkers does not explain how lighthouses prevented shipwrecks",
        "Keep Sentence (3) as the opening step and remove the Fresnel lens distance because numbers do not belong in explanations",
        "Reorder the steps to (4) → (1) → (2) so shipwrecks drop before towns even locate hidden reefs",
      ],
      correct: 0,
      rubric: {
        what: "building logically sequenced explanations supported by relevant examples and data while cutting irrelevant details",
        notYet: "Presents steps out of order, omits concrete examples, or keeps off-topic trivia inside the explanation.",
        partly: "Orders most steps logically and adds one example, needing a prompt to cut an off-topic sentence or explain why it does not belong.",
        yes: "Sequences an explanation clearly with reasoning transitions and at least two relevant examples, and cuts irrelevant details with a clear reason.",
      },
    },
  },

  "c3.3.d4.com.3": {
    materials: "Outside-Audience profile cards (Kindergarten buddies, City Parks Board, Multilingual Families) and Format-Choice mat (Print, Oral, Digital)",
    stimulus:
      "Class Inquiry Findings — Protecting Native Pollinators in Oakville\n• Core Finding: Planting native milkweed, coneflower, and bee balm boosts local bee and butterfly counts by 60%, requires half the watering of turf grass, and costs $400 for a 300-square-foot school plot.\n• Three Outside Audiences: (1) Kindergarten buddies across the hall; (2) City Parks Board officials at a 3-minute public meeting; (3) Busy neighborhood families speaking English and Spanish.",
    teach:
      "Social studies learning should not stay locked inside classroom folders—citizens share their conclusions with real audiences outside the room using print, oral, and digital tools. The secret to reaching an outside audience is ADAPTING your wording, visuals, and format to fit who is listening! Using our Native Pollinators findings, we would NOT hand Kindergarten buddies a dense spreadsheet; we would read aloud a bright picture poster with friendly words like 'nectar snacks.' For City Parks Board officials, a crisp 3-minute digital slide deck with our $400 cost table and site map fits their decision-making format. For busy multilingual families, a concise bilingual printed postcard with three native flower tips goes straight onto the kitchen fridge.",
    guided: {
      prompt: "Look at the Three Outside Audiences for our Native Pollinators findings. Which format and adaptation best fits presenting to the City Parks Board at their 3-minute public meeting?",
      choices: [
        "A 15-minute puppet rhyme with zero cost figures or park locations",
        "A stack of unsorted notebook doodles handed silently across the desk",
        "A concise 3-minute digital slide presentation highlighting the 60% pollinator boost, half-watering savings, site map, and $400 cost table",
      ],
      correct: 2,
      hint: "Match the Parks Board's short 3-minute speaking slot and need for concrete budget and location facts.",
    },
    practice: {
      prompt: "Your third-grade class wants to share the exact same Native Pollinators findings with Kindergarten buddies next door. Which adaptation of wording and visuals makes the summary accessible and engaging for five-year-olds?",
      choices: [
        "Use a big illustrated picture poster and an interactive read-aloud with simple phrases like 'Bees drink flower nectar and help apples grow'",
        "Hand each kindergartner a four-page dense policy memo filled with percentages and municipal budget codes",
        "Email an unillustrated 900-word essay to the kindergarten classroom without reading it aloud",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each outside-the-classroom audience to the best print, oral, or digital presentation choice.",
      pairs: [
        ["Busy multilingual neighborhood families", "Bilingual printed fridge postcard with three clear action tips"],
        ["City council members during a 3-minute hearing", "Focused oral speech paired with a 3-slide cost-and-map deck"],
        ["First-grade reading buddies down the hallway", "Read-aloud illustrated poster with simple friendly vocabulary"],
        ["Residents visiting the town public library website", "Interactive digital webpage with photos, audio narration, and links"],
      ],
    },
    check: {
      prompt: "Sofia originally wrote for her class report: 'Pervious native-flora beds mitigate municipal stormwater runoff by 40%.' Before printing a handout for neighborhood families at the Saturday market, she revises it to: 'Native flower beds soak up 40% more rainwater so sidewalks stay drier!' Why was Sofia's wording adaptation effective?",
      choices: [
        "She threw away the 40% data fact so families would not have to read any numbers",
        "She kept the exact factual finding while swapping heavy technical jargon for clear everyday words families grasp at a glance",
        "She made the sentence much longer so nobody could finish reading it at the market",
      ],
      correct: 1,
    },
    reteach:
      "Before taking your findings outside Room 14, spin the three-part Audience Dial: (1) WHO is receiving this—younger kids, busy families, or city decision-makers? (2) WHICH TOOL fits best—Print (flyer/postcard), Oral (short talk/podcast), or Digital (slides/website/short video)? (3) WHAT ONE PART DID WE ADAPT—simpler words, bilingual text, larger visuals, or a budget table—and why does that change help THIS exact audience understand and act?",
    transfer: {
      setting: "Local senior-center community talk",
      prompt: "Your class researched the 1920s history of Maple Street Trolleys and wants to share its summary with older adults at the neighborhood senior center. Which adaptation shows strong audience awareness?",
      choices: [
        "Tiny 8-point text flashed silently across a small tablet screen from the back of the room",
        "An oral storytelling presentation paired with large-print 1920s photographs, clear microphone audio, and open Q&A for residents to share their own memories",
        "A fast-scrolling video game screen with heavy flashing strobe graphics and no captions",
      ],
      correct: 1,
    },
    show: {
      prompt: "A class studied safe bike routes to Oak School and adapted its summary for two outside audiences: (A) For the PTA newsletter, they created a one-page printed map highlighting crossing-guard times and family carpool spots; (B) For the Town Mayor's Office, they sent a short digital slide brief comparing morning traffic counts and crosswalk paint costs. Why do BOTH summaries succeed?",
      choices: [
        "Both audiences received the exact same unedited wall of text with zero visuals",
        "The class hid crossing-guard times from parents and hid traffic counts from the Mayor",
        "Each summary kept accurate core findings while intentionally choosing the format (print vs. digital), visuals, and details most useful to that specific outside audience",
      ],
      correct: 2,
      rubric: {
        what: "preparing summaries of arguments or explanations for real outside audiences using print, oral, or digital tools and justifying audience adaptations",
        notYet: "Uses identical technical wording and one format for every audience without adjusting visuals, vocabulary, or delivery tool.",
        partly: "Chooses a sensible format for an outside audience, needing a prompt to explain a specific wording or visual adaptation tailored to that group.",
        yes: "Matches print, oral, or digital formats to outside audiences thoughtfully and explains concrete wording or visual adaptations made for each group.",
      },
    },
  },

  "c3.3.d4.com.4": {
    materials: "Jordan's Public Pool Editorial card, Strength-and-Weakness critique checklist, and Claim/Reason/Proof highlighter strips",
    stimulus:
      "Student Editorial by Jordan — 'Keep Cedar Pool Open Thursday Evenings!'\n(1) Our town should add Thursday evening swim hours from 6:00 to 8:00 PM at Cedar Public Pool this summer. (2) First, the County Parks Attendance Log recorded 190 swimmers during last July's single late-night trial, showing strong neighborhood demand. (3) Second, every single person in our entire town gets completely bored after dinner and hates sitting indoors!",
    teach:
      "Critiquing someone else's argument does not mean attacking the person—it means weighing how strongly their argument is built by checking three pieces: What is their CLAIM? What REASONS do they offer? And does solid EVIDENCE back each reason? Examine Jordan's editorial on Cedar Public Pool. Jordan states a clear claim in Sentence (1) and gives a strong, evidence-backed Reason 1 in Sentence (2) using the County Parks Attendance Log (190 swimmers). Yet look at Reason 2 in Sentence (3): claiming 'every single person in our entire town gets completely bored after dinner' is a shaky overstatement with ZERO survey or source proof. A helpful critique praises the solid parks log evidence while pointing out that unsupported sweeping claim.",
    guided: {
      prompt: "Examine Jordan's editorial on Cedar Public Pool. Which pair accurately names ONE strength and ONE weakness in Jordan's argument?",
      choices: [
        "Strength: Reason 1 cites real County Parks Attendance Log data (190 swimmers); Weakness: Reason 2 makes a sweeping claim about 'every single person' with no evidence",
        "Strength: Reason 2 proves nobody in town likes reading indoors; Weakness: Jordan forgot to state a claim about pool hours",
        "Strength: Jordan avoided using any numbers; Weakness: 190 swimmers is an unsupported personal opinion",
      ],
      correct: 0,
      hint: "Compare Sentence (2), which cites an official parks count, against Sentence (3), which exaggerates without proof.",
    },
    practice: {
      prompt: "Read Maya's argument: 'Maple School should add a quiet chess table at recess. First, the Library Check-Out Log shows all 12 school chess sets were borrowed 90 times last winter. Second, chess players are automatically the smartest humans on planet Earth.' Which critique fairly weighs Maya's argument?",
      choices: [
        "Maya's entire argument is worthless because she likes playing chess at recess",
        "Maya's claim and Reason 1 are backed strongly by library checkout data (90 checkouts), but Reason 2 is an unproven exaggeration that weakens her case",
        "Maya's strongest proof is Reason 2 because planet-wide generalizations never need sources",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Sort each piece of a classmate's civic argument into Makes an Argument Strong or Makes an Argument Shaky.",
      pairs: [
        ["Cites a specific 3-week cafeteria count showing 85 wasted milk cartons daily", "Makes an argument strong"],
        ["Claims 'absolutely everybody in fourth grade agrees with me 100%' with no poll", "Makes an argument shaky"],
        ["Directly answers a budget concern using real vendor price quotes", "Makes an argument strong"],
        ["Offers a reason about school lunches that does not connect to the claim about bike racks", "Makes an argument shaky"],
      ],
    },
    check: {
      prompt: "Read Carlos's argument: 'Our neighborhood needs two extra benches along Creek Trail. First, twenty-five senior walkers signed our trail request sheet asking for resting spots every quarter-mile. Second, benches are made of wood or metal.' Which constructive critique identifies Carlos's exact weakness?",
      choices: [
        "Carlos forgot to include a claim about where he wants benches installed",
        "Carlos's first reason is weak because twenty-five walker signatures are irrelevant to trail benches",
        "Carlos's first reason has solid local evidence, yet his second sentence only states bench materials without explaining how that supports adding benches",
      ],
      correct: 2,
    },
    reteach:
      "Put every argument on a balanced two-pan Critique Scale. First, underline the CLAIM in green and number each REASON (1, 2). Next, inspect each reason for a 'Proof Partner': does it have real numbers, a survey, an eyewitness record, or an expert fact standing beside it? Put evidence-backed reasons in the STRONG pan. Put unsupported guesses, extreme words ('always,' 'never,' 'every single person'), or off-topic reasons in the SHAKY pan. A great critique always names one item from each pan respectfully!",
    transfer: {
      setting: "Reading a local newspaper letter",
      prompt: "In your hometown paper, a letter argues: 'The city should keep Elm Library's bookmobile running this summer. Last summer the bookmobile lent 2,400 children's books to four rural crossroads far from downtown (Library Annual Report). Also, anyone who votes against a bookmobile obviously dislikes reading completely!' What is one strength and one weakness of this letter?",
      choices: [
        "Strength: cites the Library Annual Report's 2,400 rural book loans; Weakness: attacks opponents' motives without evidence instead of addressing budget or routing questions",
        "Strength: insults people who ask budget questions; Weakness: includes official book-loan numbers from the Library Annual Report",
        "Strength: hides its claim until another issue; Weakness: mentions rural crossroads near Elm Library",
      ],
      correct: 0,
    },
    show: {
      prompt: "Read Sam's short speech: 'Claim: Our class should donate our bake-sale earnings ($140) to the County Animal Shelter. Reason 1: The shelter's director sent a list showing $140 buys 20 bags of puppy food and 15 warm blankets. Reason 2: Dogs are cuter than park trees, and park trees never wag their tails.' Which critique identifies Sam's claim, reasons, one strength, and one weakness accurately?",
      choices: [
        "Sam has no claim; his strength is comparing dogs to trees; his weakness is mentioning $140 from the bake sale",
        "Claim: donate $140 to the animal shelter; Strength: Reason 1 backs the claim with concrete shelter-director supply figures; Weakness: Reason 2 relies on a playful personal preference rather than comparing community need",
        "Both Reason 1 and Reason 2 are equally strong scientific data points proving park trees do not need care",
      ],
      correct: 1,
      rubric: {
        what: "identifying claim and reasons in another person's argument and pointing out one specific strength and one specific weakness",
        notYet: "Simply says 'I agree' or 'I dislike it' without identifying the claim, reasons, an evidence strength, and a specific weakness.",
        partly: "Identifies the claim and either a strength or a weakness, needing a cue to weigh both evidence-backed reasons and shaky unsupported claims.",
        yes: "Accurately identifies the argument's claim and reasons and clearly explains both one evidence-based strength and one specific weakness.",
      },
    },
  },

  "c3.3.d4.com.5": {
    materials: "Town Crosswalk Draft Explanation card, Build-Inspector checklist (Order, On-Topic, Complete Steps, Backed Details), and Revision-Fix strips",
    stimulus:
      "Draft Explanation — How a Neighborhood Crosswalk Proposal Becomes Real\n(1) First, residents notice children crossing busy Birch Street safely is hard and write a formal proposal to Town Council.\n(2) Next, the street crew paints bright white crosswalk stripes on Monday morning.\n(3) My uncle once owned a shiny yellow pickup truck with big tires.\n(4) Finally, Town Council holds a public meeting, checks the traffic study, and votes to approve the crosswalk budget.",
    teach:
      "Just as engineers inspect a bridge's build before traffic rolls across, social studies thinkers inspect an explanation's build to check three core supports: Does it keep logical ORDER? Does it stick ON TOPIC without detours? And are all key STEPS and backing examples present? Inspect the Draft Explanation for Birch Street's crosswalk: first, Sentence (2) and Sentence (4) are flipped out of order—a street crew cannot legally paint crosswalk stripes BEFORE Town Council meets and votes to approve the budget! Second, Sentence (3) about an uncle's shiny yellow pickup truck wanders completely off topic. Spotting those exact build glitches lets us recommend crisp, actionable fixes.",
    guided: {
      prompt: "Inspect the Draft Explanation of how the Birch Street crosswalk becomes real. Which two build flaws need fixing?",
      choices: [
        "Sentence (1) is off topic, and Sentence (3) explains the town budget approval clearly",
        "The sequence is backwards (painting stripes appears before Town Council votes to approve funding) AND Sentence (3) about the yellow pickup truck goes off topic",
        "The explanation has zero flaws because street crews always paint stripes before city councils hold meetings",
      ],
      correct: 1,
      hint: "Check whether Sentence (2) can happen before Sentence (4), and spot the sentence that strays completely away from crosswalk approvals.",
    },
    practice: {
      prompt: "Inspect this student's explanation of how apples move from orchard to school lunch tray: 'Step 1: Orchard pickers harvest ripe apples in October. Step 2: Students bite into crunchy sliced apples in the cafeteria.' What build flaw weakened this explanation, and what is the best fix?",
      choices: [
        "It included too many orchard steps; fix by deleting Step 1",
        "It wandered off topic onto yellow trucks; fix by erasing 'October'",
        "It skipped crucial middle steps; fix by adding washing, packing, refrigerated shipping, and cafeteria delivery between Step 1 and Step 2",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each build flaw spotted in a draft explanation to the exact revision fix that repairs it.",
      pairs: [
        ["Draft puts 'painted crosswalk stripes' before 'council voted to approve'", "Reorder steps into accurate cause-and-effect sequence"],
        ["Draft inserts 'my uncle drove a bright yellow pickup truck'", "Cut the off-topic sentence to stay focused"],
        ["Draft jumps straight from 'sheared sheep' to 'finished wool coat'", "Insert missing middle steps (washing, spinning, weaving)"],
        ["Draft writes 'canals helped towns grow somehow' with zero facts", "Add a concrete example or data detail backing the point"],
      ],
    },
    check: {
      prompt: "Nora checks a classmate's explanation of why early prairie towns grew along railroad lines: 'First, trains carried lumber and plows across flat plains. Second, hotels and grain elevators opened next to train depots. Third, penguins live on icy Antarctic coasts.' Which feedback is most helpful and specific?",
      choices: [
        "Keep the clear sequence of the first two sentences, cut the off-topic penguin sentence, and add a concrete town example or shipping detail",
        "Delete the first two sentences about trains and expand the paragraph into a report on Antarctic penguins",
        "Leave the penguin sentence in because every social studies explanation needs one surprise animal fact",
      ],
      correct: 0,
    },
    reteach:
      "Run every draft explanation through a three-light Build Inspector check before giving feedback. Light 1 (Order Check): trace the arrow from Step 1 to the last step—did anything happen out of time order or skip a necessary bridge step? Light 2 (Topic Fence): does every single sentence sit INSIDE the topic fence, or did an unrelated tangent sneak in? Light 3 (Example Check): are the claims backed by at least one concrete example or detail? Name the exact glitch you caught and pair it with ONE concrete fix!",
    transfer: {
      setting: "Peer-editing a museum brochure",
      prompt: "You peer-edit a brochure explaining how recycling turns plastic bottles into fleece jackets: '(1) Families rinse bottles and place them in blue curbside bins. (2) Shoppers buy warm fleece jackets off winter store racks. (3) Blue is the nicest color for curbside bins. (4) Sorting plants shred clean plastic into tiny flakes and spin them into polyester fiber.' Which two fixes repair the brochure's build?",
      choices: [
        "Keep Sentence (3) as the headline and delete Sentence (4) because spinning fiber sounds technical",
        "Reverse Sentences (1) and (2) so families rinse warm winter jackets inside blue bins",
        "Cut off-topic Sentence (3) and move Sentence (4) ahead of Sentence (2) so shredding and spinning happen before shoppers buy finished jackets",
      ],
      correct: 2,
    },
    show: {
      prompt: "Inspect this draft explaining how a community garden prevented corner-lot flooding: '(1) Heavy rains once pooled mud across the empty paved lot on Oak Street. (2) Yesterday I ate two peanut-butter sandwiches after soccer. (3) Soon tomatoes and native sedges soaked up rainwater cleanly without muddy puddles.' Which critique best marks the flaws AND suggests concrete fixes?",
      choices: [
        "Marks two flaws—Sentence (2) goes off topic AND the draft skips the middle step of how neighbors broke up pavement and added absorbent soil/plants—and suggests cutting Sentence (2) while adding that missing middle step with a concrete detail",
        "Says the explanation has perfect order and complete steps because peanut-butter sandwiches explain why mud disappeared",
        "Suggests deleting Sentence (1) and Sentence (3) so only the soccer snack sentence remains",
      ],
      correct: 0,
      rubric: {
        what: "critiquing an explanation's sequence, topic focus, completeness, and backing details and suggesting a concrete revision fix",
        notYet: "Gives only a vague compliment or complaint without pinpointing a skipped step, sequence error, off-topic line, or concrete fix.",
        partly: "Spots one flaw such as an off-topic sentence, needing a prompt to catch a skipped/out-of-order step or propose a clear revision fix.",
        yes: "Accurately pinpoints sequence errors, skipped steps, or off-topic lines in a draft explanation and recommends specific, constructive fixes.",
      },
    },
  },
};



