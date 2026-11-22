import React, { useState } from "react";
import { View, Text, TextInput, Pressable, ScrollView } from "react-native";
import { C, F, baseText, boxBorder, pill } from "./theme";

// Embeddable presentation for an authorized school, district or staff host.
// Only provide rows and actions returned for the active identity and scope.
// Labels are injected by the host's i18n layer. No identity or write is created here.
export default function AdminWorkspace({
  scopeKey,
  scopeName,
  environment,
  title,
  notice,
  items,
  state,
  labels,
  onSelect,
  onRetry,
}) {
  return (
    <Queue
      key={scopeKey}
      {...{
        scopeName,
        environment,
        title,
        notice,
        items,
        state,
        labels,
        onSelect,
        onRetry,
      }}
    />
  );
}
function Queue({
  scopeName,
  environment,
  title,
  notice,
  items = [],
  state,
  labels,
  onSelect,
  onRetry,
}) {
  const [search, setSearch] = useState("");
  const allowed = state === "ready",
    filtered = allowed
      ? items.filter((item) =>
          [item.title, item.subtitle, item.status]
            .filter(Boolean)
            .join(" ")
            .toLocaleLowerCase()
            .includes(search.trim().toLocaleLowerCase()),
        )
      : [];
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.paper }}
      contentContainerStyle={{ padding: 20, gap: 16 }}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={[baseText, { color: C.muted, fontFamily: F.label }]}>
        {scopeName} · {environment}
      </Text>
      <Text
        accessibilityRole="header"
        style={[baseText, { fontFamily: F.head, fontSize: 32, lineHeight: 37 }]}
      >
        {title}
      </Text>
      {!!notice && (
        <Text
          style={[
            baseText,
            boxBorder,
            { padding: 12, backgroundColor: C.cream, borderRadius: 12 },
          ]}
        >
          {notice}
        </Text>
      )}
      {allowed ? (
        <>
          <TextInput
            accessibilityLabel={labels.search}
            placeholder={labels.search}
            value={search}
            onChangeText={setSearch}
            style={[
              baseText,
              boxBorder,
              {
                backgroundColor: C.white,
                borderRadius: 10,
                minHeight: 48,
                paddingHorizontal: 14,
              },
            ]}
          />
          {filtered.length ? (
            filtered.map((item) => (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                onPress={() => onSelect(item.id)}
                style={[
                  boxBorder,
                  {
                    padding: 16,
                    gap: 5,
                    borderRadius: 16,
                    backgroundColor: C.white,
                  },
                ]}
              >
                <Text style={[baseText, { fontFamily: F.head }]}>
                  {item.title}
                </Text>
                {!!item.subtitle && (
                  <Text style={[baseText, { color: C.muted }]}>
                    {item.subtitle}
                  </Text>
                )}
                {!!item.status && (
                  <Text
                    style={[baseText, { fontFamily: F.label, color: C.violet }]}
                  >
                    {item.status}
                  </Text>
                )}
              </Pressable>
            ))
          ) : (
            <Text accessibilityLiveRegion="polite" style={baseText}>
              {search.trim() ? labels.noMatches : labels.empty}
            </Text>
          )}
        </>
      ) : (
        <View>
          <Text accessibilityLiveRegion="polite" style={baseText}>
            {labels[state]}
          </Text>
          {state === "error" && onRetry && (
            <Pressable
              accessibilityRole="button"
              onPress={onRetry}
              style={[
                pill,
                {
                  alignSelf: "flex-start",
                  backgroundColor: C.violet,
                  marginTop: 12,
                },
              ]}
            >
              <Text
                style={[baseText, { color: C.white, fontFamily: F.button }]}
              >
                {labels.retry}
              </Text>
            </Pressable>
          )}
        </View>
      )}
    </ScrollView>
  );
}
