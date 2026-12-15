// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import en from "../../../messages/en.json";
import ar from "../../../messages/ar.json";
import { CareState } from "../care-workspace/CarePage";
import { PartialDataState } from "../home/HomeBits";
import { TeacherReadFailure } from "../teacher/TeacherListRead";
import { ErrorState } from "./ErrorState";
import { firstReadError } from "./ReadAccess";

afterEach(cleanup);

const frames = {
  error: (code: string, reload: () => void) =>
    <ErrorState code={code} onRetry={reload} title={en.errors.unavailable} body={en.common.states.errorBody} />,
  partial: (code: string, reload: () => void) =>
    <PartialDataState code={code} message={en.common.states.errorBody} onRetry={reload} />,
  care: (code: string, reload: () => void) => (
    <CareState
      kind="unavailable"
      title={en.errors.unavailable}
      body={en.common.states.errorBody}
      code={code}
      onRetry={reload}
      retryLabel={en.common.actions.tryAgain}
    />
  ),
  teacher: (code: string, reload: () => void) =>
    <TeacherReadFailure title={en.common.states.errorTitle} read={{ errorCode: code, reload }} />,
};

describe.each(Object.entries(frames))("%s read failure", (name, frame) => {
  function show(code: string, locale: "en" | "ar" = "en") {
    const t = locale === "en" ? en : ar;
    const reload = vi.fn();
    const messages = {
      auth: { password: { cta: t.auth.password.cta } },
      errors: { signedOut: t.errors.signedOut, denied: t.errors.denied },
      common: { actions: t.common.actions, states: t.common.states },
      states: { data: t.states.data },
      teacher: { states: t.teacher.states },
    };
    render(
      <NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC">
        {frame(code, reload)}
      </NextIntlClientProvider>,
    );
    return reload;
  }

  it.each(["SVC_401", "401", "UNAUTHENTICATED", "UNAUTHORIZED", "SESSION_EXPIRED"])("offers a localized sign-in link for %s", (code) => {
    show(code, "ar");
    expect(screen.getByRole("link", { name: ar.auth.password.cta }).getAttribute("href")).toBe("/signin");
    expect(screen.getByText(ar.errors.signedOut)).toBeTruthy();
    expect(screen.queryByText(en.errors.unavailable)).toBeNull();
    expect(screen.queryByText(en.common.states.errorBody)).toBeNull();
    expect(screen.queryAllByRole("button").map((button) => button.textContent))
      .toEqual(name === "error" ? [ar.common.actions.getHelp] : []);
  });

  it.each(["SVC_403", "403", "FORBIDDEN"])("does not offer sign-in or retry for %s", (code) => {
    show(code);
    expect(screen.queryByRole("button", { name: en.common.actions.tryAgain })).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByText(en.errors.unavailable)).toBeNull();
    expect(screen.queryByText(en.common.states.errorBody)).toBeNull();
    expect(screen.getByText(name === "teacher" ? en.teacher.states.deniedTitle : en.errors.denied)).toBeTruthy();
  });

  it("still retries a temporary failure", () => {
    const reload = show("SVC_503");
    fireEvent.click(screen.getByRole("button", { name: en.common.actions.tryAgain }));
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

it("keeps an explicitly denied care state non-retryable even without a code", () => {
  render(<CareState kind="denied" title={en.errors.denied} onRetry={vi.fn()} retryLabel={en.common.actions.tryAgain} />);
  expect(screen.queryByRole("button")).toBeNull();
});

it("prioritizes sign-in, then denial, then the first available error across combined reads", () => {
  expect(firstReadError("SVC_503", "403", "SVC_401", "UNAUTHORIZED")).toBe("SVC_401");
  expect(firstReadError(undefined, "NETWORK", "FORBIDDEN", "SVC_403")).toBe("FORBIDDEN");
  expect(firstReadError(undefined, "REQUEST_TIMEOUT", "SVC_503")).toBe("REQUEST_TIMEOUT");
  expect(firstReadError(undefined, undefined)).toBeUndefined();
});
