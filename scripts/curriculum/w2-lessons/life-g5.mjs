/**
 * Wave 2 Grade 5 Life Skills lessons (`life-g5`, Compass).
 *
 * Covers all 20 Grade 5 life-skills standards across self-advocacy, money and
 * budgeting, safety, everyday sequencing, daily living, digital life, and
 * community access. Every lesson delivers a full 7-phase instructional loop
 * with age-respectful Grade 5 voice, concrete shared reference artifacts
 * (`stimulus`), self-paced access honoring AAC/text/cards/speech/mobility
 * choices, verified math and schedules, length-balanced choices, and
 * observable rubrics.
 */

export const lessons = {
  // ===========================================================================
  // SELF-ADVOCACY (3 skills)
  // ===========================================================================

  "aivo.life.5.ask-before-frustration": {
    materials:
      "early-cue signal card, support-menu reference strip (break, visual timer, step checklist, adult check-in), and AAC or text request cards",
    stimulus:
      "Support Menu — Room 204\nEarly Cues: re-reading the same line twice | shoulders tightening | staring at Step 1 unsure where to begin | room noise making focus harder\nAvailable Supports: 3-minute calm break | visual sand timer | larger-print or step-by-step card | noise-reducing headphones | teacher check-in\nWays to Request: tap AAC button | hand over cue card | raise hand | pass a brief note",
    teach:
      "Waiting until a task feels completely overwhelming makes solving the problem much harder than making one small change early. Start by learning your own first cues—such as re-reading the same sentence twice, feeling tension in your jaw or shoulders, or stalling on Step 1. The moment you spot an early cue, pick one support from your menu that matches the barrier and request it in whatever mode fits you best—speech, a desk card, text, or AAC. Notice right away how that small adjustment clears the path for your very next step.",
    guided: {
      prompt:
        "Maya is assembling a five-step paper watershed model and realizes she has read Step 2 three times while her shoulders tighten because the diagram arrows overlap. Using the Support Menu, what is her strongest next move?",
      choices: [
        "Use her AAC button or cue card to ask for a clearer Step 2 step-card before continuing",
        "Keep staring silently at the overlapping diagram arrows until clean-up time so nobody sees she is stuck",
        "Fold up the unfinished paper watershed model and ask the teacher to skip the remaining project steps",
      ],
      correct: 0,
      hint: "Match the specific barrier—overlapping diagram arrows—to a tool that clarifies Step 2 right when the first cue appears.",
    },
    practice: {
      prompt:
        "During a lively fifth-grade circuit lab, Leo finishes writing his title and notices nearby scraping chairs breaking his concentration before he starts wiring Step 1. Which request fits his early cue and helps him move cleanly into the next step?",
      choices: [
        "Ask for a brand-new title worksheet even though his written heading is already neat and finished",
        "Show his desk cue card for noise-reducing headphones, then begin wiring Step 1 calmly",
        "Step away from his lab partner without explaining anything and wait outside the room until recess",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each early cue on a classroom task to the support tool that fits the barrier directly.",
      pairs: [
        [
          "Re-reading crowded directions three times without starting",
          "Request a larger-print or one-step-at-a-time card",
        ],
        [
          "Hallway chatter making it hard to track a math table",
          "Put on noise-reducing headphones",
        ],
        [
          "Gripping your pencil tight after a tricky fraction step",
          "Take a 3-minute calm break before retrying",
        ],
        [
          "Feeling unsure how long clean-up will last",
          "Place a visual sand timer on the corner of your desk",
        ],
      ],
    },
    check: {
      prompt:
        "Why does asking for a relevant support at your very first cue work better than pushing through until frustration peaks?",
      choices: [
        "Because classroom helpers only hand out support tools during the opening five minutes of a lesson",
        "Because requesting any desk support automatically excuses you from completing the remaining project steps",
        "Because an early, matched adjustment keeps you steady and makes the very next step manageable",
      ],
      correct: 2,
    },
    reteach:
      "Think of an early cue like the amber warning light on a bike trail before a steep hill—it is useful information, not a setback. Pick one physical or focus signal you recognize easily, pair it with a favorite tool on your desk strip, and rehearse one effortless way to ask (a single card tap, AAC icon, or five-word note). Once the tool arrives, pause for one breath and test how the very next action feels lighter.",
    transfer: {
      setting: "After-school chess club",
      prompt:
        "At chess club, Amir opens a puzzle booklet and notices the tiny board coordinates blurring together on puzzle two, making him squint and lose his place. How should he use an early support so he can keep solving?",
      choices: [
        "Pass the coach a brief note requesting a larger-print puzzle sheet or a real board for puzzle two",
        "Guess random moves through all ten puzzles so he finishes the booklet without mentioning the tiny print",
        "Shut the puzzle booklet right on puzzle two and tell the coach that coordinates are too small to try",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Sofia is following a folded-paper crane guide and catches herself refolding the exact same corner twice on Step 3 while her hands start feeling tense. Which response shows catching an early cue, requesting a fitting support, and using it on the next step?",
      choices: [
        "Keep pressing Step 3 harder until the paper rips, then drop the unfinished square into the recycling bin",
        "Tap her AAC or cue card for one quick demo of Step 3, watch the fold once, and complete Step 4 herself",
        "Put on noise-reducing headphones even though the classroom is already quiet and the fold is the real block",
      ],
      correct: 1,
      rubric: {
        what: "noticing an early cue of difficulty, requesting a matched support through an accessible mode, and applying it to the next step",
        notYet:
          "Continues working through mounting frustration without signaling a cue, or picks a support unrelated to the barrier.",
        partly:
          "Identifies an early cue and requests help when reminded, needing a prompt to match the tool to the next step.",
        yes: "Independently spots an early sign of difficulty, communicates a specific relevant support request via any accessible mode, and shows how it improves the next step.",
      },
    },
  },

  "aivo.life.5.describe-learning-difference": {
    materials:
      "strength-and-access planning card, audience-choice chart (share now, share later, keep private), and AAC or text message templates",
    stimulus:
      "My Learning Profile Card (Sharing Is Always Your Choice)\n1. Plain, positive description: 'My brain tracks spoken directions best when I can also see written steps.'\n2. Helpful access tool: 'A printed step card or highlighted checklist helps me work independently.'\n3. Audience choice: Share with a teacher | Share with a trusted club leader | Decline to share right now",
    teach:
      "Talking about how you learn is a practical communication skill, and you always stay in charge of when and with whom you share. When you choose to tell an adult or teammate about a learning difference, plain and respectful words work much better than technical labels: state one clear fact about how your brain processes information, then pair it with one concrete access tool that helps you thrive. Just as important, you never owe private medical or personal details to someone you do not want to tell—a polite decline protects your boundaries.",
    guided: {
      prompt:
        "Jordan wants to let a new art teacher know about his dyslexia using plain, positive words paired with one helpful access tool. Which note fits best?",
      choices: [
        "I learn art skills well from demos, and written steps go smoothly when I have audio or step icons",
        "I am terrible at reading any studio handout, so please never give me written instructions in art class",
        "I need to read my full private school evaluation aloud to my entire table before starting our painting",
      ],
      correct: 0,
      hint: "Look for respectful everyday wording that pairs how Jordan learns with one practical access support.",
    },
    practice: {
      prompt:
        "During an after-school robotics club, an acquaintance asks Jordan loudly, 'Why are you wearing those headphones? What is wrong with your ears?' Jordan does not want to discuss his sensory processing difference with that peer. What choice respects his privacy?",
      choices: [
        "Pull off the headphones right away even though the clattering parts make building uncomfortable for him",
        "Explain his full school support plan and sensory evaluation in detail so the acquaintance stops asking",
        "Keep private details to himself by saying, 'They help me focus,' and returning calmly to his build",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each student statement or decision to the self-advocacy skill it demonstrates.",
      pairs: [
        [
          "Written bullet points help me track multi-step science labs",
          "Plain description paired with an access need",
        ],
        [
          "Deciding to tell only the camp coach rather than the whole group",
          "Intentional audience choice",
        ],
        [
          "Saying 'I prefer not to talk about that right now'",
          "Respectful decision to keep information private",
        ],
        [
          "Handing a substitute a typed card or AAC note",
          "Accessible way to share on your own terms",
        ],
      ],
    },
    check: {
      prompt:
        "When you choose to describe a learning difference to a teacher or coach, why does adding one concrete access tool make the message much more useful?",
      choices: [
        "Because teachers cannot offer any classroom accommodation unless a student recites clinical medical terms",
        "Because it shows the adult directly which practical tool supports your independence right away",
        "Because naming one classroom tool requires every other student at the table to use that exact same tool",
      ],
      correct: 1,
    },
    reteach:
      "Picture a two-sentence backpack tag you control completely: Sentence 1 says how your brain works best in plain words ('I organize ideas best when I talk them through or use speech-to-text'). Sentence 2 names the access support ('Using voice typing lets me write full drafts independently'). Before sharing that tag, always ask yourself one gatekeeper question: 'Do I want THIS person to know right now?' Yes, later, and no are all valid answers.",
    transfer: {
      setting: "Summer library coding camp",
      prompt:
        "Before a week-long coding camp starts, Priya decides she wants the camp instructor—and nobody else—to know that visual flowcharts help her follow spoken directions smoothly. How should she carry out her plan?",
      choices: [
        "Give the instructor a brief private note explaining that visual flowcharts help her follow coding steps",
        "Announce her private school learning file over the camp microphone during group icebreakers on day one",
        "Skip telling the instructor anything and sit out every coding activity that includes spoken directions",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Mateo communicates with an AAC tablet and wants a substitute teacher to understand how he participates during class discussions without sharing personal medical history with the whole room. Which choice shows plain, positive self-advocacy with clear audience choice?",
      choices: [
        "Ask the substitute to skip calling on him all week because explaining an AAC tablet takes too long",
        "Post a full copy of his confidential support plan on the hallway bulletin board for everyone to see",
        "Privately show a card: 'I answer with my AAC tablet—please pause a moment so I can build my reply'",
      ],
      correct: 2,
      rubric: {
        what: "describing a learning difference and related access need in plain, positive words while choosing the audience or declining to share",
        notYet:
          "Uses self-critical wording, omits a practical access need, or treats personal disclosure as mandatory for every listener.",
        partly:
          "States a plain description or an access need with guidance, needing a reminder to pair both parts or clarify audience choice.",
        yes: "Selects or composes an accurate, positive description paired with one concrete access tool and deliberately chooses an appropriate recipient or declines to share.",
      },
    },
  },

  "aivo.life.5.share-at-own-meeting": {
    materials:
      "student meeting-prep planner (Strength + Example + Support Need), slide or card templates, AAC or voice-recording option, and presenter-choice card",
    stimulus:
      "Student Voice Planner — Grade 5 Support / IEP Meeting\n• My Strength (with example): 'I build clear science models and remember visual diagrams well.'\n• One Support That Helps Me: 'Using a graphic organizer before drafting paragraphs helps me turn ideas into sentences.'\n• How I Choose to Share: Read aloud myself | Play a short audio/video clip | Show 2 slides | Tap AAC buttons | Authorize my teacher or caregiver to share my note",
    teach:
      "A support or IEP meeting is about your school day, so your perspective belongs right at the center of the plan. Preparing ahead makes sharing comfortable: write or record one real strength backed by a classroom example, plus one specific support tool or routine that helps you learn independently. You also get to decide HOW your message reaches the team—speaking live, showing two slides, playing a short recording, using AAC, or authorizing a trusted adult to read your exact words.",
    guided: {
      prompt:
        "Devon is getting ready for his Grade 5 support meeting using the Student Voice Planner. Which prepared note gives the team both a clear strength and an actionable support need?",
      choices: [
        "Strength: 'Grid paper helps me solve multi-step math.' Need: 'Quiet test check-ins help me show my work.'",
        "Strength: 'Fifth grade is mostly okay so far.' Need: 'I have no ideas, so the adults can choose for me.'",
        "Strength: 'I never use any tools at school.' Need: 'Please take every classroom support off my plan now.'",
      ],
      correct: 0,
      hint: "Check that the note names one concrete strength AND one specific tool or routine that helps Devon in class.",
    },
    practice: {
      prompt:
        "Maya prepared strong notes naming her strength in oral storytelling and asking for speech-to-text on long essays, yet talking live in front of six adults makes her stomach twist. Which delivery plan honors her voice?",
      choices: [
        "Leave her prepared notes folded inside her backpack because students must speak live to participate",
        "Share through slides, a short recording, AAC, or by asking a trusted adult to read her exact note",
        "Wait until after the meeting ends and hope the team figures out on its own that voice typing helps",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each step of preparing for a support meeting to how it strengthens your contribution.",
      pairs: [
        [
          "Naming a classroom strength with a real example",
          "Shows the team what already works well for you",
        ],
        [
          "Requesting one concrete tool or routine",
          "Tells teachers how to support your independence",
        ],
        [
          "Picking slides, AAC, audio, or a trusted reader",
          "Lets you share in the format that feels most comfortable",
        ],
        [
          "Reviewing your draft the day before the meeting",
          "Makes sure the final message matches what you want heard",
        ],
      ],
    },
    check: {
      prompt:
        "Why does including a fifth-grade student's own perspective improve a support or IEP meeting?",
      choices: [
        "Because students are legally required to write and sign every official district meeting form alone",
        "Because adults cannot review any school goals until a student delivers a ten-minute spoken speech",
        "Because you experience your school day firsthand and know which supports truly help you participate",
      ],
      correct: 2,
    },
    reteach:
      "Think of your meeting contribution as a two-card spotlight you design ahead of time. Card 1 says 'What shines for me'—one honest strength plus where it shows up in class. Card 2 says 'What unlocks the next step'—one support that helps on a specific subject or transition. Then choose your favorite microphone: your own voice, an AAC message, a recorded clip, a slide deck, or a trusted partner reading your words.",
    transfer: {
      setting: "Transition meeting for Grade 6",
      prompt:
        "Before moving to middle school, Sam builds two slides for his transition team. Slide 1 shares his strength in organizing group science labs. What belongs on Slide 2 to give his sixth-grade teachers helpful direction on day one?",
      choices: [
        "One concrete support—like a hallway map and locker card during week one—plus his check-in preference",
        "A complete list of his fifth-grade classmates' lunch periods without mentioning any personal support",
        "A slide explaining that sixth-grade classes never permit written checklists, maps, or visual cues",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Elena uses an AAC tablet and wants her support team to know she excels at gathering nature facts during research projects and that receiving vocabulary word banks before science quizzes helps her respond accurately. Which action demonstrates bringing her perspective to the meeting?",
      choices: [
        "Skip preparing any meeting note because AAC devices are not accepted during formal school meetings",
        "Prepare her research strength and word-bank request, then play her AAC message or authorize a slide share",
        "Share a slideshow of her favorite weekend snacks without naming a learning strength or classroom support",
      ],
      correct: 1,
      rubric: {
        what: "preparing and sharing a strength and one support need for an IEP or support meeting through a chosen accessible mode",
        notYet:
          "Omits either a personal strength or a specific support need, or leaves meeting input entirely unplanned.",
        partly:
          "Names a strength or a support need with prompting, needing guidance to make it concrete or select a comfortable delivery format.",
        yes: "Prepares a clear contribution naming one strength and one specific support need, and delivers or authorizes sharing it via AAC, slides, recording, text, or speech.",
      },
    },
  },

  // ===========================================================================
  // MONEY & BUDGETING (2 skills)
  // ===========================================================================

  "aivo.life.5.budget-small-event": {
    materials:
      "class-event supply catalog cards, itemized budget worksheet, pencil, and a basic calculator",
    stimulus:
      "Science Showcase Refreshment Catalog — Fixed Cap: $24\n• Pretzel bags (serves 6): $4 each\n• Apple slice packs (serves 6): $5 each\n• Paper cup sleeves (24 cups): $3 each\n• Lemonade pitchers (serves 12): $6 each\n• Napkin packs (50 napkins): $2 each\n• Decorative banner roll: $5 each",
    teach:
      "Planning a class event on a fixed budget takes three organized math moves: list every item with its quantity and unit price, multiply to find each line cost and add them into a grand total, then compare that total against your spending cap. Suppose you draft snacks for 12 guests: 2 pretzel bags ($8) + 1 apple pack ($5) + 1 lemonade pitcher ($6) + 1 cup sleeve ($3) + 1 banner roll ($5) = $27, which is $3 over our $24 cap. Instead of cutting drinks or cups, revise one optional choice—swap out the $5 banner roll and add a $2 napkin pack—and recalculate: $8 + $5 + $6 + $3 + $2 = $24, right inside the limit.",
    guided: {
      prompt:
        "Using the Science Showcase catalog ($24 cap for 12 guests), Elena drafts 2 apple slice packs ($5 each), 2 lemonade pitchers ($6 each), and 1 paper cup sleeve ($3), totaling $25. Which single revision brings the plan inside $24 while still serving all 12 guests?",
      choices: [
        "Cut the $3 cup sleeve and keep both lemonade pitchers even though guests have no cups for drinks",
        "Drop from 2 pitchers to 1 pitcher ($6), since one serves all 12 guests, lowering the total to $19",
        "Add a $2 napkin pack and hope the checkout clerk rounds the $27 shopping bill back down to $24",
      ],
      correct: 1,
      hint: "Check how many guests one lemonade pitcher serves ($6) and subtract the cost of the extra pitcher from $25.",
    },
    practice: {
      prompt:
        "A fifth-grade book swap has a $20 cap for 16 students. The draft list includes 2 juice jugs at $4 each, 2 cracker boxes at $4 each, and 2 sticker sheets at $3 each (totaling $22). One sticker sheet holds 24 stickers—already plenty for all 16 students. Which revision keeps snacks, drinks, and stickers for everyone under the cap?",
      choices: [
        "Drop both juice jugs so the bill falls to $14, leaving all sixteen students with crackers and no drinks",
        "Keep every item on the original list because $22 is only two dollars higher than the $20 budget limit",
        "Buy 1 sticker sheet instead of 2, reducing the total from $22 to $19",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each event-budgeting step to the question it answers accurately.",
      pairs: [
        [
          "Multiply quantity by unit price on each row",
          "How much does this specific supply line cost?",
        ],
        [
          "Sum all line-item subtotals together",
          "Does the draft plan fit inside our spending cap?",
        ],
        [
          "Separate essential guest items from optional extras",
          "Which single item can we adjust without leaving guests short?",
        ],
        [
          "Add the updated rows one more time after editing",
          "Does the revised shopping list stay within the limit?",
        ],
      ],
    },
    check: {
      prompt:
        "A craft station for 10 students has an $18 cap. The draft plan lists 2 glue-stick packs at $4 each, 3 paper packs at $3 each, and 1 glitter set at $4. Each paper pack holds 50 sheets, and the group only needs 30 sheets total. Which calculation correctly identifies the original total and a valid revision?",
      choices: [
        "Draft totals $21 ($3 over cap); buying 2 paper packs instead of 3 brings the total to $18",
        "Draft totals $11 ($4 + $3 + $4 without quantities), leaving $7 extra for two more glitter sets",
        "Draft totals $21; cutting both glue-stick packs lowers the total to $13 even though glue is required",
      ],
      correct: 0,
    },
    reteach:
      "Picture your budget worksheet as a balance scale with your spending cap sitting on one pan. First write a neat four-column table: Item | Quantity | Price Each | Line Total, so you never forget to multiply when buying more than one. Add the Line Total column to weigh your draft. If the total tips past the cap, trim an extra duplicate or optional decoration—never the core supplies guests depend on—and re-add to prove the scale sits safely at or below the limit.",
    transfer: {
      setting: "Robotics club showcase",
      prompt:
        "The robotics club has $30 for its demo booth. The draft plan lists 2 poster boards at $5 each, 3 battery packs at $6 each, and 1 roll of mounting tape at $4 (totaling $32). The demo robot only runs through 2 battery packs all afternoon. Which revised shopping list stays inside $30 without missing booth essentials?",
      choices: [
        "2 poster boards ($10), 3 battery packs ($18), and zero tape rolls for $28, with nothing to hang charts",
        "2 poster boards ($10), 2 battery packs ($12), and 1 tape roll ($4) for a $26 total",
        "1 poster board ($5), 3 battery packs ($18), and 2 rolls of mounting tape ($8) for a $31 total",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A music-sharing afternoon for 15 guests has a $25 cap. The draft lists 3 fruit trays at $6 each, 2 water cases at $4 each, and 1 napkin pack at $2. Each fruit tray serves 8 guests. Which response accurately totals the draft and revises one choice to meet the cap?",
      choices: [
        "Draft totals $12 ($6 + $4 + $2), leaving enough room to buy two more fruit trays inside $25",
        "Draft totals $28; remove both water cases so the bill drops to $20 while leaving guests no drinks",
        "Draft totals $28; switch to 2 fruit trays (serving 16 guests) to lower the total to $22",
      ],
      correct: 2,
      rubric: {
        what: "listing quantities and unit prices, calculating an event total accurately, and revising one choice to stay within a fixed budget cap",
        notYet:
          "Adds unit prices without multiplying quantities, leaves the grand total above the cap, or removes an essential supply needed by guests.",
        partly:
          "Computes line totals accurately with a cue, needing help choosing a practical revision or recalculating the final total.",
        yes: "Accurately calculates quantities, line costs, and grand total against the cap, then revises one sensible choice so the updated plan serves the event within budget.",
      },
    },
  },

  "aivo.life.5.compare-unit-sizes": {
    materials:
      "grocery shelf price-tag cards, unit-rate division workspace, and a four-function calculator",
    stimulus:
      "Neighborhood Market — Shelf Price Tags\n• Trail Mix A: 8 oz bag for $4.00\n• Trail Mix B: 12 oz bag for $5.40\n• Yogurt Pack C: 4 cups for $3.60\n• Yogurt Pack D: 6 cups for $4.80\nRule: Unit Price = Total Price ÷ Number of Same Units",
    teach:
      "A lower shelf price does not automatically mean a better bargain when two packages hold different amounts. To compare fairly, put both packages on the exact same scale by dividing each total price by its quantity in matching units. On our shelf card, Trail Mix A costs $4.00 ÷ 8 oz = $0.50 per ounce, while Trail Mix B costs $5.40 ÷ 12 oz = $0.45 per ounce—so Trail Mix B gives the better unit price. Still, a thoughtful shopper also checks real-life limits: if you only have $4.50 in your pocket or cannot finish a big bag before it goes stale, the smaller pack can still be the wiser choice.",
    guided: {
      prompt:
        "Compare Yogurt Pack C (4 cups for $3.60) and Yogurt Pack D (6 cups for $4.80) from the shelf card. Which unit-price calculation and conclusion is accurate?",
      choices: [
        "Pack C has the lower unit price simply because $3.60 is a smaller shelf price than $4.80",
        "Pack C is $1.20 per cup and Pack D is $1.25 per cup, making Pack C the lower unit price",
        "Pack C is $0.90 per cup and Pack D is $0.80 per cup, making Pack D the lower unit price",
      ],
      correct: 2,
      hint: "Divide $3.60 by 4 cups and divide $4.80 by 6 cups, then compare the cost of one single cup.",
    },
    practice: {
      prompt:
        "Fresh blueberries cost $3.00 for a 6-ounce carton or $4.50 for a 10-ounce carton. Which choice computes the better unit price accurately AND names a practical reason someone might still buy the other carton?",
      choices: [
        "10 oz is lower ($0.45 vs. $0.50/oz), yet one person might buy 6 oz so berries stay fresh",
        "6 oz is lower ($0.45 vs. $0.50/oz), so buying the 10-ounce carton never saves any money per ounce",
        "Both cartons cost $0.50 per ounce, so shoppers should simply pick whichever lid snaps shut easiest",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each shopping comparison clue to the unit-price or decision step it calls for.",
      pairs: [
        [
          "Two cereal boxes list total dollars and total ounces",
          "Divide each box's price by its ounce count",
        ],
        [
          "One juice jug uses liters and another uses milliliters",
          "Convert both containers to the same unit before dividing",
        ],
        [
          "A giant yogurt tub costs less per cup but expires in two days",
          "Check whether you can finish it before food goes to waste",
        ],
        [
          "A bulk pack lowers the per-bar price but exceeds your cash today",
          "Match the package size to your actual budget limit",
        ],
      ],
    },
    check: {
      prompt:
        "Store X sells 5 spiral notebooks for $7.50, and Store Y sells 8 identical notebooks for $10.40. Which store offers the lower cost per notebook?",
      choices: [
        "Store X at $1.25 per notebook because buying 5 notebooks costs fewer total dollars than buying 8",
        "Store Y at $1.30 per notebook ($10.40 ÷ 8), versus $1.50 per notebook ($7.50 ÷ 5) at Store X",
        "Both stores charge $1.45 per notebook because subtracting $7.50 from $10.40 leaves exactly $2.90",
      ],
      correct: 1,
    },
    reteach:
      "Think of unit price as asking, 'How much do I pay for ONE identical piece, cup, or ounce?' Always put dollars on top and units on the bottom—Total Price ÷ Quantity—and check that both packages use the same unit (convert kilograms to grams if they differ). Once the math reveals the cheaper per-unit option, run a quick reality check: Can I carry it, store it, finish it fresh, and afford the upfront cost today?",
    transfer: {
      setting: "Trail hike supply stop",
      prompt:
        "Before a two-day hike, Samir compares two pouches of dried mango: 5 ounces for $3.50 ($0.70 per ounce) and 10 ounces for $6.00 ($0.60 per ounce). His backpack is already near his comfortable weight limit and he only plans to eat 4 ounces on the trail. How should he apply both unit-price math and his trip situation?",
      choices: [
        "Buy the 10-ounce pouch automatically because a lower unit price must override weight and waste limits",
        "Divide 10 by $6.00 to get $1.67 per ounce and conclude the 5-ounce pouch costs less per ounce",
        "Recognize 10 oz costs less per ounce ($0.60 vs. $0.70), then choose 5 oz to keep his pack light",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compare two bags of dry pasta: Bag 1 holds 500 grams for $2.50, and Bag 2 holds 1 kilogram (1,000 grams) for $4.20. Which response puts both bags on the same scale and identifies the lower unit price accurately?",
      choices: [
        "Convert 1 kg to 1,000 g: Bag 1 is $0.50 per 100 g and Bag 2 is $0.42 per 100 g, so Bag 2 is lower",
        "Divide $2.50 by 500 and $4.20 by 1 without converting units so Bag 1 looks cheaper at half a cent",
        "Compare only the shelf prices ($2.50 against $4.20) and pick Bag 1 as the better unit rate",
      ],
      correct: 0,
      rubric: {
        what: "converting two packages into the same unit, dividing accurately for unit price, and weighing practical purchase factors",
        notYet:
          "Compares raw shelf totals without dividing by quantity, or mixes unmatched units like grams and kilograms.",
        partly:
          "Divides correctly when units already match, needing support to convert mismatched units or name a circumstance that changes the choice.",
        yes: "Aligns both offers to the same unit, calculates accurate unit prices to pick the better rate, and explains a realistic situation that could change the purchase decision.",
      },
    },
  },

  // ===========================================================================
  // SAFETY (3 skills)
  // ===========================================================================

  "aivo.life.5.first-aid-minor-cuts": {
    materials:
      "practice arm model, clean gauze pads, adhesive bandages, visual first-aid sequence strip, and adult-report cards",
    stimulus:
      "First-Aid Decision Guide — Minor Scrape vs. Immediate Escalation\nMinor Surface Scrape (small shallow scratch, light oozing that stops quickly):\n  1. Clean hands if possible, then rinse the scrape gently with cool running water.\n  2. Pat the skin around the scrape dry with clean gauze or a clean cloth.\n  3. Place a clean adhesive bandage over the scrape.\n  4. Tell a designated adult what happened (speech, text, or AAC).\nEscalate Immediately (DO NOT treat as a minor scrape):\n  • Heavy bleeding that keeps soaking a cloth  • Deep or gaping wound  • Glass or metal stuck in skin  • Head bump or feeling dizzy",
    teach:
      "Knowing how to care for a small surface scrape builds real independence—and knowing when to escalate immediately protects safety. For a shallow, minor scrape on a practice model or real skin, follow four calm steps in order: rinse gently with clean running water to remove grit, pat the surrounding skin dry with clean gauze, cover with a clean bandage, and tell a designated adult via speech, text, or AAC. Just as essential, check for red flags first: heavy bleeding, a deep cut, or an object stuck in the skin is NEVER a small-scrape job—get a designated adult or emergency help right away.",
    guided: {
      prompt:
        "On a practice arm model showing a tiny, shallow scrape from brushing against gravel with light dust and no heavy bleeding, which sequence follows the approved steps?",
      choices: [
        "Press an adhesive bandage straight over the gravel dust and skip telling any adult since it is tiny",
        "Rinse gently with clean water, pat around it dry, apply a clean bandage, and tell a designated adult",
        "Scrub the scrape firmly with a dry rough paper towel and leave it open so the air dries out the dust",
      ],
      correct: 1,
      hint: "Follow Steps 1 through 4 on the Minor Surface Scrape list in order, ending with notifying a designated adult.",
    },
    practice: {
      prompt:
        "In a backyard safety scenario, a friend slips near a cracked ceramic flowerpot and gets a deep forearm cut with steady, heavy bleeding that quickly soaks through a folded cloth. What is the right decision?",
      choices: [
        "Get a designated adult or emergency help right away instead of treating it as a minor scrape",
        "Rinse the deep cut slowly under the yard hose, press two strip bandages over it, and keep playing",
        "Wait ten minutes quietly on the bench to see if the steady bleeding stops before notifying an adult",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each first-aid scenario into either the approved minor-scrape routine or immediate adult escalation.",
      pairs: [
        [
          "Tiny paper cut on a fingertip with one small drop of blood",
          "Approved minor-scrape routine",
        ],
        [
          "Deep gash from a broken jar with steady bleeding",
          "Immediate adult escalation",
        ],
        [
          "Small skinned knee with light grass dust after a low trip",
          "Approved minor-scrape routine",
        ],
        [
          "Piece of glass still lodged inside a cut palm",
          "Immediate adult escalation",
        ],
      ],
    },
    check: {
      prompt:
        "Even after you rinse, dry around, and bandage a small surface scrape cleanly, why is telling a designated adult still required as Step 4?",
      choices: [
        "So the adult can peel the fresh bandage off right away and scrub the scratch with a dry towel",
        "Because adhesive bandages only stay stuck properly when an adult writes the time on the wrapper",
        "So an adult can verify the scrape is clean, confirm no extra care is needed, and watch healing",
      ],
      correct: 2,
    },
    reteach:
      "Use a quick two-gate safety check before touching any supply kit. Gate 1 asks: 'Is this truly minor?' If there is heavy bleeding, a deep gap, glass/metal stuck inside, or dizziness, stop right there and escalate to a designated adult immediately. Only if Gate 1 confirms a tiny surface scrape do you walk through Gate 2's four words: Rinse, Pat, Bandage, Tell—using speech, text, or AAC so an adult always knows.",
    transfer: {
      setting: "Neighborhood park skating path",
      prompt:
        "While skating slowly at the park, Elena scrapes her elbow slightly on the pavement—just a shallow surface scratch with a little grit and no heavy bleeding. She carries clean bandages and uses an AAC tablet. What follows the approved routine?",
      choices: [
        "Pull her sweatshirt sleeve down over the dusty scratch and wait until morning to mention the fall",
        "Rinse with clean water, pat dry, apply a bandage, and alert her caregiver using her AAC tablet",
        "Ask a nearby friend to blow air across the dusty scratch and tape a paper napkin over her elbow",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare two rehearsal cards: Card A shows a tiny surface scrape on a shin from a low shrub; Card B shows a deep cut across a hand with heavy bleeding that keeps soaking gauze. Which response shows accurate first-aid judgment across both cards?",
      choices: [
        "Use rinse, dry, bandage, and adult report for Card A, and escalate Card B to an adult immediately",
        "Follow the exact same rinse-and-small-bandage routine on both Card A and Card B before telling anyone",
        "Skip rinsing Card A to save water, and press three adhesive strips across Card B without calling help",
      ],
      correct: 0,
      rubric: {
        what: "following approved rinse-dry-bandage-report steps for a minor scrape while escalating serious wounds immediately",
        notYet:
          "Applies a bandage over uncleaned skin, omits telling an adult, or treats heavy bleeding and deep wounds as minor scrapes.",
        partly:
          "Completes minor-scrape steps in order with a reminder, needing support to distinguish when immediate escalation is required.",
        yes: "Demonstrates clean rinse, pat-dry, bandage, and accessible adult notification for minor scrapes, and reliably chooses immediate escalation for heavy bleeding or deep wounds.",
      },
    },
  },

  "aivo.life.5.refuse-and-report": {
    materials:
      "three-step safety plan card (Refuse/Exit, Move to Safety, Report), role-play scenario cards, and accessible refusal or AAC script strips",
    stimulus:
      "Three-Step Peer-Pressure Safety Plan\n1. Refuse or Exit: Give a firm 'No, I'm not doing that,' use an AAC refusal card, walk away, or close/mute the chat.\n2. Move to Safety: Head directly to a supervised area or a trusted adult—do not stay to debate.\n3. Report Concretely: Tell a trusted adult WHO asked, WHAT unsafe action they pushed for, and WHERE it happened.",
    teach:
      "Peer pressure can show up on a playground, in a hallway, or inside an online chat—and practicing a short three-step plan ahead of time makes acting decisively much easier. Step 1 is refusing or exiting cleanly using speech, an AAC refusal button, a card, or logging off. Step 2 is moving immediately to a safe, supervised place instead of staying to argue. Step 3 is giving a trusted adult the concrete facts—what unsafe thing was suggested and where—so an adult can keep everyone safe.",
    guided: {
      prompt:
        "Near the school bike racks after dismissal, two older kids dare Sam to climb over the closed maintenance fence onto a construction ramp and tease him to prove he is brave. Following the Three-Step Safety Plan, what is Sam's strongest sequence?",
      choices: [
        "Stand beside the closed fence arguing for several minutes to prove that climbing construction ramps is risky",
        "Say 'No, I'm not climbing,' walk to the supervised school entrance, and tell the duty teacher",
        "Climb halfway up the fence so the teasing stops, then promise the group to keep the dare a secret",
      ],
      correct: 1,
      hint: "Look for the option that completes all three steps: clear refusal, moving to a supervised safe spot, and reporting concretely.",
    },
    practice: {
      prompt:
        "Inside an online word-game chat during club time, another player keeps pressing Nadia to type her home street address and warns she will be removed from the team if she refuses. Which sequence carries out refuse, exit, and report digitally?",
      choices: [
        "Type only her street name without the house number so she stays on the online game team peacefully",
        "Keep replying inside the game chat to figure out why the player wants to know where her family lives",
        "Refuse to share any address, close the chat right away, and show the club teacher or caregiver",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each practiced safety response to its part of the Three-Step Safety Plan.",
      pairs: [
        [
          "Tapping an AAC 'No thanks, I am leaving' message and turning away",
          "Step 1: Refuse or exit",
        ],
        [
          "Walking straight to the library front desk or crossing guard",
          "Step 2: Move to a safe destination",
        ],
        [
          "Telling a caregiver clearly who asked, what they wanted, and where",
          "Step 3: Report the concrete concern",
        ],
        [
          "Logging out of a pushy group chat and showing a trusted adult",
          "Digital exit and adult report",
        ],
      ],
    },
    check: {
      prompt:
        "Why is leaving immediately for a safe place wiser than staying to win an argument with peers pushing an unsafe dare?",
      choices: [
        "Debating keeps you near the hazard, while leaving protects you and brings adult help sooner",
        "Walking away silently excuses you from ever having to report the unsafe dare to a trusted adult",
        "Arguing back loudly is only considered safe when peer pressure takes place indoors at school",
      ],
      correct: 0,
    },
    reteach:
      "Remember the three short signposts: Stop, Step, Share. Stop means giving one brief refusal—spoken, signed, tapped on AAC, or simply closing the screen—with zero long speeches. Step means moving your body straight to a safe destination like an office, lifeguard stand, or trusted adult. Share means handing that adult the exact picture—what was asked and where—because reporting an unsafe situation protects people rather than getting anyone in trouble for nothing.",
    transfer: {
      setting: "Community park frozen pond",
      prompt:
        "At a neighborhood park, a group invites Marcus to walk out onto a frozen drainage pond right past a 'Keep Off Thin Ice' sign. Marcus does not want to get pulled into a shouting match. What carries out his safety plan?",
      choices: [
        "Step one boot onto the edge of the pond to test whether the ice holds weight before deciding",
        "Say 'No, I'm staying off the ice,' walk to the park office or caregiver, and report the pond risk",
        "Head straight home quietly without telling any park staff while the others walk onto the thin ice",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "In a hallway rehearsal scene, two peers pressure Priya—who uses a communication card—to slip into an unlocked chemistry storage room and grab bottles for a prank. Which action demonstrates all three steps of refusing, exiting, and reporting?",
      choices: [
        "Shake her head once, stay watching from the doorway, and head to class afterward without telling staff",
        "Walk away to the gym and tell the coach only 'Someone acted odd' without naming the unlocked storage room",
        "Show her 'No, I'm leaving' card, go straight to the nearest teacher, and report the unlocked room",
      ],
      correct: 2,
      rubric: {
        what: "using an accessible refusal or exit, moving to a safe place, and reporting a concrete unsafe concern to a trusted adult",
        notYet:
          "Goes along with unsafe pressure, stays debating near the hazard, or omits telling a trusted adult what happened.",
        partly:
          "Refuses or walks away from pressure with prompting, needing support to select a clear safe destination or state concrete details when reporting.",
        yes: "Independently delivers a clear refusal or exit in an accessible mode, moves immediately to a safe location, and reports specific concern details to a trusted adult.",
      },
    },
  },

  "aivo.life.5.respond-smoke-alarm": {
    materials:
      "building floor-plan exit map, primary and alternate route tokens, smoke-blockage cards, and outdoor meeting-spot marker",
    stimulus:
      "Fire-Drill Exit Plan — Community Arts Center\n• Primary Exit (Route A): North Hallway → Front Ramp → Outdoor Maple Tree Meeting Spot\n• Alternate Exit (Route B — step-free): South Door → Side Walkway → Outdoor Maple Tree Meeting Spot\nCore Safety Rules: Leave belongings behind | Stay low below smoke if present (or take your verified accessible alternate route) | Once outside, STAY outside at the Maple Tree until cleared.",
    teach:
      "Practicing a smoke-alarm exit plan while everything is calm trains your brain to act smoothly if a real alarm sounds. Follow four non-negotiable habits: leave backpacks, coats, and devices behind; head out right away using your verified route—switching to your alternate exit if smoke blocks the first path, and staying low under smoke when moving through a smoky space; walk straight to your designated outdoor meeting spot; and stay outside without ever re-entering until firefighters or designated safety leaders give the clear signal.",
    guided: {
      prompt:
        "During a supervised drill at the Community Arts Center, the smoke alarm sounds and a red 'Smoke Blockage' card blocks the North Hallway while your tablet sits inside your backpack under the table. Using the map, what is your exact safe sequence?",
      choices: [
        "Pack your tablet into your backpack first, then walk past the North Hallway smoke card to exit faster",
        "Exit through the South Door and stand right beside the glass doorway so you can watch your backpack",
        "Leave your backpack behind, take alternate Route B via the South Door, and wait at the Maple Tree",
      ],
      correct: 2,
      hint: "Check which route avoids the North Hallway smoke card, leave items behind, and stay at the designated meeting spot.",
    },
    practice: {
      prompt:
        "In a home fire-drill scenario, light smoke is drifting near the ceiling along the only clear corridor to the porch door. Why does fire-safety training instruct people who can crawl or stoop to get low beneath smoke while plans also map clear step-free alternate exits?",
      choices: [
        "Smoke rises so cleaner air stays lower, and verified step-free alternates give everyone a safe exit",
        "Getting low lets residents reach under couches to collect shoes and backpacks before walking outside",
        "Smoke settles directly along the floorboards first, making air near the high ceiling easier to breathe",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each smoke-alarm drill event to the verified safety action.",
      pairs: [
        [
          "Alarm beeps while your coat and laptop rest on a chair",
          "Leave belongings behind and exit right away",
        ],
        [
          "Smoke blocks the primary hallway on the drill map",
          "Switch immediately to the verified alternate exit",
        ],
        [
          "You arrive at the Outdoor Maple Tree meeting spot",
          "Stay outside and check in with your group leader",
        ],
        [
          "Someone notices a forgotten phone still inside",
          "Never re-enter; wait for firefighters to clear the building",
        ],
      ],
    },
    check: {
      prompt:
        "Once your class reaches the Outdoor Maple Tree during a drill, a classmate says, 'I forgot my jacket inside—I will dart back in for a moment since it might just be a test.' Which rule answers that suggestion safely?",
      choices: [
        "Walk back inside together as long as the front entry lobby appears quiet and free of visible flames",
        "Get out and stay out—never re-enter for belongings until emergency responders clear the building",
        "Prop the South Door open with a bench so students can reach coats without walking down the hallway",
      ],
      correct: 1,
    },
    reteach:
      "Anchor the entire drill on four crisp phrases: Leave Things, Pick Clear, Go Low or Alternate, Stay at the Spot. First, belongings can be replaced—people cannot, so hands stay free. Second, check your primary exit and pivot smoothly to your verified alternate if smoke appears. Third, stay low beneath rising smoke if needed (or follow your building's accessible rescue-assistance or step-free exit plan). Fourth, plant your feet at the outdoor meeting spot and wait for the official all-clear.",
    transfer: {
      setting: "Public library second-floor study room",
      prompt:
        "While reading on the second floor of a public library with a caregiver, the smoke alarm flashes and chimes. The posted wall plan marks Stairwell East, a fire-rated Area of Rescue Assistance for mobility-device users, and an outdoor plaza lawn meeting spot. What follows the verified library plan?",
      choices: [
        "Ride the regular public elevator down to the lobby so you can carry your stack of library books outside",
        "Shut the study-room door and remain seated quietly until a librarian knocks to confirm if smoke is near",
        "Leave books behind, use the fire exit or rescue-assistance plan (never the elevator), and wait outside",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "On a home fire-drill map, Bedroom 2 has two exits: Door 1 into the central hall (marked with a 'Smoke' card today) and Door 2 onto the ground-floor back patio leading to the mailbox meeting spot. Which plan demonstrates the full smoke-alarm routine?",
      choices: [
        "Leave items behind, avoid smoky Door 1 by exiting Door 2 to the patio, and stay at the mailbox",
        "Grab a jacket and tablet, open Door 1 into the smoky hall to check the noise, and wait on the steps",
        "Exit through Door 2 to the mailbox, then walk back inside through the patio once the beeping pauses",
      ],
      correct: 0,
      rubric: {
        what: "selecting a clear verified exit route on a smoke-alarm plan, leaving belongings behind, and staying at the outdoor meeting spot",
        notYet:
          "Stops to pack belongings, selects a smoke-blocked path or regular elevator, or suggests re-entering the building before clearance.",
        partly:
          "Chooses a clear exit route with a reminder, needing guidance to recall leaving items behind or remaining at the designated meeting spot.",
        yes: "Accurately traces a clear verified or alternate exit route, applies low-below-smoke or accessible plan guidance, leaves items behind, and stays at the outdoor meeting spot.",
      },
    },
  },

  // ===========================================================================
  // EVERYDAY SEQUENCING (3 skills)
  // ===========================================================================

  "aivo.life.5.fix-direction-errors": {
    materials:
      "safe practice objects (unsealed envelope and blank card, battery flashlight), draft instruction strips, and sticky revision arrows",
    stimulus:
      "Draft Directions — Mailing a Thank-You Card\nStep 1: Seal the envelope flap shut with glue.\nStep 2: Write the street address and return address on the front.\nStep 3: Fold the thank-you card and slide it inside the envelope.\nStep 4: Place a postage stamp in the top-right corner.",
    teach:
      "Written instructions can look fine at a quick glance and still break down the moment someone tries them. The smartest way to debug everyday directions is to test them step by step on a safe object, watch closely for the exact moment a step becomes impossible because a prerequisite is missing or out of order, move or insert the needed step, and then run a second test to prove the repaired guide reaches the intended result.",
    guided: {
      prompt:
        "When you test the Draft Directions for Mailing a Thank-You Card with a real envelope and card, where does the job jam and what edit fixes it?",
      choices: [
        "Step 4 jams because a postage stamp must be stuck inside the folded card before writing an address",
        "Step 2 jams because street addresses can only be written after dropping the letter into a mailbox",
        "Step 1 seals the envelope before Step 3 puts the card in; move sealing right after Step 3",
      ],
      correct: 2,
      hint: "Try doing Step 1 literally with your hands, then ask what happens when you reach Step 3.",
    },
    practice: {
      prompt:
        "Noah tests written directions for replacing flashlight batteries: (1) Screw the tail cap tightly shut. (2) Slide out the old batteries. (3) Insert fresh batteries matching plus and minus marks. (4) Press the power button to test. Following Step 1 literally blocks Step 2! What repair fixes the dependency?",
      choices: [
        "Delete Step 4 because pressing the flashlight power switch does not help load batteries inside",
        "Start by unscrewing the cap first, screw it shut after Step 3, and test the switch again",
        "Swap Step 2 and Step 3 so the fresh batteries slide in ahead of removing the drained batteries",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each broken everyday instruction set to the dependency repair that makes it work.",
      pairs: [
        [
          "Fill cup with dirt → pour water → drop bean seed underneath wet mud",
          "Place the seed at planting depth before covering and watering",
        ],
        [
          "Spread jam on slice → drop jam-covered bread into toaster slots",
          "Toast plain dry bread first, then spread jam afterward",
        ],
        [
          "Zip backpack closed → place math binder and lunchbox inside",
          "Load supplies into the open bag first, then zip shut",
        ],
        [
          "Print final report → type the missing conclusion paragraph",
          "Finish typing and saving the conclusion before printing",
        ],
      ],
    },
    check: {
      prompt:
        "After editing a broken set of directions, why should you run a second test on the safe object instead of stopping right after writing the edit?",
      choices: [
        "A second test verifies no hidden snag remains and proves the edited steps reach the goal",
        "A second test is only necessary whenever written directions include ten or more numbered steps",
        "A second test allows you to erase Steps 1 and 2 once you remember how the object opens",
      ],
      correct: 0,
    },
    reteach:
      "Play 'literal robot' when repairing directions. Follow each sentence ONLY as written—do not let your brain silently fix a missing step for you. The instant the robot hits a locked door (like trying to slide a card into a sealed envelope or pour tiles out of an empty bag), drop a sticky arrow right there, move or add the prerequisite step in front of it, and replay the robot from Step 1 to verify a smooth finish.",
    transfer: {
      setting: "Classroom board-game setup",
      prompt:
        "A student-written setup sheet for a word-tile game reads: (1) Deal 7 tiles from the cloth bag to each player. (2) Pour all 100 tiles into the cloth bag and mix gently. (3) Place the score pad next to the board. On a trial run, Step 1 hits an empty bag! How should you repair and verify the guide?",
      choices: [
        "Delete Step 3 completely because paper score pads do not touch the tiles inside the cloth bag",
        "Keep Step 1 at the top and tell players to pretend they drew 7 tiles until they reach Step 2",
        "Move Step 2 ahead of Step 1 to fill the bag before dealing, then run a second setup test",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Inspect these draft directions for preparing an iced water bottle: (1) Twist the cap firmly onto the bottle. (2) Drop four ice cubes through the top opening. (3) Fill with cold tap water to the line. (4) Wipe the outside dry. Which revision fixes the blocked step and confirms the result?",
      choices: [
        "Remove Step 2 so no ice cubes are added while leaving the cap twisted firmly closed in Step 1",
        "Unscrew the cap first, add ice and water, twist the cap on, wipe dry, and test for leaks",
        "Move Step 4 to the very start while keeping Steps 1, 2, and 3 in their original sequence",
      ],
      correct: 1,
      rubric: {
        what: "testing written directions, repairing a missing or out-of-order dependency, and verifying the fix on a second attempt",
        notYet:
          "Accepts broken instructions as written or edits an unrelated step while leaving the blocked dependency intact.",
        partly:
          "Spots the step that stops working during a test, needing guidance to place the prerequisite correctly or verify with a second run.",
        yes: "Tests written steps accurately, repairs the missing or misplaced dependency, and confirms via a second trial that the instructions reach the intended result.",
      },
    },
  },

  "aivo.life.5.own-routine-checklist": {
    materials:
      "seven-day morning and evening routine log, dry-erase checklist board, repositionable cue cards, and colored markers",
    stimulus:
      "Seven-Day Routine Trial Log (✓ = completed, — = missed)\nMorning: 1. Eat breakfast (7/7 ✓) | 2. Brush teeth (7/7 ✓) | 3. Pack homework folder (Mon ✓, Tue —, Wed ✓, Thu —, Fri —) | 4. Put on shoes (7/7 ✓)\nEvening: 1. Plug in tablet charger (7/7 ✓) | 2. Lay out clothes (7/7 ✓) | 3. Place water bottle by sink (6/7 ✓; Wed —)",
    teach:
      "Building your own morning and evening checklists works best when you treat the first week as a calm trial rather than a pass-or-fail test. Track your marked items across seven days, celebrate every step that already clicks reliably, and look for any single action repeatedly missed or blocked. Instead of blaming yourself or abandoning the list, redesign the CUE for that sticky step—move a visual tag into your line of sight, adjust when the step happens, or pair it right beside a 7-for-7 anchor habit—and test the upgrade next week.",
    guided: {
      prompt:
        "Review the Seven-Day Routine Trial Log. Which step shows a repeated pattern of misses, and what cue revision addresses it directly?",
      choices: [
        "Remove 'Eat breakfast' because checking it off seven mornings in a row means it no longer belongs",
        "Discard both morning and evening lists because three misses prove checklists do not work well",
        "Revise 'Pack homework folder' (missed 3 days) by linking it to evening charging or tagging the bag",
      ],
      correct: 2,
      hint: "Find the step missed multiple days in the log and change its timing or physical reminder cue rather than scrapping what works.",
    },
    practice: {
      prompt:
        "Over a seven-day evening trial, Keiko completes brushing teeth, setting her alarm, and laying out gym clothes all seven nights, yet she misses 'pack reading glasses' on Monday, Wednesday, Thursday, and Saturday because her glasses stay on the sofa. What adjustment improves her routine?",
      choices: [
        "Change the cue to 'set glasses case beside the alarm before brushing teeth' and re-test next week",
        "Remove 'pack reading glasses' from the evening checklist so every box shows a clean check each night",
        "Rewrite all three reliable evening tasks completely while leaving the glasses step exactly as written",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each seven-day checklist observation to the smartest routine adjustment.",
      pairs: [
        [
          "Missed 'grab umbrella' on rainy mornings because it sits deep in a closet",
          "Place a rain-cue tag right on the front doorknob",
        ],
        [
          "Completed 'plug in tablet charger' all seven evenings",
          "Keep this step as a steady anchor habit",
        ],
        [
          "Missed 'pack soccer shin guards' on both practice mornings",
          "Move gear packing to the evening checklist before bed",
        ],
        [
          "Skipped a step because tiny handwriting was hard to scan when sleepy",
          "Switch to bold print or clear picture icons on the board",
        ],
      ],
    },
    check: {
      prompt:
        "Why is revising the cue or placement of one repeatedly missed step more effective than starting over from scratch?",
      choices: [
        "Because Grade 5 routine boards are only designed to list two short tasks per morning or evening",
        "Because keeping solid habits intact while fixing one friction point steadily improves the routine",
        "Because editing a single evening cue automatically completes every morning chore without tracking",
      ],
      correct: 1,
    },
    reteach:
      "Treat your seven-day checklist like a sports coach reviewing game film. Circle the steps with 6 or 7 checkmarks—those are your rock-solid plays, so protect them! Put one star next to the single step that stalled two or more times, and ask 'Where did it get blocked?' Usually the fix is tiny: move the item closer to the door, tape a bright icon where your eyes already look, or slide a rushed morning chore into a calmer evening slot.",
    transfer: {
      setting: "Weekly family dog-care routine",
      prompt:
        "Noah tracks his seven-day pet-care checklist: morning feeding (7/7), fresh water bowl (7/7), wipe muddy paws after walk (4/7—missed whenever the towel was upstairs), evening feeding (7/7). How should Noah adapt his routine after the trial?",
      choices: [
        "Hang a paw towel on a hook by the back door with a picture cue card and test it next week",
        "Stop taking the dog on afternoon walks so the paw-wiping box never gets left blank on his chart",
        "Move morning feeding to noon even though morning feeding succeeded cleanly all seven days straight",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "After seven days, Priya's morning log shows: get dressed (7/7), take daily inhaler (7/7), pack lunchbox from fridge (3/7—missed Mon, Wed, Thu, Fri), put on coat (7/7), while her evening list had zero misses. Which revision shows using trial data to adapt her checklist?",
      choices: [
        "Erase 'pack lunchbox' from her morning list since four missed days lowered her weekly checkmarks",
        "Change every item on her evening checklist even though all evening tasks succeeded seven straight nights",
        "Clip a bright 'Check Fridge!' tag onto her coat zipper or bag handle and track the next week",
      ],
      correct: 2,
      rubric: {
        what: "reviewing seven-day routine checklist data to identify a repeatedly missed action and revising its cue effectively",
        notYet:
          "Discards the whole routine, deletes a needed step to hide misses, or alters working steps while ignoring the repeated bottleneck.",
        partly:
          "Identifies the repeatedly missed step from the log with a cue, needing help designing a specific placement or timing change.",
        yes: "Compares marked tasks across seven days, pinpoints a repeatedly missed or blocked step, and crafts a practical cue adjustment while preserving reliable habits.",
      },
    },
  },

  "aivo.life.5.plan-multi-day-sequence": {
    materials:
      "seven-day calendar strip, sticky task cards, dependency arrows, and trip-packing checklist",
    stimulus:
      "Backward Planning Board — Saturday Science Camp (Departure: Saturday 8:00 a.m.)\nTasks to Assign Across Days:\n  A. Wash muddy hiking boots (requires 1 full day to air-dry)\n  B. Let boots dry completely on porch\n  C. Check sleeping bag and flashlight batteries; borrow spares if needed\n  D. Pack dry boots, working flashlight, and sleeping bag into duffel",
    teach:
      "Big preparations rarely fit neatly into the last hour before you walk out the door because several tasks depend on earlier ones finishing first. Start on your departure date and count backward across the calendar. Look at our Saturday camp board: dry boots cannot go into the duffel on Friday night unless they dry all day Thursday, which means washing them belongs on Wednesday! Placing dependent steps on earlier dates gives drying, charging, shopping, or borrowing the lead time they genuinely require.",
    guided: {
      prompt:
        "Looking at the Saturday Science Camp board (leaving Saturday 8:00 a.m.), hiking boots need a full day to air-dry after washing before being packed. Which dated sequence respects that dependency?",
      choices: [
        "Friday night: wash muddy boots → Saturday 7:30 a.m.: pack wet boots straight into the closed duffel",
        "Thursday: pack and zip the duffel bag → Friday: scrub the muddy hiking boots after packing is done",
        "Wednesday: wash boots → Thursday: air-dry completely → Friday: pack dry boots into the duffel",
      ],
      correct: 2,
      hint: "Work backward from Friday packing: boots must be dry on Thursday, so put washing on the day before drying.",
    },
    practice: {
      prompt:
        "A fifth-grade marsh field trip departs Thursday at 9:00 a.m. Three connected tasks must happen earlier: check the marsh weather forecast, borrow a rain poncho from a neighbor if showers are expected, and pack the daypack with the needed rain gear. Which dated plan orders every dependency properly?",
      choices: [
        "Monday: pack the closed daypack → Tuesday: borrow a rain poncho → Wednesday: check the weather forecast",
        "Monday: check forecast → Tuesday: borrow poncho if needed → Wednesday night: pack confirmed gear",
        "Thursday 8:45 a.m.: check forecast, walk to the neighbor's porch, and pack before the bus arrives",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each earlier-day preparation task to the dependency reason it cannot wait until departure morning.",
      pairs: [
        [
          "Washing a sports jersey two days before a tournament",
          "Needs time to wash and air-dry before going into the bag",
        ],
        [
          "Checking a supply list three days ahead",
          "Leaves a separate day to borrow or buy anything missing",
        ],
        [
          "Charging a tablet or camera battery the evening before",
          "Gives hours to reach a full charge before leaving",
        ],
        [
          "Placing reusable ice packs in the freezer on Thursday for Friday lunch",
          "Requires overnight hours to freeze solid",
        ],
      ],
    },
    check: {
      prompt:
        "Why does working backward from a trip or deadline date help you build a realistic multi-day plan?",
      choices: [
        "It reveals drying, charging, or borrowing lead times so prerequisites go on earlier dates",
        "It automatically cuts the total number of required preparation items in half before you begin",
        "It guarantees every separate preparation step can be stacked onto the very same afternoon",
      ],
      correct: 0,
    },
    reteach:
      "Draw a simple three-box chain running backward from departure day: Final Pack Box ← Prerequisite Box ← Check/Start Box. Put the trip morning on the far right, then ask, 'What has to be completely finished the night before I zip the bag?' Write that in the middle box one day earlier. Then ask, 'What has to happen before THAT middle box can even start?' Put that on the left, two or three days earlier, and connect the boxes with forward arrows.",
    transfer: {
      setting: "Sunday family potluck",
      prompt:
        "You are making homemade granola bars for a Sunday noon family potluck. Your three dependent jobs are: check pantry shelves to list missing items, shop at the grocery store for missing items, and bake, cool completely, and box the bars. Which three-day plan works backward smoothly from Sunday noon?",
      choices: [
        "Friday: bake and box the granola bars → Saturday: check pantry shelves → Sunday morning: shop for oats",
        "Thursday: check pantry and list items → Friday: buy missing groceries → Saturday: bake, cool, and box",
        "Sunday 11:15 a.m.: inspect the pantry, visit the store, bake, cool, and box everything before noon",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A regional robotics meet starts Monday at 7:30 a.m. Three dependent jobs remain: inspect the spare-parts box to list missing bolts, buy those bolts at the hardware shop (open Tuesday through Saturday only), and pack the complete kit into the carry case once the bolts arrive. Which calendar plan respects both the task order AND the shop's hours?",
      choices: [
        "Sunday morning: inspect spare-parts box → Sunday afternoon: buy bolts at the closed shop → Sunday night: pack",
        "Friday: zip the carry case → Saturday: buy hardware bolts → Sunday: inspect the box for missing bolts",
        "Friday: inspect kit and list bolts → Saturday: buy bolts while open → Sunday: pack complete carry case",
      ],
      correct: 2,
      rubric: {
        what: "working backward from a target date to assign dependent preparation tasks across multiple earlier days in logical order",
        notYet:
          "Stacks dependent steps onto departure morning, reverses prerequisite order, or ignores clear constraints such as drying time or store hours.",
        partly:
          "Places tasks across separate days with a prompt, needing support to verify which step must finish before the next begins.",
        yes: "Works backward from the target date, assigns three or more dependent tasks to logical earlier days, and accurately shows why each earlier task unlocks the next.",
      },
    },
  },

  // ===========================================================================
  // DAILY LIVING (3 skills)
  // ===========================================================================

  "aivo.life.5.follow-written-recipe": {
    materials:
      "laminated five-step snack recipe card, dry measuring cups, liquid measuring cup, measuring spoons (tbsp and tsp), mixing bowl, and check-off marker",
    stimulus:
      "No-Bake Berry Oat Parfait (Serves 2)\nIngredients: 1 cup plain yogurt | 1/2 cup rolled oats | 2 tbsp sunflower seeds | 1/2 tsp cinnamon | 3/4 cup sliced berries\nSteps:\n1. Wash hands and set out all measuring utensils and a spoon.\n2. Measure 1/2 cup rolled oats and 1/2 tsp cinnamon into a small bowl; stir.\n3. Spoon half of the 1 cup yogurt into two clear cups.\n4. Layer the spiced oats and 3/4 cup sliced berries over the yogurt.\n5. Top with the remaining yogurt and sprinkle 2 tbsp sunflower seeds on top.",
    teach:
      "Following a four-to-six-step written recipe smoothly starts with reading the ingredient abbreviations and matching each food to the right measuring tool. Dry measuring cups scoop and level solid ingredients like oats flat across the rim, clear liquid measuring cups sit on a flat counter so you check milk or juice at eye level, and measuring spoons separate tablespoons (`tbsp`) from much smaller teaspoons (`tsp`—3 teaspoons equal 1 tablespoon!). Checking off each finished step as you go ensures your snack turns out just as planned.",
    guided: {
      prompt:
        "Look at Step 2 of the No-Bake Berry Oat Parfait recipe: 'Measure 1/2 cup rolled oats and 1/2 tsp cinnamon.' Which measuring utensils match those two ingredients accurately?",
      choices: [
        "1/2-cup dry cup leveled flat for rolled oats and 1/2-teaspoon (1/2 tsp) spoon for cinnamon",
        "1/2-tablespoon (1/2 tbsp) spoon for cinnamon and an unmarked coffee mug for the rolled oats",
        "1-cup dry measuring cup filled to the top for oats and an eating dinner spoon for cinnamon",
      ],
      correct: 0,
      hint: "Watch the abbreviation `tsp` (teaspoon, not tablespoon) and match `1/2 cup` to the exact dry cup size.",
    },
    practice: {
      prompt:
        "A five-step fruit smoothie recipe calls for 3/4 cup milk and 1 tbsp honey. Why should you measure the milk in a clear liquid measuring cup resting flat on the counter instead of guessing in a tilted cup held in midair?",
      choices: [
        "Because metal or plastic dry measuring cups cannot safely hold cold dairy or plant-based milks",
        "Reading the 3/4-cup mark at eye level on a flat counter gives an exact pour without spills",
        "Because 3/4 cup on a clear liquid cup holds double the milk of 3/4 cup on a standard dry cup",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each recipe ingredient and measurement to the correct kitchen measuring tool.",
      pairs: [
        [
          "1/2 cup rolled oats",
          "1/2-cup dry measuring cup, leveled flat",
        ],
        [
          "3/4 cup cold milk",
          "Clear liquid measuring cup read at eye level",
        ],
        [
          "2 tbsp sunflower seeds",
          "Tablespoon (tbsp) measuring spoon",
        ],
        [
          "1/2 tsp ground cinnamon",
          "Teaspoon (tsp) measuring spoon",
        ],
      ],
    },
    check: {
      prompt:
        "While following the parfait recipe, Leo accidentally scoops 1/2 tbsp of cinnamon instead of 1/2 tsp. Because 1 tablespoon equals 3 teaspoons, how does that tool mix-up change the snack?",
      choices: [
        "He adds three times too much cinnamon, overpowering the intended parfait flavor",
        "Nothing changes at all because `tbsp` and `tsp` are interchangeable labels for one spoon size",
        "He adds only one-third as much cinnamon as planned, leaving the rolled oats completely plain",
      ],
      correct: 0,
    },
    reteach:
      "Before measuring a single crumb, run a quick 'Tool Match' right on the counter: Dry solids (oats, flour, berries) go in nested dry cups leveled straight across; pourable liquids (milk, water, juice) go in the clear spouted pitcher checked at eye level; small seasonings check the letters carefully—`tbsp` has a 'b' for the BIGGER tablespoon, while `tsp` is the TINY teaspoon. Slide a magnetic clip or check mark down each numbered step as you finish it so you never double or skip an ingredient.",
    transfer: {
      setting: "After-school cooking club",
      prompt:
        "In cooking club, Maya makes a five-step fresh salsa calling for 1 cup diced tomatoes, 2 tbsp chopped cilantro, 1 tbsp lime juice, and 1/4 tsp salt. She slides a clothespin down her laminated card after finishing each numbered step. How does tracking the written steps as she works help the recipe succeed?",
      choices: [
        "It automatically doubles the ingredient batch so the finished salsa feeds twice as many students",
        "It lets her skip washing her hands and measuring the 1/4 tsp salt with a kitchen spoon",
        "It keeps steps in order so she avoids skipping an ingredient or adding salt twice",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "You are making a five-step veggie hummus wrap that lists 1/3 cup hummus, 1/2 cup shredded carrots, and 1 tsp olive oil. Your utensil rack holds 1/4 cup, 1/3 cup, 1/2 cup, 1 tsp, and 1 tbsp tools. Which measuring plan matches the written recipe cleanly?",
      choices: [
        "Scoop carrots with the 1/3 cup, drizzle 1 tbsp olive oil, and guess the hummus amount by eye",
        "Use 1/3 cup for hummus, 1/2 cup for carrots, and 1 tsp for oil while checking off each step",
        "Pack all three ingredients together inside the 1/2 cup at once so only one utensil gets washed",
      ],
      correct: 1,
      rubric: {
        what: "choosing exact measuring cups and spoons for a written recipe and checking off steps in order",
        notYet:
          "Confuses tablespoons with teaspoons, selects mismatched cup sizes, or skips comparing preparation against the written steps.",
        partly:
          "Selects the correct measuring tools for one ingredient with a cue, needing guidance to distinguish abbreviations or track completed steps.",
        yes: "Matches stated dry, liquid, and spoon measurements to the right utensils accurately and checks preparation against the written recipe step by step.",
      },
    },
  },

  "aivo.life.5.laundry-start-to-finish": {
    materials:
      "sorted practice laundry basket (lights, darks, towel), garment care-tag reference chart, washer/dryer setting cards, and labeled folding bins",
    stimulus:
      "Laundry Care Plan — Start to Finish\n1. Prep & Sort: Empty pockets, close zippers, separate whites/lights from darks, and read garment care tags.\n2. Wash: Match detergent to load size; choose Cold/Normal for everyday darks, Warm for sturdy whites/towels, Cold/Delicate for sweaters.\n3. Dry: Clean the lint screen first; hang items marked 'Line Dry / Do Not Tumble Dry' on a rack; tumble everyday cottons on Low/Medium.\n4. Finish: Fold promptly once dry and return each stack to its labeled drawer or shelf.",
    teach:
      "Running a laundry load start to finish means caring for clothes through all four connected stages—not just pressing start on the washer. First prep and sort: empty pockets so tissues or pens never ruin a load, zip zippers, separate dark colors from whites, and read care tags. Second wash with the right water temperature and measured detergent. Third clear the dryer lint screen and follow each drying tag (hanging 'Line Dry' fabrics on a rack while tumbling cottons on low or medium). Fourth fold promptly while clothes are flat and return every stack to its labeled drawer or shelf.",
    guided: {
      prompt:
        "Before loading dark jeans, a navy sweatshirt, and a brand-new red shirt into the washer, you also spot a white gym shirt in the basket and a folded tissue inside a jeans pocket. Which prep-and-sort move protects the whole load?",
      choices: [
        "Wash all items together in hot water with the tissue still inside so everything finishes in one cycle",
        "Remove the tissue, set aside the white gym shirt for lights, and wash the darks in cold water",
        "Pour double detergent straight onto the dry jeans and skip checking pockets to save extra work",
      ],
      correct: 1,
      hint: "Check Step 1 of the Laundry Care Plan: pockets, color separation, and temperature for darks.",
    },
    practice: {
      prompt:
        "The washer finishes a load holding cotton T-shirts, socks, and a knit sweater whose care tag shows a crossed-out dryer square ('Do Not Tumble Dry'). Before starting the dryer, what two steps protect both the sweater and the dryer?",
      choices: [
        "Tumble the knit sweater with the T-shirts on High heat while leaving the lint filter uncleaned",
        "Fold the wet socks straight into a closed dresser drawer without checking the lint screen at all",
        "Clean the lint screen, set the knit sweater out to air-dry, and tumble cottons on low or medium",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Pair each clothing-care step in the laundry cycle with the mishap it helps avoid.",
      pairs: [
        [
          "Emptying pockets before loading the washer",
          "Stops coins, pens, or paper tissues from damaging clothes",
        ],
        [
          "Separating dark colors away from white shirts",
          "Keeps dark dye from bleeding onto light fabrics",
        ],
        [
          "Clearing the dryer lint filter before every load",
          "Maintains safe airflow and helps clothes dry evenly",
        ],
        [
          "Folding dry laundry into labeled stacks right away",
          "Prevents deep wrinkles and makes putting clothes away simple",
        ],
      ],
    },
    check: {
      prompt:
        "Why is checking garment care tags before moving clothes into the dryer just as important as sorting colors before washing?",
      choices: [
        "Because printed garment care tags tell you which specific bedroom drawer each shirt belongs in",
        "Because heat-sensitive fabrics can shrink or warp in a hot dryer if their tag says air-dry",
        "Because modern washers will stay locked after spinning unless every fabric tag is clipped off first",
      ],
      correct: 1,
    },
    reteach:
      "Follow a four-station loop around the laundry room: Station 1 is Pockets & Piles (empty every pocket, separate lights and darks, peek at care tags). Station 2 is Wash Match (right water temp + one measured dose of detergent). Station 3 is Lint & Heat Check (wipe the lint screen clean, pull out 'Line Dry' items for the rack, run Low/Medium for sturdy cottons). Station 4 is Fold & Home (fold into neat piles and deliver straight to the labeled drawers so clean clothes stay clean).",
    transfer: {
      setting: "Overnight camp cabin chore",
      prompt:
        "After a trail hike at camp, Devon helps with a cabin basket containing muddy dark athletic shorts and two light-gray bath towels. Using the cabin laundry chart, what keeps every item clean and ready to put away?",
      choices: [
        "Brush off dry mud, wash dark shorts separately from light towels, dry, and fold into cubbies",
        "Pack muddy shorts tightly with the light towels, skip rinsing, and stack damp piles into cubbies",
        "Run the muddy shorts in the hot dryer first to bake off mud before washing them in cold water",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Maya just washed a dark load containing jeans, black socks, a hoodie labeled 'Tumble Dry Low,' and a nylon rain jacket labeled 'Line Dry Only.' Which sequence completes the cycle properly from dryer to drawers?",
      choices: [
        "Tumble all four pieces on High heat, skip cleaning the lint screen, and pile them unfolded on a chair",
        "Put the damp hoodie directly inside a closed drawer and hang the jeans outdoors during a rainstorm",
        "Clean the lint screen, line-dry the jacket, tumble the rest on Low, then fold into labeled spots",
      ],
      correct: 2,
      rubric: {
        what: "completing a laundry cycle from sorting and setting selection through drying care, folding, and returning clothes to labeled places",
        notYet:
          "Mixes light and dark loads without checking pockets or care tags, ignores lint-screen safety, or stops before folding and putting items away.",
        partly:
          "Sorts clothes and chooses washer settings with guidance, needing a reminder to check drying tags, clear the lint screen, or finish putting items away.",
        yes: "Accurately sorts a load, selects matching washer and dryer settings from care guidance, cleans the lint screen, honors air-dry tags, and folds and stores items in labeled places.",
      },
    },
  },

  "aivo.life.5.plan-balanced-plate": {
    materials:
      "four-section balanced-plate guide, food-picture cards with dietary tags, and meal-swap planning mat",
    stimulus:
      "Balanced Plate Guide (4 Core Food Groups)\n• Grains: brown rice, whole-wheat pita, corn tortillas, oats\n• Proteins: black beans, baked salmon, tofu cubes, roasted chickpeas, hard-boiled eggs\n• Vegetables: steamed broccoli, roasted sweet potato, bell pepper strips, spinach\n• Fruits: orange wedges, sliced strawberries, diced mango, banana\n(Optional Calcium Side: plain yogurt or fortified soy milk)",
    teach:
      "A food-group guide is a flexible menu builder—not a rigid single-meal rulebook—that helps you check whether a meal includes variety across Grains, Proteins, Vegetables, and Fruits while respecting allergies, health needs, and cultural food choices. After composing a plate, check off each of the four groups to spot any missing section. If a preferred food is unavailable or avoided, swap in another item from the SAME food group so the plate's balance stays intact.",
    guided: {
      prompt:
        "Using the Balanced Plate Guide, Sofia wants a lunch that avoids both fish and eggs while representing all four core food groups. Which plate honors her dietary plan and covers every group?",
      choices: [
        "Brown rice (grain), corn tortillas (grain), steamed broccoli (vegetable), and orange wedges (fruit)",
        "Whole-wheat pita (grain), roasted chickpeas (protein), bell pepper strips (veg), and mango (fruit)",
        "Baked salmon (protein), brown rice (grain), fresh spinach (vegetable), and sliced strawberries (fruit)",
      ],
      correct: 1,
      hint: "Check that every one of the four groups—Grain, Protein, Vegetable, Fruit—appears once without fish or eggs.",
    },
    practice: {
      prompt:
        "Devon plans a four-group dinner with corn tortillas (grain), black beans (protein), roasted sweet potato (vegetable), and diced mango (fruit). At the market, mango is sold out. Which swap preserves the exact same four-group balance?",
      choices: [
        "Swap diced mango for orange wedges so the fruit group stays on the plate",
        "Swap diced mango for extra corn tortillas so the plate looks equally full",
        "Swap diced mango for tofu cubes because tofu shares a soft texture with mango",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each food choice from the Balanced Plate Guide to its food group.",
      pairs: [
        [
          "Roasted chickpeas or tofu cubes",
          "Protein",
        ],
        [
          "Corn tortillas or brown rice",
          "Grain",
        ],
        [
          "Bell pepper strips or roasted sweet potato",
          "Vegetable",
        ],
        [
          "Orange wedges or diced mango",
          "Fruit",
        ],
      ],
    },
    check: {
      prompt:
        "Check Marcus's lunch tray against the four-group Balanced Plate Guide: whole-wheat pita (grain), hard-boiled eggs (protein), and banana (fruit). Which food group is missing and what item completes the plate?",
      choices: [
        "Protein is missing from the tray; add a cup of rolled oats to fill the protein section",
        "Fruit is missing from the tray; add cooked brown rice to balance the sliced banana",
        "Vegetables are missing; add bell pepper strips or steamed broccoli to complete all four",
      ],
      correct: 2,
    },
    reteach:
      "Imagine your plate divided into four labeled puzzle slots: Grain, Protein, Vegetable, and Fruit. Drop one food you enjoy—and that fits your dietary plan—into each slot. If one slot stays empty, look only inside that column of the guide to fill it. If a grocery store runs out of an ingredient, trade sideways inside the SAME column (fruit for fruit, protein for protein) so every puzzle slot remains filled.",
    transfer: {
      setting: "Family picnic packing table",
      prompt:
        "For a Saturday park picnic, Hannah packs a gluten-free, meat-free meal from the guide: corn tortillas (grain), black beans (protein), spinach (vegetable), and strawberries (fruit). Just before leaving, she discovers the spinach wilted. Which swap keeps the meal balanced and gluten-free?",
      choices: [
        "Swap wilted spinach for crisp bell pepper strips from the vegetable group",
        "Swap wilted spinach for whole-wheat pita bread so the picnic includes two grains",
        "Leave the vegetable slot empty and pack a second container of strawberries instead",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student avoids both dairy and seafood. Using the Balanced Plate Guide, which dinner plan accurately labels all four groups, respects both restrictions, and offers a valid same-group backup if black beans run out?",
      choices: [
        "Brown rice (protein), steamed broccoli (veg), orange wedges (fruit), plain yogurt (grain); backup: banana",
        "Brown rice (grain), black beans (protein), sweet potato (veg), oranges (fruit); backup protein: tofu",
        "Whole-wheat pita (grain), baked salmon (protein), spinach (veg), diced mango (fruit); backup: broccoli",
      ],
      correct: 1,
      rubric: {
        what: "composing a balanced meal from a food-group guide while honoring dietary plans and choosing a valid same-group ingredient swap",
        notYet:
          "Leaves a core food group unrepresented, includes an avoided food, or suggests swapping across unrelated food groups.",
        partly:
          "Matches most foods to groups accurately with a reminder, needing support to label every group or choose a matching backup ingredient.",
        yes: "Composes a meal matching all supplied food groups and dietary constraints, labels each group accurately, and proposes a valid same-group swap.",
      },
    },
  },

  // ===========================================================================
  // DIGITAL LIFE (3 skills)
  // ===========================================================================

  "aivo.life.5.judge-website-trust": {
    materials:
      "two printed mock web-page comparison cards, website-reliability checklist (Author, Date, Purpose, Evidence), and highlighters",
    stimulus:
      "Research Question: How much water do native milkweed plants need in a school pollinator garden?\n• Page A — 'MonarchWaystation.org' | Author: Dr. Hannah Osei, State Botanical Extension | Updated: April 2026 | Purpose: Free school gardening guide | Clues: Cites 2025 county rainfall tables and native-plant field trials (focused on Midwest clay soils).\n• Page B — 'SuperBloomMegaDeals.biz' | Author: None listed | Date: None | Purpose: Sells $29 'Magic Growth Spray' | Clues: Claims 'Spray twice and milkweed doubles overnight!' with zero citations or garden data.",
    teach:
      "A neat layout or exciting headline never proves a web page is trustworthy—evidence clues do. Before relying on a site for school research or real-life choices, run a four-clue checklist: Who wrote or published it (and do they have real expertise)? When was it written or last updated? Why does the page exist (to inform clearly, persuade, or sell a product)? And what verifiable evidence—like named studies, agencies, or data—backs up its claims? Even after picking the strongest source, smart fifth-grade researchers note one honest limit, such as whether its data matches their local region.",
    guided: {
      prompt:
        "Comparing Page A and Page B for the milkweed watering question, which set of checklist clues explains why Page A is the far stronger source?",
      choices: [
        "Page B uses bright exclamation marks and promises overnight growth without slowing readers down with charts",
        "Page A ends in `.org`, and every `.org` site on the internet is automatically guaranteed free of errors",
        "Page A names a botanical author, gives a 2026 date, aims to inform, and cites verifiable field data",
      ],
      correct: 2,
      hint: "Check all four clues on the checklist: Author, Date, Purpose, and verifiable Evidence.",
    },
    practice: {
      prompt:
        "Even though Page A (`MonarchWaystation.org`) is clearly more trustworthy than Page B for the school garden question, what real-world limitation should a careful researcher note about Page A?",
      choices: [
        "Its data focuses on Midwest clay soils, so sandy-soil gardens should cross-check a local guide too",
        "Because Page A does not advertise a bottled garden spray, none of its watering facts can be checked",
        "Because Page A was updated in April 2026, its county rainfall data is too outdated for Grade 5 use",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each web-page clue to the reliability question it helps you answer.",
      pairs: [
        [
          "Named botanist and state university extension credit",
          "Who created the page and what is their expertise?",
        ],
        [
          "'Last updated April 2026' printed under the title",
          "When was the information checked or updated?",
        ],
        [
          "'Buy Magic Growth Spray for $29!' checkout pop-up",
          "Why does this page exist (purpose to sell)?",
        ],
        [
          "Footnotes linking to county rainfall measurements",
          "What verifiable evidence backs up the claims?",
        ],
      ],
    },
    check: {
      prompt:
        "For a Grade 5 science report on solar eclipse eye safety, you compare an unsigned 2011 blog post with no references against a university observatory guide updated last month linking directly to NASA safety standards. Which source is stronger and why?",
      choices: [
        "The 2011 blog post, because web pages that have stayed online over a decade must already be verified",
        "Both pages carry identical trustworthiness as long as solar eclipses appear inside their headlines",
        "The university guide, because it offers an expert organization, recent date, and NASA links",
      ],
      correct: 2,
    },
    reteach:
      "Keep four inspector questions taped beside your browser: WHO, WHEN, WHY, and PROOF. WHO tells you if a real expert or accountable organization stands behind the facts. WHEN warns you if health, science, or local information might be stale. WHY flags whether the writer is trying to teach you or push you into buying a product. PROOF checks whether you can verify the claims in another credible source—and reminds you to spot any gap, like a different climate or missing local detail.",
    transfer: {
      setting: "Community pet-adoption flyer",
      prompt:
        "While writing a guinea-pig care flyer for a local shelter, Ava compares a veterinary association care sheet updated this year (citing vitamin C diet studies for indoor pets) with an anonymous video pushing one brand of sugary treat sticks. How should she use these sources?",
      choices: [
        "Copy the treat-stick video because fast clips hold readers' attention better than veterinary guides",
        "Use the veterinary sheet for diet facts while noting she still needs local shelter adoption rules",
        "Mix half the claims from the treat ad and half from the veterinary sheet so neither gets left out",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "To check whether tap water in your town contains fluoride for a health project, you compare Page 1 (your city water utility's 2026 Annual Water Quality Report with certified lab tables) and Page 2 (an unsigned 2017 forum comment debating bottled water brands). Which decision selects the stronger source and notes a fair limit?",
      choices: [
        "Use Page 1 for official 2026 lab data, while noting you should verify your local service zone inside it",
        "Use Page 2 because unsigned forum replies share everyday opinions without dense water-quality tables",
        "Use Page 1 automatically without checking its report year or confirming which town it actually covers",
      ],
      correct: 0,
      rubric: {
        what: "evaluating web-page reliability using author, date, purpose, and verifiable evidence while recognizing a source's limit",
        notYet:
          "Chooses a page based on flashy design or sales promises without checking author, date, purpose, or verifiable clues.",
        partly:
          "Identifies the stronger page using one or two clues with prompting, needing support to explain purpose or identify a limit.",
        yes: "Compares pages across author, date, purpose, and verifiable evidence, selects the better source for the question, and states a concrete limitation.",
      },
    },
  },

  "aivo.life.5.organize-digital-files": {
    materials:
      "folder-tree planning mat, mock cloud-drive document cards, and filename pattern strip (Date_Topic_Version)",
    stimulus:
      "My Grade 5 Cloud Drive — Folder Tree\n• Grade5_Work/\n    ├── Science_Projects/\n    │     ├── 2026-10-08_volcano-model_v1.doc\n    │     └── 2026-10-12_volcano-model_final.doc\n    ├── Reading_Logs/\n    │     └── 2026-10-10_book-club-notes_v1.doc\n    └── Class_Events/\n          └── 2026-10-14_science-night-flyer_v2.pdf",
    teach:
      "Saving a file takes only a few seconds, yet finding the exact version you need two weeks later depends on the folder and naming habits you build today. Group documents inside clearly labeled subject folders so math, science, and event files never tangle together. Give every document a consistent name containing three clues—date, specific topic, and version tag (`_v1`, `_v2`, `_final`)—instead of vague labels like `Untitled(4)`. When you return later, either open the matching folder or type a topic keyword into search and check the date and version tag.",
    guided: {
      prompt:
        "Using the Grade 5 Cloud Drive folder tree, where should you save your first draft of a summary about *Bridge to Terabithia*, and what filename will keep it distinguishable from later edits?",
      choices: [
        "Save it loose on the main desktop screen as `Document1.doc` so you avoid opening any subfolders",
        "Save it inside `Reading_Logs/` as `2026-10-18_terabithia-summary_v1.doc`",
        "Save it inside `Science_Projects/` as `homework.doc` right beside the volcano project documents",
      ],
      correct: 1,
      hint: "Match the reading topic to its subject folder and include a date, clear topic, and `_v1` version tag.",
    },
    practice: {
      prompt:
        "Inside `Science_Projects/`, you saved both `2026-10-08_volcano-model_v1.doc` and `2026-10-12_volcano-model_final.doc`. A week later, your teacher asks you to display the completed version. What retrieval routine guarantees you open the right file?",
      choices: [
        "Click whichever icon appears first inside Recent Downloads without checking its date or ending",
        "Delete both volcano documents and type a brand-new summary from memory so only one copy exists",
        "Open `Science_Projects/` (or search `volcano-model`) and check the Oct 12 date and `_final` tag",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Connect each cloud-drive naming or filing habit with the retrieval benefit it gives you.",
      pairs: [
        [
          "Creating topic folders such as `Science_Projects` and `Reading_Logs`",
          "Stops unrelated subjects from piling into one long messy list",
        ],
        [
          "Adding `_v1`, `_v2`, or `_final` to filenames",
          "Separates early drafts from the finished document to submit",
        ],
        [
          "Beginning filenames with `YYYY-MM-DD` dates",
          "Sorts revisions automatically in clear chronological order",
        ],
        [
          "Typing a specific topic keyword into the drive search box",
          "Finds a saved document even across multiple nested folders",
        ],
      ],
    },
    check: {
      prompt:
        "Compare three filenames for a revised field-trip permission letter: `new2.doc`, `letter_REAL_ok.doc`, and `2026-11-03_museum-permission_v2.doc`. Why is the third filename the strongest pattern to reuse all year?",
      choices: [
        "It pairs date, topic, and version in a predictable format that people and drive search read clearly",
        "Cloud drives automatically remove any saved school document whose title uses fewer than twenty letters",
        "It lets you store every subject together in one single giant folder without ever creating subfolders",
      ],
      correct: 0,
    },
    reteach:
      "Picture your cloud drive like a real filing cabinet with labeled drawers and clear tab stickers. The Drawer is your Folder (`Science_Projects/` or `Class_Events/`)—it tells you the broad category. The Tab Sticker is your Filename (`Date_Topic_Version`)—it tells you exactly what sits inside and whether it is draft one or the finished copy. With neat drawers and clear stickers, you can either walk straight to the right drawer or use the search bar to jump directly to the version you need.",
    transfer: {
      setting: "School newsletter photo archive",
      prompt:
        "As photo organizer for the Grade 5 newsletter, you collect pictures from the autumn bake sale and the winter choir concert. Which folder and filename setup helps any student editor locate the approved choir photo weeks later?",
      choices: [
        "Store every event photo inside one `Pictures/` folder with default camera codes like `IMG_014.jpg`",
        "Place the concert choir photo inside `Bake_Sale/` under the filename `photo_use_this.jpg`",
        "Save `2026-11-15_winter-concert-choir_approved.jpg` inside `Newsletter/Winter_Concert/`",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Your cloud drive has two folders: `Social_Studies/` and `Health_Logs/`. You need to store an initial draft of a state map report and a revised second version of your weekly sleep log, then locate the revised sleep log later. Which plan shows a reusable folder and naming system?",
      choices: [
        "Save both files as `practice.doc` inside `Social_Studies/` and guess the sleep log by its file size",
        "Put `2026-10-20_map-report_v1.doc` in `Social_Studies/` and `2026-10-21_sleep-log_v2.doc` in `Health_Logs/`",
        "Leave both documents unnamed inside the Downloads folder until the morning your teacher checks work",
      ],
      correct: 1,
      rubric: {
        what: "naming and saving documents with distinguishable version clues inside matching folders and retrieving a specific version reliably",
        notYet:
          "Uses generic or duplicate names like `Document1` and places files in mismatched or unsorted locations.",
        partly:
          "Places files in fitting folders with a cue, needing help adding version or date clues to distinguish drafts during retrieval.",
        yes: "Saves documents with clear, distinguishable names in appropriate folders and retrieves a requested version accurately using folder path or search clues.",
      },
    },
  },

  "aivo.life.5.track-screen-time": {
    materials:
      "seven-day device-activity log table, assistive-vs-elective sorting highlighters, and learner-chosen adjustment card",
    stimulus:
      "Jordan's 7-Day Device Log (Minutes per Day)\nAgreed Plan: Up to 45 min/day of elective entertainment (games/videos) on school days, 60 min/day on weekends; Assistive & School Access tools (AAC, captioned research) stay SEPARATE and are never capped.\n• AAC Communication App: Mon 30 | Tue 30 | Wed 35 | Thu 30 | Fri 30 | Sat 35 | Sun 30\n• Captioned School Research: Mon 25 | Tue 20 | Wed 25 | Thu 20 | Fri 15 | Sat 0 | Sun 0\n• Elective Games & Fun Videos: Mon 35 | Tue 40 | Wed 75 | Thu 40 | Fri 65 | Sat 55 | Sun 50",
    teach:
      "Tracking device use for a week gives you clear facts instead of guesswork—as long as you sort activities honestly first. Assistive technology (such as an AAC communication app, screen reader, or captioned school research) supports your right to communicate and learn, so it ALWAYS stays separate from elective entertainment like arcade games or fun videos. Once you isolate elective time, compare each day against the plan you agreed to, notice which days drifted over, and choose one practical adjustment you actually want to try next week.",
    guided: {
      prompt:
        "Examine Jordan's 7-Day Device Log and agreed plan. After separating assistive and school tools from elective entertainment, on which days did elective use run above the agreed limit?",
      choices: [
        "Every single day Monday through Sunday, once AAC and captioned research are added into daily totals",
        "Saturday (55 min) and Sunday (50 min), because weekend gaming should always stay under 45 minutes",
        "Wednesday (75 min) and Friday (65 min), both above the 45-minute school-day elective plan",
      ],
      correct: 2,
      hint: "Look ONLY at the Elective Games & Fun Videos row and compare Mon–Fri to 45 minutes and Sat–Sun to 60 minutes.",
    },
    practice: {
      prompt:
        "Seeing that Wednesday (75 min) and Friday (65 min) ran over Jordan's 45-minute school-day elective plan, which learner-chosen adjustment addresses the real pattern while protecting accessibility?",
      choices: [
        "Set a 45-minute reminder chime on Wed/Fri and switch to sketching or biking, keeping AAC open",
        "Cut 30 minutes of AAC communication app use on Wednesdays and Fridays to shrink the screen total",
        "Skip captioned school research on Wednesday evenings to leave extra room for 75 minutes of videos",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each device activity into either Assistive or School Access (keep separate) or Elective Entertainment (compare against your plan).",
      pairs: [
        [
          "Using an AAC speech app to converse with friends and family",
          "Assistive or School Access (keep separate)",
        ],
        [
          "Watching comedy video clips after finishing chores",
          "Elective Entertainment (compare against your plan)",
        ],
        [
          "Listening to a text-to-speech chapter for social studies",
          "Assistive or School Access (keep separate)",
        ],
        [
          "Playing an adventure tablet game before dinner",
          "Elective Entertainment (compare against your plan)",
        ],
      ],
    },
    check: {
      prompt:
        "Why is separating assistive tools (like AAC, captions, or text-to-speech) from elective entertainment essential when reviewing a weekly screen-time log?",
      choices: [
        "Because assistive apps run without drawing any battery power from a tablet or laptop computer",
        "Because assistive tools provide essential communication and learning access, not optional play",
        "Because captioned school homework automatically replaces all weekend playtime whenever used",
      ],
      correct: 1,
    },
    reteach:
      "Use a two-color highlighter pass on any seven-day device log. Highlight communication and learning-access rows (AAC, screen readers, captioned assignments) in green—those are essential tools, so leave them untouched! Highlight elective entertainment rows (games, fun videos, scrolling) in yellow and compare ONLY the yellow numbers to your agreed weekday and weekend limits. Spot the one or two yellow peaks and pick a realistic swap you look forward to, like a park walk, music playlist, or board game.",
    transfer: {
      setting: "Evening bedtime routine review",
      prompt:
        "Sofia reviews her school-week evening log against her agreed plan (30 minutes max of fun videos, screens off for entertainment by 8:00 p.m.). Her log lists text-to-speech reading for ELA homework (20 min Mon–Thu) and fun videos (Mon 25, Tue 25, Wed 30, Thu 55 ending at 8:40 p.m., Fri 30). What adjustment fits her log best?",
      choices: [
        "Stop using her text-to-speech ELA homework tool on Thursday nights to save 20 screen minutes",
        "Delete the whole tracking log because four out of five school nights already fit under 30 minutes",
        "Keep text-to-speech homework untouched and dock the tablet at 8:00 p.m. on Thursdays",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compare Leo's seven-day log with his agreed plan (40 min/day elective gaming on school days, 60 min/day on weekends): AAC app = 25 min daily; Captioned math tutorial = 20 min Tue and Thu; Elective gaming = Mon 35, Tue 40, Wed 35, Thu 40, Fri 40, Sat 95, Sun 85. Which analysis and learner-chosen change accurately demonstrate this skill?",
      choices: [
        "Keep AAC and math separate; add a weekend outdoor break to trim Sat (95) and Sun (85) near 60",
        "Add AAC (25) to Tuesday gaming (40) to call Tuesday 65 minutes, then cut AAC time on Tuesdays",
        "Cut Monday and Wednesday gaming from 35 to 10 minutes while leaving Saturday and Sunday unchanged",
      ],
      correct: 0,
      rubric: {
        what: "reviewing a seven-day device log, separating assistive/school use from elective entertainment, and choosing one realistic plan adjustment",
        notYet:
          "Combines assistive communication or school access with elective play, misreads the agreed limits, or proposes cutting accessibility tools.",
        partly:
          "Separates assistive use or spots an over-plan day with a cue, needing help choosing a targeted adjustment for the pattern found.",
        yes: "Cleanly separates assistive and school access from elective entertainment, compares elective data accurately against the agreed plan, and proposes one practical learner-chosen adjustment.",
      },
    },
  },

  // ===========================================================================
  // COMMUNITY ACCESS (3 skills)
  // ===========================================================================

  "aivo.life.5.order-from-menu": {
    materials:
      "printed café menu with prices and dietary tags, AAC or mock order cards, itemized restaurant check, and practice bills",
    stimulus:
      "Riverfront Café Menu (Tax included in prices)\nEntrees: Veggie Wrap (dairy-free) $6.50 | Grilled Cheese $5.50 | Chicken Noodle Soup $6.00 | Bean & Rice Bowl (gluten-free, dairy-free) $7.00\nSides: Apple Slices $2.00 | Roasted Carrots $2.50\nDrinks: Water $0.00 | Sparkling Cider $2.25 | Milk $1.75",
    teach:
      "Carrying a restaurant meal smoothly from menu to payment uses four steady habits. First scan both dietary tags and prices to build an order that fits your health plan and budget—for example, with $10.00 and a dairy-free plan, a Bean & Rice Bowl ($7.00), Apple Slices ($2.00), and Water ($0.00) total $9.00. Second communicate your order clearly through speech, pointing to the menu, a written card, or AAC. Third compare every line on the printed bill against what you actually received before paying so any pricing mistake gets corrected politely. Fourth verify your payment and any change before leaving.",
    guided: {
      prompt:
        "Sam has a $9.00 budget and follows a dairy-free meal plan. Using the Riverfront Café Menu, which meal fits BOTH the budget and the dietary plan?",
      choices: [
        "Veggie Wrap ($6.50) + Apple Slices ($2.00) + Water ($0.00) = $8.50",
        "Grilled Cheese ($5.50) + Milk ($1.75) + Apple Slices ($2.00) = $9.25",
        "Bean & Rice Bowl ($7.00) + Sparkling Cider ($2.25) + Water ($0.00) = $9.25",
      ],
      correct: 0,
      hint: "Add each option's prices to verify the total stays at or under $9.00, AND check that none of the foods contain dairy.",
    },
    practice: {
      prompt:
        "At the café, Nadia orders Chicken Noodle Soup ($6.00) and Sparkling Cider ($2.25), expecting an $8.25 bill. When the check arrives, it lists Chicken Noodle Soup ($6.00), Sparkling Cider ($2.25), and an extra Grilled Cheese ($5.50) for $13.75. What should Nadia do before paying?",
      choices: [
        "Pay the full $13.75 silently because printed restaurant bills can never be corrected once printed",
        "Politely point out the extra Grilled Cheese via speech, text, or AAC and wait for the $8.25 bill",
        "Leave $8.25 on the café table and walk outside without telling the server why the totals differ",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each restaurant step to what it accomplishes during your meal visit.",
      pairs: [
        [
          "Reading dietary tags and adding menu prices first",
          "Builds a safe meal that fits inside your budget",
        ],
        [
          "Speaking, pointing on the menu, or tapping an AAC meal board",
          "Communicates your exact choice clearly to staff",
        ],
        [
          "Matching every item and price on the printed bill to your order",
          "Catches any billing error before money changes hands",
        ],
        [
          "Counting out payment and checking your receipt or change",
          "Finishes the transaction accurately",
        ],
      ],
    },
    check: {
      prompt:
        "Omar uses an AAC meal board to order a Bean & Rice Bowl ($7.00), Roasted Carrots ($2.50), and Water ($0.00) from the Riverfront Café Menu. He checks the bill ($9.50) and pays with a $10.00 bill. How much change should he verify receiving?",
      choices: [
        "$1.50, because subtracting $7.00 and $2.50 from a $10.00 bill leaves $1.50 in change",
        "$0.00, because restaurant menus automatically round every meal total up to the nearest ten dollars",
        "$0.50, because $7.00 plus $2.50 equals $9.50, leaving fifty cents from $10.00",
      ],
      correct: 2,
    },
    reteach:
      "Remember the four-beat café rhythm: Match, Order, Check, Pay. Match means picking foods that honor your dietary plan while keeping the running sum inside your budget. Order means sharing those exact items in your most comfortable mode—voice, pointing, note card, or AAC. Check means reading the receipt before pulling out cash, making sure no extra line or higher price slipped onto the check. Pay means handing over your money and verifying any change.",
    transfer: {
      setting: "Museum food-court counter",
      prompt:
        "At a museum lunch counter with an $11.00 budget and a gluten-free requirement, Talia sees Rice-Noodle Stir-Fry (gluten-free) $8.00, Fruit Cup (gluten-free) $2.50, Pretzel Roll (contains wheat) $2.00, Bottled Water $1.50, and Free Tap Water Cup $0.00. Which order honors both her dietary plan and budget?",
      choices: [
        "Rice-Noodle Stir-Fry ($8.00) + Pretzel Roll ($2.00) + Free Tap Water Cup ($0.00) = $10.00",
        "Rice-Noodle Stir-Fry ($8.00) + Fruit Cup ($2.50) + Free Tap Water Cup ($0.00) = $10.50",
        "Rice-Noodle Stir-Fry ($8.00) + Fruit Cup ($2.50) + Bottled Water ($1.50) = $12.00",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "With a $10.00 budget and a dairy-free plan at Riverfront Café, you order a Veggie Wrap ($6.50), Roasted Carrots ($2.50), and Water ($0.00). Your printed bill lists Bean & Rice Bowl ($7.00) and Roasted Carrots ($2.50) for $9.50. Which action completes the meal accurately through payment?",
      choices: [
        "Politely ask staff to fix the $7.00 line to the $6.50 Veggie Wrap, then pay $9.00 and check change",
        "Pay $9.50 quietly without mentioning the billing error because $9.50 still fits under your $10.00 limit",
        "Cross out $7.00 with your own pen on the printed check and walk out without speaking to café staff",
      ],
      correct: 0,
      rubric: {
        what: "selecting a meal within budget and dietary rules, communicating the order accessibly, and verifying the bill before paying",
        notYet:
          "Chooses items exceeding the budget or dietary plan, or pays a mismatched check without verifying line items and totals.",
        partly:
          "Selects an appropriate meal accurately with a cue, needing help totaling prices or checking the bill for discrepancies before payment.",
        yes: "Selects a menu order meeting both budget and dietary rules, communicates it through an accessible mode, verifies the bill accurately against the order, and completes payment.",
      },
    },
  },

  "aivo.life.5.plan-around-hours": {
    materials:
      "posted community-facility hours board, personal weekly schedule grid, and elapsed-time number-line strip",
    stimulus:
      "Oakview Library — Posted Hours\n• Tuesday: 3:00 p.m. – 6:00 p.m.\n• Wednesday: Closed for staff training\n• Thursday: 2:30 p.m. – 7:00 p.m.\n• Saturday: 10:00 a.m. – 2:00 p.m.\nTravel note: Walking to Oakview Library takes 15 minutes each way (30 minutes round trip).",
    teach:
      "Planning an independent visit to a library, pool, or community center means fitting THREE time pieces inside BOTH the facility's open hours and your own free schedule: travel there, time inside for your visit, and travel back home. Never forget the return trip! Suppose you need 40 minutes inside Oakview Library plus 15 minutes walking each way (70 minutes total). Checking posted open days first skips Wednesday's closure, letting you pick a primary window on Tuesday or Thursday and save Saturday as a reliable backup.",
    guided: {
      prompt:
        "Maya needs 45 minutes inside Oakview Library plus 15 minutes walking each way (75 minutes total). Her free slots are Tuesday 5:00–6:00 p.m. and Thursday 4:00–5:30 p.m. Checking the posted hours, which slot works cleanly?",
      choices: [
        "Thursday (leave 4:00, visit 4:15–5:00, home 5:15), because Tuesday's 60-minute gap is too short",
        "Tuesday (leave 5:00, visit 5:15–6:00, home 5:55), because walking home takes less time than going",
        "Wednesday afternoon at 4:00 p.m., because midweek afternoons always have the quietest study tables",
      ],
      correct: 0,
      hint: "Add 15 minutes there + 45 minutes inside + 15 minutes home = 75 minutes total, then compare with both free slots and open hours.",
    },
    practice: {
      prompt:
        "Leo needs a 30-minute book pickup at Oakview Library (15 minutes walking each way, so 60 minutes round trip). He is free Tuesday 3:15–4:30 p.m., Wednesday 3:30–5:00 p.m., and Saturday 12:30–1:45 p.m. Which pair names BOTH a valid main visit window and a valid backup window?",
      choices: [
        "Tuesday (out 3:15–4:15 p.m., visit 3:30–4:00) as main and Wednesday (out 3:30–4:30) as backup",
        "Wednesday (out 3:30–4:30 p.m., visit 3:45–4:15) as main and Saturday (out 1:30–2:30) as backup",
        "Tuesday (visit 3:30–4:00, out 3:15–4:15) as main and Saturday (visit 12:45–1:15, out 12:30–1:30)",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each visit-planning check to the scheduling snag it prevents.",
      pairs: [
        [
          "Checking closed days on the posted sign first",
          "Prevents walking all the way to locked doors",
        ],
        [
          "Adding travel minutes both to and from the destination",
          "Keeps you home on time for your next commitment",
        ],
        [
          "Comparing your visit length against closing time",
          "Prevents arriving right before the facility shuts down",
        ],
        [
          "Choosing a second open day as an alternative",
          "Gives a ready backup if weather or delays pop up",
        ],
      ],
    },
    check: {
      prompt:
        "A neighborhood pool is open Friday 4:00–6:30 p.m. A swim session takes 40 minutes, and bus travel takes 20 minutes each way. If you must be back home by 6:00 p.m., what is the latest time you can leave home?",
      choices: [
        "5:00 p.m., because 5:00 plus 40 minutes swimming and one 20-minute bus ride reaches 6:00 p.m.",
        "4:40 p.m., allowing 20 min to arrive (5:00), 40 min to swim (5:40), and 20 min home (6:00)",
        "5:20 p.m., because leaving at 5:20 plus a 40-minute lap swim finishes right at 6:00 p.m.",
      ],
      correct: 1,
    },
    reteach:
      "Sketch a simple three-car train on a timeline before choosing a visit: Car 1 is Travel There, Car 2 is Activity Inside, and Car 3 is Travel Home. First confirm Car 2 sits completely inside the facility's open hours on a day it is actually open. Next confirm the entire three-car train fits inside your personal free window from departure to return. Always pick a second open window too—having a backup plan turns surprises into easy pivots.",
    transfer: {
      setting: "Neighborhood bike-repair clinic",
      prompt:
        "A free community bike clinic operates Monday 3:30–5:30 p.m. and Saturday 9:00–11:30 a.m. A tune-up takes 35 minutes, and walking the bike takes 10 minutes each way (55 minutes total). Jordan is free Monday 5:00–6:00 p.m. and Saturday 9:30–11:00 a.m. Which visit window works cleanly?",
      choices: [
        "Monday at 5:00 p.m., because arriving at 5:10 gives plenty of time before 6:00 p.m. arrives",
        "Saturday at 11:10 a.m., because free bike clinics stay open past closing once you check in",
        "Saturday (leave 9:30, tune-up 9:40–10:15, home 10:25), since Monday leaves only 20 min open",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A science-kit loan desk is open Thursday 3:00–5:30 p.m. and Saturday 1:00–4:00 p.m. Checking out a kit takes 20 minutes, and transit takes 15 minutes each way (50 minutes total). Elena is free Thursday 3:30–4:30 p.m. and Saturday 2:00–3:30 p.m. Which plan identifies both a valid main window and a valid backup window?",
      choices: [
        "Main Thursday (leave 3:30, desk 3:45–4:05, home 4:20) and backup Saturday (leave 2:00, home 2:50)",
        "Main Thursday (leave 3:30, desk 3:30–3:50, home 3:50) with zero travel time, and backup Friday 2:00",
        "Main Saturday (leave 3:30, desk 3:45–4:05, home 4:20) past the 4:00 closing, with no weekday option",
      ],
      correct: 0,
      rubric: {
        what: "matching posted facility hours with a personal schedule, budgeting round-trip travel time, and naming a main and backup visit window",
        notYet:
          "Selects a closed day, omits round-trip travel time, or schedules an activity extending past closing time or a personal deadline.",
        partly:
          "Finds one feasible visit window with a reminder, needing help factoring both travel directions or identifying a valid backup window.",
        yes: "Accurately compares posted hours against personal availability, includes round-trip travel plus visit duration, and selects both a feasible main window and a valid alternative.",
      },
    },
  },

  "aivo.life.5.read-bus-map": {
    materials:
      "simplified city transit route map, stop-marker tokens, and route-direction verification checklist",
    stimulus:
      "Maple City Bus Map (Simple Route Strip)\n• Route 4 — Northbound (Toward Harbor): Station → Cedar St → Library → Harbor\n• Route 4 — Southbound (Toward Station): Harbor → Library → Cedar St → Station\n• Route 11 — Eastbound (Toward Clinic): Cedar St → Market → Clinic\n• Route 11 — Westbound (Toward Cedar St): Clinic → Market → Cedar St",
    teach:
      "Reading a simple transit map accurately takes three checkpoints working together: route number, stop pair, and direction of travel. First locate both your starting stop and destination stop on the same route line. Second trace the arrow order from start to finish to find the exact direction label—for instance, going from Station to Library follows Route 4 Northbound (Toward Harbor), never Southbound! Third match that route number and headsign on the arriving bus before stepping aboard so you travel toward your destination instead of away from it.",
    guided: {
      prompt:
        "You are starting at Harbor and want to reach Cedar St on the Maple City Bus Map. Which route number, boarding stop, arrival stop, and direction label match your trip?",
      choices: [
        "Route 4 Southbound (Toward Station), boarding at Harbor and exiting at Cedar St",
        "Route 4 Northbound (Toward Harbor), boarding at Harbor and exiting at Station stop",
        "Route 11 Eastbound (Toward Clinic), boarding at Harbor and exiting at Cedar St stop",
      ],
      correct: 0,
      hint: "Find Harbor and Cedar St on Route 4, then read which direction row lists Harbor BEFORE Cedar St.",
    },
    practice: {
      prompt:
        "Using the Maple City Bus Map, Maya starts at Clinic and needs to meet her aunt at Market. Which boarding plan takes her directly there?",
      choices: [
        "Wait at Clinic for Route 11 Eastbound (Toward Clinic) and ride one stop over to Market",
        "Board Route 11 Westbound (Toward Cedar St) at Clinic and exit one stop later at Market",
        "Board Route 4 Southbound (Toward Station) at Clinic and exit two stops later at Library",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each transit-map or street clue to what it verifies before you ride.",
      pairs: [
        [
          "Route number lit above the bus windshield (such as 11)",
          "Confirms the bus serves your planned line",
        ],
        [
          "Direction headsign (Toward Harbor vs. Toward Station)",
          "Confirms the bus is traveling the right way along the route",
        ],
        [
          "Stop name posted on the bus-stop sign",
          "Confirms your boarding or arrival stop matches the map",
        ],
        [
          "Sequence of stops listed between start and finish",
          "Shows how many stops to ride before signaling to exit",
        ],
      ],
    },
    check: {
      prompt:
        "Leo wants to ride from Cedar St to Library on the Maple City Bus Map. Two Route 4 buses pull up on opposite sides of Cedar St: one reads 'Route 4 — Toward Station' and the other reads 'Route 4 — Toward Harbor.' Why is checking that direction headsign essential?",
      choices: [
        "Because both Route 4 buses travel straight to Library no matter which street side you wait on",
        "Because 'Toward Station' is always the faster express bus serving Library and Harbor directly",
        "Because 'Toward Harbor' heads north to Library, while 'Toward Station' travels the opposite way",
      ],
      correct: 2,
    },
    reteach:
      "Run a quick 'Number, Stops, Arrow' check on every transit map. Put one finger on your Start Stop and another on your End Stop along the same route line—that gives your Route Number and stop pair. Now trace your finger from Start to End and check which way the arrow points! The final stop at the tip of that arrow is the 'Toward ___' headsign you look for above the bus windshield before stepping on.",
    transfer: {
      setting: "Weekend museum shuttle trip",
      prompt:
        "On a waterfront shuttle map, Shuttle B East (Toward Museum) runs Park → River → Museum → Pier; Shuttle B West (Toward Park) runs Pier → Museum → River → Park; Shuttle D North (Toward Aquarium) runs River → Aquarium. Starting at Pier, you want to reach Museum. Which shuttle and direction do you board?",
      choices: [
        "Board Shuttle B West (Toward Park) at Pier and exit one stop later at Museum",
        "Board Shuttle B East (Toward Museum) at Pier because the sign displays the word Museum",
        "Board Shuttle D North (Toward Aquarium) at Pier and transfer to Shuttle B at Park",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "On the Maple City Bus Map, you plan to ride from Cedar St to Clinic and later ride back from Clinic to Cedar St. Which round-trip plan accurately matches route number, stops, and direction both ways?",
      choices: [
        "Ride Route 11 Westbound (Toward Cedar St) in both directions since both trips share the same road",
        "Take Route 11 Eastbound (Toward Clinic) there and return on Route 11 Westbound (Toward Cedar St)",
        "Take Route 4 Northbound (Toward Harbor) to Clinic and return on Route 11 Eastbound to Cedar St",
      ],
      correct: 1,
      rubric: {
        what: "matching a start and destination on a transit map to the correct route number, boarding stop, arrival stop, and travel direction",
        notYet:
          "Selects a route that skips either stop, ignores direction of travel, or reads only a destination word in the headsign without tracing stop order.",
        partly:
          "Finds the matching route number and stops with a cue, needing help verifying travel direction along the strip.",
        yes: "Accurately identifies route number, boarding stop, arrival stop, and direction of travel on a transit map—including reversing direction for a return trip.",
      },
    },
  },
};
