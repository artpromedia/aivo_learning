/**
 * K lesson sources — physical education and health (k12w2-physical-education-k-8, Vigor).
 * Authored per skill against the catalogue evidence statements; see README.md.
 * Every movement task names a seated or supported way to take part.
 */
export const lessons = {
  "aivo.physical-education.k.belly-breaths-cue": {
    materials: "the balloon belly-breath card with three circles and a small stuffed bear",
    teach:
      "Sometimes our body wants a pause, and a picture can help. Look at this balloon card. It shows a belly with a balloon inside and three circles along the bottom. Put one hand flat on your belly, or rest the stuffed bear on your lap or tummy. Breathe in slow through your nose and feel your belly grow round like the balloon filling. Breathe out slow through your mouth and feel it go small. That is one breath, so I trace one circle with my finger. I do it three times, one circle each, gentle and slow. If a breath ever feels uncomfortable or makes you dizzy, you stop and rest, and that is always okay. You can do this lying down, sitting in a chair, or with a grown-up tracing the circles while you breathe.",
    guided: {
      prompt: "Here is the balloon card with three circles. We did one slow breath together and traced the first circle. What do we do next?",
      choices: ["Trace the second circle while breathing in slow and out slow", "Trace all three circles at once without breathing", "Put the card away, because one breath is enough for three"],
      correct: 0,
      hint: "Count the circles you have touched. One is done, so how many are left to breathe?",
    },
    practice: {
      prompt: "You are on your second belly breath and it starts to feel uncomfortable and tight. What is the safe thing to do with the card?",
      choices: ["Keep going until all three circles are traced no matter what", "Stop, rest, and tell a grown-up it felt uncomfortable", "Hold your breath until the card is finished"],
      correct: 1,
    },
    sort: {
      prompt: "Match each part of the balloon breathing card to what your belly or your finger does.",
      pairs: [
        ["Big round balloon picture", "Belly grows while breathing in"],
        ["Small flat balloon picture", "Belly gets small while breathing out"],
        ["One circle traced", "One slow breath finished"],
        ["Red hand in the corner", "Stop if it feels uncomfortable"],
      ],
    },
    check: {
      prompt: "Mia wants a pause before story time, so she picks up the balloon card. Which picture shows Mia using the card the way we learned?",
      choices: ["Mia waving the card like a fan to cool her face", "Mia blowing hard on the card to make it flutter", "Mia tracing one circle for each slow breath, hand on her belly, three times"],
      correct: 2,
    },
    reteach:
      "Let's let the bear do the showing. Lie back on the mat or lean back in your chair, and we set the stuffed bear on your tummy or your lap. Breathe in slow and watch: the bear rides up. Breathe out slow and watch: the bear rides down. That was one bear ride, so I touch the first circle on the card. If reaching the card is hard, I will trace the circle while you breathe. Bear up, bear down, second circle. Bear up, bear down, third circle. If anything feels funny, we stop and just hold the bear. Now you try one bear ride and tap the circle.",
    transfer: {
      setting: "in the bus line",
      prompt: "In the line for the bus there is no card, only a grown-up drawing three slow circles in the air with a finger. How can you use that cue for your pause?",
      choices: ["Take one slow belly breath for each circle the finger draws, and stop if it feels uncomfortable", "Draw a different picture in the air instead", "Breathe in three times in a row without breathing out"],
      correct: 0,
    },
    show: {
      prompt: "Use the balloon card to do your three gentle belly breaths while a grown-up watches. Which picture shows one breath done the way the card shows?",
      choices: ["The balloon drawn tiny with no breathing yet", "The belly went round and then small, and one circle got traced", "All three circles traced before any breath was taken"],
      correct: 1,
      rubric: {
        what: "matched the balloon cue to three comfortable belly breaths or traced the three-circle sequence, stopping if uncomfortable",
        notYet: "Holds or looks at the card, but the breaths and the circles do not go together, or no slow breath is tried.",
        partly: "Traces a circle for each breath when the adult counts aloud or points to the next circle.",
        yes: "Traces one circle per slow, comfortable breath for all three on their own, and stops or signals if a breath feels uncomfortable.",
      },
    },
  },
  "aivo.physical-education.k.buckle-helmet-first": {
    materials: "a bike helmet, a big doll, the helmet-check card and a pretend ride (trike, scooter or chair)",
    teach:
      "Before anything with wheels rolls, we do a helmet check. Look at the helmet-check card: it has three pictures. First, the helmet sits flat on top of the head, two fingers above the eyebrows, not tipped back. Second, the straps make a V shape under each ear. Third, the buckle clicks shut under the chin and one finger fits between the strap and the chin. I pick the bike helmet for the trike, not a winter hat or a cap. I put it on, touch the top, touch the V, click the buckle. If the buckle is too tricky for my fingers, I point to my chin and say help, and a grown-up clicks it. If you ride in a chair or on a lap, you can do the same check on your own head for a pretend ride, or on the big doll.",
    guided: {
      prompt: "The helmet is on, but it has tipped way back and your whole forehead is bare. What does the helmet-check card tell us to do?",
      choices: ["Leave it, because the back of the head is what matters", "Pull it forward so it sits flat, two fingers above the eyebrows", "Take it off and ride without it"],
      correct: 1,
      hint: "Put two fingers above your eyebrows. Does the front of the helmet touch your fingers?",
    },
    practice: {
      prompt: "You are getting ready for the scooter. On the table are a bike helmet, a woolly winter hat, and a baseball cap. Which one matches the ride?",
      choices: ["The woolly winter hat", "The baseball cap", "The bike helmet"],
      correct: 2,
    },
    sort: {
      prompt: "Match each step of the helmet check to what it should look like when it is done right.",
      pairs: [
        ["Helmet on the head", "Flat, two fingers above the eyebrows"],
        ["Straps by the ears", "A V shape under each ear"],
        ["Buckle under the chin", "Clicked shut with one finger of room"],
        ["Buckle too tricky", "Point to it and ask a grown-up"],
      ],
    },
    check: {
      prompt: "Jonah's helmet is flat on his head and the straps make a V, but the buckle will not click for his fingers. What is the safe move before he rolls?",
      choices: ["Ride with the buckle hanging open", "Show the grown-up the buckle and ask for help clicking it", "Tie the two straps in a knot by himself"],
      correct: 1,
    },
    reteach:
      "Let's practice on the big doll first, with our hands. Say it with me: top, ears, chin. Top: set the helmet flat on the doll's head and lay two fingers above the doll's eyebrows. Ears: run your finger along each strap and make the V under the ear. Chin: hold the two buckle pieces and push until you hear the click, then slide one finger under. If the click is hard, say help and I will press with you. Now the doll is ready to ride. If holding the helmet is tricky for you, you point to each step on the card and I will do the hands. Now you try the top step on the doll.",
    transfer: {
      setting: "at the trike track",
      prompt: "At the trike track a friend hands you a helmet that wobbles and slides down over your eyes when you nod. What does the helmet check say about it?",
      choices: ["It fits, because it covers the eyes", "Ride anyway and hold it with one hand", "It does not fit yet, so ask the grown-up to fix the straps before riding"],
      correct: 2,
    },
    show: {
      prompt: "Pick the helmet for the ride, put it on your head or the doll's, and do the whole check before the pretend ride. Which picture shows a helmet that is ready?",
      choices: ["Flat on the head, straps in a V, buckle clicked under the chin", "Tipped back with the buckle hanging open", "Sitting on the handlebars of the trike"],
      correct: 0,
      rubric: {
        what: "matched the helmet to the ride, checked the fit with an adult, and fastened the buckle or showed where help was needed",
        notYet: "Puts the helmet on or near the head without checking the top, straps or buckle, and starts the ride anyway.",
        partly: "Checks the fit when the adult names each step and fastens or asks for help with the buckle after a reminder.",
        yes: "Picks the helmet, checks the flat fit and straps with the adult, and clicks the buckle or points to it for help before rolling, with no prompting.",
      },
    },
  },
  "aivo.physical-education.k.choose-water-play": {
    materials: "three drink picture cards (water cup, soda can, juice box) and the water-station sign with the tap picture",
    teach:
      "When we move a lot, our body gets warm, our cheeks get pink, and our mouth feels dry. That is our body asking for a drink. The best drink after moving is water. Look at this water card: a clear cup with blue drops, no sugar inside. Look at the water-station sign: it has the same blue drops and a tap. When our game pauses, I pick the water card or I go to the sign where the water is. Soda and juice are sweet treats, not the drink for our moving pause. If you drink with a straw, a lidded cup, or a grown-up holds the cup for you, water is still the pick, and you can point to the card or the sign to show where you will get it.",
    guided: {
      prompt: "We just finished the bean bag game and everyone is warm. Here are three drink cards: a cup of water, a soda can, and a juice box. Which card do we pick for our pause?",
      choices: ["The soda can", "The cup of water", "The juice box"],
      correct: 1,
      hint: "Which drink has the clear blue drops and no sugar in it?",
    },
    practice: {
      prompt: "Look at this picture: children have been jumping and rolling around the gym and now they are sitting down to rest. Point to where they should go for a drink.",
      choices: ["The water station with the tap sign", "The snack basket full of cookies", "The bin of balls by the wall"],
      correct: 0,
    },
    sort: {
      prompt: "Match each picture to what it is for when our movement game pauses.",
      pairs: [
        ["Water-station sign with the tap", "Where to get our drink"],
        ["Clear cup with blue drops", "The drink to pick"],
        ["Soda can", "Not for our moving pause"],
        ["Juice box", "Not for our moving pause"],
      ],
    },
    check: {
      prompt: "After rolling around the cone path your face is warm and your mouth is dry. Which drink card do you tap for your pause?",
      choices: ["The soda can", "The chocolate milk carton", "The cup of water"],
      correct: 2,
    },
    reteach:
      "Let's listen to our body first. Touch your forehead. Warm? Touch your lips. Dry? Your body is saying water, please. Now hold the water card up next to the water-station sign. Same blue drops, same clear water. They are a pair. Let's put the water card right on top of the sign so we remember they go together. Now look at the soda can and the juice box. Those are sweet treat drinks, so we slide them away to the side. Water stays. Now you point to the place in our room where you would get water.",
    transfer: {
      setting: "at the park picnic",
      prompt: "At the park, after the running and rolling game, the picnic blanket has a bottle of water, a bottle of orange soda, and a juice pouch. Which one do you pick for your drink after moving?",
      choices: ["The orange soda", "The bottle of water", "The juice pouch"],
      correct: 1,
    },
    show: {
      prompt: "We finished the movement song and it is pause time. Show a grown-up where you will get water: pick the card or go to the station. Which choice shows the water pick?",
      choices: ["Tapping the water card or heading to the water station", "Tapping the soda card", "Going to the toy shelf"],
      correct: 0,
      rubric: {
        what: "selected water from the picture choices or chose the water station after movement",
        notYet: "Picks a sugary drink card, or does not choose any drink or station when the pause comes.",
        partly: "Points to water after the adult asks which drink has no sugar or holds up the station sign.",
        yes: "Taps the water card or goes to the water station on their own when the game pauses.",
      },
    },
  },
  "aivo.physical-education.k.feel-fast-heartbeat": {
    materials: "a small hand drum, two heartbeat cards (slow drops far apart, quick drops close together) and a hand-on-chest picture",
    teach:
      "Your heart is a muscle inside your chest, and it beats like a little drum. Listen: when we sit still, I tap the drum slow, thump... thump... thump. That is a resting heart, like the card with drops far apart. Now I do big arm circles, or march, or push my wheels around the spot. Afterward I put my hand flat on my chest, or two fingers on the side of my neck, and I feel thump-thump-thump close together. That is a quick heart, like the card with drops close together. If you cannot feel your own heart, you can rest your hand on a grown-up's chest after we both move, or watch me tap the drum to match. Then you pick the card that fits what you felt.",
    guided: {
      prompt: "You just did ten big arm circles and now your hand is flat on your chest. The grown-up taps the drum quick: tap-tap-tap-tap. Which heartbeat card matches?",
      choices: ["The card with slow drops far apart", "The card with quick drops close together", "The card with no drops at all"],
      correct: 1,
      hint: "Is the drum tapping slow or quick? Find the card whose drops are close together.",
    },
    practice: {
      prompt: "Before the game you sat quietly on your spot and felt your chest. Your heart went thump... thump... slow and gentle. Which card fits what you felt?",
      choices: ["Slow drops far apart", "Quick drops close together", "A drum with a crack in it"],
      correct: 0,
    },
    sort: {
      prompt: "Match each moment of our day to the kind of heartbeat it gives us.",
      pairs: [
        ["Sitting quietly listening to a story", "Slow beat"],
        ["Marching or pushing wheels around the cones", "Quick beat"],
        ["Dancing to a bouncy song", "Quick beat"],
        ["Resting in the quiet corner", "Slow beat"],
      ],
    },
    check: {
      prompt: "Ava cannot feel her own heart with her hand, so after they both dance the grown-up rests Ava's hand on the grown-up's chest. The beat goes thump-thump-thump close together. Which card does Ava pick?",
      choices: ["The sleeping moon card", "Slow drops far apart", "Quick drops close together"],
      correct: 2,
    },
    reteach:
      "Let's start with the drum only, no moving yet. I tap slow: thump... thump. Point to the slow card, the one with drops far apart. I tap quick: thump-thump-thump. Point to the quick card. Good. Now pick a move you like: bounce in your seat, march your feet, or roll your arms like wheels. Do it while I count to ten. Stop. Hand on your chest, or give me your wrist and I will tap the drum to match what I feel in it. Hear it? Thump-thump-thump, close together. Now you tap the drum the way your heart feels, and then point to the card that matches.",
    transfer: {
      setting: "on the playground hill",
      prompt: "On the playground you rolled or ran up the little hill and back down. At the top you put two fingers on your neck and feel quick thumps. Which picture fits your heart right now?",
      choices: ["Slow drops far apart", "Quick drops close together", "A still, empty drum"],
      correct: 1,
    },
    show: {
      prompt: "Pick a movement you like, do it, then check your heartbeat your way: hand on chest, fingers on neck, or the grown-up's drum. Which card shows what your heart is doing right after moving?",
      choices: ["Slow drops far apart", "A drum with no drops", "Quick drops close together"],
      correct: 2,
      rubric: {
        what: "checked their heartbeat after a chosen movement with an accessible method and selected the quick-beat picture from two contrasting cues",
        notYet: "Moves but does not check chest, neck, or the model, or picks a card without checking.",
        partly: "Checks the heartbeat after the adult places the hand or taps the drum, then picks the quick card.",
        yes: "Chooses a movement, checks with hand, neck, or model on their own, and taps the quick-beat card.",
      },
    },
  },
  "aivo.physical-education.k.follow-picture-rules": {
    materials: "three rule cards (walking feet or slow wheels, gentle hands, one bag), a basket of bean bags and four hoops",
    teach:
      "Our game is called Bean Bag Garden: we carry a bean bag from the basket and plant it in a hoop. Before we play, we look at the three rule cards on the wall. The walking feet card means we walk between the hoops, or roll our wheels slow. The gentle hands card means we hold our own bag softly and never pull a friend's bag. The one bag card means we take one bean bag from the basket, plant it, and come back for another. When a moment comes in the game, I look up at the card that matches and I do what it shows. At the basket, I look at the one bag card. On the way to a hoop, I look at walking feet. If a friend has the bag I wanted, I look at gentle hands.",
    guided: {
      prompt: "You are at the basket and you want to scoop up three bean bags at once. Which rule card tells you what to do at this moment?",
      choices: ["The walking feet card", "The one bag card: take one bag, plant it, come back", "The gentle hands card"],
      correct: 1,
      hint: "Look at the card with a bag drawn on it. How many bags does it show?",
    },
    practice: {
      prompt: "Leo sees an empty hoop far across the gym and wants to get there. Which rule card is for this moment in the game?",
      choices: ["Walking feet or slow wheels card", "One bag card", "Gentle hands card"],
      correct: 0,
    },
    sort: {
      prompt: "Match each rule card to the moment in Bean Bag Garden when we look at it.",
      pairs: [
        ["Walking feet or slow wheels", "Moving between the hoops"],
        ["Gentle hands", "A friend is holding the bag you wanted"],
        ["One bag", "Picking from the basket"],
      ],
    },
    check: {
      prompt: "Two children reach for the same green bean bag at the same time. Which rule card fits this moment, and what does it say to do?",
      choices: ["Walking feet: walk somewhere else with the bag", "One bag: take two bags instead", "Gentle hands: let go softly and pick a different bag"],
      correct: 2,
    },
    reteach:
      "Let's practice one card at a time with no game yet. I hold up walking feet. Show me walking feet, or slow wheels, to that hoop and back, no bag. Now I hold up gentle hands. Here is a bag; pass it to me softly, and I pass it back softly. Now I hold up one bag. Reach in the basket and take exactly one. Count it: one. Now we play one slow round, and at each moment I will point to the card before you move. If you cannot carry the bag, you can point to the card and a partner carries. Now you show me the walking feet rule.",
    transfer: {
      setting: "in the parachute game",
      prompt: "In the parachute game the rule cards are new: a two hands card and a wait for the shake signal card. The grown-up has not given the shake signal yet. Which card do you look at right now?",
      choices: ["The two hands card", "The wait for the shake signal card", "The one bag card from the garden game"],
      correct: 1,
    },
    show: {
      prompt: "Play one round of Bean Bag Garden with the three rule cards on the wall. When the grown-up points to the gentle hands card, which action should you show?",
      choices: ["Grab the closest bag before a friend does", "Hold your own bag softly and do not pull a friend's", "Walk between the hoops"],
      correct: 1,
      rubric: {
        what: "matched two or three rule icons to their actions and used them at the matching moments in a short group game",
        notYet: "Plays without looking at the cards, or shows the same action for every card.",
        partly: "Matches cards to actions when asked, and uses a rule at the right moment after the adult points to its card.",
        yes: "Looks at the matching card on their own at the basket, between hoops, and when sharing, and does what it shows.",
      },
    },
  },
  "aivo.physical-education.k.follow-playground-pictures": {
    materials: "a model playground with a toy slide, two small figures, the feet-first card and the one-at-a-time card",
    teach:
      "Playgrounds have picture signs that keep everyone safe. Look at the feet-first card: a child sitting at the top of the slide with feet pointing down. That is how we go: bottom on the slide, feet first, never head first. Look at the one-at-a-time card: one child on the slide and one child waiting at the top of the ladder. We wait until the friend at the bottom has moved out of the way before we go. We also leave an arm's length of space so we never bump anyone. On the model playground I set the figure sitting up, feet first, and keep the second figure waiting until the slide is empty. If a slide is not for your body, you can show the safe way with the figures or point to the cards while a grown-up moves them.",
    guided: {
      prompt: "A toy figure is lying at the top of the slide on its tummy, head pointing down. Which card shows the safe way, and how should we set the figure?",
      choices: ["The feet-first card: sit the figure up with feet pointing down the slide", "The one-at-a-time card: put a second figure on the slide too", "No card is needed, head first is fine on a toy slide"],
      correct: 0,
      hint: "Look at the feet on the card. Which way are they pointing?",
    },
    practice: {
      prompt: "One figure is halfway down the slide. Another figure is waiting at the top of the ladder. What does the one-at-a-time card tell the waiting figure?",
      choices: ["Slide down right now next to the friend", "Wait until the friend has reached the bottom and moved away", "Climb up the slide from the bottom to meet the friend"],
      correct: 1,
    },
    sort: {
      prompt: "Match each playground picture card to what it means when we use the slide.",
      pairs: [
        ["Feet-first card", "Sit with feet pointing down"],
        ["One-at-a-time card", "Wait for the slide to be empty"],
        ["Arm's-length space card", "Leave room between you and a friend"],
        ["Ladder card", "Climb up the steps, not the slide"],
      ],
    },
    check: {
      prompt: "At the real playground, Sam is sitting at the bottom of the slide tying her shoe. Priya is at the top, ready to go. Which action respects Sam's space?",
      choices: ["Priya slides down and nudges Sam to make her move", "Priya shouts and slides anyway", "Priya waits and says ready when you move until Sam is clear"],
      correct: 2,
    },
    reteach:
      "Let's use my arm as the slide and your two figures. Say the chant with me: sit on your seat, feet first, wait till the bottom is clear. First figure: you sit it on my arm, feet pointing down. Second figure: it stands at my shoulder, the top of the ladder, and waits. Now slide the first figure down and move it away from the bottom. Is the slide empty? Now the second figure can sit, feet first, and go. If gripping the figures is hard, you point to the card and I will move the figure the way you show. Now you set the first figure for feet first.",
    transfer: {
      setting: "on the climbing frame",
      prompt: "On the climbing frame there is a tunnel instead of a slide, and a friend is already crawling inside it. Which picture card do you follow before you go in?",
      choices: ["The one-at-a-time card: wait until the friend comes out the other end", "The feet-first card: go in head first", "The ladder card: climb on top of the tunnel instead"],
      correct: 0,
    },
    show: {
      prompt: "At the model playground, show with the figures how to use the slide while a second figure waits for a turn. Which set of cards did you follow?",
      choices: ["Feet-first and one-at-a-time, with the second figure waiting at the top", "Both figures sliding down together", "The figure going head first while the other climbs up the slide"],
      correct: 0,
      rubric: {
        what: "matched the slide and turn-taking cards to feet-first, one-at-a-time use and chose an action that respects another person's space",
        notYet: "Moves the figure or self down the slide head first or alongside another, without looking at the cards.",
        partly: "Sets feet first or waits for an empty slide after the adult holds up the matching card.",
        yes: "Points to or follows the feet-first and one-at-a-time cards on their own and leaves space for the waiting friend.",
      },
    },
  },
  "aivo.physical-education.k.high-middle-low": {
    materials: "three height cards (cloud, tree trunk, grass), a light scarf and a spot marker",
    teach:
      "Movements can happen at different heights. Look at these three cards. The cloud card has a cloud at the very top: that means high, so I reach my scarf up over my head toward the ceiling. The tree trunk card shows the middle of a tree: that means middle, so I hold my scarf out in front at belly height. The grass card shows grass at the bottom: that means low, so I bring my scarf down near the floor, or toward my footrest if I am sitting. You can use a hand, a foot, an elbow, or the scarf, standing or seated. When I see a card, I look where the picture is, top, middle, or bottom, and I move my scarf to that same height.",
    guided: {
      prompt: "I hold up the card with the cloud at the top. Where does your scarf go to match this card?",
      choices: ["Down by your toes or footrest", "Up high above your head, toward the ceiling", "Resting on your lap"],
      correct: 1,
      hint: "Where do clouds live, up high or down low?",
    },
    practice: {
      prompt: "Now I show the grass card with grass along the bottom. Which picture shows a body matching the card?",
      choices: ["Arms stretched up to the ceiling", "Hands resting at belly height", "Hands reaching down toward the floor or footrest"],
      correct: 2,
    },
    sort: {
      prompt: "Match each height card to where the scarf or body part goes when you see it.",
      pairs: [
        ["Cloud card", "Up high above the head"],
        ["Tree trunk card", "In the middle at belly height"],
        ["Grass card", "Down low near the floor"],
      ],
    },
    check: {
      prompt: "A friend holds up the tree trunk card, and you point your elbow out in the middle, right at your belly. Did the movement match the card?",
      choices: ["Yes, the tree trunk is the middle height", "No, the tree trunk means up high", "No, the tree trunk means down at the floor"],
      correct: 0,
    },
    reteach:
      "Let's build the picture on the wall so your body can touch it. I tape the cloud card up high, the tree trunk card at your belly, and the grass card down by the floor or your footrest. Now when I say high, you reach and touch the cloud card. Hear my voice go high? When I say middle, touch the trunk card with your hand or elbow. When I say low, my voice goes low, and you touch the grass card, or point your foot at it. One at a time, and I will do it beside you. If reaching is hard, a small nod up, straight, or down counts too. Now you touch the grass card.",
    transfer: {
      setting: "with the big ball",
      prompt: "Now use the big ball instead of the scarf. I show the cloud card, then the grass card. Which picture shows the ball moving in the right order?",
      choices: ["Ball lifted over the head, then ball rolled down on the floor", "Ball held at the belly both times", "Ball on the floor first, then ball at the belly"],
      correct: 0,
    },
    show: {
      prompt: "I will show the three height cards one at a time in a mixed-up order. Move your hand, foot, or scarf to each height. Which picture shows all three matched?",
      choices: ["Scarf at the belly for all three cards", "Scarf up high for the cloud, at the belly for the trunk, low for the grass", "Scarf up high for every card"],
      correct: 1,
      rubric: {
        what: "made or modeled a movement at each of the three relative heights shown on the cards",
        notYet: "Moves a hand or scarf but at one height for every card, or the movement does not change with the card.",
        partly: "Matches high and low on their own and finds the middle after the adult touches the belly.",
        yes: "Moves a body part or object to high, middle, and low to match each card without a model.",
      },
    },
  },
  "aivo.physical-education.k.point-feeling-body": {
    materials: "a body outline card, four animal feeling story cards and the question-mark not-sure card",
    teach:
      "Feelings show up in our bodies. Here is a story: Bear is nervous about the big slide, and his tummy feels fluttery like butterflies. Where did Bear's nervous feeling show up? In his tummy, so I point to the tummy on this body outline. Fox gets angry when his tower falls, and his cheeks get hot, so I point to the cheeks. Sometimes we feel something but we are not sure where it lives in our body. That is fine. For that we pick this question-mark card that means not sure. When I ask about your own feeling, you can point on the outline, touch the spot on yourself, or pick the question mark. If pointing is hard, look at the spot and I will put my finger there and you nod.",
    guided: {
      prompt: "In the story, Bear's tummy flutters when he is nervous about the big slide. Where on the body outline would you point for Bear's nervous feeling?",
      choices: ["The tummy", "The knees", "The ears"],
      correct: 0,
      hint: "Listen to the story again: which part of Bear flutters?",
    },
    practice: {
      prompt: "In the next story, Rabbit is so excited for the party that her hands wiggle and bounce. Where on the outline fits Rabbit's excited feeling?",
      choices: ["The nose", "The feet", "The hands"],
      correct: 2,
    },
    sort: {
      prompt: "Match each story feeling to the body spot or card the character chose.",
      pairs: [
        ["Bear's nervous flutter", "Tummy"],
        ["Rabbit's excited wiggle", "Hands"],
        ["Fox's angry heat", "Cheeks"],
        ["Owl is not sure where it is", "Question-mark card"],
      ],
    },
    check: {
      prompt: "Owl says he feels worried but he does not know where the worry is in his body. Which card should Owl pick to show that?",
      choices: ["Point to his tail anyway", "The question-mark not-sure card", "Put the feeling card down and say nothing"],
      correct: 1,
    },
    reteach:
      "Let's find feelings on your own body first, then on the outline. Make a great big sleepy yawn. Where do you feel the yawn? Touch it. Maybe your mouth, maybe your chest. Now make a giggly face and giggle. Where does the giggle live? Touch it. Now find that same spot on the outline card and tap it. If you are not sure where a feeling is, hold up the question mark and that is a good answer too. We will do one more: a surprised jump. Where did you feel it? Now you try one feeling with the outline card.",
    transfer: {
      setting: "after recess",
      prompt: "You come in from recess and the grown-up asks how your body feels after the chasing game, maybe tired or maybe happy. How do you show where you notice it?",
      choices: ["Point to the spot on the outline or on yourself where you notice it, or show the question-mark card", "Point to the ceiling", "Pick a friend's feeling instead of yours"],
      correct: 0,
    },
    show: {
      prompt: "I will read one more story feeling, then ask about one feeling of your own. Which answer shows the skill we practiced?",
      choices: ["Pointing to the same spot every time without listening", "Pointing to the body spot you notice, or the question-mark card when not sure", "Covering the outline card with your hand"],
      correct: 1,
      rubric: {
        what: "pointed to a place on the body outline for a named feeling or selected the uncertainty symbol",
        notYet: "Does not point to the outline or the not-sure card when a feeling is named, or points away from the body card.",
        partly: "Points to a spot or the not-sure card after the adult repeats the feeling and offers the outline.",
        yes: "Listens to the feeling and points to a body spot or picks the question-mark card on their own, for the story and for themself.",
      },
    },
  },
  "aivo.physical-education.k.return-equipment-spot": {
    materials: "a bean bag, a hoop, the bin with the bean bag picture label and the hook with the hoop picture label",
    teach:
      "When a game ends, every piece of equipment has a parking spot with a picture label. Look at this bin: it has a bean bag picture on it. Look at this hook: it has a hoop picture on it. I hold my bean bag next to the bin label. Same shape, same thing, so the bean bag parks in the bin. I hold the hoop next to the hook label. Same, so the hoop hangs on the hook. If an item is too big or heavy for me to carry, I point to the label and my partner places it there. Then I look back: is every spot's picture matched with its real thing? That means clean-up is done.",
    guided: {
      prompt: "The game is over and you are holding a bean bag. Which parking spot matches what is in your hand?",
      choices: ["The hook with the hoop picture", "The bin with the bean bag picture", "The shelf with the scarf picture"],
      correct: 1,
      hint: "Look at your bag, then look at each label. Which picture looks the same?",
    },
    practice: {
      prompt: "Your partner is holding the hoop and you are the pointer today. Where should you tell your partner to put the hoop?",
      choices: ["On the hook with the hoop picture", "In the bin with the bean bag picture", "On the floor by the door"],
      correct: 0,
    },
    sort: {
      prompt: "Match each piece of equipment we used to its labeled parking spot.",
      pairs: [
        ["Bean bag", "Bin with the bean bag picture"],
        ["Hoop", "Hook with the hoop picture"],
        ["Scarf", "Basket with the scarf picture"],
        ["Spot marker", "Stack with the spot marker picture"],
      ],
    },
    check: {
      prompt: "Two friends finish the game. One has a scarf and one has a spot marker. The scarf goes in the scarf basket. Where does the spot marker park?",
      choices: ["In the scarf basket too", "On the stack with the spot marker picture", "In the bean bag bin"],
      correct: 1,
    },
    reteach:
      "Let's do just one item, slowly. Hold the bean bag up next to the hoop hook label. Same or different? Different. Now hold it next to the bean bag bin label. Same or different? Same. So this is its spot, and in it goes. Now the hoop: next to the bin label, different; next to the hook label, same. Hang it. If carrying is hard, you tap the label that is the same and I will put the item there. Let's look back: bag in the bag bin, hoop on the hoop hook, labels matched. Now you find the hoop's spot.",
    transfer: {
      setting: "in the music room",
      prompt: "In the music room you used a shaker and a drum. The shelf has a shaker picture on one side and a drum picture on the other. Where do the two instruments park?",
      choices: ["Both on the drum side", "Shaker by the shaker picture and drum by the drum picture", "Back in the gym bean bag bin"],
      correct: 1,
    },
    show: {
      prompt: "Clean-up time: you used a bean bag and a hoop. Put them away or point to where your partner should put them. Which picture shows both parked right?",
      choices: ["Bean bag on the hoop hook and hoop in the bin", "Bean bag in the bean bag bin and hoop on the hoop hook", "Both left on the floor by the door"],
      correct: 1,
      rubric: {
        what: "matched two used items to their labeled storage spots and returned them or indicated where a partner should place them",
        notYet: "Leaves the items where the game ended, or puts both in one spot without looking at the labels.",
        partly: "Parks one item on their own and the second after the adult points to its label.",
        yes: "Matches both items to their picture labels and returns them or directs a partner, without a prompt.",
      },
    },
  },
  "aivo.physical-education.k.sort-food-groups": {
    materials: "six food picture cards (apple, banana, carrot, broccoli, bread, rice) and three group pictures (fruit bowl, vegetable basket, grain basket)",
    teach:
      "Foods that are alike belong in a group together. Look at these three group pictures. The fruit bowl has an apple on it: fruits are sweet and grow on trees and plants, like apples and bananas. The vegetable basket has a carrot on it: vegetables are crunchy plant foods, like carrots and broccoli. The grain basket has bread on it: grains are made from wheat and rice, like bread, rice, and cereal. I pick up the banana card. Sweet, grows on a plant, goes with the apple, so I place it beside the fruit bowl. You can point, slide the card, or press your talker button to show the group.",
    guided: {
      prompt: "Here is the banana card. Look at the three group pictures. Where does the banana go?",
      choices: ["Beside the fruit bowl with the apple on it", "Beside the vegetable basket with the carrot", "Beside the grain basket with the bread"],
      correct: 0,
      hint: "Bananas are sweet and grow on a plant like apples do. Which group has the apple?",
    },
    practice: {
      prompt: "Now the broccoli card. It is green with little tree tops, and it is a vegetable. Which group picture does it match?",
      choices: ["The fruit bowl", "The grain basket", "The vegetable basket"],
      correct: 2,
    },
    sort: {
      prompt: "Match each food picture card to the group picture where it belongs.",
      pairs: [
        ["Apple", "Fruit bowl"],
        ["Carrot", "Vegetable basket"],
        ["Bread slice", "Grain basket"],
        ["Bowl of rice", "Grain basket"],
      ],
    },
    check: {
      prompt: "The cereal card comes out of the pile. Cereal is made from grain, just like bread. Which group picture does it belong beside?",
      choices: ["The grain basket", "The fruit bowl", "The vegetable basket"],
      correct: 0,
    },
    reteach:
      "Let's do one group at a time with real snack foods on the table. Here are apple slices, a banana, and a strawberry. Taste or smell one. Sweet! They all grow on plants and trees. All fruit, all in the fruit bowl. Now carrot sticks and broccoli. Crunchy plant foods: vegetables, into the vegetable basket. Now bread, crackers, and rice. Made from grain: into the grain basket. Now I mix up just two cards, apple and carrot. Which basket? You can point, slide the card, or press the button. Now you put the carrot card where it goes.",
    transfer: {
      setting: "at the lunch table",
      prompt: "At lunch your tray has grapes, corn, and a tortilla. Which food on the tray goes with the grain basket picture?",
      choices: ["The grapes", "The corn", "The tortilla"],
      correct: 2,
    },
    show: {
      prompt: "Here are three new cards: strawberry, green beans, and crackers. Place each one beside its group picture. Which answer shows all three in their groups?",
      choices: ["Strawberry with fruit, green beans with vegetables, crackers with grains", "All three beside the fruit bowl", "Strawberry with grains, crackers with fruit, green beans with vegetables"],
      correct: 0,
      rubric: {
        what: "placed a familiar fruit, vegetable, and grain example beside its category picture by pointing, matching, or AAC",
        notYet: "Puts the food cards in one pile, or beside group pictures without looking at them.",
        partly: "Places two foods beside the right picture and the third after the adult names its group.",
        yes: "Places the fruit, vegetable, and grain beside the matching group picture without a prompt.",
      },
    },
  },
  "aivo.physical-education.k.stay-active-song": {
    materials: "six movement cards (march, arm circles, sway, shoulder shrugs, toe taps, wheel pushes), a music player and the pause card",
    teach:
      "Moving to music is a way to keep our bodies strong and happy. Look at these six movement cards. Some are standing moves, like marching, and some work great sitting down, like shoulder shrugs, toe taps, or pushing wheels. Before the song, I pick two cards I like best. I choose arm circles and sway. When the music plays, I do my arm circles. When the song changes to a new part, I can switch to my sway, or keep going. If I get tired, I hold up the pause card, rest and breathe, and join again when I am ready. There is no clock and no finish line; the game is to keep joining in your own way while the song plays.",
    guided: {
      prompt: "Before the song starts, you look at the six movement cards. Which choice shows picking two movements for yourself?",
      choices: ["Taking all six cards at once", "Picking arm circles and toe taps because you like them", "Waiting for a friend to pick for you"],
      correct: 1,
      hint: "Point to the two cards that look the most fun to you.",
    },
    practice: {
      prompt: "The song changes to a slow, gentle part. You chose sway and shoulder shrugs. What can you do now to stay in the game?",
      choices: ["Stop joining and leave the circle", "Keep swaying or switch to shrugs, slow along with the music", "Pick up the music player and turn it off"],
      correct: 1,
    },
    sort: {
      prompt: "Match each movement card to a safe way to do it standing or sitting.",
      pairs: [
        ["March", "Lift knees standing, or lift feet from a chair"],
        ["Arm circles", "Circle the arms big or small, standing or seated"],
        ["Wheel pushes", "Push the wheels, or roll the arms like wheels"],
        ["Pause card", "Rest and breathe, then rejoin when ready"],
      ],
    },
    check: {
      prompt: "Halfway through the song Noor feels tired and out of breath. What is a good move for Noor?",
      choices: ["Hold up the pause card, rest, then rejoin when she wants", "Keep going even though it feels like too much", "Tell everyone else to stop the song"],
      correct: 0,
    },
    reteach:
      "Let's try the cards one at a time with no music yet. I hold up march and do it sitting beside you: lift one foot, lift the other. You try. Now arm circles: small circles, like stirring soup. Now sway: lean left, lean right. Shoulder shrugs, toe taps, wheel pushes, each one a few times. Which two made you smile? Put those two cards in front of you. Now practice the pause card: hold it up, we both stop and take a breath, then put it down and we start again. Now I turn the music on low, and you show me your first pick.",
    transfer: {
      setting: "at circle time",
      prompt: "At circle time the teacher plays a new song with a clapping part and a stomping part. You have your two cards with you. What shows staying in the game?",
      choices: ["Doing one of your moves for each part, or clapping and stomping along, with a pause when you need one", "Sitting away from the circle", "Holding up the pause card for the whole song and not joining"],
      correct: 0,
    },
    show: {
      prompt: "Pick your two movement cards and join the movement song with the group. Which picture shows the skill?",
      choices: ["A child holding six cards and not moving", "A child with two chosen cards moving with the music, pausing and rejoining", "A child doing one move while the music is off"],
      correct: 1,
      rubric: {
        what: "chose two safe movement or seated movement cards and used them in a short movement-song activity with optional pauses",
        notYet: "Does not choose cards, or does not join the movement when the song plays.",
        partly: "Chooses two cards with the adult's help and does the moves when the adult models each one.",
        yes: "Picks two cards, moves with the song, switches or pauses on their own, and comes back in.",
      },
    },
  },
  "aivo.physical-education.k.stop-start-signal": {
    materials: "the green go card, the red stop card, a tambourine, a drum, a spot marker for each child and four cones",
    teach:
      "In this game two cues tell us what to do. The green go card means move your way around the cones: walk, hop, scoot, roll your chair, or march your feet in your seat. The red stop card means freeze right where you are, in your own space, hands still and wheels still. We also have sounds: a tambourine shake means go, and one drum boom means stop. The important part is stopping in our own space, so we never bump a cone or a friend. When I see red or hear the drum, I freeze like a statue with space all around me. When I see green or hear the tambourine, I move again.",
    guided: {
      prompt: "I hold up the red stop card while you are moving around the cones. What do your body and your wheels do?",
      choices: ["Keep moving to the next cone", "Freeze still in your own space", "Turn around and move the other way"],
      correct: 1,
      hint: "Red means stop. Still as a statue, with space around you.",
    },
    practice: {
      prompt: "The tambourine shakes, and that is our go sound. Which picture shows the matching move?",
      choices: ["Moving your way around the cones with space from friends", "Frozen still on your spot", "Sitting down to rest by the wall"],
      correct: 0,
    },
    sort: {
      prompt: "Match each go or stop cue to what our bodies do when we see or hear it.",
      pairs: [
        ["Green go card", "Move your way around the cones"],
        ["Red stop card", "Freeze in your own space"],
        ["Tambourine shake", "Move your way around the cones"],
        ["Drum boom", "Freeze in your own space"],
      ],
    },
    check: {
      prompt: "Kai sees the red stop card but keeps rolling and knocks a cone over. What did Kai miss?",
      choices: ["Nothing, because cones are for bumping", "The red card means freeze before you reach the cone", "The red card means spin in a circle"],
      correct: 1,
    },
    reteach:
      "Let's practice with just our hands first, sitting on our spots. Green card: wiggle your fingers. Red card: fingers freeze. Again. Green, wiggle. Red, freeze. Now one step or one push: green, take one step or one push. Red, freeze with your feet or wheels still. Look around you: is there space between you and the cone? Between you and me? Good, that is your own space. Now two steps or two pushes, then red. Now you try: green, go your way, and freeze on red.",
    transfer: {
      setting: "in the hallway",
      prompt: "In the hallway there are no cards. The grown-up says a whistle means go and a clap means stop. You are moving along and you hear a clap. What do you do?",
      choices: ["Keep walking to the door", "Stop in your own space without touching anyone", "Turn back to the classroom"],
      correct: 1,
    },
    show: {
      prompt: "Play two rounds of go and stop with the cards or the sounds. Which picture shows the stop done well?",
      choices: ["Stopped still with space around you, no cone or friend touched", "Stopped by grabbing a friend's arm", "Stopped with one foot on top of a cone"],
      correct: 0,
      rubric: {
        what: "matched two agreed cues to starting and stopping their way of moving without bumping a marker or person",
        notYet: "Keeps moving after the stop cue, starts before the go cue, or bumps a cone or a friend.",
        partly: "Stops and starts on cue when the adult says the word along with the card or sound.",
        yes: "Starts on go and freezes on stop from the card or sound alone, clear of cones and people.",
      },
    },
  },
  "aivo.physical-education.k.toss-beanbag-underhand": {
    materials: "soft bean bags, a hoop laid flat two steps away, a lap tray and a spot marker",
    teach:
      "We can send a bean bag to a target with a low swing. I start on my spot marker, standing or sitting. I hold the bean bag in one hand, and my hand hangs down low by my hip, or by my lap if I am sitting. I swing my arm back a little, then forward, low like a swing on the playground, and when my hand points at the hoop I let go. The bag flies low and lands. Then I point to where it landed: in the hoop, or on the floor next to it, or just past it. If holding the bag is hard, you can rest it on your tray and push it off toward the hoop with your hand or arm, then point to where it went.",
    guided: {
      prompt: "You are holding the bean bag on your spot. Where should your hand start before you send it to the hoop?",
      choices: ["Up high over your head", "Down low by your hip or your lap", "Behind your back"],
      correct: 1,
      hint: "Low swing, like a swing on the playground. Where does a swing hang when it is still?",
    },
    practice: {
      prompt: "You swung low and let go. The bag flew over the hoop and landed on the floor just past it. Which spot do you point to?",
      choices: ["Inside the hoop", "The floor just past the hoop", "The basket of bean bags"],
      correct: 1,
    },
    sort: {
      prompt: "Match each part of the bean bag toss to what it looks like when we do it.",
      pairs: [
        ["Starting spot", "Standing or sitting on the marker"],
        ["The swing", "Low, below the waist or the lap"],
        ["Letting go", "When the hand points at the hoop"],
        ["After it lands", "Point to where the bag is"],
      ],
    },
    check: {
      prompt: "Maya's bean bag went sideways and landed on the floor beside the hoop. What does Maya do next?",
      choices: ["Point to where it landed, then try again from her spot", "Walk to the hoop and drop the bag inside", "Throw the next one over her head"],
      correct: 0,
    },
    reteach:
      "Let's swing with no bag first. Let your arm hang down by your hip or your lap. Swing it back and forward, low, like a clock: tick, tock, tick, tock. I will move the hoop closer, just one step away. Now hold the bag. Tick back, tock forward, and when your hand points at the hoop, open your fingers. Where did it land? Point. If the swing is hard, put the bag on your tray or your knee and push it off toward the hoop; that is a toss too. Now you swing low and let go.",
    transfer: {
      setting: "at the laundry basket",
      prompt: "Now the target is a tall laundry basket instead of the flat hoop, still two steps away. How do you send the bean bag to it?",
      choices: ["Swing low from the hip or lap and let go toward the basket", "Hold the bag high above your head and drop it", "Kick it along the floor with your foot"],
      correct: 0,
    },
    show: {
      prompt: "From your spot, send three bean bags toward the hoop with a low swing, and point to where each one lands. Which picture shows the toss done the way we practiced?",
      choices: ["Arm overhead throwing hard", "Bag rolled along the floor with a foot", "Arm swinging low, bag flying toward the hoop, finger pointing where it landed"],
      correct: 2,
      rubric: {
        what: "sent a beanbag from below waist or lap height toward a broad nearby target and pointed to where it landed",
        notYet: "Drops the bag at their feet, or sends it from above the shoulder without pointing to where it landed.",
        partly: "Swings low after the adult guides the arm once, and points to the landing spot when asked.",
        yes: "Swings low on their own, sends the bag toward the hoop, and points to where it landed each time.",
      },
    },
  },
  "aivo.physical-education.k.trap-large-ball": {
    materials: "a big soft beach ball, a spot marker and a lap tray",
    teach:
      "A big soft ball can be stopped without catching it in the air. I sit on my spot with my legs in a V, or I sit in my chair with my tray in front. The grown-up rolls the beach ball slowly toward me. I keep my eyes on the ball and hold my arms open in a circle in front of me, like a hoop. When the ball reaches me, I hug it to my tummy, or I let it roll up against my tray and stop. Then I point to where it came to rest: on my lap, against my tray, or by my knee. The ball is big and slow, so my arms, my body, or my tray can do the stopping.",
    guided: {
      prompt: "The beach ball is rolling slowly toward your spot. Where are your arms before it arrives?",
      choices: ["Folded behind your back", "Open in a circle in front of you, ready to hug the ball", "Covering your eyes"],
      correct: 1,
      hint: "Make a big circle with your arms, like a hoop for the ball to roll into.",
    },
    practice: {
      prompt: "The ball rolls up, bumps into the front of your tray, and stops there. What do you do next?",
      choices: ["Point to the ball resting against the tray", "Push it away as hard as you can", "Look up at the ceiling"],
      correct: 0,
    },
    sort: {
      prompt: "Match each moment of the rolling ball to what your eyes, arms, or tray do.",
      pairs: [
        ["Ball starts rolling toward you", "Eyes on the ball, arms open"],
        ["Ball reaches you", "Hug it to the tummy or let the tray stop it"],
        ["Ball is still", "Point to where it rests"],
      ],
    },
    check: {
      prompt: "Theo hugs the ball but it slips, rolls off beside his knee, and stops there. What does Theo do?",
      choices: ["Pretend it did not happen", "Kick it across the room", "Point to where it stopped beside his knee"],
      correct: 2,
    },
    reteach:
      "Let's start close. I sit right in front of you, so the ball only rolls a tiny way. First, no ball: show me your arm hoop, then squeeze it closed like you are hugging the ball. Open, hug. Open, hug. Now the ball, one gentle push from me. Eyes on it. Arms open. Here it comes: hug! Or let it rest on your tray and lay your hand on top. Where is it now? Point. If your arms get tired, your tray or the wall behind you can be the stopper and you just show me where it rests. Now you get ready for a slow roll.",
    transfer: {
      setting: "on the grass outside",
      prompt: "On the grass outside the ball rolls slower and bumpier than on the gym floor. How do you meet it when it comes?",
      choices: ["Watch it, hold your arms open, and hug it to your body or tray when it arrives", "Turn away so it rolls past you", "Stand up and move away from it"],
      correct: 0,
    },
    show: {
      prompt: "The grown-up rolls the big ball slowly to you three times. Stop it your way and show where it rested each time. Which picture shows the catch?",
      choices: ["Ball rolling past a child who is looking away", "Ball hugged to the tummy or stopped on the tray, with a finger pointing to it", "Child throwing the ball back over the head"],
      correct: 1,
      rubric: {
        what: "received a large, soft, slowly delivered ball with an adapted catch against the body or tray and showed where it came to rest",
        notYet: "Does not look at the ball or move arms toward it, and does not show where it stopped.",
        partly: "Traps the ball when the adult guides the arms or rolls it right onto the tray, then points when asked.",
        yes: "Watches the ball, traps it against body or tray on their own, and shows where it rested.",
      },
    },
  },
  "aivo.physical-education.k.travel-three-directions": {
    materials: "three arrow cards (forward, backward, sideways), a line of spot markers and a toy car",
    teach:
      "Arrows tell us which way to move. The forward arrow points ahead: I look ahead to make sure the next spot marker is empty, then I walk, scoot, or roll forward to it. The backward arrow points behind me: I cannot see behind me, so I look over my shoulder, or ask a partner, is it clear, and then I step or roll backward. The sideways arrow points to the side: I look to that side, then I step or roll sideways. Look, then go, every time. If moving your whole body is not for today, you can push the toy car along the arrow on the table and still check that the path is clear before it moves.",
    guided: {
      prompt: "I show you the backward arrow card. What is the first thing to do before you move?",
      choices: ["Move backward right away", "Look over your shoulder or ask, is it clear", "Jump up and down on your spot"],
      correct: 1,
      hint: "Can your eyes see what is behind you? How can you check?",
    },
    practice: {
      prompt: "The sideways arrow points toward the window. Which picture shows the move that matches?",
      choices: ["Stepping or rolling toward the window with eyes on the space beside you", "Walking forward to the door", "Spinning in a circle on your spot"],
      correct: 0,
    },
    sort: {
      prompt: "Match each arrow card to how you check the space and move for it.",
      pairs: [
        ["Forward arrow", "Look ahead, move toward the next marker"],
        ["Backward arrow", "Look over your shoulder, move back"],
        ["Sideways arrow", "Look to the side, step or roll that way"],
      ],
    },
    check: {
      prompt: "Ruby sees the forward arrow, but a friend is standing on the next spot marker. What should Ruby do?",
      choices: ["Move forward anyway", "Wait until the space is clear, then move forward", "Move backward instead without looking"],
      correct: 1,
    },
    reteach:
      "Let's drive the toy car first. I lay the forward arrow on the table. Put the car behind it. Check: is the road clear? Push the car forward along the arrow. Now the backward arrow: turn your head and look where the car will go, then pull it back. Now the sideways arrow: look to the side, slide the car sideways. Say it with me: look, then go. Now your body, one arrow, one marker, and I stay right beside you. If a full step is hard, a lean or one wheel push in that direction counts. Now you try the sideways arrow with the car.",
    transfer: {
      setting: "in the pretend shop",
      prompt: "In the pretend grocery shop the arrows are taped on the floor between the shelves. The backward arrow points to the cart behind you. What do you do first?",
      choices: ["Push the shelf out of the way", "Check behind you, then move back to the cart", "Move forward to the counter instead"],
      correct: 1,
    },
    show: {
      prompt: "Follow the three arrow cards one at a time along the spot markers, or guide the toy car along them. Which picture shows the skill?",
      choices: ["Checking the space, then moving forward, back, and sideways to match each card", "Moving forward for every arrow", "Moving without looking at the cards"],
      correct: 0,
      rubric: {
        what: "followed each of three arrow cards on a clear course, indicating or checking the space before movement",
        notYet: "Moves the same direction for each card, or moves without a look at the space first.",
        partly: "Follows the arrows once the adult names the direction, and checks the space when reminded.",
        yes: "Reads each arrow, checks or signals the space, and moves or guides the toy in that direction on their own.",
      },
    },
  },
  "aivo.physical-education.k.wait-for-turn": {
    materials: "a waiting spot marker for each child, the turn card with each child's photo, a hoop and bean bags",
    teach:
      "In our hoop toss game, each of us has a waiting spot and we take turns. The turn card shows whose turn it is with a photo. If I see Priya's photo, it is Priya's turn, so I stay on my waiting spot with my hands in my lap or on my wheels and I watch. When the card flips to my photo, that is my cue: I go to the hoop and take my turn. Then I come back to my spot. If words are hard, you can hold the raised-hand turn symbol to say, I am ready when it is my turn. Waiting on the spot and going on your photo is what keeps the game fair and safe for everyone.",
    guided: {
      prompt: "The turn card shows Priya's photo and you are on your waiting spot. What do you do?",
      choices: ["Stay on your spot until your photo shows", "Go take a turn with Priya", "Move to the front of the line"],
      correct: 0,
      hint: "Whose face is on the card? Is it yours yet?",
    },
    practice: {
      prompt: "The card flips, and now your photo is showing. What is the right move?",
      choices: ["Keep waiting on your spot", "Begin your turn at the hoop", "Hand the card to a friend"],
      correct: 1,
    },
    sort: {
      prompt: "Match each picture from the turn game to what it means for you.",
      pairs: [
        ["Your photo on the card", "Start your turn"],
        ["A friend's photo on the card", "Stay on your waiting spot"],
        ["Waiting spot marker", "Where you stay until your turn"],
        ["Raised-hand turn symbol", "I am ready when it is my turn"],
      ],
    },
    check: {
      prompt: "Omar is waiting and starts to wander away from his spot while a friend is having a turn. Which choice shows the waiting rule?",
      choices: ["Omar comes back to his spot and watches the turn card", "Omar takes a bean bag from his friend", "Omar sits down inside the hoop"],
      correct: 0,
    },
    reteach:
      "Let's make the wait short: just you and me. You hold the raised-hand symbol on your spot. I flip the card slowly. My face? Then you stay, and I take a turn. Say with me: not my face, I stay. I flip again. Your face? Then you go to the hoop and toss. Say: my face, I go. Back to your spot. We do it two more times, and each time you tell me, stay or go, with your words, your symbol, or a nod. If you use a chair, your spot is where your wheels rest. Now you wait once and go when you see your photo.",
    transfer: {
      setting: "at the swings",
      prompt: "At the swings there is no photo card. The grown-up calls your name when it is your turn and points to a waiting spot in the grass. What shows the waiting skill?",
      choices: ["Standing or sitting on the waiting spot until you hear your name, then going", "Pushing the swing while a friend is on it", "Going to the swing whenever you want it"],
      correct: 0,
    },
    show: {
      prompt: "Play the hoop toss turn game with three friends and the photo turn card. Which picture shows you waiting and starting the right way?",
      choices: ["Taking a turn whenever the hoop is empty", "Leaving your spot to look at the card up close", "On your spot while the card shows a friend's face, going when it shows yours"],
      correct: 2,
      rubric: {
        what: "stayed in an agreed space or used a turn symbol and began when their individual turn was shown",
        notYet: "Leaves the waiting spot or begins while a friend's photo is on the card.",
        partly: "Waits and begins when the adult says their name along with the card.",
        yes: "Stays on the spot or holds the symbol and begins when their own photo appears, with no name reminder.",
      },
    },
  },
};
