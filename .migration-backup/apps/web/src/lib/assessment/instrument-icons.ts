/**
 * Web-only icon map for the shared assessment instrument (lucide-react).
 *
 * Kept separate from instrument.ts so the instrument DATA (sections, option ids,
 * helpers) stays dependency-free and can be imported by the mobile app — which
 * renders its own icons/emoji — without pulling lucide-react into that bundle.
 */
import {
  Calculator, BookOpen, PenLine, FlaskConical, Users, Code2, Blocks, Palette, Music, Rocket,
  Trophy, Volume2, Sun, Hand, Wind, Activity, VolumeX, ListChecks, Timer, Circle, Star, Target,
  type LucideIcon,
} from "lucide-react";

export const ASSESSMENT_ICONS: Record<string, LucideIcon> = {
  math: Calculator, reading: BookOpen, writing: PenLine, science: FlaskConical, social: Users, coding: Code2,
  booksStories: BookOpen, building: Blocks, artDrawing: Palette, music: Music, space: Rocket, sports: Trophy,
  loudNoises: Volume2, brightLights: Sun, crowds: Users, textures: Hand, smells: Wind, touch: Hand,
  movementBreaks: Activity, quietSpace: VolumeX, shortTasks: ListChecks, visualTimer: Timer, fidgetToy: Circle, rewards: Star,
  readingConfidence: BookOpen, stayingFocused: Target, enjoyingMath: Calculator, writingSpelling: PenLine, makingFriends: Users, independence: Star,
};
