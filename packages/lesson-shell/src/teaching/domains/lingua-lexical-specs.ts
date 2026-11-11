import type { LinguaExample, LinguaSpec } from "./lingua-specs.js";
import type { LexicalEvidence, LexicalMisconception, LexicalReferent, LexicalSource } from "./lingua-lexical-engine.js";

type Referent = [meaning: string, glyph: string, description: string, category: string, quantity?: number];
function phase(id: string, word: string, context: string, prompt: string, good: Referent, bad: Referent, kind: LexicalEvidence["kind"], span: string, reason: string, misconception: LexicalMisconception, family: LexicalSource["family"] = [], medium: LexicalSource["medium"] = "written"): LinguaExample {
  const referent = ([meaning, glyph, description, category, quantity]: Referent, id: string): LexicalReferent => ({ id, meaning, glyph, description, category, quantity: quantity ?? null });
  const lexical: LexicalSource = {
    id, word, context, medium,
    referents: [referent(good, "intended"), referent(bad, "alternative")],
    target: "intended",
    evidence: [
      { kind, span, language: kind === "picture" || kind === "quantity" ? "en" : "es", explanation: reason, referent: "intended", relation: "supports", cognateStatus: kind === "cognate" && misconception !== "false_cognate" ? "true_cognate" : "not_applicable" },
      { kind, span: bad[0], language: "en", explanation: `The alternative “${bad[0]}” does not preserve the meaning established by this example. ${reason}`, referent: "alternative", relation: "lookalike_only", cognateStatus: misconception === "false_cognate" ? "false_friend" : "not_applicable" },
    ], requiredEvidence: [0], family,
  };
  return {
    lexical, prompt, register: "not_applicable", lines: [{ speaker: medium === "transcript" ? "Fictional transcript" : "Fictional word card", text: context, purpose: prompt }],
    options: [{ message: bad[0], detail: "lexical", value: "referent", evidence: 0, lexicalChoice: { referent: "alternative", evidence: [1] } }, { message: good[0], detail: "lexical", value: "referent", evidence: 0, lexicalChoice: { referent: "intended", evidence: [0] } }],
    goal: { detail: "lexical", value: "referent" }, misconceptions: { 0: misconception }, explanation: reason,
  };
}
export const LINGUA_LEXICAL_SPECS: Readonly<Record<string, LinguaSpec>> = {
  "actfl.world-languages.2.communication": {
    kind: "lingua_lexical_map", construct: "Match familiar written animal words to their referents",
    demo: phase("read-cat", "el gato", "El gato juega con una pelota.", "Which picture does this Spanish animal label name?",
      ["the cat", "🐱", "A cat with pointed ears and whiskers.", "animal"], ["the dog", "🐶", "A dog with floppy ears.", "animal"], "picture", "A cat with pointed ears and whiskers.", "El gato names the cat. Use the whiskers and pointed ears on this pretend card, not just the first letter of a label.", "sound_or_spelling_alike"),
    guided: phase("read-cow", "la vaca", "La vaca está en el campo.", "Match the new written animal label to its picture.",
      ["the cow", "🐄", "A cow standing in a field.", "animal"], ["the horse", "🐎", "A horse standing in a field.", "animal"], "picture", "A cow standing in a field.", "La vaca names the cow. A horse can also stand in a field, but that is a different animal and a different word.", "sound_or_spelling_alike"),
    fresh: phase("read-duck", "el pato", "El pato nada en el estanque.", "Which picture matches this new Spanish word?",
      ["the duck", "🦆", "A duck with a broad bill swimming in a pond.", "animal"], ["the cat", "🐱", "A cat beside a pond.", "animal"], "picture", "A duck with a broad bill swimming in a pond.", "El pato names the duck. Pato and gato have some similar letters, but they name different animals.", "sound_or_spelling_alike"),
    // The same operation with no cat in it, for a lesson that scores "el
    // gato" (lingua.cat-drinks-milk.v1): a different label is modelled, and
    // no card, option or explanation names the cat.
    parallels: [{
      demo: phase("read-fish", "el pez", "El pez nada en el río.", "Which picture does this Spanish animal label name?",
        ["the fish", "🐟", "A fish with fins and a tail in a river.", "animal"], ["the bird", "🐦", "A bird with wings on a branch.", "animal"], "picture", "A fish with fins and a tail in a river.", "El pez names the fish. Use the fins and the water on this pretend card, not just the first letter of a label.", "sound_or_spelling_alike"),
      guided: phase("read-cow", "la vaca", "La vaca está en el campo.", "Match the new written animal label to its picture.",
        ["the cow", "🐄", "A cow standing in a field.", "animal"], ["the horse", "🐎", "A horse standing in a field.", "animal"], "picture", "A cow standing in a field.", "La vaca names the cow. A horse can also stand in a field, but that is a different animal and a different word.", "sound_or_spelling_alike"),
      fresh: phase("read-duck-hen", "el pato", "El pato nada en el estanque.", "Which picture matches this new Spanish word?",
        ["the duck", "🦆", "A duck with a broad bill swimming in a pond.", "animal"], ["the hen", "🐔", "A hen standing beside a pond.", "animal"], "picture", "A duck with a broad bill swimming in a pond.", "El pato names the duck. A hen is also a bird, but it has a different name and does not swim in the pond.", "sound_or_spelling_alike"),
    }],
  },
  "aivo.world-languages.1.label-picture-words": {
    kind: "lingua_lexical_map", construct: "Link a written Spanish picture label to an object",
    demo: phase("label-sun", "el sol", "El sol brilla.", "Find the picture you could label with this word.",
      ["the sun", "☀️", "A bright round sun with rays.", "sky"], ["the moon", "🌙", "A crescent moon.", "sky"], "picture", "A bright round sun with rays.", "El sol is the sun. The card with rays fits this label; the moon has another name.", "sound_or_spelling_alike"),
    guided: phase("label-flower", "la flor", "La flor es amarilla.", "Which picture goes with the flower label?",
      ["the flower", "🌼", "A yellow flower with petals.", "plant"], ["the floor", "⬜", "A flat tiled floor, not a plant.", "building part"], "picture", "A yellow flower with petals.", "La flor means the flower. Flor looks a little like the English word floor, but the petal picture shows a flower.", "sound_or_spelling_alike"),
    fresh: phase("label-tree", "el árbol", "El árbol tiene hojas verdes.", "Choose the picture for the new label.",
      ["the tree", "🌳", "A tree with a trunk and green leaves.", "plant"], ["the chair", "🪑", "A wooden chair with a seat and back.", "furniture"], "picture", "A tree with a trunk and green leaves.", "El árbol names the tree. Both cards may suggest wood, but only the tree has a living trunk and leaves in this scene.", "wrong_category"),
  },
  "aivo.world-languages.1.match-written-words": {
    kind: "lingua_lexical_map", construct: "Read an isolated familiar word and find its object",
    demo: phase("match-book", "el libro", "El libro está abierto.", "Which object matches the written word?",
      ["the book", "📖", "An open book with pages.", "school object"], ["the pencil", "✏️", "One pencil for writing.", "school object"], "picture", "An open book with pages.", "El libro is the book. Look for pages, not a tool for writing on them.", "sound_or_spelling_alike"),
    guided: phase("match-ball", "la pelota", "La pelota rueda.", "Read the label and choose its object.",
      ["the ball", "⚽", "A round ball that can roll.", "play object"], ["the teddy bear", "🧸", "A teddy bear with round ears.", "play object"], "picture", "A round ball that can roll.", "La pelota means the ball. The round rolling object fits; being a toy is not enough to make the teddy bear match.", "wrong_category"),
    fresh: phase("match-shoe", "el zapato", "El zapato está junto a la puerta.", "Match this label to something you wear on a foot.",
      ["the shoe", "👞", "One shoe for a foot.", "clothing"], ["the hat", "🎩", "One hat for a head.", "clothing"], "picture", "One shoe for a foot.", "El zapato names the shoe. A hat is clothing too, but it goes on a different part of the body.", "wrong_category"),
  },
  "aivo.world-languages.1.name-show-tell": {
    kind: "lingua_lexical_map", construct: "Name two show-and-tell objects with a written equivalent; no speech is observed",
    demo: phase("show-pencil-notebook", "el lápiz y el cuaderno", "En la mesa hay un lápiz y un cuaderno.", "Choose the pair named by these written Spanish words; pointing or reading is enough.",
      ["the pencil and the notebook", "✏️ 📓", "A pencil beside a closed notebook.", "school objects"], ["the pencil and the ruler", "✏️ 📏", "A pencil beside a ruler.", "school objects"], "picture", "A pencil beside a closed notebook.", "El lápiz y el cuaderno names both the pencil and the notebook. Matching only the pencil leaves the second object unnamed. No speaking is required.", "ignores_context_clue"),
    guided: phase("show-bear-car", "el oso y el coche", "Traigo un oso de juguete y un coche pequeño.", "Find both named show-and-tell toys.",
      ["the bear and the car", "🧸 🚗", "A toy bear beside a small car.", "toys"], ["the bear and the boat", "🧸 ⛵", "A toy bear beside a small boat.", "toys"], "picture", "A toy bear beside a small car.", "El oso y el coche names the bear and the car on this card. Coche is the car word used in this example; other Spanish varieties also use other words for cars.", "ignores_context_clue"),
    fresh: phase("show-shell-stone", "la concha y la piedra", "Muestro una concha y una piedra lisa.", "Which pair could you show for these labels?",
      ["the shell and the stone", "🐚 🪨", "A seashell beside a smooth stone.", "found objects"], ["the shell and the leaf", "🐚 🍃", "A seashell beside a green leaf.", "found objects"], "picture", "A seashell beside a smooth stone.", "La concha y la piedra names a shell and a stone. A leaf is another found object, but it is not the second word here. A tap does not show that anyone spoke.", "ignores_context_clue"),
  },
  "aivo.world-languages.1.number-words-math": {
    kind: "lingua_lexical_map", construct: "Connect Spanish number phrases to counted quantities",
    demo: phase("number-three", "tres lápices", "Hay tres lápices en la caja.", "Count the objects and match the Spanish number phrase.",
      ["three pencils", "✏️ ✏️ ✏️", "Three pencils, counted one, two, three.", "school objects", 3], ["two pencils", "✏️ ✏️", "Two pencils, counted one, two.", "school objects", 2], "quantity", "Three pencils, counted one, two, three.", "Tres means three. Count each pencil once; the card with only two pencils is one short.", "quantity_mismatch"),
    guided: phase("number-four", "cuatro estrellas", "Dibujo cuatro estrellas.", "Choose the quantity named by the new number word.",
      ["four stars", "⭐ ⭐ ⭐ ⭐", "Four separate star shapes.", "shapes", 4], ["five stars", "⭐ ⭐ ⭐ ⭐ ⭐", "Five separate star shapes.", "shapes", 5], "quantity", "Four separate star shapes.", "Cuatro means four. The five-star card has one more star than the phrase asks for.", "quantity_mismatch"),
    fresh: phase("number-five", "cinco botones", "Cuento cinco botones.", "Match this number phrase without guessing from the object type.",
      ["five buttons", "🔘 🔘 🔘 🔘 🔘", "Five round buttons in a row.", "small objects", 5], ["four buttons", "🔘 🔘 🔘 🔘", "Four round buttons in a row.", "small objects", 4], "quantity", "Five round buttons in a row.", "Cinco means five. Both cards have buttons; only the five-button card has the matching quantity.", "quantity_mismatch"),
  },
  "aivo.world-languages.1.recognize-name-labels": {
    kind: "lingua_lexical_map", construct: "Recognize fictional names and classroom labels without collecting a learner's name",
    demo: phase("name-luna", "Luna", "La tarjeta de Luna está junto a su mochila.", "Find the pretend name card matching the written name exactly.",
      ["Luna's name card", "🏷️", "A pretend name card printed Luna.", "name label"], ["Lina's name card", "🏷️", "A pretend name card printed Lina.", "name label"], "picture", "A pretend name card printed Luna.", "This fictional name is Luna, with u. Lina is another name, not the same card. We do not need your real name.", "sound_or_spelling_alike"),
    guided: phase("name-door", "la puerta", "La etiqueta está en la puerta.", "Match the classroom label to the right part of the room.",
      ["the door", "🚪", "A classroom door that opens into the hallway.", "room part"], ["the window", "🪟", "A classroom window with glass panes.", "room part"], "picture", "A classroom door that opens into the hallway.", "La puerta is the door label. A window is another room part, but it is not where this label belongs.", "wrong_category"),
    fresh: phase("name-inés", "Inés", "Inés deja su tarjeta sobre la mesa.", "Which fictional name card keeps all the letters and the accent?",
      ["Inés's name card", "🏷️", "A pretend name card printed Inés, including é.", "name label"], ["Iris's name card", "🏷️", "A pretend name card printed Iris.", "name label"], "picture", "A pretend name card printed Inés, including é.", "The card says Inés, including the accent on é. Iris is a different fictional name; similar length does not make two names identical.", "sound_or_spelling_alike"),
  },
  "aivo.world-languages.1.sort-cognate-pairs": {
    kind: "lingua_lexical_map", construct: "Compare simple cognate meanings and an age-appropriate false friend",
    demo: phase("cognate-animal", "el animal", "El animal vive en el bosque.", "Which English meaning goes with this familiar-looking Spanish word?",
      ["the animal", "🦊", "An animal, shown as a fox.", "living thing"], ["the meal", "🍽️", "A meal on a plate.", "food"], "cognate", "animal", "Spanish animal and English animal share a meaning as well as a spelling. That makes this pair useful; similar letters alone would not be enough.", "sound_or_spelling_alike"),
    guided: phase("cognate-music", "la música", "La música suena en la clase.", "Match the Spanish and English words by meaning, not only by letters.",
      ["the music", "🎵", "Music represented by musical notes.", "sound"], ["the museum", "🏛️", "A building displaying objects.", "place"], "cognate", "música", "Música and music share the music meaning. Museum starts with similar letters but names a place, not the sound in this sentence.", "sound_or_spelling_alike"),
    fresh: phase("cognate-soup", "la sopa", "La sopa está en un cuenco. La comemos con una cuchara.", "Check the meaning of this look-alike word before making a pair.",
      ["the soup", "🥣", "Soup in a bowl with a spoon.", "food"], ["the soap", "🧼", "A bar of soap for washing.", "washing item"], "cognate", "sopa", "Sopa means soup, not soap. This is a false-friend trap: a word can look familiar and still have a different meaning. The bowl and spoon support soup.", "false_cognate"),
  },
  "aivo.world-languages.3.cognates-text-gist": {
    kind: "lingua_lexical_map", construct: "Use cognate words and the surrounding text to infer a topic",
    demo: phase("gist-planet", "los planetas", "Los planetas giran alrededor del Sol. Observamos Marte con un telescopio.", "Use the cognate and the text to choose the topic, not a similar-looking word.",
      ["planets in space", "🪐", "Planets around a star in a fictional space diagram.", "space topic"], ["plants in a garden", "🌱", "Small plants growing in garden soil.", "garden topic"], "cognate", "planetas", "Planetas and planets share a meaning. Marte, Sol and telescopio support a space topic. Plants resembles part of the word, but it does not fit this text.", "sound_or_spelling_alike"),
    guided: phase("gist-hospital", "el hospital", "En el hospital, una doctora ayuda a los pacientes. Hay una ambulancia en la entrada.", "Choose the topic supported by the cognate and the other details.",
      ["care at a hospital", "🏥", "A hospital building with an ambulance outside.", "health-care place"], ["a holiday hotel", "🏨", "A hotel with guest rooms.", "travel place"], "cognate", "hospital", "Hospital is a Spanish-English cognate. Doctora, pacientes and ambulancia support the hospital topic; a hotel is a different kind of building.", "ignores_context_clue"),
    fresh: phase("gist-bookshop", "la librería", "En la librería compramos novelas. Pagamos los libros en la caja.", "Do not let a false friend override the shopping details.",
      ["buying books at a bookshop", "📚 🛍️", "Books for sale beside a checkout counter.", "shop"], ["borrowing books at a library", "📚 🏛️", "Books on a public lending library shelf.", "library"], "cognate", "librería", "Librería means bookshop, not library. Compramos, pagamos and caja describe buying books. A library is a biblioteca; a familiar-looking word is not evidence of the same meaning.", "false_cognate"),
  },
  "aivo.world-languages.3.sort-words-categories": {
    kind: "lingua_lexical_map", construct: "Sort named vocabulary into meaning-based categories using a full written equivalent",
    demo: phase("category-fruit", "la pera", "La pera es una fruta que podemos comer.", "Which meaning-based group should receive this word?",
      ["fruit", "🍐", "A pear grouped with edible fruit.", "fruit"], ["school tools", "📏", "A ruler grouped with classroom tools.", "school tools"], "category", "una fruta", "Pera names a pear, so it belongs with fruit. Sort by meaning rather than by whether a word sounds like another label.", "wrong_category", [], "transcript"),
    guided: phase("category-clothes", "la bufanda", "La bufanda se lleva alrededor del cuello para abrigarse.", "Sort the named item by what it is used for.",
      ["clothing", "🧣", "A scarf worn around the neck.", "clothing"], ["food", "🥗", "A bowl of food to eat.", "food"], "category", "se lleva alrededor del cuello", "Bufanda names a scarf. Wearing it around the neck makes the clothing category fit; it is not something to eat.", "wrong_category", [], "transcript"),
    fresh: phase("category-transport", "el tren", "El tren lleva pasajeros por las vías.", "Choose the category supported by the named object's purpose.",
      ["transport", "🚆", "A train carrying passengers on tracks.", "transport"], ["animals", "🐘", "An elephant grouped with animals.", "animals"], "category", "lleva pasajeros por las vías", "Tren names a train. Carrying passengers along tracks places it with transport, not animals. The full written sentence replaces any need for audio.", "wrong_category", [], "transcript"),
  },
  "aivo.world-languages.4.find-borrowed-words": {
    kind: "lingua_lexical_map", construct: "Notice adapted loanwords and their meanings in fictional contexts",
    demo: phase("borrow-football", "el fútbol", "Jugamos al fútbol con un balón y dos porterías.", "Link this adapted Spanish loanword to its meaning and written accent.",
      ["association football (soccer)", "⚽", "A round football used with two goals.", "sport"], ["American football", "🏈", "An oval ball for American football.", "sport"], "spelling", "fútbol", "Fútbol is adapted from English football and is written with ú in this form. The balón and porterías describe association football, not American football. A borrowing still needs its context.", "ignores_context_clue"),
    guided: phase("borrow-baseball", "el béisbol", "En el béisbol usamos un bate y una pelota pequeña.", "Match the adapted word to the sport shown by its equipment.",
      ["baseball", "⚾", "A small baseball beside a bat.", "sport"], ["basketball", "🏀", "A large basketball beside a hoop.", "sport"], "spelling", "béisbol", "Béisbol is adapted from English baseball; this Spanish spelling includes éi. The bat and small ball support baseball, not basketball.", "sound_or_spelling_alike"),
    fresh: phase("borrow-sandwich", "el sándwich", "Pongo queso entre dos rebanadas de pan para hacer un sándwich.", "Use the sentence to connect this loanword with the food it names.",
      ["a sandwich", "🥪", "Cheese between two slices of bread.", "food"], ["a sandcastle", "🏖️", "A small castle made of sand at the beach.", "beach object"], "spelling", "sándwich", "Sándwich comes from English sandwich and keeps a written accent in this Spanish spelling. Two slices of bread with cheese establish the food meaning; the first letters do not make it a sandcastle.", "sound_or_spelling_alike"),
  },
  "aivo.world-languages.5.guess-words-context": {
    kind: "lingua_lexical_map", construct: "Test a possible word meaning against precise sentence clues",
    demo: phase("context-bench", "el banco", "Después de caminar, nos sentamos en el banco de madera del parque.", "Which meaning of this word fits this particular sentence?",
      ["a bench", "🪑", "A wooden park bench for sitting.", "seat"], ["a financial bank", "🏦", "A bank building where people manage money.", "financial place"], "context", "nos sentamos", "Banco can name a bank or a bench. Nos sentamos and de madera in a park select the seat meaning here. One familiar translation is not right in every context.", "ignores_context_clue"),
    guided: phase("context-rope", "la cuerda", "Atamos la caja con una cuerda larga para que no se abra.", "Use what the object does in the sentence to infer its meaning.",
      ["a rope", "🪢", "A long rope tied around a box.", "fastening material"], ["a musical chord", "🎶", "Several musical notes sounded together.", "musical sound"], "context", "Atamos la caja", "Atamos la caja shows that cuerda is a rope used for tying here. Cuerda has other uses, but similar sound to English chord does not explain this box.", "ignores_context_clue"),
    fresh: phase("context-pregnant", "embarazada", "En este cuento, la tía está embarazada y espera un bebé.", "Check the sentence before accepting a familiar-looking English word.",
      ["pregnant; expecting a baby", "🤰", "A fictional adult expecting a baby.", "condition in a fictional story"], ["embarrassed; feeling awkward", "😳", "A fictional person blushing after an awkward moment.", "feeling"], "context", "espera un bebé", "Embarazada means pregnant in this sentence, not embarrassed. Espera un bebé supplies the confirming clue. This fictional family sentence does not ask about anyone's personal health.", "false_cognate"),
  },
  "aivo.world-languages.7.infer-video-words": {
    kind: "lingua_lexical_map", construct: "Infer vocabulary from fictional narrated scenes with complete transcript and visual-description equivalents",
    demo: phase("transcript-watering", "la regadera", "Narradora: Lleno la regadera de agua. Inclino el recipiente y riego las plantas.", "Use the transcript and pictured action to infer the object; no video playback is needed.",
      ["a watering can", "🚿 🪴", "A handled watering can tilts, pouring water onto a plant; symbols stand for the action.", "garden tool"], ["a drinking glass", "🥛", "A small glass standing on a table, not being poured onto plants.", "tableware"], "context", "riego las plantas", "Filling a handled container and watering plants supports watering can for regadera. The water alone does not establish drinking glass. This is an authored transcript, not a real recording.", "ignores_context_clue", [], "transcript"),
    guided: phase("transcript-strainer", "el colador", "Narrador: Pongo la pasta en el colador. El agua sale por los agujeros y la pasta se queda dentro.", "Infer the kitchen tool from what the transcript says it does.",
      ["a strainer", "🍝", "Pasta sits in a perforated strainer while water drains through its holes.", "kitchen tool"], ["a closed cooking pot", "🍲", "A solid cooking pot holds water without draining it through holes.", "kitchen tool"], "context", "El agua sale por los agujeros", "Water draining through holes while pasta stays inside identifies a strainer. A solid pot does not perform that action. The description supplies all visual information needed for this inference.", "ignores_context_clue", [], "transcript"),
    fresh: phase("transcript-brush", "la brocha", "Narradora: Mojo la brocha en pintura azul y la paso por la pared. Sus cerdas dejan una franja de color.", "Link the new word to the tool that fits both the material and action.",
      ["a paintbrush", "🖌️", "A broad bristled paintbrush leaves a blue stripe on a wall.", "painting tool"], ["a toothbrush", "🪥", "A small toothbrush beside toothpaste.", "washing tool"], "context", "pintura azul", "Paint, a wall and bristles leaving color support a paintbrush for brocha. A toothbrush also has bristles, but it does not fit this painting scene. Audio is not needed.", "ignores_context_clue", [], "transcript"),
  },
  "aivo.world-languages.7.infer-word-families": {
    kind: "lingua_lexical_map", construct: "Use shared word parts and context without confusing a product, place and worker",
    demo: phase("family-bakery", "la panadería", "Compramos pan en la panadería del barrio.", "Use the family and sentence to distinguish the place from the worker.",
      ["the bakery", "🏪 🍞", "A shop selling bread.", "place"], ["the baker", "🧑‍🍳", "A person who makes or sells bread.", "person"], "morpheme", "panadería", "Pan links this family to bread. Here panadería names the place where bread is sold, not the panadero who works there. Shared roots suggest a meaning area; they do not make all family members interchangeable.", "word_family_mismatch", [{ word: "el pan", meaning: "bread" }, { word: "la panadería", meaning: "the bakery" }, { word: "el panadero", meaning: "the baker" }]),
    guided: phase("family-fruit-seller", "el frutero", "El frutero vende peras y naranjas en su tienda.", "Use the family plus the selling action to identify the person in this sentence.",
      ["the fruit seller", "🧑 🍐", "A person selling pears and oranges at a shop.", "person"], ["the fruit shop", "🏪 🍊", "A shop where fruit is sold.", "place"], "morpheme", "frutero", "Fruta links the family to fruit. Vende and su tienda show a fruit seller here. Frutero can also name a fruit bowl in another context, so the ending alone does not settle every meaning.", "word_family_mismatch", [{ word: "la fruta", meaning: "fruit" }, { word: "la frutería", meaning: "the fruit shop" }, { word: "el frutero", meaning: "the fruit seller in this sentence; also a fruit bowl in other contexts" }]),
    fresh: phase("family-shoe-shop", "la zapatería", "La zapatería abre a las nueve y vende zapatos.", "Test the new family member against what opens and sells shoes.",
      ["the shoe shop", "🏪 👞", "A shop with shoes for sale.", "place"], ["the shoemaker", "🧑 🔨", "A person making or repairing shoes.", "person"], "morpheme", "zapatería", "Zapato links this family to shoes. Zapatería names the shop in this sentence; zapatero names a shoemaker. This family pattern is useful evidence, not a rule that every word ending the same way has the same role.", "word_family_mismatch", [{ word: "el zapato", meaning: "the shoe" }, { word: "la zapatería", meaning: "the shoe shop" }, { word: "el zapatero", meaning: "the shoemaker" }]),
  },
  "aivo.world-languages.9.loanword-conventions": {
    kind: "lingua_lexical_map", construct: "Link borrowed vocabulary to meaning and the reviewed Spanish spelling used in its context",
    demo: phase("loan-wifi", "el wifi", "El wifi permite conectar la tableta a la red sin cables.", "Identify the borrowed network term and its Spanish written convention in this label.",
      ["a wireless network connection", "📶", "A tablet connecting to a network without a cable.", "network technology"], ["a wired cable", "🔌", "A physical cable plugged into a device.", "hardware"], "spelling", "wifi", "This Spanish common-noun label uses lowercase wifi, without the hyphen in the English Wi-Fi form. Sin cables supports wireless networking. This scene uses el wifi; la wifi is also used, so the article is not a universal correctness test.", "ignores_context_clue"),
    guided: phase("loan-scanner", "el escáner", "Paso la página por el escáner para obtener una copia digital.", "Match the adapted spelling and the device's action, not just a similar sound.",
      ["a scanner", "📄 💻", "A device converting a paper page into a digital image.", "digital device"], ["a staircase", "🪜", "Steps used to move between levels.", "building feature"], "spelling", "escáner", "Escáner is adapted from English scanner, with initial e and an accent on á in this Spanish form. The digital-copy action establishes the device meaning; resemblance to another word does not.", "sound_or_spelling_alike"),
    fresh: phase("loan-leader", "el líder", "El líder del equipo coordina las tareas y escucha las propuestas.", "Use the borrowed word's role and written accent to choose its meaning.",
      ["the leader", "🧑 📋", "A fictional team member coordinating tasks and listening to ideas.", "team role"], ["the reader", "🧑 📖", "A person reading a book.", "activity role"], "spelling", "líder", "Líder is adapted from English leader and is written with í in this Spanish form. Coordinating the team supports leader, not reader. A similar sound is not enough to assign the role.", "sound_or_spelling_alike"),
  },
  "aivo.world-languages.k.count-colors-crossover": {
    kind: "lingua_lexical_map", construct: "Match both a Spanish number word and a color word to described shapes",
    demo: phase("color-two-red", "dos círculos rojos", "Veo dos círculos rojos.", "Find the card with the named number and color.",
      ["two red circles", "🔴 🔴", "Two red circles, one beside the other.", "red shapes", 2], ["three red circles", "🔴 🔴 🔴", "Three red circles in a row.", "red shapes", 3], "quantity", "Two red circles, one beside the other.", "Dos means two, and rojos tells us red. The three-circle card has the right color but too many circles.", "quantity_mismatch"),
    guided: phase("color-three-blue", "tres cuadrados azules", "Veo tres cuadrados azules.", "Match both parts of this new number-and-color phrase.",
      ["three blue squares", "🟦 🟦 🟦", "Three blue squares in a row.", "blue shapes", 3], ["three yellow squares", "🟨 🟨 🟨", "Three yellow squares in a row.", "yellow shapes", 3], "quantity", "Three blue squares in a row.", "Tres means three. Azules tells us blue. Counting three is not enough if the squares are yellow instead of blue.", "ignores_context_clue"),
    fresh: phase("color-one-green", "un triángulo verde", "Veo un triángulo verde.", "Use the text description as well as the shape symbol.",
      ["one green triangle", "△", "One triangle colored green in this pretend card; the outline symbol alone does not show color.", "green shapes", 1], ["two green triangles", "△ △", "Two triangles colored green in this pretend card.", "green shapes", 2], "quantity", "One triangle colored green in this pretend card; the outline symbol alone does not show color.", "Un means one, and verde tells us green. The text describes the color because the triangle outline does not. Choose one triangle, not two.", "quantity_mismatch"),
  },
  "aivo.world-languages.k.point-named-pictures": {
    kind: "lingua_lexical_map", construct: "Point or tap to match a named object using a complete written equivalent",
    demo: phase("point-apple", "la manzana", "Mira la manzana.", "Find the named fruit; you do not need to say the word.",
      ["the apple", "🍎", "One red apple with a leaf.", "fruit"], ["the banana", "🍌", "One yellow banana.", "fruit"], "picture", "One red apple with a leaf.", "La manzana names the apple. The banana is fruit too, but it has another name. Reading and tapping are enough.", "wrong_category", [], "transcript"),
    guided: phase("point-hand", "la mano", "Muestra la mano en la tarjeta.", "Choose the picture named in this written direction.",
      ["the hand", "✋", "An open hand with five fingers.", "body part"], ["the foot", "🦶", "One foot with toes.", "body part"], "picture", "An open hand with five fingers.", "La mano names the hand. Both cards show body parts, but the fingers identify the hand. No physical gesture or audio is required.", "wrong_category", [], "transcript"),
    fresh: phase("point-house", "la casa", "Señala la casa en el dibujo.", "Find this new named picture by reading the direction.",
      ["the house", "🏠", "A house with a roof, door and windows.", "building"], ["the bed", "🛏️", "A bed with a pillow and blanket.", "furniture"], "picture", "A house with a roof, door and windows.", "La casa names the house, not an object inside it. A tap on the word choice is a picture match, not observed speech.", "wrong_category", [], "transcript"),
  },
};
/** Every authored lexical example by id: each spec's primary set, then its parallels. */
export function lexicalExample(id: string): LinguaExample | undefined {
  return Object.values(LINGUA_LEXICAL_SPECS)
    .flatMap(s => [s.demo, s.guided, s.fresh, ...(s.parallels ?? []).flatMap(p => [p.demo, p.guided, p.fresh])])
    .find(e => e.lexical?.id === id);
}
