import * as React from "react";
import { View, Text, Pressable, TextInput, Image, ScrollView, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, GRADIENT_CTA, RADIUS, shadow, shadowPurple } from "@mobile/theme";
import { Icon } from "@mobile/icons";
import { PinPad } from "@mobile/components/PinPad";

const CLOUD = require("@assets/cloud-coach.png");
const STEPS = ["About you", "Add learner", "Assessment", "Ready"];
const GRADES = ["Pre-K (3–4)", "K–2 (5–7)", "3–5 (8–10)", "6–8 (11–13)", "9–12 (14–18)"];
const IEP = ["Yes", "No", "Not sure"];
const FOCUS = ["📖 Reading", "🔢 Math", "✏️ Writing", "🔬 Science", "💬 Speech", "💜 Feelings"];
const INTERESTS = ["🦖 Dinosaurs", "🚀 Space", "🎨 Art", "🎮 Games", "🐾 Animals", "🎵 Music"];

/** First-run onboarding wizard: add learner → quick assessment → virtual-brain review → PIN. */
export function Onboarding({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const [step, setStep] = React.useState(0);
  const [name, setName] = React.useState("");
  const [grade, setGrade] = React.useState<string | null>(null);
  const [iep, setIep] = React.useState<string | null>(null);
  const [focus, setFocus] = React.useState<string[]>([]);
  const [interests, setInterests] = React.useState<string[]>([]);
  const [consent, setConsent] = React.useState(false);
  const who = name.trim() || "Liam";
  const toggle = (arr: string[], set: (v: string[]) => void, v: string) =>
    set(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  const indicator = (
    <View style={s.steps}>
      {STEPS.map((label, i) => {
        const active = i === step + 1 || (step >= 2 && i === 3);
        const done = i < step + 1 && !(step >= 2 && i === 3);
        return (
          <View key={label} style={s.stepItem}>
            <View style={[s.stepDot, done && { backgroundColor: C.teal }, active && { backgroundColor: C.primary }]}>
              {done ? <Icon name="check" size={12} color="#fff" /> : <Text style={s.stepNum}>{i === 0 ? "✓" : i + 1}</Text>}
            </View>
            <Text style={[s.stepLabel, (active || done) && { color: C.slateInk2 }]} numberOfLines={1}>{label}</Text>
          </View>
        );
      })}
    </View>
  );

  return (
    <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      <View style={s.top}>
        <Text style={s.brand}>AIVO Learning</Text>
        <Pressable onPress={onCancel}><Text style={s.later}>Maybe later</Text></Pressable>
      </View>
      {indicator}

      <View style={s.card}>
        {step === 0 && (
          <>
            <View style={s.iconChip}><Icon name="learners" size={18} color={C.primary} /></View>
            <Text style={s.eyebrow}>ADD A LEARNER</Text>
            <Text style={s.title}>Who are we supporting?</Text>
            <Text style={s.sub}>Just the basics to start. You'll shape the details together in the next step.</Text>

            <Text style={s.label}>Learner's first name</Text>
            <TextInput value={name} onChangeText={setName} placeholder="e.g. Liam" placeholderTextColor={C.slateMutedLight} style={s.input} />

            <Text style={s.label}>Grade band</Text>
            <View style={s.wrap}>
              {GRADES.map((g) => <Chip key={g} label={g} active={grade === g} onPress={() => setGrade(g)} />)}
            </View>

            <Text style={s.label}>Does your learner have an IEP or 504 plan?</Text>
            <View style={s.wrap}>
              {IEP.map((o) => <Chip key={o} label={o} active={iep === o} onPress={() => setIep(o)} />)}
            </View>

            <View style={s.privacy}>
              <Icon name="lock" size={14} color={C.teal} />
              <Text style={s.privacyText}>Your learner's information is private to your family and the team you invite.</Text>
            </View>
            <Cta label="Continue to assessment  →" disabled={!name.trim()} onPress={() => setStep(1)} />
          </>
        )}

        {step === 1 && (
          <>
            <Text style={s.eyebrow}>DISCOVERY</Text>
            <Text style={s.title}>Where should we begin?</Text>
            <Text style={s.sub}>Pick what feels right for {who} — there are no wrong answers.</Text>
            <Text style={s.label}>What should we focus on?</Text>
            <View style={s.wrap}>{FOCUS.map((f) => <Chip key={f} label={f} active={focus.includes(f)} onPress={() => toggle(focus, setFocus, f)} />)}</View>
            <Text style={s.label}>What lights {who} up?</Text>
            <View style={s.wrap}>{INTERESTS.map((f) => <Chip key={f} label={f} active={interests.includes(f)} onPress={() => toggle(interests, setInterests, f)} />)}</View>
            <Cta label="Save & continue  →" onPress={() => setStep(2)} />
            <Back onPress={() => setStep(0)} />
          </>
        )}

        {step === 2 && (
          <>
            <Image source={CLOUD} style={s.brain} />
            <Text style={[s.title, { textAlign: "center" }]}>Meet {who}'s Virtual Brain</Text>
            <Text style={[s.sub, { textAlign: "center" }]}>A starting point — AIVO keeps learning and adjusts as you go.</Text>
            <View style={s.brainGrid}>
              <View style={[s.brainCol, { backgroundColor: "#ECFDF5", borderColor: "#C7F0DF" }]}>
                <Text style={[s.brainHead, { color: C.teal }]}>✦ Superpowers</Text>
                {(focus.length ? focus : ["Visual thinking", "Puzzle & logic"]).slice(0, 3).map((x) => <Text key={x} style={s.brainItem}>• {x}</Text>)}
              </View>
              <View style={[s.brainCol, { backgroundColor: "#FEF7E6", borderColor: "#F6E6BE" }]}>
                <Text style={[s.brainHead, { color: "#B45309" }]}>◇ Support areas</Text>
                {["Reading stamina", "Transitions"].map((x) => <Text key={x} style={s.brainItem}>• {x}</Text>)}
              </View>
            </View>
            <Pressable onPress={() => setConsent((c) => !c)} style={s.consent}>
              <View style={[s.check, consent && { backgroundColor: C.primary, borderColor: C.primary }]}>{consent ? <Icon name="check" size={13} color="#fff" strokeWidth={2.6} /> : null}</View>
              <Text style={s.consentText}>I am {who}'s parent or legal guardian and I consent.</Text>
            </Pressable>
            <Cta label="Approve & Create Virtual Brain" disabled={!consent} onPress={() => setStep(3)} />
            <Back onPress={() => setStep(1)} />
          </>
        )}

        {step === 3 && (
          <>
            <Image source={CLOUD} style={[s.brain, { width: 86, height: 86 }]} />
            <Text style={[s.title, { textAlign: "center" }]}>Create a PIN for {who}</Text>
            <Text style={[s.sub, { textAlign: "center", marginBottom: 18 }]}>A 4-digit PIN keeps {who}'s learning space safe. They'll use it to start each session.</Text>
            <PinPad onComplete={onDone} />
            <Back onPress={() => setStep(2)} />
          </>
        )}
      </View>
    </ScrollView>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[s.chip, active && { borderColor: C.primary, backgroundColor: C.primaryWash }]}>
      <Text style={[s.chipText, active && { color: C.primary }]}>{label}</Text>
    </Pressable>
  );
}
function Cta({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={disabled ? undefined : onPress} accessibilityRole="button" style={[s.cta, disabled && { opacity: 0.45 }, !disabled && shadowPurple(10)]}>
      <LinearGradient colors={GRADIENT_CTA} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.ctaGrad}><Text style={s.ctaText}>{label}</Text></LinearGradient>
    </Pressable>
  );
}
function Back({ onPress }: { onPress: () => void }) {
  return <Pressable onPress={onPress} style={s.back}><Text style={s.backText}>Back</Text></Pressable>;
}

