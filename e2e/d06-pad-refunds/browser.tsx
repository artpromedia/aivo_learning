import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import { PadDepositsPanel } from "../../apps/web/src/components/parent/PadDepositsPanel";
import { ToastProvider } from "../../apps/web/src/components/primitives/Toast";
import { PadWaitlistClient } from "../../apps/platform-admin/src/app/platform/pad-waitlist/PadWaitlistClient";
import parentMessages from "../../apps/web/messages/en.json";
import adminMessages from "../../apps/platform-admin/messages/en.json";
declare const __SURFACE__: string;
// The isolated bundle has no next/font loader. Use explicit system fallbacks,
// with the production default workspace theme and token/CSS layers intact.
document.documentElement.dataset.workspaceTheme = "warm";
for (const name of ["nunito", "fredoka", "quicksand", "manrope", "dm-sans"]) {
  document.documentElement.style.setProperty(`--font-${name}`, "system-ui");
}
function App() {
  const [session, setSession] = useState<any>((window as any).__SESSION__);
  async function login(id: string) {
    const result = await fetch("/__session", {
      method: "POST",
      body: JSON.stringify({ id }),
    });
    setSession(await result.json());
  }
  return (
    <NextIntlClientProvider
      locale="en"
      timeZone="UTC"
      messages={__SURFACE__ === "parent" ? parentMessages : adminMessages}
    >
      <header style={{ padding: 12, background: "#eef2ff", fontSize: 14 }}>
        <strong>
          D06 local harness — shipping components + real B05/PGlite; fake
          provider
        </strong>
        <p data-testid="identity">
          {session?.id ?? "No session"} · {session?.email} · billing:manage{" "}
          {String(session?.manage ?? false)}
        </p>
        <nav aria-label="Harness identity switch">
          {(__SURFACE__ === "parent"
            ? ["parent-a", "parent-b"]
            : ["operator-a", "operator-b", "operator-denied"]
          ).map((id) => (
            <button
              style={{ margin: 4, padding: 8, border: "1px solid #666" }}
              key={id}
              onClick={() => login(id)}
            >
              {id}
            </button>
          ))}
        </nav>
        <a href={__SURFACE__ === "parent" ? "/admin" : "/parent"}>
          Open {__SURFACE__ === "parent" ? "operator" : "parent"} surface
        </a>
      </header>
      <main style={{ padding: 20, maxWidth: 1300, margin: "auto" }}>
        <h1 style={{ fontSize: 24, marginBottom: 20 }}>
          {__SURFACE__ === "parent"
            ? "Parent billing · AIVO Pad deposits"
            : "AIVO Pad waitlist"}
        </h1>
        {session &&
          (__SURFACE__ === "parent" ? (
            <ToastProvider>
              <PadDepositsPanel actorId={session.id} tenantId="d06-family" />
            </ToastProvider>
          ) : (
            <PadWaitlistClient
              operatorId={session.id}
              canManage={session.manage}
              colorMix={[]}
            />
          ))}
      </main>
    </NextIntlClientProvider>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
