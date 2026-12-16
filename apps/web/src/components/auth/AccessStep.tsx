import type { ReactNode } from "react";
import { KeyRound, Layers, LockKeyhole, ShieldCheck, UserRoundSearch } from "lucide-react";
import styles from "./AccessStep.module.css";

const icons = {
  recovery: KeyRound,
  security: ShieldCheck,
  verify: LockKeyhole,
  review: UserRoundSearch,
  context: Layers,
};

/** Only the switched page mounts this treatment, inside the guarded access frame. */
export function AccessStep({
  step,
  children,
}: {
  step: keyof typeof icons;
  children: ReactNode;
}) {
  const Icon = icons[step];
  return (
    <div className={styles.step} data-access-step={step}>
      <span className={styles.icon} aria-hidden>
        <Icon />
      </span>
      {children}
    </div>
  );
}
