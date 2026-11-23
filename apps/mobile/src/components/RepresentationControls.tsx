import * as React from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { Text } from "./ApprovedType";
import { createAudioPlayer, type AudioPlayer } from "expo-audio";
import { useTranslations } from "@mobile/i18n";
import { C, RADIUS } from "@mobile/theme";
import { StepVisualView } from "@mobile/components/lessonShell";
import { isV1RepresentationKind, type RepresentationKind } from "@/lib/api/lesson-representations";
import type { RepresentationState } from "@/lib/lesson-shell/representations";

export function RepresentationControls({ state, onRequest, onRetry }: {
  state: RepresentationState;
  onRequest: (kind: RepresentationKind) => void;
  onRetry: () => void;
}) {
  const t = useTranslations("redteamD01.representation");
  const labels: Record<RepresentationKind, string> = { nature_example: t("nature"), plain_example: t("plain"), another_example: t("another"), simplify_words: t("simplifyWords"), show_me: t("show"), read_aloud: t("read"), break: t("break") };
  const reasons = { theme_paused: t("paused"), theme_stopped: t("stopped"), profile_withdrawn: t("withdrawn"), quota_exhausted: t("quota") };
  const failures = { generation_timeout: t("timeout"), quota_exhausted: t("quota"), media_failed: t("mediaFailed"), content_unavailable: t("contentUnavailable"), profile_withdrawn: t("withdrawn"), profile_stale: t("profileStale"), stale_step: t("stale"), plan_version_conflict: t("stale") };
  const busy = ["requesting", "pending", "delivered", "applying"].includes(state.status);
  const disabled = busy || state.status === "uncertain" || state.status === "apply_uncertain";
  const status = (state.status === "requesting" && state.requested) || state.status === "pending" ? t("making")
    : state.status === "delivered" || state.status === "applying" ? t("gettingReady")
    : state.status === "uncertain" || state.status === "apply_uncertain" ? t("uncertain")
    : state.status === "applied" ? t("applied")
    : state.status === "failed" && state.failure ? failures[state.failure.code]
    : state.status === "stale" ? t("stale")
    : state.status === "refused" ? t("refused")
    : state.status === "profile_withdrawn" ? t("authorityWithdrawn")
    : state.status === "profile_unavailable" ? t("authorityUnavailable")
    : state.status === "unavailable" && state.requested ? t("unavailable") : null;
  const offers = ["unavailable", "unauthorized", "profile_withdrawn", "profile_unavailable"].includes(state.status) ? [] : (state.offers?.offers ?? []).filter((offer) => isV1RepresentationKind(offer.kind));
  const alternatives = state.status === "failed" || state.status === "refused" ? state.failure?.alternatives : undefined;
  const visible = offers.filter((offer) => offer.available && (!alternatives || alternatives.includes(offer.kind)));
  const reasonOffers = offers.filter((offer) => !offer.available && offer.unavailableReason && offer.unavailableReason in reasons);
  const defaults = !["profile_withdrawn", "profile_unavailable"].includes(state.status) && (state.offers?.profile.status === "stale" || state.offers?.profile.status === "withdrawn");
  const retry = state.status === "uncertain" || state.status === "apply_uncertain" || state.status === "profile_unavailable" || (state.status === "failed" && !!state.failure?.retryable);
  if (!visible.length && !reasonOffers.length && !defaults && !state.applied && !status) return null;
  return (
    <View style={s.panel} testID="representation-controls">
      <Text style={s.heading}>{t("heading")}</Text>
      {defaults ? <Text style={s.text}>{t("defaults")}</Text> : null}
      <View accessibilityLiveRegion="polite" accessibilityState={{ busy }} testID="representation-status">{status ? <Text style={s.text}>{status}</Text> : null}</View>
      <View style={s.buttons}>
        {visible.map((offer) => <Action key={offer.kind} label={labels[offer.kind]} busy={busy} disabled={disabled} onPress={() => onRequest(offer.kind)} />)}
        {retry ? <Action label={t("retry")} onPress={onRetry} /> : null}
      </View>
      {reasonOffers.map((offer) => <Text style={s.text} key={offer.kind}>{labels[offer.kind]}: {reasons[offer.unavailableReason as keyof typeof reasons]}</Text>)}
      {state.applied ? <RepresentationMedia key={state.applied.delivery.revisionId} state={state} onRequest={onRequest} labels={labels} /> : null}
    </View>
  );
}

