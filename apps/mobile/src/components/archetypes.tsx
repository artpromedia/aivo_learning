import * as React from "react";
import { View, Switch, Pressable, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import { C, FONT, RADIUS } from "@mobile/theme";
import { Avatar, EmojiTile, Tag, Card, HeadingText } from "@mobile/components/ui";
import { Icon } from "@mobile/icons";
import type { PageSection, PageItem } from "@mobile/components/content";

const pct = (s?: string) => { const m = (s || "").match(/(\d+)\s*%/); return m ? Math.min(100, parseInt(m[1], 10)) : null; };
const barColor = (v: number) => (v >= 75 ? C.teal : v >= 60 ? C.blue : v >= 40 ? C.amber : C.pink);

function ProgressBar({ value }: { value: number }) {
  return (
    <View style={s.track}>
      <View style={[s.fill, { width: `${value}%`, backgroundColor: barColor(value) }]} />
    </View>
  );
}

/** Messages → conversation thread list (avatar, name, preview, unread bubble). */
export function ThreadList({ sections }: { sections: PageSection[] }) {
  return (
    <View style={{ gap: 14 }}>
      {sections.map((sec, si) => (
        <Card key={si}>
          {sec.title ? <HeadingText style={{ fontSize: 16, marginBottom: 8 }}>{sec.title}</HeadingText> : null}
          {sec.items.map((it, i) => (
            <View key={i} style={[s.row, i < sec.items.length - 1 && s.divider]}>
              {it.av ? <Avatar text={it.av} size={42} /> : <EmojiTile emoji={it.icon || "💬"} bg={C.blueWash} size={42} />}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.title} numberOfLines={1}>{it.title}</Text>
                <Text style={s.sub} numberOfLines={1}>{it.sub}</Text>
              </View>
              {it.tag && /^\d+$/.test(it.tag) ? (
                <View style={s.unread}><Text style={s.unreadText}>{it.tag}</Text></View>
              ) : (
                <Icon name="chevron" size={16} color={C.slateMutedLight} />
              )}
            </View>
          ))}
        </Card>
      ))}
    </View>
  );
}

/** Calendar → agenda with a colored time chip parsed from "Day · Time". */
export function Agenda({ sections }: { sections: PageSection[] }) {
  return (
    <View style={{ gap: 14 }}>
      {sections.map((sec, si) => (
        <Card key={si}>
          {sec.title ? <HeadingText style={{ fontSize: 16, marginBottom: 10 }}>{sec.title}</HeadingText> : null}
          {sec.items.map((it, i) => {
            const [day, time] = (it.sub || "").split("·").map((x) => x.trim());
            return (
              <View key={i} style={[s.agendaRow, i < sec.items.length - 1 && s.divider]}>
                <View style={s.timeChip}>
                  <Text style={s.timeDay}>{day || ""}</Text>
                  <Text style={s.timeVal}>{time || it.sub}</Text>
                </View>
                <EmojiTile emoji={it.icon || "📅"} bg={C.primaryWash} size={36} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.title} numberOfLines={1}>{it.title}</Text>
                </View>
                {it.tag ? <Tag label={it.tag} /> : null}
              </View>
            );
          })}
        </Card>
      ))}
    </View>
  );
}

/** Reports → downloadable document list. */
export function DocumentList({ sections }: { sections: PageSection[] }) {
  return (
    <View style={{ gap: 14 }}>
      {sections.map((sec, si) => (
        <Card key={si}>
          {sec.title ? <HeadingText style={{ fontSize: 16, marginBottom: 8 }}>{sec.title}</HeadingText> : null}
          {sec.items.map((it, i) => (
            <View key={i} style={[s.row, i < sec.items.length - 1 && s.divider]}>
              <EmojiTile emoji={it.icon || "📄"} bg={C.primaryWash} size={40} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.title} numberOfLines={1}>{it.title}</Text>
                <Text style={s.sub} numberOfLines={1}>{it.sub}</Text>
              </View>
              {it.tag ? <Tag label={it.tag} /> : null}
              <View style={s.dl}><Icon name="reports" size={16} color={C.primary} /></View>
            </View>
          ))}
        </Card>
      ))}
    </View>
  );
}

