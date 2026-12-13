/* Review copy describes the selected surface. It never triggers a request, upload or sign-in. */
const catalogue = {
  signin: {
    name: 'Sign in', group: 'Arrival', shell: 'App',
    reuse: 'Header, picture cards, tutor greeting, primary button', added: 'Picture sign-in card',
    first: 'Hi, Alex. This is your first visit.', done: 'Alex is signed in.',
    loading: 'I’m opening your sign-in page.', offline: 'Sign-in needs a connection.', error: 'I could not open your sign-in page.'
  },
  pin: {
    name: 'My PIN', group: 'Arrival', shell: 'App',
    reuse: 'Picture buttons, tutor bubble, confirmation', added: 'Practice keypad with hidden entries and undo',
    first: 'This is a practice PIN, Alex.', done: 'Your practice PIN matches.',
    loading: 'I’m opening the keypad.', offline: 'Only the practice keypad is available offline.', error: 'The practice PIN did not match. You can try again.'
  },
  interests: {
    name: 'My interests', group: 'Arrival', shell: 'App',
    reuse: 'World picker, picture cards, selected state', added: 'None',
    first: 'You have not chosen a world yet.', done: 'Your world is ready.',
    loading: 'I’m opening the pictures of each world.', offline: 'Only the worlds on this device are available.', error: 'I could not open the world pictures.'
  },
  meet: {
    name: 'Meet my tutors', group: 'Arrival', shell: 'App',
    reuse: 'Tutor characters, promise lines, speech bubbles, replay', added: 'None',
    first: 'Your tutors will introduce themselves here.', done: 'You have met your tutors.',
    loading: 'I’m getting the introductions ready.', offline: 'Some introductions need a connection.', error: 'I could not open the tutor introductions.'
  },
  preferences: {
    name: 'How I like to learn', group: 'Arrival', shell: 'App',
    reuse: 'Settings controls, response methods, tutor captions', added: 'Support preview',
    first: 'You can try different ways to learn here.', done: 'Your learning choices are ready.',
    loading: 'I’m opening your learning choices.', offline: 'You can try the choices on this device.', error: 'I could not open your learning choices.'
  },
  discovery: {
    name: 'Discovery Adventure', group: 'Arrival', shell: 'Studio',
    reuse: 'Tutor panel, stage, scene activities, break and help', added: 'None',
    first: 'This is your first scene with me.', done: 'You finished exploring the scenes.',
    loading: 'I’m setting up the next scene.', offline: 'New scenes need a connection.', error: 'I could not open the next scene.'
  },
  entry: {
    name: 'Before the lesson', group: 'Arrival', shell: 'Studio',
    reuse: 'Tutor panel, stage, activity pieces, confirmation', added: 'None',
    first: 'We can try one activity before the lesson.', done: 'You finished the warm-up.',
    loading: 'I’m getting the warm-up ready.', offline: 'The warm-up is offline. Some pictures may be missing.', error: 'I could not open the warm-up.'
  },
  home: {
    name: 'My Studio', group: 'Choice', shell: 'App',
    reuse: 'Greeting, Next up, plan, resume card, tutor row, work shelf', added: 'None',
    first: 'Welcome, Alex. Your first lesson is ready.', done: 'You finished today’s plan. You can rest now.',
    loading: 'I’m opening your Studio.', offline: 'Your Studio may not show recent changes.', error: 'I could not open your Studio.'
  },
  plan: {
    name: 'Today’s plan', group: 'Choice', shell: 'App',
    reuse: 'Picture path, Done, Now and Later labels, lesson cards', added: 'None',
    first: 'There are no lessons on your plan yet.', done: 'You finished every lesson on today’s plan.',
    loading: 'I’m getting today’s plan.', offline: 'Today’s plan may have changed while you were offline.', error: 'I could not open today’s plan.'
  },
  path: {
    name: 'Tutor path', group: 'Choice', shell: 'App',
    reuse: 'Tutor character, picture path, lesson cards, progress labels', added: 'None',
    first: 'You have not started a lesson with this tutor yet.', done: 'You finished this tutor’s path.',
    loading: 'I’m opening this tutor’s lessons.', offline: 'This path may be missing new lessons.', error: 'I could not open this tutor’s path.'
  },
  tutors: {
    name: 'All tutors', group: 'Choice', shell: 'App',
    reuse: 'Tutor characters, subject labels, promise lines, tutor cards', added: 'None',
    first: 'You have not chosen a tutor yet.', done: 'You finished today’s lessons with your tutors.',
    loading: 'I’m finding your tutors.', offline: 'Only tutors on this device are available.', error: 'I could not open your tutor list.'
  },
  lesson: {
    name: 'Studio lesson', group: 'Learning', shell: 'Studio',
    reuse: 'Six-step path, tutor panel, stage, support ladder, action bar', added: 'None',
    first: 'This is your first step in this lesson.', done: 'You finished this lesson.',
    loading: 'I’m getting the lesson ready.', offline: 'Some lesson materials need a connection.', error: 'I could not open this lesson.'
  },
  recall: {
    name: 'Review check', group: 'Learning', shell: 'Studio',
    reuse: 'Tutor bubble, stage, activity pieces, support ladder', added: 'None',
    first: 'There is no earlier work to revisit yet.', done: 'You finished today’s review.',
    loading: 'I’m opening an earlier activity.', offline: 'Some earlier work is unavailable offline.', error: 'I could not open the earlier activity.'
  },
  homework: {
    name: 'Bring my homework', group: 'Learning', shell: 'App',
    reuse: 'Card, text box, picture buttons, confirmation', added: 'Photo picker and problem preview',
    first: 'You can use a photo or type your problem.', done: 'Your problem is ready to work on.',
    loading: 'I’m opening your problem.', offline: 'A photo or typed problem can stay on this device.', error: 'I could not open your problem.'
  },
  helpwork: {
    name: 'Homework help', group: 'Learning', shell: 'Studio',
    reuse: 'Tutor panel, stage, support ladder, activity pieces', added: 'None',
    first: 'You choose the first step. I can give clues.', done: 'You finished working through your problem.',
    loading: 'I’m getting a clue ready.', offline: 'New homework clues may need a connection.', error: 'I could not open the next clue.'
  },
  classwork: {
    name: 'Classwork from my teacher', group: 'Learning', shell: 'Studio',
    reuse: 'Tutor panel, stage, activity pieces, confirmation', added: 'From my teacher label',
    first: 'Your teacher has no classwork here yet.', done: 'You finished this class activity.',
    loading: 'I’m opening your teacher’s activity.', offline: 'New classwork needs a connection.', error: 'I could not open your teacher’s activity.'
  },
  quiz: {
    name: 'Quiz from my teacher', group: 'Learning', shell: 'Studio',
    reuse: 'From my teacher label, tutor panel, stage, confirmation', added: 'None',
    first: 'Your teacher has no quiz here yet.', done: 'You finished your teacher’s quiz.',
    loading: 'I’m opening your teacher’s quiz.', offline: 'This quiz may need a connection.', error: 'I could not open this quiz.'
  },
  projects: {
    name: 'Projects', group: 'Learning', shell: 'App',
    reuse: 'Picture cards, resume card, work shelf', added: 'None',
    first: 'You have not started a project yet.', done: 'All your current projects are finished.',
    loading: 'I’m opening your projects.', offline: 'New project ideas may be unavailable.', error: 'I could not open your projects.'
  },
  project: {
    name: 'Project workspace', group: 'Learning', shell: 'Studio',
    reuse: 'Tutor panel, stage, Builder, text box, resume card', added: 'Open canvas with a draft indicator',
    first: 'This is a blank space for your idea.', done: 'Your project is finished.',
    loading: 'I’m opening your workspace.', offline: 'Other devices may not show your recent edits.', error: 'I could not open this workspace.'
  },
  echo: {
    name: 'Practice with Echo', group: 'Learning', shell: 'Studio',
    reuse: 'Tutor panel, replay, Builder, voice input, Talk board', added: 'None',
    first: 'You can use sounds or symbols with Echo.', done: 'You finished practicing with Echo.',
    loading: 'I’m getting the sound and symbols ready.', offline: 'Some sounds may be unavailable. Symbols are another choice.', error: 'I could not open Echo’s activity.'
  },
  complete: {
    name: 'Lesson complete', group: 'Afterwards', shell: 'Studio',
    reuse: 'Completed path, pleased tutor, work preview, primary button', added: 'None',
    first: 'Your first finished activity will appear here.', done: 'You finished the lesson. Your work is ready to view.',
    loading: 'I’m preparing a picture of your work.', offline: 'Your finished work may only appear on this device.', error: 'I could not open the picture of your work.'
  },
  work: {
    name: 'My work', group: 'Afterwards', shell: 'App',
    reuse: 'Work shelf, picture cards, tutor labels, empty state', added: 'None',
    first: 'Your shelf is empty. Finished work goes here.', done: 'You can see what you made today.',
    loading: 'I’m opening your shelf.', offline: 'This shelf may be missing work from other devices.', error: 'I could not open your shelf.'
  },
  artifact: {
    name: 'What I made', group: 'Afterwards', shell: 'App',
    reuse: 'Work preview, tutor label, text and picture buttons', added: 'Download action',
    first: 'You have no finished work to open yet.', done: 'This piece is ready to download.',
    loading: 'I’m preparing your work for viewing.', offline: 'Only local copies are available offline.', error: 'I could not open this piece of work.'
  },
  recognition: {
    name: 'My collection', group: 'Afterwards', shell: 'App',
    reuse: 'Work shelf, pictures, recognition messages, Builder', added: 'Effort keepsake',
    first: 'You collect pieces here when you try an activity.', done: 'Your collection shows the work you tried.',
    loading: 'I’m opening your collection.', offline: 'Your collection may not show recent additions.', error: 'I could not open your collection.'
  },
  calm: {
    name: 'Calm corner', group: 'Wellbeing', shell: 'Both',
    reuse: 'Calm palette, quiet panel, picture buttons, replay', added: 'None',
    first: 'This is a quiet place to rest.', done: 'You can stay here or go back.',
    loading: 'I’m opening the quiet space.', offline: 'You can rest here without a connection.', error: 'I could not open the calm tools. You can rest here.'
  },
  adult: {
    name: 'Get my adult', group: 'Wellbeing', shell: 'Both',
    reuse: 'Help card, hand symbol, spoken request, return button', added: 'Request status and local help card',
    first: 'You can show this message to an adult nearby.', done: 'This practice request is finished. No message was sent.',
    loading: 'I’m opening the help message.', offline: 'You’re offline. You can show this screen to an adult.', error: 'I could not reach an adult. You can show this screen.'
  },
  break: {
    name: 'Take a break', group: 'Wellbeing', shell: 'Both',
    reuse: 'Break control, quiet panel, resume action, support controls', added: 'None',
    first: 'You can pause whenever you need a break.', done: 'You can return when you feel ready.',
    loading: 'I’m opening the break screen.', offline: 'You can take a break offline.', error: 'I could not open the break tools. You can still rest.'
  },
  idle: {
    name: 'Are you OK?', group: 'Wellbeing', shell: 'Both',
    reuse: 'Tutor bubble, picture buttons, break and help controls', added: 'None',
    first: 'I’m here if you need help.', done: 'I heard your choice.',
    loading: 'I’m opening the check-in.', offline: 'You can pause or ask someone nearby for help.', error: 'I could not open the check-in.'
  },
  saved: {
    name: 'Ended early', group: 'Wellbeing', shell: 'App',
    reuse: 'Resume card, work preview, home action', added: 'None',
    first: 'There is no paused lesson yet.', done: 'You stopped early. Your lesson is paused.',
    loading: 'I’m checking where you stopped.', offline: 'Your stopping point may only appear on this device.', error: 'I could not find your stopping point.'
  },
  settings: {
    name: 'My supports', group: 'Wellbeing', shell: 'Both',
    reuse: 'Settings dialog, support preview, response methods, confirmation', added: 'Speech speed and readable font controls',
    first: 'You can try each setting before you choose.', done: 'Your support choices are ready.',
    loading: 'I’m opening your support choices.', offline: 'These settings apply on this device.', error: 'I could not open your settings.'
  },
  board: {
    name: 'Talk board', group: 'Wellbeing', shell: 'Both',
    reuse: 'Symbol pairs, Back and More controls, message preview, replay', added: 'None',
    first: 'You can use a picture to tell me something.', done: 'Your message is ready to show.',
    loading: 'I’m opening the symbols.', offline: 'You can show a symbol without sound.', error: 'I could not open the symbol board.'
  },
  exit: {
    name: 'Leave My Studio', group: 'Leaving', shell: 'App',
    reuse: 'Confirmation, picture buttons, return action', added: 'None',
    first: 'You can stay here or leave My Studio.', done: 'You have finished here for today.',
    loading: 'I’m checking your session.', offline: 'You’re offline. Recent work may only be on this device.', error: 'I could not close My Studio.'
  },
  handback: {
    name: 'Back to my adult', group: 'Leaving', shell: 'App',
    reuse: 'Tutor bubble, picture card, adult handoff action', added: 'Hand-back screen with learner details hidden',
    first: 'Your adult can take the device from here.', done: 'Your time in My Studio is over.',
    loading: 'I’m opening the hand-back screen.', offline: 'Your adult may need a connection to continue.', error: 'I could not open the adult screen.'
  }
};
