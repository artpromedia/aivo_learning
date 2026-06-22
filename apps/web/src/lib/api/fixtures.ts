/**
 * AIVO Frontend — Mock fixtures (Phase 1)
 * ------------------------------------------------------------------
 * Sample data for the mock API. Mirrors the values shown in the design
 * screens. Replace sample avatars/names with real records in Phase 3.
 * Functions take an id so screens can be exercised per learner.
 */
import type {
  Learner, LearnerEngagement, MasteryMap, IEP, IEPGoal, BrainProfile, Conversation,
  Message, Report, Recommendation, TeamMember, Invite, Session, CalendarEvent,
  BillingState, BillingPlan, Invoice, Tutor, LessonRun, Notification,
  ActivityEvent, ParentAssessment, Kpi, AdminUser, DistrictRow, RosterStudent, ID,
  LivingIEP, GoalBankItem, LearnerProgress, IntegrationsData, TrustSafetyData, ContentStudioData,
} from "../contracts/types";

export const learners: Learner[] = [
  { id: "liam", firstName: "Liam", lastName: "Hill", age: 8, gradeBand: "3-5", functioningLevel: 3, status: "active", streakDays: 5, hasIep: true, guardianIds: ["sarah"] },
  { id: "maya", firstName: "Maya", lastName: "Hill", age: 5, gradeBand: "k2", functioningLevel: 2, status: "setup_needed", streakDays: 0, hasIep: false, guardianIds: ["sarah"] },
];

const days = ["M","T","W","T","F","S","S"];
export const engagement = (id: ID): LearnerEngagement => ({
  learnerId: id, currentStreakDays: 5, stars: 128, minutesToday: 35, lessonsToday: 2,
  week: days.map((_, i) => ({ date: "2026-05-" + (12 + i), active: [true,true,false,true,true,false,false][i] })),
});
export const engagementEmpty = (id: ID): LearnerEngagement => ({ learnerId: id, currentStreakDays: 0, stars: 0, minutesToday: 0, lessonsToday: 0, week: [] });

export const mastery = (id: ID): MasteryMap => ({
  learnerId: id, overallPct: 71, deltaPct: 6,
  skills: [
    { skill: "Letter-Sound", subject: "ela", pct: 80, level: "on_grade" },
    { skill: "Comprehension", subject: "ela", pct: 65, level: "building" },
    { skill: "Addition facts", subject: "math", pct: 45, level: "building" },
  ],
  bySubject: [
    { subject: "ela", pct: 65, level: "building" },
    { subject: "math", pct: 78, level: "on_grade" },
    { subject: "science", pct: 80, level: "on_grade" },
    { subject: "creative", pct: 52, level: "new" },
  ],
});
export const masteryEmpty = (id: ID): MasteryMap => ({ learnerId: id, overallPct: 0, deltaPct: 0, skills: [], bySubject: [] });

export const iep = (id: ID): IEP => ({
  learnerId: id, updatedAt: "2026-04-28", confirmedAt: "2026-04-28",
  accommodations: ["Extended time","Read-aloud","Visual schedule","Sensory breaks"],
  acceptedAccommodations: ["Extended time","Read-aloud","Visual schedule","Sensory breaks"],
  goals: [
    { id: "g1", learnerId: id, title: "Phonics: Letter-Sound", description: "Identify letter sounds with 80% accuracy.", area: "Reading", progressPct: 80, sessionsDone: 12, sessionsTotal: 15, nextReview: "2026-05-26", evidenceCount: { sessions: 3, docs: 2, media: 4 }, status: "on_track" },
    { id: "g2", learnerId: id, title: "Reading Comprehension", description: "Answer wh- questions about short stories.", area: "Reading", progressPct: 65, sessionsDone: 8, sessionsTotal: 15, nextReview: "2026-05-26", evidenceCount: { sessions: 2, docs: 1, media: 3 }, status: "on_track" },
    { id: "g3", learnerId: id, title: "Math: Addition Facts", description: "Single-digit addition with 80% accuracy.", area: "Math", progressPct: 45, sessionsDone: 9, sessionsTotal: 20, nextReview: "2026-06-02", evidenceCount: { sessions: 2, docs: 1, media: 1 }, status: "review_due" },
  ],
});
export const iepEmpty = (id: ID): IEP => ({ learnerId: id, updatedAt: "", goals: [], accommodations: [], acceptedAccommodations: [] });

export const brain = (id: ID): BrainProfile => ({
  learnerId: id, tutorPersona: "Warm coach",
  sensory: { pattern: "Mixed", sensitivities: ["Sound","Light"] },
  attention: { focusWindowMin: 10, breakStyle: "Frequent short", movementHelps: true },
  comfort: { reading: "building", math: "on_grade" },
  modalities: ["Visual","Hands-on"], supports: ["Extended time","Read-aloud","Visual schedules","Sensory breaks"],
  motivators: ["Stars","Extra game time"], superpowers: ["Visual thinking","Puzzles & Logic","Dinosaurs"],
  supportAreas: ["Reading stamina","Transitions"], status: "approved",
});

export const tutors: Tutor[] = [
  { id: "nova", name: "Nova", subject: "math", emoji: "🔢", color: "var(--tutor-nova)", tier: "core", surface: "number_line", unlocked: true },
  { id: "sage", name: "Sage", subject: "ela", emoji: "📚", color: "var(--tutor-sage)", tier: "core", surface: "word_match", unlocked: true },
  { id: "spark", name: "Spark", subject: "science", emoji: "🔬", color: "var(--tutor-spark)", tier: "core", surface: "diagram", unlocked: true },
  { id: "chrono", name: "Chrono", subject: "history", emoji: "🏛️", color: "var(--tutor-chrono)", tier: "core", surface: "choice", unlocked: true },
  { id: "pixel", name: "Pixel", subject: "coding", emoji: "💻", color: "var(--tutor-pixel)", tier: "core", surface: "choice", unlocked: true },
  { id: "echo", name: "Echo", subject: "speech", emoji: "🗣️", color: "var(--tutor-echo)", tier: "core", surface: "choice", unlocked: true },
  { id: "harmony", name: "Harmony", subject: "sel", emoji: "💜", color: "var(--tutor-harmony)", tier: "core", surface: "emotion", unlocked: true },
  { id: "atlas", name: "Atlas", subject: "geography", emoji: "🌍", color: "var(--tutor-atlas)", tier: "expansion", surface: "choice", unlocked: false },
  { id: "cadence", name: "Cadence", subject: "music", emoji: "🎵", color: "var(--tutor-cadence)", tier: "expansion", surface: "choice", unlocked: false },
  { id: "vigor", name: "Vigor", subject: "pe", emoji: "🏃", color: "var(--tutor-vigor)", tier: "expansion", surface: "choice", unlocked: false },
  { id: "lingua", name: "Lingua", subject: "languages", emoji: "🌐", color: "var(--tutor-lingua)", tier: "expansion", surface: "choice", unlocked: false },
  { id: "forge", name: "Forge", subject: "stem", emoji: "⚙️", color: "var(--tutor-forge)", tier: "expansion", surface: "choice", unlocked: false },
  { id: "compass", name: "Compass", subject: "life_skills", emoji: "🧭", color: "var(--tutor-compass)", tier: "expansion", surface: "choice", unlocked: false },
  { id: "muse", name: "Muse", subject: "creative", emoji: "🎨", color: "var(--tutor-muse)", tier: "expansion", surface: "choice", unlocked: false },
];

