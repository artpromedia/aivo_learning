# P4 pattern cards

Shared contract for every card: **lesson phases:** engage, explore, explain, elaborate, evaluate. **States:** ready, stepped, edited, checked, correct/try-again, unavailable. **Functioning levels:** STANDARD, SUPPORTED, LOW_VERBAL, NON_VERBAL, PRE_SYMBOLIC; retain the same science objective, reduce choices and language only. **Response modes:** keyboard, touch, switch-compatible native controls; alternatives are select controls and number/text inputs (no drag-only scoring). **Scoring:** server-derived deterministic values from validated `bandConfig`. **SR model:** live-region summary of derived state plus a text alternative for any graphic. **Registers:** prek2 uses one-step concrete language; g35 uses labeled quantities; g68 uses variables and relationships; g912 adds constraints/precision where applicable.

## P-LAB — Fair-test lab
- **Purpose / subject / sub-domain:** distinguish fair tests; Spark, practices.
- **Bands:** prek2, g35, g68.
- **Phases / states / levels / response modes / scoring / SR / registers:** shared contract above.
- **Answer contract:** trials must change only the declared test variable; derive `fair` and the selected claim from the config. No-data is unavailable, not incorrect.

## P-PARTICLE — Particle model
- **Purpose / subject / sub-domain:** connect temperature to particle motion/state; Spark, physical.
- **Bands:** prek2, g35, g68.
- **Phases / states / levels / response modes / scoring / SR / registers:** shared contract above.
- **Answer contract:** validated temperature and particle settings derive the state; no client-supplied result is trusted.

## P-ATOMS — Atom balance
- **Purpose / subject / sub-domain:** conserve atom counts in a reaction; Spark, physical.
- **Bands:** g35, g68.
- **Phases / states / levels / response modes / scoring / SR / registers:** shared contract above.
- **Answer contract:** coefficients derive balanced element counts and total atoms on each side.

## P-FORCE — Force model
- **Purpose / subject / sub-domain:** reason about net force and motion; Spark, physical.
- **Bands:** prek2, g35, g68.
- **Phases / states / levels / response modes / scoring / SR / registers:** shared contract above.
- **Answer contract:** signed net force is right minus left; derive direction, balance, and acceleration rounded to two decimals.

## P-WAVE — Wave model
- **Purpose / subject / sub-domain:** vary amplitude and wavelength; Spark, physical.
- **Bands:** g35, g68.
- **Phases / states / levels / response modes / scoring / SR / registers:** shared contract above.
- **Answer contract:** derive amplitude and wavelength from validated config.

## P-CIRCUIT — Circuit builder
- **Purpose / subject / sub-domain:** trace a complete circuit; Forge, circuits/systems.
- **Bands:** prek2, g35, g68, g912.
- **Phases / states / levels / response modes / scoring / SR / registers:** shared contract above.
- **Answer contract:** derive continuity, independently lit parallel branches, and sound from validated connections.

## P-DIAGRAM — Link diagram
- **Purpose / subject / sub-domain:** model relationships with links; Spark and Forge, practices/systems.
- **Bands:** prek2, g35, g68, g912.
- **Phases / states / levels / response modes / scoring / SR / registers:** shared contract above.
- **Answer contract:** derive one correctness flag per drawn link and a correct-link count.

## P-LABEL — Label diagram
- **Purpose / subject / sub-domain:** identify parts of a model; Spark, life/physical.
- **Bands:** prek2, g35, g68.
- **Phases / states / levels / response modes / scoring / SR / registers:** shared contract above.
- **Answer contract:** derive each part's selected label index.

## P-DESIGN — Design loop
- **Purpose / subject / sub-domain:** compare solutions against criteria and constraints; Forge, defining/developing/testing.
- **Bands:** prek2, g35, g68, g912.
- **Phases / states / levels / response modes / scoring / SR / registers:** shared contract above.
- **Answer contract:** derive metrics, criteria, constraints, test outcomes, improvement, and best feasible option; at most 256 combinations.

## P-LEVER — Lever model
- **Purpose / subject / sub-domain:** compare force and distance about a pivot; Forge, simple machines.
- **Bands:** g35, g68, g912.
- **Phases / states / levels / response modes / scoring / SR / registers:** shared contract above.
- **Answer contract:** derive signed torque and balance from positions and weights.

## P-SKY — Orbit model
- **Purpose / subject / sub-domain:** model moon phases, seasons, and eclipses; Spark, earth-space.
- **Bands:** prek2, g35, g68.
- **Phases / states / levels / response modes / scoring / SR / registers:** shared contract above.
- **Answer contract:** derive phase/event state from the validated orbital position.

## P-PUNNETT — Inheritance grid
- **Purpose / subject / sub-domain:** compare possible offspring genotypes; Spark, life.
- **Bands:** g35, g68.
- **Phases / states / levels / response modes / scoring / SR / registers:** shared contract above.
- **Answer contract:** normalize offspring genotypes and derive equality and dominant count.

## P-OBSERVE — Observation model
- **Purpose / subject / sub-domain:** label observable model parts; Spark, practices.
- **Bands:** prek2, g35, g68.
- **Phases / states / levels / response modes / scoring / SR / registers:** shared contract above.
- **Answer contract:** derive part-label indices. Zoom is a validated setting, not a scored output.
