"use client";
import {
  Activity,
  BookOpen,
  Calculator,
  Code2,
  Compass,
  FlaskConical,
  Globe,
  Heart,
  Landmark,
  Languages,
  Leaf,
  MessageCircle,
  Music,
  Palette,
  PenTool,
  Wrench,
} from "lucide-react";
import { normalizeSubjectId } from "@/lib/subjects/canonical";
import { subjectKeyForTutor } from "./subject-identity";

export interface SubjectIconProps {
  subjectKey?: string | null;
  tutorId?: string | null;
  kind?: string | null;
  className?: string;
}

export function SubjectIcon({ subjectKey, tutorId, kind, className }: SubjectIconProps) {
  if (kind === "calm" || kind === "reset") {
    return <Leaf aria-hidden className={className} />;
  }
  if (kind === "discovery") {
    return <Compass aria-hidden className={className} />;
  }
  const raw = subjectKey ?? (tutorId ? subjectKeyForTutor(tutorId) : null);
  const normalized = raw ? (raw.trim().toLowerCase() === "writing" ? "writing" : normalizeSubjectId(raw)) : null;

  switch (normalized) {
    case "math":
      return <Calculator aria-hidden className={className} />;
    case "writing":
      return <PenTool aria-hidden className={className} />;
    case "reading":
      return <BookOpen aria-hidden className={className} />;
    case "science":
      return <FlaskConical aria-hidden className={className} />;
    case "social-studies":
      return <Landmark aria-hidden className={className} />;
    case "coding":
      return <Code2 aria-hidden className={className} />;
    case "speech":
      return <MessageCircle aria-hidden className={className} />;
    case "social":
      return <Heart aria-hidden className={className} />;
    case "geography":
      return <Globe aria-hidden className={className} />;
    case "music":
      return <Music aria-hidden className={className} />;
    case "physical-education":
      return <Activity aria-hidden className={className} />;
    case "world-languages":
      return <Languages aria-hidden className={className} />;
    case "engineering":
      return <Wrench aria-hidden className={className} />;
    case "executive-function":
    case "life":
      return <Compass aria-hidden className={className} />;
    case "art":
      return <Palette aria-hidden className={className} />;
    default:
      return <BookOpen aria-hidden className={className} />;
  }
}
