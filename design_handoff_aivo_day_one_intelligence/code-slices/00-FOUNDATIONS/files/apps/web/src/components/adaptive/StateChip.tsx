import type { ChipTone } from '@aivo/adaptive-states';
import { chipToneClasses } from '@aivo/adaptive-states';

export function StateChip({ tone, children }: { tone: ChipTone; children: React.ReactNode }) {
  return (
    <span className={'inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ' + chipToneClasses[tone]}>
      {children}
    </span>
  );
}
