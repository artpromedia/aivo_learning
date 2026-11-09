"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { subjectLabel, type ThreadSubject } from "./threadScope";

/**
 * next-intl binding of the shared `subjectLabel` (D01 §2): the "about
 * {child}" / "Household · not about one child" / "About a learner not in your
 * list" caption every web messaging surface renders — the parent inbox and
 * the role inboxes alike — so which child a thread is about is said with the
 * same words, from the same rule, in every access state. The Expo screen
 * calls the pure function with its own translator.
 */
export function useSubjectLabel(): (subject: ThreadSubject) => string {
  const t = useTranslations("parent.messages");
  return React.useCallback((subject: ThreadSubject) => subjectLabel(subject, t), [t]);
}
