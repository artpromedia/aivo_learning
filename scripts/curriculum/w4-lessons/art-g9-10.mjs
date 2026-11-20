/**
 * Wave 4 bespoke skill-lesson source for shard `art-g9-10` (34 Grades 9–10
 * NCAS Visual Arts skills: 17 Grade 9 + 17 Grade 10).
 *
 * Compiled by `scripts/curriculum/k12-9-wave4-lesson-packs.mjs` into:
 *   - `creative-arts-g9-lessons-fall-2026.ts` (17 Grade 9 skills)
 *   - `creative-arts-g10-lessons-fall-2026.ts` (17 Grade 10 skills)
 */

export const lessons = {
  // =========================================================================
  // GRADE 9 (17 skills)
  // =========================================================================

  "aivo.art.9.adapt-three-formats": {
    materials:
      "three pre-cut viewfinder mats (1:1 square, 16:9 horizontal, 2:3 vertical), charcoal thumbnail sketchbook, proportional grid overlay, and reference prints",
    teach:
      "Changing an image's frame proportions—from a balanced 1:1 square to a panoramic wide rectangle or a tall vertical column—alters how every shape relates to the borders. Simply stretching the artwork distorts proportions, while mechanically cropping the edges often slices off breathing room or leaves the focal point stranded near a corner. Skilled visual designers recompose for each aspect ratio by redistributing negative space, adjusting secondary directional lines, and keeping the primary focal anchor supported by strong value or scale contrast. A successful adaptation feels native to each container while keeping the central visual idea unmistakably intact.",
    guided: {
      prompt:
        "You have composed a square charcoal drawing of a greenhouse archway with a sunlit fern placed at the lower-left third intersection. Now you must adapt the image into a tall 2:3 vertical poster without losing the fern as the focal point. Which recomposition strategy preserves the focal anchor most effectively?",
      choices: [
        "Extend the glass ceiling ribs upward toward the lower-left fern while preserving sharp contrast around it.",
        "Scale the entire square drawing vertically by 150 percent so the archway and fern stretch to fill the taller frame evenly.",
        "Crop out the left third of the greenhouse and center the empty gravel path so vertical borders stay strictly symmetrical.",
      ],
      correct: 0,
      hint: "Look for a change that uses the added vertical space to guide the viewer's eye back toward the original subject.",
    },
    practice: {
      prompt:
        "A student adapts a tall portrait of a streetlamp over a rain-slicked alley into a wide 16:9 banner by keeping the lamp centered and leaving large blank gray blocks on both left and right sides. During critique, why do peers say the wide version loses visual tension?",
      choices: [
        "Horizontal banners cannot hold vertical subjects unless the lamp is tilted onto a sharp diagonal.",
        "Unactivated margins on both sides isolate the lamp instead of using horizontal rhythm or leading lines across the frame.",
        "Wide formats always require placing at least three equally bright focal objects along the horizon line.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each format-adaptation adjustment to the frame proportion it is best suited to resolve.",
      pairs: [
        [
          "Build echoing horizontal rooflines or shadow bands to bridge wide side margins",
          "Panoramic wide format (16:9)",
        ],
        [
          "Stack foreground, midground, and soaring canopy elements along an ascending vertical axis",
          "Tall vertical format (2:3)",
        ],
        [
          "Use centered radial symmetry or a tight diagonal counterweight across equal borders",
          "Balanced square format (1:1)",
        ],
        [
          "Shift the focal anchor slightly off-center so long left-to-right gaze movement has room to travel",
          "Panoramic wide format (16:9)",
        ],
      ],
    },
    check: {
      prompt:
        "While converting a wide 16:9 cityscape of a suspension bridge into a 1:1 square album cover, an illustrator removes half of the bridge deck. What visual check confirms that the focal point—a lone cyclist beneath the main tower—still commands the composition?",
      choices: [
        "Verifying that the bridge tower and cyclist occupy exactly fifty percent of the square canvas area.",
        "Confirming that every secondary building from the wide drawing still appears somewhere near the borders.",
        "Checking at thumbnail scale that the suspension cables and sharpest value contrast still converge directly on the cyclist.",
      ],
      correct: 2,
    },
    reteach:
      "Think of frame formats like three different rooms—a square studio, a long gallery corridor, and a narrow stairwell—where you are staging the exact same sculpture. You would never flatten the sculpture with a roller to make it fit the stairwell, nor push it into an awkward closet just to trim the floor plan. Instead, you arrange lighting, surrounding sightlines, and open wall space to fit each room's proportions while ensuring visitors still lock onto the sculpture first. Using three cut-paper viewfinders over one thumbnail sheet lets you test how negative space shifts before committing to a final piece.",
    transfer: {
      setting: "for a school literary magazine campaign",
      prompt:
        "You designed a linocut illustration of an owl perched on a compass rose for the magazine's tall print cover. The editorial team also needs a square social post and a wide website header using the same artwork. Which production plan maintains visual unity across all three deliverables?",
      choices: [
        "Create three deliberate layouts that keep the owl's contrast intact while re-arranging branch lines and typography to fit each aspect ratio.",
        "Export the original vertical cover image once and let the web platform auto-crop the center strip for both the header and square tile.",
        "Redraw an entirely unrelated subject for the wide header because one motif can never translate across three different frame ratios.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two ninth-grade designers present square, wide, and tall studies of a brass trumpet resting on sheet music. Jordan kept the bell of the trumpet as the highest-contrast point and reworked the curving staff lines to hug each border; Riley pasted the exact same trumpet cutout into all three frames without altering the background folds. Whose set demonstrates stronger format adaptation?",
      choices: [
        "Riley's set, because leaving the background folds untouched proves the original focal object stayed intact across borders.",
        "Jordan's set, because the directional staff lines and negative space adapt to each frame while anchoring the trumpet bell.",
        "Neither set, because an authentic format adaptation must introduce a completely different primary subject for each ratio.",
      ],
      correct: 1,
      rubric: {
        what: "recomposing one visual subject across square, wide, and tall aspect ratios while preserving the focal point",
        notYet:
          "Stretches, distorts, or mechanically crops a single drawing so the focal point is clipped, sidelined, or surrounded by unconsidered dead space.",
        partly:
          "Produces three distinct format studies that retain the subject, though negative space or supporting directional lines work well in only one or two ratios.",
        yes:
          "Recomposes the image thoughtfully for square, wide, and tall frames, adjusting supporting structure and negative space so the focal point stays commanding in all three.",
      },
    },
  },

  "aivo.art.9.chart-project-palette": {
    materials:
      "heavyweight acrylic or gouache swatch paper, palette knife, value scale strip (1–10), Munsell-style hue wheel, and archival pigment pen",
    teach:
      "Every mixed color lives at a specific address across three independent dimensions: hue (its color family on the wheel, such as cadmium orange or ultramarine blue), value (how light or dark it reads on a grayscale from 1 to 10), and intensity or chroma (how pure and vivid it is versus muted toward neutral gray). Mixing and labeling a project palette of twelve or more swatches before starting a major painting turns guesswork into repeatable studio control. By noting each swatch's exact pigment recipe alongside its hue, value step, and saturation level, an artist can remix a weathered terracotta midtone or cool low-chroma shadow days later without muddying the painting.",
    guided: {
      prompt:
        "A painter mixes ultramarine blue with a small touch of burnt sienna and white until the resulting steel-blue swatch reads at step 7 on a 10-step grayscale. Which three-dimensional label accurately records this swatch on a project palette chart?",
      choices: [
        "Hue: green-yellow; Value: dark (step 2); Intensity: high chroma.",
        "Hue: blue; Value: light-high (step 7); Intensity: pure saturated.",
        "Hue: blue; Value: light (step 7); Intensity: muted low-chroma.",
      ],
      correct: 2,
      hint: "White raises value toward the lighter end of the scale, while adding a warm earth complement lowers chroma.",
    },
    practice: {
      prompt:
        "During a palette review, you notice two red swatches on a student's 14-swatch chart: Swatch A is mixed with titanium white to reach value 8, and Swatch B is mixed with a trace of phthalo green to stay at value 5. How do those two mixtures differ along the three color dimensions?",
      choices: [
        "Swatch A moves lighter in value as a tint, whereas Swatch B drops in chroma toward a muted mid-value tone.",
        "Swatch A boosts chroma to peak saturation, whereas Swatch B rotates completely into an unrelated blue-violet hue family.",
        "Both swatches retain identical lightness and intensity because each mixture starts from the exact same tube of red pigment.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each studio color adjustment to the specific palette dimension it alters most directly.",
      pairs: [
        [
          "Adding a tiny amount of a color's complement to dull a loud crimson into brick red",
          "Intensity (chroma / saturation)",
        ],
        [
          "Stepping a cobalt mixture lighter with titanium white so it sits at step 8 on the gray scale",
          "Value (lightness / darkness)",
        ],
        [
          "Shifting yellow steadily toward yellow-orange by introducing warm vermilion pigment",
          "Hue (color family)",
        ],
        [
          "Mixing ivory black into ochre so the swatch drops from step 6 down to step 3",
          "Value (lightness / darkness)",
        ],
      ],
    },
    check: {
      prompt:
        "An artist charting a 12-swatch nocturnal landscape palette labels Swatch 9 simply as 'pretty dark misty purple.' What essential information is missing if the artist needs to reproduce and compare that swatch reliably across a three-week studio project?",
      choices: [
        "A poetic title describing the mood of the evening sky in the finished painting.",
        "Standardized hue family, measured value number, relative intensity rating, and base pigment mix.",
        "The retail price of each paint tube and the brand of synthetic brush used to apply the swatch.",
      ],
      correct: 1,
    },
    reteach:
      "Picture a color chart as a three-knob studio synthesizer rather than a single list of paint names. Turning the Hue knob rotates you around the color wheel from red to orange to violet; sliding the Value fader moves the brightness up toward white or down toward black; dialing back the Intensity knob pulls a neon-pure pigment inward toward a calm, weathered gray. When you paint twelve or more swatches on heavyweight cards and log all three knob settings beside each dried sample, you build a dependable visual map you can hold right next to your canvas to verify every tonal and chromatic decision.",
    transfer: {
      setting: "in a theatrical scenic design crew",
      prompt:
        "As lead scenic painter for a school production set in a sun-bleached coastal town, you hand three student painters a 15-swatch palette chart so every flat looks unified under stage lights. Which chart entry prevents two crew members from painting mismatched walls?",
      choices: [
        "A dried swatch labeled 'warm beachy tan' with instructions to blend by eye until it looks right from the auditorium seats.",
        "Three unmixed primary paint dots accompanied by written instructions to mix a pale sand tone directly on the wall flat.",
        "A dried chip tagged 'Hue: yellow-orange | Value: 8 | Low chroma | Mix: 4 white, 1 raw sienna, trace ultramarine.'",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Review two 12-swatch project charts prepared for a botanical gouache series. Maya organized her twelve dried swatches from light to dark with explicit hue, value-step, and intensity tags plus mixing ratios; Devon painted twelve vivid tube swatches straight from the set and wrote only the manufacturer's marketing names underneath. Why does Maya's chart better support complex studio work?",
      choices: [
        "Maya's chart maps actual mixed relationships across hue, value, and chroma so subtle neutralized and tonal colors can be remixed accurately.",
        "Devon's chart is stronger because commercial tube names already guarantee consistent value and intensity across every brand.",
        "Both charts work equally well because artists only need value labels when working strictly in monochrome charcoal.",
      ],
      correct: 0,
      rubric: {
        what: "mixing and cataloging a 12+ swatch project palette labeled by hue, value, and intensity",
        notYet:
          "Produces fewer than twelve swatches, uses mostly unmixed tube colors, or omits hue, value, and intensity designations.",
        partly:
          "Mixes twelve or more project swatches and records some dimensions accurately, though value or intensity labels remain vague or inconsistent across swatches.",
        yes:
          "Mixes a cohesive palette of twelve or more swatches and accurately documents each swatch's hue family, value level, and intensity for reliable studio use.",
      },
    },
  },

  "aivo.art.9.compare-context-display": {
    materials:
      "paired field-site and museum-gallery photographs, exhibition wall-label samples, architectural context comparison graphic organizer, and provenance notes",
    stimulus:
      "Object Case Study — Carved Cedar Architectural House Post (Pacific Northwest Coast). Original Setting: stood outdoors as a load-bearing structural pillar inside a coastal community plank house, surrounded by hearth smoke, spoken lineage histories, seasonal ceremony, rain, and cedar forest light. Museum Display: stands freestanding beneath focused track spotlights inside a climate-controlled white-walled gallery behind a low stanchion, paired with a 90-word English text plaque.",
    teach:
      "An artwork never communicates in a vacuum; its physical surroundings actively shape how viewers understand its purpose and power. Moving a ceremonial mask, stained-glass lancet, street mural panel, or carved house post from its original living environment into a museum gallery alters lighting, scale perception, sensory experience, and human interaction. A museum vitrine can preserve fragile materials and grant close visual inspection to global audiences, yet it also removes sound, movement, architectural function, and community participation. Comparing original context against gallery display equips art historians and curators to analyze both what conservation protects and what recontextualization silences.",
    guided: {
      prompt:
        "Using the Carved Cedar Architectural House Post case study, what major perceptual shift occurs when the post moves from the plank house to the white-walled gallery?",
      choices: [
        "The gallery eliminates fine carving textures because overhead track spotlights completely flatten three-dimensional wood relief.",
        "The post shifts from an active structural and ceremonial community anchor to an isolated object viewed silently from afar.",
        "The cedar transforms into an older historical artifact simply because museum climate controls freeze its physical aging process.",
      ],
      correct: 1,
      hint: "Compare how people interacted with the post in the plank house versus how visitors encounter it behind a gallery stanchion.",
    },
    practice: {
      prompt:
        "A medieval stained-glass window panel originally installed thirty feet high in a stone cathedral aisle is mounted at eye level inside an electrically backlit museum wall box. Which pair of observations captures both a gain and a loss from that relocation?",
      choices: [
        "Museum viewers lose the ability to see any color variation, while gaining the authentic acoustics of a vaulted stone chapel.",
        "Both settings deliver an identical visual encounter because glass retains the same mineral pigments regardless of building architecture.",
        "Museum viewers gain close-up inspection of fine leadwork and painted brushwork, while losing shifting daylight and the soaring architectural scale.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Classify each observed feature of a ceremonial West African masquerade headdress as belonging either to its original performance context or to a conventional glass-case museum display.",
      pairs: [
        [
          "Seen in kinetic motion accompanied by percussion, song, and full raffia regalia",
          "Original cultural context",
        ],
        [
          "Held motionless on an acrylic mount under constant UV-filtered gallery lighting",
          "Museum display context",
        ],
        [
          "Interpreted through a brief printed wall label listing accession number and region",
          "Museum display context",
        ],
        [
          "Experienced outdoors by community members who understand its lineage role",
          "Original cultural context",
        ],
      ],
    },
    check: {
      prompt:
        "When curating a gallery room that displays utilitarian Japanese tea bowls (*chawan*), a museum adds high-resolution video of a tea gathering alongside tactile clay shard samples visitors may hold. What display limitation is the curator directly addressing?",
      choices: [
        "The loss of tactile weight, ritual pacing, and physical handling that occurs when functional vessels sit untouchable behind glass.",
        "The misconception that ceramic vessels cannot survive indoor exhibition without constant exposure to boiling water.",
        "The need to replace the original historic tea bowls with digital projections so the physical pottery can stay in storage.",
      ],
      correct: 0,
    },
    reteach:
      "Imagine unplugging an acoustic guitar from a crowded neighborhood porch jam and pinning it motionless inside a silent, brightly lit glass box. Visitors standing two feet from the glass can finally count every wood-grain ripple and mother-of-pearl inlay, which is genuinely valuable—yet they can no longer hear its resonance, watch fingers bend a string, or feel the community gathered around it. Every time an artwork shifts from its birthplace into a museum, ask two twin questions: what visual clarity or preservation did the move make possible, and what living function, sensory cue, or social relationship stayed behind?",
    transfer: {
      setting: "when planning a local heritage exhibit",
      prompt:
        "Your city museum acquires a weathered neighborhood hand-painted bodega sign and plans to hang it alone on a blank white wall with only the date '1984.' What curatorial addition would best help visitors understand what changed when the sign left its street corner?",
      choices: [
        "Repaint the chipped lettering with fresh glossy enamel so the sign looks brand-new under gallery track lamps.",
        "Pair the sign with archival street photographs, oral-history audio from shop patrons, and a brief note explaining its former storefront role.",
        "Remove the date label entirely so viewers judge the hand-lettered typography strictly as abstract color shapes.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Two essays compare the Carved Cedar House Post's original setting with its museum installation. Essay 1 focuses exclusively on how clean the museum lighting looks and claims the gallery improved the carving; Essay 2 documents how the gallery aids conservation and close inspection while noting the removal of load-bearing function, hearth light, and spoken lineage context. Which essay demonstrates balanced contextual comparison?",
      choices: [
        "Essay 1, because standardized museum conservation lighting always delivers the most authoritative viewing experience for historic sculpture.",
        "Neither essay, because formal art-historical analysis should avoid discussing surrounding architecture or shifting natural lighting conditions.",
        "Essay 2, because it weighs conservation and close access gained in the gallery alongside cultural functions altered by removal.",
      ],
      correct: 2,
      rubric: {
        what: "comparing an object's original living or architectural setting with its museum display and analyzing what shifts",
        notYet:
          "Describes only the artwork's appearance or assumes one setting is inherently better without examining how context shapes meaning.",
        partly:
          "Identifies concrete physical differences between original setting and museum display, though connects only a few details to changes in viewer meaning or function.",
        yes:
          "Systematically compares original setting and museum display across lighting, scale, interaction, and cultural function, explaining clearly what the relocation reveals and what it alters.",
      },
    },
  },

  "aivo.art.9.connect-movement-moment": {
    materials:
      "historical timeline cards, primary-source artist manifestos, paired artwork reproductions (19th–20th century), and cause-and-effect evidence matrix",
    stimulus:
      "Historical Dossier — Early 20th-Century Shifts: (1) Impressionism (1870s France): rapid expansion of rail travel, mass-produced collapsible metal paint tubes, and urban Haussmann boulevards alongside photography's rise. (2) Dada (1916–1922 Europe/US): industrialized trench warfare of World War I, mass propaganda newspapers, and disillusionment with nationalist rationality. (3) Bauhaus (1919–1933 Germany): post-WWI housing shortages and expanding factory mass production.",
    teach:
      "Art movements rarely emerge as isolated stylistic fashions; they crystallize as visual arguments shaped by technological inventions, economic upheavals, and political crises. The invention of photography and portable metal paint tubes liberated Impressionists to work outdoors (*en plein air*) and prioritize fleeting atmospheric light over literal documentary detail. Decades later, the mechanized devastation of World War I drove Dada artists to shatter traditional beauty with photomontage, nonsense typography, and everyday found objects to protest wartime logic. Connecting a movement to its historical moment requires pairing specific visual features in the artworks with verifiable contemporary conditions.",
    guided: {
      prompt:
        "Using the Historical Dossier, which evidence-based connection links a concrete technological or social condition of 1870s France to an observable hallmark of Impressionist painting?",
      choices: [
        "Collapsible metal paint tubes and suburban rail lines enabled painters to travel easily and paint changing outdoor light directly on site.",
        "The outbreak of World War I forced French painters indoors to create stark black-and-white anti-war collages from newspapers.",
        "Factory housing shortages led Impressionists to eliminate brushstrokes in favor of molded steel tubular furniture.",
      ],
      correct: 0,
      hint: "Check entry (1) in the dossier for the material tools and transport changes that supported painting outdoors.",
    },
    practice: {
      prompt:
        "Hannah Höch and other Berlin Dadaists sliced mass-printed magazine photographs and news headlines into jarring, mismatched photomontages right after World War I. Which historical explanation best accounts for both their material choice and fragmented style?",
      choices: [
        "Fine oil canvas was legally banned in Weimar Germany, leaving urban artists with no material option besides gluing salvaged newsprint.",
        "Artists cut up mass-media print culture used in wartime propaganda to expose the era's political fractures and absurdity.",
        "Photomontage was invented primarily to replicate Renaissance linear perspective using cheaper printed paper substitutes.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each art movement's defining visual strategy to the historical force that propelled it.",
      pairs: [
        [
          "Impressionist rapid broken brushwork capturing steam locomotives and sunlit cafés",
          "Portable paint tubes, rail transit, and early photography",
        ],
        [
          "Dada readymades, chaotic typography, and anti-rational photomontages",
          "Industrialized destruction of World War I and wartime propaganda",
        ],
        [
          "Bauhaus stripped-down geometric typography and modular steel-and-glass furniture",
          "Post-war industrial manufacturing and urgent urban housing needs",
        ],
        [
          "Mexican Muralism's monumental public frescoes depicting indigenous labor and history",
          "Post-Revolutionary state literacy campaigns and national civic rebuilding",
        ],
      ],
    },
    check: {
      prompt:
        "A student writes, 'Bauhaus designers liked clean circles and rectangles simply because they got bored with decorative Victorian wallpaper.' How should that claim be strengthened to reflect rigorous historical analysis?",
      choices: [
        "Replace 'Victorian wallpaper' with 'ancient Greek ceramics' so the stylistic comparison spans a much broader historical timeline.",
        "Add a personal reflection evaluating whether tubular steel chairs feel more comfortable than carved Victorian wooden armchairs.",
        "Link Bauhaus geometric reduction to post-WWI industrial factory production and affordable mass-producible design.",
      ],
      correct: 2,
    },
    reteach:
      "Treat an art movement like a letter sent from a specific year rather than a timeless poster floating in space. To decode why the artists chose those exact materials, colors, and compositions, look at three clues on the envelope: what new tools or technologies just arrived, what crisis or everyday transformation people were living through, and what older artistic rules suddenly felt out of date. When your analysis ties one visible artistic trait—such as jagged collage cuts or modular sans-serif grids—directly to one documented historical force, you replace vague opinion with historical evidence.",
    transfer: {
      setting: "in an interdisciplinary history and art seminar",
      prompt:
        "While researching 1960s Pop Art in the United States and Britain, you examine Andy Warhol's silkscreened soup cans and Roy Lichtenstein's Benday-dot comic canvases. Which historical thesis connects these formal techniques most accurately to their post-WWII moment?",
      choices: [
        "Pop artists adopted commercial screenprinting and comic-dot graphics to mirror—and question—booming postwar consumer advertising and mass television media.",
        "Pop artists painted commercial packaging because American museums closed during the 1960s and supermarkets became the only exhibition spaces.",
        "Pop artists chose bright primary colors solely to revive medieval illuminated manuscript traditions during the Space Race.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two ninth-grade presentations analyze the Harlem Renaissance (1920s–1930s). Presentation A lists birth dates of five painters and notes that their colors are vibrant; Presentation B links Aaron Douglas's bold rhythmic silhouettes and jazz-inflected geometric rays to the Great Migration, Black urban cultural vitality, and the *New Negro* literary movement. Which presentation demonstrates stronger historical-moment analysis?",
      choices: [
        "Presentation A, because biographical birth dates stay strictly factual without speculating on social trends.",
        "Presentation B, because it ties observable formal choices directly to documented demographic, literary, and cultural forces of the era.",
        "Both presentations are equally analytical because any mention of visual color automatically implies historical context.",
      ],
      correct: 1,
      rubric: {
        what: "analyzing how a specific art movement responded visually to its contemporary historical, technological, or political conditions",
        notYet:
          "Summarizes surface visual traits or artist biographies without connecting the movement to specific historical events, technologies, or social shifts.",
        partly:
          "Names a real historical event alongside an art movement, though the link between specific visual strategies and contemporary circumstances remains general.",
        yes:
          "Builds an evidence-based account connecting concrete formal, material, and thematic traits of an art movement directly to documented historical forces of its moment.",
      },
    },
  },

  "aivo.art.9.critique-own-intent": {
    materials:
      "work-in-progress artwork, written intention card, red/blue critique sticky notes, viewing distance tape marker, and self-critique checklist",
    stimulus:
      "Studio Self-Critique Brief — Artist's Stated Intention: 'I want this mixed-media collage of an empty train platform at dusk to feel quiet, isolating, and expansive.' Observed Work-in-Progress: The platform is crowded with twelve bright neon-orange advertising posters, bold diagonal ink crosshatching fills every inch of the sky, and the solitary commuter figure is the exact same mid-gray tone as the concrete pillar behind them.",
    teach:
      "Honest self-critique is not self-criticism; it is a diagnostic comparison between what you intended an artwork to communicate and what the visible marks actually trigger for a viewer. Artists often know their own story so intimately that they project missing moods onto a canvas even when the visual cues contradict them. By stepping back to viewing distance, re-reading your stated intention, and auditing concrete elements—value contrast, color temperature, density of detail, and focal clarity—you can pinpoint exact gaps between intent and effect. Naming those gaps in observable studio language immediately yields focused revisions rather than vague frustration.",
    guided: {
      prompt:
        "Using the Studio Self-Critique Brief, which visual gap most directly undermines the artist's intention to evoke quietness and spacious isolation?",
      choices: [
        "The collage depicts low twilight dusk lighting instead of bright midday sunlight shining directly across the train tracks.",
        "The composition includes only a single commuter figure rather than a bustling rush-hour crowd waiting along the platform edge.",
        "Bright neon posters and dense sky hatching create visual noise while matching gray tones hide the lone commuter.",
      ],
      correct: 2,
      hint: "Compare the stated calm, expansive goal against what is actually shouting for attention on the surface.",
    },
    practice: {
      prompt:
        "A ceramicist intends for a coiled stoneware vessel to convey 'fragile upward growth,' yet the finished bisque piece has thick slumped walls, a heavy dark iron glaze pooling around a wide flat base, and a narrow closed rim. Which self-critique statement accurately names the intent-to-effect gap?",
      choices: [
        "The heavy bottom mass and dark pooling glaze anchor the form downward, contradicting the intended sense of delicate vertical lift.",
        "The vessel looks unsuccessful because stoneware clay can never represent organic botanical subjects.",
        "The artist should change the written intention statement to 'heavy industrial paperweight' so no revision is ever required.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each observable gap between artistic intention and visible result to the targeted studio revision that addresses it.",
      pairs: [
        [
          "Intend calm minimalism, but frantic brush texture fills the entire canvas",
          "Quiet the background with broad, low-contrast glazes",
        ],
        [
          "Intend dramatic focus on a lantern, but background windows shine equally bright",
          "Lower surrounding values so the lantern holds the brightest highlight",
        ],
        [
          "Intend joyful kinetic motion, yet rigid centered horizontals freeze the scene",
          "Introduce rhythmic diagonals and asymmetric negative space",
        ],
        [
          "Intend an intimate close encounter, yet tiny figures vanish in distant scenery",
          "Crop closer and enlarge primary silhouettes toward the picture plane",
        ],
      ],
    },
    check: {
      prompt:
        "During a mid-project check-in, Marcus says, 'My watercolor portrait is supposed to look tense and uneasy, and I think it just looks terrible.' How can Marcus reframe that judgment into an actionable self-critique grounded in intent versus effect?",
      choices: [
        "Discard the watercolor sheet immediately and switch to opaque acrylic paint because watercolor cannot communicate psychological tension.",
        "Identify that soft pastel washes and calm symmetry read as gentle, then test starker shadows or an off-center crop.",
        "Poll several classmates on whether they personally enjoy portraits before consulting his written intention card a second time.",
      ],
      correct: 1,
    },
    reteach:
      "Think of your artwork as a message sent across a noisy room where viewers can only see the signals on the canvas—not the notes inside your head. Place your written intention on one side of the easel and stand six feet back as if a stranger painted the work. First, describe only what your eyes actually register: where contrast jumps, which colors dominate, and how crowded the space feels. Then lay those two lists side by side; wherever the canvas contradicts your stated goal, you have just uncovered a concrete design lever you can adjust.",
    transfer: {
      setting: "when designing a theater program cover",
      prompt:
        "You are illustrating a program cover intended to signal a sharp, fast-moving courtroom drama. Your first digital proof uses pale lavender gradients, rounded bubble lettering, and softly blurred gavels. What diagnostic revision brings the cover in line with your stated intent?",
      choices: [
        "Add extra glitter textures over the lavender backdrop to increase overall visual polish.",
        "Keep the rounded lettering and soft blur but insert a paragraph explaining that the play is suspenseful.",
        "Shift to high-contrast stark lighting, crisp angular typography, and tighter dramatic cropping around the gavel.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Evaluate two students' written self-critiques of charcoal drawings intended to convey 'sheltered warmth inside a winter storm.' Student A writes: 'The icy window frame works well, yet my interior lamp casts flat gray tones with almost no bright glow, so the room feels just as cold as the snow outside.' Student B writes: 'I worked really hard on the snowflakes and hope the viewer understands it is cozy inside.' Whose critique accurately diagnoses an intent-effect gap?",
      choices: [
        "Student A, because the critique cites exact tonal evidence explaining where visible effect diverges from intended warmth.",
        "Student B, because acknowledging effort and expressing optimism keeps self-evaluation constructive.",
        "Neither student, because artists should wait until peers interpret a work before checking their own intent.",
      ],
      correct: 0,
      rubric: {
        what: "critiquing one's own artwork against its stated intention using observable visual evidence",
        notYet:
          "Offers broad self-judgment ('it looks bad' or 'it's fine') without testing visible artistic choices against the stated intention.",
        partly:
          "Compares the work to its stated goal and spots one general mismatch, though identifies limited visual evidence or vague next steps.",
        yes:
          "Pinpoints specific gaps between stated intention and observable visual effects—citing elements like value, color, or composition—and connects each gap to a concrete revision.",
      },
    },
  },

  "aivo.art.9.defend-a-reading": {
    materials:
      "artwork reproduction with full museum tombstone metadata (artist, title, series, year, medium), historical context note, and claim-evidence-counterclaim organizer",
    stimulus:
      "Artwork Brief — Title: *After the Quarry Shift (No. 4 from the Dust and Iron Series)*, 1938, lithograph on paper. Visual Details: Three workers walk uphill along a dark ridge silhouetted against pale factory smoke; oversized shovels tilt backward across their shoulders like heavy diagonal beams; the foreground ground plane is cracked and barren, while a small lit kitchen window glows warmly in the distant valley below.",
    teach:
      "Interpreting an artwork means constructing an argument anchored in observable evidence, not guessing a secret answer or inventing feelings disconnected from the work. Strong high-school art interpretation weaves together visual evidence inside the frame with contextual anchors—the artwork's title, its placement within a broader series, its medium, and its historical period. Because complex works often invite more than one plausible reading, defending your interpretation requires testing it fairly against an alternative reading. Showing why your reading accounts for more of the visual and contextual details—without dismissing the counter-reading unfairly—marks genuine critical rigor.",
    guided: {
      prompt:
        "Using the Artwork Brief for *After the Quarry Shift*, which interpretive claim uses title, series, visual details, and context together while addressing an alternative reading?",
      choices: [
        "The lithograph clearly celebrates industrial expansion because billowing factory smoke consistently symbolized civic prosperity during the 1930s.",
        "While the lit valley window hints at warmth, the title, 1938 series context, and heavy diagonal shovels point to labor fatigue.",
        "Every viewer's personal reading carries equal weight, so treating the workers as weekend mountain hikers fits the print just as well.",
      ],
      correct: 1,
      hint: "Look for a reading that weighs a plausible counter-interpretation and then marshals title, series, date, and visual weight to justify its stronger fit.",
    },
    practice: {
      prompt:
        "During seminar, a peer argues that a monochrome blue painting titled *Inventory of Disappearing Glaciers VII* is purely a serene abstract meditation on calm ocean waves. How do you best defend an environmental-loss reading against that alternative?",
      choices: [
        "Insist that abstract blue brushstrokes can never symbolize calm ocean water in any modern gallery setting.",
        "Argue that cobalt oil pigments were historically expensive, proving the painter intended an angry political message.",
        "Note the calm blue surface, then link the title, numbered series, and cracked white planes to glacial loss.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each type of interpretive evidence to the specific clue it contributes when defending a reading of *After the Quarry Shift*.",
      pairs: [
        [
          "Heavy diagonal shovels pressing downward across bowed silhouettes",
          "Internal visual evidence",
        ],
        [
          "The label 'No. 4 from the Dust and Iron Series'",
          "Series context evidence",
        ],
        [
          "The creation date of 1938 during late Great Depression industrial labor debates",
          "Historical period evidence",
        ],
        [
          "The explicit phrase 'After the Quarry Shift' printed beneath the edition",
          "Title evidence",
        ],
      ],
    },
    check: {
      prompt:
        "Why does testing your interpretation against one thoughtful alternative make an art-critique essay stronger than simply listing three details that agree with your first impression?",
      choices: [
        "Weighing an alternative proves your reading accounts for ambiguous cues better than competing explanations.",
        "Citing a rival viewpoint automatically proves the opposing critic overlooked the painting's basic visual details.",
        "Academic critique rubrics require essays to remain undecided so no single interpretive argument takes priority.",
      ],
      correct: 0,
    },
    reteach:
      "Think of defending an art interpretation like a courtroom closing argument built on exhibits everyone in the room can inspect. Exhibit A is what sits right inside the image—composition, light, gesture, and medium. Exhibit B is the frame around the image—the artist's title, series grouping, and historical date. Before resting your case, ask what an intelligent opposing attorney would highlight—maybe that cozy valley window or peaceful sky—and show clearly how your interpretation still explains the whole set of exhibits more completely.",
    transfer: {
      setting: "when curating a high-school museum audio guide",
      prompt:
        "You are scripting a 90-second audio stop for a contemporary ceramic sculpture of cracked porcelain dinner plates stacked into a precarious tower titled *Heirloom Fault Lines (Domestic Archive #3)*. One visitor interprets it as a playful circus balancing act. Which script response models disciplined interpretive defense?",
      choices: [
        "Dismiss the balancing-act reading immediately because serious contemporary ceramicists never incorporate humor or playfulness.",
        "Acknowledge the playful teetering stack, then connect cracked porcelain, title, and series to generational fragility.",
        "Avoid offering any interpretive perspective at all and simply read the clay body, weight, and kiln firing cone aloud.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare two brief defenses of a reading for a silver-gelatin photograph from a series titled *Suburban Frontiers (1975)* showing freshly poured asphalt cul-de-sacs cutting directly into arid desert hills. Defense 1 argues the photo critiques unchecked suburban sprawl by combining the ironical 'Frontiers' title, 1970s land-use context, and harsh geometric asphalt slicing the organic hills—while noting why a simple real-estate promotion reading misses the bleak glare and empty lots. Defense 2 repeats that the asphalt looks ugly and insists no one could read it any other way. Which defense meets high-school critique standards?",
      choices: [
        "Defense 2, because an emphatic personal judgment eliminates ambiguity over competing viewpoints about land development.",
        "Neither defense, because documentary silver-gelatin photographs record neutral facts and cannot sustain competing readings.",
        "Defense 1, because it synthesizes title, series, visual cues, and era context while outperforming a rival reading.",
      ],
      correct: 2,
      rubric: {
        what: "building an evidence-based artwork interpretation using title, series, and context and defending it against an alternative reading",
        notYet:
          "Asserts a personal impression without citing title, series, contextual clues, or considering another plausible interpretation.",
        partly:
          "Supports a plausible reading with visual details or title clues, though engages an alternative reading only briefly or dismissively.",
        yes:
          "Synthesizes visual evidence with title, series, and historical context to justify a reading and persuasively shows why it accounts for more evidence than a fair alternative.",
      },
    },
  },

  "aivo.art.9.diagram-master-principles": {
    materials:
      "printed artwork reproduction, translucent vellum tracing sheets, red and blue drafting pencils, composition diagram key, and original studio sketch paper",
    stimulus:
      "Studied Masterwork — Katsushika Hokusai, *The Great Wave off Kanagawa* (c. 1831, woodblock print). Structural Notes: A sweeping curling arc of foam moves rhythmically from left toward the right-center crest, echoing the curved wooden boats below, while tiny pale Mount Fuji sits framed quietly in the low hollow beneath the towering claw-like wave—uniting strong asymmetric balance with rhythmic repetition of curving arcs.",
    teach:
      "Studying historical masterworks teaches far more when you analyze their structural engine rather than copying their surface picture. By laying tracing vellum over a reproduction and diagramming two organizing principles—such as rhythmic repetition and asymmetric balance, or focal emphasis and radial movement—you strip away the original subject to reveal the underlying visual geometry. Once you map how lines, masses, and tonal accents interact in the diagram, you can transplant those exact two principles into a completely original subject from your own world. That transfer turns master-study observation into genuine compositional fluency instead of imitation.",
    guided: {
      prompt:
        "Using the Structural Notes for *The Great Wave off Kanagawa*, which diagramming overlay accurately captures two dominant compositional principles without tracing surface details?",
      choices: [
        "Trace repeating wave-and-boat arcs in blue for rhythm, and block left wave weight against small Mount Fuji in red.",
        "Outline every individual foam droplet and rowboat oar meticulously so the tracing closely mirrors Hokusai's woodblock print.",
        "Draw an even one-inch square measuring grid across the whole reproduction without noting curves or tonal weights.",
      ],
      correct: 0,
      hint: "Separate the abstract skeleton of repeating curves and counterbalanced weights from literal illustration details.",
    },
    practice: {
      prompt:
        "After diagramming how Caravaggio's *The Calling of Saint Matthew* pairs dramatic value contrast (tenebrism) with strong diagonal directional movement along a beam of light, a student plans an original study. Which original subject genuinely transfers those two principles rather than copying the historical painting?",
      choices: [
        "Repainting seventeenth-century Italian figures seated around a wooden tax table wearing matching cloaks and hand gestures.",
        "Drawing a shadowed robotics lab where one sharp diagonal hallway light beam illuminates a hand tightening a bolt.",
        "Sketching a brightly lit midday meadow with evenly spaced pastel wildflowers and uniform overhead sunlight.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each vellum overlay mark made on a studied artwork to the compositional principle it diagrams.",
      pairs: [
        [
          "Numbered arrows tracing echoing curved arcs across foreground and midground forms",
          "Rhythm and visual movement",
        ],
        [
          "Shaded weight blocks comparing one large dark mass on the left with a small bright anchor on the right",
          "Asymmetric balance",
        ],
        [
          "Concentric ring around the sole point of sharpest contrast and converging diagonals",
          "Focal emphasis",
        ],
        [
          "Bracket ratios comparing a sweeping sky occupying four-fifths of the frame to a thin horizon band",
          "Proportion and scale",
        ],
      ],
    },
    check: {
      prompt:
        "A student diagrams two principles from Piet Mondrian's *Broadway Boogie Woogie*—syncopated rhythmic repetition and grid-based unity—and then creates an original photography collage of sunlit fire escapes and yellow crosswalk stripes. How can a reviewer confirm that the transfer succeeded?",
      choices: [
        "Verify that the finished collage uses strictly primary red, yellow, and blue paint rather than photographic textures.",
        "Check that a small printed cutout of Mondrian's original canvas appears pasted visibly inside the collage border.",
        "Confirm that the new urban imagery visibly echoes the mapped staccato rhythm and structural grid unity.",
      ],
      correct: 2,
    },
    reteach:
      "Imagine taking apart an old mechanical clock to understand how two gears turn together, then using that exact gear ratio to power a kinetic sculpture you invented yourself. When you lay tracing paper over a masterwork, ignore faces, boats, and trees for five minutes—draw only the arrows of eye movement, the boxes of visual weight, and the brightest contrast zones. Then slip the masterwork out from underneath, look solely at your red-and-blue skeleton, and build a fresh scene from your own neighborhood onto that proven framework.",
    transfer: {
      setting: "in a graphic poster design studio",
      prompt:
        "You admire an Art Deco railway poster that pairs stark radial symmetry with dramatic scale contrast (a towering locomotive nose dwarfing tiny passengers). Your assignment is to design a poster for a high-school botanical conservatory opening. How do you transfer those exact two principles?",
      choices: [
        "Center a towering sunlit glass dome and radiating agave leaves towering above tiny silhouetted visitors below.",
        "Illustrate a vintage steam locomotive parked right beside a glass greenhouse so the historical inspiration stays unmistakable.",
        "Arrange twelve equal-sized potted ferns loosely across a plain white sheet using relaxed informal balance throughout.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two students complete a two-step study of Johannes Vermeer's *Girl with a Pearl Earring* (isolated focal emphasis + quiet tonal contrast). Student 1 diagrams the dark void framing the luminous turn of the head, then photographs a classmate's sunlit violin scroll emerging from deep backstage darkness; Student 2 traces the exact silhouette of Vermeer's turban and swaps the pearl for a gold hoop. Who genuinely transferred two principles?",
      choices: [
        "Student 2, because keeping the famous silhouette makes the homage immediately identifiable to viewers.",
        "Student 1, because the student abstracted the structural principles and re-embodied them in an original subject and medium.",
        "Neither student, because studying an oil painting requires transferring principles strictly into another oil painting.",
      ],
      correct: 1,
      rubric: {
        what: "diagramming two organizing principles in a studied masterwork and applying both in an original composition",
        notYet:
          "Copies the studied artwork's surface imagery or marks random lines without naming or applying clear organizing principles.",
        partly:
          "Accurately diagrams two principles on the studied work, though only one principle translates clearly into the original composition.",
        yes:
          "Clearly diagrams two interacting compositional principles on a masterwork and embeds both structural principles coherently into an original subject.",
      },
    },
  },

  "aivo.art.9.draft-artist-statement": {
    materials:
      "portfolio work samples, artist statement planning web (themes, influences, process), published contemporary artist statement excerpts, and revision rubric",
    stimulus:
      "Draft Excerpt Comparison — Draft X: 'I have loved drawing since elementary school and I always try my best to make cool, meaningful art that people enjoy looking at. I use lots of different supplies whenever I feel inspired.' Draft Y: 'My charcoal drawings and relief prints examine how weathered neighborhood infrastructure—rusted fire hydrants, cracked sidewalks, and alley power lines—carries quiet daily history. Influenced by Charles Sheeler's crisp industrial geometry and Elizabeth Catlett's bold carved value contrasts, I work from on-site sketchbook studies and layered linocut proofs to turn overlooked street textures into stark tonal compositions.'",
    teach:
      "An artist statement is a concise window into your studio practice—not a résumé of childhood hobbies or a sales pitch claiming your art is 'deep and unique.' In one tight, concrete paragraph, a strong Grade 9 artist statement answers three grounded questions for a viewer: what recurring themes or questions pull your attention, which artists, movements, or cultural traditions inform your vision, and what specific materials and working processes bring the pieces into existence. Replacing vague praise with verifiable studio specifics helps gallery visitors, jurors, and peers look more closely at the actual work standing beside your text.",
    guided: {
      prompt:
        "Comparing Draft X and Draft Y in the Draft Excerpt Comparison, what makes Draft Y a substantially stronger artist statement?",
      choices: [
        "Draft Y relies on complex technical vocabulary while keeping the artist's own personal point of view completely hidden.",
        "Draft Y assures gallery visitors they will enjoy the prints while listing every studio art class the student completed.",
        "Draft Y names concrete subjects, specific visual influences, and exact studio media and processes.",
      ],
      correct: 2,
      hint: "Check which draft gives a stranger verifiable facts about themes, influences, and hands-on working methods.",
    },
    practice: {
      prompt:
        "A ceramic student drafts this opening sentence: 'My pottery explores nature and expresses my emotions through creative clay techniques.' Which revision replaces vague generalities with authentic studio substance?",
      choices: [
        "'My hand-built stoneware echoes local shale cliffs, pairing unglazed grog clay with Shigaraki-inspired ash glazes.'",
        "'I have always felt deeply passionate about clay and hope everyone holding my bowls senses my creative personal energy.'",
        "'This portfolio proves my strong studio work ethic across twelve steady weeks of throwing, trimming, glazing, and kiln firing.'",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each concrete sentence from a high-school artist statement to the core component it supplies.",
      pairs: [
        [
          "I investigate how family recipes and handwritten kitchen notes preserve memory across generations.",
          "Recurring artistic interest",
        ],
        [
          "Drawing inspiration from Betye Saar's assemblage boxes, I pair heirloom objects with layered shadow framing.",
          "Named visual influence",
        ],
        [
          "Each collage begins with cyanotype photograms exposed in noon sunlight before hand-stitching linen thread.",
          "Materials and working process",
        ],
        [
          "My architectural portraits study how evening streetlights transform vacant storefronts into stage sets.",
          "Recurring artistic interest",
        ],
      ],
    },
    check: {
      prompt:
        "While editing a peer's one-paragraph artist statement, you notice the writer tells viewers exactly what emotion they are supposed to feel ('You will immediately feel overwhelmed by nostalgia') instead of explaining how the work operates. What editorial feedback is most constructive?",
      choices: [
        "Remove any mention of artistic themes and convert the paragraph strictly into a numbered material supply list.",
        "Replace commanded emotions with concrete descriptions of the themes, influences, and processes inviting reflection.",
        "Insert stronger adjectives like 'breathtaking' and 'unforgettable' so readers grasp the desired mood immediately.",
      ],
      correct: 1,
    },
    reteach:
      "Picture standing beside your artwork during a quiet gallery opening when an interested visitor asks, 'Tell me a little about what you're exploring here.' You would not recite your elementary school grades or boast that your art is awesome; in thirty seconds you would share what catches your eye, whose work taught you something important, and how your hands actually build the piece. Writing those three plain-spoken, specific truths into one crisp paragraph creates an artist statement that invites viewers deeper into the artwork rather than standing in front of it.",
    transfer: {
      setting: "for a regional youth exhibition wall panel",
      prompt:
        "The regional arts center asks every accepted student to submit a 90-word artist statement to print beside their exhibited piece. Your sculptural book-art piece uses folded topographic maps and waxed linen binding. Which sentence belongs in that gallery statement?",
      choices: [
        "I dedicated nineteen careful studio hours to folding this handmade book and believe it merits recognition for neat craftsmanship.",
        "My sculptural book explores life's personal journey and represents whatever private memory each viewer imagines while reading paper.",
        "Inspired by accordion-fold codices, I score salvaged watershed maps and stitch linen spines to trace shifting rivers.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two ninth-grade statements accompany digital-photography portfolios of local skateparks. Statement 1 names kinetic geometry and teenage gathering spaces as interests, cites Martha Cooper's street documentation as an influence, and explains shooting low-angle 35mm monochrome frames at dusk; Statement 2 declares that photography is a lifelong dream and that every shot captures authentic cool vibes. Which statement fulfills the criteria?",
      choices: [
        "Statement 1, because it concisely articulates thematic focus, contextual influence, and concrete studio methodology.",
        "Statement 2, because keeping the language casual and enthusiastic avoids sounding overly technical to gallery guests.",
        "Neither statement, because an effective artist statement must run at least three full pages to cover influences properly.",
      ],
      correct: 0,
      rubric: {
        what: "drafting a focused one-paragraph artist statement naming artistic interests, influences, and working methods",
        notYet:
          "Relies on vague clichés, biography trivia, or evaluative self-praise without clarifying themes, influences, or studio processes.",
        partly:
          "Names materials or a general topic cleanly, though omits concrete influences or leaves the working process underspecified.",
        yes:
          "Crafts a clear, grounded one-paragraph statement articulating recurring interests, relevant influences, and specific materials and ways of working.",
      },
    },
  },

  "aivo.art.9.drill-technique-studies": {
    materials:
      "ten numbered practice cards or sketchbook grids, focused medium tool (dip pen, flat wash brush, carving gouge, or graphite set), metric ruler, and technique tracking log",
    teach:
      "Technical control in art rarely arrives during a single high-stakes finished piece; it develops through deliberate micro-studies that isolate one physical skill at a time. Completing ten or more numbered trials of one technique—such as wet-on-wet watercolor gradations, parallel ink crosshatching, or clean linocut curved edges—lets you inspect variables like pressure, water load, angle, and wrist motion in small repeatable doses. Charting what shifted between Study 1, Study 5, and Study 10 turns practice from mindless repetition into measurable skill acquisition. When you later step onto a major canvas or print block, your hand already holds reliable muscle memory and documented recipes.",
    guided: {
      prompt:
        "A student completes twelve small 3-by-3-inch ink crosshatching studies to master smooth tonal transitions from light gray to dense black. Which logging method makes the sequence genuinely diagnostic for tracking improvement?",
      choices: [
        "Throw away the first nine messy squares and glue only the last three neatest squares into the sketchbook.",
        "Date and number every card in sequence, noting nib size, line spacing, and specific issues—like ink pooling or uneven angles—to correct on the next trial.",
        "Switch to a completely different medium—such as oil pastel and collage—on every third trial to keep the page visually varied.",
      ],
      correct: 1,
      hint: "To chart real technical progression, you need to preserve early attempts and record what physical adjustment changed the result.",
    },
    practice: {
      prompt:
        "Look at a peer's ten numbered watercolor flat-wash trials: Trials 1–3 show pale streaks and hard bloom rings; Trials 4–6 show even midtone pigment after tilting the board 15 degrees and pre-mixing a fuller puddle; Trials 7–10 achieve seamless edge-to-edge coverage with clean lift-off along the bottom bead. What does this charted sequence demonstrate?",
      choices: [
        "Early trials failed completely because watercolor washes should look spotless on the first brushstroke.",
        "Only natural talent separates Trial 1 from Trial 10, so written notes beside the swatches add little value.",
        "Isolating board angle, pigment puddle volume, and bead management across repeated trials produced traceable gains in wash uniformity.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each observable technical snag in an early study card to the focused control variable worth adjusting in the next trial.",
      pairs: [
        [
          "Watercolor wash dries with grainy streaks halfway across the square",
          "Pre-mix larger pigment puddle and maintain wet leading bead",
        ],
        [
          "Linocut gouge slips forward and gouges jagged trenches past the contour",
          "Lower carving angle and stabilize block against a bench hook",
        ],
        [
          "Graphite shading looks glossy and refuses additional dark layers",
          "Step gradually from harder to softer lead grades with lighter initial pressure",
        ],
        [
          "Acrylic edge tape peels off ragged paint chunks when removed",
          "Burnish tape edge gently and lift tape while thin seal coat is slightly damp",
        ],
      ],
    },
    check: {
      prompt:
        "Why is completing ten small, targeted studies of curved calligraphy strokes more effective for building craft than attempting one giant complex poster immediately?",
      choices: [
        "Small repeated trials isolate pen angle and pressure at low stakes so errors get corrected across iterations.",
        "Giant posters prohibit measuring pencil guidelines, whereas small index cards allow clean straightedges and rulers.",
        "Ten separate practice cards demand minimal attention since each tile can be sketched without reviewing earlier results.",
      ],
      correct: 0,
    },
    reteach:
      "Musicians do not wait for opening night to figure out a tricky violin shift—they play that four-bar passage ten times slowly, listening after each run to adjust finger placement by a millimeter. Studio technique studies work on the exact same principle. By lining up ten numbered swatches or mark-making tiles side by side with two-line process notes underneath, you can literally watch control sharpen across the page and identify which hand adjustment unlocked the breakthrough.",
    transfer: {
      setting: "in a digital vector illustration unit",
      prompt:
        "You need smooth, clean Bézier anchor curves for a typography emblem, yet your first complex logo draft looks lumpy with dozens of tangled anchor points. How do you apply focused technique drilling to fix this?",
      choices: [
        "Continue inserting additional anchor points along the tangled emblem until jagged curves appear smoother at reduced zoom.",
        "Trace twelve numbered S-curve and spiral drills using minimal anchor handles, logging smoothness gains across frames.",
        "Switch permanently to a freehand raster eraser brush so you never need to control vector Bézier handles directly.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare two students' technical study sheets for charcoal edge control (lost edges vs. crisp hard edges). Nadia turns in twelve numbered spheres showing early smeared outlines progressing to deliberate soft shadow turns and razor-sharp highlight edges, paired with brief notes on blending-stump pressure and kneaded eraser lifts. Owen turns in two unnumbered sketches and writes 'got better on the second one.' Which portfolio sheet documents mastery of focused technique drilling?",
      choices: [
        "Owen's sheet, because completing two finished spheres demonstrates quicker studio efficiency than twelve smaller trials.",
        "Neither sheet, because charcoal edge control can only be evaluated authentically on a completed full-figure portrait.",
        "Nadia's sheet, because twelve numbered trials with concrete variable notes chart verifiable technical improvement.",
      ],
      correct: 2,
      rubric: {
        what: "executing ten or more targeted technique practice trials and charting measurable craft improvement",
        notYet:
          "Completes few unnumbered attempts or repeats identical habits without noting technical adjustments or visible change.",
        partly:
          "Produces ten or more practice studies of one technique, though charting notes remain brief or only partly explain where control improved.",
        yes:
          "Completes at least ten sequential focused studies of one technique and clearly charts the physical adjustments that yielded measurable gains in control.",
      },
    },
  },

  "aivo.art.9.fade-atmospheric-depth": {
    materials:
      "landscape reference photographs of mountain ridges or city skylines, cool/warm watercolor or acrylic palette, value strip, and foreground-midground-background plane diagram",
    teach:
      "Atmospheric perspective—also called aerial perspective—recreates the optical effect of air, humidity, and airborne particles scattering light between a viewer and distant forms. As landforms or buildings recede into deep space, four visual cues shift in tandem: value contrast compresses toward lighter, middle-high tones; crisp linear edges soften and blur; high-intensity colors lose saturation; and hue temperature generally cools toward misty blue-gray. Changing only one cue—such as making distant mountains pale while still outlining them with razor-sharp black ink—snaps the background right back forward. Coordinating value, edge softness, chroma reduction, and cooler temperature together creates convincing deep space on a flat surface.",
    guided: {
      prompt:
        "A student paints three overlapping mountain ridges receding into a valley mist. The foreground pine ridge uses rich dark olive greens and crisp branch edges, while the furthest ridge is painted pale lavender-blue—yet it still seems to leap forward awkwardly. Looking closely, you see the student outlined the distant ridge with a sharp jet-black marker line. Why did that outline collapse the illusion of depth?",
      choices: [
        "Crisp dark contrast along the far ridge overrides its pale hue and pulls the mountain forward visually.",
        "Lavender-blue belongs to a warm color family that always advances in front of dark olive green landscapes.",
        "Overlapping mountain silhouettes can never suggest recession unless paired with one-point linear road lines.",
      ],
      correct: 0,
      hint: "Atmospheric perspective depends on all cues working together—check which cue acts like a foreground signal.",
    },
    practice: {
      prompt:
        "You are adjusting an urban skyline study where a foreground brick water tower sits in front of a midground bridge and distant harbor skyscrapers. Which combination of visual settings pushes the distant skyscrapers furthest back into atmospheric depth?",
      choices: [
        "High-chroma crimson windows, jet-black shadow gaps, and crisp ruler-drawn outlines along every roof.",
        "Compressed light-mid values, muted cool blue-gray tints, soft silhouettes, and low internal contrast.",
        "Pure bright white fills paired with bold warm orange borders so the skyscrapers stand cleanly against clouds.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each visual rendering decision into whether it pulls a plane closer to the viewer (foreground) or pushes it back into atmospheric distance (background).",
      pairs: [
        [
          "Broad tonal range from deep velvety darks to crisp bright highlights",
          "Foreground cue",
        ],
        [
          "Narrow compressed value range hovering near pale hazy tones",
          "Background atmospheric cue",
        ],
        [
          "Muted, low-saturation cool blue-violet silhouettes with soft blurred contours",
          "Background atmospheric cue",
        ],
        [
          "Sharp textured edges and richer, warmer chroma across leaves and bark",
          "Foreground cue",
        ],
      ],
    },
    check: {
      prompt:
        "Why do Renaissance landscape backgrounds—such as the winding valleys behind Leonardo da Vinci's *Mona Lisa*—shift simultaneously in color temperature, saturation, and edge clarity instead of merely shrinking objects smaller?",
      choices: [
        "Renaissance workshops lacked fine pointed sable brushes capable of rendering crisp windows across distant valley hills.",
        "Mineral blue oil pigments dried much more uniformly across gessoed poplar panels than warm earth ochres or umbers.",
        "Pairing cooler muted hues, compressed values, and soft edges mirrors how layered air scatters light over distance.",
      ],
      correct: 2,
    },
    reteach:
      "Picture looking through five panes of lightly frosted pale-blue glass stacked one behind the next. An object resting right in front of the first pane shows bold blacks, crisp texture, and vivid warm hues. An object behind the third pane looks slightly hazier and cooler, while anything behind all five panes softens into a quiet, low-contrast pale-blue silhouette with almost no sharp edges. When building atmospheric depth in paint, pastel, or digital layers, add one imaginary pane of pale misty air between each spatial plane so value, edge, saturation, and temperature all step backward together.",
    transfer: {
      setting: "in a 2D video game parallax background",
      prompt:
        "You are painting four layered parallax scrolling planes for a side-scrolling forest adventure game so the player immediately distinguishes walkable foreground platforms from scenic backdrop hills. Which color-and-value plan keeps gameplay readable while maximizing spatial depth?",
      choices: [
        "Give foreground ledges crisp edges and rich dark contrast, stepping backdrop planes lighter, cooler, and softer.",
        "Give every parallax scrolling layer identical neon saturation and sharp outlines so players inspect all art details equally.",
        "Paint the furthest mountain ridge jet black with razor-sharp outlines while rendering playable ledges pale foggy gray.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Review two coastal headland pastels aiming for deep atmospheric perspective. Study 1 keeps foreground rocks warm ochre with sharp dark crevices, moves midground headlands to muted slate-green with medium contrast, and dissolves the far horizon cape into soft pale blue-gray; Study 2 shrinks the distant cliffs smaller but keeps the exact same burnt-orange saturation and charcoal outlines across all three layers. Which critique accurately evaluates their depth cues?",
      choices: [
        "Study 2 achieves stronger depth because linear scale reduction communicates distance far more reliably than tonal shifts.",
        "Study 1 builds deep space by coordinating value compression, softer edges, lower chroma, and cooler receding hues.",
        "Both studies establish equal atmospheric depth because overlapping rock silhouettes automatically guarantee deep space.",
      ],
      correct: 1,
      rubric: {
        what: "creating deep spatial recession by coordinating value compression, softened edges, reduced chroma, and cooler temperature",
        notYet:
          "Keeps identical value contrast, sharp outlines, and bright color intensity from foreground through background planes.",
        partly:
          "Applies one atmospheric cue—such as paler background tones—yet leaves harsh outlines or vivid foreground saturation on distant forms.",
        yes:
          "Coordinates lighter compressed values, softer contours, muted saturation, and cooler hue shifts cleanly across receding planes to generate convincing atmospheric depth.",
      },
    },
  },

  "aivo.art.9.link-works-question": {
    materials:
      "studio inquiry journal, two or three related artworks or studies, wall-statement drafting cards, and thematic mind-map chart",
    teach:
      "A sustained body of artwork gains depth when two or three distinct pieces orbit a single open-ended guiding question rather than repeating the same picture three times. A generative guiding question—such as 'How do worn everyday objects record the people who used them?'—cannot be answered with a yes or no; instead, it pushes each artwork to investigate a different angle, material, or lighting mood. Explaining that shared conceptual thread in a brief connecting statement helps viewers see how three varied pieces converse with one another as an inquiry rather than sitting side by side as unrelated class assignments.",
    guided: {
      prompt:
        "A student wants to connect three studio works—a graphite drawing of scuffed running shoes, a cyanotype print of a grandmother's brass keys, and a small clay relief of weathered wooden porch steps—through one guiding question. Which guiding question best unites all three while leaving room for varied visual answers?",
      choices: [
        "Can I draw shoes, keys, and wooden steps realistically using three different art supplies?",
        "Which historical artist made the most famous still life of household objects in the nineteenth century?",
        "How do surface wear and physical patina preserve traces of human routines on everyday objects?",
      ],
      correct: 2,
      hint: "Look for an open-ended conceptual inquiry that speaks to what shoes, keys, and porch steps share beyond merely being objects.",
    },
    practice: {
      prompt:
        "Examine a proposed three-piece mini-series built around the guiding question: 'How does artificial night lighting reshape familiar public spaces into unfamiliar stages?' Piece 1 is a gouache painting of an empty bus shelter under green fluorescent tubes; Piece 2 is a charcoal study of a flooded basketball court lit by sodium streetlamps. Which choice for Piece 3 deepens the inquiry rather than breaking or merely duplicating it?",
      choices: [
        "A midnight photo of a quiet laundromat glowing through rain-streaked glass against dark street pavement.",
        "A bright sunlit watercolor painting of alpine wildflowers blooming along a rocky hiking trail at noon.",
        "An exact traced duplicate of the green bus shelter painting rendered two inches smaller on identical paper.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each studio prompt into whether it functions as an open-ended guiding inquiry question for a multi-work series or a narrow technical/yes-no task.",
      pairs: [
        [
          "How do architectural barriers both divide and frame community gathering spaces?",
          "Open-ended guiding inquiry",
        ],
        [
          "Did I remember to include three complementary colors in my tempera landscape?",
          "Narrow technical check",
        ],
        [
          "In what ways can textile repair techniques visualize resilience and memory?",
          "Open-ended guiding inquiry",
        ],
        [
          "Can I finish two contour drawings of coffee mugs before Friday?",
          "Narrow technical check",
        ],
      ],
    },
    check: {
      prompt:
        "When drafting the short connecting statement displayed beside three linked artworks, what makes the conceptual thread clear to gallery visitors?",
      choices: [
        "Listing only the dimensions, frame costs, and completion dates of the three pieces without referencing any guiding question.",
        "Naming the shared guiding question clearly and explaining how each artwork examines a distinct angle of it.",
        "Noting that all three artworks share the same brand of archival cotton paper and therefore form one unified series.",
      ],
      correct: 1,
    },
    reteach:
      "Think of a guiding question as the central campfire around which three different artworks sit, each casting light from its own side. If your question is too tiny—like 'Can I paint an apple?'—then three paintings just repeat the exact same answer three times. If there is no question at all, three artworks feel like strangers waiting at a bus stop. Asking a rich 'how' or 'in what ways' question lets Piece 1, Piece 2, and Piece 3 differ in composition, mood, or medium while still feeling unmistakably part of one thoughtful conversation.",
    transfer: {
      setting: "when curating a hallway showcase wall",
      prompt:
        "Your art club asks you to curate three of your own pieces—a digital collage of bus transfers, a stitched map of your walk to school, and a monochrome photo of morning commuters—into a mini-exhibition with a 40-word thematic wall blurb. Which wall blurb articulates a genuine inquiry thread?",
      choices: [
        "These three artworks represent my favorite class assignments from fall semester and showcase steady growth across collage, stitching, and photography.",
        "Each framed piece balances crisp lines and layered paper shapes thoughtfully so the rectangular hallway wall feels symmetrical and engaging.",
        "Asking 'How do daily commutes map urban rhythms?', these pieces trace transit via transfers, stitched routes, and commuter gestures.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two students submit three-work inquiry bundles. Talia links a portrait painted on salvaged map fragments, a ceramic bowl stamped with bilingual idioms, and a woodcut of two intersecting riverbanks under the question 'How do multiple cultural homes overlap in personal identity?', explaining each work's angle in her statement. Eli submits three unrelated anime fan-art sketches with the statement 'My guiding question is how to draw cool characters.' Whose submission models inquiry-linked artmaking?",
      choices: [
        "Talia's bundle, because one generative question genuinely connects distinct visual investigations articulated in her statement.",
        "Eli's bundle, because sticking to one familiar drawing style automatically guarantees conceptual coherence.",
        "Neither bundle, because a true artistic inquiry must restrict all three pieces to the exact same medium and color palette.",
      ],
      correct: 0,
      rubric: {
        what: "linking two or three artworks through one open-ended guiding question and articulating the thread in a connecting statement",
        notYet:
          "Groups unrelated works or repeats one identical image without formulating an open-ended question or conceptual thread.",
        partly:
          "Identifies a shared surface theme across two or three works, though the guiding question remains narrow or the statement only loosely connects the pieces.",
        yes:
          "Connects two or three distinct artworks through a generative guiding question and clearly articulates how each piece explores a unique angle in a concise statement.",
      },
    },
  },

  "aivo.art.9.organize-by-category": {
    materials:
      "digital portfolio folder system or archival presentation binder, neutral backdrop cloth, 18% gray card, evenly diffused lamps, and standardized artwork metadata sheet",
    teach:
      "A high-school art portfolio communicates as much through its organization and documentation as through individual pieces. Grouping works into clear, purposeful categories—such as Observational Studies, Design & Composition, and Personal Inquiry—lets teachers, college reviewers, or jurors quickly grasp the breadth and trajectory of your studio practice. Consistency in documentation is equally crucial: photographing every 2D piece squarely under even glare-free lighting, cropping cleanly to the artwork edge without cluttered desks in the background, and attaching uniform metadata (title, year, medium, dimensions) ensures viewers focus on your art rather than distracting presentation flaws.",
    guided: {
      prompt:
        "A ninth-grade artist assembles twelve finished works into a digital portfolio using three folders named 'Cool Stuff,' 'Random Drawings,' and 'March 14,' with half the photos snapped at a tilted angle on a bedspread and no media labels listed. Which restructuring move makes the portfolio immediately navigable and professional?",
      choices: [
        "Keep the tilted bedspread photographs to preserve an authentic behind-the-scenes bedroom studio look, and add animated slide fades.",
        "Sort works into Observational, Design, and Personal sections, shoot squarely under even light, and standardize labels.",
        "Merge all twelve images into one unlabeled scrollable PDF ordered strictly from largest file size down to smallest.",
      ],
      correct: 1,
      hint: "Strong portfolio architecture pairs logical categories with clean, uniform visual and text documentation.",
    },
    practice: {
      prompt:
        "While documenting a charcoal still life and a glazed stoneware pitcher for your Observational and Ceramic categories, you notice bright white glare spots on the glossy glaze and trapezoidal keystone distortion on the charcoal paper edges. Which documentation adjustment solves both issues?",
      choices: [
        "Activate the smartphone's direct camera flash so bright highlights wash across every textured surface evenly in both frames.",
        "Apply a heavy vintage sepia filter across both images so glare hotspots and angled borders blend together smoothly.",
        "Shoot the charcoal squarely perpendicular to the sheet, and light the pitcher with soft diffused side lamps on a plain backdrop.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Assign each Grade 9 artwork record to the most appropriate portfolio category for a balanced showcase.",
      pairs: [
        [
          "Direct-from-life charcoal study of glass bottles showing refracted highlights",
          "Observational Studies",
        ],
        [
          "Three-format typographic poster series testing visual hierarchy and grid balance",
          "Design & Visual Communication",
        ],
        [
          "Mixed-media textile narrative exploring family migration memories",
          "Personal Inquiry",
        ],
        [
          "Outdoor plein-air gouache sketch studying noon shadows on brick arches",
          "Observational Studies",
        ],
      ],
    },
    check: {
      prompt:
        "Review this standardized portfolio caption: '*Alley Lanterns*, 2026. Linocut relief print on cotton rag, 9 × 12 in. Category: Personal Inquiry.' Why is keeping this exact metadata pattern across every portfolio entry essential?",
      choices: [
        "Uniform metadata lets reviewers judge scale, medium, and sequence accurately without guessing physical size.",
        "Consistent written captions guarantee that every finished artwork inside the binder shares identical dimensions.",
        "Standardized metadata plates replace the need for clean lighting or accurate color balance in portfolio photos.",
      ],
      correct: 0,
    },
    reteach:
      "Imagine walking into a well-curated bookstore versus a cardboard box of loose magazines dumped on the floor. Even if the exact same brilliant articles are inside the box, a reader cannot tell what connects them or find your strongest work. Sorting your artworks into clear shelves—Observational, Design, Personal—and giving every single piece clean, glare-free photography and matching title-medium-size-date tags turns a stack of class projects into a navigable artistic archive.",
    transfer: {
      setting: "when applying to a summer pre-college arts program",
      prompt:
        "A summer visual-arts fellowship asks applicants to upload 8–10 portfolio slides demonstrating both foundational skill and independent voice, with clean labeling. Which upload package reflects disciplined portfolio organization?",
      choices: [
        "Ten mixed images photographed at slanted angles on a classroom desk with default camera names and no category grouping.",
        "Nine evenly lit, square-cropped slides organized into Observational, Design, and Personal sections with uniform labels.",
        "Fourteen crowded collages packing three artworks onto every slide so the admissions committee sees greater total volume.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare two Grade 9 portfolio binders. Portfolio A groups 12 pieces under Observational, Design, and Personal dividers, documents every piece squarely under diffused light on clean backdrops, and uses matching title/medium/dimension/date plates. Portfolio B mixes sketches, posters, and sculptures in reverse upload order, leaves fingers holding paper corners in two photos, and lists mediums on only three entries. Which evaluation accurately compares them?",
      choices: [
        "Portfolio B feels more authentic because uncropped studio fingers verify that the student physically handled the work.",
        "Both portfolios communicate equally well because reviewers ignore documentation quality and judge strictly on drawing talent.",
        "Portfolio A demonstrates structured categorization and uniform documentation that lets viewers navigate the artist's range without visual distraction.",
      ],
      correct: 2,
      rubric: {
        what: "organizing portfolio works into coherent categories with consistent photographic and metadata documentation",
        notYet:
          "Collects works in ungrouped order with uneven, glare-heavy, or slanted photography and missing or inconsistent labels.",
        partly:
          "Sorts pieces into recognizable categories, though cropping, lighting consistency, or title-medium-dimension metadata varies across entries.",
        yes:
          "Structures the portfolio into clear, logical categories supported by clean, glare-free square photography and uniform metadata captions throughout.",
      },
    },
  },

  "aivo.art.9.reverse-figure-ground": {
    materials:
      "black and white cut-paper sheets (Notan style), sharp craft knife and cutting mat, high-contrast India ink brush pen, and figure-ground study cards (Rubin vase / M. C. Escher tessellations)",
    teach:
      "In ordinary pictures, viewers effortlessly separate a clear positive subject (the figure) from the surrounding backdrop (the ground). Figure-ground reversal deliberately balances positive and negative shapes along a shared contour edge so both the dark shape and the light shape read convincingly as recognizable subjects. When dark and light occupy roughly equal visual territory and share crisp, meaningful contours—as in Edgar Rubin's famous goblet-and-profiles illusion or clever graphic design emblems—the viewer's perception flips dynamically back and forth. Achieving true ambiguity requires sculpting the 'empty' negative space with just as much anatomical or symbolic precision as the positive mark.",
    guided: {
      prompt:
        "A graphic design student sketches a black-and-white figure-ground poster where two facing white silhouettes of tree trunks are meant to form a black owl perched between them. During critique, viewers only see two white trees and never notice the owl. What design flaw most likely prevents the reversal?",
      choices: [
        "The central black space between the trunks lacks crisp owl contours and occupies far too thin a sliver compared to the wide white trees.",
        "Figure-ground reversal only functions when an illustrator adds at least four bright colors and soft gradient shading.",
        "Tree trunks and birds belong to nature, whereas figure-ground illusions only work with geometric squares and circles.",
      ],
      correct: 0,
      hint: "For the viewer's brain to toggle between both readings, the dark negative shape must hold a clear, well-proportioned silhouette of its own.",
    },
    practice: {
      prompt:
        "Why does adding detailed interior shading, facial eyelashes, and textured bark onto only the white shapes in a black-and-white figure-ground design usually break the perceptual flip?",
      choices: [
        "Adding interior bark or eyelash texture causes black India ink to bleed outward into surrounding white margins.",
        "Heavy internal shading locks white shapes as permanent foreground figures, pushing flat black zones into empty ground.",
        "Modern viewers prefer stripped-down minimalism and routinely ignore any black-and-white graphic containing interior lines.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Classify each graphic design choice according to whether it strengthens figure-ground reversal or locks the image into a conventional one-way figure-on-background reading.",
      pairs: [
        [
          "Balancing black and white areas near a 50/50 split with one shared precision contour",
          "Strengthens figure-ground reversal",
        ],
        [
          "Placing a tiny black silhouette in the middle of a vast empty white margin",
          "Locks conventional figure-on-ground",
        ],
        [
          "Keeping both dark and light shapes flat, crisp, and recognizable as distinct motifs",
          "Strengthens figure-ground reversal",
        ],
        [
          "Adding realistic 3D drop shadows and surface shading only to the light object",
          "Locks conventional figure-on-ground",
        ],
      ],
    },
    check: {
      prompt:
        "In Japanese *Notan* paper-cut design, an artist cuts recognizable forms from the edges of a black square and flips them outward symmetrically onto a white ground. How does this studio exercise train figure-ground thinking?",
      choices: [
        "It demonstrates that dark ink shapes are always visually heavier than light paper shapes regardless of contour geometry.",
        "It removes any need for crisp contour planning because any irregular cut reads harmoniously once flipped outward.",
        "It proves physically that every cut defining a dark positive form simultaneously carves an interlocking light shape.",
      ],
      correct: 2,
    },
    reteach:
      "Think of a shared contour line like the border wall between two puzzle pieces snapped tightly together: every curve that bulges outward on Piece A automatically carves an inward curve on Piece B. In most drawings, we care deeply about Piece A and ignore whatever leftover scraps become Piece B. To make both subjects flip effortlessly in the viewer's eye, stay flat and high-contrast, balance the amount of dark and light, and tune that shared border until BOTH puzzle pieces carry unmistakable identities.",
    transfer: {
      setting: "in a brand identity logo workshop",
      prompt:
        "A community theater called 'Stage & Quill' hires you to create a minimalist black-and-white emblem using figure-ground reversal so the mark reads simultaneously as a spotlight beam and a fountain-pen nib. Which prototype fulfills the brief best?",
      choices: [
        "A flat balanced mark where the white negative notch inside a dark spotlight cone reads cleanly as a pen nib.",
        "A shaded full-color illustration of a theater stage curtain paired side by side with a shiny brass fountain pen.",
        "A tiny white pen centered inside a solid black square surrounded by detailed shaded wood-grain framing borders.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Inspect two cut-paper figure-ground designs. Design A interlocks black rising mountain peaks with crisp white inverted pine trees along a shared silhouette edge in nearly balanced black-and-white proportions; Design B places three small black mountain triangles with shaded snowdrifts across a large blank white sheet. Which analysis accurately evaluates the figure-ground reversal?",
      choices: [
        "Design B achieves stronger reversal because shaded snowdrifts give the white areas richer surface texture and depth.",
        "Design A achieves reversal because balanced flat dark and light shapes share contours letting either motif lead.",
        "Neither design achieves reversal because natural landscape imagery cannot toggle between positive and negative reads.",
      ],
      correct: 1,
      rubric: {
        what: "designing a high-contrast composition with deliberate figure-ground reversal where positive and negative shapes both read as subjects",
        notYet:
          "Treats negative space as passive leftover background or adds heavy one-sided shading that locks a single figure permanently in front.",
        partly:
          "Creates high contrast and hints at a secondary negative shape, though unbalanced dark-light proportions or loose contours keep one reading strongly dominant.",
        yes:
          "Balances flat dark and light shapes along crisp shared contours so viewers can perceive both positive and negative forms convincingly as intentional subjects.",
      },
    },
  },

  "aivo.art.9.run-studio-safely": {
    materials:
      "Safety Data Sheets (SDS) binder, nitrile gloves, splash goggles, UL-listed oily-rag metal disposal can, wet sponge/mop kit, bench hook, and studio station SOP checklist",
    teach:
      "Managing a studio station safely from setup to cleanup is a core professional art discipline, not an administrative afterthought. Every studio process brings specific material hazards: dry clay dust carries respirable crystalline silica that requires wet-sponging and wet-mopping rather than dry sweeping; oil-painting linseed solvents and rags can release flammable vapors and spontaneously combust unless sealed in an approved metal oily-rag waste container; linocut gouges require carving away from the stabilizing hand on a anchored bench hook. Consulting Safety Data Sheets (SDS), choosing appropriate ventilation and personal protective equipment (PPE), and executing proper waste disposal protect both the artist and everyone sharing the room.",
    guided: {
      prompt:
        "At the close of a ceramics wheel-throwing session, dried stoneware trimmings and fine clay powder coat the worktable and floor around your wheel. Which cleanup sequence follows studio health and safety standards?",
      choices: [
        "Sweep the dry floor vigorously with a stiff bristle broom and brush the table dust into the trash can with a dry hand towel.",
        "Leave the dried clay dust on the table overnight so it settles naturally before vacuuming it with an ordinary household upright vacuum.",
        "Wipe the worktable repeatedly with a damp sponge rinsed in a sediment settle bucket, and wet-mop the floor so silica dust never becomes airborne.",
      ],
      correct: 2,
      hint: "Fine dry clay dust contains silica particles that stay suspended in the air when swept dry—think about how water traps dust.",
    },
    practice: {
      prompt:
        "You finish thinning oil paint with odorless mineral spirits and wiping brushes on cotton rags at an oil-painting station. Why is tossing those solvent-soaked rags into an open classroom paper trash bin a severe studio hazard?",
      choices: [
        "Curing drying oils oxidize exothermically, trapping heat in crumpled rags until they can ignite unless sealed in a metal safety can.",
        "Odorless mineral spirits instantly corrode plastic trash liners within minutes and stain ceramic studio tile permanently.",
        "Open classroom waste bins degrade leftover oil pigment quality so custodial staff cannot recycle spent studio rags.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each studio medium station to the primary safety hazard and handling control required from setup through cleanup.",
      pairs: [
        [
          "Ceramics hand-building and wheel throwing",
          "Respirable silica dust — clean with damp sponges and wet mopping",
        ],
        [
          "Linocut relief printmaking",
          "Blade slip lacerations — lock block on bench hook and carve away from hands",
        ],
        [
          "Oil painting with linseed oil and solvents",
          "Flammable vapors and spontaneous rag ignition — ventilate and use UL metal waste can",
        ],
        [
          "Spray fixative or aerosol stencil work",
          "Harmful airborne mist — spray strictly inside an operating exhaust booth or outdoors",
        ],
      ],
    },
    check: {
      prompt:
        "Before introducing a new acrylic resin or etching mordant into a shared studio station, where should a student find authoritative information on required gloves, eye protection, ventilation, and spill disposal?",
      choices: [
        "A social media craft reel demonstrating how smoothly the product levels and dries on wood panels.",
        "The product's Safety Data Sheet (SDS) in the studio binder alongside its container warning label.",
        "An informal poll of classmates who remember opening a similar bottle during last semester's studio.",
      ],
      correct: 1,
    },
    reteach:
      "Treat every studio station like a real chemistry lab or woodshop with a three-act safety routine: Setup, Active Use, and Reset. Before opening a jar or picking up a gouge, check the SDS or station card so ventilation, PPE, and anchoring jigs are already in place. During work, keep hands behind sharp edges and food or drinks completely outside the work zone. At cleanup, dispose of water-insoluble pigments, clay slurry, and solvent rags in their designated receptacles—never down an unfiltered sink or into an ordinary paper bin—so the next artist walks into a clean, hazard-free workspace.",
    transfer: {
      setting: "in a community printmaking cooperative",
      prompt:
        "You volunteer at a shared neighborhood print shop and notice a new visitor preparing to carve a stiff linoleum block held flat in their left palm while pushing a sharp V-gouge straight toward their thumb. What station-safety intervention is essential?",
      choices: [
        "Advise them to press harder down on the gouge handle so the blade slices cleanly through tough linoleum in one push.",
        "Offer them thin woven cotton gardening gloves so they can safely continue holding the loose block upright in midair.",
        "Pause carving, brace the block firmly against a bench hook, and keep the stabilizing hand strictly behind the blade.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two ninth-graders draft station safety checklists for a shared ceramic glazing station containing cobalt and copper glaze buckets. Checklist A specifies wearing an N95 mask only if mixing dry powder, keeping food/drink out of the studio, wiping glaze drips with a wet sponge into the clay-trap bucket, and washing hands thoroughly before leaving; Checklist B states 'be careful not to spill and blow dry glaze dust off bisqueware with your breath before dipping.' Which checklist upholds proper studio safety?",
      choices: [
        "Checklist A, because it prevents ingestion and airborne inhalation of metallic oxides and silica through wet cleanup and hygiene rules.",
        "Checklist B, because blowing dust off bisqueware saves sponges and keeps glaze buckets free of stray clay specks.",
        "Both checklists meet safety standards because classroom ceramic glazes never contain hazardous mineral dust.",
      ],
      correct: 0,
      rubric: {
        what: "setting up, operating, and cleaning a studio station safely while identifying hazards and disposal controls",
        notYet:
          "Overlooks material or tool hazards during setup or cleanup, such as dry sweeping clay dust, unsafe blade placement, or improper waste disposal.",
        partly:
          "Follows core handling rules during active work, though misses one setup check, PPE step, or specialized cleanup/disposal procedure.",
        yes:
          "Accurately names station hazards and executes safe setup, active tool/material handling, and proper waste-and-surface cleanup independently from start to finish.",
      },
    },
  },

  "aivo.art.9.sequence-frame-beats": {
    materials:
      "6- to 8-panel storyboard template, shot-scale reference cards (establishing, medium, close-up, reaction), pencil and ink marker set, and narrative beat breakdown sheet",
    teach:
      "In sequential visual storytelling—comics, graphic novels, animation, and film storyboards—each panel's composition carries a specific narrative job rather than simply illustrating the plot from one unchanging camera distance. An opening wide establishing shot orients the viewer to place and scale; medium shots track physical action and character interaction; tight close-ups isolate emotional turning points or crucial props; and framing shifts like a sudden tilted angle or dramatic silhouette mark tension or surprise. Sequencing shot scale, eye-line direction, and visual pacing across consecutive frames lets the audience read an entire story beat clearly even without dialogue.",
    guided: {
      prompt:
        "You are storyboarding a four-panel silent sequence where a violinist discovers a snapped string moments before stepping onstage. Panel 1 is a wide shot of the dim backstage wings, and Panel 2 is a medium shot of the violinist lifting the case lid. Which composition best delivers the sudden crisis beat in Panel 3?",
      choices: [
        "Repeat the exact same wide backstage framing from Panel 1 with the tiny violinist standing in the corner.",
        "Cut sharply to a tight high-contrast close-up of the curled broken wire springing off the bridge beside the violinist's frozen fingertips.",
        "Switch to an empty exterior view of the concert hall parking lot to establish afternoon weather.",
      ],
      correct: 1,
      hint: "When a small physical detail triggers a sudden emotional beat, shifting shot scale inward focuses the audience immediately.",
    },
    practice: {
      prompt:
        "Review a peer's five-panel graphic-novel page showing two runners competing in a hallway relay: every single panel uses the exact same centered eye-level medium shot from ten feet away. What narrative weakness does that uniform framing create?",
      choices: [
        "Consistent camera distance guarantees maximum dramatic excitement because readers never have to adjust their gaze.",
        "Medium shots are prohibited in action sequences and may only appear in quiet dialogue scenes.",
        "Identical framing flattens emotional pacing, making the setup, climax baton handoff, and finish-line relief feel visually indistinguishable.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each narrative story beat in a six-panel storyboard to the framing composition that supports it most effectively.",
      pairs: [
        [
          "Orienting the reader to a snowy mountain train depot at dawn",
          "Wide establishing shot",
        ],
        [
          "Revealing a character's sudden realization upon reading one line in a letter",
          "Tight facial or detail close-up",
        ],
        [
          "Showing two classmates negotiating over an architectural model at a shared desk",
          "Balanced two-person medium shot",
        ],
        [
          "Conveying disorientation as an elevator cable jolts unexpectedly",
          "Off-balance tilted oblique angle",
        ],
      ],
    },
    check: {
      prompt:
        "Between Panel 2 and Panel 3 of a chase sequence, the protagonist runs from left to right across a rooftop; in Panel 3, the artist flips the camera to the opposite side so the protagonist suddenly runs from right to left without any turning beat. Why does this confuse viewers?",
      choices: [
        "Crossing the axis of action breaks screen direction, making the runner appear to reverse course abruptly.",
        "Visual grammar rules in western comic strips permit moving characters to travel strictly toward the left page edge.",
        "Flipping camera position mid-sequence forces the illustrator to abandon black-and-white ink for full watercolor.",
      ],
      correct: 0,
    },
    reteach:
      "Think of a storyboard like a musical score where wide shots are calm sustained chords, medium shots carry the steady melody, and close-ups strike sharp accented notes. Before sketching a single panel, write a five-word job title underneath each box—such as 'Set isolated winter scene,' 'Spot hidden key,' 'Hesitate at door,' or 'Step into bright hall.' Then ask which camera distance, crop, and directional flow makes that exact five-word job obvious at a glance with the sound turned completely off.",
    transfer: {
      setting: "in a public-service animation pitch",
      prompt:
        "Your media team pitches a 20-second silent animated public-service spot encouraging cyclists to wear night reflectors. You have four storyboard panels: dusk street overview, cyclist rolling toward an unlit intersection, driver squinting through windshield glare, and crisp glowing reflector catching headlights safely. How should the panel compositions evolve across those four beats?",
      choices: [
        "Lock all four panels onto a distant aerial map view so audiences monitor the entire neighborhood traffic grid continuously.",
        "Progress from a wide dusk street shot to a side medium shot, tighten to a windshield POV, and peak on the lit reflector.",
        "Open and close every panel with extreme macro close-ups of rubber tire tread so the pavement anchors visual unity.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare two six-panel storyboards telling the story of a lost dog finding its way home through a rainstorm. Storyboard X opens with a wide lonely alley shot, narrows to muddy paws crossing puddles, shifts to a low-angle looming traffic intersection, and resolves with a warm eye-level doorway silhouette; Storyboard Y draws six identical full-body side views of the dog walking across blank white margins. Which critique accurately assesses compositional sequencing?",
      choices: [
        "Storyboard Y communicates more clearly because repeating one silhouette keeps character proportions completely uniform.",
        "Neither storyboard supports a visual narrative because silent panels require lengthy speech balloons to clarify emotional beats.",
        "Storyboard X uses deliberate shifts in shot scale, vantage height, and lighting contrast so each frame advances its specific emotional and plot beat.",
      ],
      correct: 2,
      rubric: {
        what: "storyboarding a short visual sequence where each frame's shot scale, angle, and composition actively support its story beat",
        notYet:
          "Repeats one static camera distance and centered framing across panels so plot shifts and emotional beats read flatly.",
        partly:
          "Varies shot scale or angle in a few panels to highlight key moments, though continuity or directional flow slips between transitions.",
        yes:
          "Sequences varied shot scales, angles, and directional continuity purposefully so every panel fulfills a clear narrative beat readable even without text.",
      },
    },
  },

  "aivo.art.9.translate-value-color": {
    materials:
      "value finder gray scale card, monochromatic charcoal or acrylic grisaille study, full-color acrylic or gouache set, grayscale phone camera filter for value verification, and twin primed panels",
    teach:
      "Value does the heavy structural lifting in a painting—building volume, readability, and focal hierarchy—while color supplies temperature, atmosphere, and emotional resonance. Painting a grayscale study (*grisaille*) first strips away chromatic distraction so you can lock in clean light, midtone, and shadow masses. The real technical challenge arrives when translating that grayscale map into full color, because pure hues carry vastly different inherent values: pure cadmium yellow sits near a pale step 8–9, whereas pure ultramarine blue sits near a deep step 2–3. Matching every colored passage back to its target value step on the grayscale study preserves sculptural solidity even in vivid palettes.",
    guided: {
      prompt:
        "Your grayscale still-life study assigns a sunny ceramic lemon to light value step 8 and a draped violet velvet cloth beneath it to deep shadow step 2. When painting the color version, you decide to paint the background wall in pure, unmixed ultramarine blue instead of the step-7 pale gray shown in your study. What will happen to the composition's tonal structure?",
      choices: [
        "Pure ultramarine sits inherently dark (step 2–3), collapsing the pale wall into the velvet shadow and erasing separation.",
        "Pure ultramarine automatically reads near light step 7 because cool blues always appear lighter than warm earth hues.",
        "Shifting the background wall's tonal value produces no structural change as long as the foreground lemon stays yellow.",
      ],
      correct: 0,
      hint: "Consider the inherent lightness or darkness of pure tube ultramarine blue before any white is added.",
    },
    practice: {
      prompt:
        "You painted a crisp grayscale portrait study and just completed the full-color version, yet something feels flat compared to your study. You snap a photo of your color painting and switch the preview to black-and-white—discovering that the red sweater (meant to be step 3) and sunlit background wall (meant to be step 6) now merge into the exact same step-5 gray. What caused this tonal collapse?",
      choices: [
        "Digital grayscale phone filters distort warm crimson wavelengths inaccurately and cannot diagnose painted values.",
        "Lightening the red sweater while darkening the wall merged their values, erasing the grayscale study's planned contrast.",
        "Red acrylic pigments are chemically incapable of reaching dark values below step 5 without turning bright green.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each pure tube hue to the paint mixing adjustment needed to align it accurately with a target grayscale value step.",
      pairs: [
        [
          "Need pure phthalo blue (inherent step 2) to match a light sky at step 8",
          "Tint substantially with titanium white",
        ],
        [
          "Need pure cadmium yellow (inherent step 9) to sit in a deep core shadow at step 3",
          "Darken carefully with burnt umber or violet complement",
        ],
        [
          "Need pure crimson red (inherent step 4) to act as a bright highlight at step 8",
          "Raise value with white and a touch of warm yellow",
        ],
        [
          "Need pale Naples yellow (inherent step 8) to hold a crisp mid-dark cast shadow at step 3",
          "Lower value with dark cool earth or ultramarine-umber mix",
        ],
      ],
    },
    check: {
      prompt:
        "An artist wants to translate a dramatic high-contrast charcoal study of a dark stairwell into an unconventional non-literal color palette of turquoise, magenta, and ochre. What rule allows that expressive palette to remain just as structurally readable as realistic colors?",
      choices: [
        "Apply every turquoise, magenta, and ochre mixture at full straight-from-the-tube intensity across both light and shadow.",
        "Outline every stair tread and banister with thick white chalk so bright non-literal hues never touch each other directly.",
        "Match each turquoise, magenta, and ochre passage directly to the light, midtone, and dark steps of the charcoal plan.",
      ],
      correct: 2,
    },
    reteach:
      "Think of your grayscale study as the steel blueprint of a bridge and your color palette as the paint coat laid across the girders. Pure yellow out of the tube is naturally light like pale sunshine, while pure Prussian blue or dioxazine purple is naturally dark like midnight—if you drop them onto the bridge without checking their value weights, light sections collapse into shadow and focal points vanish. Squinting through half-closed eyes—or checking a quick monochrome phone photo of both panels side by side—reveals immediately whether every color honors the original tonal architecture.",
    transfer: {
      setting: "when illustrating a graphic novel cover",
      prompt:
        "You approved a tight three-value grayscale cover layout where a glowing hero silhouette (step 9) stands out cleanly against a dark stormy cliff (step 2) and misty sea (step 6). When coloring digitally, your art director asks for an eerie sunset palette of crimson, gold, and indigo. How do you preserve the approved tonal plan?",
      choices: [
        "Color the cliff in vivid neon crimson-orange, the sea in deep navy indigo, and the hero silhouette in dark maroon.",
        "Map pale gold (step 9) to the hero, midnight indigo (step 2) to the cliff, and muted rose (step 6) to the sea.",
        "Abandon the approved grayscale cover layout completely because dramatic sunset palettes cannot sustain high contrast.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare two students' paired grayscale-to-color studies of a bronze teapot beside a folded white napkin. Student 1's color painting keeps the teapot shadow deep burnt-umber-blue (step 2), the shadowed napkin cool light blue-gray (step 7), and the sunlit napkin peak warm cream (step 9), matching the grisaille when viewed in monochrome; Student 2 paints the entire napkin pure white (step 10) even in shadow because 'napkins are white.' Whose translation preserves the value plan?",
      choices: [
        "Student 1, because every colored passage tracks the grayscale study's value steps instead of local-color habits.",
        "Student 2, because painting a white cotton cloth pure white everywhere stays truer to the object's physical local color.",
        "Neither student, because an accurate full-color translation should remove blue or warm reflections from neutral shadows.",
      ],
      correct: 0,
      rubric: {
        what: "creating a grayscale tonal study and translating its exact value architecture faithfully into a full-color painting",
        notYet:
          "Uses unadjusted tube colors or local-color assumptions so the color painting loses the light-and-shadow structure established in the grayscale study.",
        partly:
          "Preserves broad light and dark zones from the grayscale study, though several midtone or high-chroma hues drift away from their planned value steps.",
        yes:
          "Establishes a clear grayscale value plan and translates every hue cleanly into matching light, midtone, and shadow values verifiable side by side.",
      },
    },
  },

  "aivo.art.9.write-project-proposal": {
    materials:
      "one-page studio project proposal template, thumbnail sketches, material inventory list, calendar milestone planner, and peer-review feedback slips",
    stimulus:
      "Proposal Review Excerpt — Student Proposal: 'Intent: Build a 16 × 20 in. mixed-media relief examining how shoreline erosion reshapes our local bay pier. Influences: Maya Lin's topographic relief sculptures and local historical harbor maps. Materials: birch cradle panel, layered corrugated cardboard, modeling paste, archival acrylics, and salvaged twine. Schedule: Week 1—site sketches & scaled maquette; Week 2—cut and adhere contour strata; Week 3—seal, apply tonal washes, and mid-project critique; Week 4—surface refinements, mounting hardware, and artist statement.'",
    teach:
      "Before investing weeks and expensive studio materials into a major artwork, professional artists, architects, and grant applicants write a concise project proposal so ideas can be stress-tested early. A reviewable Grade 9 studio proposal integrates four concrete pillars: clear artistic intent (what the piece investigates and aims to communicate), specific visual or cultural influences, an exact material and technical plan, and a realistic milestone schedule accounting for drying times, firing, or critique revisions. Putting those four components on paper lets teachers and peers catch feasibility snags—like an overlooked kiln cycle or undersized support—before work begins.",
    guided: {
      prompt:
        "Review the Proposal Review Excerpt for the shoreline-erosion relief. Why is this proposal immediately reviewable by an instructor before materials are issued?",
      choices: [
        "It guarantees the finished sculpture will look flawless simply because it specifies birch wood and acrylic paste.",
        "It eliminates the need for any preparatory sketches by citing Maya Lin as an established sculptural influence.",
        "It ties clear intent to named influences, concrete materials, and a paced four-week schedule with critique.",
      ],
      correct: 2,
      hint: "Look for all four reviewable pillars: intent, influences, material specifications, and realistic weekly milestones.",
    },
    practice: {
      prompt:
        "A student submits this project proposal for a three-week ceramics unit: 'I want to make a huge dragon statue inspired by fantasy movies using clay and glaze. Week 1–3: sculpt dragon and fire it.' What critical planning gap must be resolved before the studio instructor approves the work?",
      choices: [
        "It omits target scale, hollowing methods, realistic drying-and-kiln cycles, and specific sculptural influences.",
        "Mythological fantasy subjects are strictly prohibited in high-school ceramic proposals regardless of planning detail.",
        "Every reviewable studio proposal must run at least five full typed pages with formal footnotes before kiln booking.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each missing element spotted during a proposal review to the real studio breakdown it helps prevent.",
      pairs: [
        [
          "Omitting drying, bisque firing, and glaze firing windows from the calendar",
          "Unfinished wet work missing exhibition deadline",
        ],
        [
          "Failing to specify paper weight, adhesive type, or panel substrate",
          "Warping, peeling layers, or material shortages mid-build",
        ],
        [
          "Leaving artistic intent vague ('make something interesting')",
          "Aimless revisions with no criteria for critique decisions",
        ],
        [
          "Skipping visual influences and reference research",
          "Falling back on generic clichés instead of informed visual choices",
        ],
      ],
    },
    check: {
      prompt:
        "During peer review of your mural-panel proposal, a classmate asks, 'Your Week 2 milestone says prime panel and finish all three oil-glaze layers in four days—how will each oil layer dry before the next one?' How should you respond to that review?",
      choices: [
        "Disregard the drying timeline question because working artists routinely improvise schedules once painting starts.",
        "Adjust either medium or timeline—switching to fast-drying acrylics or adding realistic drying buffers between glazes.",
        "Delete the weekly schedule section entirely so peer reviewers evaluate strictly your conceptual intention paragraph.",
      ],
      correct: 1,
    },
    reteach:
      "Think of an art proposal as the flight plan a pilot files before takeoff: destination (artistic intent), navigation beacons (visual influences), aircraft and fuel check (materials and dimensions), and leg-by-leg timetable (weekly schedule with critique and drying checkpoints). Filing that one-page plan never boxes out creativity—in fact, catching a material mismatch or impossible drying timeline on Day 1 frees your studio hours for deep artistic focus rather than last-minute panic.",
    transfer: {
      setting: "when pitching a school courtyard mural",
      prompt:
        "The student council invites proposals for a weatherproof exterior courtyard mural honoring neighborhood pollinators. Which one-paragraph pitch gives the selection panel enough concrete evidence to green-light funding?",
      choices: [
        "We promise to paint cheerful flowers and bees across the entire courtyard wall as soon as the council approves our paint supply budget.",
        "Inspired by classic nature posters, our art club plans to brainstorm wildlife motifs on Day 1 and improvise colors directly onto the brick.",
        "Our 8 × 14 ft mural pairs Charley Harper-inspired pollinator geometry with masonry primer, exterior acrylics, UV coat, and a four-week schedule.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compare two pre-project proposals for a four-week printmaking edition. Proposal 1 defines a conceptual focus on neighborhood bridges, cites woodcut prints by Lynd Ward, specifies 8 × 10 in. cherry blocks, oil-based relief ink, and cotton rag paper, and maps weekly milestones for thumbnails, carving, proofing, and editioning; Proposal 2 writes 'I plan to carve a cool bridge print over the next month using studio ink.' Which assessment accurately evaluates both proposals?",
      choices: [
        "Proposal 2 is stronger because staying brief avoids locking the printmaker into fixed dimensions before carving.",
        "Proposal 1 is reviewable because it integrates intent, influences, material specs, and weekly milestones.",
        "Both proposals are equally reviewable because naming the subject and medium provides every needed planning detail.",
      ],
      correct: 1,
      rubric: {
        what: "writing a concrete, reviewable studio project proposal detailing intent, influences, materials, and milestone schedule",
        notYet:
          "States only a broad topic or medium without clarifying artistic intent, visual influences, material needs, or realistic production steps.",
        partly:
          "Covers intent and materials cleanly, though influences remain generic or the schedule overlooks drying, proofing, or revision milestones.",
        yes:
          "Articulates clear conceptual intent, relevant influences, exact materials/dimensions, and a realistic milestone schedule that supports substantive pre-production critique.",
      },
    },
  },

  // =========================================================================
  // GRADE 10 (17 skills)
  // =========================================================================

  "aivo.art.10.apply-critical-lens": {
    materials:
      "critical-lens reference cards (Formalist, Contextual/Socio-Historical, Biographical, Institutional), reproduced exhibition artworks, and two-column 'Reveals vs. Leaves Out' analysis chart",
    stimulus:
      "Case Artwork — Diego Rivera, *Detroit Industry Murals* (1932–1933, fresco cycle at the Detroit Institute of Arts). Visual & Historical Notes: Interlocking muscular assembly-line figures, giant stamping presses, conveyor arcs, and earth-toned geological strata fill twenty-seven architectural wall panels; commissioned during the Great Depression with funding from auto-industry patron Edsel Ford amid intense debates over factory labor, automation, and immigration.",
    teach:
      "Every critical lens in art history works like a specialized optical filter: it sharpens certain aspects of an artwork while inevitably dimming others. A formalist lens examines internal visual mechanics—composition, rhythm, value contrast, and spatial geometry—without consulting outside history. A contextual or socio-historical lens investigates politics, labor economics, patronage, and public reception, while a biographical lens connects motifs to the artist's lived trajectory. Tenth-grade critical literacy means applying one lens with discipline AND explicitly naming its blind spots—stating clearly both what that lens illuminates and what questions remain outside its frame.",
    guided: {
      prompt:
        "Applying a strictly formalist lens to the *Detroit Industry Murals* case notes, which statement accurately describes both what this lens reveals and what it misses?",
      choices: [
        "Formalism proves that Edsel Ford personally dictated the assembly-line poses while disregarding earth-toned fresco pigments.",
        "Formalism maps rhythmic machinery diagonals and panel unity while leaving out Depression labor politics and patronage.",
        "Formalism confirms that architectural fresco paint outlasts oil paint while overlooking whether viewers enjoy factories.",
      ],
      correct: 1,
      hint: "Keep track of what lives strictly inside visual design structure versus what belongs to external economic and historical context.",
    },
    practice: {
      prompt:
        "A critic analyzes Frida Kahlo's *Self-Portrait on the Borderline Between Mexico and the United States* (1932) exclusively through a biographical lens focused on her homesickness during her months in Detroit. Which important dimension sits largely outside that biographical frame?",
      choices: [
        "Her personal letters expressing deep homesickness for her garden, courtyard, and studio in Coyoacán.",
        "The biographical timeline tracing her travels between Mexico City and Michigan during the early 1930s.",
        "The geopolitical critique of industrialization and the formal split dividing ruins from smokestacks.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each analytical observation about an artwork to the critical lens that foregrounds it most directly.",
      pairs: [
        [
          "Tracing how diagonal light wedges balance a low horizon line and cool shadow palette",
          "Formalist lens",
        ],
        [
          "Examining municipal zoning laws, labor strikes, and patron funding contracts behind a public mural",
          "Contextual / socio-historical lens",
        ],
        [
          "Linking recurring shoreline imagery to the artist's childhood growing up in a fishing port",
          "Biographical lens",
        ],
        [
          "Questioning why gallery architecture and museum wall labels grant authority to certain objects",
          "Institutional critique lens",
        ],
      ],
    },
    check: {
      prompt:
        "Why does acknowledging a critical lens's blind spots strengthen an analytical essay rather than weakening the writer's argument?",
      choices: [
        "Naming omissions shows rigor—acknowledging that no single lens exhausts a work and where other lenses help.",
        "Admitting analytical blind spots excuses the writer from backing up claims with verifiable visual evidence.",
        "Standard art-history rules require critics to retract their chosen critical lens inside the final paragraph.",
      ],
      correct: 0,
    },
    reteach:
      "Picture inspecting an old wooden bridge with two different instruments: a structural ruler and a town archive folder. The ruler measures every arch span, timber thickness, and load triangle cleanly—yet it cannot tell you who funded the bridge or which neighborhood flood it survived. The archive folder explains the civic controversy and toll fees—yet it cannot verify whether the arch geometry holds steady. Applying one critical lens rigorously means using your chosen tool honestly while telling readers plainly which questions require another tool altogether.",
    transfer: {
      setting: "in an AP-prep visual culture seminar",
      prompt:
        "Your seminar studies a viral contemporary street mural protesting rising urban rents. One group applies a contextual socio-economic lens and documents local housing displacement statistics, eviction ordinances, and neighborhood interviews. What reflection should that group include to recognize its approach's limits?",
      choices: [
        "Note that housing eviction records prove public street murals require zero spray-paint craft or visual design to resonate.",
        "Note that while their lens unpacks urgent civic stakes, it omits visual hierarchy, stencil craft, and color contrast.",
        "Conclude that socio-economic research loses critical credibility whenever an artist incorporates bold stencil typography.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare two tenth-grade critiques of Kara Walker's monumental cut-paper silhouette installations. Critique A uses a socio-historical lens to examine antebellum racial mythologies and historical visual tropes, then explicitly notes that a formalist lens would separately unpack scale, stark figure-ground contrast, and gallery shadow projection; Critique B applies a formalist lens to black-and-white cut contours and insists historical subject matter is irrelevant to understanding the piece. Which critique models disciplined lens awareness?",
      choices: [
        "Critique B, because staying strictly inside black-and-white contour geometry eliminates messy historical disagreement cleanly.",
        "Neither critique, because high-school critics must weave all four interpretive lenses simultaneously inside every paragraph.",
        "Critique A, because it sustains one critical lens thoroughly while accurately naming formal dimensions left outside it.",
      ],
      correct: 2,
      rubric: {
        what: "applying a single critical lens rigorously while explicitly identifying what that approach reveals and what it omits",
        notYet:
          "Mixes vague personal opinions without sustaining one named critical lens or recognizing interpretive blind spots.",
        partly:
          "Applies one named critical lens accurately to analyze the artwork, though states its limitations only vaguely or in passing.",
        yes:
          "Applies a chosen critical lens with concrete evidence and clearly articulates both the insights it uncovers and specific artistic or contextual dimensions outside its frame.",
      },
    },
  },

  "aivo.art.10.compose-from-vantage": {
    materials:
      "smartphone or DSLR camera with grid overlay, portable folding stool, low-angle ground mat, graphite perspective sketchbook, and horizon-line tracing acetate",
    teach:
      "Where you place the viewer's eye level—the vantage point—quietly dictates the psychological relationship between viewer and subject before a single detail is read. Standard standing eye level feels neutral and conversational, whereas a dramatic worm's-eye low vantage raises the subject overhead against the sky, projecting monumentality, dominance, or awe. Conversely, a steep bird's-eye high vantage compresses depth into bold geometric patterns, exposing vulnerability, layout, or isolation. Choosing an intentional high, low, or oblique vantage point—and adjusting horizon-line height and foreshortening accurately to match it—turns camera angle itself into expressive meaning.",
    guided: {
      prompt:
        "You are drawing an elderly community oak tree scheduled for preservation so viewers experience its towering endurance and shelter. Which vantage point and horizon placement strengthens that meaning most effectively?",
      choices: [
        "Use a low worm's-eye vantage near the roots with a low horizon so trunk and canopy tower overhead.",
        "Photograph the oak strictly from a distant flat eye-level parking lot across the street so the tree forms a calm band.",
        "Look straight down from a rooftop terrace so the tree trunk disappears completely beneath flat circular green foliage.",
      ],
      correct: 0,
      hint: "Think about how physically looking upward from ground level transforms scale and emotional presence.",
    },
    practice: {
      prompt:
        "An artist illustrates a solitary chess player overwhelmed by the labyrinth of a giant city intersection below. The student sketches from a steep bird's-eye vantage looking almost straight down from a fifth-story balcony. What compositional effect does this high vantage contribute to the subject?",
      choices: [
        "It makes the pedestrian appear gigantic and heroic looming above dark storm clouds across the skyline.",
        "It shrinks the figure into a geometric piece inside crisp crosswalk grids, underscoring scale and vulnerability.",
        "It removes any need for value contrast because overhead views flatten shadow and light identically.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each deliberate viewing position to the visual structure and expressive effect it characteristically generates.",
      pairs: [
        [
          "Low worm's-eye vantage with horizon line near the bottom edge",
          "Projects towering power, scale, and dramatic upward convergence",
        ],
        [
          "Steep bird's-eye vantage looking sharply downward",
          "Reveals geometric ground patterns and diminishes subject scale",
        ],
        [
          "Close oblique angle skimming along a receding wall or handrail",
          "Accelerates foreshortened depth and pulls the viewer into motion",
        ],
        [
          "Neutral standing eye-level horizon bisecting the center",
          "Establishes everyday parity without heightening vertical drama",
        ],
      ],
    },
    check: {
      prompt:
        "A student sketches a dramatic worm's-eye view of a concrete pedestrian bridge towering overhead, yet the finished drawing looks strangely flat and tilted backward. Checking the perspective lines, you notice the vertical bridge piers remain perfectly parallel instead of converging upward toward a high third vanishing point, and the horizon line sits halfway up the page. What technical mismatch weakened the vantage?",
      choices: [
        "Concrete footbridges cannot be rendered convincingly from low angles unless painted in bright complementary hues.",
        "The composition leaves too much uninterrupted negative sky margin above the horizontal steel bridge railing.",
        "Steep low vantages drop the horizon line low and converge vertical piers inward toward a high vanishing point.",
      ],
      correct: 2,
    },
    reteach:
      "Before drawing a single permanent contour, physically move your own eyes—kneel on the floor, stand safely on a sturdy step stool, or lean beside a stair railing with a viewfinder card. Watch how the horizon line (your literal eye height) rockets down near the bottom edge when you crouch and shoots above the top border when you look down from high up. That single moving line controls which undersides or rooftops suddenly become visible, letting your viewing position tell half the story before shading even starts.",
    transfer: {
      setting: "for a documentary photojournalism feature",
      prompt:
        "You are shooting a feature photo essay on the choreography of a busy school culinary kitchen during lunch prep. Your first ten standing eye-level shots feel cluttered and ordinary. Which vantage choice transforms the workspace into a gripping visual story?",
      choices: [
        "Mount a safe overhead angle above the prep table so cutting boards, herbs, and moving hands form a rhythmic grid.",
        "Step further back into the cafeteria corridor at eye level and zoom straight onto the swinging stainless kitchen door.",
        "Tilt every standing eye-level frame two degrees off level so overhead fluorescent fixtures lean slightly to one side.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two tenth-grade charcoal studies depict a bicycle locked beside a wrought-iron fence to evoke tension and speed. Study A sits at normal standing side-elevation height showing the entire bike flatly centered against the brick wall; Study B drops down to axle height right beside the front tire, sharply foreshortening the spinning spokes and handlebars sweeping toward an angled fence line. Which critique accurately evaluates how vantage serves meaning?",
      choices: [
        "Study A serves the theme better because an un-foreshortened side elevation records true wheel diameter most accurately.",
        "Study B turns viewpoint into meaning—axle height and steep foreshortening give a parked bicycle urgent kinetic force.",
        "Both studies deliver identical expressive tension because the entire metal bicycle silhouette remains recognizable in each.",
      ],
      correct: 1,
      rubric: {
        what: "selecting and executing an intentional high, low, or unusual vantage point that reinforces the subject's meaning",
        notYet:
          "Defaults to a neutral standing eye-level view or attempts an extreme angle without aligning horizon height and foreshortening consistently.",
        partly:
          "Selects a distinct high or low viewing angle that adds visual interest, though perspective cues or subject connection to meaning stay uneven.",
        yes:
          "Integrates an intentional unusual vantage point with accurate horizon placement and foreshortening so viewpoint actively amplifies the artwork's meaning.",
      },
    },
  },

  "aivo.art.10.cut-against-criteria": {
    materials:
      "complete candidate body of work (10–15 pieces), printed portfolio selection criteria rubric, keep/cut justification slips, and wall-pin sequencing board",
    stimulus:
      "Portfolio Curation Brief — Exhibition Target: 6-piece cohesive sophomore portfolio judged on three stated criteria: (1) Technical Craft & Control, (2) Original Visual Voice, and (3) Thematic Cohesion around Urban Ecosystems. Candidate Inventory includes: Piece #4 (meticulous charcoal study of ferns sprouting through cracked alley asphalt), Piece #7 (polished anime character fan-art copied closely from a game cover, no urban-ecosystem link), and Piece #9 (ambitious watercolor street-tree painting with muddy overworked sky washes and torn masking edges).",
    teach:
      "Editing a portfolio is often harder than making the art inside it, because cutting a piece you spent twelve hours finishing feels emotionally painful. Yet strong curatorial editing operates by one ironclad rule: a portfolio is judged by its weakest link, not by its total piece count. Removing weaker or off-criteria works immediately elevates the perceived authority of every surviving piece. Defensible editing requires stating explicit selection criteria in advance—such as craft consistency, conceptual cohesion, and originality—and justifying every single cut calmly against those criteria rather than clinging to sentimental favorites.",
    guided: {
      prompt:
        "Using the Portfolio Curation Brief, which cut justification defends removing Piece #7 (copied game-cover fan art) strictly against the stated criteria?",
      choices: [
        "Cut Piece #7 because commercial video games are never serious enough for high-school visual arts exhibitions.",
        "Keep Piece #7 because its neat ink shading proves the artist invested long careful hours completing the page.",
        "Cut Piece #7 because copying cover art misses Criterion 2 (Originality) and breaks Criterion 3 (Cohesion).",
      ],
      correct: 2,
      hint: "Anchor the cut decision directly to the numbered criteria stated in the curation brief rather than personal taste.",
    },
    practice: {
      prompt:
        "Based on the same Portfolio Curation Brief, why is cutting Piece #9 (muddy overworked watercolor street-tree painting with torn masking edges) justified even though its subject matches the Urban Ecosystems theme?",
      choices: [
        "On-theme subject matter cannot offset visible craft flaws under Criterion 1 that lower the six-piece standard.",
        "Transparent watercolor paintings can never hang beside monochrome charcoal drawings inside one sophomore portfolio.",
        "Any hand-painted landscape showing visible brush texture violates Criterion 2 (Original Visual Voice) automatically.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each candidate portfolio piece's weakness to the explicit curatorial criterion that justifies editing it out.",
      pairs: [
        [
          "Near-duplicate composition repeating the exact angle and palette of a stronger piece already included",
          "Criterion: Portfolio Range & Non-Redundancy",
        ],
        [
          "Warped illustration board, smeared fingerprint borders, and unresolved smudges",
          "Criterion: Technical Craft & Presentation",
        ],
        [
          "Direct trace of a trending online photograph with no personal visual transformation",
          "Criterion: Original Visual Voice",
        ],
        [
          "Bright tropical beach sketch inserted into a focused series on winter industrial steel bridges",
          "Criterion: Thematic & Conceptual Cohesion",
        ],
      ],
    },
    check: {
      prompt:
        "A sophomore hesitates to cut a stiff ninth-grade still life from a tight 8-piece showcase because 'it reminds me how hard I worked back in October.' What principle of curatorial editing resolves that hesitation?",
      choices: [
        "Keep the early piece strictly to show visiting reviewers how unevenly the student drew nine months earlier.",
        "Save sentimental milestones in a private archive while keeping only criteria-meeting works in the portfolio.",
        "Expand the showcase ceiling from eight works to twenty works so every completed class project stays mounted.",
      ],
      correct: 1,
    },
    reteach:
      "Imagine programming a 30-minute concert setlist for a chamber ensemble. Including one out-of-tune song purely because the players practiced it back in September does not make the concert feel richer—it breaks the audience's trust right in the middle of the show. Editing a portfolio works the exact same way: write your three criteria at the top of the table, score every piece honestly against them, and remember that cutting a piece from an exhibition does not erase what you learned making it—it lets your strongest works speak clearly without static.",
    transfer: {
      setting: "when curating a student film festival reel",
      prompt:
        "You are editing a 10-minute high-school animation showcase judged on narrative pacing, audio-visual clarity, and visual originality. You have nine minutes of strong films plus one 3-minute student test clip with muffled mic hiss and unfinished stick-figure roughs. Which curatorial decision is most defensible?",
      choices: [
        "Place the unfinished test clip first on the program so the polished films following it appear stronger by contrast.",
        "Project all submitted clips together in a four-panel split screen so nobody has to make a difficult curatorial cut.",
        "Cut the rough clip for missing audio-visual clarity standards, offering criteria-based notes for a process salon.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two sophomores submit 6-piece edited portfolios alongside written cut logs. Alex's cut log explains removing four pieces by tying each decision to specific stated criteria (redundancy with a stronger print, unfinished surface craft, off-theme color study, and derivative photo trace). Morgan cuts four pieces with the note 'cut these four because I felt bored looking at them today.' Which editing process is professionally defensible?",
      choices: [
        "Alex's process, because each removal cites stated craft, originality, or cohesion criteria that lift the set.",
        "Morgan's process, because spontaneous emotional boredom offers the purest intuitive test of gallery quality.",
        "Neither process, because a thorough sophomore portfolio should retain every completed class assignment equally.",
      ],
      correct: 0,
      rubric: {
        what: "editing a portfolio by removing weaker or redundant works and justifying each cut rigorously against stated criteria",
        notYet:
          "Retains every completed piece unedited or removes pieces based solely on mood without referencing clear selection criteria.",
        partly:
          "Removes several weaker works to tighten the portfolio, though written justifications cite criteria inconsistently or rely partly on vague preference.",
        yes:
          "Selectively edits the portfolio into a stronger whole and defends every removal explicitly against stated technical, conceptual, and curatorial criteria.",
      },
    },
  },

  "aivo.art.10.follow-patronage-money": {
    materials:
      "historical patronage contract excerpts, museum provenance sheets, comparative artwork pairs (court commission vs. open market vs. public grant), and patron-influence analysis chart",
    stimulus:
      "Patronage Case Dossier — (A) Renaissance Guild & Civic Patronage: In 15th-century Florence, wealthy wool guilds and banking families signed legally binding contracts specifying expensive ultramarine lapis pigment, exact biblical figures, and prominent donor portraits kneeling inside the altarpiece. (B) 17th-Century Dutch Open Art Market: Without dominating church or royal commissions, independent Dutch painters sold small portable still lifes, tavern scenes, and landscapes directly to middle-class merchant households. (C) 1930s US Federal Art Project (WPA): Public government grants paid artists weekly wages to paint accessible American regional history murals in post offices and public libraries.",
    teach:
      "Artistic choices do not unfold solely inside a solitary imagination—they are deeply shaped by who funds materials, pays the studio rent, owns the wall, or buys the finished work. Whether a patron is a royal court, religious institution, mercantile guild, municipal public-art board, or commercial print publisher, funding relationships influence medium, scale, subject matter, iconography, and even permissible pigments. Following the patronage trail does not reduce artists to passive puppets; instead, it reveals the real negotiations between institutional priorities, market appetites, and an artist's own visual invention.",
    guided: {
      prompt:
        "Using the Patronage Case Dossier, how did the shift from Renaissance church/guild commissions (A) to the 17th-century Dutch open merchant market (B) directly alter the physical and thematic choices painters made?",
      choices: [
        "Dutch merchants banned oil canvases entirely and required local studios to paint strictly on monumental stone frescoes.",
        "Without cathedral commissions, Dutch artists pivoted to smaller domestic canvases of still lifes and everyday scenes.",
        "Open-market merchant buyers forced Dutch painters to insert kneeling Florentine banker portraits inside every seascape.",
      ],
      correct: 1,
      hint: "Compare wall size, buyer identity, and subject priorities between Cases A and B in the dossier.",
    },
    practice: {
      prompt:
        "In 18th- and 19th-century Edo (Tokyo), commercial print publishers (*hanmoto*) funded *ukiyo-e* woodblock prints, selecting marketable kabuki actors and scenic travel routes while commissioning designers like Hokusai and Hiroshige alongside master block-carvers and printers. What does this publishing model reveal about patronage's role in artistic output?",
      choices: [
        "Woodblock designers ignored urban consumer demand completely because publishers supplied unlimited unpaid subsidies.",
        "Edo publishers banned scenic landscapes and restricted woodblock printing strictly to imperial palace portraits.",
        "Publisher funding and urban buyer demand drove specialized workshops, serialized themes, and affordable editions.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each patronage or market structure to the specific artistic decision it most characteristically shaped.",
      pairs: [
        [
          "Contractual stipulation requiring costly ground lapis ultramarine and prominent donor portraits",
          "Renaissance civic / church commission",
        ],
        [
          "Compact framed still lifes and interior genre scenes sized for merchant townhouses",
          "17th-century Dutch open art market",
        ],
        [
          "Accessible regional labor and history murals installed inside post offices and schools",
          "1930s WPA federal public patronage",
        ],
        [
          "Royal brass-casting guilds producing commemorative Oba portrait heads exclusively for palace altars",
          "Kingdom of Benin court patronage",
        ],
      ],
    },
    check: {
      prompt:
        "Why is it historically inaccurate to assume that heavy patronage constraints automatically destroy artistic creativity?",
      choices: [
        "Iconic works from the Sistine ceiling to Benin royal plaques innovated boldly inside strict patron frameworks.",
        "Historical church and royal patrons rarely drafted contracts or voiced expectations about medium or iconography.",
        "Independent artists operating without patrons or markets consistently command larger budgets for bronze and lapis.",
      ],
      correct: 0,
    },
    reteach:
      "Whenever you study a historical or contemporary artwork, try asking the detective question: 'Who signed the check, owned the wall, or bought the edition?' A medieval cathedral bishop funding a 25-foot golden altarpiece creates completely different possibilities—and limits—than a 1930s federal agency funding a public library mural or a modern sneaker brand commissioning a limited graphic drop. Tracing the funding chain lets you spot exactly where an artist fulfilled a patron's brief and where they slipped in daring personal vision.",
    transfer: {
      setting: "in a contemporary public-art commission review",
      prompt:
        "Your city's transit authority uses a 'Percent for Art' public budget to commission a ceramic tile mural for a new bus rapid-transit station, requiring weatherproof slip-resistant materials, community stakeholder input, and zero commercial logos. How does this public patronage framework shape the commissioned artist's decisions?",
      choices: [
        "It prevents the artist from incorporating color or narrative because municipal boards authorize strictly gray concrete.",
        "It guides the artist toward weatherproof ceramic media, community-grounded themes, and clear readability in transit.",
        "It obligates the artist to integrate paid commercial advertisements for bus manufacturers across station tile panels.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare two historical analyses examining why Renaissance patron Giovanni Arnolfini or Medici family contracts mattered. Analysis 1 links specific contract clauses—pigment grades, gold-leaf budgets, family crests, and chapel sightlines—directly to compositional and material choices inside the paintings; Analysis 2 writes that 'wealthy people liked art, so painters naturally painted nice pictures for them.' Which analysis demonstrates rigorous patronage evaluation?",
      choices: [
        "Analysis 2, because keeping patronage discussion broad avoids cluttering visual appreciation with dry legal paperwork.",
        "Neither analysis, because historical funding contracts belong strictly in economics courses rather than art history.",
        "Analysis 1, because it ties concrete contract clauses directly to verifiable pigment, scale, and iconographic choices.",
      ],
      correct: 2,
      rubric: {
        what: "evaluating how specific patronage structures, contracts, or art markets shaped artists' material, formal, and thematic choices",
        notYet:
          "Mentions wealth or buyers vaguely without connecting funding structures to observable artistic decisions.",
        partly:
          "Identifies a real patron or market system for an artwork, though explains only generally how that relationship influenced visual choices.",
        yes:
          "Traces specific mechanisms of patronage or market demand directly to verifiable artistic decisions in medium, scale, iconography, and audience reach.",
      },
    },
  },

  "aivo.art.10.hold-harmony-media": {
    materials:
      "physical gouache/acrylic color harmony strip, calibrated digital tablet or monitor displaying RGB/CMYK color swatches, printed test proof strip, daylight viewing lamp (5000K), and color-drift log",
    teach:
      "Holding one color harmony intact across two completely different media—such as matte gouache on cotton paper and a backlit digital illustration or CMYK inkjet print—is a signature Grade 10 technical challenge. Physical paint and printed ink operate through subtractive color mixing (pigments absorb light), whereas digital screens operate through additive RGB light emission, giving screens glowing cyan and neon greens that fall completely outside physical ink or paint gamuts. Furthermore, water-based paints like gouache shift in value as they dry, and warm room bulbs skew perceived temperature. Maintaining color harmony across media demands swatch proofing, gamut awareness, and deliberate corrective adjustments rather than trusting uncalibrated eyes.",
    guided: {
      prompt:
        "You design a triadic poster harmony digitally on a bright RGB tablet using electric cyan, warm coral, and deep plum. When you print a CMYK test proof and match the palette in physical acrylic paint, the glowing cyan drops into a dull teal-blue and breaks the crisp visual balance with the coral. What corrective step restores the planned harmony across media?",
      choices: [
        "Bring digital cyan inside printable pigment gamut and tune coral chroma so both media keep matched balance.",
        "Increase tablet backlight brightness to 100 percent so the printed paper proof appears equally glowing beside it.",
        "Swap the deep plum accent for pure black ink on paper while leaving the digital canvas unchanged in neon RGB.",
      ],
      correct: 0,
      hint: "Since physical ink cannot emit backlit light, true cross-media harmony comes from aligning both versions within shared reachable gamut and contrast ratios.",
    },
    practice: {
      prompt:
        "A student matches a muted analogous palette of sage green, ochre, and slate blue from a gouache painting into a digital vector map. Under warm yellow bedroom lamplight, the physical painting looks warmly golden, so the student pushes the digital file heavily toward orange—yet in crisp studio daylight the next morning, the two pieces clash sharply. What caused this color drift?",
      choices: [
        "Vector graphics software cannot display muted analogous palettes without automatically shifting sage greens orange.",
        "Warm yellow lamplight biased the painted surface's perceived temperature, causing the student to over-warm the screen.",
        "Opaque gouache pigments chemically oxidize overnight whenever a paper sketchbook sits close to a lit monitor.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each cross-media color drift symptom to the physical or digital correction that brings both media back into unified harmony.",
      pairs: [
        [
          "Wet acrylic darks look luminous on the palette but dry two steps darker than the digital reference",
          "Paint and dry small test chips before mixing final batches",
        ],
        [
          "Vibrant backlit RGB neon lime prints muddy olive on matte cotton paper",
          "Soft-proof in CMYK gamut and dial back out-of-gamut saturation",
        ],
        [
          "Physical colored-pencil swatch matches tablet at night but clashes at noon",
          "Compare physical swatches and calibrated screen under consistent neutral daylight (5000K)",
        ],
        [
          "Digital highlights read cleaner and brighter than cream-tinted watercolor paper",
          "Tint the digital canvas ground slightly warm to echo physical paper tone",
        ],
      ],
    },
    check: {
      prompt:
        "Why is preserving relative color relationships (value contrast, temperature balance, and dominant-versus-accent chroma) often more effective across two media than obsessing over an impossible 100-percent spectral match?",
      choices: [
        "Because gallery viewers rarely examine color schemes closely when a painting and digital print hang side by side.",
        "Because backlit LCD monitors and matte cotton papers reflect room light identically across viewing angles.",
        "Because matte paper and lit glass behave differently; matched contrast and chroma ratios keep one cohesive palette.",
      ],
      correct: 2,
    },
    reteach:
      "Think of translating a palette from paint to screen like transposing a song from an acoustic cello to a grand piano. A cello sustains bowing resonance differently from struck piano hammers—yet if you preserve the exact harmonic intervals between the notes, listeners hear the exact same chord unmistakably. Always view your dried paint swatch and your screen under steady daylight, test a printed proof early, and adjust out-of-gamut digital neon hues or drying-dark acrylics until the proportional harmony locks across both surfaces.",
    transfer: {
      setting: "for a hybrid zine and web launch",
      prompt:
        "Your art collective releases a split-complementary zine—deep teal, terracotta orange, and soft cream—printed on risograph paper alongside a companion promotional website. On the first print proof, the uncoated cream stock mutes the teal and makes terracotta read darker than on screen. How should you harmonize the print and web pair?",
      choices: [
        "Evaluate the dried print under neutral light and tune web background cream and teal contrast to mirror it.",
        "Keep the launch website stark bright white and neon cyan so online guests experience a completely separate palette.",
        "Coat the uncoated risograph zine covers with metallic silver spray paint to imitate backlit laptop glass glare.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Evaluate two students translating a warm-cool split-complementary palette from acrylic canvas to digital poster. Student 1 dries physical swatch chips, checks them beside the screen under neutral daylight, soft-proofs the digital file to catch out-of-gamut blues, and documents two corrective adjustments that aligned both pieces; Student 2 photographs the wet canvas with a phone flash and uses the auto-eyedropper tool directly on the glare-washed pixels. Whose workflow preserves cross-media harmony?",
      choices: [
        "Student 2's workflow, because direct camera flash captures objective pigment formulas unaffected by studio ambiance.",
        "Student 1's workflow, because checking dried chips, neutral light, and gamut proofs controls real cross-media drift.",
        "Neither workflow, because opaque acrylic paintings and digital posters can never share one consistent harmony.",
      ],
      correct: 1,
      rubric: {
        what: "translating one planned color harmony faithfully across two distinct media while diagnosing and correcting media-driven color drift",
        notYet:
          "Copies colors across media without accounting for drying shift, lighting temperature, or RGB/pigment gamut drift, yielding mismatched palettes.",
        partly:
          "Preserves broad hue families across two media, though value contrast or saturation drifts noticeably between physical and digital surfaces.",
        yes:
          "Maintains cohesive hue, value, and chroma harmony across two distinct media by testing dried/printed proofs and documenting targeted drift corrections.",
      },
    },
  },

  "aivo.art.10.isolate-dominant-principle": {
    materials:
      "design principle anchor cards (Rhythm, Emphasis, Radial Balance, Contrast, Proportion, Movement), studio drawing/collage supplies, and one-line exhibition caption strips",
    teach:
      "Every finished artwork involves multiple design principles at once—balance, unity, proportion, and rhythm never completely vanish. However, when an artist tries to shout five principles at equal volume simultaneously, compositions turn noisy and unfocused. Building a studio piece around ONE unmistakable dominant organizing principle—while deliberately subordinating all other principles to support it—forces crystal-clear visual hierarchy. Pairing the finished work with a tight one-line caption that names the dominant principle and explains the exact visual mechanism proving it trains concise studio intentionality.",
    guided: {
      prompt:
        "A student designs a charcoal architectural composition intended to showcase Rhythm as its single dominant organizing principle. Which visual plan keeps Rhythm unmistakably in command rather than allowing competing focal gimmicks to hijack the frame?",
      choices: [
        "Place one bright neon-red balloon in the exact center of a blank gray courtyard with no repeating structural intervals.",
        "Fill every square inch with unrelated colliding patterns—checkerboards, polka dots, jagged lightning, and ornate portraits—at identical high contrast.",
        "Repeat receding vaulted colonnade arches and rhythmic cast shadow bands at progressively tightening intervals across the entire frame, keeping value and detail subordinated to that cadence.",
      ],
      correct: 2,
      hint: "Look for a design where repeated visual intervals drive the whole layout while other elements play quiet supporting roles.",
    },
    practice: {
      prompt:
        "Inspect three candidate one-line captions written to accompany a monochrome woodcut where a tiny crisp white sailboat sits isolated against an expanse of deep dark storm waves. Which caption accurately states the dominant principle and its concrete visual mechanism?",
      choices: [
        "'Dominant Principle: Emphasis — extreme dark-to-light contrast and surrounding negative water isolate the small white sail as an immediate single anchor.'",
        "'Dominant Principle: Everything — this boat print balances cool lines, texture, color, movement, and unity equally to feel exciting.'",
        "'Dominant Principle: Emphasis — I emphasized the boat because sailing is my favorite summer sport.'",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each concise studio design strategy to the single dominant organizing principle it places in command.",
      pairs: [
        [
          "Arrange ten slightly rotated cedar shingles spiraling outward from a single brass pin",
          "Radial balance and movement",
        ],
        [
          "Render an ordinary steel sewing needle ten times taller than surrounding tenement silhouettes",
          "Exaggerated proportion / scale",
        ],
        [
          "Submerge ninety percent of the page in quiet low-contrast grays so one vivid vermilion lantern commands all attention",
          "Focal emphasis",
        ],
        [
          "Step parallel terraced vineyard rows steadily across the hillside in alternating light-dark pulses",
          "Progressive rhythm",
        ],
      ],
    },
    check: {
      prompt:
        "During critique, you review a classmate's collage built to isolate Asymmetric Balance, yet the classmate also added bright fluorescent glitter stars, frantic swirling arrows, and oversized text headlines competing in every corner. What focused diagnostic advice helps restore one dominant principle?",
      choices: [
        "Rename the dominant principle to 'Visual Chaos' so every loud competing corner sticker appears deliberately staged.",
        "Remove competing decorative clutter so counterweight between one dark mass and a smaller crisp form carries the page.",
        "Slice the finished collage straight down the vertical axis into matched symmetrical halves so balance reads cleanly.",
      ],
      correct: 1,
    },
    reteach:
      "Think of a jazz trio performing a solo feature: the drums and bass do not stop playing, yet they lower their volume and lock into a calm pocket so the trumpet solo clearly leads the entire room. When isolating one dominant design principle, other principles still exist quietly in the background—but one clear lead principle makes 80 percent of the structural decisions, and your one-line caption names that soloist and exactly how it holds the stage.",
    transfer: {
      setting: "when briefing a museum exhibition designer",
      prompt:
        "You are designing a banner series for a science museum gallery on wave physics, and the lead curator asks each banner to spotlight a single dominant principle with a one-line design rationale. For the acoustics banner, which layout and caption combo hits the brief cleanly?",
      choices: [
        "Scatter overlapping photographs of guitars, ears, speakers, and astronauts across the poster. Caption: 'Music and science share exciting visual variety.'",
        "Place one solid black rectangle over white sans-serif text with no graphic imagery. Caption: 'Dominant Principle: Variety through pure simplicity.'",
        "Expand stepped ripple rings across muted slate paper. Caption: 'Dominant Principle: Progressive Rhythm — graduated rings visualize wave travel.'",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compare two sophomore studies built to isolate Scale/Proportion as their dominant principle. Study A draws a colossal realistic moth resting gently atop a miniature skyline of apartment roofs, captioned 'Dominant Principle: Proportion — inverting expected size ratios between insect and cityscape commands immediate visual tension'; Study B draws five accurately proportioned butterflies scattered across flowers, captioned 'Dominant Principle: Proportion — all insects are drawn neatly to life size.' Whose piece and caption isolate Proportion as the driving design engine?",
      choices: [
        "Study A, because deliberate scale inversion makes Proportion the unmistakable structural engine explained concretely in the one-line caption.",
        "Study B, because drawing objects at ordinary textbook size always makes Proportion feel more prominent than rhythm or color.",
        "Neither study, because Proportion can only dominate a sculpture rather than a two-dimensional drawing.",
      ],
      correct: 0,
      rubric: {
        what: "organizing an entire artwork around one unmistakable dominant design principle and naming that choice accurately in a one-line caption",
        notYet:
          "Juggles multiple competing visual effects with no clear organizing lead, or writes a caption that omits the specific principle and mechanism.",
        partly:
          "Emphasizes one identifiable principle in most of the work, though competing details dilute dominance or the one-line caption stays generic.",
        yes:
          "Subordinates secondary visual elements cleanly beneath one dominant organizing principle and articulates the exact structural choice in a crisp one-line caption.",
      },
    },
  },

  "aivo.art.10.mass-thumbnail-values": {
    materials:
      "3-value and 4-value broad chisel markers (white, light gray, dark gray, black), 2 × 3 in. thumbnail grid pad, squinting reducer glass or monochrome reference photo, and charcoal blocks",
    teach:
      "Complex scenes—tangled bicycle racks, crowded markets, ornate forest canopies—quickly turn visually illegible when an artist jumps straight into outlining hundreds of tiny details. Master painters and concept illustrators first compress the entire subject into three or four linked value masses (typically white/light, light-midtone, dark-midtone, and deep dark) inside tiny two-inch thumbnails. Merging adjacent shadows into unified dark shapes and grouping sunlit surfaces into clean light shapes ensures the picture reads instantaneously from across a gallery wall. If a composition collapses into gray static at thumbnail scale, adding fine surface detail on a large canvas will never rescue it.",
    guided: {
      prompt:
        "You are simplifying a cluttered greenhouse interior filled with forty potted plants, iron rafters, and glass panes into a 2-by-3-inch four-value marker thumbnail. Which massing decision produces the clearest structural read at thumbnail size?",
      choices: [
        "Outline all forty clay pots and individual leaf veins cleanly with a fine pen before shading each leaf a separate tone.",
        "Unite lit glass into one light mass, merge under-bench shadows into one dark mass, and assign two clear mid-grays.",
        "Fill every plant, iron rafter, and glass pane with even step-5 middle gray so no corner carries stronger weight.",
      ],
      correct: 1,
      hint: "Focus on linking neighboring lights together and merging adjacent shadows into bold, interlocking tonal shapes.",
    },
    practice: {
      prompt:
        "A student presents a large detailed charcoal drawing of a rocky waterfall that feels strangely chaotic from six feet away. Shrinking a photo of the drawing down to postage-stamp size reveals scattered little black speckles and bright white dots spread evenly across every inch—known as 'salt-and-pepper' value breakup. What thumbnail planning step prevents that problem?",
      choices: [
        "Switch to a sharper mechanical pencil so every small white foam highlight reads crisper during close inspection.",
        "Remove all dark shadow values from the waterfall study so the rushing water remains strictly in pale light tones.",
        "Merge scattered darks and lights into three or four linked value masses during thumbnailing for clear structure.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each thumbnailing habit into whether it produces strong, readable value masses or breaks the image apart into visual clutter.",
      pairs: [
        [
          "Using broad chisel markers or the flat side of charcoal instead of a sharp point",
          "Builds readable tonal masses",
        ],
        [
          "Linking cast shadows and dark shadowed planes into one continuous dark silhouette",
          "Builds readable tonal masses",
        ],
        [
          "Outlining every brick, button, and leaf individually before assigning large tonal shapes",
          "Creates fragmented visual clutter",
        ],
        [
          "Scattering tiny bright highlights and isolated dark spots equally across all four corners",
          "Creates fragmented visual clutter",
        ],
      ],
    },
    check: {
      prompt:
        "Why do illustrators test a three- or four-value composition at miniature thumbnail size (roughly two inches wide) rather than jumping directly onto an 18-by-24-inch canvas?",
      choices: [
        "Miniature scale rules out tiny details and immediately tests whether big tonal shapes hold a clear focal read.",
        "Two-inch marker thumbnails consume so little material that artists never need to study lighting or proportion later.",
        "Large gallery canvases cannot support four-value plans because large formats require twenty separate gray steps.",
      ],
      correct: 0,
    },
    reteach:
      "Squint your eyes until ninety percent of the room turns fuzzy and every eyelash, brick line, and leaf vein melts away. What survives through half-closed eyes are strictly the big simplified light islands and dark continents—those three or four big shapes are what actually hold a picture together from across the room. Blocking those continents first with three broad gray markers inside tiny index-card boxes guarantees your composition works structurally before you invest hours polishing textures.",
    transfer: {
      setting: "in a theatrical lighting and set storyboard",
      prompt:
        "You are designing backdrop thumbnails for a dimly lit woodland scene in a school play so audience members sitting in the back balcony immediately read the hero standing in a moonlit clearing. Which four-value thumbnail structure works from eighty feet away?",
      choices: [
        "Paint thousands of individually outlined moonlight leaves spaced evenly from floor to ceiling across every stage flat.",
        "Merge outer trunks into one dark mass (1–2), hold midground mist at mid-gray (5), and keep light (9) on the clearing.",
        "Wash the entire woodland backdrop and actor costumes in identical soft mid-gray so the figures blend into the trees.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Evaluate two students' thumbnail sheets simplifying a crowded street-food night market into four value masses. Sheet 1 groups illuminated awning steam and foreground counter tops into one sweeping light wedge flanked by merged dark crowd silhouettes and two balanced midtone lantern zones—remaining instantly legible at two inches wide; Sheet 2 renders sixty tiny outlined food stalls in nearly identical medium gray with scattered white dots everywhere. Which sheet demonstrates mastery of value massing?",
      choices: [
        "Sheet 2, because carefully documenting all sixty separate market stalls proves stronger observational discipline.",
        "Neither sheet, because bustling night markets are too visually dense to compress below ten tonal steps cleanly.",
        "Sheet 1, because linking complex market clutter into four decisive value masses stays legible at thumbnail scale.",
      ],
      correct: 2,
      rubric: {
        what: "simplifying a visually complex subject into three or four unified value masses that read clearly at thumbnail scale",
        notYet:
          "Draws isolated small outlines or scatters disconnected dark-and-light speckles evenly across the thumbnail so big forms disappear.",
        partly:
          "Groups portions of the subject into simplified tonal shapes, though competing midtones or unlinked shadows muddy clarity in key areas.",
        yes:
          "Distills a complex subject cleanly into three or four decisive, linked value masses whose spatial hierarchy reads unmistakably at thumbnail size.",
      },
    },
  },

  "aivo.art.10.mine-failed-piece": {
    materials:
      "unresolved or unsuccessful prior artwork, cropped cardboard L-viewfinders, studio salvage bin (scissors, gesso, collage adhesive, transfer paper), and process-mining reflection sheet",
    teach:
      "Every serious studio accumulates unsuccessful works—paintings whose composition stalled, prints smudged off-register, or drawings whose proportions fell flat. Treating a failed piece as garbage wastes both physical material and hard-won studio intelligence. Seasoned artists mine unsuccessful works along three productive veins: harvesting strong physical passages (slicing a vibrant two-inch textured section into a fresh collage or book cover), repurposing the painted surface as an atmospheric primed ground under a new composition, or isolating one specific lesson learned to steer the next work's breakthrough. Turning a dead end into raw fuel transforms studio frustration into iterative momentum.",
    guided: {
      prompt:
        "You spent six hours painting a large acrylic streetscape whose overall linear perspective warped awkwardly and left the composition dull—yet a five-inch section in the lower corner displays extraordinary layered dry-brush pavement textures and muted slate-ochre harmony. Which response productively mines this unsuccessful piece?",
      choices: [
        "Harvest that lower-corner texture as collage stock or record its brushwork recipe to spark a new abstraction study.",
        "Discard the entire canvas straight into the trash bin and avoid street scenes or acrylic painting going forward.",
        "Mount the warped canvas unchanged in your final showcase and hope visitors overlook the collapsed street angle.",
      ],
      correct: 0,
      hint: "Look for a studio move that extracts tangible material, imagery, or technical insight from what actually worked inside the stalled piece.",
    },
    practice: {
      prompt:
        "During relief printmaking, four linocut test prints come off the press with unintentional ghostly ink chatter and double-shifted registration lines that ruin the crisp clean edition you planned. How might an experimental printmaker mine those misprints constructively?",
      choices: [
        "Sign and submit the smudged misprints as a standard numbered edition without disclosing the alignment errors.",
        "Repurpose the ghosted double-shifted prints as layered collage grounds for a kinetic series on urban motion blur.",
        "Scrub the carved linoleum block clean and erase your studio log so no record of the misprint remains visible.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each studio salvage strategy applied to an unsuccessful piece to the type of creative value it extracts.",
      pairs: [
        [
          "Slicing rich textured passages from an overworked watercolor to assemble a structured paper mosaic",
          "Harvesting physical material",
        ],
        [
          "Glazing translucent white gesso over a busy painting so faint ghost edges inspire a restrained minimalist study",
          "Repurposing surface history",
        ],
        [
          "Isolating one compelling shadow shape with L-viewfinders and enlarging it into a new cropped linocut",
          "Extracting strong imagery",
        ],
        [
          "Documenting why an under-planned wet-on-wet sky turned muddy and building a controlled dry-time chart for Work #2",
          "Carrying forward process lessons",
        ],
      ],
    },
    check: {
      prompt:
        "Why do many professional painters keep a pair of cardboard L-shaped cropping viewfinders beside stalled paintings before painting over them?",
      choices: [
        "Cardboard L-viewfinders calculate the standard gallery framing cost of large canvases before stretching.",
        "Wide paper L-viewfinders mask muddy border stains so studio reviewers overlook unfinished canvas margins.",
        "Sliding L-viewfinders across a stalled canvas often reveals a tight passage stronger than the whole composition.",
      ],
      correct: 2,
    },
    reteach:
      "Think of an unsuccessful artwork like an overgrown quarry rather than a wrecked car: buried inside the rocky rubble are veined slabs of real marble waiting to be cut free. Before tossing a frustrating drawing or muddy canvas, run a quick three-question salvage audit: (1) Can I physically cut, sand, or collage one rich passage into a new work? (2) Can a stray crop or unexpected accidental mark spark my next motif? (3) What exact mistake did this piece teach me so the very next piece leaps forward? Answering even one of those questions converts a stalled project into genuine creative capital.",
    transfer: {
      setting: "in a mixed-media sketchbook and zine lab",
      prompt:
        "Your first attempts at cyanotype sun-prints turned overexposed and murky deep navy after you misjudged midday UV intensity, obscuring your delicate botanical silhouettes. How do you mine those murky sheets into your next studio piece?",
      choices: [
        "Tone with baking soda, stitch white constellations onto the dark indigo sheets, and log UV exposure minutes.",
        "Lock the dark overexposed prints inside a closed storage folder so you avoid cyanotype sun chemistry altogether.",
        "Photocopy the murky sheets fifty times in monochrome to pad a zine without adjusting your exposure timing.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare how two sophomores respond to a stalled charcoal figure study whose upper torso proportions collapsed. Devon discards the paper and switches to drawing a completely unrelated coffee mug from scratch without reflection; Priya crops the expressive charcoal drapery folds from the lower third using L-viewfinders, mounts a cut section as a tonal reference swatch, notes her torso measurement shortcut error in her journal, and launches a dynamic close-up drapery triptych. Whose workflow exemplifies mining an unsuccessful piece?",
      choices: [
        "Devon's workflow, because switching abruptly to an unrelated subject cleanly erases memory of earlier errors.",
        "Priya's workflow, because she extracts strong drapery imagery, physical texture, and a concrete measurement lesson.",
        "Neither workflow, because an artist should repeatedly erase and redraw the exact same damaged sheet indefinitely.",
      ],
      correct: 1,
      rubric: {
        what: "mining an unsuccessful artwork productively for physical material, salvaged imagery, or documented lessons applied to a subsequent work",
        notYet:
          "Abandons an unresolved piece without extracting usable fragments, visual discoveries, or concrete diagnostic lessons for future work.",
        partly:
          "Notes broadly what did not work in an earlier piece or reuses scrap paper, though connects that salvage only loosely to the direction of the next piece.",
        yes:
          "Deliberately harvests material, cropped imagery, or targeted process insights from an unsuccessful work and demonstrates clear visible evolution in the subsequent artwork.",
      },
    },
  },

  "aivo.art.10.mix-analog-digital": {
    materials:
      "flatbed scanner (300–600 DPI), handmade analog drawing/print substrate, layered raster/vector editing software, heavyweight archival inkjet paper, and physical rework tools (gouache, thread, ink, collage)",
    teach:
      "Contemporary visual artists rarely treat analog and digital tools as rival camps; instead, they move one evolving artwork fluidly across physical and digital stages so each environment contributes what it does best. You might begin with expressive hand-carved ink textures on cotton rag, scan at 600 DPI to preserve fine tooth and fibers, test multiple compositional crops and non-destructive value adjustments digitally, print onto heavyweight matte cotton paper, and finally rework the surface by hand with gouache accents, metallic leaf, or stitched thread. Success across this hybrid loop depends on protecting technical integrity at every handoff—proper scan resolution, clean color profiles, paper-ink compatibility, and keeping handmade tactile character alive rather than sanitizing it away.",
    guided: {
      prompt:
        "An illustrator creates a delicate charcoal-and-ink botanical drawing on textured paper, plans to combine it digitally with geometric typography, and intends to print an 11-by-14-inch archival print for hand-painted watercolor glazes afterward. Which scan-and-print workflow preserves both crisp tactile texture and rework durability?",
      choices: [
        "Snap a 72-DPI phone shot in dim light, apply a heavy plastic blur filter, and print on thin glossy copy stock.",
        "Redraw the entire botanical illustration with uniform vector lines so no physical paper grain survives in print.",
        "Scan at 600 DPI lossless, adjust tones gently to keep grain, and print waterproof pigment ink on heavy cotton rag.",
      ],
      correct: 2,
      hint: "Consider scan resolution (DPI), pigment ink waterproofness, and paper weight when wet physical media return at the final stage.",
    },
    practice: {
      prompt:
        "During an analog-to-digital-to-analog project, a student prints their edited digital collage using standard water-soluble dye desktop ink onto thin 20-lb printer paper, then brushes wet gouache washes directly on top. Immediately the printed blacks bleed into muddy purple streaks and the sheet buckles severely. What workflow misstep caused this breakdown?",
      choices: [
        "Water-soluble dye inks dissolve under wet gouache and thin 20-lb bond paper warps without archival weight or sizing.",
        "Scanning physical drawings through flatbed sensors permanently seals paper fibers against accepting hand brushwork.",
        "Opaque gouache paint adheres strictly to blank uncoated cotton rag and can never cover printed ink areas cleanly.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each stage of a hybrid analog-digital studio loop to the distinctive strength that stage uniquely contributes.",
      pairs: [
        [
          "Initial physical ink washes, rubbings, or carved monotypes on textured rag",
          "Organic tactile mark-making and unpredictable surface tooth",
        ],
        [
          "High-resolution scanning and layered digital editing",
          "Non-destructive cropping, scale iteration, and clean typographic integration",
        ],
        [
          "Pigment-ink printing onto heavyweight matte cotton or hot-press paper",
          "Bridging digital revisions back into an archival physical surface",
        ],
        [
          "Post-print hand embellishment with colored pencil, gouache, or stitching",
          "Restoring dimensional relief, opacity, and one-of-a-kind physical presence",
        ],
      ],
    },
    check: {
      prompt:
        "When cleaning up a scanned hand-drawn ink illustration digitally, why should an artist preserve subtle paper-tooth nuances and intentional brush dryness rather than hitting automatic high-threshold black-and-white smoothing?",
      choices: [
        "Because optical flatbed scanners malfunction whenever designers alter midtone brightness or contrast curves.",
        "Because harsh auto-thresholding erases the tactile dry-brush edge quality that justified starting in analog ink.",
        "Because hybrid studio workflows forbid cropping or value tuning once a physical sheet enters editing software.",
      ],
      correct: 1,
    },
    reteach:
      "Think of an analog-digital workflow like a studio relay race where every runner carries the baton cleanly without dropping what the last runner earned. Physical tools excel at grit, pressure, accidental textures, and dimensional surface; digital tools excel at fearless experimentation, precise layering, scaling, and rapid color trials. Whenever the baton crosses the boundary—scanner glass going in, archival pigment printer coming out—check resolution (at least 300–600 DPI), ink durability, and paper weight so each stage enriches the artwork rather than flattening it.",
    transfer: {
      setting: "for an independent illustrated book cover",
      prompt:
        "You are producing a handmade small-edition zine cover uniting hand-carved woodgrain rubbings, crisp vector title typography, and physical metallic embroidery accents. Which sequential hybrid pipeline executes all three seamlessly?",
      choices: [
        "Stitch metallic thread onto paper first, push the raised sheet through a roller scanner, and print vector type over stitches.",
        "Skip physical woodgrain rubbings and embroidery completely and apply a generic digital 'wood texture' filter over text.",
        "Make charcoal woodgrain rubbings, scan at 600 DPI, add vector type digitally, print on 100-lb cover, then hand-stitch last.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compare two hybrid pieces moving from physical sketch to digital edit back to physical finish. Piece A scans hand-inked architectural studies at 600 DPI, tests two layered color palettes digitally, outputs onto heavy archival matte stock with waterproof pigment ink, and adds opaque gouache highlights and stitched red sightlines by hand—preserving crisp line tooth throughout; Piece B snaps a crooked blurry photo of a pencil doodle, stretches it pixelated to poster size, and prints it onto flimsy paper without rework. Which critique accurately evaluates hybrid craft?",
      choices: [
        "Piece A shows cross-tool mastery, preserving resolution and archival compatibility so physical and digital stages elevate each other.",
        "Piece B achieves equal hybrid craft because any artwork touched by both graphite and editing software fulfills the standard.",
        "Neither piece achieves hybrid fluency because authentic digital prints must expose visible horizontal printer banding lines.",
      ],
      correct: 0,
      rubric: {
        what: "moving one artwork intentionally across physical and digital stages while preserving technical integrity and expressive choices",
        notYet:
          "Transfers work at low resolution or across incompatible ink-and-paper substrates so analog texture degrades or digital edits feel tacked on.",
        partly:
          "Combines analog and digital steps into one finished artifact, though scan clarity, print substrate quality, or seamless visual integration slips at one handoff.",
        yes:
          "Moves an artwork seamlessly through analog capture, thoughtful non-destructive digital editing, and compatible physical output/rework so each medium strengthens the final piece.",
      },
    },
  },

  "aivo.art.10.mix-optically-strokes": {
    materials:
      "flat and filbert bristle brushes, colored-pencil or pastel hatching sets, heavy primed panel, viewing-distance floor tape (2 ft vs. 8 ft), and Divisionist / Neo-Impressionist detail reproductions",
    teach:
      "When you stir yellow and ultramarine blue together on a palette, the physical pigments subtract light from each other and settle into a quieter, slightly dulled green. Optical color mixing—pioneered in painting by Impressionists and Divisionists like Georges Seurat and Paul Signac, and fundamental to woven tapestries and halftone printmaking—places discrete strokes, dots, or hatched marks of unmixed colors right next to each other. Up close, the marks read as crisp separate hues; at viewing distance, the viewer's eye and visual cortex fuse those adjacent wavelengths into a shimmering, vibration-rich perceived mixture. Controlling mark size, stroke spacing, and color proportions determines whether the surface fuses smoothly into vibrant midtones or stays jagged and patchy.",
    guided: {
      prompt:
        "A painter places alternating small vertical dabs of pure cadmium orange and pure cobalt blue side by side across a sunlit stone facade rather than stirring them together on the palette. Standing eight feet back, what visual effect will viewers perceive compared to a flat palette-mixed brown?",
      choices: [
        "The facade will turn pitch black at viewing distance because complementary pigments always erase reflected light completely.",
        "The adjacent marks fuse optically into a luminous, vibrating warm-neutral gray that retains higher perceived brilliance than a muddied palette mix.",
        "The orange and blue marks will appear identical to solid neon green regardless of how far back the viewer steps.",
      ],
      correct: 1,
      hint: "Think about how the eye averages tiny neighboring complementary strokes at distance while preserving reflected energy.",
    },
    practice: {
      prompt:
        "A student tries optical color mixing in oil pastel using wide two-inch chunky blocks of yellow beside two-inch blocks of blue on a 9-by-12-inch sketchbook sheet. Even from across the classroom, the sheet still reads simply as striped yellow and blue boxes rather than a blended green lawn. Which variable broke the optical mixture?",
      choices: [
        "Yellow and blue oil pastels cannot fuse optically because optical color mixing operates strictly with liquid washes.",
        "Optical mixtures appear only when a gallery visitor views the pastel sheet through red-tinted theater filters.",
        "Individual blocks are too wide for the viewing distance, keeping the retina from merging neighboring hues.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each mark-making proportion or technique to the optical color perception it generates at standard gallery viewing distance.",
      pairs: [
        [
          "Tight parallel hatching alternating 70% bright yellow with 30% crimson red",
          "Perceived warm golden-orange shimmer",
        ],
        [
          "Fine stippled dots of pure ultramarine interleaved with pale lemon yellow",
          "Perceived vibrant luminous meadow green",
        ],
        [
          "Tiny interwoven strokes of complementary orange and blue at equal value",
          "Perceived lively atmospheric neutral gray",
        ],
        [
          "Oversized three-inch solid color stripes viewed from four feet away",
          "Separate distinct bands without optical fusion",
        ],
      ],
    },
    check: {
      prompt:
        "How does traditional CMYK four-color offset printing rely on the exact same optical-mixing principle used by Neo-Impressionist painters?",
      choices: [
        "Offset printing lays tiny separate CMYK halftone dots side by side so the eye blends them into full color.",
        "Offset presses stir all four liquid process inks inside one mixed cylinder before rolling flat gray onto sheets.",
        "Microscopic halftone dots serve strictly to reduce ink drying time on newsprint and never shift perceived hues.",
      ],
      correct: 0,
    },
    reteach:
      "Walk right up to a woven plaid scarf or look closely at a magazine photograph through a magnifying glass: what looked like rich plum or mossy green from arm's length turns out to be crisp separate threads or tiny dots of red, blue, and yellow sitting side by side without ever physically blending together. To make optical mixing work in paint, pastel, or colored pencil, scale your mark size down to match your intended viewing distance, vary the ratio of marks to steer hue temperature, and step back six to ten feet periodically to verify how the eye merges your strokes.",
    transfer: {
      setting: "in a textile weaving studio",
      prompt:
        "You are weaving a tapestry wall hanging meant to be viewed from twelve feet across a lobby, and you only have spools of pure scarlet, golden yellow, and deep navy yarn—no purple or orange yarn. How do you produce a luminous plum shadow and warm apricot highlight?",
      choices: [
        "Dip sections of the completed woven tapestry into buckets of mixed gray dye to build smooth secondary passages.",
        "Weave fine alternating scarlet-and-navy threads for plum shadow and tight scarlet-and-yellow passes for apricot.",
        "Weave wide six-inch solid navy bands separated cleanly from solid scarlet blocks so every raw strand reads distinctly.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare two pastel landscapes exploring optical color mixing across a twilight river. Piece 1 layers fine, directional unmixed strokes of turquoise, cobalt, warm ochre, and violet that remain distinct up close yet fuse from eight feet back into rich, shimmering twilight water; Piece 2 rubs all four pastels heavily together with a paper stump until they smear into one smooth flat greenish-gray smudge. Which evaluation accurately distinguishes them?",
      choices: [
        "Piece 2 achieves cleaner optical blending because smudging pastels with a paper stump erases rough mark texture.",
        "Neither piece achieves optical mixing because dry pastel pigments can only produce physical subtractive blends.",
        "Piece 1 executes optical mixing with separate strokes fusing at distance, whereas Piece 2 blends physically.",
      ],
      correct: 2,
      rubric: {
        what: "applying unmixed adjacent strokes or marks so colors fuse optically at viewing distance",
        notYet:
          "Physically smears pigments together on the surface or places oversized separate blocks that do not fuse visually at viewing distance.",
        partly:
          "Keeps separate unmixed strokes in several passages, though mark scale or uneven spacing prevents smooth optical fusion across the composition.",
        yes:
          "Controls stroke scale, hue ratio, and directional rhythm so discrete unmixed marks stay crisp close up yet merge optically into luminous perceived color at viewing distance.",
      },
    },
  },

  "aivo.art.10.present-portfolio-walkthrough": {
    materials:
      "three curated finished works (physical or projected high-res slides), process sketches/studies, speaking cue cards, and audience Q&A feedback rubric",
    teach:
      "Presenting a portfolio walkthrough to peers, teachers, or admissions reviewers is an act of curatorial storytelling—not reading wall captions aloud or apologizing for perceived flaws. A compelling walkthrough guides visitors through three selected works by bridging what the audience already sees on the surface with the invisible studio decisions behind them: what conceptual question sparked the piece, which failed thumbnail or material pivot changed its trajectory, and how the three pieces converse with each other. Pacing attention smoothly across visual focal points, citing process sketches, and answering questions calmly with studio evidence turn a display of finished objects into a coherent artistic voice.",
    guided: {
      prompt:
        "You are walking a panel of art teachers through three charcoal and collage works exploring neighborhood bridges. Which opening framing effectively guides visitors from visible surface features to unseen artistic decisions?",
      choices: [
        "'Notice the torn blueprints under the trusses in Piece 1—I added civic maps after my first charcoal draft felt static.'",
        "'Here are my three bridge drawings; the first is black and white, the second uses blue paper, and sorry about the border.'",
        "'I hope everyone enjoys viewing my portfolio; please read the typed wall labels silently and pick your favorite piece.'",
      ],
      correct: 0,
      hint: "Look for a presenter who anchors the audience's eyes on a visible detail and immediately illuminates the studio decision that produced it.",
    },
    practice: {
      prompt:
        "During a three-work portfolio walkthrough, an audience member asks why your second ceramic sculpture shifted abruptly from smooth glazed porcelain to raw unglazed grog clay. Which response models reflective, authoritative portfolio presentation?",
      choices: [
        "Answer 'I just felt like trying something random' and pivot immediately to Work 3 so no follow-up questions arise.",
        "Explain how Work 1's glossy glaze felt too sleek for weathered stone, sparking clay tests that led to raw grog clay.",
        "Apologize for shifting clay bodies between sculptures and promise to brush clear gloss varnish over Work 2 tonight.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Classify each portfolio walkthrough move into whether it strengthens audience insight into artistic decisions or wastes presentation focus.",
      pairs: [
        [
          "Pointing to an earlier process thumbnail to show why the final vantage angle shifted lower",
          "Illuminates unseen studio decisions",
        ],
        [
          "Connecting a recurring material or lighting thread deliberately across all three works",
          "Illuminates unseen studio decisions",
        ],
        [
          "Reciting only obvious visible facts ('this painting has a red chair and a blue wall')",
          "Leaves decision-making invisible",
        ],
        [
          "Opening with defensive apologies ('I know this one is really bad and rushed')",
          "Leaves decision-making invisible",
        ],
      ],
    },
    check: {
      prompt:
        "Why is bringing two or three brief process artifacts—such as a color swatch card, rejected thumbnail, or kiln test tile—alongside three finished artworks so effective during a live portfolio walkthrough?",
      choices: [
        "Extra process scraps fill empty exhibition tables so your booth appears more abundant than neighboring setups.",
        "Displaying rough unfinished sketches intentionally lowers audience expectations for the finished portfolio pieces.",
        "Process artifacts make hidden studio thinking tangible, verifying the exact pivots that shaped each final work.",
      ],
      correct: 2,
    },
    reteach:
      "Think of a portfolio walkthrough like a backstage tour led right after a performance: the audience has already seen the finished set onstage—they came backstage to learn HOW you solved the lighting, why you rewrote Act 2, and how all three scenes tie together. For each of your three works, use one simple three-beat rhythm: point to one visible anchor detail, reveal one invisible choice or pivot behind it, and bridge straight into what carried forward into the next work.",
    transfer: {
      setting: "at a high-school portfolio review day",
      prompt:
        "At a regional college portfolio review, a visiting reviewer has five minutes to hear you walk through three linked digital-and-print pieces. How should you structure your presentation to maximize clarity and impact?",
      choices: [
        "Name your core inquiry, pair visible choices with key process pivots across each work, and save time for Q&A.",
        "Read a lengthy four-page childhood biography from your phone before revealing all three pieces silently at the end.",
        "Flip quickly through twenty-five uncurated sketchbook pages without pausing to unpack any specific design pivot.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare two sophomore walkthroughs covering three mixed-media self-portraits. Presenter A sequences the three pieces chronologically to trace an evolving question about light and memory, points to exact compositional and glaze pivots backed by two process swatches, and answers a challenging critique question thoughtfully; Presenter B points briefly at each frame, announces its medium and how many hours it took, and concludes 'that's basically it.' Whose walkthrough meets Grade 10 presentation standards?",
      choices: [
        "Presenter B, because brief hour counts let the framed artworks communicate directly without verbal commentary.",
        "Presenter A, because linking visible features across three works to concrete pivots illuminates artistic growth.",
        "Neither presenter, because a disciplined portfolio walkthrough should focus on only one artwork rather than three.",
      ],
      correct: 1,
      rubric: {
        what: "presenting a three-work portfolio walkthrough that guides an audience from observable visual cues to underlying artistic decisions",
        notYet:
          "Describes only obvious surface details, apologizes defensively, or lists completion times without explaining artistic choices across works.",
        partly:
          "Walks through three works clearly and mentions several studio techniques, though links between choices, revisions, and overarching intent remain uneven.",
        yes:
          "Guides visitors smoothly across three curated works, illuminating concrete visual, technical, and conceptual decisions and fielding audience questions thoughtfully.",
      },
    },
  },

  "aivo.art.10.recover-from-failure": {
    materials:
      "studio failure-diagnosis log, studio material reference chart (ceramics, printmaking, painting, adhesive compatibility), test strips, and repair/restart toolkit",
    teach:
      "When a ceramic handle snaps off in the bisque kiln, an acrylic layer peels away from a slick surface, or an oil painting cracks along thick under-layers, guessing blindly invites the exact same failure twice. Technical mastery grows from treating studio failures like forensic evidence: inspect the physical defect closely, trace its root material or process cause (such as mismatched moisture levels, improper surface priming, violating the fat-over-lean rule, or over-inked rollers), and choose an evidence-based repair or documented restart. Logging what broke, why it happened, and exactly which process step changed converts costly studio setbacks into lasting material expertise.",
    guided: {
      prompt:
        "After a stoneware mug comes out of bisque firing, its pulled handle has cracked cleanly away from the mug wall at the top attachment point. Inspection shows smooth un-roughened clay faces inside the seam. What diagnosis and documented process change resolves this failure on the restart?",
      choices: [
        "Diagnosis: bisque kiln heat sat too low; Fix: fire the next smooth un-scored handle much hotter so clay fuses automatically.",
        "Diagnosis: stoneware bodies cannot hold handles; Fix: bond raw clay handles onto bisque vessels with standard wood glue.",
        "Diagnosis: weak un-scored joint and uneven moisture; Fix: score deeply, slip, compress leather-hard clay, and dry slowly.",
      ],
      correct: 2,
      hint: "Look at the smooth un-roughened surfaces inside the separated joint—what physical preparation fuses two clay pieces reliably?",
    },
    practice: {
      prompt:
        "A student paints thick glossy acrylic paint directly over a waxy oil-pastel drawing on illustration board; two days later, the dried acrylic sheets peel right off like plastic stickers. Which forensic diagnosis and recovery plan prevents recurrence?",
      choices: [
        "Water-based acrylic rejects waxy oil pastel; restart on gessoed board and keep acrylic strictly beneath oil pastel.",
        "Acrylic paint always peels off heavy illustration board unless thinned heavily with odorless mineral spirits first.",
        "Surface peeling occurs strictly with pale pastel tints; switching to dense black acrylic locks onto wax permanently.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each observable studio material breakdown to its root process cause and corrective fix.",
      pairs: [
        [
          "Oil painting cracks in spiderweb fissures over thick slow-drying lower layers",
          "Violated fat-over-lean rule — keep lower layers leaner and upper glazes richer in oil",
        ],
        [
          "Linocut print prints patchy pale halos with fuzzy squished ink edges simultaneously",
          "Uneven brayer rolling and over-inked pressure — charge brayer thinly to subtle velvety hiss",
        ],
        [
          "Ceramic slab plate develops a jagged S-crack across its center floor during drying",
          "Uncompressed base clay and uneven fast drying — compress slab firmly and dry slowly under plastic",
        ],
        [
          "Watercolor paper buckles into wavy trenches that pool muddy backruns",
          "Unstretched lightweight paper flooded unevenly — stretch or use 300-lb cotton rag with controlled moisture",
        ],
      ],
    },
    check: {
      prompt:
        "Why is documenting the exact adjusted variable before executing a repair or restart essential in high-school studio work?",
      choices: [
        "Written studio logs guarantee full technical credit even if the restarted project repeats the exact same crack.",
        "Logging your hypothesis and single process change verifies whether your diagnosis truly solved the root cause.",
        "Recording process setbacks formally discourages other classmates from attempting difficult studio techniques later.",
      ],
      correct: 1,
    },
    reteach:
      "Think like an aviation mechanic investigating why a wing flap jammed: you never slap duct tape over the metal and hope for the best. First, examine the exact symptom—cracked glaze, blistered paper, smeared relief edge, or peeling paint. Second, trace the material science behind why that surface behaved that way. Third, test your fix on a small scrap or documented restart so you walk away owning a permanent piece of craft knowledge.",
    transfer: {
      setting: "in an architectural scale-model lab",
      prompt:
        "Your basswood-and-foamcore architectural site model warps violently overnight after you brush heavy wet white school glue across one entire side of thin foamcore to attach textured cardstock. How do you diagnose and recover cleanly?",
      choices: [
        "Stack twenty heavy textbooks atop the bent board while brushing extra water across the warped side to relax fibers.",
        "Brush heavy oil enamel across both foamcore sides to freeze the curved base permanently into an arched plaza.",
        "Trace one-sided moisture shrinkage; restart using dry archival transfer tape or counter-mount paper on both faces.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Two printmakers encounter clogged fine detail and muddy ink halos on their first five woodblock proofs. Printmaker A examines the ink slab, identifies over-charged thick ink plus dry paper stiffness, cleans the block, rolls a thin even ink film, dampens cotton paper slightly between blotters, logs both changes, and pulls crisp proofs #6–10; Printmaker B presses twice as hard with a spoon on the exact same over-inked block and blames the wood. Which workflow models authentic technical recovery?",
      choices: [
        "Printmaker A's workflow, because linking defects to ink film and dry paper produced a verifiable documented fix.",
        "Printmaker B's workflow, because doubling hand-burnishing force reliably overcomes heavy ink buildup cleanly.",
        "Neither workflow, because any over-inked woodblock must be discarded completely instead of cleaned and re-proofed.",
      ],
      correct: 0,
      rubric: {
        what: "diagnosing the root cause of a material or studio process breakdown and executing a documented repair or informed restart",
        notYet:
          "Repeats the same unexamined material steps or discards an affected project without investigating the physical or technical cause.",
        partly:
          "Repairs or restarts the piece after a setback, though identifies the root technical cause only partially or records minimal process changes.",
        yes:
          "Accurately traces a studio defect to its material or procedural cause, executes a sound repair or restart, and documents the specific process adjustments that resolved it.",
      },
    },
  },

  "aivo.art.10.restate-three-ways": {
    materials:
      "one constant reference subject (e.g., botanical specimen, mechanical tool, or still-life cluster), three uniform 8 × 10 in. study boards, design-principle comparison rubric, and studio drawing/paint kit",
    teach:
      "Most novice artists assume a subject's mood is baked into the object itself—that a bicycle is simply a bicycle or a lemon simply a lemon. Reworking ONE constant subject into three separate studies, each governed by a different organizing principle—for instance, Study 1 anchored in tranquil Symmetrical Balance, Study 2 driven by surging Diagonal Movement, and Study 3 built on dramatic Scale Contrast—proves that compositional organization generates meaning just as powerfully as subject choice. Comparing all three studies side by side exposes exactly how shifting the governing principle alters visual tension, emotional pacing, and viewer gaze.",
    guided: {
      prompt:
        "You select a classic glass hourglass as your single constant subject and produce three studies: Study 1 centers the hourglass starkly inside formal mirror symmetry; Study 2 tilts five repeating transparent hourglass silhouettes sweeping from upper left to lower right; Study 3 places one gigantic monumental hourglass looming over a tiny distant doorway. What comparative insight does viewing all three side by side reveal?",
      choices: [
        "All three studies convey identical quiet stillness because the exact same glass hourglass appears in every panel.",
        "Shifting from symmetry to rhythmic movement to scale inversion transforms the mood from poise to rush to weight.",
        "Only Study 1 qualifies as accurate art because realistic glass objects must sit upright in formal balance.",
      ],
      correct: 1,
      hint: "Focus on how keeping the subject constant isolates the distinct psychological effect each organizing principle creates.",
    },
    practice: {
      prompt:
        "A student is asked to restate a brass desk lamp three ways using three different organizing principles (Emphasis, Pattern/Rhythm, Asymmetric Balance). Instead, the student draws the exact same centered lamp composition three times—simply switching Paper 1 to green pastel, Paper 2 to blue colored pencil, and Paper 3 to red marker. Why does this set miss the core learning goal?",
      choices: [
        "Bright felt markers and chalk pastels cannot be evaluated side by side inside the same studio study board.",
        "Changing drawing media automatically shifts spatial balance and rhythmic movement without relocating forms.",
        "Swapping surface color or medium while keeping one centered layout leaves the organizing principle unchanged.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each of four compositional restatements of a single iron garden gate to the distinct organizing principle steering that study's effect.",
      pairs: [
        [
          "Cropping tightly into repeating vertical iron scrollwork bars pulsing across the entire frame",
          "Pattern and rhythmic repetition",
        ],
        [
          "Framing the gate head-on dead center with matching stone piers flanking equal margins",
          "Formal symmetrical balance",
        ],
        [
          "Pushing the heavy dark gate mass tightly to the far left counterbalanced by one bright open sunlit path on the right",
          "Asymmetric balance",
        ],
        [
          "Submerging the entire rusted gate in muted fog except for one blazing sunlit brass latch",
          "Focal emphasis through contrast",
        ],
      ],
    },
    check: {
      prompt:
        "Why is holding the physical subject and frame dimensions constant across all three restatement studies essential when comparing the effects of different design principles?",
      choices: [
        "Keeping motif and size steady isolates structure so you can see clearly how each principle shifts visual tension.",
        "Matching paper dimensions automatically forces all three studies to share identical line weights and shadows.",
        "Holding one constant subject saves studio supplies because the designer sketches only one master outline.",
      ],
      correct: 0,
    },
    reteach:
      "Imagine filming the exact same wooden stairwell three different ways for three movie genres: centered symmetrically for a stately museum documentary, tilted into repeating swirling banisters for a dizzying psychological thriller, and shrouded in pitch darkness save one glowing doorway at the top for a quiet mystery. The wooden stairs never changed a single splinter—yet changing which design principle ran the composition rewrote the entire story. Lining your three studies side by side lets you prove with your own eyes how powerfully structure governs feeling.",
    transfer: {
      setting: "in a book-jacket art direction pitch",
      prompt:
        "A publisher asks you for three distinct cover comps using the exact same motif—a compass—for three potential editions of a maritime adventure novel (a classic heirloom edition, a high-stakes survival thriller, and a poetic travel memoir). How do you restate the compass across three organizing principles?",
      choices: [
        "Freeze one centered compass in the identical spot across all three covers and adjust only the author's font weight.",
        "Pair formal symmetry for the heirloom, tilted diagonal movement for the thriller, and quiet asymmetric space for memoir.",
        "Swap the compass for a breaching whale on cover two and a rocky lighthouse on cover three for fresh variety.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare two students' three-way restatement sets using a ceramic pitcher. Student 1 presents Study A (calm formal symmetry), Study B (compressed rhythmic repetition of echoed pitcher handles), and Study C (dramatic asymmetric light contrast), accompanied by a concise side-by-side comparison noting how eye path and tension shift across the three; Student 2 turns in three near-identical centered pitchers drawn from the exact same spot with minor shading tweaks. Which analysis accurately evaluates their sets?",
      choices: [
        "Student 2 demonstrates sharper technical control because repeating one centered view refines pitcher contours.",
        "Neither set completes the task because ceramic pitchers must be painted in oil rather than sketched in sets.",
        "Student 1 reorganizes one subject under three distinct governing principles and compares their visual effects.",
      ],
      correct: 2,
      rubric: {
        what: "reworking one consistent subject into three studies governed by three distinct organizing principles and comparing their visual effects",
        notYet:
          "Repeats essentially the same composition across studies with only surface color or media tweaks, or shifts subjects entirely.",
        partly:
          "Creates three studies exploring noticeable layout changes around one subject, though one governing principle overlaps heavily or the side-by-side comparison stays surface-level.",
        yes:
          "Reorganizes one constant subject cleanly under three distinct organizing principles and articulates clear, evidence-backed comparisons of how each shifts visual impact.",
      },
    },
  },

  "aivo.art.10.study-tradition-terms": {
    materials:
      "primary-source writings or translated practitioner aesthetics texts, curated global tradition dossiers (e.g., Japanese ceramic/ink aesthetics, Yoruba sculptural philosophy, Chinese literati painting, Islamic geometric & calligraphic arts), and bilingual aesthetic glossary cards",
    stimulus:
      "Global Aesthetics Reference Cards — (1) Japanese Tea Ceramics (*Chanoyu*): evaluated through *wabi-sabi* (quiet beauty in imperfection, asymmetry, and natural aging) and *ma* (active, resonant empty interval). (2) Yoruba Figurative Sculpture (West Africa): evaluated by practitioners through *oju-inu* (inner insightful eye), *ìwà* (essential character/dignity), *ìfarabalẹ̀* (cool composure), and *ephebism* (idealized vigorous prime-of-life vitality rather than photographic aging). (3) Chinese Literati Ink Landscape (*Shan Shui*): evaluated through Xie He's *qiyun shengdong* (spirit resonance and rhythmic vitality) and *liubai* (deliberate unpainted blank expanse).",
    teach:
      "For centuries, Western art surveys routinely judged global visual traditions against a narrow European Renaissance yardstick—measuring artworks solely by optical photographic illusion or single-point linear perspective. Approaching an artistic tradition rigorously means researching how its OWN makers, patrons, and thinkers define excellence. Judging a hand-pinched Japanese *raku* tea bowl as 'sloppy' because its rim is irregular—or dismissing a royal Yoruba wooden carving as 'anatomically distorted' because the head is enlarged—completely misses *wabi-sabi* naturalness and Yoruba *orí* (spiritual seat of destiny) proportions. Presenting a tradition through its own aesthetic vocabulary shows genuine cultural literacy and analytical depth.",
    guided: {
      prompt:
        "Using the Global Aesthetics Reference Cards, why would critiquing a classical Yoruba commemorative portrait sculpture as 'inaccurate because the head is one-third of body height and lacks wrinkles' misread the artwork?",
      choices: [
        "Yoruba criteria prize enlarged head proportion (*orí*) and youthful vitality (*ephebism*) over photographic aging.",
        "Traditional West African wood carvers lacked calipers and unintentionally carved oversized heads across statues.",
        "Historic Yoruba sculpture workshops prohibited deliberate aesthetic standards or practitioner-led visual critique.",
      ],
      correct: 0,
      hint: "Consult Card (2) in the Global Aesthetics Reference Cards for how Yoruba practitioners intentionally define proportion and vitality.",
    },
    practice: {
      prompt:
        "A student researches Song Dynasty Chinese literati ink landscapes (*shan shui*) and presents a hanging scroll where sixty percent of the silk remains bare unpainted mist. Using that tradition's own aesthetic terms, how should the student interpret that vast unpainted area?",
      choices: [
        "Explain that the literati painter ran low on ground pine-soot ink before completing the upper mountain clouds.",
        "Explain *liubai*—intentional blank expanse that sustains *qiyun shengdong* (spirit resonance) and quiet reflection.",
        "Judge the scroll incomplete since European oil landscapes generally cover the entire canvas with opaque sky paint.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each practitioner-defined aesthetic concept to the artistic tradition and visual quality it evaluates.",
      pairs: [
        [
          "*Wabi-sabi* — honoring quiet asymmetry, ash-glaze irregularity, and tactile traces of time",
          "Japanese *chanoyu* tea ceramics",
        ],
        [
          "*Qiyun shengdong* & *liubai* — rhythmic ink vitality balanced with resonant unpainted void",
          "Chinese literati *shan shui* ink painting",
        ],
        [
          "*Ìfarabalẹ̀* & *ephebism* — poised cool composure and vigorous idealized proportion",
          "Yoruba figurative wood and brass sculpture",
        ],
        [
          "*Khatt* & *girih* — measured proportional script geometry and infinite interlaced symmetry",
          "Classical Islamic manuscript and architectural arts",
        ],
      ],
    },
    check: {
      prompt:
        "When researching an artistic tradition unfamiliar to you for a Grade 10 presentation, which source strategy best ensures you present it through its own aesthetic criteria rather than outside stereotypes?",
      choices: [
        "Rely primarily on nineteenth-century colonial travel diaries that dismiss unfamiliar styles as 'primitive' or 'exotic.'",
        "Score every unfamiliar object quickly as strong or weak using strictly Renaissance single-point perspective checklists.",
        "Study writings, interviews, and glossaries by practitioners and scholars of that tradition to define its own terms.",
      ],
      correct: 2,
    },
    reteach:
      "Imagine judging a championship basketball game using baseball rules—penalizing players for dribbling without a bat and complaining there are no innings. You would completely miss the brilliance happening right on the court because you brought the wrong rulebook. Every enduring visual tradition—from Japanese ceramics to Yoruba sculpture to Islamic geometric illumination—has cultivated its own deep vocabulary of excellence over centuries. Learning and using that tradition's own concepts lets you see what its masters were actually striving to achieve.",
    transfer: {
      setting: "when writing museum docent notes",
      prompt:
        "You volunteer as a student docent preparing talking points for an exhibition of traditional hand-built Japanese *raku* tea bowls featuring irregular crackle glazes and uneven hand-pinched rims. A visitor asks, 'Why didn't the potter use a fast electric wheel to make these bowls perfectly round and smooth?' Which docent response honors the tradition's own criteria?",
      choices: [
        "Explain that *raku* bowls embody *wabi-sabi*—hand-pinched irregularity celebrates tactile warmth and unrepeatable presence.",
        "Agree that uniform factory-thrown bowls show superior technical control and note these survive strictly as historical relics.",
        "Explain to gallery visitors that rotary potter's wheels were completely unknown across East Asia until modern factories.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare two tenth-grade research presentations on classical Islamic architectural tilework (*zellige* and *girih* geometric tiling). Presentation 1 examines proportional compass-and-straightedge geometry, mathematical symmetry, infinite spatial rhythm, and the non-figural contemplation of cosmic order using practitioner craft terminology; Presentation 2 complains that the tilework lacks realistic shaded portraits of people and concludes it is merely decorative wallpaper. Which presentation fulfills high-school global art inquiry?",
      choices: [
        "Presentation 2, because measuring every global art form against realistic portraiture upholds one consistent yardstick.",
        "Presentation 1, because it interprets the tilework through the geometric, proportional, and contemplative criteria of its makers.",
        "Neither presentation, because architectural ceramic tilework cannot be evaluated using formal aesthetic criteria.",
      ],
      correct: 1,
      rubric: {
        what: "researching an artistic tradition in depth and interpreting it accurately through its own practitioner-defined aesthetic criteria",
        notYet:
          "Evaluates a tradition solely through outside assumptions or stereotypes without identifying or applying concepts native to its makers.",
        partly:
          "Mentions authentic cultural terminology from the studied tradition, though applies those concepts only superficially or slips back into unrelated external criteria.",
        yes:
          "Researches an artistic tradition thoroughly from credible practitioner-grounded sources and interprets concrete artworks convincingly through that tradition's own aesthetic concepts.",
      },
    },
  },

  "aivo.art.10.sustain-craft-sessions": {
    materials:
      "multi-session project log, stay-wet acrylic palette or labeled glass pigment jars, tool/nib spec card, protective glassine cover sheet, and session-handoff checklist",
    teach:
      "Anyone can maintain clean craft during a focused forty-minute sprint; sustaining consistent line weight, mixed color matches, edge control, and surface cleanliness across five, eight, or twelve studio sessions requires deliberate systems. Without session-to-session continuity habits, artists return three days later with a slightly thicker pen nib, a subtly warmer remix of their sky gray, smudge marks from resting hands on dry graphite, or rushed sloppy background shortcuts during the final hour. Treating a long-term piece like a disciplined studio workflow—logging pigment recipes and nib grades, storing damp palettes properly, resting hands on clean barrier sheets, and auditing edge consistency before stopping each day—keeps Week 3 craft indistinguishable from Day 1.",
    guided: {
      prompt:
        "A sophomore is four sessions into a detailed 18-by-24-inch stippled ink architectural drawing. Comparing Day 1 (left spire) against Day 4 (right arch), the instructor notices the right arch uses heavier, sparser dots that look noticeably coarser and darker than the left spire. Which continuity system prevents this drift across long multi-session work?",
      choices: [
        "Tape opaque brown craft paper over the finished left spire so you never compare stipple density between days.",
        "Switch intentionally to broad ink washes on Day 5 so the coarse right arch merges into an abstract texture.",
        "Record exact nib size, warm up on a dot-density swatch matching Day 1, and audit adjoining zones under even light.",
      ],
      correct: 2,
      hint: "Look for a repeatable start-of-session calibration routine that locks tool grade and mark density across days.",
    },
    practice: {
      prompt:
        "Midway through a three-week acrylic portrait, your carefully mixed cool shadow tone dries out completely on an open paper plate over the weekend, and your Day 6 remix reads conspicuously greener across the cheekbone. What multi-session studio habit prevents both wasted paint and sudden color shifts?",
      choices: [
        "Store active mixes in sealed jars or a stay-wet palette paired with dried control chips and written pigment ratios.",
        "Discard the half-painted portrait canvas whenever a long weekend separates two studio work sessions.",
        "Complete every multi-layer portrait in one nonstop afternoon session without pausing to check dried values.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each multi-session craft breakdown to the preventive studio continuity habit that sustains uniform execution from start to finish.",
      pairs: [
        [
          "Graphite smudges and hand-oil shine clouding delicate early shading during Week 2",
          "Slide a clean glassine or scrap barrier sheet beneath the drawing hand",
        ],
        [
          "Lower half of a long painting looks hurried and coarse compared to carefully rendered focal zones",
          "Pace session milestones realistically and reserve dedicated edge-refinement time",
        ],
        [
          "Clay sculpture rim dries leather-hard while base remains soggy between classes",
          "Wrap evenly with damp paper towels and sealed plastic bags checked at start of each session",
        ],
        [
          "Custom muted background hue shifts warm between Tuesday and Friday sessions",
          "Log exact pigment ratios and store active batches in airtight labeled containers",
        ],
      ],
    },
    check: {
      prompt:
        "Why is ending every studio session with a three-minute 'handoff note' (recording exact active tool, next target area, and drying/storage status) a hallmark of sustained long-term craft?",
      choices: [
        "Closing handoff notes reduce total drying times dramatically so large oil works finish in half as many days.",
        "Logging stopping conditions removes guesswork later so you resume immediately at the exact prior calibration.",
        "Written studio logs automatically excuse coarse brush drift whenever an exhibition deadline arrives early.",
      ],
      correct: 1,
    },
    reteach:
      "Picture building a cedar strip canoe over six weekends: if you use one wood stain formula in Week 1 and eyeball a different mix in Week 5, the hull splits visibly in half. Long-term artworks behave the exact same way. Keep a tiny 'continuity kit' clipped right beside your piece—your exact tool numbers, sealed color jars or swatch card, a clean cover sheet to protect finished passages, and a two-line stopping note—so your hand steps right back into the exact rhythm of your last session without dropping craft.",
    transfer: {
      setting: "on a multi-week school mural team",
      prompt:
        "Four students take turns painting an intricate geometric botanical hallway mural across ten after-school sessions. How do you guarantee that Session 9 brushwork on the far right wall matches the crisp edge precision and muted terracotta-teal craft established in Session 2?",
      choices: [
        "Invite each afternoon crew to eyeball fresh custom terracotta mixes and brush widths to keep brushwork spontaneous.",
        "Have Session 9 painters complete the far wall freely from memory without inspecting earlier panels so cleanup starts early.",
        "Pre-mix sealed batch tubs, post dried control swatches and brush specs, and open each session with a continuity check.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Examine two six-session linocut reduction prints. Printmaker 1 logs exact registration jig pins, ink mixing weights, drying rack spacing, and carving gouge sizes across all four color passes, maintaining razor-sharp alignment and uniform ink coverage across every inch of the edition; Printmaker 2 prints Passes 1 and 2 crisply, then rushes Passes 3 and 4 without checking pin registration or ink tackiness, leaving muddy off-center shadows in the final edition. Which evaluation accurately identifies sustained craft?",
      choices: [
        "Printmaker 1 sustains craft through documented registration pins, ink controls, and uniform precision across passes.",
        "Printmaker 2 demonstrates equal long-term craft because crisp early passes prove initial alignment knowledge.",
        "Neither printmaker sustains craft because multi-block reduction prints must always be pulled in one afternoon.",
      ],
      correct: 0,
      rubric: {
        what: "sustaining consistent technical precision, color/tool continuity, and surface care across a demanding multi-session artwork",
        notYet:
          "Shows steep drops in craft, mismatched color/line calibration, or careless surface wear between early and later work sessions.",
        partly:
          "Maintains solid craft across most sessions, though subtle tool-weight shifts, color-remix drift, or rushed peripheral edges appear near completion.",
        yes:
          "Uses deliberate continuity habits—logged mixes/tools, surface protection, and paced refinement—to uphold uniform, demanding technical craft across every session.",
      },
    },
  },

  "aivo.art.10.vary-one-variable": {
    materials:
      "four to six uniform test panels or grid squares, studio variable-control log, consistent reference motif, and side-by-side critique display rail",
    teach:
      "When artists want to truly discover what one studio choice accomplishes—such as how paper texture changes watercolor blooms, how warm versus cool underpainting alters skin tones, or how lighting angle reshapes sculptural drama—they borrow the logic of a controlled scientific investigation. Changing four things simultaneously (different subject, different paper, different palette, AND different brush) makes it impossible to tell which choice caused the shift you admire. By holding every baseline condition constant and altering strictly ONE variable across a side-by-side matrix of small studies, you see with crystal-clear visual proof what that single decision contributes.",
    guided: {
      prompt:
        "A painter wants to test how the hue of a tinted acrylic underpainting affects the perceived mood of a sunlit yellow pear. Which experimental study setup isolates that single variable cleanly?",
      choices: [
        "Paint Study 1 as a pear on orange canvas in oil, Study 2 as a blue teacup on raw wood, and Study 3 as a pastel apple.",
        "Keep panel, pear contour, light, and final mixes identical, changing only the underpainting (sienna, blue, or white).",
        "Blend burnt sienna, ultramarine blue, and titanium white spontaneously across one large canvas until the pear pops.",
      ],
      correct: 1,
      hint: "Keep medium, motif, size, and lighting completely identical so only the underpainting color changes from panel to panel.",
    },
    practice: {
      prompt:
        "Review a student's four-card printmaking test meant to isolate how paper dampness affects ink richness: Card 1 uses dry smooth hot-press paper with heavy press pressure; Card 2 uses damp textured cold-press paper with light pressure; Card 3 uses wet rice paper with extra linseed oil mixed into the ink. Why can the student NOT draw a reliable conclusion about paper dampness from these cards?",
      choices: [
        "Three individual test cards represent too many separate proofs to compare accurately during studio critique.",
        "Paper moisture levels create zero physical difference in how relief printing ink transfers into cotton fibers.",
        "Altering paper grain, press pressure, and ink oil simultaneously confounds results so no single cause stands out.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Classify each studio study matrix according to whether it runs a clean single-variable art investigation or confounds multiple variables at once.",
      pairs: [
        [
          "Same portrait photograph lit at 0°, 45°, and 90° side light with identical camera exposure and backdrop",
          "Controlled single-variable study",
        ],
        [
          "Same stoneware test tile dipped in one glaze formula fired at Cone 4, Cone 6, and Cone 8",
          "Controlled single-variable study",
        ],
        [
          "Changing brush type, canvas size, color harmony, and subject all at once across three paintings",
          "Confounded multi-variable change",
        ],
        [
          "Switching ink brand, carving tool, and paper weight simultaneously while claiming to test ink drying time",
          "Confounded multi-variable change",
        ],
      ],
    },
    check: {
      prompt:
        "Once your four single-variable studies—for instance, testing rough cold-press, hot-press, toned gray, and smooth Bristol papers with identical charcoal strokes—dry and hang side by side, what final step completes the studio investigation?",
      choices: [
        "Compare all four under even light, log tonal range and grain differences, and select the best paper for the project.",
        "Discard the three test sheets you found less appealing so your studio notebook shows only one favorite surface.",
        "Layer different bright watercolor sketches over each charcoal panel afterward so the study board feels decorative.",
      ],
      correct: 0,
    },
    reteach:
      "Think of a controlled art study like tasting four cups of the exact same brewed coffee where Cup 1 gets zero cinnamon, Cup 2 gets a pinch, Cup 3 gets half a teaspoon, and Cup 4 gets a full spoon—if you also secretly changed one cup to orange juice and another to icy tea, you would never learn what cinnamon actually does. Holding subject, size, light, and tools steady while sliding just ONE studio dial across three or four side-by-side tiles gives you unmistakable proof you can reuse in every future project.",
    transfer: {
      setting: "in a digital animation lighting workshop",
      prompt:
        "You are lighting a 3D animated forest cabin scene and want to test strictly how key-light color temperature shifts emotional tone before locking the episode's look. Which studio render matrix isolates that single variable cleanly?",
      choices: [
        "Render three clips altering camera angle, character pose, fog thickness, and key-light temperature together in each.",
        "Output a single flat neutral gray render and write a paragraph imagining how warmer or cooler lights might read.",
        "Lock lens, framing, fog, and shadows across three renders, shifting strictly key light (3000K, 5500K, and 8500K).",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Evaluate two sophomores running studio investigations into watercolor edge control. Study Set A paints four identical spheres on matching 140-lb cold-press paper using identical cobalt blue wash ratios, varying strictly paper moisture at application (bone-dry, damp sheen, flooded wet, misted spritz) and labeling observable edge spreads beside each tile; Study Set B paints a dry cactus, a wet ocean wave, a damp sunset, and a misted flower on four different paper scraps without noting ratios. Whose set exemplifies a controlled art investigation?",
      choices: [
        "Study Set B, because illustrating four varied natural scenes keeps the side-by-side studio board far more engaging.",
        "Study Set A, because holding subject, paper, and mix constant isolates moisture cleanly to yield usable edge data.",
        "Neither set, because creative studio painting relies strictly on intuition rather than controlled variable tests.",
      ],
      correct: 1,
      rubric: {
        what: "designing and executing controlled side-by-side art studies that change one variable at a time and analyzing observable outcomes",
        notYet:
          "Changes multiple artistic variables simultaneously or makes uncompared trials so cause-and-effect relationships cannot be identified.",
        partly:
          "Holds most baseline conditions steady across small studies to test one choice, though a stray secondary change or thin comparative notes limit precision.",
        yes:
          "Isolates a single artistic variable across controlled side-by-side studies with consistent baselines and documents clear visual conclusions applicable to future work.",
      },
    },
  },

  "aivo.art.10.verify-three-reads": {
    materials:
      "finished or draft composition/poster, numbered sticky dots (1, 2, 3), fresh peer viewer feedback log, value-contrast squint checklist, and revision tracing overlay",
    teach:
      "Visual hierarchy is the intentional choreography of attention: guiding a viewer's eye cleanly to a Primary Read (1st stop), then along an effortless path to a Secondary Read (2nd stop), and finally to supporting Tertiary Details (3rd stop). Artists build this three-step sequence using calibrated contrasts of scale, luminance, saturation, edge sharpness, and directional sightlines—yet because makers already know where they want viewers to look, makers are poor judges of their own hierarchy. Running a quick viewer verification test—asking a fresh observer on an initial glance to point to where their eye landed first, second, and third without coaching—exposes immediately whether planned hierarchy actually holds in real eyes.",
    guided: {
      prompt:
        "You designed an environmental exhibition poster intending viewers to read (1) the stark silhouette of a melting glacier first, (2) the bold exhibition title second, and (3) the small gallery date block third. When you test the poster with three fresh viewers on an opening glance, all three report looking first at a bright neon-yellow sponsor logo stuck in the lower-right corner. What does this viewer test diagnose?",
      choices: [
        "The neon-yellow logo's intense chroma hijacks Read 1 from the glacier, signaling it must be muted to tertiary weight.",
        "The three peer viewers misread poster layout conventions since trained eyes should start strictly at the upper-left corner.",
        "Monochrome glacier silhouettes can never serve as a reliable Primary Read unless outlined in bright neon-yellow ink.",
      ],
      correct: 0,
      hint: "Compare your planned 1-2-3 hierarchy against what actually captured fresh viewers' eyes first—and ask which visual contrast pulled them off path.",
    },
    practice: {
      prompt:
        "During a three-read verification test of your charcoal narrative illustration, you hand the print to a classmate and say beforehand: 'Look at the glowing lantern first, then follow the staircase down to the cat, then notice the open letter—did you see that?' Why does giving those instructions invalidate your viewer verification?",
      choices: [
        "High-school peers cannot assess visual hierarchy reliably unless they have studied academic oil painting for years.",
        "Valid visual-hierarchy verification requires surveying at least fifty observers before clear reading paths appear.",
        "Coaching the planned order primes the viewer's gaze, hiding where unprompted eyes naturally land first, second, third.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each planned visual-hierarchy tier in a poster or narrative painting to the visual weight calibrated to sustain that read.",
      pairs: [
        [
          "Largest scale, sharpest value/edge contrast, and converging directional sightlines",
          "Primary Read (1st stop)",
        ],
        [
          "Moderate scale and contrast positioned along the natural exit trajectory from the focal anchor",
          "Secondary Read (2nd stop)",
        ],
        [
          "Quiet low-contrast supporting textures, fine dates, or atmospheric context explored last",
          "Tertiary Read (3rd stop)",
        ],
        [
          "Unintended neon accent or razor-sharp bright corner distracting attention away from the focal anchor",
          "Hierarchy leak requiring revision",
        ],
      ],
    },
    check: {
      prompt:
        "You verify your landscape painting with two fresh viewers: both lock onto your intended Primary Read (a sunlit red barn) immediately, yet both report their eyes bounce straight off the right edge of the canvas afterward instead of discovering your intended Secondary Read (a winding creek on the left). What targeted compositional adjustment repairs the transition from Read 1 to Read 2?",
      choices: [
        "Remove the sunlit red barn altogether so viewers have no competing anchor and begin immediately on the creek.",
        "Quiet right-edge contrast to stop the visual exit, and angle fence rails leftward from the barn toward the creek.",
        "Paint bright crimson wildflowers along the far right margin so viewers' eyes carry stronger rightward momentum.",
      ],
      correct: 1,
    },
    reteach:
      "Designing a three-step viewing hierarchy is like laying garden stepping-stones across a pond: Stone 1 should be huge and brightly lit right in front of the gate, Stone 2 slightly smaller right where a natural step leads next, and Stone 3 a quiet resting spot beyond. Because you built the pond yourself, you always walk straight across without looking—so invite two fresh visitors who have never seen the piece, show it without giving a single hint, and ask simply: 'Where did your eye go first, second, and third?' Wherever their footsteps diverge from your blueprint, adjust contrast, scale, or sightlines until real eyes follow your choreography effortlessly.",
    transfer: {
      setting: "for a community health infographic",
      prompt:
        "Your graphic-design team creates an illustrated bus-stop infographic showing (1) an unmistakable visual icon for heat-wave hydration stations first, (2) the bold nearest-location headline second, and (3) municipal transit hours third. How do you verify and refine that three-read sequence before printing 200 posters?",
      choices: [
        "Test an uncoached mockup at bus-stop distance with fresh viewers, log their 1-2-3 gaze, and tone down competing badges.",
        "Ask the teammates who built the layout to vote on whether every heading size looks balanced from their desk monitors.",
        "Set the hydration icon, location headline, and transit hours at identical bold scale so every fact demands equal focus.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare two sophomores testing three-read hierarchy on a narrative mixed-media painting of a rooftop astronomer. Student 1 writes a planned 1-2-3 map (telescope glint → silhouetted astronomer → distant city skyline), collects uncoached 1-2-3 eye-path reports from two fresh peers revealing the overly bright skyline stole Read 1, glazes the skyline darker to quiet its contrast, and re-tests to confirm the intended sequence holds; Student 2 assumes their favorite brushstroke is Read 1 without asking any outside viewer. Which evaluation accurately identifies verified visual hierarchy?",
      choices: [
        "Student 2's approach is stronger because a maker's personal focus reliably predicts how fresh viewers scan a canvas.",
        "Neither approach verifies hierarchy because viewer eye movement across artworks is random and immune to value cues.",
        "Student 1 models hierarchy verification—planning three reads, testing uncoached peers, and tuning contrast to match.",
      ],
      correct: 2,
      rubric: {
        what: "designing a three-step visual hierarchy, testing actual eye path with an uncoached viewer, and refining mismatches between planned and observed reads",
        notYet:
          "Assigns equal visual weight across competing zones or skips uncoached viewer testing, leaving planned hierarchy unverified.",
        partly:
          "Plans a three-step hierarchy and gathers a viewer's initial glance feedback, though makes minimal targeted contrast or sightline revisions when reads diverge.",
        yes:
          "Designs a clear primary-secondary-tertiary hierarchy, tests actual first-second-third eye path with uncoached viewers, and adjusts contrast or directional cues until observed viewing aligns with intent.",
      },
    },
  },
};
