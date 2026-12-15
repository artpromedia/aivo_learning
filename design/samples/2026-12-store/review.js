// Artwork is reused verbatim. Only the previous column contains archived page renders.
const stories = [
  ["Lesson", "Learn with", "Cloud Coach", "Ask for a hint as you work through a lesson.", "wave", "Lesson"],
  ["Family progress", "See what your", "child practiced", "Follow progress from one lesson to the next.", "reading", "Family progress"],
  ["Accessibility", "Choose a", "calmer setup", "Hear text read aloud, reduce motion or adjust support.", "quiet", "Learning settings"],
  ["IEP goals", "Follow each", "IEP goal", "Review work samples linked to each goal.", "presenting", "Goal evidence"],
  ["Care team", "Meet your", "care team", "See family, teachers and therapists in one place.", "listening", "Care team"],
  ["Homework help", "Homework help", "step by step", "Ask the AI tutor for a hint on a tricky problem.", "hint", "Homework help"],
  ["Motivation", "Celebrate", "small steps", "Collect stars and badges. Build a streak at your own pace.", "well-done", "Stars and badges"],
  ["Reserved", "", "", "", "", "Reserved"]
];
const mirrored = ["Lesson in Arabic", "تعلّم مع", "المدرّب السحابي", "اطلب تلميحًا وأنت تتقدّم في الدرس.", "wave", "الدرس"];
const graphic = ["Play feature graphic", "Learn with", "Cloud Coach", "", "presenting"];
const formats = {
  iphone: [8, 1290, 2796], android: [8, 1080, 1920], ipad: [6, 2732, 2048],
  tablet: [6, 2560, 1600], feature: [1, 1024, 500], arabic: [1, 1290, 2796]
};
const byId = id => document.getElementById(id);
const mastLogo = document.querySelector("[data-aivo-logo]");
let format = "iphone";
let index = 0;
const story = i => format === "feature" ? graphic : format === "arabic" ? mirrored : stories[i];
const number = n => String(n).padStart(2, "0");

function panel() {
  const [topic, first, accent, detail, pose, label] = story(index);
  const el = document.createElement("article");
  el.className = "frame";
  el.lang = format === "arabic" ? "ar" : "en-US";
  el.dir = el.lang === "ar" ? "rtl" : "ltr";
  const brand = mastLogo.cloneNode();
  brand.className = "brand";
  el.append(brand);
  if (pose) {
    const coach = new Image();
    coach.src = `../2026-12-clean/cloud-coach/${pose}.svg`;
    coach.className = "coach";
    coach.alt = "";
    const text = document.createElement("div");
    text.className = "copy";
    const title = document.createElement("h3");
    const word = document.createElement("span");
    word.textContent = accent;
    title.append(first, word);
    text.append(title);
    if (detail) {
      const line = document.createElement("p");
      line.textContent = detail;
      text.append(line);
    }
    el.append(coach, text);
  } else {
    el.classList.add("hold");
    const hold = document.createElement("p");
    hold.className = "copy";
    hold.textContent = "Held for review";
    el.append(hold);
  }
  if (format !== "feature") {
    const well = document.createElement("div");
    well.className = "well";
    const labelText = document.createElement("strong");
    labelText.textContent = !pose ? "Panel 08" : el.lang === "ar" ? "صورة التطبيق" : "App capture";
    const where = document.createElement("span");
    where.textContent = label;
    well.append(labelText, where);
    el.append(well);
  }
  return el;
}

function show(n) {
  index = n;
  const [count, width, height] = formats[format];
  const single = count === 1;
  const rtl = format === "arabic";
  const graphicOnly = format === "feature";
  const held = n === 7;
  const label = story(n)[0];
  byId("heading").textContent = single ? label : `${number(n + 1)}   ${label}`;
  byId("prev").hidden = byId("next").hidden = single;
  byId("prev").disabled = !n;
  byId("next").disabled = n === count - 1;
  document.querySelectorAll("#topics button").forEach((el, i) => el.setAttribute("aria-pressed", i === index));
  byId("archive").src = previous[rtl ? "iphone" : format][index];
  byId("archive").alt = `Archived ${rtl ? "English iPhone" : format} design, position ${n + 1}`;
  byId("oldLabel").textContent = rtl ? "US English" : "Archived";
  byId("newLabel").textContent = held ? "On hold" : graphicOnly ? "1024 × 500" : rtl ? "RTL draft" : "Draft";
  document.querySelector(".pair").style.setProperty("--ratio", width + " / " + height);
  document.querySelector(".pair").style.setProperty("--scale", width / height);
  byId("canvas").replaceChildren(panel());
  byId("context").textContent = held
    ? "The profile claim was due for review on November 15, 2026. Leave this position empty until the review is current."
    : graphicOnly ? "Proposed Play graphic at 1024 × 500. The artwork uses the approved presenting pose."
    : rtl ? "The first iPhone panel mirrors the reading order and placement. The logo and illustration keep their original orientation."
    : "The white area is reserved for a real screen from the certified build. The previous column follows the original store order.";
}

function selectFormat(name, position = index) {
  format = name;
  document.body.dataset.format = name;
  document.body.classList.toggle("wide", ["tablet", "ipad", "feature"].includes(name));
  document.querySelectorAll("#formats button").forEach(el => el.setAttribute("aria-pressed", el.dataset.format === name));
  const count = formats[name][0];
  byId("topics").replaceChildren();
  for (let i = 0; i < count; i++) {
    const button = document.createElement("button");
    const numeral = document.createElement("span");
    numeral.textContent = number(i + 1);
    button.append(numeral, story(i)[0]);
    button.onclick = () => show(i);
    byId("topics").append(button);
  }
  byId("sequence").textContent = count === 1 ? "Single design" : "Panel order";
  byId("note").textContent = name === "arabic" ? "Layout proof only. Arabic wording needs review." :
    "Gate S1 · Design review. All new captions await product approval and a check against the build.";
  show(position < count ? position : 0);
}

document.querySelectorAll("#formats button").forEach(b => b.onclick = () => selectFormat(b.dataset.format));
byId("prev").onclick = () => show(index - 1);
byId("next").onclick = () => show(index + 1);
byId("mode").onclick = () => {
  const solo = document.body.classList.toggle("solo");
  byId("mode").textContent = solo ? "Compare" : "New only";
  byId("mode").setAttribute("aria-pressed", solo);
};
byId("choices").onclick = () => document.querySelector("dialog").showModal();
document.addEventListener("keydown", event => {
  if (document.querySelector("dialog").open || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key === "ArrowLeft" && index > 0) show(index - 1);
  if (event.key === "ArrowRight" && index < formats[format][0] - 1) show(index + 1);
});
selectFormat("iphone");
