/** Speech-free and emerging-symbolic practice for CCSS K.OA.A.5. */
const activityPrefix = "math-k-ccss-math-k-oa-a-5-";

// Each part keeps a worked example, guided and independent practice, a
// check, a second model, a new setting and a final evidence opportunity.
// The examples answer an operation within five. They do not time recall.
const forms = {
  p1: {
    instruction: { operation: ["+", 2, 1], prompt: "Two and one make three.", model: true },
    guided: { operation: ["+", 1, 2], prompt: "One plus two. Choose the total.", choices: [2, 3] },
    independent: { operation: ["+", 1, 4], prompt: "One plus four. Find the total.", choices: [5, 4] },
    match: { operation: ["+", 0, 2], prompt: "Zero plus two. Match its total.", choices: [3, 2] },
    check: { operation: ["+", 2, 2], prompt: "Two plus two. Choose the total.", choices: [2, 4] },
    reteach: { operation: ["+", 3, 0], prompt: "Three stays three when we add zero.", model: true },
    transfer: { operation: ["+", 2, 3], prompt: "Two round counters, three square. How many altogether?", choices: [4, 5] },
    show: { operation: ["+", 1, 1], prompt: "One plus one. Find the total.", choices: [2, 1] },
  },
  p2: {
    instruction: { operation: ["−", 4, 1], prompt: "Four take away one leaves three.", model: true },
    guided: { operation: ["−", 5, 2], prompt: "Five take away two. How many stay?", choices: [4, 3] },
    independent: { operation: ["−", 4, 2], prompt: "Four take away two. Choose how many stay.", choices: [2, 3] },
    match: { operation: ["−", 2, 1], prompt: "Two take away one. Match how many stay.", choices: [1, 0] },
    check: { operation: ["−", 3, 3], prompt: "Three take away three. How many stay?", choices: [2, 0] },
    reteach: { operation: ["−", 5, 0], prompt: "Take none away. All five stay.", model: true },
    transfer: { operation: ["−", 5, 1], prompt: "Five counters. Move one off. How many stay?", choices: [5, 4] },
    show: { operation: ["−", 3, 1], prompt: "Three take away one. Choose how many stay.", choices: [2, 3] },
  },
  p3: {
    instruction: { operation: ["+", 2, 3], prompt: "Two plus three fills the five-frame.", model: true },
    guided: { operation: ["−", 5, 3], prompt: "Five take away three. How many stay?", choices: [3, 2] },
    independent: { operation: ["+", 3, 1], prompt: "Three plus one. Choose the total.", choices: [3, 4] },
    match: { operation: ["−", 4, 3], prompt: "Four take away three. Match how many stay.", choices: [1, 0] },
    check: { operation: ["+", 0, 5], prompt: "Zero plus five. Find the total.", choices: [0, 5] },
    reteach: { operation: ["−", 4, 4], prompt: "Move all four away. The frame is empty.", model: true },
    transfer: { operation: ["+", 2, 1], prompt: "Two counters in the tray. Add one. How many?", choices: [3, 2] },
    show: { operation: ["−", 5, 4], prompt: "Five take away four. Choose how many stay.", choices: [4, 1] },
  },
};

function outcome([sign, first, second]) {
  return sign === "+" ? first + second : first - second;
}

function frameSvg([sign, first, second], model) {
  const total = outcome([sign, first, second]);
  const occupied = sign === "+" ? total : first;
  const cards = Array.from({ length: 5 }, (_, i) => {
    const x = 10 + 38 * i;
    const mark = i >= occupied ? "" : sign === "+" && i >= first
      ? `<rect x="${x + 7}" y="45" width="20" height="20" fill="#175a87"/>`
      : `<circle cx="${x + 17}" cy="55" r="10" fill="#922b27"/>`;
    const crossed = sign === "−" && i >= total && i < first
      ? `<path d="M${x + 7} 45l20 20m0-20-20 20" stroke="#fff" stroke-width="3"/>`
      : "";
    return `<rect x="${x}" y="39" width="34" height="32" rx="3" fill="#fff" stroke="#333"/>${mark}${crossed}`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 206 81"><rect width="206" height="81" fill="#fff"/><text x="103" y="27" text-anchor="middle" font-family="sans-serif" font-size="23" fill="#192723">${first} ${sign} ${second} = ${model ? total : "?"}</text>${cards}</svg>`;
}

function earlyRoutine([sign, first, second], model) {
  const adding = sign === "+";
  const action = second === 0 ? "The tray can stay the same." : adding ? "Add more?" : "Move some away?";
  const request = second === 0 ? "Invite a signal to leave the counters where they are." : "Invite a signal to begin.";
  const instruction = adding
    ? `Put ${first} large counters in a tray and ${second} beside it for the partner to add. ${request}`
    : `Put ${first} large counters in a tray. Prepare to move ${second} into a second tray. ${request}`;
  return {
    prompt: model ? "Ready to try together?" : action,
    type: "narration",
    choices: [],
    assetRefs: [],
    responseMode: "manipulation",
    responseModes: ["manipulation", "gesture", "pointing", "eye_gaze", "switch_scan"],
    supports: [
      instruction,
      "Offer a pause or pass. Wait for a reach, gaze, gesture or switch signal before moving any counter. Model the action once if invited, then offer another turn and fade the model.",
    ],
    scoring: "observational",
    evidenceClaim: {
      demand: "unscored_expression",
      note: `Record the learner’s signal or action and the support they needed to ${adding ? "join" : "separate"} groups of counters. Participation does not establish accuracy or fact fluency.`,
    },
  };
}

export function mathKindergartenVariants(activityId) {
  if (!activityId.startsWith(activityPrefix)) return null;
  const [part, phase] = activityId.slice(activityPrefix.length).split("-");
  const form = forms[part]?.[phase];
  if (!form) throw new Error(`Missing adapted kindergarten math form for ${activityId}`);
  const { operation, model = false } = form;
  const [sign, first, second] = operation;
  const answer = outcome(operation);
  const picture = `${activityId}-five-frame`;
  if (!model && (form.choices.length !== 2 || new Set(form.choices).size !== 2 || !form.choices.includes(answer))) {
    throw new Error(`Invalid answer cards for ${activityId}`);
  }
  const asset = {
    id: picture,
    kind: "inline_svg",
    src: frameSvg(operation, model),
    alt: `${first} ${sign === "+" ? "plus" : "take away"} ${second}${model ? ` equals ${answer}` : ""}. ${sign === "+" ? "Round counters show the first group and square counters show the added group." : "A cross marks each counter taken away."}`,
  };

  return {
    assets: [asset],
    NON_VERBAL: {
      prompt: form.prompt,
      type: model ? "narration" : "tap",
      choices: model ? [] : form.choices.map((n) => ({ id: `number-${n}`, label: String(n), correct: n === answer })),
      assetRefs: [picture],
      responseMode: "selection",
      responseModes: ["selection", "pointing", "aac_symbol", "eye_gaze", "switch_scan"],
      supports: ["Keep the five-frame visible", "Accept number selection without speech or time pressure"],
      scoring: model ? "observational" : "accuracy",
      evidenceClaim: {
        demand: model ? "unscored_expression" : "recognition",
        note: model
          ? "A worked example showing joining or separating within five. No response is scored."
          : "Selecting the quantity in this pictured operation practices number facts within five. It does not measure unassisted fact recall or fluency.",
      },
    },
    PRE_SYMBOLIC: earlyRoutine(operation, model),
  };
}
