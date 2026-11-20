/**
 * Wave 2 bespoke skill-lesson source for shard `music-g5` (20 Grade 5 Music
 * skills across notation, rhythm-meter, pitch-melody, harmony, dynamics-expression,
 * listening, and composition).
 *
 * Compiled by `scripts/curriculum/k12-9-wave2-lesson-packs.mjs` into:
 *   - `music-g5-lessons-fall-2026.ts` (20 Grade 5 skills, 160 activities)
 *
 * Upholds R11–R15 invariants: concrete upper-elementary musical scores, chord
 * and interval charts, timestamped listening maps, balanced answer keys across
 * 0/1/2, balanced choice lengths with plausible distractors, honest recognition
 * checks (R12 — live vocal/instrumental performance is evaluated separately with
 * educator observation and rubric), and accessible voice, acoustic/adapted
 * instrument, AAC, switch-trigger, and playback access.
 */

export const lessons = {
  // =========================================================================
  // 1. BASIC KEY SIGNATURES (notation)
  // =========================================================================
  "aivo.music.5.basic-key-signatures": {
    materials:
      "treble-staff key signature cards (C, G, and F major), dry-erase staff board, color-coded accidental chips, and accessible keyboard or score playback",
    stimulus:
      "Key Signature Reference Board (Treble Clef)\n• C major: no sharps or flats -> all F notes stay F-natural; all B notes stay B-natural.\n• G major: 1 sharp on Line 5 (F5) -> every F in any octave (F5 or Space 1 F4) becomes F-sharp unless canceled by a natural sign.\n• F major: 1 flat on Line 3 (B4) -> every B in any octave becomes B-flat unless canceled by a natural sign.\nFour-Bar Treble Excerpt (G major key signature, 1 sharp on F5):\nm.1: G4 - A4 - B4 - G4 | m.2: F4 (Space 1) - G4 - A4 (half) | m.3: B4 - A4 - G4 - F5 (Line 5) | m.4: G4 (whole)",
    teach:
      "A key signature sits right beside the clef at the start of every staff line so a composer does not have to write the same sharp or flat over and over. In Grade 5, three major key signatures anchor most ensemble music: C major has no sharps or flats, G major places one sharp on the top line (F5), and F major places one flat on the middle line (B4). Here is the rule that surprises many readers at first: a sharp or flat in the key signature governs that pitch letter in EVERY octave across the whole piece, unless a natural sign temporarily cancels it for the rest of one measure. In the G-major excerpt above, both the low F4 in Space 1 (measure 2) and the high F5 on Line 5 (measure 3) are played or entered as F-sharp.",
    guided: {
      prompt:
        "Inspect the G-major excerpt on the reference board, which has one sharp placed on Line 5. Which alteration must a musician apply when entering or playing the Space 1 note in measure 2?",
      choices: [
        "Realize Space 1 as F-sharp, because the sharp applies to every F octave",
        "Keep Space 1 as F-natural, because the sharp symbol only affects Line 5 notes",
        "Lower Space 1 to F-flat, because lower spaces reverse sharp signatures automatically",
      ],
      correct: 0,
      hint: "Remember that a key signature sharp applies to every pitch with that letter name across the staff, not just the single line where the symbol is printed.",
    },
    practice: {
      prompt:
        "You open a concert-band flute part and see one flat sitting on Line 3 (B4) right after the treble clef. Measure 3 contains the notes F4, A4, B4, and C5 with no printed accidentals. Which major key is shown, and which pitch is altered?",
      choices: [
        "G major, raising C5 to C-sharp throughout measure 3",
        "C major, keeping all four printed pitches natural in measure 3",
        "F major, lowering B4 to B-flat in measure 3",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each treble-clef key signature clue to the major key and pitch rule it signals to a reader.",
      pairs: [
        [
          "Blank space between the treble clef and time signature",
          "C major: play all F and B pitches as natural",
        ],
        [
          "One sharp centered on Line 5 (F5)",
          "G major: raise every F to F-sharp across octaves",
        ],
        [
          "One flat centered on Line 3 (B4)",
          "F major: lower every B to B-flat across octaves",
        ],
        [
          "A natural sign printed before F4 inside measure 2 of a G-major piece",
          "Temporarily plays F-natural only until the next barline",
        ],
      ],
    },
    check: {
      prompt:
        "A student enters a four-bar folk tune in F major into a score-playback app so they can check it by ear. On playback, beat 3 of measure 2 clashes sharply with the accompaniment on the middle line. What is the most likely notation oversight?",
      choices: [
        "The student lowered Space 1 from F4 to F-flat instead of entering F-natural on beat 1",
        "The student entered B-natural on Line 3 instead of B-flat for F major",
        "The student omitted a sharp sign on Line 5, which F major requires in every measure",
      ],
      correct: 1,
    },
    reteach:
      "Think of a key signature as the house rule posted right at the front door of a piece of music. Before you read measure 1, scan the clef's doorstep for zero symbols (C major), one sharp on F (G major), or one flat on B (F major). Once you name the key, circle or highlight every matching letter on your score—including low F4 in Space 1 when you are in G major, or high B5 above the staff when you are in F major. Testing your entered notes through playback lets your ears confirm right away whether the key signature rule took effect.",
    transfer: {
      setting: "In a bass-clef ensemble part",
      prompt:
        "During fifth-grade strings rehearsal, the cello section reads a G-major piece in bass clef, where the single sharp sits on Line 4 (F3). Measure 4 has an F-natural sign in front of beat 2, and measure 5 starts on F3 with no printed accidental. How should the cellos read beat 1 of measure 5?",
      choices: [
        "As F-sharp, since the barline restores the G-major signature",
        "As F-natural, since a single natural sign cancels the signature for the whole line",
        "As F-flat, since bass clef switches sharp signatures to flat notes after barlines",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Three unmarked melody cards sit on a music stand. Card X has one flat on Line 3 and uses the notes F4, G4, A4, B4, C5. Card Y has no sharps or flats and uses C5, B4, A4, G4, F4. Card Z has one sharp on Line 5 and uses D5, E5, F5, G5. Which reading plan accurately interprets all three cards?",
      choices: [
        "Card X is G major (raise F-sharp), Card Y is F major (lower B-flat), and Card Z is C major (keep all pitches natural)",
        "Card X is F major (keep all natural), Card Y is C major (raise F-sharp), and Card Z is G major (lower B-flat)",
        "Card X is F major (play B-flat), Card Y is C major (all natural), and Card Z is G major (play F-sharp)",
      ],
      correct: 2,
      rubric: {
        what: "identifying C, G, and F major key signatures and applying their required F-sharp or B-flat consistently",
        notYet:
          "Confuses C, G, and F major signatures or treats printed F or B notes as natural when the signature alters them.",
        partly:
          "Identifies the three major key signatures accurately but misses an altered F or B in a second octave or after a temporary natural sign.",
        yes: "Names C, G, and F major accurately and applies required F-sharp or B-flat across octaves via accessible instrument, voice, or score playback.",
      },
    },
  },

  // =========================================================================
  // 2. COUNT WITH SYSTEM (rhythm-meter)
  // =========================================================================
  "aivo.music.5.count-with-system": {
    materials:
      "16-bar rhythm chart in 4/4, number-and-syllable counting strip (1 e & a / ta-ka-di-mi), AAC beat-marker board, and steady visual metronome",
    stimulus:
      "16-Bar Rhythm Tracker (4/4 Meter — Learner-Chosen Steady Tempo)\nPhrase 1 (Bars 1–4): quarters & paired eighths -> Bar 1: `1  2 &  3  4` | Bar 2: `1 &  2  3 &  4` | Bar 3: `1  2  (3)  4 &` | Bar 4: `1  2  3—4 (half)`\nPhrase 2 (Bars 5–8): dotted-quarter + eighth -> Bar 5: `1 (& 2) &  3  4` | Bar 6: `1  2  (3)  4` | Bar 7: `1 (& 2) &  3 &  4` | Bar 8: `1—2  3—4`\nPhrase 3 (Bars 9–12): sixteenth subdivisions -> Bar 9: `1 e & a  2  3  4` | Bar 10: `1  2 e & a  3  (4)` | Bar 11: `1 e & a  2 &  3  4` | Bar 12: `1  2  3—4`\nPhrase 4 (Bars 13–16): syncopation & cadence -> Bar 13: `1 & (2) &  3  4` | Bar 14: `1  2 &  (3)  4 &` | Bar 15: `1 e & a  2 &  3  4` | Bar 16: `1—2—3—4 (whole)`",
    teach:
      "Tracking a sixteen-bar rhythm without losing your place takes two habits working together: a consistent counting system and an unhurried steady pulse you choose yourself. In 4/4 time, numbers divide each beat clearly—main beats get 1, 2, 3, 4; eighth-note offbeats get '&'; and four equal sixteenth notes get '1 e & a' (or Takadimi syllables 'ta ka di mi'). Equally important, rests are never skipped; you still count silent beats like '(3)' or '(4)' aloud, with AAC markers, or through silent visual tracking so the beat grid never collapses. Grouping sixteen bars into four 4-bar phrases gives your eyes clear landmarks from measure 1 all the way to measure 16.",
    guided: {
      prompt:
        "Look at Phrase 2, Bar 5 on the 16-bar rhythm tracker, which begins with a dotted quarter note followed by a single eighth note. On which exact subdivision count does that eighth note enter?",
      choices: [
        "Right on beat 2, because the dot adds only a brief breath after beat 1",
        "On the '&' of beat 2, because the dotted quarter holds 1, &, and 2",
        "Directly on beat 3, because a dotted quarter lasts two full beats in 4/4",
      ],
      correct: 1,
      hint: "A quarter note lasts 1 beat (two eighths), and the dot adds half its value (one more eighth), totaling three eighth-note counts: 1, &, 2.",
    },
    practice: {
      prompt:
        "During Bar 10 (`quarter, four sixteenths, quarter, quarter rest`), a percussionist stops counting during beat 4's rest and jumps straight into Bar 11 early. Which counting strategy prevents that slip?",
      choices: [
        "Track beat 4 silently via whisper, AAC count tile, or visual pointer before Bar 11",
        "Replace every quarter rest across the 16-bar chart with an extra snare-drum tap so silence disappears",
        "Count only the measures containing sixteenth notes and estimate the length of all surrounding measures",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each one-beat or two-beat rhythmic figure in 4/4 time to its aligned number-counting pattern.",
      pairs: [
        ["Four beamed sixteenth notes on beat 1", "1 e & a"],
        ["Dotted quarter note followed by an eighth note across beats 1–2", "1 (& 2) &"],
        ["Quarter rest sitting on beat 3", "Silent count (3) kept in pulse"],
        ["Eighth, quarter, eighth syncopation across beats 1–2", "1  & (held through 2)  &"],
      ],
    },
    check: {
      prompt:
        "A student is preparing Phrase 3 (Bars 9–12), where Bar 9 has four sixteenth notes on beat 1 while Bar 12 has only quarters and a half note. What happens to the underlying quarter-note pulse between Bar 9 and Bar 12?",
      choices: [
        "The quarter-note pulse doubles in Bar 9 for the sixteenths and then drops to half tempo in Bar 12",
        "The quarter-note pulse pauses briefly after each sixteenth-note group so the player can reset count 2",
        "The quarter-note pulse stays steady while beat 1 simply subdivides into four equal parts",
      ],
      correct: 2,
    },
    reteach:
      "Picture a sixteen-bar rhythm like a sixteen-block city street with four evenly spaced streetlights on every block. Whether a block has four plain footsteps (quarter notes), quick little steps (sixteenths on '1 e & a'), or an empty crosswalk where you stand still (rests), the four streetlights stay the exact same distance apart. Pick a calm tempo where the trickiest bar—such as Bar 9's sixteenths or Bar 13's syncopation—feels comfortable, then keep your counting system running smoothly through every sounded beat and every rest.",
    transfer: {
      setting: "In a multi-bar drumline rehearsal",
      prompt:
        "Your fifth-grade percussion group plays a 16-bar cadence in 4/4 where measures 5–8 repeat the same rhythm twice and measure 9 introduces a surprise beat-3 rest. Which rehearsal tool best helps every player—including a classmate tracking with AAC count cards—stay aligned through all 16 bars?",
      choices: [
        "Remove the bar numbers above the staff so every drummer watches only the snare leader's sticks",
        "Mark four-bar phrase landmarks (1, 5, 9, 13) and track 1-2-3-4 steadily through every rest",
        "Increase the tempo slightly during Phrase 3 so the sixteen-bar cadence finishes with extra energy",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Examine Bar 13 of the tracker: an eighth note on beat 1, a quarter note entering on the '&' of beat 1 and holding through beat 2, an eighth note on the '&' of beat 2, then quarter notes on beats 3 and 4. Which statement accurately verifies the beat total and counting alignment of Bar 13?",
      choices: [
        "Four beats total: attacks land on 1, & of 1, & of 2, 3, and 4 while beat 2 holds",
        "Five beats total: syncopated quarter notes add an extra beat between beat 1 and beat 3",
        "Three beats total: holding across beat 2 removes one full beat from the measure count",
      ],
      correct: 0,
      rubric: {
        what: "tracking a 16-bar rhythm with a consistent number or syllable counting system while preserving rests and subdivisions",
        notYet:
          "Drops silent beats during rests, loses track of bar boundaries, or shifts the underlying pulse whenever subdivisions change.",
        partly:
          "Counts most of the 16 bars consistently at a chosen tempo, with occasional drift on dotted, sixteenth, or syncopated figures.",
        yes: "Tracks all 16 bars accurately at a learner-chosen steady tempo via voice, AAC-linked markers, or silent visual tracking while preserving every rest and subdivision.",
      },
    },
  },

  // =========================================================================
  // 3. EIGHT-MEASURE MELODY (composition)
  // =========================================================================
  "aivo.music.5.eight-measure-melody": {
    materials:
      "eight-measure blank treble-staff composition sheet, G-major scale reference strip (G A B C D E F# G), phrase-arc markers, and digital score playback",
    stimulus:
      "Eight-Measure Draft Melody — \"Riverbank Walk\" (G Major, 1 sharp: F#, 4/4 Meter)\nPhrase 1 (Question, m.1–4):\n  m.1: G4 - A4 - B4 - G4 | m.2: C5 - B4 - A4 (half) | m.3: B4 - C5 - D5 - B4 | m.4: A4 - G4 - D5 (half) [Pause on D5 — scale degree 5]\nPhrase 2 (Answer, m.5–8):\n  m.5: G4 - A4 - B4 - G4 | m.6: C5 - B4 - A4 (half) | m.7: B4 - A4 - G4 - F#4 | m.8: G4 (whole) [Home arrival on G4 — scale degree 1]",
    teach:
      "An eight-measure melody feels like a complete musical conversation when you shape it into two balanced four-measure phrases with purposeful resting tones. In tonal music, the end of Phrase 1 (measure 4) works like a comma or question mark: landing on scale degree 5 (the dominant, D in G major) or scale degree 2 (A) creates a clear musical pause that invites the listener to keep listening. Phrase 2 (measures 5–8) answers that pause and brings the tune home by resolving onto scale degree 1 (the tonic, G in G major) on beat 1 of measure 8 with a longer note value. Testing your notated draft through an instrument or accessible score playback lets you hear right away whether measure 4 sounds paused and measure 8 sounds finished.",
    guided: {
      prompt:
        "Look at Phrase 1 and Phrase 2 of \"Riverbank Walk\" in G major. Why does measure 4 end on D5 while measure 8 ends on G4?",
      choices: [
        "D5 sits outside the G-major scale, forcing the melody to modulate into D major before returning",
        "Treble-clef notation rules prohibit two phrases inside an eight-bar tune from ending on matching letters",
        "D5 (degree 5) forms an open pause at m.4, while G4 (tonic) settles home at m.8",
      ],
      correct: 2,
      hint: "Compare how scale degree 5 (dominant) sounds like a temporary pause with how scale degree 1 (tonic) sounds like arriving home.",
    },
    practice: {
      prompt:
        "A composer drafts an eight-measure melody in C major (C D E F G A B C). Phrase 1 ends on G4 in measure 4, and Phrase 2 currently ends on B4 (scale degree 7) in measure 8. When played back, the ending feels unfinished and tense. Which revision resolves Phrase 2 onto the home resting tone?",
      choices: [
        "Keep measure 8 on B4 and print a fortissimo mark above the final barline to sound decisive",
        "Move measure 8 from B4 up to tonic C5 on beat 1 and hold it for a half or whole note",
        "Change measure 4 from G4 to B4 as well so both phrase endings share identical leading-tone tension",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each phrase-ending choice in an eight-measure F-major melody (F G A Bb C D E F) to its musical effect.",
      pairs: [
        ["Ending Phrase 1 (m.4) on C5 (scale degree 5)", "Creates an open half-cadence pause"],
        ["Ending Phrase 2 (m.8) on F4 (scale degree 1) as a whole note", "Delivers a strong final home resolution"],
        ["Ending Phrase 2 (m.8) on E4 (leading tone)", "Leaves strong upward pull instead of closure"],
        ["Writing four measures + four measures with clear phrase arcs", "Balances question and answer structure"],
      ],
    },
    check: {
      prompt:
        "Look back at measure 7 of \"Riverbank Walk\" (`B4 - A4 - G4 - F#4`) leading into measure 8 (`G4`). How does that F#4 on beat 4 help measure 8 feel like a purposeful arrival?",
      choices: [
        "F#4 is the leading tone a half step below G4, pulling smoothly up into tonic G4",
        "F#4 acts like a beat-4 rest that clears the G-major key signature right before the final measure",
        "F#4 leaps an octave away from G4 so the listener hears dramatic pitch contrast at the cadence",
      ],
      correct: 0,
    },
    reteach:
      "Compare an eight-measure melody to a two-line poem: line one pauses at a comma, and line two closes at a period. To plan those landmarks before writing a single measure, find your key's home note (tonic, scale degree 1) and its fifth scale step (dominant, scale degree 5). Place the dominant on beat 1 or 3 of measure 4 for your comma, and reserve the tonic on a long note in measure 8 for your period. When you play back the score, cover your eyes and check if your ears can tell where the halfway pause and the final period land.",
    transfer: {
      setting: "Scoring a class animation short",
      prompt:
        "Your group needs an eight-measure C-major loop for a short animation showing a paper boat floating out to sea (m.1–4) and returning safely to the dock (m.5–8). Which resting-tone plan best matches the story's two halves?",
      choices: [
        "End measure 4 on a C4 whole note for full rest, then end measure 8 on a short F#4 eighth note",
        "End both measure 4 and measure 8 on chromatic pitches outside C major to suggest ocean waves",
        "Pause measure 4 on dominant G4 for open travel, and resolve measure 8 onto tonic C4 at the dock",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Maya reviews two eight-measure drafts in D major (D E F# G A B C# D). Draft 1 places an A4 half note at measure 4 and a D4 whole note at measure 8. Draft 2 places a C#5 eighth note at measure 4 and an E4 quarter note at measure 8. Which judgment best explains why Draft 1 fulfills the composition goal?",
      choices: [
        "Draft 1 relies exclusively on stepwise half notes and eliminates every quarter note across all eight measures",
        "Draft 1 lands both phrases on key-supported resting tones: dominant A4 at m.4 and tonic D4 at m.8",
        "Draft 1 removes both sharps from the D-major key signature so any treble instrument can sight-read it easily",
      ],
      correct: 1,
      rubric: {
        what: "composing and notating an eight-measure melody with purposeful phrase endings on context-supported resting tones",
        notYet:
          "Writes notes across eight measures without clear four-bar phrasing or ends phrases on unsettled tones that do not reflect the tonal center.",
        partly:
          "Creates two four-bar phrases in key, with one phrase ending cleanly on a resting tone while the other ending feels abrupt or unresolved.",
        yes: "Notates an eight-measure melody in an established key, marks both phrase endings on context-supported resting tones (pause then home), and verifies the phrasing via playback or accessible performance.",
      },
    },
  },

  // =========================================================================
  // 4. EXPLAIN MOOD CHOICES (listening)
  // =========================================================================
  "aivo.music.5.explain-mood-choices": {
    materials:
      "timestamped listening map for Smetana's Vltava (The Moldau), mood-evidence graphic organizer, and AAC musical-element cards",
    stimulus:
      "Listening Map Excerpt — Bedřich Smetana, \"Vltava (The Moldau)\" (Czech Symphonic Poem)\n• 0:00–0:25: Two flutes weave interlocking ripple figures at piano (p) in a flowing moderate tempo, accompanied by delicate plucked strings.\n• 0:26–0:55: Full violin section enters with a broad, sweeping minor melody at mezzo forte (mf) over steady rolling accompaniment.\n• 0:56–1:25: French horns and trumpets add echoing fanfare calls at forte (f) while the texture grows fuller.\n• 1:26–1:55: Full brass, timpani rolls, and surging low strings climb to fortissimo (ff) with driving energy.",
    teach:
      "Composers shape a piece's mood by shifting concrete musical elements—dynamics (loudness), tempo (pace of the beat), and instrumentation (which tone colors enter or drop out). When you explain a mood interpretation in Grade 5, naming a single feeling word is only the starting line; strong listeners back up their claim by citing at least two timestamped moments on a listening map. Just as important, music rarely has only one 'correct' emotional label: one listener may hear the opening of Smetana's Vltava as 'curious and shimmering' because of the soft flutes at 0:00, while another hears 'restless and urgent' because of the surging brass and timpani at 1:26. Both interpretations are strong when each listener anchors their view in real audible evidence.",
    guided: {
      prompt:
        "Using the Vltava listening map, which response backs up an 'adventurous and heroic' mood interpretation with two specific musical changes?",
      choices: [
        "Echoing forte horn fanfares enter at 0:56, followed by a fortissimo brass-and-timpani surge at 1:26",
        "Czech rivers wind through historic mountain valleys, which naturally makes every orchestral river poem sound adventurous",
        "The opening two flutes maintain the exact same soft piano dynamic and plucked accompaniment from 0:00 through 1:55",
      ],
      correct: 0,
      hint: "Look for a response that points to two timestamped moments mentioning concrete dynamics or instrument changes from the listening map.",
    },
    practice: {
      prompt:
        "Your partner says the Vltava excerpt feels 'peaceful and gentle' and cites the soft flutes and plucked strings at 0:00. You think the excerpt feels 'dramatic and stormy' based on the fortissimo brass and timpani at 1:26. What is the strongest analytical takeaway?",
      choices: [
        "Only your partner's view holds up because the opening twenty-five seconds fix a piece's single true mood",
        "Both views are supported because each cites concrete musical evidence from a real moment in the piece",
        "Neither view earns credit until the whole class votes on one shared mood word for the entire listening map",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each audible composer choice on a listening map to the musical element it directly illustrates.",
      pairs: [
        ["Growing from piano (p) at 0:00 to fortissimo (ff) at 1:26", "Dynamic change"],
        ["Adding French horns, trumpets, and timpani to solo flutes", "Instrumentation change"],
        ["Gradually accelerating the beat as the river enters rapids", "Tempo change"],
        ["Citing 0:26 and 1:26 to support two classmates' different mood cards", "Evidence-based interpretation"],
      ],
    },
    check: {
      prompt:
        "A classmate writes on an AAC response sheet: 'This recording feels suspenseful because it is cool and I liked the title.' How should you coach them to meet the Grade 5 evidence standard?",
      choices: [
        "Ask them to swap the mood card 'suspenseful' for 'cheerful' so it aligns with the most popular class answer",
        "Have them copy the composer's nationality and birth year onto the organizer instead of replaying the audio",
        "Have them cite two timestamped dynamic, tempo, or instrument shifts that create suspense",
      ],
      correct: 2,
    },
    reteach:
      "Think of a musical mood explanation like a detective's case file. Your mood word—whether calm, suspenseful, proud, playful, or dramatic—is your claim, and the composer's changes in volume, beat pace, and instrument colors are your clues. Point to two specific timestamps on the listening map (for example, when the drums enter or when the violins soften to pianissimo) so anyone listening can hear what you heard. If a friend picks a different mood card and backs it up with their own two timestamps, both case files hold up because different ears notice different highlights.",
    transfer: {
      setting: "Reviewing a film-score cue",
      prompt:
        "While studying a documentary scene about migrating monarch butterflies, you hear a solo cello playing a slow, quiet (`p`) melody at 0:10, followed at 0:45 by sparkling marimba patterns, bright flutes, and a brisker tempo at `mf`. Which explanation best connects the music to a mood shift?",
      choices: [
        "The mood shifts from reflective to lively as slow `p` solo cello (0:10) gives way to brisk `mf` marimba and flutes (0:45)",
        "Monarch butterflies travel thousands of miles in bright sunlight, so any cello recording paired with them sounds joyful",
        "The composer kept the tempo, loudness, and solo cello completely unchanged from 0:10 through 0:45 to keep one static feeling",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two students analyze Florence Price's energetic \"Juba Dance\" listening map (0:00 lively syncopated strings at `mf`; 0:34 crisp snare/woodblock percussion joins at `f`; 0:58 sudden drop to playful `p` woodwinds). Devon picks 'celebratory' citing 0:00 and 0:34; Tessa picks 'mischievous' citing 0:00's syncopation and the sudden `p` woodwind drop at 0:58. Which evaluation is most accurate?",
      choices: [
        "Only Devon's response earns credit because loud forte percussion always overrides quiet woodwind moments in mood analysis",
        "Both students meet the goal by backing distinct mood claims with two real musical timestamps each",
        "Neither student meets the goal because two listeners examining the same listening map must select identical mood labels",
      ],
      correct: 1,
      rubric: {
        what: "supporting a musical mood interpretation with two specific moments of tempo, dynamic, or instrumentation change while acknowledging another valid view",
        notYet:
          "Names a mood word without citing concrete musical changes, or treats one single mood word as the only acceptable response.",
        partly:
          "Supports a mood choice with one musical detail or cites two moments without acknowledging that a different supported listener response is valid.",
        yes: "Connects a mood interpretation to at least two specific dynamic, tempo, or instrumentation moments via timestamps, map, or AAC while respecting another evidence-backed view.",
      },
    },
  },

  // =========================================================================
  // 5. IDENTIFY ENSEMBLE TYPES (listening)
  // =========================================================================
  "aivo.music.5.identify-ensemble-types": {
    materials:
      "four-ensemble timbre reference chart (orchestra, concert band, choir, jazz combo), instrument-family photo cards, and AAC ensemble labels",
    stimulus:
      "Ensemble Sound-Clue Reference Chart\n• Orchestra: Full bowed string family (violins, violas, cellos, double basses) PLUS woodwinds, brass, and percussion.\n• Concert Band: Woodwinds (flutes, clarinets, saxophones, oboes, bassoons), brass (trumpets, horns, trombones, tubas), and percussion — NO bowed string choir.\n• Choir: Layered human singing voices (soprano, alto, tenor, bass) blending text or vocal syllables, a cappella or with light accompaniment.\n• Jazz Combo: Small group (about 3–7 players) with rhythm section (walking bass, drum set with ride cymbal, piano/guitar comping) supporting solo horns improvising choruses.",
    teach:
      "Identifying a performing ensemble by ear works best when you listen for TWO distinct sound clues rather than guessing from a single instrument. An orchestra stands out because you hear rich bowed strings—violins, violas, cellos, and basses—blending with woodwinds, brass, and percussion. A concert band also has bright woodwinds, brass, and percussion (often featuring saxophones and clarinets in the lead melody), yet lacks a full bowed string section. A choir centers on layered human voices harmonizing together, while a jazz combo pairs a compact rhythm section—walking bass, swung ride cymbal, and comping piano or guitar—with individual soloists trading improvised melodies.",
    guided: {
      prompt:
        "You hear a recording featuring a crisp clarinet melody, warm French horns, a rich saxophone section, and snare drum marches, with no violins or cellos anywhere in the mix. Which ensemble fits those clues?",
      choices: [
        "Jazz combo, because alto and tenor saxophones appear exclusively inside small improvised groups",
        "Concert band, because winds, saxophones, brass, and percussion play without bowed strings",
        "Orchestra, because any large ensemble blending French horns with snare drums must be orchestral",
      ],
      correct: 1,
      hint: "Check the reference chart for the large wind-and-percussion group that carries melodies in clarinets and saxophones without bowed strings.",
    },
    practice: {
      prompt:
        "In a listening clip, a shimmering ride cymbal and walking upright bass keep a steady swung groove underneath chord punches on piano, while a solo trumpet improvises a chorus and then hands off to a tenor saxophone. Which ensemble and two clues match best?",
      choices: [
        "Orchestra — bowed violin sections blending with orchestral timpani rolls and oboes",
        "Choir — layered soprano, alto, tenor, and bass vocal sections harmonizing a folk lyric",
        "Jazz combo — walking bass and ride cymbal backing improvised horn solos",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each pair of audible sound clues to the performing ensemble it most clearly identifies.",
      pairs: [
        ["Soaring bowed violins + cellos paired with woodwinds and brass", "Orchestra"],
        ["Clarinet melody + euphoniums, tubas, and percussion with no violins", "Concert band"],
        ["Unaccompanied soprano, alto, tenor, and bass voices singing lyrics", "Choir"],
        ["Swung ride cymbal, walking bass, piano comping, and alto sax solo", "Jazz combo"],
      ],
    },
    check: {
      prompt:
        "A mystery recording plays a crossover holiday arrangement where forty voices sing four-part harmony backed by full violins, cellos, trumpets, and timpani. How should a Grade 5 listener classify this atypical excerpt?",
      choices: [
        "Give a qualified answer naming a combined choir and orchestra, citing both voices and bowed strings",
        "Classify it strictly as a jazz combo, because crossover arrangements never fit classical ensemble names",
        "Skip classifying the clip completely, because standard ensembles are never allowed to perform together",
      ],
      correct: 0,
    },
    reteach:
      "Use a quick two-question checklist whenever you classify an ensemble recording. Question 1: Are human singing voices the main instrument? If yes, you are hearing a choir (or choir plus accompaniment). Question 2: If it is instrumental, do you hear a big section of bowed strings like violins and cellos? Bowed strings plus winds mean orchestra; big winds, brass, and saxophones without bowed strings mean concert band; and a small swung rhythm section (bass, drum set, piano/guitar) trading improvised solos points straight to a jazz combo.",
    transfer: {
      setting: "At a community arts festival",
      prompt:
        "As you walk toward an outdoor pavilion before seeing the stage, you hear sweeping violin melodies answered by cellos, a soaring oboe solo, and warm French horns over a deep timpani roll. Which group is performing on stage?",
      choices: [
        "A compact jazz combo performing improvised horn solos over walking bass and drum set",
        "An orchestra blending bowed strings with woodwinds, brass, and timpani",
        "An unaccompanied treble choir harmonizing folk songs without any instruments",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Four short audio clips are played on a listening station. Clip 1: walking bass, brushed snare, piano chords, solo trombone. Clip 2: blended soprano/alto/tenor/bass voices singing a folk round. Clip 3: flutes, clarinets, alto saxophones, trumpets, tubas, crash cymbals. Clip 4: violins, violas, cellos, bassoons, horns. Which set of labels classifies all four clips accurately?",
      choices: [
        "Clip 1: Concert band; Clip 2: Orchestra; Clip 3: Jazz combo; Clip 4: Choir",
        "Clip 1: Choir; Clip 2: Jazz combo; Clip 3: Orchestra; Clip 4: Concert band",
        "Clip 1: Jazz combo; Clip 2: Choir; Clip 3: Concert band; Clip 4: Orchestra",
      ],
      correct: 2,
      rubric: {
        what: "identifying orchestra, concert band, choir, and jazz combo by ear using two concrete audible clues",
        notYet:
          "Guesses ensemble names without connecting them to instrument families, vocal textures, or rhythm-section clues.",
        partly:
          "Identifies two or three ensembles accurately or names the right ensemble using only one vague sound clue.",
        yes: "Classifies orchestra, concert band, choir, and jazz combo using two specific audible clues each via list or AAC, and gives qualified answers for crossover groups.",
      },
    },
  },

  // =========================================================================
  // 6. MAJOR AND MINOR CHORDS (harmony)
  // =========================================================================
  "aivo.music.5.major-minor-chords": {
    materials:
      "keyboard or barred-instrument triad strip, half-step interval ruler, major/minor AAC quality cards (M / m), and matched-register audio playback",
    stimulus:
      "Triad Structure Comparison (Matched Register & Loudness)\n• C Major Triad (C – E – G):\n  Bottom interval C -> E = Major 3rd (4 half steps: C#-D-D#-E)\n  Top interval    E -> G = Minor 3rd (3 half steps: F-F#-G)\n  Outer interval  C -> G = Perfect 5th (7 half steps)\n• C Minor Triad (C – Eb – G):\n  Bottom interval C -> Eb = Minor 3rd (3 half steps: C#-D-Eb)\n  Top interval    Eb -> G = Major 3rd (4 half steps: E-F-F#-G)\n  Outer interval  C -> G = Perfect 5th (7 half steps)\nKey Insight: Both chords share the exact same root (C) and fifth (G); ONLY the middle note (the 3rd) shifts by one half step!",
    teach:
      "A triad stacks three notes in thirds—a root, a third, and a fifth—and comparing major and minor triads comes down to one exact structural difference: the middle note. In a major triad like C–E–G, the bottom step from root to third spans four half steps (a major third), and the top step from third to fifth spans three half steps. Lower that middle note by just one half step to E-flat, and C–Eb–G becomes a minor triad with three half steps on the bottom and four on top—while the outer fifth (C to G) never moves at all. Listening to isolated chords at the same loudness and pitch register trains your ear to recognize chord quality directly instead of relying only on oversimplified mood labels like 'happy' or 'sad.'",
    guided: {
      prompt:
        "Compare the C major triad (C–E–G) and C minor triad (C–Eb–G) on the comparison chart. Which single note changes when transforming a major triad into its parallel minor triad?",
      choices: [
        "The bottom root lowers by one whole step while the third and fifth stay fixed",
        "The top fifth rises by one half step while the root and middle third stay fixed",
        "The middle third lowers by one half step while root and fifth stay fixed",
      ],
      correct: 2,
      hint: "Look closely at the three letter names of C–E–G versus C–Eb–G to spot the only pitch that moved.",
    },
    practice: {
      prompt:
        "Why should a listener avoid using mood words like 'happy' or 'sad' as the ONLY evidence when classifying an isolated triad as major or minor?",
      choices: [
        "Tempo and style also shape mood—upbeat minor dances feel lively, so chord quality relies on the third",
        "Minor triads always contain four stacked notes instead of three and therefore cannot express clear moods",
        "Major triads are always scored fortissimo on brass while minor triads are always whispered on low strings",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each three-note triad spelling to whether it builds a Major triad (4 + 3 half steps) or a Minor triad (3 + 4 half steps).",
      pairs: [
        ["C – E – G (4 half steps below, 3 above)", "Major triad"],
        ["A – C – E (3 half steps below, 4 above)", "Minor triad"],
        ["G – B – D (4 half steps below, 3 above)", "Major triad"],
        ["D – F – A (3 half steps below, 4 above)", "Minor triad"],
      ],
    },
    check: {
      prompt:
        "You replay a mystery triad rooted on F4 three times at mezzo-forte on a digital piano: F4, A4, and C5 sound together. Counting half steps from F to A gives four half steps (F#-G-G#-A), and from A to C gives three half steps (Bb-B-C). What quality is this triad?",
      choices: [
        "A minor triad, because its bottom root F4 sits in a treble-staff space rather than on a line",
        "A major triad, with four half steps below and three half steps above",
        "Neither major nor minor, because the outer span from F4 to C5 forms an octave interval",
      ],
      correct: 1,
    },
    reteach:
      "When two chords sound side by side at the same volume and register, listen straight into the center of the chord rather than its outer shell. Both C–E–G (major) and C–Eb–G (minor) share the sturdy outer frame of root C and fifth G—seven half steps apart. On a keyboard or digital playback bar, play C and G together first, then alternate dropping E (bright, open major third on bottom) and E-flat (darker, closer minor third on bottom) into the middle slot. Replaying the two chords back to back makes that single half-step shift jump right out to your ear.",
    transfer: {
      setting: "Accompanying a folk song on keyboard",
      prompt:
        "A lead sheet calls for a G minor chord (`Gm`) in measure 4 right after a G major chord (`G`: G–B–D) in measure 3. Which three keys form the G minor triad?",
      choices: [
        "G – B – D-sharp, raising the top fifth by one half step while keeping G and B",
        "G-flat – B – D, lowering the bottom root by one half step while keeping B and D",
        "G – B-flat – D, lowering the middle third by one half step",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "During an aural check using matched loudness and register, Chord 1 is voiced D–F–A and Chord 2 is voiced D–F#–A. A student replays both and selects AAC symbols 'm' for Chord 1 and 'M' for Chord 2. Which musical proof confirms their choice?",
      choices: [
        "D to F is 3 half steps (minor 3rd -> minor), while D to F# is 4 half steps (major 3rd -> major)",
        "Chord 1 is minor solely because it played first, and Chord 2 is major solely because it uses a sharp",
        "D–F–A is minor because it lacks a perfect fifth, while D–F#–A adds an extra upper note for fullness",
      ],
      correct: 0,
      rubric: {
        what: "distinguishing isolated major and minor triads by ear and structure at matched register and loudness",
        notYet:
          "Relies only on loudness, tempo, or mood stereotypes, or mixes up major and minor triad qualities even with replay.",
        partly:
          "Identifies major or minor triads accurately on familiar C-rooted examples but needs prompting to verify the middle-third half-step shift on new roots.",
        yes: "Classifies clearly voiced major and minor triads reliably with replay via symbols or AAC and explains quality using the third interval rather than mood labels alone.",
      },
    },
  },

  // =========================================================================
  // 7. MAP PHRASE STRUCTURE (pitch-melody)
  // =========================================================================
  "aivo.music.5.map-phrase-structure": {
    materials:
      "four-phrase melody listening map, letter-form tiles (A, A', B, C), color-coded contour highlighters, and AAC form cards",
    stimulus:
      "Four-Phrase Melody Map — \"Lantern Boat\" (C Major, 4/4 Meter)\n• Phrase 1 (m.1–2): C4 – D4 – E4 – G4 | E4 – D4 – C4 (half)  [Label: A]\n• Phrase 2 (m.3–4): C4 – D4 – E4 – G4 | A4 – G4 – E4 (half)  [Starts identically to Phrase 1, rises to A4 and pauses on E4]\n• Phrase 3 (m.5–6): A4 – G4 – F4 – E4 | D4 – F4 – E4 – D4    [New high starting register and steady descending steps]\n• Phrase 4 (m.7–8): C4 – D4 – E4 – G4 | E4 – D4 – C4 (half)  [Exact return of Phrase 1]",
    teach:
      "Musicians map a melody's phrases with letters so they can see its architectural blueprint at a glance. Always give the very first phrase the letter A. When a later phrase repeats Phrase 1 note for note and rhythm for rhythm, mark it A (same); when it keeps recognizable opening material from A but alters its ending or contour, mark it A'—read 'A-prime' (similar); and when a phrase introduces clearly new pitch direction, register, or rhythm, give it a new letter such as B (different). Every letter choice should be backed by concrete pitch or rhythm evidence from the score or recording.",
    guided: {
      prompt:
        "Compare Phrase 1 (`C-D-E-G | E-D-C`) and Phrase 2 (`C-D-E-G | A-G-E`) on the \"Lantern Boat\" map. Which letter label and musical reason best describe Phrase 2?",
      choices: [
        "A' (similar): it keeps the C-D-E-G opening and rhythm but alters the ending to A-G-E",
        "B (different): changing even a single closing pitch removes all structural connection to Phrase 1",
        "A (same): both phrases stay inside the C-major key signature and end on a half note",
      ],
      correct: 0,
      hint: "Notice that the entire first measure of Phrase 2 copies Phrase 1 verbatim, while only the second measure shifts upward.",
    },
    practice: {
      prompt:
        "Using all four phrases of \"Lantern Boat\" on the melody map, which complete four-letter form diagram accurately charts Phrases 1 through 4?",
      choices: [
        "A – B – C – D, because every new two-measure phrase automatically earns the next letter in order",
        "A – A – B – B, because the first two phrases repeat identically and the last two repeat identically",
        "A – A' – B – A, because Phrase 2 varies A's ending, Phrase 3 contrasts, and Phrase 4 returns A",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each phrase comparison to the standard form label musicians place on a listening map.",
      pairs: [
        ["Identical pitches, contour, and rhythm as Phrase 1", "A (same)"],
        ["Same opening motif as Phrase 1 with an altered final cadence", "A' (similar)"],
        ["Contrasting high register and brand-new rhythmic pattern", "B (different)"],
        ["A recurring A refrain alternating with two distinct episodes (B and C)", "ABACA (rondo form)"],
      ],
    },
    check: {
      prompt:
        "Why does Phrase 3 of \"Lantern Boat\" (`A4-G4-F4-E4 | D4-F4-E4-D4`) earn the label B rather than A'?",
      choices: [
        "Because Phrase 3 shifts to a completely new instrument family that never played in Phrases 1–2",
        "Because Phrase 3 starts high on A4 with descending quarter steps instead of C-D-E-G",
        "Because every third phrase inside a four-phrase folk melody must automatically carry the letter B",
      ],
      correct: 1,
    },
    reteach:
      "Mapping phrase form is like sorting four postcards from a trip. Hold Phrase 1 up as your master postcard (A). Place each new phrase directly beside it and ask two concrete questions: Do the opening pitches and rhythms match? And does the ending land the same way? Match on both = exact twin (A); match the start but tweak the ending = cousin (A'); brand-new contour and rhythm = totally fresh scene (B). Saying or pointing to the exact notes that matched or changed makes your map rock-solid.",
    transfer: {
      setting: "Listening to a classical rondo",
      prompt:
        "Your class maps a five-section violin rondo: Section 1 introduces a bouncy stepwise tune; Section 2 plays a smooth leaping melody in a higher key; Section 3 brings back the bouncy tune verbatim; Section 4 features a quiet minor march; Section 5 returns the bouncy tune one last time. Which letter map fits this rondo?",
      choices: [
        "A – A' – A' – B – B",
        "A – B – C – D – E",
        "A – B – A – C – A",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Examine a new four-phrase melody: Phrase 1 = `G-A-B-G | A-G-E`; Phrase 2 = `G-A-B-G | A-G-E`; Phrase 3 = `D5-D5-B4-A4 | B4-A4-G4`; Phrase 4 = `G-A-B-G | A-B-G`. Which form map and supporting evidence are accurate?",
      choices: [
        "A – A – B – A': Phrase 2 repeats A verbatim, Phrase 3 descends from D5, and Phrase 4 varies A's ending",
        "A – A' – B – A: Phrase 2 alters every opening note of Phrase 1 while Phrase 4 brings Phrase 1 back verbatim",
        "A – B – A – B: Phrases 1 and 3 share the same ascending contour while Phrases 2 and 4 share identical endings",
      ],
      correct: 0,
      rubric: {
        what: "mapping melodic phrases with A, A-prime, and B symbols supported by concrete pitch or rhythm evidence",
        notYet:
          "Assigns letters sequentially (A, B, C, D) without comparing phrases or labels contrasting sections as identical.",
        partly:
          "Distinguishes exact repeats (A) from contrasting phrases (B) but blurs similar modified phrases (A') or omits pitch/rhythm evidence.",
        yes: "Labels phrases accurately with A, A', and B (or equivalent symbols) and supports every same/similar/different decision with specific pitch or rhythm evidence.",
      },
    },
  },

  // =========================================================================
  // 8. MELODIC DICTATION STEPS (notation)
  // =========================================================================
  "aivo.music.5.melodic-dictation-steps": {
    materials:
      "laminated treble-staff dictation boards, magnetic notehead tiles, tonic-anchor card (G4 on Line 2), and three-hearing audio player",
    stimulus:
      "Treble-Staff Stepwise Dictation Guide (4/4 Meter)\nTreble Lines (bottom to top): E4 (Line 1) – G4 (Line 2) – B4 (Line 3) – D5 (Line 4) – F5 (Line 5)\nTreble Spaces (bottom to top): F4 (Space 1) – A4 (Space 2) – C5 (Space 3) – E5 (Space 4)\nStepwise Rule: Every single step up or down alternates LINE <-> SPACE (e.g., G4 Line 2 -> up 1 step -> A4 Space 2 -> up 1 step -> B4 Line 3).\nWorked 2-Bar Dictation (Supplied Tonic = G4 on Line 2):\n  m.1: G4 (quarter) – A4 (quarter) – B4 (quarter) – B4 (quarter)\n  m.2: A4 (quarter) – G4 (quarter) – G4 (half)",
    teach:
      "Melodic dictation turns a short tune you hear into accurately placed notes on the treble staff, and working across three structured hearings makes the job clear and calm. On Hearing 1, anchor your supplied starting tonic on the staff (such as G4 on Line 2) and trace the overall direction—does the melody climb, repeat, or step back down? On Hearing 2, apply the stepwise line-space rule: every single scale step moves strictly from a line to the neighboring space, or from a space to the neighboring line, while a repeated pitch stays put. On Hearing 3, verify each note's duration (quarters, paired eighths, or closing half note) and replay your notation or note tiles to confirm every pitch matches what you heard.",
    guided: {
      prompt:
        "A short melody begins on the supplied tonic G4 (Line 2). Across four quarter notes, you hear: start, step up, step up, step down. Which treble-staff sequence matches what you heard?",
      choices: [
        "G4 (Line 2) – B4 (Line 3) – D5 (Line 4) – B4 (Line 3)",
        "G4 (Line 2) – A4 (Space 2) – B4 (Line 3) – A4 (Space 2)",
        "G4 (Line 2) – F4 (Space 1) – E4 (Line 1) – F4 (Space 1)",
      ],
      correct: 1,
      hint: "In stepwise motion, never jump straight from line to line; move strictly line -> space -> line -> space.",
    },
    practice: {
      prompt:
        "During a three-hearing dictation in C major, the supplied starting note is C5 (Space 3). You hear four quarter notes: start, step down, step down, step up, followed by a half note stepping up one more time. Which notated sequence matches all five notes?",
      choices: [
        "C5 (Space 3) – B4 (Line 3) – A4 (Space 2) – B4 (Line 3) – C5 (Space 3, half)",
        "C5 (Space 3) – A4 (Space 2) – F4 (Space 1) – A4 (Space 2) – C5 (Space 3, half)",
        "C5 (Space 3) – D5 (Line 4) – E5 (Space 4) – D5 (Line 4) – C5 (Space 3, half)",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each step of a three-hearing stepwise dictation routine to the specific check it accomplishes.",
      pairs: [
        ["Hearing 1: Place the supplied tonic and trace up/down contour", "Builds the directional outline from the anchor note"],
        ["Hearing 2: Alternate line-to-space for each step and hold repeats", "Locks in exact treble-staff pitch placements"],
        ["Hearing 3: Check quarter/eighth/half note beat totals per bar", "Confirms rhythm durations match the meter"],
        ["Replay check: Play back your notated line or tiles against the audio", "Catches any misread step or duration"],
      ],
    },
    check: {
      prompt:
        "A student notates a stepwise phrase starting on F4 (Space 1) that moves up one step, stays on the same pitch, then steps down two steps. The student writes: `F4 – A4 – A4 – G4 – F4`. Where did a non-stepwise error sneak in?",
      choices: [
        "Between the final two notes, because stepping from G4 down to F4 skips an entire treble-staff line",
        "Between the second and third notes, because stepwise melodies are never permitted to repeat the same pitch",
        "Between notes 1 and 2: F4 (Space 1) to A4 (Space 2) skips Line 2 (G4)",
      ],
      correct: 2,
    },
    reteach:
      "Think of a stepwise treble melody like climbing a staircase where every stair alternates color: line, space, line, space. If you stand on Line 2 (G4) and step up one stair, your foot MUST land on Space 2 (A4)—never directly onto Line 3 (B4), because jumping line-to-line skips a stair! On Hearing 1 draw little contour arrows (`->`, `/`, `\\`) above the staff; on Hearing 2 turn each arrow into a line-space notehead tile; and on Hearing 3 match the note lengths and test your work with score playback.",
    transfer: {
      setting: "Transcribing a recorder warmup",
      prompt:
        "Your music partner plays a slow two-measure stepwise recorder warmup starting on B4 (Line 3) in 4/4 time: beat 1 starts on B4, beat 2 steps down, beat 3 steps down, beat 4 repeats beat 3, and measure 2 steps up once for a half note then up once more for a half note. Which pitches belong on your staff?",
      choices: [
        "m.1: B4 – A4 – G4 – G4 | m.2: A4 (half) – B4 (half)",
        "m.1: B4 – C5 – D5 – D5 | m.2: C5 (half) – B4 (half)",
        "m.1: B4 – G4 – E4 – E4 | m.2: G4 (half) – B4 (half)",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "You hear a two-bar stepwise phrase in 4/4 starting on supplied tonic A4 (Space 2). Measure 1 has four quarter notes: start, step up, step up, step down. Measure 2 holds a half note stepping down one more time, followed by a half note repeating that tonic pitch. Which notation passes a replay verification?",
      choices: [
        "m.1: A4 – C5 – E5 – C5 | m.2: A4 (half) – A4 (half)",
        "m.1: A4 – B4 – C5 – B4 | m.2: A4 (half) – A4 (half)",
        "m.1: A4 – G4 – F4 – G4 | m.2: A4 (half) – A4 (half)",
      ],
      correct: 1,
      rubric: {
        what: "notating a short heard stepwise melody accurately on the treble staff from a supplied tonic",
        notYet:
          "Places notes without following the supplied starting tonic or writes skips instead of alternating line-space steps.",
        partly:
          "Captures overall melodic direction and most step placements from the tonic, with one line-space slip or duration mismatch.",
        yes: "Locates the supplied tonic on the treble staff, notates every heard stepwise pitch and duration accurately via notation, tiles, or AAC, and verifies the result on replay.",
      },
    },
  },

  // =========================================================================
  // 9. MELODIC LEAPS (pitch-melody)
  // =========================================================================
  "aivo.music.5.melodic-leaps": {
    materials:
      "C-major and G-major interval anchor charts, solfege/scale ladder cards (do–fa, do–sol, do–do'), keyboard/mallet bars, and accessible pitch-trigger playback",
    stimulus:
      "Melodic Leap Anchor Reference (Count Inclusive Letter Names)\n• Perfect 4th (4 letters, line-to-space or space-to-line): C4 -> F4 (do -> fa) | G4 -> C5 (sol -> do')\n• Perfect 5th (5 letters, line-to-line skipping 1 line, or space-to-space skipping 1 space): C4 -> G4 (do -> sol) | G4 -> D5 (do -> sol in G major)\n• Perfect Octave (8 letters, same pitch name one register higher): C4 -> C5 (do -> do') | E4 -> E5\nLanding Strategy: Audiate (hear mentally) the target pitch or test the scale bridge between start and landing note, then verify the arrival note against the home key.",
    teach:
      "When a melody jumps across a fourth, fifth, or octave instead of moving by step, landing squarely in tune requires preparing the destination pitch before you leave the starting note. You can spot each leap on the staff by counting letter names inclusively and checking its visual geometry: a fifth leaps line-to-line (skipping one line) or space-to-space (skipping one space), such as C4 to G4 or F4 to C5; a fourth spans four letter names across a line and a space, such as G4 to C5; and an octave connects two matching letter names eight steps apart, such as E4 (Line 1) to E5 (Space 4). Whether you perform with voice, barred instruments, or accessible pitch controls, linking each leap to a familiar tonal anchor (do–fa, do–sol, do–do') helps you verify your landing note accurately.",
    guided: {
      prompt:
        "Inspect the interval anchor reference. On the treble staff, a melody leaps upward from Line 2 (G4) to Line 4 (D5), skipping Line 3 entirely. Which melodic leap is written?",
      choices: [
        "A fourth, because four treble-staff spaces remain open above Line 2",
        "An octave, because both notes sit on printed lines across the staff",
        "A fifth, spanning five inclusive letters (G–A–B–C–D) line to line",
      ],
      correct: 2,
      hint: "Count every letter name starting with G as 1 and ending on D, and check the line-to-line rule on the anchor chart.",
    },
    practice: {
      prompt:
        "During rehearsal in C major, singers repeatedly land slightly flat on an upward octave leap from C4 to C5. Which preparation strategy directly helps musicians hear and lock onto the target landing pitch?",
      choices: [
        "Increase volume sharply to fortissimo on C4 without checking a reference tone beforehand",
        "Practice the C–E–G–C' ladder with a pitch reference, then audiate C5 before jumping",
        "Rewrite C5 down to B4 in the score so the octave distance shrinks by one half step",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each written treble-staff jump to its accurate interval classification (Fourth, Fifth, or Octave).",
      pairs: [
        ["G4 (Line 2) up to C5 (Space 3)", "Perfect fourth (4 letter names)"],
        ["F4 (Space 1) up to C5 (Space 3)", "Perfect fifth (5 letter names)"],
        ["E4 (Line 1) up to E5 (Space 4)", "Perfect octave (8 letter names)"],
        ["D4 (below Line 1) up to G4 (Line 2)", "Perfect fourth (4 letter names)"],
      ],
    },
    check: {
      prompt:
        "In a G-major folk melody, measure 2 jumps from D4 up to G4 (fourth), and measure 4 jumps from G4 up to G5 (octave). How do these two target notes relate to the key's home tonal context?",
      choices: [
        "Both leaps land on tonic G (G4 then G5), letting players check both against home",
        "Neither target note belongs to the G-major triad, so both landings feel outside the key",
        "The fourth in measure 2 spans a wider distance than the octave jump in measure 4",
      ],
      correct: 0,
    },
    reteach:
      "Think of landing a wide melodic leap like jumping across stepping stones in a stream: you look straight at the landing rock BEFORE lifting your foot. Each Grade 5 leap has a clear sound address in a major key—a fourth connects sol up to do (or do up to fa), a fifth connects do up to sol (the solid hollow sound of a fanfare), and an octave lands on the exact same pitch letter one level higher (like a matching echo). Practice stepping up the scale between the two notes first, then erase the middle steps mentally so your ear aims straight for the landing stone.",
    transfer: {
      setting: "Preparing a choir audition piece",
      prompt:
        "An ensemble song in F major begins with a pickup on C4 jumping up to F4 on beat 1 (`C4 -> F4`), then later leaps from F4 up to C5 (`F4 -> C5`). Which pair of intervals must the performers prepare in order?",
      choices: [
        "An octave first (C4 to F4), followed by a fourth (F4 to C5)",
        "A fourth first (C4–F4), followed by a fifth (F4–C5)",
        "A fifth first (C4 to F4), followed by an octave (F4 to C5)",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Look at three target leaps in a Grade 5 melody: Leap 1 = `C4 -> G4`, Leap 2 = `G4 -> C5`, Leap 3 = `F4 -> F5`. Which set accurately names all three intervals and explains how to verify their landings?",
      choices: [
        "Fourth, octave, fifth — verify by sustaining every landing pitch twice as long as printed",
        "Octave, fourth, fifth — verify by adding a sudden crescendo right across each wide jump",
        "Fifth, fourth, octave — verify each arrival against a reference pitch or home-key anchor",
      ],
      correct: 2,
      rubric: {
        what: "identifying and preparing melodies with fourth, fifth, and octave leaps while verifying landing pitches in tune",
        notYet:
          "Confuses fourth, fifth, and octave distances or lands off-pitch without checking the arrival note against the tonal context.",
        partly:
          "Recognizes or lands one or two of the target leaps reliably but drifts on the widest leap (octave) or skips pitch preparation.",
        yes: "Distinguishes fourth, fifth, and octave leaps accurately and checks landing pitches against the tonal context using voice, instruments, or accessible pitch controls (live intonation verified by educator).",
      },
    },
  },

  // =========================================================================
  // 10. MELODIC VARIATION (pitch-melody)
  // =========================================================================
  "aivo.music.5.melodic-variation": {
    materials:
      "theme-and-variations score strip, ornamentation cards (neighbor tone, passing tone), rhythm-variation cards, and paired digital playback",
    stimulus:
      "Theme & Variations Board — \"Meadow March\" (C Major, 4/4 Meter)\n• Original Theme (m.1–2): `C4 (q) – E4 (q) – G4 (q) – G4 (q) | A4 (q) – G4 (q) – E4 (half)`\n• Variation 1 (Melodic Ornamentation): `C4–D4 (eighths) – E4–F4 (eighths) – G4 (q) – G4 (q) | A4–B4–A4–G4 (eighths) – E4 (half)`\n  (Keeps anchor pitches C–E–G–G–A–G–E on main beats; adds passing & upper-neighbor ornaments!)\n• Variation 2 (Rhythmic Alteration): `C4 (dotted q) – E4 (eighth) – G4 (eighth) – G4 (q) – G4 (eighth) | A4 (q) – G4 (q) – E4 (half)`\n  (Keeps the original pitch sequence; transforms straight quarters into dotted and syncopated rhythms!)",
    teach:
      "In Theme and Variations form—celebrated in works like Mozart's keyboard variations on 'Twinkle' and Aaron Copland's variations on 'Simple Gifts'—a composer reshapes a familiar melody so it sounds fresh while remaining clearly recognizable. Two favorite Grade 5 techniques are melodic ornamentation and rhythmic alteration. Ornamentation decorates the original melody's anchor pitches by weaving in passing tones (filling a skip like C to E with D) or neighbor tones (stepping up or down from a note and returning). Rhythmic alteration preserves the original pitches in order while re-sculpting their note lengths with dotted rhythms, paired eighths, or syncopation. A genuine variation always lets you point to one retained feature and one changed feature.",
    guided: {
      prompt:
        "Compare the Original Theme and Variation 1 on the \"Meadow March\" board. Which pair accurately names what Variation 1 kept and what it changed?",
      choices: [
        "Kept the main-beat melody (C–E–G–G–A–G–E); added passing and neighbor eighth notes",
        "Kept the exact quarter-note rhythm on every beat; shifted the key from C major to F minor",
        "Kept zero elements from the theme; wrote an unrelated melody in 6/8 compound meter",
      ],
      correct: 0,
      hint: "Trace the first note of each beat in Variation 1 and compare it to the Original Theme's pitch sequence.",
    },
    practice: {
      prompt:
        "A student improvises on \"Meadow March\" by playing `C4 – E4 – G4 – G4 | A4 – G4 – E4` with the exact same quarter-note and half-note values as the theme, changing nothing at all. Why does this version NOT yet qualify as a melodic variation?",
      choices: [
        "Because a true variation must erase every pitch from the theme so listeners cannot identify it",
        "Because it repeats the theme verbatim with no ornamentation or rhythmic alteration",
        "Because melodic variations may only be performed on unpitched percussion instruments",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each musical alteration of a known theme to the variation technique or boundary condition it represents.",
      pairs: [
        ["Filling a C4–E4 skip with a quick passing tone D4 between beats", "Melodic ornamentation (passing tone)"],
        ["Stepping G4–A4–G4 quickly around a sustained beat-3 pitch", "Melodic ornamentation (neighbor tone)"],
        ["Turning four straight quarter notes into dotted-quarter + eighth syncopation", "Rhythmic alteration"],
        ["Replacing the pitch contour, meter, and chord progression all at once", "Loses theme recognizability"],
      ],
    },
    check: {
      prompt:
        "Look closely at Variation 2 of \"Meadow March\" on the board. A listener says, 'I recognized the tune right away, even though it bounced completely differently!' Which evidence explains why the variation succeeded?",
      choices: [
        "Variation 2 muted beats 2 and 4 completely so only short isolated quarter notes remained",
        "Variation 2 moved every original note down a fifth while preserving straight quarter notes",
        "Variation 2 kept the C–E–G–A–G–E pitch contour while adding dotted and syncopated rhythms",
      ],
      correct: 2,
    },
    reteach:
      "Imagine wearing a brand-new jacket or hat over your everyday school outfit: your friends still recognize you immediately, yet something distinct has changed! Creating a melodic variation follows that same 'keep one, change one' recipe. Either keep the skeleton pitches on the main beats and dress them up with passing or neighbor-tone ornaments, OR keep the familiar pitches in order and give them a lively new rhythmic outfit. When you compare paired playback of the theme and your variation, name both what stayed familiar and what shifted.",
    transfer: {
      setting: "Arranging a school-song showcase",
      prompt:
        "Your ensemble performs a known 4-bar folk melody (`G4 – G4 – A4 – B4 | A4 – G4 – D4 (half)`) once straight through, then plays a contrasting second chorus as a variation. Which second-chorus plan creates a clear, recognizable melodic variation?",
      choices: [
        "Perform an unrelated 8-bar fanfare in a brand-new key using none of the original contour",
        "Repeat all four measures with identical pitches, identical rhythms, and identical articulations",
        "Keep the G–G–A–B–A–G–D outline while adding neighbor eighths and a dotted rhythm",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Liam compares two student variations on the 4/4 theme `E4 (q) – G4 (q) – A4 (q) – G4 (q) | F4 (q) – E4 (q) – D4 (half)`. Version 1 plays `E4–F4 (eighths) – G4 (q) – A4–B4 (eighths) – G4 (q) | F4 (q) – E4 (q) – D4 (half)`. Version 2 plays `B4 (q) – C5 (q) – B4 (q) – A4 (q) | B4 (q) – D5 (q) – C5 (half)`. Which analysis best identifies the stronger variation?",
      choices: [
        "Version 2 is stronger because it hides the theme completely so listeners hear a fresh song",
        "Version 1 is stronger: it keeps the anchor contour while adding passing and neighbor ornaments",
        "Neither version works because variations cannot close on the same D4 half note as the theme",
      ],
      correct: 1,
      rubric: {
        what: "creating or analyzing a recognizable variation on a known melody using ornamentation or rhythmic alteration",
        notYet:
          "Repeats the original tune verbatim with no change, or invents unrelated material that loses the original tune's identity.",
        partly:
          "Introduces an ornament or rhythmic change to the melody, but struggles to name clearly which feature stayed the same and which changed.",
        yes: "Produces or evaluates a recognizable variation via ornamentation or rhythmic change and identifies both the retained feature and the changed feature through playback, notation, or AAC.",
      },
    },
  },

  // =========================================================================
  // 11. PERFORM SIX-EIGHT (rhythm-meter)
  // =========================================================================
  "aivo.music.5.perform-six-eight": {
    materials:
      "6/8 compound-duple pulse cards ([1 2 3] [4 5 6]), two-beat swaying pendulum strip, adapted hand drums or switch-triggered percussion",
    stimulus:
      "Compound Duple Meter (6/8) Pulse Map\n• Two BIG dotted-quarter beats per measure, each subdivided into THREE equal eighth notes:\n  Big Beat 1: [1  2  3]  (1 - la - li)  <- Stronger pulse on count 1\n  Big Beat 2: [4  5  6]  (2 - la - li)  <- Secondary pulse on count 4\n• Compare with Simple Triple Meter (3/4):\n  3/4 has THREE quarter beats of TWO eighths: [1 &] [2 &] [3 &]\n  6/8 has TWO dotted-quarter beats of THREE eighths: [1 2 3] [4 5 6]",
    teach:
      "In 6/8 time—called compound duple meter—six eighth-note subdivisions organize naturally into TWO big swaying beats per measure rather than six separate choppy pulses. Count 1 launches Big Beat 1 with three inner pulses (1–2–3, or '1-la-li'), and count 4 launches Big Beat 2 with three inner pulses (4–5–6, or '2-la-li'). You feel this rolling two-beat bounce in pieces like 'Row, Row, Row Your Boat,' traditional Irish jigs, and West African 6/8 bell patterns. Because 6/8 and 3/4 both contain six eighth notes per bar, listening for where the stronger accents fall—two groups of three (`ONE-2-3, FOUR-5-6`) versus three groups of two (`ONE-&, TWO-&, THREE-&`)—keeps your percussion, tapping, or switch triggers locked into true compound duple feel.",
    guided: {
      prompt:
        "Look at the 6/8 Pulse Map. When you perform a steady pattern of six eighth notes per measure in 6/8 time, which two counts receive the big macrobeat pulses?",
      choices: [
        "Counts 1, 3, and 5, splitting the measure into three pairs of two eighths",
        "Counts 1 and 4, splitting six eighths into two dotted-quarter beats",
        "Count 1 alone, leaving counts 2 through 6 completely ungrouped inside the bar",
      ],
      correct: 1,
      hint: "Find the two bold bracket starts on the 6/8 Pulse Map that split six eighths cleanly into two equal halves of three.",
    },
    practice: {
      prompt:
        "During a rhythm workshop, one student taps `ONE-and, TWO-and, THREE-and` while the backing track plays a swaying 6/8 jig in two big beats. What meter mix-up happened?",
      choices: [
        "The student tapped four quarter beats of 4/4 time instead of six eighth subdivisions",
        "The student omitted count 6 on every measure, shifting the jig into uneven 5/8 time",
        "The student grouped six eighths as 3/4 (three pairs) instead of 6/8 (two threes)",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each rhythmic grouping or clue to whether it belongs to 6/8 (Compound Duple) or 3/4 (Simple Triple).",
      pairs: [
        ["Two dotted-quarter macrobeats per measure", "6/8 compound duple"],
        ["Three quarter-note beats, each split into two eighths", "3/4 simple triple"],
        ["Accent pattern: ONE-two-three, FOUR-five-six (1-la-li, 2-la-li)", "6/8 compound duple"],
        ["Waltz feel: ONE-and, TWO-and, THREE-and", "3/4 simple triple"],
      ],
    },
    check: {
      prompt:
        "You set an accessible drum-pad trigger to play a two-bar 6/8 groove at a comfortable tempo: Bar 1 triggers on counts 1 and 4 only; Bar 2 triggers on counts 1, 2, 3, 4, and 6 (resting on count 5). How many big dotted-quarter beats pass across Bar 1 and Bar 2 combined?",
      choices: [
        "Four big dotted-quarter beats total (two in Bar 1 and two in Bar 2)",
        "Twelve big dotted-quarter beats total (six in Bar 1 and six in Bar 2)",
        "Six big dotted-quarter beats total (three in Bar 1 and three in Bar 2)",
      ],
      correct: 0,
    },
    reteach:
      "Feel 6/8 like rowing a boat with two smooth oar strokes per measure: stroke ONE lasts '1-2-3' and stroke TWO lasts '4-5-6.' Try tapping or pressing a switch only on 1 and 4 first while speaking or tracking '1-2-3, 4-5-6' evenly inside each big pulse. Once those two dotted-quarter anchors feel rock-solid at your chosen comfortable tempo, layer in lively patterns—like quarter-eighth (`1-2, 3`) or three even eighths (`4-5-6`)—without ever letting the two big beats wobble.",
    transfer: {
      setting: "Playing a West African 6/8 bell groove",
      prompt:
        "In a fifth-grade world-percussion unit, the bass drum anchors the two big dotted-quarter beats (counts 1 and 4) while the iron bell plays a six-eighth cycle over the top. On which counts does the bass drum sound in each 6/8 measure?",
      choices: [
        "Counts 1 and 4, grounding the two big dotted-quarter pulses",
        "Counts 1, 2, 3, 4, 5, and 6 at equal volume with no pulse grouping",
        "Counts 1, 3, and 5 to create a three-beat simple triple waltz feel",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare two rhythmic performances of a 6/8 bar containing `eighth-eighth-eighth, quarter-eighth`. Performer A places clear pulses on counts 1 and 4 while fitting three even subdivisions inside each pulse. Performer B accents counts 1, 3, and 5 equally. Which statement explains why Performer A matches 6/8 meter?",
      choices: [
        "Performer A completes the measure with fewer total eighth-note subdivisions than Performer B",
        "Performer A shortens the quarter note on count 4 so all six notes sound identical in length",
        "Performer A keeps two dotted-quarter beats (counts 1 and 4) with three subdivisions each",
      ],
      correct: 2,
      rubric: {
        what: "feeling and realizing 6/8 patterns as two big dotted-quarter beats each divided into three eighth-note subdivisions",
        notYet:
          "Groups six eighth notes as three beats of two (3/4) or shifts subdivision timing unevenly between counts 1–3 and 4–6.",
        partly:
          "Maintains the six-count cycle at a steady tempo, with occasional hesitation when moving between dotted quarters and eighth subdivisions.",
        yes: "Distinguishes and realizes 6/8 patterns with two consistent dotted-quarter pulses and three subdivisions per pulse via percussion, triggers, or tapping (live motor timing verified by educator).",
      },
    },
  },

  // =========================================================================
  // 12. PLAN DYNAMIC MAP (dynamics-expression)
  // =========================================================================
  "aivo.music.5.plan-dynamic-map": {
    materials:
      "dynamic symbol cards (pp, p, mp, mf, f, ff, crescendo, decrescendo, subito p), 12-measure ABA score map, and expression-control playback",
    stimulus:
      "Dynamic Map — \"Lantern Parade\" (12 Measures, ABA' Form)\nDynamic Scale (softest -> loudest): pp < p < mp < mf < f < ff\nTransitions: `<` crescendo (grow gradually louder) | `>` decrescendo (ease gradually softer) | `subito p` (sudden drop to soft)\nPlanned Map:\n• Section A (m.1–4): Start `p` (m.1–2) -> crescendo `<` across m.3–4 into `mf`\n• Section B (m.5–8): Confident `f` peak (m.5–7) -> `subito p` on beat 1 of m.8 for surprise hush\n• Section A' (m.9–12): Return `mf` (m.9–10) -> decrescendo `>` across m.11–12 fading to `pp`",
    teach:
      "A dynamic map is a composer's or performer's written blueprint showing exactly where a piece grows, settles, peaks, or drops in loudness. Effective Grade 5 dynamic plans use standard symbols—from very soft `pp` through `p`, `mp`, `mf`, and `f` to very loud `ff`—paired with clear transition marks like crescendo (`<`) and decrescendo (`>`) placed under the exact measures where the change begins and arrives. Planning contrast thoughtfully matters: if you mark every section `ff`, the piece has nowhere left to grow! After realizing your plan on an acoustic instrument, voice, or accessible digital expression controller, comparing the recording against your written map lets you verify every level and transition.",
    guided: {
      prompt:
        "Inspect the \"Lantern Parade\" dynamic map across measures 1 through 12. What expressive event is planned specifically for beat 1 of measure 8?",
      choices: [
        "A slow four-measure decrescendo fading smoothly down from forte to pianissimo",
        "A steady continuation of fortissimo loudness straight into Section A' at measure 9",
        "A sudden drop to soft (`subito p`) right after the forte peak of m.5–7",
      ],
      correct: 2,
      hint: "Read the end of Section B on the dynamic map and recall what the Italian term 'subito' instructs a performer to do.",
    },
    practice: {
      prompt:
        "A student marks every single section of a 12-measure piece `ff` (fortissimo) from measure 1 to measure 12, then adds a crescendo hairpin in measure 7. What flaw does this dynamic map reveal?",
      choices: [
        "Staying at `ff` everywhere leaves no headroom for the m.7 crescendo or contrast",
        "Fortissimo (`ff`) is permitted only inside 6/8 marches and never inside 4/4 pieces",
        "A crescendo hairpin instructs performers to fade softer instead of growing louder",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each dynamic marking on a score map to the expressive loudness instruction it communicates.",
      pairs: [
        ["pp (pianissimo) to p (piano)", "Very soft to soft quiet foundation"],
        ["Crescendo hairpin (<) spanning m.3–4", "Grow smoothly louder across two measures"],
        ["Decrescendo hairpin (>) spanning m.11–12", "Ease gradually softer toward the close"],
        ["subito p on beat 1 of m.8", "Drop immediately to soft for dramatic contrast"],
      ],
    },
    check: {
      prompt:
        "After recording \"Lantern Parade\" using an accessible digital synth slider, Maya listens back with her written map. In measures 3–4, the playback jumps abruptly from `p` to `f` on beat 1 of measure 3 instead of growing across two measures to `mf`. Which adjustment aligns her realization with the map?",
      choices: [
        "Erase the crescendo hairpin under m.3–4 and cut Section B from the arrangement entirely",
        "Spread the loudness growth steadily across m.3–4 so it reaches `mf` on m.5",
        "Hold the slider frozen at `pp` across m.1–4 so no volume transition appears before m.5",
      ],
      correct: 1,
    },
    reteach:
      "Picture a dynamic map as an elevation profile for a hike: you want valleys (`p` or `pp`), steady climbs (`<` crescendo), a clear summit (`f` or `ff`), and a controlled descent (`>` decrescendo) rather than walking on one flat shelf the entire trip. Write exact starting levels at the beginning of each phrase, draw your hairpins under the exact bars where loudness shifts, and circle your single highest climax. When you test your map through live playing or digital expression playback, follow along with a finger or AAC cue card to check whether the sound matches the drawing.",
    transfer: {
      setting: "Scoring a classroom story scene",
      prompt:
        "Your group plans the dynamic map for an 8-measure soundscape titled \"Approaching Thunderstorm\": distant thunder rumbles quietly in m.1–2, rain builds steadily across m.3–5, lightning cracks at peak loudness in m.6, and the storm drifts away across m.7–8. Which dynamic plan matches that narrative arc?",
      choices: [
        "m.1–2 `ff` -> m.3–5 decrescendo -> m.6 `pp` -> m.7–8 crescendo to `f`",
        "m.1–2 `pp` -> m.3–5 crescendo -> m.6 `ff` peak -> m.7–8 decrescendo to `p`",
        "m.1–8 `mf` steady across every bar with no dynamic transition markings",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Examine two annotated dynamic maps for an ABA folk song. Map 1 places `mp` on A (m.1–4), `<` across m.4 into `f` on B (m.5–8), and `>` across m.11–12 down to `p`. Map 2 writes only the word 'louder' above the title with no measure locations or ending levels. Why is Map 1 usable for ensemble performance and self-checking?",
      choices: [
        "Map 1 ties exact dynamic levels and transitions to specific measures for reliable playback",
        "Map 1 avoids Italian dynamic symbols completely so players can pick spontaneous volumes",
        "Map 1 keeps every measure locked at one uniform mezzo-forte level from start to finish",
      ],
      correct: 0,
      rubric: {
        what: "planning a clear dynamic map with marked levels and transitions and comparing realization against the plan",
        notYet:
          "Leaves sections unmarked, uses contradictory symbols (such as growing louder from ff), or skips comparing the sound against the plan.",
        partly:
          "Marks basic loud/soft levels on sections, but misses exact transition start/end points or skips checking playback alignment.",
        yes: "Annotates a score or listening map with clear dynamic levels and transitions, realizes them via acoustic or accessible digital controls, and verifies alignment with the map.",
      },
    },
  },

  // =========================================================================
  // 13. PLAY I–V ROOTS (harmony)
  // =========================================================================
  "aivo.music.5.play-i-v-roots": {
    materials:
      "I–V root chart (C, G, F, and D major), boomwhackers or bass xylophone bars (tonic & dominant), accessible digital pitch-pad triggers, and chord-change song sheet",
    stimulus:
      "Major-Key I and V Root Reference Chart\n• Key of C major (C D E F G A B):   I (Tonic) = C  |  V (Dominant) = G\n• Key of G major (G A B C D E F#):  I (Tonic) = G  |  V (Dominant) = D\n• Key of F major (F G A Bb C D E):  I (Tonic) = F  |  V (Dominant) = C\n• Key of D major (D E F# G A B C#): I (Tonic) = D  |  V (Dominant) = A\nTwo-Chord Song Accompaniment Map — \"Skip to My Lou\" (Key of G Major, 4/4):\n  m.1: I (G) | m.2: I (G) | m.3: V (D) | m.4: V (D) | m.5: I (G) | m.6: I (G) | m.7: V (D) | m.8: I (G)",
    teach:
      "Accompanying a two-chord song with I and V roots gives the melody a sturdy harmonic floor. In any major key, the I chord (tonic) sits on scale degree 1 and feels settled and home, while the V chord (dominant) sits on scale degree 5 and creates eager motion pulling back to home. To find the two roots in any stated key, count up five scale steps starting on the key name: in C major, I is C and V is G; in G major, I is G and V is D; in F major, I is F and V is C. When performing the root line on bass bars, ukulele, keyboard, or accessible pitch triggers, lock onto the shared pulse and switch cleanly right on beat 1 of each marked chord change.",
    guided: {
      prompt:
        "Look at the \"Skip to My Lou\" accompaniment map in G major. Which bass root should you trigger on beat 1 of measure 3, and why?",
      choices: [
        "D, because D is scale degree 5 (dominant V root) in G major for m.3",
        "G, because the home tonic note stays fixed across every measure of a two-chord song",
        "C, because C always serves as the V dominant root regardless of the stated major key",
      ],
      correct: 0,
      hint: "Check the Major-Key I and V Root Chart for the key of G major, then read the Roman numeral printed over measure 3.",
    },
    practice: {
      prompt:
        "Your class transposes \"Down in the Valley\" into F major with the chord pattern `I – I – V – V | V – V – I – I`. Which pair of root pitches anchors the I and V measures in F major?",
      choices: [
        "I = F and V = B-flat",
        "I = C and V = G",
        "I = F and V = C",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each stated major key to its exact Tonic (I) and Dominant (V) bass root pair.",
      pairs: [
        ["Key of C major", "I = C, V = G"],
        ["Key of G major", "I = G, V = D"],
        ["Key of F major", "I = F, V = C"],
        ["Key of D major", "I = D, V = A"],
      ],
    },
    check: {
      prompt:
        "During a C-major accompaniment (`m.1–2: I, m.3–4: V, m.5–6: V, m.7–8: I`), a student plays G cleanly in measures 3–6 but waits until beat 3 of measure 7 to switch back to C. What harmonic effect does that delayed switch create?",
      choices: [
        "It adds an extra ninth measure to the accompaniment chart so the final tonic shifts late",
        "The bass G clashes against the m.7 tonic arrival on beats 1–2 instead of switching on beat 1",
        "It automatically converts the entire two-chord song from C major into a minor tonality",
      ],
      correct: 1,
    },
    reteach:
      "Counting to five on one hand unlocks I and V roots in every major key! Put your thumb on the key's home note (scale degree 1 = I) and count letter names up to your pinky (scale degree 5 = V): for F major, F(1)–G(2)–A(3)–B-flat(4)–C(5) gives you F and C immediately. Before starting the song, tap the steady pulse and look one measure ahead on your chord chart so your hand, mallet, or switch trigger lands right on beat 1 of each I-to-V or V-to-I shift.",
    transfer: {
      setting: "Backing a sing-along in D major",
      prompt:
        "A guitar teacher leads a two-chord folk sing-along in D major following `m.1–2: I, m.3: V, m.4: I`, and invites fifth graders to play bass roots on boomwhackers or digital bass pads. Which bass root sequence fits measures 1 through 4?",
      choices: [
        "m.1: D, m.2: D, m.3: A, m.4: D on beat 1",
        "m.1: D, m.2: G, m.3: A, m.4: C on beat 1",
        "m.1: A, m.2: A, m.3: D, m.4: A on beat 1",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "An eight-bar accompaniment chart in C major reads: `m.1: I | m.2: I | m.3: V | m.4: I | m.5: I | m.6: V | m.7: V | m.8: I`. Which root plan accurately maps all eight measures and keeps harmonic alignment?",
      choices: [
        "m.1–2: C, m.3: F, m.4–5: C, m.6–7: F, m.8: C, shifting roots on beat 3 of each bar",
        "m.1–2: C, m.3: G, m.4–5: C, m.6–7: G, m.8: C, landing on beat 1 in steady pulse",
        "m.1–2: G, m.3: C, m.4–5: G, m.6–7: C, m.8: G, increasing tempo on every V chord",
      ],
      correct: 1,
      rubric: {
        what: "identifying I and V chord roots in a stated major key and aligning root changes with a two-chord song",
        notYet:
          "Chooses non-tonic/non-dominant pitches or switches roots without tracking the measure changes or steady pulse.",
        partly:
          "Identifies the I and V roots accurately in C major but needs prompting in G, F, or D major or enters slightly late on chord shifts.",
        yes: "Determines I and V roots accurately across stated major keys and aligns changes cleanly on the pulse via instrument or accessible pitch triggers (live timing verified by educator).",
      },
    },
  },

  // =========================================================================
  // 14. READ SIX-EIGHT (notation)
  // =========================================================================
  "aivo.music.5.read-six-eight": {
    materials:
      "6/8 notation beaming cards, dotted-quarter equivalence chart, rhythm-builder tiles, and learner-entered score playback",
    stimulus:
      "Reading Notation in 6/8 Time (6 Eighth-Note Counts = 2 Dotted-Quarter Beats)\nDuration Values in 6/8:\n• Eighth note / eighth rest = 1 count\n• Quarter note / quarter rest = 2 counts\n• Dotted quarter note / dotted quarter rest = 3 counts (1 full big beat!)\n• Dotted half note = 6 counts (1 full 6/8 measure!)\nBeaming Rule: Group notes strictly into TWO 3-count clusters: [1 2 3] + [4 5 6]\nFour-Bar 6/8 Reading Score:\n  m.1: [eighth-eighth-eighth] [eighth-eighth-eighth]  (3 + 3 = 6)\n  m.2: [quarter + eighth]     [dotted quarter]        (3 + 3 = 6)\n  m.3: [dotted quarter]       [eighth-eighth-eighth]  (3 + 3 = 6)\n  m.4: [dotted half note]                             (6 counts)",
    teach:
      "Reading 6/8 notation becomes effortless once you see how the page visually organizes six eighth-note counts into two dotted-quarter beats. The top number 6 tells you every complete measure adds up to six eighth-note counts, and the bottom number 8 tells you an eighth note receives one count—so a quarter note gets two counts, a dotted quarter gets three counts (one complete big beat), and a dotted half fills the whole six-count bar. Music engravers always beam eighth notes in two groups of three (`[1-2-3]` and `[4-5-6]`), never beaming across the invisible center divider between count 3 and count 4, so your eyes spot both big beats instantaneously.",
    guided: {
      prompt:
        "Examine measure 2 of the 6/8 reading score: `[quarter + eighth] [dotted quarter]`. Using eighth-note counts (1–2–3–4–5–6), on which counts do the three notes begin?",
      choices: [
        "Counts 1, 2, and 3, leaving counts 4, 5, and 6 completely silent at the end of the bar",
        "Counts 1, 3, and 4: quarter takes 1–2, eighth hits 3, dotted quarter holds 4–6",
        "Counts 1, 4, and 5, because the opening quarter holds 1–3 and the eighth lands on count 4",
      ],
      correct: 1,
      hint: "In 6/8, a quarter note lasts 2 eighth counts (1–2), an eighth lasts 1 count (3), and a dotted quarter fills the entire second group (4–5–6).",
    },
    practice: {
      prompt:
        "A classmate writes a 6/8 measure containing `[quarter + quarter + eighth]` and asks why their notation app marks the measure incomplete. What is the exact count total and fix?",
      choices: [
        "It totals 5 eighth counts (2+2+1); making one quarter dotted completes 6 counts grouped 3+3",
        "It totals 8 eighth counts (3+3+2); deleting one of the quarter notes brings the bar down to 6",
        "It already totals 6 eighth counts, because every quarter and eighth gets two counts in 6/8 time",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each written 6/8 rhythm symbol or beat group to its exact eighth-note count value.",
      pairs: [
        ["Dotted quarter note (one big compound beat)", "3 eighth-note counts"],
        ["Dotted half note (one complete 6/8 measure)", "6 eighth-note counts"],
        ["Quarter note followed by an eighth note", "2 + 1 = 3 counts (one big beat)"],
        ["Two groups of three beamed eighth notes", "3 + 3 = 6 counts (two big beats)"],
      ],
    },
    check: {
      prompt:
        "Why do composers beam six consecutive eighth notes in 6/8 as two groups of three (`[♪ ♪ ♪] [♪ ♪ ♪]`) instead of three groups of two (`[♪ ♪] [♪ ♪] [♪ ♪]`)?",
      choices: [
        "Because connecting three eighth flags under one beam uses less printing ink across the page",
        "Because beaming pairs of two eighth notes is disallowed whenever treble clef is printed",
        "Because 3+3 beaming reveals 6/8's two dotted-quarter beats, while 2+2+2 signals 3/4",
      ],
      correct: 2,
    },
    reteach:
      "Treat every 6/8 measure like a two-compartment lunchbox where each side holds exactly 3 eighth-note counts—never more, never less. Valid fillings for one 3-count compartment include three beamed eighths (`1+1+1`), quarter + eighth (`2+1`), eighth + quarter (`1+2`), or one dotted quarter (`3`). Draw a faint vertical dashed line right between count 3 and count 4 while practicing; if a beam crosses that middle wall, re-group it so both dotted-quarter compartments jump right off the page.",
    transfer: {
      setting: "Proofreading a choir sheet",
      prompt:
        "While preparing a 6/8 sea shanty in notation software, you spot a bar written as `[three beamed eighths] + [eighth + eighth rest + eighth]`. Is this measure mathematically complete and properly grouped for 6/8?",
      choices: [
        "No, because eighth rests may never sit inside the middle of a beamed 6/8 beat group",
        "Yes: group 1 totals 3 counts (1+1+1) and group 2 totals 3 (1+1 silent+1), giving 3+3=6",
        "No, because an eighth rest receives two full counts in 6/8, making the measure total 7",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Look at three candidate measures written for a 6/8 melody: Measure X = `[dotted quarter] + [quarter + eighth]`; Measure Y = `[three beamed eighths] + [half note]`; Measure Z = `[quarter + eighth] + [quarter + quarter]`. Which measure is both count-accurate and cleanly grouped 3+3?",
      choices: [
        "Measure Y, because three beamed eighths plus a half note fills both dotted-quarter beats cleanly",
        "Measure Z, because two plain quarter notes equal three eighth-note counts in the second group",
        "Measure X: dotted quarter (3) plus quarter-eighth (2+1=3) gives 6 counts grouped 3+3",
      ],
      correct: 2,
      rubric: {
        what: "reading 6/8 notation grouped 3+3, marking its two dotted-quarter beats, and verifying duration counts",
        notYet:
          "Counts quarter notes as single beats in 6/8, ignores the 3+3 grouping divider, or miscalculates dotted-quarter and dotted-half values.",
        partly:
          "Reads straight groups of three beamed eighths accurately, with occasional confusion on quarter-eighth or dotted-quarter count totals.",
        yes: "Reads 6/8 notation with eighths grouped 3+3, marks both dotted-quarter macrobeats accurately, and verifies durations via instrument or learner-entered playback.",
      },
    },
  },

  // =========================================================================
  // 15. RHYTHMIC QUESTION AND ANSWER (rhythm-meter)
  // =========================================================================
  "aivo.music.5.rhythmic-question-answer": {
    materials:
      "four-beat question/answer rhythm strips (4/4), hand drums or woodblocks, AAC rhythm-builder cards, and visual preparation-pause cue card",
    stimulus:
      "4/4 Rhythmic Question & Answer Example (4 Beats Each)\n• Partner's 4-Beat Question:\n  Beat 1: two eighths (`1 &`) | Beat 2: quarter (`2`) | Beat 3: two eighths (`3 &`) | Beat 4: quarter rest (`(4)`)\n  (Leaves beat 4 open like a question mark!)\n• Well-Shaped 4-Beat Answer:\n  Beat 1: two eighths (`1 &`) | Beat 2: two eighths (`2 &`) | Beat 3: quarter (`3`) | Beat 4: quarter (`4`)\n  -> Same 4-beat length + keeps the opening `1 &` motif + changes Beats 2–4 to land firmly on Beat 4 for closure!",
    teach:
      "Improvising a four-beat rhythmic answer to a partner's four-beat question works just like holding a real conversation on percussion or adapted sound triggers. Three musical principles turn an answer from random tapping into a shaped reply: match your partner's exact four-beat length and steady tempo, retain at least one recognizable rhythmic feature (such as an opening pair of eighths or a sixteenth-note sparkle) so the answer clearly connects to the question, and change another part—especially landing firmly on beat 3 or beat 4—so the answer feels resolved instead of acting like an exact echo. Including an agreed preparation cue or pause ensures partners using hand percussion, switches, or AAC cards enter seamlessly.",
    guided: {
      prompt:
        "Study the Partner's 4-Beat Question on the board (`1 &, 2, 3 &, rest`). Which four-beat answer best retains one feature while changing another to create musical closure?",
      choices: [
        "`1 &, 2, 3 &, rest` — echoing all four beats of the question identically without change",
        "`1 e & a, 2 e & a, 3 e & a, 4 e & a, 5` — extending into five beats of constant sixteenths",
        "`1 &, 2 &, 3, 4` — keeping the `1 &` motif and 4-beat frame while closing firmly on Beat 4",
      ],
      correct: 2,
      hint: "Look for a four-beat pattern that keeps one rhythmic idea from the question, alters another part, and closes firmly instead of echoing verbatim.",
    },
    practice: {
      prompt:
        "Your partner plays a 4-beat question: `Beat 1: quarter (1) | Beat 2: four sixteenths (2 e & a) | Beat 3: quarter (3) | Beat 4: quarter rest (4)`. Which four-beat answer connects to the question without simply copying it?",
      choices: [
        "`1–2 (half), 3–4 (half rest)` — dropping the sixteenth idea completely and ending in silence",
        "`1, 2 e & a, 3 &, 4` — keeping the Beat 2 sixteenths while changing Beats 3–4 to close",
        "`1, 2, 3` — playing three plain quarter notes and stopping one full beat short of four",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each partner reply during a 4-beat rhythmic call-and-response to the critique that accurately describes it.",
      pairs: [
        ["Repeats all four beats of the question with zero changes", "Exact echo rather than a fresh answer"],
        ["Keeps the question's Beat-1 two-eighths and lands solidly on Beat 4", "Connected answer with clear closure"],
        ["Plays six total beats and speeds up the tempo", "Breaks the shared 4-beat frame and pulse"],
        ["Waits for the agreed visual preparation cue before triggering Beat 1", "Supports accessible, coordinated partner turn-taking"],
      ],
    },
    check: {
      prompt:
        "Why does a partner's question ending with a quarter rest on Beat 4 (`1 &, 2, 3 &, (4)`) feel 'open,' while an answer ending with a solid quarter note on Beat 4 (or a half note across Beats 3–4) feels 'finished'?",
      choices: [
        "Ending on a Beat-4 rest leaves open space, whereas landing solidly on Beats 3–4 closes the phrase",
        "Quarter rests are prohibited inside rhythmic answers anywhere in 4/4 percussion music",
        "Striking the drum on Beat 4 raises the instrument's acoustic pitch by a fifth for resolution",
      ],
      correct: 0,
    },
    reteach:
      "Think of a rhythmic question and answer like tossing a ball back with a slight spin—not freezing with it and not throwing it into the next yard. Count '1, 2, 3, 4' steadily while listening to your partner's question, grab ONE signature rhythmic piece you liked (such as a `ta-di` eighth pair or a `tika-tika` burst), and plug it into the start of your four-beat answer. Then change the second half so your answer settles cleanly on Beat 3 or Beat 4, giving your partner a clear finish.",
    transfer: {
      setting: "In a classroom percussion circle",
      prompt:
        "A classmate using a switch-activated digital conga triggers a 4-beat question: `1, 2 &, 3 &, (4)`, followed by an agreed 2-beat visual pause so you can ready your response. Which 4-beat answer keeps the conversation balanced?",
      choices: [
        "Trigger nine rapid random taps without counting beats so the circle sounds more energetic",
        "Echo `1, 2 &, 3 &, (4)` identically on every turn without changing any beat of the reply",
        "Enter on Beat 1 after the pause with `1, 2 &, 3, 4` — keeping Beats 1–2 and closing on 3–4",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compare three student answers to the 4-beat question `1 & | 2 & | 3 | (4)`. Answer A: `1 & | 2 | 3 & | 4`. Answer B: `1 & | 2 & | 3 | (4)`. Answer C: `1 | 2 | 3`. Which answer best satisfies all criteria for a rhythmic question-and-answer response?",
      choices: [
        "Answer A: keeps the 4-beat frame and `1 &` start while altering Beats 2–4 to land on Beat 4",
        "Answer B: echoes all four beats identically so zero rhythmic variation occurs between turns",
        "Answer C: shortens the reply to three plain beats so the rhythm stops before Beat 4 arrives",
      ],
      correct: 0,
      rubric: {
        what: "improvising or selecting a 4-beat rhythmic answer that retains one feature from a partner's question and changes another for closure",
        notYet:
          "Echoes the partner's rhythm verbatim, drops or adds beats outside the 4-beat frame, or plays unrelated beats off the shared pulse.",
        partly:
          "Keeps a steady 4-beat answer length, but either changes everything with no link to the question or leaves the ending hesitant.",
        yes: "Maintains the 4-beat frame and pulse, retains one clear motif from the partner's question, changes another feature for closure, and honors accessible turn-taking cues (live improvisation verified by educator).",
      },
    },
  },

  // =========================================================================
  // 16. RITARDANDO AND FERMATA (dynamics-expression)
  // =========================================================================
  "aivo.music.5.ritardando-fermata": {
    materials:
      "score excerpt marked with rit. and fermata, expressive-tempo symbol cards, and accessible ensemble cue tools (visual baton/hand, floor/shoulder tap, breath cue, or light beacon)",
    stimulus:
      "Ensemble Ending Score Excerpt — \"Evening Bell\" (4/4 Meter)\n• m.13: `mp` steady tempo — four quarter notes\n• m.14: marked `rit.` (ritardando) — four quarter notes gradually stretching wider beat by beat\n• m.15: `rit.` continues — two half notes easing gently toward the cadence\n• m.16: whole note topped with a FERMATA (dot under a curved arc) — hold beyond its written 4-beat duration until the leader's agreed cutoff cue!\nAccessible Coordination Note: Ensemble cues may use peripheral conducting gestures, an audible intake breath, gentle tactile/vibration signals, or a visual light cue—direct eye contact is never required.",
    teach:
      "Two classic markings shape dramatic musical endings: ritardando (`rit.`) and fermata. A ritardando asks the entire ensemble to slow the tempo GRADUALLY across the marked beats—like a coasting bicycle gliding smoothly to a gentle stop—never slamming suddenly to half tempo on the very first note. A fermata (a curved arc arching over a dot) sits over one specific note or rest and instructs everyone to hold that single event LONGER than its regular printed value until the leader gives the agreed release cue. Staying together does not require staring directly into a conductor's eyes; musicians coordinate accurately through peripheral motion, an audible shared breath, a gentle floor or shoulder tap, or a visual light signal.",
    guided: {
      prompt:
        "Inspect measures 14–16 of \"Evening Bell\" on the score excerpt. What is the difference between what performers do in measure 14 (`rit.`) and what they do in measure 16 (fermata over a whole note)?",
      choices: [
        "m.14 slows the beat gradually; m.16 holds one whole note past four beats until the cutoff cue",
        "m.14 grows louder beat by beat; m.16 stops immediately on beat 1 with a short staccato tap",
        "m.14 cuts note values in half; m.16 counts strictly to four and stops independently on beat 4",
      ],
      correct: 0,
      hint: "Separate gradual tempo slowing across moving beats (`rit.`) from stretching one written note past its printed duration (fermata).",
    },
    practice: {
      prompt:
        "During rehearsal of measure 16's fermata whole note, two recorder players count '1, 2, 3, 4' strictly in their heads and cut off early while the rest of the ensemble is still holding for the leader's release cue. Which misconception caused the ragged ending?",
      choices: [
        "They assumed a fermata sign requires performers to jump upward by one octave on beat 4",
        "They counted strictly four beats instead of holding the fermata until the shared release cue",
        "They assumed a whole note lasts only two beats whenever a ritardando precedes measure 16",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each tempo/expression marking or ensemble practice to its exact musical role.",
      pairs: [
        ["rit. (ritardando)", "Gradually widen the space between beats"],
        ["Fermata (arc over a dot)", "Hold one note or rest past its regular printed value"],
        ["a tempo (printed after a ritardando)", "Return to the piece's original steady tempo"],
        ["Agreed breath, peripheral hand sweep, light, or tactile tap", "Accessible ensemble cue that unites release without requiring eye contact"],
      ],
    },
    check: {
      prompt:
        "A student prefers not to make direct eye contact during choir rehearsal yet wants to nail the measure-14 ritardando and measure-16 fermata cutoff with the group. Which rehearsal accommodation honors both musical precision and the student's access needs?",
      choices: [
        "Excuse the student from singing the final three measures whenever a concert piece ends with a fermata",
        "Insist on continuous direct eye contact with the conductor because auditory and tactile cues cannot align cutoffs",
        "Use an agreed non-eye-contact cue—peripheral hand motion, shared breath, light signal, or gentle tap",
      ],
      correct: 2,
    },
    reteach:
      "Separate `rit.` and fermata with a simple train picture. A ritardando (`rit.`) is the train applying smooth brakes across several blocks—each beat arrives slightly wider apart than the beat before it, never jerking abruptly. A fermata is the train pausing cleanly at the station platform: you stay right on that one held note (or held rest!) until the station signal—whether a hand sweep, shared breath, light pulse, or gentle tap—gives the unified release.",
    transfer: {
      setting: "Performing a concert band finale",
      prompt:
        "In the middle of a lively school concert march, measure 24 marks `rit.` leading to a fermata on beat 3 of measure 25, followed immediately by `a tempo` in measure 26. How does the ensemble navigate measures 24 through 26?",
      choices: [
        "Hold one strict marching tempo through m.25 and then gradually slow down starting in m.26",
        "Slow gradually in m.24, hold m.25 beat 3 until the leader's cue, then resume original tempo in m.26",
        "Come to a permanent halt at the end of m.24 and leave m.25–26 unplayed during the performance",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Evaluate three explanations of how to execute measures 14–16 of \"Evening Bell.\" Explanation 1: 'Slow smoothly through m.14–15, hold m.16's fermata note past four beats, and release together on our agreed visual, breath, or tactile cue.' Explanation 2: 'Drop instantly to half tempo on m.14 beat 1 and stop m.16 strictly after beat 4.' Explanation 3: 'Play m.14–16 softly while keeping strict tempo.' Which explanation demonstrates accurate musical understanding?",
      choices: [
        "Explanation 3, because ritardando and fermata both serve primarily as soft dynamic markings in scores",
        "Explanation 2, because an abrupt tempo cut and strict four-beat counting keep players from drifting",
        "Explanation 1: separates gradual slowing from holding a fermata and unites cutoff via agreed cue",
      ],
      correct: 2,
      rubric: {
        what: "distinguishing ritardando from fermata and coordinating gradual slowing and held releases using agreed accessible cues",
        notYet:
          "Treats ritardando as an abrupt drop or dynamic change, or cuts off a fermata strictly at its printed beat count without following group cues.",
        partly:
          "Follows either the gradual slowing of ritardando or the held note of a fermata, but separates early on the final release or blurs the two symbols.",
        yes: "Distinguishes gradual slowing from holding a fermata beyond its written duration and coordinates unified ensemble releases using agreed visual, auditory, or tactile cues without requiring eye contact.",
      },
    },
  },

  // =========================================================================
  // 17. RUBRIC EVALUATE (listening)
  // =========================================================================
  "aivo.music.5.rubric-evaluate": {
    materials:
      "three-criterion performance rubric table (Steady Beat, Tuning, Togetherness), audio recording log with timestamps, and AAC rating tiles (Emerging / Developing / Secure)",
    stimulus:
      "Fifth-Grade Ensemble Listening Rubric (Rate Each Feature Separately!)\n1. Steady Beat (Pulse): Consistent tempo throughout (except marked expressive shifts); no rushing or dragging.\n2. Tuning (Pitch Agreement): Pitches match target key and blend cleanly across unison and leaps.\n3. Togetherness (Coordination): Parts start phrases, shift dynamics, and release endings as one unit.\nRehearsal Recording Log — \"Autumn Canon\" (Fifth-Grade Recorder & Voice Recording):\n• 0:00–0:20: Group starts right together on beat 1 at a rock-solid tempo; opening stepwise pitches match cleanly.\n• 0:21–0:36: Tempo stays rock-steady and cutoffs stay aligned, but two high octave leaps at 0:24 and 0:31 drift noticeably flat.\n• 0:37–0:50: Final phrase slows smoothly on the marked ritardando and releases together right on the cue.",
    teach:
      "Evaluating a musical recording fairly requires judging three performance features SEPARATELY instead of lumping everything into one vague 'good' or 'bad' score. Our Grade 5 rubric separates Steady Beat (consistent tempo without rushing or dragging), Tuning (pitch accuracy and blend on notes and leaps), and Togetherness (synchronized entrances, phrasing, and cutoffs). Just as important, musical rubrics measure ONLY audible musical evidence backed by specific timestamps—never a performer's personality, facial expression, smiling, standing posture, or eye contact. When a recording keeps a rock-solid beat and crisp entrances yet drifts slightly flat on two high leaps, separating those three scores gives performers clear, encouraging feedback on what already shines and what to refine next.",
    guided: {
      prompt:
        "Review the \"Autumn Canon\" recording log on the rubric board. Which set of separate ratings best fits the timestamped audio evidence?",
      choices: [
        "Emerging on all three rows, because two flat leaps automatically lower steady beat and togetherness scores",
        "Secure for Beat and Togetherness (aligned 0:00 and 0:50), Developing for Tuning (flat leaps at 0:24 and 0:31)",
        "Secure for Tuning (clean pitch everywhere) and Emerging for Steady Beat (noticeable rushing during 0:00–0:20)",
      ],
      correct: 1,
      hint: "Evaluate each row of the rubric independently against what the recording log actually reports at 0:00, 0:24, 0:31, and 0:50.",
    },
    practice: {
      prompt:
        "A student reviewer writes on a rubric sheet: 'I rated Togetherness as Emerging because the drummer looked nervous and did not smile at the camera.' Why must this comment be revised?",
      choices: [
        "Because percussionists are never included when evaluating ensemble togetherness in Grade 5 music",
        "Because peer reviewers are only permitted to assign Secure ratings to classmates on video logs",
        "Because musical rubrics rate audible coordination—never smiling, personality, or eye contact",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each timestamped audio observation from an ensemble recording to the exact rubric criterion it belongs under.",
      pairs: [
        ["The tempo accelerates noticeably during measures 9–12 even though no speedup is marked", "Steady Beat (Pulse)"],
        ["The soprano and alto thirds match cleanly at 0:12, then drift slightly sharp at 0:38", "Tuning (Pitch Agreement)"],
        ["Three flutes enter half a beat late after the measure-8 rest while clarinets enter on time", "Togetherness (Coordination)"],
        ["Performers sit comfortably in wheelchairs or avoid camera eye contact while playing cleanly", "Not a musical rubric criterion"],
      ],
    },
    check: {
      prompt:
        "You listen to a brass-and-woodwind duet where both players match pitch cleanly on every note and keep an exact steady tempo, yet Player 2 enters one full beat after Player 1 at the start of Section B (0:42) and stops early on the final note (1:05). Which criterion specifically needs Developing feedback?",
      choices: [
        "Togetherness (staggered entry at 0:42, early release at 1:05), while Beat and Tuning stay Secure",
        "Tuning, because releasing the final note one beat early always pulls the written pitch flat",
        "Steady Beat, because an unaligned Section B entrance proves the duet changed key signatures",
      ],
      correct: 0,
    },
    reteach:
      "Think of a three-criterion rubric like three separate instrument gauges on a dashboard: a speedometer (Steady Beat), a pitch tuner (Tuning), and a sync clock (Togetherness). One gauge can show a yellow alert while the other two glow bright green! Listen to a short recording three quick times—or track one row per pass using AAC symbols or written checkmarks—pointing to one exact timestamp for each rating, and leave non-musical traits like smiling or posture completely off the page.",
    transfer: {
      setting: "Self-checking a rehearsal recording",
      prompt:
        "Your fifth-grade mallet ensemble records a practice run of a folk dance. On replay, every player begins and ends cleanly together and hits the exact bars in tune, but the entire group rushes noticeably faster between 0:18 and 0:34. Which rubric report gives the most helpful, accurate rehearsal target?",
      choices: [
        "Mark all three rubric rows Emerging and instruct the mallet section to play pianissimo next run",
        "Mark Tuning as Developing because rushing a folk dance makes wooden xylophone bars go sharp",
        "Mark Tuning and Togetherness Secure, mark Beat Developing (0:18–0:34 rush), and rehearse with a pulse",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two fifth graders evaluate the same vocal recording using AAC rubric cards. Recording facts: beat stays steady except a slight drag at 0:29; pitches stay accurately in tune throughout; opening entrance at 0:02 is staggered by two voices. Jordan rates Beat: Developing (0:29 drag), Tuning: Secure, Togetherness: Developing (0:02 entrance). Sam rates all three criteria Emerging because 'the beginning sounded messy.' Whose evaluation meets the Grade 5 standard?",
      choices: [
        "Jordan's: rates Beat, Tuning, and Togetherness separately and backs each with timestamps",
        "Sam's: assigns one uniform Emerging rating across all three rows to keep feedback brief",
        "Neither: Tuning cannot earn Secure whenever a staggered entrance occurs at the opening bar",
      ],
      correct: 0,
      rubric: {
        what: "evaluating a performance separately for steady beat, tuning, and togetherness with audible evidence",
        notYet:
          "Assigns one blanket rating to all three criteria without audio evidence, or bases scores on appearance, personality, or eye contact.",
        partly:
          "Separates at least two criteria accurately, but omits concrete recording timestamps or merges beat and togetherness into one comment.",
        yes: "Applies separate ratings for steady beat, tuning, and togetherness via symbols, AAC, or text, cites concrete audible evidence for each, and excludes non-musical traits.",
      },
    },
  },

  // =========================================================================
  // 18. SET TEXT TO MELODY (composition)
  // =========================================================================
  "aivo.music.5.set-text-to-melody": {
    materials:
      "4/4 text-setting beat grid (Strong Beats 1 & 3, Weak Beats 2 & 4, Pickup slot), syllable-stress highlighters, and vocal/synthesized melody playback",
    stimulus:
      "Text-Setting Beat Grid (4/4 Meter)\n• Strongest Beat: Beat 1 | Secondary Strong Beat: Beat 3 | Weak Beats: Beats 2 & 4 | Pickup (Anacrusis): weak beat before Beat 1\nWorked Couplet (Stressed Syllables in CAPS):\n  \"The RIV-er WINDS be-SIDE the PINE / Where SIL-ver LAN-terns SOFT-ly SHINE\"\nAligned Setting:\n  Pickup: The | m.1: RIV-(1) -er(2) WINDS(3) be-(4) | m.2: SIDE(1) the(2) PINE(3–4)\n  Pickup: Where | m.3: SIL-(1) -ver(2) LAN-(3) -terns(4) | m.4: SOFT-(1) -ly(2) SHINE(3–4)\nLanguage Note: Speakers across dialects and home languages may stress certain words differently—mark your intended natural stresses first, then align them to strong beats!",
    teach:
      "Setting a short poem or lyric to an original melody works best when the music's natural strong beats reinforce the naturally stressed syllables of your text. In 4/4 time, Beat 1 carries the strongest musical weight and Beat 3 carries secondary weight, while Beats 2 and 4 feel lighter—and a weak opening word like 'The' or 'A' often sits neatly on an upbeat pickup (anacrusis) right before Beat 1. Placing 'RIV-' on Beat 1 and 'WINDS' on Beat 3 lets the lyrics sing effortlessly, whereas dumping 'The' on Beat 1 forces an awkward 'THE riv-ER winds' accent! Because different dialects and home languages place word stress in distinct ways, strong Grade 5 composers mark their own intended natural stresses first and verify the alignment through voice, speech synthesis, or annotated playback.",
    guided: {
      prompt:
        "Look at the worked couplet on the Text-Setting Beat Grid. Why did the composer place the opening word 'The' on a weak pickup beat before measure 1 instead of on Beat 1?",
      choices: [
        "Because single-syllable words are never permitted to appear on strong Beat 1 of any song",
        "Because treble-clef vocal melodies must always begin with a written quarter rest in measure 1",
        "Because 'The' is unstressed, so a pickup lets stressed 'RIV-' land on strong Beat 1",
      ],
      correct: 2,
      hint: "Say 'The RIV-er winds' aloud naturally and notice which syllable carries the real weight of the phrase.",
    },
    practice: {
      prompt:
        "You want to set the line \"A-CROSS the HAR-bor LAN-terns GLOW\" in 4/4 time with the marked stressed syllables landing on strong beats (Beats 1 and 3). Which beat placement fits those marked stresses best?",
      choices: [
        "Pickup: A- | m.1: CROSS(1) the(2) HAR-(3) -bor(4) | m.2: LAN-(1) -terns(2) GLOW(3–4)",
        "m.1: A-(1) CROSS(2) the(3) HAR-(4) | m.2: -bor(1) LAN-(2) -terns(3) GLOW(4) on weak beats",
        "m.1: A-CROSS(1) the HAR-(2) -bor LAN-(3) -terns GLOW(4) compressed into one crowded measure",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each text-setting technique or lyric-alignment case to its musical effect.",
      pairs: [
        ["Placing an unstressed opening word ('The', 'A-') on a pickup beat", "Lets the first stressed syllable land squarely on Beat 1"],
        ["Landing a key stressed word ('PINE', 'SHINE') on Beat 1 or Beat 3 with a half note", "Gives important meaning both metric weight and length"],
        ["Putting 'be-' of 'be-SIDE' on Beat 1 and 'SIDE' on weak Beat 2", "Creates awkward backward word stress"],
        ["Marking your own regional or home-language syllable stress before composing", "Honors authentic speech without treating one dialect as universal"],
      ],
    },
    check: {
      prompt:
        "A bilingual fifth grader composes a melody for the Spanish phrase \"Ca-MI-no al MAR\" (marking stressed syllables MI and MAR). Which rhythmic placement in 4/4 aligns their marked stresses cleanly?",
      choices: [
        "m.1: Ca- (Beat 1) MI- (Beat 2) -no al (Beat 3) MAR (Beat 4)",
        "Pickup: Ca- | m.1: MI- (Beat 1) -no al (Beat 2) MAR (Beats 3–4)",
        "m.1: Rest (Beat 1) Ca-MI-no (Beat 2) al (Beat 3) MAR (weak '&' of Beat 4)",
      ],
      correct: 1,
    },
    reteach:
      "Before you choose a single pitch for a lyric, speak the line twice while tapping a gentle 1-2-3-4 pulse, and underline the syllables your voice naturally leans into—like 'SIL-ver LAN-terns SOFT-ly SHINE.' Those underlined syllables are your VIP guests: seat them in the front-row chairs of Beat 1 and Beat 3, while unstressed helper syllables ('the,' '-ver,' '-terns') take the lighter seats on Beats 2, 4, or a pickup before Beat 1. Play the finished tune back with lyrics aligned underneath to make sure the melody lifts the words you want listeners to hear clearly.",
    transfer: {
      setting: "Writing a school-garden song",
      prompt:
        "Your science class writes a line for a school-garden anthem: \"GOLD-en DAIS-ies REACH the SKY\" (marked stresses: GOLD-, DAIS-, REACH, SKY). Notice that this line starts straight on a stressed syllable! Where should 'GOLD-' land in 4/4 meter?",
      choices: [
        "On strong Beat 1 (no pickup), putting DAIS- on Beat 3, REACH on m.2 Beat 1, SKY on Beat 3",
        "On a weak pickup beat before measure 1 so the unstressed syllable '-en' lands on strong Beat 1",
        "On weak Beat 2 after a quarter rest so every stressed syllable sits squarely on Beats 2 and 4",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two students set the line \"Be-NEATH the CED-ar SHAD-ows COOL\" in 4/4. Setting X places 'Be-' on a pickup, 'NEATH' on m.1 Beat 1, 'CED-' on Beat 3, 'SHAD-' on m.2 Beat 1, and 'COOL' on Beat 3–4. Setting Y places 'Be-' on m.1 Beat 1, 'NEATH' on Beat 2, 'the' on Beat 3, and 'CED-' on Beat 4. Which evaluation explains why Setting X better aligns language stress with musical emphasis?",
      choices: [
        "Setting X wins because every vocal composition in 4/4 meter must open with an upbeat pickup",
        "Setting X seats every marked stress (NEATH, CED-, SHAD-, COOL) on strong Beats 1 and 3",
        "Setting Y wins because landing the word 'the' on Beat 3 makes small helper words stand out",
      ],
      correct: 1,
      rubric: {
        what: "setting a short text to an original melody so naturally stressed syllables align with strong musical beats",
        notYet:
          "Places syllables sequentially across beats without considering word stress, causing unstressed syllables to dominate Beats 1 and 3.",
        partly:
          "Aligns several stressed words to strong beats, with one or two reversed accents (such as starting an unstressed article on Beat 1).",
        yes: "Marks intended stressed syllables, aligns them purposefully with strong beats (using pickups where appropriate), respects dialect diversity, and verifies fit via voice, synthesis, or playback.",
      },
    },
  },

  // =========================================================================
  // 19. TAPER PHRASE ENDINGS (dynamics-expression)
  // =========================================================================
  "aivo.music.5.taper-phrase-endings": {
    materials:
      "four-measure phrase-arc visual board, tapered-release expression cards, breath/bow/slider cue strip, and accessible digital expression playback",
    stimulus:
      "Four-Measure Phrase Shaping Arc — \"Quiet Harbor\" (4/4 Meter)\n• m.1 Beat 1 (Onset): Deliberate, clean entrance right on the beat at steady `mf`.\n• m.2–3 (Arch): Smooth connected tone rising gently toward the phrase center.\n• m.4 Beats 1–2 (Release): Final half note tapers softly downward (`mf` -> `p`) WITHOUT punching/accenting the last syllable, AND holds its FULL two-beat value all the way to Beat 3 rather than clipping off on Beat 1!",
    teach:
      "Shaping a musical phrase gives a melody the poise of a well-spoken sentence: a clear beginning, a connected middle, and a gentle tapered ending. Start Beat 1 of measure 1 with an intentional, steady onset so listeners immediately hear the phrase launch. As you arrive at the closing note in measure 4, resist two common habits: punching the last note with an accidental loud accent, or chopping the final half note short just to get off it early! A true tapered ending eases loudness gently downward while honoring every fraction of the final note's written duration—whether you shape it with steady breath support, lighter bow speed, or a smooth fade on an accessible digital expression controller.",
    guided: {
      prompt:
        "Inspect the \"Quiet Harbor\" phrase-shaping arc for measure 4's closing half note (Beats 1–2). Which combination defines an accurate tapered phrase ending?",
      choices: [
        "Fade gently downward without accenting while holding the full two-beat half note to Beat 3",
        "Cut the final half note off crisply halfway through Beat 1 so the phrase stops lightly and early",
        "Add a sharp fortissimo accent right on Beat 1 of measure 4 to announce that the melody has ended",
      ],
      correct: 0,
      hint: "Check both halves of the measure-4 instruction on the board: gentle volume release AND preserving the full printed duration.",
    },
    practice: {
      prompt:
        "While recording a four-measure flute phrase ending on a dotted half note (3 beats), a performer softens the sound nicely on Beat 1 but stops playing right after Beat 1, leaving Beats 2 and 3 empty. What needs refinement?",
      choices: [
        "Begin measure 1 hesitantly and add a loud accented bump on the closing note of measure 4",
        "Replace the closing dotted half note with three detached sixteenth notes so Beats 2–3 stay busy",
        "Hold the full three-beat duration while tapering the loudness smoothly all the way to Beat 4",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each phrase-performance habit to whether it builds clear phrasing or disrupts the phrase's shape.",
      pairs: [
        ["Clean, focused onset right on measure 1 Beat 1", "Establishes a clear phrase beginning"],
        ["Gentle volume fade across a closing half note held full length", "Creates a tapered, unaccented ending"],
        ["Punching the final weak syllable louder than the middle of the phrase", "Disrupts phrasing with an unwanted ending accent"],
        ["Chopping a closing two-beat half note down to half a beat", "Clips required written duration early"],
      ],
    },
    check: {
      prompt:
        "A student performs a four-bar lyrical phrase on an accessible MIDI tablet with an expression slider. Which control motion best realizes the \"Quiet Harbor\" phrase arc?",
      choices: [
        "Enter cleanly at `mf` on m.1 Beat 1 and fade smoothly across both beats of m.4's half note",
        "Hold the slider pinned at maximum until m.4 Beat 1, then release the pad immediately on the '&' of Beat 1",
        "Leave the expression slider muted through Beat 1 of m.1 and snap it up suddenly on the closing note",
      ],
      correct: 0,
    },
    reteach:
      "Picture tossing a paper airplane across a calm gymnasium: it launches cleanly from your fingers (clear onset), glides smoothly across the middle arc, and touches the floor softly at the end of its full flight path instead of crashing nose-first (unaccented punch) or stopping in midair (clipping the final note short). Count silently through every beat of the final note—such as '1–2–off on 3' for a half note—so your gentle taper stretches gracefully across the whole printed value.",
    transfer: {
      setting: "Singing a lullaby verse in choir",
      prompt:
        "Your choir sings the closing words \"soft-ly sleep-ing\" where the unstressed syllable \"-ing\" lands on a two-beat half note at the end of the phrase. How should the choir shape \"-ing\"?",
      choices: [
        "Accent \"-ing\" sharply louder than \"sleep-\" so listeners hear the final word finish strongly",
        "Taper \"-ing\" gently softer without bumping it, holding the full two beats until Beat 3",
        "Cut \"-ing\" off immediately after Beat 1 so every singer grabs a long breath before the barline",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Three clarinet recordings finish a four-bar phrase ending on a whole note (4 beats). Recording 1 enters hesitantly on Beat 2 and ends with a loud bump on m.4 Beat 1. Recording 2 enters cleanly on m.1 Beat 1 and tapers softly across m.4, cutting off cleanly on Beat 2. Recording 3 enters cleanly on m.1 Beat 1, flows through m.2–3, and tapers smoothly across all four beats of m.4's whole note before releasing together after Beat 4. Which recording demonstrates complete Grade 5 phrasing?",
      choices: [
        "Recording 1, because the loud closing bump helps the final measure stand out from measures 2–3",
        "Recording 2, because stopping cleanly on Beat 2 keeps the ending lighter than holding all four beats",
        "Recording 3: pairs a clean onset with an unaccented taper held for the whole note's full four beats",
      ],
      correct: 2,
      rubric: {
        what: "shaping phrases with a clear beginning and a tapered, unaccented ending that preserves the final note's full duration",
        notYet:
          "Enters hesitantly, accents the final note harshly, or clips the closing note significantly shorter than its written value.",
        partly:
          "Produces either a clean onset or a soft ending taper, but still clips the final duration slightly early or bumps the final syllable.",
        yes: "Delivers a clear phrase beginning and an unaccented tapered release while sustaining the final note's complete written duration on voice, instrument, or accessible expression controls (live tone verified by educator).",
      },
    },
  },

  // =========================================================================
  // 20. TWO-PART HARMONY (harmony)
  // =========================================================================
  "aivo.music.5.two-part-harmony": {
    materials:
      "two-part treble score strip (C, G, and F major), diatonic-third and diatonic-sixth interval ruler, dual-track playback mixer, and accessible barred or keyboard instruments",
    stimulus:
      "Two-Part Parallel Harmony Excerpt — \"Twin Trails\" (C Major, 4/4 Meter)\n• Part 1 (Upper Melody):  m.1: E4 – F4 – G4 – A4  |  m.2: G4 – F4 – E4 (half)\n• Part 2 (Lower Harmony): m.1: C4 – D4 – E4 – F4  |  m.2: E4 – D4 – C4 (half)\nVertical Interval Check: Every pair sits a DIATONIC THIRD apart!\n  (C–E = 3rd, D–F = 3rd, E–G = 3rd, F–A = 3rd — notice line-to-line or space-to-space stacking!)\nParallel Sixth Reference (C Major): Melody C5–D5–E5 above Harmony E4–F4–G4 (E–C = 6th, F–D = 6th, G–E = 6th).",
    teach:
      "Singing or playing a parallel harmony line in thirds or sixths lets two musicians travel together like twin trails staying a consistent distance apart. In a diatonic third (three inclusive scale letters), both notes sit in matching staff territory—line-to-next-line (like E4 and G4) or space-to-next-space (like F4 and A4)—and respect the key signature automatically. In a diatonic sixth (six inclusive scale letters, like E4 beneath C5 or F4 beneath D5), one note sits on a line while the other sits in a space. The biggest challenge in two-part performance is staying independent on your own line instead of drifting onto the unison melody, so checking exact vertical intervals at marked score checkpoints keeps your harmony locked cleanly in key.",
    guided: {
      prompt:
        "Inspect the \"Twin Trails\" two-part C-major score. If Part 1 (Melody) adds measure 3 moving `G4 – A4 – G4 – F4`, which Part 2 lower harmony line stays consistently a diatonic third below?",
      choices: [
        "G4 – A4 – G4 – F4, matching the melody in unison so both parts sound identical",
        "E4 – F4 – E4 – D4, sitting strictly three scale steps below each melody pitch",
        "C4 – C4 – C4 – C4, staying frozen on a pedal drone while the melody moves",
      ],
      correct: 1,
      hint: "Count three inclusive scale letters downward from each melody note (G–F–E = 3rd, A–G–F = 3rd, F–E–D = 3rd).",
    },
    practice: {
      prompt:
        "In a G-major two-part piece (1 sharp: F#), the melody rises `B4 – C5 – D5 – C5` while the lower harmony moves in parallel diatonic thirds below it. At Checkpoint 1 (beat 1, melody = B4) and Checkpoint 2 (beat 3, melody = D5), which harmony pitches fit accurately?",
      choices: [
        "G4 under B4 (3rd) and B4 under D5 (3rd)",
        "F#4 under B4 (4th) and A4 under D5 (4th)",
        "A4 under B4 (2nd) and C5 under D5 (2nd)",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each vertical two-part pitch pair (lower note + upper note in C major) to its exact harmonic interval.",
      pairs: [
        ["C4 paired with E4 (3 inclusive letters)", "Diatonic third"],
        ["E4 paired with C5 (6 inclusive letters)", "Diatonic sixth"],
        ["F4 paired with A4 (3 inclusive letters)", "Diatonic third"],
        ["G4 paired with E5 (6 inclusive letters)", "Diatonic sixth"],
      ],
    },
    check: {
      prompt:
        "In an F-major duet (1 flat: B-flat), the upper melody plays `D5` on beat 1 of measure 4, and the lower harmony must land a diatonic third below while honoring the key signature. Which exact pitch belongs in the lower harmony?",
      choices: [
        "C5, because C sits directly adjacent below D5 on the treble staff",
        "B-natural 4, because lower harmony lines ignore flat key signatures",
        "B-flat 4, counting down three letters in F major (D – C – Bb)",
      ],
      correct: 2,
    },
    reteach:
      "Keep your harmony line independent by anchoring two clues: your starting pitch and your visual staff spacing. When harmonizing in thirds below a melody, remember the 'twin-track' rule: if the melody walks up one step, your harmony walks up one step too, staying strictly line-under-line or space-under-space without drifting upward into unison! Rehearsing your harmony line first against a quieter melody track (or checking two marked checkpoints on a keyboard or playback app) trains your ear to love the warm blend of thirds and sixths.",
    transfer: {
      setting: "Preparing a duet in parallel sixths",
      prompt:
        "For a fifth-grade concert duet in C major, the violin melody climbs `C5 – D5 – E5 – D5` while the lower harmony accompanies in parallel diatonic sixths below. Which four-note harmony line maintains diatonic sixths throughout?",
      choices: [
        "A4 – B4 – C5 – B4 (parallel diatonic thirds below)",
        "G4 – A4 – B4 – A4 (parallel diatonic fourths below)",
        "E4 – F4 – G4 – F4 (parallel diatonic sixths below)",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Look at a two-part G-major rehearsal check (`F#` in key signature). Melody: `A4 – B4 – C5 – B4`. Harmony Draft 1: `F#4 – G4 – A4 – G4`. Harmony Draft 2: `F4 – G4 – A4 – G4`. Harmony Draft 3: `A4 – B4 – C5 – B4`. Which draft correctly builds a diatonic-third harmony in G major?",
      choices: [
        "Draft 3, because singing the identical melody pitches produces clean unison blend",
        "Draft 1: sits a third below each melody pitch and honors G major's F-sharp",
        "Draft 2, because F-natural sits a third below A4 regardless of the G-major signature",
      ],
      correct: 1,
      rubric: {
        what: "maintaining an independent two-part harmony line moving in diatonic thirds or sixths in a stated key",
        notYet:
          "Drifts onto the unison melody line or miscounts intervals without checking fit against the stated key signature.",
        partly:
          "Holds parallel thirds or sixths through portions of the phrase, with occasional drift toward unison or a missed key-signature accidental at a checkpoint.",
        yes: "Identifies and maintains an independent harmony line in diatonic thirds or sixths in key, checking interval fit at marked checkpoints via voice, instrument, or playback (live ensemble independence verified by educator).",
      },
    },
  },
};
