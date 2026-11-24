import type {Studio} from '../core/types';
/** Synthetic reference fixtures. For production, pass the learner’s served catalog. */
export const catalog: Studio[] = [
  {
    "id": "math-pre-k",
    "grade": "Pre-K",
    "subject": "Math",
    "slug": "math",
    "skill": "aivo.math.prek.pick-heavier-object",
    "title": "Which hand feels heavier?",
    "goal": "Find the heavier one.",
    "tool": "observe",
    "label": "Show which feels heavier.",
    "hint": "What do you notice when you swap hands?",
    "access": "Look or point at the object while a partner lifts it.",
    "transfer": "Try again with an empty box and a wooden block. Show which feels heavier.",
    "feedback": "The adult records what you chose and any help you used.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Point to one"
      },
      {
        "id": "p2",
        "label": "Name one"
      },
      {
        "id": "p3",
        "label": "Direct a partner"
      }
    ],
    "stimulus": [
      "A small pouch of rice. A large empty paper cup.",
      "Hold one in each hand, or ask a partner to hold them on a balance."
    ],
    "visual": {
      "uri": "/aivo-studios/math-pre-k.png",
      "alt": "A small pouch of rice. A large empty paper cup. Hold one in each hand, or ask a partner to hold them on a balance.",
      "width": 360,
      "height": 130
    }
  },
  {
    "id": "reading-pre-k",
    "grade": "Pre-K",
    "subject": "Reading",
    "slug": "reading",
    "skill": "aivo.reading.prek.match-photo-to-object",
    "title": "Photo hunt",
    "goal": "Find the thing in the photo.",
    "tool": "observe",
    "label": "Show which thing matches.",
    "hint": "Look at one part of the picture. Find that part on a real thing.",
    "access": "Accept gaze or AAC choice. A tactile match is a separate object-matching activity.",
    "transfer": "Show a photo of the cup with both objects still available. Point, sign, or say which object matches.",
    "feedback": "An adult records which object the child indicated and what help they used.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Point or look"
      },
      {
        "id": "p2",
        "label": "Touch or name"
      },
      {
        "id": "p3",
        "label": "Direct a partner"
      }
    ],
    "stimulus": [
      "Adult setup: place a spoon and a cup nearby. Show a photo of the same spoon that you took before the child begins. Keep it on your device."
    ]
  },
  {
    "id": "writing-pre-k",
    "grade": "Pre-K",
    "subject": "Writing",
    "slug": "writing",
    "skill": "aivo.writing.prek.order-message-cards",
    "title": "Make a tiny message",
    "goal": "Put the picture message together.",
    "tool": "order",
    "label": "Arrange the pictures to tell something.",
    "hint": "Who is your message about? What happens next?",
    "access": "An adult can move physical cards at the child’s direction. Accept AAC or gaze.",
    "transfer": "Use three new cards: dog, carries, stick. Show your message and share its meaning.",
    "feedback": "Invite the learner to tell or indicate what their sequence means. More than one message can make sense.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p2",
        "label": "👧 Child"
      },
      {
        "id": "p3",
        "label": "🍽️ Eats"
      },
      {
        "id": "p1",
        "label": "🍎 Apple"
      }
    ],
    "stimulus": [
      "Picture cards: a child 👧, an apple 🍎, and an eating action 🍽️. An adult shows each card and names it once."
    ],
    "visual": {
      "uri": "/aivo-studios/writing-pre-k.png",
      "alt": "Picture cards: a child 👧, an apple 🍎, and an eating action 🍽️. An adult shows each card and names it once.",
      "width": 540,
      "height": 170
    }
  },
  {
    "id": "science-pre-k",
    "grade": "Pre-K",
    "subject": "Science",
    "slug": "science",
    "skill": "aivo.science.prek.tend-a-plant",
    "title": "Care for our flower",
    "goal": "Give the plant a drink.",
    "tool": "observe",
    "label": "Show where the water goes.",
    "hint": "Where are the roots hiding?",
    "access": "Use gaze or a pointing card; a partner can pour.",
    "transfer": "Look at a different flowering plant. When an adult names its leaf, stem and flower, show each part.",
    "feedback": "An adult can record where you aimed or told your partner to pour.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Point"
      },
      {
        "id": "p2",
        "label": "Direct a partner"
      },
      {
        "id": "p3",
        "label": "Gently water the plant"
      }
    ],
    "stimulus": [
      "A flowering plant has soil, leaves and a stem. An adult has a small cup of water."
    ],
    "visual": {
      "uri": "/aivo-studios/science-pre-k.png",
      "alt": "A flowering plant has soil, leaves and a stem. An adult has a small cup of water.",
      "width": 360,
      "height": 130
    }
  },
  {
    "id": "social-studies-pre-k",
    "grade": "Pre-K",
    "subject": "Social studies",
    "slug": "social-studies",
    "skill": "aivo.social-studies.prek.token-for-item",
    "title": "At the pretend shop",
    "goal": "Trade a token for one item.",
    "tool": "observe",
    "label": "Make a pretend purchase.",
    "hint": "How can you show which item you would like?",
    "access": "Accept gaze, pointing, AAC, or partner-assisted exchange.",
    "transfer": "Set up a new shop with a large paper token, a toy carrot and a toy cup. Show which item you want and how you will trade.",
    "feedback": "Adult: describe the exchange and the support used. Declining a turn is a valid observation.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Offer token"
      },
      {
        "id": "p2",
        "label": "Communicate a choice"
      },
      {
        "id": "p3",
        "label": "Direct a partner"
      }
    ],
    "stimulus": [
      "Adult setup: a pretend shop offers a toy pear or a cloth bag for one large paper token. Give the child one token."
    ],
    "visual": {
      "uri": "/aivo-studios/social-studies-pre-k.png",
      "alt": "Adult setup: a pretend shop offers a toy pear or a cloth bag for one large paper token. Give the child one token.",
      "width": 540,
      "height": 130
    }
  },
  {
    "id": "coding-pre-k",
    "grade": "Pre-K",
    "subject": "Coding",
    "slug": "coding",
    "skill": "aivo.coding.prek.handle-device-gently",
    "title": "Back to the tablet shelf",
    "goal": "Put the tablet back gently.",
    "tool": "observe",
    "label": "Show how you carry it home.",
    "hint": "Where will the case rest?",
    "access": "Choose a helper or accessible tray, and direct where it goes.",
    "transfer": "A picture book is beside another shelf. Show how you would move the case there and put it flat.",
    "feedback": "An adult notices how the case travels and how it is set down.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Carry the case"
      },
      {
        "id": "p2",
        "label": "Point out the shelf"
      },
      {
        "id": "p3",
        "label": "Direct a helper"
      }
    ],
    "stimulus": [
      "A pretend tablet or light empty case. A clear path to its shelf."
    ],
    "visual": {
      "uri": "/aivo-studios/coding-pre-k.png",
      "alt": "A pretend tablet or light empty case. A clear path to its shelf.",
      "width": 360,
      "height": 130
    }
  },
  {
    "id": "speech-pre-k",
    "grade": "Pre-K",
    "subject": "Speech & communication",
    "slug": "speech",
    "skill": "aivo.speech.prek.choose-between-two",
    "title": "Pick your play basket",
    "goal": "Show which toy you want.",
    "tool": "observe",
    "label": "Partner: notice how the child makes a choice.",
    "hint": "Which one do you want to play with?",
    "access": "Position both choices within the child’s access range; accept gaze without a reaching task.",
    "transfer": "Offer a puppet and a ball. Let the child request one in their own way.",
    "feedback": "Did the item offered match the child’s signal? Allow refusal or another choice.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Touch or handoff"
      },
      {
        "id": "p2",
        "label": "Eye gaze or switch"
      },
      {
        "id": "p3",
        "label": "Voice or AAC"
      },
      {
        "id": "p4",
        "label": "No choice observed"
      }
    ],
    "stimulus": [
      "Offer two objects or picture cards: a toy car and a soft block.",
      "Wait for a choice, offer the matching item, and allow a change."
    ],
    "visual": {
      "uri": "/aivo-studios/speech-pre-k.png",
      "alt": "The left picture shows a toy car. The right picture shows a soft block. Either choice is available.",
      "width": 650,
      "height": 233
    }
  },
  {
    "id": "social-pre-k",
    "grade": "Pre-K",
    "subject": "Social & emotional learning",
    "slug": "social",
    "skill": "aivo.social.prek.exchange-toy-play",
    "title": "A turn with the toy",
    "goal": "Choose whether to offer or receive a toy.",
    "tool": "observe",
    "label": "Partner: record the play action you actually saw.",
    "hint": "Would you like a turn or a pass?",
    "access": "A sign, gaze shift, switch or partner-directed handoff can carry the intent. No eye contact is required.",
    "transfer": "With a puppet and a ball, offer one more opportunity for the child to give, receive or pass.",
    "feedback": "Describe the voluntary action. A pass communicates a choice; it is not a failed turn.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Offered a toy"
      },
      {
        "id": "p2",
        "label": "Received a toy"
      },
      {
        "id": "p3",
        "label": "Signaled pass"
      },
      {
        "id": "p4",
        "label": "Not observed"
      }
    ],
    "stimulus": [
      "During side-by-side play, place a foam ring and a toy bus within reach.",
      "A partner can offer once, wait and accept a pass."
    ],
    "visual": {
      "uri": "/aivo-studios/social-pre-k.png",
      "alt": "During side-by-side play, place a foam ring and a toy bus within reach. A partner can offer once, wait and accept a pass.",
      "width": 360,
      "height": 130
    }
  },
  {
    "id": "geography-pre-k",
    "grade": "Pre-K",
    "subject": "Geography",
    "slug": "geography",
    "skill": "aivo.geography.prek.sort-weather-pictures",
    "title": "Sun spots",
    "goal": "Find the sunny scenes.",
    "tool": "mark",
    "label": "Which places go on the sun mat?",
    "hint": "Where can you spot sunshine?",
    "access": "Point, gaze or direct a partner to the same cards.",
    "transfer": "A playground has falling drops; a porch has bright sunshine. Point to the place for the rain mat.",
    "feedback": "Check the weather clue for each place you chose.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Park"
      },
      {
        "id": "p2",
        "label": "Garden"
      },
      {
        "id": "p3",
        "label": "Path"
      },
      {
        "id": "p4",
        "label": "Yard"
      }
    ],
    "stimulus": [
      "Look at each place. Compare the sky, ground, and shadows."
    ],
    "visual": {
      "uri": "/aivo-studios/geography-pre-k.png",
      "alt": "A bright disk is overhead. The bench casts a sharp shadow. Drops make rings in a puddle beside a plant. A bright disk shines on the path stones. Drops fall around a bucket in the yard.",
      "width": 360,
      "height": 260
    }
  },
  {
    "id": "music-pre-k",
    "grade": "Pre-K",
    "subject": "Music",
    "slug": "music",
    "skill": "aivo.music.prek.find-the-sound",
    "title": "Where did it sound?",
    "goal": "Show where the gentle sound came from.",
    "tool": "observe",
    "label": "How did you point out its place?",
    "hint": "Which side did you notice first?",
    "access": "Use gaze, turning, pointing or AAC for direction. Visual rehearsal measures visual localization only.",
    "transfer": "Ask the adult to switch sides once more. Point, turn or signal where you hear it.",
    "feedback": "An adult records the direction shown and whether a cue helped on each turn.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Look toward the sound"
      },
      {
        "id": "p2",
        "label": "Turn toward it"
      },
      {
        "id": "p3",
        "label": "Point or signal the direction"
      }
    ],
    "stimulus": [
      "An adult softly shakes a closed shaker from one side, out of sight.",
      "Repeat from the other side. Stop if the sound feels uncomfortable."
    ]
  },
  {
    "id": "physical-education-pre-k",
    "grade": "Pre-K",
    "subject": "Physical education",
    "slug": "physical-education",
    "skill": "aivo.physical-education.prek.stop-look-adult",
    "title": "Stop and find the signal",
    "goal": "Move your way, then pause when the signal appears.",
    "tool": "observe",
    "label": "Show the adult how you stop and look.",
    "hint": "Where is the Stop card?",
    "access": "Stop a comfortable movement and signal attention with gaze, body, hand or switch.",
    "transfer": "The adult changes sides with the Stop card. Show how you notice it in the new place.",
    "feedback": "The adult watches for a safe pause and a sign of attention and records help used.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Pause my movement"
      },
      {
        "id": "p2",
        "label": "Turn or look toward the signal"
      },
      {
        "id": "p3",
        "label": "Show I noticed another way"
      }
    ],
    "stimulus": [
      "In a clear space, an adult uses a green Go card and a red Stop card with the words aloud.",
      "Choose a comfortable hand, arm, or body movement."
    ],
    "visual": {
      "uri": "/aivo-studios/physical-education-pre-k.png",
      "alt": "In a clear space, an adult uses a green Go card and a red Stop card with the words aloud. Choose a comfortable hand, arm, or body movement.",
      "width": 360,
      "height": 130
    }
  },
  {
    "id": "world-languages-pre-k",
    "grade": "Pre-K",
    "subject": "World languages",
    "slug": "world-languages",
    "skill": "aivo.world-languages.prek.orient-to-target-song",
    "title": "A song to notice",
    "goal": "Listen and show when the song begins.",
    "tool": "observe",
    "label": "Show how you joined or noticed.",
    "hint": "Listen for the voice to begin again. You can join in your own way.",
    "access": "Use volume control, tactile beat or visible cue. Record which mode was available.",
    "transfer": "Adult: sing the new line “Sol, sol, sale el sol.” Invite a gesture, sound or symbol when the song starts again.",
    "feedback": "Adult: describe what the child did and any cue; a look or a quiet pause does not prove comprehension.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Gesture or look"
      },
      {
        "id": "p2",
        "label": "Move to a beat"
      },
      {
        "id": "p3",
        "label": "Use a symbol"
      },
      {
        "id": "p4",
        "label": "Choose another turn"
      }
    ],
    "stimulus": [
      "Adult: sing this original Spanish line gently on two notes: “Luna, luna, ven aquí.” Pause and sing it again. Invite a response without requiring Spanish speech."
    ]
  },
  {
    "id": "engineering-pre-k",
    "grade": "Pre-K",
    "subject": "Engineering",
    "slug": "engineering",
    "skill": "aivo.engineering.prek.stack-five-tower",
    "title": "A tower that stands",
    "goal": "Build a tower with five blocks.",
    "tool": "observe",
    "label": "Show how you make it stand.",
    "hint": "Where will your first block go?",
    "access": "Direct each placement with gaze or pointing; the partner follows your directions.",
    "transfer": "Try five blocks again on a fresh spot. Show which block you want at the bottom and why.",
    "feedback": "Look at your tower when hands move away. An adult can note what stood and what help you chose.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Stack a block"
      },
      {
        "id": "p2",
        "label": "Direct a partner"
      },
      {
        "id": "p3",
        "label": "Try a new base"
      }
    ],
    "stimulus": [
      "Five soft blocks. A flat mat.",
      "You can build or tell a partner where to put each block."
    ],
    "visual": {
      "uri": "/aivo-studios/engineering-pre-k.png",
      "alt": "Five soft blocks. A flat mat. You can build or tell a partner where to put each block.",
      "width": 650,
      "height": 325
    }
  },
  {
    "id": "executive-function-pre-k",
    "grade": "Pre-K",
    "subject": "Executive function",
    "slug": "executive-function",
    "skill": "aivo.executive-function.prek.sort-two-bins",
    "title": "Two tidy bins",
    "goal": "Put each thing with its kind.",
    "tool": "observe",
    "label": "A partner watches while you sort or tell where each goes.",
    "hint": "Which bin has a picture like the thing you picked?",
    "access": "Point, gaze at a bin, hand over an item or ask a partner to move it.",
    "transfer": "Try two spoons and two socks. Show or tell a partner which things belong together.",
    "feedback": "A partner can record which items you placed or directed and whether you wanted a cue.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Sorted by hand"
      },
      {
        "id": "p2",
        "label": "Directed placement"
      },
      {
        "id": "p3",
        "label": "Chose to stop"
      }
    ],
    "stimulus": [
      "Bring three crayons and three puzzle pieces.",
      "Show two open bins. Label one with a crayon and one with a puzzle piece."
    ],
    "visual": {
      "uri": "/aivo-studios/executive-function-pre-k.png",
      "alt": "Bring three crayons and three puzzle pieces. Show two open bins. Label one with a crayon and one with a puzzle piece.",
      "width": 360,
      "height": 130
    }
  },
  {
    "id": "life-pre-k",
    "grade": "Pre-K",
    "subject": "Life skills",
    "slug": "life",
    "skill": "aivo.life.prek.use-stair-railing",
    "title": "Notice the stair routine",
    "goal": "Show how you use the familiar, permitted steps.",
    "tool": "observe",
    "label": "Partner: record only what you see during the usual trip.",
    "hint": "How do you usually go on this part of the trip?",
    "access": "Observe the existing routine; never require stairs, a new route, unaided movement or repeated performance for the activity.",
    "transfer": "On a picture of a familiar route, show or direct where help is available. This is planning evidence only.",
    "feedback": "Record rail use, pacing and any support separately. A different route is a valid access choice.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Used the rail"
      },
      {
        "id": "p2",
        "label": "Stepped one step at a time"
      },
      {
        "id": "p3",
        "label": "Directed a helper"
      },
      {
        "id": "p4",
        "label": "Stair use not observed"
      }
    ],
    "stimulus": [
      "Only during an ordinary supervised trip on a route approved for this child.",
      "For a child using a ramp or lift, leave stair use unobserved and follow their usual route."
    ]
  },
  {
    "id": "art-pre-k",
    "grade": "Pre-K",
    "subject": "Art",
    "slug": "art",
    "skill": "aivo.art.prek.squeeze-roll-dough",
    "title": "A berry and a coil",
    "goal": "Make two shapes from soft dough.",
    "tool": "observe",
    "label": "Show what you did to the dough.",
    "hint": "What happens when you roll the dough back and forth?",
    "access": "Use adapted tools or direct a partner; the adult records which actions you performed.",
    "transfer": "Start with another piece. Show how you would turn a short lump into a longer shape.",
    "feedback": "The adult records the shapes produced and the help or tools you used.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Squeeze or pat a ball"
      },
      {
        "id": "p2",
        "label": "Roll a long coil"
      },
      {
        "id": "p3",
        "label": "Direct a partner’s tool"
      }
    ],
    "stimulus": [
      "With an adult, put two pieces of soft dough on a mat.",
      "Try squeezing one and rolling the other under a hand or adapted tool."
    ],
    "visual": {
      "uri": "/aivo-studios/art-pre-k.png",
      "alt": "With an adult, put two pieces of soft dough on a mat. Try squeezing one and rolling the other under a hand or adapted tool.",
      "width": 650,
      "height": 325
    }
  },
  {
    "id": "math-k",
    "grade": "K",
    "subject": "Math",
    "slug": "math",
    "skill": "ccss.math.k.cc.b.4c",
    "title": "One more under the cup",
    "goal": "Work out how many are hiding.",
    "tool": "model",
    "label": "Set the hidden total.",
    "hint": "What number comes just after the starting number?",
    "access": "Say the total or change it with one large button.",
    "transfer": "Five counters hide under a bowl. One joins them. Tell or show how many are there now.",
    "feedback": "Check by counting on once from the starting number.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Hidden counters"
      }
    ],
    "stimulus": [
      "Six counters are under a cup.",
      "One more counter slides under it. None come out."
    ],
    "visual": {
      "uri": "/aivo-studios/math-k.png",
      "alt": "The closed cup hides six counters. One loose counter is outside, ready to slide under. The new total is hidden.",
      "width": 650,
      "height": 233
    }
  },
  {
    "id": "reading-k",
    "grade": "K",
    "subject": "Reading",
    "slug": "reading",
    "skill": "ccss.ela.k.rf.2a",
    "title": "A rhyme for shell",
    "goal": "Find two words that rhyme with shell.",
    "tool": "mark",
    "label": "Choose two rhyming words.",
    "hint": "Stretch the end of each word. What do you hear after the first sound?",
    "access": "An adult may speak the words. Pointing or AAC can express the response.",
    "transfer": "Say or select a new word that rhymes with “cake.” A partner may offer lake, leaf, or moon.",
    "feedback": "Say each pair aloud and listen for the matching ending.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "bell"
      },
      {
        "id": "p2",
        "label": "shoe"
      },
      {
        "id": "p3",
        "label": "well"
      },
      {
        "id": "p4",
        "label": "fish"
      }
    ],
    "stimulus": [
      "Say “shell.” Listen to the ending."
    ],
    "audio": [
      {
        "label": "Hear shell",
        "text": "shell",
        "language": "en-US"
      },
      {
        "label": "Hear bell",
        "text": "bell",
        "language": "en-US"
      },
      {
        "label": "Hear shoe",
        "text": "shoe",
        "language": "en-US"
      },
      {
        "label": "Hear well",
        "text": "well",
        "language": "en-US"
      },
      {
        "label": "Hear fish",
        "text": "fish",
        "language": "en-US"
      }
    ]
  },
  {
    "id": "writing-k",
    "grade": "K",
    "subject": "Writing",
    "slug": "writing",
    "skill": "aivo.writing.k.print-first-name",
    "title": "My name on my art",
    "goal": "Write your first name on your artwork.",
    "tool": "sketch",
    "label": "Add your name in your own marks or letters.",
    "hint": "Say or think your name slowly. Which letter do you want to begin with?",
    "access": "Use a stylus, finger, or physical paper. Pointing to letters demonstrates spelling, not handwriting.",
    "transfer": "Make a new name label for a pretend desk or folder. Tell a partner which part you wrote first.",
    "feedback": "An adult can review the marks or letters with the learner. Identify letter formation only from an actual writing sample.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Start here"
      },
      {
        "id": "p2",
        "label": "Space"
      }
    ],
    "stimulus": [
      "Imagine this is the bottom of a drawing you made. Use the name you go by. Keep it private; a short chosen name can be used for this demo."
    ]
  },
  {
    "id": "science-k",
    "grade": "K",
    "subject": "Science",
    "slug": "science",
    "skill": "ngss.k-ess3-3",
    "title": "Leave room for the frogs",
    "goal": "Help a frog keep its home.",
    "tool": "sketch",
    "label": "Show a way for walkers to protect this place.",
    "hint": "Where could walkers go without stepping on flowers?",
    "access": "Place named picture symbols or direct someone to draw.",
    "transfer": "A nest is in tall grass beside a path. Tell a visitor one way to protect it and why.",
    "feedback": "Point to your drawing and show how your idea helps the frog.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Path"
      },
      {
        "id": "p2",
        "label": "Flowers"
      },
      {
        "id": "p3",
        "label": "Frog"
      },
      {
        "id": "p4",
        "label": "Trail sign"
      }
    ],
    "stimulus": [
      "A path goes around a pond. Flowers grow beside it. Frogs hide in those flowers."
    ]
  },
  {
    "id": "social-studies-k",
    "grade": "K",
    "subject": "Social studies",
    "slug": "social-studies",
    "skill": "c3.k2.d4.com.4",
    "title": "Ask about the weather chart",
    "goal": "Ask how a classmate knows.",
    "tool": "compose",
    "label": "Ask Sam about the claim.",
    "hint": "What would you like Sam to point out on the chart?",
    "access": "Read the two lines aloud. Accept a spoken, signed or symbol-built question.",
    "transfer": "A classmate says the bike rack is busier today. Ask one question about how they know.",
    "feedback": "Does your question ask for something that could help check Sam’s idea?",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "My question"
      },
      {
        "id": "p2",
        "label": "What Sam could show me"
      }
    ],
    "stimulus": [
      "Sam says, “We saw more cloudy days.” The class has a chart with a symbol for each day."
    ]
  },
  {
    "id": "coding-k",
    "grade": "K",
    "subject": "Coding",
    "slug": "coding",
    "skill": "csta.1a-da-06",
    "title": "One fruit basket, two records",
    "goal": "Show the same fruit counts two ways.",
    "tool": "model",
    "label": "Set both records to match the basket.",
    "hint": "What should stay the same when tallies turn into blocks?",
    "access": "Use physical counters, or adjust four named number controls.",
    "transfer": "A new basket holds three apples and one banana. Describe or draw a tally record and a block record of that basket.",
    "feedback": "Count each kind of fruit once. Compare the two records for that fruit.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Apple tallies"
      },
      {
        "id": "p2",
        "label": "Banana tallies"
      },
      {
        "id": "p3",
        "label": "Apple tower blocks"
      },
      {
        "id": "p4",
        "label": "Banana tower blocks"
      }
    ],
    "stimulus": [
      "Basket: apple, apple, apple, apple; banana, banana.",
      "In a tally record each mark stands for one fruit. In a tower each block stands for one fruit."
    ],
    "visual": {
      "uri": "/aivo-studios/coding-k.png",
      "alt": "The basket contains four apples and two bananas. Tally records and block towers have not been filled.",
      "width": 650,
      "height": 229
    }
  },
  {
    "id": "speech-k",
    "grade": "K",
    "subject": "Speech & communication",
    "slug": "speech",
    "skill": "aivo.speech.k.easy-first-sounds",
    "title": "A comfortable start",
    "goal": "Notice two different ways a word can start.",
    "tool": "observe",
    "label": "Partner: record the listening choice and play turn.",
    "hint": "Which card fits the start you heard?",
    "access": "Point, gaze or use AAC; optional speech production requires separate SLP observation. Without models, record not observed.",
    "transfer": "Using a fresh pair of starts for “sock,” choose the card that fits and take a play turn.",
    "feedback": "Note which model was heard and the choice made. A listening choice describes recognition only.",
    "course": "Echo Early Communication & Fluency Practice (SLP-Scoped)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Identified a start"
      },
      {
        "id": "p2",
        "label": "Took a play turn"
      },
      {
        "id": "p3",
        "label": "Requested another model"
      },
      {
        "id": "p4",
        "label": "Not observed"
      }
    ],
    "stimulus": [
      "With the learner’s SLP or assigned model, listen to gentle and tense starts for “mitten.”",
      "Offer two cards: gentle wave and sharp edge. Use the chosen card in a toy turn."
    ]
  },
  {
    "id": "social-k",
    "grade": "K",
    "subject": "Social & emotional learning",
    "slug": "social",
    "skill": "aivo.sel.k.stay-with-choice",
    "title": "Stay with a play choice",
    "goal": "Help Olive stay with tiles until the check-in.",
    "tool": "compose",
    "label": "Make Olive a now-and-next card.",
    "hint": "What can Olive tell herself when she sees the sand?",
    "access": "Choose objects or picture symbols; a partner can enter Olive’s two choices without asking for speech.",
    "transfer": "Max chose a puzzle and hopes to paint after the bell. Make a now-and-next reminder for Max.",
    "feedback": "Does the card keep Olive’s current choice visible and leave a later choice open?",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Now"
      },
      {
        "id": "p2",
        "label": "After the chime"
      }
    ],
    "stimulus": [
      "Olive chose tiles. The sand tray opens before the chime.",
      "Olive still wants to finish the tower and try sand later."
    ]
  },
  {
    "id": "geography-k",
    "grade": "K",
    "subject": "Geography",
    "slug": "geography",
    "skill": "aivo.geography.k.sort-transport-modes",
    "title": "Travel paths",
    "goal": "Mark the vehicles that use the land corridor.",
    "tool": "mark",
    "label": "Which vehicles go on the road?",
    "hint": "What touches the road?",
    "access": "Point to a vehicle or name it using AAC.",
    "transfer": "A canoe floats and a glider soars. Tell which corridor each uses and why.",
    "feedback": "Check where each vehicle can travel, then say one clue.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Passenger ferry"
      },
      {
        "id": "p2",
        "label": "Bicycle"
      },
      {
        "id": "p3",
        "label": "Hot-air balloon"
      },
      {
        "id": "p4",
        "label": "Dump truck"
      }
    ],
    "stimulus": [
      "Map key: land means a road; water means a channel; air means the sky.",
      "A bicycle and a dump truck have wheels; a ferry floats; a balloon rises."
    ]
  },
  {
    "id": "music-k",
    "grade": "K",
    "subject": "Music",
    "slug": "music",
    "skill": "aivo.music.k.match-dynamic-cards",
    "title": "Big sound, slow beat",
    "goal": "Choose two words for each rhythm.",
    "tool": "mark",
    "label": "Mark the two words you hear for A and the two for B.",
    "hint": "Can the claps get stronger while staying far apart?",
    "access": "Use spoken or raised loudness and tempo cards; reading the cue is score interpretation.",
    "transfer": "A partner makes four soft, widely spaced claps. Give one word for strength and one for speed.",
    "feedback": "Each rhythm should have one loudness word and one speed word.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "A loud"
      },
      {
        "id": "p2",
        "label": "A quiet"
      },
      {
        "id": "p3",
        "label": "A fast"
      },
      {
        "id": "p4",
        "label": "A slow"
      },
      {
        "id": "p5",
        "label": "B loud"
      },
      {
        "id": "p6",
        "label": "B quiet"
      },
      {
        "id": "p7",
        "label": "B fast"
      },
      {
        "id": "p8",
        "label": "B slow"
      }
    ],
    "stimulus": [
      "Loud or quiet tells how strong the sound is. Fast or slow tells how quickly beats arrive."
    ],
    "audio": [
      {
        "label": "Play rhythm A",
        "uri": "/aivo-studios/rhythm-a.wav"
      },
      {
        "label": "Play rhythm B",
        "uri": "/aivo-studios/rhythm-b.wav"
      }
    ]
  },
  {
    "id": "physical-education-k",
    "grade": "K",
    "subject": "Physical education",
    "slug": "physical-education",
    "skill": "aivo.physical-education.k.trap-large-ball",
    "title": "Catch it softly",
    "goal": "Stop a slowly rolled soft ball at your body or tray.",
    "tool": "observe",
    "label": "Show how you track and control each roll.",
    "hint": "Where will the rolling ball meet your target?",
    "access": "Use a soft large ball and an accessible tray. An authorized adult observes actual control.",
    "transfer": "Ask the adult to vary the starting side on another slow roll. Show how you adapt your tracking.",
    "feedback": "The observer counts clean traps on well-delivered rolls and notes the support used.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Watch or track the ball"
      },
      {
        "id": "p2",
        "label": "Cushion it against body or tray"
      },
      {
        "id": "p3",
        "label": "Signal for an adjusted delivery"
      }
    ],
    "stimulus": [
      "With an authorized adult, set a soft, large ball and a steady tray or body-height target in a clear lane.",
      "The adult sends three gentle, reachable rolls at the agreed height."
    ]
  },
  {
    "id": "world-languages-k",
    "grade": "K",
    "subject": "World languages",
    "slug": "world-languages",
    "skill": "aivo.world-languages.k.join-song-dance",
    "title": "My turn in the rhythm",
    "goal": "Join the game when the Spanish cue invites you.",
    "tool": "observe",
    "label": "Show your turn.",
    "hint": "Wait for the pause in the chant. What could your turn sound or look like?",
    "access": "Use a visible rhythm with Spanish cues. A partner may carry out a learner-directed movement.",
    "transfer": "Adult: chant “Yo toco la mesa. Ahora tú.” Take turns tapping a table or signaling the beat.",
    "feedback": "Adult: note whether the learner joined on the cue and what support was used.",
    "course": "Exploratory Spanish — Novice Low (ACTFL proficiency decoupled from chronological age)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Clap or tap"
      },
      {
        "id": "p2",
        "label": "Move a switch"
      },
      {
        "id": "p3",
        "label": "Signal a partner"
      },
      {
        "id": "p4",
        "label": "Use a gesture"
      }
    ],
    "stimulus": [
      "Adult: chant “Yo doy palmas. Ahora tú.” Clap once and pause for a turn. A partner can demonstrate on a first round."
    ]
  },
  {
    "id": "engineering-k",
    "grade": "K",
    "subject": "Engineering",
    "slug": "engineering",
    "skill": "ngss.engineering.k.ets1",
    "title": "Why won't it open?",
    "goal": "Ask about the lunchbox problem.",
    "tool": "compose",
    "label": "Tell what happened, then ask a question.",
    "hint": "What would you like to find out from the child?",
    "access": "Point to a problem symbol and dictate the question.",
    "transfer": "A water-bottle lid is too smooth for a child to turn. Tell the problem and ask a question before designing a new lid.",
    "feedback": "Your question should help someone understand what makes opening this lunchbox hard.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "The trouble"
      },
      {
        "id": "p2",
        "label": "My question"
      }
    ],
    "stimulus": [
      "A child pushes a lunchbox clip. It stays shut.",
      "The clip is hard to squeeze."
    ]
  },
  {
    "id": "executive-function-k",
    "grade": "K",
    "subject": "Executive function",
    "slug": "executive-function",
    "skill": "aivo.executive-function.k.work-until-timer-ends",
    "title": "When the timer ends",
    "goal": "Stop at the cue and choose what to do next.",
    "tool": "observe",
    "label": "Look at the pages, signal your choice and try it.",
    "hint": "What does your page look like when the timer stops?",
    "access": "Use a visual cue, vibration or a partner’s signal. Respond with a card, gaze, gesture or words.",
    "transfer": "Your building timer ends while your tower needs a roof. Show or tell what you will do next.",
    "feedback": "A partner can note the choice you made and what you did next. Any of the three choices can fit.",
    "course": "Compass Early Executive Skills",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Checked the pages"
      },
      {
        "id": "p2",
        "label": "Chose a next step"
      },
      {
        "id": "p3",
        "label": "Showed the next step"
      }
    ],
    "stimulus": [
      "Pretend you are coloring a book. One page is done, one is half done.",
      "A partner shows the timer at zero. You can keep working, pause or ask for help."
    ]
  },
  {
    "id": "life-k",
    "grade": "K",
    "subject": "Life skills",
    "slug": "life",
    "skill": "aivo.life.k.eat-with-utensils",
    "title": "Choose a useful utensil",
    "goal": "Choose what would help a character manage lunch.",
    "tool": "observe",
    "label": "Partner: record the choices the learner makes or directs.",
    "hint": "What tool would you like to try for this food?",
    "access": "Use clean props, picture choice or partner-directed action. Eating and fine-motor performance are optional.",
    "transfer": "At a pretend meal with soup, soft potato and a small splash, choose tools and show or direct one cleanup step.",
    "feedback": "Look for a workable food-and-tool match and a calm response to the spill. An adapted tool is equally valid.",
    "course": "Compass Early Daily Living",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Tool for applesauce"
      },
      {
        "id": "p2",
        "label": "Tool for broccoli"
      },
      {
        "id": "p3",
        "label": "Response to spill"
      },
      {
        "id": "p4",
        "label": "Not observed"
      }
    ],
    "stimulus": [
      "Pretend meal: applesauce, broccoli pieces and a small spill.",
      "Tools: spoon, thick-grip spoon, fork, napkin and a help card."
    ]
  },
  {
    "id": "art-k",
    "grade": "K",
    "subject": "Art",
    "slug": "art",
    "skill": "aivo.art.k.signal-work-done",
    "title": "My finished mark",
    "goal": "Choose when your picture is ready.",
    "tool": "sketch",
    "label": "Make your picture and add your own finish mark when you decide.",
    "hint": "Is there anything else you want in your picture?",
    "access": "Indicate your finish decision with an icon, gaze, mark or a partner-scribed message.",
    "transfer": "Imagine your next picture still needs a sun. Tell where it belongs now: Still Working or Finished. What would let you decide later?",
    "feedback": "Point to the mark or signal that shows you chose to finish.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Circle"
      },
      {
        "id": "p2",
        "label": "Leaf"
      },
      {
        "id": "p3",
        "label": "My finished mark"
      }
    ],
    "stimulus": [
      "Draw something you like, or place a symbol. Pause and look.",
      "You can add another detail or decide the picture is finished."
    ]
  },
  {
    "id": "math-1",
    "grade": "1",
    "subject": "Math",
    "slug": "math",
    "skill": "ccss.math.1.nbt.b.2",
    "title": "Build a two-digit number",
    "goal": "Build forty-two in tens and ones.",
    "tool": "model",
    "label": "Choose the rods and loose cubes.",
    "hint": "Which digit tells you how many rods to use?",
    "access": "Set the counts with arrow keys or direct a partner using rods.",
    "transfer": "A box holds 53 buttons. Tell how many tens and how many ones show that total.",
    "feedback": "Count the rods by tens, then count on with the cubes.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Tens rods"
      },
      {
        "id": "p2",
        "label": "Single cubes"
      }
    ],
    "stimulus": [
      "One rod stands for ten cubes.",
      "A single cube stands for one."
    ],
    "visual": {
      "uri": "/aivo-studios/math-1.png",
      "alt": "One rod is divided into ten cube units. A separate single cube is the same size as one rod unit.",
      "width": 650,
      "height": 174
    }
  },
  {
    "id": "reading-1",
    "grade": "1",
    "subject": "Reading",
    "slug": "reading",
    "skill": "ccss.ela.1.rf.4c",
    "title": "A word that fits",
    "goal": "Fix the word that changes what happened.",
    "tool": "compose",
    "label": "Show the correction and the clue.",
    "hint": "Look at the last letter of the word you heard. Now check the printed word.",
    "access": "Read instructions aloud if needed. Voicing the printed target supplies decoding support; record that help.",
    "transfer": "Printed: “Mia pulled on her boots before stepping into the mud.” A reader says “mug.” Give the word and a clue.",
    "feedback": "Read the line again. Does your word match both the letters and the action?",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Word on the page"
      },
      {
        "id": "p2",
        "label": "Clue that supports my correction"
      }
    ],
    "stimulus": [
      "Printed line: The duck slid into the pond and began to swim.",
      "A reader said: “The duck slid into the pan and began to swim.”"
    ]
  },
  {
    "id": "writing-1",
    "grade": "1",
    "subject": "Writing",
    "slug": "writing",
    "skill": "ccss.writing.1.w.1",
    "title": "Choose our next book",
    "goal": "Give your book choice and a reason.",
    "tool": "compose",
    "label": "Tell the class what you think.",
    "hint": "What might a classmate learn or enjoy about that book?",
    "access": "A learner may dictate, use symbols or type. Preserve their own words.",
    "transfer": "Choose between a book on clouds and one on bird nests for a rainy-day read. Give a new reason.",
    "feedback": "Check that the reason fits the particular book you picked.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "My book choice"
      },
      {
        "id": "p2",
        "label": "My reason"
      }
    ],
    "stimulus": [
      "Two invented covers: Night Bugs shows insects under a porch light. Bridge Builders shows children making paper bridges. Choose a book for your class shelf."
    ]
  },
  {
    "id": "science-1",
    "grade": "1",
    "subject": "Science",
    "slug": "science",
    "skill": "ngss.1-ps4-1",
    "title": "See a sound",
    "goal": "Explain what made a bell ring.",
    "tool": "compose",
    "label": "Tell what the bead showed you.",
    "hint": "What changed at the same time as the sound?",
    "access": "Retell the two moments with movement symbols or short spoken phrases.",
    "transfer": "A plucked rubber band makes a sound. When the band is held still the sound stops. What do these observations suggest?",
    "feedback": "Use what happened in both observations to explain the moving bell.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "While it rang"
      },
      {
        "id": "p2",
        "label": "After it stopped"
      }
    ],
    "stimulus": [
      "A bell rings and a bead touching it jiggles.",
      "A hand stills the bell. The ringing stops and the bead rests."
    ]
  },
  {
    "id": "social-studies-1",
    "grade": "1",
    "subject": "Social studies",
    "slug": "social-studies",
    "skill": "aivo.social-studies.1.my-places-map",
    "title": "My pretend neighborhood",
    "goal": "Build a map with three places.",
    "tool": "board",
    "label": "Place each landmark to show the street.",
    "hint": "Trace a trip from one end to the other. Which place will you pass?",
    "access": "Use keyboard placement or direct a partner. Use a fictional home, never a home address.",
    "transfer": "In a different neighborhood the park is between the shop and the clinic. Describe or draw the route from shop to clinic.",
    "feedback": "Compare the order on your map with the description. A left-to-right or right-to-left journey can fit.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Home"
      },
      {
        "id": "p2",
        "label": "Library"
      },
      {
        "id": "p3",
        "label": "School"
      }
    ],
    "stimulus": [
      "In this made-up neighborhood, the library is between home and school on the same street. Choose which end to start from."
    ]
  },
  {
    "id": "coding-1",
    "grade": "1",
    "subject": "Coding",
    "slug": "coding",
    "skill": "csta.depth.1.ap.11",
    "title": "Program a toy rover",
    "goal": "Put the rover's moves in order.",
    "tool": "order",
    "label": "Use each command once to reach C2.",
    "hint": "What is directly in front of the rover before any turn?",
    "access": "Trace a toy by touch or order the named commands with buttons.",
    "transfer": "From A1 facing up, reach C2 without entering B1. Describe the turns and moves you would give the rover.",
    "feedback": "Trace position and facing after every tile; the path must miss the block and end at the named goal.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p4",
        "label": "Move forward one"
      },
      {
        "id": "p2",
        "label": "Turn right"
      },
      {
        "id": "p1",
        "label": "Move forward two"
      },
      {
        "id": "p3",
        "label": "Turn left"
      }
    ],
    "stimulus": [
      "Start at square A1 facing right. Columns go A, B, C from left to right; row 2 is above row 1.",
      "B1 is blocked. The goal is C2. A turn rotates the rover in place."
    ]
  },
  {
    "id": "speech-1",
    "grade": "1",
    "subject": "Speech & communication",
    "slug": "speech",
    "skill": "aivo.speech.1.produce-s-z-l",
    "title": "Hear where /l/ lands",
    "goal": "Put the words in order of where you hear /l/.",
    "tool": "order",
    "label": "Arrange one word per sound position.",
    "hint": "Where do you hear /l/ in each word?",
    "access": "Replay a partner’s model or use a switch to order. These responses show sound awareness, not articulation.",
    "transfer": "A partner says “leaf,” “yellow,” and “bell.” Show where you hear /l/ in each.",
    "feedback": "Listen through the whole word; each position needs one example.",
    "course": "Echo Speech Sound Awareness & Practice (SLP-Scoped)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Melon"
      },
      {
        "id": "p2",
        "label": "Snail"
      },
      {
        "id": "p3",
        "label": "Lantern"
      }
    ],
    "stimulus": [
      "A partner reads: melon, snail, lantern.",
      "Sort by the /l/ sound: beginning, middle, then end."
    ],
    "audio": [
      {
        "label": "Hear melon",
        "text": "melon",
        "language": "en-US"
      },
      {
        "label": "Hear snail",
        "text": "snail",
        "language": "en-US"
      },
      {
        "label": "Hear lantern",
        "text": "lantern",
        "language": "en-US"
      }
    ]
  },
  {
    "id": "social-1",
    "grade": "1",
    "subject": "Social & emotional learning",
    "slug": "social",
    "skill": "casel.g1.self_awareness.body_clues",
    "title": "Read a character’s body clues",
    "goal": "Connect something you see to a possible feeling.",
    "tool": "compose",
    "label": "Separate your observation from your guess.",
    "hint": "What could you point to in the drawing if someone asked about your idea?",
    "access": "Use body-outline symbols or feeling cards; work only with the fictional character.",
    "transfer": "A cartoon character taps a foot while waiting beside a stage. Give one possible feeling and the clue supporting it.",
    "feedback": "Use a visible clue and allow another reasonable interpretation.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "A clue I notice"
      },
      {
        "id": "p2",
        "label": "One possible feeling"
      }
    ],
    "stimulus": [
      "In a drawing, Nia holds her hands close and looks toward a new classroom door.",
      "No thought bubble tells us how Nia feels."
    ]
  },
  {
    "id": "geography-1",
    "grade": "1",
    "subject": "Geography",
    "slug": "geography",
    "skill": "aivo.geography.1.site-class-item",
    "title": "A quiet place to listen",
    "goal": "Place a listening corner on the classroom map.",
    "tool": "board",
    "label": "Place the corner, then explain two clues to a partner.",
    "hint": "Which square has power and an open path?",
    "access": "Name a row and column; a partner can place your token.",
    "transfer": "On a new map the outlet moves to C3, D3 loses power, and the aisle still reaches both. Give the new site and two reasons.",
    "feedback": "Check your coordinate against the outlet, the sound and the path.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Listening corner"
      }
    ],
    "stimulus": [
      "Use columns A–D and rows 1–3. A1 has music; B1 is the exit.",
      "A wide, clear aisle reaches C3 and D3; only D3 has an outlet.",
      "The corner needs power, quiet and a clear route."
    ]
  },
  {
    "id": "music-1",
    "grade": "1",
    "subject": "Music",
    "slug": "music",
    "skill": "aivo.music.1.move-to-sections",
    "title": "When the music changes",
    "goal": "Use one motion for A and another for B.",
    "tool": "observe",
    "label": "Signal each section as it arrives.",
    "hint": "What change tells you to switch?",
    "access": "Switch cards, gestures or gaze markers at the section change. Visual cues support form rehearsal.",
    "transfer": "A partner plays B, then A, then B using the same patterns. Show the matching moves in that new order.",
    "feedback": "An observer checks that your signal changes with the section and returns when A comes back.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Hold the A gesture"
      },
      {
        "id": "p2",
        "label": "Switch for B"
      },
      {
        "id": "p3",
        "label": "Return to the A gesture"
      }
    ],
    "stimulus": [
      "A partner plays A: four even claps; B: four quick pairs; A: four even claps.",
      "Choose two comfortable gestures or two cards before starting."
    ]
  },
  {
    "id": "physical-education-1",
    "grade": "1",
    "subject": "Physical education",
    "slug": "physical-education",
    "skill": "aivo.physical-education.1.chart-feelings-movement",
    "title": "Before and after play",
    "goal": "Place the story feelings in time order.",
    "tool": "order",
    "label": "Put Ana’s before-feeling first and her after-feeling second.",
    "hint": "Which feeling came before Ana tried the pass?",
    "access": "Use story cards or AAC. Personal feelings stay private.",
    "transfer": "Sam feels excited before joining, then disappointed when play ends early. Name the before and after feelings for Sam.",
    "feedback": "Check each feeling against what Ana said at that moment.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Proud"
      },
      {
        "id": "p2",
        "label": "Nervous"
      }
    ],
    "stimulus": [
      "Before the game Ana worries she will miss and says her tummy feels tight.",
      "After she makes her first pass she smiles and says, “I did that!”"
    ]
  },
  {
    "id": "world-languages-1",
    "grade": "1",
    "subject": "World languages",
    "slug": "world-languages",
    "skill": "aivo.world-languages.1.match-symbols-sounds",
    "title": "Spanish sign hunt",
    "goal": "Find the Spanish sign for a door.",
    "tool": "mark",
    "label": "Choose one written sign.",
    "hint": "Say or recall the object name. Look for its opening syllable on a sign.",
    "access": "Use large text and independent pointing. Reading the target sign aloud supplies word-recognition support.",
    "transfer": "Your pretend classroom now needs a sign for a book. Choose or say one of these: silla, libro, mesa.",
    "feedback": "Compare the whole printed word with the object you intended to label.",
    "course": "Elementary Spanish Literacy — Novice Low (ACTFL proficiency decoupled from chronological age)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "mesa"
      },
      {
        "id": "p2",
        "label": "puerta"
      },
      {
        "id": "p3",
        "label": "libro"
      }
    ],
    "stimulus": [
      "A pretend building needs signs for a table, a door and a book. Choose the written sign that labels a door."
    ]
  },
  {
    "id": "engineering-1",
    "grade": "1",
    "subject": "Engineering",
    "slug": "engineering",
    "skill": "aivo.engineering.1.lever-lift-books",
    "title": "Lift with a pivot",
    "goal": "Choose where the pivot helps most.",
    "tool": "mark",
    "label": "Which pivot would need the smallest push to lift the block?",
    "hint": "Where would your hand have the longest distance from the pivot?",
    "access": "Use a tactile ruler or hear both lever-arm descriptions.",
    "transfer": "The pivot moves from halfway toward your hand. Explain what should happen to the push needed to lift the same block.",
    "feedback": "Compare the hand-to-pivot and block-to-pivot distances before checking your choice.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Near the hand: C"
      },
      {
        "id": "p2",
        "label": "Halfway: B"
      },
      {
        "id": "p3",
        "label": "Near the block: A"
      }
    ],
    "stimulus": [
      "A ruler rests on a movable pivot. A small block is at the left end. Your hand presses the right end.",
      "Pivot A sits close to the block, B halfway, C close to the hand."
    ],
    "visual": {
      "uri": "/aivo-studios/engineering-1.png",
      "alt": "A ruler supports a small block at its left end and is pressed at its right end. Three alternative pivots are shown: A near the block, B halfway, and C near the hand. Test one position at a time.",
      "width": 650,
      "height": 226
    }
  },
  {
    "id": "executive-function-1",
    "grade": "1",
    "subject": "Executive function",
    "slug": "executive-function",
    "skill": "aivo.executive-function.1.try-second-way",
    "title": "Reach the rolling ball",
    "goal": "Try a different way after one idea fails.",
    "tool": "compose",
    "label": "Choose another way and tell what would change.",
    "hint": "What could change about where you stand, what you use or whom you ask?",
    "access": "Point to a prop, act it out with a toy or dictate the two parts.",
    "transfer": "A paper tower falls twice with a narrow base. Tell or show one change you would try and what you would watch.",
    "feedback": "Check that your next move differs from the first and keeps you outside the bench.",
    "course": "Compass Early Executive Skills",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "New way to reach the ball"
      },
      {
        "id": "p2",
        "label": "How I would check it worked"
      }
    ],
    "stimulus": [
      "A soft ball rolled under a low bench. Reaching from the front did not work.",
      "The back is open. A partner and a long foam noodle are nearby. Stay outside the bench."
    ]
  },
  {
    "id": "life-1",
    "grade": "1",
    "subject": "Life skills",
    "slug": "life",
    "skill": "aivo.life.1.report-a-problem",
    "title": "Tell a helper what happened",
    "goal": "Help Sam report a playground problem.",
    "tool": "compose",
    "label": "Make Sam’s message to the helper.",
    "hint": "What would Coach Riley need to know to find Sam?",
    "access": "Combine symbols or point to the location; a partner can relay the learner’s message without changing it.",
    "transfer": "In a pretend library, the headphones at table two break. Show a librarian what happened and where.",
    "feedback": "The message should reach an appropriate adult and include enough detail for the adult to respond.",
    "course": "Compass Early Daily Living & Self-Advocacy",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Who to tell"
      },
      {
        "id": "p2",
        "label": "What happened and where"
      }
    ],
    "stimulus": [
      "Sam scraped an elbow by the red slide. Coach Riley is supervising.",
      "Picture choices include elbow, slide, coach and help."
    ]
  },
  {
    "id": "art-1",
    "grade": "1",
    "subject": "Art",
    "slug": "art",
    "skill": "aivo.art.1.repeat-simple-pattern",
    "title": "A border that repeats",
    "goal": "Make four repeats of two different motifs.",
    "tool": "board",
    "label": "Build an eight-place pattern for the frame.",
    "hint": "Which motif follows the first one every time?",
    "access": "Place symbols or direct placements; name your two motifs.",
    "transfer": "A new border starts leaf, dot, leaf, dot. Name or point to the next four motifs.",
    "feedback": "Read the border in order and check that the same pair appears four times.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Circle"
      },
      {
        "id": "p2",
        "label": "Triangle"
      }
    ],
    "stimulus": [
      "Use circles and triangles as paper-frame stamps.",
      "On the blank grid, fill row 1 from A to F, then continue at A2 and B2."
    ]
  },
  {
    "id": "math-2",
    "grade": "2",
    "subject": "Math",
    "slug": "math",
    "skill": "ccss.math.2.oa.b.2",
    "title": "Cross the ten",
    "goal": "Work through ten on the way to each answer.",
    "tool": "model",
    "label": "Set the two finishing totals.",
    "hint": "How many steps take the starting number to ten?",
    "access": "Move counters or dictate your totals and the split.",
    "transfer": "Work out 9 + 6. Say which part of 6 you used to get to ten.",
    "feedback": "Check each finish by reversing the move; then describe how ten helped.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "First tray"
      },
      {
        "id": "p2",
        "label": "Second tray"
      }
    ],
    "stimulus": [
      "First tray: 8 red beads and 7 blue beads.",
      "Second tray: 13 beads. Take away 5."
    ]
  },
  {
    "id": "reading-2",
    "grade": "2",
    "subject": "Reading",
    "slug": "reading",
    "skill": "ccss.ela.2.rf.3b",
    "title": "Vowel-team detectives",
    "goal": "Find the words with the vowel sound in coin.",
    "tool": "mark",
    "label": "Mark the two words with that sound.",
    "hint": "Look for the vowel pair and blend it with the sounds around it.",
    "access": "Enlarge letters or use a reading window. Audio modeling makes the decoding attempt supported.",
    "transfer": "Read “claw,” “sour,” and “draw.” Say or indicate the two that share a vowel sound.",
    "feedback": "Read each marked word and compare its middle sound with the one in coin.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "soil"
      },
      {
        "id": "p2",
        "label": "saw"
      },
      {
        "id": "p3",
        "label": "join"
      },
      {
        "id": "p4",
        "label": "cloud"
      }
    ],
    "stimulus": [
      "Read these word cards. Focus on the middle sound."
    ]
  },
  {
    "id": "writing-2",
    "grade": "2",
    "subject": "Writing",
    "slug": "writing",
    "skill": "ccss.writing.2.l.2a",
    "title": "Edit the picnic note",
    "goal": "Fix the names that need capital letters.",
    "tool": "compose",
    "label": "Edit and explain one choice.",
    "hint": "Look separately for a day, a holiday, a place and the spelling on the product label.",
    "access": "Offer a keyboard or letter board with upper/lower case. Disable autocapitalization for independent evidence.",
    "transfer": "Edit: “on monday we visited oak park for earth day.” Explain one capital you added.",
    "feedback": "Check the first word, each part of the proper names, and the product’s exact spelling.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "My corrected sentence"
      },
      {
        "id": "p2",
        "label": "One name I changed and why"
      }
    ],
    "stimulus": [
      "Fictional journal: “on saturday we took glowpop juice to pine lake for new year’s day.” GlowPop is the product spelling on its label. Pine Lake is this place’s name."
    ]
  },
  {
    "id": "science-2",
    "grade": "2",
    "subject": "Science",
    "slug": "science",
    "skill": "ngss.2-ps1-1",
    "title": "Sort the same materials twice",
    "goal": "Sort the materials by two different properties.",
    "tool": "compose",
    "label": "List the materials that pass each test.",
    "hint": "Can something be in both groups?",
    "access": "Point to named material cards or dictate the lists independently.",
    "transfer": "A new sheet soaks up a drop and blocks the light. Describe the two groups it belongs in.",
    "feedback": "Check each material against each observation separately.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Soaked up the drop"
      },
      {
        "id": "p2",
        "label": "Let some light through"
      }
    ],
    "stimulus": [
      "In the drop test, cotton and paper soak up water; foil and clear plastic hold a drop.",
      "In the light test, a spot shows behind thin paper and clear plastic, but not behind the thick cotton or foil."
    ],
    "table": {
      "caption": "Two recorded tests",
      "rows": [
        [
          "Material",
          "Water drop",
          "Light behind it"
        ],
        [
          "Thick cotton",
          "Soaks in",
          "No spot"
        ],
        [
          "Thin paper",
          "Soaks in",
          "Spot"
        ],
        [
          "Foil",
          "Holds drop",
          "No spot"
        ],
        [
          "Clear plastic",
          "Holds drop",
          "Spot"
        ]
      ]
    }
  },
  {
    "id": "social-studies-2",
    "grade": "2",
    "subject": "Social studies",
    "slug": "social-studies",
    "skill": "aivo.social-studies.2.local-landmark-story",
    "title": "Read a landmark plaque",
    "goal": "Find who is honored and what the plaque leaves out.",
    "tool": "compose",
    "label": "Make a source note.",
    "hint": "Find the words after “honors.” Which detail might you need from another source?",
    "access": "Allow the plaque to be read aloud and the source note to be dictated.",
    "transfer": "New imagined plaque: “This orchard honors the families who saved seeds during the dry summer.” Explain who is honored and ask one follow-up question.",
    "feedback": "Check that your answer stays with the plaque and keeps your question separate.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Who or what it honors"
      },
      {
        "id": "p2",
        "label": "Words that tell me"
      },
      {
        "id": "p3",
        "label": "One question the plaque leaves open"
      }
    ],
    "stimulus": [
      "Imaginary plaque: “River Steps honors the ferry crews who carried neighbors across the water before the footbridge opened.” Marker installed by the fictional River Club."
    ]
  },
  {
    "id": "coding-2",
    "grade": "2",
    "subject": "Coding",
    "slug": "coding",
    "skill": "csta.depth.2.ni.04",
    "title": "A fictional login",
    "goal": "Help a story character protect their sign-in.",
    "tool": "mark",
    "label": "Pick the strongest pretend choice from these three.",
    "hint": "Which choice is long and least connected to what others know about Pip?",
    "access": "Hear the fictional choices or point to an option; entry of credentials is unnecessary.",
    "transfer": "Ari wants to share a drawing. A friend asks for Ari's password. Say what Ari could do instead. Use no real sign-in details.",
    "feedback": "Compare length and predictability. Tell how Pip could show the comic without giving away a login.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "PipMay"
      },
      {
        "id": "p2",
        "label": "rabbit"
      },
      {
        "id": "p3",
        "label": "Harbor!Velvet92Orbit"
      }
    ],
    "stimulus": [
      "These are pretend choices for a classroom comic character named Pip. Never enter a real password.",
      "Pip likes rabbits and was born in May."
    ]
  },
  {
    "id": "speech-2",
    "grade": "2",
    "subject": "Speech & communication",
    "slug": "speech",
    "skill": "aivo.speech.2.hum-into-words",
    "title": "Follow a gentle glide",
    "goal": "Identify a gentle start and choose what the character can do next.",
    "tool": "observe",
    "label": "Partner: record the listening choice and next-step choice.",
    "hint": "Which model lets the hum continue into the word?",
    "access": "Gaze or AAC can show listening and support choices. Do not require vocal imitation; without audio, leave listening unobserved.",
    "transfer": "With two new SLP-provided models for “more,” indicate the gentle glide and choose how to pause practice if needed.",
    "feedback": "Check the choice against the modeled sound. Describe the next action; leave vocal quality to the SLP.",
    "course": "Echo Healthy Voice & Communication Practice (SLP-Scoped)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Matched gentle glide"
      },
      {
        "id": "p2",
        "label": "Chose a pause or drink"
      },
      {
        "id": "p3",
        "label": "Requested replay"
      },
      {
        "id": "p4",
        "label": "Not observed"
      }
    ],
    "stimulus": [
      "SLP-guided listening: one model starts abruptly; the other glides from a gentle hum into “moon.”",
      "The character signals that their voice feels tired."
    ]
  },
  {
    "id": "social-2",
    "grade": "2",
    "subject": "Social & emotional learning",
    "slug": "social",
    "skill": "aivo.sel.2.match-helpers-problems",
    "title": "Find a school helper",
    "goal": "Choose who could help in three school situations.",
    "tool": "compose",
    "label": "Name or point to a helper for each need and explain one choice.",
    "hint": "What can each helper actually do or help you find?",
    "access": "Use helper photos or AAC labels, including a trusted person who can refer the learner onward.",
    "transfer": "A fictional learner cannot find the band-room schedule. Choose a school helper and explain a useful first question.",
    "feedback": "A reasonable choice connects the need to a helper; more than one route can work.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Missing slip"
      },
      {
        "id": "p2",
        "label": "Joining lunch"
      },
      {
        "id": "p3",
        "label": "Device backup and why"
      }
    ],
    "stimulus": [
      "A permission slip is missing. A classmate wants help joining lunch. A hearing device needs its school backup.",
      "Possible contacts include the teacher, counselor, office and school device-support adult."
    ]
  },
  {
    "id": "geography-2",
    "grade": "2",
    "subject": "Geography",
    "slug": "geography",
    "skill": "aivo.geography.2.compare-two-communities",
    "title": "Two ways to reach school",
    "goal": "Compare the places in two neighborhoods.",
    "tool": "compose",
    "label": "Write one match and two differences.",
    "hint": "Which details can you point to on both maps?",
    "access": "Dictate the three map comparisons or type them.",
    "transfer": "North has cottages, a school and a bus. South has apartments, a school and a train. Tell one match and two differences.",
    "feedback": "Each comparison should name both communities and use a detail from their maps.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "One place both have"
      },
      {
        "id": "p2",
        "label": "Homes in each place"
      },
      {
        "id": "p3",
        "label": "Travel or shops in each place"
      }
    ],
    "stimulus": [
      "Harbor map: a school, park, three apartment blocks, tram and four shops.",
      "Orchard map: a school, park, four farmhouses and one store on a long road."
    ]
  },
  {
    "id": "music-2",
    "grade": "2",
    "subject": "Music",
    "slug": "music",
    "skill": "aivo.music.2.new-lyrics-known-tune",
    "title": "New words on eight beats",
    "goal": "Write two four-syllable lines that a friend can sing.",
    "tool": "compose",
    "label": "Give each group of four beats its own line.",
    "hint": "Can you point to one beat for every syllable?",
    "access": "Point or dictate syllables into the beat slots; a partner can sing your line.",
    "transfer": "Make a new four-beat line about rain. Show or say which syllables land on beats 1 and 3.",
    "feedback": "Speak both lines to the pulse and listen for natural stress on the strong beats.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "First four syllables"
      },
      {
        "id": "p2",
        "label": "Next four syllables"
      }
    ],
    "stimulus": [
      "Each syllable gets one beat. Each line has four beats with accents on beats 1 and 3.",
      "Example pulse: ONE two THREE four. Choose a subject such as a hopping frog or a rolling ball."
    ]
  },
  {
    "id": "physical-education-2",
    "grade": "2",
    "subject": "Physical education",
    "slug": "physical-education",
    "skill": "aivo.physical-education.2.sort-fitness-helpers",
    "title": "What does it help?",
    "goal": "Find movement examples that help the heart work steadily.",
    "tool": "mark",
    "label": "Which two belong in heart endurance?",
    "hint": "Which movements continue in a repeated rhythm?",
    "access": "Point or use AAC to select the named activity.",
    "transfer": "Sort continuous marching, holding a gentle stretch and lifting a light object into the three groups. Explain one choice.",
    "feedback": "Give one body benefit and check why the other two fit different categories.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Gentle reach-and-hold"
      },
      {
        "id": "p2",
        "label": "Continuous arm cycling"
      },
      {
        "id": "p3",
        "label": "Lifting and carrying a bag"
      },
      {
        "id": "p4",
        "label": "Steady swimming with a board"
      }
    ],
    "stimulus": [
      "Card set: continuous arm cycling; steady swimming with a board; lifting and carrying a bag; gentle reach-and-hold stretch.",
      "This sort uses each activity’s main focus: heart endurance, muscle strength or flexibility."
    ]
  },
  {
    "id": "world-languages-2",
    "grade": "2",
    "subject": "World languages",
    "slug": "world-languages",
    "skill": "aivo.world-languages.2.match-sentences-pictures",
    "title": "A page for the sentence",
    "goal": "Match a Spanish sentence to the right scene.",
    "tool": "mark",
    "label": "Select the matching page.",
    "hint": "Check the animal, its position and the furniture.",
    "access": "Offer enlarged Spanish text and scene descriptions. Voicing the target changes independent reading to supported practice.",
    "transfer": "Read “El perro está en la silla.” Describe or point to the matching scene: dog on chair, dog by bed, or cat on chair.",
    "feedback": "Does the page fit every part of the Spanish sentence?",
    "course": "Elementary Spanish Reading — Novice Low (ACTFL proficiency decoupled from chronological age)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Dog under table"
      },
      {
        "id": "p2",
        "label": "Cat on chair"
      },
      {
        "id": "p3",
        "label": "Cat under table"
      }
    ],
    "stimulus": [
      "Printed sentence: “El gato está debajo de la mesa.”",
      "Page guide: one cat is under a table, a second cat is on a chair, and a dog is under a table."
    ],
    "visual": {
      "uri": "/aivo-studios/world-languages-2.png",
      "alt": "Three scene cards show a dog under a table, a cat on a chair, and a cat under a table.",
      "width": 540,
      "height": 170
    }
  },
  {
    "id": "engineering-2",
    "grade": "2",
    "subject": "Engineering",
    "slug": "engineering",
    "skill": "aivo.engineering.2.tube-column-book",
    "title": "A stand for a book",
    "goal": "Choose a paper stand that shares the load.",
    "tool": "mark",
    "label": "Choose the design you would test first.",
    "hint": "Which supports would meet the book at the same time and hold their shape?",
    "access": "Compare real paper tubes or have the three plans read aloud.",
    "transfer": "A level cardboard tray stands on four tubes. One tube is 2 cm shorter than the rest. What would you change first, and why?",
    "feedback": "Test your idea against both requirements: a level book and supports that stay closed.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Plan C"
      },
      {
        "id": "p2",
        "label": "Plan A"
      },
      {
        "id": "p3",
        "label": "Plan B"
      }
    ],
    "stimulus": [
      "Plan A: three loose paper curls that open.",
      "Plan B: three taped tubes, each 5 cm tall.",
      "Plan C: three taped tubes, one 7 cm tall and two 5 cm tall.",
      "A flat light book must rest level on all three supports."
    ]
  },
  {
    "id": "executive-function-2",
    "grade": "2",
    "subject": "Executive function",
    "slug": "executive-function",
    "skill": "aivo.executive-function.2.first-small-step",
    "title": "Start the helper booklet",
    "goal": "Choose a first move small enough to do now.",
    "tool": "compose",
    "label": "Give yourself a start you could see.",
    "hint": "What could your pencil or hands do before the whole booklet is ready?",
    "access": "Draw the first mark or dictate it. A partner can record the words you choose.",
    "transfer": "You need to make a poster about a pet. Say one small starting move and what will be on the paper when it is done.",
    "feedback": "Imagine someone looking at the page after two minutes. Could they see the move you described?",
    "course": "Compass Early Executive Skills",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "My first small move"
      },
      {
        "id": "p2",
        "label": "What it leaves on the page"
      }
    ],
    "stimulus": [
      "Make a four-page booklet about a community helper.",
      "You have blank paper and a pencil. You have two minutes to begin."
    ]
  },
  {
    "id": "life-2",
    "grade": "2",
    "subject": "Life skills",
    "slug": "life",
    "skill": "aivo.life.2.count-mixed-coins",
    "title": "Count a small coin collection",
    "goal": "Build the total from the coins on the mat.",
    "tool": "compose",
    "label": "Show a running count and the total.",
    "hint": "Which coins could you group before you count the pennies?",
    "access": "Use real or tactile play coins, AAC numbers, typing or partner entry; no speed score.",
    "transfer": "A new mat has one quarter, two dimes and three pennies. Show your count and total.",
    "feedback": "Your running count should include every coin once, and the last count should match the stated total.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Running count in cents"
      },
      {
        "id": "p2",
        "label": "Total in cents"
      }
    ],
    "stimulus": [
      "On the mat: two quarters, two dimes, one nickel and four pennies.",
      "Coins are worth 25, 10, 5 and 1 cents in that order."
    ]
  },
  {
    "id": "art-2",
    "grade": "2",
    "subject": "Art",
    "slug": "art",
    "skill": "aivo.art.2.plan-then-build",
    "title": "Plan a tiny shelter",
    "goal": "Design a shelter with three features you can build.",
    "tool": "sketch",
    "label": "Mark the three parts on a plan and compare it with your build.",
    "hint": "Where will your doorway go once the roof is on?",
    "access": "Sketch or dictate three features and show a partner what changed.",
    "transfer": "Your toy is now taller than the doorway. Draw or dictate one revision and explain how it changes your plan.",
    "feedback": "Show three matches between the plan and build, or point out a deliberate change and explain it.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Roof"
      },
      {
        "id": "p2",
        "label": "Base"
      },
      {
        "id": "p3",
        "label": "Doorway"
      },
      {
        "id": "p4",
        "label": "Revised feature"
      }
    ],
    "stimulus": [
      "Your paper model needs a roof, a base and a doorway.",
      "Fold or arrange scrap paper using your plan; a partner may handle the pieces under your direction."
    ]
  },
  {
    "id": "math-3",
    "grade": "3",
    "subject": "Math",
    "slug": "math",
    "skill": "ccss.math.3.nf.a.3a",
    "title": "Same place on the line",
    "goal": "Match two fraction names to one point.",
    "tool": "model",
    "label": "Count eighths from zero up to P.",
    "hint": "How many small intervals fit in one fourth?",
    "access": "Count tactile divisions or use the stepper with its spoken label.",
    "transfer": "A strip is split into ten equal parts. How many of those parts reach three fifths of the same whole? Explain.",
    "feedback": "Make sure both strips start and end together before comparing marks.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Eighths from zero"
      }
    ],
    "stimulus": [
      "A strip is one whole. Its eight equal parts line up with a second strip of four equal parts.",
      "Point P is three fourths of the way from zero."
    ],
    "visual": {
      "uri": "/aivo-studios/math-3.png",
      "alt": "Two unmarked strips have the same endpoints. The upper strip has four equal parts and the lower strip has eight. No fraction is shaded.",
      "width": 650,
      "height": 239
    }
  },
  {
    "id": "reading-3",
    "grade": "3",
    "subject": "Reading",
    "slug": "reading",
    "skill": "ccss.ela.3.rl.2",
    "title": "The gate latch",
    "goal": "Retell the story and explain the lesson.",
    "tool": "compose",
    "label": "Tell what changed and why it matters.",
    "hint": "Compare what Wren did the first evening with what Wren did the next.",
    "access": "Read aloud or offer picture sequencing; assess comprehension independently of decoding.",
    "transfer": "In a new fable, Mole kept every berry. Alone, he could not lift the basket. He shared the berries with two friends and they carried it together. Give the lesson and one supporting detail.",
    "feedback": "Does your retelling put events in order and use a real detail to support your message?",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Beginning, middle, end"
      },
      {
        "id": "p2",
        "label": "Lesson and one story detail"
      }
    ],
    "stimulus": [
      "Wren rushed to close the garden gate and left the latch loose. A rabbit slipped in and ate the peas. The next evening Wren gave the latch a gentle tug before leaving."
    ]
  },
  {
    "id": "writing-3",
    "grade": "3",
    "subject": "Writing",
    "slug": "writing",
    "skill": "ccss.writing.3.w.8",
    "title": "Sort your notes",
    "goal": "Write short notes and sort them by topic.",
    "tool": "compose",
    "label": "Write notes in your own words.",
    "hint": "Which actions belong together? Try using short phrases instead of copying a sentence.",
    "access": "Read source text aloud; the learner can group notes by dictation or AAC.",
    "transfer": "New notes from the tank: the crab lifts flakes with a claw and hides beneath a flat rock. Write one brief note under feeding and one under shelter.",
    "feedback": "Check whether every note fits its heading and preserves the source meaning.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Notes about feeding"
      },
      {
        "id": "p2",
        "label": "Notes about moving or staying safe"
      }
    ],
    "stimulus": [
      "Field notes from a fictional classroom tank: The small snail clings to the glass with its foot. It scrapes soft algae from the glass. When startled, it pulls back into its shell."
    ]
  },
  {
    "id": "science-3",
    "grade": "3",
    "subject": "Science",
    "slug": "science",
    "skill": "ngss.3-ess2-1",
    "title": "Four seasons of rain",
    "goal": "Build the rainfall record and look for a seasonal pattern.",
    "tool": "model",
    "label": "Set one rainfall column for each season.",
    "hint": "Which column belongs to the third season in the record?",
    "access": "Enter values with labeled controls or hear the data in season order.",
    "transfer": "Another station records winter 5 in and 70°F, summer 18 in and 83°F. Compare its two seasons using both measures.",
    "feedback": "Match the heights to the rainfall data. Compare two figures when describing what changes across the year.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Winter inches"
      },
      {
        "id": "p2",
        "label": "Spring inches"
      },
      {
        "id": "p3",
        "label": "Summer inches"
      },
      {
        "id": "p4",
        "label": "Fall inches"
      }
    ],
    "stimulus": [
      "Example station, seasons in order: winter, spring, summer, fall.",
      "Rain in inches: 4, 9, 21, 15.",
      "Temperatures in °F: 73, 79, 87, 81."
    ],
    "table": {
      "caption": "Station readings",
      "rows": [
        [
          "Season",
          "Rain (inches)",
          "Temperature (°F)"
        ],
        [
          "Winter",
          "4",
          "73"
        ],
        [
          "Spring",
          "9",
          "79"
        ],
        [
          "Summer",
          "21",
          "87"
        ],
        [
          "Fall",
          "15",
          "81"
        ]
      ]
    }
  },
  {
    "id": "social-studies-3",
    "grade": "3",
    "subject": "Social studies",
    "slug": "social-studies",
    "skill": "c3.3.d2.his.1",
    "title": "A park over time",
    "goal": "Arrange the archive cards in time order.",
    "tool": "order",
    "label": "Put the cards from earliest to latest.",
    "hint": "Compare the first two digits of the years, then the last two.",
    "access": "Offer tap-to-order or keyboard moves along with a spoken date on each card.",
    "transfer": "Two new fictional cards: 1980, ferry crosses by the mill; 2000, bridge crosses by the mill. State one change and one continuity.",
    "feedback": "Read your ordered cards aloud; look for a feature that lasts as the park changes.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p3",
        "label": "2024: path widened beside the oak"
      },
      {
        "id": "p4",
        "label": "1990: fountain added beside the oak"
      },
      {
        "id": "p2",
        "label": "1970: oak planted on opening day"
      },
      {
        "id": "p1",
        "label": "2010: fountain repaired beside the oak"
      }
    ],
    "stimulus": [
      "Fictional town archive: each card names one change or feature at Pine Park. Use the dates first."
    ]
  },
  {
    "id": "coding-3",
    "grade": "3",
    "subject": "Coding",
    "slug": "coding",
    "skill": "csta.1b-ap-08.revision",
    "title": "Remove a rover detour",
    "goal": "Remove a detour on the rover map.",
    "tool": "board",
    "label": "Place the start and blocks. Mark a shorter route ending at the same square.",
    "hint": "Where does the rover cross a square it just visited?",
    "access": "Select cells by name, or dictate all turns, positions and move counts.",
    "transfer": "From A4 on an empty board, a rover goes up 2, right 2, left 1. Describe a shorter route to the same spot and say how many moves it saves.",
    "feedback": "Trace both paths from A3. Compare endpoints, check the blocked squares, and count individual moves.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Start"
      },
      {
        "id": "p2",
        "label": "Block"
      },
      {
        "id": "p3",
        "label": "Route"
      },
      {
        "id": "p4",
        "label": "Finish"
      }
    ],
    "stimulus": [
      "Board rows count downward. Start at A3. B3 and B2 are blocked.",
      "Old route: up 2, right 2, left 1, right 2. Each unit is one square."
    ]
  },
  {
    "id": "speech-3",
    "grade": "3",
    "subject": "Speech & communication",
    "slug": "speech",
    "skill": "ccss.ela.3.sl.1d",
    "title": "Build on a discussion",
    "goal": "Share one idea and connect it to a speaker’s detail.",
    "tool": "compose",
    "label": "Build a contribution to the discussion.",
    "hint": "Whose words helped you form that idea?",
    "access": "Assemble AAC phrases or dictate to a partner; the idea can be placed before or after the detail.",
    "transfer": "Rae says the art shelf is crowded; Dev says glue is hard to find. Share an idea that builds on either speaker.",
    "feedback": "Can another learner hear both your idea and the detail that led to it?",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "My idea"
      },
      {
        "id": "p2",
        "label": "Speaker and detail that led to it"
      }
    ],
    "stimulus": [
      "Sam: “Our shady bench fills first.”",
      "Maya: “People bring books outside.”",
      "Omar: “The sunny table was empty at noon.”"
    ]
  },
  {
    "id": "social-3",
    "grade": "3",
    "subject": "Social & emotional learning",
    "slug": "social",
    "skill": "aivo.sel.3.split-assignment-dates",
    "title": "Make a four-day plan",
    "goal": "Plan Jae’s poster without crowding the last day.",
    "tool": "compose",
    "label": "Build the calendar and name a source of help.",
    "hint": "Which step needs to happen before Jae makes the poster?",
    "access": "Use calendar tiles, dictation or partner transcription. The schedule belongs to the fictional character.",
    "transfer": "A class display is due Friday. Tuesday is busy. Schedule gathering pictures, writing labels and assembling the display across Monday–Friday.",
    "feedback": "Check each required task, the short Wednesday window and the Thursday presentation.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Mon–Tue actions"
      },
      {
        "id": "p2",
        "label": "Wed–Thu actions"
      },
      {
        "id": "p3",
        "label": "Who can help and with what"
      }
    ],
    "stimulus": [
      "Monday March 10 to Thursday March 13: gather facts, sketch, assemble and present.",
      "Wednesday has piano practice; a librarian can help with sources."
    ],
    "table": {
      "caption": "Planning calendar",
      "rows": [
        [
          "Day",
          "Existing commitment"
        ],
        [
          "Monday · March 10",
          "—"
        ],
        [
          "Tuesday · March 11",
          "—"
        ],
        [
          "Wednesday · March 12",
          "Piano practice"
        ],
        [
          "Thursday · March 13",
          "—"
        ]
      ]
    }
  },
  {
    "id": "geography-3",
    "grade": "3",
    "subject": "Geography",
    "slug": "geography",
    "skill": "aivo.geography.3.compare-two-biomes",
    "title": "Desert and rainforest",
    "goal": "Connect a plant feature to the climate it lives in.",
    "tool": "compose",
    "label": "Compare the records, then explain one adaptation.",
    "hint": "Which plant could use stored water during a long dry spell?",
    "access": "Use a reader for the climate records; keep the numbers and units.",
    "transfer": "A dry grassland gets 35 cm of rain; a marsh gets 150 cm and has standing water. Which might favor deep roots that reach stored water? Explain.",
    "feedback": "Include numbers with their units and a feature that helps the plant in its conditions.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Rainfall comparison"
      },
      {
        "id": "p2",
        "label": "Temperature comparison"
      },
      {
        "id": "p3",
        "label": "Plant feature and climate"
      }
    ],
    "stimulus": [
      "Desert: 18 cm rain yearly, 12–41 °C, water-storing cactus stems.",
      "Rainforest: 260 cm rain yearly, 25–28 °C, tall broadleaf canopy trees."
    ]
  },
  {
    "id": "music-3",
    "grade": "3",
    "subject": "Music",
    "slug": "music",
    "skill": "aivo.music.3.write-barred-rhythms",
    "title": "Where do the bars go?",
    "goal": "Divide a rhythm into four-beat measures.",
    "tool": "compose",
    "label": "Write the contents of each measure.",
    "hint": "Where does the running total first reach four?",
    "access": "Use words for note lengths, tactile counters or dictated bars.",
    "transfer": "Compose two measures in 2/4 using one half note, one quarter note and one quarter rest in total. Show the bar line.",
    "feedback": "Count silence as time and make sure both measures contain exactly four beats.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "First measure"
      },
      {
        "id": "p2",
        "label": "Second measure"
      }
    ],
    "stimulus": [
      "A quarter note = 1 beat, a half note = 2, and a quarter rest = 1.",
      "Unbarred line: half, quarter, rest, quarter, quarter, half. Add a bar after each total of 4."
    ],
    "visual": {
      "uri": "/aivo-studios/music-3.png",
      "alt": "Unbarred rhythm, in order: half note, quarter note, quarter rest, quarter note, quarter note, half note. Each symbol is named beneath the line; no measure boundaries are supplied.",
      "width": 650,
      "height": 189
    }
  },
  {
    "id": "physical-education-3",
    "grade": "3",
    "subject": "Physical education",
    "slug": "physical-education",
    "skill": "aivo.physical-education.3.move-into-open-space",
    "title": "Move toward open space",
    "goal": "Find a clear space during a walking or wheeling game.",
    "tool": "observe",
    "label": "An authorized adult records how you find space.",
    "hint": "Which route stays clear as the other players move?",
    "access": "Walk, wheel, direct an adapted movement, or rehearse positions with markers. Mark the mode actually observed.",
    "transfer": "A teammate moves into your open lane. Point out a different clear lane and show your next move during supervised play.",
    "feedback": "The adult looks for two purposeful moves into open space and records supports used.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Scan the space"
      },
      {
        "id": "p2",
        "label": "Move or wheel to a clear lane"
      },
      {
        "id": "p3",
        "label": "Relocate when space changes"
      }
    ],
    "stimulus": [
      "On a supervised court, three players cluster near one cone; leave two clear lanes and an open target.",
      "Pause, scan, then relocate into an open lane twice during play."
    ],
    "visual": {
      "uri": "/aivo-studios/physical-education-3.png",
      "alt": "One cone and three players cluster on one side of the court. Two lanes and a target are open. The diagram leaves the learner’s route blank.",
      "width": 650,
      "height": 233
    }
  },
  {
    "id": "world-languages-3",
    "grade": "3",
    "subject": "World languages",
    "slug": "world-languages",
    "skill": "aivo.world-languages.3.schedule-menu-questions",
    "title": "Read the club timetable",
    "goal": "Find where and when to join the activity.",
    "tool": "compose",
    "label": "Plan to attend drawing on Friday.",
    "hint": "Look for the row that matches both the day and the activity.",
    "access": "Use a screen reader or enlarged timetable. Mark speech-read timetable use as supported reading.",
    "transfer": "Nuevo horario: lunes, ajedrez, 14:00, sala azul; miércoles, ajedrez, 16:30, patio. Give the time and place for Wednesday chess.",
    "feedback": "Check that both details come from the same row.",
    "course": "Elementary Spanish Communication — Novice Mid (ACTFL proficiency decoupled from chronological age)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Hora"
      },
      {
        "id": "p2",
        "label": "Lugar"
      }
    ],
    "stimulus": [
      "Centro Río · Horario",
      "Martes: dibujo, 16:00, sala verde. Jueves: música, 17:00, patio. Viernes: dibujo, 15:00, biblioteca."
    ],
    "table": {
      "caption": "Centro Río · Horario",
      "rows": [
        [
          "Día",
          "Actividad",
          "Hora",
          "Lugar"
        ],
        [
          "Martes",
          "Dibujo",
          "16:00",
          "Sala verde"
        ],
        [
          "Jueves",
          "Música",
          "17:00",
          "Patio"
        ],
        [
          "Viernes",
          "Dibujo",
          "15:00",
          "Biblioteca"
        ]
      ]
    }
  },
  {
    "id": "engineering-3",
    "grade": "3",
    "subject": "Engineering",
    "slug": "engineering",
    "skill": "ngss.eng.3-5.ets1-3.iterate",
    "title": "One change to the solar box",
    "goal": "Choose one revision and plan a fair comparison.",
    "tool": "compose",
    "label": "Design the next trial from these results.",
    "hint": "Where might warmed air leave the box before the time is up?",
    "access": "Dictate each part of the test plan or arrange labeled condition cards.",
    "transfer": "Another box has loose reflective foil and reaches 39°C in 15 minutes. Propose one change and a comparison that could test it.",
    "feedback": "A partner should be able to tell exactly what changes, what stays the same, and how success will be judged.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "One change"
      },
      {
        "id": "p2",
        "label": "Three conditions to keep"
      },
      {
        "id": "p3",
        "label": "Measurement that would support the revision"
      }
    ],
    "stimulus": [
      "A model sun box reached 40°C in 15 minutes. Its clear lid had a 2 cm gap.",
      "The lamp was 30 cm away. Both trials use 50 mL of water starting at 20°C.",
      "Target: reach at least 46°C in 15 minutes."
    ]
  },
  {
    "id": "executive-function-3",
    "grade": "3",
    "subject": "Executive function",
    "slug": "executive-function",
    "skill": "aivo.executive-function.3.split-into-steps",
    "title": "Map a pollinator’s visits",
    "goal": "Build a plan for today’s pollinator map.",
    "tool": "order",
    "label": "Put the actions in the order that gives each step what it needs.",
    "hint": "Which decision gives you the information to look for the flowers?",
    "access": "Use the move controls or have a partner move the tiles in the order you indicate.",
    "transfer": "Plan a bird poster in three short actions. You must choose a bird, find its nesting material and draw its nest using what you found.",
    "feedback": "Read the plan in sequence. Is anything named before you have chosen or found it?",
    "course": "Compass Elementary Planning Lab",
    "version": "atlas-1",
    "options": [
      {
        "id": "p3",
        "label": "List two flowers that animal visits"
      },
      {
        "id": "p2",
        "label": "Choose the animal for the map"
      },
      {
        "id": "p1",
        "label": "Label those two flowers on the garden map"
      }
    ],
    "stimulus": [
      "The garden club needs a map showing two flowers used by the same pollinator.",
      "Materials: a map, blank plant labels, a bee guide and a butterfly guide. The map is due today."
    ]
  },
  {
    "id": "life-3",
    "grade": "3",
    "subject": "Life skills",
    "slug": "life",
    "skill": "aivo.life.3.check-change-five",
    "title": "Check the change",
    "goal": "Find the difference between returned and expected change.",
    "tool": "compose",
    "label": "Record your checkout check.",
    "hint": "Where do you land when you add the returned change to the price?",
    "access": "Enter steps with a number line, play coins, AAC numbers or dictated text.",
    "transfer": "A $2.70 item is paid for with $5.00; the cashier returns $2.20. Show how to check and explain the difference.",
    "feedback": "Your price plus correct change should match the payment. State whether the return is short, high or exact.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Count on from the price"
      },
      {
        "id": "p2",
        "label": "Amount missing or extra and why"
      }
    ],
    "stimulus": [
      "A pretend item costs $3.40. The shopper pays $5.00 and receives $1.55.",
      "Use cents or dollars consistently."
    ],
    "table": {
      "caption": "Pretend checkout slip",
      "rows": [
        [
          "Register entry",
          "Amount"
        ],
        [
          "Item price",
          "$3.40"
        ],
        [
          "Paid",
          "$5.00"
        ],
        [
          "Change received",
          "$1.55"
        ]
      ]
    }
  },
  {
    "id": "art-3",
    "grade": "3",
    "subject": "Art",
    "slug": "art",
    "skill": "aivo.art.3.frame-with-viewfinder",
    "title": "Inside the frame",
    "goal": "Choose what a still-life viewer should notice first.",
    "tool": "sketch",
    "label": "Sketch a crop or place the elements you keep.",
    "hint": "What could you leave outside the frame to strengthen the focal point?",
    "access": "Use the symbol or drawing tool to frame elements, or dictate what lies inside and outside.",
    "transfer": "The scene now has an orange at left and three pencils at right. Frame only the orange and one pencil; describe what changes for the viewer.",
    "feedback": "Identify one included element, one excluded detail and a visual reason for the crop.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Cup"
      },
      {
        "id": "p2",
        "label": "Leaf"
      },
      {
        "id": "p3",
        "label": "Tape roll"
      },
      {
        "id": "p4",
        "label": "Cloth"
      },
      {
        "id": "p5",
        "label": "Frame"
      }
    ],
    "stimulus": [
      "Scene: a cup at left, a tall leaf at center, a tape roll on the far right and a cloth beneath.",
      "Imagine moving a rectangular viewfinder across the scene."
    ],
    "visual": {
      "uri": "/aivo-studios/art-3.png",
      "alt": "The still life has a cup on the left, a tall leaf in the center, and a tape roll on the far right, with a cloth beneath them. The viewfinder has not been positioned.",
      "width": 650,
      "height": 233
    }
  },
  {
    "id": "math-4",
    "grade": "4",
    "subject": "Math",
    "slug": "math",
    "skill": "ccss.math.4.md.c.6",
    "title": "Choose the angle scale",
    "goal": "Read an angle whose starting ray points left.",
    "tool": "mark",
    "label": "Mark the reading that matches this starting ray.",
    "hint": "Which zero touches the starting ray?",
    "access": "Hear both scale readings; dictate a ray direction to a partner for the drawing.",
    "transfer": "Using a paper or digital protractor, draw a 72° angle starting with a ray pointing right. Describe which zero you used.",
    "feedback": "Does your reading fit an opening wider than a right angle?",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "62°"
      },
      {
        "id": "p2",
        "label": "180°"
      },
      {
        "id": "p3",
        "label": "118°"
      }
    ],
    "stimulus": [
      "Start at the left-pointing baseline. Each small tick measures one degree."
    ],
    "visual": {
      "uri": "/aivo-studios/math-4.png",
      "alt": "Protractor with two scales. The starting ray points left, and the second ray points up and right. Ticks are one degree apart.",
      "width": 650,
      "height": 390
    }
  },
  {
    "id": "reading-4",
    "grade": "4",
    "subject": "Reading",
    "slug": "reading",
    "skill": "ccss.ela.4.rl.3",
    "title": "The last lantern",
    "goal": "Show what Mina’s actions tell you about her.",
    "tool": "compose",
    "label": "Build a character note.",
    "hint": "What other choice was available to Mina when she heard the footsteps?",
    "access": "Offer audio and line-by-line highlighting; dictation can capture the analysis.",
    "transfer": "On a noisy platform, Bo gave up his place in line to help a lost visitor read a map. Describe Bo using a setting detail and an action.",
    "feedback": "Check that both details support the trait and that the setting explains why her choice mattered.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Trait and setting"
      },
      {
        "id": "p2",
        "label": "Two details from the scene"
      }
    ],
    "stimulus": [
      "At dusk the footpath vanished behind fog. Mina had one lantern and a shortcut home. Hearing slow footsteps behind her, she turned back and held the light low until her neighbor reached the steps."
    ]
  },
  {
    "id": "writing-4",
    "grade": "4",
    "subject": "Writing",
    "slug": "writing",
    "skill": "ccss.writing.4.w.2",
    "title": "Explain a shelter",
    "goal": "Organize facts into two related paragraphs.",
    "tool": "compose",
    "label": "Explain how the shelter worked.",
    "hint": "Which details concern air or light, and which concern support?",
    "access": "Keep the facts visible and permit dictation; evaluate the learner’s grouping and language.",
    "transfer": "For a model greenhouse, clear panels let in light; a thermometer tracks warmth; braces hold panels upright. Write two short topic groups and explain their purpose.",
    "feedback": "Check that each paragraph has a clear focus and links its facts to that focus.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Paragraph about cooling"
      },
      {
        "id": "p2",
        "label": "Paragraph about staying in place"
      }
    ],
    "stimulus": [
      "Fictional design trial: a cloth roof cast shade; a wide opening let air move through. A low rope held the cloth tight; two weighted corners kept it from lifting."
    ]
  },
  {
    "id": "science-4",
    "grade": "4",
    "subject": "Science",
    "slug": "science",
    "skill": "ngss.4-ess2-1",
    "title": "Follow the sediment",
    "goal": "Explain how slope changed the runoff.",
    "tool": "compose",
    "label": "Explain the pattern and name the process.",
    "hint": "Where was the sediment before the test, and where did it end up?",
    "access": "Dictate a comparison or read each angle and mass as a pair.",
    "transfer": "Two trays at 20° receive equal water. Bare soil loses 90 g; grass-covered soil loses 24 g. What changed, and what does the comparison suggest?",
    "feedback": "Use values from at least two slopes and distinguish breaking material from carrying it away.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Data pattern"
      },
      {
        "id": "p2",
        "label": "What stayed constant"
      },
      {
        "id": "p3",
        "label": "Process shown by sediment reaching the cup"
      }
    ],
    "stimulus": [
      "Identical soil trays each receive 1 L of water.",
      "At slopes of 5°, 15° and 30°, the catch cups contain 20 g, 55 g and 110 g of sediment."
    ]
  },
  {
    "id": "social-studies-4",
    "grade": "4",
    "subject": "Social studies",
    "slug": "social-studies",
    "skill": "aivo.social-studies.4.ad-tricks-spot",
    "title": "Inspect the ad",
    "goal": "Find the two phrases that pressure a buyer.",
    "tool": "mark",
    "label": "Mark the popularity claim and the urgency claim.",
    "hint": "Which lines try to change how you feel about waiting or fitting in?",
    "access": "Read the flyer aloud. Offer the phrases as separate keyboard-selectable cards.",
    "transfer": "A new flyer says “Join the clever kids! Offer ends at lunch! Includes two cards.” Name one pressure tactic and a fact you would verify.",
    "feedback": "Check whether your selections make a buyer feel rushed or left out, instead of describing the product.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Everyone at school has one!"
      },
      {
        "id": "p2",
        "label": "Wheels are 3 cm wide."
      },
      {
        "id": "p3",
        "label": "Last day to buy!"
      },
      {
        "id": "p4",
        "label": "Box contains one cart."
      }
    ],
    "stimulus": [
      "Fictional flyer for a model cart: “Everyone at school has one! Last day to buy! Wheels are 3 cm wide. Box contains one cart.”"
    ]
  },
  {
    "id": "coding-4",
    "grade": "4",
    "subject": "Coding",
    "slug": "coding",
    "skill": "csta.1b-ap-10",
    "title": "Make the stars appear",
    "goal": "Build an event-driven animation with a loop.",
    "tool": "order",
    "label": "Put the command blocks in execution order.",
    "hint": "Which instruction should happen once after the repeated work?",
    "access": "Reorder blocks with buttons or dictate their indentation and order.",
    "transfer": "Pressing P should stamp four paw prints, then play one sound only if sound is enabled. Describe the loop and predict the outcome when sound is off.",
    "feedback": "Trace the program once with night true and once false. Count drawings and messages separately.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p2",
        "label": "Draw one star"
      },
      {
        "id": "p4",
        "label": "End repeat"
      },
      {
        "id": "p5",
        "label": "Repeat three times"
      },
      {
        "id": "p3",
        "label": "When G is pressed"
      },
      {
        "id": "p1",
        "label": "If night, show “Sky ready”"
      }
    ],
    "stimulus": [
      "Pressing G should draw three stars. After all stars are drawn, the program shows “Sky ready” only if night is true.",
      "The message belongs after the loop. Each “draw” adds one star."
    ]
  },
  {
    "id": "speech-4",
    "grade": "4",
    "subject": "Speech & communication",
    "slug": "speech",
    "skill": "ccss.ela.4.sl.3",
    "title": "What supports the book bus?",
    "goal": "Find evidence that a book bus helps distant families.",
    "tool": "mark",
    "label": "Mark the detail that directly supports the first point.",
    "hint": "Which detail tells you who can now reach the books?",
    "access": "Listen to each card or scan by switch; a learner may identify the detail by number.",
    "transfer": "A team says its mobile art cart increases access. One student says it reaches classrooms upstairs; another says the cart is silver. Explain which detail supports access.",
    "feedback": "Ask whether the detail supports the named point or a different point.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Families far from the library use the new stop."
      },
      {
        "id": "p2",
        "label": "Children return for new summer books."
      },
      {
        "id": "p3",
        "label": "The bus is turquoise."
      }
    ],
    "stimulus": [
      "Point: the bus gives distant families access to books.",
      "Other point: children keep reading in summer."
    ]
  },
  {
    "id": "social-4",
    "grade": "4",
    "subject": "Social & emotional learning",
    "slug": "social",
    "skill": "aivo.sel.4.block-report-tell",
    "title": "Respond to a suspicious message",
    "goal": "Make a plan for a message with a surprise prize link.",
    "tool": "mark",
    "label": "Mark actions that protect the recipient.",
    "hint": "Which choices let an adult investigate without opening the prize?",
    "access": "Use read-aloud, AAC or numbered choices. Reporting can be practiced with fictional examples only.",
    "transfer": "A fictional peer receives repeated unkind messages. Explain how they could preserve evidence, seek help and limit future contact without replying in kind.",
    "feedback": "Check that your response limits exposure and gets support.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Ask a trusted adult for help"
      },
      {
        "id": "p2",
        "label": "Open it to see what happens"
      },
      {
        "id": "p3",
        "label": "Report the message using the school process"
      },
      {
        "id": "p4",
        "label": "Leave the link unopened"
      }
    ],
    "stimulus": [
      "Fictional message: “You won! Open this prize link now.”",
      "No link is active. A trusted school adult is available."
    ]
  },
  {
    "id": "geography-4",
    "grade": "4",
    "subject": "Geography",
    "slug": "geography",
    "skill": "aivo.geography.4.link-trees-erosion",
    "title": "The hillside after a storm",
    "goal": "Trace what happens as oak cover disappears.",
    "tool": "compose",
    "label": "Use the evidence to explain what reaches the creek.",
    "hint": "What happens to both measurements as the slope loses cover?",
    "access": "Dictate arrows or phrases for the cause-and-effect chain.",
    "transfer": "On equal slopes a mulched bed lost 5 g of soil and a bare bed lost 42 g after the same rain. What could the mulch have changed?",
    "feedback": "Link measurements, a physical mechanism and a consequence in the same explanation.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Trend across all three slopes"
      },
      {
        "id": "p2",
        "label": "How leaves and roots help"
      },
      {
        "id": "p3",
        "label": "One downstream effect"
      }
    ],
    "stimulus": [
      "Equal rain fell on three 25° slopes.",
      "Covered: 45 mL runoff, 4 g soil; partly cleared: 125 mL, 34 g; bare: 255 mL, 98 g.",
      "Leaves soften falling drops; roots hold soil grains together."
    ]
  },
  {
    "id": "music-4",
    "grade": "4",
    "subject": "Music",
    "slug": "music",
    "skill": "aivo.music.4.compare-interpretations",
    "title": "Two performances of one phrase",
    "goal": "Locate where tempo and loudness change.",
    "tool": "compose",
    "label": "Use cue times to compare the performances.",
    "hint": "Which words describe spacing and which describe strength?",
    "access": "Use the written cue log. It supports score interpretation; independent listening needs actual audio.",
    "transfer": "At 0–3 s a phrase is soft and steady; at 3–6 s it gets louder without a speed change. Describe the expressive change using the times.",
    "feedback": "Link each contrast to a time window and explain how it might affect the listener.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Tempo difference with time"
      },
      {
        "id": "p2",
        "label": "Loudness difference with time"
      },
      {
        "id": "p3",
        "label": "Effect on the ending"
      }
    ],
    "stimulus": [
      "Cue log X: 0–4 s brisk and medium-loud; 4–8 s same speed and loudness.",
      "Cue log Y: 0–4 s slow and soft; 4–8 s grows louder; 8–12 s gradually slows and fades."
    ]
  },
  {
    "id": "physical-education-4",
    "grade": "4",
    "subject": "Physical education",
    "slug": "physical-education",
    "skill": "aivo.physical-education.4.plan-recovery-snack",
    "title": "Build a warm snack",
    "goal": "Plan a nut-free, warm, savory snack for a fictional player.",
    "tool": "mark",
    "label": "Select the two foods that work together.",
    "hint": "Which cards meet both the stated food role and the player’s restrictions?",
    "access": "Choose food names by touch or AAC; no eating is required.",
    "transfer": "New cards are warm rice (carbohydrate), warm lentils (protein) and peanut spread (contains nuts). Create a warm nut-free pair and label its roles.",
    "feedback": "Name each selected food’s role and check all three preferences.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Almond butter"
      },
      {
        "id": "p2",
        "label": "Warm black beans"
      },
      {
        "id": "p3",
        "label": "Frozen berries"
      },
      {
        "id": "p4",
        "label": "Warm corn tortilla"
      }
    ],
    "stimulus": [
      "Food cards: warm corn tortilla—carbohydrate; warm black beans—protein; almond butter—contains nuts; frozen berries—cold and sweet.",
      "Choose one carbohydrate and one protein that meet the player’s preferences."
    ]
  },
  {
    "id": "world-languages-4",
    "grade": "4",
    "subject": "World languages",
    "slug": "world-languages",
    "skill": "aivo.world-languages.4.spoken-announcement-details",
    "title": "Announcement at the museum",
    "goal": "Listen for the time and meeting place.",
    "tool": "compose",
    "label": "Record the plan from the announcement.",
    "hint": "On a second listen, focus once on the time and once on the meeting point.",
    "access": "An adult can read the script naturally. Reading the transcript is supported practice and does not verify listening.",
    "transfer": "Listen to the fresh announcement and give its time and meeting place.",
    "feedback": "Check that your plan names the activity, time and exact meeting place.",
    "course": "Upper Elementary Spanish Listening — Novice Mid (ACTFL proficiency decoupled from chronological age)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Hora de la visita"
      },
      {
        "id": "p2",
        "label": "Lugar de encuentro"
      }
    ],
    "stimulus": [
      "Hear the Spanish passage. You may listen again."
    ],
    "audio": [
      {
        "label": "Play the Spanish passage",
        "text": "Atención: la visita de arte empieza a las once. Nos vemos en el patio, junto a la fuente.",
        "language": "es"
      }
    ],
    "transferAudio": [
      {
        "label": "Play the fresh passage",
        "text": "El taller empieza a las dos. Nos reunimos en la entrada principal.",
        "language": "es"
      }
    ]
  },
  {
    "id": "engineering-4",
    "grade": "4",
    "subject": "Engineering",
    "slug": "engineering",
    "skill": "aivo.engineering.4.find-circuit-fault",
    "title": "The lantern swap log",
    "goal": "Find the fault from one-part swaps.",
    "tool": "mark",
    "label": "Select the original part implicated by the log.",
    "hint": "Which single swap changed the outcome, with every other original part back in place?",
    "access": "Hear one trial at a time or point to named parts in a tactile model.",
    "transfer": "Suppose the battery-pack swap also left the lantern dark. Which remaining original part would you swap next, and what result would support your prediction?",
    "feedback": "Your claim should explain every recorded trial under the one-fault assumption.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Wire A"
      },
      {
        "id": "p2",
        "label": "Lamp"
      },
      {
        "id": "p3",
        "label": "Battery pack"
      },
      {
        "id": "p4",
        "label": "Switch"
      },
      {
        "id": "p5",
        "label": "Wire B"
      }
    ],
    "stimulus": [
      "A model lantern is dark; assume exactly one faulty part. Reset the original setup before each swap.",
      "Swap lamp: dark. Swap wire A: dark. Swap switch: dark.",
      "Swap battery pack: lights. Wire B has not been swapped."
    ]
  },
  {
    "id": "executive-function-4",
    "grade": "4",
    "subject": "Executive function",
    "slug": "executive-function",
    "skill": "aivo.executive-function.4.plan-two-day-task",
    "title": "Pack for two feeder days",
    "goal": "Match the work and supplies to each day.",
    "tool": "compose",
    "label": "Make a supply card for each day.",
    "hint": "Which supplies are only useful after the feeder has dried?",
    "access": "Choose or dictate supply names. A partner may write the cards; the learner decides where each goes.",
    "transfer": "Paint a sign on Saturday, then hang it after it dries on Sunday. Make both day cards using paint, brush, board and string.",
    "feedback": "Trace every action to a supply. Check that drying fits between the tasks that need it.",
    "course": "Compass Elementary Planning Lab",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Day 1 actions and matching supplies"
      },
      {
        "id": "p2",
        "label": "Day 2 actions and matching supplies"
      }
    ],
    "stimulus": [
      "Day 1: prepare a carton, mark and cut openings with an adult, add a perch and seal. Let it dry overnight.",
      "Day 2: hang the dry feeder and fill it.",
      "Supplies: carton, ruler, marker, safety scissors, dowel, waterproof tape, twine, scoop and seed."
    ]
  },
  {
    "id": "life-4",
    "grade": "4",
    "subject": "Life skills",
    "slug": "life",
    "skill": "aivo.life.4.find-aisle-directory",
    "title": "Read a store directory",
    "goal": "Find the aisle or choose who to ask.",
    "tool": "compose",
    "label": "Plan a route and a request.",
    "hint": "Which entries name a category that fits an item, and which item is still unlisted?",
    "access": "Use spoken aisle numbers, tactile labels or an AAC request shown to a fictional staff member.",
    "transfer": "Directory: 4 = paper products; 7 = fruit. Locate apples and napkins, then plan how to find an unlisted lunchbox.",
    "feedback": "Use the directory where it applies and an identifiable source of help where it does not.",
    "course": "Compass Community Access & Daily Living",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Toothpaste aisle"
      },
      {
        "id": "p2",
        "label": "Tortillas aisle"
      },
      {
        "id": "p3",
        "label": "What to do about the missing item"
      }
    ],
    "stimulus": [
      "Directory: Aisle 2 = tortillas and flatbreads; Aisle 3 = dental care.",
      "Your list: mint toothpaste, corn tortillas, silicone muffin liners. No baking aisle is listed."
    ]
  },
  {
    "id": "art-4",
    "grade": "4",
    "subject": "Art",
    "slug": "art",
    "skill": "aivo.art.4.match-target-color",
    "title": "Adjust a color sample",
    "goal": "Plan a second paint mixture after comparing the first.",
    "tool": "compose",
    "label": "Describe the adjustment and how you will check it.",
    "hint": "Is the first sample wrong in hue, lightness or both?",
    "access": "Use labeled mixture samples and describe or direct the physical adjustment.",
    "transfer": "A target is pale green; your first mixture is dark green with the right hue. Describe one change and one comparison.",
    "feedback": "State the direction of each adjustment and compare the two dry patches beside the same target if paint is available.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Difference from the target"
      },
      {
        "id": "p2",
        "label": "First adjustment on a small test patch"
      },
      {
        "id": "p3",
        "label": "How I will compare Try 2"
      }
    ],
    "stimulus": [
      "Target: pale violet. Try 1: a dark blue-violet.",
      "Sample guide: white lightens; a small amount of red shifts a blue mixture toward violet; blue shifts it toward blue."
    ]
  },
  {
    "id": "math-5",
    "grade": "5",
    "subject": "Math",
    "slug": "math",
    "skill": "ccss.math.5.g.a.1",
    "title": "Map coordinates",
    "goal": "Plot a garden from its ordered pair.",
    "tool": "board",
    "label": "Place the origin and garden on the map; describe your route.",
    "hint": "Which move changes the horizontal coordinate?",
    "access": "Use named board cells by keyboard, trace an embossed grid, or describe both locations.",
    "transfer": "A pond sits on the vertical axis six squares above the origin. Give its coordinates and explain the first number.",
    "feedback": "Count moves between squares, beginning at zero at the origin. Retrace your moves in reverse to verify the plot.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Origin"
      },
      {
        "id": "p2",
        "label": "Garden"
      }
    ],
    "stimulus": [
      "The board is a coordinate map. A4 is the lower-left origin (0, 0). One square right adds 1 to x; one square up adds 1 to y.",
      "Garden coordinates: (4, 3)."
    ],
    "visual": {
      "uri": "/aivo-studios/math-5.png",
      "alt": "Six columns are named A–F left to right; rows 1–4 run down. The origin is A4, the lower-left square. The garden has not yet been placed.",
      "width": 650,
      "height": 278
    }
  },
  {
    "id": "reading-5",
    "grade": "5",
    "subject": "Reading",
    "slug": "reading",
    "skill": "ccss.ela.5.ri.8",
    "title": "Which proof belongs?",
    "goal": "Choose the two observations that support the shade claim.",
    "tool": "mark",
    "label": "Mark evidence about soil moisture.",
    "hint": "Which cards compare the beds on the feature named in the claim?",
    "access": "Use spoken cards or keyboard selection; the learner chooses and explains the evidence.",
    "transfer": "Claim: A reading corner became busier after new cushions arrived. Notes say visits rose from 6 to 12; cushions were blue. Which note supports the claim, and what question remains?",
    "feedback": "Check that every selected observation directly addresses moisture and the comparison.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "On day 1, shaded soil stayed damp until noon; open soil dried by ten."
      },
      {
        "id": "p2",
        "label": "The cloth was green."
      },
      {
        "id": "p3",
        "label": "On day 2, both beds got equal water; only the shaded bed was still damp at noon."
      },
      {
        "id": "p4",
        "label": "The class liked the garden."
      }
    ],
    "stimulus": [
      "Class claim: The shade cloth kept soil damp longer on our test days.",
      "Notes from the same fictional garden trial are on the cards."
    ]
  },
  {
    "id": "writing-5",
    "grade": "5",
    "subject": "Writing",
    "slug": "writing",
    "skill": "ccss.writing.5.w.1",
    "title": "A letter with reasons",
    "goal": "Group your reasons in a letter to the library.",
    "tool": "compose",
    "label": "Make a case and organize your evidence.",
    "hint": "Which reasons describe need, and which describe whether a plan can work?",
    "access": "Offer movable source notes or voice-to-text. Leave the choice of groupings to the learner.",
    "transfer": "A club wants to move meetings earlier: eight learners miss the late bus and a room opens at lunch. Write a short note with two grouped reasons.",
    "feedback": "Check that each group supports the opinion and that the closing addresses the reader.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Opinion and audience"
      },
      {
        "id": "p2",
        "label": "Group one with evidence"
      },
      {
        "id": "p3",
        "label": "Group two and closing"
      }
    ],
    "stimulus": [
      "Fictional reading room: 12 visitors requested evening hours; 9 visit after practice. Staff can cover Tuesday evening; four volunteers can help shelve books."
    ]
  },
  {
    "id": "science-5",
    "grade": "5",
    "subject": "Science",
    "slug": "science",
    "skill": "ngss.5-ps1-1",
    "title": "Where did the gas go?",
    "goal": "Model matter before and after bubbles appear.",
    "tool": "sketch",
    "label": "Draw two labeled particle models of the bag.",
    "hint": "Where could material be if you can no longer see it in the liquid?",
    "access": "Build the models with named pieces or dictate particle locations before and after.",
    "transfer": "A closed bottle with water is 90 g. Some liquid becomes vapor and the bottle stays sealed. Describe the after-model and predict the scale reading.",
    "feedback": "Track the same matter across both boundaries; show how gas occupies space and explain the scale reading.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Before boundary"
      },
      {
        "id": "p2",
        "label": "After boundary"
      },
      {
        "id": "p3",
        "label": "Particle"
      },
      {
        "id": "p4",
        "label": "Gas region"
      }
    ],
    "stimulus": [
      "A sealed bag weighs 75 g before materials inside it react.",
      "Bubbles form, the bag expands, and it still weighs 75 g. Nothing leaks."
    ]
  },
  {
    "id": "social-studies-5",
    "grade": "5",
    "subject": "Social studies",
    "slug": "social-studies",
    "skill": "aivo.social-studies.5.bill-of-rights-match",
    "title": "Freedoms in ordinary life",
    "goal": "Connect three actions to the First Amendment.",
    "tool": "compose",
    "label": "Name each connection and the clue.",
    "hint": "Which action centers on speaking, publishing, or meeting with others? An action can involve more than one freedom.",
    "access": "Offer audio for archival wording and keep a plain-language list available.",
    "transfer": "A fictional club publishes a newsletter inviting residents to a peaceful meeting. Identify two freedoms and match each to an action.",
    "feedback": "Match each activity to a defensible freedom and the detail supporting that link.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Jai’s speech"
      },
      {
        "id": "p2",
        "label": "Mei’s newspaper"
      },
      {
        "id": "p3",
        "label": "The public gathering"
      }
    ],
    "stimulus": [
      "The 1791 First Amendment protects “the freedom of speech, or of the press” and “the right of the people peaceably to assemble” (National Archives).",
      "Fictional neighbors: Jai gives a public speech; Mei prints a neighborhood newspaper; several neighbors gather peacefully in the park."
    ]
  },
  {
    "id": "coding-5",
    "grade": "5",
    "subject": "Coding",
    "slug": "coding",
    "skill": "csta.1b-ap-11",
    "title": "A virtual pet won't eat",
    "goal": "Separate a pet game's jobs to find a feeding error.",
    "tool": "compose",
    "label": "Design modules and isolate the faulty behavior.",
    "hint": "Which jobs can you leave idle to test just feeding?",
    "access": "Dictate the job names and use a spoken before/action/after test.",
    "transfer": "A restart resets hunger to 0 but leaves yesterday's face on screen. Describe a test that distinguishes stale display from a failed reset.",
    "feedback": "State starting state, one action and an expected result. Use the trace to distinguish feeding from the timer or display.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Four jobs with clear boundaries"
      },
      {
        "id": "p2",
        "label": "One isolated test with expected output"
      },
      {
        "id": "p3",
        "label": "Likely faulty job and reason"
      }
    ],
    "stimulus": [
      "Each minute hunger should rise by 1. Giving an apple should reduce hunger by 2. A face shows mood. Restart clears the session.",
      "In a test starting at hunger 6, feeding one apple displays hunger 8; no minute tick occurred."
    ]
  },
  {
    "id": "speech-5",
    "grade": "5",
    "subject": "Speech & communication",
    "slug": "speech",
    "skill": "ccss.ela.5.sl.6",
    "title": "One event, two invitations",
    "goal": "Invite a friend and a committee to the same event.",
    "tool": "compose",
    "label": "Write or rehearse two versions.",
    "hint": "Which facts must both audiences receive?",
    "access": "Compose with AAC, type, or dictate; evaluate audience and meaning, not vocal register.",
    "transfer": "A free board-game swap will be Thursday in the library. Invite a classmate and notify the library team.",
    "feedback": "Compare the facts, greeting and level of detail in both versions.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Message for a friend"
      },
      {
        "id": "p2",
        "label": "Message for the committee"
      }
    ],
    "stimulus": [
      "The free comic and novel swap is Friday in the cafeteria.",
      "No money changes hands. The committee needs event details."
    ]
  },
  {
    "id": "social-5",
    "grade": "5",
    "subject": "Social & emotional learning",
    "slug": "social",
    "skill": "aivo.sel.5.measurable-goal-track",
    "title": "A goal you can check",
    "goal": "Help a fictional character define a two-week goal.",
    "tool": "compose",
    "label": "Make the action and its record visible.",
    "hint": "At the end of the fortnight, what could Kai count?",
    "access": "Choose numbers, icons or dictated words. Personal goals need not be disclosed.",
    "transfer": "A student wants to practice sketching on six of the next ten school days. Propose a checkable action and a tracker.",
    "feedback": "Someone reading the plan should be able to distinguish trying, doing and recording the action.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Action and frequency"
      },
      {
        "id": "p2",
        "label": "Two-week finish line"
      },
      {
        "id": "p3",
        "label": "Tracking method"
      }
    ],
    "stimulus": [
      "Kai wants to read more graphic novels and has ten weekday check-ins over two weeks.",
      "Kai can use a tick sheet or calendar."
    ]
  },
  {
    "id": "geography-5",
    "grade": "5",
    "subject": "Geography",
    "slug": "geography",
    "skill": "aivo.geography.5.map-school-issue",
    "title": "Where should the bins go?",
    "goal": "Build a litter map from the survey.",
    "tool": "board",
    "label": "Place one survey marker at each of the six sites. Use a combined marker where you propose a bin.",
    "hint": "Which sites combine heavy litter with a long walk to a bin?",
    "access": "Call out each coordinate, symbol and size to a partner.",
    "transfer": "On a new survey B2 has 18 wrappers and no nearby bin; A1 has 3 and a bin beside it. Where would you add one bin? Give both clues.",
    "feedback": "Check the size at every coordinate and whether your two proposed bins serve the busiest sites.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Small"
      },
      {
        "id": "p2",
        "label": "Medium"
      },
      {
        "id": "p3",
        "label": "Large"
      },
      {
        "id": "p4",
        "label": "Small + proposed bin"
      },
      {
        "id": "p5",
        "label": "Medium + proposed bin"
      },
      {
        "id": "p6",
        "label": "Large + proposed bin"
      }
    ],
    "stimulus": [
      "Coordinates use columns A–D and rows 1–4. Five-day counts: C1 29, D2 22, B3 6, A2 4, C4 3, A4 2.",
      "Legend: small 1–4, medium 5–9, large 10+. C1 is 45 m from a bin; D2 is over 30 m away."
    ]
  },
  {
    "id": "music-5",
    "grade": "5",
    "subject": "Music",
    "slug": "music",
    "skill": "aivo.music.5.revise-after-feedback",
    "title": "Revise the return",
    "goal": "Edit a melody after a peer comment.",
    "tool": "compose",
    "label": "Keep your original and make one traceable change.",
    "hint": "What can you change in the return while keeping it recognizable?",
    "access": "Dictate pitch names or use a note grid for the preserved and revised phrases.",
    "transfer": "A different peer says the middle section sounds too similar to A. Revise measure 2 and explain which musical feature creates contrast.",
    "feedback": "Compare the two versions by measure and connect the musical choice to the feedback.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Draft 2: your measure 3"
      },
      {
        "id": "p2",
        "label": "What changed from Draft 1"
      },
      {
        "id": "p3",
        "label": "Why this responds to the peer"
      }
    ],
    "stimulus": [
      "Draft 1: measure 1 C D E C; measure 2 G A G F; measure 3 C D E C. All quarter notes.",
      "Peer: “I hear A come back in measure 3. Could its ending feel more settled?”"
    ],
    "audio": [
      {
        "label": "Play the original phrase",
        "uri": "/aivo-studios/melody-aba.wav"
      }
    ]
  },
  {
    "id": "physical-education-5",
    "grade": "5",
    "subject": "Physical education",
    "slug": "physical-education",
    "skill": "aivo.physical-education.5.report-head-bumps",
    "title": "Speak up after a bump",
    "goal": "Write what a teammate should tell a trusted adult.",
    "tool": "compose",
    "label": "Give the coach a clear message about Jo.",
    "hint": "Which details does the coach need to hear before play continues?",
    "access": "Dictate the message or give it through AAC to a partner playing the adult.",
    "transfer": "After another player hits their head, they look confused and say they feel dizzy. Give the nearby adult a short report and state what happens to play.",
    "feedback": "Check that your message reports both changes, stops play and involves the adult promptly.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Two changes I noticed"
      },
      {
        "id": "p2",
        "label": "What I would do right away"
      }
    ],
    "stimulus": [
      "Fictional scene: after a head bump, Jo says their stomach feels queasy and answers much more slowly than usual.",
      "Jo wants another turn. A coach is nearby."
    ]
  },
  {
    "id": "world-languages-5",
    "grade": "5",
    "subject": "World languages",
    "slug": "world-languages",
    "skill": "aivo.world-languages.5.draw-spoken-description",
    "title": "The market stall",
    "goal": "Rebuild the scene described in Spanish.",
    "tool": "board",
    "label": "Arrange the objects from the description.",
    "hint": "Use the table as a reference. Replay one location phrase at a time.",
    "access": "Use keyboard placement, tactile objects, or partner-directed placement; transcript use is a reading alternative.",
    "transfer": "Listen to the fresh scene. Describe the objects and their positions.",
    "feedback": "Compare the relative positions against the spoken scene. The exact grid squares can vary.",
    "course": "Upper Elementary Spanish Listening — Novice Mid (ACTFL proficiency decoupled from chronological age)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Mesa"
      },
      {
        "id": "p2",
        "label": "Caja"
      },
      {
        "id": "p3",
        "label": "Silla"
      }
    ],
    "stimulus": [
      "Hear the Spanish passage. You may listen again."
    ],
    "audio": [
      {
        "label": "Play the Spanish passage",
        "text": "En el centro hay una mesa. A la izquierda de la mesa hay una caja. A la derecha hay una silla.",
        "language": "es"
      }
    ],
    "transferAudio": [
      {
        "label": "Play the fresh passage",
        "text": "El libro está en el centro. El vaso está a la izquierda. La llave está a la derecha.",
        "language": "es"
      }
    ]
  },
  {
    "id": "engineering-5",
    "grade": "5",
    "subject": "Engineering",
    "slug": "engineering",
    "skill": "aivo.engineering.5.graph-beam-sag",
    "title": "A paper span bends",
    "goal": "Identify the largest tested load allowed by the bend limit.",
    "tool": "mark",
    "label": "Mark the highest tested load that meets the limit.",
    "hint": "At which step does the bend stop rising at its earlier rate?",
    "access": "Work from the labeled pairs instead of a drawn graph, or plot them yourself.",
    "transfer": "A second beam sags 1, 2, 3 and 7 mm at 2, 4, 6 and 8 N. Give the largest tested load under 4 mm, and describe the unusual change.",
    "feedback": "Compare each load's measured sag to the limit. Qualification applies only to loads actually tested.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "8 N"
      },
      {
        "id": "p2",
        "label": "2 N"
      },
      {
        "id": "p3",
        "label": "6 N"
      },
      {
        "id": "p4",
        "label": "4 N"
      }
    ],
    "stimulus": [
      "Same model beam each time. Loads in N: 0, 2, 4, 6, 8.",
      "Sag in mm: 0, 1, 2, 3, 8. The allowed sag is at most 3.5 mm."
    ]
  },
  {
    "id": "executive-function-5",
    "grade": "5",
    "subject": "Executive function",
    "slug": "executive-function",
    "skill": "aivo.executive-function.5.backward-plan-week",
    "title": "Plan back from Friday",
    "goal": "Make a five-day plan for a Friday science booklet.",
    "tool": "compose",
    "label": "Give each day a milestone you could check.",
    "hint": "Which work has to exist before you can label the diagram or check the whole booklet?",
    "access": "Dictate day names and actions or use five paper day cards, then record the sequence.",
    "transfer": "A display is due Wednesday morning. Monday has 30 minutes, Tuesday has 20 and Wednesday has 5. Plan when to gather facts, make the display and check it.",
    "feedback": "Check the order, Tuesday’s short window and what remains on Friday morning. Each milestone should leave something visible.",
    "course": "Compass Upper-Elementary Planning",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Monday and Tuesday milestones"
      },
      {
        "id": "p2",
        "label": "Wednesday and Thursday milestones"
      },
      {
        "id": "p3",
        "label": "Friday milestone and deadline"
      }
    ],
    "stimulus": [
      "Due Friday at noon: researched facts, labeled diagram, explanation, cover and final check.",
      "You have 30 minutes Monday, Wednesday and Thursday; 15 Tuesday; 15 Friday morning."
    ]
  },
  {
    "id": "life-5",
    "grade": "5",
    "subject": "Life skills",
    "slug": "life",
    "skill": "aivo.life.5.verify-receipt",
    "title": "Check a receipt line",
    "goal": "Compare a shopping list against its receipt.",
    "tool": "compose",
    "label": "Identify the mismatch and make a counter request.",
    "hint": "How many units on that line were actually in the basket?",
    "access": "Use four picture-item labels or dictate the request. Keep payment information fictional.",
    "transfer": "A basket has two notebooks at $2 each. The receipt shows three. Write the difference and a polite correction request.",
    "feedback": "Check abbreviation, quantity, price difference and whether the request tells the clerk what to review.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Receipt line and basket match"
      },
      {
        "id": "p2",
        "label": "Difference in charge"
      },
      {
        "id": "p3",
        "label": "A clear request"
      }
    ],
    "stimulus": [
      "Basket: 1 loaf, 1 pear, 1 water and 1 bag of rice.",
      "Receipt: BRD 1, PEAR 1, SPK WATER 3 at $1.75 each, RICE 1."
    ]
  },
  {
    "id": "art-5",
    "grade": "5",
    "subject": "Art",
    "slug": "art",
    "skill": "aivo.art.5.trace-exchange-styles",
    "title": "Write a ceramic wall label",
    "goal": "Trace a borrowed design detail and a local change.",
    "tool": "compose",
    "label": "Write a short museum label for the Valley bowl.",
    "hint": "Which details appear in both objects, and which appear on only the bowl?",
    "access": "Dictate the label using named visual details from the object descriptions.",
    "transfer": "Two studios exchange bowls. One repeats the other’s spiral border but uses local green clay and a different shape. Write a one-sentence caption naming continuity and change.",
    "feedback": "Ground the label in the stated exchange and the visible details.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "How the makers met"
      },
      {
        "id": "p2",
        "label": "A borrowed visual detail"
      },
      {
        "id": "p3",
        "label": "A locally changed feature"
      }
    ],
    "stimulus": [
      "In a fictional port exchange, makers from Harbor bring plates with a white glaze and a blue eight-point star border.",
      "Valley makers use the glaze and border on their local red clay bowls, adding painted yellow leaves."
    ]
  },
  {
    "id": "math-6",
    "grade": "6",
    "subject": "Math",
    "slug": "math",
    "skill": "ccss.math.6.ee.b.7",
    "title": "What's left of the trail?",
    "goal": "Build and check an equation for a trail.",
    "tool": "compose",
    "label": "Record an equation and check your solution.",
    "hint": "How do distance walked and distance left combine?",
    "access": "Use speech or a keyboard; words such as “equals” can stand in for symbols.",
    "transfer": "Four identical ribbon pieces measure 18 cm altogether. Solve for one length and verify it.",
    "feedback": "Your answer should restore the original total when substituted, with compatible units.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Equation and value of r"
      },
      {
        "id": "p2",
        "label": "Check using the original distance"
      }
    ],
    "stimulus": [
      "A trail is 14 km long. Mina already walked 8 km.",
      "Let r stand for the distance remaining."
    ]
  },
  {
    "id": "reading-6",
    "grade": "6",
    "subject": "Reading",
    "slug": "reading",
    "skill": "ccss.ela.6.ri.8",
    "title": "Check the editorial",
    "goal": "Separate evidence-backed claims from predictions.",
    "tool": "compose",
    "label": "Audit the argument.",
    "hint": "Ask which day was measured and which day is predicted.",
    "access": "Read the editorial aloud or in short segments; dictation and AAC are valid reasoning modes.",
    "transfer": "A fictional café counted 30 soup orders Monday and predicts 50 on Thursday without a trial. Which statement has evidence, and what would test the second?",
    "feedback": "Make sure the cited evidence concerns the same group, day, and outcome as its claim.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Supported claim and its evidence"
      },
      {
        "id": "p2",
        "label": "Untested claim and evidence still needed"
      }
    ],
    "stimulus": [
      "Fictional editorial: “The late bus served 18 club members on Tuesday. Our sign-in sheet lists 18 riders. A later Friday bus would fill every seat. No Friday trial has run.”"
    ]
  },
  {
    "id": "writing-6",
    "grade": "6",
    "subject": "Writing",
    "slug": "writing",
    "skill": "ccss.writing.6.w.3e",
    "title": "Earn the ending",
    "goal": "Finish the story so the opening conflict matters.",
    "tool": "compose",
    "label": "Compose an ending and explain the link.",
    "hint": "What changed when Rae heard another person struggling?",
    "access": "Offer audio of the opening and accept oral composition or typing.",
    "transfer": "Dev plans to quit the garden team after one mistake; he then finds a younger grower copying his careful labels. Write a plausible final moment.",
    "feedback": "A reader should recognize the original tension and see how the final action addresses it.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "My ending"
      },
      {
        "id": "p2",
        "label": "How it resolves or reframes the opening"
      }
    ],
    "stimulus": [
      "Rae promised to play a solo but hid her drumsticks when the hall filled. Halfway through, the drummer beside her lost the beat. Rae tapped the rhythm quietly on the rim."
    ]
  },
  {
    "id": "science-6",
    "grade": "6",
    "subject": "Science",
    "slug": "science",
    "skill": "aivo.science.6.sort-evidence-from-opinion",
    "title": "What was actually measured?",
    "goal": "Separate observations, interpretations and preferences.",
    "tool": "compose",
    "label": "Classify the three statements and defend one label.",
    "hint": "Which instrument reading would be needed to test the proposed cause?",
    "access": "Listen to the statements one at a time or name their categories aloud.",
    "transfer": "A wet sheet tore under 5 g and a dry sheet under 12 g. A learner says water loosened the fibers. Identify the evidence and the inference.",
    "feedback": "Match each statement to its source: direct observation, proposed explanation or personal preference.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Measured evidence"
      },
      {
        "id": "p2",
        "label": "Inference and why"
      },
      {
        "id": "p3",
        "label": "Opinion and why"
      }
    ],
    "stimulus": [
      "After ten minutes in water, paper straw B bent under 10 g; reusable straw A bent under 40 g.",
      "One learner says B may have absorbed more water. Another says A looks nicer. No water uptake was measured."
    ]
  },
  {
    "id": "social-studies-6",
    "grade": "6",
    "subject": "Social studies",
    "slug": "social-studies",
    "skill": "c3.6.d4.com.4",
    "title": "Whose water figures?",
    "goal": "Judge two sources on the same claim.",
    "tool": "compose",
    "label": "Audit both sources.",
    "hint": "How many places does each source cover, and what else changed that month?",
    "access": "Show the two source cards separately with optional audio and dictated annotation.",
    "transfer": "A lamp maker credits bulbs for every saving. A single store cut usage after buying bulbs and shortening hours. Explain what the records can establish.",
    "feedback": "Distinguish a measured change from a claim about its cause. Address the scope of both sources.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Interest or limit of the seller"
      },
      {
        "id": "p2",
        "label": "What the ledger supports"
      },
      {
        "id": "p3",
        "label": "What would test the claim"
      }
    ],
    "stimulus": [
      "Invented dossier: a meter seller says, “Every town cut waste in half with our device.” No towns or time periods are listed.",
      "A fictional town ledger records a fall from 100 to 88 units in one block after repairs and meter installation in the same month."
    ]
  },
  {
    "id": "coding-6",
    "grade": "6",
    "subject": "Coding",
    "slug": "coding",
    "skill": "csta.2-cs-02",
    "title": "The rover's stop sensor",
    "goal": "Trace and repair the rule for a model rover.",
    "tool": "compose",
    "label": "Record what happens before and after your repair.",
    "hint": "What must happen when the distance is exactly the threshold?",
    "access": "Use “at most” in place of an inequality sign, or dictate each trace row.",
    "transfer": "A virtual proximity light must turn on at 12 cm or nearer. Write the condition and expected outputs at 11, 12 and 13 cm.",
    "feedback": "Your rule must classify near, far and boundary cases. Trace the brake output for each.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Current outputs at 18, 30 and 85"
      },
      {
        "id": "p2",
        "label": "Replacement rule"
      },
      {
        "id": "p3",
        "label": "Retest outputs in the same order"
      }
    ],
    "stimulus": [
      "In a simulation, the brake must be ON at 30 cm or nearer and OFF farther away.",
      "Current program: if distance > 30, set brake ON; otherwise OFF.",
      "Test inputs: 18 cm, 30 cm, 85 cm."
    ]
  },
  {
    "id": "speech-6",
    "grade": "6",
    "subject": "Speech & communication",
    "slug": "speech",
    "skill": "aivo.speech.6.resist-time-pressure",
    "title": "Keep the floor",
    "goal": "Give a fictional speaker room to finish a library request.",
    "tool": "compose",
    "label": "Build a turn-holding signal and finish the request.",
    "hint": "How can Priya signal that her request is still in progress?",
    "access": "A wait symbol and a typed phrase count equally. Optional vocal role-play requires separate SLP review.",
    "transfer": "At the art desk, Lee needs green paper for Friday. The helper interrupts after “paper.” Show how Lee can hold the turn and finish.",
    "feedback": "Could the listener recognize the turn signal and understand the complete request?",
    "course": "Echo Communication Pacing & Self-Advocacy (SLP-Scoped)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "My pause or turn-holding signal"
      },
      {
        "id": "p2",
        "label": "The rest of Priya’s request"
      }
    ],
    "stimulus": [
      "Priya starts asking for a study room.",
      "The librarian begins to answer before Priya has specified Tuesday at 3."
    ]
  },
  {
    "id": "social-6",
    "grade": "6",
    "subject": "Social & emotional learning",
    "slug": "social",
    "skill": "aivo.sel.6.check-before-sharing",
    "title": "Before resharing",
    "goal": "Verify an anonymous claim about a local nature center.",
    "tool": "compose",
    "label": "Decide what to check before sharing.",
    "hint": "What would be stronger evidence than the share count?",
    "access": "Use a private typed note or AAC selection and explanation; no real post or social account is needed.",
    "transfer": "A popular anonymous post says the town pool will close early. Identify a credible independent check and explain when you would share.",
    "feedback": "Address both the original source and a separate way to verify the claim.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "What is unknown about the source?"
      },
      {
        "id": "p2",
        "label": "Independent check and sharing decision"
      }
    ],
    "stimulus": [
      "A post with 900 shares says Riverview Nature Center will close; it names no author.",
      "A public announcement page is maintained by the center."
    ]
  },
  {
    "id": "geography-6",
    "grade": "6",
    "subject": "Geography",
    "slug": "geography",
    "skill": "aivo.geography.6.calculate-population-density",
    "title": "Average people per square kilometer",
    "goal": "Calculate two population densities and explain the limits of an average.",
    "tool": "compose",
    "label": "Record a density for each place and one cautious interpretation.",
    "hint": "If the areas are equal, what comparison follows from the populations?",
    "access": "Use a calculator and dictate the units and interpretation.",
    "transfer": "A region has 60,000 people in 200 km², with most homes near one river. Find its density and explain what the average conceals.",
    "feedback": "Keep the units, show division and avoid assuming everyone lives at the national average.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "South Korea, people per km²"
      },
      {
        "id": "p2",
        "label": "Iceland, people per km²"
      },
      {
        "id": "p3",
        "label": "One possibility for travel or housing"
      }
    ],
    "stimulus": [
      "Rounded practice figures: 52,000,000 people in South Korea and 380,000 in Iceland. For this model, use 100,000 km² for each.",
      "Density equals people divided by area. Homes can cluster within either country."
    ]
  },
  {
    "id": "music-6",
    "grade": "6",
    "subject": "Music",
    "slug": "music",
    "skill": "aivo.music.6.hear-basic-intervals",
    "title": "Name the heard distance",
    "goal": "Match pairs of notes to interval names.",
    "tool": "observe",
    "label": "An adult records the intervals you identify by ear.",
    "hint": "Does the pair stay put, move a little or span a wide distance?",
    "access": "Answer using fingers or AAC interval names. Visual pitch practice is recorded separately from listening.",
    "transfer": "Ask the facilitator to shuffle and play these two hidden cues from a new starting note: A–A unison and D–high D. Signal which interval you hear on each turn.",
    "feedback": "The adult compares each response to the played pair and notes any visual or verbal help.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Identify pair 1"
      },
      {
        "id": "p2",
        "label": "Identify pair 2"
      },
      {
        "id": "p3",
        "label": "Identify pairs 3 and 4"
      }
    ],
    "stimulus": [
      "A facilitator makes four folded cue cards: E–G, F–F an octave higher, D–A and G–the same G. Shuffle the cards privately.",
      "The facilitator plays each pair on a tuned instrument, with hands out of view. Listen and name each as unison, third, fifth or octave."
    ]
  },
  {
    "id": "physical-education-6",
    "grade": "6",
    "subject": "Physical education",
    "slug": "physical-education",
    "skill": "aivo.physical-education.6.sustain-cooperative-rally",
    "title": "Keep the rally alive",
    "goal": "Send controlled returns a partner can reach.",
    "tool": "observe",
    "label": "Choose what your observer will watch for.",
    "hint": "Where can your partner comfortably play the next ball?",
    "access": "Use a standing, seated or tabletop rally with an accessible implement; record what was observed.",
    "transfer": "Your partner moves one place left. On the next supervised rally, aim two returns into their new reachable area.",
    "feedback": "The observer records the actual rally length and the placements you contributed.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Aim within the partner’s reach"
      },
      {
        "id": "p2",
        "label": "Cushion and return"
      },
      {
        "id": "p3",
        "label": "Adjust direction after feedback"
      }
    ],
    "stimulus": [
      "With an authorized adult, agree on a soft ball or balloon and a low net, table or rebound wall.",
      "Work together for four consecutive returns, adjusting the target to each partner’s reach."
    ]
  },
  {
    "id": "world-languages-6",
    "grade": "6",
    "subject": "World languages",
    "slug": "world-languages",
    "skill": "aivo.world-languages.6.narrate-picture-sequence",
    "title": "Give the pictures a plot",
    "goal": "Connect the four scenes in Spanish.",
    "tool": "compose",
    "label": "Tell a connected story in Spanish.",
    "hint": "Which Spanish words can show when one event follows another?",
    "access": "Use accessible scene descriptions. Typing or AAC can demonstrate a narrative; assess speech production only from a spoken sample.",
    "transfer": "New sequence: 📚 Luis packs books; 🚲 his bicycle tire is flat; 🧰 a neighbor helps; 🏫 Luis reaches school. Tell this story in Spanish.",
    "feedback": "Check the order, include a connection between events, and make the ending understandable.",
    "course": "Middle School Spanish I–II — Novice High (ACTFL proficiency decoupled from chronological age)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Cómo empieza"
      },
      {
        "id": "p2",
        "label": "Qué cambia"
      },
      {
        "id": "p3",
        "label": "Cómo termina"
      }
    ],
    "stimulus": [
      "Picture sequence: 🌧️ rain begins; 🚌 Ana misses a bus; ☂️ a friend arrives with an umbrella; 🚶 both walk home."
    ]
  },
  {
    "id": "engineering-6",
    "grade": "6",
    "subject": "Engineering",
    "slug": "engineering",
    "skill": "ngss.ms-ets1-1",
    "title": "A shelter for school bikes",
    "goal": "Turn a bike-shelter request into a testable brief.",
    "tool": "compose",
    "label": "Specify success measures and hard limits.",
    "hint": "Which features would you measure after building, and which limits must every design respect?",
    "access": "Dictate a structured brief or label a site-plan sketch.",
    "transfer": "A school wants a shelter for eight scooters. It must fit a 3 m by 2 m site and keep the path dry. Write one measurable criterion and two constraints.",
    "feedback": "Give units or a repeatable test for each criterion, and include a constraint that protects access or drainage.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Two measurable performance criteria"
      },
      {
        "id": "p2",
        "label": "Three constraints"
      },
      {
        "id": "p3",
        "label": "How you would check a trade-off"
      }
    ],
    "stimulus": [
      "The school wants 12 bikes sheltered from angled rain. Budget $500. Site 4 m by 3 m.",
      "The walkway must stay at least 1.2 m wide. Water must drain away from it."
    ]
  },
  {
    "id": "executive-function-6",
    "grade": "6",
    "subject": "Executive function",
    "slug": "executive-function",
    "skill": "aivo.executive-function.6.chunk-the-directions",
    "title": "Chunk a library routine",
    "goal": "Group seven library actions so the next visit is easier to follow.",
    "tool": "compose",
    "label": "Give your groups names and list the numbers in them.",
    "hint": "Where does the purpose change from getting ready to doing the research?",
    "access": "Use the numbers instead of copying the instructions. A screen reader or partner can reread any step.",
    "transfer": "Group these six camera actions into named chunks: borrow camera, install card, take photo, check photo, remove card, return camera. Name a useful check.",
    "feedback": "Every number should appear once. Could a classmate tell why the steps in each group belong together?",
    "course": "Compass Middle-School Executive Toolkit",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Groups and step numbers"
      },
      {
        "id": "p2",
        "label": "Where I will pause and what I will check"
      }
    ],
    "stimulus": [
      "1 Sign in. 2 Collect a tablet. 3 Find a source. 4 Record its title. 5 Cite the fact you use. 6 Log out. 7 Return the tablet.",
      "Use two or three groups. Give each a short label and choose one pause to check your work."
    ]
  },
  {
    "id": "life-6",
    "grade": "6",
    "subject": "Life skills",
    "slug": "life",
    "skill": "aivo.life.6.email-a-teacher",
    "title": "Write an answerable email",
    "goal": "Help Samira ask for the correct class map.",
    "tool": "compose",
    "label": "Draft the three parts of the email.",
    "hint": "Could the teacher fix the problem after reading this once?",
    "access": "Use a sentence bank, AAC or dictation. The mock email stays in the activity.",
    "transfer": "Fictional Eli Tran, Period 2, cannot open the “Watershed Lab” diagram. Draft a message requesting an accessible copy.",
    "feedback": "Name the exact resource and ask one clear question. Check for a greeting and identifiable fictional sign-off.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Specific subject line"
      },
      {
        "id": "p2",
        "label": "Greeting, context and one request"
      },
      {
        "id": "p3",
        "label": "Sign-off and class"
      }
    ],
    "stimulus": [
      "Samira Patel, Period 5, cannot open the “Ancient Trade Routes” map.",
      "The class task is due Thursday and the teacher can send an alternate link."
    ]
  },
  {
    "id": "art-6",
    "grade": "6",
    "subject": "Art",
    "slug": "art",
    "skill": "aivo.art.6.restate-received-critique",
    "title": "What the critique means",
    "goal": "Choose a critique point that helps your bowl look grounded.",
    "tool": "compose",
    "label": "Paraphrase the feedback and decide what to do.",
    "hint": "Which comment bears directly on your intended effect?",
    "access": "Read the two critique notes aloud; respond in speech, text or AAC.",
    "transfer": "A peer says your portrait’s eyes look in different directions and suggests purple because it is their favorite. Paraphrase and choose one response.",
    "feedback": "Keep both points distinct and explain the decision using how the picture looks.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Visual observation in my words"
      },
      {
        "id": "p2",
        "label": "Personal preference in my words"
      },
      {
        "id": "p3",
        "label": "Decision and reason"
      }
    ],
    "stimulus": [
      "Partner’s note: “The shadow seems to float away from the bowl. I would also paint the background lime because I like lime.”",
      "Your intent is to make the bowl rest convincingly on the table."
    ]
  },
  {
    "id": "math-7",
    "grade": "7",
    "subject": "Math",
    "slug": "math",
    "skill": "ccss.math.7.rp.a.3",
    "title": "Two price changes",
    "goal": "Follow what happens to the price at each change.",
    "tool": "model",
    "label": "Set both prices in dollars.",
    "hint": "What price is the second percentage taken from?",
    "access": "Set the totals by keyboard; a spoken or written calculation works for the explanation.",
    "transfer": "A $60 item goes up 20% and down 10%. What is the final price, and why do the two rates act on different amounts?",
    "feedback": "Check each change against the amount immediately before it.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Price after the increase"
      },
      {
        "id": "p2",
        "label": "Price after the discount"
      }
    ],
    "stimulus": [
      "A jacket costs $40. The store raises the price by 25%, then takes 20% off the new price."
    ]
  },
  {
    "id": "reading-7",
    "grade": "7",
    "subject": "Reading",
    "slug": "reading",
    "skill": "ccss.ela.7.l.5a",
    "title": "An allusion on stage",
    "goal": "Explain what Jamal means by his comparison.",
    "tool": "compose",
    "label": "Connect text and reference.",
    "hint": "What keeps starting over in each scene?",
    "access": "Offer the reference and story in audio; permit a spoken or symbol-supported explanation.",
    "transfer": "Reference: In a familiar fable, a slow tortoise keeps moving during a race. A student calls her steady revision schedule “my tortoise pace.” Interpret the comparison in context.",
    "feedback": "Can a reader connect the reference to Jamal’s situation and the feeling his words suggest?",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Shared idea"
      },
      {
        "id": "p2",
        "label": "What the allusion suggests about Jamal"
      }
    ],
    "stimulus": [
      "Reference note: In the myth of Sisyphus, each time his stone almost reaches the top it rolls down again.",
      "Story: Just as Jamal reset the entire school stage, the director handed him a new floor plan. “Back to my boulder,” he murmured."
    ]
  },
  {
    "id": "writing-7",
    "grade": "7",
    "subject": "Writing",
    "slug": "writing",
    "skill": "ccss.writing.7.w.4",
    "title": "From chat to notice",
    "goal": "Turn a rough message into a clear notice.",
    "tool": "compose",
    "label": "Write the notice and check it.",
    "hint": "Would a new family know what to bring, when to arrive, and where to go if it rains?",
    "access": "Use dictation or a spelling aid; distinguish supported editing from unaided mechanics.",
    "transfer": "Turn this chat into a notice: “fri book swap noon library bring 1 book. no book? come anyway.”",
    "feedback": "Check the source facts, useful order, punctuation and tone for your audience.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Family notice"
      },
      {
        "id": "p2",
        "label": "What I clarified for a new reader"
      }
    ],
    "stimulus": [
      "Rough team chat: “tmrw bring gloves!! west gate 4. path cleanup ends 5. if rain meet indoors by office.”",
      "Audience: families new to the school. Tomorrow is Thursday."
    ]
  },
  {
    "id": "science-7",
    "grade": "7",
    "subject": "Science",
    "slug": "science",
    "skill": "aivo.science.7.find-patterns-and-error",
    "title": "A suspicious pond reading",
    "goal": "Decide how one unusual reading affects a depth trend.",
    "tool": "compose",
    "label": "Write a measurement note that distinguishes a flag from proof.",
    "hint": "At which depth do repeat readings disagree?",
    "access": "Hear one depth at a time or respond in short labeled numeric and spoken fields.",
    "transfer": "At another depth, readings are 6, 6 and 12 mg/L. Compute both means with and without the largest value. What would you verify before removing it?",
    "feedback": "Show both denominators and units. Explain whether your trend depends on excluding the reading, and how another measurement could help.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Flagged value and a possible error source"
      },
      {
        "id": "p2",
        "label": "Both means at that depth"
      },
      {
        "id": "p3",
        "label": "Trend and a useful recheck"
      }
    ],
    "stimulus": [
      "Oxygen in mg/L, three readings per depth.",
      "0 m: 9, 9, 9. 1 m: 7, 7, 7.",
      "2 m: 5, 5, 14. 3 m: 4, 4, 4.",
      "Keep the original record. Compare means with and without the unusual reading."
    ],
    "table": {
      "caption": "Readings by depth",
      "rows": [
        [
          "Depth",
          "Read 1",
          "Read 2",
          "Read 3"
        ],
        [
          "0 m",
          "9 mg/L",
          "9 mg/L",
          "9 mg/L"
        ],
        [
          "1 m",
          "7 mg/L",
          "7 mg/L",
          "7 mg/L"
        ],
        [
          "2 m",
          "5 mg/L",
          "5 mg/L",
          "14 mg/L"
        ],
        [
          "3 m",
          "4 mg/L",
          "4 mg/L",
          "4 mg/L"
        ]
      ]
    }
  },
  {
    "id": "social-studies-7",
    "grade": "7",
    "subject": "Social studies",
    "slug": "social-studies",
    "skill": "aivo.social-studies.7.read-pay-stub",
    "title": "Read a sample pay stub",
    "goal": "Account for the gap between gross and take-home pay.",
    "tool": "compose",
    "label": "Explain the sample pay record.",
    "hint": "Begin with the pay before deductions. What changes if the worker drops the optional plan?",
    "access": "Offer a calculator or labeled rows; the goal is interpreting a simulated record.",
    "transfer": "New simulated stub: gross 180 credits, required withholding 18, optional pass 6. Show the take-home amount and how it changes without the pass.",
    "feedback": "Check that take-home plus both deductions returns to gross pay and that you read each deduction’s label.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Take-home pay and calculation"
      },
      {
        "id": "p2",
        "label": "Required deduction"
      },
      {
        "id": "p3",
        "label": "Optional deduction and its effect"
      }
    ],
    "stimulus": [
      "Classroom simulation only. Gross pay: 240 credits. Required simulated withholding: 24. Optional meal-plan deduction the worker chose: 10. No other deductions."
    ]
  },
  {
    "id": "coding-7",
    "grade": "7",
    "subject": "Coding",
    "slug": "coding",
    "skill": "csta.2-ap-13.decomposition",
    "title": "Split the trail counter",
    "goal": "Divide a trail sign program into three responsibilities.",
    "tool": "compose",
    "label": "Give each responsibility an input and output.",
    "hint": "Which function should be able to run without any sign attached?",
    "access": "Dictate a data-flow diagram or use short function signatures in plain text.",
    "transfer": "A sensor now sends one tick per visitor; the sign layout and busy threshold stay unchanged. Trace 43 ticks and identify which logic must change.",
    "feedback": "Follow one value across the interfaces. A display change should leave the counting rule intact.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Read and convert functions"
      },
      {
        "id": "p2",
        "label": "Display function and trace for 104"
      },
      {
        "id": "p3",
        "label": "Change if a new sensor reports visitors directly"
      }
    ],
    "stimulus": [
      "A light sensor emits two pulses per visitor. The sign displays “busy” at 40 visitors or more.",
      "The program reads 104 pulses, converts to visitors, then displays the count and status."
    ]
  },
  {
    "id": "speech-7",
    "grade": "7",
    "subject": "Speech & communication",
    "slug": "speech",
    "skill": "aivo.speech.7.strategy-phone-calls",
    "title": "Prepare a practice call",
    "goal": "Use one call to prepare for another.",
    "tool": "compose",
    "label": "Make a practical call-prep note.",
    "hint": "Which part cost time because information was missing?",
    "access": "Use a silent written call script or AAC presets. Evaluate preparation rather than speech fluency.",
    "transfer": "For a mock equipment desk call, request four easels for Friday for one hour. Build a prep card and name a strategy to carry forward.",
    "feedback": "Does the cue card include what the next listener needs, while keeping the helpful start?",
    "course": "Echo Pragmatic Call & Strategy Practice (SLP-Scoped)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Move to keep"
      },
      {
        "id": "p2",
        "label": "Missing detail from call one"
      },
      {
        "id": "p3",
        "label": "Cue card for the library call"
      }
    ],
    "stimulus": [
      "Malik’s practice bike-shop call: a short opening pause helped; he stopped to look up his wheel size.",
      "Next call: request the library room for six people, Tuesday, 40 minutes."
    ]
  },
  {
    "id": "social-7",
    "grade": "7",
    "subject": "Social & emotional learning",
    "slug": "social",
    "skill": "aivo.sel.7.spot-skew-and-delay",
    "title": "Buy time under pressure",
    "goal": "Spot two pressures and give a character room to decide.",
    "tool": "compose",
    "label": "Analyze the pressure and craft a delay.",
    "hint": "What in the wording makes it harder for Jay to check the proposal?",
    "access": "Use a prepared AAC phrase, a short written note or another non-escalating response; no personal example needed.",
    "transfer": "A fictional club chat says, “All of us chose A. Reply in one minute.” Draft a delay and identify the pressures.",
    "feedback": "The reply should give Jay time without escalating the exchange or implying everyone agrees.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Pressure from time"
      },
      {
        "id": "p2",
        "label": "Pressure from the group"
      },
      {
        "id": "p3",
        "label": "A response Jay could use"
      }
    ],
    "stimulus": [
      "At the bell, teammates say, “Everyone wants this. Vote right now!”",
      "Jay has not read the proposal."
    ]
  },
  {
    "id": "geography-7",
    "grade": "7",
    "subject": "Geography",
    "slug": "geography",
    "skill": "aivo.geography.7.match-map-purpose",
    "title": "A map for the job",
    "goal": "Choose a projection for each mission.",
    "tool": "compose",
    "label": "Name a projection and a trade-off for each map.",
    "hint": "Which property changes the answer your map reader needs?",
    "access": "Read the projection descriptions aloud and dictate the reason.",
    "transfer": "A publisher needs a map comparing forest areas across latitudes. Which property matters most, and what could a reader misjudge on a bearing map?",
    "feedback": "Check that the reason names the preserved property and an accepted distortion.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Compare wheat-growing land areas"
      },
      {
        "id": "p2",
        "label": "Plot a constant compass bearing"
      },
      {
        "id": "p3",
        "label": "Make a general world atlas page"
      }
    ],
    "stimulus": [
      "Equal Earth preserves relative area. Mercator preserves local angles and shows constant compass bearings as straight lines.",
      "Robinson compromises on area and shape for general world reference."
    ]
  },
  {
    "id": "music-7",
    "grade": "7",
    "subject": "Music",
    "slug": "music",
    "skill": "aivo.music.7.add-harmony-line",
    "title": "A harmony above",
    "goal": "Write a line a diatonic third above the melody.",
    "tool": "compose",
    "label": "Keep the rhythm and write the matching pitches.",
    "hint": "Which scale pitch is two positions above each starting pitch?",
    "access": "Dictate pitch names, including sharps; indicate octave when a note crosses it.",
    "transfer": "A new D-major melody goes G A B G. Give a diatonic third above each note, identifying the octave crossing if needed.",
    "feedback": "Check each vertical pair and retain the scale’s sharps and the melody’s rhythm.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Harmony for measure 1"
      },
      {
        "id": "p2",
        "label": "Harmony for measure 2"
      }
    ],
    "stimulus": [
      "D-major scale: D E F♯ G A B C♯ D. Count the starting note as one.",
      "Melody: D E F♯ D, then E F♯ G E. Every note is a quarter note."
    ]
  },
  {
    "id": "physical-education-7",
    "grade": "7",
    "subject": "Physical education",
    "slug": "physical-education",
    "skill": "aivo.physical-education.7.skills-under-pressure",
    "title": "Find a passing angle",
    "goal": "Make three linked passes under light pressure.",
    "tool": "observe",
    "label": "Show the passing combination to your observer.",
    "hint": "Which angle lets a teammate receive without going through the defender?",
    "access": "Use an adapted ball or passing lane; a board rehearsal supplies tactical evidence only.",
    "transfer": "The defender moves between you and your usual receiver. Choose a new lane and try the pass in supervised play.",
    "feedback": "The adult checks for three linked passes, an angle adjustment and a controlled reception.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Change my angle"
      },
      {
        "id": "p2",
        "label": "Receive under control"
      },
      {
        "id": "p3",
        "label": "Send a reachable pass"
      }
    ],
    "stimulus": [
      "In an authorized adult’s adapted passing square, three attackers play against one light defender.",
      "Set wide, reachable lanes and agree on rolling, bouncing or passing the ball."
    ]
  },
  {
    "id": "world-languages-7",
    "grade": "7",
    "subject": "World languages",
    "slug": "world-languages",
    "skill": "aivo.world-languages.7.photo-essay-captions",
    "title": "Captions for visitors",
    "goal": "Write connected Spanish captions for the editors.",
    "tool": "compose",
    "label": "Draft a caption sequence for a visitor.",
    "hint": "Give readers a detail they can see and a way to follow the shift to the next photo.",
    "access": "Offer alt descriptions for the images and dictation with learner-controlled Spanish corrections.",
    "transfer": "New photos show a musician setting out chairs, visitors arriving, a shared performance and the closing applause. Caption the sequence in Spanish.",
    "feedback": "Can a reader follow all four photos in order without assumptions about a whole culture?",
    "course": "Middle School Spanish II — Novice High (ACTFL proficiency decoupled from chronological age)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Leyendas para las fotos 1 y 2"
      },
      {
        "id": "p2",
        "label": "Leyendas para las fotos 3 y 4"
      },
      {
        "id": "p3",
        "label": "Conexión entre las escenas"
      }
    ],
    "stimulus": [
      "Four imagined exhibit photos: a family arrives at a community art workshop; a teacher passes out paper; two learners make colorful cutouts; the finished designs hang in a window. These depict this fictional event only."
    ]
  },
  {
    "id": "engineering-7",
    "grade": "7",
    "subject": "Engineering",
    "slug": "engineering",
    "skill": "aivo.engineering.7.raise-strength-ratio",
    "title": "Which span uses less material?",
    "goal": "Rank model spans by load carried per gram.",
    "tool": "order",
    "label": "Arrange the models from most to least efficient.",
    "hint": "Does the span carrying the greatest load also use the least material for that load?",
    "access": "Move model cards with up/down controls or dictate the ordered names.",
    "transfer": "A fourth tabletop span of mass 30 g carries 900 g. Propose a change that could improve its ratio, and state two measurements to test it.",
    "feedback": "Divide the two masses for each model. Use those ratios, rather than maximum load alone, to check the order.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Model B"
      },
      {
        "id": "p2",
        "label": "Model A"
      },
      {
        "id": "p3",
        "label": "Model C"
      }
    ],
    "stimulus": [
      "Model A: mass 20 g, holds 800 g. Model B: mass 40 g, holds 1,200 g. Model C: mass 25 g, holds 1,250 g.",
      "Efficiency = supported mass ÷ model mass."
    ]
  },
  {
    "id": "executive-function-7",
    "grade": "7",
    "subject": "Executive function",
    "slug": "executive-function",
    "skill": "aivo.executive-function.7.rank-with-grid",
    "title": "Spend tonight’s first ten minutes",
    "goal": "Sort five tasks by urgency and importance before choosing a start.",
    "tool": "compose",
    "label": "Use each task once. Give a reason for your first move.",
    "hint": "Which deadline has a real cost to tomorrow’s school plan?",
    "access": "Short labels, initials or dictated categories are enough. A partner can read the five cards in any order.",
    "transfer": "A lab note is due tomorrow, a free poll closes tonight, and the club poster is due next week. Say which you would do first and why one other can wait.",
    "feedback": "Check both dimensions for every task. Your trade-off should explain why another task can wait.",
    "course": "Compass Middle-School Executive Toolkit",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Important: urgent and later"
      },
      {
        "id": "p2",
        "label": "Less important: urgent and later"
      },
      {
        "id": "p3",
        "label": "First move and what can wait"
      }
    ],
    "stimulus": [
      "Math is due tomorrow. The tablet needs charging and packing for tomorrow’s test.",
      "Book club meets next week. A giveaway closes tonight but is optional. Desk stickers have no deadline.",
      "Do school commitments matter to your plan? Use that priority for this scenario."
    ]
  },
  {
    "id": "life-7",
    "grade": "7",
    "subject": "Life skills",
    "slug": "life",
    "skill": "aivo.life.7.research-two-jobs",
    "title": "Compare two job cards",
    "goal": "Compare what the two fictional job postings require.",
    "tool": "compose",
    "label": "Use the postings to explain two trade-offs.",
    "hint": "Which details affect training time and the pattern of a working week?",
    "access": "Listen to job cards in parts; annotate with icons or dictate. A learner need not disclose a career goal.",
    "transfer": "Compare a seasonal daytime garden-assistant role with on-site training and a year-round evening desk role requiring a certificate. Name two trade-offs.",
    "feedback": "Ground each comparison in the supplied postings. Requirements elsewhere may differ.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Park role: tasks, tools, hours, training"
      },
      {
        "id": "p2",
        "label": "Transport role: tasks, tools, hours, training"
      },
      {
        "id": "p3",
        "label": "Two trade-offs for a fictional applicant"
      }
    ],
    "stimulus": [
      "Park educator: lead trail walks; use maps and radios; seasonal day shifts; posting requests a 2–4 year degree.",
      "Emergency transport trainee: assist on calls; use a dispatch radio and supply bag; 12-hour day/night shifts; posting requests a one-semester course."
    ]
  },
  {
    "id": "art-7",
    "grade": "7",
    "subject": "Art",
    "slug": "art",
    "skill": "aivo.art.7.caption-each-piece",
    "title": "A label visitors can use",
    "goal": "Write a display label that gives a work context.",
    "tool": "compose",
    "label": "Write the three parts of a gallery label.",
    "hint": "Which choice directs the visitor’s eye first?",
    "access": "Dictate medium, measured dimensions and intent; use the same units you would print.",
    "transfer": "Label a 12 cm high by 20 cm wide ink drawing with a dark doorway placed against pale walls to draw attention to the entrance.",
    "feedback": "Check the order of the measurements and connect the intended effect to one visible detail.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Specific media"
      },
      {
        "id": "p2",
        "label": "Dimensions with units"
      },
      {
        "id": "p3",
        "label": "Visual decision and intent"
      }
    ],
    "stimulus": [
      "Sample work: folded-paper relief with graphite shadows and orange gouache. Height 24 cm, width 18 cm, depth 3 cm.",
      "The maker raises one folded edge so the orange path catches the light before the gray background."
    ]
  },
  {
    "id": "math-8",
    "grade": "8",
    "subject": "Math",
    "slug": "math",
    "skill": "ccss.math.8.g.a.5",
    "title": "Reason about an exterior angle",
    "goal": "Defend a missing angle using two angle relationships.",
    "tool": "compose",
    "label": "Give the exterior angle and justify it.",
    "hint": "Which angle belongs to both the triangle sum and a straight-line pair?",
    "access": "Speak the proof, use tactile rays, or enter equations one line at a time.",
    "transfer": "In triangle PQR, P = 37° and Q = 76°. Extend QR past R. Find the exterior angle at R and justify your result.",
    "feedback": "Your angle statements should account for both 180° totals and name the rays that make the exterior angle.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Angle ACD"
      },
      {
        "id": "p2",
        "label": "Deduction using the triangle and the straight line"
      }
    ],
    "stimulus": [
      "Triangle ABC has A = 49° and B = 68°.",
      "Side BC continues past C to D. The exterior angle is ACD."
    ],
    "visual": {
      "uri": "/aivo-studios/math-8.png",
      "alt": "Triangle ABC has angle A of 49 degrees and angle B of 68 degrees. Side BC extends past C in a straight line to D. The exterior angle ACD is unmarked.",
      "width": 650,
      "height": 293
    }
  },
  {
    "id": "reading-8",
    "grade": "8",
    "subject": "Reading",
    "slug": "reading",
    "skill": "ccss.ela.8.l.5a",
    "title": "Perfect timing?",
    "goal": "Explain the gap between a character’s words and situation.",
    "tool": "compose",
    "label": "Explain the irony.",
    "hint": "Would the event normally make the walk easier or harder?",
    "access": "Present text and audio together; accept more than one defensible paraphrase.",
    "transfer": "A baker burns the final tray and calls it “my finest hour.” Explain the literal words and their likely meaning.",
    "feedback": "Check that your two meanings differ and that a detail supports your interpretation.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Literal message"
      },
      {
        "id": "p2",
        "label": "Likely meaning and scene clue"
      }
    ],
    "stimulus": [
      "Rain washed the chalk arrows off the path a minute before the trail walk. “Perfect timing,” Jo said, folding the soggy map."
    ]
  },
  {
    "id": "writing-8",
    "grade": "8",
    "subject": "Writing",
    "slug": "writing",
    "skill": "ccss.writing.8.l.2b",
    "title": "An honest ellipsis",
    "goal": "Shorten the quote without changing its claim.",
    "tool": "compose",
    "label": "Make a faithful shortened quotation.",
    "hint": "Which words limit how far the speaker’s claim reaches?",
    "access": "Offer screen-reader punctuation mode or permit the learner to say “ellipsis” when dictating.",
    "transfer": "Shorten this invented quote faithfully: “The tunnel, painted by volunteers in May, is brighter at noon, although it remains dark at night.”",
    "feedback": "Read the original and your quotation side by side. Check order, any omission, and the scope of the claim.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Shortened quote with an ellipsis"
      },
      {
        "id": "p2",
        "label": "Qualification I preserved"
      }
    ],
    "stimulus": [
      "Original fictional speaker: “The garden, which opened beside our gym last spring, lowered the cost of herbs for two classes, but it did not lower the whole school’s food bill.”"
    ]
  },
  {
    "id": "science-8",
    "grade": "8",
    "subject": "Science",
    "slug": "science",
    "skill": "aivo.science.8.compare-competing-models",
    "title": "Two explanations for seasons",
    "goal": "Test competing models against observations.",
    "tool": "compose",
    "label": "Decide which observations distinguish the models.",
    "hint": "Would a change in Earth–Sun distance act on the two hemispheres in opposite ways?",
    "access": "Use a spoken comparison, a labeled globe model, or short typed evidence statements.",
    "transfer": "A model planet has Earth's orbit but no axial tilt. What seasonal daylight pattern would the tilt model predict at its equator and why?",
    "feedback": "Explain what each model would predict for the same dates, then check those predictions against the observations.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Stronger model and its prediction"
      },
      {
        "id": "p2",
        "label": "Two observations that test the alternative"
      },
      {
        "id": "p3",
        "label": "One limit of your model"
      }
    ],
    "stimulus": [
      "Model D: distance from the Sun causes summer for the whole Earth at once.",
      "Model T: tilt changes sunlight angle and daylight duration differently by hemisphere.",
      "In June, northern days lengthen as southern days shorten; in December the pattern reverses.",
      "Earth is slightly closer to the Sun in early January, during northern winter."
    ]
  },
  {
    "id": "social-studies-8",
    "grade": "8",
    "subject": "Social studies",
    "slug": "social-studies",
    "skill": "aivo.social-studies.8.scam-red-flags",
    "title": "Check the message",
    "goal": "Find warning signs and a verification step.",
    "tool": "compose",
    "label": "Write a short message audit.",
    "hint": "Who controls the proposed reply channel? What is the sender asking you to give up?",
    "access": "Plain text or read-aloud is sufficient; do not enter any personal or account information.",
    "transfer": "A fictional sender says your prize expires tonight and asks for gift-card digits. Identify a warning sign and an independent way to check.",
    "feedback": "Check that your verification uses an already-known school contact and keeps any account code private.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Two warning signs"
      },
      {
        "id": "p2",
        "label": "How I would verify independently"
      }
    ],
    "stimulus": [
      "Fictional message: “School club funds expire in ten minutes! Send your account code to claim them. Please use the reply button; our usual office cannot help.” No link or real account is involved."
    ]
  },
  {
    "id": "coding-8",
    "grade": "8",
    "subject": "Coding",
    "slug": "coding",
    "skill": "csta.2-ap-17",
    "title": "The birthday boundary",
    "goal": "Test a ticket rule at its boundary.",
    "tool": "compose",
    "label": "Build a three-case trace and verify the repair.",
    "hint": "Which test age would distinguish the current rule from the written policy?",
    "access": "Enter one trace row at a time or speak the expected and observed labels.",
    "transfer": "A camp includes ages 8 through 11. Code uses age ≥ 8 and age < 11. Give a failing boundary input, a correction and two passing retests.",
    "feedback": "Show a case below, at and above the boundary. Check that the fix preserves the passing cases.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Expected and current outputs by age"
      },
      {
        "id": "p2",
        "label": "Smallest justified rule change"
      },
      {
        "id": "p3",
        "label": "Outputs after rerunning the cases"
      }
    ],
    "stimulus": [
      "Museum policy: through age 12, use youth. Older visitors use adult.",
      "Code: if age < 12 return youth; otherwise return adult.",
      "Case ages: 9, 12 and 13."
    ]
  },
  {
    "id": "speech-8",
    "grade": "8",
    "subject": "Speech & communication",
    "slug": "speech",
    "skill": "aivo.speech.8.chart-own-sample",
    "title": "Chart a practice sample",
    "goal": "Tally the three features in a fictional event log.",
    "tool": "model",
    "label": "Enter Clip A counts in the three counters.",
    "hint": "What changes if you cross off each event once?",
    "access": "Use a tactile counter or partner-entered tally. Text logs support analysis, not an auditory or vocal-production claim.",
    "transfer": "Clip C has pause, repeat, pause; Clip D has repeat, pause. Describe one count difference without ranking either speaker.",
    "feedback": "The total should account for all events. Use neutral terms when comparing logs.",
    "course": "Echo Objective Speech-Feature Observation (SLP-Scoped)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Repetitions"
      },
      {
        "id": "p2",
        "label": "Stretches"
      },
      {
        "id": "p3",
        "label": "Pauses"
      }
    ],
    "stimulus": [
      "Clip A event log: repeat, stretch, pause, repeat.",
      "Clip B event log: stretch, pause. These are annotated sample events, not learner recordings."
    ]
  },
  {
    "id": "social-8",
    "grade": "8",
    "subject": "Social & emotional learning",
    "slug": "social",
    "skill": "aivo.sel.8.digital-footprint-audit",
    "title": "Review a fictional public profile",
    "goal": "Choose which posts need securing or removal.",
    "tool": "mark",
    "label": "Select posts requiring a safety-related change.",
    "hint": "Which posts could expose a route or encourage unsafe behavior?",
    "access": "Use text-only cards or listen to each. Never upload a real profile, image, ID or route.",
    "transfer": "A fictional feed shows a bus stop and exact pickup time beside an approved art photo. Explain what to secure and what the owner can choose.",
    "feedback": "Separate a safety concern from someone’s voluntary choice about privacy or culture.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Fundraiser invitation"
      },
      {
        "id": "p2",
        "label": "Readable school ID with bus route"
      },
      {
        "id": "p3",
        "label": "Family celebration with permission"
      },
      {
        "id": "p4",
        "label": "Boast about ignoring drill instructions"
      }
    ],
    "stimulus": [
      "A fictional profile has a fundraiser post, a public family celebration, a route with a readable school ID, and a boast about ignoring a fire drill."
    ]
  },
  {
    "id": "geography-8",
    "grade": "8",
    "subject": "Geography",
    "slug": "geography",
    "skill": "aivo.geography.8.model-monsoon-cycle",
    "title": "When the wind reverses",
    "goal": "Explain why the wet and dry seasons switch.",
    "tool": "compose",
    "label": "Trace each wind and describe the reversal.",
    "hint": "In which month does moving air cross open water before it reaches land?",
    "access": "Dictate seasonal arrows as “from … to …”.",
    "transfer": "At another coast January land is hotter than the sea and air moves inland over water. Predict the moisture source and explain.",
    "feedback": "Match each arrow to the temperature contrast and the rainfall record.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "July origin, destination and moisture"
      },
      {
        "id": "p2",
        "label": "January origin, destination and moisture"
      },
      {
        "id": "p3",
        "label": "What changes seasonally"
      }
    ],
    "stimulus": [
      "July: land 36 °C, sea 27 °C, moist winds arrive onshore, 840 mm rain.",
      "January: land 14 °C, sea 25 °C, dry winds blow offshore, 1 mm rain.",
      "Warmer air rises over the warmer surface; winds near the ground flow toward the lower pressure."
    ]
  },
  {
    "id": "music-8",
    "grade": "8",
    "subject": "Music",
    "slug": "music",
    "skill": "aivo.music.8.faster-syncopation",
    "title": "Keep the offbeat in place",
    "goal": "Perform a sixteenth-note pattern against a steady pulse.",
    "tool": "observe",
    "label": "Choose how you perform the full four-bar pattern.",
    "hint": "Can you keep counting the silent subdivisions between attacks?",
    "access": "Use an accessible pad, gesture, or adapted instrument. Timing requires an actual pulse and observation.",
    "transfer": "With the same pulse, move only the last attack to the “a” of 4 in all four bars. Perform or communicate what changed.",
    "feedback": "A listener checks the entry positions and whether the fourth bar still meets the pulse.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Tap an accessible pad"
      },
      {
        "id": "p2",
        "label": "Play an instrument"
      },
      {
        "id": "p3",
        "label": "Vocalize the attacks"
      }
    ],
    "stimulus": [
      "Count each beat “1 e & a.” A partner gives a steady quarter-note pulse near 100 BPM.",
      "Four 4/4 bars: strike beat 1, the “a” of 2, the “&” of 3 and the “e” of 4 in each bar. Leave the other subdivisions silent."
    ]
  },
  {
    "id": "physical-education-8",
    "grade": "8",
    "subject": "Physical education",
    "slug": "physical-education",
    "skill": "aivo.physical-education.8.walk-through-aed",
    "title": "Find the trainer station",
    "goal": "Locate a practice AED on a school map and join a supervised rehearsal.",
    "tool": "observe",
    "label": "Show your route and follow the instructor’s trainer prompts.",
    "hint": "Which coordinates and corridor lead from the gym to the training station?",
    "access": "Use a tactile map and direct the partner in a supervised trainer station.",
    "transfer": "On a second practice map the gym is C3 and the training station is C1 via C2. Tell the instructor your route before the supervised rehearsal.",
    "feedback": "The instructor records the map lookup separately from the hands-on trainer rehearsal.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Locate the training station"
      },
      {
        "id": "p2",
        "label": "Notify the instructor in the simulation"
      },
      {
        "id": "p3",
        "label": "Follow the non-live trainer’s cues"
      }
    ],
    "stimulus": [
      "Practice map: gym at A2, main corridor from A2 to D2, nurse at C1, training station at D2.",
      "An authorized instructor provides a non-live AED trainer and a practice manikin. Use the trainer only with the instructor."
    ]
  },
  {
    "id": "world-languages-8",
    "grade": "8",
    "subject": "World languages",
    "slug": "world-languages",
    "skill": "aivo.world-languages.8.exchange-opinions-reasons",
    "title": "Reply to a classmate",
    "goal": "Connect a reason to a partner’s actual opinion.",
    "tool": "compose",
    "label": "Respond in Spanish and keep the exchange open.",
    "hint": "Which part of Marta’s reason can you build on, question, or weigh against another need?",
    "access": "Use text, AAC or a voice conversation; identify which mode supplied the response.",
    "transfer": "Diego says, “Prefiero ensayar por la mañana porque tengo más energía.” Reply in Spanish with a connected reason and a follow-up question.",
    "feedback": "Check that the reason answers Marta’s point and that the question invites a real reply.",
    "course": "Middle School Spanish II–III — Novice High (ACTFL proficiency decoupled from chronological age)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Mi respuesta a Marta"
      },
      {
        "id": "p2",
        "label": "Una razón relacionada"
      },
      {
        "id": "p3",
        "label": "Una pregunta para continuar"
      }
    ],
    "stimulus": [
      "Marta: “Prefiero hacer el mural afuera porque más personas lo verán.” You are choosing a location for a class mural."
    ]
  },
  {
    "id": "engineering-8",
    "grade": "8",
    "subject": "Engineering",
    "slug": "engineering",
    "skill": "aivo.engineering.8.build-sensor-circuit",
    "title": "When should the fan start?",
    "goal": "Design a temperature threshold in a circuit simulation.",
    "tool": "compose",
    "label": "Calculate the outputs and test your trigger rule.",
    "hint": "Does the divider output increase or decrease as the sensor warms?",
    "access": "Use a spoken calculation or a text-based simulator trace.",
    "transfer": "A virtual light sensor must turn a lamp on at 1.8 V or below. Predict its state at 1.7, 1.8 and 1.9 V, then state the comparator rule.",
    "feedback": "Show the inequality at the threshold and test one voltage on each side as well as equality.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Voltages at 25, 30 and 35°C"
      },
      {
        "id": "p2",
        "label": "Trigger rule"
      },
      {
        "id": "p3",
        "label": "Expected states at 2.45, 2.50 and 2.55 V"
      }
    ],
    "stimulus": [
      "Virtual divider: 5 V supply, fixed bottom resistor 10 kΩ, top sensor resistance 15, 10 and 6 kΩ at 25, 30 and 35°C.",
      "Vout = 5 × 10 ÷ (sensor resistance in kΩ + 10). A virtual fan must run at 30°C and above."
    ]
  },
  {
    "id": "executive-function-8",
    "grade": "8",
    "subject": "Executive function",
    "slug": "executive-function",
    "skill": "aivo.executive-function.8.self-assess-with-evidence",
    "title": "Rate the work with evidence",
    "goal": "Support two ratings with evidence from a museum caption.",
    "tool": "compose",
    "label": "Rate each criterion, cite the relevant words and propose one edit.",
    "hint": "What information does the credit give, and which part of the rubric asks for something else?",
    "access": "Quote short phrases, select them with help or dictate their locations. Typing speed is irrelevant.",
    "transfer": "A ferry caption says “Opened in 1901.” Its photo credit says “Bay Archive, photo 1903.” Apply the same two rubrics and name one missing historical detail.",
    "feedback": "Check each rating against the criterion. Make the edit specific enough for someone to apply.",
    "course": "Compass Middle-School Executive Toolkit",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "History level and evidence"
      },
      {
        "id": "p2",
        "label": "Photo-credit level and evidence"
      },
      {
        "id": "p3",
        "label": "Targeted edit"
      }
    ],
    "stimulus": [
      "Caption: “Built in 1924 during the city streetcar expansion, allowing factory commuters to ride cross-town for five cents.”",
      "Credit: “Photo courtesy of Riverbend Archive.”",
      "History: level 3 gives date/context and consequence; level 2 gives one. Photo credit: level 3 gives source and photo year; level 2 gives only one."
    ]
  },
  {
    "id": "life-8",
    "grade": "8",
    "subject": "Life skills",
    "slug": "life",
    "skill": "aivo.life.8.cook-two-dish-meal",
    "title": "Finish two dishes together",
    "goal": "Build a safe overlapping plan for a pretend 7:00 meal.",
    "tool": "compose",
    "label": "Map the cooking windows backward from 7:00.",
    "hint": "Which time window allows prep without two active cooking tasks at once?",
    "access": "Plan on a labeled timeline or dictate timestamps; no cooking or handling hot equipment is required.",
    "transfer": "For a 6:30 meal, soup simmers unattended for 15 minutes after 5 minutes of prep; a salad takes 7 minutes. Make a simulated plan that finishes both on time.",
    "feedback": "Verify both finish times, include the rest, and identify who attends each active task.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Rice start, simmer and rest"
      },
      {
        "id": "p2",
        "label": "Stir-fry prep and cook times"
      },
      {
        "id": "p3",
        "label": "How to handle the overlap safely"
      }
    ],
    "stimulus": [
      "Rice: rinse 2 minutes, simmer 35, rest 5. Stir-fry: prep 8 minutes, then cook actively for 12.",
      "Two burners; prep at a separate counter. The rice needs a brief switch-off before resting."
    ]
  },
  {
    "id": "art-8",
    "grade": "8",
    "subject": "Art",
    "slug": "art",
    "skill": "aivo.art.8.push-material-limits",
    "title": "What can one sheet do?",
    "goal": "Test how folding changes what a sheet can support.",
    "tool": "compose",
    "label": "Record what the tests actually show.",
    "hint": "What stayed the same in your two tests besides the paper?",
    "access": "Ask a partner to handle materials under your direction and describe the observed change.",
    "transfer": "If the books move farther apart, what would you predict for the folded sheet? Describe a test that changes only the gap.",
    "feedback": "Use observed behavior, including one limit; mark any untried condition as a prediction.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Flat-sheet observation"
      },
      {
        "id": "p2",
        "label": "Folded-sheet observation"
      },
      {
        "id": "p3",
        "label": "One capability and one limit"
      }
    ],
    "stimulus": [
      "Use two equal sheets of scrap paper, two books and a paper clip.",
      "Span the books with a flat sheet; repeat with a folded accordion sheet and compare the sag under the same clip."
    ]
  },
  {
    "id": "math-9",
    "grade": "9",
    "subject": "Math",
    "slug": "math",
    "skill": "ccss.math.hsf.le.a.1",
    "title": "Three growth records",
    "goal": "Identify each growth rule from its table.",
    "tool": "compose",
    "label": "Classify the records and give numerical evidence.",
    "hint": "What stays constant in consecutive differences or ratios?",
    "access": "Review the values as a spoken sequence or type one comparison per line.",
    "transfer": "At times 0, 2 and 5, a height reads 6, 12 and 21 cm. Test whether the rate per unit time is constant.",
    "feedback": "Check every interval before naming a rule. Explain when neither constant test fits.",
    "course": "Algebra I (Traditional) / Integrated Mathematics I (Integrated)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Record A and evidence"
      },
      {
        "id": "p2",
        "label": "Record B and evidence"
      },
      {
        "id": "p3",
        "label": "Record C and evidence"
      }
    ],
    "stimulus": [
      "At equally spaced times 0, 1, 2, 3:",
      "Record A: 3, 8, 13, 18.",
      "Record B: 3, 6, 12, 24.",
      "Record C: 3, 4, 7, 12."
    ]
  },
  {
    "id": "reading-9",
    "grade": "9",
    "subject": "Reading",
    "slug": "reading",
    "skill": "ccss.ela.rl.9-10.1",
    "title": "Evidence of a change",
    "goal": "Defend an inference about Eli’s change of mind.",
    "tool": "compose",
    "label": "Make a claim and support it.",
    "hint": "Compare the first and final actions. Could another inference also fit?",
    "access": "Allow selectable quotes and dictated reasoning; leave the full excerpt available.",
    "transfer": "Nia first ignored the sign-up sheet, then asked about practice times, then reserved a spot. Defend an inference with two details.",
    "feedback": "Your evidence should come from different moments and make the connection to your inference explicit.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Inference about the change"
      },
      {
        "id": "p2",
        "label": "Two textual details"
      },
      {
        "id": "p3",
        "label": "How the details support my inference"
      }
    ],
    "stimulus": [
      "At rehearsal Eli kept his sketchbook shut when the mural team asked for ideas. Later he left a drawing beside the paint trays. By Friday he stood at the wall showing two classmates how he had drawn the curve."
    ]
  },
  {
    "id": "writing-9",
    "grade": "9",
    "subject": "Writing",
    "slug": "writing",
    "skill": "ccss.ela.w.9-10.1",
    "title": "Argue a school policy",
    "goal": "Defend a position and address a counterargument.",
    "tool": "compose",
    "label": "Write a compact argument.",
    "hint": "Which students might the survey miss, and which implementation constraint changes the plan?",
    "access": "Keep evidence cards available. Accept a dictated argument with accessible editing.",
    "transfer": "A club proposes free practice kits. Twelve members requested one and funds cover eight. Draft a claim and a defensible response to the cost objection.",
    "feedback": "Check that the reply addresses the strongest objection and that every numerical claim matches the brief.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Claim and relevant evidence"
      },
      {
        "id": "p2",
        "label": "Strong counterargument"
      },
      {
        "id": "p3",
        "label": "Reply or qualified proposal"
      }
    ],
    "stimulus": [
      "Fictional school proposal: open a study room after classes. A survey of 40 respondents found 26 interested. Staff can supervise two afternoons; buses leave before the proposed closing time."
    ]
  },
  {
    "id": "science-9",
    "grade": "9",
    "subject": "Science",
    "slug": "science",
    "skill": "ngss.hs-ps2-1",
    "title": "Two carts, one comparison",
    "goal": "Determine how net force changes each cart's motion.",
    "tool": "compose",
    "label": "Compare the forces and accelerations.",
    "hint": "Which force is left after the opposing force is included?",
    "access": "Dictate force directions or enter signed numbers with their units.",
    "transfer": "A cart travels at 2 m/s. A 6 N forward push balances 6 N friction throughout the next second. Predict its speed and justify.",
    "feedback": "Give the direction, distinguish force from acceleration, and check units for each calculation.",
    "course": "High School Physics / Physical Science",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Cart A calculation"
      },
      {
        "id": "p2",
        "label": "Cart B calculation"
      },
      {
        "id": "p3",
        "label": "Interpretation with units"
      }
    ],
    "stimulus": [
      "Cart A: mass 3 kg, push 15 N, opposing friction 3 N.",
      "Cart B: mass 6 kg, push 29 N, opposing friction 5 N.",
      "Both start moving forward. Acceleration = net force ÷ mass."
    ],
    "visual": {
      "uri": "/aivo-studios/science-9.png",
      "alt": "Both carts move forward, shown to the right. On cart A, a 15 N push opposes 3 N friction with 3 kg mass. On cart B, a 29 N push opposes 5 N friction with 6 kg mass. Arrow lengths are illustrative.",
      "width": 650,
      "height": 253
    }
  },
  {
    "id": "social-studies-9",
    "grade": "9",
    "subject": "Social studies",
    "slug": "social-studies",
    "skill": "c3.9-12.d2.civ.13.downstream",
    "title": "Trace a policy outcome",
    "goal": "Distinguish a recorded outcome from a possible later effect.",
    "tool": "compose",
    "label": "Map an evidence-bound policy chain.",
    "hint": "Which observations are measured and which claim would need a comparison or another record?",
    "access": "Break the dossier into source cards; the learner can dictate the causal chain.",
    "transfer": "A fictional city adds a crossing guard. Observed waits fell; a resident predicts more walking. Identify a measured and a possible later effect.",
    "feedback": "Check your time order, distinguish reporting from causation, and name the missing evidence.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Policy and measured outcome"
      },
      {
        "id": "p2",
        "label": "Plausible later effect"
      },
      {
        "id": "p3",
        "label": "Evidence needed before attributing it"
      }
    ],
    "stimulus": [
      "Fictional town memo: a bus-only lane opened in April. Journey logs show route times fell from 24 to 19 minutes. A shop group reports fewer curbside stops. No sales records or comparison street are supplied."
    ]
  },
  {
    "id": "coding-9",
    "grade": "9",
    "subject": "Coding",
    "slug": "coding",
    "skill": "csta.3a-ic-26",
    "title": "Fewest stops or least time?",
    "goal": "Decide when a route-search method transfers.",
    "tool": "compose",
    "label": "Test the method against both route objectives.",
    "hint": "Which quantity does the original search minimize?",
    "access": "Use a spoken route list or a node diagram; names and link times are provided.",
    "transfer": "Two bike paths have two 5-minute links or three 4-minute links. Which would a fewest-links search choose? Does that establish that it always minimizes time? Explain.",
    "feedback": "Compare both totals and explain why counting links can or cannot stand in for travel time.",
    "course": "Exploring Computer Science / Computer Science Principles",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Fewest-link route and count"
      },
      {
        "id": "p2",
        "label": "Fastest route and time"
      },
      {
        "id": "p3",
        "label": "Condition for transfer and a suitable change"
      }
    ],
    "stimulus": [
      "A search returns a path with the fewest links. Route A–B–D takes 8 + 8 minutes. Route A–C–E–D takes 3 + 3 + 3 minutes.",
      "These are the only routes. Equal travel time per link was assumed in the original application."
    ],
    "visual": {
      "uri": "/aivo-studios/coding-9.png",
      "alt": "A–B and B–D are 8 minutes each. A–C, C–E and E–D are 3 minutes each. Only these links exist. Routes are not ranked.",
      "width": 650,
      "height": 256
    }
  },
  {
    "id": "speech-9",
    "grade": "9",
    "subject": "Speech & communication",
    "slug": "speech",
    "skill": "aivo.speech.9.organize-own-pages",
    "title": "Rebuild an AAC rehearsal page",
    "goal": "Choose the phrases to move onto the first page.",
    "tool": "mark",
    "label": "Choose the four frequent phrases for page one.",
    "hint": "Which buttons will save the most trips to another page?",
    "access": "Review a fictional board using keyboard or switch; leave a learner’s actual AAC configuration untouched.",
    "transfer": "For a club page, “slow down” and “your turn” are used daily, “tripod” once a month. Describe a layout that preserves core words and button size.",
    "feedback": "Check how the new page preserves core words and makes frequently used phrases reachable.",
    "course": "Echo AAC System Autonomy & Customization (SLP-Scoped)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "My cue (12 uses)"
      },
      {
        "id": "p2",
        "label": "Seam ripper (1 use)"
      },
      {
        "id": "p3",
        "label": "Wait please (10 uses)"
      },
      {
        "id": "p4",
        "label": "Again please (9 uses)"
      },
      {
        "id": "p5",
        "label": "Hem tape (1 use)"
      },
      {
        "id": "p6",
        "label": "My turn (11 uses)"
      }
    ],
    "stimulus": [
      "Keep four existing core buttons unchanged and retain their cell size.",
      "Four frequent rehearsal phrases take three taps each; two rare costume terms take three taps each."
    ]
  },
  {
    "id": "social-9",
    "grade": "9",
    "subject": "Social & emotional learning",
    "slug": "social",
    "skill": "aivo.social.9.semester-milestones",
    "title": "Build semester checkpoints",
    "goal": "Plan four observable milestones for a fictional writing portfolio.",
    "tool": "compose",
    "label": "Build the milestone plan and revise it.",
    "hint": "Which smaller change would help the writer recover without losing the revision time?",
    "access": "Use month cards and short phrases; share only the fictional plan.",
    "transfer": "A fictional four-month science journal needs three observations and a reflection. Name four milestones and adapt one after a missed observation.",
    "feedback": "Each milestone should show visible work. Space reviews apart and make the missed checkpoint actionable.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "September and October milestones"
      },
      {
        "id": "p2",
        "label": "November and December milestones"
      },
      {
        "id": "p3",
        "label": "Two review dates and one sustainable adjustment"
      }
    ],
    "stimulus": [
      "Portfolio runs September–December. Three drafts and a revision note are required.",
      "At the October checkpoint, one planned draft is unfinished."
    ]
  },
  {
    "id": "geography-9",
    "grade": "9",
    "subject": "Geography",
    "slug": "geography",
    "skill": "aivo.geography.9.overlay-gis-layers",
    "title": "Pass all three map layers",
    "goal": "Select every parcel that meets the three siting rules.",
    "tool": "mark",
    "label": "Which parcels pass all three tests?",
    "hint": "Can one failed layer eliminate an otherwise promising parcel?",
    "access": "Use a screen reader to compare one parcel at a time.",
    "transfer": "Parcel F is 300 m from homes, dry and 400 m from a road. Explain whether it qualifies under both inclusive boundaries.",
    "feedback": "Check every chosen parcel against all three thresholds, and name the disqualifier for each rejected parcel.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "A"
      },
      {
        "id": "p2",
        "label": "B"
      },
      {
        "id": "p3",
        "label": "C"
      },
      {
        "id": "p4",
        "label": "D"
      },
      {
        "id": "p5",
        "label": "E"
      }
    ],
    "stimulus": [
      "Rules: at least 300 m from homes, outside wetlands, within 400 m of a paved road.",
      "A: 180 m, dry, road 200 m. B: 450 m, wetland, road 150 m.",
      "C: 360 m, dry, road 280 m. D: 430 m, dry, road 620 m. E: 410 m, dry, road 340 m."
    ],
    "table": {
      "caption": "Site measurements",
      "rows": [
        [
          "Site",
          "From homes",
          "Ground",
          "From road"
        ],
        [
          "A",
          "180 m",
          "Dry",
          "200 m"
        ],
        [
          "B",
          "450 m",
          "Wetland",
          "150 m"
        ],
        [
          "C",
          "360 m",
          "Dry",
          "280 m"
        ],
        [
          "D",
          "430 m",
          "Dry",
          "620 m"
        ],
        [
          "E",
          "410 m",
          "Dry",
          "340 m"
        ]
      ]
    }
  },
  {
    "id": "music-9",
    "grade": "9",
    "subject": "Music",
    "slug": "music",
    "skill": "aivo.music.9.circle-of-fifths",
    "title": "Build a sharp signature",
    "goal": "Use fifth relationships to construct D major.",
    "tool": "mark",
    "label": "Which pitches become sharp in D major?",
    "hint": "How many fifths did you move from C?",
    "access": "Spell accidentals aloud, type them, or use a Braille music display.",
    "transfer": "Move one more fifth from D to A. Name A major’s sharps in conventional order.",
    "feedback": "Check both the number of fifths and the accidental order when writing the signature.",
    "course": "Music Theory & Musicianship I (NCAS HS Proficient)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "A"
      },
      {
        "id": "p2",
        "label": "C"
      },
      {
        "id": "p3",
        "label": "D"
      },
      {
        "id": "p4",
        "label": "F"
      },
      {
        "id": "p5",
        "label": "G"
      }
    ],
    "stimulus": [
      "Start with C major, which has no sharps. A fifth up adds one sharp.",
      "C → G → D. Order of sharps: F, C, G, D, A, E, B."
    ]
  },
  {
    "id": "physical-education-9",
    "grade": "9",
    "subject": "Physical education",
    "slug": "physical-education",
    "skill": "aivo.physical-education.9.assess-activity-risks",
    "title": "Plan for the curve",
    "goal": "Match two recreational cycling hazards with workable safeguards.",
    "tool": "compose",
    "label": "Give a safeguard for each situation.",
    "hint": "Who could be harder to see, and where would a leader give notice before a hazard?",
    "access": "Dictate a risk and a matching practical safeguard for each situation.",
    "transfer": "A new route crosses a dim path and a narrow gate. Propose a visible, inclusive group approach to each.",
    "feedback": "Each safeguard should address its exact hazard and work for the riders described.",
    "course": "High School Physical Education I — Foundations of Movement & Safety",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Visibility as daylight fades"
      },
      {
        "id": "p2",
        "label": "Loose gravel on the bend"
      },
      {
        "id": "p3",
        "label": "A calm group signal"
      }
    ],
    "stimulus": [
      "Fictional route: riders meet a loose-gravel bend just before dusk. The group includes hand-cycle riders.",
      "A loud horn startles one rider; the group can agree on quieter signals."
    ]
  },
  {
    "id": "world-languages-9",
    "grade": "9",
    "subject": "World languages",
    "slug": "world-languages",
    "skill": "aivo.world-languages.9.compare-time-expression",
    "title": "How time moves in a text",
    "goal": "Compare how two Spanish passages place an event in time.",
    "tool": "compose",
    "label": "Compare the effects in Spanish.",
    "hint": "Which details provide background, and which pin a change to a particular moment?",
    "access": "Offer side-by-side or alternating text panels. Assess the explanation in the learner’s chosen response mode.",
    "transfer": "Compare “Cuando salía, vi una luz” with “La luz apareció a las nueve.” Explain the different time effects in Spanish.",
    "feedback": "Cite words from both excerpts and connect their choices to the reader’s sense of time.",
    "course": "High School Spanish III — Intermediate Low (ACTFL proficiency decoupled from chronological age)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Dos formas verbales o marcas de tiempo"
      },
      {
        "id": "p2",
        "label": "Efecto en el relato y en la nota"
      }
    ],
    "stimulus": [
      "Relato: “Mientras llovía, Inés buscaba la llave. De repente, sonó el timbre.”",
      "Nota: “A las ocho sonó el timbre del edificio. A las ocho y cinco entró el equipo.”"
    ]
  },
  {
    "id": "engineering-9",
    "grade": "9",
    "subject": "Engineering",
    "slug": "engineering",
    "skill": "ngss.hs-ets1-1.stem",
    "title": "Keep market crates cool",
    "goal": "Define one tractable part of a cooling problem.",
    "tool": "compose",
    "label": "Write a design brief and defend one priority.",
    "hint": "Which part of the six-hour trip can your design change and measure?",
    "access": "Organize the brief by named stakeholder, units and test, or dictate it.",
    "transfer": "A second group has $60 per crate and only 2 L of water per trip. Which goal or test would you revise, and which limit must stay fixed?",
    "feedback": "Separate proposed targets from supplied constraints. Explain what the cooperative would give up to meet your first priority.",
    "course": "Introduction to Engineering Design / STEM Engineering Foundations",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Scoped problem and two measurable goals"
      },
      {
        "id": "p2",
        "label": "Usability needs and hard constraints"
      },
      {
        "id": "p3",
        "label": "Trade-off and proposed test"
      }
    ],
    "stimulus": [
      "An off-grid cooperative loses tomatoes during its six-hour market trip. Crates start at 30°C.",
      "Each prototype must cost at most $80, use no grid power and use at most 5 L of water per trip.",
      "Workers need crates they can load and repair locally."
    ]
  },
  {
    "id": "executive-function-9",
    "grade": "9",
    "subject": "Executive function",
    "slug": "executive-function",
    "skill": "aivo.executive-function.9.organize-shared-work",
    "title": "Leave a project someone can reopen",
    "goal": "Design a traceable handoff for a team video.",
    "tool": "compose",
    "label": "Design the structure, then show the next editor how to use it.",
    "hint": "How would the next editor tell a signed release, an original clip and the latest export apart?",
    "access": "Use a spoken folder tree, plain text or paper cards. Fictional names are sufficient.",
    "transfer": "A podcast team has raw audio, a draft script, two permission forms and a release mix. Give the editor a filing plan, example filename and handoff note.",
    "feedback": "Try finding a raw file, a permission record and the final version using only your instructions.",
    "course": "Compass High-School Executive Systems",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Folders and what belongs in each"
      },
      {
        "id": "p2",
        "label": "Two example filenames using one convention"
      },
      {
        "id": "p3",
        "label": "Handoff note and where the edit history lives"
      }
    ],
    "stimulus": [
      "Your team has two raw interviews, two script drafts, release forms and one final video.",
      "A teammate needs to locate the final export while keeping the original recordings and earlier edits."
    ]
  },
  {
    "id": "life-9",
    "grade": "9",
    "subject": "Life skills",
    "slug": "life",
    "skill": "aivo.life.9.explain-iep-504",
    "title": "Read two school support summaries",
    "goal": "Use the two fictional summaries to explain a shared support and a difference.",
    "tool": "compose",
    "label": "Explain the sample plans in everyday language.",
    "hint": "Which details are written into both summaries and which appear only in the second?",
    "access": "Use plain-language cards, read-aloud or AAC. Do not upload real plans or infer anyone’s eligibility.",
    "transfer": "Two sample records both include digital text. One also contains specialized instruction and a yearly reading goal. Explain the overlap and one next question for a coordinator.",
    "feedback": "Describe what the fictional records say and name a practical contact. No diagnosis or personal plan is needed.",
    "course": "Compass Self-Advocacy & Transition Foundations",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Support they share"
      },
      {
        "id": "p2",
        "label": "Feature of Plan B"
      },
      {
        "id": "p3",
        "label": "Who Priya could ask and what to ask"
      }
    ],
    "stimulus": [
      "Plan A (504 sample): access supports include captioned materials and flexible seating.",
      "Plan B (IEP sample): captioned materials, specialized instruction, a measurable annual goal and transition planning.",
      "Priya can ask the school counselor or coordinator for a meeting."
    ]
  },
  {
    "id": "art-9",
    "grade": "9",
    "subject": "Art",
    "slug": "art",
    "skill": "aivo.art.9.observe-in-two-media",
    "title": "One object in two media",
    "goal": "Study the same object through line and through a second medium.",
    "tool": "sketch",
    "label": "Plan or document the two studies side by side.",
    "hint": "What can the second material show especially well without tracing the first study?",
    "access": "Use adapted implements or direct changes between two media; identify your decisions.",
    "transfer": "Move the light to the other side. Describe how a pencil line and a torn-paper shape could show the changed shadow differently.",
    "feedback": "Inspect both studies and name two material-driven decisions and their effects; a plan alone documents planning.",
    "course": "Studio Art I (NCAS HS Proficient)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Contour"
      },
      {
        "id": "p2",
        "label": "Broad shadow"
      },
      {
        "id": "p3",
        "label": "Highlight"
      },
      {
        "id": "p4",
        "label": "Torn edge"
      }
    ],
    "stimulus": [
      "Choose a cup or spoon. Observe its outline, proportions and the direction of light.",
      "Make one study in pencil; make another with torn paper or a broad paint tool. Keep the object and viewing angle fixed."
    ]
  },
  {
    "id": "math-10",
    "grade": "10",
    "subject": "Math",
    "slug": "math",
    "skill": "ccss.math.hsg.srt.b.5",
    "title": "Reason across a creek",
    "goal": "Use matched angles to estimate a distance.",
    "tool": "compose",
    "label": "Find the width and establish why your ratio is valid.",
    "hint": "What evidence gives both triangles the same shape?",
    "access": "Use the written side/angle names, or dictate your correspondence before calculating.",
    "transfer": "Two truss triangles share side LM, KL = NL, and angles KLM and NLM are equal. Decide whether the triangles are congruent and justify.",
    "feedback": "Check that each ratio relates corresponding legs in the same order.",
    "course": "Geometry (Traditional) / Integrated Mathematics II (Integrated)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Matching angles and corresponding sides"
      },
      {
        "id": "p2",
        "label": "Proportion, width and units"
      }
    ],
    "stimulus": [
      "Two right triangles share a 36° acute angle. In the small triangle its adjacent leg is 4 m and opposite leg is 3 m.",
      "In the large triangle the corresponding adjacent leg is 12 m. Its opposite leg spans the creek."
    ]
  },
  {
    "id": "reading-10",
    "grade": "10",
    "subject": "Reading",
    "slug": "reading",
    "skill": "ccss.ela.rl.9-10.4",
    "title": "From hush to hurry",
    "goal": "Trace how the verbs change the tone.",
    "tool": "compose",
    "label": "Annotate a tonal shift.",
    "hint": "Listen for the difference in sound and motion on either side of “Then.”",
    "access": "Offer audio with synchronized text; accept voiced or typed analysis.",
    "transfer": "“Water whispered round the pier. A horn tore through the mist and ropes whipped across the planks.” Explain how two words shape the tone.",
    "feedback": "Can your reader locate the specific choices that create the shift you describe?",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Words from each part"
      },
      {
        "id": "p2",
        "label": "Shift in tone"
      },
      {
        "id": "p3",
        "label": "Effect on the reader"
      }
    ],
    "stimulus": [
      "The station breathed in the dark. A ticket curled beneath a bench. Then switches snapped, doors slammed, and footsteps hammered the empty platform."
    ]
  },
  {
    "id": "writing-10",
    "grade": "10",
    "subject": "Writing",
    "slug": "writing",
    "skill": "ccss.writing.10.w.2",
    "title": "Explain a mechanism",
    "goal": "Explain how the system works using relevant details.",
    "tool": "compose",
    "label": "Explain the system to a new user.",
    "hint": "Trace a drop from the container to the plant. Which fact changes its trip?",
    "access": "Allow a labeled diagram as planning support and dictation for the explanation.",
    "transfer": "A bell uses a button to close a circuit; the powered striker hits a plate; its case is blue. Explain the mechanism to a new user.",
    "feedback": "Check sequence, the cause-and-effect link, and whether your chosen detail belongs in a technical explanation.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "How the parts work together"
      },
      {
        "id": "p2",
        "label": "What happens if the opening changes"
      },
      {
        "id": "p3",
        "label": "Detail I left out and why"
      }
    ],
    "stimulus": [
      "Demo irrigation kit: water sits above a planter. A narrow tube carries water downward. A clip pinches the tube to slow flow. The display stand was painted in 2019."
    ],
    "visual": {
      "uri": "/aivo-studios/writing-10.png",
      "alt": "Water sits above a planter. A narrow tube leads down from the container and a clip pinches the tube. The display stand was painted in 2019.",
      "width": 650,
      "height": 266
    }
  },
  {
    "id": "science-10",
    "grade": "10",
    "subject": "Science",
    "slug": "science",
    "skill": "ngss.hs-ps3-1",
    "title": "Track the braking energy",
    "goal": "Test a cart's energy account across a battery upgrade.",
    "tool": "compose",
    "label": "Write a reusable energy calculation and run it twice.",
    "hint": "Which energy leaves the system boundary before the remaining energy is split?",
    "access": "Speak the terms of the balance or type plain-text arithmetic for each run.",
    "transfer": "A second cart loses 700 J of kinetic energy; drag transfers 80 J out and the battery gains 270 J. Use your model to find brake heat.",
    "feedback": "Each input and destination should appear once. Explain how changing one term changes the other.",
    "course": "High School Physics / Chemistry (Energy Systems)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Equation or pseudocode"
      },
      {
        "id": "p2",
        "label": "Heat in runs A and B"
      },
      {
        "id": "p3",
        "label": "Check that each energy account balances"
      }
    ],
    "stimulus": [
      "During braking, cart kinetic energy decreases by 900 J.",
      "Air drag transfers 100 J out of the modeled cart. Other energy stays inside as battery charge or brake heat.",
      "Battery gain is 300 J in run A and 450 J in run B."
    ]
  },
  {
    "id": "social-studies-10",
    "grade": "10",
    "subject": "Social studies",
    "slug": "social-studies",
    "skill": "aivo.social-studies.10.w2-tax-computation",
    "title": "Apply classroom tax brackets",
    "goal": "Apply each fictional rate only to its slice.",
    "tool": "compose",
    "label": "Show the pieces of the calculation.",
    "hint": "Separate the two slices before multiplying. What remains after the first slice?",
    "access": "Use a calculator, keyboard-accessible table, or dictated arithmetic.",
    "transfer": "Different simulation: the first 40 credits are taxed at 5%, the rest at 10%; pay is 70. Calculate total tax and explain your split.",
    "feedback": "Check that your slices add back to the given pay and that each uses its stated rate.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "First bracket"
      },
      {
        "id": "p2",
        "label": "Second bracket"
      },
      {
        "id": "p3",
        "label": "Total tax and explanation"
      }
    ],
    "stimulus": [
      "Classroom system, not a real tax schedule: annual taxable pay is 80 credits. The first 50 credits are taxed at 10%; the part above 50 is taxed at 20%. Ignore all other rules."
    ]
  },
  {
    "id": "coding-10",
    "grade": "10",
    "subject": "Coding",
    "slug": "coding",
    "skill": "csta.3a-ap-17",
    "title": "A better room-booking design",
    "goal": "Separate booking checks from saving and notifying.",
    "tool": "compose",
    "label": "Refactor the responsibilities and design boundary tests.",
    "hint": "Which checks should run without a real store or notification service?",
    "access": "Describe interfaces in ordinary language or dictate pseudocode and test cases.",
    "transfer": "Existing booking is 12:00–13:00. Test requests for 12:45–13:15 and 13:00–13:30. Give both decisions, store calls and notice calls.",
    "feedback": "Include a booking starting exactly at 10:00 and one starting before 10:00 while the room is occupied. State what each dependency observes.",
    "course": "Computer Science Principles / Introduction to Software Design",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Pure checks with inputs/outputs"
      },
      {
        "id": "p2",
        "label": "Store and notification interfaces"
      },
      {
        "id": "p3",
        "label": "Two tests with expected side effects"
      }
    ],
    "stimulus": [
      "Rooms accept nonoverlapping half-open intervals [start, end). A booking ends at 10:00.",
      "A single procedure validates times, detects overlap, writes to the store and sends a notice. Invalid requests should do neither side effect."
    ]
  },
  {
    "id": "speech-10",
    "grade": "10",
    "subject": "Speech & communication",
    "slug": "speech",
    "skill": "aivo.speech.10.compare-voice-states",
    "title": "Compare two voice samples",
    "goal": "Describe differences without assigning a diagnosis.",
    "tool": "compose",
    "label": "Use two observations and a support choice.",
    "hint": "Which terms describe what was heard rather than an assumption about the person?",
    "access": "Use annotations as a text-analysis alternative; direct listening requires available instructor-provided recordings. No learner recording is required.",
    "transfer": "A sample is described as steady in pitch with fading volume; another has changing pitch and steady volume. Compare them in two neutral statements.",
    "feedback": "Use neutral descriptions grounded in the samples; keep support within the speaker’s approved plan.",
    "course": "Echo Vocal Awareness & Perceptual Description (SLP-Scoped)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Difference in texture"
      },
      {
        "id": "p2",
        "label": "Difference in volume"
      },
      {
        "id": "p3",
        "label": "Support if a speaker reports fatigue"
      }
    ],
    "stimulus": [
      "Fictional recording A annotations: rough texture, volume fades near the end.",
      "Recording B annotations: even texture and steady volume. Both speakers read the same sentence."
    ]
  },
  {
    "id": "social-10",
    "grade": "10",
    "subject": "Social & emotional learning",
    "slug": "social",
    "skill": "aivo.social.10.situation-behavior-impact",
    "title": "Make feedback actionable",
    "goal": "Give feedback about a late schedule change.",
    "tool": "compose",
    "label": "Write a private constructive message.",
    "hint": "Which phrase would a camera or message log support?",
    "access": "Type, dictate or use scripted AAC. No feedback is sent to anyone.",
    "transfer": "A rehearsal agenda moves rooms after a classmate has already left for the old room. Draft feedback without guessing the organizer’s motives.",
    "feedback": "Check that the message names an observable action, a concrete impact and a feasible request.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Situation and observed action"
      },
      {
        "id": "p2",
        "label": "Impact on Elena"
      },
      {
        "id": "p3",
        "label": "Specific request for next time"
      }
    ],
    "stimulus": [
      "Friday at 10:30 p.m., Jordan posted a change to Saturday’s shift.",
      "Elena had already planned transit using the earlier time."
    ]
  },
  {
    "id": "geography-10",
    "grade": "10",
    "subject": "Geography",
    "slug": "geography",
    "skill": "aivo.geography.10.analyze-trade-chokepoints",
    "title": "Hubs and narrow passages",
    "goal": "Explain where a shipping delay can spread.",
    "tool": "compose",
    "label": "Classify the nodes and trace a delay.",
    "hint": "Which locations sort cargo, and which restrict how ships pass?",
    "access": "Use the numerical route descriptions in place of a visual network.",
    "transfer": "In a toy network Port P transfers freight, while Canal Q offers the only short route. Q closes and ships arrive at P together four days late. Explain the two roles and the congestion.",
    "feedback": "Use the detour figures and explain how a delay at one point changes activity elsewhere.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Two hubs and their function"
      },
      {
        "id": "p2",
        "label": "Two chokepoints and their function"
      },
      {
        "id": "p3",
        "label": "Compare detours and one knock-on effect"
      }
    ],
    "stimulus": [
      "Singapore and Rotterdam transfer freight between ships and land transport.",
      "Malacca and Suez funnel shipping into narrow passages.",
      "Scenario detours: Malacca adds 2–3 days; a Suez closure adds 10–14 days around Africa."
    ]
  },
  {
    "id": "music-10",
    "grade": "10",
    "subject": "Music",
    "slug": "music",
    "skill": "aivo.music.10.roman-numeral-analysis",
    "title": "Analyze the bass note",
    "goal": "Identify the predominant chord before the dominant.",
    "tool": "compose",
    "label": "Label chord 2 and justify the inversion from its bass.",
    "hint": "After stacking thirds from the root, which chord member is lowest?",
    "access": "Use chord spellings and bass names aloud; dictate the Roman numerals and inversions.",
    "transfer": "In C major, D F A sounds over F before G B D. Identify its Roman numeral, inversion and function.",
    "feedback": "Connect the chord spelling, its bass and its place before the dominant.",
    "course": "Music Theory II: Diatonic Harmony (NCAS HS Proficient)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Roman numeral and inversion"
      },
      {
        "id": "p2",
        "label": "Harmonic function"
      },
      {
        "id": "p3",
        "label": "Evidence from chord tones and bass"
      }
    ],
    "stimulus": [
      "Key: B♭ major. Chord 1: B♭ D F, bass B♭. Chord 2: C E♭ G, bass E♭. Chord 3: F A C, bass F.",
      "Functions: tonic is home, predominant prepares the dominant, dominant points home."
    ]
  },
  {
    "id": "physical-education-10",
    "grade": "10",
    "subject": "Physical education",
    "slug": "physical-education",
    "skill": "aivo.physical-education.10.run-inclusive-session",
    "title": "Lead an inclusive station",
    "goal": "Lead a ten-minute activity with equal ways to take part.",
    "tool": "observe",
    "label": "Show how you facilitate the station.",
    "hint": "Who is active after the role swap, and whose choice might be missing?",
    "access": "Facilitate with speech, AAC, visual cards or a co-leader; record your own contributions.",
    "transfer": "A peer asks for less noise midway through. Explain one adaptation that keeps their role active, then try it with educator supervision.",
    "feedback": "The observer checks the setup, clarity, access choices and what changed during actual facilitation.",
    "course": "High School Physical Education II — Inclusive Leadership & Lifetime Movement",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Brief the group with clear cues"
      },
      {
        "id": "p2",
        "label": "Offer equal-challenge choices"
      },
      {
        "id": "p3",
        "label": "Rotate roles and adapt during play"
      }
    ],
    "stimulus": [
      "With an authorized educator, use a soft ball and reachable targets. Offer seated, standing, low-impact and low-noise ways to play.",
      "Plan a briefing, practice, role swap and wrap-up for four peers."
    ]
  },
  {
    "id": "world-languages-10",
    "grade": "10",
    "subject": "World languages",
    "slug": "world-languages",
    "skill": "aivo.world-languages.10.extended-anecdote",
    "title": "Untangle the anecdote",
    "goal": "Repair the confusing part of the Spanish story.",
    "tool": "compose",
    "label": "Rewrite and justify the repair in Spanish.",
    "hint": "Identify the words a listener could attach to more than one person or place.",
    "access": "Provide replay or readable copy. Dictate, type, or sign the revision with supported Spanish transcription.",
    "transfer": "Repair “Leo llamó a Pablo cuando él salió de allí.” The intended meaning is that Pablo left the library and Leo called him then. Explain one edit.",
    "feedback": "Retain the intended facts and check that the listener can now follow who acted and where.",
    "course": "High School Spanish IV — Intermediate Mid (ACTFL proficiency decoupled from chronological age)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Mi versión de la parte confusa"
      },
      {
        "id": "p2",
        "label": "Cómo aclaré persona, lugar y secuencia"
      }
    ],
    "stimulus": [
      "“Ayer, Nora le prestó su mapa a Eva. Cuando ella llegó, lo dejó allí. Por la noche, Nora no sabía dónde buscarlo.” The storyteller meant that Eva reached the station and left the map on a bench."
    ]
  },
  {
    "id": "engineering-10",
    "grade": "10",
    "subject": "Engineering",
    "slug": "engineering",
    "skill": "aivo.engineering.10.apply-safety-factor",
    "title": "Capacity beyond working load",
    "goal": "Select a model-span kit using load margin and budget.",
    "tool": "mark",
    "label": "Mark every kit satisfying both requirements.",
    "hint": "Which load receives the 20% allowance before the margin is applied?",
    "access": "Use a calculator with spoken output or a stepwise load table.",
    "transfer": "In a tabletop model, deck load is 3 N and variable load 15 N. Add 20% of variable load and apply a factor of two. What capacity is required?",
    "feedback": "Check capacity and cost separately for every kit. State which part of the calculation depends on the assumed allowance.",
    "course": "Principles of Engineering / Structural & Mechanical Engineering I",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Kit C"
      },
      {
        "id": "p2",
        "label": "Kit B"
      },
      {
        "id": "p3",
        "label": "Kit A"
      }
    ],
    "stimulus": [
      "Model deck weighs 2 N; variable load is 10 N. Add a dynamic allowance of 20% of the variable load.",
      "Required capacity is twice the total working load. Budget $12.",
      "Kit A: 25 N, $8. Kit B: 31 N, $11. Kit C: 40 N, $15."
    ]
  },
  {
    "id": "executive-function-10",
    "grade": "10",
    "subject": "Executive function",
    "slug": "executive-function",
    "skill": "aivo.executive-function.10.replan-on-constraint",
    "title": "Replace a blocked source",
    "goal": "Change one research step while preserving completed work.",
    "tool": "compose",
    "label": "Keep what still works, choose a replacement and explain its limit.",
    "hint": "Which available record could test part of your claim, and what can it leave unanswered?",
    "access": "A three-part spoken note or AAC sequence works. No real archive account or contact details are needed.",
    "transfer": "A planned oral-history interview is canceled. You already have a timeline and two photos. A library offers dated council minutes and an unsigned blog post. Choose a substitute, give a verification step and name one limit.",
    "feedback": "Check that the new source is feasible, traceable and relevant. Say what the change means for the original goal.",
    "course": "Compass High-School Executive Systems",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Work I will keep"
      },
      {
        "id": "p2",
        "label": "Replacement record and how I will verify it"
      },
      {
        "id": "p3",
        "label": "What the change gains or costs"
      }
    ],
    "stimulus": [
      "A local-history project already has a thesis, timeline and two news clippings. It needs a third local primary record.",
      "The in-person archive closes before the deadline. The public library has a dated city map and a digitized street directory with catalog records."
    ]
  },
  {
    "id": "life-10",
    "grade": "10",
    "subject": "Life skills",
    "slug": "life",
    "skill": "aivo.life.10.meals-within-budget",
    "title": "Plan a weekly basket",
    "goal": "Keep a fictional seven-day grocery plan within its budget.",
    "tool": "compose",
    "label": "Build a list, then check the money and meals.",
    "hint": "What is the largest checkout total that leaves the required reserve?",
    "access": "Use calculator, price cards, AAC or a partner scribe. Work within this example’s supply and preferences.",
    "transfer": "A fictional five-day basket has a $30 cap and needs a $2 reserve. Rice $5, beans $6, vegetables $7, oats $4, fruit $5. Build a list and two meals.",
    "feedback": "Check the total, reserve and available ingredients; each named meal should use the packs you selected.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Chosen packs and arithmetic"
      },
      {
        "id": "p2",
        "label": "Reserve and sold-out substitution"
      },
      {
        "id": "p3",
        "label": "Two meals using shared ingredients"
      }
    ],
    "stimulus": [
      "Cap $48; keep at least $1.50 in reserve. Fictional weekly packs: rice $6, oats $4, beans $7, tortillas $5.",
      "Frozen vegetables $8, fruit $7, eggs $6, lentils $4 (sold out). Alternative chickpeas $5."
    ]
  },
  {
    "id": "art-10",
    "grade": "10",
    "subject": "Art",
    "slug": "art",
    "skill": "aivo.art.10.revise-after-critique",
    "title": "Before and after critique",
    "goal": "Revise a poster so its focal point becomes easier to see.",
    "tool": "sketch",
    "label": "Preserve a before sketch, then draw or direct the revised version alongside it.",
    "hint": "Which change would alter the viewer’s first stop on the page?",
    "access": "Mark or dictate before-and-after differences; preserve both versions.",
    "transfer": "A reviewer says a sign’s date is louder than its title. Describe a new before-and-after revision and the change in visual priority.",
    "feedback": "Compare actual before and after work, naming the critique, material change and intended effect.",
    "course": "Studio Art II (NCAS HS Proficient)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Lantern"
      },
      {
        "id": "p2",
        "label": "Dark corner"
      },
      {
        "id": "p3",
        "label": "Light area"
      },
      {
        "id": "p4",
        "label": "Edge"
      }
    ],
    "stimulus": [
      "Draft: a small central lantern competes with four equally dark corners.",
      "Critique: “My eye keeps jumping to the corners.” Intent: attract attention to the lantern first."
    ]
  },
  {
    "id": "math-11",
    "grade": "11",
    "subject": "Math",
    "slug": "math",
    "skill": "aivo.math.11.derivative-as-limit",
    "title": "Rate at one instant",
    "goal": "Estimate and justify a cart's speed at one instant.",
    "tool": "compose",
    "label": "Compare the estimates and take a limit.",
    "hint": "What term remains unchanged as h gets smaller?",
    "access": "Dictate the algebra or enter plain-text expressions such as (3+h)^2.",
    "transfer": "A tank holds V(t) = 30 − t² litres near t = 2 minutes. Use the difference quotient to find the instantaneous rate and explain its sign.",
    "feedback": "Verify that your simplified expression reproduces all three averages. Distinguish an interval average from a point rate.",
    "course": "Calculus",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Three average rates with units"
      },
      {
        "id": "p2",
        "label": "Simplified expression and limit"
      },
      {
        "id": "p3",
        "label": "Meaning of the result at t = 3"
      }
    ],
    "stimulus": [
      "Calculus example. Position in metres is s(t) = t²; t is seconds.",
      "Use t = 3 and positive h values 1, 0.1 and 0.01.",
      "Average rate over the interval is [s(3+h) − s(3)] ÷ h."
    ]
  },
  {
    "id": "reading-11",
    "grade": "11",
    "subject": "Reading",
    "slug": "reading",
    "skill": "ccss.ela.ri.11-12.7.evaluation",
    "title": "Two accounts of access",
    "goal": "Weigh both sources before writing one conclusion.",
    "tool": "compose",
    "label": "Write a bounded synthesis.",
    "hint": "Does either source describe every ward or tie a particular repair to a payment?",
    "access": "Use a two-column source organizer or read aloud. The learner chooses the weighting.",
    "transfer": "A clinic reports 80 appointments citywide; one neighborhood survey says evening slots are scarce. Combine the sources and state a limit.",
    "feedback": "Check whether your conclusion respects the scope, purpose, and missing detail in each source.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "What each source measures"
      },
      {
        "id": "p2",
        "label": "What they can establish together"
      },
      {
        "id": "p3",
        "label": "One limit or missing comparison"
      }
    ],
    "stimulus": [
      "Fictional parks ledger: repair spending rose from 40 to 65 units in two years; no district breakdown.",
      "Fictional hearing: three East Ward residents describe broken lights. No other wards spoke at that meeting."
    ]
  },
  {
    "id": "writing-11",
    "grade": "11",
    "subject": "Writing",
    "slug": "writing",
    "skill": "ccss.ela.w.11-12.5.replanning",
    "title": "When editing is not enough",
    "goal": "Replan a draft around its audience and purpose.",
    "tool": "compose",
    "label": "Design a replacement structure.",
    "hint": "What would a first-time rider need to know before any background detail?",
    "access": "Use an editable outline, keyboard reordering or dictation; assess the learner’s structural reasoning.",
    "transfer": "A safety briefing starts with the designer’s biography, ends with the exit route, and skips the assembly point. Propose a new plan, including what must be verified.",
    "feedback": "Check that the outline prioritizes the needed action and that its order solves a problem larger than word choice.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Problem with the current structure"
      },
      {
        "id": "p2",
        "label": "New outline for the reader"
      },
      {
        "id": "p3",
        "label": "Why line edits alone would fall short"
      }
    ],
    "stimulus": [
      "Task: advise first-year riders how to use a new bus stop. Draft: “Old buses were green. Our team won Tuesday. The stop moves from Oak to Elm on Monday. Check the sign for route 4.”"
    ]
  },
  {
    "id": "science-11",
    "grade": "11",
    "subject": "Science",
    "slug": "science",
    "skill": "ngss.hs-ps4-1",
    "title": "A wave crosses a boundary",
    "goal": "Derive wave speeds and compare wavelengths.",
    "tool": "compose",
    "label": "Compare the sound speeds and predict the light's wavelength change.",
    "hint": "Which factor stays the same when a wave crosses the boundary?",
    "access": "Enter powers as 10^n or dictate units and intermediate values.",
    "transfer": "Light of frequency 5.0 × 10¹⁴ Hz travels at 2.0 × 10⁸ m/s in a material. Find its wavelength in metres and compare with air at 3.0 × 10⁸ m/s.",
    "feedback": "Convert lengths and frequencies before multiplying. Check whether your wavelength ratio follows the speed ratio.",
    "course": "High School Physics (Waves & Electromagnetism)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Sound speeds in m/s"
      },
      {
        "id": "p2",
        "label": "Glass-to-air wavelength ratio and reasoning"
      }
    ],
    "stimulus": [
      "Sound has frequency 2.0 MHz in both materials. Wavelength is 0.74 mm in A and 0.77 mm in B.",
      "Light enters glass from air. Its frequency stays fixed; its speed drops from 3.0 × 10⁸ to 2.0 × 10⁸ m/s.",
      "Use v = fλ; 1 MHz = 10⁶ Hz and 1 mm = 0.001 m."
    ]
  },
  {
    "id": "social-studies-11",
    "grade": "11",
    "subject": "Social studies",
    "slug": "social-studies",
    "skill": "aivo.social-studies.11.depression-new-deal",
    "title": "Bank failures and two responses",
    "goal": "Test a causal claim and compare two New Deal responses.",
    "tool": "compose",
    "label": "Evaluate the two parts of the claim.",
    "hint": "Separate timing, mechanism, and outcome. Which part of the claim goes beyond the notes?",
    "access": "Read the three cards aloud or with a source organizer; keep policy and outcome claims separate.",
    "transfer": "Fictional evidence exercise: a town hires 30 workers to repair roads and creates a future income-support fund. Explain which records would demonstrate immediate employment and which would demonstrate longer-term support.",
    "feedback": "Does your comparison use details from both policies and distinguish a contributing factor from a sufficient explanation?",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "What the chronology supports or limits"
      },
      {
        "id": "p2",
        "label": "How the two responses differ"
      },
      {
        "id": "p3",
        "label": "Evidence needed to judge their effects"
      }
    ],
    "stimulus": [
      "Federal Reserve History reports that banking panics in 1930 interrupted hopes for recovery; earlier contraction had already begun.",
      "The Works Progress Administration employed jobless workers on public projects (Library of Congress). The 1935 Social Security Act established old-age benefits and included unemployment insurance provisions (National Archives).",
      "Claim for review: “Bank failures alone caused the entire Depression, and both programs worked in the same way.”"
    ]
  },
  {
    "id": "coding-11",
    "grade": "11",
    "subject": "Coding",
    "slug": "coding",
    "skill": "csta.3b-ap-12",
    "title": "Choose the bike-dock structures",
    "goal": "Match data structures to three distinct operations.",
    "tool": "compose",
    "label": "Recommend structures and identify a trade-off.",
    "hint": "Which operations require an order, and which require only a fast membership or key check?",
    "access": "Dictate a three-row design table or type short operation–structure pairs.",
    "transfer": "A library needs lookup by barcode and a list sorted by due date. Explain whether one hash map alone supports both efficiently, and suggest an alternative.",
    "feedback": "Describe the expected cost of ID lookup versus scanning every bike, and explain the extra work needed for a different ordering.",
    "course": "Computer Science II / AP Computer Science A / Data Structures",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Fast direct lookup and cost"
      },
      {
        "id": "p2",
        "label": "Unique counts and reverse-order undo"
      },
      {
        "id": "p3",
        "label": "Limitation exposed by the new request"
      }
    ],
    "stimulus": [
      "A bike system stores 50,000 IDs. It needs frequent lookups by ID, one daily count per distinct rider ID, and undo of changes in reverse order.",
      "A new request asks for the ten bikes with lowest battery."
    ]
  },
  {
    "id": "speech-11",
    "grade": "11",
    "subject": "Speech & communication",
    "slug": "speech",
    "skill": "aivo.speech.11.self-practice-routine",
    "title": "A private practice tracker",
    "goal": "Adapt a communication routine for a noisier setting.",
    "tool": "compose",
    "label": "Design two cue-and-tracker pairs.",
    "hint": "Which event will reliably happen at the makerspace without an adult reminder?",
    "access": "Use a paper mark, silent switch or local AAC button; the demonstration never asks for personal logs.",
    "transfer": "Fictional Noor practices at club sign-in. The event moves outside and has no sign-in. Devise a replacement cue and private record.",
    "feedback": "Each routine should name an observable cue and a tracker Carlos can access discreetly.",
    "course": "Echo Self-Directed Communication Practice (SLP-Scoped)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "School cue and private record"
      },
      {
        "id": "p2",
        "label": "Makerspace cue and private record"
      },
      {
        "id": "p3",
        "label": "How Carlos can review it independently"
      }
    ],
    "stimulus": [
      "Carlos wants to practice asking for clarification after the daily school announcements.",
      "His weekend makerspace has no announcements and a noisy start; he prefers a private tracker."
    ]
  },
  {
    "id": "social-11",
    "grade": "11",
    "subject": "Social & emotional learning",
    "slug": "social",
    "skill": "aivo.social.11.repair-after-error",
    "title": "Make a repair visible",
    "goal": "Create a follow-through plan after a club oversight.",
    "tool": "compose",
    "label": "Design three stages of repair.",
    "hint": "What could the club notice next Thursday without having to ask Kenji for forgiveness?",
    "access": "Rehearse privately by writing, dictation or AAC; personal conflict disclosure is unnecessary.",
    "transfer": "A fictional media team failed to return a shared microphone. Plan a repair and a way to show reliability at the next two meetings.",
    "feedback": "Keep ownership specific, follow-through observable and Kenji free to respond in his own time.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Ownership and impact"
      },
      {
        "id": "p2",
        "label": "Action and safeguard"
      },
      {
        "id": "p3",
        "label": "What Kenji can observe over time"
      }
    ],
    "stimulus": [
      "Tessa forgot to charge the chemistry club meter, interrupting Kenji’s demo.",
      "The club meets for three more Thursdays."
    ]
  },
  {
    "id": "geography-11",
    "grade": "11",
    "subject": "Geography",
    "slug": "geography",
    "skill": "aivo.geography.11.weight-site-criteria",
    "title": "When priorities reorder sites",
    "goal": "Recalculate clinic choices when travel access matters more.",
    "tool": "compose",
    "label": "Report ranked scores and explain the change.",
    "hint": "Which site gains when its strongest criterion receives a larger weight?",
    "access": "Use a calculator or AAC numbers to communicate each weighted score.",
    "transfer": "Site P scores (4,1) and Q (2,5). With weights 0.5 each, compute the winner. Propose a weighting where the other site wins.",
    "feedback": "Keep the raw scores fixed and check that each weight pair sums to one.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Access-first ranking with scores"
      },
      {
        "id": "p2",
        "label": "Cost-first ranking with scores"
      },
      {
        "id": "p3",
        "label": "Your weights totaling 1 and one trade-off"
      }
    ],
    "stimulus": [
      "Site scores out of 5 (access, cost): East (5,2), River (3,5), Hill (2,4).",
      "Access-first weights: 0.8 access, 0.2 cost. Cost-first weights: 0.2 access, 0.8 cost.",
      "For each site, multiply its two scores by their weights and add."
    ]
  },
  {
    "id": "music-11",
    "grade": "11",
    "subject": "Music",
    "slug": "music",
    "skill": "aivo.music.11.motivic-transformations",
    "title": "Turn a motif upside down",
    "goal": "Make a sequence and an inversion using scale degrees.",
    "tool": "compose",
    "label": "Make both transformations, then explain the difference.",
    "hint": "What is the signed step from each degree to the next?",
    "access": "Use note names or scale-degree numbers and retain the written rhythmic values.",
    "transfer": "Invent a new three-note motif with two unequal moves. Give its sequence one degree higher and its inversion from the original first note.",
    "feedback": "Compare every move in your line with the motif, then check the rhythm stayed the same.",
    "course": "Composition & Score Analysis (NCAS HS Accomplished)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Sequence starting on 2"
      },
      {
        "id": "p2",
        "label": "Inversion starting on 3"
      },
      {
        "id": "p3",
        "label": "Movement that changed direction"
      }
    ],
    "stimulus": [
      "Motif in C major: 3–5–4–6 in equal quarter notes.",
      "A sequence transposes every degree by the same amount. An inversion starts on the same degree and reverses each movement, retaining its size."
    ],
    "audio": [
      {
        "label": "Play the original motif",
        "uri": "/aivo-studios/motif.wav"
      }
    ]
  },
  {
    "id": "physical-education-11",
    "grade": "11",
    "subject": "Physical education",
    "slug": "physical-education",
    "skill": "aivo.physical-education.11.evaluate-fitness-claims",
    "title": "Test a fitness promise",
    "goal": "Decide whether a fictional gadget ad earns your money.",
    "tool": "compose",
    "label": "Audit the claim, price and access.",
    "hint": "Which part of the sales pitch was independently compared or measured?",
    "access": "Use a calculator, spoken notes or AAC to compare the claims and price.",
    "transfer": "A second ad cites four paid reviewers, no comparator, a $30 start fee and $8 a month. Calculate year-one cost and name a test that would improve the claim.",
    "feedback": "Support your decision with two evidence limits, the full price and a concrete access consideration.",
    "course": "Lifetime Fitness & Consumer Health Literacy (High School Elective)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Two weaknesses in the evidence"
      },
      {
        "id": "p2",
        "label": "First-year cost with calculation"
      },
      {
        "id": "p3",
        "label": "An accessible lower-cost alternative"
      }
    ],
    "stimulus": [
      "Ad: “Triple your strength in two weeks!” Eight paid testers rated themselves. There was no comparison group.",
      "Price: $140 plus $19 each month. Its only workout is a jumping routine."
    ]
  },
  {
    "id": "world-languages-11",
    "grade": "11",
    "subject": "World languages",
    "slug": "world-languages",
    "skill": "aivo.world-languages.11.transcribe-spoken-passages",
    "title": "Verify an uncertain word",
    "goal": "Transcribe a short Spanish report, then check your uncertainty.",
    "tool": "compose",
    "label": "Record what you heard and your verification.",
    "hint": "Leave a blank for any uncertain word. On replay, listen to the sounds around that spot.",
    "access": "Use a partner for private playback. If the source was read on screen, mark this as transcript-editing practice.",
    "transfer": "Transcribe the fresh report and explain a word you verified.",
    "feedback": "Preserve the first draft and indicate exactly what a second listening confirmed or changed.",
    "course": "High School Spanish IV–V — Intermediate Mid (ACTFL proficiency decoupled from chronological age)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Primera transcripción"
      },
      {
        "id": "p2",
        "label": "Palabra dudosa y cómo la comprobé"
      },
      {
        "id": "p3",
        "label": "Versión revisada"
      }
    ],
    "stimulus": [
      "Hear the Spanish passage. You may listen again."
    ],
    "audio": [
      {
        "label": "Play the Spanish passage",
        "text": "El club se reúne el jueves en el aula seis.",
        "language": "es"
      }
    ],
    "transferAudio": [
      {
        "label": "Play the fresh passage",
        "text": "La entrevista empieza el viernes en la sala tres.",
        "language": "es"
      }
    ]
  },
  {
    "id": "engineering-11",
    "grade": "11",
    "subject": "Engineering",
    "slug": "engineering",
    "skill": "aivo.engineering.11.draw-moment-diagrams",
    "title": "Where does a model beam bend most?",
    "goal": "Locate the peak bending moment of a simply supported model.",
    "tool": "compose",
    "label": "Trace reactions, shear, and the peak moment.",
    "hint": "Where does the shear change sign, and what does that imply for the moment curve?",
    "access": "Provide a labeled verbal interval description in place of drawing shear and moment diagrams.",
    "transfer": "Move the same 80 N load to x = 3 m on the same beam. Predict how both reactions and the peak moment location change.",
    "feedback": "Check force and moment balance. Your moment diagram should return to zero at the far support.",
    "course": "Structural Analysis & Civil Engineering / Honors Engineering Mechanics",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Support reactions and signs"
      },
      {
        "id": "p2",
        "label": "Shear on both sides of the load"
      },
      {
        "id": "p3",
        "label": "Peak moment, location and tension face"
      }
    ],
    "stimulus": [
      "A 4 m simulated beam is supported at x = 0 and x = 4 m. A downward 80 N point load acts at x = 1 m; ignore beam weight.",
      "Reactions balance the vertical load. About the left support, moments balance. End bending moments are zero."
    ],
    "visual": {
      "uri": "/aivo-studios/engineering-11.png",
      "alt": "A 4 m simply supported beam has a downward 80 N point load 1 m from the left support. Supports are at 0 m and 4 m. Support reactions are not drawn.",
      "width": 650,
      "height": 248
    }
  },
  {
    "id": "executive-function-11",
    "grade": "11",
    "subject": "Executive function",
    "slug": "executive-function",
    "skill": "aivo.executive-function.11.compare-two-plans",
    "title": "Choose a fundraiser route",
    "goal": "Compare two workable options and protect the route you choose.",
    "tool": "compose",
    "label": "Compare time, effort and risk, then make and protect a choice.",
    "hint": "What would happen to your chosen plan if its most likely disruption occurred?",
    "access": "Use a spoken decision matrix or abbreviations. A partner can transcribe without selecting a route.",
    "transfer": "A club can run a four-hour outdoor book sale with five helpers or accept online orders for ten days with two helpers. Rain threatens the sale; unclaimed orders tie up stock. Compare and choose a safeguard.",
    "feedback": "Either route can fit. Compare both using the three criteria and link your safeguard to a concrete risk.",
    "course": "Compass High-School Executive Systems",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Car wash: time, effort, risk"
      },
      {
        "id": "p2",
        "label": "Preorders: time, effort, risk"
      },
      {
        "id": "p3",
        "label": "My choice, reason and safeguard"
      }
    ],
    "stimulus": [
      "The club can staff one Saturday or spend two weeks on smaller jobs.",
      "Car wash: one 5-hour Saturday; six helpers at once; rain may cancel it.",
      "Bake preorders: four 1-hour prep sessions over two weeks; three helpers each; $110 ingredients before pickup."
    ]
  },
  {
    "id": "life-11",
    "grade": "11",
    "subject": "Life skills",
    "slug": "life",
    "skill": "aivo.life.11.link-work-to-goals",
    "title": "Map experience to a next role",
    "goal": "Compare a fictional applicant’s current skills and a job posting.",
    "tool": "compose",
    "label": "Make a skills-to-requirements map.",
    "hint": "Which claimed match can you point to in Tariq’s actual experience?",
    "access": "Use paired requirement/experience cards or dictation; evaluate this fictional posting rather than personal employability.",
    "transfer": "Mia keeps equipment sign-out records and arrives on time. A media aide role needs reliable check-in, file naming and camera inventory. Name a match, a gap and a next step.",
    "feedback": "Every bridge step should address an identified gap and be possible before graduation.",
    "course": "Compass Postsecondary Transition & Career Readiness",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Two transferable matches"
      },
      {
        "id": "p2",
        "label": "Two concrete gaps"
      },
      {
        "id": "p3",
        "label": "Two pre-graduation bridge steps"
      }
    ],
    "stimulus": [
      "Tariq counts stock, writes restock lists and arrives reliably for school-store shifts.",
      "A warehouse posting asks for accurate counts, reliable attendance, barcode tracking and a named safety-training card. A new bus route serves the site."
    ]
  },
  {
    "id": "art-11",
    "grade": "11",
    "subject": "Art",
    "slug": "art",
    "skill": "aivo.art.11.sustain-inquiry-body",
    "title": "One question, three studies",
    "goal": "Plan how an inquiry will evolve across three works.",
    "tool": "compose",
    "label": "Plan linked studies and identify the change each one tests.",
    "hint": "Which visual decision carries into the next work and which one changes?",
    "access": "Use tactile compositions, symbols or directed sketches as a sequence.",
    "transfer": "Start an inquiry about waiting at a bus stop. Name the connecting question and two changes you could investigate from one work to the next.",
    "feedback": "Trace one question through all three. The plan records intent; compare three finished pieces before judging visual development.",
    "course": "Studio Inquiry & Sustained Investigation (NCAS HS Accomplished)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Study 1: starting arrangement"
      },
      {
        "id": "p2",
        "label": "Study 2: variation and reason"
      },
      {
        "id": "p3",
        "label": "Study 3: what the second work prompts next"
      }
    ],
    "stimulus": [
      "Inquiry: “How can an ordinary doorway feel welcoming or distant?”",
      "You may vary light, viewpoint, scale or framing while keeping the doorway recognizable."
    ]
  },
  {
    "id": "math-12",
    "grade": "12",
    "subject": "Math",
    "slug": "math",
    "skill": "aivo.math.12.two-sample-inference",
    "title": "How large is the survey gap?",
    "goal": "Interpret the interval and limit the claim it supports.",
    "tool": "compose",
    "label": "Check the conditions and translate the interval.",
    "hint": "Which groups and subtraction order does the interval describe?",
    "access": "Use a spoken comparison or a three-field response with units read aloud.",
    "transfer": "In a randomized seedling trial, a 95% interval for mean growth under lamp X minus Y is 1 to 4 cm. Explain what random assignment changes and give the units.",
    "feedback": "Include successes and failures in each sample, the direction of the difference, and the limits of an observational comparison.",
    "course": "AP Statistics",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Sampling and count checks"
      },
      {
        "id": "p2",
        "label": "Interval in percentage points"
      },
      {
        "id": "p3",
        "label": "Boundary on the conclusion"
      }
    ],
    "stimulus": [
      "AP Statistics example. Random, independent samples of 100 households per town reported composting: A, 56 yes; B, 40 yes. Each town has over 2,000 households.",
      "A computed 95% interval for A minus B is 0.02 to 0.30. No treatment was assigned."
    ]
  },
  {
    "id": "reading-12",
    "grade": "12",
    "subject": "Reading",
    "slug": "reading",
    "skill": "ccss.ela.ri.11-12.8",
    "title": "Words that summon action",
    "goal": "Evaluate how a civic speech moves its audience toward action.",
    "tool": "compose",
    "label": "Build an interpretation.",
    "hint": "Who is addressed by “us,” and what does repeating “people” invite the audience to consider?",
    "access": "Offer an audio reading and unpack unfamiliar terms separately. Allow an oral defense.",
    "transfer": "A fictional civic address says, “We inherited this meeting hall; we must decide who can enter it tomorrow.” Evaluate the appeal to the audience and state what the line alone cannot establish.",
    "feedback": "Ground the interpretation in the supplied words, identify the appeal, and distinguish a speech from a binding rule.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Claim about audience or purpose"
      },
      {
        "id": "p2",
        "label": "Textual evidence and reasoning"
      },
      {
        "id": "p3",
        "label": "A limit of these excerpts"
      }
    ],
    "stimulus": [
      "Abraham Lincoln, Gettysburg Address (1863), Library of Congress transcription: “It is for us the living rather to be dedicated here to the unfinished work” and “government of the people, by the people, for the people”.",
      "Lincoln spoke at a Civil War battlefield dedication. These are two short excerpts from the address."
    ]
  },
  {
    "id": "writing-12",
    "grade": "12",
    "subject": "Writing",
    "slug": "writing",
    "skill": "ccss.writing.12.w.8",
    "title": "A responsible synthesis",
    "goal": "Synthesize the sources and qualify your conclusion.",
    "tool": "compose",
    "label": "Write a brief a board could use.",
    "hint": "Which measures concern visits, perceptions, or marketing? Do any measure incidents?",
    "access": "Offer a source organizer, selectable excerpts, or dictation without supplying the weighting.",
    "transfer": "A transit counter reports more boardings; three riders praise comfort; a seat supplier claims fewer injuries. Draft a qualified synthesis and name evidence still needed.",
    "feedback": "Check that claims stay within each source’s scope and that you explain why source interests matter.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Synthesis with attributed evidence"
      },
      {
        "id": "p2",
        "label": "Source limitations or conflict"
      },
      {
        "id": "p3",
        "label": "Consequence for the recommendation"
      }
    ],
    "stimulus": [
      "Fictional case: library footfall counter shows 80 visits before and 104 after adding lamps; it counts entries, not unique people.",
      "A volunteer interviewed six evening visitors who felt safer. The lamp vendor advertises a “citywide safety breakthrough” and sells the fixtures."
    ]
  },
  {
    "id": "science-12",
    "grade": "12",
    "subject": "Science",
    "slug": "science",
    "skill": "ngss.hs-ess3-6",
    "title": "Read an ice-feedback simulation",
    "goal": "Estimate amplification and state what the model leaves open.",
    "tool": "compose",
    "label": "Compare runs and explain the feedback.",
    "hint": "Which two runs share their forcing but differ in one feedback?",
    "access": "Dictate the process as a sequence or use arrows and short labels.",
    "transfer": "A second model gives +1.1°C with fixed reflectivity and +2.0°C with changing reflectivity. Quantify its amplification and name one reason the two models might differ.",
    "feedback": "Trace the feedback back to its starting variable and distinguish what this model shows from what it leaves uncertain.",
    "course": "High School Earth & Space Science / Environmental Science",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Amplification with units"
      },
      {
        "id": "p2",
        "label": "Ice–reflectivity–temperature mechanism"
      },
      {
        "id": "p3",
        "label": "Supported claim and uncertainty"
      }
    ],
    "stimulus": [
      "Baseline control: temperature change 0°C. With identical forcing: fixed ice reflectivity gives +1.2°C, interactive ice reflectivity gives +2.6°C.",
      "In the interactive run, ice area falls, average reflectivity falls from 0.43 to 0.34, and absorbed sunlight rises."
    ],
    "table": {
      "caption": "Three simulation runs",
      "rows": [
        [
          "Run",
          "Temperature change"
        ],
        [
          "Baseline control",
          "0°C"
        ],
        [
          "Fixed ice reflectivity",
          "+1.2°C"
        ],
        [
          "Interactive ice reflectivity",
          "+2.6°C"
        ]
      ]
    }
  },
  {
    "id": "social-studies-12",
    "grade": "12",
    "subject": "Social studies",
    "slug": "social-studies",
    "skill": "aivo.social-studies.12.budget-tradeoffs-sim",
    "title": "Balance a public budget",
    "goal": "Build a feasible budget and defend one tradeoff.",
    "tool": "model",
    "label": "Allocate a total of 80–85 units across the three services.",
    "hint": "Add all three allocations and compare the sum with revenue plus permitted borrowing.",
    "access": "Offer numeric entry or steppers and a calculator. Evaluate feasibility and reasoning separately.",
    "transfer": "For a second simulated city, revenue is 60, borrowing at most 2, and minimums are 15 transit, 20 water, 10 parks. Propose a full 60–62 unit budget and justify one tradeoff.",
    "feedback": "Check every minimum, total spending, and borrowing limit. Several allocations can meet these conditions.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Transit"
      },
      {
        "id": "p2",
        "label": "Water"
      },
      {
        "id": "p3",
        "label": "Parks"
      }
    ],
    "stimulus": [
      "In a simulated city, revenue is 80 units and borrowing may be at most 5. Fund transit at 20 or more, water at 25 or more, and parks at 10 or more. The council wants to spend all 80 units of revenue before borrowing."
    ]
  },
  {
    "id": "coding-12",
    "grade": "12",
    "subject": "Coding",
    "slug": "coding",
    "skill": "csta.3b-ic-25",
    "title": "Audit a transit objective",
    "goal": "Evaluate who gains and loses under an optimization rule.",
    "tool": "compose",
    "label": "Recommend a technical and governance revision.",
    "hint": "What important service could a paid-boardings metric miss even when its score improves?",
    "access": "Use a three-part audio response or a stakeholder table; keep examples fictional.",
    "transfer": "A new proposal cuts the only accessible stop, saving $300/week and adding one frequent stop elsewhere. Give one measurable constraint and one public review question.",
    "feedback": "Link one harm to the objective. Explain how a constraint and an accountable review process address different parts of it.",
    "course": "Senior Computer Science Seminar / AP Computer Science Principles / Computing & Society",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Effects on three stakeholders"
      },
      {
        "id": "p2",
        "label": "Revised rule and expected trade-off"
      },
      {
        "id": "p3",
        "label": "Policy safeguard and evidence to monitor"
      }
    ],
    "stimulus": [
      "A fictional city maximizes paid boardings per dollar. Its plan saves $800/week, adds two morning rides, and removes the last evening bus serving a hospital.",
      "Morning riders, evening shift workers, and the operator have different stakes. Restoring the run costs $600/week."
    ]
  },
  {
    "id": "speech-12",
    "grade": "12",
    "subject": "Speech & communication",
    "slug": "speech",
    "skill": "aivo.speech.12.independent-voice-routine",
    "title": "Adapt a voice-care card",
    "goal": "Fit an approved practice plan to two environments.",
    "tool": "compose",
    "label": "Draft an adjustment for each context.",
    "hint": "How could Tessa communicate the need for a pause in each place?",
    "access": "Plan by typing, AAC or dictation; do not perform or grade a vocal warm-up. Follow existing individualized guidance.",
    "transfer": "At a noisy club booth followed by a quiet meeting, use the same fictional care card to plan two adjustments and a pause signal.",
    "feedback": "Keep the approved routine intact, adapt access to each setting and identify who can support a persistent concern.",
    "course": "Echo Transition Voice-Care Autonomy (SLP-Scoped)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Shop-floor adjustment"
      },
      {
        "id": "p2",
        "label": "Seminar adjustment"
      },
      {
        "id": "p3",
        "label": "Pause and consultation cue"
      }
    ],
    "stimulus": [
      "Tessa’s fictional SLP card lists hydration, rest, an approved warm-up and a pause if fatigue persists.",
      "Compare a loud shop floor and a quiet seminar with a long discussion."
    ]
  },
  {
    "id": "social-12",
    "grade": "12",
    "subject": "Social & emotional learning",
    "slug": "social",
    "skill": "aivo.social.12.mentor-younger-student",
    "title": "Bound a mentoring cycle",
    "goal": "Design a five-session peer robotics mentoring plan.",
    "tool": "compose",
    "label": "Give the mentoring cycle a clear start and handoff.",
    "hint": "Who makes the decision to continue or stop, and when does an adult take over?",
    "access": "Offer written check-ins, AAC or silence with a pause signal; either person may end the fictional arrangement.",
    "transfer": "A four-session peer art mentorship ends before the exhibit. Outline a bounded start, a check-in and an explicit handoff.",
    "feedback": "Check that the mentor supports a chosen goal, seeks permission and leaves the learner with a usable next step.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Session 1 shared goal and permission"
      },
      {
        "id": "p2",
        "label": "Sessions 2–4, pauses and adult boundary"
      },
      {
        "id": "p3",
        "label": "Session 5 handoff and evidence of learner choice"
      }
    ],
    "stimulus": [
      "One learner wants help with programming a robot. They choose written or spoken guidance and may pause.",
      "Five club sessions are available; an adult handles equipment-safety concerns."
    ]
  },
  {
    "id": "geography-12",
    "grade": "12",
    "subject": "Geography",
    "slug": "geography",
    "skill": "aivo.geography.12.assess-data-quality",
    "title": "Audit a flood map",
    "goal": "Decide which data can safely guide planning.",
    "tool": "compose",
    "label": "Give a use verdict for each dataset and repair the strongest gap.",
    "hint": "Can a dataset be precise about locations and still miss the people most at risk?",
    "access": "Have someone read each dataset profile; dictate the audit by dimension.",
    "transfer": "A bus-planning file is current to this week, covers only paid app users and records exact home locations. Recommend two changes before using it to set neighborhood routes.",
    "feedback": "Identify what each dataset can support, who is missing, and how you would prevent disclosure.",
    "course": "",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "X: resolution, date, coverage and privacy"
      },
      {
        "id": "p2",
        "label": "Y: resolution, date, coverage and privacy"
      },
      {
        "id": "p3",
        "label": "Mitigation and who must be included"
      }
    ],
    "stimulus": [
      "X: 2016 flood grid, 100 m cells, no South Flats coverage; new levees were built in 2024.",
      "Y: 2026 phone locations accurate to 3 m; app misses 62% of residents in South Flats. Raw points identify individual paths."
    ]
  },
  {
    "id": "music-12",
    "grade": "12",
    "subject": "Music",
    "slug": "music",
    "skill": "aivo.music.12.evaluate-rhythmic-precision",
    "title": "Find the early horn entrance",
    "goal": "Use the rehearsal event log to diagnose the ensemble.",
    "tool": "compose",
    "label": "Write a two-step rehearsal note tied to the log.",
    "hint": "Compare each observed entry with its expected timestamp before locating the issue.",
    "access": "Use the timestamped event log as analytical evidence. A claim about live listening requires playback.",
    "transfer": "At the same tempo, beat 4 lands at 70.00 s and the horn enters at 70.32 s. Diagnose this new entry and name one rehearsal adjustment.",
    "feedback": "Cite the bars and timing direction, then define what improvement would sound or look like.",
    "course": "Advanced Ensemble Musicianship (NCAS HS Advanced)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Bars and direction of mismatch"
      },
      {
        "id": "p2",
        "label": "Step 1: isolate the timing"
      },
      {
        "id": "p3",
        "label": "Step 2: rejoin and verify"
      }
    ],
    "stimulus": [
      "The horn is marked to enter on the “&” of beat 4. At 120 BPM, that is 0.25 s after beat 4.",
      "Measure 34: beat 4 at 60.00 s, horn at 60.12 s. Measure 35: beat 4 at 62.00 s, horn at 62.13 s.",
      "Measure 36: beat 4 at 64.00 s, horn at 64.25 s. Bass matches the beat throughout."
    ]
  },
  {
    "id": "physical-education-12",
    "grade": "12",
    "subject": "Physical education",
    "slug": "physical-education",
    "skill": "aivo.physical-education.12.counter-activity-barriers",
    "title": "Plan around a changing week",
    "goal": "Build a workable plan for a fictional new graduate.",
    "tool": "compose",
    "label": "Match three barriers to options and write a fallback.",
    "hint": "Which activity fits the schedule, the space and the budget at the same time?",
    "access": "Dictate the conditions and fallback plan in any order.",
    "transfer": "The indoor loop closes on Tuesday and the shaded path is closed for repair. A free quiet community room is open 9–11 a.m. Revise one day and explain how access stays intact.",
    "feedback": "Check each barrier against a specific solution and keep the total within budget.",
    "course": "Senior Lifelong Physical Activity & Transition Planning (High School Elective)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Timing and budget"
      },
      {
        "id": "p2",
        "label": "Quiet, accessible choices"
      },
      {
        "id": "p3",
        "label": "If-then plan for a blocked route"
      }
    ],
    "stimulus": [
      "Kai starts work at 2 p.m., prefers quiet spaces, uses a wheelchair and has $8 a month.",
      "The library’s indoor loop is free before noon. A paved shaded path is free; a noisy gym costs $25."
    ]
  },
  {
    "id": "world-languages-12",
    "grade": "12",
    "subject": "World languages",
    "slug": "world-languages",
    "skill": "aivo.world-languages.12.persuasive-essay-rebuttal",
    "title": "Respond to the strongest objection",
    "goal": "Write a Spanish editorial reply that fairly represents the objection.",
    "tool": "compose",
    "label": "Respond to the objection in Spanish.",
    "hint": "Can a reader hear both concerns in your response? Which evidence is missing?",
    "access": "Provide the full Spanish brief in text and audio; dictation may support composition with learner-controlled edits.",
    "transfer": "Caso nuevo: 18 de 25 encuestados quieren una biblioteca abierta los sábados. Un bibliotecario pregunta quién cubrirá los turnos. Redacta una respuesta que reconozca la objeción y limite la propuesta.",
    "feedback": "Use the numbers accurately, represent the objection fairly, and make clear whether your position changes.",
    "course": "High School Spanish V / Seminar — Intermediate High (pathway toward Advanced Low; ACTFL proficiency decoupled from chronological age)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Mi tesis con evidencia"
      },
      {
        "id": "p2",
        "label": "La objeción en su forma más sólida"
      },
      {
        "id": "p3",
        "label": "Mi respuesta, revisión o límite"
      }
    ],
    "stimulus": [
      "Propuesta escolar ficticia: abrir el taller por la tarde. Una encuesta de 50 estudiantes recibió 31 respuestas favorables.",
      "Objeción de una compañera: “Me gustaría ir, pero el último autobús sale antes de que termine el taller. La encuesta tampoco llegó a mi clase.”"
    ]
  },
  {
    "id": "engineering-12",
    "grade": "12",
    "subject": "Engineering",
    "slug": "engineering",
    "skill": "aivo.engineering.12.capstone-structure-build",
    "title": "A truss revision dossier",
    "goal": "Use the test record to specify a controlled model redesign.",
    "tool": "compose",
    "label": "Audit compliance, revise, then plan a retest.",
    "hint": "Which recorded failure should the next trial try to change?",
    "access": "Dictate a compliance table and use labeled units; physical construction is unnecessary.",
    "transfer": "Revision B is 88 g, $9.60, sags 4.2 mm at 20 N, and holds 47 N before failure. Audit it against the original limits and propose the next test.",
    "feedback": "Keep predicted capacity distinct from a tested capacity. Check mass, cost, sag and ultimate load separately.",
    "course": "Engineering Design & Development Capstone / Senior Structural Engineering",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Passes, shortfall and remaining margins"
      },
      {
        "id": "p2",
        "label": "Targeted revision and reason"
      },
      {
        "id": "p3",
        "label": "Controlled comparison and pass criteria"
      }
    ],
    "stimulus": [
      "Tabletop truss limits: mass ≤90 g, cost ≤$10, sag ≤4 mm at 20 N, ultimate load ≥45 N.",
      "Prototype: 80 g, $8, sag 3 mm at 20 N, bottom-center splice slipped at 36 N.",
      "Possible joint reinforcement adds 6 g and $1.20. Chords and span can stay unchanged."
    ]
  },
  {
    "id": "executive-function-12",
    "grade": "12",
    "subject": "Executive function",
    "slug": "executive-function",
    "skill": "aivo.executive-function.12.integrated-memory-system",
    "title": "Connect the calendar to the records",
    "goal": "Link commitments, reference notes and lead-time reminders in one system.",
    "tool": "compose",
    "label": "Create a usable week, including travel, reference links and advance cues.",
    "hint": "If you saw only Thursday’s reminder, could you find the pickup note and leave on time?",
    "access": "Choose paper, digital or hybrid. Dictated calendar entries and tactile reminder cards can use the same record labels.",
    "transfer": "Plan a practice interview Tue 3 pm (20-minute trip), application Fri noon (résumé required), and volunteer shift Sat 9 am (15-minute trip). Give each a record and an advance cue, then schedule a review.",
    "feedback": "Trace each commitment from reminder to record to calendar block. Check travel and one change your weekly review would catch.",
    "course": "Compass High-School Executive Systems",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Calendar blocks for all three commitments"
      },
      {
        "id": "p2",
        "label": "Record labels and lead-time reminders"
      },
      {
        "id": "p3",
        "label": "Sunday review and a change I would catch"
      }
    ],
    "stimulus": [
      "Fictional week: scholarship PDF due Fri 5 pm; submit takes 20 minutes. Store shift Wed 4–7 pm, travel 30 minutes.",
      "Sibling pickup Thu 3 pm, travel 25 minutes; appointment instructions are on the pickup note.",
      "Use a Sunday ten-minute review. Make up record labels; no real addresses, contact details or documents."
    ],
    "table": {
      "caption": "Commitments already on the calendar",
      "rows": [
        [
          "Day",
          "Fixed event",
          "Associated note"
        ],
        [
          "Wednesday",
          "Store shift, 4–7 pm",
          "Travel: 30 minutes"
        ],
        [
          "Thursday",
          "Sibling pickup, 3 pm",
          "Travel: 25 minutes; instructions on pickup note"
        ],
        [
          "Friday",
          "Scholarship PDF due, 5 pm",
          "Submission takes 20 minutes"
        ],
        [
          "Sunday",
          "Weekly review",
          "10 minutes"
        ]
      ]
    }
  },
  {
    "id": "life-12",
    "grade": "12",
    "subject": "Life skills",
    "slug": "life",
    "skill": "aivo.life.12.use-membership-independently",
    "title": "Join a makerspace with supports",
    "goal": "Plan a fictional membership from terms to first visit.",
    "tool": "compose",
    "label": "Prepare a check-in plan using fictional details only.",
    "hint": "Which actions must happen before arrival and which can happen at the desk?",
    "access": "Show a typed or AAC desk message; list document types only, never enter a real ID, address or contact.",
    "transfer": "A craft club requires a prior orientation, $6 monthly fee, three-day cancellation notice and Desk A pickup. Draft a simulated check-in using written directions as a support.",
    "feedback": "Check enrollment steps, renewal terms, fee option and how the fictional member can request their selected supports.",
    "course": "Compass Postsecondary Transition & Community Access",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Requirements and deadline"
      },
      {
        "id": "p2",
        "label": "Two chosen supports and fee option"
      },
      {
        "id": "p3",
        "label": "A Desk B check-in phrase"
      }
    ],
    "stimulus": [
      "Riverbend: $10 monthly, renews on the first; pause or cancel five days before renewal. Students may request a fee waiver.",
      "Bring photo ID and emergency-contact details, complete the 10-minute online safety quiz and pick up a badge at Desk B.",
      "Available supports: earmuffs, quieter Level 2 tables, written directions."
    ]
  },
  {
    "id": "art-12",
    "grade": "12",
    "subject": "Art",
    "slug": "art",
    "skill": "aivo.art.12.annotate-rejected-layouts",
    "title": "Keep the layouts you reject",
    "goal": "Compare two rejected poster layouts to a resolved design.",
    "tool": "sketch",
    "label": "Preserve the alternatives and annotate the viewing path in each.",
    "hint": "Where does the viewer’s eye go second in each alternative?",
    "access": "Give each layout a letter or tactile marker, then dictate how the viewer travels through it.",
    "transfer": "A new poster must put the venue ahead of the date. Describe one previously rejected placement you might reconsider and why.",
    "feedback": "Identify a specific hierarchy or sightline problem in both rejected layouts and show how the final changes the reading path.",
    "course": "Senior Studio Portfolio & Capstone (NCAS HS Advanced)",
    "version": "atlas-1",
    "options": [
      {
        "id": "p1",
        "label": "Title"
      },
      {
        "id": "p2",
        "label": "Date"
      },
      {
        "id": "p3",
        "label": "Venue"
      },
      {
        "id": "p4",
        "label": "Eye path"
      },
      {
        "id": "p5",
        "label": "Focal point"
      }
    ],
    "stimulus": [
      "Design brief: viewers should see a concert title, follow a path to a date, then find the venue.",
      "Make three thumbnails on a page labeled A, B and Final. Use the same title, date and venue in all three."
    ]
  }
];
