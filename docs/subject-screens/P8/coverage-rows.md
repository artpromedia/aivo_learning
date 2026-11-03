# P8 coverage-matrix changes

139 existing rows updated in `docs/subject-screens/coverage-matrix.csv`.
Row numbers below are one-based CSV lines, including the header. Only
Harmony/Compass/Vigor/Cadence/Muse rows change. Existing framework codes,
skill-graph counts, subject labels and band spans are unchanged; existing
implementations and pattern IDs are preserved.

New P-WHOLE IDs match content-pack/whole-learner-coverage.ts and pattern-library.md.
P8 entries now have domain-task status and real web/native dispatcher paths,
with rule, exemplar, web and native tests. This describes implemented frontend
controls, NOT complete authored curriculum, server-scoring readiness, device/
screen-reader certification or blanket standards alignment. Each row uses only
the schema's declared exemplar bands. CAD-BEAT's existing ID records its
register-aware visual/haptic enhancement without inventing a new schema.

| CSV line | Subject / tutor | Sub-domain | Band | P8 schemas |
| --- | --- | --- | --- | --- |
| 260 | Social-emotional learning / Harmony | Self-awareness | Pre-K to 2 | HAR-CHECK@v1 |
| 261 | Social-emotional learning / Harmony | Self-awareness | 3 to 5 | HAR-CHECK@v1 |
| 262 | Social-emotional learning / Harmony | Self-awareness | 6 to 8 | HAR-CHECK@v1 |
| 263 | Social-emotional learning / Harmony | Self-awareness | 9 to 12 | HAR-CHECK@v1 |
| 264 | Social-emotional learning / Harmony | Self-management | Pre-K to 2 | HAR-CALM@v1 |
| 265 | Social-emotional learning / Harmony | Self-management | 3 to 5 | HAR-CALM@v1 |
| 266 | Social-emotional learning / Harmony | Self-management | 6 to 8 | HAR-CALM@v1 |
| 267 | Social-emotional learning / Harmony | Self-management | 9 to 12 | HAR-CALM@v1, HAR-GOAL@v1 |
| 268 | Social-emotional learning / Harmony | Social awareness | Pre-K to 2 | HAR-SCEN@v1 |
| 269 | Social-emotional learning / Harmony | Social awareness | 3 to 5 | HAR-SCEN@v1 |
| 270 | Social-emotional learning / Harmony | Social awareness | 6 to 8 | HAR-SCEN@v1 |
| 271 | Social-emotional learning / Harmony | Social awareness | 9 to 12 | HAR-SCEN@v1 |
| 272 | Social-emotional learning / Harmony | Relationship skills | Pre-K to 2 | HAR-SCEN@v1 |
| 273 | Social-emotional learning / Harmony | Relationship skills | 3 to 5 | HAR-SCEN@v1 |
| 274 | Social-emotional learning / Harmony | Relationship skills | 6 to 8 | HAR-SCEN@v1 |
| 275 | Social-emotional learning / Harmony | Relationship skills | 9 to 12 | HAR-SCEN@v1 |
| 276 | Social-emotional learning / Harmony | Responsible decision-making | Pre-K to 2 | HAR-SCEN@v1 |
| 277 | Social-emotional learning / Harmony | Responsible decision-making | 3 to 5 | HAR-SCEN@v1 |
| 278 | Social-emotional learning / Harmony | Responsible decision-making | 6 to 8 | HAR-SCEN@v1 |
| 279 | Social-emotional learning / Harmony | Responsible decision-making | 9 to 12 | HAR-SCEN@v1 |
| 280 | Executive function / Compass | Planning | Pre-K to 2 | COMP-PLAN@v1 |
| 281 | Executive function / Compass | Planning | 3 to 5 | COMP-PLAN@v1 |
| 282 | Executive function / Compass | Planning | 6 to 8 | COMP-PLAN@v1 |
| 283 | Executive function / Compass | Planning | 9 to 12 | COMP-PLAN@v1 |
| 284 | Executive function / Compass | Task initiation | Pre-K to 2 | COMP-ROUT@v1 |
| 285 | Executive function / Compass | Task initiation | 3 to 5 | COMP-ROUT@v1 |
| 286 | Executive function / Compass | Task initiation | 6 to 8 | COMP-ROUT@v1 |
| 287 | Executive function / Compass | Task initiation | 9 to 12 | COMP-ROUT@v1 |
| 288 | Executive function / Compass | Working memory | Pre-K to 2 | COMP-ROUT@v1 |
| 289 | Executive function / Compass | Working memory | 3 to 5 | COMP-ROUT@v1 |
| 290 | Executive function / Compass | Working memory | 6 to 8 | COMP-ROUT@v1 |
| 291 | Executive function / Compass | Working memory | 9 to 12 | COMP-ROUT@v1 |
| 292 | Executive function / Compass | Time awareness | Pre-K to 2 | COMP-TIME@v1 |
| 293 | Executive function / Compass | Time awareness | 3 to 5 | COMP-TIME@v1 |
| 294 | Executive function / Compass | Time awareness | 6 to 8 | COMP-TIME@v1 |
| 295 | Executive function / Compass | Time awareness | 9 to 12 | COMP-TIME@v1 |
| 296 | Executive function / Compass | Organization | Pre-K to 2 | COMP-PLAN@v1, COMP-SORT@v1 |
| 297 | Executive function / Compass | Organization | 3 to 5 | COMP-PLAN@v1, COMP-SORT@v1 |
| 298 | Executive function / Compass | Organization | 6 to 8 | COMP-PLAN@v1, COMP-SORT@v1 |
| 299 | Executive function / Compass | Organization | 9 to 12 | COMP-PLAN@v1, COMP-SORT@v1 |
| 304 | Executive function / Compass | Flexible thinking | Pre-K to 2 | COMP-SAFE@v1 |
| 305 | Executive function / Compass | Flexible thinking | 3 to 5 | COMP-SAFE@v1 |
| 306 | Executive function / Compass | Flexible thinking | 6 to 8 | COMP-SAFE@v1 |
| 307 | Executive function / Compass | Flexible thinking | 9 to 12 | COMP-SAFE@v1 |
| 312 | Life skills / Compass | Daily living | Pre-K to 2 | COMP-ROUT@v1 |
| 313 | Life skills / Compass | Daily living | 3 to 5 | COMP-ROUT@v1 |
| 314 | Life skills / Compass | Daily living | 6 to 8 | COMP-ROUT@v1 |
| 315 | Life skills / Compass | Daily living | 9 to 12 | COMP-ROUT@v1 |
| 316 | Life skills / Compass | Money | Pre-K to 2 | COMP-PLAN@v1, COMP-CHANGE@v1 |
| 317 | Life skills / Compass | Money | 3 to 5 | COMP-PLAN@v1, COMP-CHANGE@v1 |
| 318 | Life skills / Compass | Money | 6 to 8 | COMP-PLAN@v1, COMP-CHANGE@v1 |
| 319 | Life skills / Compass | Money | 9 to 12 | COMP-PLAN@v1, COMP-CHANGE@v1 |
| 320 | Life skills / Compass | Community access | Pre-K to 2 | COMP-SAFE@v1 |
| 321 | Life skills / Compass | Community access | 3 to 5 | COMP-SAFE@v1 |
| 322 | Life skills / Compass | Community access | 6 to 8 | COMP-SAFE@v1 |
| 323 | Life skills / Compass | Community access | 9 to 12 | COMP-SAFE@v1 |
| 324 | Life skills / Compass | Safety | Pre-K to 2 | COMP-SAFE@v1 |
| 325 | Life skills / Compass | Safety | 3 to 5 | COMP-SAFE@v1 |
| 326 | Life skills / Compass | Safety | 6 to 8 | COMP-SAFE@v1 |
| 327 | Life skills / Compass | Safety | 9 to 12 | COMP-SAFE@v1 |
| 328 | Life skills / Compass | Vocational skills | Pre-K to 2 | COMP-SAFE@v1 |
| 329 | Life skills / Compass | Vocational skills | 3 to 5 | COMP-SAFE@v1 |
| 330 | Life skills / Compass | Vocational skills | 6 to 8 | COMP-SAFE@v1 |
| 331 | Life skills / Compass | Vocational skills | 9 to 12 | COMP-SAFE@v1 |
| 336 | Life skills / Compass | Digital life | Pre-K to 2 | COMP-SAFE@v1 |
| 337 | Life skills / Compass | Digital life | 3 to 5 | COMP-SAFE@v1 |
| 338 | Life skills / Compass | Digital life | 6 to 8 | COMP-SAFE@v1 |
| 339 | Life skills / Compass | Digital life | 9 to 12 | COMP-SAFE@v1 |
| 340 | Life skills / Compass | Transition (ages 18 to 21) | Pre-K to 2 | COMP-SAFE@v1 |
| 341 | Life skills / Compass | Transition (ages 18 to 21) | 3 to 5 | COMP-SAFE@v1 |
| 342 | Life skills / Compass | Transition (ages 18 to 21) | 6 to 8 | COMP-SAFE@v1 |
| 343 | Life skills / Compass | Transition (ages 18 to 21) | 9 to 12 | COMP-SAFE@v1 |
| 344 | PE and health / Vigor | Motor skills | Pre-K to 2 | VIG-MOVE@v1 |
| 345 | PE and health / Vigor | Motor skills | 3 to 5 | VIG-MOVE@v1 |
| 346 | PE and health / Vigor | Motor skills | 6 to 8 | VIG-MOVE@v1 |
| 347 | PE and health / Vigor | Motor skills | 9 to 12 | VIG-MOVE@v1 |
| 348 | PE and health / Vigor | Movement concepts | Pre-K to 2 | VIG-MOVE@v1, VIG-BODY@v1 |
| 349 | PE and health / Vigor | Movement concepts | 3 to 5 | VIG-MOVE@v1, VIG-BODY@v1 |
| 350 | PE and health / Vigor | Movement concepts | 6 to 8 | VIG-MOVE@v1 |
| 351 | PE and health / Vigor | Movement concepts | 9 to 12 | VIG-MOVE@v1 |
| 354 | PE and health / Vigor | Fitness | 6 to 8 | VIG-PLAN@v1, VIG-FEEL@v1 |
| 355 | PE and health / Vigor | Fitness | 9 to 12 | VIG-PLAN@v1, VIG-FEEL@v1 |
| 356 | PE and health / Vigor | Personal and social responsibility | Pre-K to 2 | VIG-MOVE@v1 |
| 357 | PE and health / Vigor | Personal and social responsibility | 3 to 5 | VIG-MOVE@v1 |
| 358 | PE and health / Vigor | Personal and social responsibility | 6 to 8 | VIG-MOVE@v1 |
| 359 | PE and health / Vigor | Personal and social responsibility | 9 to 12 | VIG-MOVE@v1 |
| 360 | PE and health / Vigor | Nutrition | Pre-K to 2 | VIG-SORT@v1 |
| 361 | PE and health / Vigor | Nutrition | 3 to 5 | VIG-SORT@v1 |
| 362 | PE and health / Vigor | Nutrition | 6 to 8 | VIG-PLAN@v1 |
| 363 | PE and health / Vigor | Nutrition | 9 to 12 | VIG-PLAN@v1, VIG-LIT@v1 |
| 364 | PE and health / Vigor | Safety | Pre-K to 2 | VIG-SORT@v1 |
| 365 | PE and health / Vigor | Safety | 3 to 5 | VIG-SORT@v1 |
| 370 | PE and health / Vigor | Mental and emotional health | 6 to 8 | VIG-FEEL@v1 |
| 371 | PE and health / Vigor | Mental and emotional health | 9 to 12 | VIG-FEEL@v1, VIG-LIT@v1 |
| 372 | Music / Cadence | Rhythm and meter | Pre-K to 2 | CAD-BEAT@v1 |
| 373 | Music / Cadence | Rhythm and meter | 3 to 5 | CAD-BEAT@v1 |
| 374 | Music / Cadence | Rhythm and meter | 6 to 8 | CAD-STAFF@v1, CAD-BEAT@v1 |
| 375 | Music / Cadence | Rhythm and meter | 9 to 12 | CAD-STAFF@v1, CAD-BEAT@v1 |
| 376 | Music / Cadence | Pitch and melody | Pre-K to 2 | CAD-SORT@v1 |
| 377 | Music / Cadence | Pitch and melody | 3 to 5 | CAD-SORT@v1 |
| 378 | Music / Cadence | Pitch and melody | 6 to 8 | CAD-STAFF@v1 |
| 379 | Music / Cadence | Pitch and melody | 9 to 12 | CAD-STAFF@v1 |
| 383 | Music / Cadence | Harmony | 9 to 12 | CAD-CHORD@v1 |
| 384 | Music / Cadence | Dynamics and expression | Pre-K to 2 | CAD-SORT@v1 |
| 385 | Music / Cadence | Dynamics and expression | 3 to 5 | CAD-SORT@v1 |
| 390 | Music / Cadence | Notation | 6 to 8 | CAD-STAFF@v1 |
| 391 | Music / Cadence | Notation | 9 to 12 | CAD-STAFF@v1 |
| 392 | Music / Cadence | Listening | Pre-K to 2 | CAD-SORT@v1 |
| 393 | Music / Cadence | Listening | 3 to 5 | CAD-SORT@v1 |
| 394 | Music / Cadence | Listening | 6 to 8 | CAD-LISTEN@v1 |
| 395 | Music / Cadence | Listening | 9 to 12 | CAD-LISTEN@v1 |
| 398 | Music / Cadence | Composition | 6 to 8 | CAD-STAFF@v1 |
| 399 | Music / Cadence | Composition | 9 to 12 | CAD-STAFF@v1, CAD-CHORD@v1 |
| 404 | Art / Muse | Elements and principles | Pre-K to 2 | MUSE-STUDIO@v1 |
| 405 | Art / Muse | Elements and principles | 3 to 5 | MUSE-STUDIO@v1 |
| 406 | Art / Muse | Elements and principles | 6 to 8 | MUSE-STUDIO@v1 |
| 407 | Art / Muse | Elements and principles | 9 to 12 | MUSE-STUDIO@v1 |
| 408 | Art / Muse | Media and making | Pre-K to 2 | MUSE-STUDIO@v1 |
| 409 | Art / Muse | Media and making | 3 to 5 | MUSE-STUDIO@v1 |
| 410 | Art / Muse | Media and making | 6 to 8 | MUSE-STUDIO@v1 |
| 411 | Art / Muse | Media and making | 9 to 12 | MUSE-STUDIO@v1 |
| 412 | Art / Muse | Color | Pre-K to 2 | MUSE-COLOR@v1 |
| 413 | Art / Muse | Color | 3 to 5 | MUSE-COLOR@v1 |
| 414 | Art / Muse | Color | 6 to 8 | MUSE-COLOR@v1 |
| 415 | Art / Muse | Color | 9 to 12 | MUSE-COLOR@v1 |
| 416 | Art / Muse | Composition | Pre-K to 2 | MUSE-STUDIO@v1 |
| 417 | Art / Muse | Composition | 3 to 5 | MUSE-STUDIO@v1 |
| 418 | Art / Muse | Composition | 6 to 8 | MUSE-STUDIO@v1 |
| 419 | Art / Muse | Composition | 9 to 12 | MUSE-STUDIO@v1 |
| 422 | Art / Muse | Art history and culture | 6 to 8 | MUSE-CRIT@v1 |
| 423 | Art / Muse | Art history and culture | 9 to 12 | MUSE-CRIT@v1 |
| 426 | Art / Muse | Critique | 6 to 8 | MUSE-CRIT@v1 |
| 427 | Art / Muse | Critique | 9 to 12 | MUSE-CRIT@v1 |
| 430 | Art / Muse | Portfolio | 6 to 8 | MUSE-CRIT@v1 |
| 431 | Art / Muse | Portfolio | 9 to 12 | MUSE-CRIT@v1 |
| 443 | Art / Muse | Creative process | All registers | MUSE-STUDIO@v1 |
| 448 | Music / Cadence | Rhythm and beat | All registers | CAD-BEAT@v1 |
| 457 | Life skills / Compass | Everyday sequencing | All registers | COMP-ROUT@v1 |
| 458 | Wellbeing / Harmony | Feelings and self-identification | All registers | HAR-CHECK@v1 |

## Rows deliberately not claimed

Compass self-monitoring/self-advocacy and untagged aggregate rows have no
matching Compass P8 exemplar definition, so remain unchanged. Blanket NCAS
process aggregates are not inferred from generic create/respond activities.
Lower-band harmony/notation/history critique and other out-of-band families
are not marked implemented by analogy. Existing band-blind legacy tasks are
not recertified by a P8 addition; register-aware applies to P8 only.
See skill-gaps.md for broad existing skill anchors and outstanding content work.

No new platform-exception row was added: native staff beat/pitch controls and
the art grid retain capability, with description-only art on both platforms.
