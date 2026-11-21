// Generated from the approved behavior. Scope listeners to this mount.
export function bindPage(root) {
  const controller = new AbortController();
  function listen(target, event, handler) {
    target.addEventListener(event, handler, { signal: controller.signal });
  }
  const menu = root.querySelector(".navbutton");
  const nav = document.getElementById("primary-nav");
  function closeMenu() {
    menu.setAttribute("aria-expanded", "false");
    nav.classList.remove("open");
    nav.querySelectorAll("details[open]").forEach((group) => {
      group.open = false;
    });
  }
  listen(menu, "click", () => {
    const open = nav.classList.toggle("open");
    menu.setAttribute("aria-expanded", String(open));
    if (!open) closeMenu();
  });
  listen(document, "keydown", (event) => {
    const group = nav.querySelector("details[open]");
    if (event.key === "Escape" && group) {
      group.open = false;
      group.querySelector("summary").focus();
      return;
    }
    if (event.key === "Escape" && nav.classList.contains("open")) {
      closeMenu();
      menu.focus();
    }
  });
  listen(window.matchMedia("(min-width: 1101px)"), "change", closeMenu);

  const tabs = [...root.querySelectorAll('[role="tab"]')];
  function selectTab(active) {
    for (const tab of tabs) {
      const selected = tab === active;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      document.getElementById(tab.getAttribute("aria-controls")).hidden =
        !selected;
    }
  }
  tabs.forEach((tab, index) => {
    listen(tab, "click", () => selectTab(tab));
    listen(tab, "keydown", (event) => {
      const nextIndex = {
        ArrowLeft: (index + tabs.length - 1) % tabs.length,
        ArrowRight: (index + 1) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      }[event.key];
      if (nextIndex === undefined) return;
      event.preventDefault();
      selectTab(tabs[nextIndex]);
      tabs[nextIndex].focus();
    });
  });

  const choices = [...root.querySelectorAll("[data-answer]")];
  for (const choice of choices) {
    choice.setAttribute("aria-pressed", "false");
    listen(choice, "click", () => {
      choices.forEach((button) =>
        button.setAttribute("aria-pressed", String(button === choice)),
      );
      root.querySelector(".result").textContent =
        choice.dataset.answer === "a"
          ? "Yes. Three quarters covers more of the same whole. In twelfths, compare 9 parts with 8."
          : "Look at the striped part of each pizza. Which pizza has less missing? Use “Show equal twelfths” to check.";
    });
  }

  function numberMarkup(top, bottom, wholes = 0) {
    const fraction =
      '<span class="stacked"><span>' +
      top +
      "</span><span>" +
      bottom +
      "</span></span>";
    if (!wholes) return fraction;
    return (
      '<span class="whole-num">' + wholes + "</span>" + (top ? fraction : "")
    );
  }

  function renderFraction(card, count) {
    const kind = card.dataset.model;
    const denominator = Number(card.dataset.den);
    const max = Number(card.dataset.max);
    card.dataset.count = String(count);
    card.querySelectorAll("[data-piece]").forEach((piece) => {
      piece
        .querySelector(".piece-art")
        .setAttribute(
          "opacity",
          Number(piece.dataset.piece) <= count ? "1" : "0",
        );
    });
    const wholes = kind === "cake" ? Math.floor(count / denominator) : 0;
    const top = kind === "cake" ? count % denominator : count;
    const number = card.querySelector(".reading-number");
    number.innerHTML = numberMarkup(top, denominator, wholes);
    number.setAttribute(
      "aria-label",
      wholes && top
        ? wholes + " and " + top + " over " + denominator
        : wholes
          ? String(wholes)
          : top + " over " + denominator,
    );
    let description;
    if (kind === "cake") {
      const result =
        (wholes ? wholes + " whole " + (wholes === 1 ? "cake" : "cakes") : "") +
        (wholes && top ? " and " : "") +
        (top
          ? top +
            (wholes ? " more " : " ") +
            (top === 1 ? "quarter" : "quarters")
          : "");
      description =
        count === 0
          ? "All four cakes are outlines. Zero quarters are included."
          : count === 1
            ? "1 quarter is one of the 4 equal pieces in a cake."
            : count + " quarters make " + result + ".";
    } else if (kind === "pizza") {
      description =
        count === denominator
          ? "8 of 8 equal slices make one whole pizza."
          : count +
            " of 8 equal pizza slices " +
            (count === 1 ? "is" : "are") +
            " included.";
    } else {
      description =
        count === 1
          ? "1 of the 3 equal-area parts is shaded."
          : count + " of 3 equal-area parts are shaded.";
    }
    card.querySelector(".model-meaning").textContent = description;
    card.querySelector('[data-delta="-1"]').disabled = count === 0;
    card.querySelector('[data-delta="1"]').disabled = count === max;
  }

  for (const card of root.querySelectorAll("[data-model]")) {
    listen(card, "click", (event) => {
      const button = event.target.closest("[data-delta]");
      if (!button || button.disabled) return;
      const next = Number(card.dataset.count) + Number(button.dataset.delta);
      renderFraction(
        card,
        Math.max(0, Math.min(Number(card.dataset.max), next)),
      );
    });
  }

  const showTwelfths = document.getElementById("show-twelfths");
  if (showTwelfths) {
    listen(showTwelfths, "click", () => {
      const active = showTwelfths.getAttribute("aria-pressed") !== "true";
      showTwelfths.setAttribute("aria-pressed", String(active));
      root.querySelectorAll("[data-compare]").forEach((image) => {
        const key = image.dataset.compare;
        image.src =
          "/family-editorial/fractions/compare-" +
          key +
          (active ? "-twelfths" : "") +
          ".svg";
        image.alt = active
          ? (key === "quarters" ? "9" : "8") +
            " of 12 equal pizza slices included"
          : (key === "quarters" ? "3 of 4" : "2 of 3") +
            " equal pizza slices included";
      });
      root.querySelectorAll(".equiv").forEach((label) => {
        label.hidden = !active;
      });
      root.querySelector(".comp-hint").textContent = active
        ? "Each new slice is one twelfth of the same-size pizza. Three quarters is nine twelfths. Two thirds is eight twelfths."
        : "";
    });
  }

  const headerGroups = [...nav.querySelectorAll("details")];
  for (const group of headerGroups) {
    listen(group, "toggle", () => {
      if (group.open)
        headerGroups
          .filter((other) => other !== group)
          .forEach((other) => {
            other.open = false;
          });
    });
    listen(group, "focusout", (event) => {
      if (event.relatedTarget && !group.contains(event.relatedTarget))
        group.open = false;
    });
  }
  listen(document, "click", (event) => {
    headerGroups
      .filter((group) => !group.contains(event.target))
      .forEach((group) => {
        group.open = false;
      });
    if (
      (!event.target.closest(".sitehead") ||
        event.target.closest("#primary-nav a")) &&
      nav.classList.contains("open")
    )
      closeMenu();
  });

  for (const browser of root.querySelectorAll(".pilot-browser")) {
    const panels = browser.querySelectorAll("[data-case]");
    const files = [...browser.querySelectorAll(".case-file")];
    const viewButtons = [...browser.querySelectorAll("[data-pilot-view]")];
    const caseView = browser.querySelector("#pilot-cases");
    const cohortView = browser.querySelector("#pilot-cohort");
    browser.querySelectorAll("[data-enhanced]").forEach((control) => {
      control.hidden = false;
    });

    function showView(name) {
      caseView.hidden = name !== "cases";
      cohortView.hidden = name !== "cohort";
      viewButtons.forEach((button) =>
        button.setAttribute(
          "aria-pressed",
          String(button.dataset.pilotView === name),
        ),
      );
    }
    function openLinkedCase() {
      const file = files.find((item) => "#" + item.id === location.hash);
      if (file) {
        showView("cases");
        file.open = true;
        file.scrollIntoView({ block: "start" });
      }
    }
    viewButtons.forEach((button) =>
      listen(button, "click", () => showView(button.dataset.pilotView)),
    );
    showView("cases");
    openLinkedCase();
    listen(window, "hashchange", openLinkedCase);
    for (const panel of panels) {
      const buttons = [...panel.querySelectorAll("[data-chart]")];
      buttons.forEach((button) =>
        listen(button, "click", () => {
          buttons.forEach((choice) =>
            choice.setAttribute("aria-pressed", String(choice === button)),
          );
          panel.querySelectorAll("[data-plot]").forEach((plot) => {
            plot.hidden = plot.dataset.plot !== button.dataset.chart;
          });
        }),
      );
    }
  }

  return () => controller.abort();
}
