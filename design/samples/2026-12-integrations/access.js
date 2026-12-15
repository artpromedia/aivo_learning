// Static sample. No credentials, camera access, sign-in requests or school messages.
(() => {
  const option = (id, label, options) => `<label>${label}
    <select id="access-${id}">${Object.entries(options).map(([key, text]) =>
      `<option value="${key}">${text}</option>`).join("")}</select></label>`;

  function signIn(view, stage) {
    const audience = view.querySelector("#access-audience");
    const device = view.querySelector("#access-device");
    const state = view.querySelector("#access-state");
    let method = "";

    function render(moveFocus) {
      const adult = audience.value === "adult";
      const young = audience.value === "youngest";
      const google = device.value === "ios" ? "assets/google-ios.png" : "assets/google.png";
      const heading = young ? "Let’s sign in" : adult ? "Sign in" : "Sign in for school";
      const intro = young ? "Have a Clever Badge? Choose Clever. Then choose Badge on Clever’s page."
        : adult ? "Use your email or your school account." : "Choose the account you use at school.";
      const prompts = {
        denied: adult
          ? ["We couldn’t verify your account", "Your school sign-in didn’t allow access. Try again or ask your school office for help."]
          : ["Sign-in didn’t work", "Ask your teacher to help you sign in."],
        mismatch: adult
          ? ["Check your school account", "This account is linked to a different school. Choose the account you use at this school."]
          : ["Try your school account", "Ask your teacher which account to use."],
        missing: adult
          ? ["We couldn’t find a school record", "Ask your school office to check your name on its class list. Then sign in again."]
          : ["We couldn’t find your class", "Ask your teacher to check the class list."],
        retry: ["We couldn’t connect", young ? "Let’s try again." : "Check your connection, then try again."],
        canceled: ["Sign-in stopped", "You can choose how to sign in again."],
        unavailable: ["School sign-in is unavailable", adult
          ? "Ask the school office when it will be ready. If you use email to sign in, you can still choose email."
          : "Ask your teacher for help."],
        email: ["Continue with email", "In the app, enter your email first. Then follow the instructions to verify it. This preview sends no email."],
        clever: ["Next, open Clever", young
          ? "Choose Badge on Clever’s page. Show your badge to the camera there. A teacher can help."
          : "Choose your school in Clever. Follow its sign-in steps. If your school gave you a Clever Badge, choose the badge option there."],
        google: ["Next, open Google", adult
          ? "Choose your school account on Google’s sign-in page. Signing in does not connect Google Classroom."
          : "Choose your school account on Google’s page. Ask your teacher if you need help."]
      };
      const prompt = prompts[method || state.value];
      const email = `<div class="access-email">
        <div class="access-placeholder"><strong>Email address</strong><span>School or personal email</span></div>
        <button type="button" class="access-primary" data-access-method="email">Continue</button></div>`;
      const coach = young ? '<img class="access-coach" src="../2026-12-clean/cloud-coach/wave.svg" alt="">' : "";
      stage.dataset.audience = audience.value;
      stage.innerHTML = `<article class="access-card access-signin">
        ${coach}<h1 tabindex="-1">${prompt ? prompt[0] : heading}</h1>
        <p>${prompt ? prompt[1] : intro}</p>
        ${prompt ? `<div class="access-actions">
          ${!method && adult && state.value === "unavailable" ? email : ""}
          <button type="button" class="access-secondary" data-access-back>${state.value === "retry" ? "Try again" : "Back to sign-in"}</button></div>`
        : `${adult ? email + '<div class="access-divider">School sign-in</div>' : ""}
          <div class="access-providers">
            <button type="button" data-access-method="clever"><img src="assets/clever.svg" alt="Log in with Clever"></button>
            <button type="button" data-access-method="google"><img src="${google}" alt="Sign in with Google"></button>
          </div>
          ${young ? "<p>Need help? Ask your teacher.</p>" : ""}`}
      </article>`;
      if (moveFocus) stage.querySelector("h1").focus();
    }

    view.querySelector(".access-controls").addEventListener("change", () => {
      method = "";
      render(false);
    });
    stage.addEventListener("click", event => {
      const next = event.target.closest("[data-access-method]");
      if (next) method = next.dataset.accessMethod;
      else if (event.target.closest("[data-access-back]")) {
        state.value = "ready";
        method = "";
      } else return;
      render(true);
    });
    render(false);
  }

  function family(view, stage) {
    const source = view.querySelector("#access-source");
    const notice = view.querySelector("#access-notice");
    function render() {
      const roster = source.value === "roster";
      const system = roster ? "Clever" : source.value === "google" ? "Google Classroom" : "Canvas";
      const stopped = notice.value === "stopped";
      const unknown = notice.value === "unavailable";
      const heading = unknown ? "Sharing details unavailable" : roster ? "Sam’s school class list" : "Sam’s schoolwork";
      const lead = unknown ? "We couldn’t check which school systems are connected. Ask the school office about current sharing."
        : stopped ? `Cedar Grove School stopped sharing new ${roster ? "class list updates" : "assignments"} from ${system} on December 11, 2026.`
        : roster ? "Clever shares Sam’s class list with Aivo. No assignments come through Clever."
        : `Cedar Grove School shares math assignments with Aivo through ${system}.`;
      const message = unknown ? "Please tell me which systems share Sam R.’s school information with Aivo and how I can ask the school to stop."
        : stopped ? `Please confirm what information from ${system} is still on file for Sam R. in Class 5B and when it will be removed.`
        : `Please stop sharing Sam R.’s ${roster ? "class list information" : "math assignments"} from ${system} with Aivo for Class 5B. Please confirm when sharing stops and what happens to earlier records.`;
      stage.innerHTML = `<div class="access-family">
        <section class="access-card access-record">
          <p class="access-kicker">Cedar Grove School · Willow Creek Schools</p>
          <h1 tabindex="-1">${heading}</h1><p>${lead}</p>
          ${notice.value === "delayed" ? `<p class="access-message">The school’s last update didn’t arrive. You may see older information until the next update.</p>` : ""}
          ${unknown ? "" : `<dl>
            <div><dt>School system</dt><dd>${system}</dd></div>
            <div><dt>Sharing began</dt><dd>${roster ? "August 31" : "September 8"}, 2026</dd></div>
            <div><dt>Learner</dt><dd>Sam R. · Grade 5</dd></div>
            <div><dt>Class</dt><dd>Math · Class 5B · Dana M.</dd></div>
          </dl>
          <h2>${stopped ? "What happens next" : "What this means for Sam"}</h2>
          <p>${stopped ? "The school office can confirm what happens to earlier records."
            : roster ? "The class list helps Aivo find Sam’s teacher and class. It doesn’t choose a lesson."
            : "Aivo reads assignment titles and descriptions. Dana M. reviews each match. A topic can guide Sam’s lessons only after Dana confirms it."}</p>`}
        </section>
        <section class="access-card access-contact">
          <h2>${stopped ? "Ask about earlier records" : "How to stop sharing"}</h2>
          <p>Contact the Cedar Grove School office through your school’s family portal or call the office. Ask for the person who manages student records.</p>
          <h3>Message for the school</h3>
          <blockquote tabindex="0">${message}</blockquote>
          <button type="button" class="access-primary" data-access-copy>Copy message</button>
          <p class="access-note" role="status">Copying this message won’t send it or change any settings.</p>
        </section>
      </div>`;
      const copy = stage.querySelector("[data-access-copy]");
      copy.addEventListener("click", async () => {
        const text = stage.querySelector("blockquote");
        const status = stage.querySelector('[role="status"]');
        try {
          await navigator.clipboard.writeText(text.textContent);
          status.textContent = "Message copied. Paste it into your school’s family portal to send it.";
        } catch {
          if (!text.isConnected) return;
          text.focus();
          const range = document.createRange();
          range.selectNodeContents(text);
          const selection = window.getSelection();
          selection?.removeAllRanges();
          selection?.addRange(range);
          status.textContent = "We couldn’t copy the message. Select the text above and use Copy on your device.";
        }
      });
    }
    view.querySelector(".access-controls").addEventListener("change", render);
    render();
  }

  window.accessSample = function (root, role) {
    const view = document.createElement("div");
    view.className = "access-sample";
    view.lang = "en";
    view.dir = "ltr";
    const isFamily = role === "family";
    const controls = isFamily ? [
      option("source", "School system", { google: "Google Classroom", canvas: "Canvas", roster: "Clever · Class list" }),
      option("notice", "Notice", { connected: "Sharing", delayed: "Update delayed", stopped: "Sharing stopped", unavailable: "Unavailable" })
    ] : [
      option("audience", "Sign-in for", { adult: "Adults", learner: "Learners", youngest: "Youngest learners" }),
      option("device", "Device", { web: "Web and Android", ios: "iOS" }),
      option("state", "Sign-in state", { ready: "Ready", denied: "Access denied", mismatch: "Wrong school", missing: "No school record", retry: "Connection failed", canceled: "Canceled", unavailable: "Unavailable" })
    ];
    view.innerHTML = `<section class="access-controls" aria-label="Sample settings">
      ${controls.join("")}<p>${isFamily ? "Family preview · December 14, 2026" : "Preview only. No email, camera or account access."}</p>
      </section><div class="access-stage"></div>`;
    root.replaceChildren(view);
    (isFamily ? family : signIn)(view, view.querySelector(".access-stage"));
  };
})();
