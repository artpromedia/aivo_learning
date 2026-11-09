import { CaregiverGoalsView } from "@/components/caregiver/CaregiverViews";
import { CaregiverIepAdvisory } from "@/components/iep/caregiver/CaregiverIepAdvisory";

export default function CaregiverGoalsPage() {
  return (
    <div>
      <CaregiverGoalsView />
      {/* ADR 0010 advisory surface: observations, acknowledge, tasks, updates —
          approve/consent/sign controls are structurally absent for caregivers. */}
      <CaregiverIepAdvisory />
    </div>
  );
}
