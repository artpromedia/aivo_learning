import tsParser from '@typescript-eslint/parser';
import tsPlugin from '@typescript-eslint/eslint-plugin';
import react from 'eslint-plugin-react';
import hooks from 'eslint-plugin-react-hooks';

export default [
  {
    ignores: ['**/node_modules/**', 'android/**', 'ios/**', '.expo/**', 'dist/**', 'build/**', 'coverage/**', '**/generated/**'],
  },
  {
    files: ['**/*.{js,cjs,mjs,ts,tsx}'],
    languageOptions: {
      parser: tsParser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { '@typescript-eslint': tsPlugin, react, 'react-hooks': hooks },
    settings: { react: { version: 'detect' } },
    rules: {
      ...tsPlugin.configs.recommended.rules,
      ...react.configs.recommended.rules,
      ...react.configs['jsx-runtime'].rules,
      ...hooks.configs.recommended.rules,
      // TypeScript checks component props instead of runtime PropTypes.
      'react/prop-types': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', ignoreRestSiblings: true }],
      // Metro resolves static assets at build time; these cannot be ESM imports.
      '@typescript-eslint/no-require-imports': ['error', { allow: ['\\.(png|jpg|jpeg|gif|webp|mp3|wav|ttf|woff2)$'] }],
    },
  },
  {
    // Jest factories are hoisted and load mocks lazily; Expo tooling uses CommonJS.
    files: ['**/__tests__/**', '**/*.test.{ts,tsx}', 'jest.setup.ts', '*.config.{js,cjs}', 'plugins/*.js'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  {
    // Guarded native loads preserve Expo Go/web fallback paths when a module is absent.
    files: ['src/buildInfo.ts', 'src/crashReport.ts', 'src/push.ts', 'src/components/RestartPrompt.tsx', 'src/components/homeworkJourney.tsx', 'src/focus/FocusDeviceAgentProvider.tsx', 'src/lib/reportFile.ts', 'src/lib/iap.ios.ts', 'src/lib/googlePlayBilling.android.ts'],
    rules: {
      '@typescript-eslint/no-require-imports': ['error', { allow: ['^(expo-application|expo-updates|expo-file-system(/legacy)?|expo-sharing|expo-audio|react-native-iap|expo-notifications)$'] }],
    },
  },
  {
    // RT-35: a literal arrow does not mirror in right-to-left locales, so in Arabic a "back" arrow points
    // forward. Controls name the meaning with DirArrow / useArrow (src/components/DirArrow.tsx) instead.
    // Lesson-content renderers are exempt: their arrows are notation (code, equations, target-language
    // text, data flows) whose direction follows the content's script, and need a per-domain review.
    files: ['App.tsx', 'src/**/*.tsx'],
    ignores: [
      '**/__tests__/**', '**/*.test.tsx', 'src/components/DirArrow.tsx',
      'src/components/teaching/domains/**', 'src/components/stage/band/**', 'src/components/stage/literacy/**',
      'src/components/lessonShellWholeLearner*.tsx', 'src/components/MathSceneViewNative.tsx',
    ],
    rules: {
      'no-restricted-syntax': ['error',
        { selector: 'JSXText[value=/[\u2190\u2192\u2039\u203A]/]', message: 'RT-35: use <DirArrow dir="back|forward" /> so the arrow mirrors in RTL.' },
        { selector: 'JSXElement Literal[value=/[\u2190\u2192\u2039\u203A]/]', message: 'RT-35: use useArrow() so the arrow mirrors in RTL.' },
        { selector: 'JSXElement TemplateElement[value.raw=/[\u2190\u2192\u2039\u203A]/]', message: 'RT-35: use useArrow() so the arrow mirrors in RTL.' },
      ],
    },
  },
];
