/**
 * AIVO Frontend — Mock fixtures (Phase 1)
 * ------------------------------------------------------------------
 * Sample data for the mock API. Mirrors the values shown in the design
 * screens. Replace sample avatars/names with real records in Phase 3.
 * Functions take an id so screens can be exercised per learner.
 */
import type {
  Learner, LearnerEngagement, MasteryMap, IEP, BrainProfile, Conversation,
  Message, Report, Recommendation, TeamMember, Invite, Session, CalendarEvent,
  BillingState, BillingPlan, Invoice, Tutor, LessonRun, Notification,
  ActivityEvent, ParentAssessment, Kpi, AdminUser, DistrictRow, ID,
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

export const adminKpis: Kpi[] = [
  { label: "Tenants", value: "14", delta: "+5", trend: [9,10,11,12,12,13,14] },
  { label: "Users", value: "1,661", delta: "+1,646", trend: [15,200,600,1100,1400,1600,1661] },
  { label: "Learners", value: "1,584", delta: "+25", trend: [1400,1450,1500,1540,1560,1575,1584] },
  { label: "AI cost (24h)", value: "$0.00", delta: "+$0.00", trend: [0,0,0,0,0,0,0] },
];
export const adminUsers: AdminUser[] = [
  { id: "u1", name: "Sarah Hill", email: "sarah.hill@example.com", role: "parent", tenant: "Family", lastActive: "2026-05-12", status: "active" },
  { id: "u2", name: "Ms. Alvarez", email: "alvarez@lincoln.edu", role: "teacher", tenant: "Lincoln Elementary", lastActive: "2026-05-12", status: "active" },
];
export const districts: DistrictRow[] = [
  { id: "d1", name: "Oakland Unified", schools: 12, learners: 840, plan: "district", status: "live" },
  { id: "d2", name: "Riverside SD", schools: 5, learners: 320, plan: "district", status: "pilot" },
];
