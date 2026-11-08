/** PreK observation protocols — reading (k12w5-prek-reading). Listening and print awareness only; nothing is decoded. */
export const protocols = {
  "find-named-pictures": {
    easier: { prompt: "A page with exactly two large, familiar pictures. Name one and wait; the child points, looks or touches.", exemplar: "Points to the named picture on 4 of 5 pages.", criteria: ["Independent: 4 of 5 found with no gesture from the adult.", "Prompted: found after the adult covers one picture or repeats the word.", "Not observed if the child is not attending to the book."] },
    on_level: { prompt: "A shared picture book with 2 to 4 familiar things per page. Name one thing and wait.", exemplar: "Points to, looks at or touches the named object, animal or action.", criteria: ["Independent: 4 of 5 named items found with no gesture.", "Prompted: found after the adult narrows the page to two choices with a hand.", "Listening comprehension only; no decoding is inferred."] },
    harder: { prompt: "A busy page with 6 or more things, including an action ('jumping'). Name one and wait.", exemplar: "Finds the named action or object among many distractors.", criteria: ["Independent: 4 of 5 found with no gesture on busy pages.", "Prompted: found after the adult narrows to two.", "Page density is the difficulty."] },
  },
  "name-book-pictures": {
    easier: { prompt: "Point to one very familiar picture (dog, ball) and wait; speech, sign or an AAC symbol counts.", exemplar: "Says, signs or selects 'dog'.", criteria: ["Independent: names 3 of 4 pictures with no model.", "Prompted: names after the adult gives the first sound or offers two words.", "Approximations count; articulation is never scored."] },
    on_level: { prompt: "Point to familiar pictures in a book and wait after each.", exemplar: "Labels by speech, sign or AAC on 3 of 4 pictures.", criteria: ["Independent: 3 of 4 labelled with no model.", "Prompted: labelled after a first sound or a two-word choice.", "Single signs count."] },
    harder: { prompt: "Point to pictures of less common items (a kite, a ladder) and actions and wait.", exemplar: "Labels 3 of 4 less familiar pictures.", criteria: ["Independent: 3 of 4 labelled with no model.", "Prompted: after a first sound or two-word choice.", "Vocabulary breadth is the difficulty."] },
  },
  "show-big-and-little": {
    easier: { prompt: "Two identical objects differing greatly in size (a big and a tiny ball). Ask 'big one?' then 'little one?'", exemplar: "Points to the big ball, then the tiny ball.", criteria: ["Independent: both correct on 2 of 3 pairs, no cue.", "Prompted: correct after the adult traces the size with a hand.", "Eye gaze counts."] },
    on_level: { prompt: "Two familiar objects or pictures differing clearly in size. Ask 'big?' then 'little?' with symbol cards available.", exemplar: "Points to the big one, then the little one.", criteria: ["Independent: both correct on 2 of 3 pairs, no cue.", "Prompted: correct after a hand gesture tracing size.", "Symbol cards may replace spoken words."] },
    harder: { prompt: "Two different objects (a big spoon and a little cup) where size must be compared across kinds. Ask 'big?' then 'little?'", exemplar: "Chooses by size, not by object type.", criteria: ["Independent: both correct on 2 of 3 pairs with no cue.", "Prompted: after a size gesture.", "Cross-kind comparison is the difficulty."] },
  },
  "find-front-cover": {
    easier: { prompt: "A board book handed over face-down. Say 'where is the front? open it'.", exemplar: "Turns the book over to the cover and opens it.", criteria: ["Independent: front found and book opened with no cue.", "Prompted: after the adult taps the cover picture.", "Hand-under-hand turning is partner-assisted."] },
    on_level: { prompt: "A familiar book handed over sideways or face-down. Ask the child to start reading.", exemplar: "Turns it to the front cover and opens it or directs a partner to.", criteria: ["Independent: front found and opened with no cue.", "Prompted: after the adult taps the cover.", "Directing a partner counts."] },
    harder: { prompt: "An unfamiliar book with similar front and back covers handed over upside down. Ask the child to start reading.", exemplar: "Orients the book and opens at the front.", criteria: ["Independent: front found with no cue.", "Prompted: after the adult taps the title.", "Similar covers are the difficulty."] },
  },
  "book-right-side-up": {
    easier: { prompt: "A thick-page board book with 4 pages. Read together and let the child turn.", exemplar: "Holds it right side up and turns 3 pages one at a time.", criteria: ["Independent: 3 consecutive single-page turns in the right direction, no cue.", "Prompted: after the adult lifts the page corner.", "A page-turn switch counts."] },
    on_level: { prompt: "A familiar board book. Read together; the child holds and turns.", exemplar: "Right side up, pages turned one at a time front to back.", criteria: ["Independent: at least 3 consecutive single-page turns, no cue.", "Prompted: after the adult lifts the corner.", "Adapted books are permitted."] },
    harder: { prompt: "A paper-page picture book (thinner pages). Read together; the child holds and turns.", exemplar: "Turns thin pages singly, front to back.", criteria: ["Independent: 3 consecutive single-page turns with no cue.", "Prompted: after the adult separates a page.", "Thin pages are the difficulty."] },
  },
  "find-the-words": {
    easier: { prompt: "A page with a big picture and one large line of print. Ask 'where are the words?'", exemplar: "Points to the print line.", criteria: ["Independent: print chosen on 3 of 4 pages, no cue.", "Prompted: after the adult runs a finger under print on a previous page.", "Choosing the picture is recorded as not yet."] },
    on_level: { prompt: "A page with a clear picture and a block of print. Ask 'where are the words?'", exemplar: "Points to, looks at or touches the print.", criteria: ["Independent: print chosen on 3 of 4 pages with no cue.", "Prompted: after the adult runs a finger under print on an earlier page.", "Never recorded as wrong."] },
    harder: { prompt: "A page where print is small and placed inside the illustration. Ask 'where are the words?'", exemplar: "Finds the print within the picture.", criteria: ["Independent: print chosen on 3 of 4 pages, no cue.", "Prompted: after a finger under print elsewhere.", "Embedded print is the difficulty."] },
  },
  "clap-word-beats": {
    easier: { prompt: "One- and two-syllable names said slowly. Clap, tap or switch per beat.", exemplar: "One clap for 'Bear', two for 'Ta-ra'.", criteria: ["Independent: one beat per syllable on 3 of 4 words after the word alone.", "Prompted: after the adult claps with the child.", "Rough timing accepted."] },
    on_level: { prompt: "Familiar two- and three-syllable names and words said slowly. Clap, tap or press per beat.", exemplar: "Three beats for 'ba-na-na'.", criteria: ["Independent: 3 of 4 words matched after the spoken word alone.", "Prompted: after the adult claps alongside.", "The count of beats is the evidence."] },
    harder: { prompt: "Three- and four-syllable words (wa-ter-mel-on). Clap per beat.", exemplar: "Four beats for 'wa-ter-mel-on'.", criteria: ["Independent: 3 of 4 matched after the word alone.", "Prompted: after the adult claps alongside.", "Longer words are the difficulty."] },
  },
  "finish-the-rhyme": {
    easier: { prompt: "A very familiar rhyme; pause before the last word and offer two pictures with a strong contrast.", exemplar: "Picks the picture of the missing rhyming word.", criteria: ["Independent: 3 of 4 rhymes completed with no cue.", "Prompted: after the adult gives the first sound of the word.", "Saying or signing the word also counts."] },
    on_level: { prompt: "A familiar rhyme or song; pause before the last rhyming word and offer two pictures.", exemplar: "Points to the picture of the missing word from two choices.", criteria: ["Independent: 3 of 4 completed with no cue.", "Prompted: after the first sound is given.", "Eye gaze or AAC counts."] },
    harder: { prompt: "A rhyme heard only twice before; pause and offer three pictures.", exemplar: "Picks the missing word from three choices.", criteria: ["Independent: 3 of 4 completed with no cue.", "Prompted: after the first sound.", "Less familiarity and three choices are the difficulty."] },
  },
  "pick-the-rhyme": {
    easier: { prompt: "Say a word (cat) and show two pictures whose names were just spoken (hat, dog). Ask 'which rhymes?'", exemplar: "Points to hat.", criteria: ["Independent: 3 of 4 pairs correct with no cue.", "Prompted: after the adult stretches the endings of both names.", "Names are spoken by the adult first."] },
    on_level: { prompt: "Say a word and show two pictures, the distractor not sharing the ending. Ask 'which rhymes?'", exemplar: "Points to or looks at the rhyming picture.", criteria: ["Independent: 3 of 4 correct, no cue.", "Prompted: after the adult says both names slowly with stretched endings.", "Never recorded as wrong."] },
    harder: { prompt: "Say a word and show three pictures, one rhyming, one sharing the first sound (cat: hat, cup, dog). Ask 'which rhymes?'", exemplar: "Chooses hat, not cup.", criteria: ["Independent: 3 of 4 correct with no cue.", "Prompted: after stretched endings.", "The first-sound distractor is the difficulty."] },
  },
  "find-the-character": {
    easier: { prompt: "A familiar story page with two characters. Name one and wait.", exemplar: "Points to the named character.", criteria: ["Independent: 3 of 4 found with no gesture.", "Prompted: after the adult covers one character.", "Not observed if not attending."] },
    on_level: { prompt: "A familiar story page with two or more characters. Name one and wait.", exemplar: "Points to, looks at or touches the named character.", criteria: ["Independent: 3 of 4 found, no gesture.", "Prompted: after one character is covered.", "Gaze counts."] },
    harder: { prompt: "A page where the named character is small or partly hidden among four characters. Name one and wait.", exemplar: "Finds the small or partly hidden character.", criteria: ["Independent: 3 of 4 found with no gesture.", "Prompted: after the adult narrows to two.", "Visual crowding is the difficulty."] },
  },
  "join-repeated-line": {
    easier: { prompt: "A story with a short two-word repeated line and a pre-recorded button in reach. Pause before the line.", exemplar: "Presses the button or pats on the pause.", criteria: ["Independent: joins at 2 of 3 pauses with the pause alone.", "Prompted: after the adult starts the line or touches the button.", "Anticipation, not speech clarity, is the evidence."] },
    on_level: { prompt: "A familiar story with a repeated line; pause before it with only a look.", exemplar: "Produces the line by speech, sign, prop action or button.", criteria: ["Independent: joins at 2 of 3 pauses, no cue beyond the pause.", "Prompted: after the adult starts the line.", "Any form of the line counts."] },
    harder: { prompt: "A new story (heard twice) with a longer repeated line; pause before it.", exemplar: "Joins the longer line in a less familiar book.", criteria: ["Independent: joins at 2 of 3 pauses with no cue.", "Prompted: after the adult starts the line.", "Lower familiarity is the difficulty."] },
  },
  "show-what-happened": {
    easier: { prompt: "Right after a very short familiar story, show the event picture and a picture from a very different book. Ask 'what happened in our story?'", exemplar: "Picks the event picture.", criteria: ["Independent: correct on 2 of 3 stories with no cue.", "Prompted: after the adult re-opens the page with the event.", "Listening comprehension only."] },
    on_level: { prompt: "After a short familiar story, offer two pictures (one event from the story, one from another book). Ask 'what happened?'", exemplar: "Selects the picture of a story event.", criteria: ["Independent: correct on 2 of 3 stories, no cue.", "Prompted: after re-opening the page.", "Not independent reading."] },
    harder: { prompt: "After a story, offer two pictures from the SAME book, one event that happened and one that did not. Ask 'what happened?'", exemplar: "Chooses the event that occurred.", criteria: ["Independent: correct on 2 of 3 stories with no cue.", "Prompted: after re-opening the page.", "Same-book distractor is the difficulty."] },
  },
  "pick-topic-book": {
    easier: { prompt: "Two information books with very different cover photos (dog, truck). Say 'find the dog book'.", exemplar: "Picks up or points to the dog book.", criteria: ["Independent: 3 of 4 correct with no cue.", "Prompted: after the adult taps each cover and names it.", "Reaching counts."] },
    on_level: { prompt: "Two information books with clear cover photos. Name a topic and wait.", exemplar: "Points to or picks up the book about the topic.", criteria: ["Independent: 3 of 4 correct, no cue.", "Prompted: after each cover is tapped and named.", "Gaze counts."] },
    harder: { prompt: "Three information books with related topics (dogs, cats, horses). Name a topic and wait.", exemplar: "Picks the right animal book from three.", criteria: ["Independent: 3 of 4 correct with no cue.", "Prompted: after covers are named.", "Related topics are the difficulty."] },
  },
  "match-photo-to-object": {
    easier: { prompt: "An information book photo of a cup with the real cup and one very different object on the table. Say 'find it'.", exemplar: "Picks the cup.", criteria: ["Independent: 3 of 4 matches with no cue.", "Prompted: after the adult holds the book beside the objects.", "Hand guided to the object is partner-assisted."] },
    on_level: { prompt: "A photo in an information book and 2 to 3 real objects (or body parts). Say 'find it'.", exemplar: "Picks the matching object or touches the matching body part.", criteria: ["Independent: 3 of 4 correct, no cue.", "Prompted: after the book is held beside the objects.", "Touching a body part counts."] },
    harder: { prompt: "A photo and three similar objects (three different cups). Say 'find the same one'.", exemplar: "Picks the cup that matches the photo in colour and shape.", criteria: ["Independent: 3 of 4 correct with no cue.", "Prompted: after the book is held beside the objects.", "Similar distractors are the difficulty."] },
  },
  "answer-by-pointing": {
    easier: { prompt: "After one page of an information book, ask a 'which one' question with two pictures on the page.", exemplar: "Points to the answering picture.", criteria: ["Independent: 3 of 4 answered with no cue.", "Prompted: after the adult rereads the sentence.", "Listening comprehension only."] },
    on_level: { prompt: "After a page is read aloud, ask one simple question ('Which one is the baby?') and wait.", exemplar: "Points to or looks at the answering picture.", criteria: ["Independent: 3 of 4 questions answered, no cue.", "Prompted: after the sentence is reread.", "No decoding is inferred."] },
    harder: { prompt: "After two pages are read, ask a question whose answer is on the previous page.", exemplar: "Turns back or points to the earlier page's picture.", criteria: ["Independent: 3 of 4 answered with no cue.", "Prompted: after the adult rereads.", "Recall across pages is the difficulty."] },
  },
};