export const lessonRuns = (id: ID): LessonRun[] => [
  { id: "lr1", learnerId: id, tutorId: "nova", subject: "math", title: "Mathematics", status: "ready" },
  { id: "lr2", learnerId: id, tutorId: "sage", subject: "ela", title: "Reading & Comprehension", status: "in_progress" },
];

export const assessment = (id: ID): ParentAssessment => ({ learnerId: id, answers: {}, completedSections: [], submitted: false });

export const conversations: Conversation[] = [
  { id: "tutor", name: "AIVO Tutor Team", initials: "AT", avatarColor: "linear-gradient(135deg,#A78BFA,#7C3AED)", preview: "Great work this week, Liam!", lastAt: "2026-05-12T10:30:00Z", unread: 2, archived: false },
  { id: "teacher", name: "Ms. Johnson (Teacher)", initials: "MJ", avatarColor: "linear-gradient(135deg,#5EEAD4,#0D9488)", preview: "I wanted to share how Liam did today.", lastAt: "2026-05-11T15:00:00Z", unread: 1, archived: false },
  { id: "slp", name: "Speech Therapist", initials: "DR", avatarColor: "linear-gradient(135deg,#F0ABFC,#C026D3)", preview: "Speech update and home practice.", lastAt: "2026-05-14T12:00:00Z", unread: 0, archived: false },
  { id: "coach", name: "Learning Coach", initials: "LC", avatarColor: "linear-gradient(135deg,#FCD34D,#F59E0B)", preview: "Let's plan for next week!", lastAt: "2026-05-08T09:00:00Z", unread: 0, archived: true },
];
export const messages = (cid: ID): Message[] => [
  { id: "m1", conversationId: cid, authorId: "tutor", mine: false, body: "Great work this week, Liam! 🎉", sentAt: "2026-05-12T10:30:00Z" },
  { id: "m2", conversationId: cid, authorId: "me", mine: true, body: "Thank you! He’s been proud of his progress.", sentAt: "2026-05-12T10:32:00Z", readReceipt: true },
];

export const reports = (id: ID): Report[] => [
  { id: "r1", learnerId: id, title: "Progress Report", type: "progress", generatedAt: "2026-05-12" },
  { id: "r2", learnerId: id, title: "IEP Goals Report", type: "iep", generatedAt: "2026-05-05" },
  { id: "r3", learnerId: id, title: "Reading & Comprehension Report", type: "subject", generatedAt: "2026-04-28" },
];

export const recommendations = (id: ID): Recommendation[] => [
  { id: "rec1", learnerId: id, category: "plan", title: "More daily phonics practice", summary: "A little more daily practice could lock it in.", proposedChange: { from: "10 min/day", to: "15 min/day" }, evidence: "Based on 3 tutor signals + 1 teacher observation", status: "pending" },
  { id: "rec2", learnerId: id, category: "schedule", title: "Move Math to mornings", summary: "Liam focuses best earlier in the day.", proposedChange: { from: "Afternoon", to: "Morning" }, evidence: "Based on 4 session signals", status: "pending" },
];

export const team = (id: ID): TeamMember[] => [
  { id: "m1", name: "Ms. Johnson", email: "a.johnson@school.edu", teamRole: "teacher", status: "contributed", provisioning: "district", contributedAt: "2026-05-14" },
  { id: "m2", name: "David Reyes, SLP", email: "d.reyes@therapy.co", teamRole: "therapist", status: "accepted", provisioning: "parent", acceptedAt: "2026-05-08" },
  { id: "m3", name: "Grandma Lee", email: "lee.family@email.com", teamRole: "caregiver", status: "invited", invitedAt: "2026-05-15" },
];
// Token selects the invite scenario so the AcceptInvite route can exercise
// parent→teacher/therapist/caregiver, teacher→parent, plus expired/used edges.
type InviteVariant = Pick<Invite, "inviterName" | "inviterRole" | "inviteeEmail" | "role" | "inviteeRole" | "permissions"> & {
  status?: Invite["status"];
};
const INVITE_VARIANTS: Record<string, InviteVariant> = {
  teacher: {
    inviterName: "Sarah Hill", inviterRole: "parent", inviteeEmail: "a.johnson@school.edu",
    role: "teacher", inviteeRole: "teacher",
    permissions: ["Liam’s progress & mastery", "IEP goals and reviews", "Messages with the family"],
  },
  therapist: {
    inviterName: "Sarah Hill", inviterRole: "parent", inviteeEmail: "d.reyes@therapy.co",
    role: "therapist", inviteeRole: "therapist",
    permissions: ["Liam’s therapy goals", "Session notes & scheduling", "Messages with the family"],
  },
  caregiver: {
    inviterName: "Sarah Hill", inviterRole: "parent", inviteeEmail: "lee.family@email.com",
    role: "caregiver", inviteeRole: "caregiver",
    permissions: ["Liam’s progress (view only)", "Send encouragement", "Messages with the family"],
  },
  parent: {
    inviterName: "Ms. Alvarez", inviterRole: "teacher", inviteeEmail: "sarah.hill@example.com",
    role: "caregiver", inviteeRole: "parent",
    permissions: ["Liam’s full learning dashboard", "IEP goals, reports & consent", "Messages with the school team"],
  },
};
export const invite = (token: ID): Invite => {
  const key = token === "expired" || token === "used" ? "teacher" : token;
  const v = INVITE_VARIANTS[key] ?? INVITE_VARIANTS.teacher;
  const status: Invite["status"] = token === "expired" ? "expired" : token === "used" ? "accepted" : "pending";
  return {
    id: token, learnerId: "liam", learnerName: "Liam",
    inviterName: v.inviterName, inviterRole: v.inviterRole,
    inviteeEmail: v.inviteeEmail, role: v.role, inviteeRole: v.inviteeRole,
    permissions: v.permissions, status,
    sentAt: "2026-05-15", expiresAt: "2026-05-22",
  };
};

export const sessions = (id: ID): Session[] => [
  { id: "s1", learnerId: id, title: "Speech Therapy", kind: "therapy", provider: "David Reyes", startsAt: "2026-05-19T11:00:00Z", endsAt: "2026-05-19T11:30:00Z", focus: "Articulation" },
  { id: "s2", learnerId: id, title: "Phonics Practice", kind: "ai_lesson", tutorId: "sage", startsAt: "2026-05-20T16:00:00Z", endsAt: "2026-05-20T16:30:00Z" },
];
export const calendar = (id: ID): CalendarEvent[] => sessions(id).map((s) => ({ ...s, color: s.kind === "therapy" ? "#C2410C" : "var(--tutor-sage)" }));

