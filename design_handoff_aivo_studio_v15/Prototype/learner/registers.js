/* A copy-only register. Task materials, progression and evidence rules remain in the lesson. */
function registerLesson(l, age, world) {
  if (age !== 'teen') return l;
  const settings = {
    Trains: ['train ride', 'station', 'A train whistles near Ari.', 'the whistle', 'station signs', 'the benches', 'the train’s color', 'travelers'],
    Ocean: ['boat trip', 'beach', 'A wave crashes near Ari.', 'the waves', 'fish hiding in coral', 'the crabs', 'the boat’s color', 'reef animals'],
    Space: ['space center visit', 'launch site', 'Ari hears a rocket launch.', 'the launch', 'helmets keeping air inside', 'the gloves', 'the rocket’s color', 'space suits'],
    Dinosaurs: ['museum visit', 'museum', 'Ari hears a model dinosaur roar.', 'the roar', 'dinosaur footprints', 'the teeth', 'the museum’s size', 'fossils']
  };
  const context = settings[world] || settings[l.world];
  if (!context) return l;
  const [trip, place, sound, noise, example, evidence, extra, topic] = context;
  const step = (line, prompt, pause, cue, partial, full) =>
    ({line, prompt, hints: [pause, cue, partial, full]});
  let copy;
  if (l.tutor === 'nova') {
    copy = [
      step(`Two people packed one sandwich for the ${trip}.`,
        'Divide it into two equal shares.',
        'Take a moment to compare the cuts.',
        'Look at the width of each section.',
        'A cut through the center makes matching pieces.',
        'One cut gives two halves of equal size.'),
      step('Ari and Kai will each take half.',
        'Move one half to each person.',
        'Check who still needs a share.',
        'Choose a half, then its recipient.',
        'Start with Ari. Who gets the remaining half?',
        'Ari and Kai each have half the sandwich.'),
      step('Four people will split the next sandwich evenly.',
        'Make four equal shares.',
        'Compare the diagrams when you’re ready.',
        'Count the sections between the cuts.',
        'Divide each half into two equal pieces.',
        'The sandwich now has four equal quarters.'),
      step('Each person gets a quarter of the sandwich.',
        'Give everyone an equal share.',
        'Check the shares at your own pace.',
        'Look for anyone who has no share yet.',
        'Give Ari one quarter. Three quarters remain.',
        'All four people now have one quarter each.'),
      step('Zero to one represents the whole sandwich.',
        'Mark one quarter on the line.',
        'Take a moment to inspect the line.',
        'Count the equal spaces from zero to one.',
        'Move one of those four spaces from zero.',
        'The first mark after zero represents one quarter.'),
      step('Kai wants to check whether a share is one fourth.',
        'Explain what makes a share one fourth.',
        'Plan your explanation first.',
        'Include the number of shares and their size.',
        'Begin with the four parts of the whole.',
        'A fourth is one of four equal parts.')
    ];
  } else if (l.tutor === 'sage') {
    // Derive examples from the actual passage so every cited sentence stays exact.
    const [first, main, second] = l.beats[0].config.sentences;
    const start = l.beats[1].config.pieces[1];
    const verb = l.beats[1].config.pieces[2];
    copy = [
      step(`Read the short passage about ${topic}.`,
        'Highlight the main idea.',
        'Read it again if you want.',
        'Find the sentence that covers both examples.',
        `The line about ${example} gives one example.`,
        `The main idea is “${main}”`),
      step('Put the main idea back into a sentence.',
        'Arrange the three phrases.',
        'Review the phrases first.',
        'Find the phrase that names the subject.',
        `Place “${start}” before “${verb}”.`,
        `The sentence reads “${main}”`),
      step('The writer gives two examples to support the main idea.',
        'Highlight both examples.',
        'Read each line at your own pace.',
        'Look for two specific examples.',
        `One example mentions ${example}.`,
        `${first} ${second}`),
      step('One sentence summarizes the passage. Two provide evidence.',
        'Sort each sentence by its purpose.',
        'Consider one sentence at a time.',
        'Ask whether a sentence gives a specific example.',
        `The sentence about ${evidence} belongs under Detail.`,
        `“${main}” The other two are details.`),
      step('Some facts do not support the main idea.',
        'Mark the detail that supports the idea.',
        'Read the main idea first.',
        'Which detail helps explain the main idea?',
        `Does the fact about ${extra} support the idea?`,
        `This detail supports the idea. “${second}”`),
      step('Ari has the examples and needs a short summary.',
        'Summarize the passage in one sentence.',
        'Review the two examples first.',
        'Look for the point both examples support.',
        `Try starting your summary with “${start}”.`,
        `One possible summary is “${main}”`)
    ];
  } else if (l.tutor === 'harmony') {
    copy = [
      step(`${sound} People react differently to sound.`,
        'Suggest how Ari might feel.',
        'Consider the scene at your own pace.',
        'Think about how the sound might affect Ari.',
        'You can choose “Not sure” if you prefer.',
        'Worried is one possibility. Any response is welcome.'),
      step(`The sound at the ${place} bothers Ari. What might help?`,
        'Select an action Ari could try.',
        'Consider what Ari might prefer.',
        `Think about options at the ${place}.`,
        'Ari could reduce the sound or ask for support.',
        'For example, Ari could cover their ears.'),
      step('Ari wants support from someone nearby.',
        'Choose a request Ari could use.',
        'Read each request when you’re ready.',
        'Think about what the other person could do.',
        'Ari might want someone to stay nearby.',
        'Ari could ask, “Stay with me.”'),
      step('Ari can combine two strategies in any order.',
        'Arrange two actions for Ari.',
        'Consider the first action before the next.',
        'Choose one action for each space.',
        'Ari might cover their ears first. What could follow?',
        'Ari could cover their ears, then ask for help.'),
      step(`Imagine hearing ${noise}. You can choose a possible response.`,
        'Select a strategy you might use.',
        'You can imagine a different setting.',
        'What might make that sound easier to manage?',
        'A quieter place might suit you.',
        'Covering your ears is one option. You can choose another.'),
      step('Make a plan that fits your preferences.',
        'Put two strategies in your preferred order.',
        'Decide which action you want to try first.',
        'Use each space for a different strategy.',
        'You could start by covering your ears.',
        'You could cover your ears, then ask for help.')
    ];
  } else return l;
  return {...l, beats: l.beats.map((beat, i) => {
    const {line, prompt, hints} = copy[i];
    return {...beat, line, hints, config: {...beat.config, prompt}};
  })};
}
