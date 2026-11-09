import type { LessonRewards } from "@/lib/api/lesson-shell";

/**
 * FX02: the BX04 award echoed by the lesson-shell complete response, handed
 * from the stage's completion card to the celebration screen. The client
 * never awards XP itself; null means the echo failed and the screen shows no
 * reward numbers rather than a guessed one.
 */
let last: LessonRewards | null = null;

export function rememberLessonRewards(rewards: LessonRewards | null | undefined): void {
  last = rewards ?? null;
}

export function lastLessonRewards(): LessonRewards | null {
  return last;
}
