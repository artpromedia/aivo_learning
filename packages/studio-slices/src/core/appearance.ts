import type { Grade } from './types';

type Appearance = {
  accent: string;
  tint: string;
  materials: string;
  work: string;
  path: string;
};
const appearanceBySubject = new Map<string, Appearance>([
  [
    'math',
    {
      accent: '#56368d',
      tint: '#eee8fa',
      materials: 'Model materials',
      work: 'My math work',
      path: 'M5 7h7m-3.5-3.5v7M14 17h7m-7 3h7M4 20 20 4',
    },
  ],
  [
    'reading',
    {
      accent: '#794832',
      tint: '#f7eadd',
      materials: 'Reading material',
      work: 'My reading notes',
      path: 'M2 5c4-1 7 0 10 2 3-2 6-3 10-2v14c-3-1-6 0-10 2-3-2-6-3-10-2zM12 7v14',
    },
  ],
  [
    'writing',
    {
      accent: '#89542f',
      tint: '#f9eddb',
      materials: 'Writing material',
      work: 'My draft',
      path: 'm4 20 1-5L17 3l4 4L9 19zM14 6l4 4',
    },
  ],
  [
    'science',
    {
      accent: '#29624c',
      tint: '#e6f1e7',
      materials: 'Investigation materials',
      work: 'My investigation',
      path: 'M9 3h6m-5 0v7l-6 9a1 1 0 0 0 1 2h14a1 1 0 0 0 1-2l-6-9V3M7 15h10',
    },
  ],
  [
    'social-studies',
    {
      accent: '#63503d',
      tint: '#f0eae0',
      materials: 'Source collection',
      work: 'My source notes',
      path: 'M3 8l9-5 9 5v2H3zM5 11v8m5-8v8m4-8v8m5-8v8M3 21h18',
    },
  ],
  [
    'coding',
    {
      accent: '#315d72',
      tint: '#e5eff4',
      materials: 'Program materials',
      work: 'My test bench',
      path: 'm8 7-5 5 5 5m8-10 5 5-5 5m-3-13-3 16',
    },
  ],
  [
    'speech',
    {
      accent: '#744473',
      tint: '#f2e8f3',
      materials: 'Communication setup',
      work: 'My message',
      path: 'M3 4h18v12H9l-6 5zM7 10h1m3 0h1m3 0h1',
    },
  ],
  [
    'social',
    {
      accent: '#84485b',
      tint: '#f7e9ee',
      materials: 'Practice situation',
      work: 'My choices',
      path: 'M12 20 4 12a5 5 0 0 1 8-6 5 5 0 0 1 8 6z',
    },
  ],
  [
    'geography',
    {
      accent: '#286354',
      tint: '#e3f1e9',
      materials: 'Map information',
      work: 'My map work',
      path: 'm2 6 7-3 6 3 7-3v15l-7 3-6-3-7 3zM9 3v15m6-12v15',
    },
  ],
  [
    'music',
    {
      accent: '#6c4788',
      tint: '#f1e9f6',
      materials: 'Score and sound',
      work: 'My music work',
      path: 'M9 16V5l11-2v12M9 9l11-2M9 16c0 4-6 5-6 2 0-3 6-4 6-2m11 0c0 4-6 5-6 2 0-3 6-4 6-2',
    },
  ],
  [
    'physical-education',
    {
      accent: '#8a502f',
      tint: '#faecde',
      materials: 'Movement setup',
      work: 'My activity record',
      path: 'M13 5a2 2 0 1 0 0-.1M4 12l5-1 3-4 4 4 5 1m-11 1 4 4 2 4m-4-12-3 8-5 3',
    },
  ],
  [
    'world-languages',
    {
      accent: '#46658a',
      tint: '#e8eff7',
      materials: 'Language materials',
      work: 'My language work',
      path: 'M12 2a10 10 0 1 0 .1 0M2 12h20M12 2c-5 5-5 15 0 20 5-5 5-15 0-20',
    },
  ],
  [
    'engineering',
    {
      accent: '#71552e',
      tint: '#f7efd7',
      materials: 'Design brief',
      work: 'My design',
      path: 'M2 18h20M3 18l4-9 5 9 5-9 4 9M3 16v5m18-5v5M6 9h12',
    },
  ],
  [
    'executive-function',
    {
      accent: '#57613a',
      tint: '#edf1df',
      materials: 'Plan and constraints',
      work: 'My plan',
      path: 'M8 4h11v17H4V4h4m0-1h6v4H8zM7 12l1 1 2-3m2 2h4m-9 5h9',
    },
  ],
  [
    'life',
    {
      accent: '#78573c',
      tint: '#f6eddf',
      materials: 'Everyday materials',
      work: 'My next steps',
      path: 'M3 8h18v13H3zM8 8V5l1-2h6l1 2v3M3 13h18m-11 0v2h4v-2',
    },
  ],
  [
    'art',
    {
      accent: '#884659',
      tint: '#f8e9ec',
      materials: 'Studio materials',
      work: 'My studio work',
      path: 'M12 2c-5 0-10 4-10 10s5 10 10 10c3 0 1-4 4-5 2-1 6 0 6-6S17 2 12 2zM7 9h.1m5-3h.1m5 3h.1m1 4h.1',
    },
  ],
]);
const defaultAppearance: Appearance = {
  accent: '#365c50',
  tint: '#e8f0e8',
  materials: 'Activity materials',
  work: 'My work',
  path: 'M4 4h16v16H4zM8 9h8m-8 5h5',
};

export function studioAppearance(slug: string): Appearance {
  return appearanceBySubject.get(slug) ?? defaultAppearance;
}

export function gradeLabel(grade: Grade): string {
  if (grade === 'K') return 'Kindergarten';
  if (grade === 'Pre-K') return 'Pre-K';
  return 'Grade ' + grade;
}