export const billing = (tid: ID): BillingState => ({
  tenantId: tid, plan: "family", status: "active", renewsAt: "2026-05-30",
  paymentMethod: { brand: "Visa", last4: "4242", expMonth: 8, expYear: 2027, valid: true },
});
export const plans: BillingPlan[] = [
  { id: "starter", name: "Starter", pricePerMonth: 9, features: ["1 learner","Core subjects","Weekly reports","Email support"], current: false },
  { id: "family", name: "Family", pricePerMonth: 19, features: ["Up to 4 learners","All subjects","Care-team access","IEP tracking","Priority support"], current: true },
  { id: "premium", name: "Premium", pricePerMonth: 39, features: ["Unlimited learners","Everything in Family","1:1 specialist check-ins","Advanced analytics","24/7 support"], current: false },
];
export const invoices: Invoice[] = [
  { id: "i1", date: "2026-05-01", amount: "$19.00", status: "paid" },
  { id: "i2", date: "2026-04-01", amount: "$19.00", status: "paid" },
  { id: "i3", date: "2026-03-01", amount: "$19.00", status: "paid" },
];

export const notifications: Notification[] = [
  { id: "n1", kind: "message", text: "New message from AIVO Tutor Team", at: "2026-05-12T10:30:00Z", read: false },
  { id: "n2", kind: "report", text: "Liam’s weekly progress report is ready", at: "2026-05-11T09:00:00Z", read: false },
  { id: "n3", kind: "session", text: "Speech Therapy with David Reyes · Mon, May 19", at: "2026-05-17T09:00:00Z", read: true },
];
export const activity = (id: ID): ActivityEvent[] => [
  { id: "a1", learnerId: id, kind: "lesson", text: "Completed Reading: Main Idea", occurredAt: "2026-05-12T10:28:00Z" },
  { id: "a2", learnerId: id, kind: "mastery", text: "Phonics mastery updated to 82%", occurredAt: "2026-05-12T10:18:00Z" },
  { id: "a3", learnerId: id, kind: "message", text: "New message from AIVO Tutor Team", occurredAt: "2026-05-12T10:00:00Z" },
];

// ---------- teacher (Step 9) ----------
export const teacherKpis: Kpi[] = [
  { label: "students", value: "24" },
  { label: "activeIeps", value: "9" },
  { label: "reviewsDue", value: "3" },
  { label: "avgMastery", value: "73%" },
];
export const teacherReportKpis: Kpi[] = [
  { label: "classMastery", value: "73%", delta: "↑ 5% · 30d" },
  { label: "iepOnTrack", value: "7/9" },
  { label: "lessons30d", value: "412" },
  { label: "avgActiveDays", value: "4.2" },
];
export const students: RosterStudent[] = [
  { id: "liam", name: "Liam Hill", initials: "LH", avatarColor: "#0D9488", focus: "Reading & Math", hasIep: true, masteryPct: 71, masteryLevel: "building", lastActive: "2h ago", flag: { note: "Phonics review due this week", tag: "Review due", tone: "warn" } },
  { id: "maya", name: "Maya Chen", initials: "MC", avatarColor: "#7C3AED", focus: "Language", hasIep: true, masteryPct: 64, masteryLevel: "building", lastActive: "Today", flag: { note: "2 lessons below target", tag: "Needs support", tone: "warn" } },
  { id: "noah", name: "Noah Park", initials: "NP", avatarColor: "#0EA5E9", focus: "Math", hasIep: false, masteryPct: 88, masteryLevel: "advanced", lastActive: "Yesterday" },
  { id: "ava", name: "Ava Singh", initials: "AS", avatarColor: "#EC4899", focus: "Reading", hasIep: true, masteryPct: 59, masteryLevel: "new", lastActive: "Today", flag: { note: "Great week — 12 stars", tag: "On a roll", tone: "ok" } },
  { id: "eli", name: "Eli Brooks", initials: "EB", avatarColor: "#F59E0B", focus: "Writing", hasIep: false, masteryPct: 76, masteryLevel: "on_grade", lastActive: "2d ago" },
  { id: "zoe", name: "Zoe Diaz", initials: "ZD", avatarColor: "#6366F1", focus: "Science", hasIep: true, masteryPct: 81, masteryLevel: "on_grade", lastActive: "Today" },
];
export const teacherReports: Report[] = [
  { id: "tr1", learnerId: "class", title: "Class progress report", type: "progress", generatedAt: "2026-05-12" },
  { id: "tr2", learnerId: "class", title: "IEP goals summary", type: "iep", generatedAt: "2026-05-10" },
  { id: "tr3", learnerId: "liam", title: "Liam Hill — subject breakdown", type: "subject", generatedAt: "2026-05-06" },
  { id: "tr4", learnerId: "class", title: "Quarterly outcomes", type: "assessment", generatedAt: "2026-04-30" },
];

