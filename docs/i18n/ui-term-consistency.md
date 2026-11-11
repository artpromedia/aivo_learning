# UI term consistency: one rendering per language

The UI catalogs (`apps/web/messages/*.json`, also read by the mobile app) were
translated by machine in batches, and each batch followed the strings next to
it. Two product terms ended up with two or three renderings in most languages:
"case manager" and "learner".

`scripts/i18n/ui-term-consistency.mjs` now holds each catalog to one working
rendering per term. **The working renderings are the ones each catalog already
used most. They were chosen by count, not by a native speaker, and nothing in
this document has been reviewed by one.** The check makes a catalog consistent
with itself. It does not make a rendering right.

## Working renderings

| Language | learner | case manager |
|---|---|---|
| Spanish | estudiante | gestor de casos |
| French | apprenant | gestionnaire de dossier |
| Portuguese (Brazil) | aluno | gestor de casos |
| German | Lernende:r (label), der/die Lernende in sentences | Fallmanager |
| Chinese | 学习者 | 个案管理者 |
| Japanese | 学習者 | ケースマネージャー |
| Korean | 학습자 | 사례 관리자 |
| Arabic | متعلّم (written with the shadda) | مدير الحالة |
| Hindi | शिक्षार्थी | केस मैनेजर |

The same renderings are in `docs/i18n/translation-glossary.json` under
`learner` and `caseManager` with status `machine_draft`. Only `approved` and
`published` glossary slots bind the content translation pipeline, so these
bind nothing until a reviewer promotes them.

## What the check does

For every string whose English uses the term:

- the translation must not contain one of the other renderings the catalog
  used (listed per language in `ui-term-consistency.config.json`);
- a string that *is* the term ("Learner", "Case managers") must use the
  working rendering. It may say more than the bare label: a fragment placed
  inside another sentence ("this learner profile") and a fuller label
  ("learner count") are left as they are.

A rendering that correctly translates another English word in the same string
is not a finding: a string that says both "learner" and "student" may keep the
word for student.

`ui-term-consistency-baseline.json` lists the accepted exceptions, each with a
reason. An entry that no longer matches a finding fails the check, so the list
only shrinks. There are two today.

Run it with `pnpm i18n:ui-terms`; CI runs it and its tests.

## What was changed (1,598 strings)

| Language | Strings changed | How |
|---|---|---|
| Arabic | 424 | 417 are the same word written with the shadda; 7 replaced a word for student or a different word for case manager |
| Portuguese | 307 | estudante, aprendiz → aluno; three other case-manager renderings |
| French | 274 | élève → apprenant; three other case-manager renderings |
| Chinese | 172 | 学员, 学生 → 学习者; two other case-manager renderings |
| Hindi | 171 | लर्नर, विद्यार्थी, सीखने वाले → शिक्षार्थी, with oblique plurals |
| German | 72 | slash and bracket gender notations → colon; "lernende Person", "fallverantwortliche Person" |
| Korean | 62 | 학생 → 학습자 with the following particle; 사례 담당자 |
| Spanish | 59 | alumno, aprendiz → estudiante; three other case-manager renderings |
| Japanese | 57 | 生徒 → 学習者; ケース担当者 |

Chinese, Japanese, the Arabic spelling and the German notation were changed by
script, because the swap needs no grammar change. The other languages were
edited string by string against the English, changing the term and what
grammar required (articles, agreement, particles, case). Every changed string
still parses as an ICU message with the same arguments, plural branches and
tags as before, and no key was added, removed or moved.

## For a native-speaker reviewer

The whole set needs review. These are the places where the consistent choice
is most likely to be the wrong one:

- **French `auth.start.learner`** ("I'm a learner"): "Je suis élève" became
  "Je suis apprenant". "Élève" was gender-neutral; "apprenant" is masculine,
  and the catalog has no feminine form.
- **German parent-facing labels**: `parent.learners.title` "Kinder" became
  "Lernende" and `marketing.tutorDetail.exampleChild` "Kind" became
  "Lernende:r". Consistent, and less warm.
- **German sentences use the generic masculine** ("einen Lernenden"), which is
  what the catalog did most. The colon notation is used for labels only.
  Notations the check does not match remain: "Lernende(n)", "Lernende/n",
  "diese/n Lernende/n".
- **German `Lernende:r: {name}`** puts a colon after the colon notation.
- **Portuguese `parent.messages.participants.roles.learner`** is now "aluno"
  beside "professor(a)" and "cuidador(a)" in the same list.
- **Spanish "gestor de casos"** replaced a feminine "administradora de caso"
  in two family-facing strings; the catalog never used "gestora". Three
  strings say "gestor de caso" (singular), which the check accepts as neither
  working nor avoided.
- **Spanish "alumnado"** (nine strings) is a collective for learners and is
  not on the avoid list.
- **Korean "담당 학습자 목록"** now renders "caseload" where the English also
  says learner; strings that say only "caseload" still read "담당 학생 목록".
- **Hindi**: `learningExperience.supportRequests.attributionLearner` produces
  "की की" when inserted (as `attributionAdult` already did);
  `entryCheck.adult.what` was ungrammatical before the swap and still is.
- **Strings whose English says both learner and student** are exempt and were
  not examined: eight in French, three in Spanish.

## Not covered

Only `apps/web/messages` is checked. The help center and the platform admin
app have their own catalogs. Only the two terms named above are held to one
rendering; other terms may drift in the same way.
