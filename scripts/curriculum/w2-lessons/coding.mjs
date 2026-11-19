/**
 * Wave 2 bespoke lesson source — Coding (Grade 3, 18 CSTA skills).
 *
 * Tutor: Pixel · Graphs: `k12w2-coding-k-8`, `coding-k12-depth`
 * Concrete Grade 3 computer science lessons covering program remixing, iterative
 * planning, attribution, team role handoffs, purpose comments, hardware/software
 * systems, safe troubleshooting, data claims and trial predictions, cultural
 * computing impacts, accessibility, diverse feedback, media permissions, network
 * packets, cybersecurity, variables, and systematic debugging.
 */

export const lessons = {
  // ─────────────────────── ALGORITHMS & PROGRAMMING ───────────────────────

  "csta.1b-ap-12": {
    materials:
      "printed block-code strips, a two-column remix storyboard, and colored sticky notes",
    teach:
      "Programmers often build new projects by borrowing a working block sequence from a starter library and adapting it to add a new feature. Look at our Pond Starter script: WHEN Space pressed -> change y by 20 -> pause -> change y by -20. Before copying those blocks into a new Space Rover game, trace what they do on their own: pressing Space lifts the sprite up 20 steps and brings it back down in a single hop. Next, insert a new block right after change y by 20—such as play beep sound—so running the rover shows both the borrowed hop and the added sound together.",
    guided: {
      prompt:
        "A starter library holds three short scripts: (A) WHEN clicked -> change y by 15 -> pause -> change y by -15; (B) WHEN clicked -> turn right 90; (C) WHEN clicked -> hide sprite. You want to borrow a sequence so a basketball bounces once when tapped. Which sequence fits best, and what will it do first?",
      choices: [
        "Script A, lifting the ball up 15 steps and dropping it back down",
        "Script B, rotating the basketball 90 degrees sideways across the gym floor",
        "Script C, removing the basketball completely from the stage until reset",
      ],
      correct: 0,
      hint: "Trace which script moves a sprite upward and then returns it to its starting height.",
    },
    practice: {
      prompt:
        "Maya copies WHEN Up Arrow pressed -> REPEAT 3 [change size by 10; change size by -10] from a pulsing heart starter into her Firefly Lantern project. She inserts change brightness by 15 inside the repeat loop right after change size by 10. What happens when she presses Up Arrow now?",
      choices: [
        "The lantern shrinks and keeps its dim brightness",
        "The lantern pulses three times while growing brighter on each cycle",
        "The lantern brightens once and skips the size blocks",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each remixed block change to the visible result it produces when the project runs.",
      pairs: [
        ["Copy REPEAT 4 [move right 20] into a fish sprite", "Borrows a steady horizontal swim"],
        ["Insert play bubble sound inside the swim loop", "Adds audio while keeping the swim"],
        ["Change REPEAT 4 to REPEAT 6 in the borrowed loop", "Extends how far the sprite travels"],
        ["Add switch costume to wave after the loop ends", "Shows a new pose once movement finishes"],
      ],
    },
    check: {
      prompt:
        "Devon borrows a cloud-drifting loop—REPEAT 4 [move right 25]—to make a storm cloud that both drifts across the sky and flashes lightning. He deletes the repeat loop and keeps only switch costume to lightning. Why does this remix miss the goal?",
      choices: [
        "The cloud sprite needs a darker outline drawn around its edges before switching costumes",
        "Deleting a loop block automatically erases every saved costume stored in the project editor",
        "Removing the loop lost the borrowed drifting motion instead of adding to it",
      ],
      correct: 2,
    },
    reteach:
      "Lay two paper block strips on your desk to see how remixing builds on working code. Clip a blue borrowed strip—WHEN clicked -> move right 30 -> move left 30—onto a fresh storyboard and trace the back-and-forth slide with your finger. Now snap a yellow feature strip—say 'Hello!'—right underneath the blue blocks without tearing them off. Tracing from top to bottom confirms the sprite keeps its borrowed wiggle and displays your new greeting.",
    transfer: {
      setting: "Remixing a class storybook",
      prompt:
        "Your teacher shares a comic-strip sequence: WHEN Right Arrow pressed -> next backdrop. You borrow it for an interactive butterfly life-cycle book and want each new page to also read its stage label aloud. Which remix keeps the original behavior and adds your new feature?",
      choices: [
        "Keep the backdrop block under Right Arrow and snap play stage audio beneath it",
        "Replace next backdrop with play stage audio on page one",
        "Detach the Right Arrow block so both commands sit unconnected",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A starter Firefly script reads: WHEN Green Flag clicked -> REPEAT 2 [show; pause; hide]. You borrow this script for a Lighthouse project where the beam should blink 4 times and sound a foghorn once after the blinking finishes. Which adapted program accomplishes both goals?",
      choices: [
        "WHEN Green Flag clicked -> play foghorn -> show, after deleting the borrowed repeat loop",
        "WHEN Green Flag clicked -> REPEAT 4 [show; pause; hide] -> play foghorn",
        "WHEN Green Flag clicked -> REPEAT 2 [play foghorn], after removing both show and hide",
      ],
      correct: 1,
      rubric: {
        what: "Borrowing a working block segment, predicting its behavior, and adapting it to add a new feature",
        notYet:
          "Copies an unrelated block sequence or deletes the borrowed behavior when attempting to insert the new feature.",
        partly:
          "Identifies a relevant reusable sequence and describes its original behavior, needing a cue to preserve it while adding the new block.",
        yes:
          "Selects a fitting starter sequence, accurately traces its borrowed behavior, and integrates the new feature so both run cleanly together.",
      },
    },
  },

  "csta.1b-ap-13": {
    materials:
      "storyboard planning sheets, peer-feedback symbol cards, and erasable markers",
    teach:
      "Strong programmers plan in loops—sketching an idea, testing it with a real user, and revising the plan based on what that person needs. Before snapping blocks for a math-fact card app, write two anchors on your storyboard: the user goal ('help a partner review multiplication facts') and an observable success check ('tapping Flip reveals the answer card'). Next, let a classmate try the draft using spoken words, pointing, or AAC feedback cards. If they mark 'Buttons sit too close together,' update the storyboard plan to widen the spacing, edit the code, and run another trial.",
    guided: {
      prompt:
        "Before coding a pet-feeding game for third graders, what should your team write on the planning sheet so anyone can verify whether version 1 works?",
      choices: [
        "Only the cartoon puppy's collar color",
        "A full catalog listing every motion and sound block inside the coding editor",
        "A clear user goal paired with an observable success condition",
      ],
      correct: 2,
      hint: "Think about what lets a tester tell with certainty whether the finished prototype met its purpose.",
    },
    practice: {
      prompt:
        "During a trial of your quiz storyboard, a peer selects the feedback card 'Directions disappear before I finish reading.' What is the strongest iterative next step before sharing the project?",
      choices: [
        "Revise the plan to add a Next button, edit the blocks, and retest",
        "Keep the screen auto-advancing without edits",
        "Discard the quiz plan and draw an unrelated maze",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each project action into the matching phase of an iterative user-centered plan.",
      pairs: [
        ["Write the user goal and success check on paper", "Before building"],
        ["Invite a classmate to try the prototype with choice cards", "During peer trial"],
        ["Record the obstacle the tester ran into", "During peer trial"],
        ["Adjust the layout sketch and update the blocks for trial 2", "After feedback"],
      ],
    },
    check: {
      prompt:
        "Compare two draft plans for a classroom weather-helper app. Plan 1 says: 'Make an awesome weather program.' Plan 2 says: 'User goal: pick clothes for recess; Success check: tapping Rainy displays a raincoat icon and short tip.' Why is Plan 2 more useful during testing?",
      choices: [
        "Plan 2 uses shorter words so all the sentences fit neatly inside one speech bubble",
        "Plan 2 states an observable check showing whether the app helped its user",
        "Plan 2 guarantees the team will never have to change or improve the program later",
      ],
      correct: 1,
    },
    reteach:
      "Think of planning software like sketching a board game before cutting out the playing cards. Follow four picture stations around a circle: Station 1 names who the game helps and how you will know it worked; Station 2 invites a classmate to try it using pointing, text, or AAC; Station 3 writes down one thing that felt tricky; Station 4 changes the sketch and code before running a fresh try.",
    transfer: {
      setting: "Planning a library book finder",
      prompt:
        "Third graders plan a tablet topic-finder to help first-grade buddies locate animal books. During a trial, a first grader points to the text-only buttons ('Mammals', 'Reptiles') and says they cannot read the long words. Which plan update responds directly to that user's need?",
      choices: [
        "Add five extra scientific category labels",
        "Move the tablet to a shelf reserved for older readers",
        "Pair animal pictures and read-aloud audio with each label, then retest",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Your team's trial log for a digital chore checklist reads: 'Tester liked the bright checkmarks, used switch scanning, and got stuck because both Save and Clear showed the same green circle icon.' Which revision updates the plan properly for trial 2?",
      choices: [
        "Give Save and Clear distinct icons and labels on the plan, edit, and retest",
        "Remove the bright checkmarks from the screen even though the tester said they worked clearly",
        "Keep both green circles identical and tape a separate paper reminder note beside the tablet",
      ],
      correct: 0,
      rubric: {
        what: "Using a goal-and-check plan, gathering accessible user feedback, and revising before another trial",
        notYet:
          "Skips defining a success condition or leaves recorded user obstacles unaddressed in the revised plan.",
        partly:
          "Records a peer's preference or obstacle during a trial and identifies a helpful fix with teacher prompting.",
        yes:
          "Establishes a clear user goal and success check, gathers accessible peer feedback, and revises both plan and program before retesting.",
      },
    },
  },

  "csta.1b-ap-14": {
    materials:
      "reuse-condition reference cards, a four-box credit panel mat, and project remix logs",
    teach:
      "When you remix someone else's code, artwork, or sound effects, observing intellectual property rights means checking the reuse conditions first and leaving a clear credit trail. A license card like CC-BY 4.0 permits both reuse and edits as long as you give attribution, whereas CC-BY-ND allows sharing only as-is without changes. Build an accessible Credit Panel on your project's closing screen with four labeled entries: Creator (who made it), Source (where you found it), License (what rules apply), and Changes Made (how you adapted it, such as 'changed jump height from 10 to 25').",
    guided: {
      prompt:
        "You remix a frog-hop block sequence tagged 'Creator: Leo Park | Source: ClassCode Library | License: CC-BY 4.0 (credit required; edits allowed)' by adding a splash sound. What belongs in your project's credit panel?",
      choices: [
        "Only your own name because you added a sound block",
        "Leo Park, ClassCode Library, CC-BY 4.0, and a note about the splash sound",
        "A general line reading 'Borrowed from a class computer'",
      ],
      correct: 1,
      hint: "Check all four attribution boxes: creator, source, license, and the change you made.",
    },
    practice: {
      prompt:
        "A classmate wants to trim the middle section out of a borrowed rainstorm audio track labeled 'CC-BY-ND 4.0 (Attribution required; No Derivatives—do not edit or remix)'. According to the supplied reuse conditions, what should the classmate do?",
      choices: [
        "Trim the middle section anyway as long as they type the creator's full name on screen",
        "Remove the CC-BY-ND label from the audio file so the edit restriction no longer applies",
        "Use the clip unedited with credit, or pick another track allowing edits",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each detail from a student's remix credit panel to the attribution field it fills.",
      pairs: [
        ["Nora Diaz", "Creator"],
        ["School Scratch Starter Hub", "Source"],
        ["CC-BY 4.0", "License"],
        ["Recolored sprite shell from green to blue", "Changes Made"],
      ],
    },
    check: {
      prompt:
        "A student submits a remixed maze game whose entire credit screen says: 'Thanks to the internet for the cool maze code and music!' What key information is missing from this credit trail?",
      choices: [
        "Specific creators, sources, license terms, and notes describing the changes made",
        "The model number of the classroom laptop used",
        "A count of how many times Green Flag was clicked",
      ],
      correct: 0,
    },
    reteach:
      "Picture a credit panel like the title page of a library book paired with a builder's sticky note. First check the permission badge to verify your planned edit is allowed—remember ND means no edits. Then fill in four clear boxes so any reader can trace the work back to its owner: Who created it, Where it came from, Which license allows reuse, and What you changed.",
    transfer: {
      setting: "Crediting a science animation",
      prompt:
        "You adapt a teacher-shared water-cycle script ('Creator: Ms. Alvarez | Source: Grade 3 STEM Studio | License: CC-BY 4.0') by translating the captions into Spanish and adding an evaporation arrow. How should your final slide attribute the work?",
      choices: [
        "List only the new Spanish vocabulary words",
        "Credit Ms. Alvarez, Grade 3 STEM Studio, CC-BY 4.0, and the Spanish/arrow edits",
        "Leave out the credit slide altogether because classroom animations are shown only to peers",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "You borrowed a tile-sliding script from 'Creator: Samira Patel | Source: OpenKidsCode | License: CC-BY 4.0' and adjusted the step distance from 20 to 40 for a larger grid. Which credit panel provides complete, honest attribution?",
      choices: [
        "'Tile-sliding code remixed by our team during science lab; free for anyone to copy.'",
        "'Original tile script by Samira Patel; no notes on the source, license, or grid edits.'",
        "'By Samira Patel, OpenKidsCode (CC-BY 4.0); changed step distance from 20 to 40.'",
      ],
      correct: 2,
      rubric: {
        what: "Checking reuse permissions and writing a complete credit panel for remixed program assets",
        notYet:
          "Uses an asset contrary to its stated edit limit or omits creator, source, license, and change notes from the credit panel.",
        partly:
          "Names the original creator on the credit panel and checks edit rules with reminder support for source or change details.",
        yes:
          "Verifies that planned modifications match the stated license and builds an accessible credit panel listing creator, source, license, and changes made.",
      },
    },
  },

  "csta.1b-ap-16": {
    materials:
      "accessible team role cards (Designer, Builder, Checker), shared project folder, and two-part handoff slips",
    teach:
      "Building software with classmates works smoothly when everyone tries different team jobs and leaves clean handoffs. With accessible role cards, Round 1 might have one student act as Designer (sketching screens on the shared board), another as Builder (snapping the code blocks), and a third as Checker (testing steps against the plan). When the team rotates roles for Round 2, each outgoing teammate places their completed work in the shared spot and shares a picture, text, or AAC handoff stating two things: what is ready right now and what still needs attention next.",
    guided: {
      prompt:
        "In Round 1, you worked as the Designer and sketched the three scenes of a robot-garden story on the shared storyboard. Before rotating to Checker for Round 2, what should you give the incoming Builder?",
      choices: [
        "The shared storyboard noting what is ready and which sprite still needs motion",
        "A blank sheet so the Builder starts over from scratch",
        "A short note naming only your favorite banner colors",
      ],
      correct: 0,
      hint: "A useful handoff places finished work where the team can see it and names both what is ready and what needs work next.",
    },
    practice: {
      prompt:
        "Eli finishes his shift as Checker on a counting app, marks two button bugs on a sticky note, and tucks the note inside his private desk folder before rotating to Builder. Why does this stall the team's next step?",
      choices: [
        "Because students who start as Checkers are not supposed to rotate into Builder jobs",
        "Because paper sticky notes cannot record button bugs found in a digital app",
        "Because the next teammate cannot see what passed or which bugs need fixing",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each collaborative coding task to the team role or handoff step that owns it.",
      pairs: [
        ["Sketch sprite paths and button positions on the shared board", "Designer"],
        ["Assemble event and loop blocks inside the coding workspace", "Builder"],
        ["Run test cases against the plan and mark mismatches", "Checker"],
        ["Leave a card listing what works and what needs attention next", "Role handoff"],
      ],
    },
    check: {
      prompt:
        "Priya is rotating from Builder to Designer and uses her AAC board to prepare a handoff for the next Builder. Which message gives her teammate the clearest next step?",
      choices: [
        "'My turn is done now; pick any script you want.'",
        "'Start button and Level 1 jump work; Level 2 flag still needs a win alert.'",
        "'I moved several costume blocks around the workspace during the first round today.'",
      ],
      correct: 1,
    },
    reteach:
      "Imagine a three-station mural where each artist trades jobs after one round: Sketching, Painting, and Inspecting. Trading roles lets every coder build confidence across planning, coding, and testing. Before stepping away from your station, leave your work on the shared table with a two-line handoff card: 'Ready now:' and 'Needs attention next:' so your teammate can pick up without guessing.",
    transfer: {
      setting: "Co-building a class quiz app",
      prompt:
        "On Monday, Jordan served as Checker and verified that Question 1's answer buttons worked. On Tuesday, the team rotates roles so Jordan becomes Designer for Question 2. Which task fits Jordan's new role?",
      choices: [
        "Sketch Question 2's layout, choices, and expected result on the shared board",
        "Keep testing Question 1 instead of switching roles",
        "Hide the shared planning board until coding ends",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A team building a digital recycling sorter is rotating jobs after Round 1. Which handoff card left in the shared folder clearly prepares the next teammate?",
      choices: [
        "'Still working on the recycling sorter project—please come find me after recess tomorrow.'",
        "'Several sprites might be ready or might still have bugs somewhere inside the code editor.'",
        "'Ready: paper and plastic bins sort cleanly. Next: add a click event to the glass bottle.'",
      ],
      correct: 2,
      rubric: {
        what: "Completing rotating team coding roles and leaving a clear shared handoff",
        notYet:
          "Keeps work unshared or passes along a handoff that leaves out what is ready and what still needs attention.",
        partly:
          "Completes a single assigned role and places the work in the shared area, needing a prompt to specify next steps when rotating.",
        yes:
          "Performs different design, building, or checking roles across rounds and delivers an accessible handoff naming both ready work and open tasks.",
      },
    },
  },

  "csta.1b-ap-17": {
    materials:
      "annotated code-comment cards, screen-demo checklists, and highlighter strips",
    teach:
      "Code tells a computer WHAT to do, while comments and demonstrations tell human readers WHY you made that design choice. Look at a rover script: REPEAT 4 [move 40; turn right 90]. Writing a comment that says 'Repeats 4 times' only copies the block text—anyone can already read that! A strong comment says: 'Repeats 4 turns so the rover traces a closed square fence around the garden.' During a screen demo using speech, annotated pictures, text, or AAC, connect your choice to the intended result and mention one improvement you made after testing.",
    guided: {
      prompt:
        "In an interactive butterfly story, you attach a comment to the block 'pause 2 counts' right after 'say Watch the chrysalis open!'. Which comment explains the purpose of your choice rather than just repeating the block?",
      choices: [
        "Makes the butterfly sprite pause for 2 counts",
        "Holds the caption visible so readers finish reading before the costume switches",
        "Yellow control block placed under the purple speech block",
      ],
      correct: 1,
      hint: "Look for the comment that finishes the thought 'I added this block so that...'",
    },
    practice: {
      prompt:
        "During a class demo of his weather dashboard, Liam points to an annotated screenshot and shares: 'At first the sun icon covered the temperature label, so I moved the sun to the top corner to keep the numbers readable.' What does Liam's explanation connect clearly?",
      choices: [
        "His layout change, the testing issue behind it, and the intended result",
        "Every menu button and mouse click he used while opening the coding website",
        "A prediction about how sunny the playground will feel during next week's recess",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each code comment by whether it explains the programmer's purpose (why) or merely repeats the block text.",
      pairs: [
        ["Resets score to 0 so each new game starts fair", "Explains purpose (why)"],
        ["Sets the score variable to zero", "Only repeats the block"],
        ["Bounces at the edge to keep the ball on the field", "Explains purpose (why)"],
        ["If touching edge, bounce", "Only repeats the block"],
      ],
    },
    check: {
      prompt:
        "A student attaches a comment to the conditional block: IF touching river -> go to start tile. Which comment best helps a classmate understand why that block is in the hiking game?",
      choices: [
        "Checks if touching river and goes to start tile",
        "Blue sensing block snapped inside the diamond slot of an orange conditional block",
        "Returns hikers to the trailhead whenever they step off the bridge into water",
      ],
      correct: 2,
    },
    reteach:
      "Imagine a family recipe with a pencil note in the margin: 'Chill the dough so it does not stick to the rolling pin.' The recipe line already tells you what to do; the margin note explains why it matters. Whenever you add a code comment or present your screen, skip repeating the block's exact words and instead explain the goal it serves and what testing taught you.",
    transfer: {
      setting: "Sharing at a family coding showcase",
      prompt:
        "At family showcase night, Ava uses annotated screenshots and her AAC device to walk visitors through her recycling sorter. Which explanation best describes a development choice?",
      choices: [
        "Reading every block name from top to bottom aloud",
        "Showing the larger bin icons and noting she enlarged them after peers missed taps",
        "Closing the running project screen to show the cover",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Look at the block 'set volume to 40%' inside a quiet classroom reading-station app. Which attached comment explains why the programmer chose that setting instead of restating the command?",
      choices: [
        "Keeps chime alerts gentle so nearby readers stay focused during quiet work",
        "Changes the app's audio volume setting directly to the number forty percent",
        "Purple sound block placed right beneath the green flag starting event block",
      ],
      correct: 0,
      rubric: {
        what: "Writing purpose-driven code comments and demonstrating how design choices connect to intended results",
        notYet:
          "Writes comments that only repeat the block wording or shows the running program without explaining why any choice was made.",
        partly:
          "Explains the intended purpose of one code choice during a demo or comment when given a 'so that...' sentence starter.",
        yes:
          "Adds purposeful comments explaining why key blocks are present and clearly connects design choices and test-driven revisions to intended results.",
      },
    },
  },

  // ────────────────────────── COMPUTING SYSTEMS ───────────────────────────

  "csta.1b-cs-01": {
    materials:
      "labeled tablet system diagrams, input/processor/storage/output cards, and movable tracing tokens",
    teach:
      "A computing device is a team of external parts on the outside and internal parts hidden inside the case. When you type a poem on a laptop and save it, follow the token path step by step: the keyboard (external input) sends key signals inward; the internal processor (CPU) follows instructions to turn those signals into letters; internal storage saves the poem file so it remains intact even when the laptop powers off; and the screen (external output) displays the words. Remember the key internal difference: the processor actively computes right now, while storage keeps saved files for later.",
    guided: {
      prompt:
        "You tap the camera button on a classroom tablet to snap a photo of a maple leaf so you can include it in tomorrow's science report. Which internal part keeps the photo saved even after the tablet is turned off tonight?",
      choices: [
        "The glass touchscreen on the front",
        "The speaker grill along the bottom edge",
        "The internal storage drive mounted inside the tablet",
      ],
      correct: 2,
      hint: "Distinguish the part that displays an image right now from the internal part that preserves saved files for later.",
    },
    practice: {
      prompt:
        "A student speaks a spelling word into a tablet microphone, the spelling app checks the letters, and a green checkmark appears on the display. Which sequence traces the device parts in order?",
      choices: [
        "Screen output -> internal storage drive -> microphone input",
        "Microphone input -> internal processor -> screen output",
        "Internal processor -> external headphone jack -> keyboard input",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each physical part on the tablet diagram to its role in the computing system.",
      pairs: [
        ["Touchscreen glass sensor", "External input"],
        ["Central processor chip (CPU)", "Internal processing"],
        ["Solid-state storage memory", "Internal storage"],
        ["Stereo speakers", "External output"],
      ],
    },
    check: {
      prompt:
        "During a diagram activity, a partner says, 'The processor and storage do the exact same job because both sit inside the computer case.' Which response accurately separates their roles?",
      choices: [
        "The processor runs instructions and computes, while storage saves files for later",
        "The processor saves overnight photos while storage reads keys",
        "Both internal parts stay paused whenever the external display screen is switched on",
      ],
      correct: 0,
    },
    reteach:
      "Set four labeled trays across your desk: Input, Processor, Storage, and Output. Move a paper token from tray to tray to watch a message travel through a device. External parts sit at the two ends—Input brings your taps or voice in, and Output shows or plays results back out. Inside the middle, the Processor acts like the active workbench doing calculations, while Storage acts like a filing cabinet keeping saved work safe.",
    transfer: {
      setting: "Using an adaptive switch tablet",
      prompt:
        "A classmate presses a large external switch plugged into a communication tablet. Inside, the processor matches that switch signal to a stored greeting, and the built-in speaker voices the greeting aloud. Which part acts as the external output in this path?",
      choices: [
        "The external switch button pressed",
        "The internal processor chip matching the signal to the phrase",
        "The built-in speaker voicing the greeting aloud",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "You type '14 + 28' on a laptop keyboard, the calculator displays '42' on screen, and you click Save to keep the note in your math folder. Which trace correctly distinguishes processing from storing?",
      choices: [
        "The keyboard computes 42, the screen saves the math note, and storage displays the digits",
        "The processor computes 42, the screen shows 42, and storage saves the file",
        "Internal storage adds 14 and 28 together while the processor keeps the math file saved",
      ],
      correct: 1,
      rubric: {
        what: "Labeling external and internal computing parts and tracing input, processing, storage, and output",
        notYet:
          "Mixes up external input and output parts or treats internal processing and storage as the same job.",
        partly:
          "Places external input and output parts accurately on a diagram and separates processing from storage with a guided token trace.",
        yes:
          "Labels external input/output and internal processor/storage accurately and independently traces how each part participates in a familiar task.",
      },
    },
  },

  "csta.1b-cs-02": {
    materials:
      "two-row hardware-and-software system boards, app instruction cards, and physical part tokens",
    teach:
      "Hardware and software must work as partners to get any computing job done. Hardware means the physical parts you can touch—microphone, processor chip, storage drive, touchscreen, and speaker. Software means the coded instructions inside an app telling those parts what to do and when. Trace recording a raindrop sound on a tablet: when you tap Record, the Voice App (software) instructs the microphone (hardware input) to capture sound and tells the storage drive (hardware) to save rain.wav; tapping Play directs the speaker (hardware output) to play it back.",
    guided: {
      prompt:
        "You drag a stylus across a tablet screen inside a painting app and a curved blue line appears. What part of that task does the painting software control?",
      choices: [
        "Reading touch locations and directing the display which pixels to turn blue",
        "Supplying the glass sheet and battery inside the case",
        "Holding the plastic stylus tip physically as you draw",
      ],
      correct: 0,
      hint: "Ask which part consists of coded rules and instructions rather than physical glass, plastic, or metal.",
    },
    practice: {
      prompt:
        "Your two-row model shows a word-processing app sending a 'Print Page 1' instruction across a cable. Which physical hardware component carries out the final output step of putting ink onto paper?",
      choices: [
        "The font-size menu coded inside the word processor",
        "The connected classroom printer",
        "The spell-check rules stored inside the writing app",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each card from a voice-memo model by whether it represents physical hardware or software instructions.",
      pairs: [
        ["Built-in tablet microphone", "Physical hardware"],
        ["Rule: 'When Play is tapped, read rain.wav'", "Software instruction"],
        ["Solid-state storage chip", "Physical hardware"],
        ["Rule: 'Show red dot while recording'", "Software instruction"],
      ],
    },
    check: {
      prompt:
        "A student builds a model of a tablet using only hardware cards—microphone, processor, storage, and speaker—and leaves out every software card. Why can the hardware cards alone not record and replay a science note?",
      choices: [
        "Because built-in tablet speakers only activate when an external printer is attached too",
        "Because microphones and storage drives cannot connect inside the same tablet case",
        "Because hardware needs software instructions to direct capture, saving, and playback",
      ],
      correct: 2,
    },
    reteach:
      "Think of computer hardware like musical instruments resting on a stage and software like the sheet music telling musicians which notes to play and when. Without instruments, sheet music makes no sound; without sheet music, instruments sit silent. In a camera task, the Camera app (software) directs the physical lens sensor (hardware input) to grab light and commands storage (hardware) to keep the picture file.",
    transfer: {
      setting: "Scanning a book at the library",
      prompt:
        "At checkout, a handheld barcode scanner shines light across a book label, and the library program matches the code to display 'Charlotte's Web' on the desk monitor. How are hardware and software teaming up here?",
      choices: [
        "The scanner writes summaries while the monitor shelves books",
        "Scanner hardware reads the code and software looks up the title for the monitor to show",
        "Only software works here because the title is digital",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Look at a card model for recording and replaying a spelling reminder: (1) App detects Record tap -> Microphone captures audio; (2) App names file -> Storage keeps audio; (3) App detects Play tap -> Speaker plays audio. Which summary accurately states what hardware supplies versus what software controls?",
      choices: [
        "Hardware supplies physical sensing, storage, and playback; software coordinates each step",
        "Software supplies the microphone and speaker parts",
        "Hardware runs only step 1, while software physically vibrates the air to make sound in step 3",
      ],
      correct: 0,
      rubric: {
        what: "Modeling how software instructions coordinate physical hardware components to complete a task",
        notYet:
          "Treats physical hardware parts as software or models a computing task using only one side of the system.",
        partly:
          "Links hardware components to a familiar task and explains the software's coordinating role with a prompt.",
        yes:
          "Builds and traces a hardware-software model accurately, clearly explaining what physical hardware supplies and what software instructions control.",
      },
    },
  },

  "csta.1b-cs-03": {
    materials:
      "classroom troubleshooting checklists, safe-check icon cards, and one-step test logs",
    teach:
      "When a classroom device or app stops working as expected, calm troubleshooters try one safe, reversible check that matches the symptom—and write down what happened. Suppose a science video plays with no sound. Check 1: look at the volume slider and mute icon, unmute, and test again. Record the result ('Unmuted volume; still silent'). Check 2: check whether headphones are plugged in or the video player itself is muted. Never pry open hardware cases, tug unfamiliar cords, or alter another student's files; when safe checks do not fix it, share your log with a trusted adult.",
    guided: {
      prompt:
        "Your digital storybook app freezes on page 4 and ignores every tap on the Next arrow. Which safe, reversible first check matches this software problem?",
      choices: [
        "Delete another student's saved art files to make additional free space on the tablet",
        "Slide a metal paperclip along the tablet's seam to inspect the internal battery",
        "Close and reopen the storybook app, then note whether page 4 responds",
      ],
      correct: 2,
      hint: "Choose a reversible software action that directly targets a frozen app without risking damage or touching other people's work.",
    },
    practice: {
      prompt:
        "No sound comes out during your math tutorial. You try Check 1: turn the tablet volume up to 50% and verify Mute is off, then log 'Still no sound.' What is a sensible next step?",
      choices: [
        "Check headphones and the video player's mute icon, then ask a teacher if needed",
        "Restart every other classmate's tablet along the table",
        "Tap random system reset switches until the screen clears",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each troubleshooting choice into whether it is a safe, reversible check or an unsafe action to avoid.",
      pairs: [
        ["Check whether the on-screen volume icon is muted", "Safe, reversible check"],
        ["Close and reopen a practice app that stopped responding", "Safe, reversible check"],
        ["Remove screws from the back of a classroom Chromebook", "Unsafe action to avoid"],
        ["Rename or erase a classmate's folder on a shared computer", "Unsafe action to avoid"],
      ],
    },
    check: {
      prompt:
        "A classmate hears no audio, so they tap five unrelated settings, unplug a neighbor's mouse, and switch browser tabs all at once without noting anything. Why is testing one relevant check at a time and recording what changed much better?",
      choices: [
        "Devices shut off whenever two icons sit on the taskbar",
        "Because single tracked checks show what actually helped without causing new problems",
        "Writing a note on paper fixes loose speaker wires",
      ],
      correct: 1,
    },
    reteach:
      "Troubleshooting works like a careful check-off card with three safety rules: match the symptom, keep it reversible, and change one thing at a time. No audio? Check volume and headphones. Frozen app? Close and reopen that app. Always write down what changed after Check 1. If safe software checks leave the problem unsolved—or if a cord or battery looks damaged—stop and bring your one-line log to a teacher.",
    transfer: {
      setting: "Checking an unresponsive keyboard",
      prompt:
        "While writing a report on a shared classroom desktop, your letters stop appearing inside the writing box even though the screen stays bright and active. Which safe first check makes the most sense?",
      choices: [
        "Click inside the writing box to check the cursor, then ask a teacher if stuck",
        "Pull out all the power and monitor cables behind the computer tower without asking",
        "Sign into a classmate's personal account to compare whether their report opens",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read this student troubleshooting log: 'Problem: Fraction practice app freezes on the title screen. Check 1: Closed and reopened the app. Result: Still frozen on the title screen.' Which next action follows safe classroom troubleshooting?",
      choices: [
        "Tap the tablet corner against the desk edge",
        "Open the device settings and erase all saved classroom apps from the tablet storage",
        "Ask a teacher for help and share your log showing you already reopened the app",
      ],
      correct: 2,
      rubric: {
        what: "Selecting safe, reversible troubleshooting checks, logging results, and escalating appropriately",
        notYet:
          "Chooses an unsafe hardware action, alters others' files, or picks a check unrelated to the reported problem.",
        partly:
          "Selects a relevant reversible first check with a reminder to log what changed before requesting adult support.",
        yes:
          "Matches a safe, reversible first check to the symptom, records the observed change, and chooses an appropriate next check or clear adult help request.",
      },
    },
  },

  // ──────────────────────────── DATA ANALYSIS ─────────────────────────────

  "csta.1b-da-06.claim": {
    materials:
      "tally-to-bar-chart grids, colored data strips, and two-value claim frames",
    teach:
      "A clear visual chart turns raw counts into a story anyone can verify with numbers. Suppose our class votes on recess games: Soccer gets 9 votes, Four Square gets 6, Jump Rope gets 4, and Chalk Art gets 3. Build a bar chart that keeps every category name accurate and matches each bar height to its exact tally. Then back your claim by pointing to two specific bars: 'Soccer received 5 more votes than Jump Rope (9 compared to 4).' Stay honest to the table—never claim what another grade prefers or why students voted when those facts were not collected.",
    guided: {
      prompt:
        "A Grade 3 October reading bar chart shows: Mysteries = 11 books, Comics = 8 books, Animal Facts = 5 books, Poetry = 4 books. Which claim is directly backed by two exact counts on this chart?",
      choices: [
        "Students read Mysteries only on rainy Fridays",
        "Mysteries had 6 more books read than Animal Facts (11 vs. 5)",
        "Comics had twice as many books read as Mysteries, comparing 8 and 11",
      ],
      correct: 1,
      hint: "Subtract the two named bar counts and verify that every detail actually appears in the chart.",
    },
    practice: {
      prompt:
        "A science group tallies playground birds seen over one week: Sparrows = 12, Robins = 7, Crows = 5. Which visual display best preserves category labels and highlights the comparison among these three counts?",
      choices: [
        "A blank playground map with no counts listed",
        "A single box reading '24 birds total' with names omitted",
        "A bar chart labeling Sparrows at 12, Robins at 7, and Crows at 5",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Using the playground bird chart (Sparrows: 12, Robins: 7, Crows: 5), sort each statement by whether the chart counts support it.",
      pairs: [
        ["Sparrows outnumbered Crows by 7 sightings (12 vs. 5)", "Supported by chart counts"],
        ["Robins had 2 more sightings than Crows (7 vs. 5)", "Supported by chart counts"],
        ["Sparrows built more nests on the roof than Robins", "Not shown in the data"],
        ["Crows visited mostly after the lunch bell rang", "Not shown in the data"],
      ],
    },
    check: {
      prompt:
        "A snack survey table records: Apples = 10, Pretzels = 7, Carrots = 4. A student draws the bar chart with Apples at 10, Pretzels at 7, and Carrots at 7, then claims 'Pretzels and Carrots tied.' What mistake broke the claim?",
      choices: [
        "Carrots was plotted at 7 instead of its true table count of 4",
        "Apples should have been deleted from the chart before comparing two other bars",
        "Classroom bar charts are only allowed to plot even numbers along the scale",
      ],
      correct: 0,
    },
    reteach:
      "Build every chart claim like a sturdy bridge resting on two pillars. Pillar 1 is checking that every label and bar height matches the original tally table with zero slips. Pillar 2 is marking the exact two bars you are comparing—say, 11 and 5—and stating only what those numbers prove, leaving out guesses about unseen reasons or unmeasured classes.",
    transfer: {
      setting: "Reporting lunchroom bottle counts",
      prompt:
        "Eco Club counts reusable water bottles at three lunch tables: Table A = 14, Table B = 9, Table C = 11. Which poster statement accurately backs a comparison with two chart values?",
      choices: [
        "Table A students care more about rivers than Table B",
        "Table C brought 5 more reusable bottles than Table A, comparing 11 against 14",
        "Table A brought 5 more reusable bottles than Table B (14 vs. 9)",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Coding Club voted on their next starter project: Maze Game = 13, Music Maker = 8, Story Comic = 6. Which claim cites two exact chart values without claiming information missing from the survey?",
      choices: [
        "Everyone across Grade 3 dislikes Story Comic because it received only 6 votes",
        "Maze Game earned 7 more votes than Story Comic (13 vs. 6)",
        "Music Maker earned 3 more votes than Story Comic, comparing 8 against 6",
      ],
      correct: 1,
      rubric: {
        what: "Organizing counts into an accurate visual chart and supporting a claim with exact chart values",
        notYet:
          "Plots mismatched bar counts or writes a claim that cites guesses not found in the collected data.",
        partly:
          "Displays accurate category counts on a chart and backs a comparison with two chart numbers after checking arithmetic.",
        yes:
          "Presents accurate labeled data visually and states a clear claim grounded strictly in two verified chart values without overclaiming.",
      },
    },
  },

  "csta.1b-da-07": {
    materials:
      "controlled trial data tables, pattern arrow strips, and cause-vs-clue sorting cards",
    teach:
      "Data tables help us do two careful jobs: predict a next controlled trial, and ask honest cause-and-effect questions. First, inspect a fair marble-ramp table where only ramp height changes: 1 book -> 20 cm, 2 books -> 40 cm, 3 books -> 60 cm. Because each extra book added 20 cm, we can predict 4 books -> about 80 cm using the values 20, 40, and 60. Second, in an observational log—such as noticing more soup sold on days with more coats on hooks—we should propose a possible cause-and-effect question (like cold weather) and name what missing check we still need, rather than calling an observation a proven cause.",
    guided: {
      prompt:
        "In a controlled robot-car experiment, setting motor power to Level 1 moves 15 cm, Level 2 moves 30 cm, and Level 3 moves 45 cm. Using those trial counts, what is the best prediction for Level 4?",
      choices: [
        "About 60 cm, continuing the +15 cm pattern across 15, 30, and 45",
        "About 45 cm, because travel stops growing after Level 3",
        "About 100 cm, because every robot doubles on trial 4",
      ],
      correct: 0,
      hint: "Find how many centimeters were added from Level 1 to Level 2 and from Level 2 to Level 3, then continue that step.",
    },
    practice: {
      prompt:
        "An observational class log shows that days with higher hot-soup sales in the cafeteria also had more raincoats hanging in the hallway. Which statement handles this observation accurately?",
      choices: [
        "Hanging raincoats on hooks causes students to buy soup",
        "Buying hot soup makes rainclouds form right after lunch",
        "Chilly weather may explain both; we still need to log daily temperatures to check",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each data statement by whether it describes a pattern from controlled trials or an observational question still needing a check.",
      pairs: [
        ["Predict 80 cm for 4 books based on 20, 40, and 60 cm", "Pattern from controlled trials"],
        ["Predict 3 bounces at Gravity 4 from 12, 9, and 6", "Pattern from controlled trials"],
        ["Ask whether chilly air explains higher coat and soup counts", "Proposed question needing a check"],
        ["Measure soil dampness before deciding why beetles chose shade", "Proposed question needing a check"],
      ],
    },
    check: {
      prompt:
        "A controlled sprite-bounce test records: Gravity 1 -> 12 bounces, Gravity 2 -> 9 bounces, Gravity 3 -> 6 bounces. A classmate predicts Gravity 4 will give 20 bounces. Why does the table contradict that prediction?",
      choices: [
        "Gravity settings inside coding blocks can only output odd bounce numbers on screen",
        "Each gravity step dropped bounces by 3, pointing toward about 3 at Gravity 4",
        "A table with only three rows can never suggest any pattern for a fourth trial",
      ],
      correct: 1,
    },
    reteach:
      "Keep two different lenses handy when reading a table. Lens 1 (Fair Test): when only one setting changes step by step, measure the jump between rows—like +15 cm each time—to predict the very next trial and point to the numbers you used. Lens 2 (Real-World Observation): when two events simply happen together, call your idea a 'possible explanation to test' and write down the missing measurement you still need to check.",
    transfer: {
      setting: "Testing folded paper bridges",
      prompt:
        "In a controlled bridge trial using identical paper strips, 1 strip held 4 washers, 2 strips held 8 washers, and 3 strips held 12 washers. Which prediction and data reason fits a 4-strip bridge?",
      choices: [
        "About 12 washers, because paper stops holding more after 3 strips",
        "About 24 washers, because adding a fourth strip always doubles the third-trial total",
        "About 16 washers, following the +4 washers per strip trend from 4, 8, and 12",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "During one afternoon walk, a class counts 11 pill bugs under a shady wooden bench and 2 pill bugs on dry sunny pavement. Which response proposes a testable cause-and-effect question and identifies a missing check without claiming a proven cause?",
      choices: [
        "Ask whether dampness or shade draws them, and test damp vs. dry spots in equal shade",
        "Conclude that wooden benches create pill bugs automatically because 11 is greater than 2",
        "Stop testing because one afternoon count proves pavement color is the sole explanation",
      ],
      correct: 0,
      rubric: {
        what: "Predicting a next controlled trial from data patterns and distinguishing proposed causes from established ones",
        notYet:
          "Guesses a prediction unrelated to the table values or declares an observational link a proven cause with no missing check.",
        partly:
          "Identifies a numeric pattern in a controlled table and names a missing check for an observation with a guiding question.",
        yes:
          "Cites exact trial values to predict a next controlled outcome and frames a testable question plus missing check for observational data.",
      },
    },
  },

  // ──────────────────────── IMPACTS OF COMPUTING ──────────────────────────

  "csta.1b-ic-18": {
    materials:
      "attributed community-technology case cards and before-and-after activity mats",
    teach:
      "Computing tools do not appear out of nowhere—real community practices shape how tools are built, and those tools then change shared activities in helpful and sometimes limited ways. Consider the Oakridge School Messaging App case: neighborhood families already shared school news across four home languages through phone trees and volunteer flyers. That community practice inspired designers to add one-tap translation and voice read-aloud. Before the app, families waited days for translated notes; after the app, reminders arrive the same afternoon. Still, the case notes two real limits: automatic translation can miss local idioms, and families without smartphones continue relying on printed sheets.",
    guided: {
      prompt:
        "In the Oakridge School Messaging case, neighborhood families already passed reminders in four languages through spoken phone calls. How did that community practice influence the app's design?",
      choices: [
        "Designers removed every language except English",
        "Designers built in home-language translation and voice read-aloud options",
        "Designers replaced reminders with silent sketches",
      ],
      correct: 1,
      hint: "Match the community's existing multilingual spoken habit to the matching features built into the tool.",
    },
    practice: {
      prompt:
        "A town library added a digital audiobook app inspired by families' long tradition of sharing folktales aloud in the evening. The case notes that bus riders enjoy listening on the go, while several older patrons prefer turning physical pages and find small app icons hard to see. What should an accurate before-and-after diagram keep?",
      choices: [
        "Both portable audio listening and patrons' preference for print or larger icons",
        "Only the convenience for bus riders while leaving out the older patrons' difficulties",
        "A statement claiming printed library books are no longer borrowed anywhere in town",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each detail from a family video-call case to its place on the community-and-tool diagram.",
      pairs: [
        ["Extended families gathered weekly to tell stories across generations", "Community practice shaping design"],
        ["Relatives mailed handwritten letters that took days to arrive", "Before the tool"],
        ["Relatives see facial expressions live across distant cities", "After the tool"],
        ["Weak rural internet can freeze video mid-sentence", "Stated limitation"],
      ],
    },
    check: {
      prompt:
        "After reading the Oakridge translation app case, a student writes: 'Translation apps solve every communication challenge for every family without any issues.' Why does this summary fall short of the case evidence?",
      choices: [
        "It mentions families instead of tablet circuit boards",
        "It forgets to invent brand-new app menus that were never mentioned in the case",
        "It leaves out stated limits like mistranslated idioms and non-smartphone homes",
      ],
      correct: 2,
    },
    reteach:
      "Picture a two-way street between community life and technology. Street 1 runs from people to tools: a real shared habit—like trading recipes or telling stories in multiple languages—gives inventors ideas for features like photo steps and voice translation. Street 2 runs from tools back to people: the activity changes, creating new possibilities alongside honest limits or different preferences that belong on your before-and-after board.",
    transfer: {
      setting: "Mapping a neighborhood farmers market",
      prompt:
        "Shoppers at a weekend market traditionally checked a chalkboard for ripe fruit updates. Local volunteers built a shared market-map app showing fresh produce alerts, though the case notes vendors with weak signal at outdoor stalls sometimes cannot update sold-out items live. Which statement faithfully connects the practice, change, and limit?",
      choices: [
        "Chalkboard updates inspired digital produce alerts, though weak signal can delay updates",
        "The app invented farming and replaced outdoor stalls",
        "Shoppers never check produce because baskets stay full",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read the case card: 'Deaf community members have long communicated visually using sign language in person. Video-calling tools added wide front cameras and captions so signers can converse across cities, though dim lighting or choppy connections can blur handshapes.' Which summary accurately reflects this case?",
      choices: [
        "Video calling delivers identical visual clarity in every room with zero connection limits",
        "In-person signing shaped camera and caption tools, while dim light or lag still blurs signs",
        "Community sign language began only after front-facing cameras appeared on classroom tablets",
      ],
      correct: 1,
      rubric: {
        what: "Connecting a community practice to a computing tool's design and diagramming changes while retaining limitations",
        notYet:
          "Describes a tool without linking it to any community practice or presents the tool as problem-free despite stated limits.",
        partly:
          "Identifies how a community habit influenced a tool and adds a stated limitation to the before-and-after diagram with a reminder.",
        yes:
          "Accurately connects an established community practice to tool features and builds a before-and-after comparison retaining stated limitations or differing experiences.",
      },
    },
  },

  "csta.1b-ic-19": {
    materials:
      "user-preference profile cards, interface sketch templates, and accessibility option tiles",
    teach:
      "Diverse users interact with screens, sounds, and controls in different ways, so inclusive tools offer more than one way to see, hear, choose, or control a program. Start by spotting a single-channel barrier from user preferences: for instance, spoken-only directions block a learner in a noisy room or a Deaf user, while tiny closely packed buttons frustrate someone with shaky hands. Sketch two matching access options—such as toggleable captions with picture icons AND a large-button or keyboard/switch-scan mode—always letting each person pick the settings that work best for them.",
    guided: {
      prompt:
        "A map quiz plays its clues solely through a quiet voice clip with zero words or symbols displayed on screen. What concrete barrier exists, and what change gives users another pathway?",
      choices: [
        "Too many map border colors; shrink the map in half",
        "Missing soundtrack; layer loud drums behind the voice",
        "Sound-only clues; add toggleable on-screen text captions and clear clue icons",
      ],
      correct: 2,
      hint: "Spot which sense the clue depends on exclusively, then add a visual pathway alongside audio.",
    },
    practice: {
      prompt:
        "Two classmates test a music-composition app. User A prefers extra-large high-contrast buttons that are easier to tap accurately, while User B prefers compact buttons so eight musical measures stay visible at once. Which design respects both users?",
      choices: [
        "Lock every button permanently to the smallest size so only the compact view exists",
        "Offer a layout toggle between Large High-Contrast and Compact views",
        "Cut the workspace down to two measures so neither classmate writes full melodies",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each user-interface barrier to an accessibility improvement that addresses that specific need.",
      pairs: [
        ["Spoken-only alert with no screen text", "Add captions and a visual banner"],
        ["Tiny buttons packed tightly together", "Offer larger spaced tap targets"],
        ["Pale gray letters on a white background", "Provide a high-contrast theme toggle"],
        ["Puzzle pieces that move only by mouse dragging", "Add tap-to-place and keyboard/switch controls"],
      ],
    },
    check: {
      prompt:
        "A maze app marks safe doorways only in green and hazard traps only in red, using identical squares with no icons or text. Why is this a barrier, and how can designers improve it?",
      choices: [
        "Color-only cues exclude red-green colorblind players; pair distinct shapes or labels",
        "Plain squares look dull; animate the walls spinning",
        "Red and green squares stay dim unless the tablet speaker volume is turned all the way up",
      ],
      correct: 0,
    },
    reteach:
      "Think of a public library with both stairs and a smooth ramp, plus printed signs and audio guides—everyone reaches the same books using the path that fits them. Check an app through four windows: Can someone understand it without sound? Without relying only on color? Without tiny mouse drags? Sketching flexible options—never forcing one rigid setting—opens the tool to more people.",
    transfer: {
      setting: "Redesigning a school lunch menu screen",
      prompt:
        "A hallway lunch-menu tablet shows tiny scrolling text and requires dragging a narrow slider bar to see Friday's choices. Which pair of changes directly addresses both stated barriers?",
      choices: [
        "Keep the tiny text scrolling and hide the slider",
        "Add a pause/larger-text toggle plus large Next Day buttons usable with switch scan",
        "Swap printed menu names for quiet spoken chimes",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A word-builder game currently forces players to drag small tiles with a trackpad and gives feedback only through a soft chime or buzz. Which two-part accessibility redesign offers flexible ways to perceive and control the game?",
      choices: [
        "Lock every screen into dark purple text and remove all optional audio sounds permanently",
        "Shrink the letter tiles further so players practice holding the trackpad cursor steady",
        "Add tap/keyboard selection with resizable tiles, plus visual feedback with optional sound",
      ],
      correct: 2,
      rubric: {
        what: "Identifying concrete usability barriers and sketching multiple flexible access options for diverse users",
        notYet:
          "Suggests decorative changes unrelated to the barrier or assumes one locked setting suits every user.",
        partly:
          "Spots a concrete barrier such as sound-only cues or tiny targets and proposes one matching improvement.",
        yes:
          "Identifies specific barriers from user preferences and proposes two targeted, optional access changes without forcing one setting on everyone.",
      },
    },
  },

  "csta.1b-ic-20": {
    materials:
      "team feedback rosters, accessible feature-question cards, and revision-link strips",
    teach:
      "When only the people who built a project test it, blind spots stay hidden because the creators already know every rule. Seeking diverse perspectives starts with checking your Feedback Roster to see whose voice is missing—for example, a school club finder tested only by third-grade coders has not yet heard from first graders or bilingual families. Next, craft a specific, accessible question about one feature ('Point to which icon clearly means Chess Club'). Finally, revise one feature using consented feedback and annotate the exact link between the user's need and your update.",
    guided: {
      prompt:
        "Four third-grade soccer teammates design a school recess-activity picker and test it only with their own soccer squad. Whose perspective is missing from their feedback so far?",
      choices: [
        "Classmates who prefer non-soccer games, quiet art spaces, or seated activities",
        "Stadium referees who have never visited the school",
        "The same four soccer teammates trying it again",
      ],
      correct: 0,
      hint: "Look for a real group of school users whose recess preferences differ from the team's own habits.",
    },
    practice: {
      prompt:
        "You want feedback from a classmate who uses an AAC device on whether your game's instructions screen makes sense. Which question is focused on a specific feature and easy to answer?",
      choices: [
        "'Write a five-paragraph essay comparing every video game you have ever tried.'",
        "'On this Help screen, what made rules clearest—picture steps, captions, or neither?'",
        "'Do you think computer coding is generally an exciting school subject overall?'",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each project team's current testing limit to the missing user perspective they should invite next.",
      pairs: [
        ["Library map tested only by tall fifth graders", "First graders or wheelchair-using visitors"],
        ["Garden sign app tested only by English readers", "Multilingual school families"],
        ["Spelling game tested only in a silent empty room", "Students working in a busy classroom"],
        ["Art app tested only with a laptop trackpad", "Touchscreen or switch-scan users"],
      ],
    },
    check: {
      prompt:
        "A team invites a new tester and asks only: 'Do you like our project—yes or no?' Why is a targeted feature question far more useful for revising a computational artifact?",
      choices: [
        "Yes-or-no questions are disallowed on planning sheets",
        "Because asking detailed questions requires the guest tester to rewrite the team's code",
        "Because asking about a specific screen or button reveals exactly what to revise",
      ],
      correct: 2,
    },
    reteach:
      "Picture planning a neighborhood picnic where only peanut-butter fans picked the menu—you would miss anyone allergic to nuts or craving fruit! Look at your Feedback Roster and circle one group who will use your project whose view you have not heard yet. Ask them one concrete, accessible question about a real part of your app, then draw a clear arrow from their answer to the feature you changed.",
    transfer: {
      setting: "Reviewing a museum trip guide",
      prompt:
        "Third graders building a class museum-trip checklist app gathered feedback only from students in their own reading group. Whose perspective should they invite next, and what specific question fits?",
      choices: [
        "Chaperones or new visitors, asking whether the meeting map and times stand out",
        "Only the team artist, asking about the title color",
        "Nobody else, because extra opinions take sticker time",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Consented feedback from a first-grade buddy reads: 'I could not tell which button starts the animal story over from page 1.' The team replaces a plain curved arrow with a button showing a house icon labeled 'Start Over.' Which annotated note clearly links the revision to the feedback?",
      choices: [
        "'Swapped the button artwork today because plain curved arrows looked too dull on screen.'",
        "'Kept the original layout intact because older students already recognized the curved arrow.'",
        "'Added house icon and Start Over label after our first-grade tester could not find restart.'",
      ],
      correct: 2,
      rubric: {
        what: "Identifying missing user perspectives, asking accessible feature questions, and linking revisions to feedback",
        notYet:
          "Collects feedback only from teammates with identical habits or revises a feature without tying it to any stated user need.",
        partly:
          "Names a missing perspective and revises one feature after consented feedback, needing help to phrase a targeted accessible question.",
        yes:
          "Identifies a missing perspective, prepares a focused accessible question, and clearly links a concrete project revision to the feedback received.",
      },
    },
  },

  "csta.1b-ic-21": {
    materials:
      "public-domain and Creative Commons media cards, classroom media-check charts, and replacement logs",
    teach:
      "Before adding any photo, clip art, or sound into a coding project, inspect its permission card to be certain copying is allowed. Public Domain (CC0) media is free for anyone to reuse and adapt without requiring credit, and Creative Commons licenses like CC-BY allow classroom reuse when you follow the stated rule—such as crediting the creator. By contrast, items marked 'All Rights Reserved' or web images with NO permission information at all must NOT be copied; reject them, pick a clearly permitted replacement, follow its license conditions, and log why you swapped the original.",
    guided: {
      prompt:
        "You need a sea-turtle photograph for your ocean-habitat coding project. Which media card permits you to add the image safely?",
      choices: [
        "Turtle Snapshot — posted on a personal blog with no license or permission note",
        "Green Sea Turtle — Public Domain (CC0), free to reuse in projects",
        "Reef Diver Photo — Copyright OceanPress, All Rights Reserved, do not reproduce",
      ],
      correct: 1,
      hint: "Choose the asset whose permission card explicitly allows reuse—never assume an unlabeled image is free to copy.",
    },
    practice: {
      prompt:
        "You choose a forest-wind sound effect from the school media bank tagged 'Creative Commons Attribution (CC-BY) — Creator: Jordan Lee.' What condition must you follow to use this file properly?",
      choices: [
        "Rename the audio file to remove Jordan Lee's name",
        "Delete the clip because CC licenses block class use",
        "Add a visible credit naming Jordan Lee and the CC-BY license in your project",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each media permission card into whether you are permitted to reuse the asset or must reject and replace it.",
      pairs: [
        ["Public Domain (CC0) volcano illustration", "Permitted to reuse"],
        ["CC-BY raindrop audio (with creator credit added)", "Permitted to reuse"],
        ["Cartoon rocket copied from a search page with no license info", "Reject and replace"],
        ["Copyright © BrightArt Studio, All Rights Reserved", "Reject and replace"],
      ],
    },
    check: {
      prompt:
        "A classmate finds a neat dinosaur graphic on a random website with no license or author note anywhere on the page and says, 'It does not say forbidden, so we can copy it!' Why should the team replace that graphic?",
      choices: [
        "No license note does not grant permission; reuse only Public Domain or CC media",
        "Dinosaur illustrations are permitted inside printed library books but never inside apps",
        "Any picture downloaded from a website automatically breaks blocks in the coding editor",
      ],
      correct: 0,
    },
    reteach:
      "Treat digital pictures and sounds like borrowing gear from a community shed—every item carries a tag telling you the rules. Green-tag items say Public Domain (CC0) or Creative Commons (follow the stated credit or edit rule). Red-tag items say All Rights Reserved or have NO tag at all. Whenever you spot a red-tag file, swap it for a green-tag file and jot one line in your log explaining why you replaced it.",
    transfer: {
      setting: "Creating a weather-safety slideshow",
      prompt:
        "For a digital lightning-safety poster, you spot that a draft includes a news photo marked '© Daily Sky News, no copying.' You swap it for a 'CC-BY' cloud photo by photographer Kai Tan. What belongs in your media log?",
      choices: [
        "No entry needed after swapping the old image",
        "Note the news photo lacked permission, and credit Kai Tan (CC-BY)",
        "Keep a backup copy of the restricted news photo hidden on an extra closing slide",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Your space-quiz draft contains an unlabeled planet icon pulled from an unknown website. Which action fulfills permission rules, follows license conditions, and documents the replacement?",
      choices: [
        "Swap in Mina Cho's CC-BY icon, credit Mina Cho, and log the missing permission",
        "Keep the unlabeled icon and type 'Found online'",
        "Swap in an All Rights Reserved space painting instead",
      ],
      correct: 0,
      rubric: {
        what: "Selecting permitted Public Domain or Creative Commons media, following conditions, and logging replacements",
        notYet:
          "Selects media marked All Rights Reserved or lacking permission info, or omits required license credits.",
        partly:
          "Rejects clearly restricted media and selects a permitted replacement, needing a reminder to record the reason or required credit.",
        yes:
          "Chooses assets with verified Public Domain or Creative Commons permission, follows stated credit/reuse rules, and records why unsuitable media was replaced.",
      },
    },
  },

  // ──────────────────────── NETWORKS & THE INTERNET ───────────────────────

  "csta.1b-ni-04": {
    materials:
      "numbered packet envelopes, a multi-router classroom network map, and message-word cards",
    teach:
      "When you send a message or photo across the Internet, your device breaks the information into small numbered pieces called packets instead of shoving one giant chunk down a single wire. Each packet carries three essentials: a destination label ('To: Station 4'), a sequence number ('2 of 4'), and a small slice of data ('THE'). Connected devices called routers forward packets along available paths—so Packet 3 might arrive before Packet 2! At the destination, the receiving device uses the sequence numbers to reassemble the message in order, and if a number is missing, it knows the message is incomplete until that packet arrives.",
    guided: {
      prompt:
        "Four packets labeled 'To: Tablet B' arrive out of order: [3/4: 'PLANT'], [1/4: 'WATER'], [4/4: 'NOW'], [2/4: 'THE']. When Tablet B puts them in sequence order 1 through 4, what is the complete message?",
      choices: [
        "PLANT WATER NOW THE",
        "NOW PLANT THE WATER",
        "WATER THE PLANT NOW",
      ],
      correct: 2,
      hint: "Line up the four pieces strictly by their first numbers: 1/4, then 2/4, then 3/4, then 4/4.",
    },
    practice: {
      prompt:
        "Tablet C receives these packets addressed 'To: Tablet C': [1/4: 'BRING'], [2/4: 'YOUR'], [4/4: 'BOOK']. What does Tablet C determine after checking the packet sequence labels?",
      choices: [
        "Packet 3 of 4 is missing, so the message stays incomplete until it arrives",
        "The original note was only three words long",
        "Fill slot 3 with a guess and erase Packet 4",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each part of our classroom network packet model to the job it performs.",
      pairs: [
        ["Destination tag 'To: Lab 2'", "Identifies which device should receive the packet"],
        ["Sequence tag '2 of 4'", "Tells the receiver the exact reassembly order"],
        ["Data slip 'CODE'", "Holds one small piece of the original message"],
        ["Connected router node", "Forwards packets along available network paths"],
      ],
    },
    check: {
      prompt:
        "On a multi-router map, Packet 1 travels through Router A while Packet 2 takes an alternate path through Router B because Router A is busy. Why can the destination tablet still rebuild the exact original message?",
      choices: [
        "Because Router B automatically glues all separate packets back into one envelope",
        "Because destination and sequence labels let the receiver sort packets back in order",
        "Because packets traveling across different routers always arrive at the exact same moment",
      ],
      correct: 1,
    },
    reteach:
      "Imagine mailing a four-panel comic strip inside four separate numbered envelopes so each piece travels easily through busy mail sorting stations. Even if Envelope 3 reaches your friend's mailbox before Envelope 2, the corner numbers—1/4, 2/4, 3/4, 4/4—let your friend line up the panels in perfect order. And if Envelope 2 has not arrived yet, the gap between 1/4 and 3/4 immediately tells your friend which panel is still missing.",
    transfer: {
      setting: "Loading a science photo over Wi-Fi",
      prompt:
        "A butterfly photograph is split into 5 numbered image packets across the school network. Packets 1, 2, 4, and 5 reach your tablet first, leaving a blank horizontal stripe across the middle of the picture. Why is that stripe missing?",
      choices: [
        "Tablets cannot display photos split into five pieces",
        "Wi-Fi routers erase the middle slice of classroom photos",
        "Because Packet 3 holds that section, leaving the photo incomplete until it arrives",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "You want to send the three-word message 'RUN CODE TEST' from Desk 1 to Station 5 through two connected routers. Which packet set contains all needed labels so Station 5 can reassemble the message and detect any missing piece?",
      choices: [
        "[RUN], [CODE], [TEST] sent without any station addresses or sequence numbers",
        "[To: Station 5 | 1/3 | RUN], [To: Station 5 | 2/3 | CODE], [To: Station 5 | 3/3 | TEST]",
        "[To: Desk 1 | 1/1 | RUN], [To: Desk 1 | 1/1 | CODE], [To: Desk 1 | 1/1 | TEST]",
      ],
      correct: 1,
      rubric: {
        what: "Breaking messages into labeled packets, reassembling out-of-order arrivals, and identifying missing packets",
        notYet:
          "Omits sequence numbers or destination labels, or treats an arriving set with a missing packet as complete.",
        partly:
          "Reassembles out-of-order numbered packets accurately and spots a missing piece with a visual sequence strip.",
        yes:
          "Splits messages into destination- and sequence-labeled packets, routes and reassembles out-of-order pieces accurately, and identifies missing packets.",
      },
    },
  },

  "csta.1b-ni-05": {
    materials:
      "fictional message inspection cards, risk-to-protection matching mats, and adult-check icons",
    teach:
      "Cybersecurity means keeping private personal information—like passwords, home addresses, phone numbers, and school logins—protected in everyday digital situations. Imagine a fictional game chat popping up: 'Hi! I am the site helper. Send your school password and home street address to unlock a gold trophy!' Spot the two details at risk (password and address). Real helpers never ask for passwords in chat. The safe protection is keeping private info unshared and verifying the message with a trusted adult. Everyday habits like signing out on shared tablets and avoiding unknown links protect your accounts too.",
    guided: {
      prompt:
        "A fictional pop-up message reads: 'Your tablet account will stop unless you reply right now with your password and home phone number.' What information is at risk, and what is the safest response?",
      choices: [
        "Password and phone number are at risk; do not reply and check with a trusted adult",
        "Only your game score is at risk; send your number",
        "Nothing is at risk; type your password right away",
      ],
      correct: 0,
      hint: "Never share login secrets or contact details with an unverified message—bring a trusted adult into the check.",
    },
    practice: {
      prompt:
        "You finish your coding project on a shared classroom laptop right as your teacher calls the line for music class. Which cybersecurity habit protects your account and saved projects on the shared device?",
      choices: [
        "Leave your account signed in on screen so logging back in tomorrow takes fewer clicks",
        "Sign out of your account or lock the screen before stepping away",
        "Write your login password on a sticky note taped directly underneath the keyboard",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each digital safety risk to the protection that directly guards against it.",
      pairs: [
        ["Walking away from a shared school tablet", "Sign out or lock the screen"],
        ["Message asking for your school password", "Keep secret and verify with a trusted adult"],
        ["Mystery shortened link promising free prizes", "Do not click; ask an adult first"],
        ["Easy-to-guess password like 'dog123'", "Create a stronger private passphrase with adult help"],
      ],
    },
    check: {
      prompt:
        "A classmate spots a bright flashing banner reading 'Free stickers—tap this mystery link!' and wants to click just to peek. Why is tapping unknown links risky, and what protection applies?",
      choices: [
        "Mystery links drain colored pixels from the screen",
        "Tapping unknown links is harmless as long as you close the browser tab right after",
        "Unknown links can open trick pages or unsafe files; skip clicking and ask an adult",
      ],
      correct: 2,
    },
    reteach:
      "Think of private details—passwords, home addresses, and phone numbers—like front-door keys you never hand to a stranger who knocks with a fancy prize box. Whenever a screen message asks for private information or pushes a mystery link, pause, share nothing, and verify with a teacher or caregiver. On shared devices, signing out works just like clicking the door latch closed behind you.",
    transfer: {
      setting: "Finishing work at a public library",
      prompt:
        "After researching solar eclipses on a public library computer, you notice your personal reading-club website is still signed in on an open tab. What should you do before leaving the library table?",
      choices: [
        "Minimize the browser window while staying signed into the reading-club account",
        "Sign out of the reading-club account and close the browser tab",
        "Ask the next stranger waiting behind you to sign out of your reading site later",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Inspect this fictional game notice: 'Winner alert! Enter your full real name, home street address, and school login password below to claim your badge.' Which response best protects personal information?",
      choices: [
        "Type only your street address and school password",
        "Forward the notice link to three friends to test it",
        "Keep all three private details unshared and show the message to a trusted adult",
      ],
      correct: 2,
      rubric: {
        what: "Spotting private information at risk and choosing appropriate cybersecurity protections and adult verification",
        notYet:
          "Shares passwords or personal details with unverified prompts or leaves shared accounts signed in unattended.",
        partly:
          "Identifies a risky password request and matches common digital risks to protections with a visual reference card.",
        yes:
          "Spots private information at risk in digital messages, verifies with a trusted adult rather than sharing, and matches everyday risks to purposeful protections.",
      },
    },
  },

  // ────────────────────── DEPTH: VARIABLES & DEBUGGING ────────────────────

  "csta.depth.3.ap.09": {
    materials:
      "labeled variable value-boxes, dry-erase number tiles, and two-step variable trace tables",
    teach:
      "A variable is a named storage slot in a program that holds a value and lets that value change while the program runs. Imagine a whiteboard box labeled 'stars'. At startup, we initialize it with a starting value: WHEN Green Flag clicked -> set stars to 0 (the box holds 0). Whenever an event occurs—WHEN Space pressed -> change stars by 3—the program adds 3 to whatever is currently stored: press once and the box updates from 0 to 3; press a second time and it updates from 3 to 6. Calling 'say stars' always outputs the single current value sitting inside the box right now: 6.",
    guided: {
      prompt:
        "Trace this short program using a value box: start with 'set coins to 5'. On Tap 1, run 'change coins by 2'. On Tap 2, run 'change coins by 2'. What value is stored in coins after Tap 2?",
      choices: [
        "7, updating coins on Tap 1 and stopping there",
        "9, updating from 5 to 7 on Tap 1 and from 7 to 9 on Tap 2",
        "4, erasing the starting 5 and counting only two taps",
      ],
      correct: 1,
      hint: "Start at 5, add 2 after Tap 1, then add 2 more to that new total after Tap 2.",
    },
    practice: {
      prompt:
        "A garden-watering program initializes 'set water to 10'. Each time the Sun button is pressed, the script runs 'change water by -3'. After pressing the Sun button two times in a row, what number does 'say water' display?",
      choices: [
        "16, adding 3 twice onto the starting value of 10 instead of subtracting",
        "7, subtracting 3 only on the first Sun press and ignoring the second press",
        "4, stepping down from 10 to 7 on press 1 and from 7 to 4 on press 2",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each variable block instruction to what it does to the labeled value box.",
      pairs: [
        ["set lives to 3", "Initializes the variable box to start at 3"],
        ["change lives by -1", "Subtracts 1 from the currently stored lives"],
        ["change score by 5", "Adds 5 onto the currently stored score"],
        ["say score", "Outputs the current value stored in score"],
      ],
    },
    check: {
      prompt:
        "At the end of Round 1 in Maya's catching game, the variable 'points' holds 12. When she clicks Green Flag to begin Round 2, catching her very first apple makes 'points' jump to 13 instead of starting at 1. Which block did Maya forget at the start of her script?",
      choices: [
        "set points to 0 directly under WHEN Green Flag clicked",
        "change points by 12 directly under WHEN Green Flag clicked",
        "hide apple sprite directly under WHEN Green Flag clicked",
      ],
      correct: 0,
    },
    reteach:
      "Grab one sticky note labeled 'apples' and a pencil so you can feel how a variable box updates. Initializing ('set apples to 4') writes 4 inside the box. Updating ('change apples by 2') erases 4 and writes 6; running that update a second time erases 6 and writes 8. A variable never keeps a stack of old numbers—it holds only the single latest value written in its box.",
    transfer: {
      setting: "Tracking class reading pages",
      prompt:
        "A classroom book-tracker starts with 'set pages to 12'. On Monday, tapping Add Chapter runs 'change pages by 8'. On Tuesday, tapping Add Chapter runs 'change pages by 8' again. What value sits inside pages after Tuesday?",
      choices: [
        "28, updating from 12 to 20 on Monday and 20 to 28 on Tuesday",
        "20, because Tuesday's tap replaces Monday's total instead of adding 8 more",
        "16, adding the two 8-page chapters without the 12",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Trace a rover battery program across two successive actions: Start with 'set battery to 20'. Action 1 (Climb hill) runs 'change battery by -6'. Action 2 (Solar panel) runs 'change battery by +4'. What value does 'say battery' output after Action 2?",
      choices: [
        "14, reporting only the value after climbing",
        "18, stepping from 20 to 14 on Action 1 and to 18 on Action 2",
        "10, subtracting both 6 and 4 from 20",
      ],
      correct: 1,
      rubric: {
        what: "Initializing a named variable, updating it on program actions, and tracing successive values to match output",
        notYet:
          "Keeps the initial value unchanged across updates or reports an earlier number instead of the current stored value.",
        partly:
          "Traces a single variable update accurately and completes a second consecutive update using value cards.",
        yes:
          "Initializes a named variable, traces two successive updates accurately in order, and matches the program output to the current stored value.",
      },
    },
  },

  "csta.depth.3.ap.15": {
    materials:
      "expected-vs-observed trace boards, numbered grid paths, and bug-fix pencil cards",
    teach:
      "Testing and debugging means checking a program against what you EXPECTED it to do, marking the exact step where OBSERVED behavior splits away, editing the faulty instruction, and rerunning the same case. Trace a rover aiming to travel from tile A1 to A4 (3 steps East) and say 'Arrived!'. Its script reads: REPEAT 2 [move East 1 tile]; say 'Arrived!'. Step 1 lands on A2, Step 2 lands on A3, and the rover stops early! The bug sits in REPEAT 2. Change REPEAT 2 to REPEAT 3, rerun from A1 -> A2 -> A3 -> A4, and verify 'Arrived!' now fires on tile A4.",
    guided: {
      prompt:
        "A turtle sprite starts at column 1 and should walk to column 5 (4 steps right) before ringing a bell. The program reads: REPEAT 3 [move right 1]; play bell—so the turtle stops at column 4 and rings early. Which edit fixes this bug?",
      choices: [
        "Delete play bell so the turtle stops quietly at 4",
        "Change move right 1 to move left 1 inside REPEAT 3",
        "Change REPEAT 3 to REPEAT 4 and rerun the turtle from column 1",
      ],
      correct: 2,
      hint: "Count how many 1-tile steps separate column 1 from column 5, and update only the repeat count.",
    },
    practice: {
      prompt:
        "Expected outcome: clicking the Desk Lamp turns it yellow and displays 'Light on!'. Observed outcome: clicking the Desk Lamp displays 'Light on!' while the bulb stays gray, because the script reads: WHEN Lamp clicked -> say 'Light on!'; switch costume to gray_bulb. Which fix resolves the mismatch?",
      choices: [
        "Change the costume block to yellow_bulb and retest clicking the lamp",
        "Remove the WHEN Lamp clicked event block so the gray bulb stays hidden",
        "Edit the text 'Light on!' to 'Light off!' to match the unlit gray costume",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each step of systematic debugging to its purpose during a program check.",
      pairs: [
        ["Compare expected outcome with observed run", "Spot exactly where behavior differs"],
        ["Trace blocks line by line to the mismatch", "Locate the responsible instruction"],
        ["Change only the faulty parameter or block order", "Apply a targeted fix"],
        ["Rerun the exact same starting test case", "Confirm the intended outcome now happens"],
      ],
    },
    check: {
      prompt:
        "A maze rover bumped into the north wall at step 3, so you edited 'turn left 90' to 'turn right 90'. What must you do immediately after making that edit to be sure the bug is resolved?",
      choices: [
        "Close the editor because the block reads better",
        "Rerun the rover from the same starting tile and verify the clear path",
        "Rewrite every other movement block in the maze before running any test case",
      ],
      correct: 1,
    },
    reteach:
      "Walk through debugging with a four-step flashlight check on your trace board. Step 1: write the expected end tile or message before pressing Play. Step 2: run the blocks and circle the first spot where the screen does something different. Step 3: repair just that responsible block instead of scrambling blocks that already worked. Step 4: rerun the identical test case from the beginning to prove the fix works.",
    transfer: {
      setting: "Fixing a winter coat alert script",
      prompt:
        "Expected behavior: when temperature is below 32 degrees, display 'Pack a warm coat.' Observed behavior: testing temperature = 25 shows nothing because the script says: IF temperature > 32 THEN say 'Pack a warm coat.' Which edit fixes the alert?",
      choices: [
        "Delete the IF block so 'Pack a warm coat' prints during warm summer days too",
        "Change the test value from 25 to 90 so the original greater-than check runs",
        "Replace > 32 with < 32 and retest with temperature set to 25",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A garden bot starts on tile 0 and must water tiles 2, 4, and 6 by moving ahead 2 tiles before each mist. Its script reads: REPEAT 3 [mist plant; step ahead 2], so it mists tiles 0, 2, and 4 instead. Which revision corrects the bot's behavior?",
      choices: [
        "Place the step block before the mist block inside the loop, then rerun",
        "Change REPEAT 3 to REPEAT 2 so it mists 0 and 2",
        "Remove the repeat loop so it mists tile 0 once",
      ],
      correct: 0,
      rubric: {
        what: "Testing a program against an expected outcome, locating the faulty block, editing it, and retesting",
        notYet:
          "Changes unrelated blocks or alters the goal instead of tracing and fixing the instruction causing the mismatch.",
        partly:
          "Marks where observed output differs from the expected outcome and edits the faulty instruction with a prompt to rerun the test case.",
        yes:
          "Compares observed and expected outcomes, pinpoints and edits the responsible instruction, and reruns the same case to confirm the intended result.",
      },
    },
  },
};