// ---------- therapist (Step 9) ----------
export const therapistKpis: Kpi[] = [
  { label: "clients", value: "12" },
  { label: "sessionsToday", value: "5" },
  { label: "district", value: "8" },
  { label: "private", value: "4" },
];
export const todaySessions: RosterStudent[] = [
  { id: "liam", name: "Liam Hill", initials: "LH", avatarColor: "#0D9488", focus: "Articulation · /sh/ /ch/", hasIep: true, masteryPct: 0, masteryLevel: "building", lastActive: "", provisioning: "district", time: "9:00" },
  { id: "maya", name: "Maya Chen", initials: "MC", avatarColor: "#7C3AED", focus: "Language · sentence building", hasIep: false, masteryPct: 0, masteryLevel: "building", lastActive: "", provisioning: "parent", time: "10:30" },
  { id: "noah", name: "Noah Park", initials: "NP", avatarColor: "#0EA5E9", focus: "Fluency practice", hasIep: false, masteryPct: 0, masteryLevel: "building", lastActive: "", provisioning: "district", time: "1:00" },
];
export const caseload: RosterStudent[] = [
  { id: "liam", name: "Liam Hill", initials: "LH", avatarColor: "#0D9488", focus: "Articulation", hasIep: true, masteryPct: 0, masteryLevel: "building", lastActive: "", provisioning: "district", goalsCount: 3, nextSession: "Today 9:00" },
  { id: "maya", name: "Maya Chen", initials: "MC", avatarColor: "#7C3AED", focus: "Expressive language", hasIep: false, masteryPct: 0, masteryLevel: "building", lastActive: "", provisioning: "parent", goalsCount: 2, nextSession: "Today 10:30" },
  { id: "noah", name: "Noah Park", initials: "NP", avatarColor: "#0EA5E9", focus: "Fluency", hasIep: false, masteryPct: 0, masteryLevel: "building", lastActive: "", provisioning: "district", goalsCount: 2, nextSession: "Tomorrow" },
  { id: "ava", name: "Ava Singh", initials: "AS", avatarColor: "#EC4899", focus: "Social communication", hasIep: true, masteryPct: 0, masteryLevel: "building", lastActive: "", provisioning: "parent", goalsCount: 4, nextSession: "Wed 2:00" },
  { id: "eli", name: "Eli Brooks", initials: "EB", avatarColor: "#F59E0B", focus: "Articulation", hasIep: false, masteryPct: 0, masteryLevel: "building", lastActive: "", provisioning: "district", goalsCount: 1, nextSession: "Thu 11:00" },
  { id: "zoe", name: "Zoe Diaz", initials: "ZD", avatarColor: "#6366F1", focus: "Receptive language", hasIep: true, masteryPct: 0, masteryLevel: "building", lastActive: "", provisioning: "parent", goalsCount: 3, nextSession: "Fri 9:30" },
];
export const therapyGoals = (_clientId: ID): IEPGoal[] => [
  { id: "tg1", learnerId: "liam", title: "Liam will produce /sh/ in initial position in words with 80% accuracy across 3 sessions.", description: "", area: "Articulation", progressPct: 70, sessionsDone: 4, sessionsTotal: 5, nextReview: "2026-05-26", evidenceCount: { sessions: 4, docs: 1, media: 2 }, status: "on_track" },
  { id: "tg2", learnerId: "liam", title: "Liam will use 4–5 word sentences to request and comment during structured play.", description: "", area: "Language", progressPct: 55, sessionsDone: 3, sessionsTotal: 6, nextReview: "2026-05-26", evidenceCount: { sessions: 3, docs: 0, media: 1 }, status: "on_track" },
  { id: "tg3", learnerId: "liam", title: "Liam will use an easy-onset strategy to reduce disfluencies in conversation.", description: "", area: "Fluency", progressPct: 40, sessionsDone: 2, sessionsTotal: 8, nextReview: "2026-06-02", evidenceCount: { sessions: 2, docs: 0, media: 0 }, status: "review_due" },
];
export const therapySessions: Session[] = [
  { id: "ts1", learnerId: "liam", title: "Liam Hill", kind: "therapy", startsAt: "2026-05-19T09:00:00Z", endsAt: "2026-05-19T09:30:00Z", focus: "Articulation" },
  { id: "ts2", learnerId: "maya", title: "Maya Chen", kind: "therapy", startsAt: "2026-05-19T10:30:00Z", endsAt: "2026-05-19T11:00:00Z", focus: "Language" },
  { id: "ts3", learnerId: "noah", title: "Noah Park", kind: "therapy", startsAt: "2026-05-16T13:00:00Z", endsAt: "2026-05-16T13:30:00Z", focus: "Fluency" },
  { id: "ts4", learnerId: "ava", title: "Ava Singh", kind: "therapy", startsAt: "2026-05-15T14:00:00Z", endsAt: "2026-05-15T14:30:00Z", focus: "Social comm." },
];
export const therapistReports: Report[] = [
  { id: "thr1", learnerId: "caseload", title: "Therapy progress summary", type: "therapy", generatedAt: "2026-05-12" },
  { id: "thr2", learnerId: "liam", title: "IEP contribution — Liam", type: "iep", generatedAt: "2026-05-10" },
  { id: "thr3", learnerId: "maya", title: "Private client report — Maya", type: "therapy", generatedAt: "2026-05-06" },
  { id: "thr4", learnerId: "caseload", title: "Quarterly outcomes", type: "assessment", generatedAt: "2026-04-30" },
];

export const adminKpis: Kpi[] = [
  { label: "tenants", value: "14", delta: "+5", trend: [9, 10, 11, 12, 12, 13, 14] },
  { label: "users", value: "1,661", delta: "+1,646", trend: [15, 200, 600, 1100, 1400, 1600, 1661] },
  { label: "learners", value: "1,584", delta: "+25", trend: [1400, 1450, 1500, 1540, 1560, 1575, 1584] },
  { label: "aiCost", value: "$412", delta: "+$38", trend: [280, 300, 330, 360, 380, 400, 412] },
];

// ---------- admin consoles (Step 10; presentational row types kept local) ----------
export interface AdminTenant { id: ID; name: string; type: "District" | "School" | "Family"; learners: string; mrr: string; status: "live" | "pilot" | "trial" }
export interface AdminPilot { id: ID; name: string; seats: string; parents: string; therapists: string; learners: string; expires: string }
export interface AdminLearnerRow { id: ID; name: string; initials: string; avatarColor: string; tenant: string; level: number; mastery: string }
export interface AdminBillingRow { id: ID; name: string; plan: string; mrr: string; renewal: string }
export interface AdminService { name: string; detail: string; status: string; tone: "ok" | "warn" | "down" }
export interface AdminTeamMember { id: ID; name: string; email: string; initials: string; avatarColor: string; role: string; status: "active" | "invited" }
export interface AdminRoleCard { id: string; name: string; count: string; perms: string; color: string }
export interface AdminFlag { id: string; name: string; desc: string; on: boolean }

