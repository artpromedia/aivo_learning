# 15 · Phone / tablet / landscape adaptations (deliverable 8, consolidated)

| Surface | Phone (portrait) | Tablet | Landscape phone |
|---|---|---|---|
| Learner detail (1c) | horizontal chip tabs (wrapping), stacked content | tabs become a left rail; edit = 560px sheet | two-pane: tabs left, content right |
| Edit learner (1c) | full-screen form | 560px modal sheet over detail | full-screen form |
| Homework session (1d) | stacked capture grid (2×2, ≥48px) | capture rail beside instructions + attachment preview pane | instructions left, capture right |
| Quiz take (1e) | one question per viewport, sticky progress | 680px centered column (mirrors web) | 680px centered column |
| Teacher quiz workspace (1f) | list → detail stacked screens; question editor full-screen; reorder via ▲▼ | master-detail split (250px list + editor), drag reorder, bottom-sheet editors | same as tablet split when width allows, else stacked |
| Grade entry (1g) | score cards with − / + steppers, Save all bar | grid with keyboard Enter/↓ traversal (PE-06) | grid if ≥900px, else cards |
| Curriculum editor (1h) | unit cards + full-screen unit editor; conflicts as stepper | structured editor + source-doc viewer side-by-side; conflicts side-by-side (PE-03) | tablet layout when width allows |
| Resource detail (1i) | single column, progress bar top | 680px reading column + related rail | reading column |
| Reports (1j) | filter chips (wrapping) + report cards | table + preview pane | table |
| Onboarding (1k) | full-screen steps, stepper header | centered 640px card per step | centered card |
| Recovery cards (1b) | full-screen card | centered 480px card | centered card |

Global rules: breakpoints follow the app shell's existing tablet flag; dynamic type to 200% forces grid→card fallbacks; all sheets are bottom sheets on phone, centered modals on tablet; rotation preserves state (no remount of in-progress forms).
