/** The host decides assignment order, availability, supports and the progress
 * a learner may see. The presentation layer neither selects tasks nor awards progress. */
export interface TodayPlanAssignment {
  /** Stable host assignment occurrence. */
  id: string;
  title: string;
  subject: string;
  goal: string;
  status: 'ready' | 'in-progress' | 'complete' | 'unavailable';
  gradeLabel?: string;
  issuerLabel?: string;
  progress?: string;
  workPreview?: string;
  supports?: readonly string[];
  /** Preserve exact resume identity if the host uses a separate session. */
  sessionId?: string;
  unavailableReason?: string;
}
export interface TodayRevisionMilestone {
  id: string;
  assignmentId: string;
  text: string;
  receiptId: string;
  verified: true;
}
export interface TodayPlan {
  primary: TodayPlanAssignment | null;
  others?: readonly TodayPlanAssignment[];
  milestones?: readonly TodayRevisionMilestone[];
  dayLabel?: string;
  emptyMessage?: string;
}
export interface TodayPlanScreenProps {
  plan: TodayPlan;
  onOpenAssignment: (assignment: TodayPlanAssignment) => void;
}
export const todayPlanLabels = {
  ready: { status: 'Ready to start', action: 'Start activity' },
  'in-progress': { status: 'In progress', action: 'Resume activity' },
  complete: { status: 'Completed', action: 'Review work' },
  unavailable: { status: 'Unavailable', action: 'Unavailable' },
} as const;
export function otherTodayAssignments(plan: TodayPlan): TodayPlanAssignment[] {
  const seen = new Set(plan.primary ? [plan.primary.id] : []);
  return (plan.others ?? []).filter((assignment) => {
    if (!assignment.id || seen.has(assignment.id)) return false;
    seen.add(assignment.id);
    return true;
  });
}
export function milestonesForAssignment(
  plan: TodayPlan,
  assignmentId: string,
): TodayRevisionMilestone[] {
  const receipts = new Set<string>();
  return (plan.milestones ?? []).filter((milestone) => {
    if (milestone?.assignmentId !== assignmentId || milestone.verified !== true)
      return false;
    if (typeof milestone.receiptId !== 'string' || !milestone.receiptId.trim())
      return false;
    if (typeof milestone.text !== 'string' || !milestone.text.trim())
      return false;
    if (receipts.has(milestone.receiptId)) return false;
    receipts.add(milestone.receiptId);
    return true;
  });
}
export function assignmentContext(item: TodayPlanAssignment): string {
  return [item.gradeLabel, item.subject, item.issuerLabel]
    .filter(Boolean)
    .join(' · ');
}