export const adminTenants: AdminTenant[] = [
  { id: "t_oak", name: "Oakland Unified", type: "District", learners: "8,900", mrr: "$72k", status: "live" },
  { id: "t_riv", name: "Riverside SD", type: "District", learners: "3,200", mrr: "$26k", status: "pilot" },
  { id: "t_lin", name: "Lincoln Elementary", type: "School", learners: "1,240", mrr: "$9.9k", status: "live" },
  { id: "t_west", name: "Westside Middle", type: "School", learners: "980", mrr: "$7.8k", status: "live" },
  { id: "t_maple", name: "Maplewood Academy", type: "School", learners: "850", mrr: "$6.8k", status: "trial" },
  { id: "t_fam", name: "Hill Family", type: "Family", learners: "2", mrr: "$19", status: "live" },
];
export const adminPilots: AdminPilot[] = [
  { id: "p1", name: "Riverside SD", seats: "3,200", parents: "1,840", therapists: "22", learners: "3,200", expires: "Jun 30, 2026" },
  { id: "p2", name: "Maplewood Academy", seats: "900", parents: "610", therapists: "8", learners: "850", expires: "Jul 14, 2026" },
  { id: "p3", name: "Harbor Charter", seats: "500", parents: "320", therapists: "5", learners: "470", expires: "Aug 1, 2026" },
];
export const adminLearners: AdminLearnerRow[] = [
  { id: "liam", name: "Liam Hill", initials: "LH", avatarColor: "#0D9488", tenant: "Lincoln Elementary", level: 3, mastery: "71%" },
  { id: "maya", name: "Maya Chen", initials: "MC", avatarColor: "#7C3AED", tenant: "Westside Middle", level: 2, mastery: "64%" },
  { id: "noah", name: "Noah Park", initials: "NP", avatarColor: "#0EA5E9", tenant: "Maplewood Academy", level: 1, mastery: "82%" },
  { id: "ava", name: "Ava Singh", initials: "AS", avatarColor: "#EC4899", tenant: "Lincoln Elementary", level: 3, mastery: "77%" },
  { id: "eli", name: "Eli Brooks", initials: "EB", avatarColor: "#F59E0B", tenant: "Oakland Unified", level: 2, mastery: "69%" },
];
export const adminBilling: AdminBillingRow[] = [
  { id: "b1", name: "Oakland Unified", plan: "District", mrr: "$72k", renewal: "Aug 2026" },
  { id: "b2", name: "Riverside SD", plan: "Pilot", mrr: "$26k", renewal: "Jun 2026" },
  { id: "b3", name: "Lincoln Elementary", plan: "School", mrr: "$9.9k", renewal: "Sep 2026" },
  { id: "b4", name: "Westside Middle", plan: "School", mrr: "$7.8k", renewal: "Oct 2026" },
  { id: "b5", name: "Hill Family", plan: "Family", mrr: "$19", renewal: "May 2026" },
];
export const adminServices: AdminService[] = [
  { name: "API gateway", detail: "us-east, us-west", status: "Operational", tone: "ok" },
  { name: "Tutoring service", detail: "14 tutors online", status: "Operational", tone: "ok" },
  { name: "AI synthesis", detail: "queue depth 8", status: "Operational", tone: "ok" },
  { name: "Roster sync (Clever)", detail: "elevated latency", status: "Degraded", tone: "warn" },
  { name: "Email delivery", detail: "transactional", status: "Operational", tone: "ok" },
];
export const adminTeam: AdminTeamMember[] = [
  { id: "a1", name: "Ofem Ofem", email: "ofem@aivolearning.com", initials: "OO", avatarColor: "#7C3AED", role: "superAdmin", status: "active" },
  { id: "a2", name: "Priya Nair", email: "priya@aivolearning.com", initials: "PN", avatarColor: "#0D9488", role: "sales", status: "active" },
  { id: "a3", name: "Marcus Webb", email: "marcus@aivolearning.com", initials: "MW", avatarColor: "#0EA5E9", role: "support", status: "active" },
  { id: "a4", name: "Dana Cole", email: "dana@aivolearning.com", initials: "DC", avatarColor: "#F59E0B", role: "finance", status: "invited" },
];
export const adminRoleCards: AdminRoleCard[] = [
  { id: "superAdmin", name: "Platform Super Admin", count: "1", perms: "Full access to every tenant, billing, and system control.", color: "#7C3AED" },
  { id: "sales", name: "Sales", count: "3", perms: "Provision pilots, onboard districts, view pipeline.", color: "#0D9488" },
  { id: "support", name: "Customer Support", count: "5", perms: "Read tenant data and impersonate to assist users.", color: "#0EA5E9" },
  { id: "finance", name: "Finance", count: "2", perms: "View billing, MRR, invoices, and renewals.", color: "#F59E0B" },
  { id: "devops", name: "DevOps", count: "2", perms: "System health, feature flags, and service status.", color: "#6366F1" },
];
export const adminFlags: AdminFlag[] = [
  { id: "f1", name: "Expansion tutors (8 new)", desc: "Roll out Atlas, Cadence and 6 more to all tenants.", on: true },
  { id: "f2", name: "Live activity feed (SSE)", desc: "Real-time learner activity on parent dashboards.", on: true },
  { id: "f3", name: "AI session summaries", desc: "Plain-language lesson summaries after each run.", on: false },
  { id: "f4", name: "Tablet multi-pane", desc: "Landscape multi-pane layout on tablets.", on: false },
];
// Daily active learners (7-day) for the overview area chart.
export const adminActivity: number[] = [12400, 13800, 15200, 14600, 17800, 19200, 21400];

export const adminUsers: AdminUser[] = [
  { id: "u1", name: "Sarah Hill", email: "sarah.hill@example.com", role: "parent", tenant: "Hill Family", lastActive: "2026-05-12", status: "active" },
  { id: "u2", name: "Ms. Alvarez", email: "alvarez@lincoln.edu", role: "teacher", tenant: "Lincoln Elementary", lastActive: "2026-05-12", status: "active" },
  { id: "u3", name: "David Reyes, SLP", email: "d.reyes@therapy.co", role: "therapist", tenant: "Northside Therapy", lastActive: "2026-05-11", status: "active" },
  { id: "u4", name: "Dr. Okafor", email: "okafor@oakland.k12", role: "district_admin", tenant: "Oakland Unified", lastActive: "2026-05-12", status: "active" },
  { id: "u5", name: "James Lee", email: "j.lee@lincoln.edu", role: "school_admin", tenant: "Lincoln Elementary", lastActive: "2026-05-10", status: "active" },
  { id: "u6", name: "Grandma Lee", email: "lee.family@email.com", role: "caregiver", tenant: "Hill Family", lastActive: "2026-05-09", status: "invited" },
];
export const districts: DistrictRow[] = [
  { id: "d1", name: "Oakland Unified", schools: 12, learners: 840, plan: "district", status: "live" },
  { id: "d2", name: "Riverside SD", schools: 5, learners: 320, plan: "district", status: "pilot" },
];

// ---------- Living IEP (IEPLifecycle.dc.html) ----------
export const goalBank: GoalBankItem[] = [
  { id: "gb1", domain: "Writing", standard: "CCSS.W.3.2", text: "Liam will write a complete sentence with correct capitalization and end punctuation in 4/5 trials." },
  { id: "gb2", domain: "SEL", standard: "CASEL", text: "Liam will identify and name his emotion using a feelings chart in 4/5 prompted opportunities." },
  { id: "gb3", domain: "Math", standard: "CCSS.3.NBT.A.2", text: "Liam will add and subtract within 1000 using strategies with 80% accuracy." },
  { id: "gb4", domain: "Reading", standard: "CCSS.RL.3.1", text: "Liam will answer who/what/where/when/why questions about a text with 80% accuracy." },
  { id: "gb5", domain: "Functional", standard: "Life Skills", text: "Liam will follow a 3-step visual schedule independently in 4/5 routines." },
];

