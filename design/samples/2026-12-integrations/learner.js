/* Offline lesson introduction. Provenance is independent of the activity.
   The examples never submit an answer, make a record or contact a school. */
(() => {
  const poses = {
    regular: "../2026-12-clean/cloud-coach/presenting.svg",
    quiet: "../2026-12-clean/cloud-coach/quiet.svg",
    teen: "../2026-12-clean/cloud-coach/teen.svg"
  };
  const icons = {
    school: '<path d="M2 9 12 3l10 6M4 8v13h16V8M9 21v-7h6v7"/><circle cx="12" cy="9" r="1"/>',
    book: '<path d="M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1Zm0 0v14"/>',
    steps: '<path d="M2 20h6v-5h6v-5h6V5M14 5h6v6"/>',
    sound: '<path d="M3 9h4l5-5v16l-5-5H3Zm13-1q4 4 0 8m3-11q7 7 0 14"/>',
    help: '<circle cx="12" cy="12" r="10"/><path d="M9 9a3 3 0 1 1 4 2.8Q12 12 12 14m0 3v.1"/>',
    close: '<path d="m6 6 12 12M6 18 18 6"/>',
    pause: '<path d="M8 5v14M16 5v14" stroke-width="4"/>',
    person: '<circle cx="12" cy="6" r="4"/><path d="M4 22v-3a8 7 0 0 1 16 0v3"/>',
    replay: '<path d="M3 4v6h6M3 10a9 9 0 1 1 2 8"/>',
    hint: '<path d="M10 21h4m-5-4c0-4-3.5-3.5-3.5-9a6.5 6.5 0 0 1 13 0c0 5.5-3.5 5-3.5 9Z"/>'
  };
  const icon = name => '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[name] + '</svg>';
  const reasons = {
    confirmed: {
      symbol: "school", short: "From my class", cue: "From your class plan",
      voice: "This is for your class. Your class is comparing fractions.",
      detail: "Dana M. chose comparing fractions for Class 5B. This lesson helps you practice that skill."
    },
    bridge: {
      symbol: "steps", short: "Get ready for class", cue: "Getting ready for your class topic",
      voice: "This helps you get ready for your class. Let’s look at equal parts.",
      detail: "Dana M. chose comparing fractions for Class 5B. First, explore how a number line splits into equal parts."
    },
    practice: {
      symbol: "book", short: "Math practice", cue: "Math practice",
      voice: "This is math practice. Let’s compare fractions.",
      detail: "This lesson is part of your math practice. A number line can help you see the size of a fraction."
    }
  };

  function selector(key, label, options) {
    return '<label>' + label + '<select id="lesson-' + key + '">' +
      options.map(([value, title]) => '<option value="' + value + '">' + title + '</option>').join("") +
      '</select></label>';
  }

  window.learnerSample = function (root) {
    const preview = document.createElement("div");
    preview.className = "lesson-demo";
    preview.lang = "en";
    preview.dir = "ltr";
    preview.innerHTML = `
      <section class="lesson-controls" aria-label="Sample settings">
        ${selector("source", "Lesson source", [["confirmed", "Class plan"], ["bridge", "Class prep"], ["practice", "Practice"]])}
        ${selector("reading", "Reading support", [["grade", "Grade level"], ["short", "Short text"], ["symbols", "Symbols"], ["none", "No reading"]])}
        ${selector("grade", "Grade", [["g35", "Grades 3–5"], ["prek2", "Pre-K–2"], ["g68", "Grades 6–8"], ["g912", "Grades 9–12"]])}
        ${selector("style", "Presentation", [["standard", "Standard"], ["quiet", "Low stimulation"], ["cvi", "CVI focus"]])}
      </section>
      <section class="lesson-stage" aria-label="Lesson sample"></section>
      <dialog class="lesson-dialog" aria-labelledby="lesson-title"></dialog>`;
    root.replaceChildren(preview);
    const stage = preview.querySelector(".lesson-stage");
    const dialog = preview.querySelector("dialog");
    const setting = id => preview.querySelector("#lesson-" + id).value;
    let utterance = null;
    let selected = 1;
    let cviLesson = false;
    const controls = (key, title, symbol) => `<button type="button" data-lesson="${key}" aria-label="${title}">${icon(symbol)}<span>${title}</span></button>`;
    const voiceLine = () => `${reasons[setting("source")].voice} ${setting("source") === "bridge" ? "Trace the four equal spaces from zero to one." : "Explore one fourth and three fourths on the number line."}`;
    function silence() {
      if (utterance) { utterance.onerror = null; utterance.onend = null; speechSynthesis.cancel(); utterance = null; }
    }
    function speak(copy) {
      const status = (dialog.open ? dialog : stage).querySelector(".lesson-live");
      const alreadyShown = dialog.open && dialog.dataset.words === copy;
      const unavailable = () => {
        status.textContent = "Audio unavailable. Your adult can read this aloud." + (alreadyShown ? "" : " " + copy);
      };
      silence();
      // Only on-device speech. Never use a remote voice for this offline sample.
      const voice = window.speechSynthesis?.getVoices().find(v => v.localService && /^en\b/i.test(v.lang));
      if (!voice) return unavailable();
      utterance = new SpeechSynthesisUtterance(copy);
      utterance.voice = voice;
      utterance.lang = voice.lang;
      utterance.rate = 0.88;
      utterance.onerror = unavailable;
      utterance.onend = () => { utterance = null; };
      status.textContent = alreadyShown ? "" : copy;
      speechSynthesis.speak(utterance);
    }

    function showPanel(action) {
      silence();
      const reason = reasons[setting("source")];
      const independent = setting("source") === "practice";
      const concise = setting("reading") !== "grade" || setting("grade") === "prek2";
      let title, copy, more = "";
      if (action === "why") {
        title = "Why this lesson?";
        copy = concise ? reason.voice : reason.detail;
        if (concise) more = icon(reason.symbol);
        if (!independent && !concise) more = '<div class="lesson-origin"><strong>Fractions on a number line</strong><p>From Google Classroom · Class 5B</p><p>Cedar Grove School</p></div>';
      } else if (action === "help") {
        title = "Cloud Coach";
        copy = "What would help?";
        more = '<div class="lesson-actions">' +
          controls("say", "Read it to me", "sound") + controls("show", "Show me again", "replay") +
          controls("hint", "Hint", "hint") + controls("pause", "Break", "pause") +
          controls("adult", "Get my adult", "person") + '</div>';
      } else {
        [title, copy] = {
          show: ["Look at the line", "Start at zero. Move to the right, one space at a time. Each space is one fourth."],
          hint: ["Hint", "Think about how far each mark is from zero."],
          pause: ["Take a break", "Come back when you feel ready."],
          adult: ["Can you help me?", "Show this message to an adult near you. I’d like help with the number line."]
        }[action];
      }
      dialog.innerHTML = `<div class="lesson-sheet"><h2 id="lesson-title">${title}</h2><p>${copy}</p>${more}
        <p class="lesson-live" role="status"></p>
        <div class="lesson-actions">${action === "help" ? "" : controls("audio", "Listen", "sound")}
        ${controls("close", "Back to lesson", "close")}</div></div>`;
      dialog.dataset.words = copy;
      if (!dialog.open) dialog.showModal();
      dialog.querySelector("button").focus({preventScroll:true});
      dialog.scrollTop = 0;
      if (action !== "help" && setting("reading") === "none") speak(copy);
    }

    function draw() {
      const src = setting("source"), style = setting("style"), grade = setting("grade"), reading = setting("reading");
      const reason = reasons[src], quiet = style !== "standard", cvi = style === "cvi";
      const teen = grade === "g912" || grade === "g68";
      const pose = quiet ? poses.quiet : teen ? poses.teen : poses.regular;
      const bridge = src === "bridge";
      const title = bridge ? "Equal parts" : "Comparing fractions";
      const noReading = reading === "none";
      const short = reading !== "grade" || grade === "prek2";
      const cue = short ? reason.short : reason.cue;
      const prompt = cvi ? "Try the other mark." : short ? "Pick a fraction." : bridge ? "Trace four equal spaces from 0 to 1." : "Choose a fraction to see it on the line.";
      preview.dataset.grade = grade;
      preview.dataset.reading = reading;
      preview.dataset.style = style;
      const origin = `<button class="lesson-cue" type="button" data-lesson="why" aria-haspopup="dialog" aria-label="${cue}. Why this lesson?">
        ${icon(reason.symbol)}<span>${cue}</span>${icon(noReading ? "sound" : "help")}</button>`;
      const line = `<div class="lesson-number" role="img" aria-label="A number line with four equal spaces from zero to one.">
        <span class="lesson-end">0</span><span class="lesson-track">${[0,1,2,3,4].map((i) => `<i data-tick="${i}"></i>`).join("")}</span><span class="lesson-end">1</span></div>`;
      const options = `<div class="lesson-picks" role="group" aria-label="Explore fractions">${[1,3].map(i =>
        `<button type="button" data-lesson="mark" data-mark="${i}" aria-label="${i === 1 ? "One fourth" : "Three fourths"}"><strong>${i === 1 ? "¼" : "¾"}</strong><span class="lesson-strip" aria-hidden="true">${[0,1,2,3].map(j=>j < i ? "<i></i>" : "<b></b>").join("")}</span></button>`
      ).join("")}</div>`;
      const tools = `<div class="lesson-actions">${controls("say", "Read it to me", "sound")}${controls("help", "Cloud Coach", "help")}</div>`;
      stage.innerHTML = `
        <div class="lesson-top">
          <div class="lesson-subject">Math <span aria-hidden="true">·</span> Fractions</div>
          ${cvi && cviLesson ? controls("source", "Lesson source", reason.symbol) : cvi ? "" : origin}
        </div>
        ${cvi && !cviLesson ? `<h1 class="lesson-isolate">${origin}</h1>
          <div class="lesson-actions">${controls("say", "Listen", "sound")}${controls("begin", "Show lesson", "book")}</div>`
        : `<div class="lesson-intro">
          ${cvi || noReading ? "" : `<img src="${pose}" alt="Cloud Coach">`}
          <div><h1>${title}</h1><p>${prompt}</p></div>
        </div><div class="lesson-math">${line}${cvi ? "" : options}</div>
        ${cvi ? `<div class="lesson-actions">${controls("next", "Other mark", "replay")}${controls("help", "Cloud Coach", "help")}</div>` : tools}`}
        <p class="lesson-live" role="status"></p>`;
      placeMark();
    }

    function placeMark() {
      stage.querySelectorAll("[data-mark]").forEach(b => b.setAttribute("aria-pressed", Number(b.dataset.mark) === selected));
      stage.querySelectorAll("[data-tick]").forEach(t => t.classList.toggle("lesson-point", Number(t.dataset.tick) === selected));
      const line = stage.querySelector(".lesson-number");
      if (line) line.setAttribute("aria-label", "Zero to one in fourths. " + (selected === 1 ? "One fourth" : "Three fourths") + " is marked.");
    }
    preview.addEventListener("change", () => { silence(); cviLesson = false; draw(); });
    dialog.addEventListener("close", silence);
    preview.addEventListener("click", e => {
      const button = e.target.closest("[data-lesson]");
      if (!button) return;
      const action = button.dataset.lesson;
      if (action === "close") dialog.close();
      else if (action === "audio") speak(dialog.dataset.words);
      else if (action === "say") speak(voiceLine());
      else if (action === "mark" || action === "next") {
        silence();
        selected = action === "mark" ? Number(button.dataset.mark) : (selected === 1 ? 3 : 1);
        placeMark();
        const words = selected === 1 ? "One fourth." : "Three fourths.";
        if (setting("reading") === "none") speak(words);
        else stage.querySelector(".lesson-live").textContent = words;
      } else if (action === "begin" || action === "source") {
        silence(); cviLesson = action === "begin"; draw();
        stage.querySelector("button").focus();
      } else showPanel(action);
    });
    draw();
    return silence;
  };
})();