function Action({ label, onPress, disabled = false, busy = false }: { label: string; onPress: () => void; disabled?: boolean; busy?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ busy, disabled }} disabled={disabled} onPress={onPress} style={[s.button, disabled && s.disabled]}><Text style={s.buttonText}>{label}</Text></Pressable>;
}

function RepresentationMedia({ state, onRequest, labels }: { state: RepresentationState; onRequest: (kind: RepresentationKind) => void; labels: Record<RepresentationKind, string> }) {
  const t = useTranslations("redteamD01.representation");
  const media = state.applied!.delivery.media;
  const player = React.useRef<AudioPlayer | null>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const listener = React.useRef<{ remove: () => void } | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [playing, setPlaying] = React.useState(false);
  const release = React.useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    listener.current?.remove(); listener.current = null;
    try { player.current?.remove(); } catch { /* already released */ }
    player.current = null;
  }, []);
  React.useEffect(() => release, [release]);
  const play = () => {
    if (player.current) {
      try { if (playing) { player.current.pause(); setPlaying(false); } else { player.current.play(); } }
      catch { release(); setPlaying(false); setFailed(true); }
      return;
    }
    release(); setFailed(false);
    try {
      const audio = createAudioPlayer({ uri: media.narration.audioUrl! });
      player.current = audio;
      let wasReady = false;
      listener.current = audio.addListener("playbackStatusUpdate", (status) => {
        if (/fail|error/i.test(status.playbackState) || (wasReady && status.playbackState === "idle")) { release(); setPlaying(false); setFailed(true); return; }
        if (status.didJustFinish) { release(); setPlaying(false); return; }
        setPlaying(status.playing);
        if (status.playbackState === "ready" || status.playbackState === "readyToPlay") { wasReady = true; if (timer.current) { clearTimeout(timer.current); timer.current = null; } }
      });
      timer.current = setTimeout(() => { if (!audio.isLoaded) { release(); setPlaying(false); setFailed(true); } }, 10000);
      audio.play();
    } catch { release(); setPlaying(false); setFailed(true); }
  };
  return (
    <View style={s.media}>
      {media.visual.kind === "image" ? <Image source={{ uri: media.visual.url }} accessibilityRole="image" accessibilityLabel={media.visual.altDescription} resizeMode="contain" style={s.image} /> : <View><Text style={s.text}>{media.visual.altDescription}</Text><StepVisualView step={state.applied!.delivery.replacementStep} /></View>}
      <Text style={s.text}>{media.narration.text}</Text>
      {media.narration.audioUrl ? <View style={s.buttons}><Action label={playing ? t("pauseAudio") : t("playAudio")} onPress={play} /></View> : null}
      {failed ? <View accessibilityLiveRegion="polite"><Text style={s.text}>{t("audioFailed")}</Text><View style={s.buttons}>
        <Action label={t("retryAudio")} onPress={play} />
        {!["unavailable", "unauthorized", "profile_withdrawn", "profile_unavailable"].includes(state.status) ? state.offers?.offers.filter((offer) => isV1RepresentationKind(offer.kind) && offer.available && offer.kind !== state.applied?.kind).map((offer) => <Action key={offer.kind} label={labels[offer.kind]} disabled={!["idle", "applied", "failed", "refused", "stale"].includes(state.status)} onPress={() => onRequest(offer.kind)} />) : null}
      </View></View> : null}
    </View>
  );
}

const s = StyleSheet.create({
  panel: { marginVertical: 12, padding: 12, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: C.primary, backgroundColor: C.white, minWidth: 0 },
  heading: { fontSize: 16, fontWeight: "700", color: C.warmInk },
  text: { fontSize: 14, color: C.warmInk, marginTop: 5 },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  button: { minHeight: 44, minWidth: 44, maxWidth: "100%", justifyContent: "center", borderWidth: 1, borderColor: C.primary, borderRadius: RADIUS.lg, paddingHorizontal: 12, paddingVertical: 8 },
  buttonText: { color: C.warmInk, fontWeight: "600", flexShrink: 1 },
  disabled: { opacity: 0.5 },
  media: { minWidth: 0, marginTop: 10 },
  image: { width: "100%", height: 220 },
});
