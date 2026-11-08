/** PreK observation protocols — geography (k12w5-prek-geography). School spaces and consented photos; indicating a direction counts fully for children who do not move independently. */
export const protocols = {
  "choose-place-activity": {
    easier: { prompt: "Two very different place pictures (kitchen, playground). Ask 'where do we swing?' and wait.", exemplar: "Points to or looks at the playground.", criteria: ["Independent: 3 of 4 correct with no cue.", "Prompted: correct after the adult mimes the activity.", "Eye gaze counts as pointing."] },
    on_level: { prompt: "Two place pictures. Ask 'where do we cook / sleep / swing?' and wait; four questions.", exemplar: "The matching place indicated on most questions.", criteria: ["Independent: 3 of 4 correct with no cue.", "Prompted: after a mime.", "School-type spaces are used so no home arrangement is assumed."] },
    harder: { prompt: "Three place pictures including two indoor rooms. Ask four activity questions.", exemplar: "The right place among three.", criteria: ["Independent: 3 of 4 correct with no cue.", "Prompted: after a mime.", "Three places is the difficulty."] },
  },
  "follow-picture-path": {
    easier: { prompt: "A strip of two photos of room spots in order, the toy hidden at the second. Say 'follow the pictures'.", exemplar: "Visits both spots and finds the toy.", criteria: ["Independent: both spots in order from the strip alone.", "Prompted: after the adult points to the next photo.", "Pointing the way for a partner counts fully."] },
    on_level: { prompt: "A strip of three photos of room spots in order, the toy hidden at the last. Say 'follow the pictures'.", exemplar: "All three spots visited in order; toy found.", criteria: ["Independent: all three in order from the strip alone.", "Prompted: after a point to the next photo.", "Adult walking alongside is partner-assisted."] },
    harder: { prompt: "A strip of three photos of spots in a different room (the hall). Say 'follow the pictures'.", exemplar: "A path followed in a less familiar space.", criteria: ["Independent: all three in order from the strip alone.", "Prompted: after a point to the next photo.", "The less familiar space is the difficulty."] },
  },
  "go-to-shown-spot": {
    easier: { prompt: "Show a photo of a nearby classroom spot (the rug, two metres away) and wait.", exemplar: "Moves to it or points toward it.", criteria: ["Independent: 3 of 4 spots reached or indicated from the picture alone.", "Prompted: after the adult points toward the spot.", "Indicating the direction counts fully."] },
    on_level: { prompt: "Show a photo or symbol of a classroom spot (rug, door, sink) and wait; four spots.", exemplar: "Reaches or indicates the spot on most trials.", criteria: ["Independent: 3 of 4 reached or indicated from the picture alone.", "Prompted: after a point toward the spot.", "Adult accompanying with a hand is partner-assisted."] },
    harder: { prompt: "Show a symbol (not a photo) of a spot out of the line of sight (the coat hooks round the corner).", exemplar: "Goes to or indicates a spot not in view.", criteria: ["Independent: 3 of 4 reached or indicated from the symbol alone.", "Prompted: after a point.", "A symbol and an out-of-sight spot are the difficulty."] },
  },
  "match-helper-workplace": {
    easier: { prompt: "Two helper photos (firefighter, teacher) and two workplace pictures (fire station, school). Say 'where do they work?'.", exemplar: "Both helpers on their workplace.", criteria: ["Independent: both matched with no cue.", "Prompted: after the adult names what the helper does.", "Hand guided to the match is partner-assisted."] },
    on_level: { prompt: "Three helper figures or photos and three workplace pictures. Say 'where do they work?'.", exemplar: "All three matched.", criteria: ["Independent: all three matched with no cue.", "Prompted: after each helper's job is named.", "Pointing for a partner to place counts."] },
    harder: { prompt: "Three helpers, three workplaces and one distractor workplace (a playground). Say 'where do they work?'.", exemplar: "Three matched, the distractor aside.", criteria: ["Independent: all three matched with the distractor aside, no cue.", "Prompted: after a job is named.", "The distractor is the difficulty."] },
  },
  "match-photo-place": {
    easier: { prompt: "Hand a photo of the block corner while standing near it. Say 'where is this?'.", exemplar: "Carries the photo there or points from photo to area.", criteria: ["Independent: 3 of 4 photos matched with no cue.", "Prompted: after the adult names one object in both the photo and the area.", "Adult carrying while the child points the way is partner-assisted."] },
    on_level: { prompt: "Hand a photo of a classroom area (block corner, book nook, art table) from across the room. Say 'where is this?'; four photos.", exemplar: "The photo carried to or pointed toward its area.", criteria: ["Independent: 3 of 4 matched with no cue.", "Prompted: after a shared object is named.", "Pointing from the photo to the area counts."] },
    harder: { prompt: "Hand a close-up photo of a detail (the sink tap, the book nook cushion). Say 'where is this?'.", exemplar: "The area found from a detail.", criteria: ["Independent: 3 of 4 matched with no cue.", "Prompted: after a shared object is named.", "Close-up detail is the difficulty."] },
  },
  "pair-people-places": {
    easier: { prompt: "Two consented photos (the teacher, the office clerk) and two place pictures (classroom, office). Say 'where do we see them?'.", exemplar: "Both people on their place.", criteria: ["Independent: both placed with no cue.", "Prompted: after the adult names the person.", "Record not observed when photos are unavailable."] },
    on_level: { prompt: "Four consented photos of classmates and staff and place pictures (classroom, office, home where offered). Say 'where do we see them?'.", exemplar: "Most people beside the place they are usually seen.", criteria: ["Independent: 3 of 4 pairs placed with no cue.", "Prompted: after the person is named.", "Family photos only where the family has offered them."] },
    harder: { prompt: "Four photos including a staff member seen in two places (the cook, also at the gate). Say 'where do we see them most?'.", exemplar: "The usual place chosen for each person.", criteria: ["Independent: 3 of 4 pairs placed with no cue.", "Prompted: after the person is named.", "A person seen in two places is the difficulty."] },
  },
  "pick-best-spot": {
    easier: { prompt: "Two spot pictures (a sunny window, a dark cupboard). Ask 'where should the plant go?'.", exemplar: "Points to or looks at the sunny window.", criteria: ["Independent: correct on 2 of 3 choices with no cue.", "Prompted: correct after the adult names what the thing needs ('plants need light').", "Eye gaze counts."] },
    on_level: { prompt: "Two spot pictures for a plant, then two for reading (quiet corner, busy doorway). Ask where each should go; three choices.", exemplar: "The better spot chosen on most.", criteria: ["Independent: correct on 2 of 3 choices with no cue.", "Prompted: after the need is named.", "Reasons are not required."] },
    harder: { prompt: "Three spot pictures including one partly good (a window with a curtain). Ask where the plant should go.", exemplar: "The best of three chosen.", criteria: ["Independent: correct on 2 of 3 choices with no cue.", "Prompted: after the need is named.", "Three spots is the difficulty."] },
  },
  "pick-job-props": {
    easier: { prompt: "Two props (toy stethoscope, toy fire helmet). Say 'doctor' and wait.", exemplar: "Picks or points to the stethoscope.", criteria: ["Independent: 2 of 2 props chosen correctly with no cue.", "Prompted: correct after the adult mimes the job.", "Acting out is participation."] },
    on_level: { prompt: "Three props (stethoscope, hose or helmet, chalk or pointer). Name each job in turn and wait.", exemplar: "The matching prop for each job.", criteria: ["Independent: 3 of 3 correct with no cue.", "Prompted: after a mime.", "Acting out is encouraged, not required."] },
    harder: { prompt: "Four props including two for similar jobs (stethoscope, bandage roll). Name four jobs.", exemplar: "Props chosen among similar ones.", criteria: ["Independent: 3 of 4 correct with no cue.", "Prompted: after a mime.", "Similar props are the difficulty."] },
  },
  "pick-weather-gear": {
    easier: { prompt: "After looking outside on an obviously rainy or sunny day, offer two gear cards (umbrella, sun hat).", exemplar: "Picks the card that fits.", criteria: ["Independent: correct on 3 of 4 days with no cue.", "Prompted: correct after the adult names the weather first.", "Real items may replace cards."] },
    on_level: { prompt: "After looking outside, offer three gear cards (umbrella, sun hat, warm coat); four days.", exemplar: "The fitting card on most days.", criteria: ["Independent: correct on 3 of 4 days with no cue.", "Prompted: after the weather is named.", "Recorded only when the weather is unambiguous."] },
    harder: { prompt: "Offer three gear cards before looking outside, then let the child check the window.", exemplar: "Checks the weather, then picks.", criteria: ["Independent: checks and picks correctly on 3 of 4 days with no cue.", "Prompted: after the weather is named.", "Checking first is the difficulty."] },
  },
  "place-animal-habitat": {
    easier: { prompt: "A mat with water and grass, two figures (fish, cow). Say 'where does it live?'.", exemplar: "Fish on water, cow on grass.", criteria: ["Independent: both placed correctly with no cue.", "Prompted: placed after the adult says what the animal does ('the fish swims').", "Hand guided to the place is partner-assisted."] },
    on_level: { prompt: "A mat with water, a tree and grass; three figures (fish, bird, cow). Say 'where does it live?'.", exemplar: "All three on their part.", criteria: ["Independent: all three correct with no cue.", "Prompted: after the animal's action is named.", "Directing a partner to place counts."] },
    harder: { prompt: "A mat with water, tree, grass and a cave; four figures including a bear. Say 'where does it live?'.", exemplar: "Four placed on four habitats.", criteria: ["Independent: 4 of 4 correct with no cue.", "Prompted: after the action is named.", "Four habitats is the difficulty."] },
  },
  "place-object-position": {
    easier: { prompt: "A toy and a container. Say 'in' with a gesture and picture, then 'on' the same way.", exemplar: "Toy in, then on.", criteria: ["Independent: both correct from word plus cue with no physical help.", "Prompted: correct after the adult models with a second toy.", "Hand-under-hand is partner-assisted."] },
    on_level: { prompt: "A toy and a container. Say 'on', 'under', 'in' each with a gesture or picture cue.", exemplar: "All three positions correct.", criteria: ["Independent: all three correct from word plus cue with no physical help.", "Prompted: after a second-toy model.", "Directing a partner counts."] },
    harder: { prompt: "A toy and a container. Say 'on', 'under', 'in', 'beside' each with a gesture.", exemplar: "Four positions including 'beside'.", criteria: ["Independent: 4 of 4 correct from word plus cue.", "Prompted: after a second-toy model.", "The fourth position is the difficulty."] },
  },
  "show-story-places": {
    easier: { prompt: "After a familiar two-place story (home, park), offer two event pictures and a scene board. Say 'where did it happen?'.", exemplar: "Both events on the right place.", criteria: ["Independent: both placed with no cue.", "Prompted: placed after the adult re-reads the page with the event.", "Pointing to the place for a partner counts."] },
    on_level: { prompt: "After a familiar story set in two or three places, offer three event pictures and a scene board. Say 'where did it happen?'.", exemplar: "All three events on their place.", criteria: ["Independent: all three placed with no cue.", "Prompted: after the page is re-read.", "Order is not scored."] },
    harder: { prompt: "After a story heard once that day, offer three event pictures and the board.", exemplar: "Events placed for a newer story.", criteria: ["Independent: all three placed with no cue.", "Prompted: after the page is re-read.", "The newer story is the difficulty."] },
  },
  "show-todays-weather": {
    easier: { prompt: "After looking out of the window on an obviously sunny or rainy day, offer two weather cards.", exemplar: "Picks the matching card.", criteria: ["Independent: correct on 3 of 4 days with no cue.", "Prompted: correct after the adult names one thing they can see ('wet ground').", "Recorded only when the weather is unambiguous."] },
    on_level: { prompt: "After looking outside, offer three weather cards; four days.", exemplar: "The matching card on most days.", criteria: ["Independent: correct on 3 of 4 days with no cue.", "Prompted: after one visible thing is named.", "Eye gaze or AAC count."] },
    harder: { prompt: "After looking outside, offer four weather cards including cloudy and windy; four days.", exemplar: "Cloudy or windy chosen when that is the day.", criteria: ["Independent: correct on 3 of 4 days with no cue.", "Prompted: after one visible thing is named.", "Four cards is the difficulty."] },
  },
  "sort-place-photos": {
    easier: { prompt: "Four photos (two school, two park) and two labelled mats. Say 'sort them'.", exemplar: "All four on the right mat.", criteria: ["Independent: all four sorted with no cue.", "Prompted: sorted after the adult names one object in a photo.", "Stock or school images so no family home is required."] },
    on_level: { prompt: "Six photos (two each of a home-type space, school and park) and three labelled mats. Say 'sort them'.", exemplar: "All six on the right mats.", criteria: ["Independent: all six sorted with no cue.", "Prompted: after one object in a photo is named.", "Hand guided to the mat is partner-assisted."] },
    harder: { prompt: "Eight photos including two of a shop, and four labelled mats. Say 'sort them'.", exemplar: "Eight photos across four mats.", criteria: ["Independent: all eight sorted with no cue.", "Prompted: after one object is named.", "A fourth place type is the difficulty."] },
  },
  "sort-trash-recycle": {
    easier: { prompt: "Two clean items (a paper scrap, a food wrapper) and two labelled bins. Say 'which bin?'.", exemplar: "Both items in the right bin.", criteria: ["Independent: both correct with no cue.", "Prompted: correct after the adult holds the item beside each label.", "All items are clean and safe."] },
    on_level: { prompt: "Four clean items (paper, plastic bottle, wrapper, used tissue) and two labelled bins. Say 'which bin?'.", exemplar: "All four correct.", criteria: ["Independent: all four correct with no cue.", "Prompted: after the item is held beside each label.", "Hand guided to the bin is partner-assisted."] },
    harder: { prompt: "Six clean items including a cardboard box and a banana peel, with a third compost bin. Say 'which bin?'.", exemplar: "Six items across three bins.", criteria: ["Independent: 5 of 6 correct with no cue.", "Prompted: after the item is held beside each label.", "The third bin is the difficulty."] },
  },
  "sort-weather-pictures": {
    easier: { prompt: "Four pictures (two sunny, two rainy) and two marked mats. Say 'sort them'.", exemplar: "All four on the right mat.", criteria: ["Independent: all four correct with no cue.", "Prompted: correct after the adult points to the sky in one picture.", "Hand guided to the mat is partner-assisted."] },
    on_level: { prompt: "Six pictures (three sunny, three rainy) and mats marked with a sun and a raindrop. Say 'sort them'.", exemplar: "All six sorted.", criteria: ["Independent: all six correct with no cue.", "Prompted: after a point to the sky in one picture.", "Order is not scored."] },
    harder: { prompt: "Six pictures where some sunny scenes include puddles or umbrellas carried closed. Say 'sort them'.", exemplar: "Sorted by the sky, not by the objects.", criteria: ["Independent: all six correct with no cue.", "Prompted: after a point to the sky.", "Misleading details are the difficulty."] },
  },
  "touch-room-features": {
    easier: { prompt: "In the classroom, name a feature the child is facing (door) and wait; five features over the session.", exemplar: "Points to, looks at or touches it.", criteria: ["Independent: 4 of 5 located with no gesture from the adult.", "Prompted: located after the adult turns the child's body toward the right wall.", "Eye gaze counts as pointing."] },
    on_level: { prompt: "In the classroom, name features (door, window, light, sink) in any direction and wait.", exemplar: "Features located around the room.", criteria: ["Independent: 4 of 5 located with no gesture.", "Prompted: after being turned toward the right wall.", "Any feature the child can see counts."] },
    harder: { prompt: "In a less familiar room (the hall), name features and wait.", exemplar: "Features located in a new room.", criteria: ["Independent: 4 of 5 located with no gesture.", "Prompted: after being turned toward the wall.", "The new room is the difficulty (transfer)."] },
  },
  "water-class-plant": {
    easier: { prompt: "Show the watering-can care card with the small can already in the child's hands, beside the plant.", exemplar: "Pours at the soil and stops when wet.", criteria: ["Independent: pours at the soil after the card with no cue.", "Prompted: pours after the adult points to the soil.", "Directing a partner counts as independent direction."] },
    on_level: { prompt: "Show the care card with the small watering can on the shelf and the plant on the table.", exemplar: "Picks up the can, pours at the soil, stops when wet.", criteria: ["Independent: pours at the soil after seeing the card, no cue.", "Prompted: after a point to the soil.", "Hand-under-hand pouring is partner-assisted."] },
    harder: { prompt: "Show the care card when two plants are present, one with a 'watered' marker already on it.", exemplar: "Waters the unmarked plant only.", criteria: ["Independent: waters the right plant after the card, no cue.", "Prompted: after a point to the soil.", "Choosing the plant is the difficulty."] },
  },
};