/** Settings → grouped list rows; notification-ish rows get a switch; others can navigate. */
export function SettingsList({ sections, onItemPress }: { sections: PageSection[]; onItemPress?: (item: PageItem) => void }) {
  return (
    <View style={{ gap: 14 }}>
      {sections.map((sec, si) => (
        <View key={si}>
          {sec.title ? <Text style={s.groupLabel}>{sec.title}</Text> : null}
          <Card style={{ padding: 6 }}>
            {sec.items.map((it, i) => {
              const toggle = /notif|push|email|reminder/i.test(it.title + " " + (it.sub || ""));
              const row = (
                <>
                  <EmojiTile emoji={it.icon || "⚙️"} bg={C.slateBorderSoft} size={34} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.title} numberOfLines={1}>{it.title}</Text>
                    <Text style={s.sub} numberOfLines={1}>{it.sub}</Text>
                  </View>
                  {toggle ? (
                    <Switch value trackColor={{ true: C.primary, false: C.slateBorder }} thumbColor="#fff" />
                  ) : (
                    <Icon name="chevron" size={16} color={C.slateMutedLight} />
                  )}
                </>
              );
              const last = i === sec.items.length - 1;
              if (onItemPress && !toggle) {
                return <Pressable key={i} accessibilityRole="button" onPress={() => onItemPress(it)} style={[s.setRow, !last && s.divider]}>{row}</Pressable>;
              }
              return <View key={i} style={[s.setRow, !last && s.divider]}>{row}</View>;
            })}
          </Card>
        </View>
      ))}
    </View>
  );
}

/** Progress / IEP / goals → list rows with a progress bar parsed from the sub (e.g. "71% avg"). */
export function ProgressList({ sections }: { sections: PageSection[] }) {
  return (
    <View style={{ gap: 14 }}>
      {sections.map((sec, si) => (
        <Card key={si}>
          {sec.title ? <HeadingText style={{ fontSize: 16, marginBottom: 10 }}>{sec.title}</HeadingText> : null}
          {sec.items.map((it, i) => {
            const v = pct(it.sub) ?? pct(it.title);
            return (
              <View key={i} style={{ paddingVertical: 11, borderBottomWidth: i < sec.items.length - 1 ? 1 : 0, borderBottomColor: C.divider }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 11 }}>
                  {it.av ? <Avatar text={it.av} size={34} /> : <EmojiTile emoji={it.icon || "•"} bg={C.primaryWash} size={34} />}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.title} numberOfLines={1}>{it.title}</Text>
                    <Text style={s.sub} numberOfLines={1}>{it.sub}</Text>
                  </View>
                  {it.tag ? <Tag label={it.tag} /> : v != null ? <Text style={[s.pctText, { color: barColor(v) }]}>{v}%</Text> : null}
                </View>
                {v != null ? <View style={{ marginTop: 9 }}><ProgressBar value={v} /></View> : null}
              </View>
            );
          })}
        </Card>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 11, paddingVertical: 11 },
  agendaRow: { flexDirection: "row", alignItems: "center", gap: 11, paddingVertical: 11 },
  setRow: { flexDirection: "row", alignItems: "center", gap: 11, paddingVertical: 11, paddingHorizontal: 8 },
  divider: { borderBottomWidth: 1, borderBottomColor: C.divider },
  title: { fontWeight: "800", fontSize: 14, color: C.slateInk },
  sub: { fontSize: 12.5, color: C.slateMuted, fontFamily: FONT.adultRegular },
  unread: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: C.pink, alignItems: "center", justifyContent: "center" },
  unreadText: { color: C.white, fontWeight: "800", fontSize: 11 },
  timeChip: { width: 64, alignItems: "center", backgroundColor: C.slateBorderSoft, borderRadius: RADIUS.sm, paddingVertical: 6 },
  timeDay: { fontSize: 10.5, fontWeight: "800", color: C.slateMuted, textTransform: "uppercase" },
  timeVal: { fontSize: 12, fontWeight: "800", color: C.slateInk },
  dl: { width: 34, height: 34, borderRadius: 10, backgroundColor: C.primaryWash, alignItems: "center", justifyContent: "center" },
  groupLabel: { fontSize: 11.5, fontWeight: "800", color: C.slateMutedLight, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 7, marginLeft: 4 },
  track: { height: 8, borderRadius: 999, backgroundColor: C.slateBorderSoft, overflow: "hidden" },
  fill: { height: 8, borderRadius: 999 },
  pctText: { fontWeight: "800", fontSize: 13 },
});
