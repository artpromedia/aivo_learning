/**
 * Postmark delivery-events report — runs INSIDE the comms-svc pod (which
 * holds POSTMARK_API_TOKEN) and prints the provider's own post-acceptance
 * truth: per-message status and the delivery/bounce events, including the
 * receiving server's SMTP response. This is the layer the outbox cannot see —
 * a row can be `sent` (Postmark accepted) while the receiver later junks or
 * rejects the message for SPF/DKIM/DMARC reasons.
 *
 * EVENTS_FILTER_EMAIL optionally narrows to one recipient. Addresses are
 * masked in output; the token is read from env and never printed.
 */
const token = (process.env.POSTMARK_API_TOKEN ?? "").trim();
const sendgridKey = (process.env.SENDGRID_API_KEY ?? "").trim();
const primary =
  (process.env.EMAIL_PROVIDER_PRIMARY ?? "postmark").trim().toLowerCase() ===
  "sendgrid"
    ? "sendgrid"
    : "postmark";
const { createHash } = await import("node:crypto");
const fp8 = (secret) =>
  createHash("sha256").update(secret).digest("hex").slice(0, 8);

// Which senders does THIS pod hold credentials for, and who goes first?
// Outbox rows record who accepted them: a bare provider_message_id is a
// Postmark MessageID, a "sendgrid:" prefix means SendGrid accepted it — and
// sendgrid-accepted mail will NOT appear in the Postmark listings below.
console.log(`== configured senders (primary=${primary}) ==`);
console.log(
  `  postmark: ${token ? `configured tokenFingerprint=${fp8(token)}` : "NOT configured"}`,
);
console.log(
  `  sendgrid: ${sendgridKey ? `configured keyFingerprint=${fp8(sendgridKey)}` : "NOT configured"}`,
);
if (sendgridKey) {
  try {
    const res = await fetch("https://api.sendgrid.com/v3/scopes", {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${sendgridKey}`,
      },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      console.log(
        `  sendgrid credential probe: HTTP ${res.status} — key is NOT usable`,
      );
    } else {
      const scopes = (await res.json())?.scopes ?? [];
      console.log(
        `  sendgrid credential probe: OK, mail.send scope ${scopes.includes("mail.send") ? "present" : "MISSING — key cannot send mail"}`,
      );
    }
  } catch (err) {
    console.log(`  sendgrid credential probe failed: ${err?.message ?? err}`);
  }
}

if (!token) {
  console.log(
    "\nPOSTMARK_API_TOKEN is not set in this pod - skipping the Postmark delivery-event queries.",
  );
  process.exit(0);
}
const filter = (process.env.EVENTS_FILTER_EMAIL ?? "").trim();
const mask = (e) =>
  typeof e === "string" && e.includes("@")
    ? `${e.slice(0, 2)}***@${e.split("@").pop()}`
    : String(e);
const api = async (path) => {
  const res = await fetch(`https://api.postmarkapp.com${path}`, {
    headers: { Accept: "application/json", "X-Postmark-Server-Token": token },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok)
    throw new Error(
      `Postmark API ${path.split("?")[0]} returned HTTP ${res.status}`,
    );
  return res.json();
};

try {
  // WHICH server is this pod actually talking to? A valid token can belong to
  // a different Postmark server than the one the operator verified the
  // sending domain on — or to a Sandbox-type server that accepts mail with
  // MessageIDs but never delivers. Print the identity so that mismatch is
  // impossible to miss. The token itself is never printed; the fingerprint
  // lets operators compare pods without revealing it.
  const server = await api("/server");
  console.log(
    `\n== Postmark server identity (pod ${process.env.HOSTNAME ?? "?"}) ==`,
  );
  console.log(
    `  name="${server.Name}" id=${server.ID} deliveryType=${server.DeliveryType ?? "?"} tokenFingerprint=${fp8(token)}`,
  );
  if (String(server.DeliveryType).toLowerCase() === "sandbox") {
    console.log(
      "  !! SANDBOX server: it accepts messages and issues MessageIDs but NEVER delivers real mail.",
    );
  }

  const unfiltered = await api(`/messages/outbound?count=8&offset=0`);
  console.log(
    `\n== latest outbound messages on THIS server, any recipient (${unfiltered.TotalCount ?? 0} total) ==`,
  );
  if ((unfiltered.Messages ?? []).length === 0)
    console.log("  (none — this server has never sent anything)");
  for (const m of (unfiltered.Messages ?? []).slice(0, 8)) {
    const to = (m.Recipients ?? []).map(mask).join(",");
    console.log(
      `  ${m.ReceivedAt} to=${to} status=${m.Status} subject="${(m.Subject ?? "").slice(0, 60)}"`,
    );
  }

  const q = filter ? `&recipient=${encodeURIComponent(filter)}` : "";
  const list = await api(`/messages/outbound?count=8&offset=0${q}`);
  const messages = list.Messages ?? [];
  console.log(
    `\n== latest outbound messages${filter ? ` to ${mask(filter)}` : ""} (${list.TotalCount ?? messages.length} total) ==`,
  );
  if (messages.length === 0) console.log("  (none found)");
  for (const m of messages.slice(0, 8)) {
    const to = (m.Recipients ?? []).map(mask).join(",");
    console.log(
      `  ${m.ReceivedAt} to=${to} status=${m.Status} subject="${(m.Subject ?? "").slice(0, 60)}"`,
    );
  }
  console.log("\n== per-message delivery events (newest 5) ==");
  for (const m of messages.slice(0, 5)) {
    const d = await api(`/messages/outbound/${m.MessageID}/details`);
    const to = (m.Recipients ?? []).map(mask).join(",");
    console.log(`  ${m.ReceivedAt} to=${to} status=${d.Status}`);
    for (const ev of d.MessageEvents ?? []) {
      const det = ev.Details ?? {};
      const note = det.DeliveryMessage || det.Summary || det.BounceID || "";
      console.log(
        `    - ${ev.Type} @ ${ev.ReceivedAt}${det.DestinationServer ? ` via ${det.DestinationServer}` : ""}${note ? `: ${String(note).slice(0, 300)}` : ""}`,
      );
    }
    if ((d.MessageEvents ?? []).length === 0)
      console.log(
        "    - (no events yet - still in transit or provider has not recorded delivery)",
      );
  }
  const sup = await api(`/message-streams/outbound/suppressions/dump`);
  const suppressions = sup.Suppressions ?? [];
  console.log(
    `\n== suppressions on the outbound stream: ${suppressions.length} ==`,
  );
  for (const s of suppressions.slice(0, 10)) {
    console.log(
      `  ${mask(s.EmailAddress)} reason=${s.SuppressionReason} origin=${s.Origin} created=${s.CreatedAt}`,
    );
  }
} catch (err) {
  console.log(`provider-events query failed: ${err?.message ?? err}`);
}
