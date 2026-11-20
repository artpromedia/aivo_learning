/**
 * Wave 4 authored skill lessons — High School Geometry (43 skills).
 *
 * Compiled together with `math-hs-stats.mjs` into
 * `math-g9-geometry-stats-lessons-fall-2026.ts` by
 * `scripts/curriculum/k12-9-wave4-lesson-packs.mjs`.
 */
export const lessons = {
  // =========================================================================
  // CIRCLES (5 skills)
  // =========================================================================

  "ccss.math.hsg.c.a.1": {
    materials:
      "transparent concentric-circle overlays, coordinate grid boards, compasses, and dilation-scale reference cards",
    teach:
      "Every circle is determined solely by its center and its positive radius, which makes all circles mutually similar. To map circle C1 centered at (2, -3) with radius 4 onto circle C2 centered at (-5, 6) with radius 10, first translate C1 by the vector <-7, 9> so its center coincides with (-5, 6). Next, dilate the translated circle about its new center (-5, 6) by the scale factor k = 10 / 4 = 5/2. Because every point on the translated circle sits at distance 4 from (-5, 6), scaling all radial distances by 5/2 carries every point to distance (5/2) × 4 = 10, matching C2 exactly.",
    guided: {
      prompt:
        "Circle A has center (1, 4) and radius 3, while Circle B has center (6, -2) and radius 12. Which translation and dilation centered at (6, -2) map Circle A onto Circle B?",
      choices: [
        "Translate by <5, -6>, then dilate by scale factor 4",
        "Translate by <-5, 6>, then dilate by scale factor 4",
        "Translate by <5, -6>, then dilate by scale factor 9",
      ],
      correct: 0,
      hint: "Subtract the old center coordinates from the new center coordinates for the translation, then divide the target radius by the starting radius.",
    },
    practice: {
      prompt:
        "Circle P is centered at (-4, 2) with diameter 14, and Circle Q is centered at (3, -5) with radius 21. What similarity sequence carries Circle P onto Circle Q?",
      choices: [
        "Translate by (x + 7, y - 7), then dilate about (3, -5) by k = 3/2",
        "Translate by (x + 7, y - 7), then dilate about (3, -5) by k = 3",
        "Translate by (x - 7, y + 7), then dilate about (-4, 2) by k = 3",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each circle-mapping specification on the left to the exact translation vector or dilation scale factor it requires.",
      pairs: [
        ["Move center from (0, 5) to (-3, 1)", "Translation <-3, -4>"],
        ["Scale a circle of radius 8 to radius 2", "Dilation factor k = 1/4"],
        ["Scale a circle of diameter 10 to radius 15", "Dilation factor k = 3"],
        ["Scale circumference 6π to circumference 9π", "Dilation factor k = 3/2"],
      ],
    },
    check: {
      prompt:
        "Why does the two-step sequence of center translation followed by radius scaling prove similarity for any two circles O1(r1) and O2(r2)?",
      choices: [
        "All circles enclose areas that are integer multiples of π times their radii",
        "Translating aligns two arbitrary diameters so both circles become congruent immediately",
        "Aligning centers and dilating by r2 / r1 maps every point at distance r1 to distance r2",
      ],
      correct: 2,
    },
    reteach:
      "Think of a circle as the set of all points equally distant from one anchor point. Unlike rectangles, whose length-to-width ratios can differ, a circle has only one linear dimension: its radius. First slide the entire circle so its center lands directly on the destination center; this rigid motion keeps the radius unchanged. Then expand or shrink radially from that shared center by the ratio (new radius) / (old radius), which always converts one radius into the other without distorting the circular shape.",
    transfer: {
      setting: "In an optical lens laboratory",
      prompt:
        "A technician models a circular glass blank centered at (8, 12) mm with radius 15 mm that must be scaled to match an aperture centered at (2, 4) mm with radius 6 mm. Which transformation sequence maps the blank onto the aperture?",
      choices: [
        "Translate <-6, -8> mm, then dilate about (2, 4) by k = 2/5",
        "Translate <6, 8> mm, then dilate about (2, 4) by k = 5/2",
        "Translate <-6, -8> mm, then dilate about (2, 4) by k = 3/5",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Circle M satisfies (x + 2)^2 + (y - 7)^2 = 16 and Circle N satisfies (x - 5)^2 + (y + 1)^2 = 100. Determine the translation and scale factor centered at N that map Circle M onto Circle N.",
      choices: [
        "Translate <7, -8>, then dilate by k = 25/4",
        "Translate <7, -8>, then dilate by k = 5/2",
        "Translate <-7, 8>, then dilate by k = 2/5",
      ],
      correct: 1,
      rubric: {
        what: "proving similarity between circles by specifying exact center translations and radius scale factors",
        notYet:
          "Uses the squared radius or diameter without converting to radius, or reverses the direction of the center-to-center translation.",
        partly:
          "Identifies either the exact center translation vector or the positive radius ratio k = r2 / r1, while leaving one parameter inconsistent.",
        yes: "Extracts centers and radii accurately and specifies a valid translation-then-dilation sequence proving similarity between circles.",
      },
    },
  },

  "ccss.math.hsg.c.a.2": {
    materials:
      "circular geoboards, clear arc-degree protractors, chord-and-radius diagrams, and right-triangle reference strips",
    teach:
      "Inside any circle, angles and segments obey tight geometric relationships anchored at the center. A central angle equals the degree measure of its intercepted arc, while an inscribed angle equals half its intercepted arc—so an angle inscribed in a 180° semicircle is always a 90° right angle. Furthermore, a radius drawn to a point of tangency is perpendicular to the tangent line, and a radius perpendicular to a chord bisects that chord. For example, if a chord of length 24 units sits 5 units from the center, the perpendicular bisector splits it into two 12-unit halves and forms a right triangle giving radius r = √(12^2 + 5^2) = 13 units.",
    guided: {
      prompt:
        "In circle O, central angle MON measures 134° and intercepts minor arc MN. Inscribed angle MPN also intercepts minor arc MN. What is the degree measure of angle MPN?",
      choices: ["134°", "67°", "46°"],
      correct: 1,
      hint: "An inscribed angle intercepts the same arc as the central angle, so divide the central angle measure by 2.",
    },
    practice: {
      prompt:
        "Chord AB measures 16 cm inside a circle whose radius is 10 cm. How far is chord AB from the circle's center along a perpendicular segment?",
      choices: ["12 cm", "8 cm", "6 cm"],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each circle angle or chord configuration on the left to its exact numerical measure on the right.",
      pairs: [
        ["Inscribed angle intercepting a 180° semicircle", "90°"],
        ["Inscribed angle intercepting a 108° minor arc", "54°"],
        ["Central angle sharing an arc with a 72° inscribed angle", "144°"],
        ["Half-chord when radius is 17 and center distance is 8", "15 units"],
      ],
    },
    check: {
      prompt:
        "Segment PQ is a diameter of circle O, and point R lies on the circle such that angle RQP = 34°. What is the measure of angle RPQ?",
      choices: ["56°", "68°", "34°"],
      correct: 0,
    },
    reteach:
      "Whenever a circle problem mixes angles and chords, mark the center O first and draw radii to endpoints of chords or points of tangency. Those radii are all equal in length, creating isosceles triangles and right triangles where the Pythagorean Theorem applies immediately. For angles, trace both rays of the angle out to the rim to highlight its intercepted arc: if the vertex sits at the center, the angle equals the arc; if the vertex sits on the circle, the angle is half the arc.",
    transfer: {
      setting: "On a circular observation deck",
      prompt:
        "An architect installs a straight 48 m glass guardrail as a chord across a circular viewing deck of radius 25 m. What is the shortest perpendicular distance from the deck's center to the guardrail?",
      choices: ["14 m", "7 m", "23 m"],
      correct: 1,
    },
    show: {
      prompt:
        "Line PT is tangent to circle O at point T. If radius OT equals 9 cm and the distance from center O to external point P is 15 cm, what is the exact length of tangent segment PT?",
      choices: ["6 cm", "17.5 cm", "12 cm"],
      correct: 2,
      rubric: {
        what: "relating inscribed angles, central angles, chords, radii, and tangents to determine unknown measures",
        notYet:
          "Treats inscribed angles as equal to their intercepted arcs, or uses the full chord length instead of half the chord in the right triangle.",
        partly:
          "Recognizes the right angle at a chord midpoint or tangency point, yet makes an arithmetic slip when isolating the unknown leg or angle.",
        yes: "Applies inscribed-angle, semicircle, perpendicular-chord, and tangent-radius theorems accurately to calculate angle and segment measures.",
      },
    },
  },

  "ccss.math.hsg.c.a.3": {
    materials:
      "compasses, straightedges, triangle-center overlays, and cyclic-quadrilateral arc-sum worksheets",
    teach:
      "Every triangle admits two canonical circles constructed from concurrent bisectors. The perpendicular bisectors of the three sides meet at the circumcenter, which is equidistant from all three vertices and serves as the center of the circumscribed circle; the angle bisectors meet at the incenter, which is equidistant from all three sides and serves as the center of the inscribed circle. When any quadrilateral ABCD is inscribed in a circle, opposite angles A and C intercept two arcs that together form the entire 360° circle, proving that ∠A + ∠C = (1/2)(360°) = 180°.",
    guided: {
      prompt:
        "Quadrilateral JKLM is inscribed in a circle with ∠J = 74° and ∠K = 112°. Using the cyclic-quadrilateral opposite-angle theorem, find the measure of ∠L.",
      choices: ["74°", "68°", "106°"],
      correct: 2,
      hint: "Angles J and L are opposite vertices of the inscribed quadrilateral, so their degree measures must add to 180°.",
    },
    practice: {
      prompt:
        "To construct the circumscribed circle passing through all three vertices of an acute triangle ABC, which lines locate its center and what segment sets its radius?",
      choices: [
        "Perpendicular bisectors of the sides meet at the circumcenter; radius runs from that point to any vertex",
        "Angle bisectors of the vertices meet at the incenter; radius runs perpendicularly to any side",
        "Medians from each vertex to opposite midpoints meet at the centroid; radius runs to a midpoint",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Pair each triangle-circle construction or cyclic-quadrilateral feature with its defining geometric property.",
      pairs: [
        ["Intersection of a triangle's three angle bisectors", "Incenter equidistant from all three sides"],
        ["Intersection of a triangle's three perpendicular bisectors", "Circumcenter equidistant from all three vertices"],
        ["Opposite angles of an inscribed quadrilateral", "Always supplementary with a 180° sum"],
        ["Circumcenter of any right triangle", "Midpoint of the hypotenuse"],
      ],
    },
    check: {
      prompt:
        "In inscribed quadrilateral PQRS, opposite angles satisfy ∠P = (3x + 12)° and ∠R = (5x - 8)°. Solve for x and determine the exact degree measure of ∠P.",
      choices: ["64°", "78°", "102°"],
      correct: 1,
    },
    reteach:
      "Keep the two triangle centers straight by matching each bisector to what it balances: a perpendicular bisector splits a segment between two vertices, so every point on it sits equally far from those vertices (leading to the circumscribed circle around the vertices). An angle bisector splits the corner between two sides, so every point on it sits equally far from those sides (leading to the inscribed circle inside the sides). For a cyclic quadrilateral, shade the two arcs opposite ∠A and ∠C to see they cover the whole 360° loop.",
    transfer: {
      setting: "In regional emergency planning",
      prompt:
        "Three towns form the vertices of an acute triangle on a county map. Planners want one medevac helipad at the exact same straight-line distance from all three towns. Which geometric construction locates that site?",
      choices: [
        "Locate the incenter where the three angle bisectors of the town triangle meet",
        "Locate the orthocenter where the three altitudes of the town triangle meet",
        "Locate the circumcenter where the perpendicular bisectors of the connecting segments meet",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Quadrilateral WXYZ is inscribed in a circle. Minor-and-major arc XYZ (intercepted by ∠W) measures 214°, and ∠X measures 95°. Find both ∠W and ∠Z.",
      choices: [
        "∠W = 107° and ∠Z = 85°",
        "∠W = 107° and ∠Z = 73°",
        "∠W = 146° and ∠Z = 85°",
      ],
      correct: 0,
      rubric: {
        what: "constructing triangle incircles and circumcircles and proving or applying cyclic-quadrilateral angle properties",
        notYet:
          "Confuses perpendicular bisectors with angle bisectors, or treats adjacent angles of an inscribed quadrilateral as supplementary.",
        partly:
          "Selects the correct bisector family or opposite-angle sum, while miscomputing one algebraic or intercepted-arc value.",
        yes: "Distinguishes circumcenter from incenter accurately and applies arc-sum reasoning to solve cyclic-quadrilateral angle problems.",
      },
    },
  },

  "ccss.math.hsg.c.a.4": {
    materials:
      "compasses, straightedges, auxiliary-semicircle diagram cards, and coordinate circle grids",
    teach:
      "Eyeballing where a line touches a circle never yields an exact tangent; instead, Euclidean construction relies on Thales's theorem. Given circle O and an external point P, draw segment OP, bisect it with a perpendicular bisector to locate midpoint M, and draw an auxiliary circle centered at M with radius MO = MP. Where the auxiliary circle crosses circle O at points T1 and T2, angles ∠OT1P and ∠OT2P are inscribed in semicircles of circle M, forcing both to equal 90°. Because OT1 ⊥ PT1 and OT2 ⊥ PT2, lines PT1 and PT2 are exact tangents of equal length.",
    guided: {
      prompt:
        "When constructing tangent lines from external point P to circle O, why do we locate midpoint M of segment OP and draw a circle with diameter OP?",
      choices: [
        "Any intersection T with circle O forms a 90° angle ∠OTP inscribed in the auxiliary semicircle",
        "Midpoint M always lies directly on the circumference of circle O to mark the tangency point",
        "The auxiliary circle doubles the radius of circle O so both tangents stay parallel",
      ],
      correct: 0,
      hint: "Recall what angle measure is guaranteed whenever a triangle's longest side is a diameter of a circle passing through all three vertices.",
    },
    practice: {
      prompt:
        "After the auxiliary circle on diameter OP intersects circle O at point T, which geometric theorem proves that line PT is tangent to circle O?",
      choices: [
        "Two chords of equal distance from M must remain parallel to radius OT",
        "Angle OTP is inscribed in a semicircle, making OT perpendicular to PT at point T on circle O",
        "Segment OP bisects angle T1PT2, which forces triangle OTP to be equilateral",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each step of the external-point tangent construction to its exact geometric role.",
      pairs: [
        ["Draw segment OP joining center O and external point P", "Create the diameter for the auxiliary circle"],
        ["Construct the perpendicular bisector of segment OP", "Find midpoint M as the auxiliary center"],
        ["Draw the circle centered at M passing through O and P", "Locate tangency points T1 and T2 on circle O"],
        ["Draw lines PT1 and PT2", "Produce lines perpendicular to radii OT1 and OT2"],
      ],
    },
    check: {
      prompt:
        "Circle O is centered at (0, 0) with radius 6, and external point P is located at (10, 0). What are the center and radius of the auxiliary circle used to locate the tangency points?",
      choices: [
        "Center (5, 0) and radius 6",
        "Center (0, 0) and radius 10",
        "Center (5, 0) and radius 5",
      ],
      correct: 2,
    },
    reteach:
      "Work backward from the goal: a line through P is tangent to circle O at T precisely when ∠OTP = 90°. Ask which points T in the plane make ∠OTP = 90° for fixed endpoints O and P—every such point lies on the circle having segment OP as its diameter! Intersecting that right-angle locus with the original circle O automatically pinpoints both exact tangency points T1 and T2 without guessing slopes.",
    transfer: {
      setting: "In mechanical pulley engineering",
      prompt:
        "A drive belt leaves an idler pin P located 26 cm from the center O of a circular pulley whose radius is 10 cm, running along the two constructed tangent paths PT1 and PT2. What is the exact straight belt length from P to either point of tangency?",
      choices: ["24 cm", "16 cm", "28 cm"],
      correct: 0,
    },
    show: {
      prompt:
        "External point P(0, 17) lies outside circle O centered at (0, 0) with radius 8. If you use the diameter-OP auxiliary circle construction, what are the auxiliary circle's radius and the tangent length PT1?",
      choices: [
        "Auxiliary radius 8 units and tangent length 9 units",
        "Auxiliary radius 8.5 units and tangent length 15 units",
        "Auxiliary radius 17 units and tangent length 15 units",
      ],
      correct: 1,
      rubric: {
        what: "constructing tangent lines from an external point via the midpoint auxiliary circle and justifying perpendicularity",
        notYet:
          "Draws a circle centered at P instead of the midpoint of OP, or swaps leg and hypotenuse roles when computing tangent length.",
        partly:
          "Identifies the auxiliary circle on diameter OP accurately, yet omits the semicircle right-angle justification or miscalculates tangent length.",
        yes: "Specifies the diameter-OP auxiliary circle cleanly, invokes Thales's semicircle right angle, and computes exact tangent measurements.",
      },
    },
  },

  "ccss.math.hsg.c.b.5": {
    materials:
      "radian-sector cutouts, flexible string-radius strips, degree-radian conversion wheels, and scientific calculators",
    teach:
      "Because all circles are similar, scaling a circle by factor k multiplies both its radius r and any intercepted arc length s by k, leaving the ratio s / r completely unchanged for a fixed central angle. That scale-invariant ratio defines the angle's radian measure: θ = s / r, so s = rθ. A full 360° turn sweeps circumference 2πr, yielding 2π radians = 360° and π radians = 180°. Applying the same turn fraction θ / (2π) to full disk area πr^2 derives the sector area formula A = (θ / 2π) × πr^2 = (1/2)r^2θ—for example, radius 12 cm and θ = π/3 give s = 4π cm and A = 24π cm^2.",
    guided: {
      prompt:
        "A sector of a circle with radius 9 cm has a central angle of 120° (which equals 2π/3 radians). What is the exact arc length along its curved edge?",
      choices: ["3π cm", "6π cm", "12π cm"],
      correct: 1,
      hint: "Multiply the radius 9 cm by the radian measure 2π/3, or take 120/360 of the full circumference 2π(9).",
    },
    practice: {
      prompt:
        "A circular sector has radius 10 m and central angle 3π/5 radians. Calculate its exact enclosed area.",
      choices: ["6π m^2", "60π m^2", "30π m^2"],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each arc, angle, or sector specification on the left to its exact simplified value on the right.",
      pairs: [
        ["Central angle cutting a 15 cm arc on a circle of radius 5 cm", "3 radians"],
        ["Degree measure 135° converted to exact radians", "3π/4 radians"],
        ["Arc length for radius 8 units and central angle 5π/4 rad", "10π units"],
        ["Sector area for radius 6 units and central angle π/2 rad", "9π square units"],
      ],
    },
    check: {
      prompt:
        "Two concentric circles of radii 6 cm and 18 cm share a central angle θ. If the inner intercepted arc measures 5 cm, what are the radian measure of θ and the length of the outer arc?",
      choices: [
        "θ = 5/6 radian and outer arc = 15 cm",
        "θ = 6/5 radians and outer arc = 15 cm",
        "θ = 5/6 radian and outer arc = 17 cm",
      ],
      correct: 0,
    },
    reteach:
      "Picture laying a flexible string of length r around the rim of a circle: one full radius-length of arc marks exactly 1 radian. That physical image makes both formulas effortless to rebuild on demand: arc length counts how many radii fit along the curve (s = rθ), and sector area takes the same slice fraction θ / (2π) of the total area πr^2, simplifying neatly to (1/2)r^2θ. Always verify whether a given angle is in degrees or radians before substituting.",
    transfer: {
      setting: "In agricultural irrigation design",
      prompt:
        "A center-pivot sprinkler arm 40 m long sweeps through a 72° (2π/5 radian) wedge across a crop field. What exact surface area does the sprinkler water?",
      choices: ["640π m^2", "320π m^2", "160π m^2"],
      correct: 1,
    },
    show: {
      prompt:
        "A sector of radius 12 inches has a curved arc length of 8π inches. Determine both its central angle in radians and its exact sector area.",
      choices: [
        "θ = 3π/2 radians and area = 108π in^2",
        "θ = 2π/3 radians and area = 96π in^2",
        "θ = 2π/3 radians and area = 48π in^2",
      ],
      correct: 2,
      rubric: {
        what: "deriving and applying radian measure, arc-length proportionality, and the sector area formula",
        notYet:
          "Substitutes degree values directly into s = rθ or omits the 1/2 factor in the radian sector area formula.",
        partly:
          "Computes the central radian angle accurately from s / r, while making an algebraic slip in squaring the radius or halving for sector area.",
        yes: "Relates arc length to radius via radian proportionality and derives exact arc lengths and sector areas reliably.",
      },
    },
  },

  // =========================================================================
  // CONGRUENCE (Part 1: CO.A.1 – CO.B.8, 8 skills)
  // =========================================================================

  "ccss.math.hsg.co.a.1": {
    materials:
      "3D space-line wireframes, Euclidean definition cards, ray-and-segment overlays, and counterexample boards",
    teach:
      "Formal geometry builds every theorem on exact definitions anchored in the undefined terms point, line, and plane. A line segment AB consists of endpoints A and B plus all points on line AB strictly between them; an angle is the union of two rays sharing one vertex endpoint; a circle is the set of all coplanar points at a fixed positive distance from one center; perpendicular lines intersect to form congruent adjacent 90° right angles; and parallel lines are coplanar lines that do not intersect. Leaving out a single clause—such as coplanarity for parallel lines—breaks the definition in 3D space by admitting skew lines.",
    guided: {
      prompt:
        "Which essential condition must appear in the formal definition of parallel lines in three-dimensional geometry so skew lines are excluded?",
      choices: [
        "The two lines must be drawn with identical finite segment lengths",
        "The two lines must meet a third line at acute interior angles",
        "The two lines must lie in the same plane and have no point of intersection",
      ],
      correct: 2,
      hint: "Think about two non-intersecting edges of a rectangular room—one along the ceiling and one along the opposite floor running in a different direction.",
    },
    practice: {
      prompt:
        "Why is 'a smooth round loop without corners' rejected as a formal definition of a circle, and what exact definition replaces it?",
      choices: [
        "It admits ovals and 3D spheres; a circle is the set of all coplanar points at one fixed positive distance from a center",
        "It excludes circles with decimal radii; a circle is any closed polygon having infinitely many equal segments",
        "It ignores circumference length; a circle is any curve whose perimeter equals 2π times its width",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each fundamental geometric object on the left to its exact Euclidean defining condition on the right.",
      pairs: [
        ["Line segment PQ", "Endpoints P, Q, and every point on line PQ between them"],
        ["Angle ABC", "Union of rays BA and BC sharing common endpoint B"],
        ["Perpendicular lines", "Intersecting lines creating four 90° right angles"],
        ["Circle centered at O", "All coplanar points at a constant distance r > 0 from O"],
      ],
    },
    check: {
      prompt:
        "Line l runs east-west along a classroom ceiling while line m runs north-south along the floor. They never intersect. How do precise geometric definitions classify lines l and m?",
      choices: [
        "Parallel lines, because non-intersecting lines are always parallel",
        "Skew lines, because they neither intersect nor occupy a single common plane",
        "Perpendicular lines, because east-west and north-south directions differ by 90°",
      ],
      correct: 1,
    },
    reteach:
      "Test any proposed geometric definition by acting like a skeptic trying to break it with a counterexample. If someone defines perpendicular lines as 'lines that cross,' an X-shaped 60° intersection breaks it—so you must require right angles. If someone defines a circle as 'all points at distance r from O' without saying 'in a plane,' a 3D hollow sphere satisfies that rule too! Strong definitions include just enough conditions to accept every true example and reject every imposter.",
    transfer: {
      setting: "In 3D CAD geometry verification",
      prompt:
        "A CAD program checks whether two rays form a formal angle and whether a planar curve qualifies as a circle. Which pair of checks enforces the exact Euclidean definitions?",
      choices: [
        "Confirm the rays have equal lengths and the curve encloses a finite positive area",
        "Confirm the rays never cross twice and the curve has horizontal symmetry",
        "Confirm the rays share one endpoint and every curve point shares one fixed radius from a coplanar center",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Identify the exact flaw in the student statement 'A line segment is a straight part of a line that stops on one end,' and choose the precise correction.",
      choices: [
        "That describes a ray; a line segment has two distinct endpoints and contains all collinear points strictly between them",
        "That describes an angle; a line segment extends indefinitely in both directions without endpoints",
        "That describes a chord; a line segment must lie entirely inside a circle of positive radius",
      ],
      correct: 0,
      rubric: {
        what: "applying precise definitions of angle, circle, segment, parallel lines, and perpendicular lines to classify figures",
        notYet:
          "Relies on informal visual descriptions or omits critical constraints such as coplanarity or fixed endpoints.",
        partly:
          "States most defining attributes accurately, yet overlooks edge-case counterexamples like skew lines in 3D or rays versus segments.",
        yes: "Uses exact Euclidean defining conditions and counterexamples to verify or reject geometric classifications.",
      },
    },
  },

  "ccss.math.hsg.co.a.2": {
    materials:
      "coordinate-plane function tables, transparent polygon grids, distance-and-angle tracking sheets, and rulers",
    teach:
      "A geometric transformation in the plane is a function T(x, y) that takes every input point to a single image point. Rigid motions (isometries), such as translations (x, y) -> (x + 4, y - 3) or rotations (x, y) -> (-y, x), preserve both distance between points and interior angle measures. By contrast, a uniform dilation (x, y) -> (3x, 3y) preserves angles and ratios while multiplying lengths by 3, and a one-axis stretch like (x, y) -> (2x, y) distorts both segment lengths and oblique angle measures.",
    guided: {
      prompt:
        "Apply the transformation function T(x, y) = (x - 3, y + 5) to segment endpoints A(2, -1) and B(6, 2), and classify whether T preserves distance.",
      choices: [
        "A'(-1, 4) and B'(3, 7); both AB and A'B' equal 5 units, so T is a rigid motion",
        "A'(5, -6) and B'(9, -3); length increases to 8 units, so T is non-rigid",
        "A'(-1, 4) and B'(3, 7); the slope changes, so T is non-rigid",
      ],
      correct: 0,
      hint: "Substitute each coordinate pair into (x - 3, y + 5), then compare the distance formula values for AB and A'B'.",
    },
    practice: {
      prompt:
        "Function F(x, y) = (2x, y) maps the 45°-45°-90° triangle with vertices (0, 0), (3, 0), and (3, 3) to (0, 0), (6, 0), and (6, 3). Which statement accurately compares what F preserves and alters?",
      choices: [
        "F preserves all side lengths and angle measures because it multiplies only x",
        "F preserves the right angle at (6, 0) but changes segment lengths and the acute angle measures",
        "F preserves all three interior angles while doubling every side length uniformly",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each coordinate transformation function on the left to the invariance property it exhibits on the right.",
      pairs: [
        ["(x, y) -> (-x, y)", "Preserves distances and angles (rigid reflection)"],
        ["(x, y) -> (3x, 3y)", "Preserves angles while multiplying lengths by 3"],
        ["(x, y) -> (x, 2y)", "Alters both lengths and non-axis angle measures"],
        ["(x, y) -> (x + 5, y - 2)", "Preserves distances, angles, and vertex orientation"],
      ],
    },
    check: {
      prompt:
        "Which coordinate rule defines a non-rigid transformation that still preserves every interior angle measure of every polygon?",
      choices: [
        "(x, y) -> (x + 2, 3y)",
        "(x, y) -> (x - 4, -y)",
        "(x, y) -> (0.5x, 0.5y)",
      ],
      correct: 2,
    },
    reteach:
      "Treat a coordinate rule just like an algebra function machine, and always run a quick triangle stress test using right-triangle vertices (0, 0), (3, 0), and (0, 4). Compute the three output side lengths and compare them to 3, 4, and 5. If all three lengths stay 3, 4, and 5, the transformation is rigid; if all three scale by the same constant k, it is a similarity dilation preserving angles; if one leg scales differently from the other, angles distort as well.",
    transfer: {
      setting: "In 2D graphics shader programming",
      prompt:
        "A game shader transforms sprite vertices using S(x, y) = (x + 12, -y). A sword segment originally runs from (1, 2) to (5, 5) with length 5 units. What are its image endpoints and new length?",
      choices: [
        "Endpoints (13, -2) and (17, -5) with preserved length 5 units",
        "Endpoints (13, 2) and (17, 5) with doubled length 10 units",
        "Endpoints (-11, -2) and (-7, -5) with reduced length 3 units",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare G(x, y) = (-y, x) and H(x, y) = (3x, y) acting on the unit square with vertices (0, 0), (1, 0), (1, 1), and (0, 1). Which classification accurately describes both functions?",
      choices: [
        "Both G and H are similarity transformations because both output rectangles",
        "G is a rigid 90° rotation preserving all lengths and angles, whereas H stretches horizontal sides to 3 and changes diagonal angles",
        "G distorts orientation and angles, whereas H is a rigid translation along the x-axis",
      ],
      correct: 1,
      rubric: {
        what: "representing transformations as coordinate functions and distinguishing rigid motions from angle-preserving or distorting maps",
        notYet:
          "Substitutes coordinates inconsistently or assumes any linear coordinate rule preserves both lengths and angles.",
        partly:
          "Computes output vertex coordinates correctly, yet conflates one-axis stretches with uniform dilations when judging angle preservation.",
        yes: "Evaluates coordinate transformation rules accurately and tests length and angle invariants to classify rigid, similarity, and distorting maps.",
      },
    },
  },

  "ccss.math.hsg.co.a.3": {
    materials:
      "die-cut regular and non-regular polygon manipulatives, mirror cards, rotational pin boards, and coordinate grids",
    teach:
      "A symmetry motion carries a polygon onto itself so every vertex lands on a vertex and every edge aligns with an edge. A regular n-gon possesses n reflection lines and rotational symmetries at every multiple of 360° / n—so a regular hexagon has 6 reflection lines and rotates onto itself every 60° (60°, 120°, 180°, 240°, 300°). Less symmetric quadrilaterals carry fewer self-maps: a non-square rectangle has 2 reflection lines through midpoints of opposite sides plus a 180° rotation, whereas a general parallelogram has a 180° rotation and zero lines of reflection.",
    guided: {
      prompt:
        "A regular octagon is centered at the origin. What is the smallest positive rotation angle that maps the octagon onto itself, and how many reflection lines does it possess?",
      choices: [
        "60° rotation and 4 reflection lines",
        "45° rotation and 8 reflection lines",
        "90° rotation and 8 reflection lines",
      ],
      correct: 1,
      hint: "Divide a full 360° circle by the 8 equal sides to find the smallest turn, and count both vertex-to-vertex and midpoint-to-midpoint mirror lines.",
    },
    practice: {
      prompt:
        "A non-square rhombus has vertices at (4, 0), (0, 3), (-4, 0), and (0, -3). Which complete collection of nontrivial rigid motions carries this rhombus onto itself?",
      choices: [
        "Four reflection lines and 90° rotational increments about the origin",
        "Only a single reflection across the x-axis and no nontrivial rotations",
        "Reflections across the x-axis and y-axis plus a 180° rotation about the origin",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each polygon on the left to its exact count of reflection lines and nontrivial rotational symmetry on the right.",
      pairs: [
        ["Non-square rectangle", "2 reflection lines and 180° rotation"],
        ["General non-rectangular parallelogram", "0 reflection lines and 180° rotation"],
        ["Non-rectangular isosceles trapezoid", "1 reflection line and no nontrivial rotation"],
        ["Regular pentagon", "5 reflection lines and 72° rotational increments"],
      ],
    },
    check: {
      prompt:
        "Why does reflecting a non-square rectangle across one of its diagonals fail to map the rectangle onto itself?",
      choices: [
        "Unequal adjacent side lengths swap places under a diagonal reflection, leaving the corners misaligned",
        "A diagonal does not pass through the center point of the rectangle",
        "Reflecting across any slanted line changes the 90° interior angles into acute angles",
      ],
      correct: 0,
    },
    reteach:
      "When checking a polygon's symmetries, test rotations and reflections separately. For rotations, place a finger on the polygon's center and count how many distinct positions match the silhouette during one full 360° turn; divide 360° by that order to get the minimum turn angle. For reflections, test folding along lines joining opposite vertices and lines joining opposite side midpoints—if a fold sends a long edge onto a short edge or shifts an acute corner onto an obtuse corner, that line is not a symmetry axis.",
    transfer: {
      setting: "In architectural stained-glass fabrication",
      prompt:
        "A restoration artist builds a regular 12-sided rosette window frame and needs the smallest positive clockwise rotation that aligns every radial spoke identically. Which angle achieves this match?",
      choices: ["15°", "30°", "45°"],
      correct: 1,
    },
    show: {
      prompt:
        "Regular hexagon ABCDEF is inscribed in a circle centered at O with vertices listed consecutively. Which pair of motions both map the hexagon onto itself?",
      choices: [
        "A 90° rotation about O and a reflection across diagonal AC",
        "A 45° rotation about O and a reflection across side AB",
        "A 120° rotation about O and a reflection across the line joining opposite vertices A and D",
      ],
      correct: 2,
      rubric: {
        what: "identifying all rotations and reflections that carry regular and non-regular polygons onto themselves",
        notYet:
          "Assumes every quadrilateral has diagonal reflection symmetry or divides 180° instead of 360° by the number of sides.",
        partly:
          "Finds rotational symmetry angles accurately, yet miscounts reflection axes for parallelograms, rectangles, or rhombuses.",
        yes: "Determines exact rotational increments and reflection axes for regular polygons and special quadrilaterals with clear geometric justification.",
      },
    },
  },

  "ccss.math.hsg.co.a.4": {
    materials:
      "directed-vector arrow cards, perpendicular-bisector rulers, compass-arc templates, and coordinate-axis reference boards",
    teach:
      "Precise definitions of the three fundamental rigid motions rely on angles, circles, perpendicular lines, and parallel segments. A translation along vector v sends every point P to P' so directed segment PP' is parallel to and equal in length to v. A reflection across line l fixes every point on l and maps each off-line point P to P' so l is the perpendicular bisector of segment PP'. A rotation about center O by directed angle θ maps each P to P' along a circle centered at O so OP = OP' and directed angle ∠POP' = θ.",
    guided: {
      prompt:
        "A reflection across line l maps off-line point A to image point A'. What exact geometric relationship connects line l and segment AA'?",
      choices: [
        "Line l is parallel to segment AA' at distance equal to AA'",
        "Line l passes through endpoint A at a 45° angle to segment AA'",
        "Line l is the perpendicular bisector of segment AA'",
      ],
      correct: 2,
      hint: "Check both the angle at which segment AA' crosses the mirror line and how far A and A' sit on opposite sides of it.",
    },
    practice: {
      prompt:
        "Under a 90° counterclockwise rotation about center O, point P maps to P' and point Q maps to Q'. Which pair of geometric relationships is guaranteed by the definition of rotation?",
      choices: [
        "OP = OP' with ∠POP' = 90°, and OQ = OQ' with ∠QOQ' = 90° along concentric circles centered at O",
        "PP' is parallel to QQ' and both segments share the exact same length",
        "Line OQ is the perpendicular bisector of PP' and OP equals PQ",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each rigid motion or rule on the left to its exact geometric defining parameters on the right.",
      pairs: [
        ["Translation in the plane", "Directed vector fixing parallel direction and constant distance"],
        ["Reflection across a line", "Mirror line serving as perpendicular bisector of each segment PP'"],
        ["Rotation in the plane", "Fixed center and directed angle sweeping concentric circular arcs"],
        ["90° counterclockwise rotation about (0, 0)", "Coordinate function (x, y) -> (-y, x)"],
      ],
    },
    check: {
      prompt:
        "A translation maps point A(2, 5) to A'(6, 2) and maps point B(-1, 3) to B'. Based on the definition of translation, what must hold for segments AA' and BB', and where is B' located?",
      choices: [
        "AA' and BB' are perpendicular with length 5, placing B' at (2, 7)",
        "AA' and BB' are parallel with equal length 5, placing B' at (3, 0)",
        "AA' and BB' meet at their midpoint, placing B' at (-5, 6)",
      ],
      correct: 1,
    },
    reteach:
      "Connect each rigid motion to the track a point traces as it moves. In a translation, every point rides along parallel straight tracks of identical length. In a reflection, every point jumps straight across the mirror line at 90° to an equal distance on the far side, making the mirror line the perpendicular bisector of the jump. In a rotation, every point rides along its own circular track centered at O through the exact same central angle θ.",
    transfer: {
      setting: "In robotic-arm pivot calibration",
      prompt:
        "A robotic gripper pivots around a stationary bolt at C(1, 2), swinging its optical tip from P(5, 2) to P'(1, 6). Which formal rigid-motion description specifies this movement?",
      choices: [
        "A translation by <-4, 4> carrying the pivot bolt along the same vector",
        "A reflection across the horizontal line y = 2 keeping radius 4 fixed",
        "A 90° counterclockwise rotation about center C(1, 2) along a circle of radius 4",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Point K(1, 4) maps to K'(4, 1) under reflection across the line y = x. Which calculation verifies the formal definition of reflection?",
      choices: [
        "Midpoint (2.5, 2.5) lies on y = x, and segment KK' has slope -1, which is perpendicular to slope 1",
        "Distance from (0, 0) to K equals distance from (0, 0) to K', and both lie in Quadrant I",
        "Vector KK' equals <3, -3>, which is parallel to the line y = x",
      ],
      correct: 0,
      rubric: {
        what: "defining translations, reflections, and rotations via vectors, perpendicular bisectors, and circular arcs",
        notYet:
          "Describes rigid motions only as informal slides, flips, or turns without specifying vectors, mirror bisectors, or rotation centers.",
        partly:
          "Identifies one required condition such as equal distance from a center or mirror line, while omitting perpendicularity or angle direction.",
        yes: "Formulates and verifies translations, reflections, and rotations using exact vector, perpendicular-bisector, and concentric-arc conditions.",
      },
    },
  },

  "ccss.math.hsg.co.a.5": {
    materials:
      "two-color transparent coordinate grids, vertex-tracking tables, patty paper, and sequence flow cards",
    teach:
      "Mapping one congruent figure onto another often requires an ordered composition of translations, reflections, and rotations—and changing the order can change the final image. For instance, starting at P(2, 3), reflecting across the x-axis produces (2, -3) and translating by <0, 4> ends at (2, 1), whereas translating by <0, 4> first yields (2, 7) and then reflecting across the x-axis lands at (2, -7). Checking whether a polygon's vertex labeling runs clockwise or counterclockwise immediately tells you whether the sequence requires a reflection.",
    guided: {
      prompt:
        "Transform point A(3, 1) by first rotating 90° counterclockwise about the origin and then translating by the vector <2, -4>. What are the final image coordinates?",
      choices: ["(1, -1)", "(3, -7)", "(-3, -3)"],
      correct: 0,
      hint: "Apply (x, y) -> (-y, x) to (3, 1) first, then add 2 to the new x-coordinate and subtract 4 from the new y-coordinate.",
    },
    practice: {
      prompt:
        "Triangle ABC has vertices A(1, 1), B(4, 1), and C(1, 3). Triangle A'B'C' has vertices A'(-1, 3), B'(-4, 3), and C'(-1, 5). Which two-step sequence maps triangle ABC onto triangle A'B'C'?",
      choices: [
        "Rotate 180° about the origin, then translate by <0, 2>",
        "Reflect across the y-axis, then translate by <0, 2>",
        "Translate by <-2, 2>, then reflect across the x-axis",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each two-step rigid-motion sequence applied to starting point P(2, -5) with its resulting image coordinates.",
      pairs: [
        ["Reflect across the x-axis, then translate <3, 0>", "(5, 5)"],
        ["Reflect across the y-axis, then translate <0, 2>", "(-2, -3)"],
        ["Rotate 180° about the origin, then reflect across the x-axis", "(-2, -5)"],
        ["Rotate 90° counterclockwise about the origin, then translate <1, 1>", "(6, 3)"],
      ],
    },
    check: {
      prompt:
        "Triangle DEF has vertices D(2, 1), E(5, 1), and F(2, 3), while image triangle D'E'F' has vertices D'(3, -1), E'(3, 2), and F'(1, -1). Which sequence carries DEF onto D'E'F'?",
      choices: [
        "Reflect across the x-axis, then translate by <1, 0>",
        "Rotate 90° clockwise about the origin, then translate by <2, 1>",
        "Rotate 90° counterclockwise about the origin, then translate by <4, -3>",
      ],
      correct: 2,
    },
    reteach:
      "Track one vertex at a time through an explicit table: Preimage -> After Step 1 -> After Step 2. Before guessing a sequence between two triangles, check orientation by tracing A -> B -> C with your finger: if both triangles trace counterclockwise (or both clockwise), you only need a rotation and/or translation; if the circular direction flips, include exactly one reflection first, then align the remaining offset with a translation.",
    transfer: {
      setting: "In automated circuit-board stamping",
      prompt:
        "A triangular alignment fiducial at (1, 2), (3, 2), and (1, 5) must be stamped at (-2, -4), (-4, -4), and (-2, -7) on the opposite side of a panel. Which sequence maps the original fiducial to the target position?",
      choices: [
        "Rotate 180° about the origin, then translate by <-1, -2>",
        "Reflect across the x-axis, then translate by <-3, -2>",
        "Translate by <-3, -6>, then reflect across the y-axis",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Apply two sequences to Q(4, 2): Sequence 1 translates by <0, -6> then reflects across the x-axis; Sequence 2 reflects across the x-axis then translates by <0, -6>. What final points do they produce?",
      choices: [
        "Both sequences land at (4, -8) because translations and reflections commute",
        "Sequence 1 lands at (4, 4) while Sequence 2 lands at (4, -8)",
        "Sequence 1 lands at (4, -4) while Sequence 2 lands at (4, 8)",
      ],
      correct: 1,
      rubric: {
        what: "executing and specifying multi-step sequences of rigid motions while tracking vertex correspondence and order",
        notYet:
          "Applies only one transformation step or reverses the requested order of composition without checking intermediate coordinates.",
        partly:
          "Transforms individual points through one step accurately, yet misses an orientation flip or sign change in the second step.",
        yes: "Tracks vertices cleanly through multi-step rigid-motion compositions and identifies valid sequences mapping figures onto target images.",
      },
    },
  },

  "ccss.math.hsg.co.b.6": {
    materials:
      "coordinate congruence tracing sheets, side-and-angle verification tables, transparency cutouts, and straightedges",
    teach:
      "Two figures in the plane are formally congruent if and only if some finite sequence of rigid motions carries one figure completely onto the other. Because rigid motions preserve every distance and angle measure, exhibiting an explicit sequence proves congruence, while finding even one mismatched side length or interior angle proves two figures are not congruent. For instance, triangle ABC at (0, 0), (4, 0), (0, 3) has side lengths 3, 4, 5 and is congruent to any triangle reached by rotations, reflections, and translations, whereas a triangle with sides 3, 4, 6 cannot be congruent to it.",
    guided: {
      prompt:
        "Triangle PQR has vertices P(0, 0), Q(6, 0), and R(0, 8), while triangle STU has vertices S(3, 2), T(3, -4), and U(11, 2). Are these triangles congruent, and which rigid-motion sequence verifies your decision?",
      choices: [
        "Not congruent, because triangle STU has a longer hypotenuse than triangle PQR",
        "Congruent, via a 90° clockwise rotation about the origin followed by translation <3, 2>",
        "Congruent, via a reflection across the x-axis followed by translation <3, 2>",
      ],
      correct: 1,
      hint: "Apply (x, y) -> (y, -x) to P, Q, and R first, then add <3, 2> to see whether each vertex lands exactly on S, T, and U.",
    },
    practice: {
      prompt:
        "Quadrilateral ABCD is a rectangle with side lengths 5, 7, 5, and 7. Quadrilateral WXYZ is a parallelogram with side lengths 5, 7, 5, and 7 and interior angles 70°, 110°, 70°, and 110°. Why are these quadrilaterals not congruent?",
      choices: [
        "Opposite sides of a parallelogram are unequal after a reflection",
        "Both quadrilaterals must share the same coordinate origin to be congruent",
        "Rigid motions preserve angle measures, so no sequence can map 90° angles onto 70° and 110° angles",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Classify each pair of plane figures by matching it to the exact congruence verdict and rigid-motion justification.",
      pairs: [
        ["Triangles (0,0),(3,0),(0,4) and (5,1),(2,1),(5,5)", "Congruent via y-axis reflection then translation <5, 1>"],
        ["Squares with perimeters 20 cm and 28 cm", "Not congruent because rigid motions preserve side length"],
        ["Two circles each having radius 9 cm", "Congruent via a single translation aligning their centers"],
        ["A 60° rhombus and a square with equal side lengths", "Not congruent because rigid motions preserve angles"],
      ],
    },
    check: {
      prompt:
        "Triangle JKL has vertices J(1, 2), K(5, 2), and L(3, 6), while triangle MNP has vertices M(-1, -2), N(-5, -2), and P(-3, -6). Which single rigid motion proves JKL ≅ MNP?",
      choices: [
        "A 180° rotation about the origin, mapping every point (x, y) to (-x, -y)",
        "A reflection across the x-axis, mapping every point (x, y) to (x, -y)",
        "A translation by <-2, -4>, shifting every vertex equally",
      ],
      correct: 0,
    },
    reteach:
      "When deciding congruence, run a two-stage screen. First compare invariants—side lengths and angles—to catch immediate non-congruence without wasting effort searching for a map. Second, when all lengths and angles match, prove congruence rigorously by mapping one pair of corresponding vertices together, rotating or reflecting to align one pair of edges, and checking that every remaining vertex coincides simultaneously.",
    transfer: {
      setting: "In sheet-metal bracket inspection",
      prompt:
        "A CNC inspector checks gusset G1 with corners (0, 0), (12, 0), (0, 5) against gusset G2 with corners (2, 1), (2, 13), (7, 1). Which rigid-motion sequence confirms the two metal parts are congruent?",
      choices: [
        "Translate G1 by <2, 1> directly, keeping all leg orientations unchanged",
        "Reflect G1 across the line y = x, then translate by <2, 1>",
        "Dilate G1 by factor 1.5, then rotate 90° counterclockwise about the origin",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Rectangle A has corners (1, 1), (4, 1), (4, 3), (1, 3) and Rectangle B has corners (2, 2), (8, 2), (8, 6), (2, 6). Decide whether they are congruent in terms of rigid motions.",
      choices: [
        "Congruent, because both figures have four 90° angles and proportional sides",
        "Congruent, via translation <1, 1> followed by a 180° rotation",
        "Not congruent, because dimensions double from 3 × 2 to 6 × 4, requiring a dilation rather than rigid motions",
      ],
      correct: 2,
      rubric: {
        what: "deciding figure congruence by constructing rigid-motion maps or identifying broken length and angle invariants",
        notYet:
          "Confuses similarity with congruence or asserts congruence from visual appearance without checking rigid-motion mappings.",
        partly:
          "Reaches the right congruence decision, yet provides an incomplete or misaligned rigid-motion sequence for the vertices.",
        yes: "Determines congruence rigorously by exhibiting exact rigid-motion sequences or citing violated distance or angle invariants.",
      },
    },
  },

  "ccss.math.hsg.co.b.7.rigid": {
    materials:
      "color-coded triangle congruence vertex strips, corresponding-part matrices, tracing overlays, and straightedges",
    teach:
      "By the rigid-motion definition of congruence, △ABC ≅ △DEF holds if and only if all six pairs of corresponding parts are congruent: three pairs of sides (AB ≅ DE, BC ≅ EF, CA ≅ FD) and three pairs of angles (∠A ≅ ∠D, ∠B ≅ ∠E, ∠C ≅ ∠F). Forward, any rigid motion mapping A -> D, B -> E, and C -> F preserves every length and angle automatically. Conversely, when all six pairs match, translating A to D, rotating ray AB onto ray DE, and reflecting across line DE if needed aligns every ray and distance so C lands identically on F.",
    guided: {
      prompt:
        "Given △RST ≅ △WXY with RS = 11 cm, ST = 14 cm, ∠R = 48°, and ∠T = 62°, determine the measure of ∠X and the length of segment WX.",
      choices: [
        "∠X = 48° and WX = 14 cm",
        "∠X = 62° and WX = 11 cm",
        "∠X = 70° and WX = 11 cm",
      ],
      correct: 2,
      hint: "Find ∠S first using the 180° triangle angle sum, then match each letter position in RST to the same position in WXY.",
    },
    practice: {
      prompt:
        "Suppose △MNP ≅ △QLK with MN = 9, NP = 13, MP = 15, and ∠P = 37°. Which pair of congruences follows directly from the stated vertex order?",
      choices: [
        "QL = 9 and ∠K = 37°",
        "LK = 9 and ∠Q = 37°",
        "QK = 13 and ∠L = 37°",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Given △ABC ≅ △PQR with AB = 8, BC = 12, CA = 10, ∠A = 83°, ∠B = 55°, and ∠C = 42°, match each part of △PQR to its exact measure.",
      pairs: [
        ["Length of segment QR", "12 units"],
        ["Measure of angle R", "42°"],
        ["Length of segment RP", "10 units"],
        ["Measure of angle Q", "55°"],
      ],
    },
    check: {
      prompt:
        "Two triangles satisfy AB ≅ DE, BC ≅ EF, AC ≅ DF and ∠A ≅ ∠D, ∠B ≅ ∠E, ∠C ≅ ∠F. Why does this guarantee a rigid motion carrying △ABC onto △DEF?",
      choices: [
        "Matching all six parts implies both triangles already occupy the same coordinates",
        "Translating A to D, rotating AB onto DE, and reflecting if needed aligns rays AC with DF and matches lengths so C lands on F",
        "Any two triangles with equal perimeters can be mapped onto each other by a single translation",
      ],
      correct: 1,
    },
    reteach:
      "Never judge corresponding parts from how a diagram looks tilted on the page—always read the congruence statement letter by letter! Stack the two names vertically, such as M-N-P directly over Q-L-K: column 1 links M with Q, column 2 links N with L, and column 3 links P with K. Every side pair comes from picking two matching columns (like columns 1 and 2 giving MN ≅ QL), guaranteeing zero mismatch errors.",
    transfer: {
      setting: "In steel roof-truss assembly",
      prompt:
        "Structural blueprints specify congruent triangular frames △FGH ≅ △JKL. If FH = (3x + 4) ft, JL = (5x - 6) ft, and ∠G = 94°, determine the exact length of FH and the measure of ∠K.",
      choices: [
        "FH = 14 ft and ∠K = 86°",
        "FH = 19 ft and ∠K = 43°",
        "FH = 19 ft and ∠K = 94°",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Given △XYZ ≅ △NMP with ∠X = 52°, ∠M = 73°, and XZ = 16 m, compute the exact values of ∠P and segment NP.",
      choices: [
        "∠P = 55° and NP = 16 m",
        "∠P = 73° and NP = 16 m",
        "∠P = 55° and MP = 16 m",
      ],
      correct: 0,
      rubric: {
        what: "connecting triangle congruence under rigid motions with exact six-part corresponding side and angle congruence",
        notYet:
          "Matches vertices alphabetically or visually rather than following the stated congruence correspondence order.",
        partly:
          "Identifies corresponding sides accurately from letter order, yet overlooks the triangle angle-sum step needed to find a missing angle.",
        yes: "Uses vertex correspondence and rigid-motion logic reliably to derive all corresponding side lengths and angle measures.",
      },
    },
  },

  "ccss.math.hsg.co.b.8": {
    materials:
      "hinged straw-and-protractor triangle kits, compasses, rigid-motion proof step cards, and SSA counterexample cutouts",
    teach:
      "You do not need all six triangle measurements to guarantee a rigid-motion match; SAS, ASA, and SSS each lock every vertex uniquely. For SAS (AB ≅ DE, ∠A ≅ ∠D, AC ≅ DF), translate A to D, rotate ray AB onto ray DE so B meets E, and reflect across line DE if needed so ray AC aligns with ray DF by ∠A ≅ ∠D, landing C on F because AC = DF. ASA locks the third vertex as the unique intersection of two rays, and SSS locks it as the unique same-side intersection of two circles—whereas AAA permits dilation and SSA can yield two distinct triangles.",
    guided: {
      prompt:
        "In proving SAS for △ABC and △DEF (AB ≅ DE, ∠A ≅ ∠D, AC ≅ DF), we translate A to D and rotate ray AB onto ray DE so B coincides with E. If C and F lie on opposite sides of line DE, which rigid motion completes the proof?",
      choices: [
        "Reflect across line DE, fixing D and E while aligning ray AC onto ray DF so equal lengths put C on F",
        "Translate along segment CF, shifting every vertex of △ABC onto △DEF simultaneously",
        "Rotate 180° about midpoint of DE, mapping D onto E and C onto F",
      ],
      correct: 0,
      hint: "Choose a rigid motion that leaves every point on line DE fixed while flipping the opposite half-plane onto F's side.",
    },
    practice: {
      prompt:
        "In a rigid-motion proof of ASA (∠A ≅ ∠D, AB ≅ DE, ∠B ≅ ∠E), after mapping segment AB onto DE with C and F on the same side of line DE, what forces vertex C to coincide with vertex F?",
      choices: [
        "The two triangles share equal areas, so their third vertices must have equal heights",
        "Congruent angles align ray AC with ray DF and ray BC with ray EF, and two distinct lines meet at only one point",
        "A dilation centered at D shrinks segment AC until vertex C meets segment EF",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each three-part triangle criterion on the left to its congruence validity under rigid motions on the right.",
      pairs: [
        ["Two sides and the included angle (SAS)", "Guarantees congruence via exact rigid-motion alignment"],
        ["Two angles and the included side (ASA)", "Guarantees congruence via unique two-ray intersection"],
        ["Three corresponding angles only (AAA)", "Does not guarantee congruence; allows dilated copies"],
        ["Two sides and a non-included acute angle (SSA)", "Does not guarantee congruence; ambiguous two-triangle case"],
      ],
    },
    check: {
      prompt:
        "Why does knowing two side lengths of 10 cm and 7 cm plus a non-included 35° angle (SSA) fail to guarantee a single unique triangle?",
      choices: [
        "The triangle inequality prevents lengths 10 and 7 from enclosing a 35° angle",
        "Three angles cannot sum to 180° when one side is shorter than the other",
        "A 7 cm compass arc from the upper vertex intersects the base ray twice, forming one acute and one obtuse triangle",
      ],
      correct: 2,
    },
    reteach:
      "Test any proposed shortcut with physical sticks and a hinge. With SAS, fixing two sticks and the hinge angle freezes the third gap automatically. With ASA, fixing the base stick and aiming two rays at fixed angles locks their single crossing point. With SSA, however, swinging the free 7 cm stick like a pendulum from the upper joint lets it hit the base line at two different spots—one swung inward (obtuse) and one swung outward (acute)—proving SSA is not a general congruence test.",
    transfer: {
      setting: "In land surveying across a pond",
      prompt:
        "A surveyor cannot stretch a tape across a pond between markers A and B, so she stands at stake P, measures PA = 42 m, PB = 55 m, and included ∠APB = 64°, then stakes out △P'A'B' with those identical measurements in an open field. Which criterion guarantees A'B' equals the pond width AB?",
      choices: [
        "SAS congruence forces △PAB ≅ △P'A'B' under rigid motions, so corresponding sides AB and A'B' are equal",
        "AAA similarity guarantees that matching 64° angles preserve all segment distances",
        "SSA congruence guarantees a unique third side whenever two sides exceed 40 m",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "To prove SSS (AB ≅ DE, BC ≅ EF, AC ≅ DF) using rigid motions, suppose AB is already mapped onto DE with C and F on the same half-plane of line DE. What geometric argument proves C must coincide with F?",
      choices: [
        "All three interior angles are given as congruent, forcing every ray to overlap immediately",
        "Point C lies on the circle centered at D of radius DF and the circle centered at E of radius EF, which intersect at only one point on that side of DE",
        "Reflecting across the perpendicular bisector of DE swaps D and E while carrying C onto F",
      ],
      correct: 1,
      rubric: {
        what: "deriving SAS, ASA, and SSS congruence criteria from rigid motions and explaining counterexamples to AAA and SSA",
        notYet:
          "Accepts AAA or SSA as valid congruence tests or cites criteria names without connecting them to rigid-motion alignment.",
        partly:
          "Identifies valid versus invalid criteria accurately, while leaving one step of the rigid-motion justification implicit.",
        yes: "Explains SAS, ASA, and SSS step by step from rigid motions and articulates geometric counterexamples for AAA and SSA.",
      },
    },
  },

  // =========================================================================
  // CONGRUENCE (Part 2: CO.C.9 – CO.D.13, 5 skills)
  // =========================================================================

  "ccss.math.hsg.co.c.9": {
    materials:
      "parallel-transversal angle overlays, two-column proof strips, perpendicular-bisector folding sheets, and protractors",
    teach:
      "Geometric proofs establish line-and-angle theorems through chains of deductive reasons rather than visual inspection. Vertical angles ∠1 and ∠3 are congruent because each forms a 180° linear pair with the same adjacent angle ∠2, so subtracting ∠2 from both sums yields ∠1 = ∠3. When parallel lines are cut by a transversal, congruent corresponding angles combine with vertical angles and linear pairs to prove alternate interior angles congruent and same-side interior angles supplementary. Similarly, any point P on the perpendicular bisector of AB creates SAS-congruent triangles △PMA ≅ △PMB, proving PA = PB.",
    guided: {
      prompt:
        "Parallel lines p and q are cut by transversal t, creating alternate interior angles of (5x - 18)° and (3x + 22)°. Solve for x and find the common angle measure.",
      choices: [
        "x = 22 and angle measure = 92°",
        "x = 20 and angle measure = 82°",
        "x = 18 and angle measure = 72°",
      ],
      correct: 1,
      hint: "Alternate interior angles between parallel lines are equal, so set 5x - 18 equal to 3x + 22 before substituting x back.",
    },
    practice: {
      prompt:
        "Point P lies on the perpendicular bisector of segment AB, which meets AB at midpoint M. Which triangle congruence criterion proves that P is equidistant from endpoints A and B?",
      choices: [
        "ASA, because angles at A and B are given as congruent before congruence is shown",
        "SSS, because PA = PB is already assumed prior to the proof",
        "SAS, using AM ≅ BM, right angles ∠PMA ≅ ∠PMB, and reflexive side PM ≅ PM",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each line-and-angle theorem on the left to the core deductive step that proves it on the right.",
      pairs: [
        ["Vertical angles ∠1 and ∠3 are congruent", "Both form 180° linear pairs with the same adjacent angle ∠2"],
        ["Alternate interior angles on parallel lines match", "Corresponding-angle congruence combines with vertical angles"],
        ["Same-side interior angles on parallel lines sum to 180°", "Linear-pair sum combines with congruent corresponding angles"],
        ["Every point on the perpendicular bisector of AB has PA = PB", "SAS congruence on right triangles △PMA and △PMB"],
      ],
    },
    check: {
      prompt:
        "Lines m and n are intersected by transversal k, forming consecutive (same-side) interior angles of (7x - 15)° and (3x + 5)°. What value of x guarantees that line m is parallel to line n?",
      choices: ["x = 19", "x = 17", "x = 5"],
      correct: 0,
    },
    reteach:
      "When two lines and a transversal appear in a diagram, trace a Z-shape to spot alternate interior angles (equal when parallel) and a C-shape to spot same-side interior angles (summing to 180° when parallel). For perpendicular-bisector proofs, never assume PA = PB at the start—that is your conclusion! Instead, mark the three given pieces: equal halves AM = BM, right angles at M, and the shared leg PM, which unlock SAS cleanly.",
    transfer: {
      setting: "In steel railway-bridge bracing",
      prompt:
        "Two horizontal steel bridge girders must remain strictly parallel. A diagonal cross-strut meets the upper girder at an interior 128° angle. What same-side interior angle must the strut form with the lower girder?",
      choices: ["128°", "52°", "38°"],
      correct: 1,
    },
    show: {
      prompt:
        "Point Q lies on the perpendicular bisector of segment CD, with QC = (4x + 7) cm and QD = (6x - 11) cm. Solve for x and compute the exact length QC.",
      choices: [
        "x = 2 and QC = 15 cm",
        "x = 9 and QC = 36 cm",
        "x = 9 and QC = 43 cm",
      ],
      correct: 2,
      rubric: {
        what: "proving and applying vertical-angle, parallel-transversal, and perpendicular-bisector theorems",
        notYet:
          "Sets same-side interior angles equal instead of supplementary, or assumes the conclusion in a perpendicular-bisector proof.",
        partly:
          "Chooses the correct angle or segment theorem, yet makes an algebraic error when isolating the variable or substituting back.",
        yes: "Justifies line-and-angle theorems deductively and solves algebraic parallel-line and perpendicular-bisector tasks accurately.",
      },
    },
  },

  "ccss.math.hsg.co.c.10": {
    materials:
      "parallel-line triangle proof boards, isosceles paper-folding cutouts, midsegment rulers, and centroid balance triangles",
    teach:
      "Core triangle theorems connect interior angles, side symmetry, midpoints, and medians through rigorous proof. Drawing an auxiliary line through vertex C parallel to base AB transfers ∠A and ∠B by alternate interior angles onto a straight angle at C, proving ∠A + ∠B + ∠C = 180°. In an isosceles triangle with AB = AC, bisecting ∠A forms SAS-congruent halves that prove base angles ∠B and ∠C are congruent. Moreover, a midsegment joining two side midpoints is parallel to and half as long as the third side, and the three medians concur at the centroid dividing each median in a 2:1 ratio from vertex to midpoint.",
    guided: {
      prompt:
        "To prove that the interior angles of △ABC sum to 180°, you draw an auxiliary line l through vertex C parallel to side AB. Which theorem transfers ∠A and ∠B to the straight line at C?",
      choices: [
        "Vertical angles formed where sides AC and BC meet base AB",
        "Perpendicular bisectors dividing base AB into two congruent halves",
        "Alternate interior angles formed by transversals AC and BC cutting parallel lines l and AB",
      ],
      correct: 2,
      hint: "Look at the Z-patterns formed between the new line through C and the parallel base AB along sides AC and BC.",
    },
    practice: {
      prompt:
        "In △DEF, M is the midpoint of side DE and N is the midpoint of side DF. If midsegment MN = (2x + 5) cm and third side EF = (6x - 8) cm, what is the exact length of segment MN?",
      choices: ["23 cm", "18 cm", "46 cm"],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each classical triangle theorem on the left to the geometric relationship it establishes on the right.",
      pairs: [
        ["Triangle Interior Angle-Sum Theorem", "Angles sum to 180° via an auxiliary line parallel to one side"],
        ["Isosceles Triangle Theorem (AB = AC)", "Base angles opposite the congruent sides are congruent"],
        ["Triangle Midsegment Theorem", "Segment linking two midpoints is parallel to and half the third side"],
        ["Centroid Concurrency Theorem", "Medians meet at one point located 2/3 of the way from vertex to midpoint"],
      ],
    },
    check: {
      prompt:
        "Isosceles triangle PQR has congruent sides PQ = PR and vertex angle ∠P = 38°. What is the exact degree measure of base angle ∠Q?",
      choices: ["38°", "71°", "142°"],
      correct: 1,
    },
    reteach:
      "Keep the ratios in triangle theorems clear by sketching quick labels on a triangle: for a midsegment, write 'half' on the short middle bar and 'double' on the parallel bottom base so you set 2(midsegment) = base. For a centroid G on median XM, mark 2 parts from vertex X to G and 1 part from G to midpoint M—making 3 total parts along the full median.",
    transfer: {
      setting: "In residential A-frame roof carpentry",
      prompt:
        "Framers attach a horizontal collar tie linking the midpoints of two sloping rafters directly above a 14.4 m attic floor joist. According to the Triangle Midsegment Theorem, what are the length and alignment of the collar tie?",
      choices: [
        "9.6 m long and perpendicular to the attic floor joist",
        "14.4 m long and parallel to the attic floor joist",
        "7.2 m long and parallel to the attic floor joist",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Point G is the centroid of △XYZ, lying on median XM where M is the midpoint of YZ. If XG = (3x + 2) in and GM = (x + 5) in, determine the total length of median XM.",
      choices: ["39 in", "26 in", "13 in"],
      correct: 0,
      rubric: {
        what: "proving and applying triangle angle-sum, isosceles base-angle, midsegment, and centroid-ratio theorems",
        notYet:
          "Sets a midsegment equal to the third side or treats the centroid as the midpoint of a median instead of a 2:1 division point.",
        partly:
          "Writes the correct proportionality equation for the midsegment or centroid, while reporting only one sub-segment instead of the requested length.",
        yes: "Proves and applies angle-sum, isosceles, midsegment, and 2:1 centroid relationships with complete algebraic accuracy.",
      },
    },
  },

  "ccss.math.hsg.co.c.11": {
    materials:
      "hinged parallelogram linkages, diagonal-proof triangle cutouts, coordinate-quadrilateral grids, and carpenter-square models",
    teach:
      "Every classic property of a parallelogram flows logically from its definition—two pairs of parallel opposite sides—plus triangle congruence. Drawing diagonal AC in parallelogram ABCD yields two pairs of alternate interior angles (∠BAC ≅ ∠DCA and ∠BCA ≅ ∠DAC) sharing side AC, proving △ABC ≅ △CDA by ASA and therefore establishing congruent opposite sides and congruent opposite angles. Drawing both diagonals creates ASA-congruent vertical triangles proving diagonals bisect each other; additionally, if diagonals AC and BD have equal length, SSS proves △ABC ≅ △DCB so supplementary angles ∠B and ∠C must each equal 90°, confirming a rectangle.",
    guided: {
      prompt:
        "In proving that opposite sides of parallelogram ABCD are congruent after drawing diagonal AC, which criterion establishes △ABC ≅ △CDA directly from parallel sides?",
      choices: [
        "ASA, using two pairs of alternate interior angles and the shared reflexive diagonal AC",
        "SSS, using given congruent opposite sides before the theorem is proven",
        "HL, because every diagonal of a parallelogram forms right angles with the sides",
      ],
      correct: 0,
      hint: "Look at the angles on opposite sides of diagonal AC formed by the two pairs of parallel edges AB || CD and AD || BC.",
    },
    practice: {
      prompt:
        "Diagonals PR and QS of parallelogram PQRS intersect at point E. If PE = (4x - 5) cm and ER = (2x + 11) cm, what is the full length of diagonal PR?",
      choices: ["27 cm", "54 cm", "16 cm"],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each parallelogram triangle-proof step on the left to the exact quadrilateral property it establishes on the right.",
      pairs: [
        ["△ABC ≅ △CDA by ASA along diagonal AC", "Opposite sides and opposite angles are congruent"],
        ["△AEB ≅ △CED by ASA at diagonal intersection E", "Diagonals bisect each other"],
        ["Parallelogram with AC = BD yields △ABC ≅ △DCB by SSS", "All four angles are 90° (rectangle criterion)"],
        ["Same-side interior angles ∠A and ∠B between AD || BC", "Consecutive interior angles are supplementary"],
      ],
    },
    check: {
      prompt:
        "Parallelogram JKLM has opposite angles ∠J = (5x - 14)° and ∠L = (3x + 26)°. Solve for x and find the degree measure of consecutive angle ∠K.",
      choices: ["86°", "104°", "94°"],
      correct: 2,
    },
    reteach:
      "Think of a parallelogram's diagonals as proof engines: one diagonal cuts the shape into two ASA-congruent triangles (proving opposite sides and opposite angles match), while two diagonals cut it into four triangles whose opposite pairs match by ASA (proving the crossing point is the midpoint of both diagonals). Remember the rectangle test visually: push a flexible rectangular frame sideways into a leaning parallelogram—one diagonal stretches longer while the other shrinks shorter, so equal diagonals snap the corners back to 90°.",
    transfer: {
      setting: "In finish carpentry door framing",
      prompt:
        "A cabinetmaker builds a wooden frame whose top and bottom rails both measure 90 cm and whose left and right stiles both measure 210 cm (guaranteeing a parallelogram). What single measurement test proves all four corners are exact 90° right angles?",
      choices: [
        "Verify that both corner-to-corner diagonals have identical length, confirming the parallelogram is a rectangle",
        "Verify that the two diagonals cross at an acute angle near the center of the frame",
        "Verify that the sum of all four edge lengths equals 600 cm",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "In parallelogram WXYZ, the two diagonals have algebraic lengths WY = (7x - 9) m and XZ = (4x + 15) m. Find the value of x and the exact diagonal length that guarantee WXYZ is a rectangle.",
      choices: [
        "x = 6 and diagonal length = 33 m",
        "x = 8 and diagonal length = 47 m",
        "x = 8 and diagonal length = 94 m",
      ],
      correct: 1,
      rubric: {
        what: "proving parallelogram side, angle, and diagonal theorems and applying the equal-diagonal rectangle test",
        notYet:
          "Sets consecutive angles equal or assumes parallelogram diagonals are always congruent without checking the rectangle condition.",
        partly:
          "Solves for the variable using a valid parallelogram property, yet reports a half-diagonal or opposite angle instead of the target measure.",
        yes: "Justifies parallelogram properties via triangle congruence and applies bisected-diagonal and equal-diagonal tests accurately.",
      },
    },
  },

  "ccss.math.hsg.co.d.12": {
    materials:
      "safety compasses, unmarked straightedges, translucent patty-paper folding sheets, and construction-step cards",
    teach:
      "Formal Euclidean constructions replace measuring rulers and protractors with exact compass-radius transfers whose accuracy is guaranteed by triangle congruence. Every compass arc encodes congruent segments of length r. For example, bisecting ∠ABC strikes an arc of radius r from B intersecting both rays at D and E (BD = BE), then strikes equal-radius arcs from D and E meeting at F (DF = EF); SSS proves △BDF ≅ △BEF, forcing ray BF to divide ∠ABC into two equal angles. The same congruence logic justifies copying angles, constructing perpendicular bisectors, and drawing parallel lines.",
    guided: {
      prompt:
        "While bisecting ∠ABC with a compass, equal arcs from B mark D on ray BA and E on ray BC, and equal arcs from D and E intersect at F. Which congruence criterion proves ray BF bisects ∠ABC?",
      choices: [
        "ASA, because right angles are constructed at D and E automatically",
        "SSS, because BD = BE, DF = EF, and shared segment BF = BF give △BDF ≅ △BEF",
        "SAS, because ∠DBF and ∠EBF are measured equal with a protractor first",
      ],
      correct: 1,
      hint: "List all three pairs of segments that the compass settings and shared ray force to have identical lengths.",
    },
    practice: {
      prompt:
        "When constructing the perpendicular bisector of segment AB, why must the compass opening used from endpoints A and B be strictly larger than half the length of AB?",
      choices: [
        "Any opening smaller than AB prevents drawing a straight line with an unmarked straightedge",
        "A radius exceeding half of AB forces the resulting line to pass directly through endpoint A",
        "Equal radii exceeding (1/2)AB ensure the two arcs intersect at two points on opposite sides of AB, forming a rhombus whose diagonals bisect perpendicularly",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each classical Euclidean construction task on the left to its essential compass-and-straightedge procedure on the right.",
      pairs: [
        ["Perpendicular bisector of segment AB", "Strike equal arcs (> half AB) from A and B and connect both crossings"],
        ["Line through external point P parallel to line l", "Draw a transversal through P and copy a corresponding angle at P"],
        ["Perpendicular from external point P to line l", "Mark equidistant points X, Y on l from P, then intersect equal arcs from X, Y"],
        ["Copy angle ∠A onto a new ray", "Transfer one arc radius from A, then transfer the chord width between rays"],
      ],
    },
    check: {
      prompt:
        "To copy ∠ABC onto ray PQ, you draw an arc of radius r from B meeting rays at D and E, draw the same radius r from P meeting PQ at R, then set the compass to span DE and strike an arc from R meeting the previous arc at S. Why does ∠RPS equal ∠ABC?",
      choices: [
        "By SSS congruence, △BDE ≅ △PRS because BD = PR = r, BE = PS = r, and chord DE = RS",
        "By parallel-line symmetry, chord DE is automatically parallel to chord RS",
        "By angle addition, both arcs span the exact same 60° sector of a circle",
      ],
      correct: 0,
    },
    reteach:
      "Every time you lock a compass opening and swing an arc, say aloud 'equal radii mean congruent segments.' Almost every classical construction secretly builds either an isosceles triangle or a rhombus: a perpendicular bisector builds a rhombus APBQ whose diagonals always cross at 90° midpoints, and copying an angle builds two SSS-congruent isosceles triangles whose matching vertex angles guarantee exact duplication.",
    transfer: {
      setting: "In civil-site layout with string stakes",
      prompt:
        "Without a transit or protractor, a field engineer must lay out an exact perpendicular line from utility stake P to a straight curb line l using only a measuring cord. Which Euclidean construction works on site?",
      choices: [
        "Stretch the cord from P straight down to the closest-looking curb spot by eye",
        "Swing one cord length from P to mark two curb points X and Y, then swing equal arcs from X and Y to meet at Q so line PQ ⊥ l",
        "Measure 3 m along the curb from one end and connect that mark back to stake P",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A student folds translucent patty paper containing segment AB so endpoint A coincides exactly with endpoint B, then presses a crisp crease. What geometric object is the crease, and what justifies it?",
      choices: [
        "A median of segment AB, because folding preserves only total paper area",
        "A parallel copy of AB, because both endpoints move the same distance",
        "The perpendicular bisector of AB, because paper folding performs a reflection swapping A and B while fixing points equidistant from A and B",
      ],
      correct: 2,
      rubric: {
        what: "executing and justifying formal constructions via compass-and-straightedge, folding, and triangle congruence",
        notYet:
          "Relies on ruler measurements or visual estimation instead of compass-radius or folding invariants.",
        partly:
          "Sequences the physical arcs or folds accurately, yet leaves out the SSS or rhombus congruence reason that proves exactness.",
        yes: "Constructs bisectors, copies, perpendiculars, and parallels precisely and justifies every step with congruence reasoning.",
      },
    },
  },

  "ccss.math.hsg.co.d.13": {
    materials:
      "compasses, straightedges, unit-circle construction sheets, and regular-polygon central-angle cards",
    teach:
      "Inscribing a regular polygon inside a circle means placing all vertices on the circumference at equal central-angle increments of 360° / n. Leaving the compass set to the circle's exact radius r and stepping six consecutive arcs around the rim forms six equilateral triangles with 60° central angles, producing an inscribed regular hexagon of side length r. Connecting every second vertex of that hexagon spans 120° arcs to form an inscribed equilateral triangle. To inscribe a square, draw any diameter and construct its perpendicular bisector to create four 90° arcs whose endpoints are the square's vertices.",
    guided: {
      prompt:
        "Why does walking a compass set to the circle's radius r around the circumference produce exactly six equally spaced vertices of an inscribed regular hexagon?",
      choices: [
        "Each chord equals half the diameter, so six chords equal three times the circumference",
        "The perpendicular bisector of any radius always splits a circle into six 45° sectors",
        "Each chord of length r forms an equilateral triangle with two radii of length r, fixing a 60° central angle and 360° / 60° = 6 sides",
      ],
      correct: 2,
      hint: "Connect the center of the circle to both endpoints of one radius-length chord and identify the type of triangle formed.",
    },
    practice: {
      prompt:
        "Suppose you have already marked consecutive vertices A, B, C, D, E, and F of a regular hexagon inscribed in circle O. How can you draw an inscribed equilateral triangle using only a straightedge?",
      choices: [
        "Connect alternating vertices A, C, and E (or B, D, and F) to span three equal 120° arcs",
        "Connect consecutive vertices A, B, and C to form three congruent 60° chords",
        "Connect opposite diameters AD, BE, and CF to enclose three right triangles",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each inscribed regular polygon on the left to the central angle and construction move that produces it on the right.",
      pairs: [
        ["Inscribed regular hexagon", "60° central angles by stepping compass radius r six times around rim"],
        ["Inscribed equilateral triangle", "120° central angles by joining every second vertex of the hexagon"],
        ["Inscribed square", "90° central angles by constructing a diameter and its perpendicular bisector"],
        ["Inscribed regular dodecagon (12-gon)", "30° central angles by bisecting each 60° arc of the regular hexagon"],
      ],
    },
    check: {
      prompt:
        "A circle has radius 10 cm. What are the exact side lengths of an inscribed regular hexagon and an inscribed square constructed inside this circle?",
      choices: [
        "Hexagon side = 10√2 cm and square side = 10 cm",
        "Hexagon side = 10 cm and square side = 10√2 cm",
        "Hexagon side = 5√3 cm and square side = 20 cm",
      ],
      correct: 1,
    },
    reteach:
      "Remember the two master engines for circle-inscribed regular polygons: Engine 1 (radius stepping) divides 360° into six 60° arcs, immediately unlocking the regular hexagon (every vertex) and the equilateral triangle (every second vertex). Engine 2 (perpendicular diameters) divides 360° into four 90° arcs, immediately unlocking the square—and bisecting those 90° arcs unlocks the regular octagon as well.",
    transfer: {
      setting: "In precision machine-flange layout",
      prompt:
        "A machinist must lay out four bolt holes forming an exact square inscribed in a circular steel flange of radius 12 cm using only a scribe compass and unmarked straightedge. Which procedure guarantees exact 90° bolt spacing?",
      choices: [
        "Step the 12 cm radius around the flange four times and drill at each arc mark",
        "Draw any two random chords of length 12 cm and mark their four endpoints",
        "Draw one diameter through the center, construct its perpendicular bisector for a second diameter, and mark the four rim intersections",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "An equilateral triangle is inscribed in a circle of radius 8 cm by linking every second vertex of an inscribed regular hexagon. What central angle does each side subtend, and what is the exact side length of the triangle?",
      choices: [
        "Central angle 120° and side length 8√3 cm",
        "Central angle 120° and side length 16 cm",
        "Central angle 60° and side length 8√2 cm",
      ],
      correct: 0,
      rubric: {
        what: "constructing inscribed equilateral triangles, squares, and regular hexagons and deriving their exact circle-chord geometry",
        notYet:
          "Steps the compass radius four times for a square or confuses hexagon side length with circle diameter.",
        partly:
          "Executes the construction steps for the hexagon, triangle, or square accurately, while miscalculating a radical chord length.",
        yes: "Constructs all three inscribed regular polygons cleanly using radius stepping and perpendicular diameters, and justifies their central angles and side lengths.",
      },
    },
  },

  // =========================================================================
  // GEOMETRIC MEASUREMENT & DIMENSION (4 skills)
  // =========================================================================

  "ccss.math.hsg.gmd.a.1": {
    materials:
      "dissected circle-sector foam wedges, 3-pyramid dissection cube models, polygon-limit slider cards, and formula proof mats",
    teach:
      "Circle and solid measurement formulas arise from geometric dissections and limiting polygons rather than arbitrary rules. Slicing a circle of radius r and circumference 2πr into n identical thin sectors and alternating them tip-up and tip-down forms a scalloped parallelogram whose base approaches half the circumference (πr) and whose height approaches r, yielding A = πr^2. In three dimensions, a cube of edge s partitions cleanly into three congruent square pyramids sharing one corner vertex, establishing V = (1/3)Bh; letting regular n-gon bases approach a circle then yields cylinder volume πr^2h and cone volume (1/3)πr^2h.",
    guided: {
      prompt:
        "A circular disk of radius r is sliced into 64 identical narrow wedges and arranged alternating up and down into an approximate rectangle. What dimensions does that rectangle approach as the number of wedges grows?",
      choices: [
        "Base length πr and height r, enclosing area πr^2",
        "Base length 2πr and height r, enclosing area 2πr^2",
        "Base length πr and height 2r, enclosing area 2πr^2",
      ],
      correct: 0,
      hint: "Half of the circular rim forms the top edge and half forms the bottom edge, while each wedge's straight cut runs from center to rim.",
    },
    practice: {
      prompt:
        "Drawing the three space diagonals from one corner of a cube of edge s splits the cube into three congruent oblique square pyramids that fill the cube with no gaps. Which volume formula does this dissection justify?",
      choices: [
        "V = (1/2)Bh, because each diagonal bisects a square face",
        "V = (1/3)Bh, because three identical pyramids of base s^2 and height s pack total volume s^3",
        "V = (1/4)Bh, because each pyramid has four triangular faces",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each classical measurement formula on the left to the dissection or limiting argument that accounts for it on the right.",
      pairs: [
        ["Circle area A = πr^2", "Interleaving thin sectors into a limiting rectangle of πr by r"],
        ["Cylinder volume V = πr^2h", "Regular n-gon prisms whose base area approaches πr^2 as n grows"],
        ["Pyramid volume V = (1/3)Bh", "Dissecting a cube into three congruent square pyramids at one corner"],
        ["Cone volume V = (1/3)πr^2h", "Regular n-gon pyramids whose base approaches a circle as n grows"],
      ],
    },
    check: {
      prompt:
        "As the number of sides n of a regular polygon inscribed inside a circle of radius r grows without bound, how does its area formula A = (1/2)(perimeter)(apothem) lead to A = πr^2?",
      choices: [
        "The perimeter approaches r and the apothem approaches 2πr, multiplying to πr^2",
        "Both perimeter and apothem approach πr, squaring to π^2r^2",
        "The perimeter approaches circumference 2πr and the apothem approaches radius r, giving (1/2)(2πr)(r) = πr^2",
      ],
      correct: 2,
    },
    reteach:
      "Whenever you forget a factor like 1/2 or 1/3 in a geometry formula, run the mental dissection film. For a circle, peel half the boundary along the bottom (πr) and stand one radius tall (r) -> πr^2. For any pointed solid (pyramid or cone), remember that three identical copies pack into the matching flat-topped prism or cylinder of equal base and height -> always multiply the prism or cylinder volume by 1/3.",
    transfer: {
      setting: "In industrial hopper packaging",
      prompt:
        "A food engineer compares a cylindrical grain drum and a conical filling funnel that share the exact same circular base radius r and identical vertical height h. Based on the limiting-pyramid argument, how many full conical funnels fill one cylindrical drum?",
      choices: [
        "Exactly 3 full cones, because V_cone = (1/3)πr^2h equals one-third of V_cylinder",
        "Exactly 2 full cones, because a triangular cross-section has half a rectangle's area",
        "Exactly 4 full cones, because radial cross-sections narrow quadratically near the tip",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A circle with circumference 16π cm and radius 8 cm is partitioned into thin sectors rearranged into a near-parallelogram. What are its limiting base, height, and area, and why is a limiting process necessary?",
      choices: [
        "Base 16π cm, height 8 cm, area 128π cm^2; sectors align exactly with 4 cuts",
        "Base 8π cm, height 8 cm, area 64π cm^2; the curved scalloped edges flatten into straight parallel segments only as sector count approaches infinity",
        "Base 8π cm, height 4 cm, area 32π cm^2; every finite sector already has straight outer edges",
      ],
      correct: 1,
      rubric: {
        what: "explaining circle, cylinder, pyramid, and cone measurement formulas through dissections and polygon limits",
        notYet:
          "Recites memorized formulas without connecting them to sector rearrangements, cube dissections, or polygonal limits.",
        partly:
          "Describes a dissection or limiting polygon accurately, yet misstates a limiting dimension such as using full circumference instead of half.",
        yes: "Justifies circle, cylinder, pyramid, and cone formulas coherently using sector dissections, three-pyramid packing, and n-gon limits.",
      },
    },
  },

  "ccss.math.hsg.gmd.a.2": {
    materials:
      "stacked-coin oblique cylinder models, hemisphere-and-hollowed-cylinder acrylic demonstration kits, cross-section slice cards, and rulers",
    teach:
      "Cavalieri's principle states that if two solids lie between two parallel planes separated by perpendicular height h and every plane parallel to the bases intersects both solids in cross-sections of equal area, then the two solids have identical volumes. Tilting a stack of coins shifts each slice sideways without altering its area or perpendicular height, proving an oblique cylinder still has volume πr^2h. Likewise, slicing a hemisphere of radius r at height y yields a circular disk of radius √(r^2 - y^2) and area π(r^2 - y^2), matching the ring cross-section of a radius-r, height-r cylinder minus an inverted cone, proving V_hemisphere = (2/3)πr^3 and V_sphere = (4/3)πr^3.",
    guided: {
      prompt:
        "A hemisphere of radius r sits beside a cylinder of radius r and height r with an inverted cone of radius r and height r removed. When a horizontal plane cuts both solids at height y above their bases (0 ≤ y ≤ r), what is the shared cross-sectional area?",
      choices: [
        "π(r - y)^2",
        "π(r^2 - y^2)",
        "2π(r^2 - y^2)",
      ],
      correct: 1,
      hint: "For the hemisphere, use the Pythagorean Theorem on right triangle legs y and slice radius x with hypotenuse r; for the cylinder minus cone, subtract the inner disk πy^2 from the outer disk πr^2.",
    },
    practice: {
      prompt:
        "An oblique triangular prism has a base area of 28 cm^2, a slanted lateral edge of 15 cm, and a perpendicular vertical altitude of 12 cm between its parallel bases. By Cavalieri's principle, what is its exact volume?",
      choices: ["420 cm^3", "112 cm^3", "336 cm^3"],
      correct: 2,
    },
    sort: {
      prompt:
        "Classify each pair of solids sitting between parallel planes at height h using Cavalieri's principle.",
      pairs: [
        ["Right cylinder (r=4, h=10) and oblique cylinder (r=4, vertical h=10)", "Equal volume; every horizontal slice has area 16π"],
        ["Hemisphere (r=6) and cylinder (r=6, h=6) minus cone (r=6, h=6)", "Equal volume; every slice at height y has area π(36 - y^2)"],
        ["Square pyramid (base 6×6, h=9) and triangular pyramid (base area 36, h=9)", "Equal volume; similar slices scale identically at every height"],
        ["Right cylinder (r=4, h=10) and right cone (r=4, h=10)", "Unequal volume; cone slices shrink quadratically while cylinder slices stay fixed"],
      ],
    },
    check: {
      prompt:
        "In Cavalieri's sphere derivation, an inverted cone of radius 9 cm and height 9 cm is carved out of a cylinder of radius 9 cm and height 9 cm. What exact volume equals the remaining hollowed solid (hemisphere), and what does doubling it yield for the full sphere?",
      choices: [
        "Hemisphere = 486π cm^3 and full sphere = 972π cm^3",
        "Hemisphere = 729π cm^3 and full sphere = 1458π cm^3",
        "Hemisphere = 243π cm^3 and full sphere = 486π cm^3",
      ],
      correct: 0,
    },
    reteach:
      "Picture a fresh deck of playing cards resting squarely on a desk versus pushed sideways into a slanted stack. Every single card keeps the exact same flat area, and the perpendicular height of the deck never changes—so the volume of paper is unchanged even though the side edges lean longer! Always use perpendicular height between the parallel base planes, never the slanted edge length, when applying Cavalieri's principle.",
    transfer: {
      setting: "In slanted architectural tower design",
      prompt:
        "An inclined elevator core leans 15° off vertical over a perpendicular rise of 35 m. At every horizontal elevation, its interior floor slice is an exact 3 m × 4 m rectangle. What is the exact interior volume of the core?",
      choices: ["350 m^3", "420 m^3", "435 m^3"],
      correct: 1,
    },
    show: {
      prompt:
        "A horizontal plane slices a hemisphere of radius 5 cm at height y = 3 cm above its flat circular base. Compute the area of that hemisphere slice and compare it to the cylinder-minus-cone slice at y = 3 cm.",
      choices: [
        "Hemisphere slice = 4π cm^2 and hollowed-cylinder slice = 16π cm^2",
        "Hemisphere slice = 16π cm^2 and hollowed-cylinder slice = 25π cm^2",
        "Both cross-sections have exact area 16π cm^2, since π(5^2 - 3^2) = 16π",
      ],
      correct: 2,
      rubric: {
        what: "applying Cavalieri's principle to justify oblique-solid volumes and the sphere volume formula via equal cross-sections",
        notYet:
          "Multiplies base area by slanted lateral edge instead of perpendicular height, or compares slice perimeters instead of slice areas.",
        partly:
          "States Cavalieri's equal-slice condition accurately, yet makes an algebraic slip computing the hemisphere or annulus cross-sectional area.",
        yes: "Verifies equal cross-sectional areas at arbitrary height y and derives oblique-solid and sphere volumes rigorously.",
      },
    },
  },

  "ccss.math.hsg.gmd.a.3": {
    materials:
      "3D geometric solid sets (cylinder, cone, pyramid, sphere), formula reference cards, Pythagorean-height diagrams, and scientific calculators",
    teach:
      "Solving high-school 3D volume problems requires selecting the exact formula—cylinder πr^2h, pyramid (1/3)Bh, cone (1/3)πr^2h, or sphere (4/3)πr^3—and converting given clues like diameter, base perimeter, or slant height before substituting. When a composite solid combines shapes, add disjoint volumes or subtract hollow cutouts cleanly. For example, a grain silo made of a cylinder (r = 6 m, h = 10 m) topped by a hemisphere (r = 6 m) encloses π(36)(10) + (2/3)π(216) = 360π + 144π = 504π m^3.",
    guided: {
      prompt:
        "A right circular cone has a base diameter of 12 cm and a slant height of 10 cm. Find its perpendicular height first, then calculate its exact volume.",
      choices: [
        "120π cm^3",
        "288π cm^3",
        "96π cm^3",
      ],
      correct: 2,
      hint: "Halve the diameter to get radius 6 cm, apply 6^2 + h^2 = 10^2 to find vertical height h, then substitute into (1/3)πr^2h.",
    },
    practice: {
      prompt:
        "A square-based pyramid has a base perimeter of 40 m and a vertical altitude of 15 m. What is the exact volume of this pyramid?",
      choices: ["500 m^3", "1,500 m^3", "200 m^3"],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each three-dimensional solid on the left to its exact volume on the right.",
      pairs: [
        ["Right cylinder with radius 4 cm and height 9 cm", "144π cm^3"],
        ["Right cone with radius 6 cm and height 7 cm", "84π cm^3"],
        ["Solid sphere with radius 3 cm", "36π cm^3"],
        ["Rectangular pyramid with base 9 cm × 8 cm and height 10 cm", "240 cm^3"],
      ],
    },
    check: {
      prompt:
        "A spherical storage vessel has an exact interior volume of 288π ft^3. Solve for the vessel's exact radius r.",
      choices: ["r = 9 ft", "r = 6 ft", "r = 12 ft"],
      correct: 1,
    },
    reteach:
      "Before touching a calculator, run a three-item pre-flight checklist on every volume problem: (1) Am I given radius or diameter? Halve diameters immediately. (2) Am I given vertical height or slant height? Use a^2 + b^2 = c^2 to recover vertical height whenever slant height is given. (3) Is the solid flat-topped (no 1/3), pointed (1/3 factor), or spherical (4/3 for full sphere, 2/3 for hemisphere)? Checking those three items prevents nearly every volume mistake.",
    transfer: {
      setting: "In chemical tank engineering",
      prompt:
        "A cylindrical pressure tank of radius 3 m and cylindrical body length 8 m is capped at both ends by congruent hemispheres of radius 3 m. What is the exact total interior capacity of the tank?",
      choices: ["90π m^3", "144π m^3", "108π m^3"],
      correct: 2,
    },
    show: {
      prompt:
        "A cylindrical glass beaker of radius 5 cm holds water at a depth of 12 cm. Three solid glass marbles, each a sphere of radius 2 cm, sink completely to the bottom without spilling water. By exactly how many centimeters does the water level rise?",
      choices: ["1.28 cm", "0.43 cm", "3.84 cm"],
      correct: 0,
      rubric: {
        what: "applying cylinder, pyramid, cone, and sphere volume formulas to solve direct, inverse, and composite problems",
        notYet:
          "Substitutes diameter for radius, uses slant height as vertical height, or omits the 1/3 or 4/3 coefficients.",
        partly:
          "Computes individual component volumes accurately, yet overlooks a multi-step conversion such as dividing displaced volume by base area.",
        yes: "Recovers missing radii and vertical heights accurately and solves direct, inverse, and composite volume problems cleanly.",
      },
    },
  },

  "ccss.math.hsg.gmd.b.4": {
    materials:
      "clear fillable 3D acrylic solids, clay slicing wires, cardstock rotation spinners on wooden dowels, and coordinate-axis nets",
    teach:
      "Spatial reasoning connects 2D flat figures with 3D solids through slicing (cross-sections) and sweeping (solids of revolution). Cutting a cylinder parallel to its base leaves a circle, cutting straight down through its axis leaves a rectangle, and cutting obliquely across its curved side leaves an ellipse. Reversing direction, spinning a 2D figure 360° around a line sweeps every point along a circular path: a right triangle spun about one leg generates a cone, a semicircle spun about its diameter generates a sphere, and a rectangle separated by a gap from the rotation axis generates a hollow cylindrical tube.",
    guided: {
      prompt:
        "A right triangle with legs measuring 5 cm and 12 cm is rotated a full 360° around its 12 cm leg. Identify the resulting 3D solid along with its exact base radius and height.",
      choices: [
        "Right circular cone with base radius 5 cm and vertical height 12 cm",
        "Right circular cone with base radius 12 cm and vertical height 5 cm",
        "Right circular cylinder with base radius 5 cm and vertical height 12 cm",
      ],
      correct: 0,
      hint: "The edge lying directly on the rotation axis stays fixed as the height, while the perpendicular leg sweeps out the circular base.",
    },
    practice: {
      prompt:
        "A flat plane slices through a solid cube obliquely so that it passes through the midpoints of six distinct edges, intersecting all six faces of the cube. What 2D polygon appears as the cross-section?",
      choices: [
        "A square congruent to one face of the cube",
        "A regular hexagon with all six sides equal to (√2 / 2) times the cube edge",
        "A regular octagon cutting every edge of the cube once",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each 2D revolution or 3D planar slice on the left to the exact geometric object it produces on the right.",
      pairs: [
        ["Revolve a semicircle 360° around its diameter", "Solid sphere"],
        ["Revolve a right trapezoid 360° around its perpendicular leg", "Frustum of a right circular cone"],
        ["Slice a square pyramid with a plane parallel to its base", "Square similar to the base"],
        ["Slice a right cylinder perpendicularly through its center axis", "Rectangle of width 2r and height h"],
      ],
    },
    check: {
      prompt:
        "The rectangle with vertices (2, 0), (5, 0), (5, 7), and (2, 7) is revolved 360° around the y-axis. Describe the generated solid and find its exact volume.",
      choices: [
        "Solid cylinder of radius 3 and height 7 with volume 63π cubic units",
        "Hollow cylinder of outer radius 5 and inner radius 2 with volume 63π cubic units",
        "Hollow cylinder of outer radius 5, inner radius 2, and height 7 with volume 147π cubic units",
      ],
      correct: 2,
    },
    reteach:
      "To predict any solid of revolution without guessing, trace just the top, bottom, and outer boundary of the 2D shape and mirror it directly across the axis of rotation—that silhouette shows the exact 3D outline immediately. Every horizontal line segment perpendicular to a vertical axis sweeps a circular disk (if it touches the axis) or a flat washer ring (if there is empty space between the region and the axis).",
    transfer: {
      setting: "In diagnostic CT medical imaging",
      prompt:
        "A radiologist examines a straight cylindrical arterial segment first with scan planes perpendicular to the vessel's axis, then tilts the scanner plane 30° obliquely across the curved wall without hitting either flat end. How do the 2D cross-section images change?",
      choices: [
        "They shift from circular cross-sections to elliptical cross-sections",
        "They shift from circular cross-sections to rectangular cross-sections",
        "They remain identical circles of unchanged diameter at every tilt angle",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Right triangle ABC has vertices A(0, 0), B(4, 0), and C(0, 6). Compare the exact volumes of the cones generated when △ABC is revolved 360° around the y-axis versus around the x-axis.",
      choices: [
        "Both revolutions produce identical cones with exact volume 32π cubic units",
        "Revolving around the y-axis gives 32π cubic units, while revolving around the x-axis gives 48π cubic units (16π larger)",
        "Revolving around the y-axis gives 48π cubic units, while revolving around the x-axis gives 32π cubic units",
      ],
      correct: 1,
      rubric: {
        what: "identifying 2D cross-sections of 3D solids and determining solids of revolution along with their dimensions and volumes",
        notYet:
          "Swaps radius and height when rotating around an axis or overlooks the hollow core created by a gap from the rotation line.",
        partly:
          "Names the rotated solid or planar slice accurately, yet miscalculates an annular or cone volume after identifying the shape.",
        yes: "Predicts planar cross-sections and solids of revolution accurately and computes their resulting dimensions and volumes.",
      },
    },
  },

  // =========================================================================
  // MODELING WITH GEOMETRY (3 skills)
  // =========================================================================

  "ccss.math.hsg.mg.a.1": {
    materials:
      "real-world architectural blueprints, composite-solid modeling worksheets, caliper diagrams, and unit-conversion cards",
    teach:
      "Geometric modeling translates complex physical objects into clean single or composite shapes whose known formulas answer real measurement questions. A flat running track separates neatly into a central rectangle plus two congruent semicircles (one full circle), while a tapered tree trunk is better captured by a conical frustum than a single uniform cylinder. Strong modelers always identify which physical features—such as wall thickness, bark roughness, or decorative chamfers—their geometric approximation simplifies away.",
    guided: {
      prompt:
        "An athletic track consists of two parallel 85 m straightaways joined by two semicircular turns of inner radius 36 m. Which composite geometric model yields the inner perimeter of one full lap?",
      choices: [
        "A rectangle of perimeter 2(85 + 36) m, giving 242 m",
        "Two 85 m segments plus one full circle of radius 36 m, giving 170 + 72π ≈ 396.2 m",
        "Two 85 m segments plus two full circles of radius 36 m, giving 170 + 144π ≈ 622.4 m",
      ],
      correct: 1,
      hint: "The two semicircular turns combine to form one complete circumference 2πr, and the interior dashed chord boundaries are not part of the outer lap.",
    },
    practice: {
      prompt:
        "A forestry researcher estimates wood volume in a 12 m pine trunk whose circumference tapers from 1.8 m at the base to 1.2 m at the top. Why is a conical frustum a stronger model than a single cylinder using the base circumference?",
      choices: [
        "A cylinder cannot be used whenever dimensions are measured in meters",
        "A frustum has larger volume than a cylinder of identical base radius and height",
        "A base-radius cylinder ignores taper and systematically overestimates timber volume, whereas a frustum accounts for both end radii",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each real-world object on the left to the geometric shape or composite model that best captures its structure on the right.",
      pairs: [
        ["Standard oval athletic track infield", "Central rectangle flanked by two semicircular regions"],
        ["Round farm silo with a pointed roof", "Right circular cylinder topped by a right circular cone"],
        ["Tapered disposable coffee cup", "Frustum of a right circular cone"],
        ["Rectangular barn with a gabled attic", "Rectangular prism topped by a triangular prism"],
      ],
    },
    check: {
      prompt:
        "A circular concrete patio has diameter 10 m and is surrounded by a flat stone border walkway 2 m wide all around. Which geometric model represents the stone walkway, and what is its exact area?",
      choices: [
        "An annulus with outer radius 7 m and inner radius 5 m, giving area 24π m^2",
        "An annulus with outer radius 12 m and inner radius 10 m, giving area 44π m^2",
        "A circle of radius 7 m minus a square of side 10 m, giving area 49π - 100 m^2",
      ],
      correct: 0,
    },
    reteach:
      "When choosing a geometric model for an unfamiliar physical object, inspect two views: its overhead footprint (circle, rectangle, ring, or stadium shape) and its side profile (straight vertical sides -> prism/cylinder; straight tapered sides -> pyramid/cone/frustum; curved dome -> hemisphere). Decompose multi-part structures into non-overlapping pieces, compute each piece separately, and explicitly note whether the model estimates exterior space or hollow interior capacity.",
    transfer: {
      setting: "In commercial greenhouse climate design",
      prompt:
        "A curved Quonset greenhouse runs 20 m long and has a semicircular cross-section of radius 4 m from ground to arched roof. What exact interior air volume must the heating system condition?",
      choices: ["320π m^3", "160π m^3", "80π m^3"],
      correct: 1,
    },
    show: {
      prompt:
        "An obelisk monument is modeled as a 4 m × 4 m × 10 m square prism capped by a square pyramid of base 4 m × 4 m and vertical height 3 m. Find the total modeled volume and state one modeling assumption.",
      choices: [
        "Total volume 208 m^3, assuming the capstone is a rectangular prism of height 3 m",
        "Total volume 176 m^3, assuming the monument has circular horizontal cross-sections",
        "Total volume 176 m^3, assuming solid stone throughout without hollow chambers or carved bevel cutouts",
      ],
      correct: 2,
      rubric: {
        what: "selecting geometric shapes and composite solids to model physical objects and stating modeling assumptions",
        notYet:
          "Selects a mismatched solid model or forgets to halve a diameter or half-cylinder factor when computing measures.",
        partly:
          "Decomposes the real object into appropriate geometric shapes accurately, yet omits clear articulation of model limitations or assumptions.",
        yes: "Chooses fitting single or composite geometric models, computes accurate measurements, and explains physical idealizations clearly.",
      },
    },
  },

  "ccss.math.hsg.mg.a.2": {
    materials:
      "material-density data tables, scaled map-grid overlays, graduated-cylinder volume references, and scientific calculators",
    teach:
      "Density connects how much matter or how many items occupy a geometric region: area density equals count divided by area (such as people per km^2 or trees per hectare), and volumetric density equals mass divided by volume (ρ = m / V, such as g/cm^3 or kg/m^3). Rearranging gives mass = ρ × V or V = m / ρ, always verifying that linear units match before squaring or cubing. For example, a solid aluminum cylinder of radius 3 cm and height 10 cm has volume 90π ≈ 282.74 cm^3; multiplying by aluminum's density 2.7 g/cm^3 yields about 763.4 g.",
    guided: {
      prompt:
        "A rectangular wildlife reserve measures 6 km by 4.5 km and supports a population of 1,215 white-tailed deer. What is the deer population density in deer per square kilometer?",
      choices: [
        "115.7 deer/km^2",
        "58 deer/km^2",
        "45 deer/km^2",
      ],
      correct: 2,
      hint: "Compute the rectangular area in square kilometers first (6 × 4.5), then divide the 1,215 deer by that total area.",
    },
    practice: {
      prompt:
        "A solid rectangular brass bar measures 4 cm × 5 cm × 25 cm and has a material density of 8.5 g/cm^3. What is the exact mass of this brass bar in kilograms?",
      choices: ["4.25 kg", "42.5 kg", "0.59 kg"],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each area-density or volume-density modeling scenario on the left to its exact computed result on the right.",
      pairs: [
        ["4,800 concertgoers inside a 60 m × 40 m plaza", "2 people per m^2"],
        ["Solid steel cube of edge 10 cm at density 7.8 g/cm^3", "7,800 g (7.8 kg)"],
        ["21,600 kg block of granite at density 2,700 kg/m^3", "8 m^3 volume"],
        ["12-hectare pine stand at density 350 trees/hectare", "4,200 pine trees"],
      ],
    },
    check: {
      prompt:
        "A rectangular container with interior dimensions 12 cm × 10 cm × 5 cm is filled completely with 720 g of liquid epoxy resin. What is the exact volumetric density of the resin?",
      choices: ["0.83 g/cm^3", "1.2 g/cm^3", "26.7 g/cm^3"],
      correct: 1,
    },
    reteach:
      "Write units right alongside every number in a density calculation so dimensional analysis catches errors immediately. If density is stated in g/cm^3, your volume must be in cm^3—never multiply cm^3 by kg/m^3 without converting first (remember 1 m^3 = 1,000,000 cm^3 and 1 kg = 1,000 g). Treat the formula triangle m = ρV just like distance = rate × time: density is the packing rate per unit area or volume.",
    transfer: {
      setting: "In municipal event crowd safety",
      prompt:
        "City planners compare two festival sites: Rectangular Lawn A (50 m × 30 m) holds 2,700 guests, while Circular Lawn B (radius 25 m, using π ≈ 3.14) holds 3,140 guests. Which lawn has the higher crowd density, and what are both densities?",
      choices: [
        "Lawn B is denser (1.8 vs. 1.6 people/m^2)",
        "Both lawns have identical crowd density (1.7 people/m^2)",
        "Lawn A is denser (1.8 vs. 1.6 people/m^2)",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A solid cylindrical copper rod has radius 2 cm, length 50 cm, and density 8.96 g/cm^3. Using π ≈ 3.14, compute its volume and approximate mass in kilograms.",
      choices: [
        "Volume 628 cm^3 and mass approximately 5.63 kg",
        "Volume 314 cm^3 and mass approximately 2.81 kg",
        "Volume 628 cm^3 and mass approximately 70.1 kg",
      ],
      correct: 0,
      rubric: {
        what: "applying area-based and volume-based density formulas with consistent unit conversions in geometric models",
        notYet:
          "Divides area or volume by mass/count instead of mass/count by space, or overlooks gram-to-kilogram conversion.",
        partly:
          "Computes the geometric area or volume accurately, yet misapplies the density ratio or unit conversion in the final step.",
        yes: "Calculates areas, volumes, population densities, and material masses accurately with consistent dimensional units.",
      },
    },
  },

  "ccss.math.hsg.mg.a.3": {
    materials:
      "packaging net prototypes, optimization comparison tables, grid-packing circle cutouts, and constraint checklists",
    teach:
      "Geometric design problems balance competing real-world goals—such as minimizing packaging surface area, maximizing usable floor area, or fitting as many cylindrical units into a crate as possible—within strict size, budget, or safety limits. For example, among rectangles with a fixed 40 m perimeter, a 10 m × 10 m square encloses 100 m^2 whereas a 16 m × 4 m strip encloses only 64 m^2. In three dimensions, compact proportions approaching a cube or a cylinder with height equal to diameter minimize material surface area for a fixed volume.",
    guided: {
      prompt:
        "A packaging engineer needs a closed rectangular carton holding exactly 64 in^3 using minimal cardboard. Compare Box A (4 in × 4 in × 4 in) against Box B (8 in × 4 in × 2 in). Which design uses less cardboard, and how much does it save?",
      choices: [
        "Box A saves 16 in^2 of cardboard (96 in^2 versus 112 in^2)",
        "Box B saves 16 in^2 of cardboard (96 in^2 versus 112 in^2)",
        "Both boxes require the exact same 96 in^2 of cardboard because their volumes are equal",
      ],
      correct: 0,
      hint: "Calculate surface area 2(lw + lh + wh) for each box separately, then subtract the smaller area from the larger area.",
    },
    practice: {
      prompt:
        "A rancher uses 120 m of fencing to enclose three sides of a rectangular paddock bordering a straight river (two equal widths w and one length L = 120 - 2w). Comparing widths w = 20 m, w = 30 m, and w = 40 m, which layout maximizes enclosed area?",
      choices: [
        "Width 20 m and length 80 m, enclosing 1,600 m^2",
        "Width 30 m and length 60 m, enclosing 1,800 m^2",
        "Width 40 m and length 40 m, enclosing 1,600 m^2",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each geometric design constraint on the left to the optimal layout or calculation on the right.",
      pairs: [
        ["Maximize rectangular garden area with 48 m perimeter", "12 m × 12 m square enclosing 144 m^2"],
        ["Minimize closed-box surface area for 216 cm^3 volume", "6 cm × 6 cm × 6 cm cube using 216 cm^2"],
        ["Pack 8 cm diameter cans in a 32 cm × 24 cm tray grid", "4 × 3 grid fitting 12 cans per layer"],
        ["Design a 1.5 m vertical ramp rise at max 1:12 slope", "18 m minimum horizontal run"],
      ],
    },
    check: {
      prompt:
        "Two closed cylindrical cans both hold 54π in^3: Can X has radius 3 in and height 6 in, while Can Y has radius 1.5 in and height 24 in. Compare their total surface areas (2πr^2 + 2πrh) to determine which uses less metal.",
      choices: [
        "Can Y uses 22.5π in^2 less metal than Can X (54π vs. 76.5π in^2)",
        "Both cans require identical 54π in^2 of metal because their volumes match",
        "Can X uses 22.5π in^2 less metal than Can Y (54π vs. 76.5π in^2)",
      ],
      correct: 2,
    },
    reteach:
      "Approach every design problem as a structured trade-off table with three columns: Candidate Dimensions, Constraints Checked (Pass/Fail), and Target Metric (Area, Surface Area, Cost, or Capacity). Eliminate any candidate that breaks a single constraint first, even if its volume or area looks attractive. Among passing designs, remember a classic geometric rule of thumb: squarer shapes minimize perimeter for fixed area, and compact cube-like or height-equals-diameter cylinders minimize surface area for fixed volume.",
    transfer: {
      setting: "In beverage warehouse logistics",
      prompt:
        "A shipping box with interior size 36 cm × 24 cm × 18 cm holds upright cylindrical bottles of diameter 6 cm and height 18 cm arranged in a rectangular grid. How many bottles fit, and what percentage of the box volume is empty air space (use π ≈ 3.14)?",
      choices: [
        "24 bottles fit, leaving 21.5% of the box volume as empty air space",
        "24 bottles fit, leaving 78.5% of the box volume as empty air space",
        "12 bottles fit, leaving 50.0% of the box volume as empty air space",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A courtyard patio must enclose at least 200 m^2 with perimeter at most 60 m and length at most 20 m. Compare Plan P (20 m × 10 m), Plan Q (16 m × 14 m), and Plan R (25 m × 8 m) to select the feasible design with maximum area.",
      choices: [
        "Plan P (20 m × 10 m), because it meets all limits and reaches the maximum area of 200 m^2",
        "Plan Q (16 m × 14 m), because it meets every limit and maximizes area at 224 m^2",
        "Plan R (25 m × 8 m), because it spans the longest courtyard edge while holding 200 m^2",
      ],
      correct: 1,
      rubric: {
        what: "evaluating and optimizing geometric designs against area, surface-area, packing, and dimensional constraints",
        notYet:
          "Selects a candidate that violates a stated perimeter or length limit, or equates equal volume with equal surface area.",
        partly:
          "Identifies the feasible design candidates correctly, yet makes an arithmetic slip in surface area or percentage air space.",
        yes: "Filters candidates rigorously against all stated constraints and justifies the optimal geometric design quantitatively.",
      },
    },
  },

  // =========================================================================
  // EXPRESSING GEOMETRIC PROPERTIES WITH EQUATIONS (7 skills)
  // =========================================================================

  "ccss.math.hsg.gpe.a.1": {
    materials:
      "coordinate circle-locus boards, completing-the-square algebra tiles, Pythagorean distance overlays, and graphing tools",
    teach:
      "The standard equation of a circle comes directly from applying the Pythagorean Theorem to any rim point (x, y) and fixed center (h, k): horizontal leg |x - h| and vertical leg |y - k| satisfy (x - h)^2 + (y - k)^2 = r^2. When an equation arrives in expanded general form—such as x^2 + y^2 - 8x + 6y - 11 = 0—group x-terms and y-terms separately and complete both squares by adding (b/2)^2 to each side: (x^2 - 8x + 16) + (y^2 + 6y + 9) = 11 + 16 + 9 = 36. Factoring yields (x - 4)^2 + (y + 3)^2 = 36, revealing center (4, -3) and radius 6.",
    guided: {
      prompt:
        "Derive the standard-form equation of the circle centered at (-3, 5) that passes through the point (1, 8) using the Pythagorean Theorem.",
      choices: [
        "(x - 3)^2 + (y + 5)^2 = 25",
        "(x + 3)^2 + (y - 5)^2 = 25",
        "(x + 3)^2 + (y - 5)^2 = 5",
      ],
      correct: 1,
      hint: "Compute r^2 = (1 - (-3))^2 + (8 - 5)^2 first, and remember that subtracting negative h = -3 produces (x + 3)^2.",
    },
    practice: {
      prompt:
        "Complete the square on the general circle equation x^2 + y^2 + 10x - 4y - 20 = 0 to recover its exact center and radius.",
      choices: [
        "Center (5, -2) and radius 7",
        "Center (-5, 2) and radius 49",
        "Center (-5, 2) and radius 7",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each circle equation or geometric specification on the left to its exact center and radius on the right.",
      pairs: [
        ["(x - 6)^2 + (y + 1)^2 = 64", "Center (6, -1), radius 8"],
        ["x^2 + (y - 4)^2 = 18", "Center (0, 4), radius 3√2"],
        ["x^2 + y^2 - 6x + 8y = 0", "Center (3, -4), radius 5"],
        ["Circle with diameter endpoints (-2, 3) and (6, 9)", "Center (2, 6), radius 5"],
      ],
    },
    check: {
      prompt:
        "Rewrite x^2 + y^2 - 12x - 2y + 12 = 0 in standard form by completing the square. What are the center and radius?",
      choices: [
        "Center (6, 1) and radius 5",
        "Center (-6, -1) and radius 5",
        "Center (6, 1) and radius 7",
      ],
      correct: 0,
    },
    reteach:
      "Two quick sign-and-square safeguards prevent nearly all circle-equation mistakes: (1) inside (x - h)^2 + (y - k)^2, the center coordinates take the opposite signs of the numbers next to x and y; (2) when completing the square, always add the exact same two squared constants to the right-hand side as you added to the left-hand side, then take the positive square root of the right-hand total to get radius r.",
    transfer: {
      setting: "In cellular broadcast coverage mapping",
      prompt:
        "A signal tower located at map coordinates (7, -4) km covers a circular service zone whose boundary passes through a town hall at (-5, 1) km. Which equation defines the outer coverage circle?",
      choices: [
        "(x + 7)^2 + (y - 4)^2 = 169",
        "(x - 7)^2 + (y + 4)^2 = 169",
        "(x - 7)^2 + (y + 4)^2 = 13",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Convert 2x^2 + 2y^2 + 8x - 16y - 10 = 0 into standard form by dividing out the leading coefficient first and completing both squares. Identify the center and radius.",
      choices: [
        "Center (-4, 8) and radius 9",
        "Center (2, -4) and radius 5",
        "Center (-2, 4) and radius 5",
      ],
      correct: 2,
      rubric: {
        what: "deriving circle equations via the Pythagorean Theorem and completing the square to extract center and radius",
        notYet:
          "Forgets to square the radius, reverses center signs, or leaves out adding completed-square constants to the right side.",
        partly:
          "Completes the square accurately on monic circle equations, yet overlooks dividing out a shared leading coefficient greater than 1.",
        yes: "Applies distance derivation and completing the square accurately—including non-monic forms—to identify center and radius.",
      },
    },
  },

  "ccss.math.hsg.gpe.a.2": {
    materials:
      "focus-directrix string-and-T-square parabola boards, coordinate locus grids, and parabolic-reflector cross-section diagrams",
    teach:
      "Geometrically, a parabola is the set of all points (x, y) equally distant from a fixed point called the focus and a fixed line called the directrix. Setting the distance to focus (h, k + p) equal to the perpendicular distance to horizontal directrix y = k - p gives √((x - h)^2 + (y - k - p)^2) = |y - k + p|. Squaring both sides cancels y^2 and leaves the clean standard equation (x - h)^2 = 4p(y - k), where vertex (h, k) sits midway between focus and directrix and |p| is the focal distance. For example, focus (0, 3) and directrix y = -3 give p = 3 and x^2 = 12y.",
    guided: {
      prompt:
        "Set the distance from point (x, y) to focus F(0, 2) equal to its perpendicular distance to directrix y = -2, square both sides, and simplify to obtain the parabola's equation.",
      choices: [
        "x^2 = 4y (or y = x^2 / 4)",
        "y^2 = 8x (or x = y^2 / 8)",
        "x^2 = 8y (or y = x^2 / 8)",
      ],
      correct: 2,
      hint: "Simplify x^2 + (y - 2)^2 = (y + 2)^2 by expanding both squared binomials and canceling y^2 + 4 from each side.",
    },
    practice: {
      prompt:
        "Derive the standard equation of the parabola with focus (4, 5) and horizontal directrix y = -1.",
      choices: [
        "(x - 4)^2 = 12(y - 2)",
        "(x - 4)^2 = 24(y - 2)",
        "(x - 4)^2 = 6(y - 5)",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each focus-and-directrix specification on the left to the exact standard parabola equation it defines on the right.",
      pairs: [
        ["Focus (0, -4) and directrix y = 4", "x^2 = -16y"],
        ["Focus (5, 0) and directrix x = -5", "y^2 = 20x"],
        ["Focus (2, 4) and directrix y = 0", "(x - 2)^2 = 8(y - 2)"],
        ["Focus (-1, 3) and directrix y = 7", "(x + 1)^2 = -8(y - 5)"],
      ],
    },
    check: {
      prompt:
        "A parabola satisfies the equation (x + 3)^2 = 16(y - 1). What are its exact vertex, focus, and directrix?",
      choices: [
        "Vertex (3, -1), focus (3, 3), and directrix y = -5",
        "Vertex (-3, 1), focus (-3, 5), and directrix y = -3",
        "Vertex (-3, 1), focus (-3, 17), and directrix y = -15",
      ],
      correct: 1,
    },
    reteach:
      "Always sketch a quick three-part mini-map before writing a parabola equation: plot the focus dot, draw the directrix line, and mark the vertex exactly halfway between them. The parabola always bends around the focus and turns its back to the directrix. Measure the signed step p from vertex to focus: horizontal directrix puts x squared with 4p multiplying (y - k), while vertical directrix puts y squared with 4p multiplying (x - h).",
    transfer: {
      setting: "In solar-trough mirror engineering",
      prompt:
        "Engineers design a parabolic solar-concentrator cross-section with vertex at (0, 0) and an oil heating pipe mounted at the focus (0, 1.5) m. What equation models the mirror curve, and where does its directrix lie?",
      choices: [
        "x^2 = 1.5y with directrix y = -0.375",
        "y^2 = 6x with directrix x = -1.5",
        "x^2 = 6y with directrix y = -1.5",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Derive the standard equation of the horizontally opening parabola that has focus (6, 2) and vertical directrix x = -2.",
      choices: [
        "(y - 2)^2 = 16(x - 2)",
        "(y - 2)^2 = 32(x - 2)",
        "(x - 2)^2 = 16(y - 2)",
      ],
      correct: 0,
      rubric: {
        what: "deriving vertical and horizontal parabola equations from focus and directrix equidistant conditions",
        notYet:
          "Uses total focus-to-directrix distance 2p in place of p, or places the vertex on the focus instead of at the midpoint.",
        partly:
          "Finds the vertex and focal length p accurately, while omitting the factor of 4 or swapping x and y squared variables.",
        yes: "Equates focus and directrix distances cleanly and writes exact vertical and horizontal parabola equations with correct signs.",
      },
    },
  },

  "ccss.math.hsg.gpe.a.3": {
    materials:
      "two-pin string-loop ellipse boards, hyperbola asymptote grids, conic-equation comparison charts, and scientific calculators",
    teach:
      "Ellipses and hyperbolas are defined by two fixed foci F1 and F2 located at distance c from the center. An ellipse collects all points P whose sum of distances stays constant at PF1 + PF2 = 2a (with a > c); squaring and simplifying produces x^2 / a^2 + y^2 / b^2 = 1 for horizontal foci (±c, 0), where b^2 = a^2 - c^2. A hyperbola collects all points P whose absolute difference of distances stays constant at |PF1 - PF2| = 2a (with c > a), producing x^2 / a^2 - y^2 / b^2 = 1 for horizontal foci (±c, 0), where b^2 = c^2 - a^2. For example, foci (±3, 0) and sum 10 give a = 5, c = 3, b^2 = 16, and x^2/25 + y^2/16 = 1.",
    guided: {
      prompt:
        "An ellipse centered at the origin has foci at (±4, 0), and every point P on the ellipse satisfies PF1 + PF2 = 10. Determine a, b, and the standard equation of the ellipse.",
      choices: [
        "a = 5, b = 3, and x^2/25 + y^2/9 = 1",
        "a = 5, b = 4, and x^2/25 + y^2/16 = 1",
        "a = 10, b = 4, and x^2/100 + y^2/16 = 1",
      ],
      correct: 0,
      hint: "Halve the constant sum 10 to find semi-major axis a = 5, then compute b^2 = a^2 - c^2 using c = 4.",
    },
    practice: {
      prompt:
        "A hyperbola centered at the origin has foci at (±5, 0), and every point P on either branch satisfies |PF1 - PF2| = 6. Derive its standard-form equation.",
      choices: [
        "x^2/25 - y^2/9 = 1",
        "x^2/9 - y^2/16 = 1",
        "y^2/9 - x^2/16 = 1",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each two-focus geometric locus condition on the left to its exact standard conic equation on the right.",
      pairs: [
        ["Foci (0, ±5), constant distance sum 26", "x^2/144 + y^2/169 = 1"],
        ["Foci (±13, 0), constant distance difference 24", "x^2/144 - y^2/25 = 1"],
        ["Foci (0, ±10), constant distance difference 16", "y^2/64 - x^2/36 = 1"],
        ["Foci (±6, 0), constant distance sum 20", "x^2/100 + y^2/64 = 1"],
      ],
    },
    check: {
      prompt:
        "How do the roles of a, b, and c differ between an ellipse and a hyperbola centered at the origin?",
      choices: [
        "Both conics satisfy c^2 = a^2 + b^2, differing only in whether foci lie horizontally or vertically",
        "An ellipse requires c > a with c^2 = a^2 + b^2, while a hyperbola requires a > c with c^2 = a^2 - b^2",
        "An ellipse keeps foci inside vertices (c < a, c^2 = a^2 - b^2), while a hyperbola puts foci beyond vertices (c > a, c^2 = a^2 + b^2)",
      ],
      correct: 2,
    },
    reteach:
      "Remember the sign-flip rule linking a conic's standard equation to its focal equation: an ellipse has a PLUS sign between x^2 and y^2, so its focal formula uses a MINUS sign (c^2 = a^2 - b^2, keeping foci tucked inside the curve). A hyperbola has a MINUS sign between x^2 and y^2, so its focal formula uses a PLUS sign (c^2 = a^2 + b^2, placing foci farther from the center than the vertices). Whichever axis carries the foci carries the a^2 term!",
    transfer: {
      setting: "In acoustic whispering-gallery design",
      prompt:
        "An elliptical concert gallery centered at (0, 0) places two acoustic focal benches at (±12, 0) m, and sound waves reflecting off the elliptical wall travel a constant total path PF1 + PF2 = 26 m. What standard equation models the gallery wall, and what is its minor half-width b?",
      choices: [
        "x^2/169 + y^2/25 = 1 with minor half-width b = 5 m",
        "x^2/169 + y^2/144 = 1 with minor half-width b = 12 m",
        "x^2/676 + y^2/144 = 1 with minor half-width b = 12 m",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two hyperbolic radio-navigation transmitters stand at F1(0, 17) and F2(0, -17). A vessel measures a constant path-difference signal corresponding to |PF1 - PF2| = 16. Derive the exact standard equation of the hyperbola locating the vessel.",
      choices: [
        "x^2/64 - y^2/225 = 1",
        "y^2/64 - x^2/225 = 1",
        "y^2/289 - x^2/64 = 1",
      ],
      correct: 1,
      rubric: {
        what: "deriving standard equations of ellipses and hyperbolas from focal coordinates and constant distance sums or differences",
        notYet:
          "Substitutes 2a instead of a, places c^2 directly in the denominator as b^2, or confuses sum and difference conic signs.",
        partly:
          "Computes a^2 and b^2 accurately from c and 2a, yet assigns the transverse or major axis to the opposite coordinate variable.",
        yes: "Distinguishes ellipse and hyperbola focal geometry accurately and derives exact horizontal and vertical standard equations.",
      },
    },
  },

  "ccss.math.hsg.gpe.b.4": {
    materials:
      "coordinate-proof rubric strips, slope-distance-midpoint summary mats, graphing grids, and symbolic coordinate cards",
    teach:
      "Coordinate proofs translate geometric theorems into unambiguous algebraic verifications using three core tools: the distance formula (segment congruence and circle membership), the slope formula (parallelism and right angles), and the midpoint formula (bisecting diagonals and midsegments). To prove a specific quadrilateral ABCD is a square, show all four side lengths are equal and adjacent slopes multiply to -1. To prove a general theorem for every triangle, place coordinates symbolically—such as O(0, 0), A(2a, 0), and B(2b, 2c)—so algebra verifies the claim for infinitely many figures at once.",
    guided: {
      prompt:
        "A circle centered at the origin passes through (0, 5). Use the distance formula to prove algebraically whether point (3, -4) lies on, inside, or outside the circle.",
      choices: [
        "Inside the circle, because 3 + (-4) = -1 < 5",
        "On the circle, because 3^2 + (-4)^2 = 9 + 16 = 25 = 5^2",
        "Outside the circle, because |3| + |-4| = 7 > 5",
      ],
      correct: 1,
      hint: "Compare the squared distance from (0, 0) to (3, -4) directly against the squared radius 5^2 = 25.",
    },
    practice: {
      prompt:
        "Quadrilateral ABCD has vertices A(1, 2), B(5, 4), C(3, 8), and D(-1, 6). Using side lengths and adjacent slopes, determine the most precise classification of ABCD.",
      choices: [
        "Non-square rectangle, because adjacent slopes multiply to -1 while side lengths differ",
        "Non-rectangular rhombus, because all four sides equal √20 while angles are oblique",
        "Square, because all four sides equal √20 and adjacent slopes 1/2 and -2 multiply to -1",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each geometric proof goal on the left to the exact algebraic coordinate check that proves it on the right.",
      pairs: [
        ["Prove quadrilateral PQRS is a parallelogram", "Show diagonals PR and QS share the exact same midpoint"],
        ["Prove parallelogram PQRS is a rhombus", "Show all four side distances PQ, QR, RS, and SP are equal"],
        ["Prove △ABC has a right angle at vertex B", "Show slopes of AB and BC satisfy m_AB × m_BC = -1"],
        ["Prove point (x0, y0) lies on circle (h, k) of radius r", "Show (x0 - h)^2 + (y0 - k)^2 = r^2"],
      ],
    },
    check: {
      prompt:
        "A circle with center M(2, 1) passes through P(6, 4). Determine algebraically whether point Q(5, -3) lies on, inside, or outside this circle.",
      choices: [
        "On the circle, because both MP^2 and MQ^2 equal 25",
        "Inside the circle, because MQ^2 = 17 is smaller than MP^2 = 25",
        "Outside the circle, because MQ^2 = 29 exceeds MP^2 = 25",
      ],
      correct: 0,
    },
    reteach:
      "Before computing every possible distance and slope on a coordinate proof, choose the leanest theorem test that proves your target claim completely. To prove a quadrilateral is a rectangle, checking that diagonals share a midpoint (parallelogram) AND have equal length (rectangle) takes just four clean calculations. Always write down both the calculated numbers and the explicit geometric reason connecting those numbers to your final conclusion.",
    transfer: {
      setting: "In autonomous drone-pad survey verification",
      prompt:
        "Four GPS ground markers define a landing pad at J(0, 0), K(6, 3), L(4, 7), and M(-2, 4) meters. Which coordinate verification proves JKLM is a non-square rectangle?",
      choices: [
        "Adjacent sides both have length √45 m and slopes 1/2 and -1/2, proving four right angles",
        "Diagonals JL and KM share midpoint (2, 3.5) and equal length √65 m, while adjacent sides measure √45 m and √20 m",
        "Opposite sides JK and LM both measure √45 m, which alone guarantees four 90° corners",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "For any triangle placed at O(0, 0), A(2a, 0), and B(2b, 2c), the midpoints of OB and AB are M(b, c) and N(a + b, c). Which pair of coordinate calculations proves the Triangle Midsegment Theorem for all triangles?",
      choices: [
        "Midpoint of MN is (a/2 + b, c) and distance OM equals distance AN",
        "Slope of MN equals c / a and length MN equals 2a + 2b",
        "Slope of MN is (c - c) / a = 0 matching OA (proving MN || OA), and length MN = |(a + b) - b| = a = (1/2)OA",
      ],
      correct: 2,
      rubric: {
        what: "constructing algebraic coordinate proofs for quadrilaterals, circle membership, and general triangle theorems",
        notYet:
          "Relies on plotted visual appearance or checks only one necessary condition such as equal opposite sides for a rectangle.",
        partly:
          "Computes distance, slope, or midpoint formulas accurately, yet stops short of connecting algebraic outputs to a complete geometric proof.",
        yes: "Selects decisive coordinate criteria, executes exact numerical or symbolic algebra, and states airtight geometric conclusions.",
      },
    },
  },

  "ccss.math.hsg.gpe.b.5": {
    materials:
      "90°-rotated slope-triangle overlays, coordinate grid boards, point-slope equation strips, and straightedges",
    teach:
      "Slope criteria for parallel and perpendicular lines come directly from rigid motions and triangle similarity. Translating any non-vertical line keeps its right-angled slope triangle identical, proving two non-vertical lines are parallel iff m1 = m2. Rotating a slope triangle with run a and rise b (slope b/a) by 90° counterclockwise about the origin maps (a, b) to (-b, a), giving perpendicular slope a / (-b) = -a/b so m1 × m2 = -1. Using point-slope form y - y1 = m(x - x1), you can write exact parallel or perpendicular line equations through any point and find the shortest perpendicular distance from a point to a line.",
    guided: {
      prompt:
        "Find the slope-intercept equation of the line passing through (4, -5) that is parallel to the line 3x - 2y = 10.",
      choices: [
        "y = (-2/3)x - 7/3",
        "y = (3/2)x + 11",
        "y = (3/2)x - 11",
      ],
      correct: 2,
      hint: "Solve 3x - 2y = 10 for y to read its slope m = 3/2, then substitute (4, -5) into y - y1 = m(x - x1).",
    },
    practice: {
      prompt:
        "Determine the slope-intercept equation of the line passing through (8, 1) that is perpendicular to y = (-4/3)x + 7.",
      choices: [
        "y = (3/4)x - 5",
        "y = (-3/4)x + 7",
        "y = (4/3)x - 29/3",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Classify each pair of coordinate line equations on the left by matching it to their exact geometric relationship on the right.",
      pairs: [
        ["y = (2/5)x - 3 and 2x - 5y = 20", "Parallel lines (equal slope 2/5, distinct y-intercepts)"],
        ["y = (2/5)x - 3 and 5x + 2y = 12", "Perpendicular lines (slopes 2/5 and -5/2 multiply to -1)"],
        ["x = 4 and y = -7", "Perpendicular vertical and horizontal lines"],
        ["y = (2/5)x - 3 and y = (-2/5)x + 3", "Intersecting obliquely (neither parallel nor perpendicular)"],
      ],
    },
    check: {
      prompt:
        "A segment from (0, 0) to (a, b) (with a, b nonzero) has slope m1 = b / a. Rotating the segment 90° counterclockwise about the origin maps (a, b) to (-b, a). How does this establish the perpendicular slope criterion?",
      choices: [
        "The rotated segment has slope -b / a, so adding m1 + m2 equals 0",
        "The rotated segment has slope m2 = a / (-b) = -a / b, so multiplying gives m1 × m2 = (b/a)(-a/b) = -1",
        "Both segments keep slope b / a because rotations never alter coordinate ratios",
      ],
      correct: 1,
    },
    reteach:
      "When converting a slope to its perpendicular partner, remember the two-step 'flip and negate' rule: take the reciprocal of the fraction AND reverse its sign—never just one of the two! Check your work in one second by multiplying the original slope and your new slope: if the product is +1 or -(b/a)^2 instead of -1, fix the sign or flip immediately. For horizontal (m = 0) and vertical (undefined slope) lines, pair x = c directly with y = k.",
    transfer: {
      setting: "In municipal water-main trench engineering",
      prompt:
        "A straight main water pipeline follows the coordinate line y = (1/2)x + 3 (in meters). Engineers must dig the shortest possible perpendicular service trench from a valve box at (5, 13) to join the main line. At what coordinates does the service trench intersect the main line?",
      choices: [
        "(6, 6)",
        "(10, 8)",
        "(8, 7)",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Derive the slope-intercept equation of the perpendicular bisector of segment AB with endpoints A(-2, 1) and B(6, 5).",
      choices: [
        "y = -2x + 7",
        "y = (1/2)x + 2",
        "y = -2x + 3",
      ],
      correct: 0,
      rubric: {
        what: "proving and applying parallel and perpendicular slope criteria to write line equations and solve geometric distance tasks",
        notYet:
          "Takes only the opposite or only the reciprocal for a perpendicular slope, or plugs in an endpoint instead of the midpoint for a bisector.",
        partly:
          "Finds the correct parallel or perpendicular slope accurately, yet makes an algebraic error solving for the y-intercept or intersection.",
        yes: "Justifies parallel and perpendicular slope criteria via geometry and writes exact equations for parallels, perpendiculars, and bisectors.",
      },
    },
  },

  "ccss.math.hsg.gpe.b.6": {
    materials:
      "directed-segment ratio bars, coordinate displacement arrow grids, proportional-division strips, and dry-erase boards",
    teach:
      "To locate point P partitioning a directed line segment from starting point A(x1, y1) to endpoint B(x2, y2) in the ratio m : n, recognize that the segment splits into m + n equal sub-parts, putting P at fraction t = m / (m + n) of the way from A toward B. Compute the directed displacement <x2 - x1, y2 - y1> and add t times that displacement to A: P = (x1 + t(x2 - x1), y1 + t(y2 - y1)). For instance, partitioning from A(-2, 4) to B(8, -1) in ratio 2 : 3 uses t = 2/5 along displacement <10, -5>, yielding P(-2 + 4, 4 - 2) = (2, 2).",
    guided: {
      prompt:
        "Find the coordinates of point P that partitions the directed segment from A(1, 3) to B(11, 8) in the ratio 2 : 3.",
      choices: [
        "(5, 5)",
        "(7, 6)",
        "(6, 5.5)",
      ],
      correct: 0,
      hint: "A 2 : 3 split has 2 + 3 = 5 total parts, so add 2/5 of the displacement <11 - 1, 8 - 3> = <10, 5> onto starting point A(1, 3).",
    },
    practice: {
      prompt:
        "Point Q partitions the directed line segment from C(-4, 7) to D(8, -5) in the ratio 1 : 3. What are the exact coordinates of Q?",
      choices: [
        "(0, 3)",
        "(-1, 4)",
        "(5, -2)",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each directed-segment partition specification on the left to the exact coordinates of its partition point on the right.",
      pairs: [
        ["Ratio 1 : 1 from (2, 6) to (10, -2)", "(6, 2)"],
        ["Ratio 1 : 2 from (0, 3) to (9, 12)", "(3, 6)"],
        ["Ratio 3 : 1 from (2, -4) to (10, 8)", "(8, 5)"],
        ["Ratio 2 : 3 from (10, 5) to (0, 0)", "(6, 3)"],
      ],
    },
    check: {
      prompt:
        "Why does partitioning directed segment JK in the ratio 3 : 5 multiply the displacement vector <xK - xJ, yK - yJ> by 3/8 rather than 3/5?",
      choices: [
        "Coordinate scaling always adds 3 to the denominator to prevent fraction rounding",
        "Because 3/5 would place the point at the midpoint of segment JK",
        "Ratio 3 : 5 puts 3 parts before P and 5 parts after P, dividing JK into 3 + 5 = 8 equal parts total",
      ],
      correct: 2,
    },
    reteach:
      "Always draw a quick mini segment with an arrow pointing from Start to End, and write the ratio numbers above the two halves—for example, '2' on the first part and '3' on the second part. Adding 2 + 3 = 5 immediately reminds you that the fraction from Start is 2/5, never 2/3! After computing P, double-check by verifying that the ratio of x-jumps (xP - xStart) : (xEnd - xP) simplifies directly to m : n.",
    transfer: {
      setting: "In fiber-optic network routing",
      prompt:
        "A straight buried fiber line runs from Hub R(-6, 2) km to Substation S(9, 12) km. Technicians must install a signal repeater along the line so its distance from R to its distance from S is in the ratio 2 : 3. At what coordinates should the repeater be installed?",
      choices: [
        "(0, 6)",
        "(3, 8)",
        "(4, 8.7)",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Point P(5, 1) partitions the directed segment from A(2, -5) to endpoint B in the ratio 1 : 2. Determine the exact coordinates of endpoint B.",
      choices: [
        "(8, 7)",
        "(11, 13)",
        "(9.5, 10)",
      ],
      correct: 1,
      rubric: {
        what: "finding partition points and unknown endpoints along directed coordinate segments in specified ratios",
        notYet:
          "Uses m / n instead of m / (m + n), or reverses the start and end points of the directed segment.",
        partly:
          "Computes direct forward partitions accurately using m / (m + n), while struggling to invert the ratio steps to find an unknown endpoint.",
        yes: "Converts part-to-part ratios to directed displacement fractions accurately in both forward and inverse coordinate problems.",
      },
    },
  },

  "ccss.math.hsg.gpe.b.7": {
    materials:
      "coordinate-plane polygon grids, bounding-rectangle subtraction overlays, distance-formula strips, and scientific calculators",
    teach:
      "Coordinates let you recover exact perimeters and areas of any polygon without measuring with a ruler. Perimeter sums the lengths of consecutive edges computed with the distance formula d = √((x2 - x1)^2 + (y2 - y1)^2). For areas of oblique triangles or quadrilaterals whose sides do not align with the axes, enclose the polygon in the tightest axis-aligned bounding rectangle and subtract the areas of the right triangles outside the polygon. For example, △ABC at A(1, 1), B(7, 3), and C(3, 7) fits inside a 6 × 6 square (area 36) minus three exterior right triangles of areas 6, 8, and 6, yielding exact area 36 - 20 = 16 square units.",
    guided: {
      prompt:
        "Compute the exact perimeter of triangle ABC with coordinate vertices A(-1, 2), B(5, 2), and C(5, 10).",
      choices: ["20 units", "24 units", "48 units"],
      correct: 1,
      hint: "Find horizontal leg AB = 6 and vertical leg BC = 8 first, then use the distance formula for hypotenuse AC before summing all three sides.",
    },
    practice: {
      prompt:
        "Use bounding-rectangle subtraction (or the shoelace method) to determine the exact area of △DEF with vertices D(0, 0), E(6, 2), and F(2, 5).",
      choices: [
        "15 square units",
        "17 square units",
        "13 square units",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each coordinate polygon measurement request on the left to its exact calculated value on the right.",
      pairs: [
        ["Area of rectangle (1, 2), (7, 2), (7, 6), (1, 6)", "24 square units"],
        ["Perimeter of rhombus (0, 3), (4, 0), (0, -3), (-4, 0)", "20 units"],
        ["Area of rhombus (0, 3), (4, 0), (0, -3), (-4, 0)", "24 square units (via half product of diagonals)"],
        ["Area of triangle (0, 0), (8, 0), (3, 7)", "28 square units"],
      ],
    },
    check: {
      prompt:
        "Square PQRS has coordinate vertices P(1, 1), Q(5, 3), R(3, 7), and S(-1, 5). What are its exact perimeter and exact area?",
      choices: [
        "Perimeter 8√5 units and area 20 square units",
        "Perimeter 4√5 units and area 20 square units",
        "Perimeter 8√5 units and area 40 square units",
      ],
      correct: 0,
    },
    reteach:
      "When a triangle sits tilted on the coordinate plane, resist trying to measure a slanted altitude by eye—the bounding-box method works every time using only whole-number horizontal and vertical segments! Draw the smallest rectangle wrapping the min/max x and y values, shade every right triangle trapped between the polygon and the box corners, compute each right triangle as (1/2)(base)(height), and subtract their total from the box's area.",
    transfer: {
      setting: "In GIS vineyard parcel mapping",
      prompt:
        "A triangular vineyard parcel has surveyed GPS corners at A(2, 1), B(10, 3), and C(4, 9) in meters. Compute the exact enclosed area of the vineyard parcel.",
      choices: ["34 m^2", "30 m^2", "32 m^2"],
      correct: 1,
    },
    show: {
      prompt:
        "Determine both the exact perimeter and the exact area of right triangle KLM with vertices K(-3, -1), L(5, -1), and M(-3, 14).",
      choices: [
        "Perimeter 40 units and area 120 square units",
        "Perimeter 38 units and area 60 square units",
        "Perimeter 40 units and area 60 square units",
      ],
      correct: 2,
      rubric: {
        what: "computing exact coordinate polygon perimeters via the distance formula and exact areas via decomposition or bounding rectangles",
        notYet:
          "Counts slanted grid diagonals as 1 unit each, forgets the 1/2 factor on triangle area, or subtracts mismatched exterior regions.",
        partly:
          "Computes distance-formula perimeters accurately, yet makes a sign or subtraction error when removing exterior triangles from a bounding box.",
        yes: "Applies the distance formula and bounding-rectangle or perpendicular decomposition accurately to compute exact polygon perimeters and areas.",
      },
    },
  },

  // =========================================================================
  // SIMILARITY, RIGHT TRIANGLES, AND TRIGONOMETRY (11 skills)
  // =========================================================================

  "ccss.math.hsg.srt.a.1a": {
    materials:
      "dilation ray-projection boards, coordinate grid transparencies, slope-check rulers, and line-equation cards",
    teach:
      "A dilation D(O, k) centered at point O with scale factor k > 0 moves every point P along ray OP to P' so that OP' = k × OP. Because every ray from O stays on itself, any line l passing directly through the center O maps identically onto itself (l' = l). By contrast, any line l that does NOT pass through O maps onto a strictly parallel line l' (preserving slope unchanged) whose perpendicular distance from O multiplies by k. For example, dilating y = 2x + 3 about the origin (0, 0) by k = 4 scales the y-intercept to produce the parallel image y = 2x + 12, while dilating y = 2x about (0, 0) leaves y = 2x unchanged.",
    guided: {
      prompt:
        "Line m has equation y = 3x - 5. What is the equation of image line m' after a dilation centered at the origin (0, 0) with scale factor k = 2?",
      choices: [
        "y = 6x - 10",
        "y = 3x - 5",
        "y = 3x - 10",
      ],
      correct: 2,
      hint: "A dilation preserves the slope of a line not passing through the origin while multiplying its y-intercept by scale factor k = 2.",
    },
    practice: {
      prompt:
        "Line l has equation y = (-1/2)x + 4, and center point C(2, 3) lies directly on line l. What happens to line l under a dilation centered at C(2, 3) with scale factor k = 5?",
      choices: [
        "Line l maps onto itself (y = (-1/2)x + 4), because every point slides along the same line through center C",
        "Line l shifts to parallel line y = (-1/2)x + 20, five times farther from the origin",
        "Line l steepens to y = (-5/2)x + 8, multiplying its slope by the scale factor",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each line-dilation rule on the left to the exact equation of its dilated image line on the right.",
      pairs: [
        ["Dilate y = 4x about (0, 0) by k = 3", "y = 4x (invariant line passing through center)"],
        ["Dilate y = 4x + 2 about (0, 0) by k = 3", "y = 4x + 6 (parallel line with scaled intercept)"],
        ["Dilate 2x + y = 5 about (0, 0) by k = 2", "2x + y = 10"],
        ["Dilate y = x - 1 about (3, 2) by k = 4", "y = x - 1 (center (3, 2) lies directly on the line)"],
      ],
    },
    check: {
      prompt:
        "Line p has equation y = 2x + 1 and is dilated by scale factor k = 3 about off-line center A(0, 4). What is the equation of image line p'?",
      choices: [
        "y = 2x + 3",
        "y = 2x - 5",
        "y = 6x - 5",
      ],
      correct: 1,
    },
    reteach:
      "Always run one instant test before dilating a line: plug the center of dilation (x0, y0) into the line's equation! If the center satisfies the equation, you are finished—the line maps straight onto itself regardless of k. If the center does NOT satisfy the equation, keep the exact same slope and dilate just one sample point on the line away from center (x0, y0) by k to pinpoint where the parallel image line sits.",
    transfer: {
      setting: "In architectural spotlight projection",
      prompt:
        "A point light at the origin (0, 0) projects two straight ceiling tracks onto a screen at scale factor k = 2.5: Track 1 follows 3x - 4y = 0 and Track 2 follows 3x - 4y = 8. What equations describe their projected shadow lines?",
      choices: [
        "Track 1 maps to 7.5x - 10y = 0 and Track 2 maps to 7.5x - 10y = 8",
        "Track 1 maps to 3x - 4y = 2.5 and Track 2 maps to 3x - 4y = 10.5",
        "Track 1 stays on 3x - 4y = 0, while Track 2 maps to the parallel line 3x - 4y = 20",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Line k passes through (1, 5) and (4, 11). Dilating line k about center (1, 2) by scale factor k = 2 produces image line k'. Compute two image points and determine the equation of k'.",
      choices: [
        "Image points (1, 8) and (7, 20), giving parallel line y = 2x + 6",
        "Image points (2, 10) and (8, 22), giving parallel line y = 2x + 8",
        "Image points (1, 8) and (7, 20), giving steeper line y = 4x + 4",
      ],
      correct: 0,
      rubric: {
        what: "verifying how dilations leave lines through the center invariant and carry off-center lines onto parallel image lines",
        notYet:
          "Multiplies the slope by k or treats an off-origin center of dilation as if it were the origin.",
        partly:
          "Maintains the parallel slope accurately, yet miscomputes the shifted image point when the center is not at (0, 0).",
        yes: "Distinguishes center-incident lines from off-center lines accurately and derives exact parallel image equations for arbitrary centers.",
      },
    },
  },

  "ccss.math.hsg.srt.a.1b": {
    materials:
      "coordinate dilation grids, distance-ratio verification tables, blueprint scaling rulers, and area-scaling tiles",
    teach:
      "A dilation centered at O(x0, y0) with scale factor k > 0 multiplies every radial displacement from O by k, sending each point (x, y) to (x0 + k(x - x0), y0 + k(y - y0)). Because subtracting two image endpoints factors out k from both Δx and Δy, every image segment A'B' has exact length k × AB (while any 2D region's area scales by k^2). For example, segment PQ from P(2, 1) to Q(6, 4) has length 5; dilating about (0, 0) by k = 3 sends it to P'(6, 3) and Q'(18, 12) with length √(12^2 + 9^2) = 15 = 3 × 5.",
    guided: {
      prompt:
        "Segment AB has endpoints A(1, 2) and B(4, 6). After a dilation centered at (0, 0) with scale factor k = 2.5, what are the image endpoints A', B', and the exact length A'B'?",
      choices: [
        "A'(2.5, 5), B'(10, 15), and length A'B' = 12.5 units",
        "A'(3.5, 4.5), B'(6.5, 8.5), and length A'B' = 5 units",
        "A'(2.5, 5), B'(10, 15), and length A'B' = 31.25 units",
      ],
      correct: 0,
      hint: "Multiply each coordinate of A and B by 2.5, and multiply the original 3-4-5 length AB = 5 by k = 2.5.",
    },
    practice: {
      prompt:
        "A dilation centered at point P maps segment MN of length 18 cm onto segment M'N' of length 4.5 cm. What is the scale factor k, and if distance PM equals 12 cm, what is the image distance PM'?",
      choices: [
        "k = 4 and PM' = 48 cm",
        "k = 1/4 and PM' = 3 cm",
        "k = 1/3 and PM' = 4 cm",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each preimage measurement and dilation factor on the left to its exact scaled image measurement on the right.",
      pairs: [
        ["Segment length 14 cm dilated by k = 3/2", "21 cm"],
        ["Radial distance OA = 10 m dilated about O by k = 0.6", "6 m"],
        ["Triangle perimeter 24 in dilated by k = 5/4", "30 in"],
        ["Triangle area 16 cm^2 dilated by k = 3", "144 cm^2"],
      ],
    },
    check: {
      prompt:
        "Segment RS has endpoints R(3, 5) and S(9, 13) and is dilated about center C(1, 1) with scale factor k = 1/2. Find image endpoints R', S', and segment length R'S'.",
      choices: [
        "R'(1.5, 2.5), S'(4.5, 6.5), and R'S' = 5 units",
        "R'(2, 3), S'(5, 7), and R'S' = 2.5 units",
        "R'(2, 3), S'(5, 7), and R'S' = 5 units",
      ],
      correct: 2,
    },
    reteach:
      "When dilating around a non-origin center C(x0, y0), follow a clean three-step rhythm: Subtract center C to find the vector arrow from C to your point, Scale that arrow by k, and Add center C back on. Double-check your finished segment by verifying A'B' / AB equals k directly—and remember that perimeters and lengths scale by k, whereas enclosed areas scale by k^2.",
    transfer: {
      setting: "In architectural CAD blueprint printing",
      prompt:
        "A triangular courtyard on a master plan has right-triangle sides 12 cm, 16 cm, and 20 cm (area 96 cm^2). Reprinting the sheet at dilation scale factor k = 3/4 yields what new hypotenuse length and printed area?",
      choices: [
        "Hypotenuse 15 cm and printed area 54 cm^2",
        "Hypotenuse 15 cm and printed area 72 cm^2",
        "Hypotenuse 16 cm and printed area 54 cm^2",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Which algebraic distance-formula proof verifies that dilating any segment from A(x1, y1) to B(x2, y2) about the origin by k > 0 multiplies its length by k?",
      choices: [
        "√((x2 + k - x1 - k)^2 + (y2 + k - y1 - k)^2) = k × AB",
        "√((kx2 - kx1)^2 + (ky2 - ky1)^2) = √(k^2[(x2 - x1)^2 + (y2 - y1)^2]) = k × AB",
        "((kx2 - kx1) + (ky2 - ky1)) = k((x2 - x1) + (y2 - y1)) = k × AB",
      ],
      correct: 1,
      rubric: {
        what: "verifying and proving that dilations scale segment lengths by k and areas by k^2 for both origin and off-origin centers",
        notYet:
          "Adds k to coordinates instead of multiplying displacements, or scales 2D area linearly by k instead of k^2.",
        partly:
          "Computes scaled lengths accurately for origin-centered dilations, yet skips subtracting and re-adding an off-origin center.",
        yes: "Applies coordinate dilation formulas accurately from any center and proves length scaling by k and area scaling by k^2.",
      },
    },
  },

  "ccss.math.hsg.srt.a.2": {
    materials:
      "similarity-transformation tracing overlays, proportional side-ratio tables, coordinate grids, and protractors",
    teach:
      "Two figures are formally similar (∼) if and only if a finite sequence of rigid motions and a dilation maps one figure onto the other. Because rigid motions preserve lengths and angles while dilations preserve angles and multiply every length by one constant factor k, two polygons are similar precisely when all corresponding interior angles are congruent AND all corresponding side ratios equal the same scale factor k. For example, a 6 × 9 rectangle and a 10 × 15 rectangle are similar with k = 5/3, whereas a 6 × 9 rectangle and an 8 × 11 rectangle are not similar because 8/6 ≠ 11/9.",
    guided: {
      prompt:
        "Triangle ABC has vertices (0, 0), (4, 0), and (0, 3), while △DEF has vertices (2, 1), (2, 9), and (-4, 1). Which similarity transformation sequence maps △ABC onto △DEF?",
      choices: [
        "Dilate about (0, 0) by k = 2, then translate by <2, 1>",
        "Rotate 90° counterclockwise about (0, 0), dilate about (0, 0) by k = 2, then translate by <2, 1>",
        "Reflect across the y-axis, dilate about (0, 0) by k = 2, then translate by <2, 1>",
      ],
      correct: 1,
      hint: "Trace where (4, 0) goes first: it must become vertical segment length 8 upward from (2, 1) to (2, 9), while (0, 3) becomes horizontal segment length 6 leftward to (-4, 1).",
    },
    practice: {
      prompt:
        "Rectangle R1 measures 8 cm × 12 cm. A designer adds 2 cm to every side to create Rectangle R2 measuring 10 cm × 14 cm. Decide whether R1 ∼ R2 and justify your answer.",
      choices: [
        "Similar, because both rectangles have four congruent 90° angles",
        "Similar, because adding the same constant 2 cm to every side preserves shape",
        "Not similar, because 10/8 = 1.25 while 14/12 ≈ 1.17, so no single scale factor k maps R1 onto R2",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Classify each pair of plane figures by matching it to its exact similarity verdict and justification.",
      pairs: [
        ["Any two regular pentagons", "Always similar (all angles 108° and uniform side ratio)"],
        ["Triangles with sides (6, 8, 10) and (9, 12, 15)", "Similar via rigid motions and dilation k = 3/2"],
        ["A 4 × 6 rectangle and a 6 × 8 rectangle", "Not similar (unequal side ratios 6/4 ≠ 8/6)"],
        ["A square of side 5 and a 60° rhombus of side 10", "Not similar (corresponding angles 90° and 60° mismatch)"],
      ],
    },
    check: {
      prompt:
        "Given △PQR ∼ △STU with PQ = 10, QR = 14, PR = 16, and corresponding side ST = 15, find the scale factor from △PQR to △STU and the perimeter of △STU.",
      choices: [
        "Scale factor k = 3/2 and perimeter of △STU = 60 units",
        "Scale factor k = 2/3 and perimeter of △STU = 60 units",
        "Scale factor k = 3/2 and perimeter of △STU = 90 units",
      ],
      correct: 0,
    },
    reteach:
      "Remember that similarity demands TWO simultaneous checks for polygons with four or more sides: matching corresponding angles AND one constant multiplicative ratio across every pair of corresponding sides. A square and a non-square rhombus pass the side-ratio check yet fail the angle check; two differently proportioned rectangles pass the angle check yet fail the side-ratio check. Both tests must pass to guarantee a similarity transformation exists.",
    transfer: {
      setting: "In digital graphic layout",
      prompt:
        "A photographer needs to scale a 1,200 px × 800 px image down to fit a 450 px wide website header without stretching or cropping. What exact height preserves geometric similarity?",
      choices: ["350 px", "300 px", "225 px"],
      correct: 1,
    },
    show: {
      prompt:
        "Rectangle ABCD has corners (1, 1), (3, 1), (3, 4), (1, 4), and Rectangle EFGH has corners (-2, 2), (-8, 2), (-8, 11), (-2, 11). Identify the exact similarity transformation sequence carrying ABCD onto EFGH.",
      choices: [
        "Dilate about (0, 0) by k = 3, reflect across the x-axis, then translate by <1, -1>",
        "Dilate about (0, 0) by k = 2, reflect across the y-axis, then translate by <-4, 0>",
        "Dilate about (0, 0) by k = 3, reflect across the y-axis, then translate by <1, -1>",
      ],
      correct: 2,
      rubric: {
        what: "deciding figure similarity using explicit sequences of rigid motions and dilations and verifying angle and ratio invariants",
        notYet:
          "Assumes adding a constant to each side preserves similarity or checks only angles on quadrilaterals.",
        partly:
          "Identifies whether figures are similar accurately, yet omits a reflection or translation shift needed in the coordinate sequence.",
        yes: "Determines similarity rigorously via angle congruence, constant scale ratios, and verified rigid-motion-plus-dilation sequences.",
      },
    },
  },

  "ccss.math.hsg.srt.a.3": {
    materials:
      "AA similarity dilation overlays, nested parallel-line triangle cards, protractors, and indirect-measurement diagrams",
    teach:
      "Unlike quadrilaterals, triangles lock their entire shape as soon as two pairs of corresponding angles match—the AA Similarity Criterion. To prove why ∠A ≅ ∠D and ∠B ≅ ∠E imply △ABC ∼ △DEF, dilate △ABC centered at A by scale factor k = DE / AB to create △AB'C'. Dilation makes AB' = DE, keeps ∠A ≅ ∠D unchanged, and makes B'C' parallel to BC so corresponding angles give ∠AB'C' ≅ ∠B ≅ ∠E. By ASA congruence, a rigid-motion sequence maps △AB'C' onto △DEF, proving △ABC ∼ △DEF via dilation followed by rigid motions.",
    guided: {
      prompt:
        "In establishing AA similarity for △ABC and △DEF (given ∠A ≅ ∠D and ∠B ≅ ∠E), we dilate △ABC about A by k = DE / AB to form △AB'C'. Which congruence criterion proves △AB'C' ≅ △DEF next?",
      choices: [
        "SSS, because dilation automatically makes all three pairs of sides equal without checking angles",
        "SAS, because AC' = DF is given in the problem statement",
        "ASA, because ∠A ≅ ∠D, AB' = DE, and B'C' || BC guarantees ∠AB'C' ≅ ∠B ≅ ∠E",
      ],
      correct: 2,
      hint: "List the included scaled side AB' = DE and the two adjacent angle congruences at vertices A and B'.",
    },
    practice: {
      prompt:
        "In △PQR, ∠P = 47° and ∠Q = 68°; in △XYZ, ∠X = 47° and ∠Z = 65°. Determine whether the triangles are similar, and if PQ = 12, XY = 18, and QR = 10, find YZ.",
      choices: [
        "Similar by AA (since ∠R = 65° = ∠Z), and YZ = 15",
        "Similar by AA, and YZ = 16",
        "Not similar, because 68° and 65° do not match",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Classify each triangle configuration on the left by whether the AA Similarity Criterion proves the two triangles similar.",
      pairs: [
        ["Two right triangles each containing a 32° acute angle", "Similar by AA (90° and 32° angles match)"],
        ["Bowtie triangles △AEB and △CED with AB || CD", "Similar by AA (alternate interior and vertical angles)"],
        ["Nested triangles △ADE inside △ABC with DE || BC", "Similar by AA (shared ∠A and corresponding angles)"],
        ["Two isosceles triangles with vertex angles 40° and 50°", "Not similar (angles 40°-70°-70° vs. 50°-65°-65°)"],
      ],
    },
    check: {
      prompt:
        "In △ABC, segment DE is drawn parallel to base BC with D on AB and E on AC. If AD = 6, DB = 9, and DE = 8, use AA similarity on △ADE ∼ △ABC to find length BC.",
      choices: ["BC = 12", "BC = 20", "BC = 17"],
      correct: 1,
    },
    reteach:
      "When two triangles overlap inside one diagram—like △ADE tucked inside △ABC—redraw the small triangle and the large triangle side by side separately before writing a proportion! Separating them reveals instantly that the full side of the large triangle is AB = AD + DB, preventing the classic mistake of dividing by the bottom piece DB instead of the whole side AB.",
    transfer: {
      setting: "In indirect height surveying",
      prompt:
        "On level ground at midday, a vertical 1.8 m survey rod casts a 2.4 m shadow while a nearby flagpole casts a 16 m shadow under parallel sunlight rays. Using AA similarity, what is the height of the flagpole?",
      choices: ["21.3 m", "15.4 m", "12 m"],
      correct: 2,
    },
    show: {
      prompt:
        "Inside △JKL, point M lies on side JK and point N lies on side JL such that ∠JMN ≅ ∠JLK. Given JM = 6, JN = 8, and JK = 16, write the correct similarity order and compute JL.",
      choices: [
        "△JMN ∼ △JLK by AA, giving JM / JL = JN / JK and JL = 12",
        "△JMN ∼ △JKL by AA, giving JM / JK = JN / JL and JL = 21.3",
        "△JMN ∼ △JLK by AA, giving JM / JK = JN / JL and JL = 10.7",
      ],
      correct: 0,
      rubric: {
        what: "deriving the AA similarity criterion from dilation plus ASA and solving non-trivial vertex-correspondence similarity problems",
        notYet:
          "Matches visually adjacent sides instead of corresponding angles or uses partial segments (DB) instead of full triangle sides (AB).",
        partly:
          "Establishes AA similarity accurately, yet reverses one side ratio when triangles are flipped or nested.",
        yes: "Explains the dilation-plus-ASA proof of AA cleanly and matches angle-ordered corresponding sides accurately to solve problems.",
      },
    },
  },

  "ccss.math.hsg.srt.b.4": {
    materials:
      "right-triangle altitude dissection cutouts, parallel-divider proportionality strips, geometric-mean cards, and rulers",
    teach:
      "Triangle similarity provides crisp proofs for two cornerstone theorems. First, when line DE is parallel to base BC in △ABC, AA gives △ADE ∼ △ABC, so (AD + DB) / AD = (AE + EC) / AE; subtracting 1 from both sides proves the Triangle Proportionality Theorem: AD / DB = AE / EC. Second, dropping altitude CD to hypotenuse AB of right △ABC splits it into two smaller right triangles both AA-similar to △ABC: △ACD ∼ △ABC gives b^2 = cd and △CBD ∼ △ABC gives a^2 = ce, whose sum yields a^2 + b^2 = c(d + e) = c^2—a pure similarity proof of the Pythagorean Theorem!",
    guided: {
      prompt:
        "In right △ABC (∠C = 90°), altitude CD meets hypotenuse AB (length c) at D, creating segments AD = d and DB = e (d + e = c). Using △ACD ∼ △ABC and △CBD ∼ △ABC, which pair of proportions sums to prove a^2 + b^2 = c^2?",
      choices: [
        "b / c = d / b (giving b^2 = cd) and a / c = e / a (giving a^2 = ce), summing to c(d + e) = c^2",
        "b / a = d / e and a / b = e / d, summing directly to a^2 + b^2 = c^2",
        "h / d = e / h (giving h^2 = de), which directly implies a^2 + b^2 = c^2 without using c",
      ],
      correct: 0,
      hint: "Write the ratio (leg / hypotenuse) for each smaller right triangle equal to the matching (leg / hypotenuse) of large △ABC.",
    },
    practice: {
      prompt:
        "In △PQR, segment ST is parallel to side QR with S on PQ and T on PR. If PS = 9, SQ = 6, and PT = 12, apply the Triangle Proportionality Theorem to calculate TR.",
      choices: ["TR = 18", "TR = 8", "TR = 9"],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each triangle-similarity theorem configuration on the left to the exact algebraic conclusion it establishes on the right (in right △ABC, altitude h splits hypotenuse c into d and e).",
      pairs: [
        ["Geometric mean for altitude h (△ACD ∼ △CBD)", "h^2 = d × e (so h = √(de))"],
        ["Geometric mean for leg b (△ACD ∼ △ABC)", "b^2 = d × c"],
        ["Segment DE parallel to base BC inside △ABC", "AD / DB = AE / EC"],
        ["Converse check: AD / DB = AE / EC with shared ∠A", "Proves DE || BC via SAS triangle similarity"],
      ],
    },
    check: {
      prompt:
        "In right △ABC (∠C = 90°), altitude CD divides hypotenuse AB into AD = 4 cm and DB = 9 cm. Calculate both altitude CD and leg AC using similarity geometric means.",
      choices: [
        "CD = 6.5 cm and AC = 6 cm",
        "CD = 6 cm and AC = 6 cm",
        "CD = 6 cm and AC = 2√13 cm",
      ],
      correct: 2,
    },
    reteach:
      "For right-triangle altitude problems, remember the 'heartbeat and boomerang' visual rule: the altitude h sits between pieces d and e, so h^2 = d × e (inner product). Each outer leg touches its own adjacent hypotenuse piece AND the whole hypotenuse c = d + e, so leg^2 = (adjacent piece) × (whole hypotenuse). Adding both outer leg equations automatically reconstructs the Pythagorean Theorem: b^2 + a^2 = dc + ec = c^2!",
    transfer: {
      setting: "In urban city-block parcel surveying",
      prompt:
        "Three parallel avenues cross two diverging boulevards. Along West Blvd, two consecutive block frontages measure 120 m and 180 m; along East Blvd, the first corresponding block frontage measures 140 m. By the parallel-lines proportionality theorem, how long is the second frontage along East Blvd?",
      choices: ["210 m", "200 m", "93.3 m"],
      correct: 0,
    },
    show: {
      prompt:
        "In right △XYZ (∠Z = 90°), altitude ZW divides hypotenuse XY into XW = 9 m and WY = 16 m. Use the similarity geometric-mean equations to compute legs XZ and YZ and confirm XZ^2 + YZ^2 = XY^2.",
      choices: [
        "XZ = 12 m, YZ = 16 m, and 12^2 + 16^2 = 20^2",
        "XZ = 15 m, YZ = 20 m, and 15^2 + 20^2 = 625 = 25^2",
        "XZ = 15 m, YZ = 18 m, and 15^2 + 18^2 = 549",
      ],
      correct: 1,
      rubric: {
        what: "proving and applying the Triangle Proportionality Theorem and the similarity-based Pythagorean Theorem",
        notYet:
          "Uses only one sub-segment instead of full hypotenuse c = d + e in leg geometric-mean ratios, or sets up inverted side proportions.",
        partly:
          "Computes parallel-line proportional splits accurately, yet mixes up altitude and leg geometric-mean formulas in right triangles.",
        yes: "Proves both Triangle Proportionality and the Pythagorean Theorem via AA similarity and computes exact proportional lengths accurately.",
      },
    },
  },

  "ccss.math.hsg.srt.c.6": {
    materials:
      "nested similar right-triangle transparencies, trig-ratio definition cards, Pythagorean-triple reference strips, and calculators",
    teach:
      "Every pair of right triangles sharing one acute angle θ is similar by AA (90° and θ), meaning the ratio of any two sides stays constant regardless of how much the triangle is enlarged or shrunk. Those scale-invariant ratios define the three trigonometric ratios of acute angle θ: sin(θ) = opposite / hypotenuse, cos(θ) = adjacent / hypotenuse, and tan(θ) = opposite / adjacent. For example, in every right triangle similar to a 5-12-13 triangle, the angle α opposite the 5-unit leg always satisfies sin(α) = 5/13, cos(α) = 12/13, and tan(α) = 5/12.",
    guided: {
      prompt:
        "Right △ABC has its right angle at C, with legs AC = 8 and BC = 15 and hypotenuse AB = 17. Determine the exact fractions for sin(A), cos(A), and tan(A).",
      choices: [
        "sin(A) = 8/17, cos(A) = 15/17, and tan(A) = 8/15",
        "sin(A) = 15/17, cos(A) = 8/17, and tan(A) = 15/8",
        "sin(A) = 15/8, cos(A) = 8/17, and tan(A) = 15/17",
      ],
      correct: 1,
      hint: "Stand at vertex A: side BC across the triangle is opposite (15), side AC touching A is adjacent (8), and AB across from 90° is the hypotenuse (17).",
    },
    practice: {
      prompt:
        "Right △PQR has acute angle ∠P = 35°, hypotenuse 10, and opposite leg approximately 5.74. Right △STU also has acute angle ∠S = 35°, with hypotenuse 30. Why does sin(35°) stay identical, and what is the opposite leg in △STU?",
      choices: [
        "The triangles are congruent, so the opposite leg remains 5.74",
        "Adding 20 to the hypotenuse adds 20 to the opposite leg, giving 25.74",
        "AA similarity scales every side by k = 3 so k cancels in opp / hyp, giving opposite leg 3 × 5.74 = 17.22",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each acute-angle trigonometric ratio on the left to its exact simplified value on the right.",
      pairs: [
        ["sin(30°) in any 30°-60°-90° triangle", "1/2"],
        ["cos(45°) in any 45°-45°-90° triangle", "√2 / 2"],
        ["tan(60°) in any 30°-60°-90° triangle", "√3"],
        ["tan(θ) opposite leg 7 in a 7-24-25 right triangle", "7/24"],
      ],
    },
    check: {
      prompt:
        "In right △DEF (∠F = 90°), cos(D) = 9/15. A similar right triangle △GHK (∠K = 90°, ∠G = ∠D) has hypotenuse GH = 35. What are the exact lengths of adjacent leg GK and opposite leg HK?",
      choices: [
        "GK = 21 and HK = 28",
        "GK = 28 and HK = 21",
        "GK = 21 and HK = 24",
      ],
      correct: 0,
    },
    reteach:
      "Before writing any trig fraction, label the three edges relative to your chosen reference angle θ in strict order: first H (hypotenuse across from the 90° box—this never changes), second O (opposite side across the interior from θ), and third A (the remaining leg touching θ). Notice that because O and A swap roles when you switch to the other acute angle, labeling from the named angle every single time eliminates ratio reversals.",
    transfer: {
      setting: "In civil highway grade design",
      prompt:
        "A mountain highway climbs steadily at pitch angle θ where tan(θ) = 3/50 (a 6% grade). Over a horizontal map run of 400 m, what exact vertical elevation gain does the road achieve?",
      choices: ["18 m", "24 m", "66.7 m"],
      correct: 1,
    },
    show: {
      prompt:
        "Right triangle △MNP has ∠P = 90° and sin(M) = 8/17. Using similar-triangle scaling and the Pythagorean Theorem, determine exact values for cos(M) and tan(M).",
      choices: [
        "cos(M) = 9/17 and tan(M) = 8/9",
        "cos(M) = 15/17 and tan(M) = 15/8",
        "cos(M) = 15/17 and tan(M) = 8/15",
      ],
      correct: 2,
      rubric: {
        what: "defining sine, cosine, and tangent as similarity-invariant right-triangle side ratios and deriving unknown ratios",
        notYet:
          "Swaps opposite and adjacent legs relative to the target angle or assumes trig ratios change when a right triangle is dilated.",
        partly:
          "Identifies sin, cos, and tan definitions accurately, while making an arithmetic slip recovering the missing leg via the Pythagorean Theorem.",
        yes: "Justifies trig ratios through AA similarity and determines exact sine, cosine, and tangent values accurately across scaled triangles.",
      },
    },
  },

  "ccss.math.hsg.srt.c.7": {
    materials:
      "right-triangle dual-viewpoint angle cards, cofunction identity strips, complementary angle wheels, and dry-erase boards",
    teach:
      "Because the three interior angles of right △ABC (∠C = 90°) sum to 180°, the two acute angles always satisfy ∠A + ∠B = 90°—they are complementary. Viewing the exact same triangle from ∠A versus ∠B swaps which leg is opposite and which leg is adjacent while keeping hypotenuse c unchanged: sin(A) = a / c = cos(B) = cos(90° - A) and cos(A) = b / c = sin(B) = sin(90° - A). Consequently, whenever sin(α) = cos(β) for acute angles, α + β = 90°—for instance, sin(28°) = cos(62°).",
    guided: {
      prompt:
        "In right △ABC (∠C = 90°), sin(A) = 7/25. Without computing any degree measures, what is the exact value of cos(B), and why?",
      choices: [
        "cos(B) = 24/25, because cosine always uses the longer leg of the right triangle",
        "cos(B) = 25/7, because sine and cosine of acute angles are reciprocals",
        "cos(B) = 7/25, because the side opposite ∠A is the exact side adjacent to complementary angle ∠B over the same hypotenuse",
      ],
      correct: 2,
      hint: "Write both sin(A) and cos(B) using segment names BC, AC, and AB to see they represent the exact same fraction.",
    },
    practice: {
      prompt:
        "Determine the acute value of x (in degrees) that satisfies the cofunction equation sin(4x - 7°) = cos(2x + 13°).",
      choices: ["x = 14°", "x = 10°", "x = 16°"],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each trigonometric expression on the left to its exact complementary-angle equivalent on the right.",
      pairs: [
        ["sin(19°)", "cos(71°)"],
        ["cos(54°)", "sin(36°)"],
        ["sin(90° - θ)", "cos(θ)"],
        ["cos(30°)", "sin(60°)"],
      ],
    },
    check: {
      prompt:
        "Acute angles α and β are complementary (α + β = 90°), and cos(α) = 0.6. What are the exact values of sin(β) and sin(α)?",
      choices: [
        "sin(β) = 0.8 and sin(α) = 0.6",
        "sin(β) = 0.6 and sin(α) = 0.8",
        "sin(β) = 0.4 and sin(α) = 0.6",
      ],
      correct: 1,
    },
    reteach:
      "The prefix 'co-' in cosine literally stands for 'complement's sine'—so cos(θ) is shorthand for 'the sine of θ's complement (90° - θ).' Whenever an equation sets sin(expression 1) = cos(expression 2) for acute angles, never set the two angles equal (that only works at 45°!); instead, add the two angle expressions together and set their sum equal to 90°.",
    transfer: {
      setting: "In photovoltaic solar-panel alignment",
      prompt:
        "A solar engineer records the sun's elevation angle above the horizon as 37° and its complementary zenith angle from vertical as 53°. Given sin(37°) ≈ 0.602, what is cos(53°) for computing direct light normal to a horizontal array?",
      choices: ["0.799", "0.398", "0.602"],
      correct: 2,
    },
    show: {
      prompt:
        "Solve cos(5x + 4°) = sin(x + 26°) for x, and report both complementary acute angles of the right triangle.",
      choices: [
        "x = 10°, giving acute angles 54° and 36°",
        "x = 5.5°, giving acute angles 31.5° and 31.5°",
        "x = 10°, giving acute angles 46° and 44°",
      ],
      correct: 0,
      rubric: {
        what: "explaining and applying the complementary-angle cofunction identity sin(θ) = cos(90° - θ) in right triangles",
        notYet:
          "Sets angle expressions equal instead of summing them to 90°, or treats sin(α) and cos(α) as adding to 1.",
        partly:
          "Writes the 90°-sum equation accurately, yet miscalculates either the complementary partner angle or the companion Pythagorean ratio.",
        yes: "Explains opposite-adjacent swapping cleanly and applies sin(θ) = cos(90° - θ) accurately in algebraic and applied contexts.",
      },
    },
  },

  "ccss.math.hsg.srt.c.8": {
    materials:
      "right-triangle angle-of-elevation/depression diagrams, scientific calculators in degree mode, clinometer templates, and ratio selection charts",
    teach:
      "Solving a right triangle means recovering unknown lengths and acute angles from partial measurements using sin, cos, tan, their inverse functions (sin^-1, cos^-1, tan^-1), and a^2 + b^2 = c^2. First check your calculator is in degree mode, identify which sides are opposite, adjacent, and hypotenuse relative to the reference angle, and pick the single ratio linking the known side with the target side (or inverse trig when two sides are known and the angle is unknown). For instance, a 15 m ramp inclined at 20° rises 15 sin(20°) ≈ 5.13 m vertically and spans 15 cos(20°) ≈ 14.10 m horizontally.",
    guided: {
      prompt:
        "A 20 ft extension ladder leans against a vertical building wall, forming a 65° angle with level ground. How high up the wall does the top of the ladder reach (nearest tenth of a foot)?",
      choices: ["18.1 ft", "8.5 ft", "22.1 ft"],
      correct: 0,
      hint: "Relative to the 65° ground angle, the wall height is opposite and the 20 ft ladder is the hypotenuse, so compute 20 × sin(65°).",
    },
    practice: {
      prompt:
        "Standing on level ground 40 m horizontally from the base of a radio tower, a surveyor measures an angle of elevation of 52° to the tower's top. What is the tower's height to the nearest tenth of a meter?",
      choices: ["31.3 m", "51.2 m", "65.0 m"],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each right-triangle unknown-measurement setup on the left to the exact equation that isolates x on the right.",
      pairs: [
        ["Hypotenuse 18, acute angle 34°, find opposite leg x", "x = 18 sin(34°)"],
        ["Adjacent leg 25, acute angle 42°, find hypotenuse x", "x = 25 / cos(42°)"],
        ["Opposite leg 9, adjacent leg 14, find acute angle x", "x = tan^-1(9 / 14)"],
        ["Perpendicular legs 11 and 60, find hypotenuse x", "x = √(11^2 + 60^2) = 61"],
      ],
    },
    check: {
      prompt:
        "A right triangle has hypotenuse 26 cm and one leg measuring 10 cm. Compute the remaining leg and the acute angle θ opposite the 10 cm leg (nearest tenth of a degree).",
      choices: [
        "Other leg 24 cm and θ ≈ 67.4°",
        "Other leg 27.9 cm and θ ≈ 22.6°",
        "Other leg 24 cm and θ ≈ 22.6°",
      ],
      correct: 2,
    },
    reteach:
      "Always write out the full three-piece ratio equation BEFORE punching calculator keys—especially when x lands in the denominator! For example, writing tan(28°) = 120 / d makes it unmistakable that you must DIVIDE (d = 120 / tan(28°)), not multiply. Also draw a horizontal sight line on every angle-of-depression problem so you put the angle between the horizontal line and the line of sight (matching the alternate interior angle of elevation at the ground).",
    transfer: {
      setting: "In search-and-rescue drone operations",
      prompt:
        "A rescue drone hovering 120 m directly above flat terrain spots a stranded hiker at a 28° angle of depression below horizontal. To the nearest tenth of a meter, what is the horizontal ground distance from directly beneath the drone to the hiker?",
      choices: ["225.7 m", "63.8 m", "255.6 m"],
      correct: 0,
    },
    show: {
      prompt:
        "A steel guy wire anchored on level ground 14 m from the base of a vertical antenna mast attaches 22 m up the mast. Compute both the guy wire's length and its angle of elevation with the ground (nearest tenth).",
      choices: [
        "Wire length ≈ 26.1 m and elevation angle ≈ 32.5°",
        "Wire length ≈ 26.1 m and elevation angle ≈ 57.5°",
        "Wire length ≈ 17.0 m and elevation angle ≈ 57.5°",
      ],
      correct: 1,
      rubric: {
        what: "selecting and applying trigonometric ratios, inverse trig functions, and the Pythagorean Theorem to solve right triangles",
        notYet:
          "Multiplies when the unknown lies in the denominator, places angle of depression against the vertical leg, or uses radian mode instead of degrees.",
        partly:
          "Chooses the correct trig ratio and solves for side lengths accurately, while reversing opposite/adjacent inside an inverse-trig angle check.",
        yes: "Sets up and solves direct, denominator-unknown, and inverse right-triangle trigonometry problems accurately in real-world models.",
      },
    },
  },

  "ccss.math.hsg.srt.d.9": {
    materials:
      "acute-and-obtuse altitude triangle overlays, trig-area proof strips, surveyor lot maps, and scientific calculators",
    teach:
      "Every triangle has area A = (1/2)(base)(height), and trigonometry lets you replace an unmeasured vertical height h directly with side and angle data. In △ABC with base b and adjacent side a enclosing ∠C, dropping altitude h to side b (or to the extension of side b when ∠C is obtuse) forms a right triangle giving h = a sin(C) (since sin(180° - C) = sin(C) for obtuse angles too). Substituting h = a sin(C) derives A = (1/2)ab sin(C)—for example, a = 10 cm, b = 14 cm, and ∠C = 30° enclose (1/2)(10)(14)(0.5) = 35 cm^2.",
    guided: {
      prompt:
        "In △ABC, side b = 12 m forms the base and side a = 9 m meets it at ∠C = 40°. Express the altitude h to base b and compute the triangle's area to the nearest tenth.",
      choices: [
        "h = 9 cos(40°) and area ≈ 41.4 m^2",
        "h = 9 sin(40°) and area ≈ 34.7 m^2",
        "h = 9 sin(40°) and area ≈ 69.4 m^2",
      ],
      correct: 1,
      hint: "In the right triangle formed by side a = 9 m and altitude h, h is opposite ∠C = 40°, then substitute into (1/2)(12)(h).",
    },
    practice: {
      prompt:
        "Calculate the exact area of △PQR given side lengths p = 8 cm and q = 15 cm with included obtuse angle ∠R = 120°.",
      choices: [
        "60√3 cm^2",
        "30 cm^2",
        "30√3 cm^2",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each SAS triangle specification on the left to its exact enclosed area on the right.",
      pairs: [
        ["a = 10, b = 12, included ∠C = 30°", "30 square units"],
        ["a = 8, b = 10, included ∠C = 45°", "20√2 square units"],
        ["a = 6, b = 14, included ∠C = 60°", "21√3 square units"],
        ["a = 9, b = 10, included ∠C = 90°", "45 square units"],
      ],
    },
    check: {
      prompt:
        "Why does the formula A = (1/2)ab sin(C) remain completely valid when included angle ∠C is obtuse (such as 135°)?",
      choices: [
        "The exterior altitude forms a right triangle with acute angle 180° - C, and sin(180° - C) = sin(C) yields h = a sin(C)",
        "Because cos(135°) is negative, multiplying by 1/2 reverses the sign back to positive area",
        "Obtuse triangles have twice the base of acute triangles, canceling the exterior height drop",
      ],
      correct: 0,
    },
    reteach:
      "Always verify that the angle you plug into A = (1/2)ab sin(C) is the INCLUDED angle sitting right between the two known sides a and b! Picture a hinged pair of chopsticks of lengths a and b: when they open to 90°, sin(90°) = 1 maximizes the area at (1/2)ab; swinging them closer to 0° or flatter toward 180° shrinks sin(C) symmetrically—which is also why solving sin(C) = k for an unknown angle produces both an acute angle and its 180° - C obtuse supplement.",
    transfer: {
      setting: "In commercial land appraisal",
      prompt:
        "A triangular corner parcel borders two intersecting avenues for lengths of 60 m and 85 m meeting at a 72° corner angle. Compute the parcel's area to the nearest square meter.",
      choices: ["4,850 m^2", "2,425 m^2", "788 m^2"],
      correct: 1,
    },
    show: {
      prompt:
        "A triangle has two sides measuring 12 in and 16 in and encloses an area of 48√2 in^2. Find BOTH possible degree measures of the included angle ∠C (0° < C < 180°).",
      choices: [
        "45° only (no obtuse angle)",
        "30° or 150°",
        "45° or 135°",
      ],
      correct: 2,
      rubric: {
        what: "deriving A = (1/2)ab sin(C) from altitude trigonometry for acute and obtuse triangles and solving direct and inverse area tasks",
        notYet:
          "Uses cosine instead of sine, drops the 1/2 factor, or plugs in a non-included angle between the two sides.",
        partly:
          "Computes direct SAS triangle areas accurately, yet misses the supplementary obtuse angle when inverting sin(C).",
        yes: "Derives A = (1/2)ab sin(C) across acute and obtuse cases cleanly and solves both direct area and dual-angle inverse tasks.",
      },
    },
  },

  "ccss.math.hsg.srt.d.10": {
    materials:
      "oblique-triangle altitude derivation boards, Law-of-Sines and Law-of-Cosines proof cards, special-angle tables, and calculators",
    teach:
      "Splitting any non-right triangle with a single altitude derives two universal oblique-triangle laws. Writing altitude h from vertex C in two ways—h = b sin(A) and h = a sin(B)—equates them to produce the Law of Sines: sin(A) / a = sin(B) / b = sin(C) / c. Applying the Pythagorean Theorem to the right triangle formed by altitude h = a sin(C) and base piece b - a cos(C) yields c^2 = a^2 sin^2(C) + b^2 - 2ab cos(C) + a^2 cos^2(C); factoring sin^2(C) + cos^2(C) = 1 derives the Law of Cosines: c^2 = a^2 + b^2 - 2ab cos(C), which simplifies directly to c^2 = a^2 + b^2 when C = 90°.",
    guided: {
      prompt:
        "In deriving the Law of Sines for acute △ABC, dropping altitude h from C to side AB gives h = b sin(A) and h = a sin(B). Equating both expressions for h and dividing by ab yields which relation?",
      choices: [
        "sin(A) / b = sin(B) / a",
        "a sin(A) = b sin(B)",
        "sin(A) / a = sin(B) / b",
      ],
      correct: 2,
      hint: "Start with b sin(A) = a sin(B) and divide both sides by the product ab so matching letters pair together.",
    },
    practice: {
      prompt:
        "In proving the Law of Cosines, expanding c^2 = (a sin C)^2 + (b - a cos C)^2 produces a^2 sin^2(C) + a^2 cos^2(C) + b^2 - 2ab cos(C). Which identity collapses the first two terms to a^2?",
      choices: [
        "The Pythagorean identity sin^2(C) + cos^2(C) = 1",
        "The complementary cofunction identity sin(C) = cos(90° - C)",
        "The triangle inequality a + b > c",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each derivation step or special case of the Laws of Sines and Cosines on the left to its exact algebraic result on the right.",
      pairs: [
        ["Equate two altitude expressions b sin(A) = a sin(B)", "Law of Sines: sin(A) / a = sin(B) / b"],
        ["Set C = 90° in c^2 = a^2 + b^2 - 2ab cos(C)", "Pythagorean Theorem c^2 = a^2 + b^2 since cos(90°) = 0"],
        ["Set obtuse C > 90° in -2ab cos(C)", "Negative cosine adds a positive term, forcing c^2 > a^2 + b^2"],
        ["Rearrange c^2 = a^2 + b^2 - 2ab cos(C) for cos(C)", "cos(C) = (a^2 + b^2 - c^2) / (2ab)"],
      ],
    },
    check: {
      prompt:
        "In △ABC, a = 6, b = 10, and included angle ∠C = 120° (with cos(120°) = -1/2). Apply the Law of Cosines to find the exact length of side c.",
      choices: ["c = 2√19", "c = 14", "c = 16"],
      correct: 1,
    },
    reteach:
      "Think of the Law of Cosines as the 'upgraded Pythagorean Theorem' with a correction term -2ab cos(C) that adjusts for non-90° corners: when C is 90°, cos(90°) = 0 turns the correction off; when C is acute (< 90°), cos(C) > 0 shrinks c^2 below a^2 + b^2; when C is obtuse (> 90°), cos(C) < 0 makes -2ab cos(C) positive and stretches c^2 beyond a^2 + b^2! Always watch that double negative on obtuse angles.",
    transfer: {
      setting: "In autonomous drone triangulation",
      prompt:
        "A sensor triangle △PQR has ∠P = 30°, ∠Q = 45°, and distance p = 10 m opposite ∠P. Using the Law of Sines with exact special-angle values, find the exact distance q opposite ∠Q.",
      choices: [
        "5√2 m",
        "20 m",
        "10√2 m",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Triangle XYZ has exact side lengths x = 5, y = 7, and z = 8. Use the Law of Cosines to compute the exact value of cos(Y) and the exact degree measure of ∠Y.",
      choices: [
        "cos(Y) = 1/2 and ∠Y = 60°",
        "cos(Y) = -1/2 and ∠Y = 120°",
        "cos(Y) = √3 / 2 and ∠Y = 30°",
      ],
      correct: 0,
      rubric: {
        what: "deriving the Laws of Sines and Cosines via right-triangle altitudes and applying exact trigonometric evaluations",
        notYet:
          "Drops the negative sign in -2ab cos(C) for obtuse angles or pairs angles with adjacent instead of opposite sides in Law of Sines.",
        partly:
          "Applies the finished formulas accurately, yet leaves a gap in the altitude or sin^2 + cos^2 = 1 derivation steps.",
        yes: "Proves both Laws of Sines and Cosines rigorously from altitudes and computes exact non-right triangle solutions cleanly.",
      },
    },
  },

  "ccss.math.hsg.srt.d.11": {
    materials:
      "oblique-triangle decision-tree charts, ambiguous-SSA diagram cards, surveying bearing maps, and scientific calculators",
    teach:
      "Solving applied non-right triangles begins with diagnosing your given pattern: use the Law of Sines whenever you have a complete opposite angle-side pair (AAS, ASA, or checking SSA for zero, one, or two possible triangles); use the Law of Cosines when no opposite pair is given (SAS or SSS). For SSS triangles, solving for the largest angle first (opposite the longest side) determines unambiguously whether the triangle is obtuse or acute because cosine turns negative above 90°, whereas sine stays positive for both acute and obtuse angles.",
    guided: {
      prompt:
        "Two fire-lookout towers A and B sit 12 km apart along a ridge. Tower A sights smoke at ∠CAB = 50° and Tower B sights it at ∠CBA = 62°. Find angle ∠C and distance AC (opposite ∠B) to the nearest tenth of a kilometer.",
      choices: [
        "∠C = 68° and AC ≈ 11.4 km",
        "∠C = 68° and AC ≈ 9.9 km",
        "∠C = 68° and AC ≈ 12.6 km",
      ],
      correct: 0,
      hint: "Compute ∠C = 180° - 50° - 62° = 68°, then solve AC / sin(62°) = 12 / sin(68°).",
    },
    practice: {
      prompt:
        "Two hikers depart from a trailhead along straight trails forming a 105° angle. Hiker 1 walks 8 km and Hiker 2 walks 11 km. Using the Law of Cosines, how far apart are the two hikers to the nearest tenth of a kilometer?",
      choices: ["11.8 km", "15.2 km", "13.6 km"],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each given triangle configuration on the left to the optimal solution strategy or SSA outcome on the right.",
      pairs: [
        ["Given ∠A = 42°, ∠B = 75°, c = 18 (ASA)", "Find ∠C = 63°, then apply Law of Sines"],
        ["Given a = 14, b = 19, ∠C = 58° (SAS)", "Apply Law of Cosines directly to find side c"],
        ["Given a = 9, b = 12, c = 16 (SSS)", "Apply Law of Cosines first to find largest angle ∠C"],
        ["Given ∠A = 30°, a = 6, b = 10 (SSA with 5 < 6 < 10)", "Law of Sines yields two distinct valid triangles"],
      ],
    },
    check: {
      prompt:
        "A triangular bridge truss has side lengths a = 9 m, b = 12 m, and c = 17 m. Apply the Law of Cosines to determine the largest interior angle ∠C to the nearest tenth of a degree.",
      choices: ["72.8°", "117.6°", "107.2°"],
      correct: 2,
    },
    reteach:
      "Use a rapid two-question selector on every oblique triangle: Question 1—'Do I know at least one angle AND the side directly across from it?' If YES, start with the Law of Sines (and if the given pattern is SSA with an acute angle, check height h = b sin(A) to test for 0, 1, or 2 triangles!). If NO (SAS or SSS), start with the Law of Cosines. Finally, verify that the longest side always sits opposite the largest angle.",
    transfer: {
      setting: "In coastal marine navigation",
      prompt:
        "A survey vessel sails 15 km from Port A to Buoy B, pivots to create interior triangle angle ∠ABC = 74°, and sails 19 km to Buoy C. What is the straight-line return distance from Buoy C directly back to Port A (nearest tenth of a kilometer)?",
      choices: ["20.7 km", "27.3 km", "18.5 km"],
      correct: 0,
    },
    show: {
      prompt:
        "In △DEF, ∠D = 30°, opposite side d = 7 cm, and adjacent side e = 10 cm (SSA). Determine how many valid triangles exist and find every possible measure of ∠E to the nearest tenth of a degree.",
      choices: [
        "One triangle with ∠E ≈ 45.6° only, because 134.4° exceeds 90°",
        "Two triangles, with ∠E ≈ 45.6° or ∠E ≈ 134.4° (since h = 5 < 7 < 10 and 30° + 134.4° < 180°)",
        "No valid triangle exists because d = 7 cm is shorter than e = 10 cm",
      ],
      correct: 1,
      rubric: {
        what: "selecting and applying the Laws of Sines and Cosines to solve ASA, AAS, SAS, SSS, and ambiguous SSA problems",
        notYet:
          "Attempts Law of Sines without an opposite angle-side pair, drops the obtuse SSA case, or misorders subtraction in SSS Law of Cosines.",
        partly:
          "Chooses the correct law and executes SAS or ASA accurately, yet overlooks verifying the second triangle in an ambiguous SSA case.",
        yes: "Selects the optimal oblique-triangle law accurately, handles obtuse cosines and ambiguous SSA cases rigorously, and verifies triangle bounds.",
      },
    },
  },
};