const s = StyleSheet.create({
  scroll: { flexGrow: 1, padding: 18, paddingBottom: 36 },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 16 },
  brand: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 18, color: C.primary },
  later: { fontWeight: "800", fontSize: 13.5, color: C.slateMuted },
  steps: { flexDirection: "row", justifyContent: "space-between", marginBottom: 16 },
  stepItem: { alignItems: "center", flex: 1, gap: 5 },
  stepDot: { width: 26, height: 26, borderRadius: 13, backgroundColor: "#DAD3E8", alignItems: "center", justifyContent: "center" },
  stepNum: { color: "#fff", fontWeight: "800", fontSize: 12 },
  stepLabel: { fontSize: 10.5, fontWeight: "800", color: C.slateMutedLight },
  card: { backgroundColor: "#fff", borderRadius: RADIUS.card, padding: 20, ...shadow(10) },
  iconChip: { width: 44, height: 44, borderRadius: RADIUS.md, backgroundColor: C.primaryWash, alignItems: "center", justifyContent: "center", marginBottom: 12 },
  eyebrow: { fontWeight: "800", fontSize: 11, color: C.slateMutedLight, letterSpacing: 1, marginBottom: 5 },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: C.slateInk },
  sub: { fontSize: 14, color: C.slateMuted, marginTop: 4, marginBottom: 8, lineHeight: 20, fontFamily: FONT.body },
  label: { fontWeight: "800", fontSize: 13.5, color: C.slateInk2, marginTop: 16, marginBottom: 9 },
  input: { borderWidth: 1, borderColor: C.slateBorder, backgroundColor: "#fff", borderRadius: RADIUS.md, paddingHorizontal: 14, height: 50, fontSize: 15, color: C.slateInk, fontWeight: "600" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
  chip: { borderWidth: 1, borderColor: C.slateBorder, backgroundColor: "#fff", borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11 },
  chipText: { fontWeight: "800", fontSize: 13.5, color: C.slateInk2 },
  privacy: { flexDirection: "row", alignItems: "center", gap: 9, backgroundColor: C.tealWash, borderRadius: RADIUS.md, padding: 12, marginTop: 18 },
  privacyText: { flex: 1, fontSize: 12.5, color: C.teal, fontWeight: "600" },
  cta: { borderRadius: RADIUS.lg, overflow: "hidden", marginTop: 18 },
  ctaGrad: { height: 52, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  ctaText: { color: "#fff", fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16 },
  back: { alignItems: "center", padding: 14 },
  backText: { fontWeight: "800", fontSize: 14, color: C.slateMuted },
  brain: { width: 110, height: 110, resizeMode: "contain", alignSelf: "center", marginBottom: 6 },
  brainGrid: { flexDirection: "row", gap: 12, marginTop: 14 },
  brainCol: { flex: 1, borderWidth: 1, borderRadius: RADIUS.md, padding: 13 },
  brainHead: { fontWeight: "800", fontSize: 13, marginBottom: 7 },
  brainItem: { fontSize: 12.5, color: C.slateInk2, fontWeight: "600", marginBottom: 3 },
  consent: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 18 },
  check: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: C.slateBorder, alignItems: "center", justifyContent: "center" },
  consentText: { flex: 1, fontSize: 13, color: C.slateInk2, fontWeight: "600" },
});
