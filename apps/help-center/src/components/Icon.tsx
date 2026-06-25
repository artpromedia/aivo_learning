import {
  Rocket, Brain, UsersRound, Building2, ShieldCheck, CreditCard, Sparkles,
  GraduationCap, Puzzle, HeartHandshake, Accessibility, KeyRound, ClipboardList,
  Network, Wrench, Smartphone, Activity, LifeBuoy, type LucideIcon,
} from "lucide-react";

/** Category icon names (strings in content) → lucide components, decorative by default. */
const ICONS: Record<string, LucideIcon> = {
  Rocket, Brain, UsersRound, Building2, ShieldCheck, CreditCard, Sparkles,
  GraduationCap, Puzzle, HeartHandshake, Accessibility, KeyRound, ClipboardList,
  Network, Wrench, Smartphone, Activity, LifeBuoy,
};

export function CategoryIcon({ name, className, color }: { name: string; className?: string; color?: string }) {
  const Cmp = ICONS[name] ?? LifeBuoy;
  return <Cmp className={className} style={color ? { color } : undefined} aria-hidden />;
}
