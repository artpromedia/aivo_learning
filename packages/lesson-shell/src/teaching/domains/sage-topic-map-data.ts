import type { SageTopic } from "./sage-topic-map.js";

export const SAGE_TOPIC_MAP_DATA: readonly SageTopic[] = [
  {
    "skillId": "aivo.writing.1.fix-wrong-letter",
    "subject": "writing",
    "grade": "1",
    "subDomain": "handwriting-transcription",
    "label": "Fix just the letter that went wrong",
    "universeRefs": [
      "u.writing.aivo.handwriting-transcription.1.fix-wrong-letter"
    ],
    "frameworkRefs": [],
    "family": "WRITE-01",
    "kind": "letter_formation",
    "mode": "letter_correction",
    "spec": {
      "kind": "letter_formation",
      "family": "WRITE-01",
      "mode": "letter_correction",
      "grade": "1",
      "variant": 0
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "aivo.writing.1.print-letters-memory",
    "subject": "writing",
    "grade": "1",
    "subDomain": "handwriting-transcription",
    "label": "Print letters from memory, right on the lines",
    "universeRefs": [
      "u.writing.aivo.handwriting-transcription.1.print-letters-memory"
    ],
    "frameworkRefs": [],
    "family": "WRITE-01",
    "kind": "letter_formation",
    "mode": "stroke_order",
    "spec": {
      "kind": "letter_formation",
      "family": "WRITE-01",
      "mode": "stroke_order",
      "grade": "1",
      "variant": 1,
      "letterCase": "upper"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "aivo.writing.1.space-between-words",
    "subject": "writing",
    "grade": "1",
    "subDomain": "handwriting-transcription",
    "label": "Leave spaces between words",
    "universeRefs": [
      "u.writing.aivo.handwriting-transcription.1.space-between-words"
    ],
    "frameworkRefs": [],
    "family": "WRITE-01",
    "kind": "letter_formation",
    "mode": "spacing",
    "spec": {
      "kind": "letter_formation",
      "family": "WRITE-01",
      "mode": "spacing",
      "grade": "1",
      "variant": 2
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "aivo.writing.1.type-short-words",
    "subject": "writing",
    "grade": "1",
    "subDomain": "handwriting-transcription",
    "label": "Type short words with spaces",
    "universeRefs": [
      "u.writing.aivo.handwriting-transcription.1.type-short-words"
    ],
    "frameworkRefs": [],
    "family": "WRITE-01",
    "kind": "letter_formation",
    "mode": "spacing",
    "spec": {
      "kind": "letter_formation",
      "family": "WRITE-01",
      "mode": "spacing",
      "grade": "1",
      "variant": 3
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "aivo.writing.2.timed-legible-copy",
    "subject": "writing",
    "grade": "2",
    "subDomain": "handwriting-transcription",
    "label": "Copy a paragraph and keep it readable",
    "universeRefs": [
      "u.writing.aivo.handwriting-transcription.2.timed-legible-copy"
    ],
    "frameworkRefs": [],
    "family": "WRITE-01",
    "kind": "letter_formation",
    "mode": "stroke_order",
    "spec": {
      "kind": "letter_formation",
      "family": "WRITE-01",
      "mode": "stroke_order",
      "grade": "2",
      "variant": 4,
      "letterCase": "upper"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "aivo.writing.2.type-full-sentence",
    "subject": "writing",
    "grade": "2",
    "subDomain": "handwriting-transcription",
    "label": "Type a whole sentence with both hands",
    "universeRefs": [
      "u.writing.aivo.handwriting-transcription.2.type-full-sentence"
    ],
    "frameworkRefs": [],
    "family": "WRITE-01",
    "kind": "letter_formation",
    "mode": "keyboarding",
    "spec": {
      "kind": "letter_formation",
      "family": "WRITE-01",
      "mode": "keyboarding",
      "grade": "2",
      "variant": 5
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "aivo.writing.2.write-dictated-sentences",
    "subject": "writing",
    "grade": "2",
    "subDomain": "handwriting-transcription",
    "label": "Write a spoken sentence down",
    "universeRefs": [
      "u.writing.aivo.handwriting-transcription.2.write-dictated-sentences"
    ],
    "frameworkRefs": [],
    "family": "WRITE-01",
    "kind": "letter_formation",
    "mode": "stroke_order",
    "spec": {
      "kind": "letter_formation",
      "family": "WRITE-01",
      "mode": "stroke_order",
      "grade": "2",
      "variant": 6,
      "letterCase": "upper"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "aivo.writing.3.home-row-typing",
    "subject": "writing",
    "grade": "3",
    "subDomain": "handwriting-transcription",
    "label": "Type from the home row",
    "universeRefs": [
      "u.writing.aivo.handwriting-transcription.3.home-row-typing"
    ],
    "frameworkRefs": [],
    "family": "WRITE-01",
    "kind": "letter_formation",
    "mode": "keyboarding",
    "spec": {
      "kind": "letter_formation",
      "family": "WRITE-01",
      "mode": "keyboarding",
      "grade": "3",
      "variant": 7
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "aivo.writing.3.join-cursive-letters",
    "subject": "writing",
    "grade": "3",
    "subDomain": "handwriting-transcription",
    "label": "Join letters in cursive",
    "universeRefs": [
      "u.writing.aivo.handwriting-transcription.3.join-cursive-letters"
    ],
    "frameworkRefs": [],
    "family": "WRITE-01",
    "kind": "letter_formation",
    "mode": "stroke_order",
    "spec": {
      "kind": "letter_formation",
      "family": "WRITE-01",
      "mode": "stroke_order",
      "grade": "3",
      "variant": 8,
      "letterCase": "lower"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "aivo.writing.3.legible-full-paragraph",
    "subject": "writing",
    "grade": "3",
    "subDomain": "handwriting-transcription",
    "label": "Handwrite a paragraph anyone can read",
    "universeRefs": [
      "u.writing.aivo.handwriting-transcription.3.legible-full-paragraph"
    ],
    "frameworkRefs": [],
    "family": "WRITE-01",
    "kind": "letter_formation",
    "mode": "stroke_order",
    "spec": {
      "kind": "letter_formation",
      "family": "WRITE-01",
      "mode": "stroke_order",
      "grade": "3",
      "variant": 9,
      "letterCase": "upper"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "aivo.writing.3.use-word-prediction",
    "subject": "writing",
    "grade": "3",
    "subDomain": "handwriting-transcription",
    "label": "Let word prediction finish your word",
    "universeRefs": [
      "u.writing.aivo.handwriting-transcription.3.use-word-prediction"
    ],
    "frameworkRefs": [],
    "family": "WRITE-01",
    "kind": "letter_formation",
    "mode": "keyboarding",
    "spec": {
      "kind": "letter_formation",
      "family": "WRITE-01",
      "mode": "keyboarding",
      "grade": "3",
      "variant": 10
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "aivo.writing.4.choose-writing-tool",
    "subject": "writing",
    "grade": "4",
    "subDomain": "handwriting-transcription",
    "label": "Match the writing tool to the job",
    "universeRefs": [
      "u.writing.aivo.handwriting-transcription.4.choose-writing-tool"
    ],
    "frameworkRefs": [],
    "family": "WRITE-01",
    "kind": "letter_formation",
    "mode": "keyboarding",
    "spec": {
      "kind": "letter_formation",
      "family": "WRITE-01",
      "mode": "keyboarding",
      "grade": "4",
      "variant": 11
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "aivo.writing.4.joined-cursive-sentences",
    "subject": "writing",
    "grade": "4",
    "subDomain": "handwriting-transcription",
    "label": "Write sentences in joined cursive",
    "universeRefs": [
      "u.writing.aivo.handwriting-transcription.4.joined-cursive-sentences"
    ],
    "frameworkRefs": [],
    "family": "WRITE-01",
    "kind": "letter_formation",
    "mode": "stroke_order",
    "spec": {
      "kind": "letter_formation",
      "family": "WRITE-01",
      "mode": "stroke_order",
      "grade": "4",
      "variant": 12,
      "letterCase": "upper"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "aivo.writing.4.sustained-typing",
    "subject": "writing",
    "grade": "4",
    "subDomain": "handwriting-transcription",
    "label": "Keep typing with your eyes on the text",
    "universeRefs": [
      "u.writing.aivo.handwriting-transcription.4.sustained-typing"
    ],
    "frameworkRefs": [],
    "family": "WRITE-01",
    "kind": "letter_formation",
    "mode": "keyboarding",
    "spec": {
      "kind": "letter_formation",
      "family": "WRITE-01",
      "mode": "keyboarding",
      "grade": "4",
      "variant": 13
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "aivo.writing.5.fast-usable-notes",
    "subject": "writing",
    "grade": "5",
    "subDomain": "handwriting-transcription",
    "label": "Catch spoken ideas in notes you can reread",
    "universeRefs": [
      "u.writing.aivo.handwriting-transcription.5.fast-usable-notes"
    ],
    "frameworkRefs": [],
    "family": "WRITE-01",
    "kind": "letter_formation",
    "mode": "stroke_order",
    "spec": {
      "kind": "letter_formation",
      "family": "WRITE-01",
      "mode": "stroke_order",
      "grade": "5",
      "variant": 14,
      "letterCase": "upper"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "aivo.writing.5.format-typed-piece",
    "subject": "writing",
    "grade": "5",
    "subDomain": "handwriting-transcription",
    "label": "Lay out a typed piece cleanly",
    "universeRefs": [
      "u.writing.aivo.handwriting-transcription.5.format-typed-piece"
    ],
    "frameworkRefs": [],
    "family": "WRITE-01",
    "kind": "letter_formation",
    "mode": "spacing",
    "spec": {
      "kind": "letter_formation",
      "family": "WRITE-01",
      "mode": "spacing",
      "grade": "5",
      "variant": 15
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "aivo.writing.5.type-twenty-wpm",
    "subject": "writing",
    "grade": "5",
    "subDomain": "handwriting-transcription",
    "label": "Type from a page with steady accuracy",
    "universeRefs": [
      "u.writing.aivo.handwriting-transcription.5.type-twenty-wpm"
    ],
    "frameworkRefs": [],
    "family": "WRITE-01",
    "kind": "letter_formation",
    "mode": "keyboarding",
    "spec": {
      "kind": "letter_formation",
      "family": "WRITE-01",
      "mode": "keyboarding",
      "grade": "5",
      "variant": 16
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "aivo.writing.k.copy-letters-top-down",
    "subject": "writing",
    "grade": "K",
    "subDomain": "handwriting-transcription",
    "label": "Copy letters starting at the top",
    "universeRefs": [
      "u.writing.aivo.handwriting-transcription.k.copy-letters-top-down"
    ],
    "frameworkRefs": [],
    "family": "WRITE-01",
    "kind": "letter_formation",
    "mode": "stroke_order",
    "spec": {
      "kind": "letter_formation",
      "family": "WRITE-01",
      "mode": "stroke_order",
      "grade": "K",
      "variant": 17,
      "letterCase": "upper"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "aivo.writing.k.print-first-name",
    "subject": "writing",
    "grade": "K",
    "subDomain": "handwriting-transcription",
    "label": "Write your first name",
    "universeRefs": [
      "u.writing.aivo.handwriting-transcription.k.print-first-name"
    ],
    "frameworkRefs": [],
    "family": "WRITE-01",
    "kind": "letter_formation",
    "mode": "stroke_order",
    "spec": {
      "kind": "letter_formation",
      "family": "WRITE-01",
      "mode": "stroke_order",
      "grade": "K",
      "variant": 18,
      "letterCase": "upper"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "aivo.writing.k.three-finger-grip",
    "subject": "writing",
    "grade": "K",
    "subDomain": "handwriting-transcription",
    "label": "Hold a writing tool with a steady grip",
    "universeRefs": [
      "u.writing.aivo.handwriting-transcription.k.three-finger-grip"
    ],
    "frameworkRefs": [],
    "family": "WRITE-01",
    "kind": "letter_formation",
    "mode": "stroke_order",
    "spec": {
      "kind": "letter_formation",
      "family": "WRITE-01",
      "mode": "stroke_order",
      "grade": "K",
      "variant": 19,
      "letterCase": "upper"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "aivo.writing.k.type-own-name",
    "subject": "writing",
    "grade": "K",
    "subDomain": "handwriting-transcription",
    "label": "Type your name one letter at a time",
    "universeRefs": [
      "u.writing.aivo.handwriting-transcription.k.type-own-name"
    ],
    "frameworkRefs": [],
    "family": "WRITE-01",
    "kind": "letter_formation",
    "mode": "keyboarding",
    "spec": {
      "kind": "letter_formation",
      "family": "WRITE-01",
      "mode": "keyboarding",
      "grade": "K",
      "variant": 20
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.l.1",
    "subject": "reading",
    "grade": "1",
    "subDomain": "sentence-construction",
    "label": "Use complete sentences",
    "universeRefs": [
      "u.writing.ccss.l-1-1"
    ],
    "frameworkRefs": [
      "1.L.1"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "1",
      "variant": 0
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.l.4",
    "subject": "reading",
    "grade": "1",
    "subDomain": "vocabulary",
    "label": "Pick the right word-solving tool",
    "universeRefs": [
      "u.reading.ccss.l-1-4"
    ],
    "frameworkRefs": [
      "L.1.4"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "1",
      "variant": 0
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.l.4a",
    "subject": "reading",
    "grade": "1",
    "subDomain": "vocabulary",
    "label": "The sentence is the clue",
    "universeRefs": [
      "u.reading.ccss.l-1-4a"
    ],
    "frameworkRefs": [
      "L.1.4a"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "1",
      "variant": 1
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.l.4b",
    "subject": "reading",
    "grade": "1",
    "subDomain": "vocabulary",
    "label": "Prefixes and suffixes unlock meaning",
    "universeRefs": [
      "u.reading.ccss.l-1-4b"
    ],
    "frameworkRefs": [
      "L.1.4b"
    ],
    "family": "READ-04",
    "kind": "morpheme_builder",
    "mode": "prefix",
    "spec": {
      "kind": "morpheme_builder",
      "family": "READ-04",
      "mode": "prefix",
      "grade": "1"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.l.4c",
    "subject": "reading",
    "grade": "1",
    "subDomain": "vocabulary",
    "label": "One root, many forms",
    "universeRefs": [
      "u.reading.ccss.l-1-4c"
    ],
    "frameworkRefs": [
      "L.1.4c"
    ],
    "family": "READ-04",
    "kind": "morpheme_builder",
    "mode": "root_family",
    "spec": {
      "kind": "morpheme_builder",
      "family": "READ-04",
      "mode": "root_family",
      "grade": "1"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.l.5",
    "subject": "reading",
    "grade": "1",
    "subDomain": "vocabulary",
    "label": "Show what word connections mean",
    "universeRefs": [
      "u.reading.ccss.l-1-5"
    ],
    "frameworkRefs": [
      "L.1.5"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "1",
      "variant": 2
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.l.5a",
    "subject": "reading",
    "grade": "1",
    "subDomain": "vocabulary",
    "label": "Sort the words themselves",
    "universeRefs": [
      "u.reading.ccss.l-1-5a"
    ],
    "frameworkRefs": [
      "L.1.5a"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "word_relationships",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "word_relationships",
      "grade": "1",
      "variant": 3
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.l.5b",
    "subject": "reading",
    "grade": "1",
    "subDomain": "vocabulary",
    "label": "Define it: group plus trait",
    "universeRefs": [
      "u.reading.ccss.l-1-5b"
    ],
    "frameworkRefs": [
      "L.1.5b"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "1",
      "variant": 4
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.l.5c",
    "subject": "reading",
    "grade": "1",
    "subDomain": "vocabulary",
    "label": "Tell how a word fits your life",
    "universeRefs": [
      "u.reading.ccss.l-1-5c"
    ],
    "frameworkRefs": [
      "L.1.5c"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "1",
      "variant": 5
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.l.5d",
    "subject": "reading",
    "grade": "1",
    "subDomain": "vocabulary",
    "label": "Peek, stare, or glance?",
    "universeRefs": [
      "u.reading.ccss.l-1-5d"
    ],
    "frameworkRefs": [
      "L.1.5d"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "word_relationships",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "word_relationships",
      "grade": "1",
      "variant": 6
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.l.6",
    "subject": "reading",
    "grade": "1",
    "subDomain": "vocabulary",
    "label": "New words, including little linkers",
    "universeRefs": [
      "u.reading.ccss.l-1-6"
    ],
    "frameworkRefs": [
      "L.1.6"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "1",
      "variant": 7
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.rf.1a",
    "subject": "reading",
    "grade": "1",
    "subDomain": "print-concepts",
    "label": "What makes a sentence",
    "universeRefs": [
      "u.reading.ccss.rf-1-1",
      "u.reading.ccss.rf-1-1a"
    ],
    "frameworkRefs": [
      "RF.1.1a"
    ],
    "family": "READ-02",
    "kind": "print_tracker",
    "mode": "punctuation",
    "spec": {
      "kind": "print_tracker",
      "family": "READ-02",
      "mode": "punctuation",
      "grade": "1"
    },
    "basis": "override",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.rf.2a",
    "subject": "reading",
    "grade": "1",
    "subDomain": "phonological-awareness",
    "label": "Is that vowel long or short?",
    "universeRefs": [
      "u.reading.ccss.rf-1-2a"
    ],
    "frameworkRefs": [
      "RF.1.2a"
    ],
    "family": "READ-01",
    "kind": "sound_boxes",
    "mode": "phoneme_segment",
    "spec": {
      "kind": "sound_boxes",
      "family": "READ-01",
      "mode": "phoneme_segment",
      "grade": "1"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.rf.2b",
    "subject": "reading",
    "grade": "1",
    "subDomain": "phonological-awareness",
    "label": "Blend sounds into a whole word",
    "universeRefs": [
      "u.reading.ccss.rf-1-2b"
    ],
    "frameworkRefs": [
      "RF.1.2b"
    ],
    "family": "READ-01",
    "kind": "sound_boxes",
    "mode": "phoneme_blend",
    "spec": {
      "kind": "sound_boxes",
      "family": "READ-01",
      "mode": "phoneme_blend",
      "grade": "1"
    },
    "basis": "override",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.rf.2c",
    "subject": "reading",
    "grade": "1",
    "subDomain": "phonological-awareness",
    "label": "Find each sound in any short word",
    "universeRefs": [
      "u.reading.ccss.rf-1-2c"
    ],
    "frameworkRefs": [
      "RF.1.2c"
    ],
    "family": "READ-01",
    "kind": "sound_boxes",
    "mode": "phoneme_segment",
    "spec": {
      "kind": "sound_boxes",
      "family": "READ-01",
      "mode": "phoneme_segment",
      "grade": "1"
    },
    "basis": "override",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.rf.2d",
    "subject": "reading",
    "grade": "1",
    "subDomain": "phonological-awareness",
    "label": "Stretch a word into all its sounds",
    "universeRefs": [
      "u.reading.ccss.rf-1-2",
      "u.reading.ccss.rf-1-2d"
    ],
    "frameworkRefs": [
      "RF.1.2d"
    ],
    "family": "READ-01",
    "kind": "sound_boxes",
    "mode": "phoneme_segment",
    "spec": {
      "kind": "sound_boxes",
      "family": "READ-01",
      "mode": "phoneme_segment",
      "grade": "1"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.rf.3",
    "subject": "reading",
    "grade": "1",
    "subDomain": "phonics-word-recognition",
    "label": "Decode words with grade-1 phonics patterns",
    "universeRefs": [
      "u.reading.ccss.rf-1-3"
    ],
    "frameworkRefs": [
      "1.RF.3"
    ],
    "family": "READ-03",
    "kind": "sound_boxes",
    "mode": "cvc_blend",
    "spec": {
      "kind": "sound_boxes",
      "family": "READ-03",
      "mode": "cvc_blend",
      "grade": "1"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.rf.3a",
    "subject": "reading",
    "grade": "1",
    "subDomain": "phonics-word-recognition",
    "label": "Two letters, one sound",
    "universeRefs": [
      "u.reading.ccss.rf-1-3a"
    ],
    "frameworkRefs": [
      "RF.1.3a"
    ],
    "family": "READ-03",
    "kind": "sound_boxes",
    "mode": "digraph",
    "spec": {
      "kind": "sound_boxes",
      "family": "READ-03",
      "mode": "digraph",
      "grade": "1"
    },
    "basis": "override",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.rf.3b",
    "subject": "reading",
    "grade": "1",
    "subDomain": "phonics-word-recognition",
    "label": "Sound out regular short words",
    "universeRefs": [
      "u.reading.ccss.rf-1-3b"
    ],
    "frameworkRefs": [
      "RF.1.3b"
    ],
    "family": "READ-03",
    "kind": "sound_boxes",
    "mode": "cvc_blend",
    "spec": {
      "kind": "sound_boxes",
      "family": "READ-03",
      "mode": "cvc_blend",
      "grade": "1"
    },
    "basis": "override",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.rf.3c",
    "subject": "reading",
    "grade": "1",
    "subDomain": "phonics-word-recognition",
    "label": "Silent e and vowel teams",
    "universeRefs": [
      "u.reading.ccss.rf-1-3c"
    ],
    "frameworkRefs": [
      "RF.1.3c"
    ],
    "family": "READ-03",
    "kind": "sound_boxes",
    "mode": "silent_e",
    "spec": {
      "kind": "sound_boxes",
      "family": "READ-03",
      "mode": "silent_e",
      "grade": "1"
    },
    "basis": "override",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.rf.3d",
    "subject": "reading",
    "grade": "1",
    "subDomain": "phonics-word-recognition",
    "label": "Every syllable has a vowel sound",
    "universeRefs": [
      "u.reading.ccss.rf-1-3d"
    ],
    "frameworkRefs": [
      "RF.1.3d"
    ],
    "family": "READ-04",
    "kind": "morpheme_builder",
    "mode": "syllable_division",
    "spec": {
      "kind": "morpheme_builder",
      "family": "READ-04",
      "mode": "syllable_division",
      "grade": "1"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.rf.3e",
    "subject": "reading",
    "grade": "1",
    "subDomain": "phonics-word-recognition",
    "label": "Read longer words in chunks",
    "universeRefs": [
      "u.reading.ccss.rf-1-3e"
    ],
    "frameworkRefs": [
      "RF.1.3e"
    ],
    "family": "READ-04",
    "kind": "morpheme_builder",
    "mode": "syllable_division",
    "spec": {
      "kind": "morpheme_builder",
      "family": "READ-04",
      "mode": "syllable_division",
      "grade": "1"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.rf.3f",
    "subject": "reading",
    "grade": "1",
    "subDomain": "phonics-word-recognition",
    "label": "Read words with endings",
    "universeRefs": [
      "u.reading.ccss.rf-1-3f"
    ],
    "frameworkRefs": [
      "RF.1.3f"
    ],
    "family": "READ-04",
    "kind": "morpheme_builder",
    "mode": "suffix",
    "spec": {
      "kind": "morpheme_builder",
      "family": "READ-04",
      "mode": "suffix",
      "grade": "1"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.rf.3g",
    "subject": "reading",
    "grade": "1",
    "subDomain": "phonics-word-recognition",
    "label": "Tricky words you just have to know",
    "universeRefs": [
      "u.reading.ccss.rf-1-3g"
    ],
    "frameworkRefs": [
      "RF.1.3g"
    ],
    "family": "READ-03",
    "kind": "sound_boxes",
    "mode": "cvc_blend",
    "spec": {
      "kind": "sound_boxes",
      "family": "READ-03",
      "mode": "cvc_blend",
      "grade": "1"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.rf.4a",
    "subject": "reading",
    "grade": "1",
    "subDomain": "fluency",
    "label": "Read a grade 1 book and get it",
    "universeRefs": [
      "u.reading.ccss.rf-1-4",
      "u.reading.ccss.rf-1-4a"
    ],
    "frameworkRefs": [
      "RF.1.4a"
    ],
    "family": "READ-05",
    "kind": "phrase_reader",
    "mode": "phrasing",
    "spec": {
      "kind": "phrase_reader",
      "family": "READ-05",
      "mode": "phrasing",
      "grade": "1",
      "variant": 0,
      "genre": "literary"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.rf.4b",
    "subject": "reading",
    "grade": "1",
    "subDomain": "fluency",
    "label": "Practice makes smooth reading",
    "universeRefs": [
      "u.reading.ccss.rf-1-4",
      "u.reading.ccss.rf-1-4b"
    ],
    "frameworkRefs": [
      "RF.1.4b"
    ],
    "family": "READ-05",
    "kind": "phrase_reader",
    "mode": "phrasing",
    "spec": {
      "kind": "phrase_reader",
      "family": "READ-05",
      "mode": "phrasing",
      "grade": "1",
      "variant": 1,
      "genre": "literary"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.rf.4c",
    "subject": "reading",
    "grade": "1",
    "subDomain": "fluency",
    "label": "Does that word make sense here?",
    "universeRefs": [
      "u.reading.ccss.rf-1-4c"
    ],
    "frameworkRefs": [
      "RF.1.4c"
    ],
    "family": "READ-05",
    "kind": "phrase_reader",
    "mode": "phrasing",
    "spec": {
      "kind": "phrase_reader",
      "family": "READ-05",
      "mode": "phrasing",
      "grade": "1",
      "variant": 2,
      "genre": "literary"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.ri.1",
    "subject": "reading",
    "grade": "1",
    "subDomain": "informational-text",
    "label": "Question a fact book on your own",
    "universeRefs": [
      "u.reading.ccss.ri-1-1"
    ],
    "frameworkRefs": [
      "RI.1.1"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "literal",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "literal",
      "grade": "1",
      "variant": 0,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.ri.10",
    "subject": "reading",
    "grade": "1",
    "subDomain": "informational-text",
    "label": "Grow into grade 1 fact books",
    "universeRefs": [
      "u.reading.ccss.ri-1-10"
    ],
    "frameworkRefs": [
      "RI.1.10"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "1",
      "variant": 1,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.ri.2",
    "subject": "reading",
    "grade": "1",
    "subDomain": "informational-text",
    "label": "Main topic, told by you",
    "universeRefs": [
      "u.reading.ccss.ri-1-2"
    ],
    "frameworkRefs": [
      "RI.1.2"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "1",
      "variant": 2,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.ri.3",
    "subject": "reading",
    "grade": "1",
    "subDomain": "informational-text",
    "label": "Connect the dots in a fact book",
    "universeRefs": [
      "u.reading.ccss.ri-1-3"
    ],
    "frameworkRefs": [
      "RI.1.3"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "1",
      "variant": 3,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.ri.4",
    "subject": "reading",
    "grade": "1",
    "subDomain": "informational-text",
    "label": "Question your way to a word's meaning",
    "universeRefs": [
      "u.reading.ccss.ri-1-4"
    ],
    "frameworkRefs": [
      "RI.1.4"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "literal",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "literal",
      "grade": "1",
      "variant": 4,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.ri.5",
    "subject": "reading",
    "grade": "1",
    "subDomain": "informational-text",
    "label": "Use the text's signposts",
    "universeRefs": [
      "u.reading.ccss.ri-1-5"
    ],
    "frameworkRefs": [
      "RI.1.5"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "text_features",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "text_features",
      "grade": "1",
      "variant": 5,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.ri.6",
    "subject": "reading",
    "grade": "1",
    "subDomain": "informational-text",
    "label": "Picture facts and word facts",
    "universeRefs": [
      "u.reading.ccss.ri-1-6"
    ],
    "frameworkRefs": [
      "RI.1.6"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "1",
      "variant": 6,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.ri.7",
    "subject": "reading",
    "grade": "1",
    "subDomain": "informational-text",
    "label": "Let pictures explain the big ideas",
    "universeRefs": [
      "u.reading.ccss.ri-1-7"
    ],
    "frameworkRefs": [
      "RI.1.7"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "1",
      "variant": 7,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.ri.8",
    "subject": "reading",
    "grade": "1",
    "subDomain": "informational-text",
    "label": "Find the author's because",
    "universeRefs": [
      "u.reading.ccss.ri-1-8"
    ],
    "frameworkRefs": [
      "RI.1.8"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "text_structure",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "text_structure",
      "grade": "1",
      "variant": 8,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.ri.9",
    "subject": "reading",
    "grade": "1",
    "subDomain": "informational-text",
    "label": "Same topic, two texts, your call",
    "universeRefs": [
      "u.reading.ccss.ri-1-9"
    ],
    "frameworkRefs": [
      "RI.1.9"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "1",
      "variant": 9,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.rl.1",
    "subject": "reading",
    "grade": "1",
    "subDomain": "literature",
    "label": "Ask and answer on your own",
    "universeRefs": [
      "u.reading.ccss.rl-1-1"
    ],
    "frameworkRefs": [
      "RL.1.1"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "literal",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "literal",
      "grade": "1",
      "variant": 0,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.rl.10",
    "subject": "reading",
    "grade": "1",
    "subDomain": "literature",
    "label": "Grow into grade 1 stories",
    "universeRefs": [
      "u.reading.ccss.rl-1-10"
    ],
    "frameworkRefs": [
      "RL.1.10"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "1",
      "variant": 1,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.rl.2",
    "subject": "reading",
    "grade": "1",
    "subDomain": "literature",
    "label": "Retell a story using key details",
    "universeRefs": [
      "u.reading.ccss.rl-1-2"
    ],
    "frameworkRefs": [
      "1.RL.2"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "retell",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "retell",
      "grade": "1",
      "variant": 2,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.rl.3",
    "subject": "reading",
    "grade": "1",
    "subDomain": "literature",
    "label": "Describe the story's world",
    "universeRefs": [
      "u.reading.ccss.rl-1-3"
    ],
    "frameworkRefs": [
      "RL.1.3"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "1",
      "variant": 3,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.rl.4",
    "subject": "reading",
    "grade": "1",
    "subDomain": "literature",
    "label": "Words that make you feel",
    "universeRefs": [
      "u.reading.ccss.rl-1-4"
    ],
    "frameworkRefs": [
      "RL.1.4"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "1",
      "variant": 4,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.rl.5",
    "subject": "reading",
    "grade": "1",
    "subDomain": "literature",
    "label": "Story or information?",
    "universeRefs": [
      "u.reading.ccss.rl-1-5"
    ],
    "frameworkRefs": [
      "RL.1.5"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "1",
      "variant": 5,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.rl.6",
    "subject": "reading",
    "grade": "1",
    "subDomain": "literature",
    "label": "Who is talking now?",
    "universeRefs": [
      "u.reading.ccss.rl-1-6"
    ],
    "frameworkRefs": [
      "RL.1.6"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "point_of_view",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "point_of_view",
      "grade": "1",
      "variant": 6,
      "genre": "literary",
      "readingMove": "who"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.rl.7",
    "subject": "reading",
    "grade": "1",
    "subDomain": "literature",
    "label": "Pictures and words team up",
    "universeRefs": [
      "u.reading.ccss.rl-1-7"
    ],
    "frameworkRefs": [
      "RL.1.7"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "1",
      "variant": 7,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.1.rl.9",
    "subject": "reading",
    "grade": "1",
    "subDomain": "literature",
    "label": "Compare story adventures on your own",
    "universeRefs": [
      "u.reading.ccss.rl-1-9"
    ],
    "frameworkRefs": [
      "RL.1.9"
    ],
    "family": "READ-11",
    "kind": "text_evidence",
    "mode": "compare_texts",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-11",
      "mode": "compare_texts",
      "grade": "1",
      "variant": 0,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.l.4",
    "subject": "reading",
    "grade": "2",
    "subDomain": "vocabulary",
    "label": "Use context to figure out unknown words",
    "universeRefs": [
      "u.reading.ccss.l-2-4",
      "u.reading.ccss.l-2-4a"
    ],
    "frameworkRefs": [
      "2.L.4"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "2",
      "variant": 8
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.l.4.strategies",
    "subject": "reading",
    "grade": "2",
    "subDomain": "vocabulary",
    "label": "Choose your word-attack strategy",
    "universeRefs": [
      "u.reading.ccss.l-2-4"
    ],
    "frameworkRefs": [
      "L.2.4"
    ],
    "family": "READ-04",
    "kind": "morpheme_builder",
    "mode": "root_family",
    "spec": {
      "kind": "morpheme_builder",
      "family": "READ-04",
      "mode": "root_family",
      "grade": "2"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.l.4b",
    "subject": "reading",
    "grade": "2",
    "subDomain": "vocabulary",
    "label": "Known prefix + known word",
    "universeRefs": [
      "u.reading.ccss.l-2-4b"
    ],
    "frameworkRefs": [
      "L.2.4b"
    ],
    "family": "READ-04",
    "kind": "morpheme_builder",
    "mode": "prefix",
    "spec": {
      "kind": "morpheme_builder",
      "family": "READ-04",
      "mode": "prefix",
      "grade": "2"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.l.4c",
    "subject": "reading",
    "grade": "2",
    "subDomain": "vocabulary",
    "label": "Let a known root lead the way",
    "universeRefs": [
      "u.reading.ccss.l-2-4c"
    ],
    "frameworkRefs": [
      "L.2.4c"
    ],
    "family": "READ-04",
    "kind": "morpheme_builder",
    "mode": "root_family",
    "spec": {
      "kind": "morpheme_builder",
      "family": "READ-04",
      "mode": "root_family",
      "grade": "2"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.l.4d",
    "subject": "reading",
    "grade": "2",
    "subDomain": "vocabulary",
    "label": "Two words make one",
    "universeRefs": [
      "u.reading.ccss.l-2-4d"
    ],
    "frameworkRefs": [
      "L.2.4d"
    ],
    "family": "READ-04",
    "kind": "morpheme_builder",
    "mode": "compound",
    "spec": {
      "kind": "morpheme_builder",
      "family": "READ-04",
      "mode": "compound",
      "grade": "2"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.l.4e",
    "subject": "reading",
    "grade": "2",
    "subDomain": "vocabulary",
    "label": "Look it up to be sure",
    "universeRefs": [
      "u.reading.ccss.l-2-4e"
    ],
    "frameworkRefs": [
      "L.2.4e"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "dictionary_check",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "dictionary_check",
      "grade": "2",
      "variant": 9
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.l.5",
    "subject": "reading",
    "grade": "2",
    "subDomain": "vocabulary",
    "label": "Own your word relationships",
    "universeRefs": [
      "u.reading.ccss.l-2-5"
    ],
    "frameworkRefs": [
      "L.2.5"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "connotation",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "connotation",
      "grade": "2",
      "variant": 10
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.l.5a",
    "subject": "reading",
    "grade": "2",
    "subDomain": "vocabulary",
    "label": "Words you can taste and touch",
    "universeRefs": [
      "u.reading.ccss.l-2-5a"
    ],
    "frameworkRefs": [
      "L.2.5a"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "2",
      "variant": 11
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.l.5b",
    "subject": "reading",
    "grade": "2",
    "subDomain": "vocabulary",
    "label": "Toss, throw, or hurl?",
    "universeRefs": [
      "u.reading.ccss.l-2-5b"
    ],
    "frameworkRefs": [
      "L.2.5b"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "connotation",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "connotation",
      "grade": "2",
      "variant": 12
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.l.6",
    "subject": "reading",
    "grade": "2",
    "subDomain": "vocabulary",
    "label": "Describe it with your new words",
    "universeRefs": [
      "u.reading.ccss.l-2-6"
    ],
    "frameworkRefs": [
      "L.2.6"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "2",
      "variant": 13
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.rf.3",
    "subject": "reading",
    "grade": "2",
    "subDomain": "phonics-word-recognition",
    "label": "Use your whole grade 2 word toolkit",
    "universeRefs": [
      "u.reading.ccss.rf-2-3"
    ],
    "frameworkRefs": [
      "RF.2.3"
    ],
    "family": "READ-03",
    "kind": "sound_boxes",
    "mode": "cvc_blend",
    "spec": {
      "kind": "sound_boxes",
      "family": "READ-03",
      "mode": "cvc_blend",
      "grade": "2"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.rf.3a",
    "subject": "reading",
    "grade": "2",
    "subDomain": "phonics-word-recognition",
    "label": "Spot the vowel sound while reading",
    "universeRefs": [
      "u.reading.ccss.rf-2-3a"
    ],
    "frameworkRefs": [
      "RF.2.3a"
    ],
    "family": "READ-03",
    "kind": "sound_boxes",
    "mode": "cvc_blend",
    "spec": {
      "kind": "sound_boxes",
      "family": "READ-03",
      "mode": "cvc_blend",
      "grade": "2"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.rf.3b",
    "subject": "reading",
    "grade": "2",
    "subDomain": "phonics-word-recognition",
    "label": "More vowel teams to read",
    "universeRefs": [
      "u.reading.ccss.rf-2-3b"
    ],
    "frameworkRefs": [
      "RF.2.3b"
    ],
    "family": "READ-03",
    "kind": "sound_boxes",
    "mode": "vowel_team",
    "spec": {
      "kind": "sound_boxes",
      "family": "READ-03",
      "mode": "vowel_team",
      "grade": "2"
    },
    "basis": "override",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.rf.3c",
    "subject": "reading",
    "grade": "2",
    "subDomain": "phonics-word-recognition",
    "label": "Long-vowel words in two chunks",
    "universeRefs": [
      "u.reading.ccss.rf-2-3c"
    ],
    "frameworkRefs": [
      "RF.2.3c"
    ],
    "family": "READ-04",
    "kind": "morpheme_builder",
    "mode": "syllable_division",
    "spec": {
      "kind": "morpheme_builder",
      "family": "READ-04",
      "mode": "syllable_division",
      "grade": "2"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.rf.3d",
    "subject": "reading",
    "grade": "2",
    "subDomain": "phonics-word-recognition",
    "label": "Decode words with prefixes and suffixes",
    "universeRefs": [
      "u.reading.ccss.rf-2-3d"
    ],
    "frameworkRefs": [
      "RF.2.3d"
    ],
    "family": "READ-04",
    "kind": "morpheme_builder",
    "mode": "prefix",
    "spec": {
      "kind": "morpheme_builder",
      "family": "READ-04",
      "mode": "prefix",
      "grade": "2"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.rf.3e",
    "subject": "reading",
    "grade": "2",
    "subDomain": "phonics-word-recognition",
    "label": "Almost-regular spellings",
    "universeRefs": [
      "u.reading.ccss.rf-2-3e"
    ],
    "frameworkRefs": [
      "RF.2.3e"
    ],
    "family": "READ-03",
    "kind": "sound_boxes",
    "mode": "cvc_blend",
    "spec": {
      "kind": "sound_boxes",
      "family": "READ-03",
      "mode": "cvc_blend",
      "grade": "2"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.rf.3f",
    "subject": "reading",
    "grade": "2",
    "subDomain": "phonics-word-recognition",
    "label": "Grade 2 tricky words",
    "universeRefs": [
      "u.reading.ccss.rf-2-3f"
    ],
    "frameworkRefs": [
      "RF.2.3f"
    ],
    "family": "READ-03",
    "kind": "sound_boxes",
    "mode": "cvc_blend",
    "spec": {
      "kind": "sound_boxes",
      "family": "READ-03",
      "mode": "cvc_blend",
      "grade": "2"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.rf.4",
    "subject": "reading",
    "grade": "2",
    "subDomain": "fluency",
    "label": "Read with fluency to support comprehension",
    "universeRefs": [
      "u.reading.ccss.rf-2-4",
      "u.reading.ccss.rf-2-4b"
    ],
    "frameworkRefs": [
      "2.RF.4"
    ],
    "family": "READ-05",
    "kind": "phrase_reader",
    "mode": "phrasing",
    "spec": {
      "kind": "phrase_reader",
      "family": "READ-05",
      "mode": "phrasing",
      "grade": "2",
      "variant": 3,
      "genre": "literary"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.rf.4.expression",
    "subject": "reading",
    "grade": "2",
    "subDomain": "fluency",
    "label": "Reread until it sounds right",
    "universeRefs": [
      "u.reading.ccss.rf-2-4b"
    ],
    "frameworkRefs": [
      "RF.2.4b"
    ],
    "family": "READ-05",
    "kind": "phrase_reader",
    "mode": "rereading",
    "spec": {
      "kind": "phrase_reader",
      "family": "READ-05",
      "mode": "rereading",
      "grade": "2",
      "variant": 4,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.rf.4a",
    "subject": "reading",
    "grade": "2",
    "subDomain": "fluency",
    "label": "Read longer texts and own them",
    "universeRefs": [
      "u.reading.ccss.rf-2-4a"
    ],
    "frameworkRefs": [
      "RF.2.4a"
    ],
    "family": "READ-05",
    "kind": "phrase_reader",
    "mode": "phrasing",
    "spec": {
      "kind": "phrase_reader",
      "family": "READ-05",
      "mode": "phrasing",
      "grade": "2",
      "variant": 5,
      "genre": "literary"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.rf.4c",
    "subject": "reading",
    "grade": "2",
    "subDomain": "fluency",
    "label": "Monitor your reading like a habit",
    "universeRefs": [
      "u.reading.ccss.rf-2-4c"
    ],
    "frameworkRefs": [
      "RF.2.4c"
    ],
    "family": "READ-05",
    "kind": "phrase_reader",
    "mode": "phrasing",
    "spec": {
      "kind": "phrase_reader",
      "family": "READ-05",
      "mode": "phrasing",
      "grade": "2",
      "variant": 6,
      "genre": "literary"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.ri.1",
    "subject": "reading",
    "grade": "2",
    "subDomain": "informational-text",
    "label": "Ask why and how about facts",
    "universeRefs": [
      "u.reading.ccss.ri-2-1"
    ],
    "frameworkRefs": [
      "RI.2.1"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "literal",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "literal",
      "grade": "2",
      "variant": 10,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.ri.10",
    "subject": "reading",
    "grade": "2",
    "subDomain": "informational-text",
    "label": "Handle the grades 2-3 fact band",
    "universeRefs": [
      "u.reading.ccss.ri-2-10"
    ],
    "frameworkRefs": [
      "RI.2.10"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "2",
      "variant": 11,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.ri.2",
    "subject": "reading",
    "grade": "2",
    "subDomain": "informational-text",
    "label": "Identify the main topic of an informational text",
    "universeRefs": [
      "u.reading.ccss.ri-2-2"
    ],
    "frameworkRefs": [
      "2.RI.2"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "2",
      "variant": 12,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.ri.2.paragraphs",
    "subject": "reading",
    "grade": "2",
    "subDomain": "informational-text",
    "label": "What each paragraph is about",
    "universeRefs": [
      "u.reading.ccss.ri-2-2"
    ],
    "frameworkRefs": [
      "RI.2.2"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "2",
      "variant": 13,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.ri.3",
    "subject": "reading",
    "grade": "2",
    "subDomain": "informational-text",
    "label": "Follow the chain in a fact text",
    "universeRefs": [
      "u.reading.ccss.ri-2-3"
    ],
    "frameworkRefs": [
      "RI.2.3"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "2",
      "variant": 14,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.ri.4",
    "subject": "reading",
    "grade": "2",
    "subDomain": "informational-text",
    "label": "Crack subject words in context",
    "universeRefs": [
      "u.reading.ccss.ri-2-4"
    ],
    "frameworkRefs": [
      "RI.2.4"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "vocabulary",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "vocabulary",
      "grade": "2",
      "variant": 15,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.ri.5",
    "subject": "reading",
    "grade": "2",
    "subDomain": "informational-text",
    "label": "Find facts fast with text features",
    "universeRefs": [
      "u.reading.ccss.ri-2-5"
    ],
    "frameworkRefs": [
      "RI.2.5"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "text_features",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "text_features",
      "grade": "2",
      "variant": 16,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.ri.6",
    "subject": "reading",
    "grade": "2",
    "subDomain": "informational-text",
    "label": "What is the author here to do?",
    "universeRefs": [
      "u.reading.ccss.ri-2-6"
    ],
    "frameworkRefs": [
      "RI.2.6"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "author_purpose",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "author_purpose",
      "grade": "2",
      "variant": 17,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.ri.7",
    "subject": "reading",
    "grade": "2",
    "subDomain": "informational-text",
    "label": "What the diagram makes clear",
    "universeRefs": [
      "u.reading.ccss.ri-2-7"
    ],
    "frameworkRefs": [
      "RI.2.7"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "text_features",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "text_features",
      "grade": "2",
      "variant": 18,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.ri.8",
    "subject": "reading",
    "grade": "2",
    "subDomain": "informational-text",
    "label": "Trace reasons to their points",
    "universeRefs": [
      "u.reading.ccss.ri-2-8"
    ],
    "frameworkRefs": [
      "RI.2.8"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "2",
      "variant": 19,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.ri.9",
    "subject": "reading",
    "grade": "2",
    "subDomain": "informational-text",
    "label": "Weigh the big points of two texts",
    "universeRefs": [
      "u.reading.ccss.ri-2-9"
    ],
    "frameworkRefs": [
      "RI.2.9"
    ],
    "family": "READ-11",
    "kind": "text_evidence",
    "mode": "compare_texts",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-11",
      "mode": "compare_texts",
      "grade": "2",
      "variant": 1,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.rl.1",
    "subject": "reading",
    "grade": "2",
    "subDomain": "literature",
    "label": "Ask why and how about a story",
    "universeRefs": [
      "u.reading.ccss.rl-2-1"
    ],
    "frameworkRefs": [
      "RL.2.1"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "literal",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "literal",
      "grade": "2",
      "variant": 8,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.rl.10",
    "subject": "reading",
    "grade": "2",
    "subDomain": "literature",
    "label": "Handle the grades 2-3 story band",
    "universeRefs": [
      "u.reading.ccss.rl-2-10"
    ],
    "frameworkRefs": [
      "RL.2.10"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "2",
      "variant": 9,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.rl.2",
    "subject": "reading",
    "grade": "2",
    "subDomain": "literature",
    "label": "Find the moral of the tale",
    "universeRefs": [
      "u.reading.ccss.rl-2-2"
    ],
    "frameworkRefs": [
      "RL.2.2"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "2",
      "variant": 10,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.rl.3",
    "subject": "reading",
    "grade": "2",
    "subDomain": "literature",
    "label": "How characters handle trouble",
    "universeRefs": [
      "u.reading.ccss.rl-2-3"
    ],
    "frameworkRefs": [
      "RL.2.3"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "2",
      "variant": 11,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.rl.4",
    "subject": "reading",
    "grade": "2",
    "subDomain": "literature",
    "label": "Hear the beat in the words",
    "universeRefs": [
      "u.reading.ccss.rl-2-4"
    ],
    "frameworkRefs": [
      "RL.2.4"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "vocabulary",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "vocabulary",
      "grade": "2",
      "variant": 12,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.rl.5",
    "subject": "reading",
    "grade": "2",
    "subDomain": "literature",
    "label": "How a story is built",
    "universeRefs": [
      "u.reading.ccss.rl-2-5"
    ],
    "frameworkRefs": [
      "RL.2.5"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "2",
      "variant": 13,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.rl.6",
    "subject": "reading",
    "grade": "2",
    "subDomain": "literature",
    "label": "Different characters, different views",
    "universeRefs": [
      "u.reading.ccss.rl-2-6"
    ],
    "frameworkRefs": [
      "RL.2.6"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "point_of_view",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "point_of_view",
      "grade": "2",
      "variant": 14,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.rl.7",
    "subject": "reading",
    "grade": "2",
    "subDomain": "literature",
    "label": "Read the pictures and the words together",
    "universeRefs": [
      "u.reading.ccss.rl-2-7"
    ],
    "frameworkRefs": [
      "RL.2.7"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "2",
      "variant": 15,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.2.rl.9",
    "subject": "reading",
    "grade": "2",
    "subDomain": "literature",
    "label": "Same story, different tellings",
    "universeRefs": [
      "u.reading.ccss.rl-2-9"
    ],
    "frameworkRefs": [
      "RL.2.9"
    ],
    "family": "READ-11",
    "kind": "text_evidence",
    "mode": "compare_texts",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-11",
      "mode": "compare_texts",
      "grade": "2",
      "variant": 2,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.l.4",
    "subject": "reading",
    "grade": "3",
    "subDomain": "vocabulary",
    "label": "A full range of word strategies",
    "universeRefs": [
      "u.reading.ccss.l-3-4"
    ],
    "frameworkRefs": [
      "L.3.4"
    ],
    "family": "READ-04",
    "kind": "morpheme_builder",
    "mode": "root_family",
    "spec": {
      "kind": "morpheme_builder",
      "family": "READ-04",
      "mode": "root_family",
      "grade": "3"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.l.4a",
    "subject": "reading",
    "grade": "3",
    "subDomain": "vocabulary",
    "label": "Context clues at grade 3",
    "universeRefs": [
      "u.reading.ccss.l-3-4a"
    ],
    "frameworkRefs": [
      "L.3.4a"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "3",
      "variant": 14
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.l.4b",
    "subject": "reading",
    "grade": "3",
    "subDomain": "vocabulary",
    "label": "Affix changes, predicted",
    "universeRefs": [
      "u.reading.ccss.l-3-4b"
    ],
    "frameworkRefs": [
      "L.3.4b"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "3",
      "variant": 15
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.l.4c",
    "subject": "reading",
    "grade": "3",
    "subDomain": "vocabulary",
    "label": "Root families, further afield",
    "universeRefs": [
      "u.reading.ccss.l-3-4c"
    ],
    "frameworkRefs": [
      "L.3.4c"
    ],
    "family": "READ-04",
    "kind": "morpheme_builder",
    "mode": "root_family",
    "spec": {
      "kind": "morpheme_builder",
      "family": "READ-04",
      "mode": "root_family",
      "grade": "3"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.l.4d",
    "subject": "reading",
    "grade": "3",
    "subDomain": "vocabulary",
    "label": "Pin down the precise meaning",
    "universeRefs": [
      "u.reading.ccss.l-3-4d"
    ],
    "frameworkRefs": [
      "L.3.4d"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "dictionary_check",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "dictionary_check",
      "grade": "3",
      "variant": 16
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.l.5",
    "subject": "reading",
    "grade": "3",
    "subDomain": "vocabulary",
    "label": "Word relationships, grade 3 depth",
    "universeRefs": [
      "u.reading.ccss.l-3-5"
    ],
    "frameworkRefs": [
      "L.3.5"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "figurative",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "figurative",
      "grade": "3",
      "variant": 17
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.l.5a",
    "subject": "reading",
    "grade": "3",
    "subDomain": "vocabulary",
    "label": "Literal or figurative? Decide in context",
    "universeRefs": [
      "u.reading.ccss.l-3-5a"
    ],
    "frameworkRefs": [
      "L.3.5a"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "figurative",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "figurative",
      "grade": "3",
      "variant": 18
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.l.5b",
    "subject": "reading",
    "grade": "3",
    "subDomain": "vocabulary",
    "label": "Words for the people around you",
    "universeRefs": [
      "u.reading.ccss.l-3-5b"
    ],
    "frameworkRefs": [
      "L.3.5b"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "3",
      "variant": 19
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.l.5c",
    "subject": "reading",
    "grade": "3",
    "subDomain": "vocabulary",
    "label": "Knew, believed, or just suspected?",
    "universeRefs": [
      "u.reading.ccss.l-3-5c"
    ],
    "frameworkRefs": [
      "L.3.5c"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "3",
      "variant": 20
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.l.6",
    "subject": "reading",
    "grade": "3",
    "subDomain": "vocabulary",
    "label": "Talk like a grade 3 book",
    "universeRefs": [
      "u.reading.ccss.l-3-6"
    ],
    "frameworkRefs": [
      "L.3.6"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "3",
      "variant": 21
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.rf.3",
    "subject": "reading",
    "grade": "3",
    "subDomain": "phonics-word-recognition",
    "label": "Grade 3 word analysis, start to finish",
    "universeRefs": [
      "u.reading.ccss.rf-3-3"
    ],
    "frameworkRefs": [
      "RF.3.3"
    ],
    "family": "READ-04",
    "kind": "morpheme_builder",
    "mode": "syllable_division",
    "spec": {
      "kind": "morpheme_builder",
      "family": "READ-04",
      "mode": "syllable_division",
      "grade": "3"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.rf.3a",
    "subject": "reading",
    "grade": "3",
    "subDomain": "phonics-word-recognition",
    "label": "What prefixes and suffixes mean",
    "universeRefs": [
      "u.reading.ccss.rf-3-3a"
    ],
    "frameworkRefs": [
      "RF.3.3a"
    ],
    "family": "READ-04",
    "kind": "morpheme_builder",
    "mode": "prefix",
    "spec": {
      "kind": "morpheme_builder",
      "family": "READ-04",
      "mode": "prefix",
      "grade": "3"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.rf.3b",
    "subject": "reading",
    "grade": "3",
    "subDomain": "phonics-word-recognition",
    "label": "Words ending the Latin way",
    "universeRefs": [
      "u.reading.ccss.rf-3-3b"
    ],
    "frameworkRefs": [
      "RF.3.3b"
    ],
    "family": "READ-04",
    "kind": "morpheme_builder",
    "mode": "suffix",
    "spec": {
      "kind": "morpheme_builder",
      "family": "READ-04",
      "mode": "suffix",
      "grade": "3"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.rf.3c",
    "subject": "reading",
    "grade": "3",
    "subDomain": "phonics-word-recognition",
    "label": "Take apart big words",
    "universeRefs": [
      "u.reading.ccss.rf-3-3c"
    ],
    "frameworkRefs": [
      "RF.3.3c"
    ],
    "family": "READ-04",
    "kind": "morpheme_builder",
    "mode": "syllable_division",
    "spec": {
      "kind": "morpheme_builder",
      "family": "READ-04",
      "mode": "syllable_division",
      "grade": "3"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.rf.3d",
    "subject": "reading",
    "grade": "3",
    "subDomain": "phonics-word-recognition",
    "label": "Grade 3 rule-breakers",
    "universeRefs": [
      "u.reading.ccss.rf-3-3d"
    ],
    "frameworkRefs": [
      "RF.3.3d"
    ],
    "family": "READ-03",
    "kind": "sound_boxes",
    "mode": "cvc_blend",
    "spec": {
      "kind": "sound_boxes",
      "family": "READ-03",
      "mode": "cvc_blend",
      "grade": "3"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.rf.4a",
    "subject": "reading",
    "grade": "3",
    "subDomain": "fluency",
    "label": "Read grade 3 texts with a plan",
    "universeRefs": [
      "u.reading.ccss.rf-3-4",
      "u.reading.ccss.rf-3-4a"
    ],
    "frameworkRefs": [
      "RF.3.4a"
    ],
    "family": "READ-05",
    "kind": "phrase_reader",
    "mode": "phrasing",
    "spec": {
      "kind": "phrase_reader",
      "family": "READ-05",
      "mode": "phrasing",
      "grade": "3",
      "variant": 7,
      "genre": "literary"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.rf.4b",
    "subject": "reading",
    "grade": "3",
    "subDomain": "fluency",
    "label": "Make prose and poems sound right",
    "universeRefs": [
      "u.reading.ccss.rf-3-4",
      "u.reading.ccss.rf-3-4b"
    ],
    "frameworkRefs": [
      "RF.3.4b"
    ],
    "family": "READ-05",
    "kind": "phrase_reader",
    "mode": "expression_dialogue",
    "spec": {
      "kind": "phrase_reader",
      "family": "READ-05",
      "mode": "expression_dialogue",
      "grade": "3",
      "variant": 8,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.rf.4c",
    "subject": "reading",
    "grade": "3",
    "subDomain": "fluency",
    "label": "Fix understanding, not just words",
    "universeRefs": [
      "u.reading.ccss.rf-3-4c"
    ],
    "frameworkRefs": [
      "RF.3.4c"
    ],
    "family": "READ-05",
    "kind": "phrase_reader",
    "mode": "rereading",
    "spec": {
      "kind": "phrase_reader",
      "family": "READ-05",
      "mode": "rereading",
      "grade": "3",
      "variant": 9,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.ri.1",
    "subject": "reading",
    "grade": "3",
    "subDomain": "informational-text",
    "label": "Point to the proof in the facts",
    "universeRefs": [
      "u.reading.ccss.ri-3-1"
    ],
    "frameworkRefs": [
      "RI.3.1"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "inference",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "inference",
      "grade": "3",
      "variant": 20,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.ri.10",
    "subject": "reading",
    "grade": "3",
    "subDomain": "informational-text",
    "label": "Hardest fact texts, no help needed",
    "universeRefs": [
      "u.reading.ccss.ri-3-10"
    ],
    "frameworkRefs": [
      "RI.3.10"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "3",
      "variant": 21,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.ri.2",
    "subject": "reading",
    "grade": "3",
    "subDomain": "informational-text",
    "label": "Main idea, held up by details",
    "universeRefs": [
      "u.reading.ccss.ri-3-2"
    ],
    "frameworkRefs": [
      "RI.3.2"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "3",
      "variant": 22,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.ri.3",
    "subject": "reading",
    "grade": "3",
    "subDomain": "informational-text",
    "label": "Tell the chain with cause and time words",
    "universeRefs": [
      "u.reading.ccss.ri-3-3"
    ],
    "frameworkRefs": [
      "RI.3.3"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "text_structure",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "text_structure",
      "grade": "3",
      "variant": 23,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.ri.4",
    "subject": "reading",
    "grade": "3",
    "subDomain": "informational-text",
    "label": "Academic words in grade 3 texts",
    "universeRefs": [
      "u.reading.ccss.ri-3-4"
    ],
    "frameworkRefs": [
      "RI.3.4"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "vocabulary",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "vocabulary",
      "grade": "3",
      "variant": 24,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.ri.5",
    "subject": "reading",
    "grade": "3",
    "subDomain": "informational-text",
    "label": "Search like a researcher",
    "universeRefs": [
      "u.reading.ccss.ri-3-5"
    ],
    "frameworkRefs": [
      "RI.3.5"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "text_features",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "text_features",
      "grade": "3",
      "variant": 25,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.ri.6",
    "subject": "reading",
    "grade": "3",
    "subDomain": "informational-text",
    "label": "Your take versus the author's",
    "universeRefs": [
      "u.reading.ccss.ri-3-6"
    ],
    "frameworkRefs": [
      "RI.3.6"
    ],
    "family": "READ-08",
    "kind": "text_evidence",
    "mode": "point_of_view",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-08",
      "mode": "point_of_view",
      "grade": "3",
      "variant": 0,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.ri.7",
    "subject": "reading",
    "grade": "3",
    "subDomain": "informational-text",
    "label": "Use illustrations and text together",
    "universeRefs": [
      "u.reading.ccss.ri-3-7"
    ],
    "frameworkRefs": [
      "3.RI.7"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "3",
      "variant": 26,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.ri.8",
    "subject": "reading",
    "grade": "3",
    "subDomain": "informational-text",
    "label": "How sentences link up logically",
    "universeRefs": [
      "u.reading.ccss.ri-3-8"
    ],
    "frameworkRefs": [
      "RI.3.8"
    ],
    "family": "READ-11",
    "kind": "text_evidence",
    "mode": "compare_texts",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-11",
      "mode": "compare_texts",
      "grade": "3",
      "variant": 3,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.ri.9",
    "subject": "reading",
    "grade": "3",
    "subDomain": "informational-text",
    "label": "Points and details, side by side",
    "universeRefs": [
      "u.reading.ccss.ri-3-9"
    ],
    "frameworkRefs": [
      "RI.3.9"
    ],
    "family": "READ-11",
    "kind": "text_evidence",
    "mode": "compare_texts",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-11",
      "mode": "compare_texts",
      "grade": "3",
      "variant": 4,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.rl.1",
    "subject": "reading",
    "grade": "3",
    "subDomain": "literature",
    "label": "Point to the proof in the story",
    "universeRefs": [
      "u.reading.ccss.rl-3-1"
    ],
    "frameworkRefs": [
      "RL.3.1"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "inference",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "inference",
      "grade": "3",
      "variant": 16,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.rl.10",
    "subject": "reading",
    "grade": "3",
    "subDomain": "literature",
    "label": "Top of the band, on your own",
    "universeRefs": [
      "u.reading.ccss.rl-3-10"
    ],
    "frameworkRefs": [
      "RL.3.10"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "3",
      "variant": 17,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.rl.2",
    "subject": "reading",
    "grade": "3",
    "subDomain": "literature",
    "label": "Recount stories and determine the central message",
    "universeRefs": [
      "u.reading.ccss.rl-3-2"
    ],
    "frameworkRefs": [
      "3.RL.2"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "retell",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "retell",
      "grade": "3",
      "variant": 18,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.rl.3",
    "subject": "reading",
    "grade": "3",
    "subDomain": "literature",
    "label": "Characters make the plot move",
    "universeRefs": [
      "u.reading.ccss.rl-3-3"
    ],
    "frameworkRefs": [
      "RL.3.3"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "3",
      "variant": 19,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.rl.4",
    "subject": "reading",
    "grade": "3",
    "subDomain": "literature",
    "label": "When words don't mean what they say",
    "universeRefs": [
      "u.reading.ccss.rl-3-4"
    ],
    "frameworkRefs": [
      "RL.3.4"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "vocabulary",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "vocabulary",
      "grade": "3",
      "variant": 20,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.rl.5",
    "subject": "reading",
    "grade": "3",
    "subDomain": "literature",
    "label": "Chapters, scenes, and stanzas",
    "universeRefs": [
      "u.reading.ccss.rl-3-5"
    ],
    "frameworkRefs": [
      "RL.3.5"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "3",
      "variant": 21,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.rl.6",
    "subject": "reading",
    "grade": "3",
    "subDomain": "literature",
    "label": "Your view versus the narrator's",
    "universeRefs": [
      "u.reading.ccss.rl-3-6"
    ],
    "frameworkRefs": [
      "RL.3.6"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "3",
      "variant": 22,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.rl.7",
    "subject": "reading",
    "grade": "3",
    "subDomain": "literature",
    "label": "How pictures set the mood",
    "universeRefs": [
      "u.reading.ccss.rl-3-7"
    ],
    "frameworkRefs": [
      "RL.3.7"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "vocabulary",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "vocabulary",
      "grade": "3",
      "variant": 23,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.3.rl.9",
    "subject": "reading",
    "grade": "3",
    "subDomain": "literature",
    "label": "Same author, same characters, new book",
    "universeRefs": [
      "u.reading.ccss.rl-3-9"
    ],
    "frameworkRefs": [
      "RL.3.9"
    ],
    "family": "READ-08",
    "kind": "text_evidence",
    "mode": "theme",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-08",
      "mode": "theme",
      "grade": "3",
      "variant": 1,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.4.l.4",
    "subject": "reading",
    "grade": "4",
    "subDomain": "vocabulary",
    "label": "Grade 4 words, strategy by strategy",
    "universeRefs": [
      "u.reading.ccss.l-4-4"
    ],
    "frameworkRefs": [
      "L.4.4"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "4",
      "variant": 22
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.4.l.4a",
    "subject": "reading",
    "grade": "4",
    "subDomain": "vocabulary",
    "label": "Context clues that define and restate",
    "universeRefs": [
      "u.reading.ccss.l-4-4a"
    ],
    "frameworkRefs": [
      "L.4.4a"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "4",
      "variant": 23
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.4.l.4b",
    "subject": "reading",
    "grade": "4",
    "subDomain": "vocabulary",
    "label": "Greek and Latin word pieces",
    "universeRefs": [
      "u.reading.ccss.l-4-4b"
    ],
    "frameworkRefs": [
      "L.4.4b"
    ],
    "family": "READ-04",
    "kind": "morpheme_builder",
    "mode": "root_family",
    "spec": {
      "kind": "morpheme_builder",
      "family": "READ-04",
      "mode": "root_family",
      "grade": "4"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.4.l.4c",
    "subject": "reading",
    "grade": "4",
    "subDomain": "vocabulary",
    "label": "Say it right and mean it right",
    "universeRefs": [
      "u.reading.ccss.l-4-4c"
    ],
    "frameworkRefs": [
      "L.4.4c"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "dictionary_check",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "dictionary_check",
      "grade": "4",
      "variant": 24
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.4.l.5",
    "subject": "reading",
    "grade": "4",
    "subDomain": "vocabulary",
    "label": "Figurative language, relationships, and shades",
    "universeRefs": [
      "u.reading.ccss.l-4-5"
    ],
    "frameworkRefs": [
      "L.4.5"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "figurative",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "figurative",
      "grade": "4",
      "variant": 25
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.4.l.5a",
    "subject": "reading",
    "grade": "4",
    "subDomain": "vocabulary",
    "label": "As pretty as a picture",
    "universeRefs": [
      "u.reading.ccss.l-4-5a"
    ],
    "frameworkRefs": [
      "L.4.5a"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "figurative",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "figurative",
      "grade": "4",
      "variant": 26
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.4.l.5b",
    "subject": "reading",
    "grade": "4",
    "subDomain": "vocabulary",
    "label": "Sayings and what they teach",
    "universeRefs": [
      "u.reading.ccss.l-4-5b"
    ],
    "frameworkRefs": [
      "L.4.5b"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "figurative",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "figurative",
      "grade": "4",
      "variant": 27
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.4.l.5c",
    "subject": "reading",
    "grade": "4",
    "subDomain": "vocabulary",
    "label": "Synonyms are not twins",
    "universeRefs": [
      "u.reading.ccss.l-4-5c"
    ],
    "frameworkRefs": [
      "L.4.5c"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "word_relationships",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "word_relationships",
      "grade": "4",
      "variant": 28
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.4.l.6",
    "subject": "reading",
    "grade": "4",
    "subDomain": "vocabulary",
    "label": "Precise words for actions and feelings",
    "universeRefs": [
      "u.reading.ccss.l-4-6"
    ],
    "frameworkRefs": [
      "L.4.6"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "4",
      "variant": 29
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.4.rf.3a",
    "subject": "reading",
    "grade": "4",
    "subDomain": "phonics-word-recognition",
    "label": "All your word tools at once",
    "universeRefs": [
      "u.reading.ccss.rf-4-3",
      "u.reading.ccss.rf-4-3a"
    ],
    "frameworkRefs": [
      "RF.4.3a"
    ],
    "family": "READ-04",
    "kind": "morpheme_builder",
    "mode": "syllable_division",
    "spec": {
      "kind": "morpheme_builder",
      "family": "READ-04",
      "mode": "syllable_division",
      "grade": "4"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.4.rf.4a",
    "subject": "reading",
    "grade": "4",
    "subDomain": "fluency",
    "label": "Choose how you read grade 4 texts",
    "universeRefs": [
      "u.reading.ccss.rf-4-4",
      "u.reading.ccss.rf-4-4a"
    ],
    "frameworkRefs": [
      "RF.4.4a"
    ],
    "family": "READ-05",
    "kind": "phrase_reader",
    "mode": "phrasing",
    "spec": {
      "kind": "phrase_reader",
      "family": "READ-05",
      "mode": "phrasing",
      "grade": "4",
      "variant": 10,
      "genre": "literary"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.4.rf.4b",
    "subject": "reading",
    "grade": "4",
    "subDomain": "fluency",
    "label": "Expression that carries meaning",
    "universeRefs": [
      "u.reading.ccss.rf-4-4",
      "u.reading.ccss.rf-4-4b"
    ],
    "frameworkRefs": [
      "RF.4.4b"
    ],
    "family": "READ-05",
    "kind": "phrase_reader",
    "mode": "expression_dialogue",
    "spec": {
      "kind": "phrase_reader",
      "family": "READ-05",
      "mode": "expression_dialogue",
      "grade": "4",
      "variant": 11,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.4.rf.4c",
    "subject": "reading",
    "grade": "4",
    "subDomain": "fluency",
    "label": "Self-check against the whole passage",
    "universeRefs": [
      "u.reading.ccss.rf-4-4c"
    ],
    "frameworkRefs": [
      "RF.4.4c"
    ],
    "family": "READ-05",
    "kind": "phrase_reader",
    "mode": "rereading",
    "spec": {
      "kind": "phrase_reader",
      "family": "READ-05",
      "mode": "rereading",
      "grade": "4",
      "variant": 12,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.4.ri.1",
    "subject": "reading",
    "grade": "4",
    "subDomain": "informational-text",
    "label": "Cite facts for claims and inferences",
    "universeRefs": [
      "u.reading.ccss.ri-4-1"
    ],
    "frameworkRefs": [
      "RI.4.1"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "4",
      "variant": 27,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.4.ri.10",
    "subject": "reading",
    "grade": "4",
    "subDomain": "informational-text",
    "label": "Step up to grades 4-5 fact texts",
    "universeRefs": [
      "u.reading.ccss.ri-4-10"
    ],
    "frameworkRefs": [
      "RI.4.10"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "technical",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "technical",
      "grade": "4",
      "variant": 28,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.4.ri.2",
    "subject": "reading",
    "grade": "4",
    "subDomain": "informational-text",
    "label": "Determine the main idea and supporting details",
    "universeRefs": [
      "u.reading.ccss.ri-4-2"
    ],
    "frameworkRefs": [
      "4.RI.2"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "4",
      "variant": 29,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.4.ri.2.summary",
    "subject": "reading",
    "grade": "4",
    "subDomain": "informational-text",
    "label": "Sum up a fact text fairly",
    "universeRefs": [
      "u.reading.ccss.ri-4-2"
    ],
    "frameworkRefs": [
      "RI.4.2"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "4",
      "variant": 30,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.4.ri.3",
    "subject": "reading",
    "grade": "4",
    "subDomain": "informational-text",
    "label": "Explain the what and the why",
    "universeRefs": [
      "u.reading.ccss.ri-4-3"
    ],
    "frameworkRefs": [
      "RI.4.3"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "4",
      "variant": 31,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.4.ri.4",
    "subject": "reading",
    "grade": "4",
    "subDomain": "informational-text",
    "label": "Grade 4 academic vocabulary in action",
    "universeRefs": [
      "u.reading.ccss.ri-4-4"
    ],
    "frameworkRefs": [
      "RI.4.4"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "4",
      "variant": 32,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.4.ri.5",
    "subject": "reading",
    "grade": "4",
    "subDomain": "informational-text",
    "label": "Name the text's blueprint",
    "universeRefs": [
      "u.reading.ccss.ri-4-5"
    ],
    "frameworkRefs": [
      "RI.4.5"
    ],
    "family": "READ-11",
    "kind": "text_evidence",
    "mode": "compare_texts",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-11",
      "mode": "compare_texts",
      "grade": "4",
      "variant": 5,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.4.ri.6",
    "subject": "reading",
    "grade": "4",
    "subDomain": "informational-text",
    "label": "Were they there, or did they hear?",
    "universeRefs": [
      "u.reading.ccss.ri-4-6"
    ],
    "frameworkRefs": [
      "RI.4.6"
    ],
    "family": "READ-11",
    "kind": "text_evidence",
    "mode": "compare_texts",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-11",
      "mode": "compare_texts",
      "grade": "4",
      "variant": 6,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.4.ri.7",
    "subject": "reading",
    "grade": "4",
    "subDomain": "informational-text",
    "label": "Read the chart, not just the words",
    "universeRefs": [
      "u.reading.ccss.ri-4-7"
    ],
    "frameworkRefs": [
      "RI.4.7"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "vocabulary",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "vocabulary",
      "grade": "4",
      "variant": 33,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.4.ri.8",
    "subject": "reading",
    "grade": "4",
    "subDomain": "informational-text",
    "label": "Reasons plus evidence, examined",
    "universeRefs": [
      "u.reading.ccss.ri-4-8"
    ],
    "frameworkRefs": [
      "RI.4.8"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "inference",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "inference",
      "grade": "4",
      "variant": 34,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.4.ri.9",
    "subject": "reading",
    "grade": "4",
    "subDomain": "informational-text",
    "label": "Merge two texts into one account",
    "universeRefs": [
      "u.reading.ccss.ri-4-9"
    ],
    "frameworkRefs": [
      "RI.4.9"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "4",
      "variant": 35,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.4.rl.1",
    "subject": "reading",
    "grade": "4",
    "subDomain": "literature",
    "label": "Evidence for the lines between the lines",
    "universeRefs": [
      "u.reading.ccss.rl-4-1"
    ],
    "frameworkRefs": [
      "RL.4.1"
    ],
    "family": "READ-08",
    "kind": "text_evidence",
    "mode": "inference",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-08",
      "mode": "inference",
      "grade": "4",
      "variant": 2,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.4.rl.10",
    "subject": "reading",
    "grade": "4",
    "subDomain": "literature",
    "label": "Step up to the grades 4-5 band",
    "universeRefs": [
      "u.reading.ccss.rl-4-10"
    ],
    "frameworkRefs": [
      "RL.4.10"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "4",
      "variant": 24,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.4.rl.2",
    "subject": "reading",
    "grade": "4",
    "subDomain": "literature",
    "label": "Theme from the details, then the summary",
    "universeRefs": [
      "u.reading.ccss.rl-4-2"
    ],
    "frameworkRefs": [
      "RL.4.2"
    ],
    "family": "READ-08",
    "kind": "text_evidence",
    "mode": "theme",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-08",
      "mode": "theme",
      "grade": "4",
      "variant": 3,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.4.rl.3",
    "subject": "reading",
    "grade": "4",
    "subDomain": "literature",
    "label": "Describe characters, settings, and events in depth",
    "universeRefs": [
      "u.reading.ccss.rl-4-3"
    ],
    "frameworkRefs": [
      "4.RL.3"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "4",
      "variant": 25,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.4.rl.4",
    "subject": "reading",
    "grade": "4",
    "subDomain": "literature",
    "label": "Words with stories behind them",
    "universeRefs": [
      "u.reading.ccss.rl-4-4"
    ],
    "frameworkRefs": [
      "RL.4.4"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "vocabulary",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "vocabulary",
      "grade": "4",
      "variant": 26,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.4.rl.5",
    "subject": "reading",
    "grade": "4",
    "subDomain": "literature",
    "label": "Poem, play, or prose? Name the parts",
    "universeRefs": [
      "u.reading.ccss.rl-4-5"
    ],
    "frameworkRefs": [
      "RL.4.5"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "4",
      "variant": 27,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.4.rl.6",
    "subject": "reading",
    "grade": "4",
    "subDomain": "literature",
    "label": "Who tells it changes the telling",
    "universeRefs": [
      "u.reading.ccss.rl-4-6"
    ],
    "frameworkRefs": [
      "RL.4.6"
    ],
    "family": "READ-11",
    "kind": "text_evidence",
    "mode": "compare_texts",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-11",
      "mode": "compare_texts",
      "grade": "4",
      "variant": 7,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.4.rl.7",
    "subject": "reading",
    "grade": "4",
    "subDomain": "literature",
    "label": "The page and the stage",
    "universeRefs": [
      "u.reading.ccss.rl-4-7"
    ],
    "frameworkRefs": [
      "RL.4.7"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "4",
      "variant": 28,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.4.rl.9",
    "subject": "reading",
    "grade": "4",
    "subDomain": "literature",
    "label": "The quest, told around the world",
    "universeRefs": [
      "u.reading.ccss.rl-4-9"
    ],
    "frameworkRefs": [
      "RL.4.9"
    ],
    "family": "READ-08",
    "kind": "text_evidence",
    "mode": "retelling",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-08",
      "mode": "retelling",
      "grade": "4",
      "variant": 4,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.5.l.4",
    "subject": "reading",
    "grade": "5",
    "subDomain": "vocabulary",
    "label": "A grade 5 word-solving repertoire",
    "universeRefs": [
      "u.reading.ccss.l-5-4"
    ],
    "frameworkRefs": [
      "L.5.4"
    ],
    "family": "READ-04",
    "kind": "morpheme_builder",
    "mode": "root_family",
    "spec": {
      "kind": "morpheme_builder",
      "family": "READ-04",
      "mode": "root_family",
      "grade": "5"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.5.l.4a",
    "subject": "reading",
    "grade": "5",
    "subDomain": "vocabulary",
    "label": "Clues hidden in the logic",
    "universeRefs": [
      "u.reading.ccss.l-5-4a"
    ],
    "frameworkRefs": [
      "L.5.4a"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "5",
      "variant": 30
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.5.l.4b",
    "subject": "reading",
    "grade": "5",
    "subDomain": "vocabulary",
    "label": "Roots that run through science words",
    "universeRefs": [
      "u.reading.ccss.l-5-4b"
    ],
    "frameworkRefs": [
      "L.5.4b"
    ],
    "family": "READ-04",
    "kind": "morpheme_builder",
    "mode": "root_family",
    "spec": {
      "kind": "morpheme_builder",
      "family": "READ-04",
      "mode": "root_family",
      "grade": "5"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.5.l.4c",
    "subject": "reading",
    "grade": "5",
    "subDomain": "vocabulary",
    "label": "References as a precision tool",
    "universeRefs": [
      "u.reading.ccss.l-5-4c"
    ],
    "frameworkRefs": [
      "L.5.4c"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "dictionary_check",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "dictionary_check",
      "grade": "5",
      "variant": 31
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.5.l.5",
    "subject": "reading",
    "grade": "5",
    "subDomain": "vocabulary",
    "label": "Interpret figurative language",
    "universeRefs": [
      "u.reading.ccss.l-5-5",
      "u.reading.ccss.l-5-5a"
    ],
    "frameworkRefs": [
      "5.L.5"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "figurative",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "figurative",
      "grade": "5",
      "variant": 32
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.5.l.5b",
    "subject": "reading",
    "grade": "5",
    "subDomain": "vocabulary",
    "label": "Proverbs, adages, and old wisdom",
    "universeRefs": [
      "u.reading.ccss.l-5-5b"
    ],
    "frameworkRefs": [
      "L.5.5b"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "figurative",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "figurative",
      "grade": "5",
      "variant": 33
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.5.l.5c",
    "subject": "reading",
    "grade": "5",
    "subDomain": "vocabulary",
    "label": "Use word pairs to sharpen both",
    "universeRefs": [
      "u.reading.ccss.l-5-5",
      "u.reading.ccss.l-5-5c"
    ],
    "frameworkRefs": [
      "L.5.5c"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "word_relationships",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "word_relationships",
      "grade": "5",
      "variant": 34
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.5.l.6",
    "subject": "reading",
    "grade": "5",
    "subDomain": "vocabulary",
    "label": "Words that link your logic",
    "universeRefs": [
      "u.reading.ccss.l-5-6"
    ],
    "frameworkRefs": [
      "L.5.6"
    ],
    "family": "READ-04",
    "kind": "morpheme_builder",
    "mode": "root_family",
    "spec": {
      "kind": "morpheme_builder",
      "family": "READ-04",
      "mode": "root_family",
      "grade": "5"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.5.rf.3a",
    "subject": "reading",
    "grade": "5",
    "subDomain": "phonics-word-recognition",
    "label": "Big academic words, decoded cold",
    "universeRefs": [
      "u.reading.ccss.rf-5-3",
      "u.reading.ccss.rf-5-3a"
    ],
    "frameworkRefs": [
      "RF.5.3a"
    ],
    "family": "READ-04",
    "kind": "morpheme_builder",
    "mode": "root_family",
    "spec": {
      "kind": "morpheme_builder",
      "family": "READ-04",
      "mode": "root_family",
      "grade": "5"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.5.rf.4a",
    "subject": "reading",
    "grade": "5",
    "subDomain": "fluency",
    "label": "Grade 5 texts, read your way",
    "universeRefs": [
      "u.reading.ccss.rf-5-4",
      "u.reading.ccss.rf-5-4a"
    ],
    "frameworkRefs": [
      "RF.5.4a"
    ],
    "family": "READ-05",
    "kind": "phrase_reader",
    "mode": "phrasing",
    "spec": {
      "kind": "phrase_reader",
      "family": "READ-05",
      "mode": "phrasing",
      "grade": "5",
      "variant": 13,
      "genre": "literary"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.5.rf.4b",
    "subject": "reading",
    "grade": "5",
    "subDomain": "fluency",
    "label": "Fit your delivery to the genre",
    "universeRefs": [
      "u.reading.ccss.rf-5-4",
      "u.reading.ccss.rf-5-4b"
    ],
    "frameworkRefs": [
      "RF.5.4b"
    ],
    "family": "READ-05",
    "kind": "phrase_reader",
    "mode": "phrasing",
    "spec": {
      "kind": "phrase_reader",
      "family": "READ-05",
      "mode": "phrasing",
      "grade": "5",
      "variant": 14,
      "genre": "literary"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.5.rf.4c",
    "subject": "reading",
    "grade": "5",
    "subDomain": "fluency",
    "label": "Catch meaning slips in dense text",
    "universeRefs": [
      "u.reading.ccss.rf-5-4c"
    ],
    "frameworkRefs": [
      "RF.5.4c"
    ],
    "family": "READ-05",
    "kind": "phrase_reader",
    "mode": "rereading",
    "spec": {
      "kind": "phrase_reader",
      "family": "READ-05",
      "mode": "rereading",
      "grade": "5",
      "variant": 15,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.5.ri.1",
    "subject": "reading",
    "grade": "5",
    "subDomain": "informational-text",
    "label": "Quote the source exactly",
    "universeRefs": [
      "u.reading.ccss.ri-5-1"
    ],
    "frameworkRefs": [
      "RI.5.1"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "5",
      "variant": 36,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.5.ri.10",
    "subject": "reading",
    "grade": "5",
    "subDomain": "informational-text",
    "label": "Top of the 4-5 fact band, solo",
    "universeRefs": [
      "u.reading.ccss.ri-5-10"
    ],
    "frameworkRefs": [
      "RI.5.10"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "technical",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "technical",
      "grade": "5",
      "variant": 37,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.5.ri.2",
    "subject": "reading",
    "grade": "5",
    "subDomain": "informational-text",
    "label": "More than one main idea",
    "universeRefs": [
      "u.reading.ccss.ri-5-2"
    ],
    "frameworkRefs": [
      "RI.5.2"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "5",
      "variant": 38,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.5.ri.3",
    "subject": "reading",
    "grade": "5",
    "subDomain": "informational-text",
    "label": "How people, events, and ideas interact",
    "universeRefs": [
      "u.reading.ccss.ri-5-3"
    ],
    "frameworkRefs": [
      "RI.5.3"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "5",
      "variant": 39,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.5.ri.4",
    "subject": "reading",
    "grade": "5",
    "subDomain": "informational-text",
    "label": "Grade 5 subject vocabulary, mastered",
    "universeRefs": [
      "u.reading.ccss.ri-5-4"
    ],
    "frameworkRefs": [
      "RI.5.4"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "5",
      "variant": 40,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.5.ri.5",
    "subject": "reading",
    "grade": "5",
    "subDomain": "informational-text",
    "label": "Compare the blueprints of two texts",
    "universeRefs": [
      "u.reading.ccss.ri-5-5"
    ],
    "frameworkRefs": [
      "RI.5.5"
    ],
    "family": "READ-11",
    "kind": "text_evidence",
    "mode": "compare_texts",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-11",
      "mode": "compare_texts",
      "grade": "5",
      "variant": 8,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.5.ri.6",
    "subject": "reading",
    "grade": "5",
    "subDomain": "informational-text",
    "label": "Many accounts, many angles",
    "universeRefs": [
      "u.reading.ccss.ri-5-6"
    ],
    "frameworkRefs": [
      "RI.5.6"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "5",
      "variant": 41,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.5.ri.7",
    "subject": "reading",
    "grade": "5",
    "subDomain": "informational-text",
    "label": "Hunt answers across several sources",
    "universeRefs": [
      "u.reading.ccss.ri-5-7"
    ],
    "frameworkRefs": [
      "RI.5.7"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "literal",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "literal",
      "grade": "5",
      "variant": 42,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.5.ri.8",
    "subject": "reading",
    "grade": "5",
    "subDomain": "informational-text",
    "label": "Match each proof to its point",
    "universeRefs": [
      "u.reading.ccss.ri-5-8"
    ],
    "frameworkRefs": [
      "RI.5.8"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "inference",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "inference",
      "grade": "5",
      "variant": 43,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.5.ri.9",
    "subject": "reading",
    "grade": "5",
    "subDomain": "informational-text",
    "label": "Weave several texts into expertise",
    "universeRefs": [
      "u.reading.ccss.ri-5-9"
    ],
    "frameworkRefs": [
      "RI.5.9"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "5",
      "variant": 44,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.5.rl.1",
    "subject": "reading",
    "grade": "5",
    "subDomain": "literature",
    "label": "Quote the story, word for word",
    "universeRefs": [
      "u.reading.ccss.rl-5-1"
    ],
    "frameworkRefs": [
      "RL.5.1"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "inference",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "inference",
      "grade": "5",
      "variant": 29,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.5.rl.10",
    "subject": "reading",
    "grade": "5",
    "subDomain": "literature",
    "label": "Top of the 4-5 band, solo",
    "universeRefs": [
      "u.reading.ccss.rl-5-10"
    ],
    "frameworkRefs": [
      "RL.5.10"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "5",
      "variant": 30,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.5.rl.2",
    "subject": "reading",
    "grade": "5",
    "subDomain": "literature",
    "label": "Theme through struggle and reflection",
    "universeRefs": [
      "u.reading.ccss.rl-5-2"
    ],
    "frameworkRefs": [
      "RL.5.2"
    ],
    "family": "READ-08",
    "kind": "text_evidence",
    "mode": "theme",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-08",
      "mode": "theme",
      "grade": "5",
      "variant": 5,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.5.rl.3",
    "subject": "reading",
    "grade": "5",
    "subDomain": "literature",
    "label": "Characters side by side",
    "universeRefs": [
      "u.reading.ccss.rl-5-3"
    ],
    "frameworkRefs": [
      "RL.5.3"
    ],
    "family": "READ-11",
    "kind": "text_evidence",
    "mode": "compare_texts",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-11",
      "mode": "compare_texts",
      "grade": "5",
      "variant": 9,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.5.rl.4",
    "subject": "reading",
    "grade": "5",
    "subDomain": "literature",
    "label": "Metaphors woven into the story",
    "universeRefs": [
      "u.reading.ccss.rl-5-4"
    ],
    "frameworkRefs": [
      "RL.5.4"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "5",
      "variant": 31,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.5.rl.5",
    "subject": "reading",
    "grade": "5",
    "subDomain": "literature",
    "label": "How the parts build the whole",
    "universeRefs": [
      "u.reading.ccss.rl-5-5"
    ],
    "frameworkRefs": [
      "RL.5.5"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "5",
      "variant": 32,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.5.rl.6",
    "subject": "reading",
    "grade": "5",
    "subDomain": "literature",
    "label": "Describe point of view in narrative texts",
    "universeRefs": [
      "u.reading.ccss.rl-5-6"
    ],
    "frameworkRefs": [
      "5.RL.6"
    ],
    "family": "READ-08",
    "kind": "text_evidence",
    "mode": "point_of_view",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-08",
      "mode": "point_of_view",
      "grade": "5",
      "variant": 6,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.5.rl.7",
    "subject": "reading",
    "grade": "5",
    "subDomain": "literature",
    "label": "When pictures and sound join the story",
    "universeRefs": [
      "u.reading.ccss.rl-5-7"
    ],
    "frameworkRefs": [
      "RL.5.7"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "5",
      "variant": 33,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.5.rl.9",
    "subject": "reading",
    "grade": "5",
    "subDomain": "literature",
    "label": "One genre, many takes",
    "universeRefs": [
      "u.reading.ccss.rl-5-9"
    ],
    "frameworkRefs": [
      "RL.5.9"
    ],
    "family": "READ-08",
    "kind": "text_evidence",
    "mode": "theme",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-08",
      "mode": "theme",
      "grade": "5",
      "variant": 7,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.6.l.4",
    "subject": "reading",
    "grade": "6",
    "subDomain": "vocabulary",
    "label": "Grade 6 word strategies with checking",
    "universeRefs": [
      "u.reading.ccss.l-6-4"
    ],
    "frameworkRefs": [
      "L.6.4"
    ],
    "family": "READ-04",
    "kind": "morpheme_builder",
    "mode": "root_family",
    "spec": {
      "kind": "morpheme_builder",
      "family": "READ-04",
      "mode": "root_family",
      "grade": "6"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.6.l.4a",
    "subject": "reading",
    "grade": "6",
    "subDomain": "vocabulary",
    "label": "Position and function as clues",
    "universeRefs": [
      "u.reading.ccss.l-6-4a"
    ],
    "frameworkRefs": [
      "L.6.4a"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "6",
      "variant": 35
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.6.l.4b",
    "subject": "reading",
    "grade": "6",
    "subDomain": "vocabulary",
    "label": "Audience, auditory, audible",
    "universeRefs": [
      "u.reading.ccss.l-6-4b"
    ],
    "frameworkRefs": [
      "L.6.4b"
    ],
    "family": "READ-04",
    "kind": "morpheme_builder",
    "mode": "root_family",
    "spec": {
      "kind": "morpheme_builder",
      "family": "READ-04",
      "mode": "root_family",
      "grade": "6"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.6.l.4c",
    "subject": "reading",
    "grade": "6",
    "subDomain": "vocabulary",
    "label": "References for sense and part of speech",
    "universeRefs": [
      "u.reading.ccss.l-6-4c"
    ],
    "frameworkRefs": [
      "L.6.4c"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "dictionary_check",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "dictionary_check",
      "grade": "6",
      "variant": 36
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.6.l.4d",
    "subject": "reading",
    "grade": "6",
    "subDomain": "vocabulary",
    "label": "Check your guess before you trust it",
    "universeRefs": [
      "u.reading.ccss.l-6-4d"
    ],
    "frameworkRefs": [
      "L.6.4d"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "dictionary_check",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "dictionary_check",
      "grade": "6",
      "variant": 37
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.6.l.5",
    "subject": "reading",
    "grade": "6",
    "subDomain": "vocabulary",
    "label": "Grade 6 command of word meaning layers",
    "universeRefs": [
      "u.reading.ccss.l-6-5"
    ],
    "frameworkRefs": [
      "L.6.5"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "connotation",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "connotation",
      "grade": "6",
      "variant": 38
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.6.l.5a",
    "subject": "reading",
    "grade": "6",
    "subDomain": "vocabulary",
    "label": "When the wind whispers",
    "universeRefs": [
      "u.reading.ccss.l-6-5a"
    ],
    "frameworkRefs": [
      "L.6.5a"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "6",
      "variant": 39
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.6.l.5b",
    "subject": "reading",
    "grade": "6",
    "subDomain": "vocabulary",
    "label": "Cause, part, and category links",
    "universeRefs": [
      "u.reading.ccss.l-6-5b"
    ],
    "frameworkRefs": [
      "L.6.5b"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "word_relationships",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "word_relationships",
      "grade": "6",
      "variant": 40
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.6.l.5c",
    "subject": "reading",
    "grade": "6",
    "subDomain": "vocabulary",
    "label": "Same definition, different vibes",
    "universeRefs": [
      "u.reading.ccss.l-6-5c"
    ],
    "frameworkRefs": [
      "L.6.5c"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "dictionary_check",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "dictionary_check",
      "grade": "6",
      "variant": 41
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.6.l.6",
    "subject": "reading",
    "grade": "6",
    "subDomain": "vocabulary",
    "label": "Collect the words that matter",
    "universeRefs": [
      "u.reading.ccss.l-6-6"
    ],
    "frameworkRefs": [
      "L.6.6"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "academic_word",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "academic_word",
      "grade": "6",
      "variant": 42
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.6.ri.1",
    "subject": "reading",
    "grade": "6",
    "subDomain": "informational-text",
    "label": "Evidence behind the analysis of facts",
    "universeRefs": [
      "u.reading.ccss.ri-6-1"
    ],
    "frameworkRefs": [
      "RI.6.1"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "inference",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "inference",
      "grade": "6",
      "variant": 45,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.6.ri.10",
    "subject": "reading",
    "grade": "6",
    "subDomain": "informational-text",
    "label": "Literary nonfiction, middle-school level",
    "universeRefs": [
      "u.reading.ccss.ri-6-10"
    ],
    "frameworkRefs": [
      "RI.6.10"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "6",
      "variant": 46,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.6.ri.2",
    "subject": "reading",
    "grade": "6",
    "subDomain": "informational-text",
    "label": "Central idea, summary kept neutral",
    "universeRefs": [
      "u.reading.ccss.ri-6-2"
    ],
    "frameworkRefs": [
      "RI.6.2"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "6",
      "variant": 47,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.6.ri.3",
    "subject": "reading",
    "grade": "6",
    "subDomain": "informational-text",
    "label": "How a text builds its key player",
    "universeRefs": [
      "u.reading.ccss.ri-6-3"
    ],
    "frameworkRefs": [
      "RI.6.3"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "6",
      "variant": 48,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.6.ri.4",
    "subject": "reading",
    "grade": "6",
    "subDomain": "informational-text",
    "label": "Figurative, loaded, and technical senses",
    "universeRefs": [
      "u.reading.ccss.ri-6-4"
    ],
    "frameworkRefs": [
      "RI.6.4"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "technical",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "technical",
      "grade": "6",
      "variant": 49,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.6.ri.5",
    "subject": "reading",
    "grade": "6",
    "subDomain": "informational-text",
    "label": "Each part's job in the whole",
    "universeRefs": [
      "u.reading.ccss.ri-6-5"
    ],
    "frameworkRefs": [
      "RI.6.5"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "text_structure",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "text_structure",
      "grade": "6",
      "variant": 50,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.6.ri.6",
    "subject": "reading",
    "grade": "6",
    "subDomain": "informational-text",
    "label": "Determine author's point of view in informational text",
    "universeRefs": [
      "u.reading.ccss.ri-6-6"
    ],
    "frameworkRefs": [
      "6.RI.6"
    ],
    "family": "READ-08",
    "kind": "text_evidence",
    "mode": "point_of_view",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-08",
      "mode": "point_of_view",
      "grade": "6",
      "variant": 8,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.6.ri.7",
    "subject": "reading",
    "grade": "6",
    "subDomain": "informational-text",
    "label": "One understanding from many formats",
    "universeRefs": [
      "u.reading.ccss.ri-6-7"
    ],
    "frameworkRefs": [
      "RI.6.7"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "6",
      "variant": 51,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.6.ri.8",
    "subject": "reading",
    "grade": "6",
    "subDomain": "informational-text",
    "label": "Which claims actually have backing?",
    "universeRefs": [
      "u.reading.ccss.ri-6-8"
    ],
    "frameworkRefs": [
      "RI.6.8"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "inference",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "inference",
      "grade": "6",
      "variant": 52,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.6.ri.9",
    "subject": "reading",
    "grade": "6",
    "subDomain": "informational-text",
    "label": "The insider's story and the outsider's",
    "universeRefs": [
      "u.reading.ccss.ri-6-9"
    ],
    "frameworkRefs": [
      "RI.6.9"
    ],
    "family": "READ-11",
    "kind": "text_evidence",
    "mode": "compare_texts",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-11",
      "mode": "compare_texts",
      "grade": "6",
      "variant": 10,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.6.rl.1",
    "subject": "reading",
    "grade": "6",
    "subDomain": "literature",
    "label": "Evidence that carries an analysis",
    "universeRefs": [
      "u.reading.ccss.rl-6-1"
    ],
    "frameworkRefs": [
      "RL.6.1"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "inference",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "inference",
      "grade": "6",
      "variant": 34,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.6.rl.10",
    "subject": "reading",
    "grade": "6",
    "subDomain": "literature",
    "label": "Enter the grades 6-8 band",
    "universeRefs": [
      "u.reading.ccss.rl-6-10"
    ],
    "frameworkRefs": [
      "RL.6.10"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "6",
      "variant": 35,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.6.rl.2",
    "subject": "reading",
    "grade": "6",
    "subDomain": "literature",
    "label": "Theme carried by details, summary kept clean",
    "universeRefs": [
      "u.reading.ccss.rl-6-2"
    ],
    "frameworkRefs": [
      "RL.6.2"
    ],
    "family": "READ-08",
    "kind": "text_evidence",
    "mode": "theme",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-08",
      "mode": "theme",
      "grade": "6",
      "variant": 9,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.6.rl.3",
    "subject": "reading",
    "grade": "6",
    "subDomain": "literature",
    "label": "Episodes, change, and resolution",
    "universeRefs": [
      "u.reading.ccss.rl-6-3"
    ],
    "frameworkRefs": [
      "RL.6.3"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "6",
      "variant": 36,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.6.rl.4",
    "subject": "reading",
    "grade": "6",
    "subDomain": "literature",
    "label": "Analyse word choice and tone",
    "universeRefs": [
      "u.reading.ccss.rl-6-4"
    ],
    "frameworkRefs": [
      "6.RL.4"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "language_choice",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "language_choice",
      "grade": "6",
      "variant": 37,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.6.rl.4.meaning",
    "subject": "reading",
    "grade": "6",
    "subDomain": "literature",
    "label": "Crack the loaded phrase",
    "universeRefs": [
      "u.reading.ccss.rl-6-4"
    ],
    "frameworkRefs": [
      "RL.6.4"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "6",
      "variant": 38,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.6.rl.5",
    "subject": "reading",
    "grade": "6",
    "subDomain": "literature",
    "label": "One piece, whole structure",
    "universeRefs": [
      "u.reading.ccss.rl-6-5"
    ],
    "frameworkRefs": [
      "RL.6.5"
    ],
    "family": "READ-08",
    "kind": "text_evidence",
    "mode": "theme",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-08",
      "mode": "theme",
      "grade": "6",
      "variant": 10,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.6.rl.6",
    "subject": "reading",
    "grade": "6",
    "subDomain": "literature",
    "label": "How the author builds the voice",
    "universeRefs": [
      "u.reading.ccss.rl-6-6"
    ],
    "frameworkRefs": [
      "RL.6.6"
    ],
    "family": "READ-08",
    "kind": "text_evidence",
    "mode": "point_of_view",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-08",
      "mode": "point_of_view",
      "grade": "6",
      "variant": 11,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.6.rl.7",
    "subject": "reading",
    "grade": "6",
    "subDomain": "literature",
    "label": "The book in your head versus the screen",
    "universeRefs": [
      "u.reading.ccss.rl-6-7"
    ],
    "frameworkRefs": [
      "RL.6.7"
    ],
    "family": "READ-11",
    "kind": "text_evidence",
    "mode": "compare_texts",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-11",
      "mode": "compare_texts",
      "grade": "6",
      "variant": 11,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.6.rl.9",
    "subject": "reading",
    "grade": "6",
    "subDomain": "literature",
    "label": "One theme across different forms",
    "universeRefs": [
      "u.reading.ccss.rl-6-9"
    ],
    "frameworkRefs": [
      "RL.6.9"
    ],
    "family": "READ-08",
    "kind": "text_evidence",
    "mode": "theme",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-08",
      "mode": "theme",
      "grade": "6",
      "variant": 12,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.7.l.4",
    "subject": "reading",
    "grade": "7",
    "subDomain": "vocabulary",
    "label": "A grade 7 word-solving toolkit",
    "universeRefs": [
      "u.reading.ccss.l-7-4"
    ],
    "frameworkRefs": [
      "L.7.4"
    ],
    "family": "READ-04",
    "kind": "morpheme_builder",
    "mode": "root_family",
    "spec": {
      "kind": "morpheme_builder",
      "family": "READ-04",
      "mode": "root_family",
      "grade": "7"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.7.l.4a",
    "subject": "reading",
    "grade": "7",
    "subDomain": "vocabulary",
    "label": "Paragraph-wide context clues",
    "universeRefs": [
      "u.reading.ccss.l-7-4a"
    ],
    "frameworkRefs": [
      "L.7.4a"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "7",
      "variant": 43
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.7.l.4b",
    "subject": "reading",
    "grade": "7",
    "subDomain": "vocabulary",
    "label": "Bellicose, belligerent, rebel",
    "universeRefs": [
      "u.reading.ccss.l-7-4b"
    ],
    "frameworkRefs": [
      "L.7.4b"
    ],
    "family": "READ-04",
    "kind": "morpheme_builder",
    "mode": "root_family",
    "spec": {
      "kind": "morpheme_builder",
      "family": "READ-04",
      "mode": "root_family",
      "grade": "7"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.7.l.4c",
    "subject": "reading",
    "grade": "7",
    "subDomain": "vocabulary",
    "label": "Reach for the specialized reference",
    "universeRefs": [
      "u.reading.ccss.l-7-4c"
    ],
    "frameworkRefs": [
      "L.7.4c"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "dictionary_check",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "dictionary_check",
      "grade": "7",
      "variant": 44
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.7.l.4d",
    "subject": "reading",
    "grade": "7",
    "subDomain": "vocabulary",
    "label": "Verification as a reflex",
    "universeRefs": [
      "u.reading.ccss.l-7-4d"
    ],
    "frameworkRefs": [
      "L.7.4d"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "7",
      "variant": 45
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.7.l.5",
    "subject": "reading",
    "grade": "7",
    "subDomain": "vocabulary",
    "label": "Allusion, analogy, and register together",
    "universeRefs": [
      "u.reading.ccss.l-7-5"
    ],
    "frameworkRefs": [
      "L.7.5"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "connotation",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "connotation",
      "grade": "7",
      "variant": 46
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.7.l.5a",
    "subject": "reading",
    "grade": "7",
    "subDomain": "vocabulary",
    "label": "Catch the allusion",
    "universeRefs": [
      "u.reading.ccss.l-7-5a"
    ],
    "frameworkRefs": [
      "L.7.5a"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "7",
      "variant": 47
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.7.l.5b",
    "subject": "reading",
    "grade": "7",
    "subDomain": "vocabulary",
    "label": "Analogies: word pairs that rhyme in logic",
    "universeRefs": [
      "u.reading.ccss.l-7-5b"
    ],
    "frameworkRefs": [
      "L.7.5b"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "word_relationships",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "word_relationships",
      "grade": "7",
      "variant": 48
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.7.l.5c",
    "subject": "reading",
    "grade": "7",
    "subDomain": "vocabulary",
    "label": "Polite, diplomatic, or condescending?",
    "universeRefs": [
      "u.reading.ccss.l-7-5c"
    ],
    "frameworkRefs": [
      "L.7.5c"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "7",
      "variant": 49
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.7.l.6",
    "subject": "reading",
    "grade": "7",
    "subDomain": "vocabulary",
    "label": "Own the words your subjects use",
    "universeRefs": [
      "u.reading.ccss.l-7-6"
    ],
    "frameworkRefs": [
      "L.7.6"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "academic_word",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "academic_word",
      "grade": "7",
      "variant": 50
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.7.ri.1",
    "subject": "reading",
    "grade": "7",
    "subDomain": "informational-text",
    "label": "Stack the evidence for your reading",
    "universeRefs": [
      "u.reading.ccss.ri-7-1"
    ],
    "frameworkRefs": [
      "RI.7.1"
    ],
    "family": "READ-08",
    "kind": "text_evidence",
    "mode": "inference",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-08",
      "mode": "inference",
      "grade": "7",
      "variant": 13,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.7.ri.10",
    "subject": "reading",
    "grade": "7",
    "subDomain": "informational-text",
    "label": "Nonfiction with a literary spine",
    "universeRefs": [
      "u.reading.ccss.ri-7-10"
    ],
    "frameworkRefs": [
      "RI.7.10"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "7",
      "variant": 53,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.7.ri.2",
    "subject": "reading",
    "grade": "7",
    "subDomain": "informational-text",
    "label": "Two ideas developing at once",
    "universeRefs": [
      "u.reading.ccss.ri-7-2"
    ],
    "frameworkRefs": [
      "RI.7.2"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "7",
      "variant": 54,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.7.ri.3",
    "subject": "reading",
    "grade": "7",
    "subDomain": "informational-text",
    "label": "People, events, and ideas collide",
    "universeRefs": [
      "u.reading.ccss.ri-7-3"
    ],
    "frameworkRefs": [
      "RI.7.3"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "7",
      "variant": 55,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.7.ri.4",
    "subject": "reading",
    "grade": "7",
    "subDomain": "informational-text",
    "label": "Word choice in the service of a point",
    "universeRefs": [
      "u.reading.ccss.ri-7-4"
    ],
    "frameworkRefs": [
      "RI.7.4"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "language_choice",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "language_choice",
      "grade": "7",
      "variant": 56,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.7.ri.5",
    "subject": "reading",
    "grade": "7",
    "subDomain": "informational-text",
    "label": "Majors sections and their work",
    "universeRefs": [
      "u.reading.ccss.ri-7-5"
    ],
    "frameworkRefs": [
      "RI.7.5"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "7",
      "variant": 57,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.7.ri.6",
    "subject": "reading",
    "grade": "7",
    "subDomain": "informational-text",
    "label": "A position set against others",
    "universeRefs": [
      "u.reading.ccss.ri-7-6"
    ],
    "frameworkRefs": [
      "RI.7.6"
    ],
    "family": "READ-10",
    "kind": "text_evidence",
    "mode": "author_purpose",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-10",
      "mode": "author_purpose",
      "grade": "7",
      "variant": 0,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.7.ri.7",
    "subject": "reading",
    "grade": "7",
    "subDomain": "informational-text",
    "label": "The speech and its delivery",
    "universeRefs": [
      "u.reading.ccss.ri-7-7"
    ],
    "frameworkRefs": [
      "RI.7.7"
    ],
    "family": "READ-11",
    "kind": "text_evidence",
    "mode": "compare_texts",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-11",
      "mode": "compare_texts",
      "grade": "7",
      "variant": 12,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.7.ri.8",
    "subject": "reading",
    "grade": "7",
    "subDomain": "informational-text",
    "label": "Trace and evaluate an argument",
    "universeRefs": [
      "u.reading.ccss.ri-7-8"
    ],
    "frameworkRefs": [
      "7.RI.8"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "7",
      "variant": 58,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.7.ri.9",
    "subject": "reading",
    "grade": "7",
    "subDomain": "informational-text",
    "label": "Same facts, different spins",
    "universeRefs": [
      "u.reading.ccss.ri-7-9"
    ],
    "frameworkRefs": [
      "RI.7.9"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "inference",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "inference",
      "grade": "7",
      "variant": 59,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.7.rl.1",
    "subject": "reading",
    "grade": "7",
    "subDomain": "literature",
    "label": "Several proofs, not just one",
    "universeRefs": [
      "u.reading.ccss.rl-7-1"
    ],
    "frameworkRefs": [
      "RL.7.1"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "inference",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "inference",
      "grade": "7",
      "variant": 39,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.7.rl.10",
    "subject": "reading",
    "grade": "7",
    "subDomain": "literature",
    "label": "Deeper into the 6-8 band",
    "universeRefs": [
      "u.reading.ccss.rl-7-10"
    ],
    "frameworkRefs": [
      "RL.7.10"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "7",
      "variant": 40,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.7.rl.2",
    "subject": "reading",
    "grade": "7",
    "subDomain": "literature",
    "label": "Watch the theme grow",
    "universeRefs": [
      "u.reading.ccss.rl-7-2"
    ],
    "frameworkRefs": [
      "RL.7.2"
    ],
    "family": "READ-08",
    "kind": "text_evidence",
    "mode": "theme",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-08",
      "mode": "theme",
      "grade": "7",
      "variant": 14,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.7.rl.3",
    "subject": "reading",
    "grade": "7",
    "subDomain": "literature",
    "label": "Story elements push on each other",
    "universeRefs": [
      "u.reading.ccss.rl-7-3"
    ],
    "frameworkRefs": [
      "RL.7.3"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "7",
      "variant": 41,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.7.rl.4",
    "subject": "reading",
    "grade": "7",
    "subDomain": "literature",
    "label": "Sound effects on the page",
    "universeRefs": [
      "u.reading.ccss.rl-7-4"
    ],
    "frameworkRefs": [
      "RL.7.4"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "7",
      "variant": 42,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.7.rl.5",
    "subject": "reading",
    "grade": "7",
    "subDomain": "literature",
    "label": "What a sonnet's shape does",
    "universeRefs": [
      "u.reading.ccss.rl-7-5"
    ],
    "frameworkRefs": [
      "RL.7.5"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "7",
      "variant": 43,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.7.rl.6",
    "subject": "reading",
    "grade": "7",
    "subDomain": "literature",
    "label": "Voices built to collide",
    "universeRefs": [
      "u.reading.ccss.rl-7-6"
    ],
    "frameworkRefs": [
      "RL.7.6"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "point_of_view",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "point_of_view",
      "grade": "7",
      "variant": 44,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.7.rl.7",
    "subject": "reading",
    "grade": "7",
    "subDomain": "literature",
    "label": "What the camera adds",
    "universeRefs": [
      "u.reading.ccss.rl-7-7"
    ],
    "frameworkRefs": [
      "RL.7.7"
    ],
    "family": "READ-11",
    "kind": "text_evidence",
    "mode": "adaptation",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-11",
      "mode": "adaptation",
      "grade": "7",
      "variant": 13,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.7.rl.9",
    "subject": "reading",
    "grade": "7",
    "subDomain": "literature",
    "label": "Fiction meets the historical record",
    "universeRefs": [
      "u.reading.ccss.rl-7-9"
    ],
    "frameworkRefs": [
      "RL.7.9"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "7",
      "variant": 45,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.7.sl.4",
    "subject": "reading",
    "grade": "7",
    "subDomain": "expressive-language",
    "label": "Present claims with clear reasoning",
    "universeRefs": [
      "u.speech.ccss.sl-7-4"
    ],
    "frameworkRefs": [
      "7.SL.4"
    ],
    "family": "READ-01",
    "kind": "sound_boxes",
    "mode": "phoneme_blend",
    "spec": {
      "kind": "sound_boxes",
      "family": "READ-01",
      "mode": "phoneme_blend",
      "grade": "7"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.8.l.4",
    "subject": "reading",
    "grade": "8",
    "subDomain": "vocabulary",
    "label": "Grade 8 vocabulary, self-sufficient",
    "universeRefs": [
      "u.reading.ccss.l-8-4"
    ],
    "frameworkRefs": [
      "L.8.4"
    ],
    "family": "READ-04",
    "kind": "morpheme_builder",
    "mode": "root_family",
    "spec": {
      "kind": "morpheme_builder",
      "family": "READ-04",
      "mode": "root_family",
      "grade": "8"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.8.l.4a",
    "subject": "reading",
    "grade": "8",
    "subDomain": "vocabulary",
    "label": "Weigh competing context signals",
    "universeRefs": [
      "u.reading.ccss.l-8-4a"
    ],
    "frameworkRefs": [
      "L.8.4a"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "8",
      "variant": 51
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.8.l.4b",
    "subject": "reading",
    "grade": "8",
    "subDomain": "vocabulary",
    "label": "Precede, recede, secede",
    "universeRefs": [
      "u.reading.ccss.l-8-4b"
    ],
    "frameworkRefs": [
      "L.8.4b"
    ],
    "family": "READ-04",
    "kind": "morpheme_builder",
    "mode": "prefix",
    "spec": {
      "kind": "morpheme_builder",
      "family": "READ-04",
      "mode": "prefix",
      "grade": "8"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.8.l.4c",
    "subject": "reading",
    "grade": "8",
    "subDomain": "vocabulary",
    "label": "The right reference, straight to it",
    "universeRefs": [
      "u.reading.ccss.l-8-4c"
    ],
    "frameworkRefs": [
      "L.8.4c"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "8",
      "variant": 52
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.8.l.4d",
    "subject": "reading",
    "grade": "8",
    "subDomain": "vocabulary",
    "label": "Close the loop on every inference",
    "universeRefs": [
      "u.reading.ccss.l-8-4d"
    ],
    "frameworkRefs": [
      "L.8.4d"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "8",
      "variant": 53
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.8.l.5",
    "subject": "reading",
    "grade": "8",
    "subDomain": "vocabulary",
    "label": "Read the spin, the joke, and the layers",
    "universeRefs": [
      "u.reading.ccss.l-8-5"
    ],
    "frameworkRefs": [
      "L.8.5"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "connotation",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "connotation",
      "grade": "8",
      "variant": 54
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.8.l.5a",
    "subject": "reading",
    "grade": "8",
    "subDomain": "vocabulary",
    "label": "Irony and puns, decoded",
    "universeRefs": [
      "u.reading.ccss.l-8-5a"
    ],
    "frameworkRefs": [
      "L.8.5a"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "8",
      "variant": 55
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.8.l.5b",
    "subject": "reading",
    "grade": "8",
    "subDomain": "vocabulary",
    "label": "Name the relation, then use it",
    "universeRefs": [
      "u.reading.ccss.l-8-5b"
    ],
    "frameworkRefs": [
      "L.8.5b"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "word_relationships",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "word_relationships",
      "grade": "8",
      "variant": 56
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.8.l.5c",
    "subject": "reading",
    "grade": "8",
    "subDomain": "vocabulary",
    "label": "Bullheaded or resolute?",
    "universeRefs": [
      "u.reading.ccss.l-8-5c"
    ],
    "frameworkRefs": [
      "L.8.5c"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "8",
      "variant": 57
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.8.l.6",
    "subject": "reading",
    "grade": "8",
    "subDomain": "vocabulary",
    "label": "A working academic vocabulary",
    "universeRefs": [
      "u.reading.ccss.l-8-6"
    ],
    "frameworkRefs": [
      "L.8.6"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "academic_word",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "academic_word",
      "grade": "8",
      "variant": 58
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.8.ri.1",
    "subject": "reading",
    "grade": "8",
    "subDomain": "informational-text",
    "label": "The strongest proof in the text",
    "universeRefs": [
      "u.reading.ccss.ri-8-1"
    ],
    "frameworkRefs": [
      "RI.8.1"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "inference",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "inference",
      "grade": "8",
      "variant": 60,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.8.ri.10",
    "subject": "reading",
    "grade": "8",
    "subDomain": "informational-text",
    "label": "Top-band nonfiction, independently",
    "universeRefs": [
      "u.reading.ccss.ri-8-10"
    ],
    "frameworkRefs": [
      "RI.8.10"
    ],
    "family": "READ-12",
    "kind": "text_evidence",
    "mode": "strategy_choice",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-12",
      "mode": "strategy_choice",
      "grade": "8",
      "variant": 0,
      "genre": "informational"
    },
    "basis": "override",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.8.ri.2",
    "subject": "reading",
    "grade": "8",
    "subDomain": "informational-text",
    "label": "Central idea and its supporting cast",
    "universeRefs": [
      "u.reading.ccss.ri-8-2"
    ],
    "frameworkRefs": [
      "RI.8.2"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "8",
      "variant": 61,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.8.ri.3",
    "subject": "reading",
    "grade": "8",
    "subDomain": "informational-text",
    "label": "Connections drawn on purpose",
    "universeRefs": [
      "u.reading.ccss.ri-8-3"
    ],
    "frameworkRefs": [
      "RI.8.3"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "8",
      "variant": 62,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.8.ri.4",
    "subject": "reading",
    "grade": "8",
    "subDomain": "informational-text",
    "label": "Loaded words in serious prose",
    "universeRefs": [
      "u.reading.ccss.ri-8-4"
    ],
    "frameworkRefs": [
      "RI.8.4"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "vocabulary",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "vocabulary",
      "grade": "8",
      "variant": 63,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.8.ri.5",
    "subject": "reading",
    "grade": "8",
    "subDomain": "informational-text",
    "label": "Anatomy of one paragraph",
    "universeRefs": [
      "u.reading.ccss.ri-8-5"
    ],
    "frameworkRefs": [
      "RI.8.5"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "8",
      "variant": 64,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.8.ri.6",
    "subject": "reading",
    "grade": "8",
    "subDomain": "informational-text",
    "label": "How the author answers the other side",
    "universeRefs": [
      "u.reading.ccss.ri-8-6"
    ],
    "frameworkRefs": [
      "RI.8.6"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "literal",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "literal",
      "grade": "8",
      "variant": 65,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.8.ri.7",
    "subject": "reading",
    "grade": "8",
    "subDomain": "informational-text",
    "label": "Which medium should carry this?",
    "universeRefs": [
      "u.reading.ccss.ri-8-7"
    ],
    "frameworkRefs": [
      "RI.8.7"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "8",
      "variant": 66,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.8.ri.8",
    "subject": "reading",
    "grade": "8",
    "subDomain": "informational-text",
    "label": "Spot the evidence that doesn't belong",
    "universeRefs": [
      "u.reading.ccss.ri-8-8"
    ],
    "frameworkRefs": [
      "RI.8.8"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "inference",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "inference",
      "grade": "8",
      "variant": 67,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.8.ri.9",
    "subject": "reading",
    "grade": "8",
    "subDomain": "informational-text",
    "label": "Analyse conflicting information across sources",
    "universeRefs": [
      "u.reading.ccss.ri-8-9"
    ],
    "frameworkRefs": [
      "8.RI.9"
    ],
    "family": "READ-11",
    "kind": "text_evidence",
    "mode": "compare_texts",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-11",
      "mode": "compare_texts",
      "grade": "8",
      "variant": 14,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.8.rl.1",
    "subject": "reading",
    "grade": "8",
    "subDomain": "literature",
    "label": "Pick the strongest evidence",
    "universeRefs": [
      "u.reading.ccss.rl-8-1"
    ],
    "frameworkRefs": [
      "RL.8.1"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "inference",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "inference",
      "grade": "8",
      "variant": 46,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.8.rl.10",
    "subject": "reading",
    "grade": "8",
    "subDomain": "literature",
    "label": "Top of the middle-school band, solo",
    "universeRefs": [
      "u.reading.ccss.rl-8-10"
    ],
    "frameworkRefs": [
      "RL.8.10"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "8",
      "variant": 47,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.8.rl.2",
    "subject": "reading",
    "grade": "8",
    "subDomain": "literature",
    "label": "Theme braided with character and plot",
    "universeRefs": [
      "u.reading.ccss.rl-8-2"
    ],
    "frameworkRefs": [
      "RL.8.2"
    ],
    "family": "READ-08",
    "kind": "text_evidence",
    "mode": "theme",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-08",
      "mode": "theme",
      "grade": "8",
      "variant": 15,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.8.rl.3",
    "subject": "reading",
    "grade": "8",
    "subDomain": "literature",
    "label": "The line that changes everything",
    "universeRefs": [
      "u.reading.ccss.rl-8-3"
    ],
    "frameworkRefs": [
      "RL.8.3"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "8",
      "variant": 48,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.8.rl.4",
    "subject": "reading",
    "grade": "8",
    "subDomain": "literature",
    "label": "Analogies and allusions at work",
    "universeRefs": [
      "u.reading.ccss.rl-8-4"
    ],
    "frameworkRefs": [
      "RL.8.4"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "vocabulary",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "vocabulary",
      "grade": "8",
      "variant": 49,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.8.rl.5",
    "subject": "reading",
    "grade": "8",
    "subDomain": "literature",
    "label": "Compare structures of two texts",
    "universeRefs": [
      "u.reading.ccss.rl-8-5"
    ],
    "frameworkRefs": [
      "8.RL.5"
    ],
    "family": "READ-11",
    "kind": "text_evidence",
    "mode": "compare_texts",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-11",
      "mode": "compare_texts",
      "grade": "8",
      "variant": 15,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.8.rl.6",
    "subject": "reading",
    "grade": "8",
    "subDomain": "literature",
    "label": "When the reader knows more",
    "universeRefs": [
      "u.reading.ccss.rl-8-6"
    ],
    "frameworkRefs": [
      "RL.8.6"
    ],
    "family": "READ-08",
    "kind": "text_evidence",
    "mode": "character",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-08",
      "mode": "character",
      "grade": "8",
      "variant": 16,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.8.rl.7",
    "subject": "reading",
    "grade": "8",
    "subDomain": "literature",
    "label": "Judge the adaptation",
    "universeRefs": [
      "u.reading.ccss.rl-8-7"
    ],
    "frameworkRefs": [
      "RL.8.7"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "8",
      "variant": 50,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.8.rl.9",
    "subject": "reading",
    "grade": "8",
    "subDomain": "literature",
    "label": "Old myths in new clothes",
    "universeRefs": [
      "u.reading.ccss.rl-8-9"
    ],
    "frameworkRefs": [
      "RL.8.9"
    ],
    "family": "READ-08",
    "kind": "text_evidence",
    "mode": "retelling",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-08",
      "mode": "retelling",
      "grade": "8",
      "variant": 17,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.l.4",
    "subject": "reading",
    "grade": "K",
    "subDomain": "vocabulary",
    "label": "Figure out a brand-new word",
    "universeRefs": [
      "u.reading.ccss.l-k-4"
    ],
    "frameworkRefs": [
      "L.K.4"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "K",
      "variant": 59
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.l.4a",
    "subject": "reading",
    "grade": "K",
    "subDomain": "vocabulary",
    "label": "Old words with new meanings",
    "universeRefs": [
      "u.reading.ccss.l-k-4a"
    ],
    "frameworkRefs": [
      "L.K.4a"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "K",
      "variant": 60
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.l.4b",
    "subject": "reading",
    "grade": "K",
    "subDomain": "vocabulary",
    "label": "Word endings and beginnings as clues",
    "universeRefs": [
      "u.reading.ccss.l-k-4b"
    ],
    "frameworkRefs": [
      "L.K.4b"
    ],
    "family": "READ-04",
    "kind": "morpheme_builder",
    "mode": "suffix",
    "spec": {
      "kind": "morpheme_builder",
      "family": "READ-04",
      "mode": "suffix",
      "grade": "K"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.l.5",
    "subject": "reading",
    "grade": "K",
    "subDomain": "vocabulary",
    "label": "Play with how words connect",
    "universeRefs": [
      "u.reading.ccss.l-k-5"
    ],
    "frameworkRefs": [
      "L.K.5"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "K",
      "variant": 61
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.l.5a",
    "subject": "reading",
    "grade": "K",
    "subDomain": "vocabulary",
    "label": "Sort words into groups",
    "universeRefs": [
      "u.reading.ccss.l-k-5a"
    ],
    "frameworkRefs": [
      "L.K.5a"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "K",
      "variant": 62
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.l.5b",
    "subject": "reading",
    "grade": "K",
    "subDomain": "vocabulary",
    "label": "Find the opposite",
    "universeRefs": [
      "u.reading.ccss.l-k-5b"
    ],
    "frameworkRefs": [
      "L.K.5b"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "K",
      "variant": 63
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.l.5c",
    "subject": "reading",
    "grade": "K",
    "subDomain": "vocabulary",
    "label": "Spot words in real life",
    "universeRefs": [
      "u.reading.ccss.l-k-5c"
    ],
    "frameworkRefs": [
      "L.K.5c"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "K",
      "variant": 64
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.l.5d",
    "subject": "reading",
    "grade": "K",
    "subDomain": "vocabulary",
    "label": "Almost-the-same action words",
    "universeRefs": [
      "u.reading.ccss.l-k-5d"
    ],
    "frameworkRefs": [
      "L.K.5d"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "K",
      "variant": 65
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.l.6",
    "subject": "reading",
    "grade": "K",
    "subDomain": "vocabulary",
    "label": "Use your new words",
    "universeRefs": [
      "u.reading.ccss.l-k-6"
    ],
    "frameworkRefs": [
      "L.K.6"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "K",
      "variant": 66
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.rf.1",
    "subject": "reading",
    "grade": "K",
    "subDomain": "print-concepts",
    "label": "Print concepts",
    "universeRefs": [
      "u.reading.ccss.rf-k-1",
      "u.reading.ccss.rf-k-1a"
    ],
    "frameworkRefs": [
      "RF.K.1"
    ],
    "family": "READ-02",
    "kind": "print_tracker",
    "mode": "directionality",
    "spec": {
      "kind": "print_tracker",
      "family": "READ-02",
      "mode": "directionality",
      "grade": "K"
    },
    "basis": "override",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.rf.1b",
    "subject": "reading",
    "grade": "K",
    "subDomain": "print-concepts",
    "label": "A written word is a group of letters",
    "universeRefs": [
      "u.reading.ccss.rf-k-1b"
    ],
    "frameworkRefs": [
      "RF.K.1b"
    ],
    "family": "READ-02",
    "kind": "print_tracker",
    "mode": "word_boundaries",
    "spec": {
      "kind": "print_tracker",
      "family": "READ-02",
      "mode": "word_boundaries",
      "grade": "K"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.rf.1c",
    "subject": "reading",
    "grade": "K",
    "subDomain": "print-concepts",
    "label": "Spaces come between words",
    "universeRefs": [
      "u.reading.ccss.rf-k-1c"
    ],
    "frameworkRefs": [
      "RF.K.1c"
    ],
    "family": "READ-02",
    "kind": "print_tracker",
    "mode": "word_boundaries",
    "spec": {
      "kind": "print_tracker",
      "family": "READ-02",
      "mode": "word_boundaries",
      "grade": "K"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.rf.1d",
    "subject": "reading",
    "grade": "K",
    "subDomain": "print-concepts",
    "label": "Know every letter, big and small",
    "universeRefs": [
      "u.reading.ccss.rf-k-1d"
    ],
    "frameworkRefs": [
      "RF.K.1d"
    ],
    "family": "READ-02",
    "kind": "print_tracker",
    "mode": "upper_lower",
    "spec": {
      "kind": "print_tracker",
      "family": "READ-02",
      "mode": "upper_lower",
      "grade": "K"
    },
    "basis": "override",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.rf.2",
    "subject": "reading",
    "grade": "K",
    "subDomain": "phonological-awareness",
    "label": "Phonological awareness",
    "universeRefs": [
      "u.reading.ccss.rf-k-2"
    ],
    "frameworkRefs": [
      "RF.K.2"
    ],
    "family": "READ-01",
    "kind": "sound_boxes",
    "mode": "phoneme_segment",
    "spec": {
      "kind": "sound_boxes",
      "family": "READ-01",
      "mode": "phoneme_segment",
      "grade": "K"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.rf.2a",
    "subject": "reading",
    "grade": "K",
    "subDomain": "phonological-awareness",
    "label": "Hear and make rhymes",
    "universeRefs": [
      "u.reading.ccss.rf-k-2a"
    ],
    "frameworkRefs": [
      "RF.K.2a"
    ],
    "family": "READ-01",
    "kind": "sound_boxes",
    "mode": "rhyme",
    "spec": {
      "kind": "sound_boxes",
      "family": "READ-01",
      "mode": "rhyme",
      "grade": "K"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.rf.2b",
    "subject": "reading",
    "grade": "K",
    "subDomain": "phonological-awareness",
    "label": "Clap and count syllables",
    "universeRefs": [
      "u.reading.ccss.rf-k-2b"
    ],
    "frameworkRefs": [
      "RF.K.2b"
    ],
    "family": "READ-01",
    "kind": "sound_boxes",
    "mode": "syllables",
    "spec": {
      "kind": "sound_boxes",
      "family": "READ-01",
      "mode": "syllables",
      "grade": "K"
    },
    "basis": "override",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.rf.2c",
    "subject": "reading",
    "grade": "K",
    "subDomain": "phonological-awareness",
    "label": "Split a word into its start and end",
    "universeRefs": [
      "u.reading.ccss.rf-k-2c"
    ],
    "frameworkRefs": [
      "RF.K.2c"
    ],
    "family": "READ-01",
    "kind": "sound_boxes",
    "mode": "onset_rime",
    "spec": {
      "kind": "sound_boxes",
      "family": "READ-01",
      "mode": "onset_rime",
      "grade": "K"
    },
    "basis": "override",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.rf.2d",
    "subject": "reading",
    "grade": "K",
    "subDomain": "phonological-awareness",
    "label": "Hear each sound in a short word",
    "universeRefs": [
      "u.reading.ccss.rf-k-2d"
    ],
    "frameworkRefs": [
      "RF.K.2d"
    ],
    "family": "READ-01",
    "kind": "sound_boxes",
    "mode": "phoneme_segment",
    "spec": {
      "kind": "sound_boxes",
      "family": "READ-01",
      "mode": "phoneme_segment",
      "grade": "K"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.rf.2e",
    "subject": "reading",
    "grade": "K",
    "subDomain": "phonological-awareness",
    "label": "Swap sounds to make new words",
    "universeRefs": [
      "u.reading.ccss.rf-k-2e"
    ],
    "frameworkRefs": [
      "RF.K.2e"
    ],
    "family": "READ-01",
    "kind": "sound_boxes",
    "mode": "phoneme_substitute",
    "spec": {
      "kind": "sound_boxes",
      "family": "READ-01",
      "mode": "phoneme_substitute",
      "grade": "K"
    },
    "basis": "override",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.rf.3",
    "subject": "reading",
    "grade": "K",
    "subDomain": "phonics-word-recognition",
    "label": "Phonics and word recognition",
    "universeRefs": [
      "u.reading.ccss.rf-k-3"
    ],
    "frameworkRefs": [
      "RF.K.3"
    ],
    "family": "READ-03",
    "kind": "sound_boxes",
    "mode": "cvc_blend",
    "spec": {
      "kind": "sound_boxes",
      "family": "READ-03",
      "mode": "cvc_blend",
      "grade": "K"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.rf.3a",
    "subject": "reading",
    "grade": "K",
    "subDomain": "phonics-word-recognition",
    "label": "Say the sound each consonant makes",
    "universeRefs": [
      "u.reading.ccss.rf-k-3a"
    ],
    "frameworkRefs": [
      "RF.K.3a"
    ],
    "family": "READ-03",
    "kind": "sound_boxes",
    "mode": "cvc_blend",
    "spec": {
      "kind": "sound_boxes",
      "family": "READ-03",
      "mode": "cvc_blend",
      "grade": "K"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.rf.3b",
    "subject": "reading",
    "grade": "K",
    "subDomain": "phonics-word-recognition",
    "label": "Long and short vowel sounds",
    "universeRefs": [
      "u.reading.ccss.rf-k-3b"
    ],
    "frameworkRefs": [
      "RF.K.3b"
    ],
    "family": "READ-03",
    "kind": "sound_boxes",
    "mode": "cvc_blend",
    "spec": {
      "kind": "sound_boxes",
      "family": "READ-03",
      "mode": "cvc_blend",
      "grade": "K"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.rf.3c",
    "subject": "reading",
    "grade": "K",
    "subDomain": "phonics-word-recognition",
    "label": "Read words we see everywhere",
    "universeRefs": [
      "u.reading.ccss.rf-k-3c"
    ],
    "frameworkRefs": [
      "RF.K.3c"
    ],
    "family": "READ-03",
    "kind": "sound_boxes",
    "mode": "cvc_blend",
    "spec": {
      "kind": "sound_boxes",
      "family": "READ-03",
      "mode": "cvc_blend",
      "grade": "K"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.rf.3d",
    "subject": "reading",
    "grade": "K",
    "subDomain": "phonics-word-recognition",
    "label": "Tell look-alike words apart",
    "universeRefs": [
      "u.reading.ccss.rf-k-3d"
    ],
    "frameworkRefs": [
      "RF.K.3d"
    ],
    "family": "READ-03",
    "kind": "sound_boxes",
    "mode": "cvc_blend",
    "spec": {
      "kind": "sound_boxes",
      "family": "READ-03",
      "mode": "cvc_blend",
      "grade": "K"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.rf.4",
    "subject": "reading",
    "grade": "K",
    "subDomain": "fluency",
    "label": "Read a first book with a purpose",
    "universeRefs": [
      "u.reading.ccss.rf-k-4"
    ],
    "frameworkRefs": [
      "RF.K.4"
    ],
    "family": "READ-12",
    "kind": "text_evidence",
    "mode": "strategy_choice",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-12",
      "mode": "strategy_choice",
      "grade": "K",
      "variant": 1,
      "genre": "literary"
    },
    "basis": "override",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.ri.1",
    "subject": "reading",
    "grade": "K",
    "subDomain": "informational-text",
    "label": "Ask about an information book",
    "universeRefs": [
      "u.reading.ccss.ri-k-1"
    ],
    "frameworkRefs": [
      "RI.K.1"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "literal",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "literal",
      "grade": "K",
      "variant": 68,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.ri.10",
    "subject": "reading",
    "grade": "K",
    "subDomain": "informational-text",
    "label": "Join in reading to learn",
    "universeRefs": [
      "u.reading.ccss.ri-k-10"
    ],
    "frameworkRefs": [
      "RI.K.10"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "K",
      "variant": 69,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.ri.2",
    "subject": "reading",
    "grade": "K",
    "subDomain": "informational-text",
    "label": "What is this book teaching?",
    "universeRefs": [
      "u.reading.ccss.ri-k-2"
    ],
    "frameworkRefs": [
      "RI.K.2"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "K",
      "variant": 70,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.ri.3",
    "subject": "reading",
    "grade": "K",
    "subDomain": "informational-text",
    "label": "How two things in a book connect",
    "universeRefs": [
      "u.reading.ccss.ri-k-3"
    ],
    "frameworkRefs": [
      "RI.K.3"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "K",
      "variant": 71,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.ri.4",
    "subject": "reading",
    "grade": "K",
    "subDomain": "informational-text",
    "label": "New words in true books",
    "universeRefs": [
      "u.reading.ccss.ri-k-4"
    ],
    "frameworkRefs": [
      "RI.K.4"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "vocabulary",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "vocabulary",
      "grade": "K",
      "variant": 72,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.ri.5",
    "subject": "reading",
    "grade": "K",
    "subDomain": "informational-text",
    "label": "Front, back, and title page",
    "universeRefs": [
      "u.reading.ccss.ri-k-5"
    ],
    "frameworkRefs": [
      "RI.K.5"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "K",
      "variant": 73,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.ri.6",
    "subject": "reading",
    "grade": "K",
    "subDomain": "informational-text",
    "label": "Who made this information book",
    "universeRefs": [
      "u.reading.ccss.ri-k-6"
    ],
    "frameworkRefs": [
      "RI.K.6"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "K",
      "variant": 74,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.ri.7",
    "subject": "reading",
    "grade": "K",
    "subDomain": "informational-text",
    "label": "What the picture teaches",
    "universeRefs": [
      "u.reading.ccss.ri-k-7"
    ],
    "frameworkRefs": [
      "RI.K.7"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "K",
      "variant": 75,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.ri.8",
    "subject": "reading",
    "grade": "K",
    "subDomain": "informational-text",
    "label": "Why the author says so",
    "universeRefs": [
      "u.reading.ccss.ri-k-8"
    ],
    "frameworkRefs": [
      "RI.K.8"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "K",
      "variant": 76,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.ri.9",
    "subject": "reading",
    "grade": "K",
    "subDomain": "informational-text",
    "label": "Two books about one topic",
    "universeRefs": [
      "u.reading.ccss.ri-k-9"
    ],
    "frameworkRefs": [
      "RI.K.9"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "K",
      "variant": 77,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.rl.1",
    "subject": "reading",
    "grade": "K",
    "subDomain": "literature",
    "label": "Ask and answer questions about a story",
    "universeRefs": [
      "u.reading.ccss.rl-k-1"
    ],
    "frameworkRefs": [
      "RL.K.1"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "literal",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "literal",
      "grade": "K",
      "variant": 51,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.rl.10",
    "subject": "reading",
    "grade": "K",
    "subDomain": "literature",
    "label": "Join in story time",
    "universeRefs": [
      "u.reading.ccss.rl-k-10"
    ],
    "frameworkRefs": [
      "RL.K.10"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "K",
      "variant": 52,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.rl.2",
    "subject": "reading",
    "grade": "K",
    "subDomain": "literature",
    "label": "Retell a favorite story",
    "universeRefs": [
      "u.reading.ccss.rl-k-2"
    ],
    "frameworkRefs": [
      "RL.K.2"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "retell",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "retell",
      "grade": "K",
      "variant": 53,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.rl.3",
    "subject": "reading",
    "grade": "K",
    "subDomain": "literature",
    "label": "Who, where, and what happens",
    "universeRefs": [
      "u.reading.ccss.rl-k-3"
    ],
    "frameworkRefs": [
      "RL.K.3"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "K",
      "variant": 54,
      "genre": "literary",
      "readingMove": "who"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.rl.4",
    "subject": "reading",
    "grade": "K",
    "subDomain": "literature",
    "label": "Wonder about new story words",
    "universeRefs": [
      "u.reading.ccss.rl-k-4"
    ],
    "frameworkRefs": [
      "RL.K.4"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "vocabulary",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "vocabulary",
      "grade": "K",
      "variant": 55,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.rl.5",
    "subject": "reading",
    "grade": "K",
    "subDomain": "literature",
    "label": "Storybook or poem?",
    "universeRefs": [
      "u.reading.ccss.rl-k-5"
    ],
    "frameworkRefs": [
      "RL.K.5"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "K",
      "variant": 56,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.rl.6",
    "subject": "reading",
    "grade": "K",
    "subDomain": "literature",
    "label": "The writer and the artist of a story",
    "universeRefs": [
      "u.reading.ccss.rl-k-6"
    ],
    "frameworkRefs": [
      "RL.K.6"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "K",
      "variant": 57,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.rl.7",
    "subject": "reading",
    "grade": "K",
    "subDomain": "literature",
    "label": "Match the picture to the story",
    "universeRefs": [
      "u.reading.ccss.rl-k-7"
    ],
    "frameworkRefs": [
      "RL.K.7"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "K",
      "variant": 58,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.rl.9",
    "subject": "reading",
    "grade": "K",
    "subDomain": "literature",
    "label": "Compare two story friends",
    "universeRefs": [
      "u.reading.ccss.rl-k-9"
    ],
    "frameworkRefs": [
      "RL.K.9"
    ],
    "family": "READ-11",
    "kind": "text_evidence",
    "mode": "compare_texts",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-11",
      "mode": "compare_texts",
      "grade": "K",
      "variant": 16,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.k.w.1",
    "subject": "reading",
    "grade": "K",
    "subDomain": "opinion-argument",
    "label": "Share an opinion in writing",
    "universeRefs": [
      "u.writing.ccss.w-k-1"
    ],
    "frameworkRefs": [
      "W.K.1"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "opinion",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "opinion",
      "grade": "K",
      "variant": 0
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.l.11-12.1",
    "subject": "reading",
    "grade": "11",
    "subDomain": "sentence-construction",
    "label": "Control grammar while respecting context",
    "universeRefs": [
      "u.writing.ccss-ela.l-11-12-1"
    ],
    "frameworkRefs": [
      "L.11-12.1"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "clauses",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "clauses",
      "grade": "11",
      "variant": 1
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.l.11-12.1a",
    "subject": "reading",
    "grade": "11",
    "subDomain": "sentence-construction",
    "label": "Recognize that usage depends on context",
    "universeRefs": [
      "u.writing.ccss-ela.l-11-12-1a"
    ],
    "frameworkRefs": [
      "L.11-12.1a"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "usage",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "usage",
      "grade": "11",
      "variant": 2
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.l.11-12.1b",
    "subject": "reading",
    "grade": "11",
    "subDomain": "sentence-construction",
    "label": "Resolve a difficult usage question",
    "universeRefs": [
      "u.writing.ccss-ela.l-11-12-1b"
    ],
    "frameworkRefs": [
      "L.11-12.1b"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "usage",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "usage",
      "grade": "11",
      "variant": 3
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.l.11-12.2",
    "subject": "reading",
    "grade": "11",
    "subDomain": "sentence-construction",
    "label": "Prepare the written details for submission",
    "universeRefs": [
      "u.writing.ccss-ela.l-11-12-2"
    ],
    "frameworkRefs": [
      "L.11-12.2"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "capitalization_punctuation",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "capitalization_punctuation",
      "grade": "11",
      "variant": 4
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.l.11-12.2a",
    "subject": "reading",
    "grade": "11",
    "subDomain": "sentence-construction",
    "label": "Check when words need a hyphen",
    "universeRefs": [
      "u.writing.ccss-ela.l-11-12-2a"
    ],
    "frameworkRefs": [
      "L.11-12.2a"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "11",
      "variant": 5
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.l.11-12.2b",
    "subject": "reading",
    "grade": "11",
    "subDomain": "sentence-construction",
    "label": "Verify unfamiliar specialist spellings",
    "universeRefs": [
      "u.writing.ccss-ela.l-11-12-2b"
    ],
    "frameworkRefs": [
      "L.11-12.2b"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "11",
      "variant": 6
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.l.11-12.3",
    "subject": "reading",
    "grade": "11",
    "subDomain": "sentence-construction",
    "label": "Apply knowledge of language to make effective choices",
    "universeRefs": [
      "u.writing.ccss-ela.l-11-12-3",
      "u.writing.ccss-ela.l-11-12-3a"
    ],
    "frameworkRefs": [
      "L.11-12.3"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "11",
      "variant": 7
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.l.11-12.3a.reception",
    "subject": "reading",
    "grade": "11",
    "subDomain": "sentence-construction",
    "label": "Use sentence structure to unpack difficult text",
    "universeRefs": [
      "u.writing.ccss-ela.l-11-12-3",
      "u.writing.ccss-ela.l-11-12-3a"
    ],
    "frameworkRefs": [
      "L.11-12.3",
      "L.11-12.3a"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "11",
      "variant": 8
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.l.11-12.4",
    "subject": "reading",
    "grade": "11",
    "subDomain": "vocabulary",
    "label": "Choose and combine vocabulary strategies independently",
    "universeRefs": [
      "u.reading.ccss-ela.l-11-12-4"
    ],
    "frameworkRefs": [
      "L.11-12.4"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "11",
      "variant": 67
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.l.11-12.4a",
    "subject": "reading",
    "grade": "11",
    "subDomain": "vocabulary",
    "label": "Resolve a term across a demanding passage",
    "universeRefs": [
      "u.reading.ccss-ela.l-11-12-4a"
    ],
    "frameworkRefs": [
      "L.11-12.4a"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "11",
      "variant": 68
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.l.11-12.4b",
    "subject": "reading",
    "grade": "11",
    "subDomain": "vocabulary",
    "label": "Reshape a word for a precise purpose",
    "universeRefs": [
      "u.reading.ccss-ela.l-11-12-4b"
    ],
    "frameworkRefs": [
      "L.11-12.4b"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "academic_word",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "academic_word",
      "grade": "11",
      "variant": 69
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.l.11-12.4c",
    "subject": "reading",
    "grade": "11",
    "subDomain": "vocabulary",
    "label": "Choose references for precise word use",
    "universeRefs": [
      "u.reading.ccss-ela.l-11-12-4c"
    ],
    "frameworkRefs": [
      "L.11-12.4c"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "11",
      "variant": 70
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.l.11-12.4d",
    "subject": "reading",
    "grade": "11",
    "subDomain": "vocabulary",
    "label": "Reconsider a provisional glossary note",
    "universeRefs": [
      "u.reading.ccss-ela.l-11-12-4d"
    ],
    "frameworkRefs": [
      "L.11-12.4d"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "dictionary_check",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "dictionary_check",
      "grade": "11",
      "variant": 71
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.l.11-12.5",
    "subject": "reading",
    "grade": "11",
    "subDomain": "vocabulary",
    "label": "Defend a nuanced reading of language",
    "universeRefs": [
      "u.reading.ccss-ela.l-11-12-5"
    ],
    "frameworkRefs": [
      "L.11-12.5"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "connotation",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "connotation",
      "grade": "11",
      "variant": 72
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.l.11-12.5a",
    "subject": "reading",
    "grade": "11",
    "subDomain": "vocabulary",
    "label": "Read exaggeration and apparent contradiction",
    "universeRefs": [
      "u.reading.ccss-ela.l-11-12-5a"
    ],
    "frameworkRefs": [
      "L.11-12.5a"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "11",
      "variant": 73
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.l.11-12.5b",
    "subject": "reading",
    "grade": "11",
    "subDomain": "vocabulary",
    "label": "Weigh a precise word choice",
    "universeRefs": [
      "u.reading.ccss-ela.l-11-12-5b"
    ],
    "frameworkRefs": [
      "L.11-12.5b"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "11",
      "variant": 74
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.l.11-12.6",
    "subject": "reading",
    "grade": "11",
    "subDomain": "vocabulary",
    "label": "Build the language needed for an unfamiliar task",
    "universeRefs": [
      "u.reading.ccss-ela.l-11-12-6"
    ],
    "frameworkRefs": [
      "L.11-12.6"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "academic_word",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "academic_word",
      "grade": "11",
      "variant": 75
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.l.9-10.1",
    "subject": "reading",
    "grade": "9",
    "subDomain": "sentence-construction",
    "label": "Demonstrate command of standard English grammar",
    "universeRefs": [
      "u.writing.ccss-ela.l-9-10-1",
      "u.writing.ccss-ela.l-9-10-1a",
      "u.writing.ccss-ela.l-9-10-1b"
    ],
    "frameworkRefs": [
      "L.9-10.1"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "clauses",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "clauses",
      "grade": "9",
      "variant": 9
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.l.9-10.2",
    "subject": "reading",
    "grade": "9",
    "subDomain": "sentence-construction",
    "label": "Proofread a complete passage",
    "universeRefs": [
      "u.writing.ccss-ela.l-9-10-2"
    ],
    "frameworkRefs": [
      "L.9-10.2"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "9",
      "variant": 10
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.l.9-10.2a",
    "subject": "reading",
    "grade": "9",
    "subDomain": "sentence-construction",
    "label": "Join complete thoughts without a comma splice",
    "universeRefs": [
      "u.writing.ccss-ela.l-9-10-2a"
    ],
    "frameworkRefs": [
      "L.9-10.2a"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "capitalization_punctuation",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "capitalization_punctuation",
      "grade": "9",
      "variant": 11
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.l.9-10.2b",
    "subject": "reading",
    "grade": "9",
    "subDomain": "sentence-construction",
    "label": "Prepare a reader for a list or quotation",
    "universeRefs": [
      "u.writing.ccss-ela.l-9-10-2b"
    ],
    "frameworkRefs": [
      "L.9-10.2b"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "9",
      "variant": 12
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.l.9-10.2c",
    "subject": "reading",
    "grade": "9",
    "subDomain": "sentence-construction",
    "label": "Check a draft for spelling traps",
    "universeRefs": [
      "u.writing.ccss-ela.l-9-10-2c"
    ],
    "frameworkRefs": [
      "L.9-10.2c"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "9",
      "variant": 13
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.l.9-10.3",
    "subject": "reading",
    "grade": "9",
    "subDomain": "sentence-construction",
    "label": "Match language choices to their setting",
    "universeRefs": [
      "u.writing.ccss-ela.l-9-10-3"
    ],
    "frameworkRefs": [
      "L.9-10.3"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "9",
      "variant": 14
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.l.9-10.3a",
    "subject": "reading",
    "grade": "9",
    "subDomain": "sentence-construction",
    "label": "Apply a supplied publication style",
    "universeRefs": [
      "u.writing.ccss-ela.l-9-10-3a"
    ],
    "frameworkRefs": [
      "L.9-10.3a"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "9",
      "variant": 15
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.l.9-10.4",
    "subject": "reading",
    "grade": "9",
    "subDomain": "vocabulary",
    "label": "Choose a route through unfamiliar vocabulary",
    "universeRefs": [
      "u.reading.ccss-ela.l-9-10-4"
    ],
    "frameworkRefs": [
      "L.9-10.4"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "9",
      "variant": 76
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.l.9-10.4a",
    "subject": "reading",
    "grade": "9",
    "subDomain": "vocabulary",
    "label": "Test a word meaning against its sentence",
    "universeRefs": [
      "u.reading.ccss-ela.l-9-10-4a"
    ],
    "frameworkRefs": [
      "L.9-10.4a"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "9",
      "variant": 77
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.l.9-10.4b",
    "subject": "reading",
    "grade": "9",
    "subDomain": "vocabulary",
    "label": "Choose a useful form from a word family",
    "universeRefs": [
      "u.reading.ccss-ela.l-9-10-4b"
    ],
    "frameworkRefs": [
      "L.9-10.4b"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "word_form",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "word_form",
      "grade": "9",
      "variant": 78
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.l.9-10.4c",
    "subject": "reading",
    "grade": "9",
    "subDomain": "vocabulary",
    "label": "Find the word details a task needs",
    "universeRefs": [
      "u.reading.ccss-ela.l-9-10-4c"
    ],
    "frameworkRefs": [
      "L.9-10.4c"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "dictionary_check",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "dictionary_check",
      "grade": "9",
      "variant": 79
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.l.9-10.4d",
    "subject": "reading",
    "grade": "9",
    "subDomain": "vocabulary",
    "label": "Check a first guess about a word",
    "universeRefs": [
      "u.reading.ccss-ela.l-9-10-4d"
    ],
    "frameworkRefs": [
      "L.9-10.4d"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "9",
      "variant": 80
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.l.9-10.5",
    "subject": "reading",
    "grade": "9",
    "subDomain": "vocabulary",
    "label": "Connect figurative meaning and word relationships",
    "universeRefs": [
      "u.reading.ccss-ela.l-9-10-5"
    ],
    "frameworkRefs": [
      "L.9-10.5"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "figurative",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "figurative",
      "grade": "9",
      "variant": 81
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.l.9-10.5a",
    "subject": "reading",
    "grade": "9",
    "subDomain": "vocabulary",
    "label": "Unpack softened and contradictory expressions",
    "universeRefs": [
      "u.reading.ccss-ela.l-9-10-5a"
    ],
    "frameworkRefs": [
      "L.9-10.5a"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "9",
      "variant": 82
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.l.9-10.5b",
    "subject": "reading",
    "grade": "9",
    "subDomain": "vocabulary",
    "label": "Choose between words with different associations",
    "universeRefs": [
      "u.reading.ccss-ela.l-9-10-5b"
    ],
    "frameworkRefs": [
      "L.9-10.5b"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "connotation",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "connotation",
      "grade": "9",
      "variant": 83
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.l.9-10.6",
    "subject": "reading",
    "grade": "9",
    "subDomain": "vocabulary",
    "label": "Build a vocabulary record from reading",
    "universeRefs": [
      "u.reading.ccss-ela.l-9-10-6"
    ],
    "frameworkRefs": [
      "L.9-10.6"
    ],
    "family": "READ-06",
    "kind": "word_meaning",
    "mode": "context_clue",
    "spec": {
      "kind": "word_meaning",
      "family": "READ-06",
      "mode": "context_clue",
      "grade": "9",
      "variant": 84
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.ri.11-12.1",
    "subject": "reading",
    "grade": "11",
    "subDomain": "informational-text",
    "label": "Find the limits of a nonfiction claim",
    "universeRefs": [
      "u.reading.ccss-ela.ri-11-12-1"
    ],
    "frameworkRefs": [
      "RI.11-12.1"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "11",
      "variant": 78,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.ri.11-12.10",
    "subject": "reading",
    "grade": "11",
    "subDomain": "informational-text",
    "label": "Resolve tensions while reading demanding nonfiction",
    "universeRefs": [
      "u.reading.ccss-ela.ri-11-12-10"
    ],
    "frameworkRefs": [
      "RI.11-12.10"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "11",
      "variant": 79,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.ri.11-12.2",
    "subject": "reading",
    "grade": "11",
    "subDomain": "informational-text",
    "label": "Keep interacting ideas in a concise account",
    "universeRefs": [
      "u.reading.ccss-ela.ri-11-12-2"
    ],
    "frameworkRefs": [
      "RI.11-12.2"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "11",
      "variant": 80,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.ri.11-12.3",
    "subject": "reading",
    "grade": "11",
    "subDomain": "informational-text",
    "label": "Justify the links in a complex explanation",
    "universeRefs": [
      "u.reading.ccss-ela.ri-11-12-3"
    ],
    "frameworkRefs": [
      "RI.11-12.3"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "11",
      "variant": 81,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.ri.11-12.4",
    "subject": "reading",
    "grade": "11",
    "subDomain": "informational-text",
    "label": "Revise a glossary as a text adds qualifications",
    "universeRefs": [
      "u.reading.ccss-ela.ri-11-12-4"
    ],
    "frameworkRefs": [
      "RI.11-12.4"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "11",
      "variant": 82,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.ri.11-12.5",
    "subject": "reading",
    "grade": "11",
    "subDomain": "informational-text",
    "label": "Test how an argument's arrangement works",
    "universeRefs": [
      "u.reading.ccss-ela.ri-11-12-5"
    ],
    "frameworkRefs": [
      "RI.11-12.5"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "11",
      "variant": 83,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.ri.11-12.6",
    "subject": "reading",
    "grade": "11",
    "subDomain": "informational-text",
    "label": "Account for the force of a nonfiction passage",
    "universeRefs": [
      "u.reading.ccss-ela.ri-11-12-6"
    ],
    "frameworkRefs": [
      "RI.11-12.6"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "11",
      "variant": 84,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.ri.11-12.7",
    "subject": "reading",
    "grade": "12",
    "subDomain": "informational-text",
    "label": "Integrate information from multiple sources / media",
    "universeRefs": [
      "u.reading.ccss-ela.ri-11-12-7"
    ],
    "frameworkRefs": [
      "RI.11-12.7"
    ],
    "family": "READ-10",
    "kind": "text_evidence",
    "mode": "source_credibility",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-10",
      "mode": "source_credibility",
      "grade": "12",
      "variant": 1,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.ri.11-12.7.evaluation",
    "subject": "reading",
    "grade": "11",
    "subDomain": "informational-text",
    "label": "Weigh sources before combining their information",
    "universeRefs": [
      "u.reading.ccss-ela.ri-11-12-7"
    ],
    "frameworkRefs": [
      "RI.11-12.7"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "11",
      "variant": 85,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.ri.11-12.8",
    "subject": "reading",
    "grade": "12",
    "subDomain": "argument-rhetoric",
    "label": "Evaluate seminal US documents",
    "universeRefs": [
      "u.reading.ccss-ela.ri-11-12-8"
    ],
    "frameworkRefs": [
      "RI.11-12.8"
    ],
    "family": "READ-10",
    "kind": "text_evidence",
    "mode": "claim_evidence",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-10",
      "mode": "claim_evidence",
      "grade": "12",
      "variant": 2,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.ri.11-12.9",
    "subject": "reading",
    "grade": "11",
    "subDomain": "argument-rhetoric",
    "label": "Read foundational documents in historical context",
    "universeRefs": [
      "u.reading.ccss-ela.ri-11-12-9"
    ],
    "frameworkRefs": [
      "RI.11-12.9"
    ],
    "family": "READ-10",
    "kind": "text_evidence",
    "mode": "author_purpose",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-10",
      "mode": "author_purpose",
      "grade": "11",
      "variant": 3,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.ri.9-10.1",
    "subject": "reading",
    "grade": "9",
    "subDomain": "informational-text",
    "label": "Back up a reading of nonfiction",
    "universeRefs": [
      "u.reading.ccss-ela.ri-9-10-1"
    ],
    "frameworkRefs": [
      "RI.9-10.1"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "9",
      "variant": 86,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.ri.9-10.10",
    "subject": "reading",
    "grade": "9",
    "subDomain": "informational-text",
    "label": "Read extended nonfiction with evidence",
    "universeRefs": [
      "u.reading.ccss-ela.ri-9-10-10"
    ],
    "frameworkRefs": [
      "RI.9-10.10"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "inference",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "inference",
      "grade": "9",
      "variant": 87,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.ri.9-10.2",
    "subject": "reading",
    "grade": "9",
    "subDomain": "informational-text",
    "label": "Follow and condense a nonfiction main point",
    "universeRefs": [
      "u.reading.ccss-ela.ri-9-10-2"
    ],
    "frameworkRefs": [
      "RI.9-10.2"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "9",
      "variant": 88,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.ri.9-10.3",
    "subject": "reading",
    "grade": "9",
    "subDomain": "informational-text",
    "label": "Map the steps of an explanation",
    "universeRefs": [
      "u.reading.ccss-ela.ri-9-10-3"
    ],
    "frameworkRefs": [
      "RI.9-10.3"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "9",
      "variant": 89,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.ri.9-10.4",
    "subject": "reading",
    "grade": "9",
    "subDomain": "informational-text",
    "label": "Read the effect of a cluster of words",
    "universeRefs": [
      "u.reading.ccss-ela.ri-9-10-4"
    ],
    "frameworkRefs": [
      "RI.9-10.4"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "text_structure",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "text_structure",
      "grade": "9",
      "variant": 90,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.ri.9-10.5",
    "subject": "reading",
    "grade": "9",
    "subDomain": "informational-text",
    "label": "Find the job of a sentence or section",
    "universeRefs": [
      "u.reading.ccss-ela.ri-9-10-5"
    ],
    "frameworkRefs": [
      "RI.9-10.5"
    ],
    "family": "READ-09",
    "kind": "text_evidence",
    "mode": "main_idea",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-09",
      "mode": "main_idea",
      "grade": "9",
      "variant": 91,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.ri.9-10.6",
    "subject": "reading",
    "grade": "10",
    "subDomain": "informational-text",
    "label": "Identify author's point of view and rhetoric",
    "universeRefs": [
      "u.reading.ccss-ela.ri-9-10-6"
    ],
    "frameworkRefs": [
      "RI.9-10.6"
    ],
    "family": "READ-08",
    "kind": "text_evidence",
    "mode": "point_of_view",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-08",
      "mode": "point_of_view",
      "grade": "10",
      "variant": 18,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.ri.9-10.7",
    "subject": "reading",
    "grade": "9",
    "subDomain": "informational-text",
    "label": "Compare written and audiovisual accounts",
    "universeRefs": [
      "u.reading.ccss-ela.ri-9-10-7"
    ],
    "frameworkRefs": [
      "RI.9-10.7"
    ],
    "family": "READ-11",
    "kind": "text_evidence",
    "mode": "compare_texts",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-11",
      "mode": "compare_texts",
      "grade": "9",
      "variant": 17,
      "genre": "informational"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.ri.9-10.8",
    "subject": "reading",
    "grade": "10",
    "subDomain": "argument-rhetoric",
    "label": "Evaluate an argument for validity",
    "universeRefs": [
      "u.reading.ccss-ela.ri-9-10-8"
    ],
    "frameworkRefs": [
      "RI.9-10.8"
    ],
    "family": "READ-10",
    "kind": "text_evidence",
    "mode": "claim_evidence",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-10",
      "mode": "claim_evidence",
      "grade": "10",
      "variant": 4,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.ri.9-10.8.verification",
    "subject": "reading",
    "grade": "9",
    "subDomain": "argument-rhetoric",
    "label": "Check claims and misleading argument moves",
    "universeRefs": [
      "u.reading.ccss-ela.ri-9-10-8"
    ],
    "frameworkRefs": [
      "RI.9-10.8"
    ],
    "family": "READ-10",
    "kind": "text_evidence",
    "mode": "claim_evidence",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-10",
      "mode": "claim_evidence",
      "grade": "9",
      "variant": 5,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.ri.9-10.9",
    "subject": "reading",
    "grade": "9",
    "subDomain": "argument-rhetoric",
    "label": "Connect influential U.S. texts through a shared issue",
    "universeRefs": [
      "u.reading.ccss-ela.ri-9-10-9"
    ],
    "frameworkRefs": [
      "RI.9-10.9"
    ],
    "family": "READ-10",
    "kind": "text_evidence",
    "mode": "claim_evidence",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-10",
      "mode": "claim_evidence",
      "grade": "9",
      "variant": 6,
      "genre": "informational"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.rl.11-12.1",
    "subject": "reading",
    "grade": "11",
    "subDomain": "literature",
    "label": "Distinguish a supported reading from an open question",
    "universeRefs": [
      "u.reading.ccss-ela.rl-11-12-1"
    ],
    "frameworkRefs": [
      "RL.11-12.1"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "literal",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "literal",
      "grade": "11",
      "variant": 59,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.rl.11-12.10",
    "subject": "reading",
    "grade": "11",
    "subDomain": "literature",
    "label": "Sustain a reading across complex literary forms",
    "universeRefs": [
      "u.reading.ccss-ela.rl-11-12-10"
    ],
    "frameworkRefs": [
      "RL.11-12.10"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "11",
      "variant": 60,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.rl.11-12.2",
    "subject": "reading",
    "grade": "11",
    "subDomain": "literature",
    "label": "Analyze how two or more themes interact",
    "universeRefs": [
      "u.reading.ccss-ela.rl-11-12-2"
    ],
    "frameworkRefs": [
      "RL.11-12.2"
    ],
    "family": "READ-08",
    "kind": "text_evidence",
    "mode": "theme",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-08",
      "mode": "theme",
      "grade": "11",
      "variant": 19,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.rl.11-12.2.summary",
    "subject": "reading",
    "grade": "11",
    "subDomain": "literature",
    "label": "Condense a story without flattening its themes",
    "universeRefs": [
      "u.reading.ccss-ela.rl-11-12-2"
    ],
    "frameworkRefs": [
      "RL.11-12.2"
    ],
    "family": "READ-08",
    "kind": "text_evidence",
    "mode": "theme",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-08",
      "mode": "theme",
      "grade": "11",
      "variant": 20,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.rl.11-12.3",
    "subject": "reading",
    "grade": "11",
    "subDomain": "literature",
    "label": "Connect storytelling choices across the work",
    "universeRefs": [
      "u.reading.ccss-ela.rl-11-12-3"
    ],
    "frameworkRefs": [
      "RL.11-12.3"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "11",
      "variant": 61,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.rl.11-12.4",
    "subject": "reading",
    "grade": "11",
    "subDomain": "literature",
    "label": "Work through layered or unexpected language",
    "universeRefs": [
      "u.reading.ccss-ela.rl-11-12-4"
    ],
    "frameworkRefs": [
      "RL.11-12.4"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "language_choice",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "language_choice",
      "grade": "11",
      "variant": 62,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.rl.11-12.5",
    "subject": "reading",
    "grade": "11",
    "subDomain": "literature",
    "label": "Analyze how authorial choices shape structure",
    "universeRefs": [
      "u.reading.ccss-ela.rl-11-12-5"
    ],
    "frameworkRefs": [
      "RL.11-12.5"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "11",
      "variant": 63,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.rl.11-12.5.whole",
    "subject": "reading",
    "grade": "11",
    "subDomain": "literature",
    "label": "Connect a work's parts to its overall shape",
    "universeRefs": [
      "u.reading.ccss-ela.rl-11-12-5"
    ],
    "frameworkRefs": [
      "RL.11-12.5"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "11",
      "variant": 64,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.rl.11-12.6",
    "subject": "reading",
    "grade": "11",
    "subDomain": "literature",
    "label": "Read beyond a narrator's literal words",
    "universeRefs": [
      "u.reading.ccss-ela.rl-11-12-6"
    ],
    "frameworkRefs": [
      "RL.11-12.6"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "11",
      "variant": 65,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.rl.11-12.7",
    "subject": "reading",
    "grade": "11",
    "subDomain": "literature",
    "label": "Judge competing readings in performance or adaptation",
    "universeRefs": [
      "u.reading.ccss-ela.rl-11-12-7"
    ],
    "frameworkRefs": [
      "RL.11-12.7"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "11",
      "variant": 66,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.rl.11-12.9",
    "subject": "reading",
    "grade": "11",
    "subDomain": "literature",
    "label": "Compare shared concerns across American literary periods",
    "universeRefs": [
      "u.reading.ccss-ela.rl-11-12-9"
    ],
    "frameworkRefs": [
      "RL.11-12.9"
    ],
    "family": "READ-11",
    "kind": "text_evidence",
    "mode": "compare_texts",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-11",
      "mode": "compare_texts",
      "grade": "11",
      "variant": 18,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.rl.9-10.1",
    "subject": "reading",
    "grade": "9",
    "subDomain": "literature",
    "label": "Cite strong textual evidence for analysis",
    "universeRefs": [
      "u.reading.ccss-ela.rl-9-10-1"
    ],
    "frameworkRefs": [
      "RL.9-10.1"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "inference",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "inference",
      "grade": "9",
      "variant": 67,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.rl.9-10.10",
    "subject": "reading",
    "grade": "9",
    "subDomain": "literature",
    "label": "Read complex stories, plays, and poems",
    "universeRefs": [
      "u.reading.ccss-ela.rl-9-10-10"
    ],
    "frameworkRefs": [
      "RL.9-10.10"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "9",
      "variant": 68,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.rl.9-10.2",
    "subject": "reading",
    "grade": "9",
    "subDomain": "literature",
    "label": "Determine theme and summarize",
    "universeRefs": [
      "u.reading.ccss-ela.rl-9-10-2"
    ],
    "frameworkRefs": [
      "RL.9-10.2"
    ],
    "family": "READ-08",
    "kind": "text_evidence",
    "mode": "theme",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-08",
      "mode": "theme",
      "grade": "9",
      "variant": 21,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.rl.9-10.2.development",
    "subject": "reading",
    "grade": "9",
    "subDomain": "literature",
    "label": "Trace the growth of a literary theme",
    "universeRefs": [
      "u.reading.ccss-ela.rl-9-10-2"
    ],
    "frameworkRefs": [
      "RL.9-10.2"
    ],
    "family": "READ-08",
    "kind": "text_evidence",
    "mode": "theme",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-08",
      "mode": "theme",
      "grade": "9",
      "variant": 22,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.rl.9-10.3",
    "subject": "reading",
    "grade": "9",
    "subDomain": "literature",
    "label": "Follow a character's competing motives",
    "universeRefs": [
      "u.reading.ccss-ela.rl-9-10-3"
    ],
    "frameworkRefs": [
      "RL.9-10.3"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "9",
      "variant": 69,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.rl.9-10.4",
    "subject": "reading",
    "grade": "10",
    "subDomain": "literature",
    "label": "Analyze word choice and tone",
    "universeRefs": [
      "u.reading.ccss-ela.rl-9-10-4"
    ],
    "frameworkRefs": [
      "RL.9-10.4"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "vocabulary",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "vocabulary",
      "grade": "10",
      "variant": 70,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.rl.9-10.5",
    "subject": "reading",
    "grade": "9",
    "subDomain": "literature",
    "label": "Notice when a story releases information",
    "universeRefs": [
      "u.reading.ccss-ela.rl-9-10-5"
    ],
    "frameworkRefs": [
      "RL.9-10.5"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "9",
      "variant": 71,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.rl.9-10.6",
    "subject": "reading",
    "grade": "9",
    "subDomain": "literature",
    "label": "Read a perspective in its own context",
    "universeRefs": [
      "u.reading.ccss-ela.rl-9-10-6"
    ],
    "frameworkRefs": [
      "RL.9-10.6"
    ],
    "family": "READ-08",
    "kind": "text_evidence",
    "mode": "point_of_view",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-08",
      "mode": "point_of_view",
      "grade": "9",
      "variant": 23,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.rl.9-10.7",
    "subject": "reading",
    "grade": "9",
    "subDomain": "literature",
    "label": "Compare two artistic treatments of a scene",
    "universeRefs": [
      "u.reading.ccss-ela.rl-9-10-7"
    ],
    "frameworkRefs": [
      "RL.9-10.7"
    ],
    "family": "READ-11",
    "kind": "text_evidence",
    "mode": "compare_texts",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-11",
      "mode": "compare_texts",
      "grade": "9",
      "variant": 19,
      "genre": "literary"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.rl.9-10.9",
    "subject": "reading",
    "grade": "9",
    "subDomain": "literature",
    "label": "Recognize a later work's use of an earlier source",
    "universeRefs": [
      "u.reading.ccss-ela.rl-9-10-9"
    ],
    "frameworkRefs": [
      "RL.9-10.9"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "9",
      "variant": 72,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.sl.11-12.3",
    "subject": "reading",
    "grade": "11",
    "subDomain": "receptive-language",
    "label": "Evaluate a speaker's reasoning and rhetoric",
    "universeRefs": [
      "u.speech.ccss-ela.sl-11-12-3"
    ],
    "frameworkRefs": [
      "SL.11-12.3"
    ],
    "family": "READ-01",
    "kind": "sound_boxes",
    "mode": "phoneme_blend",
    "spec": {
      "kind": "sound_boxes",
      "family": "READ-01",
      "mode": "phoneme_blend",
      "grade": "11"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.sl.9-10.4",
    "subject": "reading",
    "grade": "10",
    "subDomain": "expressive-language",
    "label": "Present findings clearly and concisely",
    "universeRefs": [
      "u.speech.ccss-ela.sl-9-10-4"
    ],
    "frameworkRefs": [
      "SL.9-10.4"
    ],
    "family": "READ-01",
    "kind": "sound_boxes",
    "mode": "phoneme_blend",
    "spec": {
      "kind": "sound_boxes",
      "family": "READ-01",
      "mode": "phoneme_blend",
      "grade": "10"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.11-12.1",
    "subject": "reading",
    "grade": "11",
    "subDomain": "opinion-argument",
    "label": "Write an extended argument with nuanced claims",
    "universeRefs": [
      "u.writing.ccss-ela.w-11-12-1"
    ],
    "frameworkRefs": [
      "W.11-12.1"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "argument",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "argument",
      "grade": "11",
      "variant": 1,
      "slotIndex": 0
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.11-12.10",
    "subject": "reading",
    "grade": "11",
    "subDomain": "revision",
    "label": "Maintain writing across different demands",
    "universeRefs": [
      "u.writing.ccss-ela.w-11-12-10"
    ],
    "frameworkRefs": [
      "W.11-12.10"
    ],
    "family": "WRITE-12",
    "kind": "revision_lab",
    "mode": "add_detail",
    "spec": {
      "kind": "revision_lab",
      "family": "WRITE-12",
      "mode": "add_detail",
      "grade": "11",
      "variant": 0
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.11-12.1a",
    "subject": "reading",
    "grade": "11",
    "subDomain": "opinion-argument",
    "label": "Frame why a disputed claim matters",
    "universeRefs": [
      "u.writing.ccss-ela.w-11-12-1a"
    ],
    "frameworkRefs": [
      "W.11-12.1a"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "opinion",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "opinion",
      "grade": "11",
      "variant": 2,
      "slotIndex": 0
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.11-12.1b",
    "subject": "reading",
    "grade": "11",
    "subDomain": "opinion-argument",
    "label": "Anticipate a reader’s strongest objection",
    "universeRefs": [
      "u.writing.ccss-ela.w-11-12-1b"
    ],
    "frameworkRefs": [
      "W.11-12.1b"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "opinion",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "opinion",
      "grade": "11",
      "variant": 3
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.11-12.1c",
    "subject": "reading",
    "grade": "11",
    "subDomain": "opinion-argument",
    "label": "Coordinate an extended argument",
    "universeRefs": [
      "u.writing.ccss-ela.w-11-12-1c"
    ],
    "frameworkRefs": [
      "W.11-12.1c"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "argument",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "argument",
      "grade": "11",
      "variant": 4
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.11-12.1d",
    "subject": "reading",
    "grade": "11",
    "subDomain": "opinion-argument",
    "label": "Adopt a discipline’s argumentative voice",
    "universeRefs": [
      "u.writing.ccss-ela.w-11-12-1d"
    ],
    "frameworkRefs": [
      "W.11-12.1d"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "argument",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "argument",
      "grade": "11",
      "variant": 5
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.11-12.1e",
    "subject": "reading",
    "grade": "11",
    "subDomain": "opinion-argument",
    "label": "Close an extended argument with its implications",
    "universeRefs": [
      "u.writing.ccss-ela.w-11-12-1e"
    ],
    "frameworkRefs": [
      "W.11-12.1e"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "argument",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "argument",
      "grade": "11",
      "variant": 6
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.11-12.2",
    "subject": "reading",
    "grade": "11",
    "subDomain": "informative",
    "label": "Compose an integrated explanatory work",
    "universeRefs": [
      "u.writing.ccss-ela.w-11-12-2"
    ],
    "frameworkRefs": [
      "W.11-12.2"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "11",
      "variant": 0
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.11-12.2a",
    "subject": "reading",
    "grade": "11",
    "subDomain": "informative",
    "label": "Design a cumulative explanation",
    "universeRefs": [
      "u.writing.ccss-ela.w-11-12-2a"
    ],
    "frameworkRefs": [
      "W.11-12.2a"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "11",
      "variant": 1
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.11-12.2b",
    "subject": "reading",
    "grade": "11",
    "subDomain": "informative",
    "label": "Develop the most consequential ideas fully",
    "universeRefs": [
      "u.writing.ccss-ela.w-11-12-2b"
    ],
    "frameworkRefs": [
      "W.11-12.2b"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "11",
      "variant": 2
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.11-12.2c",
    "subject": "reading",
    "grade": "11",
    "subDomain": "informative",
    "label": "Connect complex ideas without oversimplifying",
    "universeRefs": [
      "u.writing.ccss-ela.w-11-12-2c"
    ],
    "frameworkRefs": [
      "W.11-12.2c"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "11",
      "variant": 3
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.11-12.2d",
    "subject": "reading",
    "grade": "11",
    "subDomain": "informative",
    "label": "Make an unfamiliar concept accessible",
    "universeRefs": [
      "u.writing.ccss-ela.w-11-12-2d"
    ],
    "frameworkRefs": [
      "W.11-12.2d"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "11",
      "variant": 4
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.11-12.2e",
    "subject": "reading",
    "grade": "11",
    "subDomain": "informative",
    "label": "Sustain a field-appropriate explanatory voice",
    "universeRefs": [
      "u.writing.ccss-ela.w-11-12-2e"
    ],
    "frameworkRefs": [
      "W.11-12.2e"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "11",
      "variant": 5
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.11-12.2f",
    "subject": "reading",
    "grade": "11",
    "subDomain": "informative",
    "label": "Explain the significance of a complex account",
    "universeRefs": [
      "u.writing.ccss-ela.w-11-12-2f"
    ],
    "frameworkRefs": [
      "W.11-12.2f"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "11",
      "variant": 6
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.11-12.3",
    "subject": "reading",
    "grade": "11",
    "subDomain": "narrative",
    "label": "Sustain a purposeful narrative",
    "universeRefs": [
      "u.writing.ccss-ela.w-11-12-3"
    ],
    "frameworkRefs": [
      "W.11-12.3"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "11",
      "variant": 0,
      "slotIndex": 0
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.11-12.3a",
    "subject": "reading",
    "grade": "11",
    "subDomain": "narrative",
    "label": "Open a narrative with meaningful stakes",
    "universeRefs": [
      "u.writing.ccss-ela.w-11-12-3a"
    ],
    "frameworkRefs": [
      "W.11-12.3a"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "11",
      "variant": 1
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.11-12.3b",
    "subject": "reading",
    "grade": "11",
    "subDomain": "narrative",
    "label": "Coordinate narrative threads",
    "universeRefs": [
      "u.writing.ccss-ela.w-11-12-3b"
    ],
    "frameworkRefs": [
      "W.11-12.3b"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "11",
      "variant": 2
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.11-12.3c",
    "subject": "reading",
    "grade": "11",
    "subDomain": "narrative",
    "label": "Steer events toward a deliberate effect",
    "universeRefs": [
      "u.writing.ccss-ela.w-11-12-3c"
    ],
    "frameworkRefs": [
      "W.11-12.3c"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "11",
      "variant": 3
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.11-12.3d",
    "subject": "reading",
    "grade": "11",
    "subDomain": "narrative",
    "label": "Make narrative detail carry meaning",
    "universeRefs": [
      "u.writing.ccss-ela.w-11-12-3d"
    ],
    "frameworkRefs": [
      "W.11-12.3d"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "11",
      "variant": 4
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.11-12.3e",
    "subject": "reading",
    "grade": "11",
    "subDomain": "narrative",
    "label": "Resolve a narrative with earned reflection",
    "universeRefs": [
      "u.writing.ccss-ela.w-11-12-3e"
    ],
    "frameworkRefs": [
      "W.11-12.3e"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "11",
      "variant": 5
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.11-12.4",
    "subject": "reading",
    "grade": "11",
    "subDomain": "revision",
    "label": "Align an extended work with its purpose",
    "universeRefs": [
      "u.writing.ccss-ela.w-11-12-4"
    ],
    "frameworkRefs": [
      "W.11-12.4"
    ],
    "family": "WRITE-12",
    "kind": "revision_lab",
    "mode": "add_detail",
    "spec": {
      "kind": "revision_lab",
      "family": "WRITE-12",
      "mode": "add_detail",
      "grade": "11",
      "variant": 1
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.11-12.5.replanning",
    "subject": "reading",
    "grade": "11",
    "subDomain": "revision",
    "label": "Replan when revision alone is insufficient",
    "universeRefs": [
      "u.writing.ccss-ela.w-11-12-5"
    ],
    "frameworkRefs": [
      "W.11-12.5"
    ],
    "family": "WRITE-12",
    "kind": "revision_lab",
    "mode": "add_detail",
    "spec": {
      "kind": "revision_lab",
      "family": "WRITE-12",
      "mode": "add_detail",
      "grade": "11",
      "variant": 2
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.11-12.6",
    "subject": "reading",
    "grade": "11",
    "subDomain": "revision",
    "label": "Keep a digital work responsive to new evidence",
    "universeRefs": [
      "u.writing.ccss-ela.w-11-12-6"
    ],
    "frameworkRefs": [
      "W.11-12.6"
    ],
    "family": "WRITE-12",
    "kind": "revision_lab",
    "mode": "feedback_to_revision",
    "spec": {
      "kind": "revision_lab",
      "family": "WRITE-12",
      "mode": "feedback_to_revision",
      "grade": "11",
      "variant": 3
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.11-12.7",
    "subject": "reading",
    "grade": "12",
    "subDomain": "research",
    "label": "Conduct a sustained research project",
    "universeRefs": [
      "u.writing.ccss-ela.w-11-12-7"
    ],
    "frameworkRefs": [
      "W.11-12.7"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "12",
      "variant": 0
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.11-12.7.adaptive-inquiry",
    "subject": "reading",
    "grade": "11",
    "subDomain": "research",
    "label": "Resize an inquiry to the evidence",
    "universeRefs": [
      "u.writing.ccss-ela.w-11-12-7"
    ],
    "frameworkRefs": [
      "W.11-12.7"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "11",
      "variant": 1
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.11-12.8.retrieval-citation",
    "subject": "reading",
    "grade": "11",
    "subDomain": "research",
    "label": "Trace a disciplined source search",
    "universeRefs": [
      "u.writing.ccss-ela.w-11-12-8"
    ],
    "frameworkRefs": [
      "W.11-12.8"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_citation",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_citation",
      "grade": "11",
      "variant": 2
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.11-12.9",
    "subject": "reading",
    "grade": "11",
    "subDomain": "research",
    "label": "Sustain analysis with textual evidence",
    "universeRefs": [
      "u.writing.ccss-ela.w-11-12-9"
    ],
    "frameworkRefs": [
      "W.11-12.9"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "11",
      "variant": 3
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.11-12.9a",
    "subject": "reading",
    "grade": "11",
    "subDomain": "research",
    "label": "Write about a shared concern within a literary period",
    "universeRefs": [
      "u.writing.ccss-ela.w-11-12-9a"
    ],
    "frameworkRefs": [
      "W.11-12.9a"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "11",
      "variant": 4
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.11-12.9b",
    "subject": "reading",
    "grade": "11",
    "subDomain": "research",
    "label": "Write about the reasoning of a consequential text",
    "universeRefs": [
      "u.writing.ccss-ela.w-11-12-9b"
    ],
    "frameworkRefs": [
      "W.11-12.9b"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "11",
      "variant": 5
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.9-10.1",
    "subject": "reading",
    "grade": "9",
    "subDomain": "opinion-argument",
    "label": "Write an argument with claims and evidence",
    "universeRefs": [
      "u.writing.ccss-ela.w-9-10-1"
    ],
    "frameworkRefs": [
      "W.9-10.1"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "argument",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "argument",
      "grade": "9",
      "variant": 7,
      "slotIndex": 0
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.9-10.10",
    "subject": "reading",
    "grade": "9",
    "subDomain": "revision",
    "label": "Develop a flexible writing routine",
    "universeRefs": [
      "u.writing.ccss-ela.w-9-10-10"
    ],
    "frameworkRefs": [
      "W.9-10.10"
    ],
    "family": "WRITE-12",
    "kind": "revision_lab",
    "mode": "add_detail",
    "spec": {
      "kind": "revision_lab",
      "family": "WRITE-12",
      "mode": "add_detail",
      "grade": "9",
      "variant": 4
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.9-10.1a",
    "subject": "reading",
    "grade": "9",
    "subDomain": "opinion-argument",
    "label": "Give a reader a map of the disagreement",
    "universeRefs": [
      "u.writing.ccss-ela.w-9-10-1a"
    ],
    "frameworkRefs": [
      "W.9-10.1a"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "opinion",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "opinion",
      "grade": "9",
      "variant": 8
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.9-10.1b",
    "subject": "reading",
    "grade": "9",
    "subDomain": "opinion-argument",
    "label": "Test both sides against evidence",
    "universeRefs": [
      "u.writing.ccss-ela.w-9-10-1b"
    ],
    "frameworkRefs": [
      "W.9-10.1b"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "argument",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "argument",
      "grade": "9",
      "variant": 9
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.9-10.1c",
    "subject": "reading",
    "grade": "9",
    "subDomain": "opinion-argument",
    "label": "Make an argument’s connections visible",
    "universeRefs": [
      "u.writing.ccss-ela.w-9-10-1c"
    ],
    "frameworkRefs": [
      "W.9-10.1c"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "argument",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "argument",
      "grade": "9",
      "variant": 10
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.9-10.1d",
    "subject": "reading",
    "grade": "9",
    "subDomain": "opinion-argument",
    "label": "Keep an argument measured",
    "universeRefs": [
      "u.writing.ccss-ela.w-9-10-1d"
    ],
    "frameworkRefs": [
      "W.9-10.1d"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "argument",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "argument",
      "grade": "9",
      "variant": 11
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.9-10.1e",
    "subject": "reading",
    "grade": "9",
    "subDomain": "opinion-argument",
    "label": "End an argument with a warranted judgment",
    "universeRefs": [
      "u.writing.ccss-ela.w-9-10-1e"
    ],
    "frameworkRefs": [
      "W.9-10.1e"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "argument",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "argument",
      "grade": "9",
      "variant": 12
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.9-10.2",
    "subject": "reading",
    "grade": "9",
    "subDomain": "informative",
    "label": "Write an informative/explanatory text",
    "universeRefs": [
      "u.writing.ccss-ela.w-9-10-2"
    ],
    "frameworkRefs": [
      "W.9-10.2"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "9",
      "variant": 7
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.9-10.2a",
    "subject": "reading",
    "grade": "9",
    "subDomain": "informative",
    "label": "Build a navigable explanation",
    "universeRefs": [
      "u.writing.ccss-ela.w-9-10-2a"
    ],
    "frameworkRefs": [
      "W.9-10.2a"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "9",
      "variant": 8
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.9-10.2b",
    "subject": "reading",
    "grade": "9",
    "subDomain": "informative",
    "label": "Choose enough detail for the reader",
    "universeRefs": [
      "u.writing.ccss-ela.w-9-10-2b"
    ],
    "frameworkRefs": [
      "W.9-10.2b"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "9",
      "variant": 9
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.9-10.2c",
    "subject": "reading",
    "grade": "9",
    "subDomain": "informative",
    "label": "Carry an explanation across sections",
    "universeRefs": [
      "u.writing.ccss-ela.w-9-10-2c"
    ],
    "frameworkRefs": [
      "W.9-10.2c"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "9",
      "variant": 10
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.9-10.2d",
    "subject": "reading",
    "grade": "9",
    "subDomain": "informative",
    "label": "Name technical ideas precisely",
    "universeRefs": [
      "u.writing.ccss-ela.w-9-10-2d"
    ],
    "frameworkRefs": [
      "W.9-10.2d"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "9",
      "variant": 11
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.9-10.2e",
    "subject": "reading",
    "grade": "9",
    "subDomain": "informative",
    "label": "Keep explanation distinct from personal reaction",
    "universeRefs": [
      "u.writing.ccss-ela.w-9-10-2e"
    ],
    "frameworkRefs": [
      "W.9-10.2e"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "9",
      "variant": 12
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.9-10.2f",
    "subject": "reading",
    "grade": "9",
    "subDomain": "informative",
    "label": "Show why an explanation matters",
    "universeRefs": [
      "u.writing.ccss-ela.w-9-10-2f"
    ],
    "frameworkRefs": [
      "W.9-10.2f"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "9",
      "variant": 13
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.9-10.3",
    "subject": "reading",
    "grade": "9",
    "subDomain": "narrative",
    "label": "Bring a narrative together",
    "universeRefs": [
      "u.writing.ccss-ela.w-9-10-3"
    ],
    "frameworkRefs": [
      "W.9-10.3"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "9",
      "variant": 6
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.9-10.3a",
    "subject": "reading",
    "grade": "9",
    "subDomain": "narrative",
    "label": "Open a story around a clear situation",
    "universeRefs": [
      "u.writing.ccss-ela.w-9-10-3a"
    ],
    "frameworkRefs": [
      "W.9-10.3a"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "9",
      "variant": 7
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.9-10.3b",
    "subject": "reading",
    "grade": "9",
    "subDomain": "narrative",
    "label": "Develop a scene through narrative choices",
    "universeRefs": [
      "u.writing.ccss-ela.w-9-10-3b"
    ],
    "frameworkRefs": [
      "W.9-10.3b"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "9",
      "variant": 8
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.9-10.3c",
    "subject": "reading",
    "grade": "9",
    "subDomain": "narrative",
    "label": "Arrange events so the reader can follow",
    "universeRefs": [
      "u.writing.ccss-ela.w-9-10-3c"
    ],
    "frameworkRefs": [
      "W.9-10.3c"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "9",
      "variant": 9
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.9-10.3d",
    "subject": "reading",
    "grade": "9",
    "subDomain": "narrative",
    "label": "Choose details a reader can picture",
    "universeRefs": [
      "u.writing.ccss-ela.w-9-10-3d"
    ],
    "frameworkRefs": [
      "W.9-10.3d"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "9",
      "variant": 10
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.9-10.3e",
    "subject": "reading",
    "grade": "9",
    "subDomain": "narrative",
    "label": "Let a story’s ending grow from its events",
    "universeRefs": [
      "u.writing.ccss-ela.w-9-10-3e"
    ],
    "frameworkRefs": [
      "W.9-10.3e"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "9",
      "variant": 11,
      "slotIndex": 2
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.9-10.4",
    "subject": "reading",
    "grade": "9",
    "subDomain": "revision",
    "label": "Check a draft against its job",
    "universeRefs": [
      "u.writing.ccss-ela.w-9-10-4"
    ],
    "frameworkRefs": [
      "W.9-10.4"
    ],
    "family": "WRITE-12",
    "kind": "revision_lab",
    "mode": "add_detail",
    "spec": {
      "kind": "revision_lab",
      "family": "WRITE-12",
      "mode": "add_detail",
      "grade": "9",
      "variant": 5
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.9-10.5",
    "subject": "reading",
    "grade": "9",
    "subDomain": "revision",
    "label": "Choose the revision that matters most",
    "universeRefs": [
      "u.writing.ccss-ela.w-9-10-5"
    ],
    "frameworkRefs": [
      "W.9-10.5"
    ],
    "family": "WRITE-12",
    "kind": "revision_lab",
    "mode": "add_detail",
    "spec": {
      "kind": "revision_lab",
      "family": "WRITE-12",
      "mode": "add_detail",
      "grade": "9",
      "variant": 6
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.9-10.6",
    "subject": "reading",
    "grade": "9",
    "subDomain": "revision",
    "label": "Make a digital explanation easier to navigate",
    "universeRefs": [
      "u.writing.ccss-ela.w-9-10-6"
    ],
    "frameworkRefs": [
      "W.9-10.6"
    ],
    "family": "WRITE-12",
    "kind": "revision_lab",
    "mode": "add_detail",
    "spec": {
      "kind": "revision_lab",
      "family": "WRITE-12",
      "mode": "add_detail",
      "grade": "9",
      "variant": 7
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.9-10.7",
    "subject": "reading",
    "grade": "10",
    "subDomain": "research",
    "label": "Conduct short research projects",
    "universeRefs": [
      "u.writing.ccss-ela.w-9-10-7"
    ],
    "frameworkRefs": [
      "W.9-10.7"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "10",
      "variant": 6
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.9-10.7.sustained",
    "subject": "reading",
    "grade": "9",
    "subDomain": "research",
    "label": "Keep a longer inquiry focused",
    "universeRefs": [
      "u.writing.ccss-ela.w-9-10-7"
    ],
    "frameworkRefs": [
      "W.9-10.7"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "9",
      "variant": 7
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.9-10.8",
    "subject": "reading",
    "grade": "9",
    "subDomain": "research",
    "label": "Find and credit useful information",
    "universeRefs": [
      "u.writing.ccss-ela.w-9-10-8"
    ],
    "frameworkRefs": [
      "W.9-10.8"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_citation",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_citation",
      "grade": "9",
      "variant": 8
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.9-10.9",
    "subject": "reading",
    "grade": "9",
    "subDomain": "research",
    "label": "Turn close reading into a supported piece",
    "universeRefs": [
      "u.writing.ccss-ela.w-9-10-9"
    ],
    "frameworkRefs": [
      "W.9-10.9"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "9",
      "variant": 9
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.9-10.9a",
    "subject": "reading",
    "grade": "9",
    "subDomain": "research",
    "label": "Write about a literary transformation",
    "universeRefs": [
      "u.writing.ccss-ela.w-9-10-9a"
    ],
    "frameworkRefs": [
      "W.9-10.9a"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "9",
      "variant": 10
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.ela.w.9-10.9b",
    "subject": "reading",
    "grade": "9",
    "subDomain": "research",
    "label": "Write an evidence-based critique of nonfiction",
    "universeRefs": [
      "u.writing.ccss-ela.w-9-10-9b"
    ],
    "frameworkRefs": [
      "W.9-10.9b"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "9",
      "variant": 11
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.1.l.1.word-forms",
    "subject": "writing",
    "grade": "1",
    "subDomain": "sentence-construction",
    "label": "Use grade-one grammar in your own sentences",
    "universeRefs": [
      "u.writing.ccss.l-1-1"
    ],
    "frameworkRefs": [
      "L.1.1"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "usage",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "usage",
      "grade": "1",
      "variant": 16
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.1.l.1a",
    "subject": "writing",
    "grade": "1",
    "subDomain": "sentence-construction",
    "label": "Print the whole alphabet",
    "universeRefs": [
      "u.writing.ccss.l-1-1a"
    ],
    "frameworkRefs": [
      "L.1.1a"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "1",
      "variant": 17
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.1.l.1b",
    "subject": "writing",
    "grade": "1",
    "subDomain": "sentence-construction",
    "label": "Use names, naming words, and owner words",
    "universeRefs": [
      "u.writing.ccss.l-1-1b"
    ],
    "frameworkRefs": [
      "L.1.1b"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "1",
      "variant": 18
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.1.l.1c",
    "subject": "writing",
    "grade": "1",
    "subDomain": "sentence-construction",
    "label": "Match the verb to one or many",
    "universeRefs": [
      "u.writing.ccss.l-1-1c"
    ],
    "frameworkRefs": [
      "L.1.1c"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "1",
      "variant": 19
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.1.l.1d",
    "subject": "writing",
    "grade": "1",
    "subDomain": "sentence-construction",
    "label": "Stand in for names with pronouns",
    "universeRefs": [
      "u.writing.ccss.l-1-1d"
    ],
    "frameworkRefs": [
      "L.1.1d"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "usage",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "usage",
      "grade": "1",
      "variant": 20
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.1.l.1e",
    "subject": "writing",
    "grade": "1",
    "subDomain": "sentence-construction",
    "label": "Tell when it happened with your verb",
    "universeRefs": [
      "u.writing.ccss.l-1-1e"
    ],
    "frameworkRefs": [
      "L.1.1e"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "1",
      "variant": 21
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.1.l.1f",
    "subject": "writing",
    "grade": "1",
    "subDomain": "sentence-construction",
    "label": "Add describing words",
    "universeRefs": [
      "u.writing.ccss.l-1-1f"
    ],
    "frameworkRefs": [
      "L.1.1f"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "1",
      "variant": 22
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.1.l.1g",
    "subject": "writing",
    "grade": "1",
    "subDomain": "sentence-construction",
    "label": "Join ideas with connecting words",
    "universeRefs": [
      "u.writing.ccss.l-1-1g"
    ],
    "frameworkRefs": [
      "L.1.1g"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "1",
      "variant": 23
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.1.l.1h",
    "subject": "writing",
    "grade": "1",
    "subDomain": "sentence-construction",
    "label": "Pick the little pointer words",
    "universeRefs": [
      "u.writing.ccss.l-1-1h"
    ],
    "frameworkRefs": [
      "L.1.1h"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "1",
      "variant": 24
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.1.l.1i",
    "subject": "writing",
    "grade": "1",
    "subDomain": "sentence-construction",
    "label": "Use position words that tell more",
    "universeRefs": [
      "u.writing.ccss.l-1-1i"
    ],
    "frameworkRefs": [
      "L.1.1i"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "1",
      "variant": 25
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.1.l.1j",
    "subject": "writing",
    "grade": "1",
    "subDomain": "sentence-construction",
    "label": "Build and grow four kinds of sentences",
    "universeRefs": [
      "u.writing.ccss.l-1-1j"
    ],
    "frameworkRefs": [
      "L.1.1j"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "1",
      "variant": 26
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.1.l.2",
    "subject": "writing",
    "grade": "1",
    "subDomain": "sentence-construction",
    "label": "Follow the writing rules all through a piece",
    "universeRefs": [
      "u.writing.ccss.l-1-2"
    ],
    "frameworkRefs": [
      "L.1.2"
    ],
    "family": "WRITE-02",
    "kind": "sound_boxes",
    "mode": "encode_cvc",
    "spec": {
      "kind": "sound_boxes",
      "family": "WRITE-02",
      "mode": "encode_cvc",
      "grade": "1"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.1.l.2a",
    "subject": "writing",
    "grade": "1",
    "subDomain": "sentence-construction",
    "label": "Capitalize names and dates",
    "universeRefs": [
      "u.writing.ccss.l-1-2a"
    ],
    "frameworkRefs": [
      "L.1.2a"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "capitalization_punctuation",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "capitalization_punctuation",
      "grade": "1",
      "variant": 27
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.1.l.2b",
    "subject": "writing",
    "grade": "1",
    "subDomain": "sentence-construction",
    "label": "Choose the right stop mark",
    "universeRefs": [
      "u.writing.ccss.l-1-2b"
    ],
    "frameworkRefs": [
      "L.1.2b"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "1",
      "variant": 28
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.1.l.2c",
    "subject": "writing",
    "grade": "1",
    "subDomain": "sentence-construction",
    "label": "Put commas in dates and lists",
    "universeRefs": [
      "u.writing.ccss.l-1-2c"
    ],
    "frameworkRefs": [
      "L.1.2c"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "1",
      "variant": 29
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.1.l.2d",
    "subject": "writing",
    "grade": "1",
    "subDomain": "sentence-construction",
    "label": "Spell pattern words and tricky words right",
    "universeRefs": [
      "u.writing.ccss.l-1-2d"
    ],
    "frameworkRefs": [
      "L.1.2d"
    ],
    "family": "WRITE-02",
    "kind": "sound_boxes",
    "mode": "encode_cvc",
    "spec": {
      "kind": "sound_boxes",
      "family": "WRITE-02",
      "mode": "encode_cvc",
      "grade": "1"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.1.l.2e",
    "subject": "writing",
    "grade": "1",
    "subDomain": "sentence-construction",
    "label": "Spell new words by their sounds",
    "universeRefs": [
      "u.writing.ccss.l-1-2e"
    ],
    "frameworkRefs": [
      "L.1.2e"
    ],
    "family": "WRITE-02",
    "kind": "sound_boxes",
    "mode": "encode_cvc",
    "spec": {
      "kind": "sound_boxes",
      "family": "WRITE-02",
      "mode": "encode_cvc",
      "grade": "1"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.1.w.1",
    "subject": "writing",
    "grade": "1",
    "subDomain": "opinion-argument",
    "label": "Give your opinion with a reason",
    "universeRefs": [
      "u.writing.ccss.w-1-1"
    ],
    "frameworkRefs": [
      "W.1.1"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "opinion",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "opinion",
      "grade": "1",
      "variant": 13
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.1.w.2",
    "subject": "writing",
    "grade": "1",
    "subDomain": "informative",
    "label": "Informational writing: name a topic",
    "universeRefs": [
      "u.writing.ccss.w-1-2"
    ],
    "frameworkRefs": [
      "1.W.2"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "1",
      "variant": 14
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.1.w.3",
    "subject": "writing",
    "grade": "1",
    "subDomain": "narrative",
    "label": "Tell a story of what happened next",
    "universeRefs": [
      "u.writing.ccss.w-1-3"
    ],
    "frameworkRefs": [
      "W.1.3"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "1",
      "variant": 12
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.1.w.5",
    "subject": "writing",
    "grade": "1",
    "subDomain": "revision",
    "label": "Revise writing with help",
    "universeRefs": [
      "u.writing.ccss.w-1-5"
    ],
    "frameworkRefs": [
      "1.W.5"
    ],
    "family": "WRITE-12",
    "kind": "revision_lab",
    "mode": "feedback_to_revision",
    "spec": {
      "kind": "revision_lab",
      "family": "WRITE-12",
      "mode": "feedback_to_revision",
      "grade": "1",
      "variant": 8
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.1.w.5.topic-focus",
    "subject": "writing",
    "grade": "1",
    "subDomain": "revision",
    "label": "Keep your piece about one topic",
    "universeRefs": [
      "u.writing.ccss.w-1-5"
    ],
    "frameworkRefs": [
      "W.1.5"
    ],
    "family": "WRITE-12",
    "kind": "revision_lab",
    "mode": "add_detail",
    "spec": {
      "kind": "revision_lab",
      "family": "WRITE-12",
      "mode": "add_detail",
      "grade": "1",
      "variant": 9
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.1.w.6",
    "subject": "writing",
    "grade": "1",
    "subDomain": "revision",
    "label": "Make and share writing with digital tools",
    "universeRefs": [
      "u.writing.ccss.w-1-6"
    ],
    "frameworkRefs": [
      "W.1.6"
    ],
    "family": "WRITE-11",
    "kind": "writing_planner",
    "mode": "multimodal",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-11",
      "mode": "multimodal",
      "grade": "1",
      "variant": 0
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.1.w.7",
    "subject": "writing",
    "grade": "1",
    "subDomain": "research",
    "label": "Use books together to make a how-to",
    "universeRefs": [
      "u.writing.ccss.w-1-7"
    ],
    "frameworkRefs": [
      "W.1.7"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "1",
      "variant": 12
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.1.w.8",
    "subject": "writing",
    "grade": "1",
    "subDomain": "research",
    "label": "Collect answers and write them down",
    "universeRefs": [
      "u.writing.ccss.w-1-8"
    ],
    "frameworkRefs": [
      "W.1.8"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "1",
      "variant": 13
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.10.w.2",
    "subject": "writing",
    "grade": "10",
    "subDomain": "informative",
    "label": "Explain complex ideas",
    "universeRefs": [
      "u.writing.ccss-ela.w-9-10-2"
    ],
    "frameworkRefs": [
      "W.9-10.2"
    ],
    "family": "WRITE-04",
    "kind": "writing_planner",
    "mode": "plan",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-04",
      "mode": "plan",
      "grade": "10",
      "variant": 0
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.11.w.5",
    "subject": "writing",
    "grade": "11",
    "subDomain": "revision",
    "label": "Strengthen writing through revision",
    "universeRefs": [
      "u.writing.ccss-ela.w-11-12-5"
    ],
    "frameworkRefs": [
      "W.11-12.5"
    ],
    "family": "WRITE-12",
    "kind": "revision_lab",
    "mode": "add_detail",
    "spec": {
      "kind": "revision_lab",
      "family": "WRITE-12",
      "mode": "add_detail",
      "grade": "11",
      "variant": 10
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.12.w.8",
    "subject": "writing",
    "grade": "12",
    "subDomain": "research",
    "label": "Synthesize credible sources",
    "universeRefs": [
      "u.writing.ccss-ela.w-11-12-8"
    ],
    "frameworkRefs": [
      "W.11-12.8"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "12",
      "variant": 14
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.2.l.1",
    "subject": "writing",
    "grade": "2",
    "subDomain": "sentence-construction",
    "label": "Keep your grammar steady as sentences grow",
    "universeRefs": [
      "u.writing.ccss.l-2-1"
    ],
    "frameworkRefs": [
      "L.2.1"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "2",
      "variant": 30
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.2.l.1a",
    "subject": "writing",
    "grade": "2",
    "subDomain": "sentence-construction",
    "label": "Use words that name a whole group",
    "universeRefs": [
      "u.writing.ccss.l-2-1a"
    ],
    "frameworkRefs": [
      "L.2.1a"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "2",
      "variant": 31
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.2.l.1b",
    "subject": "writing",
    "grade": "2",
    "subDomain": "sentence-construction",
    "label": "Use plurals that change their whole word",
    "universeRefs": [
      "u.writing.ccss.l-2-1b"
    ],
    "frameworkRefs": [
      "L.2.1b"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "2",
      "variant": 32
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.2.l.1c",
    "subject": "writing",
    "grade": "2",
    "subDomain": "sentence-construction",
    "label": "Point pronouns back at yourself",
    "universeRefs": [
      "u.writing.ccss.l-2-1c"
    ],
    "frameworkRefs": [
      "L.2.1c"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "usage",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "usage",
      "grade": "2",
      "variant": 33
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.2.l.1d",
    "subject": "writing",
    "grade": "2",
    "subDomain": "sentence-construction",
    "label": "Use past-tense verbs that break the rule",
    "universeRefs": [
      "u.writing.ccss.l-2-1d"
    ],
    "frameworkRefs": [
      "L.2.1d"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "agreement",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "agreement",
      "grade": "2",
      "variant": 34
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.2.l.1e",
    "subject": "writing",
    "grade": "2",
    "subDomain": "sentence-construction",
    "label": "Choose between describing-thing and describing-action words",
    "universeRefs": [
      "u.writing.ccss.l-2-1e"
    ],
    "frameworkRefs": [
      "L.2.1e"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "2",
      "variant": 35
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.2.l.1f",
    "subject": "writing",
    "grade": "2",
    "subDomain": "sentence-construction",
    "label": "Reshape sentences without losing the idea",
    "universeRefs": [
      "u.writing.ccss.l-2-1f"
    ],
    "frameworkRefs": [
      "L.2.1f"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "2",
      "variant": 36
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.2.l.2",
    "subject": "writing",
    "grade": "2",
    "subDomain": "sentence-construction",
    "label": "Edit your piece with grade-two conventions",
    "universeRefs": [
      "u.writing.ccss.l-2-2"
    ],
    "frameworkRefs": [
      "L.2.2"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "capitalization_punctuation",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "capitalization_punctuation",
      "grade": "2",
      "variant": 37
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.2.l.2a",
    "subject": "writing",
    "grade": "2",
    "subDomain": "sentence-construction",
    "label": "Capitalize holidays, products, and places",
    "universeRefs": [
      "u.writing.ccss.l-2-2a"
    ],
    "frameworkRefs": [
      "L.2.2a"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "capitalization_punctuation",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "capitalization_punctuation",
      "grade": "2",
      "variant": 38
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.2.l.2b",
    "subject": "writing",
    "grade": "2",
    "subDomain": "sentence-construction",
    "label": "Punctuate a friendly letter's hello and goodbye",
    "universeRefs": [
      "u.writing.ccss.l-2-2b"
    ],
    "frameworkRefs": [
      "L.2.2b"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "capitalization_punctuation",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "capitalization_punctuation",
      "grade": "2",
      "variant": 39
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.2.l.2c",
    "subject": "writing",
    "grade": "2",
    "subDomain": "sentence-construction",
    "label": "Use apostrophes for short forms and owners",
    "universeRefs": [
      "u.writing.ccss.l-2-2c"
    ],
    "frameworkRefs": [
      "L.2.2c"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "2",
      "variant": 40
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.2.l.2d",
    "subject": "writing",
    "grade": "2",
    "subDomain": "sentence-construction",
    "label": "Borrow a pattern to spell a new word",
    "universeRefs": [
      "u.writing.ccss.l-2-2d"
    ],
    "frameworkRefs": [
      "L.2.2d"
    ],
    "family": "WRITE-02",
    "kind": "sound_boxes",
    "mode": "encode_pattern",
    "spec": {
      "kind": "sound_boxes",
      "family": "WRITE-02",
      "mode": "encode_pattern",
      "grade": "2"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.2.l.2e",
    "subject": "writing",
    "grade": "2",
    "subDomain": "sentence-construction",
    "label": "Look it up to check your spelling",
    "universeRefs": [
      "u.writing.ccss.l-2-2e"
    ],
    "frameworkRefs": [
      "L.2.2e"
    ],
    "family": "WRITE-02",
    "kind": "sound_boxes",
    "mode": "encode_pattern",
    "spec": {
      "kind": "sound_boxes",
      "family": "WRITE-02",
      "mode": "encode_pattern",
      "grade": "2"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.2.l.3",
    "subject": "writing",
    "grade": "2",
    "subDomain": "sentence-construction",
    "label": "Match your language to the moment",
    "universeRefs": [
      "u.writing.ccss.l-2-3"
    ],
    "frameworkRefs": [
      "L.2.3"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "2",
      "variant": 41
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.2.l.3a",
    "subject": "writing",
    "grade": "2",
    "subDomain": "sentence-construction",
    "label": "Hear the difference between formal and casual talk",
    "universeRefs": [
      "u.writing.ccss.l-2-3a"
    ],
    "frameworkRefs": [
      "L.2.3a"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "2",
      "variant": 42
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.2.w.1",
    "subject": "writing",
    "grade": "2",
    "subDomain": "opinion-argument",
    "label": "Opinion writing with linking words",
    "universeRefs": [
      "u.writing.ccss.w-2-1"
    ],
    "frameworkRefs": [
      "2.W.1"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "opinion",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "opinion",
      "grade": "2",
      "variant": 14
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.2.w.1.reasons-closure",
    "subject": "writing",
    "grade": "2",
    "subDomain": "opinion-argument",
    "label": "Back your opinion and land the ending",
    "universeRefs": [
      "u.writing.ccss.w-2-1"
    ],
    "frameworkRefs": [
      "W.2.1"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "opinion",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "opinion",
      "grade": "2",
      "variant": 15,
      "slotIndex": 2
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.2.w.2",
    "subject": "writing",
    "grade": "2",
    "subDomain": "informative",
    "label": "Explain a topic with facts and definitions",
    "universeRefs": [
      "u.writing.ccss.w-2-2"
    ],
    "frameworkRefs": [
      "W.2.2"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "2",
      "variant": 15
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.2.w.3",
    "subject": "writing",
    "grade": "2",
    "subDomain": "narrative",
    "label": "Narrative writing with details",
    "universeRefs": [
      "u.writing.ccss.w-2-3"
    ],
    "frameworkRefs": [
      "2.W.3"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "2",
      "variant": 13
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.2.w.5",
    "subject": "writing",
    "grade": "2",
    "subDomain": "revision",
    "label": "Revise and edit to make writing stronger",
    "universeRefs": [
      "u.writing.ccss.w-2-5"
    ],
    "frameworkRefs": [
      "W.2.5"
    ],
    "family": "WRITE-12",
    "kind": "revision_lab",
    "mode": "edit_conventions",
    "spec": {
      "kind": "revision_lab",
      "family": "WRITE-12",
      "mode": "edit_conventions",
      "grade": "2",
      "variant": 11
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.2.w.6",
    "subject": "writing",
    "grade": "2",
    "subDomain": "revision",
    "label": "Publish your writing for real readers",
    "universeRefs": [
      "u.writing.ccss.w-2-6"
    ],
    "frameworkRefs": [
      "W.2.6"
    ],
    "family": "WRITE-11",
    "kind": "writing_planner",
    "mode": "multimodal",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-11",
      "mode": "multimodal",
      "grade": "2",
      "variant": 1
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.2.w.7",
    "subject": "writing",
    "grade": "2",
    "subDomain": "research",
    "label": "Research together and report what you found",
    "universeRefs": [
      "u.writing.ccss.w-2-7"
    ],
    "frameworkRefs": [
      "W.2.7"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "2",
      "variant": 15
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.2.w.8",
    "subject": "writing",
    "grade": "2",
    "subDomain": "research",
    "label": "Pull facts together to answer a question",
    "universeRefs": [
      "u.writing.ccss.w-2-8"
    ],
    "frameworkRefs": [
      "W.2.8"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "2",
      "variant": 16
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.l.1",
    "subject": "writing",
    "grade": "3",
    "subDomain": "sentence-construction",
    "label": "Carry your grammar into every sentence kind",
    "universeRefs": [
      "u.writing.ccss.l-3-1"
    ],
    "frameworkRefs": [
      "L.3.1"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "agreement",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "agreement",
      "grade": "3",
      "variant": 43
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.l.1a",
    "subject": "writing",
    "grade": "3",
    "subDomain": "sentence-construction",
    "label": "Explain the job each word is doing",
    "universeRefs": [
      "u.writing.ccss.l-3-1a"
    ],
    "frameworkRefs": [
      "L.3.1a"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "expanding",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "expanding",
      "grade": "3",
      "variant": 44
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.l.1b",
    "subject": "writing",
    "grade": "3",
    "subDomain": "sentence-construction",
    "label": "Pick the right plural, regular or not",
    "universeRefs": [
      "u.writing.ccss.l-3-1b"
    ],
    "frameworkRefs": [
      "L.3.1b"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "3",
      "variant": 45
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.l.1c",
    "subject": "writing",
    "grade": "3",
    "subDomain": "sentence-construction",
    "label": "Name ideas you cannot touch",
    "universeRefs": [
      "u.writing.ccss.l-3-1c"
    ],
    "frameworkRefs": [
      "L.3.1c"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "3",
      "variant": 46
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.l.1d",
    "subject": "writing",
    "grade": "3",
    "subDomain": "sentence-construction",
    "label": "Handle regular and irregular verbs",
    "universeRefs": [
      "u.writing.ccss.l-3-1d"
    ],
    "frameworkRefs": [
      "L.3.1d"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "3",
      "variant": 47
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.l.1e",
    "subject": "writing",
    "grade": "3",
    "subDomain": "sentence-construction",
    "label": "Keep your tense on the timeline",
    "universeRefs": [
      "u.writing.ccss.l-3-1e"
    ],
    "frameworkRefs": [
      "L.3.1e"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "agreement",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "agreement",
      "grade": "3",
      "variant": 48
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.l.1f",
    "subject": "writing",
    "grade": "3",
    "subDomain": "sentence-construction",
    "label": "Make the parts of a sentence agree",
    "universeRefs": [
      "u.writing.ccss.l-3-1f"
    ],
    "frameworkRefs": [
      "L.3.1f"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "agreement",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "agreement",
      "grade": "3",
      "variant": 49
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.l.1g",
    "subject": "writing",
    "grade": "3",
    "subDomain": "sentence-construction",
    "label": "Compare with -er, -est, more, and most",
    "universeRefs": [
      "u.writing.ccss.l-3-1g"
    ],
    "frameworkRefs": [
      "L.3.1g"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "3",
      "variant": 50
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.l.1h",
    "subject": "writing",
    "grade": "3",
    "subDomain": "sentence-construction",
    "label": "Choose joiners that rank your ideas",
    "universeRefs": [
      "u.writing.ccss.l-3-1h"
    ],
    "frameworkRefs": [
      "L.3.1h"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "3",
      "variant": 51
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.l.1i",
    "subject": "writing",
    "grade": "3",
    "subDomain": "sentence-construction",
    "label": "Write simple, compound, and complex sentences",
    "universeRefs": [
      "u.writing.ccss.l-3-1i"
    ],
    "frameworkRefs": [
      "L.3.1i"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "clauses",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "clauses",
      "grade": "3",
      "variant": 52
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.l.2",
    "subject": "writing",
    "grade": "3",
    "subDomain": "sentence-construction",
    "label": "Proofread with grade-three conventions",
    "universeRefs": [
      "u.writing.ccss.l-3-2"
    ],
    "frameworkRefs": [
      "L.3.2"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "capitalization_punctuation",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "capitalization_punctuation",
      "grade": "3",
      "variant": 53
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.l.2a",
    "subject": "writing",
    "grade": "3",
    "subDomain": "sentence-construction",
    "label": "Capitalize the big words in titles",
    "universeRefs": [
      "u.writing.ccss.l-3-2a"
    ],
    "frameworkRefs": [
      "L.3.2a"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "capitalization_punctuation",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "capitalization_punctuation",
      "grade": "3",
      "variant": 54
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.l.2b",
    "subject": "writing",
    "grade": "3",
    "subDomain": "sentence-construction",
    "label": "Put commas where addresses need them",
    "universeRefs": [
      "u.writing.ccss.l-3-2b"
    ],
    "frameworkRefs": [
      "L.3.2b"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "3",
      "variant": 55
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.l.2c",
    "subject": "writing",
    "grade": "3",
    "subDomain": "sentence-construction",
    "label": "Punctuate what characters say",
    "universeRefs": [
      "u.writing.ccss.l-3-2c"
    ],
    "frameworkRefs": [
      "L.3.2c"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "capitalization_punctuation",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "capitalization_punctuation",
      "grade": "3",
      "variant": 56
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.l.2d",
    "subject": "writing",
    "grade": "3",
    "subDomain": "sentence-construction",
    "label": "Show who owns it, one or many",
    "universeRefs": [
      "u.writing.ccss.l-3-2d"
    ],
    "frameworkRefs": [
      "L.3.2d"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "usage",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "usage",
      "grade": "3",
      "variant": 57
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.l.2e",
    "subject": "writing",
    "grade": "3",
    "subDomain": "sentence-construction",
    "label": "Spell studied words and add endings cleanly",
    "universeRefs": [
      "u.writing.ccss.l-3-2e"
    ],
    "frameworkRefs": [
      "L.3.2e"
    ],
    "family": "WRITE-02",
    "kind": "sound_boxes",
    "mode": "encode_pattern",
    "spec": {
      "kind": "sound_boxes",
      "family": "WRITE-02",
      "mode": "encode_pattern",
      "grade": "3"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.l.2f",
    "subject": "writing",
    "grade": "3",
    "subDomain": "sentence-construction",
    "label": "Use what words share to spell them",
    "universeRefs": [
      "u.writing.ccss.l-3-2f"
    ],
    "frameworkRefs": [
      "L.3.2f"
    ],
    "family": "WRITE-02",
    "kind": "sound_boxes",
    "mode": "encode_pattern",
    "spec": {
      "kind": "sound_boxes",
      "family": "WRITE-02",
      "mode": "encode_pattern",
      "grade": "3"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.l.2g",
    "subject": "writing",
    "grade": "3",
    "subDomain": "sentence-construction",
    "label": "Make references settle your spelling doubts",
    "universeRefs": [
      "u.writing.ccss.l-3-2g"
    ],
    "frameworkRefs": [
      "L.3.2g"
    ],
    "family": "WRITE-02",
    "kind": "sound_boxes",
    "mode": "encode_pattern",
    "spec": {
      "kind": "sound_boxes",
      "family": "WRITE-02",
      "mode": "encode_pattern",
      "grade": "3"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.l.3",
    "subject": "writing",
    "grade": "3",
    "subDomain": "sentence-construction",
    "label": "Steer your language choices on purpose",
    "universeRefs": [
      "u.writing.ccss.l-3-3"
    ],
    "frameworkRefs": [
      "L.3.3"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "3",
      "variant": 58
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.l.3a",
    "subject": "writing",
    "grade": "3",
    "subDomain": "sentence-construction",
    "label": "Choose words for the feeling they give",
    "universeRefs": [
      "u.writing.ccss.l-3-3a"
    ],
    "frameworkRefs": [
      "L.3.3a"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "3",
      "variant": 59
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.l.3b",
    "subject": "writing",
    "grade": "3",
    "subDomain": "sentence-construction",
    "label": "Notice how talk and writing differ",
    "universeRefs": [
      "u.writing.ccss.l-3-3b"
    ],
    "frameworkRefs": [
      "L.3.3b"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "3",
      "variant": 60
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.w.1",
    "subject": "writing",
    "grade": "3",
    "subDomain": "opinion-argument",
    "label": "Argue your point of view in one whole piece",
    "universeRefs": [
      "u.writing.ccss.w-3-1"
    ],
    "frameworkRefs": [
      "W.3.1"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "opinion",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "opinion",
      "grade": "3",
      "variant": 16
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.w.10",
    "subject": "writing",
    "grade": "3",
    "subDomain": "revision",
    "label": "Write often, for long hauls and quick takes",
    "universeRefs": [
      "u.writing.ccss.w-3-10"
    ],
    "frameworkRefs": [
      "W.3.10"
    ],
    "family": "WRITE-12",
    "kind": "revision_lab",
    "mode": "add_detail",
    "spec": {
      "kind": "revision_lab",
      "family": "WRITE-12",
      "mode": "add_detail",
      "grade": "3",
      "variant": 12
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.w.1a",
    "subject": "writing",
    "grade": "3",
    "subDomain": "opinion-argument",
    "label": "Open an opinion piece with a plan",
    "universeRefs": [
      "u.writing.ccss.w-3-1a"
    ],
    "frameworkRefs": [
      "W.3.1a"
    ],
    "family": "WRITE-04",
    "kind": "writing_planner",
    "mode": "plan",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-04",
      "mode": "plan",
      "grade": "3",
      "variant": 1
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.w.1b",
    "subject": "writing",
    "grade": "3",
    "subDomain": "opinion-argument",
    "label": "Back your opinion with reasons",
    "universeRefs": [
      "u.writing.ccss.w-3-1b"
    ],
    "frameworkRefs": [
      "W.3.1b"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "opinion",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "opinion",
      "grade": "3",
      "variant": 17
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.w.1c",
    "subject": "writing",
    "grade": "3",
    "subDomain": "opinion-argument",
    "label": "Link opinion and reasons with signal words",
    "universeRefs": [
      "u.writing.ccss.w-3-1c"
    ],
    "frameworkRefs": [
      "W.3.1c"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "opinion",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "opinion",
      "grade": "3",
      "variant": 18
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.w.1d",
    "subject": "writing",
    "grade": "3",
    "subDomain": "opinion-argument",
    "label": "Land your opinion piece at the end",
    "universeRefs": [
      "u.writing.ccss.w-3-1d"
    ],
    "frameworkRefs": [
      "W.3.1d"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "opinion",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "opinion",
      "grade": "3",
      "variant": 19
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.w.2",
    "subject": "writing",
    "grade": "3",
    "subDomain": "informative",
    "label": "Examine a topic and teach it clearly",
    "universeRefs": [
      "u.writing.ccss.w-3-2"
    ],
    "frameworkRefs": [
      "W.3.2"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "3",
      "variant": 16
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.w.2a",
    "subject": "writing",
    "grade": "3",
    "subDomain": "informative",
    "label": "Set up your topic and group what belongs together",
    "universeRefs": [
      "u.writing.ccss.w-3-2a"
    ],
    "frameworkRefs": [
      "W.3.2a"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "3",
      "variant": 17
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.w.2b",
    "subject": "writing",
    "grade": "3",
    "subDomain": "informative",
    "label": "Grow your topic with facts and definitions",
    "universeRefs": [
      "u.writing.ccss.w-3-2b"
    ],
    "frameworkRefs": [
      "W.3.2b"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "3",
      "variant": 18
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.w.2c",
    "subject": "writing",
    "grade": "3",
    "subDomain": "informative",
    "label": "Tie your facts together with connectors",
    "universeRefs": [
      "u.writing.ccss.w-3-2c"
    ],
    "frameworkRefs": [
      "W.3.2c"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "3",
      "variant": 19
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.w.2d",
    "subject": "writing",
    "grade": "3",
    "subDomain": "informative",
    "label": "Close out what you taught",
    "universeRefs": [
      "u.writing.ccss.w-3-2d"
    ],
    "frameworkRefs": [
      "W.3.2d"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "3",
      "variant": 20
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.w.3",
    "subject": "writing",
    "grade": "3",
    "subDomain": "narrative",
    "label": "Craft a whole story, real or imagined",
    "universeRefs": [
      "u.writing.ccss.w-3-3"
    ],
    "frameworkRefs": [
      "W.3.3"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "3",
      "variant": 14
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.w.3a",
    "subject": "writing",
    "grade": "3",
    "subDomain": "narrative",
    "label": "Launch a story and line up its events",
    "universeRefs": [
      "u.writing.ccss.w-3-3a"
    ],
    "frameworkRefs": [
      "W.3.3a"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "3",
      "variant": 15
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.w.3b",
    "subject": "writing",
    "grade": "3",
    "subDomain": "narrative",
    "label": "Bring story moments alive",
    "universeRefs": [
      "u.writing.ccss.w-3-3b"
    ],
    "frameworkRefs": [
      "W.3.3b"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "3",
      "variant": 16
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.w.3c",
    "subject": "writing",
    "grade": "3",
    "subDomain": "narrative",
    "label": "Mark time as your story moves",
    "universeRefs": [
      "u.writing.ccss.w-3-3c"
    ],
    "frameworkRefs": [
      "W.3.3c"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "3",
      "variant": 17
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.w.3d",
    "subject": "writing",
    "grade": "3",
    "subDomain": "narrative",
    "label": "Give your story a real ending",
    "universeRefs": [
      "u.writing.ccss.w-3-3d"
    ],
    "frameworkRefs": [
      "W.3.3d"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "3",
      "variant": 18,
      "slotIndex": 2
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.w.4",
    "subject": "writing",
    "grade": "3",
    "subDomain": "revision",
    "label": "Produce coherent writing for a task and audience",
    "universeRefs": [
      "u.writing.ccss.w-3-4"
    ],
    "frameworkRefs": [
      "3.W.4"
    ],
    "family": "WRITE-12",
    "kind": "revision_lab",
    "mode": "add_detail",
    "spec": {
      "kind": "revision_lab",
      "family": "WRITE-12",
      "mode": "add_detail",
      "grade": "3",
      "variant": 13
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.w.5",
    "subject": "writing",
    "grade": "3",
    "subDomain": "revision",
    "label": "Run your own plan-revise-edit cycle",
    "universeRefs": [
      "u.writing.ccss.w-3-5"
    ],
    "frameworkRefs": [
      "W.3.5"
    ],
    "family": "WRITE-04",
    "kind": "writing_planner",
    "mode": "plan",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-04",
      "mode": "plan",
      "grade": "3",
      "variant": 2
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.w.6",
    "subject": "writing",
    "grade": "3",
    "subDomain": "revision",
    "label": "Compose on a keyboard and share online",
    "universeRefs": [
      "u.writing.ccss.w-3-6"
    ],
    "frameworkRefs": [
      "W.3.6"
    ],
    "family": "WRITE-12",
    "kind": "revision_lab",
    "mode": "add_detail",
    "spec": {
      "kind": "revision_lab",
      "family": "WRITE-12",
      "mode": "add_detail",
      "grade": "3",
      "variant": 14
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.w.7",
    "subject": "writing",
    "grade": "3",
    "subDomain": "research",
    "label": "Run a short research project",
    "universeRefs": [
      "u.writing.ccss.w-3-7"
    ],
    "frameworkRefs": [
      "W.3.7"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "3",
      "variant": 17
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.3.w.8",
    "subject": "writing",
    "grade": "3",
    "subDomain": "research",
    "label": "Take notes and sort your evidence",
    "universeRefs": [
      "u.writing.ccss.w-3-8"
    ],
    "frameworkRefs": [
      "W.3.8"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "3",
      "variant": 18
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.l.1",
    "subject": "writing",
    "grade": "4",
    "subDomain": "sentence-construction",
    "label": "Write with grade-four grammar working together",
    "universeRefs": [
      "u.writing.ccss.l-4-1"
    ],
    "frameworkRefs": [
      "L.4.1"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "agreement",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "agreement",
      "grade": "4",
      "variant": 61
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.l.1a",
    "subject": "writing",
    "grade": "4",
    "subDomain": "sentence-construction",
    "label": "Point back with who, which, and where",
    "universeRefs": [
      "u.writing.ccss.l-4-1a"
    ],
    "frameworkRefs": [
      "L.4.1a"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "4",
      "variant": 62
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.l.1b",
    "subject": "writing",
    "grade": "4",
    "subDomain": "sentence-construction",
    "label": "Show ongoing action with -ing tenses",
    "universeRefs": [
      "u.writing.ccss.l-4-1b"
    ],
    "frameworkRefs": [
      "L.4.1b"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "agreement",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "agreement",
      "grade": "4",
      "variant": 63
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.l.1c",
    "subject": "writing",
    "grade": "4",
    "subDomain": "sentence-construction",
    "label": "Signal possibility and necessity with helpers",
    "universeRefs": [
      "u.writing.ccss.l-4-1c"
    ],
    "frameworkRefs": [
      "L.4.1c"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "4",
      "variant": 64
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.l.1d",
    "subject": "writing",
    "grade": "4",
    "subDomain": "sentence-construction",
    "label": "Put describing words in their natural order",
    "universeRefs": [
      "u.writing.ccss.l-4-1d"
    ],
    "frameworkRefs": [
      "L.4.1d"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "expanding",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "expanding",
      "grade": "4",
      "variant": 65
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.l.1e",
    "subject": "writing",
    "grade": "4",
    "subDomain": "sentence-construction",
    "label": "Build phrases that start with a preposition",
    "universeRefs": [
      "u.writing.ccss.l-4-1e"
    ],
    "frameworkRefs": [
      "L.4.1e"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "4",
      "variant": 66
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.l.1f",
    "subject": "writing",
    "grade": "4",
    "subDomain": "sentence-construction",
    "label": "Hunt down fragments and run-ons",
    "universeRefs": [
      "u.writing.ccss.l-4-1f"
    ],
    "frameworkRefs": [
      "L.4.1f"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "4",
      "variant": 67
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.l.1g",
    "subject": "writing",
    "grade": "4",
    "subDomain": "sentence-construction",
    "label": "Keep look-alike words straight",
    "universeRefs": [
      "u.writing.ccss.l-4-1g"
    ],
    "frameworkRefs": [
      "L.4.1g"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "4",
      "variant": 68
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.l.2",
    "subject": "writing",
    "grade": "4",
    "subDomain": "sentence-construction",
    "label": "Edit for grade-four mechanics end to end",
    "universeRefs": [
      "u.writing.ccss.l-4-2"
    ],
    "frameworkRefs": [
      "L.4.2"
    ],
    "family": "WRITE-02",
    "kind": "sound_boxes",
    "mode": "encode_pattern",
    "spec": {
      "kind": "sound_boxes",
      "family": "WRITE-02",
      "mode": "encode_pattern",
      "grade": "4"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.l.2a",
    "subject": "writing",
    "grade": "4",
    "subDomain": "sentence-construction",
    "label": "Apply every capital rule you know",
    "universeRefs": [
      "u.writing.ccss.l-4-2a"
    ],
    "frameworkRefs": [
      "L.4.2a"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "capitalization_punctuation",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "capitalization_punctuation",
      "grade": "4",
      "variant": 69
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.l.2b",
    "subject": "writing",
    "grade": "4",
    "subDomain": "sentence-construction",
    "label": "Quote speech and sources exactly",
    "universeRefs": [
      "u.writing.ccss.l-4-2b"
    ],
    "frameworkRefs": [
      "L.4.2b"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "4",
      "variant": 70
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.l.2c",
    "subject": "writing",
    "grade": "4",
    "subDomain": "sentence-construction",
    "label": "Put the comma before your joiner",
    "universeRefs": [
      "u.writing.ccss.l-4-2c"
    ],
    "frameworkRefs": [
      "L.4.2c"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "4",
      "variant": 71
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.l.2d",
    "subject": "writing",
    "grade": "4",
    "subDomain": "sentence-construction",
    "label": "Spell grade-level words, checking when unsure",
    "universeRefs": [
      "u.writing.ccss.l-4-2d"
    ],
    "frameworkRefs": [
      "L.4.2d"
    ],
    "family": "WRITE-02",
    "kind": "sound_boxes",
    "mode": "encode_pattern",
    "spec": {
      "kind": "sound_boxes",
      "family": "WRITE-02",
      "mode": "encode_pattern",
      "grade": "4"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.l.3",
    "subject": "writing",
    "grade": "4",
    "subDomain": "sentence-construction",
    "label": "Tune word, mark, and register to your purpose",
    "universeRefs": [
      "u.writing.ccss.l-4-3"
    ],
    "frameworkRefs": [
      "L.4.3"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "capitalization_punctuation",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "capitalization_punctuation",
      "grade": "4",
      "variant": 72
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.l.3a",
    "subject": "writing",
    "grade": "4",
    "subDomain": "sentence-construction",
    "label": "Say exactly what you mean",
    "universeRefs": [
      "u.writing.ccss.l-4-3a"
    ],
    "frameworkRefs": [
      "L.4.3a"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "4",
      "variant": 73
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.l.3b",
    "subject": "writing",
    "grade": "4",
    "subDomain": "sentence-construction",
    "label": "Pick punctuation for its effect",
    "universeRefs": [
      "u.writing.ccss.l-4-3b"
    ],
    "frameworkRefs": [
      "L.4.3b"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "capitalization_punctuation",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "capitalization_punctuation",
      "grade": "4",
      "variant": 74
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.l.3c",
    "subject": "writing",
    "grade": "4",
    "subDomain": "sentence-construction",
    "label": "Know when the moment calls for formal English",
    "universeRefs": [
      "u.writing.ccss.l-4-3c"
    ],
    "frameworkRefs": [
      "L.4.3c"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "4",
      "variant": 75
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.w.1",
    "subject": "writing",
    "grade": "4",
    "subDomain": "opinion-argument",
    "label": "Argue a position with reasons and information",
    "universeRefs": [
      "u.writing.ccss.w-4-1"
    ],
    "frameworkRefs": [
      "W.4.1"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "opinion",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "opinion",
      "grade": "4",
      "variant": 20
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.w.10",
    "subject": "writing",
    "grade": "4",
    "subDomain": "revision",
    "label": "Keep a steady writing practice",
    "universeRefs": [
      "u.writing.ccss.w-4-10"
    ],
    "frameworkRefs": [
      "W.4.10"
    ],
    "family": "WRITE-12",
    "kind": "revision_lab",
    "mode": "add_detail",
    "spec": {
      "kind": "revision_lab",
      "family": "WRITE-12",
      "mode": "add_detail",
      "grade": "4",
      "variant": 15
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.w.1a",
    "subject": "writing",
    "grade": "4",
    "subDomain": "opinion-argument",
    "label": "Open with a stance and a grouped plan",
    "universeRefs": [
      "u.writing.ccss.w-4-1a"
    ],
    "frameworkRefs": [
      "W.4.1a"
    ],
    "family": "WRITE-04",
    "kind": "writing_planner",
    "mode": "plan",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-04",
      "mode": "plan",
      "grade": "4",
      "variant": 3
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.w.1b",
    "subject": "writing",
    "grade": "4",
    "subDomain": "opinion-argument",
    "label": "Anchor each reason in facts",
    "universeRefs": [
      "u.writing.ccss.w-4-1b"
    ],
    "frameworkRefs": [
      "W.4.1b"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "opinion",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "opinion",
      "grade": "4",
      "variant": 21
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.w.1c",
    "subject": "writing",
    "grade": "4",
    "subDomain": "opinion-argument",
    "label": "Bridge ideas with richer connectors",
    "universeRefs": [
      "u.writing.ccss.w-4-1c"
    ],
    "frameworkRefs": [
      "W.4.1c"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "opinion",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "opinion",
      "grade": "4",
      "variant": 22
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.w.1d",
    "subject": "writing",
    "grade": "4",
    "subDomain": "opinion-argument",
    "label": "Conclude in step with your opinion",
    "universeRefs": [
      "u.writing.ccss.w-4-1d"
    ],
    "frameworkRefs": [
      "W.4.1d"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "opinion",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "opinion",
      "grade": "4",
      "variant": 23
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.w.2",
    "subject": "writing",
    "grade": "4",
    "subDomain": "informative",
    "label": "Informative/explanatory writing with grouped facts",
    "universeRefs": [
      "u.writing.ccss.w-4-2",
      "u.writing.ccss.w-4-2e"
    ],
    "frameworkRefs": [
      "4.W.2"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "4",
      "variant": 21
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.w.2.whole-piece",
    "subject": "writing",
    "grade": "4",
    "subDomain": "informative",
    "label": "Assemble a complete grade-four article",
    "universeRefs": [
      "u.writing.ccss.w-4-2"
    ],
    "frameworkRefs": [
      "W.4.2"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "4",
      "variant": 22
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.w.2a",
    "subject": "writing",
    "grade": "4",
    "subDomain": "informative",
    "label": "Structure information with sections and visuals",
    "universeRefs": [
      "u.writing.ccss.w-4-2a"
    ],
    "frameworkRefs": [
      "W.4.2a"
    ],
    "family": "WRITE-04",
    "kind": "writing_planner",
    "mode": "plan",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-04",
      "mode": "plan",
      "grade": "4",
      "variant": 4
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.w.2b",
    "subject": "writing",
    "grade": "4",
    "subDomain": "informative",
    "label": "Develop your topic from every angle",
    "universeRefs": [
      "u.writing.ccss.w-4-2b"
    ],
    "frameworkRefs": [
      "W.4.2b"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "4",
      "variant": 23
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.w.2c",
    "subject": "writing",
    "grade": "4",
    "subDomain": "informative",
    "label": "Link facts so the thread shows",
    "universeRefs": [
      "u.writing.ccss.w-4-2c"
    ],
    "frameworkRefs": [
      "W.4.2c"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "4",
      "variant": 24
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.w.2d",
    "subject": "writing",
    "grade": "4",
    "subDomain": "informative",
    "label": "Teach with the subject's own words",
    "universeRefs": [
      "u.writing.ccss.w-4-2d"
    ],
    "frameworkRefs": [
      "W.4.2d"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "4",
      "variant": 25
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.w.3",
    "subject": "writing",
    "grade": "4",
    "subDomain": "narrative",
    "label": "Tell a developed story with technique",
    "universeRefs": [
      "u.writing.ccss.w-4-3"
    ],
    "frameworkRefs": [
      "W.4.3"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "4",
      "variant": 19
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.w.3a",
    "subject": "writing",
    "grade": "4",
    "subDomain": "narrative",
    "label": "Orient your reader before the action",
    "universeRefs": [
      "u.writing.ccss.w-4-3a"
    ],
    "frameworkRefs": [
      "W.4.3a"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "4",
      "variant": 20
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.w.3b",
    "subject": "writing",
    "grade": "4",
    "subDomain": "narrative",
    "label": "Deepen events with talk and detail",
    "universeRefs": [
      "u.writing.ccss.w-4-3b"
    ],
    "frameworkRefs": [
      "W.4.3b"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "4",
      "variant": 21
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.w.3c",
    "subject": "writing",
    "grade": "4",
    "subDomain": "narrative",
    "label": "Move through time with varied transitions",
    "universeRefs": [
      "u.writing.ccss.w-4-3c"
    ],
    "frameworkRefs": [
      "W.4.3c"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "4",
      "variant": 22
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.w.3d",
    "subject": "writing",
    "grade": "4",
    "subDomain": "narrative",
    "label": "Make the reader see, hear, and feel it",
    "universeRefs": [
      "u.writing.ccss.w-4-3d"
    ],
    "frameworkRefs": [
      "W.4.3d"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "4",
      "variant": 23
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.w.3e",
    "subject": "writing",
    "grade": "4",
    "subDomain": "narrative",
    "label": "End where your events lead",
    "universeRefs": [
      "u.writing.ccss.w-4-3e"
    ],
    "frameworkRefs": [
      "W.4.3e"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "4",
      "variant": 24
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.w.4",
    "subject": "writing",
    "grade": "4",
    "subDomain": "revision",
    "label": "Shape a piece for its task, purpose, and audience",
    "universeRefs": [
      "u.writing.ccss.w-4-4"
    ],
    "frameworkRefs": [
      "W.4.4"
    ],
    "family": "WRITE-04",
    "kind": "writing_planner",
    "mode": "plan",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-04",
      "mode": "plan",
      "grade": "4",
      "variant": 5,
      "slotIndex": 0
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.w.5",
    "subject": "writing",
    "grade": "4",
    "subDomain": "revision",
    "label": "Plan, revise, and edit",
    "universeRefs": [
      "u.writing.ccss.w-4-5"
    ],
    "frameworkRefs": [
      "4.W.5"
    ],
    "family": "WRITE-04",
    "kind": "writing_planner",
    "mode": "plan",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-04",
      "mode": "plan",
      "grade": "4",
      "variant": 6
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.w.6",
    "subject": "writing",
    "grade": "4",
    "subDomain": "revision",
    "label": "Produce and publish a full page online",
    "universeRefs": [
      "u.writing.ccss.w-4-6"
    ],
    "frameworkRefs": [
      "W.4.6"
    ],
    "family": "WRITE-12",
    "kind": "revision_lab",
    "mode": "add_detail",
    "spec": {
      "kind": "revision_lab",
      "family": "WRITE-12",
      "mode": "add_detail",
      "grade": "4",
      "variant": 16
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.w.7",
    "subject": "writing",
    "grade": "4",
    "subDomain": "research",
    "label": "Investigate a topic from several angles",
    "universeRefs": [
      "u.writing.ccss.w-4-7"
    ],
    "frameworkRefs": [
      "W.4.7"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "4",
      "variant": 19
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.w.8",
    "subject": "writing",
    "grade": "4",
    "subDomain": "research",
    "label": "Collect, sort, and credit your information",
    "universeRefs": [
      "u.writing.ccss.w-4-8"
    ],
    "frameworkRefs": [
      "W.4.8"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_citation",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_citation",
      "grade": "4",
      "variant": 20
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.w.9",
    "subject": "writing",
    "grade": "4",
    "subDomain": "research",
    "label": "Ground your analysis in what the text says",
    "universeRefs": [
      "u.writing.ccss.w-4-9"
    ],
    "frameworkRefs": [
      "W.4.9"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "4",
      "variant": 21
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.w.9a",
    "subject": "writing",
    "grade": "4",
    "subDomain": "research",
    "label": "Write about stories with text evidence",
    "universeRefs": [
      "u.writing.ccss.w-4-9a"
    ],
    "frameworkRefs": [
      "W.4.9a"
    ],
    "family": "WRITE-08",
    "kind": "writing_planner",
    "mode": "script",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-08",
      "mode": "script",
      "grade": "4",
      "variant": 0
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.4.w.9b",
    "subject": "writing",
    "grade": "4",
    "subDomain": "research",
    "label": "Write about information texts with evidence",
    "universeRefs": [
      "u.writing.ccss.w-4-9b"
    ],
    "frameworkRefs": [
      "W.4.9b"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "4",
      "variant": 22
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.l.1",
    "subject": "writing",
    "grade": "5",
    "subDomain": "sentence-construction",
    "label": "Command tense and connection in one passage",
    "universeRefs": [
      "u.writing.ccss.l-5-1"
    ],
    "frameworkRefs": [
      "L.5.1"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "agreement",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "agreement",
      "grade": "5",
      "variant": 76
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.l.1a",
    "subject": "writing",
    "grade": "5",
    "subDomain": "sentence-construction",
    "label": "Explain the little connectors' jobs",
    "universeRefs": [
      "u.writing.ccss.l-5-1a"
    ],
    "frameworkRefs": [
      "L.5.1a"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "5",
      "variant": 77
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.l.1b",
    "subject": "writing",
    "grade": "5",
    "subDomain": "sentence-construction",
    "label": "Use the have-tenses for finished action",
    "universeRefs": [
      "u.writing.ccss.l-5-1b"
    ],
    "frameworkRefs": [
      "L.5.1b"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "agreement",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "agreement",
      "grade": "5",
      "variant": 78
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.l.1c",
    "subject": "writing",
    "grade": "5",
    "subDomain": "sentence-construction",
    "label": "Pick the tense that fits the timeline",
    "universeRefs": [
      "u.writing.ccss.l-5-1c"
    ],
    "frameworkRefs": [
      "L.5.1c"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "agreement",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "agreement",
      "grade": "5",
      "variant": 79
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.l.1d",
    "subject": "writing",
    "grade": "5",
    "subDomain": "sentence-construction",
    "label": "Catch tense shifts that jar the reader",
    "universeRefs": [
      "u.writing.ccss.l-5-1d"
    ],
    "frameworkRefs": [
      "L.5.1d"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "agreement",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "agreement",
      "grade": "5",
      "variant": 80
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.l.1e",
    "subject": "writing",
    "grade": "5",
    "subDomain": "sentence-construction",
    "label": "Pair up either/or and neither/nor",
    "universeRefs": [
      "u.writing.ccss.l-5-1e"
    ],
    "frameworkRefs": [
      "L.5.1e"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "5",
      "variant": 81
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.l.2",
    "subject": "writing",
    "grade": "5",
    "subDomain": "sentence-construction",
    "label": "Punctuate like a grade-five editor",
    "universeRefs": [
      "u.writing.ccss.l-5-2"
    ],
    "frameworkRefs": [
      "L.5.2"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "capitalization_punctuation",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "capitalization_punctuation",
      "grade": "5",
      "variant": 82
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.l.2a",
    "subject": "writing",
    "grade": "5",
    "subDomain": "sentence-construction",
    "label": "Keep list items cleanly separated",
    "universeRefs": [
      "u.writing.ccss.l-5-2a"
    ],
    "frameworkRefs": [
      "L.5.2a"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "capitalization_punctuation",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "capitalization_punctuation",
      "grade": "5",
      "variant": 83
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.l.2b",
    "subject": "writing",
    "grade": "5",
    "subDomain": "sentence-construction",
    "label": "Set off your sentence's warm-up",
    "universeRefs": [
      "u.writing.ccss.l-5-2b"
    ],
    "frameworkRefs": [
      "L.5.2b"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "5",
      "variant": 84
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.l.2c",
    "subject": "writing",
    "grade": "5",
    "subDomain": "sentence-construction",
    "label": "Comma off the asides and call-outs",
    "universeRefs": [
      "u.writing.ccss.l-5-2c"
    ],
    "frameworkRefs": [
      "L.5.2c"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "5",
      "variant": 85
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.l.2d",
    "subject": "writing",
    "grade": "5",
    "subDomain": "sentence-construction",
    "label": "Dress titles in the right marks",
    "universeRefs": [
      "u.writing.ccss.l-5-2d"
    ],
    "frameworkRefs": [
      "L.5.2d"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "5",
      "variant": 86
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.l.2e",
    "subject": "writing",
    "grade": "5",
    "subDomain": "sentence-construction",
    "label": "Own your grade-five spelling",
    "universeRefs": [
      "u.writing.ccss.l-5-2e"
    ],
    "frameworkRefs": [
      "L.5.2e"
    ],
    "family": "WRITE-02",
    "kind": "sound_boxes",
    "mode": "encode_pattern",
    "spec": {
      "kind": "sound_boxes",
      "family": "WRITE-02",
      "mode": "encode_pattern",
      "grade": "5"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.l.3",
    "subject": "writing",
    "grade": "5",
    "subDomain": "sentence-construction",
    "label": "Use language knowledge as a craft tool",
    "universeRefs": [
      "u.writing.ccss.l-5-3"
    ],
    "frameworkRefs": [
      "L.5.3"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "5",
      "variant": 87
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.l.3a",
    "subject": "writing",
    "grade": "5",
    "subDomain": "sentence-construction",
    "label": "Resculpt sentences for sharper style",
    "universeRefs": [
      "u.writing.ccss.l-5-3a"
    ],
    "frameworkRefs": [
      "L.5.3a"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "combining",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "combining",
      "grade": "5",
      "variant": 88
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.l.3b",
    "subject": "writing",
    "grade": "5",
    "subDomain": "sentence-construction",
    "label": "Compare the Englishes you meet in books",
    "universeRefs": [
      "u.writing.ccss.l-5-3b"
    ],
    "frameworkRefs": [
      "L.5.3b"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "5",
      "variant": 89
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.w.1",
    "subject": "writing",
    "grade": "5",
    "subDomain": "opinion-argument",
    "label": "Opinion writing with logically grouped reasons",
    "universeRefs": [
      "u.writing.ccss.w-5-1a",
      "u.writing.ccss.w-5-1b"
    ],
    "frameworkRefs": [
      "5.W.1"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "opinion",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "opinion",
      "grade": "5",
      "variant": 24
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.w.1.intro-stance",
    "subject": "writing",
    "grade": "5",
    "subDomain": "opinion-argument",
    "label": "Open with your topic and your stand",
    "universeRefs": [
      "u.writing.ccss.w-5-1a"
    ],
    "frameworkRefs": [
      "W.5.1a"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "opinion",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "opinion",
      "grade": "5",
      "variant": 25
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.w.1.whole-piece",
    "subject": "writing",
    "grade": "5",
    "subDomain": "opinion-argument",
    "label": "Build a grade-five opinion piece end to end",
    "universeRefs": [
      "u.writing.ccss.w-5-1"
    ],
    "frameworkRefs": [
      "W.5.1"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "opinion",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "opinion",
      "grade": "5",
      "variant": 26
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.w.10",
    "subject": "writing",
    "grade": "5",
    "subDomain": "revision",
    "label": "Run long and short writing in parallel",
    "universeRefs": [
      "u.writing.ccss.w-5-10"
    ],
    "frameworkRefs": [
      "W.5.10"
    ],
    "family": "WRITE-12",
    "kind": "revision_lab",
    "mode": "add_detail",
    "spec": {
      "kind": "revision_lab",
      "family": "WRITE-12",
      "mode": "add_detail",
      "grade": "5",
      "variant": 17
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.w.1c",
    "subject": "writing",
    "grade": "5",
    "subDomain": "opinion-argument",
    "label": "Link claims with clause-level connectors",
    "universeRefs": [
      "u.writing.ccss.w-5-1c"
    ],
    "frameworkRefs": [
      "W.5.1c"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "opinion",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "opinion",
      "grade": "5",
      "variant": 27,
      "slotIndex": 0
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.w.1d",
    "subject": "writing",
    "grade": "5",
    "subDomain": "opinion-argument",
    "label": "Close the case you argued",
    "universeRefs": [
      "u.writing.ccss.w-5-1d"
    ],
    "frameworkRefs": [
      "W.5.1d"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "opinion",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "opinion",
      "grade": "5",
      "variant": 28
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.w.2",
    "subject": "writing",
    "grade": "5",
    "subDomain": "informative",
    "label": "Deliver a fully built explanation",
    "universeRefs": [
      "u.writing.ccss.w-5-2"
    ],
    "frameworkRefs": [
      "W.5.2"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "5",
      "variant": 26
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.w.2a",
    "subject": "writing",
    "grade": "5",
    "subDomain": "informative",
    "label": "Open with an observation, then focus",
    "universeRefs": [
      "u.writing.ccss.w-5-2a"
    ],
    "frameworkRefs": [
      "W.5.2a"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "5",
      "variant": 27
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.w.2b",
    "subject": "writing",
    "grade": "5",
    "subDomain": "informative",
    "label": "Choose the support each section needs",
    "universeRefs": [
      "u.writing.ccss.w-5-2b"
    ],
    "frameworkRefs": [
      "W.5.2b"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "5",
      "variant": 28
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.w.2c",
    "subject": "writing",
    "grade": "5",
    "subDomain": "informative",
    "label": "Connect ideas across your whole explanation",
    "universeRefs": [
      "u.writing.ccss.w-5-2c"
    ],
    "frameworkRefs": [
      "W.5.2c"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "5",
      "variant": 29
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.w.2d",
    "subject": "writing",
    "grade": "5",
    "subDomain": "informative",
    "label": "Hold your precision through the piece",
    "universeRefs": [
      "u.writing.ccss.w-5-2d"
    ],
    "frameworkRefs": [
      "W.5.2d"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "5",
      "variant": 30
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.w.2e",
    "subject": "writing",
    "grade": "5",
    "subDomain": "informative",
    "label": "Conclude from your explanation's focus",
    "universeRefs": [
      "u.writing.ccss.w-5-2e"
    ],
    "frameworkRefs": [
      "W.5.2e"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "5",
      "variant": 31
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.w.3",
    "subject": "writing",
    "grade": "5",
    "subDomain": "narrative",
    "label": "Compose a paced, detailed narrative",
    "universeRefs": [
      "u.writing.ccss.w-5-3"
    ],
    "frameworkRefs": [
      "W.5.3"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "5",
      "variant": 25
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.w.3a",
    "subject": "writing",
    "grade": "5",
    "subDomain": "narrative",
    "label": "Set the stage for the whole arc",
    "universeRefs": [
      "u.writing.ccss.w-5-3a"
    ],
    "frameworkRefs": [
      "W.5.3a"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "5",
      "variant": 26
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.w.3b",
    "subject": "writing",
    "grade": "5",
    "subDomain": "narrative",
    "label": "Direct your scenes with pacing",
    "universeRefs": [
      "u.writing.ccss.w-5-3b"
    ],
    "frameworkRefs": [
      "W.5.3b"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "5",
      "variant": 27
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.w.3c",
    "subject": "writing",
    "grade": "5",
    "subDomain": "narrative",
    "label": "Steer time with phrases and clauses",
    "universeRefs": [
      "u.writing.ccss.w-5-3c"
    ],
    "frameworkRefs": [
      "W.5.3c"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "5",
      "variant": 28
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.w.3d",
    "subject": "writing",
    "grade": "5",
    "subDomain": "narrative",
    "label": "Pick details that earn their place",
    "universeRefs": [
      "u.writing.ccss.w-5-3d"
    ],
    "frameworkRefs": [
      "W.5.3d"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "5",
      "variant": 29
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.w.3e",
    "subject": "writing",
    "grade": "5",
    "subDomain": "narrative",
    "label": "Resolve what your story set in motion",
    "universeRefs": [
      "u.writing.ccss.w-5-3e"
    ],
    "frameworkRefs": [
      "W.5.3e"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "5",
      "variant": 30
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.w.4",
    "subject": "writing",
    "grade": "5",
    "subDomain": "revision",
    "label": "Sustain clarity across a longer piece",
    "universeRefs": [
      "u.writing.ccss.w-5-4"
    ],
    "frameworkRefs": [
      "W.5.4"
    ],
    "family": "WRITE-12",
    "kind": "revision_lab",
    "mode": "reorder",
    "spec": {
      "kind": "revision_lab",
      "family": "WRITE-12",
      "mode": "reorder",
      "grade": "5",
      "variant": 18
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.w.5",
    "subject": "writing",
    "grade": "5",
    "subDomain": "revision",
    "label": "Rewrite, or try a whole new approach",
    "universeRefs": [
      "u.writing.ccss.w-5-5"
    ],
    "frameworkRefs": [
      "W.5.5"
    ],
    "family": "WRITE-12",
    "kind": "revision_lab",
    "mode": "edit_conventions",
    "spec": {
      "kind": "revision_lab",
      "family": "WRITE-12",
      "mode": "edit_conventions",
      "grade": "5",
      "variant": 19
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.w.6",
    "subject": "writing",
    "grade": "5",
    "subDomain": "revision",
    "label": "Produce multi-page work online",
    "universeRefs": [
      "u.writing.ccss.w-5-6"
    ],
    "frameworkRefs": [
      "W.5.6"
    ],
    "family": "WRITE-12",
    "kind": "revision_lab",
    "mode": "add_detail",
    "spec": {
      "kind": "revision_lab",
      "family": "WRITE-12",
      "mode": "add_detail",
      "grade": "5",
      "variant": 20
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.w.7",
    "subject": "writing",
    "grade": "5",
    "subDomain": "research",
    "label": "Weave several sources into one inquiry",
    "universeRefs": [
      "u.writing.ccss.w-5-7"
    ],
    "frameworkRefs": [
      "W.5.7"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "5",
      "variant": 23
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.w.8",
    "subject": "writing",
    "grade": "5",
    "subDomain": "research",
    "label": "Summarize sources in your own words",
    "universeRefs": [
      "u.writing.ccss.w-5-8"
    ],
    "frameworkRefs": [
      "W.5.8"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_paraphrase",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_paraphrase",
      "grade": "5",
      "variant": 24
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.w.9",
    "subject": "writing",
    "grade": "5",
    "subDomain": "research",
    "label": "Build written analysis on textual evidence",
    "universeRefs": [
      "u.writing.ccss.w-5-9"
    ],
    "frameworkRefs": [
      "W.5.9"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "5",
      "variant": 25
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.w.9a",
    "subject": "writing",
    "grade": "5",
    "subDomain": "research",
    "label": "Analyze literature on the page",
    "universeRefs": [
      "u.writing.ccss.w-5-9a"
    ],
    "frameworkRefs": [
      "W.5.9a"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "5",
      "variant": 26
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.5.w.9b",
    "subject": "writing",
    "grade": "5",
    "subDomain": "research",
    "label": "Weigh an author's reasons and evidence",
    "universeRefs": [
      "u.writing.ccss.w-5-9b"
    ],
    "frameworkRefs": [
      "W.5.9b"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "5",
      "variant": 27
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.l.1",
    "subject": "writing",
    "grade": "6",
    "subDomain": "sentence-construction",
    "label": "Keep every pronoun pulling its weight",
    "universeRefs": [
      "u.writing.ccss.l-6-1"
    ],
    "frameworkRefs": [
      "L.6.1"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "usage",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "usage",
      "grade": "6",
      "variant": 90
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.l.1a",
    "subject": "writing",
    "grade": "6",
    "subDomain": "sentence-construction",
    "label": "Match the pronoun's form to its job",
    "universeRefs": [
      "u.writing.ccss.l-6-1a"
    ],
    "frameworkRefs": [
      "L.6.1a"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "usage",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "usage",
      "grade": "6",
      "variant": 91
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.l.1b",
    "subject": "writing",
    "grade": "6",
    "subDomain": "sentence-construction",
    "label": "Add emphasis with -self pronouns",
    "universeRefs": [
      "u.writing.ccss.l-6-1b"
    ],
    "frameworkRefs": [
      "L.6.1b"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "usage",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "usage",
      "grade": "6",
      "variant": 92
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.l.1c",
    "subject": "writing",
    "grade": "6",
    "subDomain": "sentence-construction",
    "label": "Stop your pronouns from switching teams",
    "universeRefs": [
      "u.writing.ccss.l-6-1c"
    ],
    "frameworkRefs": [
      "L.6.1c"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "usage",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "usage",
      "grade": "6",
      "variant": 93
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.l.1d",
    "subject": "writing",
    "grade": "6",
    "subDomain": "sentence-construction",
    "label": "Clear up who 'it' and 'they' mean",
    "universeRefs": [
      "u.writing.ccss.l-6-1d"
    ],
    "frameworkRefs": [
      "L.6.1d"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "usage",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "usage",
      "grade": "6",
      "variant": 94
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.l.1e",
    "subject": "writing",
    "grade": "6",
    "subDomain": "sentence-construction",
    "label": "Monitor your own usage and adjust",
    "universeRefs": [
      "u.writing.ccss.l-6-1e"
    ],
    "frameworkRefs": [
      "L.6.1e"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "usage",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "usage",
      "grade": "6",
      "variant": 95
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.l.2",
    "subject": "writing",
    "grade": "6",
    "subDomain": "sentence-construction",
    "label": "Polish mechanics to publication level",
    "universeRefs": [
      "u.writing.ccss.l-6-2"
    ],
    "frameworkRefs": [
      "L.6.2"
    ],
    "family": "WRITE-02",
    "kind": "sound_boxes",
    "mode": "encode_pattern",
    "spec": {
      "kind": "sound_boxes",
      "family": "WRITE-02",
      "mode": "encode_pattern",
      "grade": "6"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.l.2a",
    "subject": "writing",
    "grade": "6",
    "subDomain": "sentence-construction",
    "label": "Fence off the extra information",
    "universeRefs": [
      "u.writing.ccss.l-6-2a"
    ],
    "frameworkRefs": [
      "L.6.2a"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "6",
      "variant": 96
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.l.2b",
    "subject": "writing",
    "grade": "6",
    "subDomain": "sentence-construction",
    "label": "Make correct spelling your default",
    "universeRefs": [
      "u.writing.ccss.l-6-2b"
    ],
    "frameworkRefs": [
      "L.6.2b"
    ],
    "family": "WRITE-02",
    "kind": "sound_boxes",
    "mode": "encode_pattern",
    "spec": {
      "kind": "sound_boxes",
      "family": "WRITE-02",
      "mode": "encode_pattern",
      "grade": "6"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.l.3",
    "subject": "writing",
    "grade": "6",
    "subDomain": "sentence-construction",
    "label": "Shape style choices into one effect",
    "universeRefs": [
      "u.writing.ccss.l-6-3"
    ],
    "frameworkRefs": [
      "L.6.3"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "combining",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "combining",
      "grade": "6",
      "variant": 97
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.l.3a",
    "subject": "writing",
    "grade": "6",
    "subDomain": "sentence-construction",
    "label": "Break the pattern before the reader naps",
    "universeRefs": [
      "u.writing.ccss.l-6-3a"
    ],
    "frameworkRefs": [
      "L.6.3a"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "6",
      "variant": 98
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.l.3b",
    "subject": "writing",
    "grade": "6",
    "subDomain": "sentence-construction",
    "label": "Hold one voice from start to finish",
    "universeRefs": [
      "u.writing.ccss.l-6-3b"
    ],
    "frameworkRefs": [
      "L.6.3b"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "6",
      "variant": 99
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.w.1",
    "subject": "writing",
    "grade": "6",
    "subDomain": "opinion-argument",
    "label": "Argue with claims, evidence, and discipline",
    "universeRefs": [
      "u.writing.ccss.w-6-1"
    ],
    "frameworkRefs": [
      "W.6.1"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "argument",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "argument",
      "grade": "6",
      "variant": 29,
      "slotIndex": 0
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.w.10",
    "subject": "writing",
    "grade": "6",
    "subDomain": "revision",
    "label": "Sustain a writer's workload",
    "universeRefs": [
      "u.writing.ccss.w-6-10"
    ],
    "frameworkRefs": [
      "W.6.10"
    ],
    "family": "WRITE-12",
    "kind": "revision_lab",
    "mode": "add_detail",
    "spec": {
      "kind": "revision_lab",
      "family": "WRITE-12",
      "mode": "add_detail",
      "grade": "6",
      "variant": 21
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.w.1a",
    "subject": "writing",
    "grade": "6",
    "subDomain": "opinion-argument",
    "label": "Stake your claim and arrange your case",
    "universeRefs": [
      "u.writing.ccss.w-6-1a"
    ],
    "frameworkRefs": [
      "W.6.1a"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "opinion",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "opinion",
      "grade": "6",
      "variant": 30,
      "slotIndex": 0
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.w.1b",
    "subject": "writing",
    "grade": "6",
    "subDomain": "opinion-argument",
    "label": "Support claims from credible sources",
    "universeRefs": [
      "u.writing.ccss.w-6-1b"
    ],
    "frameworkRefs": [
      "W.6.1b"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "opinion",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "opinion",
      "grade": "6",
      "variant": 31,
      "slotIndex": 0
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.w.1c",
    "subject": "writing",
    "grade": "6",
    "subDomain": "opinion-argument",
    "label": "Make the claim-reason wiring visible",
    "universeRefs": [
      "u.writing.ccss.w-6-1c"
    ],
    "frameworkRefs": [
      "W.6.1c"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "opinion",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "opinion",
      "grade": "6",
      "variant": 32,
      "slotIndex": 0
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.w.1d",
    "subject": "writing",
    "grade": "6",
    "subDomain": "opinion-argument",
    "label": "Establish a formal arguing voice",
    "universeRefs": [
      "u.writing.ccss.w-6-1d"
    ],
    "frameworkRefs": [
      "W.6.1d"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "argument",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "argument",
      "grade": "6",
      "variant": 33
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.w.1e",
    "subject": "writing",
    "grade": "6",
    "subDomain": "opinion-argument",
    "label": "Conclude what the argument earned",
    "universeRefs": [
      "u.writing.ccss.w-6-1e"
    ],
    "frameworkRefs": [
      "W.6.1e"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "argument",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "argument",
      "grade": "6",
      "variant": 34
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.w.2",
    "subject": "writing",
    "grade": "6",
    "subDomain": "informative",
    "label": "Informative writing with relevant evidence",
    "universeRefs": [
      "u.writing.ccss.w-6-2",
      "u.writing.ccss.w-6-2b"
    ],
    "frameworkRefs": [
      "6.W.2"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "6",
      "variant": 32
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.w.2.whole-piece",
    "subject": "writing",
    "grade": "6",
    "subDomain": "informative",
    "label": "Deliver a grade-six explanation whole",
    "universeRefs": [
      "u.writing.ccss.w-6-2"
    ],
    "frameworkRefs": [
      "W.6.2"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "6",
      "variant": 33
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.w.2a",
    "subject": "writing",
    "grade": "6",
    "subDomain": "informative",
    "label": "Organize by the strategy the topic needs",
    "universeRefs": [
      "u.writing.ccss.w-6-2a"
    ],
    "frameworkRefs": [
      "W.6.2a"
    ],
    "family": "WRITE-04",
    "kind": "writing_planner",
    "mode": "plan",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-04",
      "mode": "plan",
      "grade": "6",
      "variant": 7
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.w.2c",
    "subject": "writing",
    "grade": "6",
    "subDomain": "informative",
    "label": "Signal how concepts relate",
    "universeRefs": [
      "u.writing.ccss.w-6-2c"
    ],
    "frameworkRefs": [
      "W.6.2c"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "6",
      "variant": 34
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.w.2d",
    "subject": "writing",
    "grade": "6",
    "subDomain": "informative",
    "label": "Speak the discipline's language",
    "universeRefs": [
      "u.writing.ccss.w-6-2d"
    ],
    "frameworkRefs": [
      "W.6.2d"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "6",
      "variant": 35
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.w.2e",
    "subject": "writing",
    "grade": "6",
    "subDomain": "informative",
    "label": "Keep your teaching voice formal",
    "universeRefs": [
      "u.writing.ccss.w-6-2e"
    ],
    "frameworkRefs": [
      "W.6.2e"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "6",
      "variant": 36
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.w.2f",
    "subject": "writing",
    "grade": "6",
    "subDomain": "informative",
    "label": "Let the ending follow the explanation",
    "universeRefs": [
      "u.writing.ccss.w-6-2f"
    ],
    "frameworkRefs": [
      "W.6.2f"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "6",
      "variant": 37,
      "slotIndex": 2
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.w.3",
    "subject": "writing",
    "grade": "6",
    "subDomain": "narrative",
    "label": "Structure a narrative like a storyteller",
    "universeRefs": [
      "u.writing.ccss.w-6-3"
    ],
    "frameworkRefs": [
      "W.6.3"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "6",
      "variant": 31
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.w.3a",
    "subject": "writing",
    "grade": "6",
    "subDomain": "narrative",
    "label": "Hook the reader, then hand them the map",
    "universeRefs": [
      "u.writing.ccss.w-6-3a"
    ],
    "frameworkRefs": [
      "W.6.3a"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "6",
      "variant": 32
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.w.3b",
    "subject": "writing",
    "grade": "6",
    "subDomain": "narrative",
    "label": "Grow characters, not just events",
    "universeRefs": [
      "u.writing.ccss.w-6-3b"
    ],
    "frameworkRefs": [
      "W.6.3b"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "6",
      "variant": 33
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.w.3c",
    "subject": "writing",
    "grade": "6",
    "subDomain": "narrative",
    "label": "Signal the jumps in time and place",
    "universeRefs": [
      "u.writing.ccss.w-6-3c"
    ],
    "frameworkRefs": [
      "W.6.3c"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "6",
      "variant": 34
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.w.3d",
    "subject": "writing",
    "grade": "6",
    "subDomain": "narrative",
    "label": "Choose details that are relevant, not just vivid",
    "universeRefs": [
      "u.writing.ccss.w-6-3d"
    ],
    "frameworkRefs": [
      "W.6.3d"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "6",
      "variant": 35
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.w.3e",
    "subject": "writing",
    "grade": "6",
    "subDomain": "narrative",
    "label": "Close the arc you opened",
    "universeRefs": [
      "u.writing.ccss.w-6-3e"
    ],
    "frameworkRefs": [
      "W.6.3e"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "6",
      "variant": 36
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.w.4",
    "subject": "writing",
    "grade": "6",
    "subDomain": "revision",
    "label": "Make development, organization, and style agree",
    "universeRefs": [
      "u.writing.ccss.w-6-4"
    ],
    "frameworkRefs": [
      "W.6.4"
    ],
    "family": "WRITE-12",
    "kind": "revision_lab",
    "mode": "reorder",
    "spec": {
      "kind": "revision_lab",
      "family": "WRITE-12",
      "mode": "reorder",
      "grade": "6",
      "variant": 22
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.w.5",
    "subject": "writing",
    "grade": "6",
    "subDomain": "revision",
    "label": "Drive your own revision cycle",
    "universeRefs": [
      "u.writing.ccss.w-6-5"
    ],
    "frameworkRefs": [
      "W.6.5"
    ],
    "family": "WRITE-12",
    "kind": "revision_lab",
    "mode": "edit_conventions",
    "spec": {
      "kind": "revision_lab",
      "family": "WRITE-12",
      "mode": "edit_conventions",
      "grade": "6",
      "variant": 23
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.w.6",
    "subject": "writing",
    "grade": "6",
    "subDomain": "revision",
    "label": "Publish three keyboard-fluent pages",
    "universeRefs": [
      "u.writing.ccss.w-6-6"
    ],
    "frameworkRefs": [
      "W.6.6"
    ],
    "family": "WRITE-12",
    "kind": "revision_lab",
    "mode": "add_detail",
    "spec": {
      "kind": "revision_lab",
      "family": "WRITE-12",
      "mode": "add_detail",
      "grade": "6",
      "variant": 24
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.w.7",
    "subject": "writing",
    "grade": "6",
    "subDomain": "research",
    "label": "Let the question steer the search",
    "universeRefs": [
      "u.writing.ccss.w-6-7"
    ],
    "frameworkRefs": [
      "W.6.7"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "6",
      "variant": 28
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.w.8",
    "subject": "writing",
    "grade": "6",
    "subDomain": "research",
    "label": "Vet sources and borrow honestly",
    "universeRefs": [
      "u.writing.ccss.w-6-8"
    ],
    "frameworkRefs": [
      "W.6.8"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_paraphrase",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_paraphrase",
      "grade": "6",
      "variant": 29
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.w.9",
    "subject": "writing",
    "grade": "6",
    "subDomain": "research",
    "label": "Draw evidence from texts to support analysis",
    "universeRefs": [
      "u.writing.ccss.w-6-9"
    ],
    "frameworkRefs": [
      "6.W.9"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "6",
      "variant": 30
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.w.9a",
    "subject": "writing",
    "grade": "6",
    "subDomain": "research",
    "label": "Bring grade-six literary lenses to your writing",
    "universeRefs": [
      "u.writing.ccss.w-6-9a"
    ],
    "frameworkRefs": [
      "W.6.9a"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "6",
      "variant": 31
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.6.w.9b",
    "subject": "writing",
    "grade": "6",
    "subDomain": "research",
    "label": "Bring nonfiction lenses to your writing",
    "universeRefs": [
      "u.writing.ccss.w-6-9b"
    ],
    "frameworkRefs": [
      "W.6.9b"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "6",
      "variant": 32
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.l.1",
    "subject": "writing",
    "grade": "7",
    "subDomain": "sentence-construction",
    "label": "Engineer sentences at the clause level",
    "universeRefs": [
      "u.writing.ccss.l-7-1"
    ],
    "frameworkRefs": [
      "L.7.1"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "clauses",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "clauses",
      "grade": "7",
      "variant": 100
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.l.1a",
    "subject": "writing",
    "grade": "7",
    "subDomain": "sentence-construction",
    "label": "Know your phrases from your clauses",
    "universeRefs": [
      "u.writing.ccss.l-7-1a"
    ],
    "frameworkRefs": [
      "L.7.1a"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "clauses",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "clauses",
      "grade": "7",
      "variant": 101
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.l.1b",
    "subject": "writing",
    "grade": "7",
    "subDomain": "sentence-construction",
    "label": "Pick the sentence shape that fits the logic",
    "universeRefs": [
      "u.writing.ccss.l-7-1b"
    ],
    "frameworkRefs": [
      "L.7.1b"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "clauses",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "clauses",
      "grade": "7",
      "variant": 102
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.l.1c",
    "subject": "writing",
    "grade": "7",
    "subDomain": "sentence-construction",
    "label": "Rescue the dangling modifier",
    "universeRefs": [
      "u.writing.ccss.l-7-1c"
    ],
    "frameworkRefs": [
      "L.7.1c"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "7",
      "variant": 103
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.l.2",
    "subject": "writing",
    "grade": "7",
    "subDomain": "sentence-construction",
    "label": "Finish with grade-seven mechanics",
    "universeRefs": [
      "u.writing.ccss.l-7-2"
    ],
    "frameworkRefs": [
      "L.7.2"
    ],
    "family": "WRITE-02",
    "kind": "sound_boxes",
    "mode": "encode_pattern",
    "spec": {
      "kind": "sound_boxes",
      "family": "WRITE-02",
      "mode": "encode_pattern",
      "grade": "7"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.l.2a",
    "subject": "writing",
    "grade": "7",
    "subDomain": "sentence-construction",
    "label": "Comma the adjectives that could swap places",
    "universeRefs": [
      "u.writing.ccss.l-7-2a"
    ],
    "frameworkRefs": [
      "L.7.2a"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "expanding",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "expanding",
      "grade": "7",
      "variant": 104
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.l.2b",
    "subject": "writing",
    "grade": "7",
    "subDomain": "sentence-construction",
    "label": "Spell the hard academic words too",
    "universeRefs": [
      "u.writing.ccss.l-7-2b"
    ],
    "frameworkRefs": [
      "L.7.2b"
    ],
    "family": "WRITE-02",
    "kind": "sound_boxes",
    "mode": "encode_pattern",
    "spec": {
      "kind": "sound_boxes",
      "family": "WRITE-02",
      "mode": "encode_pattern",
      "grade": "7"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.l.3",
    "subject": "writing",
    "grade": "7",
    "subDomain": "sentence-construction",
    "label": "Edit for economy of language",
    "universeRefs": [
      "u.writing.ccss.l-7-3"
    ],
    "frameworkRefs": [
      "L.7.3"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "7",
      "variant": 105
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.l.3a",
    "subject": "writing",
    "grade": "7",
    "subDomain": "sentence-construction",
    "label": "Cut the words that earn nothing",
    "universeRefs": [
      "u.writing.ccss.l-7-3a"
    ],
    "frameworkRefs": [
      "L.7.3a"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "7",
      "variant": 106
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.w.1",
    "subject": "writing",
    "grade": "7",
    "subDomain": "opinion-argument",
    "label": "Argument writing with logical reasoning",
    "universeRefs": [
      "u.writing.ccss.w-7-1",
      "u.writing.ccss.w-7-1a"
    ],
    "frameworkRefs": [
      "7.W.1"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "argument",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "argument",
      "grade": "7",
      "variant": 35
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.w.1.whole-piece",
    "subject": "writing",
    "grade": "7",
    "subDomain": "opinion-argument",
    "label": "Carry a whole argument from claim to close",
    "universeRefs": [
      "u.writing.ccss.w-7-1"
    ],
    "frameworkRefs": [
      "W.7.1"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "argument",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "argument",
      "grade": "7",
      "variant": 36,
      "slotIndex": 0
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.w.10",
    "subject": "writing",
    "grade": "7",
    "subDomain": "revision",
    "label": "Balance deadlines across writing projects",
    "universeRefs": [
      "u.writing.ccss.w-7-10"
    ],
    "frameworkRefs": [
      "W.7.10"
    ],
    "family": "WRITE-12",
    "kind": "revision_lab",
    "mode": "add_detail",
    "spec": {
      "kind": "revision_lab",
      "family": "WRITE-12",
      "mode": "add_detail",
      "grade": "7",
      "variant": 25
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.w.1b",
    "subject": "writing",
    "grade": "7",
    "subDomain": "opinion-argument",
    "label": "Reason logically from accurate sources",
    "universeRefs": [
      "u.writing.ccss.w-7-1b"
    ],
    "frameworkRefs": [
      "W.7.1b"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "opinion",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "opinion",
      "grade": "7",
      "variant": 37
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.w.1c",
    "subject": "writing",
    "grade": "7",
    "subDomain": "opinion-argument",
    "label": "Weave claims, reasons, and evidence into one fabric",
    "universeRefs": [
      "u.writing.ccss.w-7-1c"
    ],
    "frameworkRefs": [
      "W.7.1c"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "argument",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "argument",
      "grade": "7",
      "variant": 38,
      "slotIndex": 0
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.w.1d",
    "subject": "writing",
    "grade": "7",
    "subDomain": "opinion-argument",
    "label": "Stay formal while you disagree",
    "universeRefs": [
      "u.writing.ccss.w-7-1d"
    ],
    "frameworkRefs": [
      "W.7.1d"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "argument",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "argument",
      "grade": "7",
      "variant": 39
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.w.1e",
    "subject": "writing",
    "grade": "7",
    "subDomain": "opinion-argument",
    "label": "Conclude so the argument lands harder",
    "universeRefs": [
      "u.writing.ccss.w-7-1e"
    ],
    "frameworkRefs": [
      "W.7.1e"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "argument",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "argument",
      "grade": "7",
      "variant": 40
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.w.2",
    "subject": "writing",
    "grade": "7",
    "subDomain": "informative",
    "label": "Analyze a topic, then explain it whole",
    "universeRefs": [
      "u.writing.ccss.w-7-2"
    ],
    "frameworkRefs": [
      "W.7.2"
    ],
    "family": "WRITE-04",
    "kind": "writing_planner",
    "mode": "plan",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-04",
      "mode": "plan",
      "grade": "7",
      "variant": 8
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.w.2a",
    "subject": "writing",
    "grade": "7",
    "subDomain": "informative",
    "label": "Preview what the piece will cover",
    "universeRefs": [
      "u.writing.ccss.w-7-2a"
    ],
    "frameworkRefs": [
      "W.7.2a"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "7",
      "variant": 38
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.w.2b",
    "subject": "writing",
    "grade": "7",
    "subDomain": "informative",
    "label": "Develop every section with chosen evidence",
    "universeRefs": [
      "u.writing.ccss.w-7-2b"
    ],
    "frameworkRefs": [
      "W.7.2b"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "7",
      "variant": 39
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.w.2c",
    "subject": "writing",
    "grade": "7",
    "subDomain": "informative",
    "label": "Use transitions as the piece's connective tissue",
    "universeRefs": [
      "u.writing.ccss.w-7-2c"
    ],
    "frameworkRefs": [
      "W.7.2c"
    ],
    "family": "WRITE-02",
    "kind": "sound_boxes",
    "mode": "encode_pattern",
    "spec": {
      "kind": "sound_boxes",
      "family": "WRITE-02",
      "mode": "encode_pattern",
      "grade": "7"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.w.2d",
    "subject": "writing",
    "grade": "7",
    "subDomain": "informative",
    "label": "Keep technical wording exact under pressure",
    "universeRefs": [
      "u.writing.ccss.w-7-2d"
    ],
    "frameworkRefs": [
      "W.7.2d"
    ],
    "family": "WRITE-10",
    "kind": "writing_planner",
    "mode": "functional",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-10",
      "mode": "functional",
      "grade": "7",
      "variant": 0
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.w.2e",
    "subject": "writing",
    "grade": "7",
    "subDomain": "informative",
    "label": "Carry formality through every element",
    "universeRefs": [
      "u.writing.ccss.w-7-2e"
    ],
    "frameworkRefs": [
      "W.7.2e"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "7",
      "variant": 40
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.w.2f",
    "subject": "writing",
    "grade": "7",
    "subDomain": "informative",
    "label": "Make the conclusion do supporting work",
    "universeRefs": [
      "u.writing.ccss.w-7-2f"
    ],
    "frameworkRefs": [
      "W.7.2f"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "7",
      "variant": 41,
      "slotIndex": 2
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.w.3",
    "subject": "writing",
    "grade": "7",
    "subDomain": "narrative",
    "label": "Command a narrative's point of view and shape",
    "universeRefs": [
      "u.writing.ccss.w-7-3"
    ],
    "frameworkRefs": [
      "W.7.3"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "7",
      "variant": 37
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.w.3a",
    "subject": "writing",
    "grade": "7",
    "subDomain": "narrative",
    "label": "Establish a point of view on the events",
    "universeRefs": [
      "u.writing.ccss.w-7-3a"
    ],
    "frameworkRefs": [
      "W.7.3a"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "7",
      "variant": 38
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.w.3b",
    "subject": "writing",
    "grade": "7",
    "subDomain": "narrative",
    "label": "Deploy technique where the story needs it",
    "universeRefs": [
      "u.writing.ccss.w-7-3b"
    ],
    "frameworkRefs": [
      "W.7.3b"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "7",
      "variant": 39
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.w.3c",
    "subject": "writing",
    "grade": "7",
    "subDomain": "narrative",
    "label": "Keep a layered timeline readable",
    "universeRefs": [
      "u.writing.ccss.w-7-3c"
    ],
    "frameworkRefs": [
      "W.7.3c"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "7",
      "variant": 40
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.w.3d",
    "subject": "writing",
    "grade": "7",
    "subDomain": "narrative",
    "label": "Write action a reader can feel",
    "universeRefs": [
      "u.writing.ccss.w-7-3d"
    ],
    "frameworkRefs": [
      "W.7.3d"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "7",
      "variant": 41
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.w.3e",
    "subject": "writing",
    "grade": "7",
    "subDomain": "narrative",
    "label": "End with reflection, not just resolution",
    "universeRefs": [
      "u.writing.ccss.w-7-3e"
    ],
    "frameworkRefs": [
      "W.7.3e"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "7",
      "variant": 42
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.w.4",
    "subject": "writing",
    "grade": "7",
    "subDomain": "revision",
    "label": "Deliver reader-ready work on any task",
    "universeRefs": [
      "u.writing.ccss.w-7-4"
    ],
    "frameworkRefs": [
      "W.7.4"
    ],
    "family": "WRITE-12",
    "kind": "revision_lab",
    "mode": "reorder",
    "spec": {
      "kind": "revision_lab",
      "family": "WRITE-12",
      "mode": "reorder",
      "grade": "7",
      "variant": 26
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.w.5",
    "subject": "writing",
    "grade": "7",
    "subDomain": "revision",
    "label": "Revise with purpose and audience as the test",
    "universeRefs": [
      "u.writing.ccss.w-7-5"
    ],
    "frameworkRefs": [
      "W.7.5"
    ],
    "family": "WRITE-12",
    "kind": "revision_lab",
    "mode": "add_detail",
    "spec": {
      "kind": "revision_lab",
      "family": "WRITE-12",
      "mode": "add_detail",
      "grade": "7",
      "variant": 27
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.w.6",
    "subject": "writing",
    "grade": "7",
    "subDomain": "revision",
    "label": "Publish with links and cited sources",
    "universeRefs": [
      "u.writing.ccss.w-7-6"
    ],
    "frameworkRefs": [
      "W.7.6"
    ],
    "family": "WRITE-12",
    "kind": "revision_lab",
    "mode": "add_detail",
    "spec": {
      "kind": "revision_lab",
      "family": "WRITE-12",
      "mode": "add_detail",
      "grade": "7",
      "variant": 28
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.w.7",
    "subject": "writing",
    "grade": "7",
    "subDomain": "research",
    "label": "Let findings breed better questions",
    "universeRefs": [
      "u.writing.ccss.w-7-7"
    ],
    "frameworkRefs": [
      "W.7.7"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "7",
      "variant": 33
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.w.8",
    "subject": "writing",
    "grade": "7",
    "subDomain": "research",
    "label": "Search smart, assess, and cite",
    "universeRefs": [
      "u.writing.ccss.w-7-8"
    ],
    "frameworkRefs": [
      "W.7.8"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "7",
      "variant": 34
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.w.9",
    "subject": "writing",
    "grade": "7",
    "subDomain": "research",
    "label": "Make texts testify for your thinking",
    "universeRefs": [
      "u.writing.ccss.w-7-9"
    ],
    "frameworkRefs": [
      "W.7.9"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "7",
      "variant": 35
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.w.9a",
    "subject": "writing",
    "grade": "7",
    "subDomain": "research",
    "label": "Write literary analysis the grade-seven way",
    "universeRefs": [
      "u.writing.ccss.w-7-9a"
    ],
    "frameworkRefs": [
      "W.7.9a"
    ],
    "family": "WRITE-08",
    "kind": "writing_planner",
    "mode": "script",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-08",
      "mode": "script",
      "grade": "7",
      "variant": 1
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.7.w.9b",
    "subject": "writing",
    "grade": "7",
    "subDomain": "research",
    "label": "Audit an author's reasoning in writing",
    "universeRefs": [
      "u.writing.ccss.w-7-9b"
    ],
    "frameworkRefs": [
      "W.7.9b"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "7",
      "variant": 36
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.l.1",
    "subject": "writing",
    "grade": "8",
    "subDomain": "sentence-construction",
    "label": "Handle the full verb system in your prose",
    "universeRefs": [
      "u.writing.ccss.l-8-1"
    ],
    "frameworkRefs": [
      "L.8.1"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "8",
      "variant": 107
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.l.1a",
    "subject": "writing",
    "grade": "8",
    "subDomain": "sentence-construction",
    "label": "Put verbs to work as other parts of speech",
    "universeRefs": [
      "u.writing.ccss.l-8-1a"
    ],
    "frameworkRefs": [
      "L.8.1a"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "agreement",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "agreement",
      "grade": "8",
      "variant": 108
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.l.1b",
    "subject": "writing",
    "grade": "8",
    "subDomain": "sentence-construction",
    "label": "Flip between active and passive voice",
    "universeRefs": [
      "u.writing.ccss.l-8-1b"
    ],
    "frameworkRefs": [
      "L.8.1b"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "8",
      "variant": 109
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.l.1c",
    "subject": "writing",
    "grade": "8",
    "subDomain": "sentence-construction",
    "label": "Shift a verb through its moods",
    "universeRefs": [
      "u.writing.ccss.l-8-1c"
    ],
    "frameworkRefs": [
      "L.8.1c"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "8",
      "variant": 110
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.l.1d",
    "subject": "writing",
    "grade": "8",
    "subDomain": "sentence-construction",
    "label": "Settle jolts in voice and mood",
    "universeRefs": [
      "u.writing.ccss.l-8-1d"
    ],
    "frameworkRefs": [
      "L.8.1d"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "8",
      "variant": 111
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.l.2",
    "subject": "writing",
    "grade": "8",
    "subDomain": "sentence-construction",
    "label": "Punctuate for meaning, down to the dots",
    "universeRefs": [
      "u.writing.ccss.l-8-2"
    ],
    "frameworkRefs": [
      "L.8.2"
    ],
    "family": "WRITE-02",
    "kind": "sound_boxes",
    "mode": "encode_pattern",
    "spec": {
      "kind": "sound_boxes",
      "family": "WRITE-02",
      "mode": "encode_pattern",
      "grade": "8"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.l.2a",
    "subject": "writing",
    "grade": "8",
    "subDomain": "sentence-construction",
    "label": "Choose the mark that makes the pause",
    "universeRefs": [
      "u.writing.ccss.l-8-2a"
    ],
    "frameworkRefs": [
      "L.8.2a"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "8",
      "variant": 112
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.l.2b",
    "subject": "writing",
    "grade": "8",
    "subDomain": "sentence-construction",
    "label": "Trim quotations with honest dots",
    "universeRefs": [
      "u.writing.ccss.l-8-2b"
    ],
    "frameworkRefs": [
      "L.8.2b"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "8",
      "variant": 113
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.l.2c",
    "subject": "writing",
    "grade": "8",
    "subDomain": "sentence-construction",
    "label": "Leave no spelling for the editor",
    "universeRefs": [
      "u.writing.ccss.l-8-2c"
    ],
    "frameworkRefs": [
      "L.8.2c"
    ],
    "family": "WRITE-02",
    "kind": "sound_boxes",
    "mode": "encode_pattern",
    "spec": {
      "kind": "sound_boxes",
      "family": "WRITE-02",
      "mode": "encode_pattern",
      "grade": "8"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.l.3",
    "subject": "writing",
    "grade": "8",
    "subDomain": "sentence-construction",
    "label": "Make grammar itself a stylistic instrument",
    "universeRefs": [
      "u.writing.ccss.l-8-3"
    ],
    "frameworkRefs": [
      "L.8.3"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "8",
      "variant": 114
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.l.3a",
    "subject": "writing",
    "grade": "8",
    "subDomain": "sentence-construction",
    "label": "Angle the verb for the effect you want",
    "universeRefs": [
      "u.writing.ccss.l-8-3a"
    ],
    "frameworkRefs": [
      "L.8.3a"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "8",
      "variant": 115
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.w.1",
    "subject": "writing",
    "grade": "8",
    "subDomain": "opinion-argument",
    "label": "Mount a complete two-sided argument",
    "universeRefs": [
      "u.writing.ccss.w-8-1"
    ],
    "frameworkRefs": [
      "W.8.1"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "argument",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "argument",
      "grade": "8",
      "variant": 41
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.w.10",
    "subject": "writing",
    "grade": "8",
    "subDomain": "revision",
    "label": "Own your writing schedule end to end",
    "universeRefs": [
      "u.writing.ccss.w-8-10"
    ],
    "frameworkRefs": [
      "W.8.10"
    ],
    "family": "WRITE-04",
    "kind": "writing_planner",
    "mode": "plan",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-04",
      "mode": "plan",
      "grade": "8",
      "variant": 9
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.w.1a",
    "subject": "writing",
    "grade": "8",
    "subDomain": "opinion-argument",
    "label": "Set your claim apart from the counterclaims",
    "universeRefs": [
      "u.writing.ccss.w-8-1a"
    ],
    "frameworkRefs": [
      "W.8.1a"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "argument",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "argument",
      "grade": "8",
      "variant": 42,
      "slotIndex": 0
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.w.1b",
    "subject": "writing",
    "grade": "8",
    "subDomain": "opinion-argument",
    "label": "Argue from evidence that survives scrutiny",
    "universeRefs": [
      "u.writing.ccss.w-8-1b"
    ],
    "frameworkRefs": [
      "W.8.1b"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "opinion",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "opinion",
      "grade": "8",
      "variant": 43
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.w.1c",
    "subject": "writing",
    "grade": "8",
    "subDomain": "opinion-argument",
    "label": "Wire counterclaims into the argument's logic",
    "universeRefs": [
      "u.writing.ccss.w-8-1c"
    ],
    "frameworkRefs": [
      "W.8.1c"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "argument",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "argument",
      "grade": "8",
      "variant": 44,
      "slotIndex": 0
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.w.1d",
    "subject": "writing",
    "grade": "8",
    "subDomain": "opinion-argument",
    "label": "Keep formality through the full apparatus",
    "universeRefs": [
      "u.writing.ccss.w-8-1d"
    ],
    "frameworkRefs": [
      "W.8.1d"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "argument",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "argument",
      "grade": "8",
      "variant": 45
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.w.1e",
    "subject": "writing",
    "grade": "8",
    "subDomain": "opinion-argument",
    "label": "Conclude a case that weighed both sides",
    "universeRefs": [
      "u.writing.ccss.w-8-1e"
    ],
    "frameworkRefs": [
      "W.8.1e"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "argument",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "argument",
      "grade": "8",
      "variant": 46
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.w.2",
    "subject": "writing",
    "grade": "8",
    "subDomain": "informative",
    "label": "Explain at the level of a whole system",
    "universeRefs": [
      "u.writing.ccss.w-8-2"
    ],
    "frameworkRefs": [
      "W.8.2"
    ],
    "family": "WRITE-04",
    "kind": "writing_planner",
    "mode": "plan",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-04",
      "mode": "plan",
      "grade": "8",
      "variant": 10
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.w.2a",
    "subject": "writing",
    "grade": "8",
    "subDomain": "informative",
    "label": "Organize ideas into broader categories",
    "universeRefs": [
      "u.writing.ccss.w-8-2a"
    ],
    "frameworkRefs": [
      "W.8.2a"
    ],
    "family": "WRITE-04",
    "kind": "writing_planner",
    "mode": "plan",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-04",
      "mode": "plan",
      "grade": "8",
      "variant": 11
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.w.2b",
    "subject": "writing",
    "grade": "8",
    "subDomain": "informative",
    "label": "Develop with the well-chosen, not the available",
    "universeRefs": [
      "u.writing.ccss.w-8-2b"
    ],
    "frameworkRefs": [
      "W.8.2b"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "8",
      "variant": 42
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.w.2c",
    "subject": "writing",
    "grade": "8",
    "subDomain": "informative",
    "label": "Vary the connective tissue",
    "universeRefs": [
      "u.writing.ccss.w-8-2c"
    ],
    "frameworkRefs": [
      "W.8.2c"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "8",
      "variant": 43
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.w.2d",
    "subject": "writing",
    "grade": "8",
    "subDomain": "informative",
    "label": "Keep precision across the category span",
    "universeRefs": [
      "u.writing.ccss.w-8-2d"
    ],
    "frameworkRefs": [
      "W.8.2d"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "8",
      "variant": 44
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.w.2e",
    "subject": "writing",
    "grade": "8",
    "subDomain": "informative",
    "label": "Formalize every channel of the piece",
    "universeRefs": [
      "u.writing.ccss.w-8-2e"
    ],
    "frameworkRefs": [
      "W.8.2e"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "8",
      "variant": 45
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.w.2f",
    "subject": "writing",
    "grade": "8",
    "subDomain": "informative",
    "label": "Synthesize the categories in your close",
    "universeRefs": [
      "u.writing.ccss.w-8-2f"
    ],
    "frameworkRefs": [
      "W.8.2f"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "8",
      "variant": 46
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.w.3",
    "subject": "writing",
    "grade": "8",
    "subDomain": "narrative",
    "label": "Deliver a narrative with full command",
    "universeRefs": [
      "u.writing.ccss.w-8-3"
    ],
    "frameworkRefs": [
      "W.8.3"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "8",
      "variant": 43
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.w.3a",
    "subject": "writing",
    "grade": "8",
    "subDomain": "narrative",
    "label": "Open with context, viewpoint, and momentum",
    "universeRefs": [
      "u.writing.ccss.w-8-3a"
    ],
    "frameworkRefs": [
      "W.8.3a"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "8",
      "variant": 44
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.w.3b",
    "subject": "writing",
    "grade": "8",
    "subDomain": "narrative",
    "label": "Add reflection to your narrative toolkit",
    "universeRefs": [
      "u.writing.ccss.w-8-3b"
    ],
    "frameworkRefs": [
      "W.8.3b"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "8",
      "variant": 45
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.w.3c",
    "subject": "writing",
    "grade": "8",
    "subDomain": "narrative",
    "label": "Show how the events bear on each other",
    "universeRefs": [
      "u.writing.ccss.w-8-3c"
    ],
    "frameworkRefs": [
      "W.8.3c"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "8",
      "variant": 46
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.w.3d",
    "subject": "writing",
    "grade": "8",
    "subDomain": "narrative",
    "label": "Hold sensory precision through every scene",
    "universeRefs": [
      "u.writing.ccss.w-8-3d"
    ],
    "frameworkRefs": [
      "W.8.3d"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "8",
      "variant": 47
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.w.3e",
    "subject": "writing",
    "grade": "8",
    "subDomain": "narrative",
    "label": "Reflect on the journey at the close",
    "universeRefs": [
      "u.writing.ccss.w-8-3e"
    ],
    "frameworkRefs": [
      "W.8.3e"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "8",
      "variant": 48
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.w.4",
    "subject": "writing",
    "grade": "8",
    "subDomain": "revision",
    "label": "Produce clear and coherent writing across types",
    "universeRefs": [
      "u.writing.ccss.w-8-4"
    ],
    "frameworkRefs": [
      "8.W.4"
    ],
    "family": "WRITE-12",
    "kind": "revision_lab",
    "mode": "add_detail",
    "spec": {
      "kind": "revision_lab",
      "family": "WRITE-12",
      "mode": "add_detail",
      "grade": "8",
      "variant": 29
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.w.5",
    "subject": "writing",
    "grade": "8",
    "subDomain": "revision",
    "label": "Strengthen writing through planning, revising, editing",
    "universeRefs": [
      "u.writing.ccss.w-8-5"
    ],
    "frameworkRefs": [
      "8.W.5"
    ],
    "family": "WRITE-04",
    "kind": "writing_planner",
    "mode": "plan",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-04",
      "mode": "plan",
      "grade": "8",
      "variant": 12
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.w.6",
    "subject": "writing",
    "grade": "8",
    "subDomain": "revision",
    "label": "Publish work that displays its connections",
    "universeRefs": [
      "u.writing.ccss.w-8-6"
    ],
    "frameworkRefs": [
      "W.8.6"
    ],
    "family": "WRITE-11",
    "kind": "writing_planner",
    "mode": "multimodal",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-11",
      "mode": "multimodal",
      "grade": "8",
      "variant": 2
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.w.7",
    "subject": "writing",
    "grade": "8",
    "subDomain": "research",
    "label": "Research a question you posed yourself",
    "universeRefs": [
      "u.writing.ccss.w-8-7"
    ],
    "frameworkRefs": [
      "W.8.7"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "8",
      "variant": 37
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.w.8",
    "subject": "writing",
    "grade": "8",
    "subDomain": "research",
    "label": "Run a clean, cited research pipeline",
    "universeRefs": [
      "u.writing.ccss.w-8-8"
    ],
    "frameworkRefs": [
      "W.8.8"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_quote",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_quote",
      "grade": "8",
      "variant": 38
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.w.9",
    "subject": "writing",
    "grade": "8",
    "subDomain": "research",
    "label": "Let the evidence argue for you",
    "universeRefs": [
      "u.writing.ccss.w-8-9"
    ],
    "frameworkRefs": [
      "W.8.9"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "8",
      "variant": 39
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.w.9a",
    "subject": "writing",
    "grade": "8",
    "subDomain": "research",
    "label": "Trace the old stories inside the new",
    "universeRefs": [
      "u.writing.ccss.w-8-9a"
    ],
    "frameworkRefs": [
      "W.8.9a"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "8",
      "variant": 40
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.8.w.9b",
    "subject": "writing",
    "grade": "8",
    "subDomain": "research",
    "label": "Call out the irrelevant evidence in writing",
    "universeRefs": [
      "u.writing.ccss.w-8-9b"
    ],
    "frameworkRefs": [
      "W.8.9b"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "8",
      "variant": 41
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.9.w.1",
    "subject": "writing",
    "grade": "9",
    "subDomain": "opinion-argument",
    "label": "Write evidence-based arguments",
    "universeRefs": [
      "u.writing.ccss-ela.w-9-10-1"
    ],
    "frameworkRefs": [
      "W.9-10.1"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "argument",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "argument",
      "grade": "9",
      "variant": 47
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.k.l.1",
    "subject": "writing",
    "grade": "K",
    "subDomain": "sentence-construction",
    "label": "Put your words together the right way",
    "universeRefs": [
      "u.writing.ccss.l-k-1"
    ],
    "frameworkRefs": [
      "L.K.1"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "K",
      "variant": 116
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.k.l.1a",
    "subject": "writing",
    "grade": "K",
    "subDomain": "sentence-construction",
    "label": "Print many letters",
    "universeRefs": [
      "u.writing.ccss.l-k-1a"
    ],
    "frameworkRefs": [
      "L.K.1a"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "K",
      "variant": 117
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.k.l.1b",
    "subject": "writing",
    "grade": "K",
    "subDomain": "sentence-construction",
    "label": "Use everyday naming and action words",
    "universeRefs": [
      "u.writing.ccss.l-k-1b"
    ],
    "frameworkRefs": [
      "L.K.1b"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "K",
      "variant": 118
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.k.l.1c",
    "subject": "writing",
    "grade": "K",
    "subDomain": "sentence-construction",
    "label": "Make naming words mean more than one",
    "universeRefs": [
      "u.writing.ccss.l-k-1c"
    ],
    "frameworkRefs": [
      "L.K.1c"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "K",
      "variant": 119
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.k.l.1d",
    "subject": "writing",
    "grade": "K",
    "subDomain": "sentence-construction",
    "label": "Ask with question words",
    "universeRefs": [
      "u.writing.ccss.l-k-1d"
    ],
    "frameworkRefs": [
      "L.K.1d"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "K",
      "variant": 120
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.k.l.1e",
    "subject": "writing",
    "grade": "K",
    "subDomain": "sentence-construction",
    "label": "Use little position words",
    "universeRefs": [
      "u.writing.ccss.l-k-1e"
    ],
    "frameworkRefs": [
      "L.K.1e"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "K",
      "variant": 121
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.k.l.1f",
    "subject": "writing",
    "grade": "K",
    "subDomain": "sentence-construction",
    "label": "Say whole sentences and stretch them",
    "universeRefs": [
      "u.writing.ccss.l-k-1f"
    ],
    "frameworkRefs": [
      "L.K.1f"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "K",
      "variant": 122
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.k.l.2",
    "subject": "writing",
    "grade": "K",
    "subDomain": "sentence-construction",
    "label": "Use writing rules in your own work",
    "universeRefs": [
      "u.writing.ccss.l-k-2"
    ],
    "frameworkRefs": [
      "L.K.2"
    ],
    "family": "WRITE-02",
    "kind": "sound_boxes",
    "mode": "encode_cvc",
    "spec": {
      "kind": "sound_boxes",
      "family": "WRITE-02",
      "mode": "encode_cvc",
      "grade": "K"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.k.l.2a",
    "subject": "writing",
    "grade": "K",
    "subDomain": "sentence-construction",
    "label": "Start sentences with a capital",
    "universeRefs": [
      "u.writing.ccss.l-k-2a"
    ],
    "frameworkRefs": [
      "L.K.2a"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "capitalization_punctuation",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "capitalization_punctuation",
      "grade": "K",
      "variant": 123
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.k.l.2b",
    "subject": "writing",
    "grade": "K",
    "subDomain": "sentence-construction",
    "label": "Name the stop marks",
    "universeRefs": [
      "u.writing.ccss.l-k-2b"
    ],
    "frameworkRefs": [
      "L.K.2b"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "K",
      "variant": 124
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.k.l.2c",
    "subject": "writing",
    "grade": "K",
    "subDomain": "sentence-construction",
    "label": "Write the letter for a sound",
    "universeRefs": [
      "u.writing.ccss.l-k-2c"
    ],
    "frameworkRefs": [
      "L.K.2c"
    ],
    "family": "WRITE-03",
    "kind": "sentence_builder",
    "mode": "complete_sentence",
    "spec": {
      "kind": "sentence_builder",
      "family": "WRITE-03",
      "mode": "complete_sentence",
      "grade": "K",
      "variant": 125
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.k.l.2d",
    "subject": "writing",
    "grade": "K",
    "subDomain": "sentence-construction",
    "label": "Spell it the way it sounds",
    "universeRefs": [
      "u.writing.ccss.l-k-2d"
    ],
    "frameworkRefs": [
      "L.K.2d"
    ],
    "family": "WRITE-02",
    "kind": "sound_boxes",
    "mode": "encode_cvc",
    "spec": {
      "kind": "sound_boxes",
      "family": "WRITE-02",
      "mode": "encode_cvc",
      "grade": "K"
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.k.w.1",
    "subject": "writing",
    "grade": "K",
    "subDomain": "opinion-argument",
    "label": "Opinion writing: state a topic and an opinion",
    "universeRefs": [
      "u.writing.ccss.w-k-1"
    ],
    "frameworkRefs": [
      "K.W.1"
    ],
    "family": "WRITE-07",
    "kind": "writing_planner",
    "mode": "opinion",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-07",
      "mode": "opinion",
      "grade": "K",
      "variant": 48
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.k.w.2",
    "subject": "writing",
    "grade": "K",
    "subDomain": "informative",
    "label": "Teach about a topic with pictures and words",
    "universeRefs": [
      "u.writing.ccss.w-k-2"
    ],
    "frameworkRefs": [
      "W.K.2"
    ],
    "family": "WRITE-06",
    "kind": "writing_planner",
    "mode": "informational",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-06",
      "mode": "informational",
      "grade": "K",
      "variant": 47
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.k.w.3",
    "subject": "writing",
    "grade": "K",
    "subDomain": "narrative",
    "label": "Narrative writing: tell about one event",
    "universeRefs": [
      "u.writing.ccss.w-k-3"
    ],
    "frameworkRefs": [
      "K.W.3"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "K",
      "variant": 49
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.k.w.3.reaction",
    "subject": "writing",
    "grade": "K",
    "subDomain": "narrative",
    "label": "Add your reaction to a story",
    "universeRefs": [
      "u.writing.ccss.w-k-3"
    ],
    "frameworkRefs": [
      "W.K.3"
    ],
    "family": "WRITE-05",
    "kind": "writing_planner",
    "mode": "narrative",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-05",
      "mode": "narrative",
      "grade": "K",
      "variant": 50
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.k.w.5",
    "subject": "writing",
    "grade": "K",
    "subDomain": "revision",
    "label": "Make your writing stronger with help",
    "universeRefs": [
      "u.writing.ccss.w-k-5"
    ],
    "frameworkRefs": [
      "W.K.5"
    ],
    "family": "WRITE-12",
    "kind": "revision_lab",
    "mode": "add_detail",
    "spec": {
      "kind": "revision_lab",
      "family": "WRITE-12",
      "mode": "add_detail",
      "grade": "K",
      "variant": 30
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.k.w.6",
    "subject": "writing",
    "grade": "K",
    "subDomain": "revision",
    "label": "Explore digital tools for writing",
    "universeRefs": [
      "u.writing.ccss.w-k-6"
    ],
    "frameworkRefs": [
      "W.K.6"
    ],
    "family": "WRITE-11",
    "kind": "writing_planner",
    "mode": "multimodal",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-11",
      "mode": "multimodal",
      "grade": "K",
      "variant": 3
    },
    "basis": "keyword-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.k.w.7",
    "subject": "writing",
    "grade": "K",
    "subDomain": "research",
    "label": "Explore one topic together and write about it",
    "universeRefs": [
      "u.writing.ccss.w-k-7"
    ],
    "frameworkRefs": [
      "W.K.7"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "K",
      "variant": 42
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "ccss.writing.k.w.8",
    "subject": "writing",
    "grade": "K",
    "subDomain": "research",
    "label": "Answer a question with what you know or find",
    "universeRefs": [
      "u.writing.ccss.w-k-8"
    ],
    "frameworkRefs": [
      "W.K.8"
    ],
    "family": "WRITE-09",
    "kind": "writing_planner",
    "mode": "source_use",
    "spec": {
      "kind": "writing_planner",
      "family": "WRITE-09",
      "mode": "source_use",
      "grade": "K",
      "variant": 43
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "prek.ela.listen-respond",
    "subject": "reading",
    "grade": "PRE_K",
    "subDomain": "literature",
    "label": "Listen and respond",
    "universeRefs": [],
    "frameworkRefs": [
      "PK.SL.Readiness"
    ],
    "family": "READ-07",
    "kind": "text_evidence",
    "mode": "story_map",
    "spec": {
      "kind": "text_evidence",
      "family": "READ-07",
      "mode": "story_map",
      "grade": "PRE_K",
      "variant": 73,
      "genre": "literary",
      "readingMove": "what"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  },
  {
    "skillId": "prek.writing.make-a-mark",
    "subject": "writing",
    "grade": "PRE_K",
    "subDomain": "handwriting-transcription",
    "label": "Use marks to share an idea",
    "universeRefs": [],
    "frameworkRefs": [
      "PK.W.Readiness"
    ],
    "family": "WRITE-01",
    "kind": "letter_formation",
    "mode": "stroke_order",
    "spec": {
      "kind": "letter_formation",
      "family": "WRITE-01",
      "mode": "stroke_order",
      "grade": "PRE_K",
      "variant": 21,
      "letterCase": "upper"
    },
    "basis": "subdomain-rule",
    "unresolved": {
      "lessonProgram": "unresolved",
      "assessment": "unresolved-backend",
      "qualification": "unreviewed"
    }
  }
];
