# P7 dependency decisions

No dependencies were added, and no package/lockfile edits are part of P7.

A map SDK (for example Leaflet/MapLibre) was considered unnecessary for bounded synthetic row-major grids: it adds tiles, network/service configuration, gestures and a substantial accessibility surface without supplying the answer contract. Existing CSS/React Native primitives supply compass, key, square cells, text alternative and discrete zoom.

A code editor library (for example Monaco/CodeMirror) was not introduced: P7 uses a small bounded Pixel language, not a general IDE. The existing textarea/native TextInput, a line gutter, tokenized web monospace font and visible-test table keep keyboard/SR entry and server evaluation separate. Native uses platform text input and a native-text gutter; device IME/monospace-font parity needs real-device verification.

Existing P1a kit controls, the content-pack parser/interpreter and React/React Native are reused. Native map pattern equivalents use glyphs and labelled values rather than new rendering/texture dependencies. No OCR, handwriting, microphone, eye-tracking or camera library was added.
