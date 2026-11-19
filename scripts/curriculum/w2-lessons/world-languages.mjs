/**
 * Wave 2 lesson sources — World Languages (Spanish Exposure), Grades 3–5
 * (k12w2-world-languages-k-8, Lingua).
 *
 * Covers all 45 Grade 3, Grade 4, and Grade 5 skills in the Wave 2 manifest
 * for shard `world-languages`. Lessons offer age-respectful, culturally
 * attributed Spanish exposure (everyday dialogues, school and community
 * vocabulary, dates and seasons, likes and dislikes, descriptions, scripts,
 * and community traditions) honoring voice, sign, word tiles, keyboard,
 * switch scan, and AAC responses without timed pressure or certified
 * proficiency claims.
 */
export const lessons = {
  // =========================================================================
  // GRADE 3 (15 skills)
  // =========================================================================

  "aivo.world-languages.3.cognates-text-gist": {
    materials:
      "illustrated Spanish mini-posters, two-color highlighters, cognate detective reference strips, and AAC topic tiles",
    stimulus:
      "Illustrated Poster — 'Concierto en el Parque Central': Picture of children playing violins and guitars under trees. Text: '¡Música en el parque! Sábado por la tarde. Escucha la guitarra, el piano y el violín. Entrada gratis para la familia. También hay sopa caliente y agua de limón.'",
    teach:
      "When you open an illustrated Spanish page, you do not need to translate every word to figure out its topic. Start by scanning for cognates — Spanish words whose spelling and meaning closely match English words — and check them against the illustration. On our poster, música (music), parque (park), guitarra (guitar), piano, violín, and familia (family) all point straight to an outdoor family concert. Always double-check look-alike words against context: sopa looks a little like soap, yet 'sopa caliente' beside 'agua de limón' is hot soup, not soap! Combining two verified cognates with the artwork gives you a reliable topic.",
    guided: {
      prompt:
        "Look at the poster 'Concierto en el Parque Central' and its clues música, guitarra, and familia. What is this illustrated page mostly about?",
      choices: [
        "A free outdoor family music concert in the park",
        "A soap-making workshop inside a school gym",
        "A swimming race at an indoor neighborhood pool",
      ],
      correct: 0,
      hint: "Pair the illustration of instruments under trees with the cognates música, parque, and guitarra.",
    },
    practice: {
      prompt:
        "Another illustrated page shows a spacecraft beside the Spanish lines: 'Los planetas del sistema solar. Marte es rojo. El telescopio observa las estrellas.' Which two cognates confirm the topic is space science?",
      choices: [
        "rojo and estrellas",
        "planetas and telescopio",
        "sopa and parque",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each Spanish word into whether it is a helpful true cognate with English or a tricky look-alike whose meaning differs.",
      pairs: [
        ["elefante (large gray animal)", "True cognate"],
        ["carpeta (folder, not carpet)", "Tricky look-alike"],
        ["concierto (musical show)", "True cognate"],
        ["librería (bookstore, not library)", "Tricky look-alike"],
      ],
    },
    check: {
      prompt:
        "A classmate reads 'También hay sopa caliente' on the concert poster and guesses the park is handing out warm soap. Which clue corrects that guess?",
      choices: [
        "Every Spanish word starting with s names a musical instrument",
        "The word caliente means cold water in English",
        "Sopa appears next to agua de limón as a refreshment, meaning hot soup",
      ],
      correct: 2,
    },
    reteach:
      "Let's practice our two-check topic routine with a fresh mini-card. Suppose a flyer shows lions and giraffes and reads: 'Visita el zoológico. Observa los animales: el elefante, la jirafa y el tigre.' Step one: underline two spellings that look like English words — animales and elefante. Step two: look at the picture to confirm both words fit the scene. If a word looks familiar, like carpeta (folder, not carpet), ask whether a rug belongs in a school backpack picture. Context plus two confirmed cognates keeps your topic choice accurate.",
    transfer: {
      setting: "at a bilingual museum exhibit",
      prompt:
        "At a science museum, a Spanish exhibit plaque shows fossils under glass with the heading 'Dinosaurios gigantes: fósiles y esqueletos del museo.' What does this display explain?",
      choices: [
        "Giant dinosaur fossils and skeletons on view",
        "Fresh recipes for baking bread at home",
        "Rules for borrowing bicycles after school",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "An illustrated Spanish flyer shows shelves of paperbacks with price tags and reads: 'Gran venta en la librería: novelas, cómics y mapas.' Which explanation uses cognates accurately without falling for a look-alike?",
      choices: [
        "It announces a library book return because librería means free library",
        "It advertises a bookstore sale featuring novels, comics, and maps",
        "It describes a map of farm animals because gran means barn",
      ],
      correct: 1,
      rubric: {
        what: "identified the topic of an illustrated Spanish text using two verified cognates while distinguishing a false look-alike",
        notYet:
          "Chooses a topic based on a single look-alike word without checking the illustration or surrounding Spanish clues.",
        partly:
          "Identifies the general topic from the picture and one cognate, then distinguishes the look-alike after a reminder to check context.",
        yes: "Selects the fitting topic for the illustrated Spanish text, cites two supporting cognates, and separates a misleading look-alike using context.",
      },
    },
  },

  "aivo.world-languages.3.compare-plural-politeness": {
    materials:
      "two-column English/Spanish comparison strips, color-coded suffix tiles (-s, -es), and formal/informal greeting cards",
    stimulus:
      "Language Comparison Chart — Plurals: (English) 'the book → the books' / 'the flower → the flowers' | (Spanish) 'el libro → los libros' / 'la flor → las flores'. Polite Address: (English) 'How are you?' (same 'you' for a friend or principal) | (Spanish) '¿Cómo estás?' (tú, informal with a friend) vs. '¿Cómo está usted?' (usted, respectful with an adult or elder).",
    teach:
      "Comparing Spanish and English side by side reveals neat patterns in how languages show more than one item or speak with respect. First, look at plurals: in English, 'the book' becomes 'the books' — only the noun adds -s while 'the' stays unchanged. In Spanish, BOTH the small article and the noun change: 'el libro' becomes 'los libros' (adding -s after a vowel) and 'la flor' becomes 'las flores' (adding -es after a consonant). Second, look at respectful address: English uses 'you' for everyone, whereas Spanish lets speakers choose 'tú' with classmates and 'usted' with a principal, elder, or adult neighbor.",
    guided: {
      prompt:
        "Compare 'the book → the books' with 'el libro → los libros' on our chart. What changes in Spanish that stays the same in English?",
      choices: [
        "Spanish removes the noun completely in plural phrases",
        "Spanish changes the word for 'the' from el to los along with adding -s to libro",
        "Spanish writes plural words from right to left across the card",
      ],
      correct: 1,
      hint: "Look closely at the word right before 'book' and 'libro' in both singular and plural lines.",
    },
    practice: {
      prompt:
        "The Spanish noun 'el papel' (the paper) ends in a consonant, just like 'la flor'. Which plural form follows the Spanish pattern shown on the chart?",
      choices: [
        "el papels",
        "la papeles",
        "los papeles",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each Spanish expression or plural pair to the language rule it demonstrates.",
      pairs: [
        ["la mesa → las mesas", "Article changes and noun adds -s after a vowel"],
        ["el árbol → los árboles", "Article changes and noun adds -es after a consonant"],
        ["¿Cómo estás? (to a classmate)", "Informal tú address with a peer"],
        ["¿Cómo está usted? (to the principal)", "Respectful usted address with an adult"],
      ],
    },
    check: {
      prompt:
        "You meet Señora Morales, your school's new librarian, in the hallway. Which Spanish greeting applies the respectful address comparison from our chart?",
      choices: [
        "Buenos días, Señora Morales. ¿Cómo está usted?",
        "Oye tú, ¿qué quieres hoy?",
        "Hola, amigo, pásame el lápiz.",
      ],
      correct: 0,
    },
    reteach:
      "Let's zoom in on one piece at a time with color tiles. Put a yellow tile under 'el' and a blue tile under 'libro'. When we have two books, BOTH tiles flip: yellow flips from 'el' to 'los', and blue adds '-s' to make 'libros'. If a Spanish word ends in a consonant like 'flor' or 'reloj', add '-es' so it is easy to pronounce: 'las flores', 'los relojes'. For politeness, picture two doorway signs: 'tú' for friends your age, and 'usted' plus 'por favor' or 'con permiso' when showing extra respect to an adult.",
    transfer: {
      setting: "at a neighborhood community center",
      prompt:
        "At a community garden, an older neighbor named Señor Díaz asks if you need extra flower pots. Which Spanish reply shows respectful address and a correct plural phrase?",
      choices: [
        "No, tú dame el macetas.",
        "Sí, gracias, usted es muy amable. Necesito dos macetas, por favor.",
        "Oye, pásame la flores ahora.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A partner writes 'el lápiz → el lápizs' and asks why English 'the pencil → the pencils' works differently. Which explanation accurately compares the two languages?",
      choices: [
        "English adds -es to every word while Spanish never changes nouns",
        "Spanish uses 'the' before plurals so only the first letter changes",
        "In Spanish both the article and noun change, and words ending in consonants take -es while English keeps 'the' unchanged",
      ],
      correct: 2,
      rubric: {
        what: "compared Spanish and English plural formation and polite address rules using concrete paired examples",
        notYet:
          "Copies an English rule directly into Spanish without marking the article change, -es consonant ending, or tú/usted distinction.",
        partly:
          "Marks either the plural suffix or the polite greeting accurately and identifies the second comparison point with one cue.",
        yes: "Accurately highlights changed parts in paired Spanish and English examples and explains both plural agreement and tú/usted politeness.",
      },
    },
  },

  "aivo.world-languages.3.decode-sound-symbol": {
    materials:
      "Spanish sound-symbol anchor cards (ll, ñ, j, h, qu, ch), syllable magnets, and read-aloud audio tiles",
    stimulus:
      "Spanish Sound-Symbol Guide: a=/ah/, e=/eh/, i=/ee/, o=/oh/, u=/oo/ · ll → /y/ (llave = key) · ñ → /ny/ (piña = pineapple) · j → breathy /h/ (jugo = juice) · h → silent (hoja = leaf) · qu (before e/i) → /k/ (queso = cheese).",
    teach:
      "Spanish spelling is wonderfully consistent once you learn a handful of key letter clues. Every Spanish vowel keeps one clear sound: a (/ah/), e (/eh/), i (/ee/), o (/oh/), u (/oo/). Several consonant symbols work differently from English: double 'll' makes a /y/ sound as in 'calle' (KAH-yeh), 'ñ' with its tilde makes /ny/ as in 'montaña' (mohn-TAH-nyah), 'j' sounds like a soft breathy /h/ as in 'jardín' (har-DEEN), initial 'h' is silent as in 'helado' (eh-LAH-doh), and 'qu' before e or i sounds like /k/ as in 'queso' (KEH-soh). Spotting those clues lets you decode brand-new Spanish words reliably.",
    guided: {
      prompt:
        "Look at the unfamiliar Spanish word 'lluvia' (rain) and check the Sound-Symbol Guide. How does the opening symbol 'll' sound?",
      choices: [
        "Like the /l/ in English lamp",
        "Like the /k/ in English kite",
        "Like the /y/ in English yellow (YOO-byah)",
      ],
      correct: 2,
      hint: "Find 'll' on the Spanish Sound-Symbol Guide and compare it with 'llave'.",
    },
    practice: {
      prompt:
        "You see the new Spanish word 'jirafa' on a zoo sign. Using Spanish sound-symbol rules for 'j' and pure vowels, which pronunciation guide matches 'jirafa'?",
      choices: [
        "hee-RAH-fah (breathy /h/ for j)",
        "jee-RAY-fuh (hard /j/ and long /a/)",
        "yee-RAH-fah (/y/ sound for j)",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each unfamiliar Spanish word to the key sound-symbol clue that helps you decode it.",
      pairs: [
        ["hoja (OH-hah, leaf)", "Silent h at the start of the word"],
        ["pañuelo (pah-NYWEH-loh, scarf)", "Tilde on ñ makes the /ny/ sound"],
        ["paquete (pah-KEH-teh, package)", "qu before e makes the /k/ sound"],
        ["estrella (ehs-TREH-yah, star)", "Double ll makes the /y/ sound"],
      ],
    },
    check: {
      prompt:
        "A student decodes the Spanish word 'hormiga' (ant) by pronouncing a strong /h/ at the front. Which rule from the guide fixes that reading?",
      choices: [
        "The letter h in Spanish always sounds like /k/",
        "The letter h is silent in Spanish, so hormiga begins with the vowel sound /o/ (ohr-MEE-gah)",
        "The letter h makes the same /ny/ sound as ñ",
      ],
      correct: 1,
    },
    reteach:
      "Let's decode slowly by splitting a new word into open syllables and circling one special symbol first. Take the word 'pequeño' (small): split it into pe - que - ño. Circle 'qu' — before e, 'qu' says /k/, never /kw/, so 'que' is KEH. Circle 'ñ' — the wave on top tells us /ny/, so 'ño' is NYOH. Blend all three parts smoothly: peh-KEH-nyoh. Marking the special symbol before you blend turns tricky spellings into predictable pieces.",
    transfer: {
      setting: "reading street signs on a class map",
      prompt:
        "On a map of a Spanish-speaking town, you spot 'Calle Hidalgo' and 'Parque Quetzal'. Which decoding choice applies both the silent-h and qu rules accurately?",
      choices: [
        "Say HEE-dahl-go with a loud /h/ and KWET-zahl with /kw/",
        "Say KAH-leh with /l/ and KET-zahl without checking double ll",
        "Say KAH-yeh ee-DAHL-goh (ll=/y/, silent h) and PAR-keh ket-SAHL (qu=/k/)",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two new Spanish words appear on nature cards: 'ardilla' (squirrel) and 'abeja' (bee). Which reading applies the sound-bearing symbols ll and j accurately?",
      choices: [
        "ar-DEE-yah (ll as /y/) and ah-BEH-hah (j as breathy /h/)",
        "ar-DILL-uh (ll as /l/) and ah-BEE-jah (j as English /j/)",
        "ar-DEE-nyah (ll as /ny/) and ah-BEH-kah (j as /k/)",
      ],
      correct: 0,
      rubric: {
        what: "decoded unfamiliar Spanish words by identifying and applying consistent vowel and consonant sound-symbol rules",
        notYet:
          "Applies English consonant pronunciations (such as /l/ for ll or voiced /h/ for h) without consulting the Spanish sound-symbol clues.",
        partly:
          "Decodes one special Spanish symbol accurately and adjusts the second word after a prompt to mark the target letter pair.",
        yes: "Matches accurate readings to untaught decodable Spanish words and identifies the exact sound-bearing letter or symbol (ll, ñ, j, h, qu) supporting each choice.",
      },
    },
  },

  "aivo.world-languages.3.describe-celebration-sentences": {
    materials:
      "attributed celebration photo cards (Oaxaca Día de los Muertos, Medellín Feria de las Flores), Spanish caption frames, and AAC boards",
    stimulus:
      "Attributed Source Cards — (Card A: Día de los Muertos in Oaxaca, Mexico) Food: 'pan de muerto' (sweet bread) · Music: 'música de marimba y guitarra' · Activity: 'decorar la ofrenda con flores de cempasúchil' (marigolds). (Card B: Feria de las Flores in Medellín, Colombia) Food: 'arepas con queso' · Music: 'música de tiple y guitarra' · Activity: 'ver el desfile de silleteros' (flower parade).",
    teach:
      "Communities across the Spanish-speaking world hold many different celebrations, and each tradition belongs to the families and regions who celebrate it. To build an accurate picture guide, use a simple Spanish sentence frame for three details: food ('Comemos...'), music ('Escuchamos...'), and activity ('Vemos...' or 'Decoramos...'). Look at Card A from Oaxaca, Mexico: 'Comemos pan de muerto.' 'Escuchamos música de marimba.' 'Decoramos la ofrenda con flores.' Naming the specific place and matching each Spanish caption to its photo keeps your guide clear and respectful.",
    guided: {
      prompt:
        "Using Card A (Día de los Muertos in Oaxaca, Mexico), which Spanish caption accurately describes the food photo?",
      choices: [
        "En Oaxaca, las familias comen pan de muerto.",
        "En Oaxaca, las familias escuchan el desfile.",
        "En Oaxaca, las familias decoran arepas con nieve.",
      ],
      correct: 0,
      hint: "Match the food line on Card A with the verb comen (eat).",
    },
    practice: {
      prompt:
        "You are adding a music caption for Card B (Feria de las Flores in Medellín, Colombia). Which Spanish sentence matches the sound clue on Card B?",
      choices: [
        "Comemos flores amarillas en la escuela.",
        "Escuchamos música de tiple y guitarra.",
        "Decoramos un cuaderno con lápices azules.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Pair each Spanish celebration caption with the picture-guide category it belongs to.",
      pairs: [
        ["Comemos arepas con queso.", "Food (comida)"],
        ["Escuchamos música de marimba.", "Music (música)"],
        ["Decoramos la ofrenda con flores.", "Activity (actividad)"],
        ["Vemos el desfile de silleteros.", "Activity (actividad)"],
      ],
    },
    check: {
      prompt:
        "A partner writes: 'Every Spanish speaker celebrates the Feria de las Flores in the exact same way.' How should your group revise that line to match the source card respectfully?",
      choices: [
        "Keep it unchanged because all countries share one single holiday",
        "Remove the Spanish words for food and music",
        "Attribute it specifically: 'En Medellín, Colombia, muchas familias celebran la Feria de las Flores.'",
      ],
      correct: 2,
    },
    reteach:
      "Let's build a three-line celebration guide using three colored strips: orange for food, purple for music, and green for activity. Pick one source card — say Card B from Medellín, Colombia. On the orange strip, link 'Comemos' (we eat) with 'arepas con queso'. On the purple strip, link 'Escuchamos' (we listen to) with 'música de tiple'. On the green strip, link 'Vemos' (we see) with 'el desfile de silleteros'. Tap, read, or trigger each line on your AAC board beside its matching photo.",
    transfer: {
      setting: "at a school cultural showcase",
      prompt:
        "A new attributed source card shows Las Posadas in a Mexico City neighborhood: 'ponche de frutas' (warm fruit drink), 'canciones tradicionales' (traditional songs), and 'romper la piñata' (breaking the piñata). Which three-detail set matches food, music, and activity?",
      choices: [
        "Bebemos ponche de frutas; cantamos canciones tradicionales; rompemos la piñata.",
        "Bebemos piñata; cantamos frutas; rompemos el ponche.",
        "Comemos guitarra; escuchamos tamales; leemos un mapa.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "To complete your picture guide for Card A (Oaxaca, Mexico), you already have food ('Comemos pan de muerto') and music ('Escuchamos guitarra'). Which third Spanish caption completes the activity slot accurately?",
      choices: [
        "Comemos arepas de queso en el autobús.",
        "Decoramos la ofrenda con flores de cempasúchil.",
        "Escuchamos la comida en la cocina.",
      ],
      correct: 1,
      rubric: {
        what: "created three attributed Spanish celebration captions matching food, music, and activity details from a community source",
        notYet:
          "Mixes food, music, and activity verbs or combines unrelated cards without tying details to the attributed source.",
        partly:
          "Matches two celebration details accurately in Spanish and completes the third detail after a prompt to check the source card.",
        yes: "Pairs accurate Spanish food, music, and activity captions to an attributed celebration source via writing, voice, sign, or AAC.",
      },
    },
  },

  "aivo.world-languages.3.describe-picture-aloud": {
    materials:
      "barrier-game picture sets (varying color, size, and count), Spanish adjective order reference strips, and AAC descriptor tiles",
    stimulus:
      "Barrier Game Cards: Card 1 — dos perros grandes y marrones (two big brown dogs). Card 2 — dos perros pequeños y marrones (two small brown dogs). Card 3 — tres perros pequeños y negros (three small black dogs). Card 4 — tres gatos grandes y negros (three big black cats).",
    teach:
      "In a barrier game, your partner cannot see your card, so your Spanish description needs three clear details: number, size, and color. Notice Spanish word order: the number comes BEFORE the noun, while size and color usually come AFTER the noun, and they match plural endings! For Card 1, say, sign, or press on AAC: 'Hay dos perros grandes y marrones.' If you only say 'Hay perros marrones', your partner cannot choose between Card 1 and Card 2. Giving count, size, and color makes your picture unmistakable.",
    guided: {
      prompt:
        "You want your partner to pick Card 3 (three small black dogs) instead of Card 2 or Card 4. Which Spanish description includes all three distinguishing details?",
      choices: [
        "Hay perros en la tarjeta.",
        "Hay tres perros pequeños y negros.",
        "Hay dos gatos grandes y marrones.",
      ],
      correct: 1,
      hint: "Check the count (tres), the animal (perros), the size (pequeños), and the color (negros).",
    },
    practice: {
      prompt:
        "Your partner describes a hidden poster via AAC: 'Veo cuatro globos grandes y azules.' Which picture card matches every detail your partner shared?",
      choices: [
        "A poster with cuatro (4) small blue balloons",
        "A poster with tres (3) big blue balloons",
        "A poster with cuatro (4) big blue balloons",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each Spanish descriptive phrase to the picture clue it names.",
      pairs: [
        ["dos casas pequeñas y amarillas", "2 small yellow houses"],
        ["cinco libros grandes y verdes", "5 big green books"],
        ["tres pájaros pequeños y rojos", "3 small red birds"],
        ["un autobús grande y naranja", "1 big orange bus"],
      ],
    },
    check: {
      prompt:
        "During the barrier game, you hold Card 2 (two small brown dogs) and say 'Hay dos perros marrones.' Why does your partner still hesitate between Card 1 and Card 2?",
      choices: [
        "Both cards have two brown dogs, so you also need the size word pequeños",
        "The word dos means four in Spanish",
        "Spanish sentences cannot include color words and numbers together",
      ],
      correct: 0,
    },
    reteach:
      "Let's use a three-box checklist before presenting your picture: Box 1 = Número (how many?), Box 2 = Qué es (what item?), Box 3 = Tamaño y color (big/small + color). Look at a card with three big red apples. Box 1: 'tres'. Box 2: 'manzanas'. Box 3: 'grandes y rojas'. Put them in order: 'Hay tres manzanas grandes y rojas.' Whether you speak aloud, sign, or select tiles on your AAC board, checking all three boxes helps your partner pick the exact image.",
    transfer: {
      setting: "describing a missing backpack at school",
      prompt:
        "You help a classmate spot a school poster on a crowded hallway board. The target poster shows five small green frogs. Which Spanish sentence directs your classmate to the exact poster?",
      choices: [
        "Es el póster con dos ranas grandes y azules.",
        "Es el póster con cinco ranas pequeñas y verdes.",
        "Es el póster con cinco perros amarillos.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "On your table sit four bird cards: (A) two big blue birds, (B) two small blue birds, (C) four small yellow birds, and (D) four big yellow birds. Which Spanish sentence singles out Card D?",
      choices: [
        "Hay dos pájaros grandes y azules.",
        "Hay cuatro pájaros pequeños y amarillos.",
        "Hay cuatro pájaros grandes y amarillos.",
      ],
      correct: 2,
      rubric: {
        what: "described a picture using Spanish number, size, and color details so a partner could identify it among close alternatives",
        notYet:
          "Names only the main object or leaves out the detail needed to tell the target image apart from similar cards.",
        partly:
          "Provides two accurate Spanish details (such as count and color) and adds the missing size or number after a prompt.",
        yes: "Presents three accurate Spanish details (number, size, color) in natural word order via voice, sign, or AAC so a partner selects the exact picture.",
      },
    },
  },

  "aivo.world-languages.3.family-pet-questions": {
    materials:
      "fictional household profile cards, Spanish question-starter fans (¿Quién?, ¿Tienes?, ¿Cuántos?, ¿Cómo se llama?), and AAC conversation strips",
    stimulus:
      "Fictional Household Card — Familia Ríos: Abuela Carmen · Papá Diego · Hermana Lucía · Hermano Mateo · Mascotas: un perro (Toby) y dos tortugas (Sol y Luna).",
    teach:
      "Using fictional household cards lets everyone practice asking and answering Spanish family questions comfortably without sharing personal information unless they want to. Notice how each question starter asks for a different detail: '¿Tienes una mascota?' asks yes/no about a pet ('Sí, la familia tiene un perro y dos tortugas'); '¿Cómo se llama el perro?' asks for a name ('El perro se llama Toby'); '¿Cuántas tortugas hay?' asks for a count ('Hay dos tortugas'). Listen carefully to your partner's question starter so your answer matches the exact card detail.",
    guided: {
      prompt:
        "Your partner looks at the Familia Ríos card and asks: '¿Cómo se llama la abuela?' Using the card, which Spanish answer fits that exact question?",
      choices: [
        "Hay dos tortugas en la casa.",
        "El perro es grande y marrón.",
        "La abuela se llama Carmen.",
      ],
      correct: 2,
      hint: "Look for the name listed right after 'Abuela' on the Familia Ríos card.",
    },
    practice: {
      prompt:
        "You already asked your partner about the grandmother on the Familia Ríos card. Now you want to ask a NEW question about how many turtles live in that household. Which Spanish question should you ask?",
      choices: [
        "¿Cuántas tortugas tiene la familia Ríos?",
        "¿Cómo se llama la abuela Carmen?",
        "¿Dónde está la biblioteca de la escuela?",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each Spanish family or pet question to the answer from the Familia Ríos card.",
      pairs: [
        ["¿Cómo se llama el perro?", "El perro se llama Toby."],
        ["¿Quién es el papá en la tarjeta?", "El papá es Diego."],
        ["¿Cuántas tortugas hay?", "Hay dos tortugas: Sol y Luna."],
        ["¿Tiene una hermana Mateo?", "Sí, su hermana es Lucía."],
      ],
    },
    check: {
      prompt:
        "On a second fictional card, Familia Vega has a cat named Mishi and no dogs. Your partner asks: '¿Tiene un perro la familia Vega?' Which Spanish reply matches the card?",
      choices: [
        "Sí, tiene tres perros grandes.",
        "No, no tiene perro; tiene un gato que se llama Mishi.",
        "La familia Vega vive en un avión.",
      ],
      correct: 1,
    },
    reteach:
      "Let's match the question word like a lock and key! Key 1: '¿Quién?' means who — look for a family member such as abuela, tío, or hermana. Key 2: '¿Cómo se llama?' means what is their name — find the capital-letter name like Toby or Carmen. Key 3: '¿Cuántos / Cuántas?' means how many — count the pets or people on the card. On your turn, pick a key your partner has not used yet, and answer by voice, sign, or AAC button.",
    transfer: {
      setting: "at a bilingual storybook club",
      prompt:
        "In a picture book, a fictional boy named Nico lives with his aunt Rosa and a green parrot named Kiko. A club partner asks: '¿Qué mascota tiene Nico?' Which response answers directly?",
      choices: [
        "Nico tiene un libro de ciencias.",
        "La tía Rosa cocina sopa.",
        "Nico tiene un loro verde que se llama Kiko.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "You and a partner use a fictional card showing Tío Pablo, Prima Sara, and three goldfish (tres peces). Your partner asks '¿Quién es el tío?' and you answer 'El tío es Pablo.' Which follow-up question from you asks about a DIFFERENT card detail?",
      choices: [
        "¿Cuántos peces tiene la familia en la tarjeta?",
        "¿Quién es el tío otra vez?",
        "¿Dónde compro jugo de naranja?",
      ],
      correct: 0,
      rubric: {
        what: "exchanged two distinct Spanish questions and card-based answers about fictional household members and pets",
        notYet:
          "Repeats the same question word or gives an answer that does not match the detail on the fictional household card.",
        partly:
          "Answers a partner's family or pet question from the card accurately, then forms a distinct follow-up question with a question-starter strip.",
        yes: "Asks and answers two distinct Spanish questions tied accurately to fictional household card details via voice, sign, or AAC.",
      },
    },
  },

  "aivo.world-languages.3.labeled-poster-menu": {
    materials:
      "poster board templates, Spanish menu and pet-shop word banks, number and color label stickers, and AAC word-builder grids",
    stimulus:
      "Draft Classroom Poster — 'Menú del Café Sol': (Item 1) dos tacos verdes · (Item 2) tres tacos amarillos · (Item 3) una manzana roja · (Item 4) dos manzanas verdes.",
    teach:
      "A useful poster or menu helps a reader choose between similar items without guessing. Imagine a pet-shop poster that just says 'gato' and 'gato' — how would a shopper know which cat is which? Adding Spanish numbers and colors makes every choice clear! Look at 'Menú del Café Sol': 'dos tacos verdes' is clearly different from 'tres tacos amarillos', and 'una manzana roja' stands apart from 'dos manzanas verdes'. Remember to match singular/plural forms too: 'una manzana roja' (singular) vs. 'dos manzanas verdes' (plural).",
    guided: {
      prompt:
        "A classmate wants the item with three yellow tacos from 'Menú del Café Sol'. Which poster label helps them find that exact option?",
      choices: [
        "tres tacos amarillos",
        "dos tacos verdes",
        "una manzana roja",
      ],
      correct: 0,
      hint: "Look for tres (three) and amarillos (yellow) on the menu.",
    },
    practice: {
      prompt:
        "You are designing a Spanish pet-shop poster with two different rabbit drawings: one shows two white rabbits and the other shows four brown rabbits. Which pair of labels lets a reader tell them apart accurately?",
      choices: [
        "conejo / conejo",
        "dos conejos blancos / cuatro conejos marrones",
        "dos gatos blancos / cuatro perros marrones",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each pictured choice on a class poster to its accurate Spanish label with number and color.",
      pairs: [
        ["Picture of 1 red pepper", "un pimiento rojo"],
        ["Picture of 3 blue fish", "tres peces azules"],
        ["Picture of 2 orange carrots", "dos zanahorias naranjas"],
        ["Picture of 4 yellow bananas", "cuatro plátanos amarillos"],
      ],
    },
    check: {
      prompt:
        "Review this draft pet-shop poster label for three gray hamsters: 'tres hámster gris'. What revision makes the Spanish plural label consistent?",
      choices: [
        "Change tres to uno so the animal stays singular",
        "Delete the color word completely from the poster",
        "Add plural endings so it reads 'tres hámsteres grises'",
      ],
      correct: 2,
    },
    reteach:
      "Let's build a clear poster label with a three-slot strip: [Number] + [Item] + [Color]. Suppose your snack menu has two juices: one green juice and two red juices. Slot 1 (Number): 'un' or 'dos'. Slot 2 (Item): 'jugo' or 'jugos'. Slot 3 (Color): 'verde' or 'rojos'. Read the finished labels together: 'un jugo verde' and 'dos jugos rojos'. Now any classmate reading your display knows both how many and which color!",
    transfer: {
      setting: "setting up a school art-supply stand",
      prompt:
        "For a bilingual school supply swap, you label a bin holding five blue notebooks and another bin holding two yellow notebooks. Which Spanish labels distinguish the two bins clearly?",
      choices: [
        "cinco cuadernos azules / dos cuadernos amarillos",
        "cinco libros rojos / dos lápices verdes",
        "cuaderno / cuadernos",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "You need three clear Spanish choices on a fruit-stand poster, distinguishing at least two by number and color. Which poster set meets every requirement accurately?",
      choices: [
        "fruta / fruta / agua",
        "una pera verde / tres peras amarillas / dos naranjas dulces",
        "un peras verdes / tres pera amarilla / dos naranja",
      ],
      correct: 1,
      rubric: {
        what: "created a labeled Spanish menu or pet-shop poster with three accurate choices distinguished by numbers and colors",
        notYet:
          "Repeats identical item labels without numbers or colors, or pairs words that do not match the pictured options.",
        partly:
          "Labels three items accurately in Spanish and adds distinguishing numbers or colors after a reminder to check singular/plural agreement.",
        yes: "Produces a clear Spanish poster with three accurately labeled choices and fitting numbers and colors that distinguish options cleanly.",
      },
    },
  },

  "aivo.world-languages.3.model-craft-recipe": {
    materials:
      "colored tissue or construction paper, safety scissors, cotton yarn, glue stick, and Spanish craft-material label tags",
    stimulus:
      "Attributed Craft Card — Papel Picado (Traditional Mexican Cut-Paper Banner): Safe classroom paper model using four labeled materials: 'el papel' (paper), 'las tijeras' (scissors), 'el pegamento' (glue), and 'la cuerda' (string).",
    teach:
      "Making a safe paper model of a traditional craft or dish is a hands-on way to learn Spanish material words while honoring where the tradition comes from. Our attributed source card shows papel picado, a decorative cut-paper banner tradition celebrated in many Mexican communities. To build a safe classroom model, we fold 'el papel' (paper), snip small geometric shapes with 'las tijeras' (scissors), dab 'el pegamento' (glue) along the top fold, and hang each banner on 'la cuerda' (string). Attaching Spanish labels directly to each material shows your reader what every part is made of.",
    guided: {
      prompt:
        "You finish folding and cutting your papel picado paper model and want to label the piece of yarn holding the flags together. Which Spanish label tag belongs on the yarn?",
      choices: [
        "las tijeras",
        "la cuerda",
        "el pegamento",
      ],
      correct: 1,
      hint: "Check the four materials on the Papel Picado Craft Card for the Spanish word meaning string.",
    },
    practice: {
      prompt:
        "Another class builds a safe paper model of 'ensalada de frutas' (fruit salad) from a Colombian recipe card showing sliced mango, pineapple, and banana cut from construction paper. Which Spanish labels accurately name pineapple and banana on the model?",
      choices: [
        "el papel y la cuerda",
        "el queso y el pan",
        "la piña y el plátano",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each craft or model-recipe material to its accurate Spanish label tag.",
      pairs: [
        ["Colored craft paper", "el papel"],
        ["Safety scissors", "las tijeras"],
        ["Glue stick", "el pegamento"],
        ["Hanging string", "la cuerda"],
      ],
    },
    check: {
      prompt:
        "A student attaches the label 'las tijeras' directly onto the colored paper banner instead of the cutting tool. How should they fix the material labels?",
      choices: [
        "Place 'el papel' on the paper banner and move 'las tijeras' to the safety scissors",
        "Leave 'las tijeras' on the paper because both words start with a consonant",
        "Remove all Spanish labels from the craft model",
      ],
      correct: 0,
    },
    reteach:
      "Let's check each material one object at a time before gluing any label down. Hold up the paper sheet: say or tap 'el papel' — notice how papel looks almost like paper! Hold up the glue stick: 'el pegamento' — think of sticking or 'pegar'. Hold up the string: 'la cuerda' — it looks like 'cord'! Linking each real material in your hands to its Spanish tag helps you place accurate labels on any craft or model recipe.",
    transfer: {
      setting: "making a paper weaving loom in art class",
      prompt:
        "Inspired by a sourced photo of Oaxacan woven textiles, your class makes a small paper-strip weaving mat using cardboard, paper strips, and yarn. Which two Spanish material labels fit the paper strips and yarn?",
      choices: [
        "el agua y la sopa",
        "el papel y la cuerda (o el hilo)",
        "las mesas y las sillas",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "You display your finished papel picado model beside two labeled materials so classmates can see how it was built. Which label pair accurately names the paper banner and the glue that holds its top edge onto the string?",
      choices: [
        "la piña y el plátano",
        "el libro y el cuaderno",
        "el papel y el pegamento",
      ],
      correct: 2,
      rubric: {
        what: "constructed a safe paper model based on an attributed cultural craft or recipe and attached accurate Spanish material labels",
        notYet:
          "Builds the craft model without attaching Spanish labels or places material labels on unrelated items.",
        partly:
          "Labels one material accurately in Spanish and matches a second material after checking the visual word bank.",
        yes: "Follows the attributed model demonstration safely and attaches or presents accurate Spanish labels for at least two materials.",
      },
    },
  },

  "aivo.world-languages.3.picture-dictionary-facts": {
    materials:
      "Spanish illustrated science glossary (plant parts and weather), labeled South America map in Spanish, and subject question cards",
    stimulus:
      "Spanish Science Picture Glossary — 'Partes de la planta': la raíz (roots, underground, absorbs water) · el tallo (stem, holds up plant) · la hoja (leaf, catches sunlight) · la flor (flower, makes seeds). Spanish Map Box — 'América del Sur': Cordillera de los Andes (west coast mountain range) · Río Amazonas (river flowing east across Brazil) · Océano Pacífico (ocean to the west).",
    teach:
      "A Spanish picture glossary or labeled map can help you answer real science and geography questions from your other classes! Start by noticing what the question asks — is it about a plant part or a geographic landform? Next, find the matching picture section in the Spanish reference and read the label pointing to that exact part. For example, if science asks which plant part takes in water underground, look at the bottom of the plant diagram: the arrow points to 'la raíz' (the root). You can answer by pointing, marking the label, speaking, or tapping your AAC board.",
    guided: {
      prompt:
        "In science class, you need to know which part of a plant catches sunlight. Look at the Spanish picture glossary 'Partes de la planta' and select the label that answers the question.",
      choices: [
        "el océano Pacífico",
        "la raíz",
        "la hoja",
      ],
      correct: 2,
      hint: "Find the green part on the plant glossary entry described as catching sunlight.",
    },
    practice: {
      prompt:
        "In geography class, you need the name of the long mountain range along the western edge of South America. Using the Spanish Map Box, which label answers that geography question?",
      choices: [
        "Cordillera de los Andes",
        "Río Amazonas",
        "el tallo",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each science or geography question to the Spanish picture-reference label that answers it.",
      pairs: [
        ["Which plant part absorbs water underground?", "la raíz"],
        ["Which plant part holds the plant upright?", "el tallo"],
        ["Which ocean borders western South America?", "Océano Pacífico"],
        ["Which major river crosses Brazil?", "Río Amazonas"],
      ],
    },
    check: {
      prompt:
        "A student is asked which plant part produces seeds, and they open the South America map instead of the plant glossary. What step gets them to the right fact?",
      choices: [
        "Guess any river name on the map",
        "Switch to the 'Partes de la planta' glossary and locate the label 'la flor'",
        "Close both references and write 'el tallo' without checking",
      ],
      correct: 1,
    },
    reteach:
      "Let's use a two-step reference finder whenever another class gives you a fact question. Step one: pick the right reference page — plant questions go to the plant picture glossary, and river or mountain questions go to the Spanish map. Step two: trace the diagram arrow or map symbol to its exact Spanish label. For example, trace from the underground roots to 'la raíz', or trace from the wavy blue river line across South America to 'Río Amazonas'.",
    transfer: {
      setting: "checking a bilingual weather chart in science",
      prompt:
        "Your science table has a Spanish water-cycle diagram labeled 'el sol' (sun), 'la nube' (cloud), 'la lluvia' (rain), and 'el río' (river). When asked which label names water falling from clouds, which Spanish label do you mark?",
      choices: [
        "el sol",
        "la raíz",
        "la lluvia",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "For a geography poster about South America, you must label the ocean on the western coast using the Spanish Map Box. Which entry and label verify the answer accurately?",
      choices: [
        "Map Box entry: Océano Pacífico on the western border",
        "Plant Glossary entry: la flor on the stem",
        "Map Box entry: Río Amazonas on the western border",
      ],
      correct: 0,
      rubric: {
        what: "selected a fitting Spanish picture-reference resource and identified the exact label answering a science or geography question",
        notYet:
          "Opens an unrelated reference section or selects a Spanish label that does not match the asked science or geography fact.",
        partly:
          "Finds the right Spanish picture-reference page independently and locates the specific answering label with one visual pointer cue.",
        yes: "Chooses the fitting Spanish glossary or map entry and identifies the exact label answering the cross-curricular question via mark, voice, or AAC.",
      },
    },
  },

  "aivo.world-languages.3.self-introduction-talk": {
    materials:
      "real or fictional profile planner cards (name, age, likes), Spanish introduction sentence frames, and AAC presentation boards",
    stimulus:
      "Sample Spanish Profile Card — Nombre: Sofía · Edad: 9 años · Gustos: dibujar y jugar al fútbol. Model Talk: '¡Hola! Me llamo Sofía. Tengo nueve años. Me gusta dibujar. También me gusta jugar al fútbol.'",
    teach:
      "Introducing yourself in Spanish takes just three to five practiced sentences, and you may always present your own real details or use a fictional character card. Look at the four building blocks on Sofía's card: a greeting ('¡Hola!'), a name ('Me llamo Sofía.'), an age ('Tengo nueve años.' — notice Spanish says 'I have nine years' with tengo!), and one or two likes ('Me gusta dibujar.'). Putting those clear sentences together through voice, sign, or AAC gives a new classmate enough information to get to know you.",
    guided: {
      prompt:
        "You choose a fictional profile card for Mateo, who is 8 years old and likes reading. Which sentence shares Mateo's age accurately in Spanish?",
      choices: [
        "Tengo ocho años.",
        "Me llamo ocho.",
        "Me gusta ocho años.",
      ],
      correct: 0,
      hint: "Check Sofía's model talk to see how Spanish expresses age with the word Tengo.",
    },
    practice: {
      prompt:
        "A classmate presents a short talk using a character card: '¡Hola! Me llamo Diego. Tengo diez años.' Which third sentence adds a personal preference to finish the introduction?",
      choices: [
        "El libro es azul.",
        "Me gusta escuchar música y pintar.",
        "Tengo diez cuadernos en el suelo.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each Spanish introduction sentence to the piece of personal information it gives a listener.",
      pairs: [
        ["¡Hola! Buenos días.", "Greeting"],
        ["Me llamo Elena.", "Name"],
        ["Tengo nueve años.", "Age"],
        ["Me gusta montar en bicicleta.", "Preference (like)"],
      ],
    },
    check: {
      prompt:
        "Look at this draft introduction: '¡Hola! Me llamo Carlos. Me gusta el ajedrez. Me gusta leer.' Which required part of a complete name-age-likes introduction is missing?",
      choices: [
        "A greeting at the beginning",
        "A preference or activity Carlos likes",
        "Carlos's age using 'Tengo ... años'",
      ],
      correct: 2,
    },
    reteach:
      "Let's tap four anchor spots on your planner card from left to right. Spot 1 (Wave): '¡Hola!' Spot 2 (Name tag): 'Me llamo...' Spot 3 (Birthday candle): 'Tengo ocho/nueve/diez años.' Spot 4 (Heart): 'Me gusta...' Pick either your own details or a fun character card like 'Leo, 9, nadar'. Touch each spot as you speak, sign, or trigger the matching AAC button so all parts stay in a smooth, listener-friendly order.",
    transfer: {
      setting: "welcoming a new student to robotics club",
      prompt:
        "At a bilingual after-school club, you introduce a fictional robot buddy named Luna (age 9, likes science). Which three-sentence Spanish talk includes name, age, and a preference?",
      choices: [
        "¡Hola! Me llamo Luna. Tengo nueve años. Me gusta la ciencia.",
        "¡Hola! Luna es una mesa. Tengo un lápiz. Adiós.",
        "Buenos días. Me gusta ciencia. Adiós.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which complete Spanish self-introduction uses practiced sentence frames accurately to share a name, an age, and a like?",
      choices: [
        "¡Hola! Soy nueve años. Me llamo dibujar. Tengo Ana.",
        "¡Hola! Me llamo Ana. Tengo nueve años. Me gusta dibujar y leer.",
        "¡Hola! Ana nueve dibujar leer.",
      ],
      correct: 1,
      rubric: {
        what: "presented a three-to-five sentence Spanish introduction covering a name, an age, and a preference using a real or fictional profile",
        notYet:
          "Shares isolated Spanish words or omits two required elements (such as age and preference) from the introduction.",
        partly:
          "Presents two of the three details in practiced Spanish frames and adds the missing detail after checking the visual planner.",
        yes: "Delivers three to five accurate Spanish sentences covering name, age (Tengo ... años), and a preference via voice, sign, or AAC.",
      },
    },
  },

  "aivo.world-languages.3.simple-family-sentences": {
    materials:
      "fictional household picture cards, Spanish sentence-frame strips, word-bank magnets, and digital typing or AAC writing boards",
    stimulus:
      "Fictional Household Card — Casa de Leo: Leo (9 años) · Mamá Isabel (doctora) · Hermana Maya (le gusta cantar) · Mascota: un gato naranja (Nube). Sentence Frames: 'Esta es la familia de ___.' · 'Su ___ se llama ___.' · 'Tienen ___.' · 'A ___ le gusta ___.'",
    teach:
      "Writing a short Spanish paragraph about a real or fictional household works smoothly when you combine familiar sentence frames. Instead of repeating the exact same pattern four times, mix two or three details so your reader learns who is who! Look at Casa de Leo: 'Esta es la familia de Leo. Su mamá se llama Isabel. Tienen un gato naranja que se llama Nube. A su hermana Maya le gusta cantar.' Each sentence starts with a capital letter, ends with a period, and adds a fresh fact about the household.",
    guided: {
      prompt:
        "You are writing about Casa de Leo and want to tell a reader the pet's name and color. Which Spanish sentence fits the household card accurately?",
      choices: [
        "Tienen dos perros azules.",
        "Tienen un gato naranja que se llama Nube.",
        "Su mamá se llama Nube.",
      ],
      correct: 1,
      hint: "Check the Mascota line on Casa de Leo for the animal, color, and name.",
    },
    practice: {
      prompt:
        "You already wrote 'Esta es la familia de Leo. Su mamá se llama Isabel.' Which next sentence adds a DIFFERENT household detail using a fitting frame?",
      choices: [
        "Su mamá es Isabel también.",
        "El cuaderno está en la mochila.",
        "A su hermana Maya le gusta cantar.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each Spanish sentence frame starter with the ending that completes an accurate sentence about a fictional household.",
      pairs: [
        ["Esta es la familia ___", "de Leo y Maya."],
        ["Su abuelo se llama ___", "Señor Tomás."],
        ["En casa tienen ___", "un perro pequeño y marrón."],
        ["A su hermano le gusta ___", "tocar el tambor."],
      ],
    },
    check: {
      prompt:
        "Read this student draft: 'Esta es la familia de Nora. Nora es Nora. Nora tiene Nora.' Why does this draft need revision before sharing with a reader?",
      choices: [
        "It repeats only one name instead of giving varied household details in fitting frames",
        "It is too long because it has three sentences",
        "Spanish sentences about families should never mention names",
      ],
      correct: 0,
    },
    reteach:
      "Let's build three clear written lines by choosing three different puzzle cards: Who, Name, and Extra Detail. Card 1 (Topic): 'Esta es la familia de Sara.' Card 2 (Person + Name): 'Su tío se llama Marcos.' Card 3 (Pet or Like): 'Tienen una tortuga verde.' Type, write, or arrange word tiles for each card one by one, checking that every line begins with a capital letter and ends with a period.",
    transfer: {
      setting: "writing a caption card for a story character",
      prompt:
        "For a bilingual storybook display about a fictional girl named Clara who lives with her grandfather Luis and two birds, which three-sentence Spanish description informs the reader clearly?",
      choices: [
        "Clara pájaros Luis casa.",
        "Esta es la familia de Clara. Su abuelo se llama Luis. Tienen dos pájaros amarillos.",
        "Me llamo dos pájaros. El abuelo es una silla. Adiós.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "You write a short Spanish description of a fictional household card showing Tomás, his dad Javier, and a black dog named Coco who loves the park. Which draft uses fitting sentence frames with at least two distinct details?",
      choices: [
        "Familia Tomás. Perro Tomás. Parque Tomás.",
        "Su papá se llama Coco. Tienen un perro que se llama Javier.",
        "Esta es la familia de Tomás. Su papá se llama Javier. Tienen un perro negro que se llama Coco.",
      ],
      correct: 2,
      rubric: {
        what: "wrote or typed three to five simple Spanish sentences about a real or fictional household using fitting practiced patterns",
        notYet:
          "Writes isolated Spanish nouns or repeats a single word without forming complete practiced sentence frames.",
        partly:
          "Writes two accurate Spanish household sentences independently and completes a third distinct detail with a frame card.",
        yes: "Composes three to five clear Spanish sentences about a real or fictional household with at least two distinct details in accurate frames.",
      },
    },
  },

  "aivo.world-languages.3.snack-roleplay-order": {
    materials:
      "pretend bilingual cafe menu ('La Merienda'), play food tokens, quantity cards (uno–cinco), and AAC ordering boards",
    stimulus:
      "Menú — 'La Merienda': empanada de queso · jugo de mango · taco de frijol · agua de sandía · plátano. Polite Phrases: 'Quisiera ___, por favor.' (I would like..., please.) · '¿Algo más?' (Anything else?) · 'Sí, gracias.' / 'No, gracias.'",
    teach:
      "Ordering a pretend snack in Spanish is a polite back-and-forth exchange between customer and server. To make a clear order, combine a polite opener, a quantity word, and the exact menu item: 'Quisiera dos empanadas de queso, por favor.' Next, listen closely when the server repeats your order to confirm! If the server asks '¿Dos empanadas de queso?', confirm with 'Sí, gracias.' If the server accidentally says '¿Tres empanadas?', politely clarify: 'No, dos empanadas, por favor.' You can take every turn using speech, sign, or AAC.",
    guided: {
      prompt:
        "You look at 'La Merienda' and decide to order three bean tacos. Which Spanish request gives the server both the item and the right quantity politely?",
      choices: [
        "Taco amarillo ahora.",
        "No gracias, adiós.",
        "Quisiera tres tacos de frijol, por favor.",
      ],
      correct: 2,
      hint: "Combine Quisiera (I would like), the number tres, the menu item, and por favor.",
    },
    practice: {
      prompt:
        "You ordered one mango juice, and the pretend server checks: '¿Dos jugos de mango?' How should you clarify your order politely in Spanish?",
      choices: [
        "No, un jugo de mango, por favor.",
        "Sí, cuatro plátanos, por favor.",
        "Me llamo jugo de mango.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each moment in the snack-stand role-play to the fitting Spanish phrase.",
      pairs: [
        ["Asking politely for 2 watermelon drinks", "Quisiera dos aguas de sandía, por favor."],
        ["Confirming the server repeated the right order", "Sí, correcto. ¡Muchas gracias!"],
        ["Correcting the count from 3 to 2", "No, dos solamente, por favor."],
        ["Closing the exchange politely after receiving the snack", "Muchas gracias. ¡Hasta luego!"],
      ],
    },
    check: {
      prompt:
        "A customer taps only the word 'empanada' without saying a number. What helpful Spanish question can the server ask to get the missing quantity?",
      choices: [
        "¿Cómo se llama tu perro?",
        "¿Cuántas empanadas quieres?",
        "¿Dónde está tu cuaderno?",
      ],
      correct: 1,
    },
    reteach:
      "Let's rehearse the three-step snack counter rhythm with menu cards. Step 1 (Order): tap 'Quisiera' + number card + snack card + 'por favor'. For instance: 'Quisiera dos plátanos, por favor.' Step 2 (Check): listen as the server repeats the count. Match the server's number against your finger count or card. Step 3 (Confirm): say or press 'Sí, gracias' if it matches, or 'No, [right number], por favor' if it needs a fix.",
    transfer: {
      setting: "at a school multicultural food tasting table",
      prompt:
        "At a pretend market stall with fruit cups ('vaso de fruta') and sweet rolls ('pan dulce'), you want two sweet rolls for yourself and a friend. Which Spanish order communicates your exact request?",
      choices: [
        "Un vaso de agua, adiós.",
        "Quiero cinco sillas azules.",
        "Hola, quisiera dos panes dulces, por favor.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "You point to 'empanada de queso' on the menu and hold up four fingers. The server asks '¿Cuatro empanadas de queso?' Which Spanish turn completes both the polite request check and confirmation accurately?",
      choices: [
        "Sí, cuatro empanadas de queso, por favor. ¡Muchas gracias!",
        "No, quisiera una pelota verde.",
        "Tengo cuatro años, gracias.",
      ],
      correct: 0,
      rubric: {
        what: "ordered a pretend snack in Spanish with item and quantity and confirmed the server's check-back politely",
        notYet:
          "Names a snack without a quantity or accepts an inaccurate server repeat without clarifying.",
        partly:
          "Requests a menu item with the right quantity in Spanish, then confirms or corrects the server's repeat after a cue.",
        yes: "Politely orders a menu item with an accurate Spanish quantity and confirms or clarifies the server's check-back via voice, sign, or AAC.",
      },
    },
  },

  "aivo.world-languages.3.sort-words-categories": {
    materials:
      "illustrated sorting mats (Comida, Animales, Escuela, Ropa), picture cards, and read-aloud Spanish sentence audio clips",
    stimulus:
      "Spoken Sentence Clips (with replay): Clip 1 — 'En mi mochila llevo un cuaderno nuevo.' · Clip 2 — 'El conejo blanco salta en el jardín.' · Clip 3 — 'Para el almuerzo comemos una manzana dulce.' · Clip 4 — 'Hoy hace frío y llevo una chaqueta roja.'",
    teach:
      "When someone speaks a full Spanish sentence, you do not need to recognize every single word to sort the item they named. Train your ears to catch the familiar noun tucked inside the sentence and link it to its category! Listen to Clip 1: 'En mi mochila llevo un cuaderno nuevo.' Even if 'llevo' is new, you hear 'cuaderno' (notebook) and 'mochila' (backpack), which belong in Escuela (school). Replay each clip as many times as you like before placing the matching picture card on its category mat.",
    guided: {
      prompt:
        "Replay Clip 2: 'El conejo blanco salta en el jardín.' Which familiar item is named inside the sentence, and which sorting mat does its picture belong on?",
      choices: [
        "conejo (rabbit) → Animales",
        "conejo (rabbit) → Comida",
        "jardín (garden) → Ropa",
      ],
      correct: 0,
      hint: "Listen for the word conejo and remember what kind of living thing a conejo is.",
    },
    practice: {
      prompt:
        "Replay Clip 3: 'Para el almuerzo comemos una manzana dulce.' Which picture card and category mat match the spoken sentence?",
      choices: [
        "Jacket card → Ropa",
        "Apple card (manzana) → Comida",
        "Notebook card (cuaderno) → Escuela",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort the key familiar word heard in each spoken Spanish sentence into its matching category mat.",
      pairs: [
        ["'Necesito un lápiz para escribir.' (lápiz)", "Escuela (school)"],
        ["'La tortuga camina despacio.' (tortuga)", "Animales (animals)"],
        ["'Quiero una sopa de verduras.' (sopa)", "Comida (food)"],
        ["'Me pongo los zapatos azules.' (zapatos)", "Ropa (clothing)"],
      ],
    },
    check: {
      prompt:
        "You hear the sentence 'Mi gato duerme cerca de la silla' and need to sort the living creature named first. Which category fits 'gato'?",
      choices: [
        "Comida (food)",
        "Ropa (clothing)",
        "Animales (animals)",
      ],
      correct: 2,
    },
    reteach:
      "Let's use a listening spotlight on one sentence at a time. First, look at the four category headers on your desk: Comida (food), Animales (animals), Escuela (school), Ropa (clothing). Next, replay the sentence slowly: 'Hoy hace frío y llevo una chaqueta roja.' Raise a finger or tap the board when you hear a word you know — 'chaqueta' (jacket)! Picture a jacket in your mind, pick up the jacket card, and place it on the Ropa mat.",
    transfer: {
      setting: "unpacking a bilingual audio grocery and backpack list",
      prompt:
        "During a classroom game, Lingua reads aloud: 'Pon las tijeras amarillas en la caja.' Which category bin should receive the picture card named in that sentence?",
      choices: [
        "Escuela (school supplies — tijeras)",
        "Animales (pets and wildlife)",
        "Comida (snacks and fruit)",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "You hear three full Spanish sentences with replay: (1) 'El elefante bebe agua.' (2) 'Corto una naranja.' (3) 'Abro mi libro.' Which ordered list of categories matches sentences 1, 2, and 3?",
      choices: [
        "Comida, Escuela, Animales",
        "Animales, Comida, Escuela",
        "Ropa, Comida, Animales",
      ],
      correct: 1,
      rubric: {
        what: "identified familiar Spanish nouns spoken inside full sentences and sorted their picture cards into fitting categories",
        notYet:
          "Places picture cards onto categories at random without matching the familiar noun spoken in each sentence.",
        partly:
          "Sorts two of three spoken-sentence items into the right categories and fixes the third after replaying the audio.",
        yes: "Listens to three full Spanish sentences, catches the named familiar item in each, and places every picture card in its fitting category.",
      },
    },
  },

  "aivo.world-languages.3.story-who-what-where": {
    materials:
      "illustrated Spanish read-aloud story slides, three scene-builder trays (Quién / Qué hace / Dónde), and picture story cards",
    stimulus:
      "Illustrated Read-Aloud — 'La pelota de Paco': 'El sábado, Tomás y su perro Paco caminan en el parque. Paco mira una pelota verde cerca del lago. Tomás lanza la pelota y Paco salta alegremente. Después, descansan debajo de un árbol grande.'",
    teach:
      "Every short Spanish story becomes easier to follow when you build a three-part scene board: Quién (who is in the story), Qué hace (what action happens), and Dónde (where the scene takes place). As you listen to 'La pelota de Paco' with replay, catch the character names first — Tomás y su perro Paco. Next, listen for action words and familiar objects — caminan (walk), lanza la pelota (throws the ball), salta (jumps). Finally, catch the place words — en el parque (in the park), cerca del lago (near the lake), debajo de un árbol (under a tree).",
    guided: {
      prompt:
        "After listening to 'La pelota de Paco', which card belongs in the Dónde (where) tray for the opening scene?",
      choices: [
        "A green soccer ball",
        "The park near a lake (en el parque cerca del lago)",
        "A school cafeteria table",
      ],
      correct: 1,
      hint: "Listen again to the first two sentences for words that name a place.",
    },
    practice: {
      prompt:
        "Which character-and-action pair matches what actually happens in the middle of 'La pelota de Paco'?",
      choices: [
        "Paco cooks soup inside a kitchen",
        "Tomás reads a book on a bus",
        "Tomás throws the green ball and Paco jumps",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each detail from 'La pelota de Paco' into the Quién (who), Qué hace (what), or Dónde (where) story tray.",
      pairs: [
        ["Tomás y su perro Paco", "Quién (Who)"],
        ["Lanza la pelota y salta", "Qué hace (What happens)"],
        ["En el parque cerca del lago", "Dónde (Where)"],
        ["Debajo de un árbol grande", "Dónde (Where)"],
      ],
    },
    check: {
      prompt:
        "A classmate places a library card ('en la biblioteca') into the Dónde tray for 'La pelota de Paco'. Which spoken story clue shows the scene belongs outdoors instead?",
      choices: [
        "The story mentions en el parque, cerca del lago, and debajo de un árbol grande",
        "The story mentions a yellow notebook on a desk",
        "The story never names any location at all",
      ],
      correct: 0,
    },
    reteach:
      "Let's replay the story one question at a time using three color cards: blue for Quién (who), yellow for Qué hace (what), green for Dónde (where). Replay sentence one and pause: 'Tomás y su perro Paco caminan en el parque.' Put Tomás and Paco on the blue card, walking on the yellow card, and the park on the green card. Listening for one question per replay keeps every story detail clear.",
    transfer: {
      setting: "listening to a bilingual audio book in library",
      prompt:
        "You hear a new illustrated Spanish mini-story: 'Elena pinta un pájaro azul en el salón de arte. Su amigo Luis busca pinceles en la mesa.' Which scene combination agrees with the story?",
      choices: [
        "Who: Paco · What: swims · Where: at the beach",
        "Who: Elena and Luis · What: painting a blue bird and finding brushes · Where: in the art room",
        "Who: Elena · What: eats tacos · Where: in the park",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "After replaying this short Spanish read-aloud — 'La abuela Rosa planta flores amarillas en el jardín. Su gato Tito observa una mariposa.' — which complete Who / What / Where board agrees with every detail?",
      choices: [
        "Who: Tomás and Paco · What: throw a ball · Where: at the lake",
        "Who: Abuela Rosa · What: rides a bike · Where: in the classroom",
        "Who: Abuela Rosa and Tito the cat · What: planting yellow flowers and watching a butterfly · Where: in the garden",
      ],
      correct: 2,
      rubric: {
        what: "identified who, what, and where in an illustrated Spanish read-aloud and assembled matching scene cards",
        notYet:
          "Selects character, action, or setting cards that contradict the spoken Spanish story even after replay.",
        partly:
          "Matches two of the three story elements (who, what, or where) accurately and completes the third after replaying one sentence.",
        yes: "Assembles character (Quién), action (Qué hace), and place (Dónde) cards that agree completely with the Spanish read-aloud.",
      },
    },
  },

  "aivo.world-languages.3.write-symbol-set": {
    materials:
      "Spanish alphabet tiles (27 letters including ñ), alphabetical pocket chart, dry-erase board, and accessible keyboard",
    stimulus:
      "El abecedario español (27 standard letters in RAE dictionary order): a, b, c, d, e, f, g, h, i, j, k, l, m, n, ñ, o, p, q, r, s, t, u, v, w, x, y, z.",
    teach:
      "The standard Spanish alphabet — el abecedario español — has 27 letters in dictionary order. Twenty-six of those letters look just like the English alphabet, and Spanish adds one distinct letter of its own: ñ (eñe), which sits right between n and o! In modern Spanish dictionaries, two-letter sound teams like ch and ll are no longer separate alphabet letters — you look up 'chocolate' inside c and 'llave' inside l. Knowing the exact order of all 27 letters helps you write, type, and look up Spanish words smoothly.",
    guided: {
      prompt:
        "You are assembling the middle section of el abecedario español from memory: l, m, n, ___, o, p. Which Spanish letter completes that sequence?",
      choices: [
        "ll (doble ele)",
        "ch (ce hache)",
        "ñ (eñe)",
      ],
      correct: 2,
      hint: "Remember the 27th Spanish letter that wears a tilde right after n.",
    },
    practice: {
      prompt:
        "You want to place three Spanish words — 'niño', 'nube', and 'ñandú' — into standard Spanish dictionary order. Which order follows the Spanish alphabet accurately?",
      choices: [
        "niño, nube, ñandú (all n-words come before ñ)",
        "ñandú, niño, nube (ñ comes before n)",
        "nube, ñandú, niño (n and ñ mix together)",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each Spanish alphabet sequence or dictionary-order question to its exact answer.",
      pairs: [
        ["Letter right after n and before o", "ñ (eñe)"],
        ["Standard order of Spanish vowels", "a, e, i, o, u"],
        ["Dictionary section for 'lluvia'", "Under l (between li and lo)"],
        ["Dictionary section for 'chico'", "Under c (between ce and ci)"],
      ],
    },
    check: {
      prompt:
        "A student writes the Spanish alphabet segment 'm, n, o, ñ, p' from memory. Which adjustment puts the tiles into standard Spanish order?",
      choices: [
        "Remove ñ because Spanish uses only 26 letters",
        "Move ñ so it comes right after n and before o (m, n, ñ, o, p)",
        "Move o before m so vowels come first",
      ],
      correct: 1,
    },
    reteach:
      "Let's chunk the 27 Spanish letters into four manageable rhythms so they are easy to recall without a chart: Group 1 (a–g): a, b, c, d, e, f, g. Group 2 (h–ñ): h, i, j, k, l, m, n, ñ — pause and give ñ its own proud spot right at the end of Group 2! Group 3 (o–u): o, p, q, r, s, t, u. Group 4 (v–z): v, w, x, y, z. Say, write, type, or arrange one chunk at a time until all 27 tiles sit in order.",
    transfer: {
      setting: "organizing a classroom Spanish picture glossary",
      prompt:
        "Your class alphabetizes four new glossary tabs: 'mango', 'naranja', 'ñame' (yam), and 'oso'. Which tab sequence follows standard Spanish dictionary order?",
      choices: [
        "mango, ñame, naranja, oso",
        "mango, naranja, oso, ñame",
        "mango, naranja, ñame, oso",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Without a displayed chart, which letter strip shows the middle and ending sequence of el abecedario español in standard order with no missing letter?",
      choices: [
        "m, n, ñ, o, p, q, r, s, t, u, v, w, x, y, z",
        "m, n, o, p, q, r, s, t, u, v, w, x, y, z",
        "m, ñ, n, o, p, q, r, s, t, u, v, w, x, y, z",
      ],
      correct: 0,
      rubric: {
        what: "assembled or wrote the standard 27-letter Spanish alphabet in conventional dictionary order including ñ",
        notYet:
          "Omits ñ or scrambles multiple adjacent letters when assembling the Spanish alphabet without a displayed model.",
        partly:
          "Produces nearly all 27 Spanish letters in order and places ñ accurately between n and o after one reminder.",
        yes: "Writes, types, or assembles the standard 27-letter Spanish alphabet in exact conventional order from memory.",
      },
    },
  },

  // =========================================================================
  // GRADE 4 (15 skills)
  // =========================================================================

  "aivo.world-languages.4.find-borrowed-words": {
    materials:
      "etymology history cards, real-world sign and menu clippings, two-column word-journey charts, and AAC cards",
    stimulus:
      "Word History Cards — (1) 'patio': borrowed directly from Spanish patio (open inner courtyard); used on café signs for outdoor seating. (2) 'canyon': borrowed from Spanish cañón (deep gorge); used on national park maps. (3) 'chocolate': entered English through Spanish chocolate from Nahuatl xocolātl; used on bakery menus. (4) 'much': Old English mycel — NOT borrowed from Spanish mucho despite sounding alike.",
    teach:
      "Languages share words whenever communities trade, travel, cook, and live side by side. Many everyday English words on signs, maps, and menus came from Spanish — or traveled through Spanish from Indigenous languages of the Americas! For instance, 'patio' (courtyard), 'plaza' (public square), 'mosquito' (little fly), and 'canyon' (from Spanish cañón) all trace back to Spanish, while 'chocolate' and 'tomato' entered English via Spanish from Nahuatl. Still, a similar sound alone does not prove borrowing: 'much' comes from Old English, not Spanish 'mucho'. Always check a word's history card to confirm a real borrowing.",
    guided: {
      prompt:
        "You see a neighborhood café sign reading 'Patio Seating Open.' Using the Word History Cards, what is the original Spanish meaning and current everyday use of 'patio'?",
      choices: [
        "Spanish courtyard; now used on signs for an outdoor seating area",
        "Spanish roof window; now used for an indoor elevator",
        "Old English garden path; unrelated to Spanish",
      ],
      correct: 0,
      hint: "Read Card 1 on the Word History Cards to connect the Spanish origin and café sign use.",
    },
    practice: {
      prompt:
        "A student hears 'much' and 'mucho' and puts 'much' on the Spanish Borrowed Words poster alongside 'patio' and 'canyon'. What does the etymology evidence show?",
      choices: [
        "Both much and mucho were invented by the same park mapmaker",
        "Much comes from Old English and only sounds similar, so it is not a Spanish borrowing",
        "Much was borrowed from Nahuatl menus along with chocolate",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each everyday English word to its verified word-history category.",
      pairs: [
        ["plaza (town square on city signs)", "Borrowed from Spanish"],
        ["mosquito (insect on health posters)", "Borrowed from Spanish"],
        ["chocolate (bakery menu item)", "Traveled via Spanish from Nahuatl"],
        ["much (everyday quantity word)", "Similar sound, Old English origin"],
      ],
    },
    check: {
      prompt:
        "On a Southwest national park trail map, you read 'Red Rock Canyon.' Which Spanish word supplied 'canyon' and what geographic feature does it name?",
      choices: [
        "Spanish canción, meaning a folk song sung on trails",
        "Spanish carpeta, meaning a school binder",
        "Spanish cañón, meaning a deep gorge carved between cliffs",
      ],
      correct: 2,
    },
    reteach:
      "Let's trace a borrowed word with a two-box map: Origin Box → Daily-Life Box. Take 'plaza': Origin Box = Spanish plaza (an open public square in a town). Daily-Life Box = signs like 'Central Plaza' or 'Library Plaza' in neighborhoods today. Now test a look-alike like 'soap' vs. Spanish 'sopa' (soup): their histories and meanings do not match, so they do not connect with an arrow. Checking the etymology card separates genuine language journeys from coincidental sound-alikes.",
    transfer: {
      setting: "reading a community festival flyer",
      prompt:
        "A town bulletin advertises 'Evening Music at the Plaza' and 'Handmade Piñatas for Kids.' Based on word-origin clues, which statement accurately describes those highlighted words?",
      choices: [
        "Both plaza and piñata entered daily English use from Spanish-speaking traditions",
        "Neither word has any connection to Spanish language history",
        "Both words come from Old English weather terms",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A museum display lists four words: 'adobe' (sun-dried brick, from Spanish adobe), 'rodeo' (roundup, from Spanish rodear), 'patio' (courtyard), and 'much' (Old English mycel). Which word must be moved off the 'Borrowed via Spanish' board?",
      choices: [
        "adobe, because buildings never have Spanish names",
        "much, because its origin is Old English rather than Spanish",
        "rodeo, because it only appears in winter books",
      ],
      correct: 1,
      rubric: {
        what: "matched English everyday words to supplied Spanish etymologies and distinguished true borrowings from coincidental sound-alikes",
        notYet:
          "Groups words purely by matching first letters or sounds without checking the supplied word-history evidence.",
        partly:
          "Identifies genuine Spanish borrowings in everyday signs and removes a sound-alike after checking the etymology card.",
        yes: "Accurately traces borrowed Spanish words from origin to modern everyday use while separating coincidental sound-alikes with evidence.",
      },
    },
  },

  "aivo.world-languages.4.illustrated-place-description": {
    materials:
      "place-illustration sketch cards (classroom, park, favorite day), Spanish place-and-weather word mats, and writing/typing strips",
    stimulus:
      "Drawing Card — 'Mi biblioteca escolar': Illustration shows four blue tables, tall shelves packed with colorful books, two sunny windows, and students reading quietly.",
    teach:
      "When you pair a Spanish description with your own drawing of a school room, park, or favorite day, every written line should connect directly to something the reader can see or recognize in the scene. Look at 'Mi biblioteca escolar': Sentence 1 names the place ('Esta es la biblioteca de mi escuela.'). Sentence 2 describes visible furniture or objects ('Hay cuatro mesas azules y muchos libros.'). Sentence 3 adds lighting, weather, or an action ('Hace sol afuera y los estudiantes leen en silencio.'). Connecting three clear Spanish sentences to your illustration brings the picture to life.",
    guided: {
      prompt:
        "Look closely at the Drawing Card 'Mi biblioteca escolar' (four blue tables, full shelves, sunny windows, students reading). Which Spanish sentence matches a visible detail in that illustration?",
      choices: [
        "Hay una piscina grande y tres barcos rojos.",
        "Hay cuatro mesas azules y muchos libros en los estantes.",
        "Nieva mucho dentro de la cocina.",
      ],
      correct: 1,
      hint: "Count the tables and notice their color on the 'Mi biblioteca escolar' Drawing Card.",
    },
    practice: {
      prompt:
        "You draw your favorite Saturday at the park: green trees, a bright sun, and friends riding bicycles. You already wrote 'El sábado voy al parque. Hace mucho sol.' Which third connected Spanish line matches the drawing?",
      choices: [
        "Tengo fiebre y duermo en mi cama.",
        "Estudio matemáticas en un salón oscuro.",
        "Mis amigos y yo montamos en bicicleta cerca de los árboles verdes.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Pair each visible drawing detail with the Spanish descriptive line that matches it accurately.",
      pairs: [
        ["Sketch of sunny sky and playground slide", "Hace sol y jugamos en el patio."],
        ["Sketch of art room with paints and brushes", "En el salón de arte hay pinceles y pintura."],
        ["Sketch of cozy kitchen table with fruit bowl", "En la mesa hay frutas frescas y vasos de agua."],
        ["Sketch of rainy afternoon by a bedroom window", "Llueve afuera y leo un libro interesante."],
      ],
    },
    check: {
      prompt:
        "A student draws a colorful school cafeteria with yellow benches, trays of fruit, and friends chatting, then writes: 'Hay mesas amarillas. Comemos fruta. Un tiburón nada en el mar.' Which sentence breaks the match with the drawing?",
      choices: [
        "'Un tiburón nada en el mar' describes an ocean shark that is not in the cafeteria drawing",
        "'Hay mesas amarillas' because color words cannot describe benches",
        "'Comemos fruta' because food does not belong in a cafeteria",
      ],
      correct: 0,
    },
    reteach:
      "Let's use a point-and-write routine with your illustration. Touch Detail 1 on the drawing — name the place in Spanish ('Este es el parque de mi barrio.'). Touch Detail 2 — name two things you see using 'Hay...' ('Hay árboles altos y flores rojas.'). Touch Detail 3 — name what happens there or the weather ('Hace buen tiempo y caminamos con amigos.'). Checking each written line against a spot you can physically point to guarantees your sentences and art agree.",
    transfer: {
      setting: "making a bilingual classroom tour booklet",
      prompt:
        "Your class creates a welcome booklet for new families with a drawing of the science lab showing green plants by the window and microscopes on three tables. Which Spanish caption set fits the drawing?",
      choices: [
        "Este es el gimnasio. Hay pelotas de baloncesto. Nadamos en el lago.",
        "Este es el salón de ciencias. Hay plantas verdes junto a la ventana y microscopios en tres mesas.",
        "Esta es mi casa. Hay una cama azul. Cocino pasta por la noche.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "You sketch a lively neighborhood market on a sunny Sunday: red strawberries, yellow mangoes, and smiling vendors under blue tents. Which three-sentence Spanish paragraph matches your sketch cleanly?",
      choices: [
        "Voy a la escuela el lunes. Tengo un lápiz negro. Hace frío en invierno.",
        "Mi perro duerme en el sofá. Escucho música en mi cuarto. Me gustan los gatos.",
        "El domingo visito el mercado del barrio. Hace sol y hay carpas azules. Vemos fresas rojas y mangos amarillos.",
      ],
      correct: 2,
      rubric: {
        what: "wrote at least three connected Spanish sentences matching visible details in an illustrated place or favorite-day drawing",
        notYet:
          "Writes Spanish lines that contradict the illustration or produces isolated nouns without complete practiced sentences.",
        partly:
          "Pairs two accurate Spanish sentences with details in the drawing and revises a third line to fit the illustration after a cue.",
        yes: "Composes three or more connected Spanish sentences that accurately describe visible details in the paired illustration of a place or day.",
      },
    },
  },

  "aivo.world-languages.4.landmarks-foods-arts": {
    materials:
      "labeled map of Spanish-speaking countries and regions, attributed cultural source cards, and map-pin markers",
    stimulus:
      "Attributed Cultural Source Cards — (1) Machu Picchu: historic Incan stone citadel high in the Andes Mountains of Peru. (2) La Sagrada Familia: famous basilica designed by Antoni Gaudí in Barcelona, Spain. (3) Alebrijes: brightly painted wooden folk-art carvings crafted by artisans in Oaxaca, Mexico. (4) Ceviche: fresh citrus-marinated seafood dish celebrated along the coast of Peru. (5) Molas: layered reverse-appliqué textile art created by Guna women of Panama.",
    teach:
      "Across Latin America, the Caribbean, and Spain, each region has distinctive landmarks, foods, and artistic traditions rooted in its local geography and history. Using a labeled map alongside attributed source cards helps us place each example accurately instead of guessing. For example, Machu Picchu sits in the Andes of Peru, La Sagrada Familia stands in Barcelona, Spain, alebrijes come from woodcarving workshops in Oaxaca, Mexico, and molas are crafted by Guna textile artists in Panama. When you pin a card on the map, point to the source detail that explains its location.",
    guided: {
      prompt:
        "You draw the source card for 'alebrijes' — brightly painted wooden folk-art carvings. Where on the labeled map should you pin this artistic tradition?",
      choices: [
        "Barcelona, Spain",
        "The coast of Panama",
        "Oaxaca, Mexico",
      ],
      correct: 2,
      hint: "Check Cultural Source Card 3 for the Mexican state famous for carved wooden alebrijes.",
    },
    practice: {
      prompt:
        "Your partner pins 'Machu Picchu' and 'ceviche' on Peru. Using the source cards, which explanation accurately links BOTH examples to Peru's geography?",
      choices: [
        "Machu Picchu is an Incan citadel in Peru's Andes Mountains, and ceviche is a coastal Peruvian seafood dish",
        "Both Machu Picchu and ceviche are famous landmarks inside Barcelona, Spain",
        "Machu Picchu is a textile art from Panama, and ceviche is a woodcarving",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each attributed landmark, dish, or art form to its documented location on the map.",
      pairs: [
        ["La Sagrada Familia (Gaudí basilica)", "Barcelona, Spain"],
        ["Machu Picchu (Incan stone citadel)", "Andes Mountains, Peru"],
        ["Molas (layered textile art by Guna artists)", "Panama"],
        ["Alebrijes (painted folk-art carvings)", "Oaxaca, Mexico"],
      ],
    },
    check: {
      prompt:
        "A teammate wants to pin 'La Sagrada Familia' onto Mexico on the world map because Spain and Mexico both speak Spanish. How should you verify the right map pin?",
      choices: [
        "Leave it on Mexico because Spanish-speaking countries share identical landmarks",
        "Check Source Card 2 and move the pin across the Atlantic to Barcelona, Spain",
        "Move the pin to the middle of the Pacific Ocean",
      ],
      correct: 1,
    },
    reteach:
      "Let's pin two cards carefully using our two-clue rule: Clue 1 = What kind of example is it (landmark, food, or art)? Clue 2 = Which city, region, or country does the source card name? Look at 'molas': it is a layered cloth art created by Guna artists, and the card names Panama. Find Panama on the narrow land bridge between Central and South America and place the pin right there. Pointing back to the exact line on the source card confirms your map placement.",
    transfer: {
      setting: "curating a school hallway world-culture map",
      prompt:
        "A new attributed card describes 'Chichén Itzá', a Maya pyramid complex in Yucatán, Mexico, and 'paella', a saffron rice dish from Valencia, Spain. Which pair of map pins matches both cards accurately?",
      choices: [
        "Chichén Itzá → Peru · paella → Panama",
        "Chichén Itzá → Spain · paella → Mexico",
        "Chichén Itzá → Yucatán, Mexico · paella → Valencia, Spain",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "On a labeled map, you must place 'arepas' (cornmeal cakes documented in Colombia and Venezuela) and 'Machu Picchu' (Incan citadel in Peru) and explain one link from the source. Which response is accurate?",
      choices: [
        "Pin arepas in Colombia/Venezuela and Machu Picchu in Peru, noting that Machu Picchu stands in Peru's Andes Mountains",
        "Pin both arepas and Machu Picchu in Madrid, Spain, because both are European buildings",
        "Pin arepas in Antarctica and Machu Picchu in Cuba without checking the cards",
      ],
      correct: 0,
      rubric: {
        what: "placed attributed Spanish-speaking landmarks, foods, and arts on a labeled map and explained a documented link",
        notYet:
          "Places cultural cards on unattributed countries without consulting the source cards or confuses landmarks, foods, and regions.",
        partly:
          "Places two cultural examples at their accurate map locations and cites a supporting source detail after one cue.",
        yes: "Accurately places attributed cultural examples on a labeled map and explains a documented link via pointing, voice, sign, or AAC.",
      },
    },
  },

  "aivo.world-languages.4.likes-dislikes-exchange": {
    materials:
      "preference choice cards (foods, games, school subjects), Spanish likes/dislikes frames (Me gusta / Me gustan / A mí también / A mí tampoco), and Venn comparison mats",
    stimulus:
      "Preference Exchange Chart — Singular or action: 'Me gusta el ajedrez.' / 'No me gusta correr.' · Plural nouns: 'Me gustan las frutas.' / 'No me gustan las cebollas.' · Agreeing: '¡A mí también!' (Me too!) / '¡A mí tampoco!' (Me neither!) · Differing: 'A mí no.' / 'A mí sí.'",
    teach:
      "Talking about what you like and dislike in Spanish helps you discover what you and a partner have in common — and where your tastes differ! Use 'Me gusta' with a singular item or activity ('Me gusta la música', 'Me gusta nadar') and 'Me gustan' with plural items ('Me gustan las manzanas'). Listen closely to your partner's answer so you can compare accurately: if you both like science, say '¡A mí también!' If neither of you likes onions, say '¡A mí tampoco!' If one likes soccer and the other prefers drawing, note the difference politely with 'A mí no, me gusta dibujar.'",
    guided: {
      prompt:
        "Your partner says via AAC: 'Me gusta la clase de arte.' You also love art class. Which Spanish response shows you share the exact same preference?",
      choices: [
        "¡A mí también! Me gusta el arte.",
        "¡A mí tampoco! No me gusta el arte.",
        "No me gustan los lápices.",
      ],
      correct: 0,
      hint: "Look at the Agreeing section of the chart for how to say 'Me too!' to a positive like.",
    },
    practice: {
      prompt:
        "You want to say you like video games (los videojuegos — plural) and do not like spinach (las espinacas — plural). Which Spanish sentence uses the plural form 'gustan' accurately?",
      choices: [
        "Me gusta los videojuegos, pero no me gusta las espinacas.",
        "Me gustan los videojuegos, pero no me gustan las espinacas.",
        "Tengo videojuegos y soy espinacas.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each partner exchange about likes and dislikes to whether it shows a shared like, a shared dislike, or a difference.",
      pairs: [
        ["Partner: 'Me gusta la ciencia.' You: '¡A mí también!'", "Shared like (match)"],
        ["Partner: 'No me gustan las aceitunas.' You: '¡A mí tampoco!'", "Shared dislike (match)"],
        ["Partner: 'Me gusta el fútbol.' You: 'A mí no, prefiero leer.'", "Difference in preference"],
        ["Partner: 'No me gusta cantar.' You: 'A mí sí, me encanta cantar.'", "Difference in preference"],
      ],
    },
    check: {
      prompt:
        "Your partner says 'No me gusta la sopa fría,' and you also dislike cold soup. A classmate accidentally replies '¡A mí también!' Why should you switch to '¡A mí tampoco!' instead?",
      choices: [
        "Because 'tampoco' means 'I love soup'",
        "Because 'también' is only used for school subjects",
        "Because '¡A mí tampoco!' agrees with a negative dislike ('Me neither!'), while '¡A mí también!' agrees with a positive like",
      ],
      correct: 2,
    },
    reteach:
      "Let's use two thumbs-up and thumbs-down cards on a Venn mat to keep matches clear. Step 1: pick one food or game card, like 'el baloncesto'. Say or tap 'Me gusta el baloncesto' (thumbs up) or 'No me gusta el baloncesto' (thumbs down). Step 2: check your partner's card. Two thumbs up = put the card in the middle and say '¡A mí también!' Two thumbs down = put it in the middle and say '¡A mí tampoco!' One up and one down = put it on the side and say 'A mí sí' or 'A mí no'.",
    transfer: {
      setting: "planning a class game-day station",
      prompt:
        "You and your partner compare two recess options: '¿Te gusta el ajedrez?' Partner: 'Sí, me gusta.' You: '¡A mí también!' Next: '¿Te gustan las carreras?' Partner: 'No me gustan.' You: 'A mí sí.' Which game do BOTH of you like?",
      choices: [
        "El ajedrez (chess), because both partners gave a positive match",
        "Las carreras (running games), because both disliked them",
        "Neither option, because both partners disagreed on every item",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "You ask Maya: '¿Te gustan los tacos de pollo?' Maya answers: 'Sí, me gustan mucho, pero no me gusta el jugo de tomate.' You like chicken tacos too AND dislike tomato juice too. Which Spanish reply identifies both matches accurately?",
      choices: [
        "A mí no me gustan los tacos, pero sí me gusta el jugo de tomate.",
        "¡A mí también me gustan los tacos de pollo, y a mí tampoco me gusta el jugo de tomate!",
        "¡A mí tampoco me gustan los tacos de pollo, y ¡a mí también me gusta el jugo!",
      ],
      correct: 1,
      rubric: {
        what: "exchanged Spanish likes and dislikes about foods, games, or subjects and accurately identified a match or difference",
        notYet:
          "States preferences without connecting to the partner's answer or mixes up positive agreement (también) and negative agreement (tampoco).",
        partly:
          "Exchanges likes and dislikes on two choices accurately and classifies the match or difference after one reminder.",
        yes: "Exchanges accurate Spanish likes and dislikes using gusta/gustan and identifies shared matches or differences via voice, sign, or AAC.",
      },
    },
  },

  "aivo.world-languages.4.picture-talk-followups": {
    materials:
      "detailed photo-talk cards (market scene, science fair, park picnic), Spanish follow-up question fans (¿Quién?, ¿Qué?, ¿Dónde?), and acknowledgment strips",
    stimulus:
      "Photo Exchange Example — Partner's Turn 1: 'En mi foto hay dos niñas leyendo.' Missing details: Who are they? What are they reading? Where are they sitting? Good follow-ups: '¿Dónde leen las niñas?' or '¿Qué leen?' Acknowledgment replies: '¡Ah, gracias!' / '¡Qué interesante!'",
    teach:
      "Great conversations happen when you listen to what your partner tells you and ask a follow-up question about a detail they left out! Suppose your partner describes a hidden photo by saying, 'En mi foto un niño pinta un mural.' You already know who (un niño) and what (pinta un mural), so the missing clue is WHERE! Ask '¿Dónde pinta el mural?' Once your partner replies 'En la pared de la escuela', acknowledge the new detail warmly — '¡Ah, en la escuela! ¡Qué interesante!' — through speech, sign, or AAC.",
    guided: {
      prompt:
        "During a picture talk, your partner says: 'Veo a mi abuela cocinando en la cocina.' You know WHO (abuela) and WHERE (en la cocina). Which Spanish follow-up asks for the missing WHAT detail?",
      choices: [
        "¿Dónde está la cocina?",
        "¿Qué cocina la abuela?",
        "¿Quién es tu abuela otra vez?",
      ],
      correct: 1,
      hint: "Choose the Spanish question word that asks 'What?' about the cooking action.",
    },
    practice: {
      prompt:
        "Your partner says: 'Alguien toca la guitarra en el patio.' You already know WHAT (toca la guitarra) and WHERE (en el patio). Which Spanish follow-up asks for the missing WHO detail?",
      choices: [
        "¿Qué instrumento está en la foto?",
        "¿Dónde está el patio escolar?",
        "¿Quién toca la guitarra en el patio?",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each partner statement to the Spanish follow-up question that asks for the detail left out.",
      pairs: [
        ["'Dos amigos juegan hoy.' (missing place)", "¿Dónde juegan los amigos?"],
        ["'Sofía dibuja en la biblioteca.' (missing object)", "¿Qué dibuja Sofía?"],
        ["'Alguien lleva un sombrero azul en el parque.' (missing person)", "¿Quién lleva el sombrero azul?"],
        ["Partner answers: 'En el gimnasio.'", "¡Ah, en el gimnasio! ¡Gracias!"],
      ],
    },
    check: {
      prompt:
        "Partner Turn 1: 'En la foto hay un perro buscando algo en la playa.' Student asks: '¿Dónde está el perro?' Why is that follow-up NOT the strongest choice?",
      choices: [
        "The partner already told you the location ('en la playa'); asking '¿Qué busca el perro?' would uncover a missing detail instead",
        "Spanish never uses '¿Dónde?' when talking about beaches",
        "You should always ask about weather before asking about a photo",
      ],
      correct: 0,
    },
    reteach:
      "Let's keep three tiny check-off icons on your desk during picture talks: Person (¿Quién?), Action/Thing (¿Qué?), and Place (¿Dónde?). As soon as your partner speaks, place a token on the icon(s) they already answered. For example, if they say 'Mateo lee un cómic', cover Person (Mateo) and Action/Thing (lee un cómic). The uncovered icon is Place — so ask '¿Dónde lee Mateo?' Then smile, sign, or tap '¡Ah, qué bien!' when they answer.",
    transfer: {
      setting: "discussing a class field-trip photo board",
      prompt:
        "Looking at a hallway bulletin board, a friend tells you: 'En esta foto vemos una tortuga gigante.' You want to know where the class saw the tortoise and react warmly when they answer. Which Spanish turn asks the right follow-up?",
      choices: [
        "¿Qué animal grande es ese?",
        "¿Dónde vieron la tortuga gigante?",
        "Adiós, no me gustan las fotos.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "During a photo exchange, your partner says: 'Tres estudiantes construyen un puente en el salón de ciencias.' They tell you WHO, WHAT, and WHERE — then on photo two they say only: 'Dos amigos preparan algo en la mesa.' Which follow-up AND acknowledgment pair fits photo two?",
      choices: [
        "Ask '¿Dónde están los amigos?' then walk away without replying",
        "Ask '¿Quién está en la playa?' then say 'No sé'",
        "Ask '¿Qué preparan los amigos en la mesa?' and reply '¡Ah, un cartel! ¡Qué interesante!'",
      ],
      correct: 2,
      rubric: {
        what: "asked a relevant Spanish who/what/where follow-up question targeting a missing picture detail and acknowledged the partner's reply",
        notYet:
          "Repeats a detail the partner already stated or asks an unrelated question without acknowledging the new information.",
        partly:
          "Asks a fitting follow-up question about a missing picture detail independently, then adds an acknowledgment with one cue.",
        yes: "Builds a Spanish ¿Quién?/¿Qué?/¿Dónde? follow-up directly on a partner's prior turn and acknowledges the answer via speech, sign, or AAC.",
      },
    },
  },

  "aivo.world-languages.4.read-without-romanization": {
    materials:
      "authentic-orthography Spanish mini-passages (with ñ, ¿, ¡, and accent marks — zero phonetic respellings), comprehension cards, and read-aloud pacing tools",
    stimulus:
      "Nota Escolar (Spanish script only): '¡Hola, clase de cuarto grado! Mañana miércoles visitamos el jardín botánico. Llevamos cuaderno, lápiz y botella de agua. El autobús sale a las nueve de la mañana. ¿Quién quiere dibujar las flores amarillas?'",
    teach:
      "By Grade 4, you can read short Spanish notes straight from real Spanish spelling — with ñ, accented vowels (á, é, í, ó, ú), and inverted marks (¿ ¡) — without needing English phonetic respellings like 'mah-nyah-nah'. Take your own comfortable pace! Start by spotting the main purpose of the note ('Mañana miércoles visitamos el jardín botánico' = a field trip tomorrow to the botanical garden). Then check one concrete detail, such as what to bring ('cuaderno, lápiz y botella de agua') or when the bus departs ('a las nueve de la mañana').",
    guided: {
      prompt:
        "Read the Spanish 'Nota Escolar' at your own pace without any pronunciation respelling. What is the main message of this classroom note?",
      choices: [
        "The school library is closing early on Friday",
        "Students are baking sweet bread in the cafeteria",
        "The fourth-grade class is taking a trip to the botanical garden tomorrow",
      ],
      correct: 2,
      hint: "Look at the second sentence starting with 'Mañana miércoles visitamos...'.",
    },
    practice: {
      prompt:
        "Looking directly at the Spanish text of 'Nota Escolar', which three items should students bring along?",
      choices: [
        "A notebook (cuaderno), a pencil (lápiz), and a water bottle (botella de agua)",
        "A guitar (guitarra), a soccer ball (pelota), and a winter coat (abrigo)",
        "A sandwich (sándwich), two apples (manzanas), and a blanket (manta)",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Read each short Spanish line in original orthography and match it to its accurate English meaning.",
      pairs: [
        ["El autobús sale a las nueve de la mañana.", "The bus leaves at 9:00 in the morning."],
        ["Mañana miércoles visitamos el jardín.", "Tomorrow, Wednesday, we visit the garden."],
        ["¿Quién quiere dibujar las flores?", "Who wants to draw the flowers?"],
        ["Llevamos cuaderno y lápiz.", "We are bringing a notebook and pencil."],
      ],
    },
    check: {
      prompt:
        "In the original Spanish sentence 'Mañana miércoles visitamos el jardín botánico', which specific day of the week is the trip?",
      choices: [
        "Monday (lunes)",
        "Wednesday (miércoles)",
        "Sunday (domingo)",
      ],
      correct: 1,
    },
    reteach:
      "Let's read authentic Spanish print comfortably without any phonetic crutch by scanning in small chunks. Chunk 1: find names, days, and places — 'miércoles', 'jardín botánico', 'autobús'. Chunk 2: look at accented letters and ñ as friendly signposts: 'mañana' (tomorrow), 'lápiz' (pencil), 'jardín' (garden). Chunk 3: read at your own calm rhythm and restate the message in one sentence before checking one exact detail.",
    transfer: {
      setting: "reading a Spanish school-club flyer",
      prompt:
        "At your own pace, read this Spanish-only flyer: '¡Ven al Club de Ajedrez! Todos los jueves después de clases en la biblioteca. Aprendemos jugadas nuevas y compartimos merienda saludable.' What is the club's main focus and meeting day?",
      choices: [
        "A music choir meeting on Mondays in the gym",
        "A gardening club meeting on Saturdays outdoors",
        "A chess club meeting on Thursdays in the library",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Read this short Spanish-only note at your own pace: 'Querida familia: El viernes por la tarde celebramos la Feria de Ciencias en el patio. Los estudiantes presentan sus proyectos sobre el agua y las plantas a las dos.' Which choice states both the main message and one accurate detail?",
      choices: [
        "The school is hosting a Science Fair on Friday afternoon at 2:00 with student projects on water and plants",
        "The school is canceling Friday classes because of rain in the garden",
        "The school is opening a bookstore in the morning at 8:00",
      ],
      correct: 0,
      rubric: {
        what: "read a short familiar-topic Spanish text in standard orthography without transliteration and identified main message plus a detail",
        notYet:
          "Relies on English phonetic respelling or selects a main message that does not match the original Spanish passage.",
        partly:
          "Identifies the main topic directly from the Spanish script at own pace and locates a supporting detail with one prompt.",
        yes: "Reads a short familiar Spanish passage directly in standard orthography at own pace and selects both the main message and a supporting detail accurately.",
      },
    },
  },

  "aivo.world-languages.4.research-simple-sources": {
    materials:
      "paired Spanish mini-fact cards (animals and world weather), highlight strips, source-citation sticky tabs, and AAC research boards",
    stimulus:
      "Source A — Ficha de Animal ('El quetzal'): 'El quetzal vive en los bosques nublados de Guatemala y América Central. Tiene plumas verdes brillantes y pecho rojo. Come frutas pequeñas e insectos.' · Source B — Mapa y Notas de Naturaleza: 'En el bosque nublado de Guatemala llueve con frecuencia y hay muchos árboles altos donde anida el quetzal.'",
    teach:
      "Researchers do not rely on a single guess — they check TWO short sources to answer a specific question and verify their facts! Suppose your science question asks: 'Where does the quetzal live and what is its habitat like?' Source A tells you 'vive en los bosques nublados de Guatemala y América Central' (lives in cloud forests of Guatemala and Central America). Source B verifies Guatemala's cloud forest and adds 'llueve con frecuencia y hay muchos árboles altos' (it rains often and there are tall trees). Pointing to the exact line in each source proves your answer is well researched.",
    guided: {
      prompt:
        "Using Source A ('El quetzal') and Source B ('Mapa y Notas'), where does the quetzal live and which source line verifies it?",
      choices: [
        "In the rainy cloud forests of Guatemala (confirmed by both Source A and Source B)",
        "In icy Antarctic caves (confirmed by Source A)",
        "In dry sandy deserts with no trees (confirmed by Source B)",
      ],
      correct: 0,
      hint: "Compare 'bosques nublados de Guatemala' in Source A with the matching phrase in Source B.",
    },
    practice: {
      prompt:
        "A partner asks what the quetzal eats. Which source supplies that exact fact, and what is the answer?",
      choices: [
        "Source B says it eats only large ocean fish",
        "Source A says 'Come frutas pequeñas e insectos' (small fruits and insects)",
        "Neither source mentions food at all",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each research question to the Spanish source detail that answers or verifies it.",
      pairs: [
        ["What color are the quetzal's feathers?", "Source A: 'plumas verdes brillantes y pecho rojo'"],
        ["What is the weather like in its habitat?", "Source B: 'llueve con frecuencia' (rains often)"],
        ["Where does the quetzal build its nest?", "Source B: 'árboles altos donde anida' (tall trees)"],
        ["What does the quetzal eat?", "Source A: 'frutas pequeñas e insectos'"],
      ],
    },
    check: {
      prompt:
        "Look at two weather fact cards for July: Card 1 (Madrid, Spain) says 'En julio hace mucho calor y sol.' Card 2 (Buenos Aires, Argentina) says 'En julio es invierno y hace frío.' Why do both cards give accurate weather facts for the exact same month?",
      choices: [
        "Card 2 made a printing error because July is warm everywhere on Earth",
        "Spain and Argentina use different calendars with 15 months",
        "Madrid is in the Northern Hemisphere (summer in July) while Buenos Aires is in the Southern Hemisphere (winter in July)",
      ],
      correct: 2,
    },
    reteach:
      "Let's check a narrow fact question using a two-source checklist. Question: 'What do Andean condors look like and where do they fly?' Check Source 1 (Picture Caption): 'El cóndor andino tiene alas muy grandes y plumas negras con collar blanco.' Check Source 2 (Map Note): 'Vuela sobre las montañas altas de los Andes en América del Sur.' Underline the exact Spanish line that answers each piece so you can show a classmate right where your verified fact came from.",
    transfer: {
      setting: "researching South American wildlife for a class poster",
      prompt:
        "Source 1 reads: 'La llama vive en los Andes de Perú y Bolivia. Tiene lana gruesa.' Source 2 reads: 'En las montañas altas hace frío por la noche; la lana protege a la llama.' Which question do BOTH sources work together to answer?",
      choices: [
        "How thick wool helps llamas stay warm in the cold Andes mountains",
        "Which river llamas cross to reach the Atlantic Ocean",
        "Which musical instruments llamas play during festivals",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "You research Madrid vs. Buenos Aires in January. Source 1 (Madrid chart): 'Enero: invierno, 6 °C, hace frío.' Source 2 (Buenos Aires postcard): '¡Hola desde enero! Aquí es verano, hace calor y vamos al parque.' Which verified answer cites the right line for January in Buenos Aires?",
      choices: [
        "It is cold winter in Buenos Aires in January, shown by Source 1",
        "It is warm summer in Buenos Aires in January, shown by Source 2 ('Aquí es verano, hace calor')",
        "It snows heavily in Buenos Aires in January, shown by both sources",
      ],
      correct: 1,
      rubric: {
        what: "answered a narrow animal, country, or weather fact question using two short Spanish sources and cited the supporting line",
        notYet:
          "Guesses an answer from background assumptions without pointing to a label, caption, or line in either Spanish source.",
        partly:
          "Finds the accurate fact in one Spanish source and checks the second source to verify after a prompt.",
        yes: "Uses two picture-supported Spanish sources to answer a narrow question and clearly indicates the exact caption or line that supplies or verifies it.",
      },
    },
  },

  "aivo.world-languages.4.retell-story-parts": {
    materials:
      "three-panel storyboards (Al principio / Después / Al final), Spanish transition cards, and voice, sign, or AAC retelling strips",
    stimulus:
      "3-Panel Illustrated Story — 'El papalote de Diego': Panel 1 (Al principio): Diego y su hermana Ana hacen un papalote rojo en casa. · Panel 2 (Después): En el parque, el viento fuerte enreda el papalote en una rama baja. · Panel 3 (Al final): Un vecino alto les ayuda a bajarlo y el papalote vuela alto en el cielo.",
    teach:
      "Retelling a familiar Spanish story helps a listener follow the whole arc from opening to outcome. Anchor your talk with three trusty Spanish sequence markers: 'Al principio...' (At the beginning), 'Después...' or 'Luego...' (Then / Next — the middle turning point!), and 'Al final...' (At the end — how it works out!). Look at 'El papalote de Diego': 'Al principio, Diego y Ana hacen un papalote rojo. Después, el viento lo enreda en un árbol. Al final, un vecino ayuda y el papalote vuela alto.' Keeping those three turning points in order lets any listener follow via voice, sign, or AAC.",
    guided: {
      prompt:
        "Look at the three panels of 'El papalote de Diego'. Which Spanish sentence accurately retells the middle turning point (Panel 2)?",
      choices: [
        "Al principio, Diego y Ana comen fruta en casa.",
        "Después, el viento fuerte enreda el papalote en una rama baja.",
        "Al final, el papalote vuela alto en el cielo.",
      ],
      correct: 1,
      hint: "Look for the Spanish cue 'Después' paired with the problem that happens in Panel 2.",
    },
    practice: {
      prompt:
        "You already told the opening ('Al principio...') and the middle problem ('Después...'). Which sentence uses the right closing cue to finish 'El papalote de Diego'?",
      choices: [
        "Al principio, el vecino construye una casa.",
        "Antes de empezar, el papalote desaparece para siempre.",
        "Al final, un vecino ayuda a bajarlo y el papalote vuela alto.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each story-retelling sentence to its role in the three-part narrative arc.",
      pairs: [
        ["Al principio, Diego y Ana hacen un papalote rojo.", "Beginning (opening situation)"],
        ["Después, el viento enreda el papalote en una rama.", "Middle (turning point)"],
        ["Al final, el vecino ayuda y el papalote vuela alto.", "End (outcome)"],
        ["Primero, busca papel y cuerda.", "Beginning (opening situation)"],
      ],
    },
    check: {
      prompt:
        "A classmate retells 'El papalote de Diego' like this: 'Al final, hacen el papalote. Al principio, el vecino lo baja.' Why is this retelling hard for a listener to follow?",
      choices: [
        "The opening and ending events are swapped out of order, so the sequence cues do not match the story panels",
        "Spanish stories are not allowed to have three parts",
        "The word papalote means bicycle, not kite",
      ],
      correct: 0,
    },
    reteach:
      "Let's line up three color mats left to right: Green = Al principio (Start), Yellow = Después (What changed?), Blue = Al final (How did it end?). Place one picture card on each mat before speaking, signing, or pressing AAC buttons. Touch Green and say who starts and what they do. Touch Yellow and tell the surprise or change. Touch Blue and share the happy solution. Moving left to right keeps every story turning point in crystal-clear order.",
    transfer: {
      setting: "sharing a picture book with younger reading buddies",
      prompt:
        "You retell a 3-panel story about a cat named Luna: (1) Luna looks for her toy mouse, (2) she hears a squeak inside a shoe, (3) she pulls it out and plays. Which Spanish retelling presents all three parts in order?",
      choices: [
        "Al final, Luna busca su ratón. Al principio, juega con él.",
        "Al principio, Luna busca su ratón de juguete. Después, escucha un sonido dentro de un zapato. Al final, lo saca y juega.",
        "Después, Luna duerme en el jardín. Al final, pierde el zapato.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Using three picture prompts — (1) Sofía plants a bean seed in a cup, (2) she waters it by a sunny window, (3) a tall green sprout grows — which Spanish retelling covers beginning, middle, and end cleanly?",
      choices: [
        "Al final, Sofía compra una taza. Después, come frijoles.",
        "Al principio, crece una planta gigante. Al final, Sofía busca una semilla.",
        "Al principio, Sofía planta una semilla de frijol. Después, la riega junto a la ventana con sol. Al final, crece una planta verde.",
      ],
      correct: 2,
      rubric: {
        what: "retold the beginning, middle turning point, and ending of an illustrated story in order using Spanish sequence cues",
        notYet:
          "Retells only one picture panel or scrambles the beginning, middle, and end out of sequence.",
        partly:
          "Presents all three illustrated story events in order and adds Spanish sequence cues (Al principio / Después / Al final) with a visual strip.",
        yes: "Retells opening, middle turning point, and outcome in clear Spanish order using picture prompts via voice, sign, or AAC.",
      },
    },
  },

  "aivo.world-languages.4.roleplay-daily-customs": {
    materials:
      "attributed daily-custom source cards (Mexico City panadería, family mealtime, Bogotá classroom), pretend tray and paper tongs, and AAC phrase cards",
    stimulus:
      "Attributed Custom Source Cards — (Card 1: Neighborhood Panadería in Mexico City) Step 1: Greet the staff ('¡Buenos días!') and pick up a metal tray (charola) and tongs (pinzas). Step 2: Select your sweet rolls (pan dulce) with the tongs and bring the tray to the counter to pay ('Muchas gracias'). (Card 2: Mealtime Courtesy across many Spanish-speaking communities) Before or while others are eating, people politely say '¡Buen provecho!' (Enjoy your meal!).",
    teach:
      "Everyday routines — like buying bread, greeting a teacher, or wishing someone well at lunch — reflect thoughtful community customs. Our attributed source cards show real practices from specific places so we can role-play them safely and respectfully. At a traditional neighborhood panadería in Mexico City (Card 1), shoppers first greet the bakers ('¡Buenos días!'), pick up a tray (charola) and tongs (pinzas), place their chosen pan dulce on the tray with tongs, and then pay at the counter ('Muchas gracias'). During a safe classroom simulation, you can carry out each step using speech, gesture, sign, or AAC.",
    guided: {
      prompt:
        "According to Source Card 1 (Mexico City panadería), what are the first two actions a shopper takes in order after stepping through the door?",
      choices: [
        "Pay first, then leave without picking up bread",
        "Reach for rolls with bare hands, then skip greeting anyone",
        "Greet with '¡Buenos días!', pick up a tray (charola) and tongs (pinzas), then select pan dulce with the tongs",
      ],
      correct: 2,
      hint: "Follow Step 1 and Step 2 on Card 1 in exact order.",
    },
    practice: {
      prompt:
        "During our mealtime role-play based on Source Card 2, you walk past a friend's table as they begin eating lunch. Which polite Spanish phrase fits that moment?",
      choices: [
        "¡Buen provecho! (Enjoy your meal!)",
        "¡Hasta mañana, profesora!",
        "¿Cuántos cuadernos tienes?",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each everyday situation in our attributed source cards to the respectful custom or Spanish phrase that belongs with it.",
      pairs: [
        ["Entering a Mexico City panadería", "Say '¡Buenos días!' and take a charola and pinzas"],
        ["Choosing conchas and pan dulce from the shelf", "Use the tongs (pinzas) to place bread on the tray"],
        ["Greeting classmates who are beginning their meal", "Say '¡Buen provecho!'"],
        ["Finishing payment at the bakery counter", "Say 'Muchas gracias, ¡hasta luego!'"],
      ],
    },
    check: {
      prompt:
        "In the bakery role-play, a student hands an empty tray to the cashier before selecting bread with the tongs. Which adjustment matches the order on Source Card 1?",
      choices: [
        "Skip the cashier completely and walk back to the door",
        "First greet and use the tongs to place pan dulce on the tray, then bring the tray to the counter to pay",
        "Ask the cashier to say '¡Buen provecho!' to the tongs",
      ],
      correct: 1,
    },
    reteach:
      "Let's rehearse our two-step custom routine slowly with numbered action cards: [1] Greet + Tools → [2] Select + Counter. For the Mexico City panadería, hold Card 1: wave or tap '¡Buenos días!' and pretend to pick up the tray and tongs. Hold Card 2: use the tongs to set a paper concha on the tray, bring it to the counter, and share 'Muchas gracias.' Following the numbered steps from the named source makes everyday cultural role-plays clear and respectful.",
    transfer: {
      setting: "practicing a Bogotá classroom morning greeting",
      prompt:
        "A new attributed card describes a morning routine at a school in Bogotá, Colombia: when the teacher enters, students greet respectfully ('¡Buenos días, profesora!'), listen for the morning welcome, and settle at their desks. Which two-action sequence follows that card?",
      choices: [
        "Pack up backpacks and say '¡Buenas noches!'",
        "Ignore the teacher's entrance and eat pan dulce at the door",
        "Share '¡Buenos días, profesora!' (by voice, wave, sign, or AAC), then listen and get ready for class",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "In a safe panadería role-play using Source Card 1, you already greeted the baker with '¡Buenos días!' and picked up the charola and pinzas. Which next pair of actions completes the routine accurately in order?",
      choices: [
        "Use the pinzas to place two paper rolls on the charola, then take the tray to the counter and say 'Muchas gracias'",
        "Set the pinzas on the floor and ask for a bus ticket",
        "Say '¡Buen provecho!' to the door and leave the empty tray behind",
      ],
      correct: 0,
      rubric: {
        what: "carried out two everyday cultural routine actions in accurate order based on an attributed Spanish-speaking community source",
        notYet:
          "Performs actions out of sequence or adds steps unsupported by the named community source card.",
        partly:
          "Completes the first routine action accurately from the source card and finishes the second action in order after one prompt.",
        yes: "Role-plays two everyday routine actions in the exact order supported by the named source via speech, gesture, sign, or AAC.",
      },
    },
  },

  "aivo.world-languages.4.scan-authentic-details": {
    materials:
      "authentic-format Spanish event flyers, museum tickets, and café menus, detail-hunt cards, and highlighter strips",
    stimulus:
      "Authentic-Style Flyer — 'Feria del Libro Infantil': Fecha: sábado 14 de mayo · Hora: 10:30 a 16:00 · Lugar: Biblioteca Municipal · Entrada: gratis (taller de dibujo: 5 euros) · Invitada especial: autora Elena Cruz.",
    teach:
      "You do not need to read every line of a Spanish flyer, ticket, or menu from start to finish when you only need ONE specific fact! Scanning means letting your eyes jump straight to label clues like 'Fecha:' (date), 'Hora:' (time), 'Lugar:' (place), and 'Entrada:' or '$' / 'euros' / 'pesos' (price). Notice two helpful Spanish conventions: dates put the DAY before the MONTH ('14 de mayo' = May 14), and months and days of the week are lowercase ('sábado', 'mayo'). Always record the detail together with its unit or label!",
    guided: {
      prompt:
        "Scan the 'Feria del Libro Infantil' flyer for the event date. Which date with its matching day and month appears next to 'Fecha:'?",
      choices: [
        "sábado 14 de mayo (Saturday, May 14)",
        "domingo 5 de marzo (Sunday, March 5)",
        "lunes 10 de mayo (Monday, May 10)",
      ],
      correct: 0,
      hint: "Jump straight to the bold label 'Fecha:' near the top of the flyer.",
    },
    practice: {
      prompt:
        "Your family wants to attend the drawing workshop ('taller de dibujo') at the book fair. Scan the 'Entrada:' line on the flyer — what is the cost with its exact currency unit?",
      choices: [
        "14 euros",
        "5 euros",
        "10:30 pesos",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each specific scanning question to the exact detail and label located on the 'Feria del Libro Infantil' flyer.",
      pairs: [
        ["What time does the book fair open?", "Hora: 10:30"],
        ["Where is the book fair held?", "Lugar: Biblioteca Municipal"],
        ["Who is the special guest author?", "Invitada especial: Elena Cruz"],
        ["How much is general admission?", "Entrada: gratis (free)"],
      ],
    },
    check: {
      prompt:
        "A student scans a train ticket reading 'Fecha: 8 de abril · Precio: 12 euros · Andén: 4' and writes just '4' for the ticket price. What scanning mistake happened?",
      choices: [
        "April is the fourth month so the ticket costs 4 euros",
        "Train tickets never list a price in Spanish",
        "They copied the platform number ('Andén: 4') instead of the 'Precio: 12 euros' line with its currency unit",
      ],
      correct: 2,
    },
    reteach:
      "Let's practice scanning like a laser pointer! Step 1: pick the Spanish keyword you need — 'Fecha' for date, 'Hora' for time, 'Precio' or 'Entrada' for cost, 'Lugar' for location. Step 2: slide your finger down ONLY the left side of the flyer until your finger hits that exact keyword. Step 3: read right across that single line and copy the number PLUS its unit (like '5 euros' or '14 de mayo'). Checking the label stops mix-ups between dates, times, and prices.",
    transfer: {
      setting: "checking a museum admission ticket",
      prompt:
        "A Spanish museum ticket prints: 'Museo de Ciencias Naturales · Día: 22 de octubre · Acceso: 11:00 · Boleto infantil: 40 pesos · Sala: Dinosaurios.' If someone asks how much a child's ticket costs, which exact answer includes the right unit?",
      choices: [
        "40 pesos (found next to 'Boleto infantil:')",
        "22 pesos (found next to 'Día:')",
        "11 euros (found next to 'Acceso:')",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Scan this Spanish café menu notice: 'Café La Palma · Abierto: martes a domingo, 8:00–17:00 · Empanada: 35 pesos · Licuado de fresa: 45 pesos · Pan dulce: 20 pesos.' Where is the price of a strawberry smoothie ('licuado de fresa') and what is the exact amount with unit?",
      choices: [
        "35 pesos, listed next to Empanada",
        "45 pesos, listed next to Licuado de fresa",
        "17 pesos, listed next to Abierto",
      ],
      correct: 1,
      rubric: {
        what: "scanned an authentic-format Spanish flyer, ticket, or menu to locate a requested price, date, time, or name with its unit or label",
        notYet:
          "Copies an unrelated number from another line or omits the unit/label needed to verify the requested detail.",
        partly:
          "Finds the requested Spanish line on the flyer or menu and records the matching detail with its unit after one reminder.",
        yes: "Accurately scans an authentic Spanish notice, records the exact detail with its unit or label, and points to its location.",
      },
    },
  },

  "aivo.world-languages.4.school-day-presentation": {
    materials:
      "5-card visual school-day storyboard (morning, recess, library, afternoon, favorite class), Spanish schedule phrase strips, and AAC presentation deck",
    stimulus:
      "Visual Storyboard — 'Mi día escolar': Card 1 (Clock 8:30 / Math) 'Por la mañana tengo matemáticas.' · Card 2 (Clock 10:15 / Playground) 'A las diez y cuarto tenemos recreo.' · Card 3 (Books) 'Después leo en la biblioteca.' · Card 4 (Paintbrush) 'Por la tarde tengo clase de arte.' · Card 5 (Microscope with Star) 'Mi clase favorita es ciencias.'",
    teach:
      "Giving a five-sentence Spanish presentation about your school day or interests is much easier for an audience to follow when your visuals and your words move together! Prepare five practiced sentences in time order, matching each sentence to one picture card: morning class, recess, midday reading, afternoon subject, and favorite part of the day. Every time the topic or time of day shifts, point to or slide forward the next visual card while sharing the Spanish sentence via voice, sign, or AAC.",
    guided: {
      prompt:
        "During your 'Mi día escolar' talk, you just finished Card 1 ('Por la mañana tengo matemáticas') and now switch to Card 2 showing the playground at 10:15. Which Spanish sentence matches Card 2?",
      choices: [
        "Por la tarde tengo clase de arte.",
        "A las diez y cuarto tenemos recreo.",
        "Me llamo matemáticas y vivo en el patio.",
      ],
      correct: 1,
      hint: "Check Card 2 on the Visual Storyboard for the recess sentence.",
    },
    practice: {
      prompt:
        "A student has rehearsed four sentences about their school day (arrival, math, lunch, music) and needs a fifth closing sentence naming a favorite class with a star visual. Which Spanish sentence completes the five-sentence talk?",
      choices: [
        "Hay dos sillas en mi casa.",
        "¿Dónde está la biblioteca escolar?",
        "Mi clase favorita es ciencias porque hacemos experimentos.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each visual presentation card to the Spanish school-day sentence that belongs with it.",
      pairs: [
        ["Card showing 8:30 clock and numbers", "Por la mañana tengo matemáticas."],
        ["Card showing books and quiet reading rug", "Después leo en la biblioteca."],
        ["Card showing easel, brushes, and afternoon sun", "Por la tarde tengo clase de arte."],
        ["Card showing music notes with a gold star", "Mi clase favorita es música."],
      ],
    },
    check: {
      prompt:
        "While presenting five Spanish sentences about their day, a speaker leaves Card 1 (math) displayed the entire time even while talking about recess, art, and favorite subjects. What simple adjustment makes the presentation clearer?",
      choices: [
        "Point to or reveal each matching visual card whenever the time of day or subject changes",
        "Remove all five pictures so the audience has no visual cues",
        "Repeat only Card 1 five times in a row",
      ],
      correct: 0,
    },
    reteach:
      "Let's rehearse your five sentences using a five-step road map laid left to right on your desk. Step 1 (Morning): 'Por la mañana tengo...' Step 2 (Recess/Mid-morning): 'A las diez tenemos...' Step 3 (Lunch/Library): 'Después almuerzo o leo...' Step 4 (Afternoon): 'Por la tarde tengo...' Step 5 (Favorite): 'Mi clase favorita es...' Tap each card in order as you speak, sign, or press your AAC phrases so your audience travels smoothly through your whole school day.",
    transfer: {
      setting: "presenting an all-about-me poster at family night",
      prompt:
        "For an 'All About Me' bilingual showcase, you build a 5-card visual strip covering name, age, morning subject, afternoon hobby, and favorite weekend activity. Which sentence fits Card 4 (afternoon hobby with a guitar visual)?",
      choices: [
        "Tengo diez años en la escuela.",
        "Por la tarde practico la guitarra en casa.",
        "Por la mañana desayuno cereales.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which rehearsed five-sentence Spanish outline covers a complete school day in sensible time order with a clear visual cue for each shift?",
      choices: [
        "Hola. Adiós. Lápiz. Libro. Recreo.",
        "Por la tarde duermo. Por la mañana ceno. Me gusta lunes. Tengo silla. Adiós.",
        "¡Hola! Por la mañana tengo lectura. A las diez tenemos recreo. Después como en la cafetería. Por la tarde tengo música, y mi clase favorita es ciencias.",
      ],
      correct: 2,
      rubric: {
        what: "presented five or more rehearsed Spanish sentences about a school day or interests while cueing matching visuals at topic shifts",
        notYet:
          "Shares fewer than three practiced sentences or presents sentences disconnected from the displayed visual cards.",
        partly:
          "Delivers four to five practiced Spanish sentences accurately and shifts visual pointers on cue when topics change.",
        yes: "Presents at least five connected, practiced Spanish sentences via voice, sign, or AAC, clearly pointing to a supporting visual at each time or topic shift.",
      },
    },
  },

  "aivo.world-languages.4.sequence-dialogue-frames": {
    materials:
      "3-frame illustrated conversation cards, replayable two-speaker Spanish dialogue audio clips, and numbered sequencing trays (1, 2, 3)",
    stimulus:
      "Spoken 2-Speaker Dialogue (with replay) — 'En la biblioteca': Turn 1 (Nora): '¡Hola, Señor Ruiz! Busco un libro sobre planetas.' · Turn 2 (Señor Ruiz): '¡Hola, Nora! Aquí tienes dos libros de astronomía en la mesa verde.' · Turn 3 (Nora): '¡Muchas gracias! Me gusta este libro sobre Marte. ¡Hasta luego!'",
    teach:
      "Listening to two speakers in Spanish is like watching a short movie — each turn gives you a clue about what happens first, next, and last! Replay the dialogue calmly and listen for conversation anchors: greetings and requests ('¡Hola!', 'Busco...') usually happen in Frame 1; offering or showing an answer ('Aquí tienes...') happens in Frame 2; thanking and saying goodbye ('¡Muchas gracias!', '¡Hasta luego!') happen in Frame 3. Matching those spoken cues lets you arrange the three picture frames in the exact order of the exchange.",
    guided: {
      prompt:
        "Replay 'En la biblioteca'. Look at three scrambled picture frames: (A) Nora waves goodbye holding a Mars book, (B) Nora walks up to the desk asking about planets, (C) Señor Ruiz hands two astronomy books on a green table. Which frame belongs in Spot 1?",
      choices: [
        "Frame A (waving goodbye with the Mars book)",
        "Frame C (handing over two astronomy books)",
        "Frame B (walking up to the desk and asking for a planet book)",
      ],
      correct: 2,
      hint: "Listen to Turn 1 again: Nora starts with '¡Hola!' and says what she is looking for ('Busco un libro').",
    },
    practice: {
      prompt:
        "In 'En la biblioteca', which exact order (1 → 2 → 3) arranges Frames A (waving goodbye), B (asking at the desk), and C (receiving two books on the green table)?",
      choices: [
        "B → C → A",
        "A → B → C",
        "C → A → B",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each spoken Spanish dialogue anchor to the conversation position where it belongs.",
      pairs: [
        ["'¡Hola! ¿Dónde están las manzanas?'", "Frame 1 (Opening request)"],
        ["'Aquí están, en la canasta roja.'", "Frame 2 (Helpful response/action)"],
        ["'¡Muchas gracias! ¡Hasta pronto!'", "Frame 3 (Thanks and closing)"],
        ["'Buenos días, necesito un lápiz, por favor.'", "Frame 1 (Opening request)"],
      ],
    },
    check: {
      prompt:
        "A classmate hears a fruit-stand dialogue: (1) 'Buenos días, quisiera dos naranjas.' (2) 'Aquí tienes dos naranjas frescas.' (3) 'Gracias, ¡adiós!' They place the goodbye frame first. Which spoken clue shows them why goodbye comes last?",
      choices: [
        "The word 'naranjas' always means goodbye",
        "The exchange opens with 'Buenos días' (hello) and closes with 'Gracias, ¡adiós!' (thanks and bye)",
        "Two speakers always say goodbye before asking for fruit",
      ],
      correct: 1,
    },
    reteach:
      "Let's replay the dialogue three short times — once for each frame tray! Replay 1: listen only to the opening greeting and question ('¡Hola!... Busco...'), then drop the matching card into Tray 1. Replay 2: listen for the second speaker's action ('Aquí tienes...'), then drop that card into Tray 2. Replay 3: listen for 'Gracias' or 'Adiós', then drop the closing picture into Tray 3. Checking one turn per replay keeps the sequence rock solid.",
    transfer: {
      setting: "following a recorded classmate recess dialogue",
      prompt:
        "You replay a playground dialogue: (1) Leo: '¿Quieres jugar al fútbol, Maya?' (2) Maya: '¡Sí! Vamos por la pelota azul.' (3) Leo: '¡Listo! Te paso la pelota.' Which picture order matches the dialogue?",
      choices: [
        "Passing the ball → walking to get the ball → asking to play",
        "Walking to get the ball → asking to play → passing the ball",
        "Asking to play → walking to get the blue ball → passing the ball",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Replay this exchange at an art table: (1) Sara: 'Disculpa, ¿tienes tijeras?' (2) Luis: 'Sí, aquí tienes las tijeras verdes.' (3) Sara: 'Gracias, Luis. Ahora corto el papel amarillo.' Which ordered sequence of picture frames agrees with every turn?",
      choices: [
        "Sara asks Luis for scissors → Luis hands over green scissors → Sara cuts yellow paper",
        "Sara cuts yellow paper → Sara asks Luis for scissors → Luis hands over green scissors",
        "Luis hands over green scissors → Sara cuts yellow paper → Sara asks for scissors",
      ],
      correct: 0,
      rubric: {
        what: "sequenced three picture frames accurately to match the spoken turns of a short two-speaker Spanish dialogue",
        notYet:
          "Places picture frames without aligning greetings, middle responses, and closings to the replayed Spanish turns.",
        partly:
          "Identifies the opening and closing frames accurately and verifies the middle frame after replaying the audio.",
        yes: "Arranges all three picture frames in the exact order established by the spoken Spanish dialogue turns after replay.",
      },
    },
  },

  "aivo.world-languages.4.sequence-story-events": {
    materials:
      "short illustrated Spanish storybooks, printed time-cue cards (Primero, Después, Más tarde, Finalmente), and 3-event sequencing boards",
    stimulus:
      "Printed Story — 'La receta del jardín': 'Primero, Mateo y su abuelo lavan tomates y pepinos frescos del jardín. Después, cortan las verduras con cuidado en un plato grande. Más tarde, añaden jugo de limón y un poco de sal. Finalmente, comparten la ensalada fresca en la mesa del patio.'",
    teach:
      "When you read a short illustrated Spanish story, printed time words act like road signs showing which event happens before another! Scan the text of 'La receta del jardín' for those bold transition cues: 'Primero' (First — washing tomatoes and cucumbers), 'Después' (Next — chopping vegetables onto a big plate), 'Más tarde' (Later — adding lime juice and salt), and 'Finalmente' (Finally — sharing the salad at the patio table). Matching each event card to its printed transition sentence proves your sequence is grounded right in the text.",
    guided: {
      prompt:
        "In 'La receta del jardín', which printed time cue introduces the moment Mateo and his grandfather add lime juice and salt?",
      choices: [
        "Más tarde (Later)",
        "Primero (First)",
        "Finalmente (Finally)",
      ],
      correct: 0,
      hint: "Find the sentence mentioning 'jugo de limón' in the printed story and check its opening words.",
    },
    practice: {
      prompt:
        "Three event cards from 'La receta del jardín' are mixed on your desk: (X) Sharing salad at the patio table, (Y) Washing fresh tomatoes and cucumbers, (Z) Chopping vegetables onto a plate. Which printed order matches the story?",
      choices: [
        "X → Y → Z",
        "Y → Z → X",
        "Z → X → Y",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each printed Spanish transition sentence from 'La receta del jardín' to its sequence position.",
      pairs: [
        ["Primero, lavan tomates y pepinos.", "Event 1 (First)"],
        ["Después, cortan las verduras.", "Event 2 (Second)"],
        ["Más tarde, añaden jugo de limón.", "Event 3 (Third)"],
        ["Finalmente, comparten la ensalada.", "Event 4 (Last)"],
      ],
    },
    check: {
      prompt:
        "A reader places the card 'Chopping vegetables' BEFORE 'Washing tomatoes and cucumbers'. Which printed Spanish sentence proves washing happens earlier?",
      choices: [
        "'Finalmente, comparten la ensalada fresca.'",
        "'Más tarde, añaden jugo de limón.'",
        "'Primero, Mateo y su abuelo lavan tomates y pepinos frescos del jardín.'",
      ],
      correct: 2,
    },
    reteach:
      "Let's underline every Spanish time signal in the printed passage before touching a single event card! Draw a box around 'Primero', 'Después', 'Más tarde', and 'Finalmente'. Now read just the boxed word plus the verb right after it: Primero → lavan (wash), Después → cortan (cut), Más tarde → añaden (add), Finalmente → comparten (share). Line up your picture cards to match those four verbs in order.",
    transfer: {
      setting: "following a printed Spanish craft story in library",
      prompt:
        "Read this mini-story: 'Primero, Clara busca hojas secas en el parque. Luego, pega las hojas en una cartulina blanca. Al final, escribe el nombre de cada árbol.' Which transition cue connects collecting leaves to gluing them onto poster board?",
      choices: [
        "Luego ('Luego, pega las hojas en una cartulina blanca')",
        "Primero ('Primero, Clara busca hojas secas')",
        "Al final ('Al final, escribe el nombre')",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read this short Spanish story: 'Primero, el club de arte mezcla pintura azul y amarilla. Después, pintan un río verde en el mural. Finalmente, limpian los pinceles con agua.' Which ordered event list AND matched transition sentence are both accurate?",
      choices: [
        "Clean brushes → paint river → mix paint; transition: 'Primero, limpian los pinceles'",
        "Mix blue and yellow paint → paint a green river → clean brushes; transition: 'Después, pintan un río verde en el mural'",
        "Paint river → clean brushes → mix paint; transition: 'Finalmente, mezcla pintura'",
      ],
      correct: 1,
      rubric: {
        what: "sequenced three events from a short printed Spanish story and matched a printed time cue or sentence to a transition",
        notYet:
          "Arranges event cards out of story order without referring to printed Spanish time words.",
        partly:
          "Sequences the three story cards accurately and points to the matching Spanish time-cue sentence after one reminder.",
        yes: "Reads a short Spanish story, arranges three event cards in exact printed order, and matches a printed transition cue accurately.",
      },
    },
  },

  "aivo.world-languages.4.spell-without-model": {
    materials:
      "picture-prompt spelling cards, Spanish diacritic tiles (á, é, í, ó, ú, ñ, ü), whiteboards, and accessible Spanish keyboards",
    stimulus:
      "Meaning-Changing Mark Examples (review before closing the reference): papá (dad) vs. papa (potato) · sí (yes) vs. si (if) · él (he) vs. el (the) · piñata (tilde on ñ) · pingüino (two dots ü so u is pronounced) · lápiz (accent on á) · árbol (accent on á) · música (accent on ú).",
    teach:
      "In Spanish, accent marks (tildes), the wave over ñ, and the two dots over ü are not optional decorations — they protect the sound and exact meaning of a word! Look how much a single mark matters: 'papá' with an accent on the last a means dad, while 'papa' without an accent means potato! Similarly, 'sí' means yes while 'si' means if, 'él' means he while 'el' means the, 'mañana' needs ñ for its /ny/ sound, and 'pingüino' needs ü so you pronounce the u sound (/gwee/). When spelling practiced words without a model, check every special mark carefully.",
    guided: {
      prompt:
        "You are writing a Mother's and Father's Day card in Spanish without a printed model and want to spell the word meaning 'dad' — NOT 'potato'. Which spelling preserves the intended meaning?",
      choices: [
        "papa",
        "papá",
        "pápa",
      ],
      correct: 1,
      hint: "Remember which syllable carries the stress and accent mark in 'papá' (dad).",
    },
    practice: {
      prompt:
        "Look at a picture of a smiling penguin with no word label beneath it. Which Spanish spelling includes the special mark that keeps the /w/ sound pronounced in 'gwee'?",
      choices: [
        "pinguino",
        "piñguino",
        "pingüino",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each meaning or picture clue to the accurately spelled Spanish word with its special mark.",
      pairs: [
        ["Picture of a yes-check mark (yes, not 'if')", "sí"],
        ["Picture of a tree (stress on first syllable)", "árbol"],
        ["Picture of a party piñata (/ny/ sound)", "piñata"],
        ["Picture of musical notes (stress on first syllable)", "música"],
      ],
    },
    check: {
      prompt:
        "A student writes from memory: 'El tiene un lapiz y escucha musica.' Which revised version restores ALL three missing Spanish accent marks accurately?",
      choices: [
        "Él tiene un lápiz y escucha música.",
        "El tiéne un lapíz y escuchá musica.",
        "Él tiéne un lapiz y escucha músíca.",
      ],
      correct: 0,
    },
    reteach:
      "Let's use a two-pass spelling check whenever you write or type Spanish words without a model. Pass 1: spell the base letters smoothly by syllables — ma-ña-na, lá-piz, ár-bol, sá-ba-do. Pass 2: run the Special Mark Scanner! Ask three quick questions: (1) Do I hear /ny/? Add ñ (mañana, niña, piña). (2) Do I hear /gwee/? Add ü (pingüino). (3) Does the word need an accent mark to keep its meaning or stress right (papá, sí, él, lápiz, música)? Scanning once before finishing locks in accurate Spanish spelling.",
    transfer: {
      setting: "labeling a classroom calendar and supply bins",
      prompt:
        "Without a printed word wall, you label Saturday on the Spanish class calendar and the pencil bin. Which pair spells both practiced words with their required accent marks?",
      choices: [
        "sabado y lapiz",
        "sábado y lápiz",
        "sabádo y lapíz",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Given three pictures without printed words — (1) dad, (2) tree, (3) tomorrow/morning calendar — which trio spells all three Spanish words accurately with every required mark?",
      choices: [
        "papa, arbol, manana",
        "pápa, arból, mañána",
        "papá, árbol, mañana",
      ],
      correct: 2,
      rubric: {
        what: "spelled practiced Spanish words without a model, including required accents, ñ, and ü marks that preserve meaning and sound",
        notYet:
          "Omits Spanish diacritical marks (accents, ñ, ü) across practiced words, changing word meaning or pronunciation.",
        partly:
          "Spells two of three practiced Spanish words with accurate marks from memory and repairs the third mark after a scanner cue.",
        yes: "Produces three practiced Spanish words without a printed model, accurately including every mark needed to preserve intended meaning.",
      },
    },
  },

  "aivo.world-languages.4.write-simple-invitation": {
    materials:
      "Spanish invitation and thank-you card templates, opening/closing phrase bank, event-detail checklist (Qué / Cuándo / Dónde), and writing or typing boards",
    stimulus:
      "Sample Spanish Invitation: 'Querida Sofía, Te invito a mi fiesta de lectura. Es el sábado 12 de abril a las tres de la tarde en la biblioteca del barrio. ¡Espero verte! Un abrazo, Mateo.' · Sample Thank-You Note: 'Querido Tío Carlos, Muchas gracias por el libro de dinosaurios. ¡Me gusta mucho! Tu sobrina, Elena.'",
    teach:
      "A great Spanish invitation or thank-you note lets your reader know right away who it is for, why you are writing, and what to do next! Start with a warm opening matching your reader ('Querida Sofía,' for a female friend, 'Querido Mateo,' for a male friend, or '¡Hola, amigos!' for a group). For an invitation, include the three action details your guest needs: Qué (what event), Cuándo (day, date, and time), and Dónde (where). For a thank-you note, say 'Muchas gracias por...' and name the exact gift or help. Finish with a friendly closing like 'Un abrazo,' or 'Hasta pronto,' and sign your name.",
    guided: {
      prompt:
        "Look at Mateo's Sample Spanish Invitation to Sofía. Which piece of information tells Sofía WHERE to go?",
      choices: [
        "Un abrazo, Mateo",
        "el sábado 12 de abril",
        "en la biblioteca del barrio",
      ],
      correct: 2,
      hint: "Find the phrase starting with 'en la...' that names the location.",
    },
    practice: {
      prompt:
        "You want to write a Spanish invitation to your friend Luis for a park picnic on Sunday, May 5 at 2:00 PM. Which draft includes a fitting opening, all three action details (what, when, where), and a closing?",
      choices: [
        "Querido Luis, Te invito a un picnic el domingo 5 de mayo a las dos en el parque central. ¡Hasta pronto! Tu amigo, Diego.",
        "Querido Luis, Me gustan los parques. Un abrazo, Diego.",
        "¡Hola! El picnic es divertido. Gracias.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each Spanish note line to its structural part in an invitation or thank-you card.",
      pairs: [
        ["Querida Abuela Rosa,", "Opening greeting"],
        ["Muchas gracias por las pinturas nuevas.", "Thank-you purpose detail"],
        ["El viernes 18 de octubre a las cuatro en mi escuela.", "When and where details"],
        ["Un abrazo, Lucía", "Friendly closing and signature"],
      ],
    },
    check: {
      prompt:
        "Read this student's invitation draft: '¡Hola, Ana! Te invito a jugar al ajedrez en el parque. Hasta pronto, Leo.' Why can Ana NOT yet act on this invitation?",
      choices: [
        "It uses an opening greeting at the start",
        "It leaves out WHEN (the day and time) to meet at the park",
        "It names the game they want to play",
      ],
      correct: 1,
    },
    reteach:
      "Let's check every card with a 4-box note builder before you deliver it! Box 1 (Opening): 'Querido/a [Nombre],' or '¡Hola, [Nombre]!'. Box 2 (Purpose): 'Te invito a...' OR 'Muchas gracias por...'. Box 3 (Key Details): for invitations add day + time + place; for thank-you notes add one nice sentence about the gift ('¡Me gusta mucho!'). Box 4 (Closing + Name): 'Un abrazo,' or 'Hasta pronto,' plus your name. Checking all four boxes guarantees your reader can act right away!",
    transfer: {
      setting: "inviting a partner class to a science showcase",
      prompt:
        "Your class sends a Spanish invitation to Grade 3 for a plant exhibit on Wednesday, April 9 at 10:00 in Room 12. Which note gives the partner class every detail they need?",
      choices: [
        "Queridos amigos, Muchas gracias por las flores. Adiós.",
        "¡Hola! Tenemos plantas verdes en la escuela. Un abrazo.",
        "¡Hola, amigos de tercer grado! Los invitamos a nuestra exposición de plantas el miércoles 9 de abril a las diez en el salón 12. ¡Hasta pronto! Cuarto grado.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Your aunt Clara sent you a Spanish comic book for your birthday. Which thank-you note includes a suitable opening, clear thanks naming the gift, a warm reaction, and a fitting closing?",
      choices: [
        "Querida Tía Clara, Muchas gracias por el cómic en español. ¡Es muy divertido! Un abrazo, Sofía.",
        "Querido Tío Clara, Te invito el lunes al parque. Adiós.",
        "Gracias cómic. Sofía.",
      ],
      correct: 0,
      rubric: {
        what: "drafted a Spanish invitation or thank-you note with suitable opening, closing, and complete actionable reader details",
        notYet:
          "Writes a note missing both the opening/closing frame and essential details (such as when/where or what the thanks is for).",
        partly:
          "Includes an appropriate Spanish opening, closing, and purpose, then adds one missing detail (time or location) after checking the checklist.",
        yes: "Writes a complete Spanish invitation or thank-you note with fitting opening, closing, and every detail the reader needs to respond or act.",
      },
    },
  },

  // =========================================================================
  // GRADE 5 (15 skills)
  // =========================================================================

  "aivo.world-languages.5.apply-punctuation-rules": {
    materials:
      "Spanish punctuation and capitalization editing strips, inverted-mark tiles (¿ ¡ ? !), and sentence drafting cards",
    stimulus:
      "Spanish Conventions Guide: (1) Questions wrap inside ¿...? and exclamations wrap inside ¡...! right where the question or exclamation begins ('Hola, ¿cómo estás?'). (2) Days of the week ('lunes'), months ('octubre'), and languages ('español') stay LOWERCASE unless they begin a sentence. (3) Sentences begin with a capital letter and end with a period, ? or !.",
    teach:
      "Spanish writing uses two signature visual conventions that help readers hear the exact tone before they reach the end of a sentence! First, questions open with an inverted question mark (¿) and exclamations open with an inverted exclamation mark (¡) right where the question or exclamation starts — even mid-sentence, as in 'Buenos días, ¿tienes tu libro?' Second, unlike English, Spanish keeps days of the week ('martes'), months ('abril'), and languages ('español', 'inglés') in lowercase unless they are the very first word of a sentence. Applying both rules makes your Spanish writing polished and readable.",
    guided: {
      prompt:
        "You want to write an original Spanish question asking a classmate about Friday's Spanish class. Which sentence applies BOTH inverted punctuation and Spanish lowercase rules accurately?",
      choices: [
        "¿Tenemos clase de español el viernes?",
        "Tenemos clase de Español el Viernes?",
        "¿tenemos clase de Español el Viernes!",
      ],
      correct: 0,
      hint: "Check for ¿ at the start, ? at the end, and lowercase letters on both español and viernes.",
    },
    practice: {
      prompt:
        "A student wants to greet a friend first and then ask where the museum is inside one Spanish sentence. Where does the opening inverted question mark (¿) belong?",
      choices: [
        "At the end of the sentence right next to the period",
        "Right before the question part begins: 'Hola, Mateo, ¿dónde está el museo?'",
        "Nowhere, because Spanish only puts ¿ on one-word questions",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each Spanish sentence edit to the specific punctuation or capitalization convention it applies.",
      pairs: [
        ["'¡Qué bonito mural!'", "Opening ¡ and closing ! frame an exclamation"],
        ["'El martes estudiamos español.'", "Days of the week and languages stay lowercase"],
        ["'Perdón, ¿puedes repetir?'", "Opening ¿ starts where the question begins mid-sentence"],
        ["'En noviembre celebramos el festival.'", "Months stay lowercase inside a sentence"],
      ],
    },
    check: {
      prompt:
        "Edit this draft sentence for Spanish conventions: 'En Octubre leemos cuentos en Español y qué divertido es!' Which version corrects every capitalization and punctuation error?",
      choices: [
        "En Octubre leemos cuentos en Español y ¡qué divertido es!",
        "en octubre leemos cuentos en español y qué divertido es.",
        "En octubre leemos cuentos en español, ¡y qué divertido es!",
      ],
      correct: 2,
    },
    reteach:
      "Let's run a three-point Spanish editing check on any two sentences you write. Check 1 (Tone Bookends): Does every question have BOTH ¿ and ? Does every exclamation have BOTH ¡ and ! Check 2 (Exact Start Spot): If your sentence begins with a greeting like 'Hola, Ana,' put ¿ right before the question word, not before 'Hola'. Check 3 (Lowercase Watch): Check days (lunes–domingo), months (enero–diciembre), and languages (español) — make them lowercase unless they open the sentence!",
    transfer: {
      setting: "proofreading a bilingual school newsletter",
      prompt:
        "You proofread two lines for your school's Spanish calendar column. Which pair follows Spanish punctuation and capitalization conventions in BOTH sentences?",
      choices: [
        "¡Bienvenidos a noviembre! ¿Quieres venir al concierto el jueves?",
        "Bienvenidos a Noviembre! Quieres venir al concierto el Jueves?",
        "¡bienvenidos a noviembre? ¿quieres venir al concierto el Jueves!",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which pair of original Spanish sentences applies BOTH boundary/punctuation rules (¿ ¡) and capitalization conventions accurately?",
      choices: [
        "Hola, ¿Hablas Español los Lunes? Que alegría verte!",
        "Hola, ¿hablas español los lunes? ¡Qué alegría verte en mayo!",
        "¿Hola, hablas Español los lunes! Qué alegría verte en Mayo.",
      ],
      correct: 1,
      rubric: {
        what: "applied Spanish inverted punctuation marks (¿ ¡) and capitalization conventions accurately across two original sentences",
        notYet:
          "Omits opening ¿/¡ marks and carries English capitalization onto Spanish days, months, and languages.",
        partly:
          "Applies opening and closing punctuation accurately in one sentence and fixes lowercase days/months after a checklist reminder.",
        yes: "Writes two original Spanish sentences applying inverted punctuation placement and Spanish capitalization rules accurately in both.",
      },
    },
  },

  "aivo.world-languages.5.audio-main-idea": {
    materials:
      "short authentic-style Spanish audio clips (community radio ad, weather alert, song chorus) with replay controls, transcript supports, and heading cards",
    stimulus:
      "Audio Clip Transcripts (with replay) — Clip A (Warm, upbeat community ad): '¡Atención, familias! Este sábado llega el Mercado de Frutas al parque. ¡Mangos dulces, fresas rojas, naranjas frescas! Ven con tu canasta al Mercado de Frutas.' · Clip B (Calm, bright radio chorus): 'Llueve, llueve sobre el techo, canta el agua sin parar; abre ya tu paraguas verde, vamos juntos a caminar.'",
    teach:
      "When you listen to an authentic Spanish radio announcement or song chorus, you can pick the best main-idea heading even if some words are unfamiliar! Listen with replay for two audible clues: first, repeated key words ('Mercado de Frutas', 'mangos', 'fresas', 'naranjas' in Clip A; 'llueve', 'agua', 'paraguas' in Clip B), and second, the speaker's tone — an inviting announcer voice signals an event ad, while a steady sung rhythm signals a song. Pairing a repeated Spanish word with tone lets you choose the heading confidently.",
    guided: {
      prompt:
        "After replaying Clip A, which heading best fits the audio ad and which repeated audible clue supports it?",
      choices: [
        "School Bus Route Changes — supported by the word 'sábado'",
        "Neighborhood Fruit Market This Saturday — supported by 'Mercado de Frutas' and fruit names",
        "Rainy Day Safety Rules — supported by a sad, quiet tone",
      ],
      correct: 1,
      hint: "Listen for the phrase repeated twice in Clip A alongside mangos, fresas, and naranjas.",
    },
    practice: {
      prompt:
        "Replay Clip B (the rhythmic song chorus mentioning 'llueve', 'agua', and 'paraguas verde'). Which heading captures the main idea of this chorus?",
      choices: [
        "Buying Notebooks for Math Class",
        "A Quiet Cooking Lesson About Soup",
        "Walking Together Under Umbrellas in the Rain",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each short Spanish audio excerpt and tone clue to its best main-idea heading.",
      pairs: [
        ["Upbeat voice: '¡Libros nuevos! ¡Cuentos de misterio! Visita la biblioteca hoy.'", "Library New-Books Announcement"],
        ["Calm forecast voice: 'Mañana hace sol y viento suave en la costa.'", "Tomorrow's Sunny Coastal Weather"],
        ["Cheerful chorus: 'Baila el tambor, canta la guitarra, música alegre en la plaza.'", "Song About Plaza Music and Dance"],
        ["Clear reminder tone: 'Recuerda llevar gorra y botella de agua a la excursión.'", "Field-Trip Packing Reminder"],
      ],
    },
    check: {
      prompt:
        "A listener hears the word 'parque' once in Clip A and picks the heading 'Soccer Tryouts at the Park.' Why should they replay and reconsider?",
      choices: [
        "The repeated words are 'Mercado de Frutas', 'mangos', 'fresas', and 'naranjas', pointing to a fruit market rather than soccer",
        "Parks in Spanish announcements never host markets",
        "Only the very last word of an audio clip ever tells the main idea",
      ],
      correct: 0,
    },
    reteach:
      "Let's listen to any short Spanish clip with a two-pass strategy. Pass 1 (Tone & Context): Ask yourself — does this sound like an ad, a weather report, or a song? Pass 2 (Word Echo): Count which familiar Spanish word pops up more than once or belongs to one clear family (like 'libros', 'cuentos', 'biblioteca' all pointing to reading). Then read all three heading choices and pick the one backed by BOTH your tone clue and repeated word clue.",
    transfer: {
      setting: "listening to a bilingual community radio spot",
      prompt:
        "You replay a cheerful 15-second Spanish community spot: '¡Gratis este domingo! Taller de reciclaje y plantas en el centro comunitario. Trae tus botellas vacías y aprende a plantar semillas.' Which heading best fits the spot?",
      choices: [
        "Evening Movie Tickets Now on Sale",
        "Free Sunday Recycling and Planting Workshop",
        "Winter Coat Collection at the Train Station",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Replay this upbeat Spanish announcement: '¡Atención, lectores jóvenes! El Club de Lectura de Verano empieza el lunes. Lee cinco libros, comparte historias con amigos y gana un marcapáginas.' Which heading AND audible clue match accurately?",
      choices: [
        "Heading: Summer Swimming Lessons · Clue: the word 'verano'",
        "Heading: School Cafeteria Menu · Clue: the number 'cinco'",
        "Heading: Summer Reading Club Opening Monday · Clue: repeated reading words 'lectores', 'Club de Lectura', and 'libros'",
      ],
      correct: 2,
      rubric: {
        what: "identified the main idea of a short Spanish audio clip using repeated familiar words and speaker tone clues",
        notYet:
          "Selects a heading based on a single isolated word without checking repeated clues or overall tone during replay.",
        partly:
          "Chooses the fitting main-idea heading after replay and identifies one supporting audible clue when prompted.",
        yes: "Selects the accurate main-idea heading from three choices and names a specific audible word or tone clue from the Spanish recording.",
      },
    },
  },

  "aivo.world-languages.5.class-exchange-participation": {
    materials:
      "supervised partner-class Spanish letters (e.g., Grade 5 class in San José, Costa Rica), reply planner frames, digital safety reminder card, and voice/AAC/typing tools",
    stimulus:
      "Supervised Partner-Class Letter — From 5.º Grado, Escuela Verde (San José, Costa Rica): '¡Hola, amigos de quinto grado! En nuestra escuela tenemos un huerto con tomates y hierbas. En octubre llueve mucho por la tarde, pero nos gusta jugar al fútbol por la mañana. ¿Qué actividades hacen ustedes en el recreo? Saludos, Clase 5B.'",
    teach:
      "Exchanging supervised messages with a partner class lets you use real Spanish to build community across borders! A thoughtful reply does THREE things: (1) opens politely ('¡Hola, amigos de Clase 5B!'), (2) directly answers the question your partner class asked ('En el recreo jugamos al baloncesto y leemos cómics'), and (3) adds a connected observation or new question so the exchange keeps going ('¡Qué genial su huerto! ¿Qué plantas crecen mejor en octubre?'). For digital safety in class exchanges, share only class info and first names — never private home addresses or phone numbers.",
    guided: {
      prompt:
        "Read the letter from Clase 5B in San José, Costa Rica. Their direct question is '¿Qué actividades hacen ustedes en el recreo?' Which reply directly answers that question?",
      choices: [
        "Nuestro color favorito es el azul.",
        "Hoy es martes catorce de octubre.",
        "En el recreo jugamos al baloncesto, dibujamos con tiza y charlamos con amigos.",
      ],
      correct: 2,
      hint: "Look for the response that tells what your class actually does during recess ('en el recreo').",
    },
    practice: {
      prompt:
        "After answering Clase 5B's recess question, you want to add a relevant follow-up observation and question connected to their letter. Which Spanish line builds directly on what they shared?",
      choices: [
        "¡Nos encanta su huerto escolar! ¿Qué otros vegetales plantan además de tomates?",
        "Mi dirección de casa es calle Norte 412 y mi número de teléfono es privado.",
        "Adiós, no tenemos ninguna pregunta para ustedes.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each part of a supervised partner-class Spanish reply to its purpose in the exchange.",
      pairs: [
        ["'¡Hola, amigos de Clase 5B en Costa Rica!'", "Friendly greeting to the partner class"],
        ["'En el recreo nos gusta jugar ajedrez y saltar la cuerda.'", "Direct answer to their received question"],
        ["'¿Juegan ustedes también en equipos mixtos por la mañana?'", "Relevant new question to keep the exchange going"],
        ["'Saludos desde nuestra clase de quinto grado.'", "Safe school-level closing without private info"],
      ],
    },
    check: {
      prompt:
        "A student drafts this reply to Clase 5B: 'Hola. Me llamo Diego. Tengo diez años. Me gusta la pizza. Adiós.' What two things would make this a stronger partner-class exchange response?",
      choices: [
        "Add their private home street address and delete the greeting",
        "Answer Clase 5B's question about recess activities and ask them a connected question back",
        "Translate the entire reply into random lists of numbers",
      ],
      correct: 1,
    },
    reteach:
      "Let's think of a partner-class message like a friendly game of catch! First, CATCH their question — underline the ¿...? line in their letter ('¿Qué actividades hacen ustedes en el recreo?') and answer it right away in Spanish. Second, THROW a new conversational ball back — react to one detail they mentioned (their school garden or rainy afternoons) and ask one related Spanish question. Whether you type, record audio, sign, or use AAC, answering + asking back turns a one-way note into a real exchange.",
    transfer: {
      setting: "recording a video reply to a sister school in Seville",
      prompt:
        "A supervised partner class in Seville, Spain sends a short video saying: 'En primavera celebramos la lectura en el patio y leemos leyendas. ¿Qué tipo de libros prefieren leer en su clase?' Which Spanish response both answers their question and keeps the exchange alive?",
      choices: [
        "Hola, aquí hace frío en enero. Adiós.",
        "Gracias por el video. Nosotros tenemos doce mesas en el salón.",
        "¡Hola, amigos de Sevilla! En nuestra clase preferimos cómics y libros de ciencia. ¿Cuál es su leyenda favorita?",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Clase 5B asks in a supervised exchange: 'Aquí llueve mucho en octubre. ¿Cómo es el tiempo en su ciudad en otoño?' Which Spanish reply answers accurately, stays digitally safe, and adds a relevant question back?",
      choices: [
        "¡Hola, Clase 5B! En otoño aquí hace fresco y caen hojas de colores. ¿Qué hacen ustedes en la escuela cuando llueve por la tarde? Saludos de 5.º grado.",
        "Hola. Vivo en la Avenida Roble 88. Me gustan los perros. Adiós.",
        "¡Hola! Comemos tomates todos los lunes. ¿Cuántos años tienes?",
      ],
      correct: 0,
      rubric: {
        what: "composed a safe, supervised Spanish class-exchange response that answered a partner question and added a relevant follow-up question or observation",
        notYet:
          "Writes a generic self-introduction that ignores the partner class's question or omits a follow-up connection.",
        partly:
          "Answers the partner class's received Spanish question accurately and adds a connected follow-up question after one reminder.",
        yes: "Delivers a safe Spanish reply via typing, recording, sign, or AAC that directly answers the partner's question and adds a connected observation or question.",
      },
    },
  },

  "aivo.world-languages.5.comic-strip-phrases": {
    materials:
      "3-panel blank storyboard templates, expressive character action cards, Spanish speech-bubble banks, and dry-erase markers",
    stimulus:
      "3-Panel Storyboard Art — 'La mochila perdida': Panel 1: Leo looks worried while patting his empty desk hook. · Panel 2: Maya points smiling underneath the art table where a blue backpack peeks out. · Panel 3: Leo hugs his backpack with a relieved grin while waving to Maya.",
    teach:
      "Writing speech bubbles for a Spanish comic strip is all about connecting what characters SAY to what readers SEE in each panel! Each bubble needs to fit the character's facial expression and gesture AND move the story forward from Panel 1 to Panel 3. Look at 'La mochila perdida': in Panel 1, worried Leo asks '¡Oh no! ¿Dónde está mi mochila azul?' In Panel 2, helpful Maya connects directly to his problem by pointing and saying '¡Mira debajo de la mesa de arte!' In Panel 3, relieved Leo closes the mini-story: '¡Aquí está! ¡Muchas gracias, Maya!'",
    guided: {
      prompt:
        "Look at Panel 1 of 'La mochila perdida', where Leo looks worried at his empty desk hook. Which Spanish speech bubble fits Leo's expression and kicks off the comic scene?",
      choices: [
        "¡Oh no! ¿Dónde está mi mochila azul?",
        "¡Buenas noches, voy a dormir ahora!",
        "¡Qué deliciosa está esta ensalada de frutas!",
      ],
      correct: 0,
      hint: "Choose the bubble that expresses worry and asks about the missing backpack shown in Panel 1.",
    },
    practice: {
      prompt:
        "In Panel 2, Maya is pointing under the art table where the blue backpack sits. Which Spanish speech bubble advances the exchange directly from Leo's question?",
      choices: [
        "No sé, hace mucho calor en verano.",
        "¡Mira, Leo! Tu mochila está debajo de la mesa.",
        "Me gusta dibujar gatos en el cuaderno.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each storyboard panel action to the Spanish speech bubble that fits the character and advances the story.",
      pairs: [
        ["Panel 1: Girl holds a broken pencil and frowns", "¡Uy! Se rompió mi lápiz."],
        ["Panel 2: Classmate holds out an extra yellow pencil", "No te preocupes, toma este lápiz."],
        ["Panel 3: Girl smiles and begins sketching again", "¡Muchas gracias! Ahora puedo terminar mi dibujo."],
        ["Panel 1: Boy stares at dark rain clouds at recess", "¡Mira las nubes! Va a llover pronto."],
      ],
    },
    check: {
      prompt:
        "Review a student's three bubbles for a soccer-ball comic: Panel 1 (ball stuck in bushes): '¡Ayuda, la pelota está en el arbusto!' Panel 2 (friend reaching with a stick): 'Yo soy de quinto grado.' Panel 3 (both cheering): '¡La recuperamos!' Which panel bubble breaks the story flow?",
      choices: [
        "Panel 1, because exclamations do not belong in comics",
        "Panel 3, because cheering does not match a happy ending",
        "Panel 2, because 'Yo soy de quinto grado' does not match helping reach the ball — a line like '¡Espera, te ayudo ahora!' fits better",
      ],
      correct: 2,
    },
    reteach:
      "Let's test every speech bubble with the Two-Arrow Comic Rule! Arrow 1 points DOWN to the picture: does the bubble match the character's face and hands in that frame? Arrow 2 points RIGHT to the next panel: does this line set up or respond to the neighbor panel? For Panel 1 (problem), Panel 2 (action/help), and Panel 3 (result/thanks), checking both arrows keeps all three Spanish bubbles connected like a real comic book.",
    transfer: {
      setting: "creating a bilingual library manners mini-comic",
      prompt:
        "You draw a 3-panel comic for the library: (1) Two friends talk loudly while a reader looks distracted, (2) One friend whispers a gentle reminder pointing to a quiet sign, (3) All three smile and read quietly. Which three Spanish bubbles connect Panels 1 → 2 → 3?",
      choices: [
        "1: '¡Mira este cómic genial!' · 2: 'Shh, hablemos más bajito aquí.' · 3: '¡Perdón! Leamos en silencio.'",
        "1: 'Hace frío hoy.' · 2: 'Tengo dos hermanos.' · 3: 'Comemos tacos el viernes.'",
        "1: '¡Buenas noches!' · 2: '¿Dónde está el parque?' · 3: 'El cielo es verde.'",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Look at a 3-panel science comic: Panel 1 — Tomás drops his stack of plant labels; Panel 2 — Elena kneels down holding three cards back to him; Panel 3 — Tomás grins holding the neat stack. Which complete Spanish speech-bubble set matches every panel's action and advances the scene?",
      choices: [
        "1: '¡Qué buen tiempo!' · 2: 'Me gustan las manzanas.' · 3: 'Voy a la playa.'",
        "1: '¡Oh no, se cayeron mis tarjetas!' · 2: 'Te ayudo a recogerlas, Tomás.' · 3: '¡Mil gracias, Elena, eres muy amable!'",
        "1: '¡Muchas gracias!' · 2: '¡Oh no, se cayeron!' · 3: '¿Dónde están las tarjetas?'",
      ],
      correct: 1,
      rubric: {
        what: "wrote connected Spanish speech bubbles across three storyboard frames matching each character's action and advancing the exchange",
        notYet:
          "Places unrelated Spanish phrases in speech bubbles that do not fit the pictured character actions or link across panels.",
        partly:
          "Matches two panels accurately with fitting Spanish bubbles and revises the third bubble to advance the story after a cue.",
        yes: "Composes accurate Spanish speech bubbles across all three storyboard frames that fit character actions and move the story clearly from start to finish.",
      },
    },
  },

  "aivo.world-languages.5.daily-routine-conversation": {
    materials:
      "daily-routine clock and activity cards, 4-turn conversation ladder mats, Spanish routine frames, and AAC dialogue buttons",
    stimulus:
      "4-Turn Routine Model — Turn 1 (Ana): '¿A qué hora te levantas entre semana?' · Turn 2 (Luis): 'Me levanto a las siete de la mañana.' · Turn 3 (Ana — responds + builds!): '¡A las siete! ¿Y qué haces después de levantarte?' · Turn 4 (Luis): 'Desayuno fruta con pan y voy a la escuela a las ocho. ¿A qué hora vas tú?'",
    teach:
      "Holding a four-turn Spanish conversation about daily routines is much more engaging than taking turns reciting unrelated memorized sentences! Notice how Ana keeps Turn 3 connected to what Luis actually said in Turn 2: Luis said 'Me levanto a las siete', so Ana echoes '¡A las siete!' and asks a natural next-step question, '¿Y qué haces después de levantarte?' Listening carefully to your partner's routine detail lets you respond to their real answer and ask a related follow-up via voice, sign, or AAC.",
    guided: {
      prompt:
        "Look at the 4-Turn Routine Model. Your partner answers Turn 2: 'Después de la escuela hago mi tarea a las cuatro.' Which Turn 3 Spanish response reacts to THAT actual answer and asks a connected routine question?",
      choices: [
        "¿Cómo se llama tu perro favorito?",
        "¡A las cuatro! ¿Y qué haces después de terminar la tarea?",
        "Me gusta el verano y la playa.",
      ],
      correct: 1,
      hint: "Look for the option that echoes your partner's detail ('a las cuatro' / 'la tarea') and asks what comes next.",
    },
    practice: {
      prompt:
        "Turn 1 (You): '¿Qué desayunas por la mañana?' Turn 2 (Partner): 'Desayuno avena con plátano.' Which Turn 3 reply shows active listening and keeps the routine chat going?",
      choices: [
        "La biblioteca tiene muchos libros nuevos.",
        "¿A qué hora te acuestas los domingos? Adiós.",
        "¡Qué rico! Avena con plátano. ¿A qué hora sales para la escuela después?",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each partner routine answer to the connected Spanish Turn-3 response that builds directly on it.",
      pairs: [
        ["'Me acuesto a las nueve de la noche.'", "¡A las nueve! ¿Lees un libro antes de dormir?"],
        ["'Camino a la escuela con mi hermano.'", "¡Qué bien! ¿A qué hora llegan a la escuela?"],
        ["'Ceno con mi familia a las seis y media.'", "¡Qué agradable! ¿Qué te gusta cenar?"],
        ["'Practico piano después de almorzar.'", "¡Genial! ¿Cuántos días a la semana practicas?"],
      ],
    },
    check: {
      prompt:
        "Read this 4-turn draft: (1) '¿A qué hora cenas?' (2) 'Ceno a las seis.' (3) 'Tengo nueve años.' (4) 'Adiós.' Why does Turn 3 break the four-turn routine conversation?",
      choices: [
        "Turn 3 ignores the partner's dinner time completely instead of reacting and asking a related follow-up",
        "Spanish speakers never mention dinner times in conversation",
        "Four-turn dialogues must end after Turn 2",
      ],
      correct: 0,
    },
    reteach:
      "Let's use the Echo + Next-Step trick on a 4-step conversation ladder! Step 1: Ask a routine opener ('¿A qué hora te levantas?'). Step 2: Listen closely to your partner's answer ('Me levanto a las seis y media'). Step 3: Echo one key word + ask what happens next ('¡A las seis y media! ¿Qué desayunas luego?'). Step 4: Listen to their answer and share your own matching detail ('Yo desayuno pan tostado'). Using Echo + Next-Step keeps all four turns tightly linked!",
    transfer: {
      setting: "chatting with a new classmate during Spanish partner time",
      prompt:
        "During partner chat, Elena tells you in Turn 2: 'Por la tarde monto en bicicleta en el parque con mi prima.' Which Turn 3 Spanish response builds naturally on Elena's afternoon routine?",
      choices: [
        "Hace frío en diciembre en las montañas.",
        "¡Qué divertido montar en bicicleta! ¿Regresan a casa antes de cenar?",
        "No sé dónde está mi lápiz verde.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which complete 4-turn Spanish exchange about daily routines stays connected across every turn by reacting to the partner's real answer and asking a related follow-up?",
      choices: [
        "1: ¿Cómo estás? · 2: Bien. · 3: El gato es negro. · 4: Tengo tres libros.",
        "1: ¿Qué desayunas? · 2: Desayuno fruta. · 3: ¿Qué desayunas? · 4: Desayuno fruta.",
        "1: ¿Qué haces después de la escuela? · 2: Primero meriendo y hago mi tarea. · 3: ¡Buena rutina! ¿Y qué haces después de la tarea? · 4: Juego al ajedrez o leo antes de cenar.",
      ],
      correct: 2,
      rubric: {
        what: "held a connected four-turn Spanish conversation about daily routines, responding to the partner's actual answer and asking a related follow-up",
        notYet:
          "Recites unrelated memorized lines without reacting to the partner's stated routine detail or stops before four turns.",
        partly:
          "Completes four Spanish routine turns accurately and links Turn 3 to the partner's prior detail after one prompt.",
        yes: "Exchanges at least four connected Spanish turns about daily routines, clearly building on the partner's real answer via voice, sign, or AAC.",
      },
    },
  },

  "aivo.world-languages.5.famous-figures-match": {
    materials:
      "attributed biographical profile cards of notable figures from Spanish-speaking communities, field badges (Science, Literature, Art, Sports & Service, Music), and matching boards",
    stimulus:
      "Biographical Profile Cards — (1) Ellen Ochoa: Ingeniera y astronauta; en 1993 fue la primera mujer hispana en viajar al espacio y luego dirigió el Centro Espacial Johnson de la NASA. · (2) Mario Molina: Químico mexicano; ganó el Premio Nobel de Química en 1995 por su investigación para proteger la capa de ozono de la Tierra. · (3) Gabriela Mistral: Poeta y maestra chilena; en 1945 fue la primera persona de América Latina en recibir el Premio Nobel de Literatura. · (4) Roberto Clemente: Beisbolista puertorriqueño del Salón de la Fama, recordado también por su labor humanitaria ayudando a comunidades.",
    teach:
      "Exploring short Spanish profiles introduces you to inspiring scientists, writers, artists, musicians, and athletes across Spanish-speaking communities! To match each figure accurately to their field and contribution, read for concrete profile clues rather than guessing from a name alone. For instance, 'astronauta' and 'NASA' connect Ellen Ochoa to space engineering; 'químico' and 'capa de ozono' connect Mario Molina to atmospheric science; 'poeta y maestra' connect Gabriela Mistral to literature and education; and 'beisbolista' plus 'labor humanitaria' connect Roberto Clemente to baseball and community service.",
    guided: {
      prompt:
        "Using the Biographical Profile Cards, which field and profile clue accurately match Mario Molina?",
      choices: [
        "Literature — wrote poetry in Chile",
        "Sports — played outfield in baseball",
        "Science (Chemistry) — earned the Nobel Prize for research protecting Earth's ozone layer",
      ],
      correct: 2,
      hint: "Look at Profile Card 2 for the clues 'químico', 'Premio Nobel de Química', and 'capa de ozono'.",
    },
    practice: {
      prompt:
        "A classmate reads Profile Card 3 for Gabriela Mistral and needs one specific Spanish clue from the profile proving her field is literature and education. Which clue fits?",
      choices: [
        "'Poeta y maestra chilena' and 'Premio Nobel de Literatura'",
        "'Primera mujer hispana en viajar al espacio'",
        "'Beisbolista puertorriqueño del Salón de la Fama'",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each notable figure from our attributed profile cards to their documented field and achievement.",
      pairs: [
        ["Ellen Ochoa", "Space science & engineering (astronaut and NASA center director)"],
        ["Mario Molina", "Chemistry (Nobel Prize for ozone-layer research)"],
        ["Gabriela Mistral", "Literature & education (Chilean poet, Nobel laureate)"],
        ["Roberto Clemente", "Sports & humanitarian service (Puerto Rican baseball Hall of Famer)"],
      ],
    },
    check: {
      prompt:
        "A teammate matches Ellen Ochoa to Literature because she also wrote a biography later, ignoring Card 1's main clues. Which two words in Profile Card 1 identify her primary documented field?",
      choices: [
        "'Poeta' and 'maestra'",
        "'Ingeniera' and 'astronauta' (plus 'viajar al espacio' and 'NASA')",
        "'Químico' and 'ozono'",
      ],
      correct: 1,
    },
    reteach:
      "Let's match any biographical card using a two-highlight method! Highlight 1 (Yellow): circle the person's profession word — 'astronauta', 'químico', 'poeta', 'pintora', 'beisbolista'. Highlight 2 (Green): underline ONE specific contribution from the profile — 'viajar al espacio', 'proteger la capa de ozono', 'Premio Nobel de Literatura', 'labor humanitaria'. Keeping the name glued to those two highlighted lines ensures every match is accurate and backed by evidence.",
    transfer: {
      setting: "preparing a Heritage Month gallery walk at school",
      prompt:
        "Two new attributed gallery cards arrive: Frida Kahlo ('pintora mexicana conocida por sus autorretratos llenos de color y naturaleza') and Celia Cruz ('cantante cubana celebrada en la música salsa'). Which match pairs both figures with their fields accurately?",
      choices: [
        "Frida Kahlo → Chemistry · Celia Cruz → Baseball",
        "Frida Kahlo → Space Engineering · Celia Cruz → Literature",
        "Frida Kahlo → Visual Art (Mexican painter of self-portraits) · Celia Cruz → Music (Cuban salsa vocalist)",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "To present two figures from the Biographical Profile Cards accurately with one supporting profile clue each, which summary statement is verified by the cards?",
      choices: [
        "Ellen Ochoa contributed to space engineering as an astronaut and NASA director ('primera mujer hispana en viajar al espacio'), and Roberto Clemente contributed to baseball and humanitarian aid ('beisbolista puertorriqueño... labor humanitaria')",
        "Mario Molina was a Chilean poet who won the Nobel Prize in Literature, and Gabriela Mistral designed NASA spacecraft",
        "Roberto Clemente protected the ozone layer, and Ellen Ochoa painted murals in Mexico",
      ],
      correct: 0,
      rubric: {
        what: "matched notable figures from Spanish-speaking communities to documented fields and achievements using clues from attributed profiles",
        notYet:
          "Pairs figures with unrelated fields without checking profession or achievement clues in the profile cards.",
        partly:
          "Matches two figures to accurate fields and cites one supporting profile clue after a reminder to check the text.",
        yes: "Accurately matches two or more figures to their attributed achievements and provides a verified clue from each profile via note, label, voice, or AAC.",
      },
    },
  },

  "aivo.world-languages.5.guess-words-context": {
    materials:
      "leveled illustrated Spanish science and story cards, two-clue word-detective mats (Word Root/Cognate + Picture/Sentence Context), and highlighters",
    stimulus:
      "Leveled Illustrated Text — 'Un jardín soleado': Illustration shows tall bright-yellow flowers turning their heads toward the sun, a girl carrying an open umbrella in light drizzle, and a bakery sign with loaves of bread across the street. Text: 'En el huerto crece un girasol enorme que mira hacia el sol. Cuando empieza a llover, Lucía abre su paraguas azul para no mojarse. Luego camina a la panadería para comprar pan caliente.'",
    teach:
      "Even fluent readers meet unfamiliar words — and strong Spanish readers test every guess using TWO clues: (1) a familiar word part or cognate inside the word, and (2) the surrounding sentence and illustration! Look at 'girasol' in our text: 'gira' (turns) + 'sol' (sun) + the illustration of a tall yellow flower facing the sun = sunflower! Look at 'paraguas': 'para' (stops/blocks) + 'aguas' (water) + 'cuando empieza a llover' (when it starts raining) + the illustration = umbrella! Checking two clues together prevents wild guesses and spots tricky false cognates too.",
    guided: {
      prompt:
        "Test the unfamiliar word 'panadería' in 'Un jardín soleado' using BOTH its familiar root ('pan' = bread) and context ('comprar pan caliente' + bread-shop drawing). What does 'panadería' mean?",
      choices: [
        "A bakery (bread shop)",
        "A panda exhibit at a zoo",
        "A rainy playground slide",
      ],
      correct: 0,
      hint: "Combine the root word 'pan' (bread) with the picture of loaves of bread across the street.",
    },
    practice: {
      prompt:
        "In the sentence 'Cuando empieza a llover, Lucía abre su paraguas azul para no mojarse', which TWO clues verify that 'paraguas' means umbrella?",
      choices: [
        "The word 'azul' and the flower drawing",
        "The root 'aguas' (water) plus the context 'cuando empieza a llover' and the umbrella illustration",
        "The word 'Lucía' and the bakery loaves",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each unfamiliar Spanish word in context to the two clues that unlock its meaning.",
      pairs: [
        ["girasol (facing the sun in a garden)", "Root 'sol' (sun) + tall yellow flower illustration"],
        ["panadería (buying warm bread)", "Root 'pan' (bread) + shop sign showing loaves"],
        ["nocturno ('El búho es un animal nocturno que vuela de noche')", "Cognate root 'noct-' + sentence clue 'vuela de noche' (flies at night)"],
        ["carpeta ('Guardo mis hojas de papel en la carpeta verde')", "Sentence context 'guardo mis hojas de papel' → folder, not carpet"],
      ],
    },
    check: {
      prompt:
        "Read this sentence beside a drawing of a full auditorium: 'Cincuenta estudiantes asisten al concierto de primavera.' A student guesses 'asisten' means 'help clean up' because it looks like English 'assist'. Which context clue tests and corrects that guess?",
      choices: [
        "The number fifty proves students are mopping floors",
        "Every verb ending in -en means cleaning",
        "The auditorium drawing shows seated audience members listening to the spring concert, revealing that 'asisten' means 'attend'",
      ],
      correct: 2,
    },
    reteach:
      "Let's test any new Spanish word with a Two-Lock Detective Card! Lock 1 (Inside the Word): Do you spot a familiar Spanish root like 'pan' (bread), 'agua' (water), 'sol' (sun), or a clear cognate like 'telescopio'? Lock 2 (Around the Word): Read the words right beside it and check the illustration! Does your guess actually make sense in the scene? If BOTH locks click open, your meaning is solid; if Lock 2 clashes (like 'carpeta' holding paper sheets, not a floor rug), trust the context and adjust your guess.",
    transfer: {
      setting: "reading a Spanish nature magazine article",
      prompt:
        "A magazine photo shows a wooden bridge over a stream with the caption: 'Los excursionistas cruzan el puente de madera para observar las cascadas.' Using the photo of water tumbling down rocks and the cognate clue 'cascadas', what does 'cascadas' mean?",
      choices: [
        "Waterfalls (matching cognate 'cascades' + photo of falling water)",
        "Winter coats (matching the wooden bridge)",
        "School backpacks (matching 'excursionistas')",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "In a leveled Spanish story with a drawing of a boy wearing a knitted scarf in falling snow, the line reads: 'Hace mucho frío hoy; Mateo se pone su bufanda roja alrededor del cuello.' Which meaning AND pair of supporting clues are accurate for 'bufanda'?",
      choices: [
        "Meaning: swim fins · Clues: the word 'roja' and the name Mateo",
        "Meaning: scarf · Clues: cold-weather context ('hace mucho frío'), placement ('alrededor del cuello' = around the neck), and the drawing of a knitted scarf",
        "Meaning: soup bowl · Clues: 'bufanda' sounds a bit like 'buffet'",
      ],
      correct: 1,
      rubric: {
        what: "determined the meaning of an unfamiliar Spanish word in a leveled text and marked two supporting root, context, or picture clues",
        notYet:
          "Guesses a word meaning from a misleading look-alike without verifying against surrounding sentences or illustrations.",
        partly:
          "Selects a plausible meaning for the unfamiliar Spanish word and identifies one supporting clue before adding a second clue with a prompt.",
        yes: "Accurately works out an unfamiliar Spanish word's meaning and marks two concrete supporting clues (word root/cognate and context/picture).",
      },
    },
  },

  "aivo.world-languages.5.make-respond-invitations": {
    materials:
      "partner weekly schedule cards (lunes–domingo), Spanish invitation and response frames (¿Quieres...? / ¡Sí, me encantaría! / Lo siento, no puedo porque...), and AAC dialogue strips",
    stimulus:
      "Partner Schedule Cards — Mateo's Week: Jueves 4:00 = práctica de piano · Sábado 10:00 = libre (free). Invitation Frame: '¿Quieres [actividad] el [día]?' · Accepting: '¡Sí, me encantaría! Estoy libre el [día].' · Declining politely: 'Lo siento, no puedo porque tengo [razón].'",
    teach:
      "Making and responding to invitations in Spanish lets you plan games and study time with friends politely — even when you have to say no! To invite someone, ask '¿Quieres jugar al baloncesto el jueves?' Before replying, check your schedule card. If you are free, accept warmly with a reason: '¡Sí, me encantaría! Me gusta mucho el baloncesto y estoy libre el sábado.' If you are busy, decline kindly with 'Lo siento, no puedo porque...' plus your real schedule reason ('tengo práctica de piano') — and even suggest another free day!",
    guided: {
      prompt:
        "Check Mateo's Schedule Card: on Thursday at 4:00 he has piano practice, and on Saturday at 10:00 he is free. A friend invites him: '¿Quieres jugar al fútbol el jueves a las cuatro?' Which Spanish reply matches Mateo's card politely?",
      choices: [
        "¡Sí, estoy libre el jueves!",
        "Lo siento, no puedo porque tengo práctica de piano. ¿Podemos jugar el sábado?",
        "No me gustan los días de la semana.",
      ],
      correct: 1,
      hint: "Look at Jueves 4:00 on Mateo's card and pair 'Lo siento, no puedo porque...' with that activity.",
    },
    practice: {
      prompt:
        "Now the friend asks Mateo: '¿Quieres ir al parque el sábado a las diez?' Looking at Mateo's Schedule Card (Sábado 10:00 = libre), which Spanish response accepts warmly with a relevant reason?",
      choices: [
        "Lo siento, tengo tarea el lunes.",
        "¿Dónde está la biblioteca escolar?",
        "¡Sí, claro que sí! Estoy libre el sábado y me encanta el parque.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each Spanish invitation turn to its function in the exchange.",
      pairs: [
        ["'¿Quieres estudiar ciencias conmigo el miércoles?'", "Making an invitation"],
        ["'¡Sí, me encantaría! Estoy libre después de clases.'", "Accepting warmly with a reason"],
        ["'Lo siento, no puedo porque visito a mi abuelo.'", "Declining politely with a reason"],
        ["'¿Qué tal el viernes por la tarde?'", "Offering an alternate time"],
      ],
    },
    check: {
      prompt:
        "A partner invites Leo to play board games on Tuesday, and Leo's card says 'Martes = clase de natación.' Leo replies only 'No.' How can Leo upgrade his Spanish response to be polite and clear?",
      choices: [
        "Say or tap 'Gracias por invitarme, pero no puedo el martes porque tengo clase de natación.'",
        "Repeat 'No, no, no' louder three times",
        "Say 'Sí, voy el martes' even though his schedule card shows swim class",
      ],
      correct: 0,
    },
    reteach:
      "Let's keep a 3-piece Spanish response recipe right beside your schedule card: Piece 1 (Polite Signal): '¡Sí, me encantaría!' (green card) OR 'Lo siento, no puedo...' (yellow card). Piece 2 (Bridge Word): 'porque' (because). Piece 3 (Real Card Reason): 'estoy libre' OR 'tengo tarea / tengo práctica de fútbol / visito a mi tía.' Putting all three pieces together via speech, sign, or AAC makes every acceptance or decline friendly and clear.",
    transfer: {
      setting: "organizing a weekend study group",
      prompt:
        "Your partner's schedule card shows 'Viernes = ensayo de coro (choir rehearsal); Domingo = libre.' You invite them to build a volcano model on Friday. Which response accurately uses their schedule card?",
      choices: [
        "¡Sí, nos vemos el viernes porque no tengo nada!",
        "Gracias, pero no puedo el viernes porque tengo ensayo de coro. ¡El domingo estoy libre!",
        "Lo siento, el domingo tengo ensayo de coro.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Using partner schedule cards, you want to invite Sofía to draw comics on Wednesday ('miércoles'), and Sofía's card shows she has dentist appointment ('cita con el dentista') on Wednesday. Which two-turn Spanish exchange is both polite and accurate?",
      choices: [
        "You: 'Dibujar cómics.' · Sofía: 'Adiós.'",
        "You: '¿Quieres comer sopa el lunes?' · Sofía: '¡Sí, tengo dentista!'",
        "You: '¿Quieres dibujar cómics el miércoles?' · Sofía: 'Lo siento, no puedo el miércoles porque tengo cita con el dentista.'",
      ],
      correct: 2,
      rubric: {
        what: "made a Spanish invitation and responded with an accurate acceptance or polite decline using a schedule-based reason",
        notYet:
          "Replies yes or no without checking the schedule card or omits a polite Spanish reason word ('porque...').",
        partly:
          "Offers an invitation accurately in Spanish and adds a schedule-based reason to an acceptance or decline after a prompt.",
        yes: "Makes a clear Spanish invitation and gives a polite, schedule-accurate acceptance or decline with a reason via speech, sign, or AAC.",
      },
    },
  },

  "aivo.world-languages.5.postcard-daily-life": {
    materials:
      "bilingual postcard and short-email templates, Spanish word-order strips (Subject + Verb + Object; Noun + Adjective), and recipient greeting cards",
    stimulus:
      "Model Spanish Postcard — 'Querida Tía Elena: ¡Hola desde mi escuela! Por la mañana estudio ciencias en un salón grande y luminoso. Después almuerzo con mis amigos en el patio verde. Por la tarde practico música en mi cuaderno azul. ¡Te mando un abrazo! Tu sobrino, Diego.'",
    teach:
      "Writing a short Spanish postcard or email about your everyday life combines a fitting greeting, connected daily updates, and accurate Spanish word order! Remember two key word-order habits: first, build sentences in clean Subject + Verb + Detail order ('Nosotros estudiamos ciencias por la mañana'), and second, place most descriptive adjectives AFTER the noun ('un salón grande', 'el patio verde', 'mi cuaderno azul') rather than before it like English! Match your greeting to your recipient ('Querida Tía Elena,' for family or '¡Hola, Lucas!' for a classmate) and end with a friendly sign-off.",
    guided: {
      prompt:
        "Look at Diego's postcard phrase 'en mi cuaderno azul'. If you want to write about reading an interesting book ('libro' + 'interesante') in your own postcard, which Spanish word order is accurate?",
      choices: [
        "Leo un interesante libro por la noche.",
        "Interesante leo libro un noche.",
        "Leo un libro interesante por la noche.",
      ],
      correct: 2,
      hint: "In Spanish, place the adjective ('interesante') right AFTER the noun ('libro').",
    },
    practice: {
      prompt:
        "You are writing a short Spanish email to your friend Sofía about your usual weekday. Which opening greeting AND three-sentence daily update use natural Spanish word order throughout?",
      choices: [
        "¡Hola, Sofía! Por la mañana camino a la escuela con mi mochila roja. Al mediodía como fruta fresca en la cafetería. Por la tarde leo un cómic divertido. ¡Hasta pronto!",
        "Estimada Doctora Sofía: Yo una roja mochila llevo. Fresca fruta como yo. Divertido un cómic leo.",
        "Adiós, Sofía. Escuela caminar. Fruta mesa. Libro dormir.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each Spanish postcard line into whether it shows accurate Spanish word order or English-style adjective order that needs revision.",
      pairs: [
        ["Tengo una bicicleta amarilla.", "Accurate Spanish word order"],
        ["Escucho una alegre canción nueva.", "Needs revision (adjective order)"],
        ["Escribo en un cuaderno verde.", "Accurate Spanish word order"],
        ["Visito un grande parque bonito.", "Needs revision (adjective order)"],
      ],
    },
    check: {
      prompt:
        "A student writes an email to their grandmother starting with 'Oye, bro,' and writes 'Tenemos un nuevo perro blanco' when describing a small black dog. Which revision fixes BOTH recipient tone and accurate detail?",
      choices: [
        "Delete the greeting completely and write only one word",
        "Use a warm greeting ('Querida Abuela,') and accurate Spanish noun-adjective order ('Tenemos un perro pequeño y negro.')",
        "Put every adjective before the noun like English ('un pequeño negro perro')",
      ],
      correct: 1,
    },
    reteach:
      "Let's build a postcard in four easy blocks! Block 1 (Recipient Greeting): 'Querido/a [Nombre],' for family or '¡Hola, [Nombre]!' for a friend. Block 2 (Morning sentence): 'Por la mañana...' + verb + noun + adjective ('llevo mi chaqueta azul'). Block 3 (Midday sentence): 'Al mediodía...' ('almuerzo con mis amigos'). Block 4 (Afternoon sentence + Closing): 'Por la tarde...' ('practico guitarra') + 'Un abrazo,' or 'Saludos,'. Reading each noun-adjective pair aloud catches backward English order right away!",
    transfer: {
      setting: "emailing a summer-camp pen pal",
      prompt:
        "You write a brief Spanish email update to your friend Carlos about your weekend routine. Which three connected sentences follow accurate Spanish basic word order?",
      choices: [
        "El sábado yo un verde balón pateo. Con mi mejor amigo juego. Una deliciosa sopa comemos.",
        "Sábado parque yo. Amigo fútbol. Sopa tarde.",
        "El sábado juego al fútbol en el parque central. Después cocino una sopa deliciosa con mi familia. Por la noche miro una película divertida.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which complete Spanish postcard to an uncle named Tío Marcos includes a respectful family greeting, three connected daily-life updates with accurate Spanish word order, and a fitting closing?",
      choices: [
        "Querido Tío Marcos: Por la mañana voy a la escuela en el autobús amarillo. Después estudio matemáticas y dibujo en la clase de arte. Por la tarde paseo a nuestro perro pequeño. Un abrazo, Ana.",
        "Hola niño Marcos: Amarillo autobús mañana voy. Matemáticas arte dibujo. Pequeño perro tarde. Fin.",
        "Querido Tío Marcos: Tengo un verde lápiz. Tengo un azul cuaderno. Tengo una roja silla.",
      ],
      correct: 0,
      rubric: {
        what: "wrote a connected three-sentence Spanish postcard or email about daily life with an appropriate greeting and accurate basic word order",
        notYet:
          "Copies English adjective-before-noun order or lists disconnected words without a greeting or everyday-life flow.",
        partly:
          "Writes a fitting greeting and three everyday Spanish sentences, then fixes one noun-adjective word-order swap after rereading.",
        yes: "Composes a warm, connected three-sentence Spanish postcard or email about daily life with accurate basic word order and a recipient-appropriate greeting.",
      },
    },
  },

  "aivo.world-languages.5.present-crosscurricular-fact": {
    materials:
      "Spanish science and geography fact sheets (monarch butterfly migration, Atacama Desert, Galápagos tortoises), source-locator sticky flags, and presentation cue cards",
    stimulus:
      "Spanish Science & Geography Source Sheet — Chart 1 ('Migración de la mariposa monarca', pág. 12): 'Cada otoño, millones de mariposas monarca viajan más de 4,000 kilómetros hasta los bosques de oyamel en Michoacán, México, para pasar el invierno.' · Chart 2 ('El desierto de Atacama', pág. 19): 'El desierto de Atacama está en el norte de Chile y es uno de los lugares más secos del planeta.'",
    teach:
      "Teaching a classmate a science or geography fact you discovered in a Spanish source takes three clear parts: (1) state ONE accurate fact clearly (using Spanish keywords alongside your explanation), (2) name the exact source locator (such as 'Chart 1, página 12'), and (3) point to the supporting caption, chart, or passage line so classmates can verify it themselves! For example, pointing to Chart 1 (pág. 12), you can share: 'Aprendí que las mariposas monarca viajan más de 4,000 kilómetros hasta los bosques de Michoacán, México — está en el Gráfico 1, página 12.'",
    guided: {
      prompt:
        "You want to teach your class a verified geography fact from Chart 2 ('El desierto de Atacama', pág. 19). Which mini-presentation includes an accurate fact AND a clear source locator?",
      choices: [
        "El desierto de Atacama está en el norte de Chile y es uno de los lugares más secos del planeta; lo leí en el Gráfico 2, página 19.",
        "El desierto de Atacama está en la selva lluviosa de España; lo adiviné ayer.",
        "En la página 19 hablan de mariposas azules en el océano.",
      ],
      correct: 0,
      hint: "Match the geography fact about Chile's dry desert with its exact locator ('página 19') from Chart 2.",
    },
    practice: {
      prompt:
        "During your science mini-talk about monarch butterflies, a classmate asks where the butterflies spend the winter according to your Spanish chart. Which answer cites the exact supporting passage line?",
      choices: [
        "They spend winter inside desert caves in northern Chile (Chart 2)",
        "They spend winter in the oyamel fir forests of Michoacán, Mexico ('bosques de oyamel en Michoacán, México', Chart 1, pág. 12)",
        "They stay in Canada all winter because Chart 1 mentions 4,000 meters",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each cross-curricular presentation piece to its required role (Fact, Source Locator, or Supporting Chart Line).",
      pairs: [
        ["'El desierto de Atacama está en el norte de Chile.'", "Accurate geography fact"],
        ["'Gráfico 1: Migración de la mariposa monarca, página 12'", "Source locator"],
        ["'Viajan más de 4,000 kilómetros hasta los bosques de oyamel.'", "Supporting Spanish passage line"],
        ["'Gráfico 2: El desierto de Atacama, página 19'", "Source locator"],
      ],
    },
    check: {
      prompt:
        "A presenter tells the class: 'Las tortugas gigantes viven en Ecuador,' without showing any chart or naming where the fact came from. What two additions complete a strong sourced presentation?",
      choices: [
        "Speak louder and skip showing any map or diagram",
        "Change Ecuador to another random country so it sounds newer",
        "Display the Spanish map or caption card ('Islas Galápagos, Ecuador') and state the exact source locator (card title and page)",
      ],
      correct: 2,
    },
    reteach:
      "Let's build your sourced mini-talk with three fingers on one hand! Finger 1 (The Fact): Share one clear science or geography fact you read in Spanish. Finger 2 (Where I Found It): Say or tap the source title and page ('Gráfico 1, página 12'). Finger 3 (Show the Proof): Hold up or point directly to the chart, map, or Spanish sentence that proves your fact. Whether you present by voice, sign, caption, or AAC, those three fingers make you a trustworthy class researcher!",
    transfer: {
      setting: "leading a science station at a bilingual STEM fair",
      prompt:
        "A Spanish museum placard ('Tarjeta 4: Tortugas de Galápagos') reads: 'Las tortugas gigantes de las Islas Galápagos en Ecuador pueden vivir más de cien años y comen plantas.' Which station presentation shares one accurate fact with a valid source locator?",
      choices: [
        "En la Tarjeta 4 ('Tortugas de Galápagos') leí que estas tortugas gigantes de Ecuador comen plantas y pueden vivir más de cien años.",
        "Creo que todas las tortugas del mundo comen hielo en Argentina.",
        "La Tarjeta 4 habla sobre el desierto de Atacama en Chile.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Looking at Chart 1 (pág. 12) and Chart 2 (pág. 19), which brief presentation delivers one verified fact, names its exact source locator, and points to its supporting Spanish wording?",
      choices: [
        "Las mariposas viven en Chile, como dice la página 99 sin gráfico.",
        "Según el Gráfico 1 (página 12), millones de mariposas monarca migran más de 4,000 kilómetros hasta Michoacán, México — aquí está la línea 'viajan más de 4,000 kilómetros hasta los bosques de oyamel'.",
        "El desierto de Atacama tiene muchos bosques de oyamel y millones de mariposas en la página 12.",
      ],
      correct: 1,
      rubric: {
        what: "presented a verified science or geography fact from a Spanish source along with a clear source locator and supporting visual or text line",
        notYet:
          "Shares an unverified claim or omits both the source locator and the supporting Spanish chart, label, or passage.",
        partly:
          "Presents an accurate fact from the Spanish material and adds the specific source locator after one cue.",
        yes: "Delivers a clear brief presentation via voice, sign, caption, or AAC with one accurate fact, exact source locator, and supporting Spanish passage or chart.",
      },
    },
  },

  "aivo.world-languages.5.present-simple-howto": {
    materials:
      "3-step how-to picture cards (origami bookmark, lotería card game, planting a bean seed), Spanish sequence banners (Primero / Luego / Por último), and AAC step boards",
    stimulus:
      "3-Step Spanish How-To — 'Cómo hacer un marcapáginas de papel' (Paper Bookmark): Primero, dobla un cuadrado de papel por la mitad para formar un triángulo. · Luego, dobla las dos esquinas hacia la punta superior y pega los bordes. · Por último, dibuja ojos y colores para decorar tu marcapáginas.",
    teach:
      "Explaining how to make a craft or play a game in Spanish works when a listener can actually follow your steps in exact order! Anchor your three executable steps with strong Spanish order cues: 'Primero...' (First — where to start), 'Luego...' or 'Después...' (Then / Next — the middle action), and 'Por último...' or 'Finalmente...' (Last — how to finish). Notice how every step in 'Cómo hacer un marcapáginas' uses a clear action verb ('dobla', 'pega', 'dibuja') so your partner can put their step cards in order without guessing.",
    guided: {
      prompt:
        "In 'Cómo hacer un marcapáginas de papel', which Spanish sequence cue and action tell your listener how to FINISH the bookmark?",
      choices: [
        "Primero, dobla un cuadrado de papel por la mitad.",
        "Por último, dibuja ojos y colores para decorar tu marcapáginas.",
        "Luego, guarda las tijeras en la mochila.",
      ],
      correct: 1,
      hint: "Look for 'Por último' (Last) and the decorating step at the end of the how-to.",
    },
    practice: {
      prompt:
        "You explain how to play one round of 'lotería' (a traditional Mexican picture-card matching game): (A) 'Por último, di ¡Lotería! cuando completes una línea.' (B) 'Primero, reparte una tabla con dibujos a cada jugador.' (C) 'Luego, coloca un frijol en el dibujo que nombra el cantor.' In which order should you present these steps so a partner sequences the game cards accurately?",
      choices: [
        "A → B → C",
        "C → A → B",
        "B → C → A",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each executable how-to instruction to its exact Spanish sequence marker.",
      pairs: [
        ["Put damp soil into a small cup (start)", "Primero, pon tierra húmeda en un vaso pequeño."],
        ["Press one bean seed gently into the soil (middle)", "Luego, coloca una semilla de frijol en la tierra."],
        ["Set the cup in sunlight and add a little water (finish)", "Por último, pon el vaso al sol y riega un poco."],
        ["Hand each player a lotería board (start)", "Primero, entrega una tabla de lotería a cada jugador."],
      ],
    },
    check: {
      prompt:
        "A presenter gives these directions for planting a bean seed: 'Por último, pon tierra en el vaso. Primero, riega la planta grande.' Why can their partner NOT carry out the task in that order?",
      choices: [
        "The sequence markers are flipped — you have to put soil in the cup FIRST before watering a grown plant",
        "Spanish how-to instructions should never include the word 'vaso'",
        "Listeners should always start with 'Por último' and work backward",
      ],
      correct: 0,
    },
    reteach:
      "Let's test your three steps with a partner card check! Write or place three step cards in order on your desk under three flags: Flag 1 = Primero, Flag 2 = Luego, Flag 3 = Por último. Check that each flag has a clear doing verb (dobla = fold, coloca = place, dibuja = draw, reparte = deal). Present one flag at a time through voice, sign, or AAC, and watch whether your partner places the matching picture cards 1–2–3 cleanly.",
    transfer: {
      setting: "teaching a recess chalk game to younger students",
      prompt:
        "You explain a simple hopscotch ('rayuela') turn in Spanish using first, then, and last. Which three-step sequence is clear and executable?",
      choices: [
        "Por último, dibuja los números. Primero, recoge la piedra.",
        "Primero, lanza la piedrita al cuadro número uno. Luego, salta en un pie sobre los otros cuadros. Por último, recoge la piedrita al regresar.",
        "Luego, pinta un árbol azul. Después, come una manzana.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "You need to guide a partner through making a paper fan ('abanico de papel') so they can place three step cards in order. Which Spanish how-to uses Primero, Luego, and Por último accurately?",
      choices: [
        "Por último, toma una hoja. Primero, abre el abanico. Luego, pinta la mesa.",
        "Primero, papel. Luego, pegamento. Por último, silla.",
        "Primero, toma una hoja rectangular de papel. Luego, dóblala hacia adelante y hacia atrás como un acordeón. Por último, sujeta un extremo con cinta y abre tu abanico.",
      ],
      correct: 2,
      rubric: {
        what: "presented three executable how-to steps in Spanish using clear order cues (Primero, Luego, Por último) so a listener could sequence them accurately",
        notYet:
          "Gives unsequenced steps or omits order cues so a listener cannot determine which action begins, continues, or finishes the task.",
        partly:
          "Presents three logical task steps in Spanish and adds accurate Primero/Luego/Por último order cues after one prompt.",
        yes: "Guides a listener through three clear, executable steps in Spanish via voice, sign, or AAC using Primero, Luego, and Por último accurately.",
      },
    },
  },

  "aivo.world-languages.5.present-tradition-reason": {
    materials:
      "attributed participant-account cards (Puebla tamalada, Valencia Las Fallas, Peruvian Andean weaving), reason-highlighting strips, and presentation boards",
    stimulus:
      "Attributed Participant Accounts — (Account 1 — Mateo's family in Puebla, Mexico): 'En diciembre, mi familia hace tamales juntos. Para nosotros, preparar tamales importa porque contamos historias de los abuelos mientras trabajamos en equipo.' · (Account 2 — Clara's neighborhood workshop in Valencia, Spain): 'En marzo construimos figuras artísticas para Las Fallas. En mi barrio nos gusta esta tradición porque vecinos de todas las edades crean arte juntos.'",
    teach:
      "Traditions carry deep meaning for the real people who practice them — and different families or communities keep traditions for their own reasons! When presenting a tradition from an attributed participant account, do TWO key things: first, name the practice and WHO shared it ('En Puebla, la familia de Mateo hace tamales en diciembre'), and second, state THAT participant's own reason ('porque así cuentan historias de los abuelos y trabajan en equipo'). Keeping the reason tied carefully to the named family or community avoids overgeneralizing and honors real voices.",
    guided: {
      prompt:
        "According to Account 1 from Mateo's family in Puebla, Mexico, why does making tamales together in December matter to his family?",
      choices: [
        "Because they want to sell tamales at a train station",
        "Because every single family in the entire world must make tamales",
        "Because preparing tamales together gives them time to share grandparents' stories and work as a team",
      ],
      correct: 2,
      hint: "Look right after the word 'porque' in Account 1 to find Mateo's stated family reason.",
    },
    practice: {
      prompt:
        "Look at Account 2 from Clara's neighborhood in Valencia, Spain. Which Spanish caption accurately presents BOTH the tradition and Clara's attributed neighborhood reason?",
      choices: [
        "En el barrio de Clara en Valencia construyen figuras para Las Fallas porque les permite a vecinos de todas las edades crear arte juntos.",
        "Todas las personas de España construyen figuras de papel porque hace frío en marzo.",
        "En Valencia nadie celebra Las Fallas porque prefieren quedarse solos.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each attributed participant statement to the tradition and personal/community reason it communicates.",
      pairs: [
        ["Mateo's family (Puebla, Mexico)", "Making tamales → sharing grandparents' stories together"],
        ["Clara's neighborhood (Valencia, Spain)", "Building Las Fallas figures → neighbors of all ages creating art"],
        ["Elena's weaving cooperative (Cusco, Peru): 'Tejemos mantas para cuidar los diseños de nuestras abuelas'", "Weaving mantas → preserving ancestral patterns"],
        ["Statement claiming 'All Spanish speakers do this for the exact same reason'", "Overgeneralization (does not keep reason tied to source)"],
      ],
    },
    check: {
      prompt:
        "A student presents Account 1 by saying: 'All Mexican families make tamales solely to eat corn.' How should they revise their presentation to stay faithful to Mateo's account?",
      choices: [
        "Remove the word 'tamales' and talk about pizza instead",
        "Tie the reason directly to Mateo's family: 'Para la familia de Mateo en Puebla, hacer tamales juntos importa porque comparten historias de los abuelos'",
        "Keep 'All Mexican families' because one family speaks for an entire country",
      ],
      correct: 1,
    },
    reteach:
      "Let's anchor your presentation with a two-part attribution sentence frame: Part 1 (Who + What): 'Según [nombre y lugar], ellos [tradición]...' (According to [person and place], they [practice]...). Part 2 (Their Stated Reason): '...porque para ellos [razón de la tarjeta].' (...because for them [reason from the card].). Plugging in the exact speaker name and stated reason via caption, voice, sign, or AAC makes your cultural presentation accurate and genuinely respectful.",
    transfer: {
      setting: "presenting a community-traditions poster at an open house",
      prompt:
        "A new attributed quote from Luis in San Juan, Puerto Rico reads: 'Mi grupo de jóvenes toca música de bomba los sábados en la plaza porque nos conecta con nuestra historia afroboricua y alegra al vecindario.' Which summary preserves BOTH the attribution and Luis's stated reason?",
      choices: [
        "Everyone in the Caribbean plays drums only indoors at school",
        "Luis dislikes Saturday music in San Juan because it is noisy",
        "In San Juan, Luis's youth group plays bomba music on Saturdays because it connects them to their Afro-Puerto Rican history and brings joy to the neighborhood",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Using Elena's attributed account from Cusco, Peru — 'En mi comunidad tejemos mantas con símbolos de montañas y ríos para honrar la naturaleza y recordar lo que enseñaron nuestras abuelas' — which presentation keeps both practice and reason tied accurately to Elena's community?",
      choices: [
        "En la comunidad de Elena en Cusco, Perú, tejen mantas con símbolos de montañas y ríos porque así honran la naturaleza y preservan las enseñanzas de sus abuelas.",
        "Todas las personas en Sudamérica tejen mantas azules porque no existen tiendas de ropa.",
        "En Cusco hacen tamales de montaña para ganar premios deportivos.",
      ],
      correct: 0,
      rubric: {
        what: "presented an attributed Spanish-speaking community tradition and accurately explained the participant's stated reason without overgeneralizing",
        notYet:
          "Overgeneralizes a single account to all Spanish speakers or omits the participant's stated reason for keeping the tradition.",
        partly:
          "Names the tradition and the participant's reason accurately and adds specific attribution to the person or community after one cue.",
        yes: "Presents the attributed practice and the participant's stated reason accurately via caption, voice, sign, or AAC while keeping the reason tied to that specific person or group.",
      },
    },
  },

  "aivo.world-languages.5.rehearsed-home-talk": {
    materials:
      "3-detail hobby/home cue cards, Spanish vowel-clarity reminder cards (a-e-i-o-u), pause-dot pacing strips, and voice, sign, or AAC presentation tools",
    stimulus:
      "Rehearsed 3-Detail Model — 'Mi pasatiempo en casa': '¡Hola! En mi tiempo libre me gusta la jardinería en el balcón. (pausa) Riego tres plantas de albahaca y tomates pequeños con mi tío. (pausa) Los domingos dibujo las hojas nuevas en mi cuaderno verde.'",
    teach:
      "When you rehearse a short Spanish talk about a hobby, home routine, or fictional home profile, clear pacing helps your listeners catch every detail you want to share! You may present at your own steady pace using speech, sign, or AAC — there is never any rush. Rehearsing means checking three things: (1) include three clear connected details, (2) keep familiar Spanish sounds crisp (pure vowels a-e-i-o-u, /ny/ in ñ, silent h) OR select clear signed/AAC forms for each key word, and (3) pause briefly at each period so listeners have time to take in every detail.",
    guided: {
      prompt:
        "Look at the Rehearsed 3-Detail Model ('Mi pasatiempo en casa'). Why are short '(pausa)' dots marked between the three sentences during rehearsal?",
      choices: [
        "They remind the presenter to pause calmly between details so listeners can clearly catch each key Spanish word",
        "They tell the presenter to skip the second sentence completely",
        "They mark places to start over from the beginning",
      ],
      correct: 0,
      hint: "Think about what helps an audience pick out three separate details while listening at a steady pace.",
    },
    practice: {
      prompt:
        "During rehearsal for a talk about cooking at home, a speaker practices the key Spanish words 'cocino' (co-CEE-noh), 'mañana' (mah-NYAH-nah), and 'zanahorias' (with silent h). Which preparation habit makes those key words clearest to listeners?",
      choices: [
        "Blending all three sentences together in one breathless whisper without pausing",
        "Practicing the clear Spanish sound cues (ñ as /ny/, silent h) or clear signed/AAC selections and pausing briefly between each detail",
        "Replacing all Spanish nouns with random English numbers",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each rehearsal strategy to how it helps listeners understand a practiced Spanish talk about home or hobbies.",
      pairs: [
        ["Marking 3 icon cards (hobby, partner/place, favorite moment)", "Keeps all three relevant details organized"],
        ["Adding a brief pause dot after each sentence", "Gives listeners time to catch each key word"],
        ["Checking pure Spanish vowels or clear AAC/sign selections beforehand", "Makes familiar words recognizable at a calm pace"],
        ["Checking that silent h and ñ words are practiced before sharing", "Prevents sound confusion on familiar words like 'hojas' and 'mañana'"],
      ],
    },
    check: {
      prompt:
        "A student rehearses a talk about their hobby of drawing comics and includes only one line: 'Me gusta dibujar.' What should they add during rehearsal so listeners hear a complete three-detail talk?",
      choices: [
        "Repeat 'Me gusta dibujar' four times without adding new facts",
        "Delete the word 'dibujar' and only wave goodbye",
        "Add two more connected details, such as where they draw ('Dibujo en la mesa de la sala') and what they draw ('Creo cómics de animales divertidos')",
      ],
      correct: 2,
    },
    reteach:
      "Let's rehearse your home or hobby talk on a 3-card pacing mat! Card 1 (Hobby or Routine): 'En casa me gusta cocinar arepas.' Card 2 (Who or Where): 'Cocino en la cocina con mi abuela.' Card 3 (Extra Detail): 'Mi parte favorita es mezclar la harina con agua.' Practice moving smoothly from Card 1 → tiny pause → Card 2 → tiny pause → Card 3 at your own steady pace via speech, sign, or AAC. Rehearsing key words beforehand lets you present calmly and clearly.",
    transfer: {
      setting: "sharing a favorite weekend hobby in a bilingual small group",
      prompt:
        "You rehearse a short Spanish talk about playing guitar at home so group members catch all three details: the instrument, when you practice, and what songs you enjoy. Which rehearsed script delivers all three details clearly?",
      choices: [
        "En mi tiempo libre toco la guitarra acústica. Practico veinte minutos los martes y jueves en mi cuarto. Me gusta tocar canciones folclóricas alegres.",
        "Guitarra. Cuarto. Música.",
        "En la escuela tengo matemáticas y ciencias, y mañana llueve en el parque.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "You prepare a rehearsed Spanish talk about a fictional family's evening routine with three clear details and practiced key words ('noche', 'leer', 'hermanos' with silent h). Which presentation draft meets every criterion cleanly?",
      choices: [
        "Hola, adiós, hermanos, noche.",
        "Por la noche leo cuentos en la sala con mis hermanos. Elegimos libros de aventuras y misterio. Después guardamos los libros en el estante azul.",
        "Por la mañana compro manzanas en el mercado y nado en la piscina.",
      ],
      correct: 1,
      rubric: {
        what: "delivered a rehearsed three-detail Spanish talk about family, home, or hobbies with clear key-word articulation, sign, or AAC forms at a steady self-directed pace",
        notYet:
          "Presents fewer than two relevant details or leaves key Spanish words unpracticed so listeners cannot identify the topic.",
        partly:
          "Shares three relevant details about home or a hobby and improves clarity of key words or pacing pauses on a second rehearsed run.",
        yes: "Delivers a rehearsed Spanish talk with three clear, connected details using well-practiced spoken sounds, clear signs, or accurate AAC selections at the learner's own pace.",
      },
    },
  },

  "aivo.world-languages.5.short-text-main-idea": {
    materials:
      "authentic-format Spanish community signs, event invitations, and store ads, print-clue highlighters, and main-idea sorting cards",
    stimulus:
      "Short Authentic-Style Texts — Text 1 (Park Sign with leaf border): '¡Cuida nuestro parque! Deposita la basura en los botes verdes y respeta las plantas.' · Text 2 (Shop Window Ad with bread icon): 'Panadería Sol — ¡Pan integral recién horneado hoy! Abierto desde las 7:00.' · Text 3 (Museum Sign beside a statue): 'Favor de no tocar las esculturas. Puedes tomar fotos sin flash.'",
    teach:
      "Community signs, ads, and short invitations communicate one clear message right away — and you can confirm that message by checking BOTH the heading and a specific PRINT clue beyond the illustration! Look at Text 1: a leaf border alone might look like a flower sale, yet the printed clues '¡Cuida nuestro parque!' (Take care of our park!) and 'Deposita la basura en los botes verdes' (Put trash in the green bins) prove the central message is keeping the park clean and protecting plants. Always point to one exact printed word or phrase that proves your main-idea choice!",
    guided: {
      prompt:
        "Look at Text 3 (the museum sign beside a statue). What is its central message, and which print clue beyond the statue picture proves it?",
      choices: [
        "Statues are for sale today — proved by the word 'esculturas'",
        "Visitors must not touch the sculptures, though flash-free photos are welcome — proved by 'no tocar las esculturas' and 'fotos sin flash'",
        "The museum closes permanently — proved by the word 'favor'",
      ],
      correct: 1,
      hint: "Read the printed rule words 'no tocar' (do not touch) and 'sin flash' (without flash) in Text 3.",
    },
    practice: {
      prompt:
        "Read Text 2 ('Panadería Sol — ¡Pan integral recién horneado hoy! Abierto desde las 7:00.'). Which central message fits this storefront ad?",
      choices: [
        "The bakery is closed all week for repairs",
        "The shop is hiring delivery drivers on Sundays",
        "Freshly baked whole-grain bread is available today starting at 7:00",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each short authentic-style Spanish text to its central message.",
      pairs: [
        ["'¡Cuida nuestro parque! Deposita la basura en los botes verdes.'", "Keep the park clean and respect plants"],
        ["'Se busca perro pequeño marrón. Llamar al centro comunitario.'", "Help find a missing small brown dog"],
        ["'Club de Robótica: ¡Inscríbete gratis esta semana en la biblioteca!'", "Sign up free for Robotics Club this week"],
        ["'Silencio, por favor: zona de lectura tranquila.'", "Keep voices quiet in the reading zone"],
      ],
    },
    check: {
      prompt:
        "A student sees a dog illustration on a Spanish poster reading 'Vacunación gratuita para mascotas — sábado en la plaza' and guesses it is a dog-adoption ad solely from the picture. What step fixes that mistake?",
      choices: [
        "Check the print clue 'Vacunación gratuita para mascotas' (free pet vaccination), which reveals a Saturday community pet-health clinic instead of adoption",
        "Ignore the printed text and guess from the dog's color",
        "Assume every sign with an animal illustration sells pet food",
      ],
      correct: 0,
    },
    reteach:
      "Let's use a two-spot text check on every short Spanish sign or ad! Spot 1 (Title/Top Line): Read the biggest words first — '¡Cuida nuestro parque!' or 'Panadería Sol'. Spot 2 (One Print Proof): Underline ONE action or key phrase underneath ('deposita la basura', 'no tocar', 'pan recién horneado'). Never trust the picture by itself — pairing the title with one print clue tells you exactly what the writer wants readers to know or do.",
    transfer: {
      setting: "navigating signs at a bilingual community rec center",
      prompt:
        "At a community center, you see a pool-area sign with waves drawn at the top reading: 'Piscina Infantil · Uso obligatorio de chaleco para principiantes · Caminar despacio en el borde.' What is the sign's central message?",
      choices: [
        "How to enter a community drawing contest",
        "Pool safety rules for beginners (life vests required and walking carefully along the edge)",
        "Where to buy warm whole-grain bread after swimming",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Read this short Spanish invitation poster featuring a bicycle icon: '¡Paseo Familiar en Bicicleta! Domingo 20 de octubre, 9:00 en la Plaza Central. Trae tu casco y agua. ¡Participación gratuita!' Which choice gives BOTH the central message and a print clue beyond the bicycle image?",
      choices: [
        "Main idea: A bicycle repair shop sale · Print clue: the bicycle icon",
        "Main idea: A closed street warning · Print clue: 'Plaza Central'",
        "Main idea: A free Sunday family bike ride inviting riders to bring helmets and water · Print clue: '¡Paseo Familiar en Bicicleta!' and '¡Participación gratuita!'",
      ],
      correct: 2,
      rubric: {
        what: "identified the central message of a short authentic-format Spanish ad, invitation, or sign and cited a supporting print clue beyond the image",
        notYet:
          "Guesses the text's purpose solely from an illustration without citing a printed Spanish word or phrase.",
        partly:
          "Selects the central message accurately and points to a supporting print clue after a prompt to check beyond the picture.",
        yes: "Accurately selects the central message of a short Spanish text and points to one clear print clue beyond the image supporting it.",
      },
    },
  },

  "aivo.world-languages.5.type-input-method": {
    materials:
      "Spanish keyboard layout reference chart, accessible on-screen/long-press accent picker guide, switch/touch typing practice cards, and two-line typing prompts",
    stimulus:
      "Spanish Input Methods Guide: (1) Spanish Physical/On-Screen Keyboard: dedicated 'ñ' key right beside 'l'; accent dead-key (´) pressed BEFORE a vowel types á, é, í, ó, ú; Shift/symbol keys type ¿ and ¡. (2) Tablet / Accessible Touch Long-Press: hold 'n' → select 'ñ'; hold 'a/e/i/o/u' → pick accented vowel; hold '?' or '!' → select '¿' or '¡'.",
    teach:
      "Typing Spanish clearly on a computer, tablet, or accessible on-screen keyboard means knowing how to enter special Spanish characters — á, é, í, ó, ú, ñ, ü, ¿, and ¡ — without skipping them! On a Spanish keyboard layout, 'ñ' has its own dedicated key right beside 'l', and tapping the accent dead-key right before a vowel turns 'a' into 'á' or 'o' into 'ó'. On a tablet, touch screen, or switch-accessible virtual keyboard, long-pressing or scanning the pop-up character bar lets you pick 'ñ', '¿', '¡', or accented vowels smoothly so every typed word keeps its real meaning.",
    guided: {
      prompt:
        "You are typing the Spanish greeting '¿Cómo estás?' on a tablet using the accessible touch keyboard described in the Input Methods Guide. How do you enter the opening inverted mark '¿' and the accented 'ó'?",
      choices: [
        "Type a regular '?' at the start and leave off all accents",
        "Replace '¿' with the letter 'i' and type two o's ('Coomo')",
        "Long-press '?' to select '¿' and long-press 'o' to select 'ó' (and 'a' for 'á')",
      ],
      correct: 2,
      hint: "Check Method 2 (Tablet / Accessible Touch Long-Press) in the Spanish Input Methods Guide.",
    },
    practice: {
      prompt:
        "On a Spanish computer keyboard layout, you want to type the sentence 'Mañana es sábado.' Which key actions accurately produce BOTH 'ñ' and 'á'?",
      choices: [
        "Press the dedicated 'ñ' key beside 'l', and tap the accent dead-key (´) followed immediately by 'a' to get 'á'",
        "Press 'n' twice for 'ñ' and type an apostrophe after 'a' ('sa'bado')",
        "Press Caps Lock on 'N' and put a comma over 'a'",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each Spanish typing goal to the exact input-method action that produces the intended character.",
      pairs: [
        ["Typing 'ñ' in 'piñata' on a Spanish keyboard", "Press the dedicated ñ key beside l"],
        ["Typing 'í' in 'sí' using a dead-key layout", "Tap the accent dead-key (´) then tap i"],
        ["Typing '¡' in '¡Gracias!' on a touch keyboard", "Long-press ! and choose ¡ from the pop-up bar"],
        ["Typing 'ü' in 'pingüino' on a touch or Spanish layout", "Use the dieresis (¨) dead-key or long-press u → ü"],
      ],
    },
    check: {
      prompt:
        "A student types two Spanish lines on an English keyboard without switching input methods: 'Hola! Como estas? Nos vemos manana.' Which typed revision properly uses Spanish input characters throughout BOTH lines?",
      choices: [
        "¡Hola? ¿Como estas! Nos vemos manana.",
        "¡Hola! ¿Cómo estás? Nos vemos mañana.",
        "Hola! C'omo est'as? Nos vemos ma~nana.",
      ],
      correct: 1,
    },
    reteach:
      "Let's practice a calm 2-line typing routine with your preferred accessible input method (Spanish physical layout, long-press touch pop-up, or on-screen switch keyboard). Before hitting send, scan your two typed lines for the Big Three Spanish Marks: (1) Opening marks ¿ and ¡, (2) The letter ñ in words like mañana, niño, or cumpleaños, and (3) Accented vowels á, é, í, ó, ú in words like ¿Cómo?, estás, música, or sábado. Taking an extra moment to select the exact character from the input bar makes your typed Spanish look authentic and clear!",
    transfer: {
      setting: "typing a digital slide for a bilingual class presentation",
      prompt:
        "You compose a two-line title slide in Spanish about your favorite subject and birthday month using your school tablet's Spanish input bar. Which typed slide preserves EVERY intended Spanish character and special mark?",
      choices: [
        "Mi clase favorita es musica. ?Cuando es tu cumpleanos?",
        "Mi clase favorita es mus'ica. ¿Cu'ando es tu cumplean~os?",
        "Mi clase favorita es música. ¿Cuándo es tu cumpleaños?",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Using the Spanish input method or accessible virtual keyboard, you must type two short lines greeting a friend and asking if they want to study Spanish tomorrow. Which typed two-line draft preserves every Spanish character and punctuation mark cleanly?",
      choices: [
        "¡Hola, Sofía! ¿Quieres estudiar español mañana?",
        "Hola, Sofia! Quieres estudiar espanol manana?",
        "¡Hola, Sof'ia! ¿Quieres estudiar espa~nol ma~nana?",
      ],
      correct: 0,
      rubric: {
        what: "typed two short Spanish lines using a Spanish keyboard layout or accessible input method preserving intended characters and special marks",
        notYet:
          "Types Spanish lines omitting accents, ñ, and opening ¿/¡ marks or substitutes stray punctuation symbols like apostrophes and tildes.",
        partly:
          "Uses the Spanish input method accurately for one special character type (such as ñ) and repairs missing accents or ¿/¡ marks after checking.",
        yes: "Composes two short Spanish lines using the Spanish keyboard layout or accessible input method, accurately preserving all intended characters and special marks.",
      },
    },
  },
};
