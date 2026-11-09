import { Bot } from "lucide-react";
import { cn } from "@/lib/cn";

const TUTOR_SLUGS = new Set([
  "atlas",
  "cadence",
  "chrono",
  "compass",
  "echo",
  "forge",
  "harmony",
  "lingua",
  "muse",
  "nova",
  "pixel",
  "sage",
  "spark",
  "vigor",
]);

type TutorAvatarProps = {
  slug: string;
  size: number;
  className?: string;
  reduced?: boolean;
};

export function TutorAvatar({ slug, size, className, reduced = false }: TutorAvatarProps) {
  const knownTutor = TUTOR_SLUGS.has(slug);
  return (
    <span
      aria-hidden="true"
      className={cn("inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full", className)}
      style={{ width: size, height: size }}
    >
      {knownTutor ? (
        <img
          src={`/assets/tutors/${slug}${reduced ? "-reduced.svg" : ".png"}`}
          alt=""
          aria-hidden="true"
          width={size}
          height={size}
          className="h-full w-full object-cover"
          decoding="async"
        />
      ) : (
        <Bot size={size * 0.65} strokeWidth={1.75} aria-hidden="true" />
      )}
    </span>
  );
}