/** Returns the living IEP for a caseload learner, or null (no access / no IEP on file). */
export const livingIep = (id: ID): LivingIEP | null => {
  const stu = students.find((x) => x.id === id);
  if (!stu || !stu.hasIep) return null;
  return {
    learnerId: id, learnerName: stu.name, initials: stu.initials, avatarColor: stu.avatarColor,
    grade: "Grade 3", caseManager: "Ms. Alvarez", schoolYear: "2025–26", status: "Active",
    reviewInDays: 34, nextReview: "May 26, 2026",
    eligibility: { primary: "Autism (AUT)", secondary: "Speech/Lang (SLI)", reevalDue: "Mar 2028" },
    completeness: { pct: 78, complete: 7, total: 9 },
    lastAutoUpdate: { at: "Today · 10:24 AM", source: "live reading session" },
    proposal: {
      id: "prop-1",
      title: "Reading goal is pacing ahead — raise target from 80% → 85% accuracy?",
      rationale: "Based on 4 consecutive probes above the aim line. Updates PLAAFP + goal if the team agrees.",
      appliesTo: "Reading goal + PLAAFP", agreed: 1, needed: 3, status: "open",
    },
    plaafp: [
      { id: "p1", area: "Reading", icon: "reading", text: "Liam reads CVC words and matches 9/10 letter sounds with calm focus. He decodes single-syllable words but loses stamina past ~6 minutes. Comprehension of main idea is emerging (65% across 8 probes).", evidence: ["48 lesson runs", "8 CBM probes"] },
      { id: "p2", area: "Mathematics", icon: "math", text: "Liam solves addition facts to 10 with 78% accuracy and is fluent with the number line. Subtraction with regrouping is not yet established. Responds well to visual/manipulative supports.", evidence: ["32 lesson runs", "6 probes"] },
      { id: "p3", area: "Communication", icon: "speech", text: "Uses 3–4 word phrases; articulation of /r/ and /s/ blends in progress (72% in therapy). Benefits from visual schedules and processing time before responding.", evidence: ["SLP notes", "12 sessions"] },
      { id: "p4", area: "Social / Behavioral", icon: "social", text: "Engages 1:1 and in pairs; transitions are challenging without a warning. Uses a self-regulation strategy when prompted in 4/5 opportunities. No significant behaviors of concern this period.", evidence: ["ABC logs", "Harmony data"] },
    ],
    goals: [
      { id: "g1", domain: "Reading", standard: "CCSS.RF.3.3", status: "On track", statusKind: "on_track", text: "By May 2026, given a grade-2 passage, Liam will decode multisyllabic words with 80% accuracy across 3 consecutive probes.", pct: 80, baseline: "55%", target: "80%", measure: "CBM oral reading", probes: "12 of 15", objectives: 3 },
      { id: "g2", domain: "Math", standard: "CCSS.3.OA.C.7", status: "Monitor", statusKind: "monitor", text: "By May 2026, Liam will solve single-digit subtraction with regrouping with 80% accuracy in 4/5 trials.", pct: 45, baseline: "20%", target: "80%", measure: "Work samples", probes: "9 of 20", objectives: 2 },
      { id: "g3", domain: "Speech", standard: "ASHA SLI", status: "On track", statusKind: "on_track", text: "Liam will produce /r/ and /s/ blends in structured tasks with 80% accuracy across 3 sessions.", pct: 72, baseline: "40%", target: "80%", measure: "Therapy probes", probes: "8 of 12", objectives: 2 },
    ],
    accommodations: [
      { id: "a1", name: "Extended time (1.5×)", detail: "On assignments and assessments", enabled: true },
      { id: "a2", name: "Text-to-speech / read-aloud", detail: "Non-reading content only", enabled: true },
      { id: "a3", name: "Visual schedule", detail: "Posted + in-app", enabled: true },
      { id: "a4", name: "Frequent sensory breaks", detail: "Every 10–15 minutes", enabled: true },
      { id: "a5", name: "Small-group setting", detail: "For new instruction", enabled: true },
    ],
    modifications: [
      "Reduced item count (50%) on assessments",
      "Grade 2 reading-level texts for Grade 3 content",
      "Alternate SEL curriculum (Harmony track)",
    ],
    serviceSummary: { minutesPerWeek: 340, deliveredPct: 94, providers: 3, medicaid: "$1,240" },
    services: [
      { id: "s1", name: "Specialized academic instruction", freq: "300 min/wk", setting: "Resource", provider: "Ms. Alvarez", deliveredPct: 96 },
      { id: "s2", name: "Speech-language therapy", freq: "60 min/wk", setting: "Pull-out", provider: "D. Reyes, SLP", deliveredPct: 92 },
      { id: "s3", name: "Occupational therapy", freq: "30 min/wk", setting: "Pull-out", provider: "K. Obi, OT", deliveredPct: 80 },
      { id: "s4", name: "Counseling (SEL)", freq: "30 min/wk", setting: "Push-in", provider: "Harmony + staff", deliveredPct: 100 },
    ],
    meetings: [
      { id: "m1", mon: "MAY", day: "26", title: "Annual IEP review", detail: "Full team · 60 min · Room 14 + video", tag: "Upcoming", tagKind: "upcoming" },
      { id: "m2", mon: "FEB", day: "12", title: "Progress review (Q2)", detail: "Held · notes attached", tag: "Complete", tagKind: "complete" },
      { id: "m3", mon: "NOV", day: "03", title: "Amendment — add OT", detail: "PWN issued · parent consented", tag: "Complete", tagKind: "complete" },
      { id: "m4", mon: "SEP", day: "08", title: "Annual IEP (prior year)", detail: "Signed by all members", tag: "Archived", tagKind: "archived" },
    ],
    signers: [
      { id: "sg1", name: "Sarah Hill", role: "Parent / Guardian", initials: "SH", avatarColor: "#10B981", signed: true, date: "May 2, 2026" },
      { id: "sg2", name: "Ms. Alvarez", role: "Case manager / Sp. Ed teacher", initials: "MA", avatarColor: "#0D9488", signed: true, date: "May 2, 2026" },
      { id: "sg3", name: "D. Reyes, SLP", role: "Related service provider", initials: "DR", avatarColor: "#BE185D", signed: false },
      { id: "sg4", name: "J. Okafor", role: "LEA representative", initials: "JO", avatarColor: "#7C3AED", signed: false },
    ],
    signLangs: "EN · ES · ZH",
  };
};

// ---------- Standards & progress monitoring (StandardsProgress.dc.html) ----------
export const learnerProgress = (id: ID): LearnerProgress | null => {
  const stu = students.find((x) => x.id === id);
  if (!stu || !stu.hasIep) return null;
  const scores = [55, 58, 57, 62, 64, 63, 68, 70, 72, 71, 76, 78];
  return {
    learnerId: id, learnerName: stu.name,
    framework: "CCSS", grade: "Grade 3", subject: "Reading", frameworks: "CCSS · TEKS · state SPED · WIDA",
    monitoring: {
      trendSlope: "+1.8/wk", trendNote: "Above aim line",
      probesCollected: 12, cadence: "Weekly cadence",
      decisionRule: "Continue", decisionRuleNote: "4-point rule",
      projection: "On pace", projectionNote: "Meets by May",
      chartTitle: "Oral reading fluency — CBM probe chart",
      scores, baseline: 55, goal: 90, weeks: scores.map((_, i) => `W${i + 1}`),
      probes: [
        { id: "pr1", date: "May 12", task: "Grade-2 passage · WCPM", score: 78 },
        { id: "pr2", date: "May 05", task: "Grade-2 passage · WCPM", score: 76 },
        { id: "pr3", date: "Apr 28", task: "Grade-2 passage · WCPM", score: 71 },
        { id: "pr4", date: "Apr 21", task: "Grade-2 passage · WCPM", score: 72 },
      ],
      method: { instrument: "AIMSweb-style CBM-R", cadence: "Weekly", decisionRule: "4 consecutive points", reliability: "Alt-form r = .92", normSource: "Grade-3 national" },
    },
    standards: [
      { id: "st1", code: "RF.3.3", desc: "Phonics & word recognition", lessons: 18, pct: 82, iep: true },
      { id: "st2", code: "RF.3.4", desc: "Read with sufficient fluency", lessons: 14, pct: 68, iep: true },
      { id: "st3", code: "RL.3.1", desc: "Ask & answer questions about text", lessons: 11, pct: 65, iep: false },
      { id: "st4", code: "RL.3.2", desc: "Recount stories; central message", lessons: 8, pct: 54, iep: false },
      { id: "st5", code: "RI.3.1", desc: "Questions about informational text", lessons: 6, pct: 48, iep: false },
      { id: "st6", code: "L.3.4", desc: "Determine word meanings", lessons: 9, pct: 71, iep: false },
    ],
    trace: {
      time: "Today · 10:24 AM",
      decision: "Lowered reading passage difficulty from L2 → L1 and inserted a sensory break.",
      steps: [
        { id: "ts1", stage: "Signal", kind: "signal", title: "3 consecutive miss-reads + rising response latency", detail: "Liam's accuracy on the L2 passage dropped to 58% and average response time rose 40% over 4 minutes — engagement signals from the live session." },
        { id: "ts2", stage: "Profile", kind: "profile", title: "Brain Clone: 10-min focus window, sound-sensitive", detail: "Current learning profile flags a short focus window and a preference for a sensory break before frustration escalates." },
        { id: "ts3", stage: "Rule", kind: "rule", title: "Difficulty-down + regulate (confidence 0.88)", detail: "Policy: when accuracy < 60% AND latency rising AND within focus-window limit → step difficulty down one level and offer a regulation break. Aligned to IEP self-regulation goal." },
        { id: "ts4", stage: "Action", kind: "action", title: "Passage L2 → L1 · sensory break offered", detail: "Liam accepted the break, returned, and read the L1 passage at 89% accuracy. Result logged to the reading goal and the IEP progress trend." },
      ],
    },
  };
};

