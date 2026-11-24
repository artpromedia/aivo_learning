"use client";
import * as React from "react";
import type { RosterStudent } from "@/lib/contracts/types";
import { AdultWorkspaceEntry } from "@/components/adult-workspace/Entry";
import { Modal } from "@/components/primitives/Modal";

export function InviteParentModal({ open, onClose, students }: {
  open: boolean; onClose: () => void; students: RosterStudent[];
}) {
  const [learnerId, setLearnerId] = React.useState("");
  React.useEffect(() => { if (!open) setLearnerId(""); }, [open]);
  const learner = students.find(row => row.id === learnerId);
  return <Modal open={open} onClose={onClose} size="md" title="Request a guardian connection"
    description="The school checks its guardian contact. The named parent must then personally confirm.">
    <label className="grid gap-2">Roster learner<select value={learner?.id ?? ""} onChange={event => setLearnerId(event.target.value)}
      className="min-h-11 rounded-input border border-default bg-card p-2">
      <option value="">Choose a learner</option>{students.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
    {learner && <AdultWorkspaceEntry route={{screen:"INV1",subview:"guardian-request",learnerId:learner.id,source:"district"}}>Review guardian request</AdultWorkspaceEntry>}
  </Modal>;
}
