import * as React from "react";
import { View, Text, Pressable, Alert, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, GRADIENT, RADIUS, shadowPurple } from "@mobile/theme";
import { Bob } from "@mobile/components/Bob";
import { BackToHome } from "@mobile/components/LearnerBits";

const CLOUD = require("@assets/cloud-coach.png");

export function Calm({ tablet }: { tablet?: boolean }) {
  return (
    <View>
      <BackToHome />
      <View style={s.center}>
        <Text style={[s.title, tablet && { fontSize: 38 }]}>Take a calm moment</Text>
        <Text style={s.sub}>You can pause here any time.</Text>
        <Bob source={CLOUD} size={tablet ? 200 : 160} />
        <Text style={s.breath}>
          Breathe <Text style={{ color: C.primary }}>in…</Text> <Text style={{ color: C.tealDot }}>hold…</Text> breathe <Text style={{ color: C.primary }}>out…</Text>
        </Text>
        <Pressable onPress={() => Alert.alert("Start breathing")} accessibilityRole="button" style={[s.btn, shadowPurple(12)]}>
          <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.btnGrad}>
            <Text style={s.btnText}>≋  Start breathing</Text>
          </LinearGradient>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  center: { alignItems: "center", paddingTop: 8 },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 30, color: C.ink, textAlign: "center" },
  sub: { fontSize: 15, color: C.muted, marginTop: 4, marginBottom: 8, textAlign: "center", fontFamily: FONT.body },
  breath: { fontSize: 18, fontWeight: "700", color: C.ink2, marginVertical: 18, textAlign: "center", fontFamily: FONT.body },
  btn: { borderRadius: RADIUS.lg, overflow: "hidden", width: "100%", maxWidth: 360 },
  btnGrad: { height: 54, alignItems: "center", justifyContent: "center" },
  btnText: { color: "#fff", fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 18 },
});