// ---------- Integrations & data (Integrations.dc.html) ----------
export const integrationsData: IntegrationsData = {
  district: "Oakland Unified",
  rostering: [
    { id: "clever", name: "Clever", mark: "C", brand: "#4274F6", detail: "Roster + SSO · auto-provisions learners", connected: true, records: "1,584", lastSync: "8 min ago" },
    { id: "classlink", name: "ClassLink", mark: "CL", brand: "#1D4ED8", detail: "OneRoster 1.2 · nightly sync", connected: true, records: "1,584", lastSync: "2 hrs ago" },
    { id: "google", name: "Google Classroom", mark: "G", brand: "#EA4335", detail: "Roster + SSO + assignment sync", connected: false },
    { id: "saml", name: "SAML / OIDC SSO", mark: "🔐", brand: "#0F172A", detail: "Azure AD · district identity provider", connected: true, records: "1,820", lastSync: "5 min ago" },
  ],
  writeback: [
    { id: "powerschool", name: "PowerSchool", icon: "sis", iconBg: "#EFF6FF", detail: "Grade & attendance write-back to the SIS.", status: "Active", statusKind: "active" },
    { id: "canvas", name: "Canvas LMS", icon: "lms", iconBg: "#FEF2F2", detail: "LTI 1.3 grade passback to the gradebook.", status: "Active", statusKind: "active" },
    { id: "campus", name: "Infinite Campus", icon: "campus", iconBg: "#F0FDF4", detail: "IEP service-minute & progress sync.", status: "Available", statusKind: "available" },
  ],
  specs: ["OneRoster 1.2", "LTI 1.3", "SAML 2.0 / OIDC", "Clever Secure Sync", "Caliper 1.2", "QTI 3.0"],
  analytics: {
    kpis: [
      { label: "Active learners", value: "1,584", note: "+4.2% MoM", color: "#7C3AED", noteUp: true },
      { label: "Goals on track", value: "82%", note: "+6 pts", color: "#10B981", noteUp: true },
      { label: "Avg. mastery growth", value: "+11%", note: "per quarter", color: "#0EA5E9" },
      { label: "IDEA service compliance", value: "96%", note: "minutes delivered", color: "#D97706" },
    ],
    subgroups: [
      { id: "iep", name: "Students with IEPs", growth: "+13%", n: 312, pct: 13 },
      { id: "el", name: "English learners", growth: "+10%", n: 248, pct: 10 },
      { id: "frl", name: "Free/reduced lunch", growth: "+11%", n: 640, pct: 11 },
      { id: "gen", name: "General education", growth: "+9%", n: 1100, pct: 9 },
      { id: "504", name: "504 plans", growth: "+14%", n: 96, pct: 14 },
    ],
    exports: [
      { id: "idea", name: "IDEA Part B compliance report", detail: "Service minutes, timelines, outcomes", cta: "PDF", icon: "idea" },
      { id: "title1", name: "Title I outcomes export", detail: "Subgroup growth · CSV", cta: "CSV", icon: "title1" },
      { id: "cohort", name: "Cohort mastery analytics", detail: "By school, grade, standard", cta: "XLSX", icon: "cohort" },
      { id: "ferpa", name: "Full data export (FERPA)", detail: "Scoped, audit-logged", cta: "Request", icon: "ferpa" },
    ],
  },
};

