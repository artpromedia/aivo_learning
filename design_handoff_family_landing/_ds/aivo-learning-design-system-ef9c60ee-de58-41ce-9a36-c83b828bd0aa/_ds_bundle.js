/* @ds-bundle: {"format":3,"namespace":"AIVOLearningDesignSystem_ef9c60","components":[],"sourceHashes":{"ui_kits/marketing/components.jsx":"d4f3e8c9bd3a"},"inlinedExternals":[],"unexposedExports":[]} */

(() => {

const __ds_ns = (window.AIVOLearningDesignSystem_ef9c60 = window.AIVOLearningDesignSystem_ef9c60 || {});

const __ds_scope = {};

(__ds_ns.__errors = __ds_ns.__errors || []);

// ui_kits/marketing/components.jsx
try { (() => {
// AIVO Marketing UI Kit - components
// Exports to window for cross-script use
const WEB = "#";
function Eyebrow({
  children,
  color = "#7C3AED"
}) {
  return /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: "Nunito",
      fontWeight: 700,
      fontSize: 12,
      textTransform: "uppercase",
      letterSpacing: "0.12em",
      color,
      margin: "0 0 10px"
    }
  }, children);
}
function SectionTitle({
  eyebrow,
  eyebrowColor,
  title,
  subtitle,
  dark = false
}) {
  return /*#__PURE__*/React.createElement("div", {
    style: {
      textAlign: "center",
      marginBottom: 56
    }
  }, /*#__PURE__*/React.createElement(Eyebrow, {
    color: eyebrowColor
  }, eyebrow), /*#__PURE__*/React.createElement("h2", {
    style: {
      fontFamily: "Fredoka",
      fontWeight: 700,
      fontSize: 42,
      lineHeight: 1.1,
      letterSpacing: "-0.01em",
      color: dark ? "#fff" : "#0F172A",
      margin: "0 0 12px"
    }
  }, title), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: "Nunito",
      fontSize: 17,
      color: dark ? "#94A3B8" : "#64748B",
      maxWidth: 580,
      margin: "0 auto",
      lineHeight: 1.6
    }
  }, subtitle));
}
function PrimaryCTA({
  children,
  onClick,
  size = "md"
}) {
  const pad = size === "lg" ? "16px 40px" : "12px 32px";
  const fs = size === "lg" ? 17 : 15;
  return /*#__PURE__*/React.createElement("button", {
    onClick: onClick,
    style: {
      fontFamily: "Fredoka",
      fontWeight: 700,
      fontSize: fs,
      padding: pad,
      borderRadius: 9999,
      border: 0,
      cursor: "pointer",
      color: "#fff",
      background: "linear-gradient(135deg,#7C3AED,#9333EA)",
      boxShadow: "0 20px 30px -10px rgba(88,28,135,0.4)",
      display: "inline-flex",
      alignItems: "center",
      gap: 8
    }
  }, children, " ", /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 18
    }
  }, "\u2192"));
}
function GhostCTA({
  children,
  onClick,
  dark = false
}) {
  return /*#__PURE__*/React.createElement("button", {
    onClick: onClick,
    style: {
      fontFamily: "Fredoka",
      fontWeight: 700,
      fontSize: 15,
      padding: "12px 32px",
      borderRadius: 9999,
      border: `2px solid ${dark ? "rgba(255,255,255,0.25)" : "#CBD5E1"}`,
      color: dark ? "#fff" : "#475569",
      background: dark ? "rgba(255,255,255,0.05)" : "transparent",
      cursor: "pointer",
      backdropFilter: dark ? "blur(6px)" : "none"
    }
  }, children);
}
function Logo({
  dark = false
}) {
  return /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 8
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      width: 32,
      height: 32,
      borderRadius: 9,
      background: "linear-gradient(135deg,#7C3AED,#9333EA)",
      color: "#fff",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontFamily: "Fredoka",
      fontWeight: 700,
      fontSize: 20
    }
  }, "A"), /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: "Fredoka",
      fontWeight: 700,
      fontSize: 22,
      letterSpacing: "-0.01em",
      color: dark ? "#fff" : "#7C3AED"
    }
  }, "AIVO"));
}
function StickyHeader({
  scrolled
}) {
  return /*#__PURE__*/React.createElement("header", {
    style: {
      position: "sticky",
      top: 0,
      zIndex: 50,
      background: scrolled ? "rgba(255,255,255,0.9)" : "transparent",
      backdropFilter: scrolled ? "blur(12px)" : "none",
      borderBottom: scrolled ? "1px solid #F1F5F9" : "none",
      transition: "all 300ms"
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1120,
      margin: "0 auto",
      padding: "14px 24px",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between"
    }
  }, /*#__PURE__*/React.createElement(Logo, {
    dark: !scrolled
  }), /*#__PURE__*/React.createElement("nav", {
    style: {
      display: "flex",
      gap: 24
    }
  }, ["Features", "Tutors", "Pricing", "FAQ"].map(l => /*#__PURE__*/React.createElement("a", {
    key: l,
    href: "#",
    style: {
      fontFamily: "Nunito",
      fontSize: 13,
      fontWeight: 600,
      color: scrolled ? "#475569" : "rgba(255,255,255,0.8)",
      textDecoration: "none"
    }
  }, l))), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      gap: 10,
      alignItems: "center"
    }
  }, /*#__PURE__*/React.createElement("a", {
    style: {
      fontFamily: "Nunito",
      fontSize: 13,
      fontWeight: 600,
      color: scrolled ? "#475569" : "rgba(255,255,255,0.8)",
      textDecoration: "none"
    }
  }, "Sign In"), /*#__PURE__*/React.createElement("button", {
    style: {
      fontFamily: "Fredoka",
      fontWeight: 700,
      fontSize: 13,
      padding: "8px 18px",
      borderRadius: 9999,
      border: 0,
      background: "#7C3AED",
      color: "#fff",
      cursor: "pointer",
      boxShadow: "0 6px 14px -4px rgba(124,58,237,0.5)"
    }
  }, "Get Started"))));
}
function Hero() {
  const feats = ["Adapts to every learning style in real-time", "IEP-aware with automatic accommodations", "Safe, COPPA-compliant AI for ages 5–17"];
  return /*#__PURE__*/React.createElement("section", {
    style: {
      position: "relative",
      minHeight: "90vh",
      background: "linear-gradient(135deg,#1E1B4B 0%,#0F172A 60%,#134E4A 100%)",
      overflow: "hidden"
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      position: "absolute",
      top: "-10%",
      right: "-10%",
      width: 600,
      height: 600,
      background: "radial-gradient(circle,rgba(124,58,237,0.35),transparent 60%)",
      filter: "blur(40px)"
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      position: "absolute",
      bottom: "-10%",
      left: "-10%",
      width: 500,
      height: 500,
      background: "radial-gradient(circle,rgba(6,182,212,0.25),transparent 60%)",
      filter: "blur(40px)"
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      position: "relative",
      maxWidth: 1120,
      margin: "0 auto",
      padding: "110px 24px 90px",
      color: "#fff"
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: "inline-flex",
      alignItems: "center",
      gap: 10,
      padding: "8px 16px",
      borderRadius: 9999,
      background: "rgba(255,255,255,0.1)",
      border: "1px solid rgba(255,255,255,0.2)",
      backdropFilter: "blur(10px)",
      fontSize: 13,
      fontWeight: 700,
      marginBottom: 24
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      width: 8,
      height: 8,
      borderRadius: 9999,
      background: "#34D399"
    }
  }), " AI-Powered Learning"), /*#__PURE__*/React.createElement("h1", {
    style: {
      fontFamily: "Fredoka",
      fontWeight: 700,
      fontSize: 64,
      lineHeight: 1.05,
      letterSpacing: "-0.02em",
      maxWidth: 720,
      margin: "0 0 20px"
    }
  }, "AI-Powered Learning That Adapts to Every Student"), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: "Nunito",
      fontSize: 19,
      lineHeight: 1.5,
      maxWidth: 560,
      color: "rgba(255,255,255,0.75)",
      margin: "0 0 32px"
    }
  }, "No Learner Left Behind. Personalized education powered by Brain Clone AI technology."), /*#__PURE__*/React.createElement("ul", {
    style: {
      listStyle: "none",
      padding: 0,
      margin: "0 0 36px",
      display: "flex",
      flexDirection: "column",
      gap: 10
    }
  }, feats.map(f => /*#__PURE__*/React.createElement("li", {
    key: f,
    style: {
      display: "flex",
      alignItems: "center",
      gap: 10,
      fontFamily: "Nunito",
      fontSize: 15,
      color: "rgba(255,255,255,0.85)"
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      width: 20,
      height: 20,
      borderRadius: 9999,
      background: "rgba(16,185,129,0.3)",
      border: "1px solid rgba(52,211,153,0.4)",
      color: "#34D399",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      fontWeight: 900,
      fontSize: 12
    }
  }, "\u2713"), f))), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      gap: 14,
      flexWrap: "wrap"
    }
  }, /*#__PURE__*/React.createElement(PrimaryCTA, {
    size: "lg"
  }, "Start Free Trial"), /*#__PURE__*/React.createElement(GhostCTA, {
    dark: true
  }, "Sign In"))), /*#__PURE__*/React.createElement("div", {
    style: {
      position: "relative",
      background: "rgba(15,23,42,0.8)",
      backdropFilter: "blur(10px)",
      borderTop: "1px solid rgba(255,255,255,0.08)",
      padding: "16px 24px",
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      flexWrap: "wrap",
      gap: 10
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: "Nunito",
      fontSize: 13,
      color: "rgba(255,255,255,0.5)"
    }
  }, "Trusted by 150+ students in pilot programs"), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      gap: 16,
      flexWrap: "wrap"
    }
  }, ["Washington DC", "Chicago", "Minneapolis", "Dallas", "Atlanta"].map(c => /*#__PURE__*/React.createElement("span", {
    key: c,
    style: {
      fontFamily: "Nunito",
      fontSize: 12,
      color: "rgba(255,255,255,0.4)",
      display: "flex",
      alignItems: "center",
      gap: 6
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      width: 6,
      height: 6,
      borderRadius: 9999,
      background: "#34D399",
      opacity: 0.6
    }
  }), c)))));
}
function StatsBar() {
  const stats = [{
    v: "14",
    l: "AI Tutors",
    i: "👨‍🏫"
  }, {
    v: "5",
    l: "Functioning Levels",
    i: "🎮"
  }, {
    v: "10",
    l: "Languages",
    i: "🌍"
  }, {
    v: "24/7",
    l: "Adaptive Learning",
    i: "🧠"
  }];
  return /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 900,
      margin: "0 auto",
      padding: "48px 24px",
      display: "grid",
      gridTemplateColumns: "repeat(4,1fr)",
      gap: 20
    }
  }, stats.map(s => /*#__PURE__*/React.createElement("div", {
    key: s.l,
    style: {
      textAlign: "center"
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 22,
      marginBottom: 4
    }
  }, s.i), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: "Fredoka",
      fontWeight: 700,
      fontSize: 36,
      color: "#7C3AED"
    }
  }, s.v), /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: "Nunito",
      fontWeight: 700,
      fontSize: 13,
      color: "#94A3B8",
      marginTop: 2
    }
  }, s.l))));
}
function FeatureGrid() {
  const feats = [{
    ic: "🎮",
    t: "5 Functioning Levels",
    d: "From standard academics to pre-symbolic cause-and-effect.",
    bg: "#FAF5FF",
    b: "#F3E8FF",
    ibg: "#F3E8FF"
  }, {
    ic: "🤖",
    t: "14 AI Tutors",
    d: "Seven core plus seven specialists, each with a unique personality.",
    bg: "#ECFEFF",
    b: "#CFFAFE",
    ibg: "#CFFAFE"
  }, {
    ic: "🧠",
    t: "Brain Clone",
    d: "An adaptive brain state that evolves with each learner.",
    bg: "#FFFBEB",
    b: "#FEF3C7",
    ibg: "#FEF3C7"
  }, {
    ic: "🌍",
    t: "Region-Smart",
    d: "Curriculum aligned to your zip code and regional standards.",
    bg: "#ECFDF5",
    b: "#D1FAE5",
    ibg: "#D1FAE5"
  }, {
    ic: "🎯",
    t: "Sensory Profiles",
    d: "Adapts visuals, audio, and interactions to sensory needs.",
    bg: "#FDF2F8",
    b: "#FCE7F3",
    ibg: "#FCE7F3"
  }, {
    ic: "📊",
    t: "Real-Time Analytics",
    d: "Live dashboards showing progress, mastery, and growth.",
    bg: "#EEF2FF",
    b: "#E0E7FF",
    ibg: "#E0E7FF"
  }];
  return /*#__PURE__*/React.createElement("section", {
    style: {
      padding: "96px 24px",
      background: "#fff"
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1120,
      margin: "0 auto"
    }
  }, /*#__PURE__*/React.createElement(SectionTitle, {
    eyebrow: "Why AIVO",
    eyebrowColor: "#7C3AED",
    title: "Built different, on purpose",
    subtitle: "Every feature is designed around the learner, not a one-size-fits-all curriculum."
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "grid",
      gridTemplateColumns: "repeat(3,1fr)",
      gap: 20
    }
  }, feats.map(f => /*#__PURE__*/React.createElement("div", {
    key: f.t,
    style: {
      background: f.bg,
      border: `1px solid ${f.b}`,
      borderRadius: 24,
      padding: 28
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      width: 56,
      height: 56,
      borderRadius: 16,
      background: f.ibg,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontSize: 24,
      marginBottom: 16
    }
  }, f.ic), /*#__PURE__*/React.createElement("h3", {
    style: {
      fontFamily: "Fredoka",
      fontWeight: 700,
      fontSize: 20,
      color: "#0F172A",
      margin: "0 0 8px"
    }
  }, f.t), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: "Nunito",
      fontSize: 15,
      color: "#475569",
      lineHeight: 1.6,
      margin: 0
    }
  }, f.d))))));
}
const TUTORS = [{
  n: "Nova",
  d: "Mathematics",
  e: "🔢",
  c: "#7C3AED",
  t: "I make numbers feel like a puzzle.",
  b: ["Adaptive problem sets", "Multi-step reasoning", "Visual proofs"]
}, {
  n: "Sage",
  d: "English Language Arts",
  e: "📚",
  c: "#10B981",
  t: "Stories unlock everything.",
  b: ["Reading comprehension", "Writing feedback", "Vocabulary in context"]
}, {
  n: "Spark",
  d: "Science",
  e: "🔬",
  c: "#F59E0B",
  t: "Curiosity is the whole syllabus.",
  b: ["Virtual labs", "Experiment design", "Concept animations"]
}, {
  n: "Pixel",
  d: "Coding",
  e: "💻",
  c: "#06B6D4",
  t: "We build first, read docs later.",
  b: ["Block + text coding", "Debug coaching", "Mini-projects"]
}, {
  n: "Echo",
  d: "Speech & Language",
  e: "🗣️",
  c: "#EC4899",
  t: "Every voice matters.",
  b: ["AAC-friendly", "Articulation drills", "Partner-assisted"]
}];
function TutorCarousel({
  active = 0,
  onSelect
}) {
  const t = TUTORS[active];
  return /*#__PURE__*/React.createElement("section", {
    style: {
      padding: "96px 24px",
      background: "linear-gradient(180deg,#f0fdf4 0%,#ecfdf5 30%,#f0f9ff 70%,#f8fafc 100%)"
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1120,
      margin: "0 auto"
    }
  }, /*#__PURE__*/React.createElement(SectionTitle, {
    eyebrow: "Your Child's Team",
    eyebrowColor: "#10B981",
    title: "Meet the AI Learning Team",
    subtitle: "Fourteen specialized AI tutors, each with a unique personality and teaching style."
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "grid",
      gridTemplateColumns: "1fr 340px",
      gap: 40,
      alignItems: "center"
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      gap: 16,
      justifyContent: "center",
      alignItems: "center"
    }
  }, TUTORS.map((tu, i) => {
    const offset = i - active;
    const isC = offset === 0;
    const scale = isC ? 1 : 0.78;
    const op = isC ? 1 : 0.55;
    return /*#__PURE__*/React.createElement("button", {
      key: tu.n,
      onClick: () => onSelect && onSelect(i),
      style: {
        border: 0,
        background: "transparent",
        cursor: isC ? "default" : "pointer",
        transform: `scale(${scale})`,
        opacity: op,
        transition: "all 500ms"
      }
    }, /*#__PURE__*/React.createElement("div", {
      style: {
        width: 220,
        borderRadius: 24,
        overflow: "hidden",
        boxShadow: "0 25px 50px -12px rgba(15,23,42,0.25)",
        background: `linear-gradient(135deg,${tu.c}22,${tu.c}66)`
      }
    }, /*#__PURE__*/React.createElement("div", {
      style: {
        height: 260,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: 88,
        background: `linear-gradient(180deg,${tu.c}44,${tu.c}99)`
      }
    }, tu.e), /*#__PURE__*/React.createElement("div", {
      style: {
        padding: 14,
        background: "rgba(0,0,0,0.4)",
        color: "#fff"
      }
    }, /*#__PURE__*/React.createElement("div", {
      style: {
        fontFamily: "Fredoka",
        fontWeight: 700,
        fontSize: 19
      }
    }, tu.n), /*#__PURE__*/React.createElement("div", {
      style: {
        fontFamily: "Nunito",
        fontSize: 12,
        opacity: 0.85
      }
    }, tu.d))));
  })), /*#__PURE__*/React.createElement("div", {
    style: {
      background: "rgba(255,255,255,0.95)",
      backdropFilter: "blur(10px)",
      borderRadius: 20,
      padding: 28,
      boxShadow: "0 20px 25px -5px rgba(15,23,42,0.1)",
      border: "1px solid #F1F5F9"
    }
  }, /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: "Nunito",
      fontWeight: 600,
      fontSize: 12,
      textTransform: "uppercase",
      letterSpacing: "0.1em",
      color: t.c,
      margin: "0 0 4px"
    }
  }, t.d), /*#__PURE__*/React.createElement("h3", {
    style: {
      fontFamily: "Fredoka",
      fontWeight: 700,
      fontSize: 28,
      color: "#0F172A",
      margin: "0 0 8px"
    }
  }, t.n), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: "Nunito",
      fontStyle: "italic",
      fontSize: 15,
      color: t.c,
      margin: "0 0 16px"
    }
  }, t.t), /*#__PURE__*/React.createElement("ul", {
    style: {
      listStyle: "none",
      padding: 0,
      margin: "0 0 20px",
      display: "flex",
      flexDirection: "column",
      gap: 10
    }
  }, t.b.map(b => /*#__PURE__*/React.createElement("li", {
    key: b,
    style: {
      display: "flex",
      gap: 8,
      fontFamily: "Nunito",
      fontSize: 13,
      color: "#475569"
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      color: t.c,
      fontWeight: 900
    }
  }, "\u2713"), b))), /*#__PURE__*/React.createElement("button", {
    style: {
      width: "100%",
      padding: 12,
      borderRadius: 9999,
      border: 0,
      background: t.c,
      color: "#fff",
      fontFamily: "Fredoka",
      fontWeight: 700,
      fontSize: 14,
      cursor: "pointer"
    }
  }, "Learn with ", t.n))), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "center",
      gap: 8,
      marginTop: 32
    }
  }, TUTORS.map((tu, i) => /*#__PURE__*/React.createElement("button", {
    key: tu.n,
    onClick: () => onSelect && onSelect(i),
    style: {
      width: 12,
      height: 12,
      borderRadius: 9999,
      border: 0,
      cursor: "pointer",
      background: i === active ? tu.c : "#CBD5E1",
      transform: i === active ? "scale(1.3)" : "scale(1)",
      transition: "all 300ms"
    }
  })))));
}
function PricingSection() {
  const plans = [{
    n: "Free Trial",
    p: "Free",
    per: "",
    d: "Try AIVO with one learner, no credit card required.",
    f: ["1 learner profile", "ELA tutor only (Sage)", "Basic brain clone", "Parent dashboard"],
    cta: "Start Free",
    dark: true,
    pop: false
  }, {
    n: "Single Learner",
    p: "$24.99",
    per: "/mo",
    d: "Full access for one learner with core tutors.",
    f: ["1 learner profile", "ELA + Math tutors", "2 core tutors included", "Full brain clone", "Add extras at $4.99/mo"],
    cta: "Start Free Trial",
    dark: true,
    pop: false
  }, {
    n: "Family",
    p: "$19.99",
    per: "/mo",
    d: "Best per-learner price, designed for families.",
    f: ["2+ profiles (up to 10)", "ELA + Math tutors", "2 core tutors included", "Full brain clone", "Multi-learner discount"],
    cta: "Start Free Trial",
    dark: false,
    pop: true
  }];
  return /*#__PURE__*/React.createElement("section", {
    style: {
      padding: "96px 24px",
      background: "linear-gradient(180deg,#fff,#F8FAFC)"
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1120,
      margin: "0 auto"
    }
  }, /*#__PURE__*/React.createElement(SectionTitle, {
    eyebrow: "Simple Pricing",
    eyebrowColor: "#7C3AED",
    title: "Plans for every family",
    subtitle: "Start free, upgrade when you're ready. No contracts, cancel anytime."
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "grid",
      gridTemplateColumns: "repeat(3,1fr)",
      gap: 20,
      maxWidth: 960,
      margin: "0 auto"
    }
  }, plans.map(p => /*#__PURE__*/React.createElement("div", {
    key: p.n,
    style: {
      position: "relative",
      background: p.pop ? "linear-gradient(180deg,#FAF5FF,#fff)" : "#fff",
      border: `1px solid ${p.pop ? "#E9D5FF" : "#E2E8F0"}`,
      borderRadius: 24,
      padding: 32,
      boxShadow: p.pop ? "0 20px 25px -5px rgba(147,51,234,0.2)" : "0 1px 2px rgba(15,23,42,0.05)",
      transform: p.pop ? "scale(1.03)" : "none"
    }
  }, p.pop && /*#__PURE__*/React.createElement("div", {
    style: {
      position: "absolute",
      top: -14,
      left: "50%",
      transform: "translateX(-50%)",
      background: "linear-gradient(90deg,#7C3AED,#9333EA)",
      color: "#fff",
      fontSize: 11,
      fontWeight: 700,
      padding: "4px 14px",
      borderRadius: 9999
    }
  }, "Best Value"), /*#__PURE__*/React.createElement("h3", {
    style: {
      fontFamily: "Fredoka",
      fontWeight: 700,
      fontSize: 20,
      color: "#0F172A",
      margin: "0 0 10px"
    }
  }, p.n), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "baseline",
      gap: 4
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: "Fredoka",
      fontWeight: 700,
      fontSize: 40,
      color: "#0F172A"
    }
  }, p.p), p.per && /*#__PURE__*/React.createElement("span", {
    style: {
      fontFamily: "Nunito",
      color: "#94A3B8"
    }
  }, p.per)), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: "Nunito",
      fontSize: 13,
      color: "#64748B",
      margin: "8px 0 20px"
    }
  }, p.d), /*#__PURE__*/React.createElement("ul", {
    style: {
      listStyle: "none",
      padding: 0,
      margin: "0 0 24px",
      display: "flex",
      flexDirection: "column",
      gap: 10
    }
  }, p.f.map(ft => /*#__PURE__*/React.createElement("li", {
    key: ft,
    style: {
      display: "flex",
      gap: 8,
      fontFamily: "Nunito",
      fontSize: 13,
      color: "#475569"
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      color: "#10B981",
      fontWeight: 900
    }
  }, "\u2713"), ft))), /*#__PURE__*/React.createElement("button", {
    style: {
      width: "100%",
      padding: 14,
      borderRadius: 9999,
      border: 0,
      cursor: "pointer",
      fontFamily: "Fredoka",
      fontWeight: 700,
      fontSize: 15,
      color: "#fff",
      background: p.pop ? "linear-gradient(90deg,#7C3AED,#9333EA)" : "#0F172A"
    }
  }, p.cta))))));
}
function DistrictCTA() {
  return /*#__PURE__*/React.createElement("section", {
    style: {
      padding: "0 24px 96px",
      background: "#F8FAFC"
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      maxWidth: 1060,
      margin: "0 auto",
      background: "linear-gradient(90deg,#4F46E5,#7C3AED,#9333EA)",
      borderRadius: 24,
      padding: "56px 40px",
      color: "#fff",
      position: "relative",
      overflow: "hidden",
      textAlign: "center"
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      position: "absolute",
      top: -60,
      right: -60,
      width: 240,
      height: 240,
      background: "rgba(255,255,255,0.08)",
      borderRadius: 9999,
      filter: "blur(40px)"
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "inline-flex",
      gap: 8,
      padding: "6px 14px",
      borderRadius: 9999,
      background: "rgba(255,255,255,0.1)",
      marginBottom: 18,
      fontFamily: "Nunito",
      fontWeight: 700,
      fontSize: 12
    }
  }, "\uD83C\uDFEB Districts & Schools"), /*#__PURE__*/React.createElement("h3", {
    style: {
      fontFamily: "Fredoka",
      fontWeight: 700,
      fontSize: 36,
      margin: "0 0 12px"
    }
  }, "Transform your district with AIVO"), /*#__PURE__*/React.createElement("p", {
    style: {
      fontFamily: "Nunito",
      fontSize: 16,
      opacity: 0.85,
      maxWidth: 560,
      margin: "0 auto 28px",
      lineHeight: 1.5
    }
  }, "Custom pricing for schools and districts. IEP tracking, dedicated onboarding, and 14 tutors across every surface."), /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "center",
      gap: 12,
      flexWrap: "wrap"
    }
  }, /*#__PURE__*/React.createElement("button", {
    style: {
      padding: "14px 28px",
      borderRadius: 9999,
      border: 0,
      background: "#fff",
      color: "#7C3AED",
      fontFamily: "Fredoka",
      fontWeight: 700,
      fontSize: 15,
      cursor: "pointer"
    }
  }, "Request a Demo"), /*#__PURE__*/React.createElement("button", {
    style: {
      padding: "14px 28px",
      borderRadius: 9999,
      border: "2px solid rgba(255,255,255,0.3)",
      background: "transparent",
      color: "#fff",
      fontFamily: "Fredoka",
      fontWeight: 700,
      fontSize: 15,
      cursor: "pointer"
    }
  }, "Contact Sales"))));
}
Object.assign(window, {
  Logo,
  StickyHeader,
  Hero,
  StatsBar,
  FeatureGrid,
  TutorCarousel,
  PricingSection,
  DistrictCTA,
  TUTORS,
  PrimaryCTA,
  GhostCTA,
  Eyebrow,
  SectionTitle
});
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/marketing/components.jsx", error: String((e && e.message) || e) }); }

})();
