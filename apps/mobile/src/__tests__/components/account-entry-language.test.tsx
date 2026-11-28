import React from "react";
import { Text } from "react-native";
import { render } from "@testing-library/react-native";
import { LocaleProvider, useTranslations } from "@mobile/i18n";

function PinLock() {
  const entry = useTranslations("mobile.accountEntry");
  const role = useTranslations("mobile.roleName");
  return <><Text>{entry("pinLockedUntil", { minutes: 2 })}</Text><Text>{role("parent")}</Text></>;
}

test("account entry and existing role messages resolve together in an Arabic session", () => {
  const ui = render(<LocaleProvider initialLocale="ar"><PinLock /></LocaleProvider>);
  expect(ui.getByText(/دقيقتين/)).toBeTruthy();
  expect(ui.getAllByText(/[أ-ي]/)).toHaveLength(2);
});
