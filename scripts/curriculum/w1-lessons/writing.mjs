/**
 * Wave 1 bespoke lesson source — Writing (Grades 1 and 2, 46 skills).
 *
 * Covers handwriting/transcription, sentence construction, grammar,
 * punctuation, spelling, informative writing, narrative writing,
 * revision/editing, digital publishing, and shared research.
 *
 * Every lesson follows AIVO K–2 UDL & special-education standards:
 * read-aloud friendly, untimed, concrete objects and student drafts,
 * non-handwriting/AAC/keyboard alternatives honored throughout.
 */
export const lessons = {
  // =========================================================================
  // GRADE 1 WRITING (23 skills)
  // =========================================================================

  "aivo.writing.1.fix-wrong-letter": {
    materials: "primary lined paper, pencils with soft erasers, letter tiles, and a classroom keyboard",
    stimulus: 'Student notebook draft: "I fed my dgo a warm bone."',
    teach:
      "Every writer makes a slip now and then, and fixing one letter is much easier than starting all over. Look closely at the word 'dgo' on our draft board: the first letter 'd' is already right, while only the last two letters switched places. Instead of erasing the whole sentence or crumbling your paper, gently erase or backspace just the letters that need a change. Write the new letters in that spot, reread the word, and keep going with your story.",
    guided: {
      prompt:
        'Look at the draft sentence "I fed my dgo a warm bone." Which smart step fixes the word "dgo" without starting the whole sentence over?',
      choices: [
        "Erase only the last two letters and write o then g to make dog",
        "Erase the whole sentence from the first word to the period",
        "Start a brand-new sheet of paper and rewrite every word",
      ],
      correct: 0,
      hint: "Keep the letters that are already right, and change only the spot that slipped",
    },
    practice: {
      prompt:
        'Maya meant to write the word "sun" on her weather chart, but she wrote "sin" instead. What should Maya do to fix her word neatly?',
      choices: [
        "Cross out the entire weather chart and begin again",
        "Erase just the middle letter i and write u in its place",
        "Erase the s and the n while keeping the middle i",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each student writing slip to the neat one-letter fix that keeps the rest of the word.",
      pairs: [
        ['Wrote "cet" instead of "cat"', "Erase e and write a"],
        ['Typed "bap" instead of "bat"', "Backspace p and type t"],
        ['Wrote "hup" instead of "hop"', "Erase u and write o"],
        ['Typed "fom" instead of "fox"', "Backspace m and type x"],
      ],
    },
    check: {
      prompt:
        'Leo typed "red hat" as "red hap" on the tablet. Which key move fixes just the slipped letter?',
      choices: [
        "Hold backspace until every word disappears",
        "Close the writing app and open a blank page",
        "Press backspace once to clear p, then type t",
      ],
      correct: 2,
    },
    reteach:
      "Let's try a hands-on fix with letter tiles on the table. Build the word 'hat' as h-u-t, then slide out only the middle tile u and slide in a. Notice how the h and t stayed right in their seats the whole time! Whether you use a pencil eraser on paper, one tap of backspace on a keyboard, or a single letter tile swap, fixing one letter lets you stay proud of the rest of your work.",
    transfer: {
      setting: "Labeling a science drawing",
      prompt:
        'While labeling her plant picture, Nora wrote "steb" instead of "stem." How can Nora keep her neat drawing and fix her label?',
      choices: [
        "Rub away just the b at the end and print m",
        "Draw a thick scribble across the whole plant page",
        "Leave the label unfinished and flip to a new notebook",
      ],
      correct: 0,
    },
    show: {
      prompt:
        'Sam wrote "My big bxg is blue" when he meant "bag." Which editing choice fixes the single slipped letter so Sam can keep writing?',
      choices: [
        "Erase every word in the sentence and rewrite from My",
        "Erase only the x inside bxg, write a, and continue the next sentence",
        "Erase the letters b and g and leave the x in the middle",
      ],
      correct: 1,
      rubric: {
        what: "Fixes only the slipped letter and continues writing",
        notYet:
          "Erases the entire word or restarts the whole line when noticing a single letter slip.",
        partly:
          "Fixes the single letter after an adult points to the exact spot on paper or screen.",
        yes:
          "Independently erases, backspaces, or swaps only the slipped letter and keeps working on the piece.",
      },
    },
  },

  "aivo.writing.1.print-letters-memory": {
    materials: "three-line primary writing paper, sky-grass-ground strip, pencils, and textured tracing cards",
    teach:
      "Our primary writing paper has three friendly landmarks: the top sky line, the dotted middle grass line, and the solid bottom ground line, with root space underneath. Tall lowercase letters like t, b, d, h, and l reach all the way up to the sky line, and every uppercase letter stands tall from sky to ground. Small letters like a, c, e, and m tuck neatly between the grass line and the ground line. Tail letters like g, j, p, q, and y sit on the grass-to-ground space and dip their tails down into the root space below.",
    guided: {
      prompt:
        "You are printing the lowercase letter g from memory on three-line paper. Where should the round body and the curved tail go?",
      choices: [
        "Round body touches the sky line and tail stops on the grass line",
        "Round body fits from grass to ground and tail dips below the ground line",
        "Whole letter floats above the top sky line with no part touching ground",
      ],
      correct: 1,
      hint: "Remember that g is a tail letter whose hook digs under the ground line",
    },
    practice: {
      prompt:
        "Which group holds ONLY tall lowercase letters that reach all the way up to the top sky line?",
      choices: [
        "a, c, o",
        "g, p, y",
        "b, h, l",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each lowercase letter to the line house where it belongs on primary paper.",
      pairs: [
        ["Lowercase t", "Tall letter (sky to ground)"],
        ["Lowercase m", "Small letter (grass to ground)"],
        ["Lowercase p", "Tail letter (dips below ground)"],
        ["Lowercase d", "Tall letter (sky to ground)"],
      ],
    },
    check: {
      prompt:
        'A student printed the word "cat" on three-line paper. Which line placement makes every letter sit in its true spot?',
      choices: [
        "c and a stay under the dotted grass line, while t reaches up to the sky line",
        "c, a, and t all reach up to touch the top sky line together",
        "c and a dip below the ground line, while t stays under the dotted grass line",
      ],
      correct: 0,
    },
    reteach:
      "Let's trace the writing lines with a finger first: touch the top sky line, tap the dotted middle grass line, and slide along the solid ground line. Now picture a tall giraffe for tall letters like h and k, a cozy rabbit in the grass for small letters like e and s, and a digging mole for tail letters like j and y. If holding a pencil feels tricky today, you can trace each letter on a textured card or pick the matching line-placed letter tile to show where it sits.",
    transfer: {
      setting: "Writing a name tag for art",
      prompt:
        'Owen is printing his friend\'s name "Jay" on a lined cubby tag without a model. How should the three letters line up?',
      choices: [
        "All three letters sit inside the small grass-to-ground strip",
        "Uppercase J stands sky-to-ground, a sits grass-to-ground, and y dips its tail below ground",
        "Uppercase J dips below the ground line while a and y touch the sky line",
      ],
      correct: 1,
    },
    show: {
      prompt:
        'You hear the word "dog" dictated with no letter chart visible. Which description matches correct line placement for every letter in "dog"?',
      choices: [
        "All three letters stay between the dotted grass line and the bottom ground line",
        "d dips below ground, o touches the sky line, and g stands tall from sky to ground",
        "d stands tall from sky to ground, o sits grass-to-ground, and g dips its tail under the ground line",
      ],
      correct: 2,
      rubric: {
        what: "Prints or selects uppercase and lowercase letters on the right lines from memory",
        notYet:
          "Needs a visible alphabet strip to recall letter shapes or places tall, small, and tail letters on the same height.",
        partly:
          "Recalls most letter shapes from memory and places tall and small letters well, with reminders for tail letters.",
        yes:
          "Prints or selects and traces dictated letters from memory with tall, small, and tail heights accurately placed.",
      },
    },
  },

  "aivo.writing.1.space-between-words": {
    materials: "lined sentence strips, craft-stick spacer tools, word cards, and pencils",
    stimulus: 'Morning journal draft: "Thebigdogran."',
    teach:
      "Words need breathing room so readers can see where one word ends and the next word starts. Look at our journal draft 'Thebigdogran.'—without spaces, all four words bump into one giant train! When we write by hand, we can place one finger or a craft-stick spacer right after each word before starting the next word. Leaving one clear finger-width gap between every pair of words turns a mashed-up line into a sentence anyone can read easily.",
    guided: {
      prompt:
        'Look at the run-together draft "Thebigdogran." Which version puts a clear space between every pair of words?',
      choices: [
        "Thebig dogran.",
        "The bigdog ran.",
        "The big dog ran.",
      ],
      correct: 2,
      hint: "Count four separate words: The, big, dog, and ran, with a gap between each pair",
    },
    practice: {
      prompt:
        'Find the sentence that leaves a clean space between every word and keeps the letters inside each word together.',
      choices: [
        "We saw a red bird.",
        "Wesaw a redbird.",
        "W e s a w a r e d b i r d.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each squished piece of writing to the exact spot where a word space is missing.",
      pairs: [
        ['"Mycat naps."', "Between My and cat"],
        ['"I like redhats."', "Between red and hats"],
        ['"She can jumpup."', "Between jump and up"],
        ['"He got abook."', "Between a and book"],
      ],
    },
    check: {
      prompt:
        'Elena wrote "Iplay in the park." Where does she need to add a finger-width space?',
      choices: [
        "Between the letters p and l inside play",
        "Between the words I and play",
        "Between the letters a and r inside park",
      ],
      correct: 1,
    },
    reteach:
      "Let's build a sentence on the table with paper word cards first: set down 'I', put a wooden craft stick beside it, then set down 'see', put another stick, then 'frogs.' Notice that the letters inside 'frogs' stay cozy right next to each other, while the big gap sits ONLY between separate words. Touching your spacer stick after every finished word gives your hand a steady rhythm you can trust.",
    transfer: {
      setting: "Making a hallway cubby sign",
      prompt:
        'Devon wants to write a clear sign for the coat hooks that says "Hang up coats." Which sign has neat spaces between every word?',
      choices: [
        "Hangup coats.",
        "Hang upcoats.",
        "Hang up coats.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        'Look at the draft line "Mom madewarm soup." Which choice fixes the missing space so all three words read clearly?',
      choices: [
        "Mom made warm soup.",
        "Mommade warm soup.",
        "Mom ma de warm soup.",
      ],
      correct: 0,
      rubric: {
        what: "Leaves a clear finger-width space between every pair of words",
        notYet:
          "Writes multiple words touching together or inserts wide gaps inside a single word.",
        partly:
          "Leaves clear spaces between most words when reminded to place a finger or spacer stick.",
        yes:
          "Consistently writes or assembles sentences with one clear space between every word pair and spots missing spaces.",
      },
    },
  },

  "aivo.writing.1.type-short-words": {
    materials: "classroom keyboard or tablet on-screen keyboard, short CVC word cards, and letter mat",
    teach:
      "Typing short words is just like spelling with letter tiles, except each letter has its own button on the keyboard. Say the word slowly—like 'cat'—then tap c, then a, then t in left-to-right order so the sounds match the screen. When a word finishes and you are ready for the next word, give the long space bar at the bottom ONE gentle press. Checking the screen after every short word helps you see clean letters and one neat space between words.",
    guided: {
      prompt:
        'You want to type the phrase "red bus" on a keyboard. Which key order makes both words with one clean space between them?',
      choices: [
        "r - e - d - space bar - b - u - s",
        "r - e - d - b - u - s - space bar",
        "r - space bar - e - space bar - d - b - u - s",
      ],
      correct: 0,
      hint: "Type every letter of the first word, tap the space bar once, then type the next word",
    },
    practice: {
      prompt:
        'Kai typed the phrase "big dog" on a laptop and saw "bigdog" on the screen. Which single key did Kai forget to press between the two words?',
      choices: [
        "The shift key on the side",
        "The backspace key at the top right",
        "The long space bar at the bottom",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each short dictated phrase to the typed version that has letters in order and one space between words.",
      pairs: [
        ["Words: sun + hat", "sun hat"],
        ["Words: blue + cup", "blue cup"],
        ["Words: hot + pan", "hot pan"],
        ["Words: frog + hop", "frog hop"],
      ],
    },
    check: {
      prompt:
        'Look at these three typed phrases for "wet mop." Which one was typed with every letter in order and one space between words?',
      choices: [
        "wetmop",
        "wet mop",
        "wte mop",
      ],
      correct: 1,
    },
    reteach:
      "Let's slow down and tap the keys on a paper keyboard mat first. Point to each letter of 'top': first t, then o, then p. Now rest your thumb on the big wide bar at the bottom—that is the space bar! Give it one light tap, just like a quick drumbeat, before finding the letters for 'hat.' One tap makes one neat gap; tapping only once keeps your typed phrase tidy and easy to read.",
    transfer: {
      setting: "Typing a picture caption on a tablet",
      prompt:
        'You snapped a photo of a tin drum and want to type the caption "my drum." Which key sequence puts the letters in order with one space?',
      choices: [
        "m - y - space bar - d - r - u - m",
        "m - y - d - r - u - m",
        "m - space bar - y - d - r - u - m",
      ],
      correct: 0,
    },
    show: {
      prompt:
        'Your teacher dictates the short phrase "ten bugs" for you to type. Which screen display shows every letter in order with exactly one space between the words?',
      choices: [
        "tenbugs",
        "tne bugs",
        "ten bugs",
      ],
      correct: 2,
      rubric: {
        what: "Types short words letter by letter with one space bar press between words",
        notYet:
          "Presses letters out of sound order or leaves out the space bar between short words.",
        partly:
          "Types dictated two-to-four-letter words accurately but needs a verbal cue to tap the space bar once.",
        yes:
          "Types short dictated words in letter order and taps the space bar exactly once between words.",
      },
    },
  },

  "ccss.writing.1.l.1a": {
    materials: "alphabet tile tray, primary lined paper, pencils, and uppercase-lowercase partner cards",
    teach:
      "Every one of our 26 alphabet letters has a big uppercase partner and a smaller lowercase partner, and starting each stroke at the top keeps our printing neat. Some partners look almost like twins, such as C and c or S and s, while other partners look quite different, such as G and g, Q and q, or R and r. We also watch carefully for mirror-twin letters like b and d so our strokes face the right way: for lowercase b we pull down the bat first then add the ball, while for lowercase d we curve around the doughnut first then add the tall stick.",
    guided: {
      prompt:
        "Which pair matches an uppercase letter with its exact lowercase partner from the alphabet?",
      choices: [
        "Uppercase G with lowercase q",
        "Uppercase R with lowercase r",
        "Uppercase B with lowercase d",
      ],
      correct: 1,
      hint: "Say the letter name aloud and check whether both letters stand for the same sound",
    },
    practice: {
      prompt:
        'You hear the lowercase letter "d" dictated in mixed order. Which printing order makes a clear lowercase d that does not turn into a b?',
      choices: [
        "Draw a round c curve facing left first, then pull a tall straight line down on the right side",
        "Pull a tall straight line down on the left side first, then add a round bump on the right",
        "Draw a short line below the ground line and add a dot on top",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each uppercase letter to its exact lowercase alphabet partner.",
      pairs: [
        ["Uppercase Q", "Lowercase q"],
        ["Uppercase E", "Lowercase e"],
        ["Uppercase H", "Lowercase h"],
        ["Uppercase G", "Lowercase g"],
      ],
    },
    check: {
      prompt:
        "Which row shows four uppercase letters printed legibly alongside their matching lowercase partners?",
      choices: [
        "A a, B d, F t, M w",
        "D b, N u, P q, G j",
        "B b, D d, G g, Q q",
      ],
      correct: 2,
    },
    reteach:
      "Let's sky-write tricky alphabet pairs big in the air with two fingers before using a pencil or tracing card! Watch lowercase b: make the straight line down first, then bounce forward to the right. Now try lowercase d: make the little c shape first, then slide up tall and straight down. If writing with a pencil is not comfortable today, selecting the dictated letter card from a mixed tray and tracing its path builds the exact same alphabet memory.",
    transfer: {
      setting: "Making an alphabet book page",
      prompt:
        'Your class is making an alphabet wall and your page is for the letter Q. Which pair should go at the top of your page?',
      choices: [
        "Q and p",
        "Q and q",
        "O and q",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Your teacher calls out four mixed letters: uppercase N, lowercase b, uppercase E, and lowercase p. Which row matches all four dictated letters?",
      choices: [
        "N, b, E, p",
        "M, d, F, q",
        "N, d, E, q",
      ],
      correct: 0,
      rubric: {
        what: "Prints or selects and traces all 26 uppercase and lowercase letters legibly",
        notYet:
          "Reverses several letter shapes or leaves multiple dictated uppercase or lowercase letters unformed.",
        partly:
          "Prints or selects most uppercase and lowercase letters accurately, needing a check on look-alike pairs like b/d or p/q.",
        yes:
          "Prints, or selects and traces, all 26 uppercase and 26 lowercase letters legibly when dictated in mixed order.",
      },
    },
  },

  "ccss.writing.1.l.1b": {
    materials: "noun sorting mats, name cards, sticky-note apostrophes, and sentence strips",
    stimulus: 'Class pet chart: "rosa fed the cat. The cat\'s bowl is blue."',
    teach:
      "Naming words—called nouns—come in three helpful kinds! Common nouns name any everyday person, place, or thing, like cat, school, or book, and start with a lowercase letter inside a sentence. Proper nouns name ONE special person, pet, day, or place, like Rosa, Monday, or Oak Park, so they always start with a capital letter. Possessive nouns add an apostrophe and s—like the cat's bowl or Rosa's hat—to tell who owns something.",
    guided: {
      prompt:
        'Look at the class pet chart: "rosa fed the cat. The cat\'s bowl is blue." Which word needs a capital letter because it is a special name?',
      choices: [
        "cat needs a capital letter",
        "bowl needs a capital letter",
        "rosa needs a capital letter to become Rosa",
      ],
      correct: 2,
      hint: "Find the word that names one specific classmate",
    },
    practice: {
      prompt:
        "The red mittens belong to Tariq. Which phrase uses an owner word (possessive noun) correctly?",
      choices: [
        "Tariqs mittens",
        "Tariq's mittens",
        "Tariq mittens's",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each word or phrase into everyday naming word, special name, or owner word.",
      pairs: [
        ["playground", "Common noun"],
        ["Tuesday", "Proper noun"],
        ["the puppy's leash", "Possessive noun"],
        ["Elena", "Proper noun"],
      ],
    },
    check: {
      prompt:
        "Which sentence uses a proper noun with a capital letter AND a possessive noun to show ownership?",
      choices: [
        "Ben found Maya's green umbrella.",
        "ben found Mayas green umbrella.",
        "Ben found maya green umbrella.",
      ],
      correct: 0,
    },
    reteach:
      "Let's sort three picture cards on our desk: a plain drawing of a boy (common noun: boy), a photo of your friend Marco (proper noun: Marco, with a big capital M!), and a backpack with a tag that says Marco's backpack (possessive noun: the little hook 's points back to the owner). Whenever you can ask 'Whose is it?' and answer with one owner, add 's right after that owner's name.",
    transfer: {
      setting: "Tagging lost-and-found items",
      prompt:
        "You found a shiny lunchbox that belongs to Priya in the cafeteria. Which note uses both a capital special name and an owner word?",
      choices: [
        "This is priyas lunchbox.",
        "This is Priya lunchbox.",
        "This is Priya's lunchbox.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        'You want to write about a striped ball that belongs to a dog named Milo. Which sentence uses a proper noun, a common noun, and a possessive noun right?',
      choices: [
        "milo chased the dogs striped ball.",
        "Milo chased the dog's striped ball.",
        "Milo chased the dogs's striped ball.",
      ],
      correct: 1,
      rubric: {
        what: "Uses common nouns, capitalized proper nouns, and possessive nouns with 's",
        notYet:
          "Leaves special names lowercase or omits the apostrophe-s when showing who owns an item.",
        partly:
          "Capitalizes familiar people's names accurately and adds 's to show ownership when reminded.",
        yes:
          "Distinguishes common and proper nouns with capitals and uses possessive nouns like 'the cat's bowl' accurately.",
      },
    },
  },

  "ccss.writing.1.l.1c": {
    materials: "one-and-many picture cards, action-verb tiles with magnetic -s endings, and sentence pockets",
    teach:
      "In a sentence, the naming word and the action word are dance partners—they have to match! When our sentence talks about just ONE person, animal, or thing—like He, She, or The frog—the present-time action word usually wears an -s at the end: He hops. The frog jumps. When our sentence talks about MANY—like We, They, or The frogs—the action word takes the -s off: We hop. The frogs jump. Reading your sentence aloud helps your ears check whether one or many matches the verb.",
    guided: {
      prompt:
        'Look at the picture of one bright robin on a branch. Which sentence matches the verb to ONE bird?',
      choices: [
        "The robin sings a sweet song.",
        "The robin sing a sweet song.",
        "The robins sings a sweet song.",
      ],
      correct: 0,
      hint: "One bird is a singular subject, so the action word wears an -s",
    },
    practice: {
      prompt:
        'Three little ducks waddle down to the pond. Which sentence matches the action word to MANY ducks?',
      choices: [
        "The ducks swims across the pond.",
        "The ducks swim across the pond.",
        "The duck swim across the pond.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each subject card to the present-time verb that agrees with one or many.",
      pairs: [
        ["He ___ over the log.", "hops"],
        ["We ___ over the log.", "hop"],
        ["One kitten ___ warm milk.", "laps"],
        ["Two kittens ___ warm milk.", "lap"],
      ],
    },
    check: {
      prompt:
        'Read this draft sentence carefully: "The two puppies barks at the mail truck." How should we fix the verb so it matches the subject?',
      choices: [
        "Change puppies to puppying",
        "Change mail to mails",
        "Change barks to bark",
      ],
      correct: 2,
    },
    reteach:
      "Hold up ONE finger on your left hand and place the magnetic -s tile on the verb: 'One frog jumps.' Now hold up TWO fingers for 'Two frogs'—the -s jumps onto 'frogs,' so the verb lets go of its -s: 'Two frogs jump!' Try that finger check with 'He claps' and 'We clap.' Only one partner wears the -s at a time in regular plural sentences!",
    transfer: {
      setting: "Writing a nature walk caption",
      prompt:
        'On the class nature board, there is a photo of a single squirrel holding an acorn. Which caption matches the verb to ONE squirrel?',
      choices: [
        "The squirrel dig in the leaves.",
        "The squirrel digs in the leaves.",
        "The squirrels digs in the leaves.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        'Look at this notebook sentence: "My friends builds a tall block tower." Which corrected sentence matches the plural naming word with its verb?',
      choices: [
        "My friends build a tall block tower.",
        "My friend build a tall block tower.",
        "My friends building a tall block tower.",
      ],
      correct: 0,
      rubric: {
        what: "Matches singular and plural subjects with the right present-tense verb",
        notYet:
          "Uses the same verb form for both singular and plural subjects without noticing a mismatch.",
        partly:
          "Matches verbs with one-doer subjects accurately and fixes plural mismatches when read aloud.",
        yes:
          "Selects and repairs matching singular and plural verbs independently in basic sentences.",
      },
    },
  },

  "ccss.writing.1.l.1d": {
    materials: "pronoun swap strips, class story chart, sticky notes, and pocket chart",
    stimulus: 'Story notebook draft: "Leo found a shiny rock. Leo put Leo\'s rock in a jar."',
    teach:
      "When we repeat the same name over and over, our story can sound choppy. Pronouns are helpful stand-in words that take the place of a naming word! Personal pronouns like I, me, he, she, they, and them stand in for people or things. Possessive pronouns like my, his, her, and their show who owns something, and indefinite pronouns like anyone, everyone, or everything stand in when we mean no single named person or all items together.",
    guided: {
      prompt:
        'Look at our draft: "Leo found a shiny rock. Leo put Leo\'s rock in a jar." Which second sentence swaps in pronouns smoothly?',
      choices: [
        "They put my rock in a jar.",
        "He put his rock in a jar.",
        "Him put he rock in a jar.",
      ],
      correct: 1,
      hint: "Leo is one boy, so use the stand-in words that fit one boy and what belongs to him",
    },
    practice: {
      prompt:
        'Read the first sentence: "Tessa and Omar baked oatmeal muffins." Which next sentence uses pronouns to tell what happened next without repeating both names?',
      choices: [
        "She shared her muffins with the class.",
        "Them shared they muffins with the class.",
        "They shared their muffins with the class.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each pronoun job to the word that fits it best.",
      pairs: [
        ["Stands in for Mia and Ben together", "they"],
        ["Shows a book belongs to me", "my"],
        ["Means all the snacks in the basket", "everything"],
        ["Means any person who wants a turn", "anyone"],
      ],
    },
    check: {
      prompt:
        'Which sentence uses the indefinite pronoun "everything" or "anyone" correctly?',
      choices: [
        "Did anyone see where the blue chalk went?",
        "Did them see where the blue chalk went?",
        "Did my see where the blue chalk went?",
      ],
      correct: 0,
    },
    reteach:
      "Put a sticky note right over the repeated name on a sentence strip! When the sentence says 'Amina drew a rocket. Amina showed Amina's rocket to Mom,' cover the second 'Amina' with 'She' and cover 'Amina's' with 'her.' Now read it aloud: 'Amina drew a rocket. She showed her rocket to Mom.' Remember to keep the real name in the first sentence so your reader always knows who 'she' or 'they' is!",
    transfer: {
      setting: "Sharing weekend news at morning meeting",
      prompt:
        'You are telling the class: "My sister and I went to the library. ___ checked out three dinosaur books." Which pronoun fills the blank smoothly?',
      choices: [
        "Us",
        "Them",
        "We",
      ],
      correct: 2,
    },
    show: {
      prompt:
        'Look at the pair of sentences: "Grandpa made warm soup. Grandpa poured Grandpa\'s soup into mugs." Which rewrite replaces the repeated name with the right pronouns?',
      choices: [
        "Grandpa made warm soup. Him poured them soup into mugs.",
        "Grandpa made warm soup. He poured his soup into mugs.",
        "Grandpa made warm soup. Everyone poured my soup into mugs.",
      ],
      correct: 1,
      rubric: {
        what: "Uses personal, possessive, and indefinite pronouns accurately",
        notYet:
          "Repeats the same noun throughout or swaps in a pronoun that does not match who is doing or owning.",
        partly:
          "Replaces a repeated name with a personal pronoun, with occasional slips on possessive or indefinite forms.",
        yes:
          "Uses personal, possessive, and indefinite pronouns smoothly to replace repeated names in sentences.",
      },
    },
  },

  "ccss.writing.1.l.1e": {
    materials: "yesterday-today-tomorrow timeline mat, verb ending cards (-ed, -s, will), and picture sequences",
    teach:
      "Action words—verbs—are like little time machines that tell your reader WHEN something happened! When an action already happened yesterday, regular verbs often add -ed to the end, like walked, painted, or baked. When an action is happening right now today, we use the present verb, like walk or walks. When an action has not happened yet and will happen tomorrow, we add the helper word 'will' in front, like will walk or will paint.",
    guided: {
      prompt:
        'Look at the time clue in this sentence: "Yesterday, Ana ___ her bike to the park." Which verb matches a time that already happened?',
      choices: [
        "will pedal",
        "pedals",
        "pedaled",
      ],
      correct: 2,
      hint: "Yesterday is in the past, so look for the verb ending in -ed",
    },
    practice: {
      prompt:
        'Which sentence uses a future verb to show an action that will happen tomorrow?',
      choices: [
        "Tomorrow our class will plant sunflower seeds.",
        "Tomorrow our class planted sunflower seeds.",
        "Tomorrow our class plants sunflower seeds yesterday.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each verb form to the time it shows on the timeline.",
      pairs: [
        ["painted", "Past (already happened)"],
        ["paints", "Present (happening now)"],
        ["will paint", "Future (will happen later)"],
        ["jumped", "Past (already happened)"],
      ],
    },
    check: {
      prompt:
        'Right now in art class, Devon is working with clay. Which sentence uses a present-time verb that matches right now?',
      choices: [
        "Devon will roll the soft clay right now.",
        "Devon rolls the soft clay right now.",
        "Devon rolled the soft clay right now.",
      ],
      correct: 1,
    },
    reteach:
      "Lay three colored cards on your desk: blue for Yesterday (Past), green for Today (Present), and yellow for Tomorrow (Future). Pick one action—like 'jump.' Touch blue and say 'Yesterday I jumped' (listen for that -ed ending!). Touch green and say 'Today I jump.' Touch yellow and say 'Tomorrow I will jump' (listen for the helper word 'will'!). Matching the verb to the timeline card keeps every sentence clear.",
    transfer: {
      setting: "Writing a weekend plan on the fridge",
      prompt:
        'Your family plans to bake banana bread on Saturday. Which sentence tells about this upcoming plan with a future verb?',
      choices: [
        "On Saturday we will bake banana bread.",
        "On Saturday we baked banana bread.",
        "On Saturday we bakes banana bread.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        'Look at the three picture steps: (1) Last night Ben washed the dishes. (2) Right now Ben dries a cup. (3) Next Ben ___ the cup on the shelf. Which verb completes step 3 in future time?',
      choices: [
        "stacked",
        "stacks yesterday",
        "will stack",
      ],
      correct: 2,
      rubric: {
        what: "Selects and uses past, present, and future verb forms accurately",
        notYet:
          "Uses one verb tense across past, present, and future contexts regardless of time clues.",
        partly:
          "Matches past -ed and future 'will' verbs when shown timeline cards, with occasional slips in sentences.",
        yes:
          "Accurately chooses and uses past, present, and future verbs to match when an event happens.",
      },
    },
  },

  "ccss.writing.1.l.1f": {
    materials: "mystery touch bag with classroom objects, adjective word cards, and plain sentence strips",
    teach:
      "A plain sentence like 'I held a ball' tells what happened, yet your reader cannot picture it! Adjectives are describing words that tell what kind, what color, what size, how many, or how something feels or sounds. When we add describing words—like 'I held a bumpy orange ball'—a bright movie pops up inside the reader's mind. Putting a clear adjective right before a naming word makes our writing vivid and fun to read.",
    guided: {
      prompt:
        'Look at the plain sentence: "The bell rang." Which sentence adds a describing word that tells how the bell sounded?',
      choices: [
        "The loud bell rang.",
        "The bell rang bell.",
        "The bell and rang.",
      ],
      correct: 0,
      hint: "Pick the sentence that adds a word telling what kind of sound the bell made",
    },
    practice: {
      prompt:
        "You reach into the mystery bag and feel a pinecone that is prickly and dry. Which describing word matches what you felt?",
      choices: [
        "slippery",
        "soggy",
        "prickly",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each describing word to what it tells about a naming word.",
      pairs: [
        ["purple", "Tells color"],
        ["tiny", "Tells size"],
        ["four", "Tells how many"],
        ["fuzzy", "Tells how it feels"],
      ],
    },
    check: {
      prompt:
        'In the sentence "Three chilly penguins waddled on the white snow," which words are adjectives describing the naming words?',
      choices: [
        "penguins and snow",
        "Three, chilly, and white",
        "waddled and on",
      ],
      correct: 1,
    },
    reteach:
      "Pick up an everyday object on your desk, like a crayon or an apple. Ask yourself three quick questions: What color is it? What size is it? How does it feel? Every answer—like red, shiny, round, or smooth—is an adjective! Slip one of those describing words right in front of the naming word, turning 'an apple' into 'a crunchy apple.'",
    transfer: {
      setting: "Describing a lost mitten at school",
      prompt:
        "You want to help a friend spot your missing mitten in the hallway bin. Which sentence adds helpful describing words so they find the right one?",
      choices: [
        "Please look for a mitten.",
        "Please look for my mitten and.",
        "Please look for my warm green striped mitten.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        'Read the plain draft: "A kitten slept on a blanket." Which revised sentence adds clear describing words for BOTH the kitten and the blanket?',
      choices: [
        "A sleepy gray kitten slept on a soft blanket.",
        "A kitten slept on a blanket quickly slept.",
        "A kitten and kitten slept on the blanket.",
      ],
      correct: 0,
      rubric: {
        what: "Uses common adjectives to tell color, size, number, texture, or feeling",
        notYet:
          "Keeps nouns bare or chooses an action or joining word when asked for a describing word.",
        partly:
          "Adds a familiar color or size word to a noun when offered picture or word-bank choices.",
        yes:
          "Independently chooses and adds accurate adjectives to make plain sentences more vivid.",
      },
    },
  },

  "ccss.writing.1.l.1g": {
    materials: "paper link chains, connecting-word cards (and, but, or, so, because), and short sentence strips",
    teach:
      "Short sentences are great, and connecting words—called conjunctions—let us hook two ideas together like puzzle pieces! Each connecting word has its own special job: 'and' adds another idea, 'but' shows a surprise or twist, 'or' gives a choice, 'so' tells what happened next as a result, and 'because' explains why. Picking the connecting word that fits our meaning helps our reader understand how our two ideas belong together.",
    guided: {
      prompt:
        'Which connecting word belongs in the blank to give a REASON? "We stayed indoors ___ it started to pour rain."',
      choices: [
        "or",
        "because",
        "but",
      ],
      correct: 1,
      hint: "Ask yourself why they stayed indoors—the reason connector answers why",
    },
    practice: {
      prompt:
        'Combine these two ideas to show a CHOICE: "Do you want pear slices? Do you want cheddar cubes?"',
      choices: [
        "Do you want pear slices or cheddar cubes?",
        "Do you want pear slices because cheddar cubes?",
        "Do you want pear slices so cheddar cubes?",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each connecting word to the job it does between two ideas.",
      pairs: [
        ["and", "Adds two ideas together"],
        ["but", "Shows a twist or difference"],
        ["so", "Shows what happened as a result"],
        ["because", "Gives a reason why"],
      ],
    },
    check: {
      prompt:
        'Read the sentence: "The mud was deep, ___ Malik wore his tall rain boots." Which completed sentence uses the connecting word that shows the result?',
      choices: [
        "The mud was deep, or Malik wore his tall rain boots.",
        "The mud was deep, but Malik wore his tall rain boots.",
        "The mud was deep, so Malik wore his tall rain boots.",
      ],
      correct: 2,
    },
    reteach:
      "Place two sentence strips side by side on the table with a little bridge card between them. Try swapping bridge cards and listening to how the meaning shifts! 'I like apples AND bananas' puts both in your bowl; 'I like apples BUT not bananas' shows a twist; 'I packed an apple BECAUSE I was hungry' explains why. Listening to both halves helps you pick the exact bridge word you need.",
    transfer: {
      setting: "Explaining a game rule at recess",
      prompt:
        'You want to explain a twist in freeze tag: "You can run across the grass, ___ you must freeze when tagged." Which connecting word fits the twist?',
      choices: [
        "but",
        "because",
        "or",
      ],
      correct: 0,
    },
    show: {
      prompt:
        'Combine these two short sentences into one smooth sentence showing a reason: "Lina smiled wide. Her bean sprout finally popped up."',
      choices: [
        "Lina smiled wide or her bean sprout finally popped up.",
        "Lina smiled wide because her bean sprout finally popped up.",
        "Lina smiled wide but her bean sprout finally popped up.",
      ],
      correct: 1,
      rubric: {
        what: "Joins ideas accurately using and, but, or, so, and because",
        notYet:
          "Leaves related ideas unlinked or chooses a conjunction that changes the intended meaning.",
        partly:
          "Uses 'and' accurately and selects 'but', 'so', or 'because' when given the meaning clue.",
        yes:
          "Combines ideas using and, but, or, so, and because to match addition, contrast, choice, result, or reason.",
      },
    },
  },

  "ccss.writing.1.l.1h": {
    materials: "near-and-far classroom objects, pointer-word cards (a, an, the, this, that, these, those), and snack pictures",
    teach:
      "Little pointer words sit right in front of naming words to help readers zoom in on the right thing. Use 'a' before a word that starts with a consonant sound, like 'a banana' or 'a wagon,' and use 'an' before a word that starts with a vowel sound (a, e, i, o, u), like 'an apple' or 'an umbrella.' Use 'this' (one) and 'these' (many) for things close enough to touch, and use 'that' (one) and 'those' (many) for things farther away across the room.",
    guided: {
      prompt:
        'Look at the word "orange," which starts with a vowel sound. Which little word belongs right in front of it?',
      choices: [
        "a orange",
        "these orange",
        "an orange",
      ],
      correct: 2,
      hint: "Listen to the first sound of orange—vowel sounds pair with an so the words flow smoothly",
    },
    practice: {
      prompt:
        "You are holding ONE shiny red crayon right in your hand. Which sentence points to it cleanly?",
      choices: [
        "That red crayon in my hand is new.",
        "This red crayon in my hand is new.",
        "Those red crayon in my hand is new.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each naming phrase to the pointer word that fits sound, distance, or number.",
      pairs: [
        ["___ elephant (starts with vowel sound)", "an (before vowel sound)"],
        ["___ kite (starts with consonant sound)", "a (before consonant sound)"],
        ["___ markers right here on my desk", "these (many near)"],
        ["___ clouds far up in the sky", "those (many far)"],
      ],
    },
    check: {
      prompt:
        "Which snack list uses 'a' and 'an' correctly before every food word?",
      choices: [
        "an apple, a peach, and an egg",
        "a apple, an peach, and a egg",
        "an peach, an banana, and a orange",
      ],
      correct: 0,
    },
    reteach:
      "Test 'a' and 'an' with your ears: say 'a umbrella'—notice how your voice bumps in the middle! Now say 'an umbrella'—the n acts like a smooth stepping-stone into the vowel sound. Next, stretch your arms out for distance: pull your hands close to your chest for 'this' (one) and 'these' (many), then point across the room for 'that' (one) and 'those' (many).",
    transfer: {
      setting: "Helping at the classroom art shelf",
      prompt:
        "You are pointing across the room toward a row of tall paintbrushes on the high counter. Which sentence points accurately to those far-away brushes?",
      choices: [
        "Please hand me this paintbrushes across the room.",
        "Please hand me those paintbrushes across the room.",
        "Please hand me that paintbrushes across the room.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        'Choose the sentence that uses BOTH "an" before a vowel sound and the right near pointer for one book in your lap.',
      choices: [
        "That book in my lap has a owl on the cover.",
        "These book in my lap has an owl on the cover.",
        "This book in my lap has an owl on the cover.",
      ],
      correct: 2,
      rubric: {
        what: "Uses a, an, the, this, that, these, and those accurately",
        notYet:
          "Uses 'a' before vowel sounds or mixes near/far and one/many pointer words.",
        partly:
          "Chooses 'a' vs. 'an' correctly on familiar nouns and uses 'this/that' with a distance gesture cue.",
        yes:
          "Consistently selects a/an by starting sound and this/that/these/those by number and distance.",
      },
    },
  },

  "ccss.writing.1.l.1i": {
    materials: "toy animal figure, cardboard tunnel, schedule cards, and preposition word tiles",
    teach:
      "Position and time words—called prepositions—tell readers exactly where something moves or when an event happens. You already know 'in' and 'on,' and first-grade writers also use richer words like 'toward,' 'during,' 'beyond,' 'between,' and 'through.' Saying 'The puppy trotted toward the gate' shows direction, 'during lunch' tells while lunch is happening, and 'beyond the fence' tells that something sits farther past the fence.",
    guided: {
      prompt:
        'A paper boat floats closer and closer to the wooden bridge. Which word completes the sentence? "The boat drifted ___ the bridge."',
      choices: [
        "toward",
        "during",
        "below",
      ],
      correct: 0,
      hint: "Look for the direction word that means moving closer to something",
    },
    practice: {
      prompt:
        'We read quietly while the afternoon rain falls outside. Which sentence uses "during" to tell WHEN we read?',
      choices: [
        "We read cozy books toward the rainstorm.",
        "We read cozy books during the rainstorm.",
        "We read cozy books beyond the rainstorm.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each position or time word to the picture clue it describes.",
      pairs: [
        ["Walking closer to the library door", "toward"],
        ["Listening quietly while storytime happens", "during"],
        ["A tall oak tree past the playground fence", "beyond"],
        ["A red bench sitting right in the middle of two swings", "between"],
      ],
    },
    check: {
      prompt:
        'Look at the trail map: the stream is farther past the big pine tree. Which sentence describes where the stream is?',
      choices: [
        "The stream flows during the big pine tree.",
        "The stream flows inside the big pine tree.",
        "The stream flows beyond the big pine tree.",
      ],
      correct: 2,
    },
    reteach:
      "Let's act out each word with a small toy fox and a shoebox! Walk the fox closer to the box—that is 'toward the box.' Tuck the fox farther past the box on the far side—that is 'beyond the box.' Now clap softly while I hum a short tune—you clapped 'during the song.' Acting or moving a figure makes every position word easy to picture before you write it.",
    transfer: {
      setting: "Giving directions on a school map",
      prompt:
        'A new student asks how to walk to the music room, which is past the gym. Which sentence uses a clear position word to help?',
      choices: [
        "Walk during the gym to find the music room.",
        "Walk between one door to find the music room.",
        "Walk beyond the gym to find the music room.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        'Choose the sentence that uses BOTH a direction word and a time word correctly.',
      choices: [
        "Birds flew beyond morning during the nest.",
        "We walked toward the garden during science time.",
        "We walked during the garden toward science time.",
      ],
      correct: 1,
      rubric: {
        what: "Uses prepositions such as toward, during, beyond, and between accurately",
        notYet:
          "Uses only basic words like in/on or selects a preposition that conflicts with the direction or time shown.",
        partly:
          "Acts out or matches prepositions like toward and during when given a concrete visual model.",
        yes:
          "Accurately chooses and applies prepositions including toward, during, beyond, and between in sentences.",
      },
    },
  },

  "ccss.writing.1.l.1j": {
    materials: "four-sentence-type cards (period, question mark, exclamation point), conjunction strips, and word tiles",
    teach:
      "Writers use four different kinds of sentences to share ideas clearly! A telling sentence shares a fact and ends with a period; an asking sentence asks a question and ends with a question mark; a command gives a polite direction and ends with a period; and an exclaiming sentence shows big excitement or surprise and ends with an exclamation point. We can also grow short sentences into compound sentences by hooking two complete ideas together with and, but, or so.",
    guided: {
      prompt:
        "You want to write an ASKING sentence to find out what game your partner wants to play. Which sentence asks a complete question?",
      choices: [
        "Play checkers with me right now.",
        "Which game would you like to play?",
        "What a fun checker game this is!",
      ],
      correct: 1,
      hint: "An asking sentence requests an answer and ends with a question mark",
    },
    practice: {
      prompt:
        "Which sentence is a polite COMMAND telling someone what action to take in the classroom?",
      choices: [
        "Did you put the scissors away?",
        "The green scissors are on the tray.",
        "Please place the scissors back in the bin.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each complete sentence into the kind of sentence it is.",
      pairs: [
        ["The library opens at nine.", "Telling sentence"],
        ["Where did my blue scarf go?", "Asking sentence"],
        ["Close the window gently.", "Commanding sentence"],
        ["Look at that giant rainbow!", "Exclaiming sentence"],
      ],
    },
    check: {
      prompt:
        'Stretch these two simple sentences into one complete compound sentence: "The bell rang. We lined up by the door."',
      choices: [
        "The bell rang, so we lined up by the door.",
        "The bell rang lined up by the door.",
        "Because the bell rang so.",
      ],
      correct: 0,
    },
    reteach:
      "Let's match each sentence kind to a hand sign! Put a calm flat palm down for a telling sentence (.), cup your hand by your ear for an asking sentence (?), point politely toward a task for a command (.), and raise both hands high for an exclaiming sentence (!). Then take two short telling sentences and snap them together with a joining word card—and, but, or so—to hear how your sentence stretches without losing a complete thought.",
    transfer: {
      setting: "Writing a classroom pet care poster",
      prompt:
        "You want to stretch a short sentence about feeding the class goldfish into a compound sentence. Which poster line combines two complete thoughts with 'and'?",
      choices: [
        "Give the fish one pinch of food, and turn off the tank light at night.",
        "Give the fish food and.",
        "One pinch of food and the tank light.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "You just spotted a baby turtle hatching on the nature video and want to write an EXCLAIMING sentence. Which complete sentence fits best?",
      choices: [
        "Is that a baby turtle in the sand?",
        "Watch the nature video quietly.",
        "That tiny turtle just popped out of its shell!",
      ],
      correct: 2,
      rubric: {
        what: "Produces telling, asking, commanding, exclaiming, and compound sentences",
        notYet:
          "Produces incomplete fragments or uses only one sentence type when prompted for asking, commanding, or exclaiming.",
        partly:
          "Produces complete simple sentences across types and joins two ideas with adult modeling.",
        yes:
          "Independently builds or selects all four sentence types and stretches simple sentences into compound sentences.",
      },
    },
  },

  "ccss.writing.1.l.2": {
    materials: "three-step editing checklist card, colored highlight strips, draft sentences, and pencils",
    stimulus: 'Student draft on the writing board: "my friend sam has a red kite. we fly it on sunday"',
    teach:
      "After we finish writing our ideas, we put on our editor glasses and check the whole piece from start to finish! Our Grade 1 writing-rules checklist has three quick stops: (1) check capitals at the start of every sentence and on special names like people and days of the week; (2) check stop marks at the end of every sentence and commas in dates or lists; and (3) check the spelling of pattern words and sight words we know. Fixing those slips turns a rough draft into clean writing everyone enjoys reading.",
    guided: {
      prompt:
        'Look at the first sentence on our writing board: "my friend sam has a red kite." Which two words need capital letters?',
      choices: [
        "friend and kite",
        "red and kite",
        "my and sam",
      ],
      correct: 2,
      hint: "Check the very first word of the sentence and the classmate's special name",
    },
    practice: {
      prompt:
        'Look at the second sentence on our writing board: "we fly it on sunday" Which editing plan follows every Grade 1 writing rule?',
      choices: [
        "Capitalize We and Sunday, and add a period at the end: We fly it on Sunday.",
        "Capitalize Sunday only and leave off the period: we fly it on Sunday",
        "Keep we and sunday lowercase and add a question mark: we fly it on sunday?",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each slip found in a student draft to the writing rule that fixes it.",
      pairs: [
        ['Wrote "monday" with a small m', "Capitalize days of the week"],
        ['Left off the dot at "The bus stopped"', "Add an end mark"],
        ['Wrote "sed" for "said"', "Fix a tricky word spelling"],
        ['Wrote "June 4 2026" without a mark', "Add a comma in the date"],
      ],
    },
    check: {
      prompt:
        'Read this short piece carefully: "Today is Friday. i packed a plum, a roll, and milk. My teacher said we can eat outside." Which single fix makes the whole piece right?',
      choices: [
        "Change Friday to friday",
        "Change the lowercase i to capital I",
        "Remove the period after outside",
      ],
      correct: 1,
    },
    reteach:
      "Trying to check every rule at once can feel like juggling, so let's read our piece three calm times with one job per pass! First pass: touch every sentence start, the word I, and every special name to check capitals. Second pass: touch the end of every sentence to make sure a period, question mark, or exclamation point is sitting there. Third pass: scan each word for spellings you know. One pass at a time catches slips gently and clearly.",
    transfer: {
      setting: "Editing a class thank-you note",
      prompt:
        'Before mailing a thank-you note to the librarian, you read this draft: "thank you for the frog book, ms. lee" Which editing fix makes the note ready to send?',
      choices: [
        "Capitalize Thank only, leaving ms. lee lowercase with no period",
        "Capitalize Thank, Ms., and Lee, and add a period at the end",
        "Leave thank lowercase, capitalize Ms. Lee, and add a question mark",
      ],
      correct: 1,
    },
    show: {
      prompt:
        'Edit this two-sentence draft all the way through: "on tuesday we went to the zoo. maya sed the seals were funny"',
      choices: [
        "On Tuesday we went to the zoo. Maya said the seals were funny.",
        "On tuesday we went to the zoo. Maya sed the seals were funny.",
        "on Tuesday we went to the zoo. maya said the seals were funny",
      ],
      correct: 0,
      rubric: {
        what: "Applies capitals, punctuation, and taught spelling across a whole piece",
        notYet:
          "Leaves multiple capitals, end marks, or taught spellings unedited even with a rules list nearby.",
        partly:
          "Spots and fixes at least one capital or end-mark slip with a checklist, missing spelling or name capitals.",
        yes:
          "Applies capitals, end punctuation, commas, and taught spellings across a multi-sentence draft and fixes slips.",
      },
    },
  },

  "ccss.writing.1.l.2c": {
    materials: "comma macaroni tiles or sticky-note commas, calendar strips, and three-item list cards",
    stimulus: 'Classroom calendar and picnic list: "May 14, 2026 — Bring apples, crackers, and napkins."',
    teach:
      "A comma is a small curved mark that sits low on the writing line and gives your reader a tiny breath! In Grade 1, commas do two important jobs. First, in a date, a comma sits right between the day number and the year—like May 14, 2026—so the two numbers do not smash into one huge number. Second, in a list of three or more single words, commas separate each item so they stay tidy—like apples, crackers, and napkins.",
    guided: {
      prompt:
        "You are writing today's date at the top of your journal page: October 9 2026. Where does the comma belong?",
      choices: [
        "Right after the day number: October 9, 2026",
        "Right after the month name: October, 9 2026",
        "At the very end after the year: October 9 2026,",
      ],
      correct: 0,
      hint: "Keep the day number and the year from bumping into each other",
    },
    practice: {
      prompt:
        "You packed three school supplies in your desk box: pencils, crayons, and glue. Which sentence puts commas in the list cleanly?",
      choices: [
        "I have pencils crayons, and glue.",
        "I have, pencils, crayons and, glue.",
        "I have pencils, crayons, and glue.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each draft to whether its comma is placed right or still needs a comma.",
      pairs: [
        ["March 12, 2026", "Comma placed right"],
        ["April 5 2026", "Needs a comma"],
        ["red, yellow, and blue", "Comma placed right"],
        ["cats dogs and fish", "Needs a comma"],
      ],
    },
    check: {
      prompt:
        'Look at the draft list sentence: "We saw lions zebras, and bears." Where is the missing comma?',
      choices: [
        "Right after We",
        "Right after lions",
        "Right after bears",
      ],
      correct: 1,
    },
    reteach:
      "Place three real objects in a row on your desk—a block, a spoon, and a cup—and put a tiny yellow comma tile right after each item before the next one. Read it aloud with a tiny pause at every comma: 'block (pause), spoon (pause), and cup.' Now lay out a month card, a number card, and a year card: tuck one comma tile between the two numbers so 14 and 2026 never turn into 142026!",
    transfer: {
      setting: "Writing a birthday invitation date and menu",
      prompt:
        "You are writing your party date (July 3 2026) on an invitation card. Which date has the comma in the exact right spot?",
      choices: [
        "July, 3 2026",
        "July 3, 2026",
        "July 3 20,26",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which journal entry puts commas in BOTH the date and the three-word list accurately?",
      choices: [
        "On June, 2 2026, we planted beans corn, and peas.",
        "On June 2 2026, we planted beans, corn and, peas.",
        "On June 2, 2026, we planted beans, corn, and peas.",
      ],
      correct: 2,
      rubric: {
        what: "Places commas accurately in dates and three-word lists",
        notYet:
          "Leaves commas out of dates and lists or inserts commas between unrelated words.",
        partly:
          "Places a comma accurately in either a date or a three-item list, needing a cue for the other.",
        yes:
          "Consistently places commas between day and year in dates and between single words in lists.",
      },
    },
  },

  "ccss.writing.1.l.2d": {
    materials: "word-family flip strips, heart-word sight cards, letter tiles, and whiteboards",
    teach:
      "Strong spellers use two smart tools: pattern power and heart-word memory! Many words follow reliable spelling patterns we already know—if you can spell 'hop,' you can swap the first letter to spell 'mop,' 'top,' and 'shop,' and you can tap every sound in CVC words like 'pig' or 'sun.' Other common words—like 'said,' 'they,' 'was,' and 'come'—have a tricky part that breaks the usual sound rule, so we learn that tricky part by heart.",
    guided: {
      prompt:
        'If you know how to spell "cake," which word uses the exact same -ake pattern for a yard tool?',
      choices: [
        "raik",
        "rake",
        "rak",
      ],
      correct: 1,
      hint: "Keep the ending letters a-k-e and swap only the beginning sound to r",
    },
    practice: {
      prompt:
        'Which sentence spells the common tricky word "said" AND the pattern word "ship" right?',
      choices: [
        'Mom said, "Look at that tall ship!"',
        'Mom sed, "Look at that tall sip!"',
        'Mom sayd, "Look at that tall shipe!"',
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each word into Pattern Word (follows sounds or a word family) or Tricky Heart Word.",
      pairs: [
        ["frog", "Pattern word"],
        ["said", "Tricky heart word"],
        ["chin", "Pattern word"],
        ["they", "Tricky heart word"],
      ],
    },
    check: {
      prompt:
        'Look at the draft sentence: "Thay wuz at the pond." Which version fixes BOTH tricky irregular words?',
      choices: [
        "They wuz at the pond.",
        "Thay was at the pond.",
        "They were at the pond.",
      ],
      correct: 2,
    },
    reteach:
      "Let's map a tricky word together with sound boxes! Say 'said': three sounds—/s/, /e/, /d/. Put s in the first box and d in the last box—those two play fair! Now draw a tiny heart above the middle box and write 'ai' inside it, because 'ai' is the special heart part that says /e/ in 'said.' For pattern words like 'flag' or 'shed,' tap one finger per sound and match each sound straight to its letter or digraph.",
    transfer: {
      setting: "Writing a speech bubble in a comic",
      prompt:
        'You are writing a comic panel where a puppy talks to a duck. Which speech bubble spells both the tricky word and the pattern words right?',
      choices: [
        "Come play with me in the mud!",
        "Kum play wif me in the mud!",
        "Cume play with me in the mub!",
      ],
      correct: 0,
    },
    show: {
      prompt:
        'Your teacher dictates: "They made a red sled." Which choice spells every pattern word and tricky word accurately?',
      choices: [
        "Thay mad a red sld.",
        "They made a red sled.",
        "They mayd a rad sled.",
      ],
      correct: 1,
      rubric: {
        what: "Spells taught pattern words and common irregular words accurately",
        notYet:
          "Leaves out key sounds in pattern words or writes common sight words without their taught spellings.",
        partly:
          "Spells regular CVC and word-family words accurately, with occasional slips on irregular heart words.",
        yes:
          "Accurately spells taught pattern words and high-frequency irregular words such as said, they, and come.",
      },
    },
  },

  "ccss.writing.1.l.2e": {
    materials: "sound-stretching elastic band, Elkonin sound boxes, alphabet sound chart, and letter tiles",
    teach:
      "What can you do when you want to write an exciting new word nobody has taught you yet—like 'dolphin,' 'pretzel,' or 'thunder'? Never get stuck or trade it for a boring word! Stretch the word out slowly like a rubber band, count each sound on your fingers from start to finish, and write a sensible letter or letter team for EVERY sound you hear. Even if the dictionary spells a tricky part differently later, showing every sound in order lets both you and your reader read your word back proudly.",
    guided: {
      prompt:
        'You want to write the untaught word "blanket" by stretching its sounds. Which attempt shows a sensible letter for every sound in order?',
      choices: [
        "bkt",
        "bln",
        "blankit",
      ],
      correct: 2,
      hint: "Stretch b-l-a-n-k-i-t and check that both syllables and the vowel sounds are represented",
    },
    practice: {
      prompt:
        'A first grader wants to write the word "tiger" in a jungle story and has not studied it yet. Which sound-based spelling shows EVERY sound in order so a reader can recognize it?',
      choices: [
        "tg",
        "tigr",
        "rtg",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each untaught word to the sound-spelling that shows every sound clearly in order.",
      pairs: [
        ["wagon", "wagin"],
        ["planet", "planit"],
        ["pumpkin", "pumkin"],
        ["dolphin", "dolfin"],
      ],
    },
    check: {
      prompt:
        'Look at three tries for the untaught word "rainbow": "rnbo," "ranbo," and "bwr." Which try represents the clearest sequence of sounds from beginning to end?',
      choices: [
        "ranbo",
        "rnbo",
        "bwr",
      ],
      correct: 0,
    },
    reteach:
      "Hold an imaginary rubber band between your hands and pull it wide as you say 'penguin'—/p/ /e/ /n/ /g/ /w/ /i/ /n/. Tap one box on your paper for each sound and pick a letter from the alphabet sound chart to sit in each box. When you finish, put your finger under your word and read it back aloud or with your communication device—if a partner can guess 'penguin' right away, your sound-spelling worked!",
    transfer: {
      setting: "Labeling a dinosaur museum picture",
      prompt:
        'You drew a fossil and want to spell "fossil" by its sounds without a word bank. Which attempt captures every sound in order?',
      choices: [
        "fsl",
        "fosul",
        "sfl",
      ],
      correct: 1,
    },
    show: {
      prompt:
        'You want to write the word "backpack" in your camping story by listening to its sounds. Which sound-based spelling includes every sound clearly in order?',
      choices: [
        "bpk",
        "bakpak",
        "kabpak",
      ],
      correct: 1,
      rubric: {
        what: "Uses sound-letter knowledge to spell untaught words phonetically and read them back",
        notYet:
          "Writes random letters or only the first sound of an untaught word, making it unclear when read back.",
        partly:
          "Records beginning and ending consonant sounds of untaught words, omitting several middle vowel sounds.",
        yes:
          "Represents every sound of an untaught word in order with sensible letters and reads the word back recognizably.",
      },
    },
  },

  "ccss.writing.1.w.2": {
    materials: "topic-fact-closure planning mat, informational picture books, and sentence strips",
    stimulus:
      'Class animal book draft: "Turtles are reptiles with hard shells. They pull their heads inside to stay safe. Some turtles swim in ponds. Turtles are amazing shelled animals."',
    teach:
      "Informative writing teaches your reader true facts about a real topic! Every strong Grade 1 informative piece has three clear parts. First, name your topic right at the beginning so your reader knows what they will learn about. Next, share at least two true facts that stick to that topic—not guesses or unrelated stories. Finally, close with a wrap-up sentence about your topic so the piece feels complete instead of stopping suddenly.",
    guided: {
      prompt:
        'Look at the class animal book draft about turtles. Which sentence names the topic at the start?',
      choices: [
        "Turtles are reptiles with hard shells.",
        "Some turtles swim in ponds.",
        "Turtles are amazing shelled animals.",
      ],
      correct: 0,
      hint: "Look at the very first sentence that introduces what the whole piece is teaching about",
    },
    practice: {
      prompt:
        'You are writing an informative piece about bees. You wrote: "Honeybees are helpful insects. They make sweet honey inside hives." Which sentence adds another TRUE FACT that stays on topic?',
      choices: [
        "My cousin has a bright yellow bicycle.",
        "Bees also carry pollen from flower to flower.",
        "I wish I could fly to the moon.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each sentence from an informative piece about frogs to the part it plays.",
      pairs: [
        ["Frogs are smooth amphibians that live near water.", "Names the topic"],
        ["Frogs catch bugs with their sticky tongues.", "Gives a fact"],
        ["Strong back legs help frogs leap far.", "Gives a fact"],
        ["That is why frogs are wonderful pond animals.", "Wraps up with closure"],
      ],
    },
    check: {
      prompt:
        'Read this draft about owls: "Owls are night birds. They have wide eyes to see in dim light. Soft feathers help them fly quietly." What is missing at the end?',
      choices: [
        "A made-up fairy tale character",
        "A second unrelated animal topic",
        "A closing sentence that wraps up the topic of owls",
      ],
      correct: 2,
    },
    reteach:
      "Picture your informative writing like a neat sandwich! The top slice of bread names your topic ('Apples grow on trees'). The tasty filling inside is your true facts ('Apples can be red, green, or yellow. Inside every apple are tiny dark seeds'). The bottom slice of bread is your closing sentence ('Apples are a crunchy fruit to learn about'). Without both slices and the filling, the sandwich falls apart—putting all three parts together teaches your reader clearly!",
    transfer: {
      setting: "Making a fact card for the science table",
      prompt:
        'Your class is making fact cards about magnets. Which closing sentence wraps up a card that taught how magnets attract iron and paper clips?',
      choices: [
        "Magnets are useful tools that pull special metals.",
        "My favorite lunch today was tomato soup.",
        "Once upon a time, a paper clip walked away.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which short informative piece has all three required parts: a named topic, at least two true facts on topic, and a closing sentence?",
      choices: [
        "Trains are cool. I saw a movie yesterday. The end.",
        "Firefighters help keep towns safe. They drive red trucks with ladders. They spray water to put out flames.",
        "Clouds float high in the sky. Raindrops fall when clouds grow heavy. Some clouds look puffy like cotton. Watching clouds teaches us about the weather.",
      ],
      correct: 2,
      rubric: {
        what: "Writes or assembles an informative piece with topic, facts, and closure",
        notYet:
          "Shares a single disconnected sentence or mixes off-topic stories without naming a clear topic.",
        partly:
          "Names a topic and gives one or two true facts, stopping without a closing sentence.",
        yes:
          "Names the topic clearly, shares at least two on-topic facts, and ends with a closing sentence about the topic.",
      },
    },
  },

  "ccss.writing.1.w.3": {
    materials: "beginning-middle-end storyboard, time-order word cards (first, next, then, finally), and story paper",
    stimulus:
      'Weekend story draft: "First, Maya put on her yellow boots. Next, she splashed in a wide rain puddle. Then she saw a tiny green frog hop past. At the end, Maya smiled and waved goodbye to the frog."',
    teach:
      "A narrative is a story that tells what happened in the exact order it unfolded! To help readers follow along from start to finish, we use time-order words like 'first,' 'next,' 'then,' and 'finally.' We also sprinkle in small details—like 'yellow boots' or 'a tiny green frog'—so our reader can picture each moment. Every story finishes with an ending sentence that wraps up how the event turned out.",
    guided: {
      prompt:
        'Look at Maya\'s weekend story draft. Which time-order words help show the order of events from start to finish?',
      choices: [
        "yellow, wide, and green",
        "First, Next, Then, and At the end",
        "boots, puddle, and frog",
      ],
      correct: 1,
      hint: "Find the signal words at the front of each sentence that tell what happened 1st, 2nd, 3rd, and last",
    },
    practice: {
      prompt:
        "Put these three story events in the true order they happened: (A) Then we frosted the cooled cupcakes. (B) First, we mixed flour and eggs in a bowl. (C) Next, we baked the batter in the oven.",
      choices: [
        "C, then A, then B",
        "A, then B, then C",
        "B, then C, then A",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each sentence from a park story to its spot in the story order.",
      pairs: [
        ["First, Leo climbed up the ladder of the slide.", "Beginning event"],
        ["Next, he zoomed down the shiny silver chute.", "Middle event"],
        ["Then his little sister cheered from the grass.", "Later event"],
        ["Finally, they giggled and ran back for one more turn.", "Story ending"],
      ],
    },
    check: {
      prompt:
        'Read this short story draft: "First, I opened my lunchbox. Next, I bit into my crunchy apple. Then I drank my cold milk." Which sentence adds a clear story ending?',
      choices: [
        "Finally, I packed my box away and felt ready for recess.",
        "Apples grow on orchards in the fall.",
        "First, I zipped my backpack before school.",
      ],
      correct: 0,
    },
    reteach:
      "Draw three quick comic boxes on your paper and place a time-word tile under each box: Box 1 gets 'First,' Box 2 gets 'Next,' and Box 3 gets 'Then' or 'Finally.' Touch Box 1 and tell what happened at the start with one fun detail. Slide your finger to Box 2 to tell what happened after that, then slide to Box 3 to tell how the moment wrapped up. Speaking or signing your story across the three boxes before writing keeps every event in order!",
    transfer: {
      setting: "Telling about a class field trip",
      prompt:
        'Your class visited a pumpkin patch. Which sentence adds a rich detail AND a time-order word for the middle of your story?',
      choices: [
        "Pumpkins are orange vegetables.",
        "Next, we climbed onto a bumpy hay wagon pulled by a green tractor.",
        "The wagon.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which short narrative tells two or more events in order, uses time-order words, includes details, and finishes with an ending?",
      choices: [
        "I have a red kite. Kites fly in wind. Blue sky.",
        "Finally, we went home. First, we lost the kite. Next, it was sunny.",
        "First, Dad and I unrolled the kite string on the windy hill. Next, the striped kite soared above the tall trees. Finally, we reeled it back in and cheered together.",
      ],
      correct: 2,
      rubric: {
        what: "Recounts two or more events in order with time-order words, details, and closure",
        notYet:
          "Lists unconnected moments out of sequence or omits time-order words and an ending.",
        partly:
          "Tells two events in order with 'first' and 'then,' adding minimal detail or ending abruptly.",
        yes:
          "Recounts two or more sequenced events with time-order words, vivid details, and clear closure.",
      },
    },
  },

  "ccss.writing.1.w.6": {
    materials: "classroom tablet or computer, simple writing app, picture gallery icons, and step checklist",
    teach:
      "A tablet or computer is a wonderful writing tool—just like paper and crayons, it helps us create and share our words! With adult guidance, you can type letters, tap digital word tiles, or speak into the microphone tool to put your sentences on the screen. Once your piece looks clear and you have added a title or illustration, we can save it, print it, or post it to our class sharing wall so classmates and families can read your published work.",
    guided: {
      prompt:
        "You just finished typing your two-sentence story about butterflies on a class tablet. Which step helps you keep your work safe before sharing it?",
      choices: [
        "Turn the tablet off without saving the file",
        "Delete the title so the page looks blank",
        "Tap Save with your teacher so your piece stays stored",
      ],
      correct: 2,
      hint: "Think about which button keeps your writing from vanishing when you close the app",
    },
    practice: {
      prompt:
        "Jada wants to write a class-book page on the tablet, and typing long words is tiring for her hands today. Which digital tool option helps Jada still put her own ideas on the page?",
      choices: [
        "Use speech-to-text microphone or tap digital word tiles with guidance",
        "Close the tablet and let a partner write a different topic instead",
        "Fill the whole page with random numbers",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each digital writing tool button to what it helps a young writer do.",
      pairs: [
        ["Keyboard or word tiles", "Put words onto the screen"],
        ["Microphone icon", "Speak sentences to turn voice into text"],
        ["Picture icon", "Add a drawing or photo to match the writing"],
        ["Save or Print button", "Keep or share the finished piece"],
      ],
    },
    check: {
      prompt:
        "You and your classmate Noah are publishing a digital page about frogs together. Which habit shows respectful teamwork on a shared tablet?",
      choices: [
        "Erase Noah's sentence while he is not looking",
        "Take turns typing or picking pictures, then read the finished page together",
        "Keep the tablet turned away so Noah cannot see the screen",
      ],
      correct: 1,
    },
    reteach:
      "Think of publishing on a device as four simple stations: (1) Create—type, tap word tiles, or speak your sentences; (2) Check—read your screen aloud with a grown-up to spot missing spaces or capitals; (3) Decorate—add a matching drawing or photo; and (4) Share—save, print, or post it to the class gallery to show a friend! Following one station at a time makes digital publishing smooth and joyful.",
    transfer: {
      setting: "Posting to the class family gallery",
      prompt:
        "Before your teacher posts your digital weather report to the class gallery for families to read, what is a smart final check?",
      choices: [
        "Read your title and sentences on screen to make sure they are complete and clear",
        "Change all the words into tiny pale dots",
        "Erase your name from the author line",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which sequence shows a first grader using digital tools from start to finish with adult guidance to make and publish a short piece?",
      choices: [
        "Open a game, tap random letters, and shut down the screen.",
        "Type or dictate a short piece, check it with an adult, save or print it, and share it with a classmate.",
        "Copy a blank white square and print five empty sheets.",
      ],
      correct: 1,
      rubric: {
        what: "Produces and publishes a short piece with digital tools and adult guidance",
        notYet:
          "Explores keys or buttons randomly without assembling words or saving a readable piece.",
        partly:
          "Produces a short digital draft with typing, tiles, or dictation, needing step-by-step adult help to save or share.",
        yes:
          "Produces a complete short piece using a digital tool and publishes or shares it with a classmate with guidance.",
      },
    },
  },

  "ccss.writing.1.w.7": {
    materials: "two or three simple how-to books on one topic, shared chart paper, sticky notes, and step number cards",
    stimulus:
      'Table research chart — Book A (Seed Book): "Press each bean seed one inch into damp soil." Book B (Garden Guide): "Set the cup on a sunny windowsill and water lightly."',
    teach:
      "When classmates team up to read several books on the same topic, we can pool our discoveries into one awesome class how-to guide! Look at our table research chart: Book A taught us how deep to plant a bean seed, and Book B taught us where to put the cup so it gets sunshine. Each partner brings a step, fact, or labeled picture from a book, and we always remember to tell which book gave us our information.",
    guided: {
      prompt:
        "Look at the table research chart. Which step came from Book B (Garden Guide)?",
      choices: [
        "Set the cup on a sunny windowsill and water lightly.",
        "Press each bean seed one inch into damp soil.",
        "Paint the windowsill dark blue before planting.",
      ],
      correct: 0,
      hint: "Check the quote right beside the label Book B (Garden Guide)",
    },
    practice: {
      prompt:
        'Your group is writing a shared how-to book called "How to Care for a Goldfish" using two library books. Which contribution helps the group piece most?',
      choices: [
        "Sharing a story about losing a shoe at the beach",
        "Adding a made-up step that goldfish eat chocolate cake",
        "Contributing a feeding step you found in Book 1 and naming that book",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each group research job to the example that fits it.",
      pairs: [
        ["Step from Seed Book", "Press the seed one inch into damp soil"],
        ["Step from Garden Guide", "Place the cup in a sunny window"],
        ["Matching illustration", "A labeled drawing showing a cup by the sun"],
        ["Telling the source", "Saying 'I learned this step from Garden Guide'"],
      ],
    },
    check: {
      prompt:
        'Your table read two how-to books about making paper airplanes. Sam adds Step 1 from "Fold and Fly," and you add Step 2 from "Easy Paper Flyers." Why is using BOTH books helpful?',
      choices: [
        "Because one book must be thrown away right away",
        "Because together the books give clear steps and helpful tips we might miss in just one book",
        "Because you never need to read any steps in order",
      ],
      correct: 1,
    },
    reteach:
      "Give each book on your table a colored sticky-note flag—say, a green flag on Book A and a yellow flag on Book B! When you find a useful how-to step in Book A, write or draw it on a green sticky note and stick it onto the group chart. That color flag makes it super easy to point right back to the exact book where your group found each step!",
    transfer: {
      setting: "Building a class recipe chart",
      prompt:
        'Your class is using two fruit-salad cookbooks to write one group recipe for snack day. What should you do when adding the step "Wash berries in cool water"?',
      choices: [
        "Place the step near the start of the group chart and tell which cookbook it came from",
        "Hide the step in your pocket without telling your partners",
        "Put the washing step after everyone already ate the fruit",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Look back at our Seed Book and Garden Guide chart. Which two-step group instruction combines BOTH sources in order and names where the steps came from?",
      choices: [
        "First, set the cup in the dark closet. We guessed this without opening any books.",
        "First, press each seed one inch into damp soil (from Seed Book). Next, set the cup on a sunny windowsill and water lightly (from Garden Guide).",
        "First, eat the bean seeds. Next, read a book about trucks.",
      ],
      correct: 1,
      rubric: {
        what: "Contributes a source-based step or fact to a shared how-to project and names its source",
        notYet:
          "Offers guesses unrelated to the shared books or cannot point to which book held the information.",
        partly:
          "Contributes an accurate step or picture from one book, needing a prompt to identify which book it came from.",
        yes:
          "Contributes an accurate step, fact, or illustration from shared sources to the group piece and identifies its source.",
      },
    },
  },

  "ccss.writing.1.w.8": {
    materials: "question cards, short fact cards from class books, personal memory web, and lined paper",
    stimulus:
      'Class question: "How do honeybees help flowers?" Fact card from library book: "Bees carry powdery yellow pollen from one blossom to another."',
    teach:
      "Writers are detectives who hunt for answers in two great places! Sometimes you can answer a question by remembering your own real-life experiences—like remembering what you wear on a snowy day. Other times, you can look inside a book, fact card, or class chart to find a true answer, and then write that fact down in your own words. Always reread the question first so your written answer matches exactly what was asked.",
    guided: {
      prompt:
        'Read the class question: "How do honeybees help flowers?" Using the fact card on our board, which sentence answers the question in a student\'s own words?',
      choices: [
        "Honeybees have fuzzy stripes on their backs.",
        "Honeybees help flowers by moving yellow pollen from flower to flower.",
        "I saw a ladybug climb a leaf at recess.",
      ],
      correct: 1,
      hint: "Match the question about how bees help flowers to the pollen fact on the card",
    },
    practice: {
      prompt:
        'Question: "What helps keep you dry when you walk to school in the rain?" Which written answer draws smoothly from personal experience?',
      choices: [
        "Wearing a raincoat and holding an umbrella keeps me dry.",
        "Elephants spray cool water with their long trunks.",
        "Rain clouds can look gray in the sky.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each question by whether you would best answer it from your own experience or from a provided science fact book.",
      pairs: [
        ["What do you do to get ready for bed?", "Recall your own experience"],
        ["What does a baby penguin eat in Antarctica?", "Gather from a provided source"],
        ["How do you help set the table at home?", "Recall your own experience"],
        ["How many legs does an octopus have?", "Gather from a provided source"],
      ],
    },
    check: {
      prompt:
        'Question: "Where do sea turtles lay their eggs?" Fact card: "Mother sea turtles dig nests in warm sandy beaches to lay their eggs." Which written sentence answers the question accurately?',
      choices: [
        "Sea turtles swim very far in the ocean.",
        "Turtles can be green or brown.",
        "Sea turtles lay their eggs in nests dug in warm beach sand.",
      ],
      correct: 2,
    },
    reteach:
      "Let's use the Question-Match Check! Put your finger on the question word first: 'Where' asks for a place, 'How' asks for a way something happens, and 'What' asks for a thing. Next, ask yourself: 'Have I lived this myself, or should I check our fact card?' Once you find the answer, cover the card for a second, say the answer in your own clear sentence, and write, type, or assemble your words.",
    transfer: {
      setting: "Answering a library wonder-wall question",
      prompt:
        'A classmate posted a Wonder Wall question: "How do woodpeckers get bugs out of tree bark?" The bird book says woodpeckers tap holes with strong beaks and pull bugs out with long sticky tongues. Which answer card fits the question?',
      choices: [
        "Woodpeckers live in leafy forests.",
        "Woodpeckers make loud noises in spring.",
        "Woodpeckers drill into bark with strong beaks and grab bugs with sticky tongues.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        'Question: "Why do bears eat extra food in the autumn?" Source card: "Bears eat berries and fish in fall so their bodies have enough energy for long winter sleep." Which sentence records the right answer in your own words?',
      choices: [
        "Bears eat extra food in fall to store up energy for sleeping all winter.",
        "Bears have thick brown fur and sharp claws.",
        "Autumn leaves turn bright red and orange on maple trees.",
      ],
      correct: 0,
      rubric: {
        what: "Answers a question in writing from personal experience or a provided source",
        notYet:
          "Writes a fact or story that does not match what the question asks.",
        partly:
          "Finds the relevant fact in a source or memory with support, needing help turning it into a written sentence.",
        yes:
          "Locates a matching answer from experience or a provided source and records it clearly in their own words.",
      },
    },
  },

  // =========================================================================
  // GRADE 2 WRITING (23 skills)
  // =========================================================================

  "aivo.writing.2.timed-legible-copy": {
    materials: "lined notebook paper, ruler line-tracker strip, pencils with comfortable grips, and board paragraph cards",
    stimulus:
      'Board paragraph to copy: "Our class planted marigolds beside the fence. Each morning we check the damp soil. Bright orange petals open in the warm sunlight."',
    teach:
      "Copying a whole paragraph neatly from start to finish takes calm, steady focus at your own pace. Many writers start off with crisp letters on line one, then feel their hand get tired near the end so the last words shrink or drift off the line. Using a bookmark or ruler under the board line keeps your eyes in the right spot, and pausing for a tiny two-breath hand stretch between sentences lets your final words look just as clean and readable as your very first word.",
    guided: {
      prompt:
        "Look at the marigold paragraph on our board. You just copied the first two sentences neatly and your fingers feel a little stiff before sentence three. Which steady habit keeps the last sentence readable?",
      choices: [
        "Take a brief hand-shake pause, reset your pencil grip, and copy sentence three at your steady pace",
        "Squeeze all the remaining words onto one cramped half-line without spaces",
        "Skip the middle words of sentence three so you can finish sooner",
      ],
      correct: 0,
      hint: "Give your hand a quick rest so your last line stays just as neat as your first",
    },
    practice: {
      prompt:
        "A second grader checks her copied paragraph from the first line to the last line. Which sign shows her handwriting stayed steady all the way to the end?",
      choices: [
        "The first line sits on the baseline, while the last line floats slantwise without word gaps",
        "Every line keeps even letter height, clear word spaces, and readable letters through the final period",
        "Only the first sentence has capital letters and spaces, while the last sentence runs together",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each paragraph-copying challenge to the practical strategy that keeps every word readable.",
      pairs: [
        ["Losing your place between sentences on the card", "Slide a ruler or bookmark strip under the current line"],
        ["Hand starting to feel tight halfway through", "Relax your fingers for a calm breath before the next sentence"],
        ["Last words shrinking too tiny to read", "Check that small and tall letters still touch the lines"],
        ["Forgetting a word while looking back and forth", "Hold a three-word chunk in your mind, write it, then check"],
      ],
    },
    check: {
      prompt:
        'Marcus copied the final sentence "Bright orange petals open in the warm sunlight." and noticed his last two words trailed downward and squished together. What is the best next step?',
      choices: [
        "Leave the squished words unreadable because the earlier lines looked nice",
        "Erase the entire paragraph all the way back to line one",
        "Gently erase only the squished ending words and rewrite them steadily on the line",
      ],
      correct: 2,
    },
    reteach:
      "Think of copying a paragraph like walking along stepping-stones across a creek: steady, balanced steps carry you safely to the far bank! Break the paragraph into calm chunks of three or four words—read a chunk, write it neatly on the line, glance up to check your spelling, and move your tracker strip down when a line ends. If using a keyboard or word-tile tool works better for your hands, keep the same steady chunk-and-check rhythm right through the final period.",
    transfer: {
      setting: "Copying a science observation note",
      prompt:
        "Your partner wrote a three-sentence rain-gauge update on the chart for everyone to record in their science notebooks. Which copying habit keeps your whole entry clear when you reread it next week?",
      choices: [
        "Copy one short phrase at a time, check spacing after each sentence, and keep the last line just as clear as the first",
        "Copy only the first sentence neatly and scribble shorthand letters for the last two lines",
        "Write without looking back at the chart once you copy the opening word",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare three notebooks after copying the marigold paragraph from start to finish. Which notebook meets the goal of keeping every word readable to the very end?",
      choices: [
        "Notebook A has neat handwriting on line one, faint scrawled letters on line two, and misses the last three words.",
        "Notebook B keeps consistent letter size, steady baseline alignment, and clear word spaces from 'Our' all the way to 'sunlight.'",
        "Notebook C copies every word accurately in the first sentence, then stacks the last two sentences on top of each other.",
      ],
      correct: 1,
      rubric: {
        what: "Copies a short paragraph steadily so every word stays readable through the end",
        notYet:
          "Handwriting trails off into unreadable shapes or drops words before reaching the end of the paragraph.",
        partly:
          "Copies the opening sentences legibly and maintains neatness to the end when reminded to pause and check spacing.",
        yes:
          "Copies a short paragraph in one sitting at a steady pace with consistent letter formation and readability to the last word.",
      },
    },
  },

  "aivo.writing.2.type-full-sentence": {
    materials: "student keyboard with left/right hand color stickers, Shift-key guide card, and punctuation key strip",
    teach:
      "Typing a full sentence smoothly uses BOTH hands working as a team! Let your left hand reach keys on the left side of the keyboard and your right hand reach keys on the right side, with a thumb ready over the space bar. To make the capital letter at the start of your sentence, press and hold the Shift key with one hand while tapping the letter with the other hand—then let go of Shift so the rest of the letters stay lowercase. Finish every sentence by finding and pressing the exact end-mark key: period, question mark, or exclamation point.",
    guided: {
      prompt:
        'You are typing the sentence "The puppy dug a hole." How do you make ONLY the first letter T uppercase using a keyboard?',
      choices: [
        "Tap Caps Lock and leave it glowing for the whole sentence",
        "Hold Shift while tapping T, then release Shift before typing h-e",
        "Tap the space bar twice before tapping lowercase t",
      ],
      correct: 1,
      hint: "Hold the Shift helper key just for that single capital letter, then let it go",
    },
    practice: {
      prompt:
        'You want to type the asking sentence "Where is my blue jacket?" Which key combo makes the question mark at the end of the sentence?',
      choices: [
        "Press the period key twice in a row",
        "Press the Enter key at the end of the word jacket",
        "Hold Shift and press the slash/question-mark key on the right side",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each typing task to the keyboard move that gets it done cleanly.",
      pairs: [
        ["Capitalize the first letter of a sentence", "Hold Shift + tap the letter"],
        ["Put one gap between two words", "Tap the space bar once"],
        ["End a telling sentence", "Tap the period key"],
        ["End an excited sentence with !", "Hold Shift + tap the 1 key"],
      ],
    },
    check: {
      prompt:
        'Look at three typed versions of "Can we paint today?" Which one uses Shift for the opening capital, clean spaces, and the right end-mark key?',
      choices: [
        "Capital C only with lowercase words and a question mark: Can we paint today?",
        "Caps Lock left on for every letter with a question mark: CAN WE PAINT TODAY?",
        "All lowercase letters ending with a period instead: can we paint today.",
      ],
      correct: 0,
    },
    reteach:
      "Imagine an invisible chalk line running right down the middle of the keyboard between G and H! Your left hand guards everything on the left side, and your right hand guards everything on the right side. When you need a capital letter on the left—like A or S—your right pinky holds the right Shift key! When you need a capital on the right—like M or P—your left pinky holds the left Shift key. That two-hand team keeps typing comfortable and clear.",
    transfer: {
      setting: "Typing a lunch survey question",
      prompt:
        'You are typing a class poll sentence on the computer: "Do you like crispy tacos?" Which sentence on screen shows both a Shift-key capital and the right end punctuation?',
      choices: [
        "do you like crispy tacos!",
        "Do you like crispy tacos?",
        "DO you like crispy tacos.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Your teacher asks you to type an exclaiming sentence telling a friend to watch a leaping frog. Which typed screen result uses Shift accurately for BOTH the opening capital and the exclamation point?",
      choices: [
        "All lowercase letters ending with the number 1: watch that frog leap1",
        "Caps Lock uppercase on every letter with an exclamation point: WATCH THAT FROG LEAP!",
        "Capital W with Shift, lowercase words, and Shift+1 exclamation point: Watch that frog leap!",
      ],
      correct: 2,
      rubric: {
        what: "Types a full sentence with both hands, Shift-key capital, spaces, and end punctuation",
        notYet:
          "Hunts with one finger while omitting Shift capitalization or leaving off the end-punctuation key.",
        partly:
          "Uses both hands to type the words and adds a period, needing a cue for Shift capitalization or ? / ! keys.",
        yes:
          "Types a complete sentence with two hands, holding Shift for the opening capital and pressing the matching end mark.",
      },
    },
  },

  "aivo.writing.2.write-dictated-sentences": {
    materials: "lined dictation paper without an alphabet strip, pencil or keyboard, and chunk-and-check cue card",
    teach:
      "Writing down a spoken sentence without copying from a board is a superpower called dictation! Start by listening carefully to the whole sentence from start to finish before your pencil moves. Next, quietly whisper the sentence back to yourself in two short chunks—like 'The little brown bear' and 'climbed the mossy log'—so your brain holds every word in order. Keep your letter sizes and word spaces even without looking at an alphabet model, then point under every word you wrote while rereading to check that nothing slipped away.",
    guided: {
      prompt:
        'Your teacher speaks this sentence aloud: "Two shiny beetles crawled across the wide leaf." What is the strongest first move before writing?',
      choices: [
        "Start writing guesses after hearing only the very first word",
        "Ask to copy from a neighbor's notebook instead of listening",
        "Listen to the whole sentence, repeat it in short word chunks, and then write each word in order",
      ],
      correct: 2,
      hint: "Hear the whole idea first and hold it in your mind in steady chunks",
    },
    practice: {
      prompt:
        'You hear the dictated sentence "Our class walked down to the pond." Which written line keeps all the words in order, even letter sizing, and neat spacing?',
      choices: [
        "Our class walked down to the pond.",
        "Ourclasswalked down pond.",
        "Our class down walked to the.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each step of writing a spoken sentence to why it helps your writing stay accurate.",
      pairs: [
        ["Listen until the speaker finishes", "You catch the complete meaning and end mark"],
        ["Repeat the sentence in two short chunks", "You hold every word in exact order"],
        ["Check letter heights as you write", "Small and tall letters stay consistent without a model"],
        ["Point and reread every written word", "You spot any skipped word or missing space"],
      ],
    },
    check: {
      prompt:
        'Your teacher dictated: "Ben carried a heavy basket of pears." You check your paper and read: "Ben carried a basket of pears." What did your reread check catch?',
      choices: [
        "The word pears was spelled with a capital letter",
        "The describing word heavy was accidentally skipped",
        "The sentence needs an extra period in the middle",
      ],
      correct: 1,
    },
    reteach:
      "Try tapping one finger on the table for each word as you repeat a spoken sentence! For 'Rain tapped softly on the roof,' tap six fingers—one for Rain, tapped, softly, on, the, roof. As you write, type, or assemble word tiles, count your finished words to be sure all six are standing in line with tidy spaces between them. That quick finger-count check catches skipped words right away.",
    transfer: {
      setting: "Writing down a homework reminder",
      prompt:
        'Your coach speaks a reminder aloud for you to record in your planner: "Bring clean sneakers on Thursday." Which planner entry captures the spoken reminder completely and neatly?',
      choices: [
        "Bring sneakers Thursday.",
        "Bringclean sneakers on Thursday",
        "Bring clean sneakers on Thursday.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        'Listen to the dictated sentence: "Six bright lanterns glowed beside the gate." Which completed entry matches every spoken word in order with proper capitalization, spacing, and end mark?',
      choices: [
        "Six bright lanterns glowed beside the gate.",
        "Six lanterns bright glowed beside gate.",
        "six brightlanterns glowed beside the gate",
      ],
      correct: 0,
      rubric: {
        what: "Writes, types, or assembles a dictated sentence legibly without a letter model",
        notYet:
          "Drops multiple dictated words or shows uneven letter sizing and crowded spacing across the line.",
        partly:
          "Records most dictated words legibly from memory, needing a reread cue to catch a skipped word or uneven gap.",
        yes:
          "Writes, types, or assembles dictated sentences in full order with steady letter size and spacing without a model.",
      },
    },
  },

  "ccss.writing.2.l.1": {
    materials: "sentence-expansion chart, colored grammar highlighters, and revision strips",
    stimulus:
      'Draft sentence on chart paper: "Yesterday three tiny mouses quietly creeped under the wooden bench."',
    teach:
      "As second-grade sentences grow longer and richer, all of our grammar tools need to stay steady together! Look at our chart-paper sentence: 'Yesterday three tiny mouses quietly creeped under the wooden bench.' Even when we add describing words and time words, we still check that special plurals use the right form ('mice,' not 'mouses'), special past verbs use the right form ('crept,' not 'creeped'), and adjectives and adverbs match the word they describe. Checking one grammar part at a time keeps big sentences smooth and strong.",
    guided: {
      prompt:
        'Look at the draft on our chart paper: "Yesterday three tiny mouses quietly creeped under the wooden bench." Which two grammar slips need fixing?',
      choices: [
        "Change mouses to mice and change creeped to crept",
        "Change wooden to woodenly and change bench to benchs",
        "Change Yesterday to Yesterdays and change tiny to tinily",
      ],
      correct: 0,
      hint: "Check the irregular plural for mouse and the irregular past-tense form of creep",
    },
    practice: {
      prompt:
        'Rearrange and fix this rough sentence so every grammar rule stays steady: "Two childs happy drew a big map yesterday."',
      choices: [
        "Yesterday two childs drew a big map happy.",
        "Yesterday two happy children drawed a big map.",
        "Yesterday two children happily drew a big map.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each grammar slip inside a growing sentence to the clean fix.",
      pairs: [
        ['"The gooses waddled past."', "Change gooses to geese"],
        ['"Maya telled a funny joke."', "Change telled to told"],
        ['"He painted careful."', "Change careful to carefully"],
        ['"We tied our shoes by ourselfs."', "Change ourselfs to ourselves"],
      ],
    },
    check: {
      prompt:
        "Which expanded sentence keeps its irregular plural, irregular past verb, AND describing word completely right?",
      choices: [
        "Before lunch, five playful deer bounded graceful across the meadow.",
        "Before lunch, five playful deer bounded gracefully across the meadow.",
        "Before lunch, five playful deers bounded gracefully across the meadow.",
      ],
      correct: 1,
    },
    reteach:
      "When a sentence grows long, use a three-color highlighter check! Underline naming words in blue to check tricky plurals like feet, teeth, and children. Underline action words in green to check tricky past verbs like sat, hid, and ran. Underline describers in yellow to check whether they describe a thing (adjective: 'a gentle pat') or an action (adverb: 'patted gently'). Checking by color keeps long sentences easy to polish!",
    transfer: {
      setting: "Polishing a class newsletter story",
      prompt:
        'A partner wrote this sentence for the class newsletter: "Last week the bright team winned the math puzzle quick." Which polished sentence fixes both grammar slips?',
      choices: [
        "Last week the bright team won the math puzzle quickly.",
        "Last week the brightly team won the math puzzle quick.",
        "Last week the bright team winned the math puzzle quickly.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        'Fix every grammar slip in this expanded draft: "At sunrise, four muddy foots stepped quiet onto the porch and hided behind the flowerpots."',
      choices: [
        "At sunrise, four muddy feet stepped quiet onto the porch and hid behind the flowerpots.",
        "At sunrise, four muddy foots stepped quietly onto the porch and hid behind the flowerpots.",
        "At sunrise, four muddy feet stepped quietly onto the porch and hid behind the flowerpots.",
      ],
      correct: 2,
      rubric: {
        what: "Maintains standard Grade 2 grammar across expanded and rearranged sentences",
        notYet:
          "Over-regularizes irregular plurals or past verbs and mixes adjectives with adverbs in longer sentences.",
        partly:
          "Fixes one grammar slip in an expanded draft while missing a second irregular form or adverb choice.",
        yes:
          "Produces and edits expanded or rearranged sentences keeping irregular plurals, irregular verbs, and describers accurate.",
      },
    },
  },

  "ccss.writing.2.l.1a": {
    materials: "group-photo sorting cards, collective noun word strips, and wildlife picture books",
    teach:
      "Sometimes one single naming word can stand for a whole crowd of people, animals, or things acting together—we call that a collective noun! Instead of saying 'many birds flying together,' a writer can say 'a flock of birds.' Instead of saying 'many fish swimming in one swirl,' we can say 'a school of fish.' Words like team, class, herd, pack, bunch, and swarm paint a sharper, livelier picture in just one word.",
    guided: {
      prompt:
        "You see a photograph of twenty bright yellow bananas all connected on one stem. Which collective noun names that whole group?",
      choices: [
        "a flock of bananas",
        "a bunch of bananas",
        "a team of bananas",
      ],
      correct: 1,
      hint: "Think about the group word we use for grapes or bananas growing together",
    },
    practice: {
      prompt:
        "Which sentence uses a collective noun accurately to name a group of cows grazing in a pasture?",
      choices: [
        "A herd of cows grazed beside the red barn.",
        "A school of cows grazed beside the red barn.",
        "A swarm of cows grazed beside the red barn.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each collective noun to the exact set of members it names.",
      pairs: [
        ["a flock", "birds flying south"],
        ["a school", "silver fish in a river"],
        ["a pack", "gray wolves on a snowy ridge"],
        ["a team", "soccer players wearing blue jerseys"],
      ],
    },
    check: {
      prompt:
        'Look at this nature note: "A buzzing ___ of honeybees zoomed near the clover patch." Which collective noun fits honeybees?',
      choices: [
        "litter",
        "class",
        "swarm",
      ],
      correct: 2,
    },
    reteach:
      "Draw a big circle on your whiteboard around five tiny stick-figure soccer players. Inside the circle are five players, yet the ONE circle holds a single 'team!' Now draw a circle around six little birds—the ONE circle is a 'flock.' A collective noun is the name of that big circle holding all the members together as one unit.",
    transfer: {
      setting: "Captioning an aquarium field-trip photo",
      prompt:
        "Your class took a photo of thirty tiny glowing fish darting together in the coral tank. Which caption uses the right collective noun?",
      choices: [
        "A herd of neon fish glided past the coral.",
        "A school of neon fish glided past the coral.",
        "A bunch of neon fish glided past the coral.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which pair of sentences uses TWO different collective nouns accurately for the groups described?",
      choices: [
        "A flock of geese landed on the lake, and our class watched quietly from the dock.",
        "A pack of geese landed on the lake, and our swarm watched quietly from the dock.",
        "A bunch of geese landed on the lake, and our herd watched quietly from the dock.",
      ],
      correct: 0,
      rubric: {
        what: "Uses collective nouns accurately to name groups of people, animals, or things",
        notYet:
          "Uses only 'many' or mismatches collective nouns to the groups they name.",
        partly:
          "Matches familiar collective nouns like team and class to pictures, needing support on animal group words.",
        yes:
          "Accurately matches and uses collective nouns such as group, team, flock, herd, and school in sentences.",
      },
    },
  },

  "ccss.writing.2.l.1b": {
    materials: "one-vs-many flip cards, irregular plural memory deck, and sentence editing strips",
    teach:
      "Most naming words turn from one to many just by adding -s or -es—like book to books or box to boxes. Yet a group of special irregular plurals breaks that rule by changing letters inside the word, changing their ending, or staying the exact same word! One foot becomes two feet, one tooth becomes many teeth, one mouse becomes three mice, one child becomes ten children, and one fish or one deer stays fish or deer when there are many. Knowing these special plurals keeps our writing sounding natural and sharp.",
    guided: {
      prompt:
        'Read this draft sentence: "The dentist checked all twenty of my clean tooths." Which correction uses the right irregular plural?',
      choices: [
        "Change tooths to toothes",
        "Change tooths to tooth",
        "Change tooths to teeth",
      ],
      correct: 2,
      hint: "Say 'one tooth, many ___' aloud and listen for the vowel change inside the word",
    },
    practice: {
      prompt:
        "Which sentence uses the irregular plural of 'mouse' AND 'foot' correctly?",
      choices: [
        "Two tiny mice scurried right past my muddy foots.",
        "Two tiny mice scurried right past my muddy feet.",
        "Two tiny mouses scurried right past my muddy feet.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each singular naming word to its true irregular plural form.",
      pairs: [
        ["one child", "many children"],
        ["one goose", "many geese"],
        ["one sheep", "many sheep"],
        ["one woman", "many women"],
      ],
    },
    check: {
      prompt:
        "Look at the sentence about a farm visit: 'Five woolly ___ stood near the wooden trough.' Which irregular plural stays the exact same word for one or many?",
      choices: [
        "sheep",
        "sheeps",
        "sheepes",
      ],
      correct: 0,
    },
    reteach:
      "Let's sort our irregular plural flip cards into three memorable teams! Team Vowel-Swapper changes the middle sound: foot to feet, tooth to teeth, goose to geese, man to men, mouse to mice. Team New-Ending adds a special tail: child to children, ox to oxen. Team Twin-Word never changes at all: one fish / four fish, one deer / four deer, one sheep / four sheep. Flipping each card and saying 'one ___, two ___' trains your ear fast!",
    transfer: {
      setting: "Writing a playground story",
      prompt:
        'Eli wrote in his recess story: "Eight happy childs jumped over the spinning rope." Which edited sentence fixes the irregular plural?',
      choices: [
        "Eight happy childes jumped over the spinning rope.",
        "Eight happy child jumped over the spinning rope.",
        "Eight happy children jumped over the spinning rope.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        'Choose the sentence that uses ALL THREE irregular plurals correctly for more than one deer, fish, and foot.',
      choices: [
        "Three deers dipped their feet beside seven silver fishes.",
        "Three deer dipped their feet beside seven silver fish.",
        "Three deer dipped their foots beside seven silver fish.",
      ],
      correct: 1,
      rubric: {
        what: "Forms and uses irregular plural nouns accurately and fixes over-regularized forms",
        notYet:
          "Adds -s to irregular nouns such as foots, childs, or mouses without recognizing the special plural form.",
        partly:
          "Forms common irregular plurals like feet and children accurately, occasionally adding -s to unchanged plurals like deer.",
        yes:
          "Accurately uses irregular plurals including feet, children, teeth, mice, and fish and repairs over-regularized slips.",
      },
    },
  },

  "ccss.writing.2.l.1c": {
    materials: "small hand mirror prop, boomerang arrow cards, and pronoun swap sentence strips",
    teach:
      "Reflexive pronouns are boomerang words—they fly out and point right back at the person doing the action! They always end in -self (for one person or thing: myself, yourself, himself, herself, itself) or -selves (for more than one: ourselves, yourselves, themselves). Use a reflexive pronoun when the doer and the receiver are the exact same person, like 'I tied my ribbon myself' or 'We built the fort ourselves.' When someone else does the action to you—like 'Grandma hugged me'—stick with a regular pronoun like me, him, or us!",
    guided: {
      prompt:
        'Read the sentence: "I folded this paper crane all by ___." Which reflexive pronoun points right back to I?',
      choices: [
        "myself",
        "ourselves",
        "himself",
      ],
      correct: 0,
      hint: "Match the -self word to the subject 'I' at the beginning of the sentence",
    },
    practice: {
      prompt:
        'Choose the sentence that picks correctly between "me" and "myself."',
      choices: [
        "Please pass the green marker to myself.",
        "Please pass the green marker to me.",
        "I handed the green marker to me yesterday myself.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each subject at the front of a sentence to the reflexive pronoun that bounces back to it.",
      pairs: [
        ["She poured lemonade for ___.", "herself"],
        ["We painted the scenery ___.", "ourselves"],
        ["They packed their lunches ___.", "themselves"],
        ["The kitten cleaned ___ with its paw.", "itself"],
      ],
    },
    check: {
      prompt:
        'Read the draft sentence: "Marco and Leo built the cardboard robot all by ___." Which reflexive pronoun matches Marco and Leo?',
      choices: [
        "herself",
        "myself",
        "themselves",
      ],
      correct: 2,
    },
    reteach:
      "Hold up a little paper mirror card beside the subject of your sentence! If the subject is 'Maya,' look in the mirror: the action bounces right back to Maya, so 'Maya taught herself to whistle' needs 'herself.' Now test 'Omar called ___ on the phone.' Omar is calling YOU, not bouncing back to Omar—so no mirror! Use 'Omar called me,' never 'myself.' Checking for the mirror bounce makes every reflexive pronoun clear.",
    transfer: {
      setting: "Writing a proud reflection journal",
      prompt:
        'After learning to ride a scooter without help, you and your twin write a note to Dad. Which sentence uses the right plural reflexive pronoun?',
      choices: [
        "We learned how to steer the scooters all by myself!",
        "We learned how to steer the scooters all by ourselves!",
        "We learned how to steer the scooters all by ourself!",
      ],
      correct: 1,
    },
    show: {
      prompt:
        'Look at these two blanks: "(1) Nadia checked the spelling ___. (2) Then she showed the story to ___." Which pair of pronouns fills blank 1 and blank 2 accurately?',
      choices: [
        "herself / me",
        "her / myself",
        "themselves / myself",
      ],
      correct: 0,
      rubric: {
        what: "Uses reflexive pronouns accurately and distinguishes them from personal pronouns",
        notYet:
          "Uses personal pronouns where reflexive forms belong or uses nonstandard forms like hisself/ourselfs.",
        partly:
          "Matches singular reflexive pronouns like myself and herself, needing support with plural -selves or me vs. myself.",
        yes:
          "Accurately uses singular and plural reflexive pronouns and chooses cleanly between personal and reflexive forms.",
      },
    },
  },

  "ccss.writing.2.l.1d": {
    materials: "now-and-yesterday verb pocket chart, irregular past verb tiles, and story editing cards",
    teach:
      "Most verbs show the past by adding -ed, like jumped or smiled. Yet some of the most useful action words in English are rule-breakers—irregular past-tense verbs! Instead of adding -ed, these verbs change their vowel or spelling: sit becomes sat, hide becomes hid, tell becomes told, run becomes ran, eat becomes ate, and go becomes went. Listening carefully as we read drafts aloud helps us catch slip-ups like 'sitted' or 'telled' and swap in the true irregular past verb.",
    guided: {
      prompt:
        'Look at the draft sentence: "Yesterday our class sitted on the rug and listened to a folktale." Which irregular past verb fixes "sitted"?',
      choices: [
        "sits",
        "sat",
        "sitteded",
      ],
      correct: 1,
      hint: "Say 'Today we sit; yesterday we ___' aloud to hear the rule-breaking past form",
    },
    practice: {
      prompt:
        'Fix BOTH irregular past verbs in this draft: "The chipmunk hided an acorn and runned up the oak tree."',
      choices: [
        "The chipmunk hide an acorn and run up the oak tree.",
        "The chipmunk hidded an acorn and ranned up the oak tree.",
        "The chipmunk hid an acorn and ran up the oak tree.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each present-time verb to its true irregular past-tense partner.",
      pairs: [
        ["Today I tell", "Yesterday I told"],
        ["Today I draw", "Yesterday I drew"],
        ["Today I go", "Yesterday I went"],
        ["Today I bring", "Yesterday I brought"],
      ],
    },
    check: {
      prompt:
        'Which sentence uses the irregular past tense of "eat" and "see" accurately?',
      choices: [
        "At the fair we ate warm pretzels and saw a shiny red Ferris wheel.",
        "At the fair we eated warm pretzels and seed a shiny red Ferris wheel.",
        "At the fair we aten warm pretzels and sawed a shiny red Ferris wheel.",
      ],
      correct: 0,
    },
    reteach:
      "Put two cards side by side: a bright sun card labeled 'Today' and a crescent moon card labeled 'Last Night.' Place a rule-breaker verb under the sun—'hide'—and jump your finger over to the moon as you say 'Last night I hid!' Try 'tell -> told,' 'make -> made,' and 'give -> gave.' Hearing the word inside a real 'Last night...' sentence helps your ear reject 'hided' or 'maked' right away.",
    transfer: {
      setting: "Writing a Monday morning weekend journal",
      prompt:
        'You want to write about Saturday at your cousin\'s house using the past tense of "go" and "make." Which journal entry gets both verbs right?',
      choices: [
        "On Saturday I goed to my cousin's house and maked paper boats.",
        "On Saturday I wented to my cousin's house and made paper boats.",
        "On Saturday I went to my cousin's house and made paper boats.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        'Read this rough diary sentence: "Grandpa telled us a riddle, and we catched fireflies after dusk." Which edited version fixes BOTH irregular past verbs?',
      choices: [
        "Grandpa told us a riddle, and we catched fireflies after dusk.",
        "Grandpa told us a riddle, and we caught fireflies after dusk.",
        "Grandpa tell us a riddle, and we caught fireflies after dusk.",
      ],
      correct: 1,
      rubric: {
        what: "Forms and uses irregular past-tense verbs accurately and repairs -ed slips",
        notYet:
          "Adds -ed to common irregular verbs such as sitted, hided, or goed across sentences.",
        partly:
          "Uses familiar irregular past verbs like went and ate accurately, with occasional slips on less frequent verbs like caught or drew.",
        yes:
          "Accurately uses common irregular past-tense verbs such as sat, hid, told, and caught and repairs over-regularized drafts.",
      },
    },
  },

  "ccss.writing.2.l.1e": {
    materials: "adjective-vs-adverb sorting board, arrow pointer strips, and paired word cards (quick/quickly, soft/softly)",
    teach:
      "Writers use two cousins to paint clear pictures: adjectives and adverbs! An adjective describes a naming word (a noun)—it tells what kind of thing, like 'a quick rabbit' or 'a gentle rain.' An adverb describes an action word (a verb)—it often ends in -ly and tells how, when, or where the action happens, like 'the rabbit hopped quickly' or 'the rain fell gently.' To pick the right word, draw an invisible arrow from your describer to the exact word it tells about: noun gets an adjective, action gets an adverb!",
    guided: {
      prompt:
        'Look at the sentence: "The turtle crawled ___ across the warm stone." Which word fits because it describes the ACTION crawled?',
      choices: [
        "slow",
        "slower stone",
        "slowly",
      ],
      correct: 2,
      hint: "Check which word is being described—crawled is an action verb, not a naming word",
    },
    practice: {
      prompt:
        'In the sentence "A cheerful baker frosted the cake neatly," what word does "neatly" describe?',
      choices: [
        "It describes the action word frosted",
        "It describes the naming word baker",
        "It describes the naming word cake",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each underlined describer phrase to whether it uses an adjective (describes a noun) or an adverb (describes a verb).",
      pairs: [
        ["a careful painter", "Adjective (describes a thing or person)"],
        ["painted carefully", "Adverb (describes an action)"],
        ["a bright lantern", "Adjective (describes a thing or person)"],
        ["glowed brightly", "Adverb (describes an action)"],
      ],
    },
    check: {
      prompt:
        'Choose the sentence that uses BOTH an adjective for the noun AND an adverb for the verb.',
      choices: [
        "The quietly owl glided silent through the trees.",
        "The quiet owl glided silently through the trees.",
        "The quietly owl glided silently through the trees.",
      ],
      correct: 1,
    },
    reteach:
      "Use the Finger-Arrow Trick! Place your left finger on the blank and ask: 'Am I describing the THING or the ACTION?' Look at 'The ___ puppy barked.' That blank describes the puppy (a thing!), so pick the adjective 'loud.' Now look at 'The puppy barked ___.' That blank describes how it barked (an action!), so add -ly and pick the adverb 'loudly.' Pointing to the target word every time makes the choice crystal clear.",
    transfer: {
      setting: "Giving clear instructions in art class",
      prompt:
        'Your art sign reminds classmates how to fold origami paper: "Press each crease ___ with your thumb." Which word fits because it tells HOW to press?',
      choices: [
        "firmly",
        "firm",
        "firms",
      ],
      correct: 0,
    },
    show: {
      prompt:
        'Read both sentences: "(1) Mina is a ___ reader. (2) She reads every page ___." Which pair of words completes sentence 1 (describing reader) and sentence 2 (describing reads)?',
      choices: [
        "carefully / careful",
        "careful / careful",
        "careful / carefully",
      ],
      correct: 2,
      rubric: {
        what: "Selects between adjectives and adverbs based on whether a noun or verb is described",
        notYet:
          "Uses adjectives in adverb slots or adds -ly before nouns without checking which word is described.",
        partly:
          "Chooses the right -ly adverb after an action verb when cued to find the verb first.",
        yes:
          "Accurately chooses between adjective and adverb pairs and identifies the noun or verb each describer modifies.",
      },
    },
  },

  "ccss.writing.2.l.1f": {
    materials: "movable phrase strips, scissors and tape strips, conjunction cards, and sentence pocket chart",
    stimulus: 'Base sentence strip: "The puppy chased a ball."',
    teach:
      "Sentences are not glued in cement—writers can stretch them, rearrange their parts, combine two short ones, or split a long one while keeping the exact same clear meaning! Start with our base strip: 'The puppy chased a ball.' We can stretch it with who/what/where details: 'The speckled puppy chased a bouncy yellow ball across the grass.' We can also slide a when-or-where part to the front—'After breakfast, the puppy chased a ball'—or join two short sentences into one smooth compound sentence with and, but, or so.",
    guided: {
      prompt:
        'Look at our base sentence: "The puppy chased a ball." Which expanded sentence stretches the idea with vivid describing and where details while staying complete?',
      choices: [
        "The playful brown puppy chased a striped rubber ball across the sunny yard.",
        "Across the sunny yard and a striped rubber ball.",
        "Chased a bouncy ball across the yard yesterday.",
      ],
      correct: 0,
      hint: "Keep both the naming part (who) and the action part (did what) while adding helpful details",
    },
    practice: {
      prompt:
        'Rearrange this sentence by moving the time word to the front without losing its meaning: "Our class planted tulip bulbs yesterday."',
      choices: [
        "Planted yesterday our tulip bulbs class.",
        "Yesterday, our class tulip bulbs.",
        "Yesterday, our class planted tulip bulbs.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each sentence-reshaping move to the example that shows it.",
      pairs: [
        ["Stretch with describing details", "The boy watched the movie -> The curious boy watched a funny movie"],
        ["Rearrange a when-part to the front", "We baked pies on Sunday -> On Sunday, we baked pies"],
        ["Combine two short sentences", "Rain fell. We grabbed umbrellas -> Rain fell, so we grabbed umbrellas"],
        ["Split a compound sentence into two", "Mia drew a castle, and Sam colored it -> Mia drew a castle. Sam colored it"],
      ],
    },
    check: {
      prompt:
        'Split this compound sentence cleanly back into TWO complete simple sentences: "The wind blew hard, but the sturdy kite stayed up."',
      choices: [
        "The wind blew hard. But the sturdy kite.",
        "The wind blew hard. The sturdy kite stayed up.",
        "The wind blew. Hard the sturdy kite stayed up.",
      ],
      correct: 1,
    },
    reteach:
      "Cut a sentence on paper into colored puzzle strips: yellow for WHO ('The little frog'), green for DID WHAT ('leaped onto a lily pad'), and blue for WHEN ('this morning'). Try setting the blue strip at the end ('The little frog leaped onto a lily pad this morning'), then slide that exact blue strip to the front ('This morning, the little frog leaped onto a lily pad'). Both arrangements say the exact same true idea, and moving strips lets you hear which rhythm sounds freshest in your story!",
    transfer: {
      setting: "Revising a bumpy story paragraph",
      prompt:
        'Your story has two choppy sentences side by side: "I forgot my mittens. My hands stayed warm inside my coat pockets." Which compound sentence combines them smoothly?',
      choices: [
        "I forgot my mittens, or my hands stayed warm inside my coat pockets.",
        "I forgot my mittens because stayed warm inside my coat pockets.",
        "I forgot my mittens, but my hands stayed warm inside my coat pockets.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        'Start with "The baker iced the cupcakes" and check all three choices. Which choice stretches the sentence AND puts a when-phrase at the front while keeping a complete sentence?',
      choices: [
        "Before the shop opened, the busy baker iced the warm vanilla cupcakes.",
        "Before the shop opened, the busy baker the warm vanilla cupcakes.",
        "Iced the warm vanilla cupcakes before the shop opened busy baker.",
      ],
      correct: 0,
      rubric: {
        what: "Expands, rearranges, combines, and splits sentences while preserving meaning and completeness",
        notYet:
          "Produces fragments or changes the core meaning when adding details or moving phrase order.",
        partly:
          "Expands a simple sentence with adjectives, needing modeling to rearrange phrase order or combine compounds.",
        yes:
          "Produces, expands, rearranges, combines, and splits complete simple and compound sentences accurately.",
      },
    },
  },

  "ccss.writing.2.l.2": {
    materials: "Grade 2 editing checklist bookmark, colored editing pencils, and sample student drafts",
    stimulus:
      'Student draft on editing board: "dear grandma, We cant wait to visit maple park on labor day! My sisters backpack is already packed."',
    teach:
      "In Grade 2, our editor's checklist levels up with awesome new conventions! When we edit a piece from top to bottom, we check for capitals on holidays (like Labor Day), geographic place names (like Maple Park or Texas), and brand or product names; we check for commas after friendly-letter greetings and closings; we check for apostrophes inside contractions (like can't) and singular possessives (like sister's); and we double-check tricky Grade 2 spellings. Taking a steady editing pass makes every reader smile!",
    guided: {
      prompt:
        'Look at the editing-board draft: "dear grandma, We cant wait to visit maple park on labor day!" Which set of special names needs capital letters?',
      choices: [
        "wait, visit, and park only",
        "Dear, Grandma, Maple Park, and Labor Day",
        "can't, wait, and on only",
      ],
      correct: 1,
      hint: "Look for the letter greeting, the family name, the geographic park name, and the holiday name",
    },
    practice: {
      prompt:
        'Look at the last two sentences on our editing board: "We cant wait to visit maple park on labor day! My sisters backpack is already packed." Which edited version fixes BOTH missing apostrophes and the special names?',
      choices: [
        "We can't wait to visit Maple Park on Labor Day! My sister's backpack is already packed.",
        "We cant wait to visit Maple park on labor Day! My sisters' backpack is already packed.",
        "We can't wait to visit maple park on Labor Day! My sisters backpack is already packed.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each Grade 2 editing find to the rule that fixes it.",
      pairs: [
        ['Wrote "thanksgiving" lowercase', "Capitalize holiday names"],
        ['Wrote "lake erie" lowercase', "Capitalize geographic names"],
        ['Wrote "didnt" without a mark', "Add an apostrophe in a contraction"],
        ['Wrote "Your friend" with no comma', "Add a comma after a letter closing"],
      ],
    },
    check: {
      prompt:
        'Read this postcard draft: "On friday we hiked near pine river and ate crunchy trail mix. We didnt see a moose." Which TWO fixes does this draft need?',
      choices: [
        "Lowercase On and remove the period after moose",
        "Add a comma after hiked and spell moose as moos",
        "Capitalize Friday and Pine River, and add an apostrophe to didn't",
      ],
      correct: 2,
    },
    reteach:
      "Use the four-finger Grade 2 Edit Check on any draft! Finger 1 (Capitals): scan for sentence starts, holidays, special places, and product names. Finger 2 (Commas): check dates, lists, and letter hellos and goodbyes. Finger 3 (Apostrophes): check short forms like don't and owner words like dog's. Finger 4 (Spelling): circle any word that looks bumpy and check a word wall or dictionary. Four calm stops catch almost every slip!",
    transfer: {
      setting: "Editing a class field-trip announcement",
      prompt:
        'Before hanging a hall flyer, you read: "Our class wont have art on memorial day because school is closed." Which editing fix repairs BOTH the contraction and the holiday name?',
      choices: [
        "Add the apostrophe in won't and capitalize both words of Memorial Day",
        "Keep wont without an apostrophe and capitalize only the word Memorial",
        "Add the apostrophe in won't, capitalize art, and leave memorial lowercase",
      ],
      correct: 0,
    },
    show: {
      prompt:
        'Mark and fix every Grade 2 convention slip in this short note: "dear coach patel, I wont miss practice at oak field on saturday. Thank you for lending me leos helmet."',
      choices: [
        "Dear Coach patel, I won't miss practice at Oak field on Saturday. Thank you for lending me Leos helmet.",
        "Dear Coach Patel, I won't miss practice at Oak Field on Saturday. Thank you for lending me Leo's helmet.",
        "Dear Coach Patel, I wont miss practice at Oak Field on saturday. Thank you for lending me Leo's helmet.",
      ],
      correct: 1,
      rubric: {
        what: "Edits drafts for Grade 2 capitals, apostrophes, letter commas, and taught spellings",
        notYet:
          "Overlooks holiday/geographic capitals and missing apostrophes even during a guided edit pass.",
        partly:
          "Finds and fixes one convention slip in a draft, missing a second holiday capital or apostrophe.",
        yes:
          "Independently identifies and fixes multiple Grade 2 convention slips across a multi-sentence draft.",
      },
    },
  },

  "ccss.writing.2.l.2b": {
    materials: "friendly letter template mat, sticky-note commas, envelopes, and greeting/closing strips",
    stimulus:
      'Friendly letter on class board:\n"Dear Uncle Marco,\nThank you for sending the butterfly book. I read every page!\nYour nephew,\nDevon"',
    teach:
      "Writing a friendly letter is like sending a paper hug in the mail! Every friendly letter begins with a greeting—like 'Dear Uncle Marco,' or 'Hello Maya,'—and ends with a warm closing right above your name—like 'Your friend,' or 'Love,' or 'Sincerely,'. Both the greeting and the closing ALWAYS get a comma right at the end so the reader takes a polite little pause before reading your message and before reading your signature.",
    guided: {
      prompt:
        "Look at Devon's letter on the class board. Where did Devon place the two letter commas?",
      choices: [
        "After Dear and after Your",
        "After the word butterfly and after the word Devon",
        "Right after the greeting (Dear Uncle Marco,) and right after the closing (Your nephew,)",
      ],
      correct: 2,
      hint: "Look at the end of the hello line and the end of the goodbye line right above Devon's name",
    },
    practice: {
      prompt:
        "You are starting a thank-you letter to Aunt Lin. Which greeting line places the capitals and comma right?",
      choices: [
        "Comma right after Dear with none at the end: Dear, Aunt Lin",
        "Capital Dear, Aunt, and Lin with a comma at the end: Dear Aunt Lin,",
        "Lowercase dear with no comma at the end: dear Aunt Lin",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each letter line into Greeting (starts the letter) or Closing (wraps up above your name), noting where each comma sits.",
      pairs: [
        ["Dear Grandma,", "Greeting with comma"],
        ["Your pal,", "Closing with comma"],
        ["Hello Coach Rivera,", "Greeting with comma"],
        ["With love,", "Closing with comma"],
      ],
    },
    check: {
      prompt:
        'Look at the end of Priya\'s letter:\n"Your friend\nPriya"\nWhat single punctuation mark is missing?',
      choices: [
        "A comma right after the word friend",
        "A comma right after the word Priya",
        "A question mark after the word Your",
      ],
      correct: 0,
    },
    reteach:
      "Picture a friendly letter as having a front door and a back door! The greeting ('Dear Sam,') is the front door—put a little doormat comma right at the end of the whole hello line before stepping into your message. The closing ('Your friend,') is the back door—put another doormat comma right at the end of the whole goodbye line before signing your name underneath. Two doors, two commas!",
    transfer: {
      setting: "Writing a get-well card for a classmate",
      prompt:
        "Your class is making cards for Owen while he rests at home. Which greeting and closing pair puts BOTH commas in the exact right places?",
      choices: [
        "Dear, Owen  /  Get well soon, Maya",
        "Dear Owen,  /  Your classmate,",
        "Dear Owen  /  Your, classmate",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Look at this unpunctuated letter frame: 'Dear Ms. Brooks  Thank you for teaching us the frog song!  Sincerely  Tariq'. Which version adds BOTH missing letter commas accurately?",
      choices: [
        "Dear, Ms. Brooks  /  Thank you for teaching us the frog song!  /  Sincerely  /  Tariq,",
        "Dear Ms. Brooks  /  Thank you for teaching us the frog song!  /  Sincerely,  /  Tariq",
        "Dear Ms. Brooks,  /  Thank you for teaching us the frog song!  /  Sincerely,  /  Tariq",
      ],
      correct: 2,
      rubric: {
        what: "Places commas accurately after the greeting and after the closing of a friendly letter",
        notYet:
          "Omits commas from letter greetings and closings or places the comma after the first word 'Dear'.",
        partly:
          "Places a comma accurately after either the greeting or the closing, missing the other.",
        yes:
          "Consistently places commas right after both the greeting and the closing in friendly letters.",
      },
    },
  },

  "ccss.writing.2.l.2c": {
    materials: "contraction bandage-strip cards, sticky-note apostrophes, and single-owner picture cards",
    teach:
      "An apostrophe looks like a tiny floating comma up near the top of letters, and it works TWO big jobs for Grade 2 writers! Job 1 is contractions: when two words squeeze together into a short form—like 'do not' becoming 'don't' or 'we will' becoming 'we'll'—the apostrophe sits in the exact spot where letters popped out! Job 2 is singular possessives: when ONE owner belongs to something—like 'the dog's bone' or 'Nadia's flute'—we add an apostrophe and s right onto the owner's name.",
    guided: {
      prompt:
        'You want to combine "can" and "not" into a short contraction. Where does the apostrophe sit to show the missing letters?',
      choices: [
        "can't (between n and t)",
        "ca'nt (between a and n)",
        "cant' (after the t)",
      ],
      correct: 0,
      hint: "Find the exact spot where the letters n and o popped out of 'can not'",
    },
    practice: {
      prompt:
        "One speckled puppy owns a red squeaky bone. Which phrase places the apostrophe right for a single owner?",
      choices: [
        "the puppys' bone",
        "the puppy's bone",
        "the puppie's bone",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each word or phrase to which apostrophe job it is doing.",
      pairs: [
        ["she's (from she is)", "Contraction (short form)"],
        ["the baker's apron", "Singular possessive (owner)"],
        ["we'll (from we will)", "Contraction (short form)"],
        ["Maya's scooter", "Singular possessive (owner)"],
      ],
    },
    check: {
      prompt:
        'Which sentence uses BOTH a contraction AND a singular possessive apostrophe correctly?',
      choices: [
        "I'm sure that is Omars' blue folder.",
        "Im' sure that is Omar's blue folder.",
        "I'm sure that is Omar's blue folder.",
      ],
      correct: 2,
    },
    reteach:
      "Let's do a little word surgery with paper strips! Write 'do not' on a strip, snip out the letter 'o' in 'not,' push the two sides together, and tape a tiny apostrophe band-aid right over the gap: don't! That reminds you the apostrophe NEVER floats randomly—it covers the missing letters! For an owner word, point to the single owner ('the cat'), stop right after the owner's full name, and add 's: the cat's whisker.",
    transfer: {
      setting: "Writing a classroom supply label",
      prompt:
        'You are labeling a jar of clay that belongs to one artist named Hana, and adding a note saying "Please do not open yet." Which label gets BOTH apostrophes right?',
      choices: [
        "Hanas' clay — Please don't open yet.",
        "Hana's clay — Please do'nt open yet.",
        "Hana's clay — Please don't open yet.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        'Turn "they are" into a contraction AND show that the yellow rain boots belong to one sister. Which sentence puts both apostrophes in the exact right spot?',
      choices: [
        "Theyre' standing beside my sisters' yellow rain boots.",
        "They're standing beside my sister's yellow rain boots.",
        "Theyr'e standing beside my sister's yellow rain boots.",
      ],
      correct: 1,
      rubric: {
        what: "Uses apostrophes accurately to form contractions and singular possessives",
        notYet:
          "Leaves apostrophes out of contractions and possessives or places the mark between the original words instead of over omitted letters.",
        partly:
          "Forms common contractions like can't and don't accurately, needing a check for possessive 's placement.",
        yes:
          "Forms contractions and singular possessives accurately, placing every apostrophe in its exact position.",
      },
    },
  },

  "ccss.writing.2.l.2d": {
    materials: "known-word pattern anchor chart, analogy bridge cards, magnetic letter tiles, and whiteboards",
    teach:
      "Clever second-grade spellers do not memorize every single word from scratch—they borrow spelling patterns from words they already know! Notice how spelling patterns work across word partners: if you know 'boy' uses oy at the end, you also learn that oi sits inside the middle of a syllable like 'boil' and 'coin.' If you know 'cage' uses ge for the /j/ sound after a long vowel, you learn that short-vowel words like 'badge' and 'bridge' use -dge. Borrowing a known pattern turns tricky new words into friendly puzzles!",
    guided: {
      prompt:
        'You already know how to spell "play" with ay at the end and "rain" with ai in the middle. Which spelling borrows the right pattern for the new word "trail"?',
      choices: [
        "trayl",
        "trail",
        "trale",
      ],
      correct: 1,
      hint: "Listen to where the long-a sound sits in trail—in the middle before l, just like rain",
    },
    practice: {
      prompt:
        'You know the short-vowel /j/ pattern in "badge" (-dge) and the long-vowel /j/ pattern in "cage" (-ge). Which new spelling follows the short-vowel pattern for a bridge over water?',
      choices: [
        "brige",
        "brij",
        "bridge",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each new Grade 2 word to the known word whose spelling pattern helps you spell it.",
      pairs: [
        ["coin (oi in the middle)", "Borrow from boil"],
        ["bright (-ight pattern)", "Borrow from light"],
        ["fudge (short vowel + -dge)", "Borrow from badge"],
        ["stray (ay at the end)", "Borrow from play"],
      ],
    },
    check: {
      prompt:
        'A student wants to spell the word "spoil" (meaning food went bad). Which thinking step borrows the right Grade 2 spelling rule?',
      choices: [
        "Hear the /oi/ sound in the middle before l, so borrow oi from boil to spell spoil",
        "Put oy in the middle because boy has oy at the end",
        "Leave out the vowel team and write spl",
      ],
      correct: 0,
    },
    reteach:
      "Let's build a Pattern Bridge on our desk! Put a word you know by heart on the left bank—like 'light'—and underline the pattern chunk '-ight.' Now drive a toy car across the bridge to the right bank to spell 'fright' or 'bright': keep '-ight' locked together and swap only the front blend! Try the same bridge with 'boy -> joy' (end of word) and 'boil -> soil' (middle of word). Spotting the chunk makes new words much easier.",
    transfer: {
      setting: "Spelling new words in a science report",
      prompt:
        'In your garden report, you want to spell "moist" to describe damp garden soil. Which known word gives you the exact vowel-team pattern for "moist"?',
      choices: [
        "Borrow the middle oi pattern from boil to spell moist",
        "Borrow the ending oy pattern from toy to spell moyst",
        "Borrow the double o from moon to spell moost",
      ],
      correct: 0,
    },
    show: {
      prompt:
        'Use known spelling patterns to spell BOTH new words in this sentence: a flat wooden shelf on a window ("ledge," like badge) and shiny coins ("coin," like boil). Which sentence gets both right?',
      choices: [
        "A silver coyn rested on the sunny window lege.",
        "A silver coin rested on the sunny window lege.",
        "A silver coin rested on the sunny window ledge.",
      ],
      correct: 2,
      rubric: {
        what: "Applies learned Grade 2 spelling patterns by analogy to spell new words",
        notYet:
          "Attempts new words letter by letter without connecting to taught patterns like oi/oy, ai/ay, -ight, or -dge.",
        partly:
          "Applies a known pattern to spell a new word when an adult names the anchor word first.",
        yes:
          "Independently borrows known spelling patterns to spell new words and explains which anchor pattern helped.",
      },
    },
  },

  "ccss.writing.2.l.2e": {
    materials: "beginning picture dictionary, personal spelling notebook, classroom word wall, and ABC guide strip",
    teach:
      "Even professional book authors look up words when they are unsure of a spelling! When you are drafting and a word looks a little funny—like 'elafant' or 'frend'—circle it lightly so you do not lose your great ideas, then use a reference tool during editing. You can check our classroom word wall by first letter, scan your personal spelling book, or use ABC order and guide words at the top of a beginning dictionary page to locate the exact spelling and compare it letter by letter with your draft.",
    guided: {
      prompt:
        'You circled "frend" in your draft and want to check it in a beginning dictionary. Which section and guide-word pair should you open to?',
      choices: [
        "Open to the A pages between apple and apron",
        "Open to the P pages between pear and pond",
        "Open to the F pages between frog and fry, or flip back to the fr- words between fox and frog",
      ],
      correct: 2,
      hint: "Use the first two letters f-r to narrow down the right alphabet page",
    },
    practice: {
      prompt:
        'In her story draft, Elena wrote "beutiful" and looked up "beautiful" in her beginning dictionary. What should she do right after finding the entry?',
      choices: [
        "Compare the dictionary letters one by one against her draft and add the missing letter a after e",
        "Close the dictionary without checking her draft because the words start the same way",
        "Replace beautiful with a totally unrelated word from another page",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each spelling lookup situation to the best reference move.",
      pairs: [
        ["Unsure of a word while drafting a fast story idea", "Circle the word and check it during editing"],
        ["Finding 'turtle' in a beginning dictionary", "Flip to the T section and look for tu- words"],
        ["Checking a common class sight word quickly", "Scan under its first letter on the classroom word wall"],
        ["Comparing 'wether' with the dictionary entry 'weather'", "Notice the ea team and update the draft"],
      ],
    },
    check: {
      prompt:
        'A dictionary page has guide words "camp" and "coat" at the top. Which word from your draft would you find on that exact page?',
      choices: [
        "cloud",
        "castle",
        "cupcake",
      ],
      correct: 1,
    },
    reteach:
      "Think of a dictionary's guide words at the top corners like two fence posts holding a yard! Every word alphabetically between the left fence post and the right fence post lives on that page. Say your word's first two letters—for 'giant,' say g-i. Open to G, check whether g-i comes after g-a and before g-o, spot 'giant,' run your finger letter by letter (g-i-a-n-t), and fix your draft cleanly!",
    transfer: {
      setting: "Editing a poster before open house",
      prompt:
        'You wrote "sqirrel" on your forest poster and want to verify the spelling in a picture dictionary. Where should you look and what letter do you fix?',
      choices: [
        "Look in the R section and change the first letter to r",
        "Look in the S section under sq-, find squirrel, and add the missing u after q",
        "Look in the Q section and remove the starting s",
      ],
      correct: 1,
    },
    show: {
      prompt:
        'During editing, Marco circled "Febuary" in his calendar report. He found the dictionary entry "February" between the guide words "feather" and "fence." Which action completes his spelling check?',
      choices: [
        "Leave Febuary as written since both versions start with Feb",
        "Erase the entire report and start a different month",
        "Compare letter by letter, spot the missing first r, and revise his draft to February",
      ],
      correct: 2,
      rubric: {
        what: "Uses beginning dictionaries, word walls, or spelling references to check and fix spellings",
        notYet:
          "Guesses randomly or leaves circled misspellings unverified without consulting a reference tool.",
        partly:
          "Locates the first-letter section in a word wall or dictionary, needing help comparing letters to fix the draft.",
        yes:
          "Locates words using ABC order or reference tools, compares spellings carefully, and corrects the draft.",
      },
    },
  },

  "ccss.writing.2.l.3": {
    materials: "audience hat cards (principal, classmate, family member), two-way message mat, and note strips",
    teach:
      "Just like we wear rain boots in a puddle and cozy slippers indoors, smart writers choose words that fit WHO they are talking or writing to and WHERE they are! If you invite the school principal to your class science fair, you use polite titles, complete sentences, and clear details. If you write a quick invitation to your best friend at lunch, you can use warmer, playful everyday words. Matching your language to the moment helps every reader feel welcomed and understand your message right away.",
    guided: {
      prompt:
        "You want to invite Principal Rivera to visit your class butterfly habitat. Which message matches that audience and setting best?",
      choices: [
        "Dear Principal Rivera, Our second-grade class would be honored if you could visit our butterfly habitat on Friday at ten o'clock.",
        "Yo Rivera, come check out our bugs whenever!",
        "Butterflies Friday ten maybe.",
      ],
      correct: 0,
      hint: "Choose the message with a respectful title, full polite sentence, and clear time details",
    },
    practice: {
      prompt:
        "Now you are handing a cheerful note to your best friend Tessa before recess to invite her to see the exact same butterflies. Which note fits talking to a close friend?",
      choices: [
        "To Whom It May Concern: Kindly report to Table Four for insect observation.",
        "Please submit a visitor form prior to approaching the butterfly enclosure.",
        "Hey Tessa! Want to peek at our butterflies right after recess?",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each writing moment to the message style that fits the audience best.",
      pairs: [
        ["Thank-you note to the town librarian", "Dear Ms. Chen, Thank you for helping our class find ocean books."],
        ["Quick note to a teammate before soccer", "Ready to pass the ball today, Sam?"],
        ["Announcement read over the school intercom", "Good morning, students. Please remember to bring your library books today."],
        ["Birthday card for a younger sibling", "Happy birthday! Let's eat tons of cake!"],
      ],
    },
    check: {
      prompt:
        'Look at this sentence written for a guest firefighter visiting school: "Sup dude, show us the hose!" Why does this message need a language adjustment?',
      choices: [
        "Because firefighters never use water hoses",
        "Because casual slang like 'Sup dude' does not match a polite welcome for an adult community guest",
        "Because sentences for guests must never ask questions",
      ],
      correct: 1,
    },
    reteach:
      "Before writing a single word, tap two quick checkpoints: WHO will read this, and WHERE will they read it? Picture putting on your 'Guest Welcome Hat' for principals, visitors, and formal letters—use polite greetings like 'Hello' or 'Dear,' full sentences, and respectful titles. Put on your 'Playground Buddy Hat' for notes to close friends—warm, friendly everyday words fit right in! Checking your audience hat first keeps every message spot-on.",
    transfer: {
      setting: "Asking a museum guide a question",
      prompt:
        "On a class museum trip, you want to ask the museum guide how old a mammoth fossil is. Which way of asking fits the setting best?",
      choices: [
        "Hey, how old is that giant bone thing?",
        "Excuse me, could you please tell us how old this mammoth fossil is?",
        "Tell me the fossil age right now!",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which pair accurately rewrites ONE message two ways—first for the school nurse and second for a classmate buddy—about borrowing an extra pencil?",
      choices: [
        "To Nurse Lin: 'Yo, toss me a pencil!' / To Buddy: 'Dear Sir, I request a graphite writing instrument.'",
        "To Nurse Lin: 'Pencil now.' / To Buddy: 'Pencil now.'",
        "To Nurse Lin: 'Excuse me, Ms. Lin, may I please borrow a pencil?' / To Buddy: 'Hey Noah, can I borrow a pencil for a minute?'",
      ],
      correct: 2,
      rubric: {
        what: "Adapts word choice and sentence style to fit the audience and setting",
        notYet:
          "Uses identical casual slang or clipped phrases regardless of whether addressing an adult guest or a close friend.",
        partly:
          "Recognizes when a sentence sounds too casual for an adult, needing support to reword it smoothly.",
        yes:
          "Restates messages accurately for different audiences and explains which clues show the language fits.",
      },
    },
  },

  "ccss.writing.2.l.3a": {
    materials: "formal-vs-casual sorting pockets, greeting cards, and school-scenario picture cards",
    teach:
      "English has two everyday gears—formal English and informal (casual) English—and both are useful when we know how they compare! Formal English uses polite greetings like 'Good morning, everyone,' full words like 'going to' instead of 'gonna,' respectful titles like 'Ms. Brooks,' and complete sentences. Informal English sounds relaxed and conversational—like 'Hey!' or 'Wanna play?'—and uses playful expressions and contractions. Comparing both helps us hear the exact clues that make words sound formal or casual.",
    guided: {
      prompt:
        'Compare these two greetings: (A) "Hello, everyone. Welcome to our reading showcase." and (B) "Hey guys! Glad you made it!" Which clues show that A is formal English?',
      choices: [
        "It uses slang and an exclamation point",
        "It uses the polite greeting 'Hello, everyone' and a complete, measured welcome sentence",
        "It uses shortened words like 'Hey guys'",
      ],
      correct: 1,
      hint: "Look closely at the greeting phrase and complete wording in sentence A",
    },
    practice: {
      prompt:
        "Which sentence is written in INFORMAL (casual) English that you might hear at recess with friends?",
      choices: [
        "Wanna race over to the swings before the bell?",
        "Would you care to walk toward the playground swings?",
        "Please accompany me to the outdoor recreation area.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each greeting or sentence into Formal English or Informal (Casual) English.",
      pairs: [
        ["Good afternoon, Principal Carter.", "Formal English"],
        ["What's up, Maya?", "Informal English"],
        ["Thank you very much for inviting our class.", "Formal English"],
        ["Awesome job on that cool drawing!", "Informal English"],
      ],
    },
    check: {
      prompt:
        "Which word-choice swap changes an informal sentence into a more formal sentence for a school assembly speech?",
      choices: [
        'Changing "Good morning" to "Sup"',
        'Changing "Thank you" to "Later, folks"',
        'Changing "We\'re gonna show you some cool rocks" to "We are going to share several fascinating rocks with you"',
      ],
      correct: 2,
    },
    reteach:
      "Let's listen like detectives for three quick clues! Clue 1 (Greeting): 'Good morning' and 'Dear Mr. Lee' point to formal; 'Hey!' and 'Hiya!' point to casual. Clue 2 (Word shapes): full words like 'want to' and 'going to' feel formal, while shortened chat forms like 'wanna' and 'gonna' feel casual. Clue 3 (Setting): school assemblies, principal visits, and thank-you letters fit formal English, while recess chats and snack table jokes fit casual English. Neither style is bad—each shines in its own spot!",
    transfer: {
      setting: "Choosing lines for a school news broadcast",
      prompt:
        "You are hosting the morning announcements for the whole school. Which opening sentence uses formal English that fits a whole-school broadcast?",
      choices: [
        "Hey everybody, grab your snacks and listen up!",
        "Yo, Tuesday's weather is super wild!",
        "Good morning, Oakwood Elementary. Here is today's weather report.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which statement accurately compares formal English and informal English?",
      choices: [
        "Formal English uses polite titles, complete sentences, and standard wording for official settings, while informal English uses relaxed, everyday expressions for friends and casual moments.",
        "Formal English can never use periods, while informal English can only be written in all capital letters.",
        "Formal English is only for numbers, while informal English is only for stories about animals.",
      ],
      correct: 0,
      rubric: {
        what: "Compares formal and informal English and matches each style to its fitting setting",
        notYet:
          "Sorts formal and informal greetings unpredictably without noticing wording or setting clues.",
        partly:
          "Identifies clearly casual slang like 'Hey!' or 'wanna,' needing support to name what makes formal English sound formal.",
        yes:
          "Sorts formal and informal examples accurately, matches each to its setting, and names specific language clues.",
      },
    },
  },

  "ccss.writing.2.w.2": {
    materials: "topic-facts-definitions-conclusion planner, science glossary cards, and mentor paragraphs",
    stimulus:
      'Draft informational paragraph: "Desert cactuses are plants built for dry places. A spine is a sharp needle that helps protect the plant from hungry animals. Thick stems store rainwater inside for dry months. Because of these special parts, cactuses can thrive in the desert."',
    teach:
      "Second-grade informative writers do more than list quick facts—they teach like real experts by including clear definitions of important topic words! Look at our cactus paragraph: sentence one introduces the topic, sentence two defines a key topic word ('A spine is a sharp needle that helps protect the plant...'), sentence three develops the point with another true fact, and the last sentence wraps up with a strong conclusion that circles back to the topic. Explaining special words helps readers who are brand-new to your topic learn smoothly!",
    guided: {
      prompt:
        "Read the desert cactus paragraph on our board. Which sentence gives a DEFINITION of an important topic word?",
      choices: [
        "Desert cactuses are plants built for dry places.",
        "Because of these special parts, cactuses can thrive in the desert.",
        "A spine is a sharp needle that helps protect the plant from hungry animals.",
      ],
      correct: 2,
      hint: "Look for the sentence that explains what a special cactus word means using 'is a'",
    },
    practice: {
      prompt:
        'You are writing an informative piece about volcanoes. You introduced the topic and shared that hot melted rock rises inside Earth. Which sentence adds a helpful DEFINITION of a topic word?',
      choices: [
        "Volcanoes look huge in movies and cartoons.",
        "Lava is melted rock that flows out onto Earth's surface when a volcano erupts.",
        "Last summer my cousin climbed a tall grassy hill.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each sentence from an informative report on butterflies to the building block it provides.",
      pairs: [
        ["Butterflies go through amazing changes as they grow.", "Introduces the topic"],
        ["A chrysalis is a firm shell where a caterpillar transforms into a butterfly.", "Defines a topic word"],
        ["Adult butterflies sip sweet nectar through a curled tongue.", "Develops with a fact"],
        ["From tiny egg to winged flyer, every stage helps a butterfly survive.", "Concludes the piece"],
      ],
    },
    check: {
      prompt:
        'Read this draft about beaver ponds: "Beavers are skilled animal builders. They chew down branches with sharp front teeth. A lodge is a cozy dome home made of sticks and mud." Which concluding sentence wraps back to the topic smoothly?',
      choices: [
        "Thanks to their strong teeth and clever building, beavers create safe homes in streams.",
        "My class also likes learning about penguins and polar bears.",
        "Beavers have tails, and that is all I know.",
      ],
      correct: 0,
    },
    reteach:
      "Think of a Grade 2 informative piece like building a mini museum exhibit! (1) Put up the entrance sign—your opening sentence introducing the topic. (2) Set out two or three true fact plaques AND at least one 'Word Helper' plaque that defines a tricky topic word with 'A ___ is...' (like 'A habitat is the natural home where an animal lives'). (3) Hang an exit banner—your concluding sentence reminding visitors of your big topic. Every reader leaves smarter!",
    transfer: {
      setting: "Writing a zoo animal placard",
      prompt:
        'Your class is making informative signs for the school wildlife showcase. You want to define the word "nocturnal" in your owl report. Which sentence defines it accurately inside an informative paragraph?',
      choices: [
        "Nocturnal is a fun spelling word with nine letters.",
        "Nocturnal means an animal is awake and active at night while resting during the day.",
        "Owls are nocturnal, and I think they look really neat at night.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which short informative paragraph includes ALL four Grade 2 elements: a topic introduction, a true fact, a definition of a topic word, and a concluding sentence?",
      choices: [
        "Sharks swim in oceans. Sharks are scary in cartoons. Sometimes they jump. Sharks live in water.",
        "Bees buzz loudly. Flowers smell nice. Honey tastes sweet on toast. I eat toast every morning.",
        "Earthworms are quiet helpers underground. A tunnel is a narrow pathway worms dig through soil as they crawl. Those pathways let air and rainwater reach plant roots. Without busy earthworms, garden soil would not stay nearly as healthy.",
      ],
      correct: 2,
      rubric: {
        what: "Writes an informative piece introducing a topic, using facts and definitions, and concluding cleanly",
        notYet:
          "Lists brief remarks without introducing the topic, defining a topic word, or closing the piece.",
        partly:
          "Introduces a topic and provides accurate facts, omitting either a clear word definition or a concluding wrap-up.",
        yes:
          "Introduces a topic clearly, develops it with accurate facts and at least one topic-word definition, and concludes smoothly.",
      },
    },
  },

  "ccss.writing.2.w.3": {
    materials: "story-arc map (beginning, middle, end), action-thought-feeling color tabs, and transition word bank",
    stimulus:
      'Student story draft: "Before the talent show, my hands felt chilly and I wondered if I would forget my poem. Next, I stepped onto the wooden stage and took a slow breath. As I spoke each line, my friends beamed from the front row. Afterward, I felt proud that I had stayed brave."',
    teach:
      "Grade 2 storytellers zoom inside one special event and bring it to life with THREE kinds of details: actions (what the characters did), thoughts (what the narrator wondered or decided inside their head), and feelings (how their body or heart felt)! Look at our talent-show draft: we feel the chilly nervous hands, hear the quiet thought ('I wondered if I would forget my poem'), watch the brave actions on stage, and follow smooth time-order words ('Before,' 'Next,' 'As,' 'Afterward') all the way to a heartfelt closing.",
    guided: {
      prompt:
        "Read the talent-show story draft on our board. Which detail tells the narrator's inner THOUGHT?",
      choices: [
        "I wondered if I would forget my poem",
        "I stepped onto the wooden stage",
        "My friends beamed from the front row",
      ],
      correct: 0,
      hint: "Look for what happened silently inside the writer's mind before stepping onstage",
    },
    practice: {
      prompt:
        'A student wrote a bare beginning: "First, I got on the tall roller coaster. Then it went up." Which expanded version adds BOTH a feeling AND a thought to elaborate the moment?',
      choices: [
        "First, the roller coaster was painted red and had twelve metal seats.",
        "First, I buckled the lap bar with butterflies fluttering in my stomach and thought, 'Hold on tight—here we go!'",
        "First, we went to the amusement park, then we ate lunch, then we drove home.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each story detail into Action (what happened), Thought (inside the mind), or Feeling (emotion in heart or body).",
      pairs: [
        ["I scooped wet sand into the red bucket.", "Action detail"],
        ["I wondered if the ocean wave would knock our tower down.", "Thought detail"],
        ["My chest glowed with excitement as we placed the shell flag on top.", "Feeling detail"],
        ["Together we pressed flat pebbles along the castle doorway.", "Action detail"],
      ],
    },
    check: {
      prompt:
        'Read this story middle: "First, my puppy slipped out the open gate. Next, I raced down the sidewalk calling his name, feeling worried he might hide." Which sentence adds a satisfying story ending with closure?',
      choices: [
        "Puppies need fresh water and sturdy collars every day.",
        "Then I thought about what I wanted for dinner.",
        "Finally, I spotted his wagging tail beside our neighbor's rosebush, hugged him tightly, and sighed with relief.",
      ],
      correct: 2,
    },
    reteach:
      "Tap three spots on yourself while planning a story moment! Tap your hands for ACTIONS (what did you do?), tap your forehead for THOUGHTS (what did you say silently inside your head?), and tap your heart for FEELINGS (how did you feel—nervous, thrilled, relieved, proud?). Adding even one hand detail, one head detail, and one heart detail turns a plain list of events into a story readers remember!",
    transfer: {
      setting: "Writing a personal memory for a class book",
      prompt:
        "You are writing about the day you learned to swim across the shallow pool. Which draft weaves together time-order words, an action, a thought, a feeling, and a closing?",
      choices: [
        "At first, I gripped the pool edge and worried I might sink. Next, I kicked steadily and thought, 'Keep blowing bubbles!' When my fingers touched the far wall, I grinned with pride and could not wait to swim back again.",
        "Swimming pools have lanes and ladders. First, I swam. Next, I got out.",
        "I went to the pool on Saturday. It was sunny. My towel was green. The end.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        'Read this plain narrative draft: "First, I dropped my lunch tray. Next, Maya helped me pick it up. Then we sat down." Which elaborated rewrite best adds actions, thoughts, feelings, time-order words, and closure?',
      choices: [
        "Cafeteria trays are plastic. First I dropped one, and Maya helped me.",
        "First, my tray slipped and clattered onto the floor. My cheeks felt hot with embarrassment. Next, Maya knelt beside me and handed me my apple. I thought how kind a real friend is. Afterward, we laughed together over lunch and my bad moment turned bright.",
        "Afterward, I dropped my tray. First, we ate lunch. Next, Maya walked away.",
      ],
      correct: 1,
      rubric: {
        what: "Writes a sequenced narrative elaborated with actions, thoughts, feelings, time words, and closure",
        notYet:
          "Lists brief actions without sequence words, inner thoughts/feelings, or a closing sentence.",
        partly:
          "Tells an event in order with time words and actions, adding few thought or feeling details.",
        yes:
          "Elaborates an event in sequence using concrete actions, thoughts, feelings, time-order words, and clear closure.",
      },
    },
  },

  "ccss.writing.2.w.5": {
    materials: "two-pocket Revise-vs-Edit mat, sticky revision flaps, partner feedback stems, and editing checklists",
    stimulus: 'Draft before revision: "My dog is cool. He runs. I like pizza too. he chases my blue ball"',
    teach:
      "Great writing almost never happens on the very first try—it grows stronger in TWO different passes: revising and editing! When we REVISE, we work on our ideas and focus: we take out off-topic sentences, listen to a partner's or teacher's helpful questions, and add stronger details so our message shines. When we EDIT, we polish our conventions: capitals, end marks, commas, and spelling. Doing both passes turns a quick rough draft into writing you are proud to share!",
    guided: {
      prompt:
        'Look at the draft on our board: "My dog is cool. He runs. I like pizza too. he chases my blue ball" Which REVISION keeps the paragraph focused on the topic of the dog?',
      choices: [
        "Add three more sentences about pepperoni and cheese pizza",
        "Remove the off-topic sentence 'I like pizza too.' and add a vivid detail about how the dog runs",
        "Keep every sentence identical and only underline the word dog",
      ],
      correct: 1,
      hint: "Find the sentence that wandered away from the dog topic and strengthen the dog ideas",
    },
    practice: {
      prompt:
        "During peer feedback, Sam asks his partner Leo: 'What does your puppy look like when he chases the ball?' What makes Leo's response a true REVISION rather than only an edit?",
      choices: [
        "Adding a capital H at the beginning of a sentence",
        "Putting a missing period after the word ball",
        "Rewriting 'He runs' into 'His floppy brown ears bounce as he dashes across the grass'",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each writing improvement into Revising (strengthening ideas and topic focus) or Editing (fixing capitals, punctuation, and spelling).",
      pairs: [
        ["Cut out a sentence that wanders off the main topic", "Revising ideas"],
        ["Add a richer detail after a partner asks a question", "Revising ideas"],
        ["Change lowercase 'he' at a sentence start to 'He'", "Editing conventions"],
        ["Fix 'chases my blu bal' to 'chases my blue ball.'", "Editing conventions"],
      ],
    },
    check: {
      prompt:
        'Look back at our board draft: "My dog is cool. He runs. I like pizza too. he chases my blue ball" Which final version shows BOTH revising (focused stronger ideas) AND editing (fixed capitals and punctuation)?',
      choices: [
        "My playful dog loves the park. His paws fly across the grass as he chases my bouncing blue ball.",
        "My dog is cool. He runs. I like pizza too. He chases my blue ball.",
        "my playful dog loves the park his paws fly across the grass as he chases my blue ball",
      ],
      correct: 0,
    },
    reteach:
      "Remember the simple rhyme: 'Revise with your EARS for ideas; Edit with your EYES for fixes!' First, read your draft aloud to a partner or teacher—if a sentence wanders off topic or sounds thin, stick a revision flap on the page to cut or expand the idea. Once your ideas feel strong and focused, switch to your editor eyes to check every capital, stop mark, and spelling word. Separating those two jobs keeps your brain calm and clear!",
    transfer: {
      setting: "Conferencing with a writing partner",
      prompt:
        'Your partner reads your draft about baking cookies: "We baked cookies. My shoes are red. They smelled sweet" Which partner suggestion helps you BOTH revise and edit?',
      choices: [
        "Leave 'My shoes are red.' in the middle and erase the cookie sentences",
        "Take out the shoe sentence, add a detail about chocolate chips, and put a period after sweet",
        "Copy the same three sentences onto a larger sheet of paper unchanged",
      ],
      correct: 1,
    },
    show: {
      prompt:
        'Read this rough draft about a thunderstorm: "The storm was big. I have a soccer ball. thunder boomed and rain tapped the glass" Which version strengthens the ideas on topic AND fixes the convention slips?',
      choices: [
        "The storm was big. I have a soccer ball. Thunder boomed and rain tapped the glass.",
        "The storm rolled in with bright lightning. I have a soccer ball. thunder boomed and rain tapped the glass",
        "The summer storm rolled in with bright flashes of lightning. Loud thunder boomed while heavy rain tapped against our window glass.",
      ],
      correct: 2,
      rubric: {
        what: "Stays on topic and strengthens a draft through both revision of ideas and editing of conventions",
        notYet:
          "Makes no idea improvements or keeps off-topic sentences and convention slips unchanged after feedback.",
        partly:
          "Fixes capitals and end marks during editing but leaves ideas unexpanded or keeps an off-topic sentence.",
        yes:
          "Revises to strengthen ideas and topic focus after feedback and edits capitals, punctuation, and spelling.",
      },
    },
  },

  "ccss.writing.2.w.6": {
    materials: "classroom computer or tablet, shared digital slide or document template, layout checklist, and partner role cards",
    teach:
      "Publishing turns your edited draft into a finished digital piece built for real readers—classmates, families, or another grade! Using a computer or tablet with adult guidance, you can type, dictate, or arrange your clean text, give it a clear title and author line, pick easy-to-read font sizing, and pair it with a labeled drawing or photo. Second graders can also team up on ONE shared digital piece, where each partner adds a section or strengthens a caption so the finished book or slide shines together.",
    guided: {
      prompt:
        "You finished revising and editing your owl report on paper and now want to publish it on a class digital slide for families. Which layout choice makes it easiest for real readers to enjoy?",
      choices: [
        "Put tiny yellow words on a white background with no title or author name",
        "Pile all the sentences on top of the owl photograph so the words disappear",
        "Add a bold title, your author name, neatly spaced readable text, and a clear owl image beside it",
      ],
      correct: 2,
      hint: "Think about what helps a reader's eyes spot the title, read every word easily, and see the picture",
    },
    practice: {
      prompt:
        "Maya and Eli are co-authoring one shared digital book page about school gardens. Which teamwork plan lets BOTH partners genuinely contribute to the published piece?",
      choices: [
        "Maya types the planting steps, Eli adds the watering facts and captioned photo, and both review the finished page together",
        "Maya finishes the whole page alone while Eli watches without contributing an idea",
        "Both partners type totally different topics on the same slide without reading each other's words",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each step of digital publishing to how it helps real readers.",
      pairs: [
        ["Adding a clear title and author line", "Shows what the piece is about and who wrote it"],
        ["Choosing dark clear print with clean spacing", "Makes every sentence comfortable to read"],
        ["Inserting a captioned diagram or photo", "Helps readers picture the topic alongside the words"],
        ["Reviewing with a partner before posting or printing", "Catches layout overlaps or missing words"],
      ],
    },
    check: {
      prompt:
        "Before clicking Publish to the class digital showcase, Devon notices his title says 'My Story' and his last sentence runs off the edge of the slide. What should Devon do?",
      choices: [
        "Publish it anyway because readers can guess the cut-off words",
        "Give the piece a specific title like 'The Lost Kite' and resize or wrap the text box so every word shows cleanly",
        "Delete the entire slide and leave the showcase blank",
      ],
      correct: 1,
    },
    reteach:
      "Imagine walking into a bookstore and opening a brand-new book—what makes it look published? A clear cover title, the author's name, tidy pages with room between pictures and text, and zero cut-off words! Before saving or sharing your digital piece, play 'Real Reader Check': sit back a foot from the screen and ask, 'Can a visitor read my title, every sentence, and my picture caption easily?' Whether you type, dictate, or arrange text blocks with guidance, that final layout check makes your work shine.",
    transfer: {
      setting: "Creating a shared digital class cookbook",
      prompt:
        "You and a partner are making a digital page for the class healthy-snack cookbook. Your partner typed the ingredients list. What is the best next step for your part of the shared page?",
      choices: [
        "Erase your partner's ingredient list and replace it with a riddle",
        "Type or dictate the clear preparation steps underneath, add a snack picture, and check the page together",
        "Change the font to bright neon pink over a striped background",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which description shows a pair of second graders successfully moving from draft to published digital writing for real readers?",
      choices: [
        "They pasted an unedited rough draft with no spaces, no title, and forgot to save the file.",
        "One student typed a paragraph about trains while the other drew a separate cartoon that never got added.",
        "Working together with guidance, one partner entered the revised paragraphs, the other added headings and a captioned photo, and both checked readability before saving and sharing it with families.",
      ],
      correct: 2,
      rubric: {
        what: "Uses digital tools with guidance to publish readable finished writing, alone or with a partner",
        notYet:
          "Stops at raw text entry without organizing title, spacing, or saving a readable piece for readers.",
        partly:
          "Produces a clean digital page with adult prompts, needing support to coordinate additions with a partner.",
        yes:
          "Transforms a draft into a clear, well-formatted published digital piece and collaborates productively on shared parts.",
      },
    },
  },

  "ccss.writing.2.w.7": {
    materials: "two topic books, class science observation log, sticky note squares, and group report poster",
    stimulus:
      'Class bean-sprout log — Day 1: "Planted 4 seeds in damp cotton." Day 4: "Two pale roots poked out." Book note (Life of a Plant): "Roots grow downward first to drink water."',
    teach:
      "Researchers love working in teams—reading several books on one topic OR recording step-by-step science observations together to build a shared report! Look at our bean-sprout board: our class observation log tells what we saw with our own eyes on Day 1 and Day 4, while the book 'Life of a Plant' explains WHY those pale roots appeared first. When each teammate brings one accurate observation or book finding to the group report, the whole class teaches much more than any one book or note alone.",
    guided: {
      prompt:
        "Look at our bean-sprout board. How does the note from 'Life of a Plant' connect to what the class observed on Day 4?",
      choices: [
        "It explains that the pale roots seen on Day 4 grow downward first so the seed can drink water",
        "It proves the class planted marigold seeds instead of bean seeds",
        "It shows that seeds never need water or damp cotton",
      ],
      correct: 0,
      hint: "Compare what appeared on Day 4 with the fact recorded from the book",
    },
    practice: {
      prompt:
        "Your science group is keeping a shared weather-observation log for one week. Which entry records a clear, accurate observation for the group report?",
      choices: [
        "Tuesday felt boring and I wished recess lasted longer.",
        "I guess maybe snow will fall in July someday.",
        "Tuesday morning: gray clouds covered the sky and 1 centimeter of rain filled our gauge.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each contribution in a shared class report on frogs to its research source.",
      pairs: [
        ["Day 6 tank log: 'Tadpole grew tiny back legs.'", "Class science observation"],
        ["Pond Life book: 'Adult frogs breathe air with lungs.'", "Information from a topic book"],
        ["Labeled sketch showing gills turning into legs", "Recorded visual observation"],
        ["Frog Facts book: 'Frogs lay jelly-coated eggs in water.'", "Information from a topic book"],
      ],
    },
    check: {
      prompt:
        'Your team read three books about honeybees for a shared report. Partner 1 wrote about hives, and Partner 2 wrote about nectar. What should YOU add so the group report covers a fresh fact without repeating?',
      choices: [
        "Copy Partner 1's hive sentence word for word",
        "Add a new fact from Book 3 explaining how worker bees perform a waggle dance to share flower locations",
        "Write a made-up joke about a bumblebee riding a bus",
      ],
      correct: 1,
    },
    reteach:
      "Set up a big group chart with three labeled columns: 'What We Observed,' 'What Our Books Taught Us,' and 'Our Labeled Drawings.' When your team checks a classroom experiment—like melting ice cubes or sprouting beans—jot the day number and exactly what you see or measure in Column 1. When you read a matching fact in a library book, place a sticky note with the fact and book title in Column 2. Reading across the columns gives your team an instant organized report!",
    transfer: {
      setting: "Reporting on a classroom caterpillar habitat",
      prompt:
        "Your class watched caterpillars spin chrysalises over ten days and read two butterfly books. Which sentence blends BOTH a class observation and a book fact for your group report?",
      choices: [
        "On Day 8 our caterpillar hung in a J-shape, and our butterfly book explains this means it is ready to form its chrysalis.",
        "Caterpillars are green, and my backpack is green too.",
        "Our class did not look at the habitat, so we made up the days.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Look back at our bean-sprout log and book note. Which group-report paragraph pulls together the Day 1 log, Day 4 observation, and book finding accurately?",
      choices: [
        "We planted seeds and immediately picked tall green beans on Day 1 because plants skip growing roots.",
        "On Day 1 our class placed four bean seeds in damp cotton. By Day 4 we observed two pale roots poking out. According to Life of a Plant, roots grow downward first so the sprouting plant can drink water.",
        "Day 4 was sunny. Books are fun to read at the library. Cotton feels soft on your fingers.",
      ],
      correct: 1,
      rubric: {
        what: "Contributes accurate book findings or recorded observations to a shared research report",
        notYet:
          "Adds personal opinions or guesses unrelated to the shared books or recorded observations.",
        partly:
          "Records a single observation or book fact with support, needing guidance to connect it to teammates' findings.",
        yes:
          "Contributes accurate findings from books or recorded observations and integrates them into a shared group report.",
      },
    },
  },

  "ccss.writing.2.w.8": {
    materials: "research question strips, short nonfiction source cards, personal memory t-chart, and notebook paper",
    stimulus:
      'Research question: "How do beavers stay cozy in winter?" Source card: "Beavers pack mud and sticks to build thick lodges with underwater doors." Experience note: "At the nature center, I felt how tightly beaver twigs fit together."',
    teach:
      "By Grade 2, you can answer big research questions on your own by pulling together facts from TWO smart baskets: what you read in provided sources AND what you remember from your own real experiences! Look at our beaver board: the source card explains how thick mud-and-stick lodges have underwater doors, and the writer's nature-center memory confirms how tightly woven those walls feel. Putting only the on-target facts together in your own sentences gives your reader a clear, trustworthy answer.",
    guided: {
      prompt:
        'Look at the research question on our board: "How do beavers stay cozy in winter?" Which sentence pulls together the source card AND experience note in your own words?',
      choices: [
        "Beavers live in lakes and have flat tails for swimming.",
        "Beavers stay warm in winter inside thick mud-and-stick lodges whose twigs fit tightly together behind underwater doors.",
        "I went to the nature center on a school bus last April.",
      ],
      correct: 1,
      hint: "Combine the lodge-building facts from the source card with the tight-fitting walls from the memory note",
    },
    practice: {
      prompt:
        'Question: "How do rain gardens help a neighborhood after a big storm?" Source card: "Deep plant roots soak up extra rainwater so puddles do not flood sidewalks. Rain gardens also look pretty with purple flowers." Which fact directly answers the question?',
      choices: [
        "Deep plant roots in a rain garden soak up extra rainwater so sidewalks do not flood.",
        "Purple flowers are my grandmother's favorite color.",
        "Big storms sometimes bring booming thunder at night.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        'For the research question "How do bicycles help people travel safely?", sort each note into Helpful Fact (answers the question) or Off-Target Detail (does not answer the question).',
      pairs: [
        ["Source: Bike bells warn walkers when a rider approaches.", "Helpful fact for the question"],
        ["Memory: My helmet strap and bright reflectors keep me visible at dusk.", "Helpful fact for the question"],
        ["Source: The very first wooden bicycles had no pedals.", "Off-target detail"],
        ["Memory: My cousin painted lightning bolts on his blue bike frame.", "Off-target detail"],
      ],
    },
    check: {
      prompt:
        'Question: "How do firefighters protect themselves from heat and smoke?" Source card: "Firefighters wear thick heat-resistant coats and air masks." Experience note: "When a firefighter visited school, I saw how heavy the protective boots and visor were." Which written response combines BOTH sources clearly?',
      choices: [
        "Fire engines are painted bright red and have loud sirens.",
        "A firefighter visited our school gym on Wednesday afternoon.",
        "Firefighters stay safe from heat and smoke by wearing thick coats, air masks, heavy boots, and clear visors.",
      ],
      correct: 2,
    },
    reteach:
      "Fold a sheet of notebook paper down the middle like a bridge! On the left side write 'From the Source,' and on the right side write 'From My Experience.' Write the research question right across the top so you never lose sight of it. Drop one or two matching clues into each side, cross out anything that does not answer the top question, and then write two clean sentences in your own words that pull both sides together!",
    transfer: {
      setting: "Answering a community helper interview question",
      prompt:
        'Question: "How do postal carriers sort and deliver mail on rainy days?" Source card: "Carriers organize letters by street address inside waterproof pouches." Experience note: "I watched our mail carrier tuck envelopes safely under our covered porch." Which independent answer pulls both together?',
      choices: [
        "Postal carriers wear blue uniforms and drive white vans.",
        "Rain falls from dark clouds in spring and fall.",
        "Postal carriers sort mail by street address into waterproof pouches and tuck letters under covered porches to keep them dry.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        'Question: "How do sea otters eat shellfish with hard shells?" Source card: "Sea otters float on their backs and balance flat stones on their bellies to crack open clams." Experience note: "At the aquarium, I watched an otter tap a shell against a rock until it popped open." Which written answer synthesizes both sources in your own words?',
      choices: [
        "Sea otters float on their backs and tap hard shellfish against flat rocks resting on their bellies until the shells crack open.",
        "Sea otters have thick brown fur and live near kelp forests in cold ocean water.",
        "We bought postcards and ate sandwiches during our trip to the city aquarium.",
      ],
      correct: 0,
      rubric: {
        what: "Gathers on-target facts from sources and personal experience to write a clear answer independently",
        notYet:
          "Copies off-topic lines or writes an unrelated memory that does not address the research question.",
        partly:
          "Pulls a matching fact from either a source or personal experience, needing help combining both in their own words.",
        yes:
          "Independently gathers relevant facts from provided sources and personal experiences and records a clear answer in their own words.",
      },
    },
  },
};


