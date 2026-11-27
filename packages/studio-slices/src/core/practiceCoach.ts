import { createContext, useEffect, useRef, useState, type ComponentType } from "react";

export interface PracticeAttempt {
  id: string;
  at: number;
  outcome: "revise" | "matched";
  choice: boolean;
}
export interface PracticeCoachProps {
  attempt?: PracticeAttempt;
  hint?: string | null;
  feedback?: string | null;
  canRevise?: boolean;
  onRevise?: () => void;
}
// An edit or a saved draft never counts as another check. This feedback is local
// to the current step and has no effect on credit, navigation or timers.
export function usePracticeCoach(attempt?: PracticeAttempt) {
  const previous = useRef<PracticeAttempt | undefined>(undefined);
  const [cue, setCue] = useState<"effort" | "revised" | "pause">();
  useEffect(() => {
    if (!attempt || attempt.id === previous.current?.id) return;
    const last = previous.current;
    previous.current = attempt;
    if (attempt.outcome === "matched") {
      setCue(last?.outcome === "revise" ? "revised" : undefined);
    } else {
      const interval = last ? attempt.at - last.at : Infinity;
      setCue(attempt.choice && last?.choice && last.outcome === "revise" &&
        interval >= 0 && interval < 3000 ? "pause" : "effort");
    }
  }, [attempt]);
  return cue;
}

export const StudioPracticeCoach = createContext<ComponentType<PracticeCoachProps> | null>(null);
