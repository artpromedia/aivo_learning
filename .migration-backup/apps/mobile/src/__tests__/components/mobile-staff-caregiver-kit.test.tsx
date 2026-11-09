import * as React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { StyleSheet, Text, View } from "react-native";
import { C } from "@mobile/theme";
import {
  BodyText,
  isPermissionError,
  MetaText,
  PERMISSION_CODES,
  ResultState,
  ScreenTitle,
  SectionTitle,
  StatusBadge,
  UnavailableValue,
} from "@mobile/components/mobile-staff-caregiver";

jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => ({ dir: "ltr", layoutDirection: "ltr" }),
}));

function result<T>(
  status: "loading" | "error" | "success",
  reload = jest.fn(),
  data?: T | null,
  code?: string,
) {
  return { status, reload, data, error: code ? { code } : undefined } as const;
}

function children(data: unknown) {
  return <Text>{String(data)}</Text>;
}

describe("mobile staff-caregiver kit", () => {
  it("maps loading, error, missing data, empty success and populated success", () => {
    const loading = render(
      <ResultState r={result("loading")} testID="result">{children}</ResultState>,
    );
    expect(loading.getByText("mobileFoundation.loadingTitle")).toBeTruthy();
    expect(loading.queryByText("ready")).toBeNull();

    const denied = render(
      <ResultState r={result("error", jest.fn(), undefined, "FORBIDDEN")} testID="result">
        {children}
      </ResultState>,
    );
    expect(denied.getByText("mobileFoundation.permissionTitle")).toBeTruthy();

    const retry = jest.fn();
    const unavailable = render(
      <ResultState r={result("error", retry)} testID="result">{children}</ResultState>,
    );
    expect(unavailable.getByText("mobileFoundation.unavailableTitle")).toBeTruthy();
    fireEvent.press(unavailable.getByLabelText("mobileFoundation.retry"));
    expect(retry).toHaveBeenCalledTimes(1);

    const missing = render(
      <ResultState r={result("success", retry, undefined)} testID="result">{children}</ResultState>,
    );
    expect(missing.getByText("mobileFoundation.unavailableTitle")).toBeTruthy();

    const empty = render(
      <ResultState
        r={result("success", jest.fn(), [])}
        isEmpty={(data: string[]) => data.length === 0}
        empty={{ title: "Confirmed empty", reason: "No records were returned." }}
        testID="result"
      >
        {children}
      </ResultState>,
    );
    expect(empty.getByText("Confirmed empty")).toBeTruthy();
    expect(empty.getByText("No records were returned.")).toBeTruthy();

    const populated = render(
      <ResultState r={result("success", jest.fn(), "ready")} testID="result">{children}</ResultState>,
    );
    expect(populated.getByText("ready")).toBeTruthy();
  });

  it("keeps DataState's default empty-array semantics", () => {
    const view = render(
      <ResultState r={result("success", jest.fn(), [])} testID="result">
        {children}
      </ResultState>,
    );
    expect(view.getByText("mobileFoundation.emptyTitle")).toBeTruthy();
  });

  it("recognizes only the declared permission codes", () => {
    for (const code of PERMISSION_CODES) expect(isPermissionError(code)).toBe(true);
    expect(isPermissionError()).toBe(false);
    expect(isPermissionError("SERVICE_UNAVAILABLE")).toBe(false);
  });

  it("keeps every badge tone at a 4.5:1 text contrast ratio", () => {
    const tones = ["neutral", "ok", "warn", "info", "danger"] as const;
    const view = render(
      <View>
        {tones.map((tone) => (
          <StatusBadge key={tone} label={tone} tone={tone} testID={`badge-${tone}`} />
        ))}
      </View>,
    );

    for (const tone of tones) {
      const background = StyleSheet.flatten(view.getByTestId(`badge-${tone}`).props.style).backgroundColor;
      const foreground = StyleSheet.flatten(view.getByText(tone).props.style).color;
      expect(typeof background).toBe("string");
      expect(typeof foreground).toBe("string");
      expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps kit typography at or above 12px", () => {
    const view = render(
      <View>
        <ScreenTitle title="Screen title" subtitle="Screen subtitle" />
        <StatusBadge label="Badge label" />
        <UnavailableValue label="Unavailable label" reason="Unavailable reason" />
        <MetaText>Meta copy</MetaText>
        <BodyText>Body copy</BodyText>
        <SectionTitle>Section title</SectionTitle>
      </View>,
    );

    for (const label of [
      "Screen title",
      "Screen subtitle",
      "Badge label",
      "Unavailable label",
      "Unavailable reason",
      "Meta copy",
      "Body copy",
      "Section title",
    ]) {
      const fontSize = StyleSheet.flatten(view.getByText(label).props.style).fontSize;
      expect(fontSize).toBeGreaterThanOrEqual(12);
    }
    expect(StyleSheet.flatten(view.getByText("Badge label").props.style).fontSize).toBe(12);
    expect(C.ink).toMatch(/^#[\da-f]{6}$/i);
  });
});

function contrastRatio(foreground: string, background: string): number {
  const luminance = (hex: string) => {
    const channels = hex
      .slice(1)
      .match(/.{2}/g)!
      .map((channel) => Number.parseInt(channel, 16) / 255)
      .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2));
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  };
  const [lighter, darker] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}
