import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import styles from "./TeacherSurface.module.css";

/** Teacher-only visual boundary around shared, behaviour-owning components. */
export function TeacherSurface({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn(styles.surface, className)}>{children}</div>;
}