// ---------- Trust, safety & accessibility (TrustSafety.dc.html) ----------
export const trustSafety: TrustSafetyData = {
  reviewQueue: [],
  ai: {
    kpis: [
      { label: "Messages screened", value: "2.4M", note: "last 30 days", color: "#7C3AED" },
      { label: "Blocked / redirected", value: "318", note: "0.013% rate", color: "#D97706" },
      { label: "Human review queue", value: "7", note: "awaiting", color: "#EF4444" },
      { label: "Groundedness", value: "99.2%", note: "cited to curriculum", color: "#10B981", noteUp: true },
    ],
    guardrails: [
      { id: "filter", name: "Age-appropriate content filter", detail: "Blocks unsafe topics before generation", icon: "filter", iconBg: "#F3EEFE", enabled: true },
      { id: "halluc", name: "Hallucination guardrail", detail: "Answers grounded + cited to curriculum", icon: "grounded", iconBg: "#EFF6FF", enabled: true },
      { id: "pii", name: "PII redaction", detail: "Strips personal info from prompts + logs", icon: "pii", iconBg: "#ECFDF5", enabled: true },
      { id: "tone", name: "Tone & encouragement policy", detail: "Calm, neuro-affirming, never punitive", icon: "tone", iconBg: "#FEF7E6", enabled: true },
      { id: "human", name: "Human-in-the-loop review", detail: "Flagged outputs queue for an educator", icon: "human", iconBg: "#FEF2F2", enabled: true },
    ],
  },
  a11y: {
    levels: [
      { tier: "L1", name: "Emerging", desc: "AAC, switch & symbol access", color: "#DC2626", active: false },
      { tier: "L2", name: "Developing", desc: "Guided, high-support, audio-first", color: "#D97706", active: false },
      { tier: "L3", name: "Expanding", desc: "Visual + text, scaffolded", color: "#7C3AED", active: true },
      { tier: "L4", name: "Bridging", desc: "Text-forward, light support", color: "#0EA5E9", active: false },
      { tier: "L5", name: "Independent", desc: "Full autonomy, stretch goals", color: "#10B981", active: false },
    ],
    access: [
      { id: "switch", name: "Switch access (1–2 switch)", detail: "Auto-scan + step-scan", icon: "switch", status: "on" },
      { id: "gaze", name: "Eye-gaze / dwell select", detail: "Tobii + built-in dwell", icon: "gaze", status: "on" },
      { id: "partner", name: "Partner-assisted scanning", detail: "Adult-supported selection", icon: "partner", status: "on" },
      { id: "sr", name: "Screen reader (ARIA)", detail: "VoiceOver · TalkBack · NVDA", icon: "sr", status: "on" },
      { id: "tts", name: "Text-to-speech / read-aloud", detail: "Word + sentence highlight", icon: "tts", status: "on" },
    ],
  },
  audit: [
    { id: "au1", time: "10:24:07", actor: "AIVO Engine", action: "Adapted lesson difficulty L2→L1", subject: "Liam Hill", result: "OK" },
    { id: "au2", time: "10:18:55", actor: "Ms. Alvarez", action: "Viewed IEP record", subject: "Liam Hill", result: "OK" },
    { id: "au3", time: "09:51:02", actor: "Content filter", action: "Blocked unsafe topic in chat", subject: "Maya Chen", result: "Blocked" },
    { id: "au4", time: "09:30:44", actor: "Sarah Hill", action: "Exported family data (FERPA)", subject: "Self", result: "OK" },
    { id: "au5", time: "08:47:19", actor: "D. Reyes, SLP", action: "Signed IEP goal contribution", subject: "Liam Hill", result: "OK" },
    { id: "au6", time: "08:12:30", actor: "Platform Admin", action: "Impersonated user (support)", subject: "parent#4821", result: "OK" },
    { id: "au7", time: "07:58:01", actor: "Safety monitor", action: "Escalated crisis language → counselor", subject: "redacted", result: "Blocked" },
  ],
  certs: [
    { id: "soc2", name: "SOC 2 Type II", detail: "Annual audit · report on file", status: "Certified", statusKind: "certified", icon: "soc2", iconBg: "#ECFDF5", iconColor: "#059669" },
    { id: "coppa", name: "COPPA", detail: "Verifiable parental consent", status: "Compliant", statusKind: "certified", icon: "coppa", iconBg: "#F3EEFE", iconColor: "#7C3AED" },
    { id: "ferpa", name: "FERPA", detail: "Education-record safeguards", status: "Compliant", statusKind: "certified", icon: "ferpa", iconBg: "#EFF6FF", iconColor: "#2563EB" },
    { id: "wcag", name: "WCAG 2.2 AA", detail: "VPAT published", status: "Conformant", statusKind: "certified", icon: "wcag", iconBg: "#EEF2FF", iconColor: "#4F46E5" },
    { id: "gdpr", name: "GDPR / state privacy", detail: "Data rights & residency", status: "Aligned", statusKind: "certified", icon: "gdpr", iconBg: "#FEF7E6", iconColor: "#D97706" },
    { id: "hecvat", name: "HECVAT", detail: "Higher-ed security review", status: "On file", statusKind: "onfile", icon: "hecvat", iconBg: "#F1F5F9", iconColor: "#64748B" },
  ],
};

// ---------- Content Studio (ContentStudio.dc.html) ----------
export const contentStudio: ContentStudioData = {
  kpis: [
    { label: "Published lessons", value: "1,842", note: "", color: "#10B981" },
    { label: "In review", value: "23", note: "", color: "#D97706" },
    { label: "Drafts", value: "58", note: "", color: "#7C3AED" },
    { label: "Standards covered", value: "91%", note: "", color: "#0EA5E9" },
  ],
  lessons: [
    { id: "l1", title: "Blending two-letter sounds", tutor: "Sage", tutorColor: "#10B981", subject: "Reading", standard: "RF.1.2", level: "L1–L4", status: "Published", statusKind: "published" },
    { id: "l2", title: "Counting on the number line", tutor: "Nova", tutorColor: "#7C3AED", subject: "Math", standard: "1.OA.C.5", level: "L2–L5", status: "Published", statusKind: "published" },
    { id: "l3", title: "Naming feelings with faces", tutor: "Harmony", tutorColor: "#EC4899", subject: "SEL", standard: "CASEL", level: "L1–L3", status: "In review", statusKind: "review" },
    { id: "l4", title: "The water cycle", tutor: "Spark", tutorColor: "#F59E0B", subject: "Science", standard: "2-ESS2", level: "L3–L5", status: "Draft", statusKind: "draft" },
    { id: "l5", title: "Cause and effect (pre-symbolic)", tutor: "Sage", tutorColor: "#10B981", subject: "Reading", standard: "Pre-K", level: "L1", status: "Published", statusKind: "published" },
    { id: "l6", title: "Sorting living vs non-living", tutor: "Spark", tutorColor: "#F59E0B", subject: "Science", standard: "K-LS1", level: "L2–L4", status: "In review", statusKind: "review" },
  ],
  editor: {
    title: "Blending two-letter sounds into words",
    objective: "Given two-letter blends, the learner will read short CVC words aloud with 80% accuracy.",
    steps: [
      { id: "s1", n: 1, type: "Warm-up", kind: "warmup", text: "Cloud Coach greets the learner and reviews single letter sounds (m, a, t)." },
      { id: "s2", n: 2, type: "Teach", kind: "teach", text: "Animate blending “m” + “a” → “ma” with synchronized audio and highlight." },
      { id: "s3", n: 3, type: "Practice", kind: "practice", text: "Learner taps the picture that matches the blended word (word-match surface)." },
      { id: "s4", n: 4, type: "Check", kind: "check", text: "Three-item check; results log to the reading goal and progress trend." },
    ],
    tutorName: "Sage", tutorEmoji: "📚", tutorSubject: "ELA / Reading", surface: "Word match",
    standards: [
      { label: "CCSS.RF.1.2", kind: "standard" },
      { label: "IEP: Phonics", kind: "iep" },
    ],
    activeLevels: [1, 2, 3, 4],
  },
  reviewQueue: [
    { id: "r1", title: "Naming feelings with faces", tutor: "Harmony", tutorColor: "#EC4899", standard: "CASEL", author: "M. Alvarez", when: "2 hrs ago", checks: [{ label: "Standards", ok: true }, { label: "A11y pending", ok: false }] },
    { id: "r2", title: "Sorting living vs non-living", tutor: "Spark", tutorColor: "#F59E0B", standard: "K-LS1", author: "AI draft", when: "5 hrs ago", checks: [{ label: "Standards", ok: true }, { label: "Reading level", ok: true }] },
    { id: "r3", title: "Skip counting by 5s", tutor: "Nova", tutorColor: "#7C3AED", standard: "2.NBT.A.2", author: "J. Park", when: "Yesterday", checks: [{ label: "Standards", ok: true }, { label: "A11y pending", ok: false }] },
    { id: "r4", title: "Sight words: set 3", tutor: "Sage", tutorColor: "#10B981", standard: "RF.1.3", author: "AI draft", when: "Yesterday", checks: [{ label: "Standards", ok: true }, { label: "Reading level", ok: true }] },
  ],
};
