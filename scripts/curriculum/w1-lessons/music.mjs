/**
 * Wave 1 lesson sources — Grade 1 & Grade 2 Music (k12w2-music-k-8, Cadence).
 *
 * Authored against the Wave 1 manifest and NCAS K–2 music standards with full
 * universal-design access: clapping, tapping, barred instruments, adapted
 * percussion, accessible sound pads, visual icon/stick/staff notation, seated
 * or standing movement, replay, and AAC selection. Loudness stays comfortable
 * throughout, listening preferences are respected, and instrument families are
 * grouped by how sound is produced rather than surface material alone.
 */
export const lessons = {
  // ─────────────────────────────── GRADE 1 ───────────────────────────────

  "aivo.music.1.answer-pattern-improv": {
    materials: "a hand drum, rhythm sticks, an accessible sound pad, and a four-beat call-and-answer strip",
    teach:
      "In music, two players can have a rhythm conversation without using words. First, I play a four-beat musical question on the drum: ta, ti-ti, ta, ta. Before you answer, we count four steady preparation beats in our head so we stay on the very same pulse. Then you invent a brand-new four-beat answer—such as ti-ti, ta, ti-ti, ta—by clapping, tapping an adapted pad, or building a four-box grid. A musical answer keeps the same steady beat and four-beat length, yet changes at least part of the pattern so it sounds like a reply instead of a plain copy.",
    guided: {
      prompt: "Listen to this four-beat drum question: ta, ta, ti-ti, ta. After the four preparation beats, which four-beat pattern works as a new musical answer on the same pulse?",
      choices: [
        "Ta, ta, ti-ti, ta played identically",
        "Ti-ti, ta, ta, ta on the same steady pulse",
        "Ta, ta stopped halfway after two beats",
      ],
      correct: 1,
      hint: "Keep all four steady beats, but change at least one beat so your reply sounds fresh.",
    },
    practice: {
      prompt: "A classmate taps this four-beat call on rhythm sticks: ti-ti, ta, ti-ti, ta. You want to reply with a fresh four-beat pattern that fits neatly after the call. Which choice creates a fitting reply?",
      choices: [
        "Six uneven taps before the call finishes",
        "Echoing ti-ti, ta, ti-ti, ta with zero changes",
        "Playing ta, ti-ti, ta, shh across four steady beats",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each four-beat rhythm reply to what makes it work or what needs adjusting after the call ta, ti-ti, ta, ta.",
      pairs: [
        ["Ti-ti, ti-ti, ta, ta on the same pulse", "New four-beat answer"],
        ["Ta, ta, ti-ti, shh after four prep counts", "New four-beat answer"],
        ["Ta, ti-ti, ta, ta copied note for note", "Exact echo, not new"],
        ["Ta, ta stopping on beat two", "Too short for four beats"],
      ],
    },
    check: {
      prompt: "Before your four-beat answer begins, your teacher taps four quiet count-in beats on the rim of the drum. Why do those preparation beats help your reply?",
      choices: [
        "They help you lock onto the same steady pulse before replying",
        "They remind you to play twice as loudly as the musical question",
        "They tell you to skip the very first beat of your own pattern",
      ],
      correct: 0,
    },
    reteach:
      "Think of a musical question and answer like greeting a friend on the playground. If your friend says, 'How are you today?' you do not repeat 'How are you today?' right back—you give a new reply that fits the chat! Lay out four empty beat boxes on the table. Listen to my four-beat question while pointing across the four boxes: 1, 2, 3, 4. Now point across your own four boxes and tap one new rhythm—maybe put a pair of short sounds in box one, or a quiet rest in box four. Same four boxes, same steady pulse, brand-new reply.",
    transfer: {
      setting: "at the kitchen table",
      prompt: "At home, your sibling taps a four-beat question on the tabletop with wooden spoons: ta, shh, ta, ta. Using a spoon or a tap pad, how can you keep the rhythm conversation going?",
      choices: [
        "Wait only one beat and tap a seven-beat drumroll across the table",
        "Keep the steady pulse and tap a fresh pattern like ti-ti, ta, ti-ti, ta",
        "Repeat ta, shh, ta, ta over and over without changing any single beat",
      ],
      correct: 1,
    },
    show: {
      prompt: "Cadence plays a four-beat shaker question: ta, ti-ti, ti-ti, ta. After the preparation counts, which response shows a complete musical answer?",
      choices: [
        "Starting right in the middle of beat three of the shaker call",
        "Copying ta, ti-ti, ti-ti, ta identically without any variation",
        "Waiting through prep, then tapping ti-ti, ta, ta, shh on pulse",
      ],
      correct: 2,
      rubric: {
        what: "improvising a different four-beat rhythm answer that fits the steady pulse after a four-beat musical call",
        notYet: "Starts before the four-beat call finishes, copies the call identically, or loses the four-beat length.",
        partly: "Creates a new four-beat pattern after an adult models one changed beat or points across four beat boxes.",
        yes: "Waits through preparation counts and performs or programs a fresh four-beat answer on the same steady pulse.",
      },
    },
  },

  "aivo.music.1.compose-rhythm-cards": {
    materials: "four beat boxes on a mat, ta cards, ti-ti cards, quarter-rest cards, and rhythm sticks or a tap pad",
    teach:
      "You can compose your own four-beat rhythm piece by placing one card inside each of four beat boxes. A quarter-note card—called ta—makes one sound on its beat. A paired eighth-note card—called ti-ti—puts two equal short sounds inside one beat. A quarter-rest card—called shh—holds one full beat of quiet space, where our hands open gently without making a sound. When all four boxes hold one card each, read left to right and tap, play an adapted pad, or press playback to hear your creation come alive!",
    guided: {
      prompt: "Look at this rhythm mat from left to right: box 1 has ta, box 2 has ti-ti, box 3 has a quarter rest, and box 4 has ta. What happens when your finger reaches box 3?",
      choices: [
        "You keep one full silent beat with quiet hands before playing box 4",
        "You tap two extra short sounds to fill the empty space",
        "You skip box 3 and jump straight from box 2 to box 4 without pausing",
      ],
      correct: 0,
      hint: "A quarter rest takes up a whole beat of time, just without any sound.",
    },
    practice: {
      prompt: "You want to compose a complete four-beat rhythm that fills every box and includes one silent beat. Which row of cards gives you exactly four beats with one quiet space?",
      choices: [
        "Ta, ti-ti, ta (three cards total)",
        "Ti-ti, ta, quarter rest, ti-ti (four cards total)",
        "Ta, ta, ti-ti, ta, quarter rest (five cards total)",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each rhythm card on your four-beat mat to the sound or silence it creates on one beat.",
      pairs: [
        ["Quarter-note card (ta)", "One steady sound"],
        ["Paired eighth-note card (ti-ti)", "Two equal short sounds"],
        ["Quarter-rest card (shh)", "One full silent beat"],
        ["Two ta cards side by side", "Two steady beats of sound"],
      ],
    },
    check: {
      prompt: "Maya places four cards on her mat: ta, quarter rest, ti-ti, ta. She wants to point to the quiet beat on her AAC board before playing. Which box holds the silent beat?",
      choices: [
        "Box 1 at the very start of the strip",
        "Box 3 where the paired eighth notes sit",
        "Box 2 right between ta and ti-ti",
      ],
      correct: 2,
    },
    reteach:
      "Let's think of the four beat boxes like four seats on a little train, and every seat gets exactly one passenger. One ta card sits in one seat and gives one tap. One ti-ti card shares one seat with twin short taps: tap-tap! One quarter-rest card sits in one seat wearing a quiet scarf—it still takes a full seat, so we open our palms and silently count that beat before moving to the next car. Touch each seat left to right as you play or trigger your pad so the quiet beat always gets its full space.",
    transfer: {
      setting: "on a classroom rhythm app",
      prompt: "On a tablet rhythm grid with four beat squares, you program box 1 as ti-ti, box 2 as ta, box 3 as ta, and box 4 as a quarter rest. When playback loops, what will you hear in the final square?",
      choices: [
        "One full silent beat before the loop returns to box 1",
        "A loud double tap that signals the finish of the grid",
        "Zero waiting time because rests take no beats at all",
      ],
      correct: 0,
    },
    show: {
      prompt: "You arrange four cards left to right: quarter rest, ti-ti, ta, ta. When you tap or program this rhythm on a steady pulse, what should happen across the four beats?",
      choices: [
        "Four equal taps with no quiet space and no paired short sounds",
        "One silent beat, two quick equal sounds, then ta and ta",
        "Two quick equal sounds on beat one, followed by three silent beats",
      ],
      correct: 1,
      rubric: {
        what: "arranging ta, ti-ti, and quarter-rest cards into a four-beat rhythm and realizing both sounds and the silent rest accurately",
        notYet: "Places fewer or more than four cards, or taps straight through the rest box without leaving a quiet beat.",
        partly: "Builds a four-card row and plays it accurately after an adult points to the rest card as a reminder.",
        yes: "Arranges four rhythm cards including a rest, points out the rest via gesture or AAC, and performs or programs all four beats steadily.",
      },
    },
  },

  "aivo.music.1.legato-staccato-movement": {
    materials: "soft flowing scarves, ribbon wands, legato curve cards, staccato dot cards, and an AAC expression board",
    teach:
      "Music can connect its notes together smoothly, or it can separate them with tiny spaces in between. Smooth, connected music is called legato—like painting a long rainbow across the sky with a soft scarf or gliding a ribbon in one flowing curve. Short, detached music is called staccato—like raindrops tapping on an umbrella, shown with crisp little dabs of a scarf or brief taps on an AAC screen. Notice that legato and staccato describe how connected the notes feel, without needing to change the song's tempo.",
    guided: {
      prompt: "Listen to a cello gliding smoothly from one note right into the next with zero gaps between notes. Which movement and symbol match this legato sound?",
      choices: [
        "Sharp tiny pokes in the air matched with a row of dots",
        "Freezing completely still with no scarf motion",
        "A smooth flowing ribbon wave matched with a curved line",
      ],
      correct: 2,
      hint: "Legato notes link together like a smooth ribbon without little breaks.",
    },
    practice: {
      prompt: "A xylophone plays short, bouncy notes with tiny pockets of silence between every strike, like popcorn popping at a steady beat. Which musical term and scarf motion fit this music?",
      choices: [
        "Staccato, shown with short separated dabs and a dot card",
        "Legato, shown with long sweeping arcs and a smooth curve card",
        "Crescendo, shown by raising both arms taller on every beat",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each listening clue or movement to legato (smooth and connected) or staccato (short and detached).",
      pairs: [
        ["Notes glide together like ice skaters", "Legato"],
        ["Brief crisp dabs with a scarf", "Staccato"],
        ["Smooth curved line symbol", "Legato"],
        ["Row of separate dots symbol", "Staccato"],
      ],
    },
    check: {
      prompt: "During a slow piece, the piano plays every note very short and separated with clear spaces between them. Does playing slowly turn those short notes into legato?",
      choices: [
        "Yes, any slow piece automatically counts as legato",
        "No, short separated notes stay staccato at any tempo",
        "Yes, staccato can only happen on loud percussion",
      ],
      correct: 1,
    },
    reteach:
      "Let's feel legato and staccato right on your tabletop with one finger or a soft scarf. First, pretend your finger is a caterpillar sliding smoothly from one side of the desk to the other without lifting off: sssmmmooooth—that connected path is legato! Now pretend your finger is a tiny frog hopping in little crisp taps, lifting up between every hop: hop, lift, hop, lift—that separated bounce is staccato! Whether you move a scarf, glide a hand while seated, or select the curve or dot button on your AAC board, listen for whether the sounds touch or leave spaces.",
    transfer: {
      setting: "during storytime music",
      prompt: "In a music story, a smooth swan glides across a pond, and then a woodpecker taps crisp, separated knocks on a tree trunk. Which sequence of cards matches the swan first and the woodpecker second?",
      choices: [
        "Staccato dots for the swan, then staccato dots again for the woodpecker",
        "Staccato dots for the swan, then a legato curve for the woodpecker",
        "A legato curve for the swan, then staccato dots for the woodpecker",
      ],
      correct: 2,
    },
    show: {
      prompt: "You hear two short clips at the very same steady beat. Clip 1 connects every note smoothly; Clip 2 puts crisp spaces between every note. How do you show the difference with your scarf or AAC board?",
      choices: [
        "Flowing sweeps and the legato card for Clip 1, brief dabs and staccato for Clip 2",
        "Move quickly for Clip 1 and move slowly for Clip 2 while using the same wavy motion",
        "Use crisp dabs and the staccato card for both clips because they share the same tempo",
      ],
      correct: 0,
      rubric: {
        what: "showing legato with smooth flowing movement and staccato with short separated movement and matching each to its symbol or AAC card",
        notYet: "Uses the same movement for both smooth and detached clips, or changes tempo instead of showing connection versus separation.",
        partly: "Changes scarf or hand motion between clips after an adult models a flowing sweep versus a crisp dab.",
        yes: "Distinguishes legato and staccato clips through clear flowing versus detached motion and selects the matching symbol or AAC label.",
      },
    },
  },

  "aivo.music.1.make-crescendo-decrescendo": {
    materials: "a gathering drum with soft mallets, a sustained digital tone slider, and crescendo and decrescendo wedge cards",
    teach:
      "Music does not have to jump suddenly from soft to loud—it can glide smoothly up and down like a gentle wave on the beach! When one sound grows gradually louder, we call that a crescendo, and its symbol opens wider from left to right like an alligator mouth opening. When that sound settles gradually softer again, we call that a decrescendo, and its symbol narrows to a point. Keep every level comfortable for our ears as you roll soft mallets on a drum or slide a digital tone bar up to the peak and calmly back down.",
    guided: {
      prompt: "You start tapping soft mallets very gently on a gathering drum, gradually build to a medium-strong comfortable sound at the middle, and then gradually soften back to a whisper. What is the first half—growing gradually louder—called?",
      choices: [
        "A staccato pattern",
        "A crescendo",
        "A quarter rest",
      ],
      correct: 1,
      hint: "Look at the symbol that opens wider as the sound grows fuller.",
    },
    practice: {
      prompt: "On an accessible tone slider, Leo holds one steady pitch, glides it smoothly up to a rich comfortable peak, and then gently pulls it back down until it fades away. Which sequence of symbols matches what Leo made?",
      choices: [
        "Two narrowing decrescendo wedges placed side by side",
        "A staccato dot paired with a silent quarter-rest card",
        "A crescendo wedge followed by a decrescendo wedge",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each sound change or picture cue to crescendo (gradually louder) or decrescendo (gradually softer).",
      pairs: [
        ["Rain starting as tiny drops and growing to a steady shower", "Crescendo"],
        ["A parade band walking farther away down the street", "Decrescendo"],
        ["Wedge opening wider from left to right (<)", "Crescendo"],
        ["Wedge closing to a point from left to right (>)", "Decrescendo"],
      ],
    },
    check: {
      prompt: "While making a smooth sound swell on a drum roll, how should you mark the turning point where the sound stops growing louder and starts getting softer?",
      choices: [
        "Give a hand cue or tap the peak AAC card as it turns softer",
        "Bang the drum as hard as possible until everyone covers their ears",
        "Stop the drum completely and switch over to a different instrument",
      ],
      correct: 0,
    },
    reteach:
      "Let's trace a gentle hill in the air with your finger or on a tabletop! At the bottom left of the hill, our sound is tiny and soft like a breeze: shhh. As our finger climbs smoothly up the slope, our drum taps or digital tone grow a little fuller step by step—not jumping all at once! At the very top of the hill is our comfortable turning point—touch the star card or raise a hand cue. Now glide smoothly down the other side of the hill so the sound settles gently back to soft.",
    transfer: {
      setting: "making ocean waves",
      prompt: "Your class is creating ocean-wave sounds with rainsticks and soft drum rolls. As a wave rolls toward the sand and then slides back into the sea, how should the loudness change?",
      choices: [
        "Grow gradually louder rolling in, then fade gradually softer",
        "Stay at one sudden loud burst all the way from start to finish",
        "Jump straight from silence to loud and shut off without fading",
      ],
      correct: 0,
    },
    show: {
      prompt: "Cadence asks you to demonstrate one complete sound swell on a held tone or gentle drum roll while keeping the volume comfortable. Which performance matches both symbols (< then >)?",
      choices: [
        "Playing three sudden loud hits followed by three sudden soft hits with a break in between",
        "Starting softly, swelling to a cued comfortable peak, and fading back down",
        "Holding the exact same medium loudness from beginning to end while speeding up the beat",
      ],
      correct: 1,
      rubric: {
        what: "controlling a smooth crescendo and decrescendo on a sustained sound or repeated percussion roll at comfortable levels",
        notYet: "Jumps suddenly between loud and soft, keeps one unchanged loudness, or speeds up instead of changing volume.",
        partly: "Produces a gradual grow or fade after an adult traces the opening and closing wedge cards alongside the sound.",
        yes: "Controls a smooth gradual rise and fall in comfortable loudness and marks the turning point with a gesture or AAC cue.",
      },
    },
  },

  "aivo.music.1.use-forte-piano": {
    materials: "a hand drum, a classroom shaker, bold f (forte) and p (piano) cards, and an accessible sound board",
    teach:
      "Musicians use special Italian letters to show how strong or gentle a song should sound. The bold letter f stands for forte, which means strong and full—still comfortable and musical, never shouting! The letter p stands for piano, which means soft and gentle, like singing to a sleepy puppy. When the conductor holds up the f card, we play or trigger our familiar song with a strong, steady sound; when the p card appears, we switch right away to a gentle, quiet level while keeping the very same tempo.",
    guided: {
      prompt: "Your teacher holds up the bold letter f card while your class plays 'Twinkle, Twinkle' on rhythm sticks and sound pads. How should you play?",
      choices: [
        "With a strong, full, comfortable forte sound",
        "With a barely audible whisper",
        "By stopping every instrument until the card disappears",
      ],
      correct: 0,
      hint: "The letter f starts the music word forte, meaning strong and full.",
    },
    practice: {
      prompt: "Noah directs a familiar lullaby by pointing to the p card on his AAC board. Which musical sound matches the symbol Noah chose?",
      choices: [
        "A strong, bold marching sound",
        "A soft, gentle piano sound",
        "A speeded-up rhythm played twice as quickly",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each music sign or classroom example to forte (f) or piano (p).",
      pairs: [
        ["Symbol f", "Strong and full sound"],
        ["Symbol p", "Soft and gentle sound"],
        ["Gentle lullaby played quietly on bells", "Piano (p)"],
        ["Bold parade refrain played strongly on drums", "Forte (f)"],
      ],
    },
    check: {
      prompt: "You hear a short recording of 'Row, Row, Row Your Boat' played gently and softly from start to finish. Which printed letter card do you tap to match what you heard?",
      choices: [
        "The f card for forte",
        "The quarter-rest card for total silence",
        "The p card for piano",
      ],
      correct: 2,
    },
    reteach:
      "Let's link each letter sign to a friendly picture you already know. Hold up the big bold f card: forte feels like a confident, full voice announcing 'Welcome to music!'—strong and clear, yet always easy on our ears. Now hold up the gentle p card: piano feels like tiptoeing past a napping kitten—light, soft, and careful. Try tapping your lap or an accessible pad four times at f, then four times at p, keeping your steady beat the exact same speed both times.",
    transfer: {
      setting: "leading a classroom parade",
      prompt: "During a classroom music parade, you are the dynamic conductor holding the f and p cards. You want the class to walk quietly past the library door without changing their steady marching beat. Which card do you show?",
      choices: [
        "The bold f card so everyone plays louder",
        "The gentle p card so everyone plays softly",
        "A high-pitch arrow so everyone sings higher",
      ],
      correct: 1,
    },
    show: {
      prompt: "You perform two verses of a familiar song: verse 1 follows the p card and verse 2 follows the f card. Which description shows both dynamic signs clearly?",
      choices: [
        "Both verses played at the exact same comfortable volume while verse 2 speeds up",
        "Verse 1 played loudly and strongly for f, followed by verse 2 played softly for p",
        "Verse 1 played softly for p, then verse 2 played strongly and comfortably for f",
      ],
      correct: 2,
      rubric: {
        what: "performing or directing a familiar song at contrasting comfortable forte (f) and piano (p) levels and matching each sound to its symbol",
        notYet: "Plays both cues at the same loudness, changes tempo instead of loudness, or picks the opposite symbol card.",
        partly: "Shows a clear difference between f and p after an adult models one strong beat and one gentle beat.",
        yes: "Switches reliably between comfortable forte and piano on cue and matches each resulting sound to f or p via pointing or AAC.",
      },
    },
  },

  "aivo.music.1.describe-with-cards": {
    materials: "three listening-card pairs (forte/piano, quick/slow, smooth/detached), an audio player with replay, and an AAC board",
    teach:
      "When we listen closely to a piece of music, we can describe it with three helpful clues—just like describing a favorite pet! First, listen for loudness: is the clip strong (loud) or gentle (quiet)? Second, listen for tempo: does the steady beat move briskly or slowly? Third, listen for articulation: do the notes connect smoothly or bounce in short, choppy steps? You can replay the clip as many times as you like and pick one card from each pair on your table or AAC board to build a full three-card music description.",
    guided: {
      prompt: "Listen to a gentle flute lullaby: the volume is soft, the steady beat moves slowly, and every note flows smoothly into the next. Which three-card set fits this clip?",
      choices: [
        "Loud, quick, choppy",
        "Loud, slow, choppy",
        "Quiet, slow, smooth",
      ],
      correct: 2,
      hint: "Check each clue one at a time: soft volume, slow beat, and connected notes.",
    },
    practice: {
      prompt: "You replay a playful marching clip on brass and snare drum. The sound is strong and bold, the beat moves briskly, and the notes are short and crisp. Which set of three cards describes this recording?",
      choices: [
        "Loud, brisk, choppy",
        "Quiet, brisk, smooth",
        "Loud, slow, smooth",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each listening card to the musical question it helps you answer.",
      pairs: [
        ["Quiet or loud card", "Loudness (dynamics)"],
        ["Slow or brisk card", "Beat speed (tempo)"],
        ["Smooth or choppy card", "Connected or separated notes"],
        ["Replaying a short clip", "Checking each musical clue"],
      ],
    },
    check: {
      prompt: "Sam listens to a quiet, quick, choppy woodblock piece and picks the 'loud' card because the beat feels lively. What helps Sam check his loudness card?",
      choices: [
        "Trade his brisk tempo card for a smooth legato card instead",
        "Replay the clip and check soft versus strong apart from tempo",
        "Pick only one card instead of describing loudness, tempo, and smoothness",
      ],
      correct: 1,
    },
    reteach:
      "Describing three musical clues at once can feel busy, so let's listen three separate times—one job per listen! On listen 1, put your fingers near your ears and choose only loudness: loud or quiet? On listen 2, tap the steady beat on your knee and choose only tempo: quick or slow? On listen 3, trace the notes in the air and choose only connection: smooth ribbon or choppy raindrops? Put your three chosen cards in a neat row to share your whole musical description!",
    transfer: {
      setting: "picking movie-scene music",
      prompt: "Your class wants background music for a cartoon mouse tiptoeing rapidly across a wooden floor. Which three-card plan best fits the tiptoeing mouse?",
      choices: [
        "Loud, slow, smooth like a sleepy whale",
        "Loud, slow, choppy like heavy footsteps",
        "Quiet, brisk, choppy like tiny quick tiptoes",
      ],
      correct: 2,
    },
    show: {
      prompt: "You hear a strong cello melody with a slow, steady beat and long connected notes. After replaying if needed, which three-card description matches the clip?",
      choices: [
        "Loud, slow, smooth",
        "Quiet, quick, choppy",
        "Quiet, slow, choppy",
      ],
      correct: 0,
      rubric: {
        what: "selecting accurate loudness, tempo, and articulation cards to build a three-part description of a short musical clip",
        notYet: "Chooses only one descriptor, confuses beat speed with loudness, or picks cards unrelated to the clip.",
        partly: "Identifies two of the three musical clues independently and fixes the third after a targeted replay.",
        yes: "Selects matching loudness, tempo, and smoothness cards via table cards or AAC and points out a sound clue for each.",
      },
    },
  },

  "aivo.music.1.move-to-sections": {
    materials: "two colored movement scarves, section picture cards (sun and moon), and an AAC movement cue strip",
    teach:
      "Many musical pieces are built from distinct parts called sections, like rooms in a house! Listen carefully to the first tune—let's call it the Sun section—and give it one clear movement, such as swaying our scarf side to side or tapping our shoulders. When the melody and mood clearly shift to a brand-new tune—the Moon section—we switch right at that doorway to a contrasting movement, such as floating circles or knee pats. If the opening Sun tune comes back later, we return right back to our Sun movement!",
    guided: {
      prompt: "You sway your scarf side to side during the opening marching tune. Suddenly the drums stop and a soft, gliding flute tune begins. What should you do right when that new section starts?",
      choices: [
        "Keep swaying side to side so your movement never changes",
        "Switch to your contrasting second movement to show the new section",
        "Stop listening because the piece must be finished",
      ],
      correct: 1,
      hint: "A brand-new tune means we stepped into a new musical section that needs its own movement.",
    },
    practice: {
      prompt: "During Section 1, you tap your knees gently. During Section 2, you wave a ribbon overhead. Near the end of the piece, the exact tune from Section 1 returns. Which movement shows you noticed the return?",
      choices: [
        "Return to tapping your knees gently to match Section 1",
        "Invent a brand-new third movement even though the first tune returned",
        "Keep waving the ribbon overhead from Section 2",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each listening moment in a piece to the movement or AAC choice that shows its musical section.",
      pairs: [
        ["Opening bright melody starts", "First movement (Sun card)"],
        ["Brand-new contrasting melody begins", "Second movement (Moon card)"],
        ["Opening bright melody comes back", "First movement (Sun card)"],
        ["Contrasting melody repeats again", "Second movement (Moon card)"],
      ],
    },
    check: {
      prompt: "Why do we choose two clearly different movements—such as seated hand sways for Part 1 and finger taps for Part 2—when moving to sections?",
      choices: [
        "So everyone uses more energy before the middle of the piece",
        "Because every new section of music must be played on drums",
        "So watchers and AAC cards clearly show when a new part starts",
      ],
      correct: 2,
    },
    reteach:
      "Let's listen once without moving at all, just watching two picture cards on the board: a bright yellow Sun card and a calm blue Moon card. While the opening tune plays, I point to the Sun card and sway my hands like sunbeams. Listen closely—right when the music switches to a brand-new sound, my finger slides over to the Moon card and my hands trace a slow round moon! Now try with replay: touch the Sun card or make your Sun motion first, then switch cleanly at the doorway when the Moon part arrives.",
    transfer: {
      setting: "during an assembly dance",
      prompt: "At a school music assembly, a folk song plays a lively clapping verse, shifts to a smooth floating chorus, and finishes with the lively clapping verse again. Which movement plan fits all three parts?",
      choices: [
        "Clap softly on the verse, glide on the chorus, and clap on the return",
        "Glide arms smoothly through every verse and chorus from start to end",
        "Clap on the verse, keep clapping on the chorus, and stop on the return",
      ],
      correct: 0,
    },
    show: {
      prompt: "You hear a short piece with an opening march, a contrasting gentle middle lullaby, and a return of the opening march. How do you show the sections using movements or AAC section buttons?",
      choices: [
        "Use Movement 1 for the march, then Movement 2 for both the lullaby and the final march",
        "Use Movement 1 on the march, switch to Movement 2 on the lullaby, and bring Movement 1 back",
        "Switch movements randomly on every single beat even inside the exact same melody section",
      ],
      correct: 1,
      rubric: {
        what: "assigning contrasting movements or AAC cues to musical sections, changing cleanly at section boundaries, and returning to the opening movement when it recurs",
        notYet: "Keeps one unchanged movement across contrasting sections or changes movements randomly without matching section boundaries.",
        partly: "Switches to the contrasting movement at the boundary after an adult gives a visual card cue, or needs a prompt to return to Movement 1.",
        yes: "Changes cleanly between contrasting movements or AAC cues at section boundaries and brings back the first movement when the opening section returns.",
      },
    },
  },

  "aivo.music.1.voices-or-instruments": {
    materials: "picture and AAC cards showing singing voices, classroom instruments, and both together, plus an audio clip player",
    teach:
      "Music can be made by human singing voices, by instruments like pianos and drums, or by voices and instruments working together as a team! When you listen to a recording, pause and ask two careful questions: Do I hear people singing or humming? Do I hear instruments strumming, tapping, or blowing? If you hear only singers, pick the Voices card. If you hear only instruments with zero singing, pick the Instruments card. If you hear singers AND instruments playing at the same time, pick the Both Together card!",
    guided: {
      prompt: "You listen to a children's choir singing 'Frère Jacques' with no piano, guitar, or drums playing in the background. Which picture card matches this recording?",
      choices: [
        "Voices only",
        "Instruments only",
        "Both voices and instruments",
      ],
      correct: 0,
      hint: "Listen carefully to the background—are any instruments playing, or only people singing?",
    },
    practice: {
      prompt: "A recording plays a cheerful melody on violin, flute, and hand drum with nobody singing or humming at all. Which category card belongs with this clip?",
      choices: [
        "Singing voices only",
        "Voices and instruments mixed together",
        "Instruments only",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each short musical recording into Voices only, Instruments only, or Both together.",
      pairs: [
        ["A singer humming a lullaby with no accompaniment", "Voices only"],
        ["A brass band marching with trumpets and drums", "Instruments only"],
        ["A folk singer strumming an acoustic guitar while singing", "Both together"],
        ["A solo xylophone playing a bright melody", "Instruments only"],
      ],
    },
    check: {
      prompt: "Devon replays a recording and hears a singer singing words while a piano plays chords underneath. Which single card should Devon select on his AAC board?",
      choices: [
        "The Voices-only card because the singer is easy to hear",
        "The Both card because singing voices and an instrument sound together",
        "The Instruments-only card because the piano is playing",
      ],
      correct: 1,
    },
    reteach:
      "Sometimes an instrument plays softly behind a singer, so replaying the clip helps our ears catch every sound! Place three cards in front of you: a Microphone/Singer card, a Guitar/Drum card, and a Together card showing both. First, replay the clip and listen just for human voices—do people sing? Next, replay the clip and listen behind or around the melody—do any instruments play? Two 'yes' answers mean pick the Both card; only one 'yes' tells you Voices or Instruments!",
    transfer: {
      setting: "riding in the car",
      prompt: "On the radio during a car ride, a song begins with just a drumbeat and guitar, and then a singer joins in singing the chorus with the band. Once the singer joins the band, which card fits the sound?",
      choices: [
        "Instruments only because the guitar started first",
        "Both voices and instruments playing together",
        "Voices only because the singer sings the main words",
      ],
      correct: 1,
    },
    show: {
      prompt: "You hear three short clips with replay available: Clip A is solo piano, Clip B is a group singing without accompaniment, and Clip C is a singer with guitar. Which set of labels matches A, B, and C in order?",
      choices: [
        "A: Voices, B: Instruments, C: Instruments",
        "A: Both, B: Voices, C: Instruments",
        "A: Instruments, B: Voices, C: Both",
      ],
      correct: 2,
      rubric: {
        what: "sorting musical recordings into voices only, instruments only, or both voices and instruments using picture cards or AAC",
        notYet: "Places mixed voice-and-instrument clips into only one single category or selects cards without listening to the clip.",
        partly: "Sorts pure voice and pure instrument clips accurately and identifies a mixed clip as both after a replay prompt.",
        yes: "Uses replay as needed to sort voice-only, instrument-only, and mixed clips accurately via pointing, cards, or AAC.",
      },
    },
  },

  "aivo.music.1.play-from-icons": {
    materials: "a xylophone with two removable bars (sol and mi), a left-to-right high/low icon strip, and accessible pitch pads",
    teach:
      "Before reading fancy music notes, we can read a tune from simple picture icons! Look at this strip with two shelves: icons sitting on the top shelf stand for the higher pitch—the smaller xylophone bar, sol—and icons sitting on the bottom shelf stand for the lower pitch—the larger bar, mi. Just like reading a storybook, we follow the strip from left to right, one picture at a time. When you tap a bar or accessible pitch pad, listen right away to check that a top-shelf picture produced your higher note and a bottom-shelf picture produced your lower note!",
    guided: {
      prompt: "Read this left-to-right icon strip of stars: HIGH, HIGH, LOW, HIGH. Which bar sequence on your two-bar xylophone matches the strip?",
      choices: [
        "Low, low, high, low",
        "High, low, high, low",
        "High, high, low, high",
      ],
      correct: 2,
      hint: "Follow each star from left to right: two top stars, then one bottom star, then one top star.",
    },
    practice: {
      prompt: "On your xylophone, the smaller bar makes the higher pitch and the larger bar makes the lower pitch. Your icon strip shows: bottom bird, top bird, bottom bird, bottom bird. Which order of bars should you strike?",
      choices: [
        "Small bar, large bar, small bar, small bar",
        "Large bar, small bar, large bar, large bar",
        "Large bar four times in a row",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each visual clue on a two-pitch icon strip to what it tells you to play.",
      pairs: [
        ["Icon placed on the upper row", "Play the higher pitch bar"],
        ["Icon placed on the lower row", "Play the lower pitch bar"],
        ["Reading arrow pointing left to right", "Order of notes from first to last"],
        ["Two identical upper-row icons side by side", "Play the higher pitch twice"],
      ],
    },
    check: {
      prompt: "Elena reads the strip HIGH, LOW, LOW, HIGH on her accessible two-note sound pad, but she hears high, high, low, high. Which icon did not match the note she pressed?",
      choices: [
        "Icon 2 (shown as low)",
        "Icon 1 (shown as high)",
        "Icon 4 (shown as high)",
      ],
      correct: 0,
    },
    reteach:
      "Let's connect your eyes, hands, and ears one icon at a time! Place a sticky arrow at the left side of the strip so we always start on the left. Before playing the whole row, tap the two bars once each so your ears remember: small bar is high (top shelf), larger bar is low (bottom shelf). Now slide a pointer finger under Icon 1—is it high or low? Play that matching bar and nod if the sound fits. Slide to Icon 2, play, and check. Going one icon at a time turns pictures right into a tune!",
    transfer: {
      setting: "playing doorway chimes",
      prompt: "You arrange four magnetic stars on a fridge—top, bottom, top, bottom—to make a tiny chime tune on two desk bells. Starting on the left, which pitch pattern will ring out?",
      choices: [
        "Low, low, high, high",
        "High, high, low, low",
        "High, low, high, low",
      ],
      correct: 2,
    },
    show: {
      prompt: "A left-to-right strip shows four clouds: LOW, HIGH, HIGH, LOW. After checking your two pitch bars or accessible buttons, which performed sequence matches the icons?",
      choices: [
        "Lower pitch, higher pitch, higher pitch, lower pitch in steady order",
        "Higher pitch, lower pitch, lower pitch, higher pitch in steady order",
        "Lower pitch, higher pitch, lower pitch, higher pitch",
      ],
      correct: 0,
      rubric: {
        what: "reading a left-to-right strip of high and low pitch icons and playing the matching two-pitch sequence accurately",
        notYet: "Reads right to left, confuses the higher and lower bars, or plays without tracking the icon strip.",
        partly: "Plays the matching two-pitch sequence accurately when an adult slides a finger under each icon.",
        yes: "Tracks left to right across the icon strip, produces the matching high/low notes on bars or pitch controls, and self-checks each pitch.",
      },
    },
  },

  "aivo.music.1.read-stick-notation": {
    materials: "craft sticks arranged as single stems and beamed pairs, a four-beat strip, and rhythm sticks or a tap pad",
    teach:
      "We can write rhythms quickly with stick notation—simple straight lines that look just like craft sticks! One single upright stem stands for ta, which means one sound on that beat. Two stems joined across the top by a flat beam stand for ti-ti, which means two equal short sounds squeezed neatly inside one beat. Keep a steady, comfortable pulse as your eyes move left to right across four beats, clapping, tapping an adapted pad, or sequencing playback so every single stem gets one sound and every beamed pair gets two equal sounds.",
    guided: {
      prompt: "Read this four-beat stick notation strip from left to right: single stem, beamed pair, single stem, single stem (|  ∏  |  |). How do you clap or tap it?",
      choices: [
        "Ti-ti, ta, ti-ti, ta",
        "Ta, ti-ti, ta, ta",
        "Ta, ta, ta, ta",
      ],
      correct: 1,
      hint: "Only beat 2 has a connecting beam across the top for two quick equal sounds.",
    },
    practice: {
      prompt: "A four-beat stick strip shows: beamed pair, beamed pair, single stem, beamed pair (∏  ∏  |  ∏). How many total sounds will you tap across all four beats?",
      choices: [
        "Seven sounds (two, two, one, two)",
        "Four sounds (one on every beat)",
        "Eight sounds (two on every beat)",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each stick-notation picture to its rhythm syllable and sound count per beat.",
      pairs: [
        ["One single stem (|)", "Ta — one sound in one beat"],
        ["Two stems joined by a beam (∏)", "Ti-ti — two equal sounds in one beat"],
        ["Strip |  |  ∏  |", "Ta, ta, ti-ti, ta"],
        ["Strip ∏  |  ∏  |", "Ti-ti, ta, ti-ti, ta"],
      ],
    },
    check: {
      prompt: "While reading the strip |  ∏  ∏  |, Theo taps one sound on beat 1, then stops keeping the steady pulse and rushes through beats 2 and 3. What should Theo keep steady underneath every single stem and beamed pair?",
      choices: [
        "Switching to a stronger volume on every single upright stem",
        "Adding an extra fifth beat right at the end of the strip",
        "One even beat so each beamed pair fits inside a single beat",
      ],
      correct: 2,
    },
    reteach:
      "Let's build stick notation right on four big heart-shaped beat mats! Place one craft stick standing tall on Heart 1—tap once: 'ta.' Now place two craft sticks standing side by side on Heart 2, and lay a bridge stick flat across their tops to tie them into a pair—tap twice evenly inside that one heart: 'ti-ti.' Touch each heart in a steady heartbeat pulse while whispering the stems and beams: one stick equals one tap, bridged pair equals two equal taps.",
    transfer: {
      setting: "clapping a jump-rope chant",
      prompt: "Your friend writes the rhythm of a four-beat playground chant with chalk sticks on the sidewalk: ∏  |  |  ∏. Reading left to right, which spoken rhythm matches the sidewalk chalk?",
      choices: [
        "Ta, ti-ti, ti-ti, ta",
        "Ti-ti, ta, ta, ti-ti",
        "Ti-ti, ti-ti, ta, ta",
      ],
      correct: 1,
    },
    show: {
      prompt: "Look at the stick notation strip: |  |  ∏  ∏. When you tap, clap, or program this four-beat pattern at a steady tempo, which sequence matches the stems and beams?",
      choices: [
        "Two equal sounds, two equal sounds, one sound, one sound",
        "One sound, two equal sounds, one sound, two equal sounds",
        "One sound, one sound, two equal sounds, two equal sounds",
      ],
      correct: 2,
      rubric: {
        what: "decoding four-beat stick notation of single stems (ta) and beamed pairs (ti-ti) into steady one-sound and two-sound beats",
        notYet: "Gives every beat one tap regardless of beams, or pauses between symbols instead of holding a steady pulse.",
        partly: "Reads stems and beams accurately after an adult models the pulse and speaks 'ta' and 'ti-ti' on the first two beats.",
        yes: "Reads left to right and performs or programs one-event and two-event beats accurately at a steady tempo.",
      },
    },
  },

  "aivo.music.1.write-heard-rhythms": {
    materials: "craft sticks or magnetic ta and ti-ti tiles, a four-beat magnetic mat, and a replayable rhythm player",
    teach:
      "Just like writing down a story so you can read it tomorrow, you can write down a rhythm you hear! First, listen to the whole four-beat rhythm while pointing across four empty boxes: beat 1, beat 2, beat 3, beat 4. Replay the pattern as often as you need, listening to one box at a time: did that beat hold one steady sound (ta) or two equal short sounds (ti-ti)? Place your matching stick card or select it by eye gaze or AAC, and then tap your finished row to check that it matches the recording!",
    guided: {
      prompt: "Listen to this four-beat clapped rhythm: tap, tap-tap, tap, tap-tap. Which row of rhythm cards records what you just heard?",
      choices: [
        "Ta, ti-ti, ta, ti-ti",
        "Ti-ti, ta, ti-ti, ta",
        "Ta, ta, ti-ti, ti-ti",
      ],
      correct: 0,
      hint: "Listen to beat 1 first: did it have one sound or two short sounds?",
    },
    practice: {
      prompt: "You replay a drum recording and hear: one sound on beat 1, one sound on beat 2, two short equal sounds on beat 3, and one sound on beat 4. Which stick-notation row matches the recording?",
      choices: [
        "∏  |  |  |",
        "|  ∏  ∏  |",
        "|  |  ∏  |",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each heard four-beat sound pattern to its written rhythm cards.",
      pairs: [
        ["Tap-tap, tap, tap, tap", "Ti-ti, ta, ta, ta"],
        ["Tap, tap, tap, tap-tap", "Ta, ta, ta, ti-ti"],
        ["Tap-tap, tap-tap, tap, tap", "Ti-ti, ti-ti, ta, ta"],
        ["Tap, tap-tap, tap-tap, tap", "Ta, ti-ti, ti-ti, ta"],
      ],
    },
    check: {
      prompt: "After placing four tiles on her magnetic mat to match a recording, Priya taps her written tiles and plays the recording again. Why is checking playback against the model a smart final step?",
      choices: [
        "Because every written rhythm must end with two beamed pairs",
        "It helps her spot any beat that needs swapping to match",
        "It erases the original recording so nobody else can hear it",
      ],
      correct: 1,
    },
    reteach:
      "When four beats go by quickly, break the job into two smaller halves! Put your left hand over boxes 3 and 4 so you only listen to boxes 1 and 2 first. Replay the rhythm and ask: did box 1 have one tap or two taps? Place that card! Did box 2 have one tap or two taps? Place that card! Now uncover boxes 3 and 4, replay the pattern, and place the last two cards. Finally, read your whole row aloud beside the replay to confirm every single beat matches.",
    transfer: {
      setting: "saving a favorite drumbeat",
      prompt: "Your friend invents a cool locker-room rhythm—tap-tap, tap, tap-tap, tap-tap—and asks you to save it on cards before recess ends. Which card strip saves your friend's exact rhythm?",
      choices: [
        "Ti-ti, ta, ti-ti, ti-ti",
        "Ta, ti-ti, ta, ta",
        "Ti-ti, ti-ti, ta, ti-ti",
      ],
      correct: 0,
    },
    show: {
      prompt: "Listen to this four-beat model (with replay available): tap, tap-tap, tap, tap. Which written card row records the exact rhythm you heard?",
      choices: [
        "Ti-ti, ti-ti, ta, ta",
        "Ta, ti-ti, ta, ta",
        "Ta, ta, ti-ti, ta",
      ],
      correct: 1,
      rubric: {
        what: "listening to a four-beat quarter/eighth rhythm with replay and notating it accurately with cards, sticks, or AAC",
        notYet: "Places cards in an order that does not reflect one-sound versus two-sound beats, or leaves beats blank.",
        partly: "Notates the first two beats accurately and completes beats three and four after an adult replays the pattern beat by beat.",
        yes: "Assembles matching ta and ti-ti notation for all four heard beats and verifies the written strip against playback.",
      },
    },
  },

  "aivo.music.1.echo-three-note-patterns": {
    materials: "three color-coded resonator bells (mi, re, do), a mallet, and accessible three-note pitch buttons",
    teach:
      "A tiny melody can be built from just three neighboring pitches: mi (the highest of the three), re (the middle step), and do (the home note at the bottom). Like walking down three porch steps—mi, re, do—or climbing right back up—do, re, mi—the order of the three notes gives each little phrase its own tune! Listen calmly to the whole three-note phrase first, picture the stair steps in your mind, and then echo the same pitches in the same order with your singing voice, resonator bells, or accessible pitch buttons.",
    guided: {
      prompt: "Listen as Cadence plays three bells stepping downward: mi, re, do. To echo this exact phrase on your bells or note buttons, which order do you play?",
      choices: [
        "Do, re, mi stepping upward",
        "Mi, mi, do skipping the middle note",
        "Mi, re, do stepping downward",
      ],
      correct: 2,
      hint: "Follow the three porch steps from the top note mi down through the middle to home note do.",
    },
    practice: {
      prompt: "You hear a three-note tune that starts on the bottom home note, climbs to the middle note, and finishes on the highest of the three notes. Which syllable pattern echoes what you heard?",
      choices: [
        "Re, do, mi",
        "Do, re, mi",
        "Mi, do, re",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each three-note pitch shape to the mi-re-do pattern that fits it.",
      pairs: [
        ["Stepping straight down three stairs", "Mi, re, do"],
        ["Climbing straight up three stairs", "Do, re, mi"],
        ["Start low, step up once, come back home", "Do, re, do"],
        ["Start high, step down once, return high", "Mi, re, mi"],
      ],
    },
    check: {
      prompt: "A friend echoes the model 'mi, re, do' by playing 'mi, do, re.' What happened to the last two notes of the echo?",
      choices: [
        "The middle note re and bottom note do traded places",
        "All three notes were played in the exact modeled order",
        "The friend added a fourth note at the beginning",
      ],
      correct: 0,
    },
    reteach:
      "Let's show the three notes with gentle hand levels before we sing or tap! Touch your lap for low do, touch your tummy for middle re, and touch your shoulders for higher mi. Listen while I play 'mi, re, do' and move your hands with me: shoulders, tummy, lap! Pause and breathe—no rush at all. Now touch those same three spots—or press the matching color buttons—in that exact order so your melody echoes every note cleanly.",
    transfer: {
      setting: "singing a familiar game tune",
      prompt: "The opening three notes of 'Hot Cross Buns' walk straight down from highest to middle to home note. If you echo those first three notes on your bells or voice, which pattern do you perform?",
      choices: [
        "Do, re, mi walking upward",
        "Re, mi, do jumping around",
        "Mi, re, do walking downward",
      ],
      correct: 2,
    },
    show: {
      prompt: "Cadence plays a calm three-note call: do, mi, re (bottom, top, middle). After listening unhurriedly, which choice echoes the three pitches in the right order?",
      choices: [
        "Bottom note do, top note mi, then middle note re",
        "Top note mi, middle note re, then bottom note do",
        "Bottom note do, middle note re, then top note mi",
      ],
      correct: 0,
      rubric: {
        what: "echoing a modeled three-note mi-re-do melody in the correct pitch order using voice, barred instrument, or accessible note controls",
        notYet: "Plays or sings a single unchanging pitch or scrambles the order of the three modeled notes.",
        partly: "Matches the starting pitch and direction after an adult shows hand levels or color-coded bells during replay.",
        yes: "Listens unhurriedly and reproduces all three modeled pitches in order via voice, barred instrument, or accessible note controls.",
      },
    },
  },

  "aivo.music.1.match-a-pitch": {
    materials: "five desk bells in a row (C, D, E, F, G), a felt mallet, and a five-pad digital pitch selector with replay",
    teach:
      "Finding a matching pitch is like finding the exact twin of a musical sound! Imagine five bells lined up in order from lowest (C) to highest (G), all played at the same comfortable loudness. First, listen closely to the mystery reference note—maybe you hum it softly inside your head or replay it twice. Then test one bell or digital pad at a time and listen side by side: does your test sound higher, lower, or like an exact twin that blends right into the reference note? Take your time and replay the pair to be sure!",
    guided: {
      prompt: "Cadence plays a mystery reference pitch on bell E. You test bell C and notice your bell sounds clearly lower than the reference note. Which direction along the five bells (C-D-E-F-G) should you search next?",
      choices: [
        "Stay on bell C and strike it a little harder instead",
        "Move upward to higher bells D and E until they match",
        "Stop searching because low bells cannot guide your ear",
      ],
      correct: 1,
      hint: "Because bell C sounded too low, move toward the higher side of the row to climb up to the twin.",
    },
    practice: {
      prompt: "You hear a reference tone and test bell G, which rings noticeably higher than the reference tone. What is your smartest next step on the five-bell row?",
      choices: [
        "Test lower bells down from G and replay to compare",
        "Tap bell G more softly so the pitch sounds lower",
        "Pick the very first bell without replaying the tone",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each listening clue when testing a bell against a reference pitch to what it tells you.",
      pairs: [
        ["The two tones blend smoothly like sound twins", "Exact pitch match"],
        ["Your test bell sounds deeper than the model", "Search higher"],
        ["Your test bell sounds squeakier than the model", "Search lower"],
        ["Playing both notes at the same soft volume", "Fair pitch check"],
      ],
    },
    check: {
      prompt: "Why do we keep the reference note and our test bell at the same comfortable loudness when searching for a pitch match?",
      choices: [
        "Because soft notes always have a lower pitch than loud notes",
        "Because matching volume makes all five bells sound identical",
        "So we compare pitch fairly without loudness distracting us",
      ],
      correct: 2,
    },
    reteach:
      "Let's play 'Pitch Detective' without any rush at all! Press replay on the mystery note and hum a gentle 'mmm'—or picture where it sits on our five-step bell row. Tap one bell gently, then replay the mystery note right beside it: 'mystery, then mine.' If your sound is lower than the mystery note, slide your finger one bell up and compare again. If your sound is higher, slide one bell down. When 'mystery' and 'mine' sound like identical twins, you found the match!",
    transfer: {
      setting: "tuning a classroom chime",
      prompt: "Your teacher's chime rings out a steady pitch, and you have five digital pitch pads in front of you. You test Pad 4 and hear it blend seamlessly with the teacher's chime when replayed side by side. What did you confirm?",
      choices: [
        "Pad 4 matches the teacher's chime pitch",
        "Pad 4 is louder than the other four pads",
        "Pad 4 plays a longer rhythm than the teacher's chime",
      ],
      correct: 0,
    },
    show: {
      prompt: "Within a five-note set (C, D, E, F, G), you test notes against a reference pitch of F. Bell D sounds too low, bell G sounds slightly too high, and bell F blends seamlessly when replayed beside the model. Which choice explains your match?",
      choices: [
        "Bell D matches because low bells sit near the bottom",
        "Bell G matches because high bells sound extra bright",
        "Bell F matches because replaying shows the same pitch",
      ],
      correct: 2,
      rubric: {
        what: "searching within a five-note range to match a reference pitch and verifying the match through side-by-side replay",
        notYet: "Selects a note without comparing to the reference pitch, or confuses louder/softer volume with higher/lower pitch.",
        partly: "Finds the matching pitch after an adult narrows the choice to two neighboring bells and replays the reference note.",
        yes: "Adjusts higher or lower across a five-note set, locates the matching pitch via voice, instrument, or pad, and verifies by replaying the pair.",
      },
    },
  },

  "aivo.music.1.steps-versus-leaps": {
    materials: "a five-bar xylophone (C through G), stairs-step and frog-leap picture cards, and labeled pitch tiles",
    teach:
      "A melody can travel from note to note in two exciting ways: by step or by leap! A step moves to the very next neighboring note right beside it—like walking carefully from C up to D, or down from E to D, without skipping a single bar on the xylophone. A leap jumps right over one or more notes in the middle—like a frog hopping from C all the way over D and E to land on F or G! You can show a step with a small footstep or touching the stairs card, and show a leap with a gentle hop, wide arm arc, or tapping the frog-leap card.",
    guided: {
      prompt: "Look at five xylophone bars lined up in order: C, D, E, F, G. Cadence plays bar C and then immediately plays its next-door neighbor bar D. Is C to D a step or a leap?",
      choices: [
        "A step, because D sits right beside C",
        "A leap, because the melody climbed higher",
        "A rest, because two different bars played",
      ],
      correct: 0,
      hint: "Check whether any bar sits empty between C and D.",
    },
    practice: {
      prompt: "You hear a tune start on bar C and jump right over D and E to land on bar F. Which picture card and label describe this melodic move?",
      choices: [
        "The stairs card for a neighboring step",
        "The repeat card for staying on one pitch",
        "The frog card for a skipped leap",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Sort each pair of notes from the five-bar set (C, D, E, F, G) into Step (neighbors) or Leap (skips over notes).",
      pairs: [
        ["Bar D moving up to bar E", "Step"],
        ["Bar C jumping up to bar G", "Leap"],
        ["Bar F moving down to bar E", "Step"],
        ["Bar G jumping down to bar D", "Leap"],
      ],
    },
    check: {
      prompt: "Marcus thinks moving from bar G down to bar F must be a leap because the sound went downward. What is true about steps and leaps?",
      choices: [
        "All upward moves are steps and all downward moves are leaps",
        "Steps move to neighbors either way; leaps skip notes either way",
        "Only the highest bar on a five-bar xylophone can make a leap",
      ],
      correct: 1,
    },
    reteach:
      "Lay five labeled pitch tiles in a straight row on the table: C, D, E, F, G. Place two fingers side by side on C and D—they touch like neighbors living next door! Whenever a tune travels to a next-door bar (C to D, E to F, or G down to F), that close move is a step. Now put one finger on C and stretch another finger to G—look at D, E, and F sitting skipped in the middle! Whenever notes get skipped in between, show a wide hand arc or tap your Frog-Leap card.",
    transfer: {
      setting: "noticing a familiar lullaby",
      prompt: "In 'Twinkle, Twinkle, Little Star,' the melody starts on C and then jumps right over D, E, and F to land high on G ('Twinkle, twin-kle'). What kind of melodic move happens between those first two different pitches?",
      choices: [
        "A tiny neighboring step",
        "A wide skipped leap",
        "A repeated same note",
      ],
      correct: 1,
    },
    show: {
      prompt: "Cadence asks you to show one step and one leap on your five labeled pitch tiles (C, D, E, F, G). Which pair of examples demonstrates a step first and a leap second?",
      choices: [
        "Playing D to E for the step, then playing C to F for the leap",
        "Playing C to G for the step, then playing E to F for the leap",
        "Playing E to E for the step, then playing D to D for the leap",
      ],
      correct: 0,
      rubric: {
        what: "classifying heard melodic moves as steps or leaps and demonstrating each on labeled note controls",
        notYet: "Confuses upward/downward direction with step/leap, or selects the same card for neighboring and skipped intervals.",
        partly: "Sorts wide leaps from neighboring steps after seeing the bars visually on a five-bar xylophone.",
        yes: "Identifies audible steps and leaps via gesture, icon, or AAC and demonstrates a neighboring step and a skipped leap on labeled pitch controls.",
      },
    },
  },

  "aivo.music.1.beat-versus-rhythm": {
    materials: "heart-shaped steady-beat cards, word-syllable strips for a familiar rhyme, and two contrasting tap pads",
    teach:
      "Every song has two rhythmic layers happening at the very same time! The first layer is the steady beat—like the regular tick-tock of a clock or your calm heartbeat that never speeds up or changes its spacing. The second layer is the rhythm of the words—the changing pattern of one sound or two quick sounds that matches every syllable we sing or speak! You can march or tap Pad A evenly for the steady beat while clapping or tapping Pad B to match the syllables of a familiar rhyme like 'Pease Porridge Hot.'",
    guided: {
      prompt: "While chanting 'Ap-ple, pie, ap-ple, pie,' your feet march four even steady beats, and your hands clap every syllable of the words. Which layer stays completely even with one steady pulse per heart?",
      choices: [
        "The clapping of every word syllable",
        "Neither layer, because songs never keep an even pulse",
        "The marching steady beat",
      ],
      correct: 2,
      hint: "Think of the steady heartbeat underneath—it keeps the exact same even spacing while the words change.",
    },
    practice: {
      prompt: "On two digital tracks for 'Rain, Rain, Go A-way,' Track 1 clicks evenly on every beat (1, 2, 3, 4) while Track 2 plays the exact syllable sounds of the words ('Rain, rain, go a-way'). What does Track 2 show?",
      choices: [
        "The steady beat that never changes",
        "The word rhythm of every syllable",
        "The loudness markings of the song",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each description or song layer to Steady Beat or Rhythm of the Words.",
      pairs: [
        ["Even, regular pulse like a ticking clock", "Steady Beat"],
        ["Matches every spoken or sung syllable", "Rhythm of the Words"],
        ["Marching feet moving evenly under a rhyme", "Steady Beat"],
        ["Clapping 'lit-tle star' with two short taps then one", "Rhythm of the Words"],
      ],
    },
    check: {
      prompt: "In 'Star Light, Star Bright,' the first line has four words with one syllable each, so the word rhythm matches the beat. On 'I wish I may, I wish I might,' some beats hold two syllables. What happens to the steady beat during that second line?",
      choices: [
        "It keeps the exact same even pace under the words",
        "It doubles its speed to match every quick syllable",
        "It pauses until a one-syllable word returns again",
      ],
      correct: 0,
    },
    reteach:
      "Let's separate the two layers clearly on two bright pads or two spots on the table! Place a red Heart card on the left for Steady Beat, and a Word-Bubble card on the right for Word Rhythm. First, play ONLY the red Heart pad while speaking 'Twin-kle, twin-kle, lit-tle star'—notice how steady and unchanging your left hand feels! Next, play ONLY the Word-Bubble pad so your right hand taps every syllable: 'Twin-kle, twin-kle, lit-tle star.' Finally, try two partners or two programmed tracks together and point to the Heart card to name the steady layer.",
    transfer: {
      setting: "walking while singing outdoors",
      prompt: "As you stroll evenly down the sidewalk humming 'Old MacDonald Had a Farm,' your footsteps keep one calm regular pace while your humming changes from long to short word sounds. Which part of your body is keeping the steady beat?",
      choices: [
        "Your humming voice matching every syllable",
        "Your clapping hands on the animal sounds",
        "Your evenly spaced walking footsteps",
      ],
      correct: 2,
    },
    show: {
      prompt: "You coordinate two adapted pads for 'Baa, Baa, Black Sheep': Pad A keeps four steady even pulses while Pad B taps the syllables 'Baa, baa, black sheep, have you a-ny wool?' When Cadence asks which pad keeps the regular beat layer, which choice is right?",
      choices: [
        "Pad B, because it taps extra syllables on 'a-ny wool'",
        "Pad A, because it holds the unchanging steady pulse",
        "Both pads, because beat and word rhythm never differ",
      ],
      correct: 1,
      rubric: {
        what: "coordinating a steady beat layer alongside the word rhythm of a familiar song and identifying which layer remains regular",
        notYet: "Shifts the steady beat to match two-syllable words, or cannot distinguish the beat pad from the word-rhythm pad.",
        partly: "Keeps either the steady beat or the word rhythm accurately alone and identifies the steady layer with one visual heart cue.",
        yes: "Coordinates beat and word rhythm via march-and-clap, two adapted pads, or two tracks and points out the steady beat layer via pointing or AAC.",
      },
    },
  },

  "aivo.music.1.clap-quarter-eighth": {
    materials: "four beat-heart mats, large single-dot and double-dot counters, a hand drum, and an adapted percussion switch",
    teach:
      "A single steady beat is like a little musical box that can hold either one sound or two equal shorter sounds! When we put one sound inside a beat, it is a quarter note—ta—and it lasts the entire beat. When we split that exact same beat evenly in half, we fit two equal eighth notes—ti-ti—inside the space of one beat! Listen carefully when echoing mixed patterns of quarter notes and paired eighth notes: keep your single sounds full and your paired sounds crisp and twice as quick so both durations stay crystal clear.",
    guided: {
      prompt: "Cadence taps a steady four-beat echo pattern on the drum: one full sound on beat 1, two quick equal sounds on beat 2, one full sound on beat 3, and one full sound on beat 4. Which pattern echoes both durations accurately?",
      choices: [
        "Four slow single claps with no paired sounds",
        "Ta, ti-ti, ta, ta with a pair on beat 2",
        "Two quick paired claps on every single beat",
      ],
      correct: 1,
      hint: "Listen for the beat where two equal short sounds fit inside one single heartbeat.",
    },
    practice: {
      prompt: "You hear an echo pattern: ti-ti, ti-ti, ta, ta. How should the length of each 'ti' sound compare to the length of each 'ta' sound?",
      choices: [
        "Each single 'ti' lasts longer than a full 'ta'",
        "Each single 'ti' takes one whole beat like 'ta'",
        "Two equal 'ti' sounds share one full 'ta' beat",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each beat-box picture or drum echo to Quarter Note (one sound) or Paired Eighth Notes (two equal sounds).",
      pairs: [
        ["One large dot filling a single heart", "Quarter note (ta)"],
        ["Two small equal dots sharing one heart", "Paired eighth notes (ti-ti)"],
        ["Word 'pear' spoken inside one beat", "Quarter note (ta)"],
        ["Word 'ap-ple' spoken inside one beat", "Paired eighth notes (ti-ti)"],
      ],
    },
    check: {
      prompt: "While echoing 'ta, ti-ti, ta, ti-ti' at a comfortable pulse, Jordan claps six even, identical beats instead of making the pairs shorter. What changed in Jordan's pattern?",
      choices: [
        "The paired eighths stretched into slow quarter notes",
        "The steady quarter notes vanished from the pattern",
        "The clapping loudness shifted from forte to piano",
      ],
      correct: 0,
    },
    reteach:
      "Let's use yummy fruit words to feel one sound versus two equal sounds inside a steady beat! Tap four slow, calm beats on your knees: 1, 2, 3, 4. Now say 'plum' on beat 1—just one syllable fills the whole beat! Now say 'ap-ple' on beat 2—two quick equal syllables share that same single beat! Try 'plum, ap-ple, plum, ap-ple' while tapping your knee or adapted switch. Feel how 'ap-ple' never stretches the beat wider—it simply splits one beat cleanly in half!",
    transfer: {
      setting: "tapping fruit names at lunch",
      prompt: "At snack time, you tap the rhythm of four foods across four steady beats: 'grape, ber-ry, peach, mel-on.' Which beats hold paired eighth notes (two equal sounds)?",
      choices: [
        "Beats 2 and 4 ('ber-ry' and 'mel-on')",
        "Beats 1 and 3 ('grape' and 'peach')",
        "Every single beat holds paired eighth notes",
      ],
      correct: 0,
    },
    show: {
      prompt: "Cadence gives you a steady pulse and claps: ti-ti, ta, ti-ti, ta. When you echo on claps, a drum, or a sequenced pad, what keeps the two durations distinct?",
      choices: [
        "Clapping six equally slow beats with no quick paired sounds at all",
        "Two quick sounds on beats 1 and 3, and one sound on beats 2 and 4",
        "One long sound on beats 1 and 3, and silent rests on beats 2 and 4",
      ],
      correct: 1,
      rubric: {
        what: "echoing mixed quarter-note and paired eighth-note patterns while keeping one-sound and two-sound beats distinct at a steady pulse",
        notYet: "Claps all sounds at one uniform speed without fitting paired eighths inside a single beat.",
        partly: "Distinguishes quarter notes from paired eighths after an adult speaks fruit words or points to single-dot and double-dot hearts.",
        yes: "Echoes mixed quarter and paired-eighth patterns steadily via claps, adapted percussion, or sequenced playback with clear duration contrast.",
      },
    },
  },

  "aivo.music.1.hold-group-beat": {
    materials: "wooden rhythm sticks, a pulse-heart badge, an audio accompaniment track, and an accessible beat pad",
    teach:
      "Making music in a group is like building a sturdy bridge together—each team has an important job! Sometimes Team B claps a lively changing rhythm like 'ti-ti, ta, ti-ti, ta,' while YOUR team is the heartbeat team keeping a calm, rock-steady beat right alongside them. Even when Team B adds extra quick taps or pauses, your beat stays steady and regular, lining up right on beat 1 every time a new four-beat phrase starts. Wearing a pulse-heart badge or focusing on your beat pad helps you hold your steady part proudly!",
    guided: {
      prompt: "Your group taps a steady beat (1, 2, 3, 4) on rhythm sticks while a partner group claps 'ti-ti, ti-ti, ta, shh.' What should your sticks do when the partner group claps two quick 'ti-ti' sounds?",
      choices: [
        "Keep tapping one calm steady beat on your own part",
        "Copy the partner group's quick 'ti-ti' claps right away",
        "Stop tapping your sticks until the partner group finishes",
      ],
      correct: 0,
      hint: "Your team is the steady heartbeat—stay calm and even even when the other part gets busier.",
    },
    practice: {
      prompt: "While an audio track plays a bouncy word rhythm, Kai holds the steady beat on an accessible beat pad. How can Kai check that his beat layer is still lined up with the recording?",
      choices: [
        "Tap new patterns randomly until the track fades out",
        "Check that his beat 1 lands on each new phrase start",
        "Turn his beat pad volume down so nobody hears his part",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each group-music job to Keeping the Steady Beat or Playing the Contrasting Rhythm.",
      pairs: [
        ["Tapping even pulses on every heart badge", "Keeping the Steady Beat"],
        ["Clapping 'ti-ti, ta, ti-ti, shh' alongside the pulse", "Playing the Contrasting Rhythm"],
        ["Holding a regular anchor when another group adds rests", "Keeping the Steady Beat"],
        ["Following changing song syllables over a drum pulse", "Playing the Contrasting Rhythm"],
      ],
    },
    check: {
      prompt: "During a group piece, the shaker team pauses for a silent rest on beat 4. Should the steady-beat drum team also stop on beat 4?",
      choices: [
        "Yes, everyone in the room must stop whenever one team rests",
        "Yes, because beat 4 is always silent in every group piece",
        "No, keep beat 4 steady so both teams land on the next beat 1",
      ],
      correct: 2,
    },
    reteach:
      "Holding your own steady beat while another rhythm plays next to you takes cool focus—let's train our ears and eyes together! Put your Pulse-Heart badge right beside your beat pad or rhythm sticks. Before the partner track starts, tap four steady beats all by yourself: 1, 2, 3, 4. Now let the partner rhythm enter softly while you keep your eyes glued on your heart badge and feel the steady bounce in your shoulders. If your hand starts copying the partner's busy rhythm, pause one breath, find beat 1 of the next phrase, and jump right back onto your steady pulse!",
    transfer: {
      setting: "playing in a family band",
      prompt: "At home, your cousin taps a tricky rhythm on a cardboard box while you keep the steady beat on a wooden spoon. Your cousin suddenly adds fast double taps in the middle. What keeps the family band sounding solid?",
      choices: [
        "Dropping your spoon to clap along with your cousin's double taps",
        "Speeding up your steady beat every time your cousin plays doubles",
        "Holding your steady spoon beat evenly as a reliable anchor",
      ],
      correct: 2,
    },
    show: {
      prompt: "Your class splits into two teams: Team 1 holds the steady beat on drums/pads, and Team 2 claps 'ti-ti, ta, ta, shh.' Which statement shows you mastered Team 1's assigned layer?",
      choices: [
        "Holding an even four-beat pulse, aligning phrase starts, and naming the Beat layer",
        "Switching back and forth between the steady beat and Team 2's claps whenever it feels fun",
        "Playing only on beat 1 and waiting quietly while Team 2 finishes the other three beats",
      ],
      correct: 0,
      rubric: {
        what: "maintaining an independent steady beat alongside a contrasting group rhythm, aligning at phrase starts, and identifying the assigned beat layer",
        notYet: "Drifts into copying the contrasting rhythm right away or stops keeping the pulse when the second part enters.",
        partly: "Holds the steady beat for one or two phrases alongside a softer contrasting track with a visual beat tap cue.",
        yes: "Maintains or controls a steady beat independently beside a contrasting rhythm, checks alignment at phrase starts, and identifies the beat layer via pointing or AAC.",
      },
    },
  },

  // ─────────────────────────────── GRADE 2 ───────────────────────────────

  "aivo.music.2.new-lyrics-known-tune": {
    materials: "magnetic word-and-syllable tiles, a rhythm-dot strip for a familiar song, and an AAC speech-to-melody board",
    teach:
      "Songwriters love borrowing a familiar melody and dressing it up with brand-new words! Think of the opening line of 'Twinkle, Twinkle, Little Star'—it has seven notes: Twin-kle, twin-kle, lit-tle star! To write a fresh line that fits smoothly without squishing or stretching the tune, count every spoken syllable so each syllable lands on one note of the melody—like 'Pup-py, pup-py, wag your tail!' You can arrange magnetic word tiles, write on paper, or build your line on an AAC board, then test it by singing or syllable-triggered playback to make sure the original tune stays intact.",
    guided: {
      prompt: "The opening line of 'Row, Row, Row Your Boat' has five notes matching five syllables (Row, row, row your boat). Which brand-new lyric line fits those exact five notes without adding extra syllables?",
      choices: [
        "Walk, walk, walk the dog",
        "Walk, walk, walk your big brown puppy",
        "Walk the dog",
      ],
      correct: 0,
      hint: "Clap the syllables of each line and look for the one with exactly five syllables.",
    },
    practice: {
      prompt: "You want new classroom words for the seven-syllable tune of 'Twin-kle, twin-kle, lit-tle star.' Which line gives every note of that familiar melody exactly one syllable?",
      choices: [
        "Paint-ing pic-tures",
        "Yel-low bus-es roll to school",
        "The big bright yel-low bus-es roll to our school",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each new lyric line to whether it fits the seven-note rhythm of 'Twin-kle, twin-kle, lit-tle star' (7 syllables) or needs syllable editing.",
      pairs: [
        ["Sun-ny morn-ing, time to play (7 syllables)", "Fits the seven-note tune"],
        ["Rain-drops fall-ing on the roof (7 syllables)", "Fits the seven-note tune"],
        ["Red leaves fall (3 syllables)", "Too few syllables"],
        ["Ev-ery-bod-y put your boots on right now (11 syllables)", "Too many syllables"],
      ],
    },
    check: {
      prompt: "Tessa arranges AAC word tiles for 'Mar-y had a lit-tle lamb' (7 syllables): 'Ti-gers love to take a nap.' She tests it with syllable playback and hears every note line up. What did Tessa check?",
      choices: [
        "That her new words rhyme with the word 'lamb' at the end",
        "That the singing volume grew louder on the final syllable",
        "That each new syllable matched a note of the original tune",
      ],
      correct: 2,
    },
    reteach:
      "When new words feel bumpy on a familiar tune, tap out the note dots first! Draw seven clean dots across a strip for 'Twin-kle, twin-kle, lit-tle star' and hum the tune while touching each dot. Now place one syllable tile under each dot—for example, 'O-range kit-ten climbs a tree.' Notice how 'o-range' takes two dots and 'kit-ten' takes two dots! If you have leftover empty dots or extra syllables hanging off the end, trade one word for a shorter or longer synonym until every dot has one comfortable syllable.",
    transfer: {
      setting: "making a cleanup song",
      prompt: "Your teacher wants a cleanup line sung to the familiar four-note phrase 'Are you sleep-ing?' (4 syllables). Which four-syllable line fits that first musical phrase?",
      choices: [
        "Put a-way blocks",
        "Clean up the en-tire art cor-ner right now",
        "Clean blocks",
      ],
      correct: 0,
    },
    show: {
      prompt: "You are writing a fresh opening line for the seven-syllable phrase 'Lon-don Bridge is fall-ing down.' Which new lyric fits those seven notes cleanly?",
      choices: [
        "Snow-flakes fall",
        "Sil-ver snow-flakes drift right down",
        "Cold white sil-ver snow-flakes are drift-ing down slow-ly",
      ],
      correct: 1,
      rubric: {
        what: "creating new lyrics whose syllables map cleanly to a familiar melody's rhythm and testing the fit without changing the tune",
        notYet: "Chooses phrases with far too many or too few syllables so the underlying melody has to be stretched or broken.",
        partly: "Builds a fitting line after clapping the target melody's dots and trading one mismatched word with adult guidance.",
        yes: "Composes new lyrics via writing, word tiles, or AAC that match the melody's syllable rhythm and verifies fit via voice or playback.",
      },
    },
  },

  "aivo.music.2.pentatonic-improv": {
    materials: "a xylophone set to C pentatonic (C-D-E-G-A), a steady C-G bordun drum or bass bar, and an eight-beat phrase strip",
    teach:
      "A pentatonic scale is a magical team of five notes—do, re, mi, sol, la (on C xylophones, that is C, D, E, G, and A)—that always blend warmly together! Underneath your melody, a partner or digital track plays a steady bordun: two anchor notes, do and sol (C and G), pulsing together like a friendly musical floor. Over that steady eight-beat bordun, you can invent your very own eight-beat melody using any of those five pentatonic bars or accessible note pads, listening for beat 8 so your invented phrase lands gracefully right at the phrase boundary!",
    guided: {
      prompt: "Your xylophone is set up in the C pentatonic five-note set (C, D, E, G, A) while a bass bar plays a steady C-G bordun for eight beats. Which choice describes a well-shaped pentatonic improvisation?",
      choices: [
        "Playing twelve beats and sliding onto notes outside the five-note set",
        "Stopping after beat 3 before the eight-beat phrase is even halfway done",
        "Using C, D, E, G, and A across eight steady beats to end on beat 8",
      ],
      correct: 2,
      hint: "Stay inside the five pentatonic notes and land right at the end of the eight-beat phrase.",
    },
    practice: {
      prompt: "What musical job does the steady do-sol bordun play while you improvise an eight-beat pentatonic melody?",
      choices: [
        "It gives a steady pulse and warm harmony under your melody",
        "It shows the exact melody order you must copy without changing",
        "It speeds up every two beats until the phrase runs out of notes",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each part of a pentatonic improvisation session to its musical role.",
      pairs: [
        ["Five-note set (C, D, E, G, A)", "Pentatonic melody notes"],
        ["Steady repeating C and G together", "Do-sol bordun accompaniment"],
        ["Counting 1 through 8 to the finish", "Eight-beat phrase boundary"],
        ["Choosing your own note order on the spot", "Improvising a melody"],
      ],
    },
    check: {
      prompt: "While improvising over an eight-beat C-G bordun on accessible note buttons, Omar wants his invented phrase to sound settled and finished right on beat 8. Which home note from the five-note set gives a strong landing feeling on beat 8?",
      choices: [
        "Skipping beat 8 and adding a ninth beat",
        "Landing calmly on home note C (do) right on beat 8",
        "Pressing a non-pentatonic B note after beat 8 ends",
      ],
      correct: 1,
    },
    reteach:
      "Improvising eight whole beats can feel wide open, so let's give our hands a friendly map! First, take off the F and B bars—or select the five-note C-pentatonic mode on your accessible sound pad—so every single button you touch blends harmoniously with the C-G bordun. Next, watch an eight-box strip while the bordun pulses: 1, 2, 3, 4, 5, 6, 7, 8. Tap any pentatonic notes you like across boxes 1 to 7, and put a little home star in box 8 to remind yourself to land cleanly on C (do) right at the finish!",
    transfer: {
      setting: "scoring a nature slideshow",
      prompt: "Your class is making live music for an eight-beat video clip of butterflies fluttering over a meadow. A friend plays a gentle steady C-G bordun on bass chimes. How can you improvise a butterfly melody that fits the clip?",
      choices: [
        "Play a single loud drum hit on beat 1 and stay quiet for beats 2 through 8",
        "Keep playing for sixteen steady beats long after the butterfly video clip ends",
        "Improvise on the five pentatonic bars for eight beats and stop with the clip",
      ],
      correct: 2,
    },
    show: {
      prompt: "Over a steady eight-beat do-sol bordun (C and G), which learner performance shows a complete eight-beat pentatonic improvisation?",
      choices: [
        "Inventing an eight-beat C-D-E-G-A tune that ends right on beat 8",
        "Playing only the steady bordun bars while ignoring the melody bars",
        "Playing chromatic notes for five beats and stopping mid-phrase",
      ],
      correct: 0,
      rubric: {
        what: "improvising an eight-beat pentatonic melody within the five-note set over a steady do-sol bordun and ending cleanly at the phrase boundary",
        notYet: "Plays past the eight-beat boundary, loses the bordun pulse, or leaves the designated five-note set.",
        partly: "Improvises within the five-note set over the bordun when an adult visually counts off beats 5, 6, 7, and 8.",
        yes: "Creates an original eight-beat phrase using voice, bars, or accessible note controls within the pentatonic set and finishes cleanly at beat 8.",
      },
    },
  },

  "aivo.music.2.two-section-rhythm": {
    materials: "an eight-beat two-color strip (Part A and Part B), rhythm stick cards, and a hand drum or programmable tap pad",
    teach:
      "Great composers build longer pieces by joining two contrasting rhythm sections back to back—an A section followed by a clearly different B section! Take an eight-beat strip colored blue for beats 1 to 4 (Part A) and gold for beats 5 to 8 (Part B). Fill the four blue boxes with one steady rhythm idea—for example, ta, ta, ti-ti, ta—and then fill the four gold boxes with a fresh, contrasting idea—such as ti-ti, shh, ti-ti, ta! Write down both four-beat parts with sticks or icons, then play all eight beats straight through without losing your steady pulse.",
    guided: {
      prompt: "Your blue Part A strip (beats 1–4) reads: ta, ta, ta, shh. You want gold Part B (beats 5–8) to create a clearly contrasting second section totaling eight beats altogether. Which Part B works best?",
      choices: [
        "Ta, ta, ta, shh repeated identically",
        "Ti-ti, ti-ti, ta, ta across beats 5 to 8",
        "Ti-ti, ta across only two beats",
      ],
      correct: 1,
      hint: "Part B needs four beats of its own AND a noticeably different rhythm from Part A.",
    },
    practice: {
      prompt: "A composer creates an eight-beat two-section rhythm: Part A is 'ti-ti, ta, ti-ti, ta' and Part B is 'ta, shh, ta, shh.' How many total beats does the finished piece have, and why do the two parts contrast?",
      choices: [
        "Four total beats because Part B replaces Part A completely",
        "Twelve total beats because each rest adds two extra beats",
        "Eight total beats, moving from busy eighths to spaced rests",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each part of an eight-beat two-section rhythm composition to its job.",
      pairs: [
        ["Beats 1–4 on the blue half", "Section A"],
        ["Beats 5–8 with a fresh rhythm on the gold half", "Section B"],
        ["Sticks or icon cards laid in all eight boxes", "Written notation of the piece"],
        ["Playing beats 1–4 straight into beats 5–8 steadily", "Performing both sections in order"],
      ],
    },
    check: {
      prompt: "Priya writes Part A (|  |  ∏  |) and Part B (∏  ∏  Z  |), where Z is a quarter rest. When she programs her sound pad, she puts Part B first and Part A second by accident. What should Priya check against her eight-beat strip?",
      choices: [
        "Left-to-right order so Part A plays before Part B",
        "Whether she should erase Part B so both halves match",
        "Whether her drum pad sounds louder than her shaker",
      ],
      correct: 0,
    },
    reteach:
      "Think of a two-section rhythm like a two-scoop ice-cream cone—two different flavors stacked right together! Scoop 1 is your blue four-beat Part A: maybe lots of smooth single 'ta' beats. Scoop 2 is your gold four-beat Part B: pick a totally different flavor with lively 'ti-ti' pairs or a dramatic silent rest! Lay all eight stick cards in one long straight line, clap beats 1 to 4 while looking at blue, then glide right into beats 5 to 8 on gold without stopping the beat between scoops.",
    transfer: {
      setting: "creating a sports cheer rhythm",
      prompt: "Your gym class wants an eight-beat rhythm cheer with a steady opening four beats (Part A) followed by a lively contrasting four beats (Part B). Which written plan gives two contrasting four-beat sections?",
      choices: [
        "Part A: |  |  |  |  then  Part B: |  |  |  |",
        "Part A: |  |  |  Z  then  Part B: ∏  ∏  ∏  |",
        "Part A: ∏  |  then  Part B: |  ∏",
      ],
      correct: 1,
    },
    show: {
      prompt: "You compose Part A as 'ta, ti-ti, ta, shh' and Part B as 'ti-ti, ti-ti, ta, ta' using stick notation. Which performance shows the complete eight-beat two-section composition?",
      choices: [
        "Playing only Part A two times so the listener remembers it well",
        "Playing Part A on beats 1–4, pausing to move cards, and skipping beat 8",
        "Playing Part A on beats 1–4 straight into Part B on beats 5–8",
      ],
      correct: 2,
      rubric: {
        what: "composing, notating, and performing an eight-beat rhythm with two contrasting four-beat sections in order",
        notYet: "Writes two identical four-beat sections, totals fewer or more than eight beats, or plays a pattern unrelated to the notation.",
        partly: "Notates two contrasting four-beat sections accurately and performs all eight beats smoothly after a guided practice run.",
        yes: "Creates and notates two distinct four-beat sections totaling eight beats and performs or programs both steadily in order.",
      },
    },
  },

  "aivo.music.2.four-dynamic-levels": {
    materials: "four dynamic symbol cards (pp, p, f, ff), a soft-mallet drum, and an accessible volume-step pad",
    teach:
      "In Grade 1 we met piano (p) and forte (f), and now we can unlock two extra steps on our loudness ladder! At the very quiet bottom sits pp—pianissimo, meaning very soft like snow landing on a mitten. One step up is p—piano, softly gentle. Next comes f—forte, strong and full. At the top sits ff—fortissimo, very strong and bold while STILL staying warm, musical, and comfortable for every listener's ears! Put the four cards in order—pp, p, f, ff—and practice stepping cleanly through all four distinct levels on a drum, shaker, or accessible digital instrument.",
    guided: {
      prompt: "Arrange the four dynamic symbols in order from softest (very soft) up to strongest (very strong, comfortable). Which row is in the right order?",
      choices: [
        "pp, p, f, ff",
        "p, pp, ff, f",
        "ff, f, p, pp",
      ],
      correct: 0,
      hint: "Doubling a letter makes that level stronger: double p is extra soft, and double f is extra strong.",
    },
    practice: {
      prompt: "Your teacher taps a steady rhythm at four clearly different comfortable volumes, starting very strong and stepping quieter one level at a time down to a tiny whisper. Which symbol order matches that sound?",
      choices: [
        "pp, p, f, ff",
        "f, ff, p, pp",
        "ff, f, p, pp",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each printed dynamic symbol to its relative loudness description.",
      pairs: [
        ["pp (pianissimo)", "Very soft, whisper gentle"],
        ["p (piano)", "Soft and gentle"],
        ["f (forte)", "Strong and full"],
        ["ff (fortissimo)", "Very strong, bold and comfortable"],
      ],
    },
    check: {
      prompt: "When performing ff (fortissimo) on a classroom drum or digital pad, how should your sound compare to f (forte) while staying safe for everyone's ears?",
      choices: [
        "Quiet and identical to p so nobody gets startled",
        "Fuller and stronger than f, yet controlled and safe",
        "Played at twice the tempo of f so it sounds busier",
      ],
      correct: 1,
    },
    reteach:
      "Think of a four-step cozy ladder for loudness—every single step stays comfortable for our ears! Step 1 at the bottom is pp (tiny mouse tiptoes). Step 2 is p (a calm speaking whisper). Step 3 is f (a confident outdoor sharing voice). Step 4 at the top is ff (a proud concert-hall celebration—rich and full, never shouting or hurting ears). Tap four gentle beats on Step 1, step up slightly for Step 2, step up again for Step 3, and give a proud full tap for Step 4, pointing to each matching card as you go!",
    transfer: {
      setting: "following a concert conductor",
      prompt: "During a class performance, the music starts with a tiny rustle of leaves marked pp, grows to a gentle breeze marked p, builds to wind in the trees marked f, and peaks at a rushing waterfall marked ff. Which symbol calls for the softest level of the whole piece?",
      choices: [
        "pp (pianissimo)",
        "p (piano)",
        "ff (fortissimo)",
      ],
      correct: 0,
    },
    show: {
      prompt: "Cadence shows four cards in mixed order: p, ff, pp, f. To demonstrate all four relative levels accurately on a drum or accessible digital instrument, which pair of facts must stay true?",
      choices: [
        "Both pp and p sound identical while both f and ff sound identical",
        "Every softer card is played slower and every stronger card plays faster",
        "Four graded comfortable levels rise in clear order from pp up to ff",
      ],
      correct: 2,
      rubric: {
        what: "realizing pp, p, f, and ff in accurate relative comfortable loudness order and matching each sound to its printed symbol",
        notYet: "Produces only two loudness levels for all four cards or plays uncomfortably harshly instead of four graded levels.",
        partly: "Distinguishes the quiet pair (pp/p) from the strong pair (f/ff) and refines all four levels after an adult models a four-step ladder.",
        yes: "Performs or programs four distinct comfortable loudness levels in accurate relative order for pp, p, f, and ff and matches each symbol via pointing or AAC.",
      },
    },
  },

  "aivo.music.2.match-mood-choices": {
    materials: "tempo cards (slow and lively), dynamic cards (piano and forte), mood-plan cards, and an accessible melody player",
    teach:
      "You can take the very same familiar melody—like 'Mary Had a Little Lamb'—and transform its expressive mood simply by changing its tempo and dynamics! Want a calm, sleepy mood? You might pick a slow tempo paired with soft piano dynamics. Want an excited celebration mood? You might switch to a lively tempo paired with bold forte dynamics! Remember, different listeners can feel different emotions from the same music, so our musical job is to pick a clear tempo-and-dynamic plan for our chosen mood, perform or play it back, and compare it with a contrasting version.",
    guided: {
      prompt: "You want to give a familiar folk tune a calm, peaceful nighttime feeling. Which tempo and dynamic plan best supports that calm mood?",
      choices: [
        "Lively brisk tempo with very strong fortissimo dynamics",
        "Slow, unhurried tempo with soft piano dynamics",
        "Changing tempo randomly every single beat at maximum loudness",
      ],
      correct: 1,
      hint: "Think about what pace and softness usually feel calm and restful.",
    },
    practice: {
      prompt: "Aiden plays 'Hot Cross Buns' first at a slow piano (calm bedtime plan) and second at a lively forte (cheerful parade plan). What changed between Aiden's two versions?",
      choices: [
        "Same melody notes, new tempo and dynamic plan",
        "A completely new set of pitches with the same tempo",
        "Half the beats removed while keeping the same dynamic",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each expressive tempo-and-dynamic plan to the contrasting musical mood it commonly supports.",
      pairs: [
        ["Slow tempo + gentle piano (p)", "Calm, peaceful lullaby feel"],
        ["Lively tempo + bold forte (f)", "Bright, energetic celebration feel"],
        ["Slow tempo + very soft pianissimo (pp)", "Quiet, tiptoeing mystery feel"],
        ["Moderate steady tempo + strong forte (f)", "Proud, sturdy marching feel"],
      ],
    },
    check: {
      prompt: "Elena plays a slow, gentle version of 'Twinkle, Twinkle' expecting a cozy mood, while her classmate says it makes him feel thoughtful and a little wistful. What is true about how listeners experience musical moods?",
      choices: [
        "Her classmate must change his feeling so everyone matches Elena",
        "Elena played the melody poorly because two people felt differently",
        "Listeners can sincerely feel different moods from the same music",
      ],
      correct: 2,
    },
    reteach:
      "Let's be 'Song Stylists' with one familiar tune and two expression cards! Place a Slow card and a Piano (p) card beside your melody player—hear how calm and dreamy the tune becomes! Now swap those two cards for a Lively card and a Forte (f) card and replay the exact same melody—hear how bright and bouncy it suddenly feels! Point to your chosen AAC plan before you perform, then perform the opposite plan right beside it so everyone hears the musical contrast clearly.",
    transfer: {
      setting: "planning music for a puppet play",
      prompt: "In a classroom puppet play, the same short bell melody plays twice: once when a sleepy turtle curls up in the grass, and later when a joyful puppy bounds across the yard. How should you plan the two performances?",
      choices: [
        "Play both scenes fast and loudly so the puppets always feel exciting",
        "Play the turtle slow and soft (p), then the puppy lively and strong (f)",
        "Play both scenes slowly and softly so the two scenes sound identical",
      ],
      correct: 1,
    },
    show: {
      prompt: "You choose a lively tempo and strong forte dynamics on your AAC plan to give a known song an excited festival mood, then compare it with a slow piano version. Which explanation captures your expressive choice?",
      choices: [
        "Lively tempo and forte create a bright contrast to slow piano",
        "Lively tempo and forte guarantee every listener feels the exact same mood",
        "Lively tempo and forte turn the familiar melody into brand-new pitches",
      ],
      correct: 0,
      rubric: {
        what: "choosing a tempo and dynamic plan for a target mood, realizing it on a known song, and showing a clear contrast with a second version",
        notYet: "Performs both versions with the same tempo and loudness, or selects cards that contradict the chosen plan.",
        partly: "Changes either tempo or dynamics between two versions and adds the second expressive element after an adult prompt.",
        yes: "Selects a tempo and dynamic plan via symbols or AAC, performs or controls contrasting versions cleanly, and describes the musical difference respectfully.",
      },
    },
  },

  "aivo.music.2.perform-articulations": {
    materials: "slur-line legato cards, dot-marked staccato cards, a classroom keyboard or melody bells, and accessible articulation switches",
    teach:
      "Musicians read tiny expression clues right on the music to know how long to hold each note before moving to the next! A smooth curved line called a slur tells us to play legato—connecting each note gently right into the next with zero choppy breaks. A little dot printed directly above or below a notehead tells us to play staccato—making each note crisp, brief, and separated with neat pockets of space. Whether you sing, press keys, tap bells, or trigger accessible playback controls, keep the pitch order and steady pulse the exact same while switching cleanly between smooth legato and bouncy staccato!",
    guided: {
      prompt: "You see four notes on the board (C, D, E, D) with a little dot sitting right beneath every single notehead. How should you perform those four notes?",
      choices: [
        "Connected together smoothly in one unbroken glide",
        "Skipped completely as four full silent quarter rests",
        "Short and separated on the same steady beat",
      ],
      correct: 2,
      hint: "Dots directly above or below noteheads are staccato marks calling for short, separated notes.",
    },
    practice: {
      prompt: "A four-note bell pattern (E, D, C, D) has a smooth curved slur arching over all four notes. What should you keep steady while playing those notes smoothly connected?",
      choices: [
        "Reverse the written pitches so the melody sounds smoother",
        "Keep the exact pitch order and steady pulse connected",
        "Double the loudness on every single note under the slur",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each printed articulation marking or playing technique to Legato or Staccato.",
      pairs: [
        ["Curved slur line arching over a group of notes", "Legato"],
        ["Small dot directly above or below each notehead", "Staccato"],
        ["Lifting fingers crisply off each key right after tapping", "Staccato"],
        ["Letting each note hold smoothly until the next note begins", "Legato"],
      ],
    },
    check: {
      prompt: "While performing a staccato pattern on a classroom keyboard, Jonah lifts his finger quickly between notes, AND he also accidentally speeds up the beat so the whole four-beat pattern finishes in two beats. What needs adjusting?",
      choices: [
        "Keep the steady beat even while playing each note brief",
        "Hold every key down continuously until the notes overlap",
        "Erase the printed staccato dots and draw curved slurs",
      ],
      correct: 0,
    },
    reteach:
      "Let's compare legato and staccato on the exact same three-note tune: mi, re, do! First, look at the slur card arching like a rainbow bridge over mi-re-do: glide smoothly from key to key (or select legato mode on your accessible keyboard) so each sound hands off gently to the next—'miii-reee-dooo.' Next, look at the dot card sitting under mi-re-do: keep your foot or head nodding the exact same calm beat, yet tap each note briefly like touching a hot marshmallow—'mi! (space) re! (space) do!' Same notes, same beat, brand-new texture!",
    transfer: {
      setting: "playing a rain-and-river piece",
      prompt: "In a short classroom keyboard piece, Measure 1 is marked with staccato dots for dripping icicles and Measure 2 is marked with a curved slur for a flowing stream. How should Measure 1 contrast with Measure 2?",
      choices: [
        "Measure 1 sounds smooth and connected, while Measure 2 sounds brief and detached",
        "Both measures sound identically smooth so the steady pulse never breaks apart",
        "Measure 1 sounds crisp and separated, while Measure 2 flows smoothly on beat",
      ],
      correct: 2,
    },
    show: {
      prompt: "You read an eight-beat pattern: beats 1–4 have a curved slur over C-D-E-C, and beats 5–8 have dots under E-D-C-C. Which performance accurately follows both markings?",
      choices: [
        "Playing beats 1–4 detached and fast, then playing beats 5–8 connected and slowly",
        "Connecting beats 1–4 smoothly and separating beats 5–8 on the same pulse",
        "Playing all eight beats identically with crisp taps so every beat stands out",
      ],
      correct: 1,
      rubric: {
        what: "reading legato slur and staccato dot markings and performing contrasting connected versus detached articulations while keeping pitch order and steady pulse",
        notYet: "Plays slurred and dotted patterns with identical note lengths, or changes the pitch sequence or beat speed when switching articulation.",
        partly: "Produces clear staccato or legato after an adult models the key release or accessible articulation toggle.",
        yes: "Follows printed slur and dot markings accurately via voice, instrument, or accessible playback controls while preserving pitch order and steady pulse.",
      },
    },
  },

  "aivo.music.2.describe-musical-changes": {
    materials: "a three-box Beginning-Middle-End listening map, music symbol stickers, an audio player with replay, and an AAC board",
    teach:
      "A musical piece takes listeners on a journey from beginning to middle to end! As you listen, use a three-box map—Beginning, Middle, End—and notice what changes along the way. Does the tempo shift from slow to brisk? Does the loudness swell from piano to forte? Do new instruments enter, or do smooth legato notes turn into bouncy staccato taps? You can place music symbol stickers or choose AAC labels in each box, replay the clip, and point right to the exact moment where each change happens!",
    guided: {
      prompt: "Listen to a short orchestra clip: the Beginning starts with a quiet solo flute playing smoothly; in the Middle, bold brass and snare drums enter strongly; at the End, the solo flute returns softly. Which two musical changes happen when the Middle arrives?",
      choices: [
        "Brass and drums enter and the loudness grows stronger",
        "The orchestra stops playing completely and stays quiet",
        "Only the solo flute keeps playing at the same soft level",
      ],
      correct: 0,
      hint: "Listen for both WHO is playing and HOW STRONG the volume sounds in the Middle box.",
    },
    practice: {
      prompt: "Sofia fills out her Beginning-Middle-End map: Beginning = slow + piano; Middle = brisk + forte; End = slow + piano. Which sentence accurately reads Sofia's listening map?",
      choices: [
        "The piece stays slow and strongly loud from start to end",
        "It shifts brisk and forte in the middle, then returns slow and soft",
        "It gets quieter and slower in the middle and strongest at the end",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each change spotted on a Beginning-Middle-End listening map to the musical element that changed.",
      pairs: [
        ["Piano at the start shifting to forte in the middle", "Loudness (dynamics) change"],
        ["Slow walking beat shifting to a lively quick beat", "Tempo change"],
        ["Solo violin joined later by drums and trumpets", "Instrumentation change"],
        ["Smooth gliding notes shifting to crisp short taps", "Articulation change"],
      ],
    },
    check: {
      prompt: "After placing two change stickers on his Beginning-Middle-End map, Marcus wants to prove to a partner that his map matches the music. What is the best way to support his choices?",
      choices: [
        "Add five extra random stickers so the whole page looks full",
        "Guess which change happened without replaying the clip again",
        "Replay the clip and point right where each change happens",
      ],
      correct: 2,
    },
    reteach:
      "Tracking a whole piece feels super clear when you move a little toy boat across three boxes on your desk: Box 1 (Beginning), Box 2 (Middle), Box 3 (End)! On your first listen, just drop one sticker in Box 1—maybe 'quiet' and 'strings.' Pause and notice when the music suddenly feels fresh: move your boat into Box 2 and pick what changed—did drums enter, or did the beat turn lively? Finally, sail into Box 3 and mark how the piece finishes. Replay once more while touching each box to check your musical map!",
    transfer: {
      setting: "listening to a movie theme",
      prompt: "At the start of an adventure theme, soft staccato strings tiptoe gently. By the grand ending, the full orchestra plays smooth, sweeping legato lines at forte. How did the piece transform from beginning to end?",
      choices: [
        "It stayed quiet and detached with solo strings the whole time",
        "It changed from smooth and loud at the start to choppy and quiet",
        "It grew from soft detached strings to strong smooth full orchestra",
      ],
      correct: 2,
    },
    show: {
      prompt: "You map a short recording: Beginning has a gentle slow piano solo; Middle adds crisp staccato xylophone at a brisk tempo; End fades back to gentle slow piano. Which summary correctly tracks two audible changes across the piece?",
      choices: [
        "Middle shifts to brisk staccato xylophone before gentle slow piano returns",
        "The recording plays one completely unchanged slow piano texture from start to finish",
        "The xylophone plays alone at the beginning and disappears permanently before the middle",
      ],
      correct: 0,
      rubric: {
        what: "building a beginning-middle-end listening map showing at least two audible musical changes and locating supporting moments on replay",
        notYet: "Marks only one box or selects symbols that do not reflect what changes in tempo, loudness, instrumentation, or articulation.",
        partly: "Identifies one clear change independently and adds a second change with targeted replay of the middle or ending.",
        yes: "Maps beginning, middle, and end with at least two accurate musical changes via symbols or AAC and locates each supporting point during replay.",
      },
    },
  },

  "aivo.music.2.hear-ab-aba": {
    materials: "large color-coded A and B form cards, a three-slot form strip, an audio player with pause-and-replay, and AAC buttons",
    teach:
      "Musicians use simple capital letters to name the big shape—called form—of a musical piece! The very first main tune always gets the letter A. When a brand-new, contrasting tune arrives next, we name that new section B! Now listen closely to what happens after B: if the piece stops right after B, its form is AB (two-part binary form). If that familiar opening tune A comes right back for a third section, its form is ABA (three-part ternary form—like a musical sandwich with A bread on both sides and B filling in the middle!). You can raise letter cards, tap AAC buttons, or pause and place cards on a form strip during replay.",
    guided: {
      prompt: "Listen to a short piece: first you hear a bright marching melody (A), next you hear a smooth gliding waltz (B), and finally the bright marching melody returns (A). Which form label matches this piece?",
      choices: [
        "AB form",
        "ABA form",
        "AA form",
      ],
      correct: 1,
      hint: "Count the sections and check whether the opening A tune came back at the end.",
    },
    practice: {
      prompt: "A folk dance begins with a lively violin melody (Section A), switches to a contrasting bouncy accordion melody (Section B), and ends cleanly right after Section B without bringing Section A back. Which letter pattern shows its form?",
      choices: [
        "ABA",
        "BAA",
        "AB",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each listening description or form clue to AB form or ABA form.",
      pairs: [
        ["First tune, contrasting second tune, then finish", "AB form"],
        ["First tune, contrasting middle, opening tune returns", "ABA form"],
        ["Like a musical sandwich (bread, filling, bread)", "ABA form"],
        ["Two contrasting parts with no return of the start", "AB form"],
      ],
    },
    check: {
      prompt: "If holding up letter cards quickly while the music plays feels rushed, what is a completely valid way to show whether a piece is AB or ABA?",
      choices: [
        "Pause and replay at section changes to place A and B cards",
        "Always choose ABA right away without listening to the ending",
        "Hold both A and B letter cards up together the whole time",
      ],
      correct: 0,
    },
    reteach:
      "Think of ABA form like your favorite sandwich! Slice 1 of bread is Section A—our opening tune. The tasty peanut-butter-and-jam middle is Section B—something clearly different! Now listen carefully at the end: did Slice 2 of bread—the exact opening tune A—come back to close the sandwich? If YES, lay A, B, A across your three-slot strip! If the song finishes right after the contrasting B part with no return of A, lay just A and B on your strip.",
    transfer: {
      setting: "spotting form in 'Twinkle, Twinkle'",
      prompt: "Think about the classic song 'Twinkle, Twinkle, Little Star': Part 1 sings 'Twinkle, twinkle, little star, how I wonder what you are'; Part 2 sings a different tune for 'Up above the world so high, like a diamond in the sky'; and Part 3 brings back 'Twinkle, twinkle, little star, how I wonder what you are!' What form is 'Twinkle, Twinkle, Little Star'?",
      choices: [
        "ABA form, because the opening tune returns at the end",
        "AB form, because the opening tune never comes back",
        "Single A form, because the middle matches the start",
      ],
      correct: 0,
    },
    show: {
      prompt: "You hear two short pieces with pause-and-replay available. Piece 1 plays Melody X, then contrasting Melody Y, and stops. Piece 2 plays Melody P, then contrasting Melody Q, and brings Melody P back to finish. Which form labels fit Piece 1 and Piece 2?",
      choices: [
        "Piece 1 is ABA and Piece 2 is AB",
        "Piece 1 is AB and Piece 2 is ABA",
        "Both Piece 1 and Piece 2 are ABA",
      ],
      correct: 1,
      rubric: {
        what: "identifying AB and ABA musical form by assigning A and B cards or AAC symbols to contrasting sections and recognizing whether section A returns",
        notYet: "Keeps the A card raised through contrasting sections or labels AB and ABA identically without listening for a return.",
        partly: "Identifies the shift from A to B independently and recognizes the return of A after a pause-and-replay prompt.",
        yes: "Assigns A and B cards or AAC symbols accurately across contrasting sections and distinguishes AB from ABA reliably during replay.",
      },
    },
  },

  "aivo.music.2.hear-instrument-families": {
    materials: "four instrument-family mats (strings, woodwinds, brass, percussion), photo/AAC instrument cards, and audio listening clips",
    teach:
      "Orchestra instruments belong to four big musical families grouped by HOW they make their sound—not simply by what material shines on the outside! Strings (like violin, cello, and harp) make sound when tight strings vibrate by bowing or plucking. Woodwinds (like flute, clarinet, and oboe) make sound when a player blows air across an open hole or a vibrating reed—even though a modern flute is made of silver metal! Brass instruments (like trumpet, French horn, and trombone) make sound when the player buzzes their lips into a cup-shaped mouthpiece. Percussion instruments (like timpani, snare drum, xylophone, and triangle) make sound when you strike, shake, or scrape them!",
    guided: {
      prompt: "You listen to a warm, rich cello playing a smooth melody with a horsehair bow gliding across tight strings. Which orchestral family mat does the cello belong on?",
      choices: [
        "Percussion family",
        "Brass family",
        "String family",
      ],
      correct: 2,
      hint: "Think about how the cello produces its vibrations—bowing or plucking stretched strings.",
    },
    practice: {
      prompt: "Even though a concert flute is made of shiny silver metal, a player blows air smoothly across a mouth hole rather than buzzing their lips into a cup mouthpiece. Which instrument family does the flute belong to?",
      choices: [
        "Woodwind family",
        "Brass family",
        "String family",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each recognizable orchestra instrument sound to its correct instrument family.",
      pairs: [
        ["Violin bowed or plucked", "Strings"],
        ["Clarinet played with a vibrating reed", "Woodwinds"],
        ["Trumpet played by buzzing lips into a mouthpiece", "Brass"],
        ["Timpani and triangle struck with mallets", "Percussion"],
      ],
    },
    check: {
      prompt: "A shiny brass-colored saxophone is made of metal, yet the player blows air past a wooden reed inside its mouthpiece to make sound. Why does the saxophone belong to the woodwind family instead of the brass family?",
      choices: [
        "Because every orchestra instrument with keys belongs to woodwinds",
        "Because families match how sound is made—a reed makes it a woodwind",
        "Because saxophones are struck with soft mallets like percussion",
      ],
      correct: 1,
    },
    reteach:
      "Let's remember the four families by four playful motions you can do right in your chair! For Strings, glide an imaginary bow across your arm—violin, viola, cello, bass! For Woodwinds, wiggle your fingers along a magic wind tube while blowing gentle air across a hole or reed—flute, clarinet, oboe! For Brass, buzz your lips ('bzzzz') into a cup mouthpiece—trumpet, trombone, tuba! For Percussion, tap or shake—drums, cymbals, xylophone, triangle! Always ask HOW the sound starts, never just what color or metal you see.",
    transfer: {
      setting: "watching a symphony concert",
      prompt: "At a live children's concert, you hear a booming drumroll on large kettle drums (timpani) followed by a bright sparkling chime from a struck triangle. Which single family mat holds both of those instruments?",
      choices: [
        "Woodwind family",
        "Percussion family",
        "String family",
      ],
      correct: 1,
    },
    show: {
      prompt: "You replay four clear clips: Clip 1 is a buzzing-lip trumpet fanfare, Clip 2 is a bowed violin, Clip 3 is a wooden-reed clarinet, and Clip 4 is a struck snare drum. Which ordered list matches all four families?",
      choices: [
        "Strings, Woodwinds, Percussion, Brass",
        "Woodwinds, Brass, Strings, Percussion",
        "Brass, Strings, Woodwinds, Percussion",
      ],
      correct: 2,
      rubric: {
        what: "matching recognizable orchestral sounds to string, woodwind, brass, and percussion families based on sound production rather than material alone",
        notYet: "Places instruments into families solely by metal/wood color or selects family mats unrelated to the heard sound.",
        partly: "Sorts percussion and strings accurately and identifies brass versus woodwinds after one replay comparing lip buzz and reed/air tone.",
        yes: "Matches recognizable string, woodwind, brass, and percussion recordings accurately to their families via pictures or AAC with replay.",
      },
    },
  },

  "aivo.music.2.place-notes-staff": {
    materials: "a giant floor or tabletop three-line staff mat, round foam notehead counters, and a three-bell chime set",
    teach:
      "A music staff is like a neat ladder of horizontal lines that shows how high or low each pitch sits! On a three-line staff—bottom line, middle line, top line—higher pitches get placed higher up on the ladder, and lower pitches get placed lower down. Just like reading words on a page, we place each round notehead one after another from left to right so anyone can see the exact order of sounds! Whether you slide foam noteheads on a tabletop mat, tap a digital staff, or direct placement with AAC, check two things: the height of each notehead AND the left-to-right order.",
    guided: {
      prompt: "You want to place three round noteheads on a three-line staff to show the tune: low, middle, high. Moving left to right, where should your three noteheads go?",
      choices: [
        "First on the bottom line, second on the middle line, third on the top line",
        "First on the top line, second on the middle line, third on the bottom line",
        "All three stacked straight on top of one another on the bottom line",
      ],
      correct: 0,
      hint: "Put the lowest sound on the bottom line first, then climb upward as you move left to right.",
    },
    practice: {
      prompt: "A chime pattern plays four pitches: high, low, high, middle. Moving left to right across a three-line staff mat, which row of line placements matches the chimes?",
      choices: [
        "Bottom line, top line, bottom line, middle line",
        "Top line, bottom line, top line, middle line",
        "Middle line, bottom line, top line, bottom line",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each pitch position or direction on a three-line staff to how noteheads show it.",
      pairs: [
        ["Highest pitch of the three chimes", "Top line of the staff"],
        ["Middle pitch between high and low", "Middle line of the staff"],
        ["Lowest pitch of the three chimes", "Bottom line of the staff"],
        ["Sequence of notes from first to last", "Left-to-right placement across the lines"],
      ],
    },
    check: {
      prompt: "Liam wants to show the tune 'high, middle, low,' so he puts his first notehead on the right side of the top line and moves backward toward the left. What needs fixing on Liam's staff?",
      choices: [
        "He should erase the middle line from the three-line staff",
        "He should stack all three noteheads into one tall column",
        "He should place the noteheads left to right in sound order",
      ],
      correct: 2,
    },
    reteach:
      "Let's turn your three-line staff mat into a three-story bird apartment! Floor 1 (the bottom line) is for the low chime. Floor 2 (the middle line) is for the middle chime. Floor 3 (the top line) is for the high chime. Place four vertical tape columns from left to right labeled 1, 2, 3, and 4 so every note gets its own column! Listen to Note 1, pick its floor, and drop a round counter in Column 1. Listen to Note 2, pick its floor, and drop a counter in Column 2. Now trace left to right with your finger to see your melody come alive!",
    transfer: {
      setting: "writing a doorbell chime",
      prompt: "A shop doorbell rings two notes: a high bright ding followed by a low warm dong. On a two-line staff (top line and bottom line), how do you place the two noteheads from left to right?",
      choices: [
        "Bottom line first on the left, then top line second on the right",
        "Top line first on the left, then bottom line second on the right",
        "Two noteheads side by side on the very same bottom line",
      ],
      correct: 1,
    },
    show: {
      prompt: "Cadence plays a four-note chime sequence: middle, high, low, middle. Using tiles or a digital three-line staff, which left-to-right notehead placement represents this exact melody?",
      choices: [
        "Middle line, top line, bottom line, middle line",
        "Top line, middle line, bottom line, top line",
        "Bottom line, top line, middle line, bottom line",
      ],
      correct: 0,
      rubric: {
        what: "placing noteheads left to right on a two- or three-line staff to represent higher, middle, and lower pitches accurately",
        notYet: "Places noteheads right to left, puts all noteheads on one line, or reverses higher and lower line positions.",
        partly: "Places the opening and ending noteheads on matching lines and corrects one middle pitch after replaying the chime sequence.",
        yes: "Accurately places noteheads left to right across a two- or three-line staff via tiles, digital staff, or AAC to match a high/middle/low pattern.",
      },
    },
  },

  "aivo.music.2.read-rests-half-notes": {
    materials: "rhythm cards showing quarter notes, quarter rests, and open-head half notes, plus a triangle or sustaining sound pad",
    teach:
      "Now our rhythm toolbox grows with two awesome new symbols: the quarter rest and the half note! You already know the filled-in quarter note (ta), which lasts one beat, and the squiggly quarter rest (shh), which keeps one full beat of silence. Meet the half note (ta-ah)—it has a hollow white circle head with a stem, and it holds ONE continuous sound across TWO full steady beats! Think of tapping a shining triangle or pressing a sustaining sound pad and letting that single golden ring stretch calmly across beats 1 and 2, while giving every quarter rest its full silent beat.",
    guided: {
      prompt: "Read this four-beat rhythm strip: half note (ta-ah), quarter note (ta), quarter rest (shh). How many steady beats does that opening half note ring continuously before the quarter note begins?",
      choices: [
        "Four full beats",
        "One short half-beat",
        "Two full steady beats",
      ],
      correct: 2,
      hint: "An open white notehead with a stem stretches one smooth sound across two steady beats.",
    },
    practice: {
      prompt: "Look closely at this four-beat pattern: quarter note, quarter rest, half note. On which beats should you make a sound, stay silent, and sustain a held sound?",
      choices: [
        "Play beat 1, rest on beat 2, and hold across beats 3 and 4",
        "Play four identical crisp hits on beats 1, 2, 3, and 4",
        "Hold one long sound on beats 1 and 2, then rest on beats 3 and 4",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each written rhythm symbol to its exact beat length and sound or silence.",
      pairs: [
        ["Open white notehead with stem (half note)", "One sustained sound for 2 beats"],
        ["Filled black notehead with stem (quarter note)", "One sound for 1 beat"],
        ["Zigzag quarter rest", "Complete silence for 1 beat"],
        ["Two half notes side by side", "Four steady beats total (2 + 2)"],
      ],
    },
    check: {
      prompt: "When performing a half note on a triangle or sustaining pad, Nora strikes beat 1 and then strikes again on beat 2 instead of letting beat 1 ring through. How should a half note sound across beats 1 and 2?",
      choices: [
        "Two separate loud hits so beat 2 feels extra strong",
        "One strike on beat 1 that keeps ringing through beat 2",
        "A silent beat on beat 1 followed by a tap on beat 2",
      ],
      correct: 1,
    },
    reteach:
      "Let's see the half note and quarter rest against a row of four glowing beat dots: 1, 2, 3, 4! A quarter note covers ONE dot. A quarter rest covers ONE dot with an open quiet-hands sign. A half note is a wide double card that covers TWO dots side by side—touch dot 1 and slide your finger smoothly across dot 2 while humming 'ta-aaah!' Practice pointing across a visual pulse bar or listening to a sequencer click so your rest never gets rushed and your half note always stretches through both beats.",
    transfer: {
      setting: "playing wind chimes for a story",
      prompt: "In a bedtime story score, Measure 1 shows a half note on resonator bells followed by two quarter rests so the room grows peaceful. What happens across all four beats of Measure 1?",
      choices: [
        "Four busy bell rings played across every beat with no quiet space",
        "Two quiet resting beats first, then one long two-beat bell ring",
        "One bell ring held across beats 1 and 2, then two silent beats",
      ],
      correct: 2,
    },
    show: {
      prompt: "Read this four-beat notation row: half note, quarter rest, quarter note. When you perform or program this on a sustaining bell or digital sequencer against a steady four-beat pulse, what happens?",
      choices: [
        "Beat 1 sounds briefly, beats 2 and 3 stay silent, and beat 4 rings for two beats",
        "One held sound across beats 1 and 2, silence on beat 3, and one sound on beat 4",
        "Three short notes ring on beats 1, 2, and 3, followed by silence on beat 4",
      ],
      correct: 1,
      rubric: {
        what: "reading written patterns containing half notes and quarter rests and performing two-beat sustained tones and full-beat silences accurately",
        notYet: "Re-strikes on the second beat of a half note, cuts the half note short, or plays into the silent quarter rest.",
        partly: "Holds half notes for two beats or preserves the quarter rest accurately when watching a teacher point across four pulse dots.",
        yes: "Reads notation combining quarter notes, quarter rests, and half notes, sustaining two beats and silencing one full beat cleanly against a visual pulse.",
      },
    },
  },

  "aivo.music.2.read-sol-mi-la": {
    materials: "a three-line staff board with sol, mi, and la marked, three xylophone bars (G, E, A), and accessible pitch buttons",
    teach:
      "Three of the friendliest melody notes in all of K–2 music are sol, mi, and la—the classic playground song notes ('Rain, rain, go away')! On our three-line staff board, let's place mi on the bottom line (Line 1), sol on the middle line (Line 2), and la sitting right in the space above sol (just higher than Line 2)! Notice how sol and mi skip a tiny step apart, while la sits just one cozy neighbor-step right above sol. Given your starting pitch on a xylophone (G for sol, E for mi, A for la) or accessible pitch buttons, read left to right and sing or play each three-note tune!",
    guided: {
      prompt: "On our three-line staff, mi sits on Line 1, sol sits on Line 2, and la sits in the space right above Line 2. Read this four-note staff pattern left to right: Line 2, Space above Line 2, Line 2, Line 1. Which pitch syllables match?",
      choices: [
        "Mi, sol, la, sol",
        "Sol, la, sol, mi",
        "La, mi, sol, la",
      ],
      correct: 1,
      hint: "Line 2 is sol, the space just above it is la, and Line 1 at the bottom is mi.",
    },
    practice: {
      prompt: "Your starting pitches are given on xylophone bars: E = mi, G = sol, A = la. The staff shows: Line 2, Line 1, Line 2, Space above Line 2. Which xylophone bar order matches that written pattern?",
      choices: [
        "A, G, E, G",
        "E, G, E, A",
        "G, E, G, A",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each staff position (with mi on Line 1 and sol on Line 2) to its sol-mi-la pitch name and relative height.",
      pairs: [
        ["Line 1 (bottom line)", "Mi — lowest of the three pitches"],
        ["Line 2 (middle line)", "Sol — middle pitch above mi"],
        ["Space right above Line 2", "La — highest pitch, one step above sol"],
        ["Moving from Line 2 up into the space above it", "Sol stepping up to la"],
      ],
    },
    check: {
      prompt: "Looking at a staff where mi is on Line 1 and sol is on Line 2, why does la sit in the space directly above Line 2 instead of jumping up to Line 3?",
      choices: [
        "La is one step above sol, so it moves from line to space",
        "La is actually a lower pitch than mi on the bottom line",
        "High melody notes are never allowed to sit on any line",
      ],
      correct: 0,
    },
    reteach:
      "Let's link each staff spot to a friendly hand sign and a bright color sticker! Put a green sticker on Line 1 for low mi (bar E). Put a blue sticker on Line 2 for middle sol (bar G). Put a yellow sticker in the space resting right on top of Line 2 for high la (bar A). Before playing a four-note strip, point to each notehead left to right and say or select its name on your AAC strip: 'sol, sol, la, sol!' Once your eyes and AAC strip agree, play the matching bars or sing from the starting pitch!",
    transfer: {
      setting: "reading a playground rhyme tune",
      prompt: "The familiar melody for 'Rain, rain, go a-way' sings: sol, mi, sol-sol, mi! With mi on Line 1 and sol on Line 2, which staff positions show those first two words ('Rain, rain' = sol, mi)?",
      choices: [
        "Line 2 (sol) followed by Line 1 (mi)",
        "Space above Line 2 (la) followed by Line 2 (sol)",
        "Line 1 (mi) followed by Space above Line 2 (la)",
      ],
      correct: 0,
    },
    show: {
      prompt: "With mi on Line 1 (bar E), sol on Line 2 (bar G), and la in the space above Line 2 (bar A), read this staff strip left to right: Line 2, Line 2, Space above Line 2, Line 1. Which pitch sequence matches?",
      choices: [
        "Mi, mi, sol, la (E, E, G, A)",
        "La, sol, la, mi (A, G, A, E)",
        "Sol, sol, la, mi (G, G, A, E)",
      ],
      correct: 2,
      rubric: {
        what: "decoding written sol-mi-la patterns from a staff with given starting pitch and performing or marking their sequence accurately",
        notYet: "Confuses sol and la or reads pitch positions without matching the staff's higher and lower placements.",
        partly: "Reads sol and mi accurately and adds la after an adult highlights the space directly above the sol line.",
        yes: "Reads written sol-mi-la patterns from the staff, performs them accurately via voice, bars, or accessible pitch controls, and marks staff positions via pointing or AAC.",
      },
    },
  },

  "aivo.music.2.label-melodic-direction": {
    materials: "rising, falling, and flat phrase-arrow cards, a desk xylophone, an audio clip player with replay, and an AAC strip",
    teach:
      "Instead of looking at just two notes, we can listen to a whole musical phrase—a short musical sentence—and trace where its melody travels from start to finish! Does the tune climb higher like walking up a hill (moving up)? Does it glide lower like sliding down a slide (moving down)? Or does it hover right on one steady pitch like a train cruising along flat tracks (staying the same)? Remember: a quiet phrase can still climb upward, and a strong phrase can still stay flat—always track pitch height, never loudness!",
    guided: {
      prompt: "Listen to Phrase 1 played softly on flute: C, D, E, F, G. Even though the flute plays quietly, which direction arrow card matches where this whole phrase travels?",
      choices: [
        "Moving up (rising arrow)",
        "Moving down (falling arrow)",
        "Staying the same (flat horizontal arrow)",
      ],
      correct: 0,
      hint: "Ignore the quiet loudness and listen only to whether the notes climb higher or drop lower from start to finish.",
    },
    practice: {
      prompt: "A clarinet plays Phrase 2 smoothly: E, E, E, E, growing slightly louder toward the last note while never leaving pitch E. Which AAC direction label fits Phrase 2?",
      choices: [
        "Moving up because the loudness grew slightly stronger",
        "Moving down because clarinets have a warm dark tone",
        "Staying the same because every note stayed on pitch E",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each four-note or five-note melodic phrase to Moving Up, Moving Down, or Staying the Same.",
      pairs: [
        ["Notes stepping C, D, E, F, G like climbing stairs", "Moving up"],
        ["Notes stepping G, F, E, D, C like sliding down a hill", "Moving down"],
        ["Notes repeating G, G, G, G on one tone", "Staying the same"],
        ["Notes gliding high A down through G, E, D to low C", "Moving down"],
      ],
    },
    check: {
      prompt: "Maya listens to a descending xylophone phrase (G, F, E, D, C) played strongly at forte and almost picks the 'Moving up' arrow because the sound was loud. What reminder helps Maya choose accurately?",
      choices: [
        "Forte phrases always climb higher from start to end",
        "Pitch direction is separate from loud or soft volume",
        "Xylophones can only play melodies that stay on one tone",
      ],
      correct: 1,
    },
    reteach:
      "Let's turn your hand into a musical airplane tracing the sky while each phrase plays! Listen and replay Phrase 1: does your airplane nose tilt gently upward toward the ceiling? Pick the Up arrow! Replay Phrase 2: does your airplane glide smoothly downward toward the runway? Pick the Down arrow! Replay Phrase 3: does your airplane fly straight and level along one altitude line—even if its engines sound soft or strong? Pick the Flat Same arrow!",
    transfer: {
      setting: "listening to a song's three phrases",
      prompt: "A short recorder tune has three phrases: Phrase 1 climbs up a scale (C-D-E-F-G), Phrase 2 stays steady on high G (G-G-G-G), and Phrase 3 walks back down (G-F-E-D-C). Which arrow sequence maps all three phrases?",
      choices: [
        "Up arrow, flat same arrow, down arrow",
        "Down arrow, up arrow, flat same arrow",
        "Up arrow, up arrow, up arrow",
      ],
      correct: 0,
    },
    show: {
      prompt: "After replaying three clips, you hear: Clip A drops steadily from high A down to low C; Clip B stays gently on middle E; Clip C climbs steadily from C up to A. Which ordered set of labels matches Clips A, B, and C?",
      choices: [
        "Moving up, moving down, staying the same",
        "Moving down, staying the same, moving up",
        "Staying the same, moving up, moving down",
      ],
      correct: 1,
      rubric: {
        what: "labeling whole melodic phrases as moving up, moving down, or staying the same independently of loudness",
        notYet: "Confuses rising loudness with rising pitch, or selects the same arrow card for contrasting melodic directions.",
        partly: "Identifies clearly rising and falling phrases independently and distinguishes flat phrases after one replay reminder.",
        yes: "Uses replay as needed to label rising, falling, and same-pitch phrases accurately via arrow cards or AAC, separate from loudness.",
      },
    },
  },

  "aivo.music.2.pentatonic-melodies": {
    materials: "a five-bar pentatonic xylophone (do-re-mi-sol-la), pitch-ladder cards, and a five-note digital melody pad",
    teach:
      "Hundreds of beloved folk songs from around the world—like 'Apple Tree,' 'Rocky Mountain,' and 'Bow Wow Wow'—are built from the five-note pentatonic scale (do, re, mi, sol, la) fitting neatly inside one comfortable octave! When we rehearse a pentatonic melody, we listen closely to how each step or small skip feels, keep our five bars or voice tuned steadily to the reference pitches, and keep the exact order of notes all the way to the home note do. Slow, calm rehearsal—by singing, playing barred instruments, or selecting accessible melody pads—helps every pitch shine clearly!",
    guided: {
      prompt: "Cadence models a short pentatonic folk phrase spanning inside one octave: do, re, mi, sol, mi, re, do (C, D, E, G, E, D, C). Look at the pitch order as you rehearse it—where does the melody reach its highest note?",
      choices: [
        "At the very start on low do (C)",
        "At the very finish on low do (C)",
        "Right in the middle on sol (G)",
      ],
      correct: 2,
      hint: "Trace the five-bar xylophone from C up through D and E to G, then back down again.",
    },
    practice: {
      prompt: "You rehearse the five-note pentatonic phrase 'mi, sol, la, sol, mi, re, do' (E, G, A, G, E, D, C) on your xylophone or melody pad. Notice how it stays inside one octave and uses only the five pentatonic notes. Which note does NOT belong in this C-pentatonic melody?",
      choices: [
        "Sol (G)",
        "Fa (F)",
        "La (A)",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each pentatonic pitch syllable (in C pentatonic) to its matching bar and position on the five-note ladder.",
      pairs: [
        ["Do (bar C)", "Home note at the bottom of the five-note ladder"],
        ["Re (bar D)", "Second step just above do"],
        ["Mi (bar E)", "Middle note of the five-note ladder"],
        ["La (bar A)", "Top note of this five-bar set, one step above sol"],
      ],
    },
    check: {
      prompt: "While rehearsing 'sol, mi, re, do, re, mi, sol' with voice and bars, Chloe notices her middle 're' sounded a bit too low compared to the reference bar D. What is the best rehearsal habit to bring that pitch neatly back in tune?",
      choices: [
        "Replay reference bar D and match it before linking the phrase",
        "Skip bar D completely so the melody becomes one note shorter",
        "Sing much louder on re so nobody notices the lower pitch",
      ],
      correct: 0,
    },
    reteach:
      "Let's rehearse a five-note pentatonic melody in two calm mini-chunks before putting the whole tune together! Lay out your five bars in order from low to high: C (do), D (re), E (mi), G (sol), A (la). First, play and hum just Chunk 1: C, D, E, G—notice how smooth that climb feels! Pause and listen back. Now play and hum Chunk 2: A, G, E, D, C—coming gently back home! When both chunks match the reference pitches steadily, join them together with zero rush.",
    transfer: {
      setting: "sharing a folk song circle",
      prompt: "In a class folk-song circle, everyone takes a calm turn performing the eight-beat pentatonic melody 'do, do, re, mi, sol, mi, re, do' on voice, barred bells, or digital note buttons. What keeps the melody accurate and recognizable?",
      choices: [
        "Starting on any random bar and skipping every second note",
        "Repeating only high la eight steady times in a row",
        "Matching the five reference pitches in the modeled order",
      ],
      correct: 2,
    },
    show: {
      prompt: "After unhurried rehearsal of the pentatonic melody 'sol, la, sol, mi, re, do' (G, A, G, E, D, C), which learner demonstration shows the melody kept cleanly in tune and in order?",
      choices: [
        "Performing G, A, G, E, D, C accurately in pitch and order",
        "Playing C, D, E, G, A upward instead of the modeled tune",
        "Keeping the rhythm while tapping only bar C six times",
      ],
      correct: 0,
      rubric: {
        what: "singing, playing, or selecting a short pentatonic melody within an octave with accurate pitches and note order after rehearsal",
        notYet: "Loses the modeled pitch contour, plays outside the five-note pentatonic set, or repeats a single pitch throughout.",
        partly: "Matches most pitches of the pentatonic phrase and adjusts one mismatched note after replaying the reference model.",
        yes: "Reproduces a rehearsed pentatonic melody within an octave cleanly in pitch and order via voice, barred instrument, or accessible note controls.",
      },
    },
  },

  "aivo.music.2.play-by-ear-simple": {
    materials: "a five-bar xylophone (C-D-E-F-G), a soft mallet, a replayable recording of a familiar folk tune, and accessible bar buttons",
    teach:
      "You do not always need written sheet music to play a song you love—you can figure it out right by ear! Playing by ear means listening carefully to a short familiar tune like 'Hot Cross Buns' or 'Mary Had a Little Lamb,' humming a tiny piece of it inside your head, and hunting on your five xylophone bars or accessible buttons until the notes sound just like the recording! Listen, try one note, compare it with the recording, and if a note sounds too high or too low—or gets left out—adjust it right away and replay to check!",
    guided: {
      prompt: "You are working out 'Hot Cross Buns' by ear on bars C, D, and E (starting on E). You hear the tune step downward twice: 'Hot (E) — cross (?) — buns (?).' You accidentally test bar G next and hear it jump WAY too high. What should you try next?",
      choices: [
        "Keep bar G anyway because high bars sound bright and lively",
        "Step down from E to bar D, replay the tune, and check",
        "Stop figuring it out by ear until you find printed music",
      ],
      correct: 1,
      hint: "Listen to the direction of 'Hot — cross — buns': does the second note go higher or lower than E?",
    },
    practice: {
      prompt: "Eli works out the opening of 'Mary Had a Little Lamb' by ear on his digital melody pad: E, D, C, D, E, E, E. When he replays his version beside the recording, he notices he played only two E's at the end instead of three. What should Eli do?",
      choices: [
        "Add the missing third E and replay to confirm the match",
        "Swap all the notes up to G because one note was missing",
        "Leave out the third E since two E's sound close enough",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each ear-playing strategy to how it helps you discover a familiar tune without written notation.",
      pairs: [
        ["Replaying the recording several times", "Holding the target tune clearly in memory"],
        ["Testing a lower bar when your note sounds too high", "Fixing a mismatched pitch"],
        ["Comparing your played phrase against the recording", "Catching an omitted or swapped note"],
        ["Working out just three notes before moving ahead", "Breaking a tune into manageable chunks"],
      ],
    },
    check: {
      prompt: "You want to play the opening of 'Twinkle, Twinkle, Little Star' by ear starting on bar C ('Twin-kle, twin-kle'). You hear the tune play C twice and then leap upward to a higher bar. How can you discover which higher bar comes next?",
      choices: [
        "Keep playing bar C for every beat of the whole song",
        "Strike all five xylophone bars together at the same time",
        "Test bars above C one by one against replay until G fits",
      ],
      correct: 2,
    },
    reteach:
      "Finding a tune by ear is like putting together a sound puzzle—every test note is a helpful clue! Listen to just the first three notes of your familiar tune and press Pause. Ask two detective questions: Did the next note go UP, DOWN, or STAY THE SAME? Try one bar on your xylophone or sound pad, then unpause to compare! If your test sounds off, smile—you just crossed one wrong bar off your list! Slide up or down one bar, test again, and celebrate when your played phrase blends right with the recording.",
    transfer: {
      setting: "figuring out a chime melody at home",
      prompt: "At home, your kitchen timer plays a familiar three-note descending chime, and you want to copy it on a toy piano keyboard without any sheet music. Which step helps you find it reliably?",
      choices: [
        "Press random keys from lowest to highest without replaying the timer",
        "Match the first key, then test lower neighbors until they match",
        "Look for note letters printed on the kitchen wall instead of listening",
      ],
      correct: 1,
    },
    show: {
      prompt: "After repeated listening to 'Au Clair de la Lune' (C, C, C, D, E, D), you test your sequence on a barred instrument and accidentally play C, C, C, E, D, D. Replaying your attempt beside the recording reveals the swapped notes. What shows strong by-ear self-correction?",
      choices: [
        "Keeping C, C, C, E, D, D because it still uses the same three bars",
        "Dropping the last three notes so only C, C, C plays on the bars",
        "Fixing beats 4 and 5 to D then E and replaying to verify the tune",
      ],
      correct: 2,
      rubric: {
        what: "finding a short familiar tune by ear on a barred or accessible digital instrument after repeated listening and correcting any mismatched or omitted note via replay",
        notYet: "Presses bars without comparing against the heard tune, or keeps mismatched pitches even after replaying the model.",
        partly: "Locates the opening notes by ear and repairs a mismatched note when an adult pauses the recording at the spot that differs.",
        yes: "Uses repeated listening to locate a familiar tune without notation on bars or digital keys and self-corrects omissions or mismatches on replay.",
      },
    },
  },

  "aivo.music.2.feel-twos-threes": {
    materials: "large star accent tiles and small dot beat tiles, a ribbon wand, and a two-beat and three-beat meter board",
    teach:
      "Steady beats love to gather into repeating groups called meter—just like marching footsteps or twirling dances! When music moves in groups of TWO (duple meter), you feel a strong beat followed by a lighter beat over and over: STRONG-weak, STRONG-weak, 1-2, 1-2—like a crisp parade march! When music moves in groups of THREE (triple meter), you feel one strong beat followed by TWO lighter beats over and over: STRONG-weak-weak, STRONG-weak-weak, 1-2-3, 1-2-3—like a graceful swaying waltz! You can show twos or threes by conducting, seated swaying, laying star-and-dot tiles, or tapping your AAC meter board.",
    guided: {
      prompt: "Listen to a lively classroom march where every beat follows the accent pattern: STRONG, weak, STRONG, weak (1, 2, 1, 2). Does this piece move in groups of two or groups of three?",
      choices: [
        "Groups of two (duple meter: 1-2, 1-2)",
        "Groups of three (triple meter: 1-2-3, 1-2-3)",
        "Groups of five with no repeating strong beat",
      ],
      correct: 0,
      hint: "Count aloud from one STRONG beat until the very next STRONG beat arrives: 1, 2!",
    },
    practice: {
      prompt: "You sway gently to a smooth waltz and hear one strong dip followed by two light floating beats over and over: STRONG, light, light, STRONG, light, light. Which star-and-dot tile row matches this meter?",
      choices: [
        "Star, dot, Star, dot (groups of 2)",
        "Star, dot, dot, Star, dot, dot (groups of 3)",
        "Star, Star, Star, Star (every beat strong)",
      ],
      correct: 1,
    },
    sort: {
      prompt: "Match each song feel, tile group, or movement to Groups of Two (duple meter) or Groups of Three (triple meter).",
      pairs: [
        ["Crisp marching 'Left-right, Left-right' (1-2)", "Groups of two"],
        ["Graceful waltz 'Down-up-up, Down-up-up' (1-2-3)", "Groups of three"],
        ["Tile pattern: Star, dot, Star, dot", "Groups of two"],
        ["Tile pattern: Star, dot, dot, Star, dot, dot", "Groups of three"],
      ],
    },
    check: {
      prompt: "While listening to 'Take Me Out to the Ball Game' (1-2-3, 1-2-3), Hannah conducts 'down-up, down-up' in twos and notices her strong 'down' motion stops landing on the song's strong beats. Why did her conducting go out of sync?",
      choices: [
        "Because ball-game songs never have repeating strong beats",
        "Because conducting patterns only work for percussion parts",
        "Because the song moves in threes (1-2-3), not twos (1-2)",
      ],
      correct: 2,
    },
    reteach:
      "Let's feel twos and threes right on our knees and tabletop with big star tiles and little dot tiles! First, pat your knees on beat 1 (STRONG) and clap softly on beat 2 (light): pat-clap, pat-clap, 1-2, 1-2! That two-part bounce is duple meter—place Star, dot! Now add one extra light clap: pat-clap-clap, pat-clap-clap, 1-2-3, 1-2-3! Feel that gentle rocking boat sway? That three-part flow is triple meter—place Star, dot, dot! Replay any clip and test whether pat-clap or pat-clap-clap lands squarely on every strong beat.",
    transfer: {
      setting: "swaying to a birthday song",
      prompt: "When you sway side to side singing 'Happy Birthday to You'—counting 'hap-py BIRTH-day to you, hap-py BIRTH-day to you' (1-2-3, 1-2-3)—which beat grouping organizes the song?",
      choices: [
        "Groups of three (STRONG-weak-weak, triple meter)",
        "Groups of two (STRONG-weak, duple meter)",
        "No repeating strong-beat grouping at all",
      ],
      correct: 0,
    },
    show: {
      prompt: "You hear two clearly accented clips with replay and pause available. Clip 1 feels like a steady parade march (STRONG-light, STRONG-light). Clip 2 feels like a spinning carousel waltz (STRONG-light-light, STRONG-light-light). Which pairing organizes both clips accurately?",
      choices: [
        "Clip 1 moves in threes (Star-dot-dot) and Clip 2 moves in twos (Star-dot)",
        "Clip 1 moves in twos (Star-dot) and Clip 2 moves in threes (Star-dot-dot)",
        "Both Clip 1 and Clip 2 move in groups of two",
      ],
      correct: 1,
      rubric: {
        what: "feeling and organizing clearly accented duple (twos) and triple (threes) music through conducting, gesture, counters, or AAC",
        notYet: "Uses the same two-beat or random grouping for both duple and triple examples without aligning to strong accents.",
        partly: "Identifies duple marches cleanly and organizes triple waltzes after an adult speaks '1-2-3' along with the first two measures.",
        yes: "Organizes duple and triple examples accurately into repeating groups of two or three via conducting, seated sway, counters, or AAC with replay.",
      },
    },
  },

  "aivo.music.2.perform-with-rests": {
    materials: "four beat-box cards, quarter-note and quarter-rest tiles, a pair of rhythm sticks, and a quiet-hands visual cue",
    teach:
      "Silence in music is just as important as sound! A quarter rest lasts one whole steady beat—no tapping, no clapping, no sound pad trigger—yet the invisible heartbeat keeps ticking steadily right inside that quiet space! If you rush past the rest, the next sound arrives too early and bumps into beat 3 or 4. Showing a silent 'open palms' gesture—or watching the beat cursor cross the rest square on your sequencer—helps you preserve the entire quiet beat and jump right back in on the exact next beat!",
    guided: {
      prompt: "Look at this four-beat rhythm strip: beat 1 = ta, beat 2 = quarter rest (shh), beat 3 = ta, beat 4 = ta. What should your rhythm sticks or sound pad do during beat 2?",
      choices: [
        "Play a gentle soft tap so beat 2 does not feel empty",
        "Skip beat 2 completely and jump right into beat 3",
        "Stay silent across all of beat 2, then play beat 3",
      ],
      correct: 2,
      hint: "Give the silent beat its full time with quiet open hands before tapping beat 3.",
    },
    practice: {
      prompt: "While performing 'ta, ta, quarter rest, ta' on an adapted drum pad, Mateo stays quiet for only half of beat 3 and taps beat 4 too soon. What happened to the steady beat?",
      choices: [
        "He cut the rest short, so beat 4 landed too early",
        "He held the silent rest for two extra full beats",
        "He turned beat 1 into a pair of quick eighth notes",
      ],
      correct: 0,
    },
    sort: {
      prompt: "Match each four-beat rhythm with rests to which beat number stays completely silent.",
      pairs: [
        ["Ta, quarter rest, ta, ta", "Silent on beat 2"],
        ["Ta, ta, quarter rest, ta", "Silent on beat 3"],
        ["Quarter rest, ta, ta, ta", "Silent on beat 1"],
        ["Ta, ti-ti, ta, quarter rest", "Silent on beat 4"],
      ],
    },
    check: {
      prompt: "Your four-beat strip shows: ti-ti, quarter rest, ti-ti, quarter rest. How many total beats does this whole strip still last even though two beats have no sound?",
      choices: [
        "Two beats, because silent beats do not take up time",
        "Four beats, because each rest takes one full beat",
        "Six beats, because each ti-ti adds an extra beat",
      ],
      correct: 1,
    },
    reteach:
      "Let's train our ears and hands to LOVE the quiet beat! Lay four big numbered mats on the table: 1, 2, 3, 4. Put a rhythm stick tap on mats 1, 3, and 4, and place our Quiet-Hands card right on mat 2. As a steady pulse ticks 1-2-3-4, tap on 1, open both palms silently wide on 2 (whispering 'shh' only inside your brain!), then tap cleanly on 3 and 4! Notice how opening your hands keeps your body moving in rhythm so you NEVER cut the silence short or come back early.",
    transfer: {
      setting: "clapping 'B-I-N-G-O'",
      prompt: "Remember the classic song 'B-I-N-G-O' when you replace a letter with a silent beat (or silent open-hands sign instead of singing)? Why must the quiet space last the full length of the missing letter?",
      choices: [
        "So the whole song speeds up toward the very last verse",
        "Because every single letter in B-I-N-G-O lasts four beats",
        "So everyone stays on beat and enters together on the next letter",
      ],
      correct: 2,
    },
    show: {
      prompt: "Perform or program this four-beat pattern on a steady pulse: ta, quarter rest, ti-ti, ta. Which description proves you preserved the silent beat accurately?",
      choices: [
        "Sound on beat 1, full silence on beat 2, ti-ti on beat 3, sound on beat 4",
        "Sound on beat 1, a soft tap on beat 2, two sounds on beat 3, and silence on beat 4",
        "Sound on beat 1 followed right away by two short sounds on beat 2 with no silence",
      ],
      correct: 0,
      rubric: {
        what: "performing four-beat rhythms with quarter rests by remaining silent for the entire rest beat and resuming cleanly on the next beat",
        notYet: "Taps through the quarter rest, skips the rest beat, or re-enters off the steady pulse after the silence.",
        partly: "Stays silent for the rest beat after an adult gives an open-hands visual cue on the rest card.",
        yes: "Preserves complete silence for the full quarter-rest beat and resumes accurately on the following beat via adapted percussion or programmed playback.",
      },
    },
  },

  "aivo.music.2.play-longer-values": {
    materials: "a hanging triangle with striker, resonator bells, a sustaining digital synth pad, and two-beat and four-beat duration bars",
    teach:
      "Some classroom instruments—like a hanging triangle, resonator bells, or a digital synth pad—let one single note glow and ring across several steady beats! A quarter note rings for 1 beat. A half note (open white circle with a stem) rings smoothly for 2 steady beats: '1-2!' And our longest note yet—the whole note (an open white oval with NO stem at all)—rings continuously across ALL 4 steady beats: '1-2-3-4!' Listen closely to the underlying quarter-note pulse while your sound holds steady, without damping it early or re-striking too soon.",
    guided: {
      prompt: "Look at an open white oval note with NO stem sitting in a four-beat box—a whole note. When you strike a hanging triangle or press a sustaining digital note pad on beat 1, how long should that one sound hold?",
      choices: [
        "For 1 short beat, stopping cleanly before beat 2",
        "Across all 4 steady beats (1-2-3-4) unbroken",
        "Across 2 beats, then re-striking loudly on beat 3",
      ],
      correct: 1,
      hint: "A whole note fills an entire four-beat measure with one long, unbroken ring.",
    },
    practice: {
      prompt: "You play two consecutive half notes on a resonator bell against a steady four-beat pulse (beats 1, 2, 3, 4). On which beats do you strike the bell, and what happens on the other beats?",
      choices: [
        "Strike separately on every beat: 1, 2, 3, and 4",
        "Strike only on beat 1 and mute beats 2, 3, and 4",
        "Strike on beat 1 (hold 2) and beat 3 (hold 4)",
      ],
      correct: 2,
    },
    sort: {
      prompt: "Match each music note symbol to its sustained duration in a steady quarter-note pulse.",
      pairs: [
        ["Open oval with no stem (whole note)", "Sustains for 4 steady beats"],
        ["Open white head with a stem (half note)", "Sustains for 2 steady beats"],
        ["Filled black head with a stem (quarter note)", "Lasts for 1 steady beat"],
        ["Two half notes back to back", "Equals the 4-beat span of one whole note"],
      ],
    },
    check: {
      prompt: "Why do we choose a hanging triangle, resonator bell, singing voice, or sustaining synth pad—rather than short dry wooden rhythm sticks—when demonstrating half notes and whole notes?",
      choices: [
        "Sustaining instruments ring smoothly across 2 or 4 full beats",
        "Wooden rhythm sticks are too heavy for second graders to hold",
        "Hanging triangles can only ever play soft piano dynamic levels",
      ],
      correct: 0,
    },
    reteach:
      "Let's compare our three note lengths with colorful Lego-style duration bars lined up over four steady beat hearts! A Quarter Note bar covers 1 heart. A Half Note bar is twice as long and stretches across 2 hearts—strike on Heart 1 and slide your eyes smoothly over Heart 2 while the bell shimmers! A Whole Note bar stretches all the way across all 4 hearts—strike once gently on Heart 1 and keep your hand still, listening to the shimmer glide across Hearts 1, 2, 3, and 4! Touch the Half Note or Whole Note card on your AAC board to name each held sound.",
    transfer: {
      setting: "ringing a peace chime for mindfulness",
      prompt: "To open morning circle, your teacher asks you to play one whole-note chime on a resonator bell while the class counts four calm breaths (1, 2, 3, 4), followed by two half-note chimes (1-2, 3-4). How many total gentle strikes will you make?",
      choices: [
        "Eight strikes total—one gentle chime on every single count",
        "Three strikes total—one for 4 beats, then two for 2 beats each",
        "Two strikes total—one chime on count 1 and one on count 8",
      ],
      correct: 1,
    },
    show: {
      prompt: "Against a steady quarter-note pulse, you read Measure 1 (one whole note) and Measure 2 (two half notes) using a sustaining bell, voice, or digital note pad. Which description matches both written measures?",
      choices: [
        "Measure 1 strikes four separate times, and Measure 2 holds one sound for four beats",
        "Measure 1 holds for two beats with two silent beats, and Measure 2 holds for four beats",
        "Measure 1 holds one sound for 4 beats, and Measure 2 holds two sounds for 2 beats each",
      ],
      correct: 2,
      rubric: {
        what: "sustaining half notes (2 beats) and whole notes (4 beats) accurately against a quarter-note pulse and identifying each duration via symbols or AAC",
        notYet: "Cuts held notes off after one beat, re-strikes on every beat, or confuses the two-beat half note with the four-beat whole note.",
        partly: "Holds half notes for two beats cleanly and extends whole notes to all four beats when tracking a four-box duration bar.",
        yes: "Produces sustained two-beat half notes and four-beat whole notes accurately on a sustaining instrument, voice, or digital pad and identifies each through symbols or AAC.",
      },
    },
  },
};
