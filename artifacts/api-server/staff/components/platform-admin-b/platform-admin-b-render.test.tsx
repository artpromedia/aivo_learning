import { describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import type { AbstractIntlMessages } from "next-intl";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import messages from "../../../messages/en.json";
import { ConsoleNote } from "./ConsoleNote";
import { ReadFailure } from "./ReadFailure";

const router = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
}));

function render(element: ReactElement) {
  return renderToStaticMarkup(
    <NextIntlClientProvider
      locale="en"
      messages={messages as AbstractIntlMessages}
    >
      {element}
    </NextIntlClientProvider>,
  );
}

describe("platform-admin-b shared states", () => {
  it("renders an unavailable status region with a localized retry action", () => {
    const html = render(<ReadFailure reason="The source could not be reached." />);

    expect(html).toContain('role="status"');
    expect(html).not.toContain('role="alert"');
    expect(html).toContain('data-state-id="data.unavailable"');
    expect(html).toContain("Unavailable");
    expect(html).toContain("Retry");
    expect(html).toContain("The source could not be reached.");
  });

  it("uses the read-only tone for a context note", () => {
    const html = render(<ConsoleNote tone="readOnly">Evidence only.</ConsoleNote>);

    expect(html).toContain("bg-plane-100");
    expect(html).toContain("Evidence only.");
    expect(html).not.toContain("bg-emerald-50");
  });
});
