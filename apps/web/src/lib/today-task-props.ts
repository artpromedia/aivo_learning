import type { ReactNode } from "react";
import type { TodayTask, TodayTasksVM } from "@aivo/tutor-surface-protocol";

export interface TodayTasksProps {
  vm: TodayTasksVM | null;
  onActivate: (task: TodayTask) => void;
  onTaskFocus?: (taskId: string) => void;
  onRefresh: () => void;
  onChoose: (task: TodayTask, choiceId: string) => Promise<void>;
  choices: Record<string, readonly { id: string; title: string }[]>;
  choiceBusy?: boolean;
  pending?: boolean;
  loading?: boolean;
  workAttention?: boolean;
  failure?: string | null;
  syncPending?: boolean;
  onRetrySync: () => Promise<void>;
  minimumTarget?: number;
  pictureFirst?: boolean;
  theme?: "light" | "dark" | "high-contrast";
  secondary?: ReactNode;
}
