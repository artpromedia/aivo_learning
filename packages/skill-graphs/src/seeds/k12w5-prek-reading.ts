import { preKGraph } from "./k12w5-prek-shared.js";

/**
 * Provenance: ai_drafted; owner-approved 2026-11-08 (see k12w5-prek-shared.ts). See k12w5-prek-shared.ts.
 * Every book-based statement uses a familiar read-aloud; listening
 * comprehension is recorded as listening, never as decoding.
 */
export const k12w5PreKReading = preKGraph({
  universeSubject: "reading",
  title: "Reading: K12-5 PreK repair",
  skills: [
    {
      slug: "find-named-pictures",
      title: "Find the picture I hear",
      description: "I can point to the dog, the ball or the jumping child in a book when someone says the word.",
      subDomain: "vocabulary",
      universeRefs: ["u.reading.aivo.vocabulary.prek.find-named-pictures"],
      entryPoint: true,
      evidence: [
        "During a shared picture book with 2 to 4 familiar things on a page, the learner points to, looks at or touches the named object, animal or action. Independent: 4 of 5 named items found with no gesture from the adult. Prompted: found after the adult narrows the page to two choices with a hand. Record not observed if the learner is not attending to the book.",
      ],
    },
    {
      slug: "name-book-pictures",
      title: "Name the pictures",
      description: "I can say, sign or press a button to name pictures in a book.",
      subDomain: "vocabulary",
      universeRefs: ["u.reading.aivo.vocabulary.prek.name-book-pictures"],
      prerequisites: ["find-named-pictures"],
      evidence: [
        "When the adult points to a familiar picture and waits, the learner names it by speaking, signing or selecting the symbol on an AAC device or board. Independent: names 3 of 4 pictures with no model. Prompted: names after the adult gives the first sound or a choice of two words. Approximations and single signs count; the evidence is labeling, not articulation.",
      ],
    },
    {
      slug: "show-big-and-little",
      title: "Show big and little",
      description: "I can point to the big one and the little one.",
      subDomain: "vocabulary",
      universeRefs: ["u.reading.aivo.vocabulary.prek.show-big-and-little"],
      prerequisites: ["find-named-pictures"],
      evidence: [
        "Shown two familiar objects or pictures that differ clearly in size, the learner points to or looks at the big one, then the little one, when each word is said or shown on a symbol card. Independent: both correct on 2 of 3 pairs with no cue. Prompted: correct after the adult traces the size with a hand gesture.",
      ],
    },
    {
      slug: "find-front-cover",
      title: "Find the front of the book",
      description: "I can show the front of a book and open it to start.",
      subDomain: "print-concepts",
      universeRefs: ["u.reading.aivo.print-concepts.prek.find-front-cover"],
      entryPoint: true,
      evidence: [
        "Handed a familiar book closed and face-down or sideways, the learner turns it to show the front cover and opens it (or directs a partner to) when asked to start reading. Independent: front found and book opened with no cue. Prompted: after the adult taps the cover picture. Partner-assisted: hand-under-hand turning.",
      ],
    },
    {
      slug: "book-right-side-up",
      title: "Hold the book and turn the pages",
      description: "I can hold a book the right way up and turn one page at a time.",
      subDomain: "print-concepts",
      universeRefs: ["u.reading.aivo.print-concepts.prek.book-right-side-up"],
      prerequisites: ["find-front-cover"],
      evidence: [
        "During a shared reading of a familiar board book, the learner holds the book right side up and turns pages one at a time from front to back, or operates a page-turn switch or swipe for each page. Independent: at least 3 consecutive single-page turns in the right direction with no cue. Prompted: after the adult lifts the page corner. Thick-page or adapted books are permitted.",
      ],
    },
    {
      slug: "find-the-words",
      title: "Show where the words are",
      description: "I can point to the words, not the picture, when someone asks where the words are.",
      subDomain: "print-concepts",
      universeRefs: ["u.reading.aivo.print-concepts.prek.find-the-words"],
      prerequisites: ["book-right-side-up"],
      evidence: [
        "On a page with a clear picture and a block of print, the learner points to, looks at or touches the print when asked where the words are. Independent: print chosen on 3 of 4 pages with no cue. Prompted: chosen after the adult runs a finger under the print on a previous page. Choosing the picture is recorded as not yet, never as wrong.",
      ],
    },
    {
      slug: "clap-word-beats",
      title: "Clap the beats in words",
      description: "I can clap, tap or press along with the parts of my name and other words.",
      subDomain: "phonological-awareness",
      universeRefs: ["u.reading.aivo.phonological-awareness.prek.clap-word-beats"],
      entryPoint: true,
      evidence: [
        "While the adult says a familiar two- or three-syllable name or word slowly, the learner claps, taps a drum or presses a switch once per syllable alongside the adult. Independent: one beat per syllable on 3 of 4 words after only the spoken word. Prompted: matches after the adult claps with the learner. Rough timing is accepted; the count of beats is the evidence.",
      ],
    },
    {
      slug: "finish-the-rhyme",
      title: "Finish the rhyme",
      description: "I can pick the picture of the missing rhyming word in a song I know.",
      subDomain: "phonological-awareness",
      universeRefs: ["u.reading.aivo.phonological-awareness.prek.finish-the-rhyme"],
      prerequisites: ["clap-word-beats", "find-named-pictures"],
      evidence: [
        "When the adult pauses before the last rhyming word of a familiar rhyme or song, the learner picks the picture of the missing word from two choices by pointing, eye gaze or AAC. Independent: 3 of 4 rhymes completed with no cue. Prompted: completed after the adult gives the first sound of the word. Saying or signing the word is also accepted.",
      ],
    },
    {
      slug: "pick-the-rhyme",
      title: "Pick the word that rhymes",
      description: "I can pick the picture that rhymes with a word I hear.",
      subDomain: "phonological-awareness",
      universeRefs: ["u.reading.aivo.phonological-awareness.prek.pick-the-rhyme"],
      prerequisites: ["finish-the-rhyme"],
      evidence: [
        "Hearing a spoken word (cat) and seeing two pictures (hat, dog), the learner points to or looks at the picture that rhymes. Independent: 3 of 4 pairs correct with no cue; the non-rhyming distractor does not share the ending. Prompted: correct after the adult says both picture names slowly, stretching the endings. Picture names are spoken by the adult first so the task does not depend on the learner's own labels.",
      ],
    },
    {
      slug: "find-the-character",
      title: "Find the character",
      description: "I can point to the character someone names while we read a story I know.",
      subDomain: "literature",
      universeRefs: ["u.reading.aivo.literature.prek.find-the-character"],
      prerequisites: ["find-named-pictures"],
      evidence: [
        "During a familiar storybook, the learner points to, looks at or touches the named character on a page showing two or more characters. Independent: 3 of 4 characters found with no gesture from the adult. Prompted: found after the adult covers one character. Record not observed if the learner is not attending to the page.",
      ],
    },
    {
      slug: "join-repeated-line",
      title: "Join in the repeated line",
      description: "I can join in the part of the story that repeats, with a gesture, a prop, a sign or a button.",
      subDomain: "literature",
      universeRefs: ["u.reading.aivo.literature.prek.join-repeated-line"],
      prerequisites: ["find-the-character"],
      evidence: [
        "During a familiar story with a repeated line, the adult pauses at the line; the learner produces it by speech, sign, a prop action or pressing a pre-recorded AAC button. Independent: joins at 2 of 3 pauses with no cue beyond the pause itself. Prompted: joins after the adult starts the line or touches the button. The evidence is anticipating and joining, not speech clarity.",
      ],
    },
    {
      slug: "show-what-happened",
      title: "Show what happened",
      description: "I can pick the picture that shows something that happened in the story we just read.",
      subDomain: "literature",
      universeRefs: ["u.reading.aivo.literature.prek.show-what-happened"],
      prerequisites: ["find-the-character"],
      evidence: [
        "Right after a short familiar story is read aloud, the learner chooses, from two pictures, the one that shows an event from that story (the other picture is from a different familiar book). Independent: correct on 2 of 3 stories with no cue. Prompted: correct after the adult re-opens the page with the event. This records listening comprehension, not independent reading.",
      ],
    },
    {
      slug: "pick-topic-book",
      title: "Pick the book about the topic",
      description: "I can choose the book about dogs or trucks when someone names the topic.",
      subDomain: "informational-text",
      universeRefs: ["u.reading.aivo.informational-text.prek.pick-topic-book"],
      prerequisites: ["find-named-pictures"],
      evidence: [
        "Offered two information books with clear cover photos, the learner picks up, points to or looks at the book about the named topic. Independent: 3 of 4 choices correct with no cue. Prompted: correct after the adult taps each cover and names what is on it. Reaching counts as choosing.",
      ],
    },
    {
      slug: "match-photo-to-object",
      title: "Match the photo to the real thing",
      description: "I can match a photo in a book to the real object or the part of my body it shows.",
      subDomain: "informational-text",
      universeRefs: ["u.reading.aivo.informational-text.prek.match-photo-to-object"],
      prerequisites: ["find-named-pictures"],
      evidence: [
        "With an information book open to a photo (a cup, a shoe, a hand) and 2 to 3 real objects on the table, the learner picks or touches the matching object, or touches the matching body part. Independent: 3 of 4 matches correct with no cue. Prompted: correct after the adult holds the book beside the objects. Partner-assisted: hand guided to the object.",
      ],
    },
    {
      slug: "answer-by-pointing",
      title: "Point to the answer",
      description: "I can point to the picture that answers a question about an information book.",
      subDomain: "informational-text",
      universeRefs: ["u.reading.aivo.informational-text.prek.answer-by-pointing"],
      prerequisites: ["match-photo-to-object", "show-what-happened"],
      evidence: [
        "After a page of an information book is read aloud, the adult asks one simple question ('Which one is the baby?', 'Where does the bird sleep?') and the learner points to or looks at the answering picture on the page. Independent: 3 of 4 questions answered with no cue. Prompted: answered after the adult rereads the sentence. Listening comprehension only; no decoding is inferred.",
      ],
    },
  ],
});
