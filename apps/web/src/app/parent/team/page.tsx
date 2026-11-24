import { redirect } from "next/navigation";
import { workspaceHref } from "@/components/adult-workspace/route";

// A learner relationship must be selected before viewing or changing its team.
export default function ParentTeamPage() {
  redirect(workspaceHref({ screen: "AC1", subview: "team" }));
}
