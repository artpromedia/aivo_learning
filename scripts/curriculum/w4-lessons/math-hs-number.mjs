/**
 * Wave 4 authored skill lessons — High School Math: Number & Quantity (30 skills).
 *
 * Compiled together with `math-hs-algebra.mjs` into
 * `math-g9-algebra-lessons-fall-2026.ts` by
 * `scripts/curriculum/k12-9-wave4-lesson-packs.mjs`.
 */
export const lessons = {
  // =========================================================================
  // THE COMPLEX NUMBER SYSTEM (HSN-CN — 9 skills)
  // =========================================================================

  "ccss.math.hsn.cn.a.1": {
    materials:
      "complex-number standard-form cards, powers-of-i four-position cycle wheel, radical simplification strips, and graphing notebooks",
    teach:
      "No real number squared equals a negative value, so we extend the number system with the imaginary unit i defined by i^2 = -1. Every complex number is written in standard form a + bi, where a is the real part and b is the real coefficient of the imaginary part. Square roots of negative numbers factor through i—for instance, sqrt(-36) = sqrt(36)·i = 6i, so 5 - sqrt(-16) simplifies to 5 - 4i. Because i^4 = (i^2)^2 = 1, higher integer powers repeat every four steps (i, -1, -i, 1), making i^18 = (i^4)^4 · i^2 = -1.",
    guided: {
      prompt:
        "Rewrite the expression 9 - sqrt(-64) in standard complex form a + bi by extracting the imaginary unit i.",
      choices: ["9 - 8i", "9 + 8i", "1 - 8i"],
      correct: 0,
      hint: "Evaluate sqrt(-64) as 8i first, then keep the subtraction sign in front of the imaginary term.",
    },
    practice: {
      prompt:
        "Use the four-step cycle of powers of i to reduce i^23 and write the result in standard a + bi form.",
      choices: ["0 + 1i", "0 - 1i", "-1 + 0i"],
      correct: 1,
    },
    sort: {
      prompt:
        "Pair each complex expression containing roots or powers of i with its reduced standard a + bi form.",
      pairs: [
        ["sqrt(-121)", "0 + 11i"],
        ["-4 + sqrt(-9)", "-4 + 3i"],
        ["6 - i^2", "7 + 0i"],
        ["3i^3 - 2", "-2 - 3i"],
      ],
    },
    check: {
      prompt:
        "When 4i^2 - sqrt(-25) + 10 is simplified completely into a + bi form, what are its real part a and imaginary coefficient b?",
      choices: [
        "a = 14 and b = -5",
        "a = 6 and b = 5",
        "a = 6 and b = -5",
      ],
      correct: 2,
    },
    reteach:
      "Treat the powers of i as a four-stop circular dial moving from i to -1 to -i to 1 and back again. Divide any positive exponent by 4 and read only the remainder: remainder 1 gives i, remainder 2 gives -1, remainder 3 gives -i, and remainder 0 gives 1. Whenever you pull i out of sqrt(-k) for k > 0, check by squaring your answer—for example, (5i)^2 = 25i^2 = -25 confirms sqrt(-25) = 5i, and the imaginary part b is the real coefficient attached to i.",
    transfer: {
      setting: "In an AC circuit impedance log",
      prompt:
        "An electrical technician writes an inductor's unreduced impedance as Z = 12 + sqrt(-144) ohms. Express Z in standard complex notation.",
      choices: ["12 + 12i ohms", "12 - 12i ohms", "24 + 0i ohms"],
      correct: 0,
    },
    show: {
      prompt:
        "Simplify the full expression 7i^2 + 3i^4 - sqrt(-81) + 2i^3 into standard a + bi form.",
      choices: ["-4 - 7i", "-4 - 11i", "10 - 11i"],
      correct: 1,
      rubric: {
        what: "defining i^2 = -1, simplifying negative radicands and integer powers of i, and writing standard a + bi form",
        notYet:
          "Treats i^2 as positive 1, leaves negative radicands unfactored, or drops negative signs when cycling powers of i.",
        partly:
          "Converts simple negative square roots using i, yet slips on remainders modulo 4 or when combining multiple real and imaginary terms.",
        yes: "Accurately reduces negative radicals and higher powers of i using i^2 = -1 and expresses every result cleanly in a + bi form.",
      },
    },
  },

  "ccss.math.hsn.cn.a.2": {
    materials:
      "complex binomial area-grid mats, real-imaginary column organizers, algebraic field-property reference strips, and dry-erase boards",
    teach:
      "Complex numbers obey the same commutative, associative, and distributive laws as real numbers. To add or subtract, group real parts together and imaginary parts together, distributing any subtraction sign across both terms inside parentheses. To multiply, distribute every term of the first binomial across the second and immediately replace i^2 with -1 before collecting like terms. For example, (2 - 5i)(3 + 4i) expands to 6 + 8i - 15i - 20i^2 = 6 - 7i + 20 = 26 - 7i.",
    guided: {
      prompt:
        "Compute the complex difference (8 - 3i) - (5 - 9i) and write your answer in a + bi form.",
      choices: ["3 - 12i", "3 + 6i", "13 + 6i"],
      correct: 1,
      hint: "Distribute the minus sign to both 5 and -9i so the second group becomes -5 + 9i before combining.",
    },
    practice: {
      prompt:
        "Use the distributive property and i^2 = -1 to compute the product (4 - 3i)(2 + 5i) in standard form.",
      choices: ["-7 + 14i", "8 - 15i", "23 + 14i"],
      correct: 2,
    },
    sort: {
      prompt:
        "Connect each complex sum, difference, or product with its fully simplified a + bi equivalent.",
      pairs: [
        ["(5 + 2i) + (-8 + 6i)", "-3 + 8i"],
        ["(6 - i) - (4 + 7i)", "2 - 8i"],
        ["3i(4 - 2i)", "6 + 12i"],
        ["(2 + 3i)^2", "-5 + 12i"],
      ],
    },
    check: {
      prompt:
        "Evaluate (3 - 2i)^2 - (1 - 7i) completely and write the simplified result in standard complex form.",
      choices: ["4 - 5i", "12 - 19i", "4 - 19i"],
      correct: 0,
    },
    reteach:
      "Lay out complex multiplication in a 2-by-2 area grid with the terms of the first factor across the top and the second factor down the side. Multiply into all four boxes, circle the bottom-right i^2 box, and flip its sign so it turns into a real number ready to combine with the top-left box. For (3 - 2i)^2, the four cells are 9, -6i, -6i, and +4i^2 = -4, so the real total is 9 - 4 = 5 and the imaginary total is -12i.",
    transfer: {
      setting: "In an AC voltage calculation",
      prompt:
        "An alternating-current circuit carries complex current I = 3 + 2i amperes through impedance Z = 6 - i ohms. Using V = I · Z, what is the complex voltage V?",
      choices: ["16 + 9i volts", "20 + 9i volts", "18 - 2i volts"],
      correct: 1,
    },
    show: {
      prompt:
        "Expand and combine all terms of (5 + 4i)(2 - 3i) + 2(1 - 6i) into standard a + bi form.",
      choices: ["-2 - 19i", "24 + 5i", "24 - 19i"],
      correct: 2,
      rubric: {
        what: "adding, subtracting, and multiplying complex numbers using field properties and the substitution i^2 = -1",
        notYet:
          "Multiplies only real-by-real and imaginary-by-imaginary terms or keeps +i^2 without converting it to -1.",
        partly:
          "Distributes all four products accurately, yet drops a negative sign during subtraction or when flipping the i^2 term.",
        yes: "Applies field properties and i^2 = -1 reliably across multi-step sums, differences, squares, and products of complex numbers.",
      },
    },
  },

  "ccss.math.hsn.cn.a.3": {
    materials:
      "complex-conjugate mirror cards, modulus right-triangle grids, rationalizing fraction templates, and scientific calculators",
    teach:
      "For any complex number z = a + bi, its complex conjugate z̄ = a - bi preserves the real part a and reverses only the sign of the imaginary part. Multiplying a complex number by its conjugate always eliminates i and yields a nonnegative real number: z·z̄ = (a + bi)(a - bi) = a^2 + b^2, which equals the square of the modulus |z| = sqrt(a^2 + b^2). To write a quotient in a + bi form, multiply numerator and denominator by the denominator's conjugate—for example, (5 + i)/(2 - i) = (5 + i)(2 + i)/(4 + 1) = (9 + 7i)/5.",
    guided: {
      prompt:
        "For the complex number z = -6 + 8i, determine both its complex conjugate and its modulus |z|.",
      choices: [
        "Conjugate 6 + 8i and modulus 10",
        "Conjugate -6 - 8i and modulus 100",
        "Conjugate -6 - 8i and modulus 10",
      ],
      correct: 2,
      hint: "Keep -6 unchanged, flip +8i to -8i, and take the positive square root of (-6)^2 + 8^2.",
    },
    practice: {
      prompt:
        "Use the conjugate of the denominator to write the quotient (7 - 4i) / (3 + 2i) in standard a + bi form.",
      choices: ["1 - 2i", "1 + 2i", "29/13 - 26i/13"],
      correct: 0,
    },
    sort: {
      prompt:
        "Link each conjugate, modulus, or complex division task with its verified exact value.",
      pairs: [
        ["Conjugate of -9 - 4i", "-9 + 4i"],
        ["Product (5 - 2i)(5 + 2i)", "29 + 0i"],
        ["Modulus of 9 - 12i", "15 units"],
        ["Quotient (10 + 5i) / (2 - i)", "3 + 4i"],
      ],
    },
    check: {
      prompt:
        "Simplify the complex quotient (18 + i) / (4 + 3i) into standard a + bi form.",
      choices: ["3 + 2i", "3 - 2i", "9/2 + i/3"],
      correct: 1,
    },
    reteach:
      "Dividing complex numbers cannot be done by dividing real parts and imaginary parts separately because the whole denominator a + bi divides the entire numerator. Multiplying top and bottom by a - bi multiplies by 1 without changing the quotient while turning the denominator into a^2 + b^2. Always check your final answer q by multiplying q by the original denominator—for (18 + i)/(4 + 3i), confirming (3 - 2i)(4 + 3i) = 12 + 9i - 8i + 6 = 18 + i proves the quotient is exact.",
    transfer: {
      setting: "In a signal-filter current check",
      prompt:
        "A bandpass filter measures complex voltage V = 14 + 2i volts across impedance Z = 1 + 3i ohms. Using I = V / Z, compute the complex current I.",
      choices: [
        "14 + 2i/3 amperes",
        "2 + 4i amperes",
        "2 - 4i amperes",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compute the simplified complex quotient (11 - 2i) / (1 - 2i) and find the modulus of that resulting complex number.",
      choices: [
        "Quotient 3 + 4i with modulus 5",
        "Quotient 3 - 4i with modulus 25",
        "Quotient 11 + i with modulus 5",
      ],
      correct: 0,
      rubric: {
        what: "forming complex conjugates, computing moduli via z·z̄, and writing complex quotients in standard a + bi form",
        notYet:
          "Flips the sign of the real part when forming a conjugate or divides real and imaginary terms independently across a fraction bar.",
        partly:
          "Identifies the denominator's conjugate and clears i from the denominator, yet miscalculates one numerator product or forgets the square root in the modulus.",
        yes: "Uses complex conjugates accurately to compute nonnegative moduli and simplify complex quotients with multiplication checks.",
      },
    },
  },

  "ccss.math.hsn.cn.b.4": {
    materials:
      "complex-plane polar-and-rectangular overlay grids, special-angle unit-circle cards, protractors, and graphing calculators",
    teach:
      "Every complex number z = a + bi corresponds to point (a, b) on the complex plane, where the horizontal axis is real and the vertical axis is imaginary. In polar form, the same point is written z = r(cos θ + i sin θ), where r = sqrt(a^2 + b^2) >= 0 is the distance from the origin and θ is the counterclockwise angle from the positive real axis with a = r cos θ and b = r sin θ. Always check the quadrant of (a, b) to choose θ—for instance, -2 + 2√3 i lies in Quadrant II with r = 4 and θ = 120°—and note that 0 = 0(cos θ + i sin θ) allows any angle θ.",
    guided: {
      prompt:
        "Convert the polar complex number z = 8(cos 150° + i sin 150°) into rectangular a + bi form.",
      choices: ["-4√3 + 4i", "4√3 + 4i", "-4 + 4√3 i"],
      correct: 0,
      hint: "In Quadrant II at 150°, cosine equals -√3/2 and sine equals +1/2; multiply both by radius 8.",
    },
    practice: {
      prompt:
        "Rewrite z = 3 - 3i in polar form r(cos θ + i sin θ) using a standard angle in 0° <= θ < 360°.",
      choices: [
        "3√2(cos 135° + i sin 135°)",
        "3√2(cos 315° + i sin 315°)",
        "6(cos 315° + i sin 315°)",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Associate each rectangular complex point with its matching polar radius and standard angle (0° <= θ < 360°).",
      pairs: [
        ["-7 + 0i", "r = 7, θ = 180°"],
        ["0 - 6i", "r = 6, θ = 270°"],
        ["2√3 + 2i", "r = 4, θ = 30°"],
        ["-5 - 5i", "r = 5√2, θ = 225°"],
      ],
    },
    check: {
      prompt:
        "Point z = -3 - 3√3 i sits in Quadrant III of the complex plane. Which polar form represents z with 0° <= θ < 360°?",
      choices: [
        "6(cos 60° + i sin 60°)",
        "6(cos 210° + i sin 210°)",
        "6(cos 240° + i sin 240°)",
      ],
      correct: 2,
    },
    reteach:
      "Plot the sign of a and b before touching an inverse tangent key! Because arctan(b/a) only outputs angles between -90° and 90°, it puts Quadrant II and Quadrant III points in the opposite quadrant unless you add 180°. Always run a two-second sign check: recompute r cos θ and r sin θ to verify both signs match your original a and b coordinates.",
    transfer: {
      setting: "In a radar phasor display",
      prompt:
        "A radar receiver logs an incoming return in polar phasor form as 10(cos 300° + i sin 300°) millivolts. What are its rectangular real and imaginary components?",
      choices: [
        "5 - 5√3 i millivolts",
        "-5 + 5√3 i millivolts",
        "5√3 - 5i millivolts",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Convert z = -2√3 + 2i to polar form on 0° <= θ < 360° and state why the complex number 0 does not have a single unique polar angle.",
      choices: [
        "4(cos 120° + i sin 120°), and 0 equals 0(cos θ + i sin θ) only at θ = 0°",
        "4(cos 150° + i sin 150°), and 0 equals 0(cos θ + i sin θ) for any angle θ",
        "4(cos 330° + i sin 330°), and 0 has modulus 1 at θ = 0°",
      ],
      correct: 1,
      rubric: {
        what: "converting complex numbers between rectangular and polar coordinates and interpreting quadrant angles and the origin",
        notYet:
          "Uses the reference angle directly without quadrant adjustment or swaps sine and cosine when recovering rectangular parts.",
        partly:
          "Computes the modulus r accurately and converts Quadrant I points, yet misplaces angles in Quadrants II–IV or overlooks the zero-radius ambiguity.",
        yes: "Converts accurately between rectangular and polar forms in all four quadrants and explains why r = 0 admits any argument θ.",
      },
    },
  },

  "ccss.math.hsn.cn.b.5": {
    materials:
      "transparent complex-plane rotation overlays, vector parallelogram templates, polar multiplication dials, and colored markers",
    teach:
      "Complex arithmetic acts directly as geometry on the complex plane. Adding w = c + di to z translates z horizontally by c and vertically by d along the diagonal of a parallelogram, while conjugation z̄ reflects z across the real axis. In polar form, multiplication scales and rotates simultaneously: multiplying r1(cos θ1 + i sin θ1) by r2(cos θ2 + i sin θ2) yields modulus r1·r2 and angle θ1 + θ2. In particular, multiplying any complex number by i (radius 1, angle 90°) rotates that point 90° counterclockwise around the origin.",
    guided: {
      prompt:
        "On the complex plane, point z = 4 - 3i is multiplied by i. What geometric motion occurs, and what is the resulting complex number?",
      choices: [
        "A 90° clockwise rotation to -3 - 4i",
        "A 90° counterclockwise rotation to 3 + 4i",
        "A reflection across the real axis to 4 + 3i",
      ],
      correct: 1,
      hint: "Compute i(4 - 3i) using i^2 = -1, then compare the plotted angle of 4 - 3i (Quadrant IV) with the new point in Quadrant I.",
    },
    practice: {
      prompt:
        "Complex number z1 has modulus 3 and argument 40°, while z2 has modulus 5 and argument 75°. What are the modulus and argument of the product z1 · z2?",
      choices: [
        "Modulus 8 and argument 115°",
        "Modulus 15 and argument 35°",
        "Modulus 15 and argument 115°",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Map each complex-plane operation on a nonzero point z to the geometric motion it performs.",
      pairs: [
        ["Adding -4 + 6i to z", "Translates 4 left and 6 up"],
        ["Taking the conjugate of z", "Reflects across the real axis"],
        ["Multiplying z by 3i", "Scales by 3 and rotates 90° counterclockwise"],
        ["Multiplying z by -1", "Rotates 180° around the origin"],
      ],
    },
    check: {
      prompt:
        "Multiply z = 2(cos 50° + i sin 50°) by w = 4(cos 100° + i sin 100°). What are the polar coordinates and quadrant of the product zw?",
      choices: [
        "r = 8, θ = 150°, located in Quadrant II",
        "r = 6, θ = 150°, located in Quadrant II",
        "r = 8, θ = 50°, located in Quadrant I",
      ],
      correct: 0,
    },
    reteach:
      "Keep additive motions and multiplicative motions clearly separated. Addition slides every point by the same horizontal and vertical vector shift without turning it, whereas multiplication pivots around the origin by adding angles and stretches distance from the origin by multiplying radii. Test with z = 2 (r = 2, θ = 0°) and w = 3i (r = 3, θ = 90°): the product 6i lands at radius 2·3 = 6 and angle 0° + 90° = 90°.",
    transfer: {
      setting: "In a 2D game graphics engine",
      prompt:
        "A developer stores a polygon corner as z = 5 + 2i and wants to rotate it 90° counterclockwise while doubling its distance from the origin. Which complex multiplier achieves this, and where does the corner land?",
      choices: [
        "Multiply by 2 + i, moving the corner to 8 + 9i",
        "Multiply by 2i, moving the corner to -4 + 10i",
        "Multiply by -2i, moving the corner to 4 - 10i",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Given z = 2 + 2√3 i (modulus 4, angle 60°) and w = -3 + 3√3 i (modulus 6, angle 120°), predict the modulus, argument, and rectangular value of zw.",
      choices: [
        "Modulus 10, angle 180°, rectangular value -10",
        "Modulus 24, angle 60°, rectangular value 12 + 12√3 i",
        "Modulus 24, angle 180°, rectangular value -24",
      ],
      correct: 2,
      rubric: {
        what: "interpreting complex addition, conjugation, and polar multiplication geometrically as translations, reflections, dilations, and rotations",
        notYet:
          "Adds moduli instead of multiplying them during complex multiplication or treats multiplying by i as a reflection.",
        partly:
          "Predicts translations and reflections accurately, yet slips when combining both scaling and angle addition for products.",
        yes: "Accurately links rectangular and polar operations to translations, reflections, dilations, and rotations and confirms results algebraically.",
      },
    },
  },

  "ccss.math.hsn.cn.b.6": {
    materials:
      "complex-plane coordinate grids, Pythagorean right-triangle overlays, midpoint average strips, and straightedges",
    teach:
      "Distance and midpoint on the complex plane work directly with complex arithmetic. The distance between z1 = a1 + b1i and z2 = a2 + b2i is the modulus of their difference, |z2 - z1| = sqrt((a2 - a1)^2 + (b2 - b1)^2), matching the hypotenuse of a right triangle with legs |a2 - a1| and |b2 - b1|. The midpoint is their complex average, (z1 + z2)/2 = (a1 + a2)/2 + ((b1 + b2)/2)i. For example, between -1 + 2i and 7 + 8i, the difference 8 + 6i has distance 10, while the average (6 + 10i)/2 gives midpoint 3 + 5i.",
    guided: {
      prompt:
        "Calculate the distance |z2 - z1| between z1 = -3 + 5i and z2 = 2 - 7i on the complex plane.",
      choices: ["17 units", "7 units", "13 units"],
      correct: 2,
      hint: "Compute z2 - z1 = (2 - (-3)) + (-7 - 5)i = 5 - 12i, then find its modulus sqrt(5^2 + (-12)^2).",
    },
    practice: {
      prompt:
        "Find the midpoint of the segment joining z1 = -8 + 11i and z2 = 4 - 3i on the complex plane.",
      choices: ["-2 + 4i", "-6 + 7i", "-4 + 8i"],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each pair of complex points with either its exact separation distance or its exact midpoint.",
      pairs: [
        ["Distance between 1 - 2i and 9 + 4i", "10 units"],
        ["Midpoint of -5 + 9i and 11 - 3i", "3 + 3i"],
        ["Distance between 4 + i and 4 - 14i", "15 units"],
        ["Midpoint of 7 - 6i and -1 + 2i", "3 - 2i"],
      ],
    },
    check: {
      prompt:
        "A circle on the complex plane has a diameter with endpoints z1 = -6 + 3i and z2 = 10 - 9i. What are the circle's center and radius?",
      choices: [
        "Center 2 - 3i and radius 20",
        "Center 2 - 3i and radius 10",
        "Center 8 - 6i and radius 10",
      ],
      correct: 1,
    },
    reteach:
      "Remember the operation rule: subtract for distance, average for midpoint. You can test a midpoint m visually and algebraically by checking whether the displacement m - z1 equals z2 - m; if both steps are identical, m sits strictly halfway between them. For distance, never add the two leg lengths |Δa| + |Δb|—square both coordinate gaps, sum the squares, and take the square root.",
    transfer: {
      setting: "In a drone telemetry map",
      prompt:
        "Two relay stations sit on a kilometer complex grid at p = -4 + 9i and q = 11 - 11i. A relay buoy is placed at their midpoint. What is the buoy's coordinate and its distance from station p?",
      choices: [
        "Coordinate 7 - 2i at 25 km from station p",
        "Coordinate 3.5 - i at 25 km from station p",
        "Coordinate 3.5 - i at 12.5 km from station p",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Point m = 3 - 2i is the midpoint of the segment connecting z1 = -5 + 4i and an unknown endpoint z2. Find z2 and the full segment length |z2 - z1|.",
      choices: [
        "z2 = 11 - 8i with full length 20",
        "z2 = -1 + i with full length 10",
        "z2 = 11 - 8i with full length 28",
      ],
      correct: 0,
      rubric: {
        what: "finding distances via |z2 - z1| and midpoints via (z1 + z2)/2 on the complex plane, including solving for missing endpoints",
        notYet:
          "Adds leg lengths instead of taking the modulus of the difference, or subtracts coordinates instead of averaging them for a midpoint.",
        partly:
          "Finds direct distances and midpoints cleanly, yet confuses radius with diameter or reverses the equation when solving for a missing endpoint.",
        yes: "Accurately computes distances, midpoints, and missing endpoints on the complex plane and checks results using equal half-displacements.",
      },
    },
  },

  "ccss.math.hsn.cn.c.7": {
    materials:
      "quadratic-formula discriminant charts, completing-the-square algebra tiles, Vieta verification cards, and graphing calculators",
    teach:
      "When a quadratic equation ax^2 + bx + c = 0 with real coefficients has a negative discriminant Δ = b^2 - 4ac < 0, its graph does not cross the x-axis, and its two solutions form a complex conjugate pair p ± qi. Both the quadratic formula x = (-b ± sqrt(b^2 - 4ac)) / (2a) and completing the square uncover these roots cleanly. For x^2 - 6x + 25 = 0, completing the square gives (x - 3)^2 = -16, so x - 3 = ±4i and x = 3 ± 4i.",
    guided: {
      prompt:
        "Solve x^2 - 8x + 25 = 0 over the complex numbers by completing the square or applying the quadratic formula.",
      choices: [
        "x = 4 + 3i and x = 4 - 3i",
        "x = -4 + 3i and x = -4 - 3i",
        "x = 4 + 9i and x = 4 - 9i",
      ],
      correct: 0,
      hint: "Rewrite the equation as (x - 4)^2 = 16 - 25 = -9, then take both square roots of -9.",
    },
    practice: {
      prompt:
        "Determine both complex solutions of the quadratic equation 2x^2 + 12x + 50 = 0.",
      choices: ["x = 3 ± 4i", "x = -3 ± 4i", "x = -6 ± 8i"],
      correct: 1,
    },
    sort: {
      prompt:
        "Group each real-coefficient quadratic equation with its exact pair of complex solutions.",
      pairs: [
        ["x^2 + 36 = 0", "x = ±6i"],
        ["x^2 - 2x + 5 = 0", "x = 1 ± 2i"],
        ["x^2 + 10x + 29 = 0", "x = -5 ± 2i"],
        ["3x^2 - 6x + 30 = 0", "x = 1 ± 3i"],
      ],
    },
    check: {
      prompt:
        "Apply the quadratic formula to 4x^2 - 4x + 5 = 0 and write both complex roots in simplified a + bi form.",
      choices: ["x = 1/2 ± 8i", "x = -1/2 ± i", "x = 1/2 ± i"],
      correct: 2,
    },
    reteach:
      "Verify complex quadratic roots in seconds using Vieta's sum and product rules: for ax^2 + bx + c = 0, the sum of the two roots must equal -b/a and their product must equal c/a. For 4x^2 - 4x + 5 = 0, checking 1/2 + i and 1/2 - i gives sum 1 = -(-4)/4 and product (1/2)^2 + 1^2 = 5/4 = c/a. Watch the most common slip: when dividing (-b ± ki) by 2a, divide BOTH the real term and the imaginary term by 2a.",
    transfer: {
      setting: "In an underdamped suspension model",
      prompt:
        "An engineer solves the characteristic equation r^2 + 6r + 34 = 0, where the real part tracks damping decay and the imaginary part tracks oscillation frequency. What are both complex roots?",
      choices: [
        "r = -3 + 5i and r = -3 - 5i",
        "r = 3 + 5i and r = 3 - 5i",
        "r = -3 + 25i and r = -3 - 25i",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Find both complex solutions of 4x^2 + 12x + 25 = 0 and express them in completely reduced a + bi form.",
      choices: ["x = 3/2 ± 2i", "x = -3/2 ± 2i", "x = -3/2 ± 16i"],
      correct: 1,
      rubric: {
        what: "solving real-coefficient quadratics with negative discriminants and simplifying complex conjugate roots into a + bi form",
        notYet:
          "Drops the negative sign inside the discriminant, stops after finding a negative radicand, or omits dividing the imaginary term by 2a.",
        partly:
          "Extracts i from the negative discriminant accurately, yet makes a sign error on -b or leaves fractions unreduced.",
        yes: "Computes and simplifies complex conjugate roots accurately via the quadratic formula or completing the square and verifies with sums and products.",
      },
    },
  },

  "ccss.math.hsn.cn.c.8": {
    materials:
      "polynomial-identity extension cards, difference-of-squares tile frames, complex-factoring verification worksheets, and whiteboards",
    teach:
      "Over the real numbers, a sum of squares like x^2 + a^2 cannot be factored into real linear factors. Extending polynomial identities to the complex numbers rewrites +a^2 as -(ai)^2, so the familiar difference-of-squares identity now factors sums of squares: x^2 + a^2 = (x + ai)(x - ai). The same strategy unlocks higher degrees and shifted squares: x^4 - 16 = (x^2 - 4)(x^2 + 4) = (x - 2)(x + 2)(x - 2i)(x + 2i), and (x - h)^2 + k^2 = (x - h + ki)(x - h - ki).",
    guided: {
      prompt:
        "Factor x^2 + 49 completely over the complex numbers by extending the difference-of-squares identity.",
      choices: ["(x + 7)(x - 7)", "(x + 7i)(x - 7i)", "(x + 7i)^2"],
      correct: 1,
      hint: "Rewrite +49 as -(7i)^2 so the expression matches u^2 - v^2 = (u + v)(u - v).",
    },
    practice: {
      prompt:
        "Factor the quadratic binomial 4x^2 + 81 completely into linear factors over the complex numbers.",
      choices: [
        "(4x + 9i)(x - 9i)",
        "(2x + 9i)^2",
        "(2x + 9i)(2x - 9i)",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each polynomial expression to its complete factorization into linear factors over the complex numbers.",
      pairs: [
        ["x^2 + 121", "(x + 11i)(x - 11i)"],
        ["9x^2 + 25", "(3x + 5i)(3x - 5i)"],
        ["(x - 4)^2 + 9", "(x - 4 + 3i)(x - 4 - 3i)"],
        ["x^4 - 81", "(x - 3)(x + 3)(x - 3i)(x + 3i)"],
      ],
    },
    check: {
      prompt:
        "Complete the square on x^2 - 10x + 29 first, then factor it completely into linear factors over the complex numbers.",
      choices: [
        "(x - 5 + 2i)(x - 5 - 2i)",
        "(x + 5 + 2i)(x + 5 - 2i)",
        "(x - 5 + 4i)(x - 5 - 4i)",
      ],
      correct: 0,
    },
    reteach:
      "Always multiply your candidate factors back together to check every sign! Grouping u = x - 5 turns (x - 5 + 2i)(x - 5 - 2i) into (u + 2i)(u - 2i) = u^2 - 4i^2 = (x - 5)^2 + 4 = x^2 - 10x + 29. Notice why (x + ai)^2 cannot equal x^2 + a^2: squaring (x + ai) creates a middle term +2axi and a negative constant -a^2, whereas conjugate factors cancel the imaginary middle term and flip -a^2i^2 to +a^2.",
    transfer: {
      setting: "In a symbolic algebra system",
      prompt:
        "A control-systems model factors the characteristic polynomial P(s) = s^4 - 1 completely over the complex numbers to locate all four poles. Which factorization is equivalent to P(s)?",
      choices: [
        "(s - 1)^2(s + 1)^2",
        "(s - 1)(s + 1)(s - i)(s + i)",
        "(s - 1)(s + 1)(s - i)^2",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Use grouping and a sum-of-squares identity to break x^3 + 2x^2 + 16x + 32 down into three complex linear factors.",
      choices: [
        "(x + 2)(x + 4)(x - 4)",
        "(x + 2)(x + 4i)^2",
        "(x + 2)(x + 4i)(x - 4i)",
      ],
      correct: 2,
      rubric: {
        what: "extending polynomial identities such as sums of squares and completed squares into complete complex linear factorizations",
        notYet:
          "Squares a single complex binomial (x + ai)^2 or uses real difference-of-squares signs for a sum of squares.",
        partly:
          "Factors basic expressions like x^2 + a^2 accurately, yet overlooks factoring a leading coefficient square or an initial real factor by grouping.",
        yes: "Extends algebraic identities smoothly to factor sums of squares, completed quadratics, and higher-degree polynomials completely over the complex numbers.",
      },
    },
  },

  "ccss.math.hsn.cn.c.9": {
    materials:
      "Fundamental Theorem of Algebra multiplicity tables, quadratic discriminant-case cards, graphing calculators, and factored-form strips",
    teach:
      "The Fundamental Theorem of Algebra guarantees that every nonconstant polynomial of degree n with complex coefficients factors into exactly n linear complex factors—meaning it has exactly n complex roots when repeated roots are counted with their multiplicity. For any quadratic ax^2 + bx + c (a ≠ 0), every real number is already a complex number with b = 0, so all three discriminant cases yield 2 complex roots: Δ > 0 gives two distinct real roots, Δ = 0 gives one real root of multiplicity 2, and Δ < 0 gives two nonreal complex conjugate roots.",
    guided: {
      prompt:
        "By the Fundamental Theorem of Algebra, how many complex roots (counting multiplicity) does f(x) = x^2 - 14x + 49 have, and what type are they?",
      choices: [
        "One complex root total, because x = 7 appears only once on the x-axis",
        "Two nonreal conjugate roots, because the constant term 49 is positive",
        "Two complex roots counting multiplicity, namely x = 7 with multiplicity 2",
      ],
      correct: 2,
      hint: "Factor x^2 - 14x + 49 as (x - 7)^2 and count the exponent on the repeated linear factor.",
    },
    practice: {
      prompt:
        "A degree-3 polynomial P(x) with real coefficients has known roots x = -4 and x = 2 + 5i. What must the third root be to satisfy the Fundamental Theorem of Algebra?",
      choices: [
        "x = 2 - 5i, completing three complex roots total",
        "x = -2 - 5i, completing three complex roots total",
        "x = 4, yielding two real roots and one nonreal root",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Classify each polynomial by the exact root structure predicted by the Fundamental Theorem of Algebra.",
      pairs: [
        ["x^2 - 9x + 14", "Two distinct real roots (2 complex total)"],
        ["4x^2 + 12x + 9", "One real double root of multiplicity 2"],
        ["x^2 + 4x + 20", "Two nonreal complex conjugate roots"],
        ["(x - 3)(x^2 + 1)", "One real root and two nonreal conjugate roots"],
      ],
    },
    check: {
      prompt:
        "Verify the Fundamental Theorem of Algebra for q(x) = 3x^2 - 12x + 12 by factoring it completely into the form a(x - r1)(x - r2).",
      choices: [
        "q(x) = (3x - 2)(x - 6), showing two distinct real roots",
        "q(x) = 3(x - 2)^2, showing two complex roots at x = 2 with multiplicity 2",
        "q(x) = 3(x - 2i)(x + 2i), showing two nonreal conjugate roots",
      ],
      correct: 1,
    },
    reteach:
      "Count x-intercepts carefully: the real number line shows only the REAL roots of a polynomial, never its nonreal complex roots! When a parabola touches the x-axis at a single point, its factor (x - r) appears squared, giving multiplicity 2. When a parabola stays completely above or below the x-axis, its two roots are still present as a complex conjugate pair off the real axis, so the sum of all root multiplicities always matches the degree.",
    transfer: {
      setting: "In a polynomial curve-fitting audit",
      prompt:
        "A student graphs g(x) = x^4 + 5x^2 + 4, sees zero x-intercepts, and concludes the graph disproves the Fundamental Theorem of Algebra. Which algebraic factorization resolves the apparent paradox?",
      choices: [
        "The theorem applies only to odd-degree polynomials that cross the x-axis",
        "g(x) has two double real roots hidden above the horizontal axis",
        "g(x) factors into (x - i)(x + i)(x - 2i)(x + 2i), yielding four nonreal complex roots",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Construct the monic polynomial of least degree with real coefficients that has x = 3 (multiplicity 2) and x = 1 - 2i among its roots, and state its total degree.",
      choices: [
        "Degree 4: (x - 3)^2(x^2 - 2x + 5)",
        "Degree 3: (x - 3)^2(x - 1 + 2i)",
        "Degree 4: (x - 3)^2(x^2 + 2x + 5)",
      ],
      correct: 0,
      rubric: {
        what: "verifying the Fundamental Theorem of Algebra for quadratics and higher polynomials by counting real, repeated, and complex conjugate roots",
        notYet:
          "Equates the number of complex roots with visible x-intercepts or omits the conjugate root when coefficients are real.",
        partly:
          "Counts multiplicity accurately on factored quadratics, yet makes an expansion or sign slip when building a real polynomial from conjugate roots.",
        yes: "Accounts for real roots, multiplicity, and complex conjugate pairs accurately so total root count always equals polynomial degree.",
      },
    },
  },

  // =========================================================================
  // QUANTITIES (HSN-Q — 3 skills)
  // =========================================================================

  "ccss.math.hsn.q.a.1": {
    materials:
      "dimensional-analysis conversion strips, compound-unit fraction cards, graph-scale critique boards, and scientific calculators",
    teach:
      "Units act like algebraic factors that guide multi-step calculations and catch setup errors before arithmetic even begins. In dimensional analysis, multiply by unit-equivalent ratios equal to 1 so unwanted units cancel diagonally—for instance, 54 km/h × (1000 m / 1 km) × (1 h / 3600 s) = 15 m/s. When building graphs and data displays, choosing consistent axis intervals and anchoring bar charts at a zero origin ensures visual proportions accurately reflect underlying numerical ratios.",
    guided: {
      prompt:
        "A laboratory cooling pump circulates water at 18 liters per minute. Use dimensional analysis to convert this flow rate into milliliters per second.",
      choices: ["300 mL/s", "1,080 mL/s", "30 mL/s"],
      correct: 0,
      hint: "Multiply 18 L/min by (1000 mL / 1 L) and by (1 min / 60 s) so both L and min cancel cleanly.",
    },
    practice: {
      prompt:
        "A commuter cyclist travels at a steady 9 meters per second. Convert this speed into kilometers per hour.",
      choices: ["2.5 km/h", "32.4 km/h", "54.0 km/h"],
      correct: 1,
    },
    sort: {
      prompt:
        "Align each multi-step rate or unit conversion problem with its unit-consistent final quantity.",
      pairs: [
        ["72 km/h converted to m/s", "20 m/s"],
        ["$3.60 per gallon at 30 miles/gallon", "$0.12 per mile"],
        ["4.5 g/cm^3 converted to kg/m^3", "4,500 kg/m^3"],
        ["15 kW operating continuously for 4 hours", "60 kWh"],
      ],
    },
    check: {
      prompt:
        "A rooftop solar array spans 24 square meters and delivers 175 watts per square meter across 6 hours of sunlight each day. How many kilowatt-hours (kWh) does it generate daily?",
      choices: ["25,200 kWh", "4.2 kWh", "25.2 kWh"],
      correct: 2,
    },
    reteach:
      "Write every rate as an explicit fraction with numerator units on top and denominator units on the bottom before multiplying! If seconds sit in the denominator of m/s, your time conversion factor must place 3600 s in the numerator so seconds cancel diagonally. On graphs, inspect the origin first: truncating a bar graph's vertical axis inflates small percentage differences visually even when the plotted endpoints are numerically accurate.",
    transfer: {
      setting: "In a hospital pharmacy dosage check",
      prompt:
        "An intravenous protocol prescribes 0.45 grams of medication per hour from a solution mixed at 15 mg/mL. To what volume rate in mL/h should the infusion pump be set?",
      choices: ["30 mL/h", "6.75 mL/h", "3.0 mL/h"],
      correct: 0,
    },
    show: {
      prompt:
        "A town budget bar chart compares $800,000 in 2024 to $840,000 in 2025 with the vertical axis starting at $780,000, making the 2025 bar appear three times taller. What is the true percent increase, and how should the scale be fixed?",
      choices: [
        "An actual 200% increase; keep the vertical axis anchored at $780,000",
        "An actual 5% increase; start the vertical axis at $0 so bar heights stay proportional",
        "An actual 5% increase; switch the horizontal axis from years to quarters",
      ],
      correct: 1,
      rubric: {
        what: "tracking units through multi-step dimensional analysis and interpreting graph scales and origins honestly",
        notYet:
          "Inverts conversion fractions so units do not cancel, or accepts truncated bar-chart visual ratios as true percentage increases.",
        partly:
          "Completes single-step unit conversions accurately, yet drops a metric prefix factor or misses the distortion caused by a non-zero origin.",
        yes: "Uses unit cancellation reliably across multi-step conversions and critiques or designs graph scales and origins accurately.",
      },
    },
  },

  "ccss.math.hsn.q.a.2": {
    materials:
      "descriptive-modeling prompt cards, rate-normalization comparison tables, civic-data briefs, and graphing calculators",
    teach:
      "Strong mathematical modeling starts by defining measurable quantities that answer the real question fairly rather than grabbing the easiest raw total. When two populations, buildings, or fleets differ in scale, raw counts mislead—for instance, comparing safety across two highway corridors requires collisions per 100 million vehicle-miles rather than raw crash counts alone. Constructing intensive rates such as kilowatt-hours per square foot, yield per acre-foot, or labor cost per shipped unit puts different systems on an equal footing.",
    guided: {
      prompt:
        "School A has 1,800 students and School B has 650 students, and both want to compare how effectively their campuses recycle paper. Which derived quantity supports the fairest comparison?",
      choices: [
        "Total pounds of paper collected over the semester",
        "Pounds of recycled paper per student per week",
        "Count of recycling bins placed in each hallway",
      ],
      correct: 1,
      hint: "Choose a compound rate that divides the amount recycled by both campus size and time span.",
    },
    practice: {
      prompt:
        "A regional transit board wants to compare energy efficiency between a 45-seat commuter bus and a 4-seat sedan along the same 30-mile highway corridor. Which quantity best models fuel efficiency per traveler?",
      choices: [
        "Total gallons of fuel burned by each vehicle",
        "Maximum cruising speed in miles per hour",
        "Passenger-miles traveled per gallon of fuel",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Pair each real-world comparison goal with the normalized modeling quantity that best captures it.",
      pairs: [
        ["Comparing hospital ER staffing load across cities", "Patient visits per nurse-hour"],
        ["Evaluating winter heating efficiency across homes", "BTUs per square foot per heating degree-day"],
        ["Measuring drought productivity on regional farms", "Bushels harvested per acre-foot of water"],
        ["Comparing schedule reliability of two rail lines", "On-time arrivals per 1,000 scheduled trips"],
      ],
    },
    check: {
      prompt:
        "District North logged 144 bicycle collisions across 12 million bicycle-miles, while District South logged 90 collisions across 5 million bicycle-miles. Using collisions per million bicycle-miles, which conclusion is justified?",
      choices: [
        "District North has the lower collision rate at 12 versus 18 per million bicycle-miles",
        "District South is safer because 90 total collisions is fewer than 144",
        "Both districts carry identical cycling risk because both operate urban bike lanes",
      ],
      correct: 0,
    },
    reteach:
      "Before choosing a modeling variable, ask two questions: what outcome are we trying to evaluate, and what exposure factor (population, area, hours, or miles) varies between groups? Dividing the outcome by the exposure turns a raw count into a comparable rate. In the cycling data, 144 looks worse than 90 until dividing by millions of miles reveals 12 collisions per million miles in North compared to 18 in South.",
    transfer: {
      setting: "In a water-conservation briefing",
      prompt:
        "A city council wants to measure whether a low-flow fixture rebate reduced household water consumption across a dry summer and a wet summer. Which pair of quantities best separates conservation behavior from household size and weather?",
      choices: [
        "Total reservoir depth in feet and count of rebate flyers printed",
        "Gallons used per resident per day alongside monthly rainfall in inches",
        "Average yard perimeter in feet and annual municipal tax rate",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Warehouse Alpha ships 28,800 parcels in 400 labor-hours at a labor cost of $10,080, while Warehouse Beta ships 21,600 parcels in 240 labor-hours at a labor cost of $6,480. Compare productivity (parcels per labor-hour) and unit labor cost (dollars per parcel).",
      choices: [
        "Alpha leads both metrics at 72 parcels/hour and $0.35 per parcel",
        "Alpha leads productivity at 72 parcels/hour while Beta leads cost at $0.30 per parcel",
        "Beta leads both metrics at 90 parcels/hour and $0.30 per parcel",
      ],
      correct: 2,
      rubric: {
        what: "defining appropriate normalized quantities and derived rates for descriptive modeling and evaluating comparisons quantitatively",
        notYet:
          "Relies on raw totals across differently sized groups or selects irrelevant quantities unrelated to the modeling question.",
        partly:
          "Identifies one sensible rate, yet overlooks a second normalizing factor or slips when computing unit cost versus productivity.",
        yes: "Defines clear, scale-adjusted quantities for descriptive modeling and computes compound metrics accurately to support fair conclusions.",
      },
    },
  },

  "ccss.math.hsn.q.a.3": {
    materials:
      "measurement-tolerance interval cards, metric calipers and rulers, significant-digit decision charts, and scientific calculators",
    teach:
      "Every physical measurement is an approximation bounded by the instrument's smallest marking—typically within ±0.5 of the final reported place value. Reporting every digit from a calculator screen creates false precision that the measurements cannot support. When multiplying or dividing measured values, round the final result to the fewest significant digits among the inputs; when adding or subtracting, round to the least precise decimal place. Evaluating minimum and maximum possible inputs also gives an exact error interval for any derived quantity.",
    guided: {
      prompt:
        "A rectangular solar panel is measured to the nearest tenth of a meter as 2.4 m by 1.3 m. A calculator displays 2.4 × 1.3 = 3.12 m^2. Which reported area respects the measurement precision?",
      choices: ["3.120 m^2", "3.12 m^2", "3.1 m^2"],
      correct: 2,
      hint: "Count the significant digits in both 2.4 m and 1.3 m, then round the final product to match that count.",
    },
    practice: {
      prompt:
        "A machined aluminum rod is measured to the nearest whole millimeter as 48 mm. What is the interval of possible true lengths?",
      choices: [
        "47.5 mm to 48.5 mm",
        "47.0 mm to 49.0 mm",
        "47.95 mm to 48.05 mm",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Connect each calculation on measured quantities with the result rounded to the precision supported by the inputs.",
      pairs: [
        ["Sum of 14.2 g and 3.685 g", "17.9 g (nearest tenth)"],
        ["Product of 6.4 cm and 2.15 cm", "14 cm^2 (2 significant digits)"],
        ["Quotient of 118.0 m by 4.2 s", "28 m/s (2 significant digits)"],
        ["Difference of 82.45 mL and 11.3 mL", "71.2 mL (nearest tenth)"],
      ],
    },
    check: {
      prompt:
        "A square ceramic tile is measured to the nearest centimeter as 12 cm per side, meaning each side lies between 11.5 cm and 12.5 cm. What is the resulting interval of possible true areas?",
      choices: [
        "143.5 cm^2 to 144.5 cm^2",
        "132.25 cm^2 to 156.25 cm^2",
        "121.0 cm^2 to 169.0 cm^2",
      ],
      correct: 1,
    },
    reteach:
      "Keep all unrounded calculator digits during intermediate steps so rounding errors do not build up, and round ONLY when reporting the final answer. Notice how rapidly measurement uncertainty expands under multiplication: a ±0.5 cm uncertainty on a 12 cm tile side does NOT create a ±0.5 cm^2 error in area—squaring 11.5 cm and 12.5 cm shows the true area can swing by roughly ±12 cm^2 around 144 cm^2!",
    transfer: {
      setting: "In a chemistry titration lab",
      prompt:
        "A chemist weighs 12.4 g of reagent on a tenth-gram balance and dissolves it in 0.250 L of solvent in a volumetric flask. The calculator gives 49.6000 g/L. Which concentration reports only supported precision?",
      choices: ["50 g/L", "49.600 g/L", "49.6 g/L"],
      correct: 2,
    },
    show: {
      prompt:
        "A circular garden bed's radius is measured to the nearest tenth of a meter as 4.2 m (4.15 m <= r < 4.25 m). Using π ≈ 3.14159, find the interval of possible areas and the appropriately rounded nominal area.",
      choices: [
        "Interval 54.1 m^2 to 56.7 m^2; report nominal area as 55 m^2",
        "Interval 55.32 m^2 to 55.52 m^2; report nominal area as 55.42 m^2",
        "Interval 54.1 m^2 to 56.7 m^2; report nominal area as 55.418 m^2",
      ],
      correct: 0,
      rubric: {
        what: "propagating measurement tolerance bounds and reporting computed quantities at a precision justified by measurement tools",
        notYet:
          "Copies full calculator decimals regardless of input precision or adds ±0.5 directly to a squared or multiplied output.",
        partly:
          "Applies significant-digit rounding for simple products, yet miscomputes upper and lower bounds for area or volume formulas.",
        yes: "Computes accurate error intervals from instrument tolerances and reports final values at the exact precision supported by the measurements.",
      },
    },
  },

  // =========================================================================
  // THE REAL NUMBER SYSTEM (HSN-RN — 3 skills)
  // =========================================================================

  "ccss.math.hsn.rn.a.1.laws": {
    materials:
      "exponent-law extension cards, exponential half-step tables, radical-to-power bridge strips, and dry-erase boards",
    teach:
      "We define rational exponents so that every integer-exponent law stays intact for positive bases b > 0. Under the power-of-a-power rule (b^p)^q = b^(pq), raising b^(1/n) to the n-th power must give (b^(1/n))^n = b^((1/n)·n) = b^1 = b. Because the unique positive real number whose n-th power equals b is the principal n-th root, b^(1/n) MUST equal the n-th root of b. Extending one step further gives b^(m/n) = (b^(1/n))^m = (n-th root of b)^m—for example, (5^(1/3))^3 = 5 forces 5^(1/3) = cube root of 5.",
    guided: {
      prompt:
        "To preserve the power-of-a-power law (a^p)^q = a^(pq), raising 7^(1/4) to the 4th power must equal 7^1 = 7. What must 7^(1/4) therefore represent?",
      choices: [
        "The principal fourth root of 7",
        "One-fourth of 7, or 1.75",
        "The reciprocal of 7^4",
      ],
      correct: 0,
      hint: "Ask which positive number yields 7 when multiplied by itself 4 times.",
    },
    practice: {
      prompt:
        "Apply the product rule b^p · b^q = b^(p + q) to the expression 11^(1/3) · 11^(1/3) · 11^(1/3). What does the result establish about 11^(1/3)?",
      choices: [
        "Multiplying exponents gives 11^(1/27), so 11^(1/3) is 11 divided by 3",
        "Adding exponents gives 11^(3/3) = 11, so 11^(1/3) equals the cube root of 11",
        "Adding bases gives 33^(1/3), so 11^(1/3) equals 11 cubed",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Link each integer-exponent law application (for a > 0) to the radical definition it forces.",
      pairs: [
        ["(a^(1/2))^2 = a^1", "a^(1/2) equals the square root of a"],
        ["(a^(1/5))^5 = a^1", "a^(1/5) equals the fifth root of a"],
        ["a^(3/4) = (a^(1/4))^3", "a^(3/4) equals (fourth root of a)^3"],
        ["a^(-1/2) · a^(1/2) = a^0 = 1", "a^(-1/2) equals 1 / sqrt(a)"],
      ],
    },
    check: {
      prompt:
        "Which chain of exponent-law steps legitimately justifies why 16^(3/4) equals 8?",
      choices: [
        "16^(3/4) = 16 · (3/4) = 12, then subtract 4 to get 8",
        "16^(3/4) = (16^3) / 4 = 4,096 / 4 = 1,024",
        "16^(3/4) = (16^(1/4))^3 = (2)^3 = 8",
      ],
      correct: 2,
    },
    reteach:
      "Picture an exponential table for y = 2^x where every +1 step in x multiplies y by 2. To insert an evenly spaced halfway step at x = 1/2, two equal multiplicative hops from 2^0 = 1 to 2^1 = 2 must use the same factor k, meaning k · k = 2, so k = sqrt(2). That is why fractional exponents represent roots rather than multiplying the base by a fraction.",
    transfer: {
      setting: "In a radioactive decay lab",
      prompt:
        "An isotope's remaining fraction after t half-lives is M(t) = (1/2)^t. Why does t = 1/3 half-life scale the sample by the cube root of 1/2 rather than dividing 1/2 by 3?",
      choices: [
        "Three consecutive one-third intervals multiply the factor three times to yield 1/2",
        "Three consecutive one-third intervals add the factor three times to yield 3/2",
        "Fractional exponents divide the base directly by the denominator",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "For any positive real number x, justify why x^(-2/3) equals 1 / (cube root of x)^2 by combining negative-exponent and rational-exponent laws.",
      choices: [
        "A negative exponent negates the radical, giving -(cube root of x)^2",
        "x^(-2/3) is the reciprocal of x^(2/3), and (x^(1/3))^2 equals (cube root of x)^2",
        "x^(-2/3) inverts the exponent fraction to become x^(3/2)",
      ],
      correct: 1,
      rubric: {
        what: "explaining how extending integer-exponent properties defines rational exponents in terms of radicals and reciprocals",
        notYet:
          "Multiplies the base by the fractional exponent or interprets a negative rational exponent as a negative result or flipped exponent fraction.",
        partly:
          "Rewrites b^(1/n) as an n-th root accurately, yet cannot articulate the exponent-law proof connecting (b^(1/n))^n = b^1 or negative powers.",
        yes: "Uses power-of-a-power, product, and zero-exponent rules rigorously to justify why b^(m/n) and b^(-m/n) match radical and reciprocal forms.",
      },
    },
  },

  "ccss.math.hsn.rn.a.2": {
    materials:
      "radical-to-fractional-exponent conversion cards, fraction-exponent arithmetic strips, algebraic simplification mats, and calculators",
    teach:
      "Converting radicals into rational exponents unifies mixed roots under ordinary fraction arithmetic. Because the n-th root of x^m equals x^(m/n) for x > 0, products like sqrt(x) · (cube root of x) rewrite as x^(1/2) · x^(1/3) = x^(5/6). When evaluating numerical powers such as 27^(-2/3), apply the denominator's root before the numerator's power to keep values manageable: (cube root of 27)^(-2) = 3^(-2) = 1/9.",
    guided: {
      prompt:
        "Evaluate 27^(4/3) by applying the cube root first and then raising to the fourth power.",
      choices: ["36", "81", "243"],
      correct: 1,
      hint: "Find the cube root of 27 first (which is 3), then compute 3^4.",
    },
    practice: {
      prompt:
        "For x > 0, rewrite the product (fourth root of x^3) · sqrt(x) as a single simplified power of x.",
      choices: ["x^(3/8)", "x^(4/6)", "x^(5/4)"],
      correct: 2,
    },
    sort: {
      prompt:
        "Connect each radical or rational-exponent expression (with x > 0) to its simplified equivalent.",
      pairs: [
        ["64^(-2/3)", "1/16"],
        ["sqrt(x^7) / x^(3/2)", "x^2"],
        ["(8x^6)^(2/3)", "4x^4"],
        ["cube root of (sqrt(x))", "x^(1/6)"],
      ],
    },
    check: {
      prompt:
        "Simplify the quotient (16x^8)^(3/4) / x^2 completely for x > 0.",
      choices: ["8x^4", "12x^4", "8x^8"],
      correct: 0,
    },
    reteach:
      "Translate every radical sign into a fractional exponent before combining anything! Multiply identical bases by adding their fraction exponents over a common denominator, divide identical bases by subtracting top minus bottom, and raise a product (c · x^k)^p by applying the exponent p to BOTH the numerical coefficient c and the variable power x^k.",
    transfer: {
      setting: "In an astrophysics orbital calculation",
      prompt:
        "Kepler's third law relates a planet's orbital period T (in Earth years) to its orbital radius a (in astronomical units) by T = a^(3/2). What is the orbital period when a = 9 AU?",
      choices: ["13.5 years", "27 years", "81 years"],
      correct: 1,
    },
    show: {
      prompt:
        "Rewrite and simplify the quotient (cube root of (64x^7)) / (sixth root of x^2) completely for x > 0.",
      choices: ["4x^(5/3)", "8x^2", "4x^2"],
      correct: 2,
      rubric: {
        what: "rewriting and simplifying radical and rational-exponent expressions using exponent properties",
        notYet:
          "Multiplies exponents instead of adding them on products, or applies outside rational powers only to variables while skipping numerical coefficients.",
        partly:
          "Converts single radicals to fractional powers accurately, yet slips on common denominators or negative exponents during multi-step simplification.",
        yes: "Fluently converts between radical and rational-exponent notation and applies all exponent laws accurately across constants and variables.",
      },
    },
  },

  "ccss.math.hsn.rn.b.3": {
    materials:
      "rational-irrational closure sorting cards, proof-by-contradiction templates, counterexample strips, and number-system diagrams",
    teach:
      "The rational numbers are closed under addition and multiplication: for integers p, q, r, s with q ≠ 0 and s ≠ 0, both p/q + r/s = (ps + qr)/(qs) and (p/q)(r/s) = (pr)/(qs) remain ratios of integers with nonzero denominators. By contradiction, adding any rational r to an irrational x MUST be irrational—if r + x = k were rational, then x = k - r would be rational. Similarly, multiplying a nonzero rational r by an irrational x is always irrational, whereas 0 times an irrational equals 0 (rational), and combining two irrationals can yield either type (for example, sqrt(2)·sqrt(8) = 4).",
    guided: {
      prompt:
        "Using closure of the rational numbers, why must the sum 3/5 + sqrt(7) be irrational?",
      choices: [
        "Because adding any fraction to a square root forces the decimal to repeat",
        "Because the denominator 5 does not divide evenly into 7",
        "Because if 3/5 + sqrt(7) = q were rational, then sqrt(7) = q - 3/5 would be rational",
      ],
      correct: 2,
      hint: "Assume the sum equals a rational number q and isolate sqrt(7) to test whether closure leads to a contradiction.",
    },
    practice: {
      prompt:
        "Which numerical example disproves the statement 'the product of two irrational numbers is always irrational'?",
      choices: [
        "sqrt(3) · sqrt(12) = sqrt(36) = 6, which is rational",
        "sqrt(3) · sqrt(5) = sqrt(15), which is irrational",
        "0 · sqrt(7) = 0, because 0 is rational",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Classify each combination of real numbers according to whether its outcome is guaranteed rational, guaranteed irrational, or dependent on the specific numbers.",
      pairs: [
        ["Sum of two rational numbers", "Always rational"],
        ["Product of a nonzero rational and an irrational", "Always irrational"],
        ["Sum of two irrational numbers", "Can be rational or irrational"],
        ["Product of two irrational numbers", "Can be rational or irrational"],
      ],
    },
    check: {
      prompt:
        "For which rational value of k is the product k · π rational, and what happens for every other rational value of k?",
      choices: [
        "k = 1 makes k · π rational; all other rationals make it irrational",
        "Only k = 0 makes k · π rational; every nonzero rational k produces an irrational product",
        "k = 7/22 makes k · π rational; negative rationals make it irrational",
      ],
      correct: 1,
    },
    reteach:
      "Distinguish proving an 'always' statement from disproving one! To prove rational + rational is always rational, represent arbitrary fractions a/b and c/d and show (ad + bc)/(bd) is a ratio of integers with bd ≠ 0. To disprove 'irrational + irrational is always irrational,' one clean counterexample settles the claim immediately: (4 + sqrt(5)) + (4 - sqrt(5)) = 8 cancels the radical completely.",
    transfer: {
      setting: "In an architectural patio specification",
      prompt:
        "A square courtyard has exact side length s = 5√2 meters. Determine whether its perimeter P = 4s and its area A = s^2 are rational or irrational.",
      choices: [
        "Both perimeter 20√2 m and area 50 m^2 are irrational",
        "Perimeter 20√2 m is rational and area 50 m^2 is irrational",
        "Perimeter 20√2 m is irrational and area 50 m^2 is rational",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Let a and b be rational numbers with b ≠ 0, and let w be irrational. Classify a + bw and justify your conclusion using closure of the rational numbers.",
      choices: [
        "Always irrational; if a + bw = q were rational, then w = (q - a)/b would be rational",
        "Always rational; combining two rational numbers cancels the irrational factor",
        "Rational whenever a = -b, because the rational coefficients sum to zero",
      ],
      correct: 0,
      rubric: {
        what: "explaining and proving closure results for sums and products of rational and irrational numbers using fraction proofs and counterexamples",
        notYet:
          "Claims two irrationals always stay irrational under addition or multiplication, or overlooks the k = 0 exception for rational-times-irrational.",
        partly:
          "Classifies sums and products accurately in standard cases, yet relies on decimal approximations instead of a closure contradiction proof.",
        yes: "Uses integer-ratio closure, contradiction proofs, and precise counterexamples to classify every rational/irrational sum and product accurately.",
      },
    },
  },

  // =========================================================================
  // VECTOR & MATRIX QUANTITIES (HSN-VM — 15 skills)
  // =========================================================================

  "ccss.math.hsn.vm.a.1": {
    materials:
      "directed-arrow grid boards, scalar-versus-vector sorting cards, Pythagorean magnitude rulers, and coordinate notebooks",
    teach:
      "A scalar quantity—such as 22°C or 15 kg—is completely specified by magnitude alone, whereas a vector quantity carries both magnitude and direction, such as a wind velocity of 40 km/h toward bearing 315° or a force of 120 N at 35°. We denote a vector in boldface v, with an arrow above it, or as a directed segment AB from initial point A to terminal point B, writing its magnitude (length) as ||v||. Any two arrows sharing identical magnitude and direction represent the exact same vector regardless of where they start in the plane.",
    guided: {
      prompt:
        "Which of the following measurements describes a vector quantity rather than a scalar quantity?",
      choices: [
        "A wind velocity of 28 km/h blowing toward bearing 135°",
        "A battery storage rating of 75 kilowatt-hours",
        "A laboratory specimen mass of 4.6 kilograms",
      ],
      correct: 0,
      hint: "Look for the measurement that specifies both a numerical size and a spatial direction.",
    },
    practice: {
      prompt:
        "Arrow u starts at (0, 0) and ends at (3, 4), while arrow w starts at (5, -2) and ends at (8, 2). How do vectors u and w compare, and what is ||w||?",
      choices: [
        "u ≠ w because they start at different points, and ||w|| = 7",
        "u = w because both have identical components <3, 4>, and ||w|| = 5",
        "u = -w because w sits in a different quadrant, and ||w|| = 5",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Pair each vector notation symbol or physical description with its exact mathematical meaning.",
      pairs: [
        ["||v|| = 13", "The magnitude (length) of vector v is 13 units"],
        ["Directed segment AB", "Vector with initial point A and terminal point B"],
        ["Temperature of 19°C", "Scalar quantity (magnitude only)"],
        ["Displacement of 60 m east", "Vector quantity (magnitude and direction)"],
      ],
    },
    check: {
      prompt:
        "A warehouse robot's displacement vector is p = <-8, 15> meters. Which notation and value give its magnitude?",
      choices: ["p = 7 meters", "||p|| = 23 meters", "||p|| = 17 meters"],
      correct: 2,
    },
    reteach:
      "Location never alters a vector's identity! Slide an arrow anywhere across a coordinate grid without changing its length or angle, and it stays the exact same vector because its horizontal and vertical shifts remain identical. Keep angle brackets <x, y> for vector components and parentheses (x, y) for fixed point locations, and compute ||v|| with the Pythagorean theorem sqrt(x^2 + y^2), never by adding |x| + |y|.",
    transfer: {
      setting: "In an ocean-current chart",
      prompt:
        "Two moored buoys several miles apart both log a water current with components <-1.2, 0.9> m/s. How are these two vectors related, and what is the current's magnitude?",
      choices: [
        "They are equal vectors with magnitude 1.5 m/s",
        "They are unequal vectors because the buoys sit at different coordinates",
        "They are equal vectors with magnitude 2.1 m/s",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "One plane flies along directed segment PQ from beacon P to beacon Q, while a second flies along directed segment QP back from Q to P. How do vectors PQ and QP compare in magnitude and direction?",
      choices: [
        "Equal magnitudes and identical directions, so PQ = QP",
        "Equal magnitudes and opposite directions, so QP = -PQ",
        "Different magnitudes because reversing endpoints changes the vector length",
      ],
      correct: 1,
      rubric: {
        what: "distinguishing vectors from scalars, using vector and magnitude notation accurately, and recognizing equal versus opposite vectors",
        notYet:
          "Treats translated arrows with identical components as different vectors or adds component magnitudes instead of applying the Pythagorean theorem.",
        partly:
          "Identifies vector quantities and computes magnitudes cleanly, yet confuses point coordinates with vector notation or drops the sign reversal on QP.",
        yes: "Accurately distinguishes scalars from vectors, uses standard vector and magnitude notation, and recognizes translated and opposite vectors.",
      },
    },
  },

  "ccss.math.hsn.vm.a.2": {
    materials:
      "coordinate-plane initial-to-terminal strips, component-subtraction cards, grid rulers, and dry-erase markers",
    teach:
      "To convert a directed arrow AB with initial point A(x1, y1) and terminal point B(x2, y2) into component form, subtract the initial coordinates from the terminal coordinates: AB = <x2 - x1, y2 - y1>. Order is critical because subtracting in reverse yields the opposite vector BA = -AB. For instance, an arrow starting at A(-3, 5) and ending at B(4, -1) has component form <4 - (-3), -1 - 5> = <7, -6>, meaning 7 units right and 6 units down.",
    guided: {
      prompt:
        "Find the component form of vector MN whose initial point is M(2, -5) and whose terminal point is N(-4, 7).",
      choices: ["<6, -12>", "<-6, 12>", "<-2, 2>"],
      correct: 1,
      hint: "Subtract initial coordinates from terminal coordinates: <-4 - 2, 7 - (-5)>.",
    },
    practice: {
      prompt:
        "Vector v = <9, -4> begins at initial point P(-3, 10). What are the coordinates of its terminal point Q?",
      choices: ["(12, -14)", "(-12, 14)", "(6, 6)"],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each initial-to-terminal endpoint pair with its exact component vector AB.",
      pairs: [
        ["A(1, 3) to B(8, -2)", "<7, -5>"],
        ["A(-6, -4) to B(-1, 5)", "<5, 9>"],
        ["A(10, 2) to B(4, 2)", "<-6, 0>"],
        ["A(-2, 9) to B(-7, 1)", "<-5, -8>"],
      ],
    },
    check: {
      prompt:
        "Vector RS has component form <-7, 11> and ends at terminal point S(5, 3). What are the coordinates of its initial point R?",
      choices: ["(12, -8)", "(-2, 14)", "(-12, 8)"],
      correct: 0,
    },
    reteach:
      "Anchor the formula 'terminal minus initial' by tracing your finger from start to finish on a grid! Moving from x1 = 2 to x2 = -4 travels 6 units left, so the x-component MUST be -6. When solving backward for a missing initial point R(x1, y1) given S(5, 3) and RS = <-7, 11>, write 5 - x1 = -7 and 3 - y1 = 11, then verify that R + RS = S.",
    transfer: {
      setting: "In a CNC milling toolpath log",
      prompt:
        "A milling spindle cuts linearly from start position (-14, 22) mm to end position (10, 15) mm. What displacement vector describes this cut, and what is the exact cut length?",
      choices: [
        "<-24, 7> mm with length 31 mm",
        "<24, -7> mm with length 25 mm",
        "<-4, 37> mm with length 25 mm",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Given points A(-5, 8), B(3, 2), and C(11, -4), compute component vectors AB and BC and state how the two vectors compare.",
      choices: [
        "AB = <-8, 6> and BC = <8, -6>, so the vectors are opposites",
        "AB = <-2, 10> and BC = <14, -2>, so the vectors are unequal",
        "AB = <8, -6> and BC = <8, -6>, so the vectors are equal with magnitude 10",
      ],
      correct: 2,
      rubric: {
        what: "computing vector components via terminal minus initial coordinates and recovering missing initial or terminal endpoints",
        notYet:
          "Adds endpoint coordinates instead of subtracting, or subtracts initial minus terminal so every sign points backward.",
        partly:
          "Computes direct terminal-minus-initial components accurately, yet slips on double negatives or when solving backward for an initial point.",
        yes: "Accurately computes vector components, recovers missing endpoints, and verifies direction and magnitude consistently.",
      },
    },
  },

  "ccss.math.hsn.vm.a.3": {
    materials:
      "velocity-and-force vector decomposition grids, navigation compass templates, right-triangle trigonometry charts, and scientific calculators",
    teach:
      "Applied motion and static-force problems are solved by expressing every velocity or force as horizontal (x = ||v|| cos θ) and vertical (y = ||v|| sin θ) components, combining matching components, and finding the resultant magnitude and direction. For example, a boat propelled due east at 12 km/h across a river flowing due north at 5 km/h has resultant velocity <12, 5> km/h and ground speed sqrt(12^2 + 5^2) = 13 km/h. In static equilibrium, all forces acting on a stationary object sum to the zero vector <0, 0>.",
    guided: {
      prompt:
        "A cargo aircraft maintains an airspeed of 240 km/h due east while a steady crosswind blows at 70 km/h due north. What is the aircraft's resultant ground speed?",
      choices: ["310 km/h", "170 km/h", "250 km/h"],
      correct: 2,
      hint: "Because due east and due north are perpendicular, compute sqrt(240^2 + 70^2).",
    },
    practice: {
      prompt:
        "Two tow cables pull a crate with forces F1 = <45, 30> N and F2 = <-15, 10> N. What is the magnitude of the net force F1 + F2?",
      choices: ["50 N", "70 N", "100 N"],
      correct: 0,
    },
    sort: {
      prompt:
        "Connect each applied velocity or force situation to its exact resultant vector or speed.",
      pairs: [
        ["Boat <8, 0> km/h plus river current <0, 6> km/h", "Resultant speed 10 km/h"],
        ["Jet <400, 0> km/h into headwind <-60, 0> km/h", "Ground speed 340 km/h"],
        ["Forces <18, -12> N and <-18, 12> N", "Net force <0, 0> N (equilibrium)"],
        ["Drone <9, 12> m/s plus wind <6, -4> m/s", "Resultant velocity <15, 8> m/s"],
      ],
    },
    check: {
      prompt:
        "Force F1 has magnitude 80 N at 60° above the positive x-axis, and force F2 has magnitude 40 N along the negative x-axis (180°). What is the net force vector F1 + F2 in component form?",
      choices: [
        "<80, 40√3> N",
        "<0, 40√3> N",
        "<40√3 - 40, 40> N",
      ],
      correct: 1,
    },
    reteach:
      "Never add raw speeds or force magnitudes directly unless both arrows point along the exact same line! Always resolve angled arrows into x-components (magnitude × cos θ) and y-components (magnitude × sin θ) first, add all x-values together and all y-values together, and only THEN compute the resultant magnitude sqrt(x^2 + y^2). To balance a bracket in static equilibrium, reverse both signs of the combined known forces so the total lands at <0, 0>.",
    transfer: {
      setting: "In a harbor ferry navigation check",
      prompt:
        "A ferry steers upstream with velocity <-6, 8> km/h relative to the water while the river current flows due east at <6, 0> km/h. What is the ferry's actual velocity relative to the shore and its crossing speed?",
      choices: [
        "<6, 8> km/h, traveling northeast at 10 km/h",
        "<0, 14> km/h, crossing straight north at 14 km/h",
        "<0, 8> km/h, crossing straight north at 8 km/h",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Three forces hold a suspension bracket in static equilibrium (F1 + F2 + F3 = <0, 0>). Given F1 = <22, -15> N and F2 = <-10, -20> N, find the balancing force F3 and its magnitude.",
      choices: [
        "F3 = <-12, 35> N with magnitude 37 N",
        "F3 = <12, -35> N with magnitude 37 N",
        "F3 = <-12, 35> N with magnitude 47 N",
      ],
      correct: 0,
      rubric: {
        what: "solving applied velocity, wind/current drift, and force-equilibrium problems using vector components and resultants",
        notYet:
          "Adds or subtracts magnitudes directly without accounting for perpendicular or angled directions.",
        partly:
          "Finds component sums accurately for right-angle scenarios, yet swaps sine and cosine on angled forces or leaves out the sign flip for equilibrium.",
        yes: "Resolves applied velocities and forces into components, combines them accurately, and interprets resultant speeds and equilibrium forces cleanly.",
      },
    },
  },

  "ccss.math.hsn.vm.b.4a": {
    materials:
      "head-to-tail arrow tiles, parallelogram-rule grid mats, component addition strips, and straightedges",
    teach:
      "Vector addition can be carried out in three matching ways: component-wise (<u1 + v1, u2 + v2>), head-to-tail (placing the tail of v at the tip of u and drawing from the tail of u to the tip of v), or by the parallelogram rule (placing both tails together and drawing the shared diagonal from that vertex). Crucially, the magnitude of a sum ||u + v|| is generally LESS than ||u|| + ||v|| by the triangle inequality; equality ||u + v|| = ||u|| + ||v|| holds ONLY when u and v point in the exact same direction.",
    guided: {
      prompt:
        "Compute the component-wise sum u + v for u = <7, -3> and v = <-2, 11>.",
      choices: ["<5, 8>", "<9, -14>", "<5, 14>"],
      correct: 0,
      hint: "Add horizontal components (7 + (-2)) and vertical components (-3 + 11) separately.",
    },
    practice: {
      prompt:
        "Vectors a = <5, 12> (magnitude 13) and b = <4, 0> (magnitude 4) are added. Compare the sum's magnitude ||a + b|| with ||a|| + ||b||.",
      choices: [
        "||a + b|| = 17, equal to ||a|| + ||b||",
        "||a + b|| = 15, which is less than ||a|| + ||b|| = 17",
        "||a + b|| = 9, which is equal to ||a|| - ||b||",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Associate each vector-addition construction or condition with its matching geometric or algebraic description.",
      pairs: [
        ["Place tail of v at tip of u", "Head-to-tail sum from tail of u to tip of v"],
        ["Place tails of u and v at the origin", "Parallelogram diagonal starting at the origin"],
        ["Combine <u1, u2> + <v1, v2>", "Component sum <u1 + v1, u2 + v2>"],
        ["u and v point in the exact same direction", "||u + v|| equals ||u|| + ||v||"],
      ],
    },
    check: {
      prompt:
        "Vectors p = <6, 2> and q = <-1, 5> are placed tail-to-tail at the origin to form two adjacent sides of a parallelogram. What are the coordinates of the opposite vertex reached by p + q?",
      choices: ["(7, -3)", "(3, 3.5)", "(5, 7)"],
      correct: 2,
    },
    reteach:
      "Head-to-tail and the parallelogram rule always agree because vector addition is commutative (u + v = v + u): walking along u first and v second finishes at the exact same corner as walking along v first and u second. Because those two arrows and their resultant form a triangle, the straight diagonal shortcut ||u + v|| can never exceed the two-leg path ||u|| + ||v||.",
    transfer: {
      setting: "In a trail GPS displacement log",
      prompt:
        "A backcountry hiker completes three legs: d1 = <4.5, 2.0> km, d2 = <-1.5, 3.5> km, and d3 = <3.0, 2.5> km. What is the net displacement vector from trailhead to camp, and what is the straight-line distance?",
      choices: [
        "<6.0, 8.0> km with straight-line distance 10.0 km",
        "<9.0, 8.0> km with straight-line distance 14.0 km",
        "<6.0, 8.0> km with straight-line distance 14.0 km",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two nonzero vectors u and v have magnitudes 7 and 11. At what angle between them is ||u + v|| maximized, and what is the complete interval of possible values for ||u + v||?",
      choices: [
        "Maximized at 90°; possible magnitudes span 7 to 18",
        "Maximized at 0°; possible magnitudes span 4 to 18",
        "Maximized at 180°; possible magnitudes span 0 to 18",
      ],
      correct: 1,
      rubric: {
        what: "adding vectors end-to-end, component-wise, and by the parallelogram rule, and applying the triangle inequality to resultant magnitudes",
        notYet:
          "Assumes ||u + v|| always equals ||u|| + ||v|| or traces the opposite diagonal of the parallelogram.",
        partly:
          "Adds components accurately, yet overlooks the minimum possible magnitude |11 - 7| when vectors point in opposite directions.",
        yes: "Performs vector addition consistently across graphical and component methods and bounds resultant magnitudes accurately.",
      },
    },
  },

  "ccss.math.hsn.vm.b.4b": {
    materials:
      "polar-to-rectangular vector decomposition cards, trigonometry reference circles, compass protractors, and scientific calculators",
    teach:
      "When two vectors are given in magnitude-direction form (r1, θ1) and (r2, θ2), you cannot simply add magnitudes or average angles. Instead, resolve both vectors into rectangular components: x = r1 cos θ1 + r2 cos θ2 and y = r1 sin θ1 + r2 sin θ2. Then recover the resultant magnitude R = sqrt(x^2 + y^2) and determine its standard angle θ from cos θ = x/R and sin θ = y/R, adjusting arctan(y/x) for the quadrant of (x, y). When magnitudes are equal, symmetry also bisects the angle between them.",
    guided: {
      prompt:
        "Vector u has magnitude 10 at 0° and vector v has magnitude 10 at 120°. Find the exact magnitude and direction angle of u + v.",
      choices: [
        "Magnitude 20 at angle 60°",
        "Magnitude 10 at angle 60°",
        "Magnitude 10√3 at angle 120°",
      ],
      correct: 1,
      hint: "Convert u = <10, 0> and v = <-5, 5√3>, add their components to get <5, 5√3>, and compute R and θ.",
    },
    practice: {
      prompt:
        "Vector a has magnitude 6 at 90° and vector b has magnitude 6√3 at 180°. Determine the magnitude and standard direction angle (0° <= θ < 360°) of a + b.",
      choices: [
        "Magnitude 12 at angle 30°",
        "Magnitude 12 at angle 120°",
        "Magnitude 12 at angle 150°",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Pair each sum of magnitude-direction vectors with its exact resultant magnitude and standard direction angle.",
      pairs: [
        ["8 at 0° plus 8 at 90°", "Magnitude 8√2 at 45°"],
        ["12 at 0° plus 5 at 180°", "Magnitude 7 at 0°"],
        ["10 at 180° plus 10 at 270°", "Magnitude 10√2 at 225°"],
        ["9 at 90° plus 12 at 0°", "Magnitude 15 at 36.9°"],
      ],
    },
    check: {
      prompt:
        "Vector p has magnitude 16 at 30° and vector q has magnitude 16 at 150°. What are the resultant magnitude and direction angle of p + q?",
      choices: [
        "Magnitude 16 at angle 90°",
        "Magnitude 32 at angle 90°",
        "Magnitude 16√3 at angle 90°",
      ],
      correct: 0,
    },
    reteach:
      "Always write down the signs of the combined x and y components before stating the final direction angle! For example, when x = -6√3 (negative) and y = 6 (positive), the resultant sits in Quadrant II between 90° and 180°, so a calculator readout of -30° must be shifted by +180° to 150°. Checking whether opposite horizontal components cancel—as in 30° and 150°—often reveals the answer cleanly without decimal rounding.",
    transfer: {
      setting: "In a harbor tugboat tow",
      prompt:
        "Two harbor tugs pull a barge simultaneously: Tug A pulls with 20 kN at 0° and Tug B pulls with 20 kN at 60°. What is the resultant towing force in magnitude-direction form?",
      choices: [
        "40 kN at 30°",
        "20√3 kN (about 34.6 kN) at 30°",
        "20 kN at 60°",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Vector u has magnitude 14 at 210° and vector v has magnitude 14 at 330°. Compute the exact resultant magnitude and standard direction angle (0° <= θ < 360°) of u + v.",
      choices: [
        "Magnitude 28 at angle 270°",
        "Magnitude 14√3 at angle 270°",
        "Magnitude 14 at angle 270°",
      ],
      correct: 2,
      rubric: {
        what: "finding the magnitude and standard direction angle of the sum of two vectors given in magnitude-direction form",
        notYet:
          "Adds raw magnitudes directly or reports a Quadrant I or negative calculator angle without quadrant adjustment.",
        partly:
          "Resolves individual vectors into x and y components cleanly, yet slips on special-angle signs or forgets to convert back to polar form.",
        yes: "Decomposes magnitude-direction vectors accurately, combines components, and recovers the exact resultant magnitude and quadrant-adjusted angle.",
      },
    },
  },

  "ccss.math.hsn.vm.b.4c": {
    materials:
      "opposite-arrow reversal strips, tail-to-tail subtraction boards, component subtraction grids, and colored markers",
    teach:
      "Vector subtraction is defined as adding the additive inverse: v - w = v + (-w), where -w has the same magnitude as w and points 180° in the opposite direction. In components, <v1, v2> - <w1, w2> = <v1 - w1, v2 - w2>. Geometrically, when v and w share the same tail, v - w is the arrow pointing from the tip of w to the tip of v—verified immediately because w + (v - w) = v.",
    guided: {
      prompt:
        "Given v = <5, -9> and w = <-3, 4>, compute v - w by adding the additive inverse -w.",
      choices: ["<2, -5>", "<-8, 13>", "<8, -13>"],
      correct: 2,
      hint: "Reverse both signs of w to get -w = <3, -4>, then add <5, -9> + <3, -4>.",
    },
    practice: {
      prompt:
        "Two nonzero vectors v and w are drawn with both tails anchored at the origin. Which directed arrow represents the difference v - w?",
      choices: [
        "The arrow pointing from the tip of w to the tip of v",
        "The arrow pointing from the tip of v to the tip of w",
        "The arrow from the origin to the midpoint between their tips",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each additive-inverse or vector-subtraction expression with its exact component result.",
      pairs: [
        ["Additive inverse of <-7, 12>", "<7, -12>"],
        ["<4, 1> - <9, -5>", "<-5, 6>"],
        ["<-6, -3> - <-6, -3>", "<0, 0>"],
        ["w - v when v - w = <8, -2>", "<-8, 2>"],
      ],
    },
    check: {
      prompt:
        "An aircraft logs ground velocity g = <195, 80> km/h and airspeed velocity a = <210, 44> km/h. Since g = a + w, find the wind velocity vector w = g - a and its speed.",
      choices: [
        "<15, -36> km/h with magnitude 39 km/h",
        "<-15, 36> km/h with magnitude 39 km/h",
        "<405, 124> km/h with magnitude 424 km/h",
      ],
      correct: 1,
    },
    reteach:
      "Check every vector subtraction by adding back! Just as 11 - 4 = 7 checks via 4 + 7 = 11, your candidate difference d = v - w MUST satisfy w + d = v. Geometrically, that check also guarantees you point the arrow in the right direction between two tips: start at the tip of w and walk along d to land at the tip of v.",
    transfer: {
      setting: "In a robotics collision sensor",
      prompt:
        "Autonomous Robot A travels with velocity vA = <6, -2> m/s while Robot B travels with velocity vB = <-2, 4> m/s. Compute the relative velocity vA - vB of Robot A with respect to Robot B and its magnitude.",
      choices: [
        "<4, 2> m/s with magnitude 4.5 m/s",
        "<-8, 6> m/s with magnitude 10 m/s",
        "<8, -6> m/s with magnitude 10 m/s",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Vector u has magnitude 12 at 30° and vector v has magnitude 12 at 150°. Compute u - v by rewriting it as u + (-v), giving both its component form and exact magnitude.",
      choices: [
        "<12√3, 0> with magnitude 12√3",
        "<0, 12> with magnitude 12",
        "<-12√3, 0> with magnitude 12√3",
      ],
      correct: 0,
      rubric: {
        what: "subtracting vectors as adding the additive inverse both graphically and in components, including relative-velocity applications",
        notYet:
          "Reverses the subtraction order (computing w - v instead of v - w) or flips only one component sign when forming -w.",
        partly:
          "Computes component subtraction cleanly, yet draws the graphical tip-to-tip arrow backward or slips when subtracting polar vectors.",
        yes: "Uses additive inverses accurately in both graphical and component representations and verifies vector differences by addition.",
      },
    },
  },

  "ccss.math.hsn.vm.b.5a": {
    materials:
      "scalar-dilation arrow grids, linear-combination work mats, unit-vector fraction strips, and graphing calculators",
    teach:
      "Multiplying a vector v = <v1, v2> by a real scalar c multiplies EVERY component by c: c·v = <c·v1, c·v2>. Graphically, scalars with c > 1 stretch the arrow in the same direction, 0 < c < 1 shrink it in the same direction, c = 0 collapses it to the zero vector <0, 0>, and c < 0 reverses the arrow to point in the exact opposite direction while scaling length by |c|. Linear combinations like 4u - 3v scale each vector individually before adding or subtracting components.",
    guided: {
      prompt:
        "Given v = <-4, 6>, calculate the scalar multiple (-3/2)v in component form.",
      choices: ["<6, -9>", "<-6, 9>", "<6, 9>"],
      correct: 0,
      hint: "Multiply both -4 and 6 by -3/2, paying careful attention to the double negative on the first component.",
    },
    practice: {
      prompt:
        "Let u = <3, -5> and v = <-2, 4>. Find the component form of the linear combination 4u - 3v.",
      choices: ["<6, -8>", "<18, -32>", "<18, -8>"],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each scalar multiple of w = <8, -12> with its component form and graphical effect.",
      pairs: [
        ["0.5w", "<4, -6> (half length, same direction)"],
        ["-1w", "<-8, 12> (same length, opposite direction)"],
        ["-0.25w", "<-2, 3> (quarter length, opposite direction)"],
        ["2w", "<16, -24> (double length, same direction)"],
      ],
    },
    check: {
      prompt:
        "Which vector is parallel to a = <6, -9> and points in the exact opposite direction?",
      choices: ["<4, -6>", "<-6, -9>", "<-4, 6>"],
      correct: 2,
    },
    reteach:
      "Distribute a scalar multiplier to BOTH components inside the angle brackets, never just the first! To test whether two nonzero vectors u and v are parallel scalar multiples, divide matching components: if u1/v1 = u2/v2 = c, then u = cv. A positive ratio c > 0 confirms they point in the same direction, while a negative ratio c < 0 confirms they point strictly opposite.",
    transfer: {
      setting: "In a CAD blueprint scaling check",
      prompt:
        "A structural roof truss vector measures s = <15, -20> cm on a full-size CAD sheet. Multiplying s by 0.2 creates a 1:5 tabletop scale model. What are the scaled vector components and model segment length?",
      choices: [
        "<3, -4> cm with length 5 cm",
        "<3, -20> cm with length 20.2 cm",
        "<75, -100> cm with length 125 cm",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Construct the unit vector (magnitude 1) pointing in the same direction as v = <-12, 5> by multiplying v by the scalar 1 / ||v||.",
      choices: [
        "<-12/17, 5/17>",
        "<-12/13, 5/13>",
        "<12/13, -5/13>",
      ],
      correct: 1,
      rubric: {
        what: "multiplying vectors by scalars graphically and component-wise, building linear combinations, and constructing unit vectors",
        notYet:
          "Scales only one component, adds the scalar instead of multiplying, or divides by |x| + |y| instead of ||v|| when normalizing.",
        partly:
          "Computes single positive scalar multiples accurately, yet drops a sign change on negative scalars or multi-term linear combinations.",
        yes: "Applies positive, negative, and fractional scalars accurately to components and diagrams, including linear combinations and unit vectors.",
      },
    },
  },

  "ccss.math.hsn.vm.b.5b": {
    materials:
      "magnitude-direction scalar dials, compass reversal cards, absolute-value scaling strips, and calculators",
    teach:
      "You can predict the exact magnitude and direction of c·v directly from ||v|| and θ without converting to components. The new magnitude is always ||c·v|| = |c|·||v||—using absolute value because vector length is never negative. When c > 0, the direction angle θ stays identical; when c < 0, the direction reverses by 180° (adjusted into 0° <= θ < 360°). For example, if ||v|| = 9 at 115°, then -4v has magnitude |-4|·9 = 36 and direction 115° + 180° = 295°.",
    guided: {
      prompt:
        "Suppose arrow v measures 14 units long at a heading of 52°. Predict the scaled length and new standard angle of -3v.",
      choices: [
        "Magnitude -42 at angle 52°",
        "Magnitude 42 at angle 232°",
        "Magnitude 42 at angle 142°",
      ],
      correct: 1,
      hint: "Multiply length 14 by |-3| = 3, and add 180° to 52° because the scalar is negative.",
    },
    practice: {
      prompt:
        "An arrow u of length 24 points along compass angle 310°. When scaled by -1/4, what length and angle on 0° <= θ < 360° describe (-1/4)u?",
      choices: [
        "Magnitude 6 at angle 310°",
        "Magnitude -6 at angle 130°",
        "Magnitude 6 at angle 130°",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Link each scalar multiple of vector k (||k|| = 10 at θ = 220°) to its exact magnitude and standard angle.",
      pairs: [
        ["2.5k", "Magnitude 25 at 220°"],
        ["-0.8k", "Magnitude 8 at 40°"],
        ["-3k", "Magnitude 30 at 40°"],
        ["0.3k", "Magnitude 3 at 220°"],
      ],
    },
    check: {
      prompt:
        "Vector v = <8, -15> has magnitude 17. What is ||-5v||, and how does the direction of -5v compare to v?",
      choices: [
        "Magnitude 85, pointing 180° opposite to v",
        "Magnitude -85, pointing in the same direction as v",
        "Magnitude 85, rotated 90° counterclockwise from v",
      ],
      correct: 0,
    },
    reteach:
      "Split scalar-multiple predictions into two independent checks: size first, direction second. For size, strip off any negative sign on c and compute |c|·||v|| so length stays nonnegative. For direction, check only the sign of c: positive leaves the angle completely untouched, while negative adds or subtracts 180° so the reversed arrow stays within [0°, 360°).",
    transfer: {
      setting: "In a wind-tunnel airflow test",
      prompt:
        "Primary wind-tunnel flow is modeled by vector v with magnitude 18 m/s at 245°. A reverse-flow calibration runs at (-2/3)v. What are the calibration flow speed and direction angle?",
      choices: [
        "12 m/s at 245°",
        "12 m/s at 65°",
        "27 m/s at 65°",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Vector a has magnitude 15 at standard angle 140°. Determine the exact scalar c such that c·a has magnitude 6 and points at 320°.",
      choices: ["c = 0.4", "c = -2.5", "c = -0.4"],
      correct: 2,
      rubric: {
        what: "computing ||cv|| = |c|·||v|| and predicting direction preservation or 180° reversal from the sign of scalar c",
        notYet:
          "Reports negative magnitudes for negative scalars or leaves the direction angle unchanged when multiplying by c < 0.",
        partly:
          "Applies |c|·||v|| accurately, yet adds 90° instead of 180° or forgets to wrap reversed angles back into [0°, 360°).",
        yes: "Accurately predicts both magnitude and wrapped standard direction angle for any positive, negative, or fractional scalar multiple.",
      },
    },
  },

  "ccss.math.hsn.vm.c.6": {
    materials:
      "labeled row-column matrix boards, directed-network graph cards, payoff-table organizers, and highlighters",
    teach:
      "A matrix stores structured relational data in m horizontal rows and n vertical columns, giving it dimension m × n (always rows first, columns second). Entry a_{i,j} sits at row i and column j, making every position carry a precise contextual meaning. In a transit or network adjacency matrix, rows represent origins and columns represent destinations—so row sums measure total outbound connections while column sums measure total inbound connections. Game-theory payoff matrices likewise cross Player A's row choices against Player B's column choices.",
    guided: {
      prompt:
        "Delivery matrix M = [[4, 1, 0], [2, 5, 3], [0, 6, 2]] tracks direct routes from origin rows (1: North, 2: Central, 3: South) to destination columns (1: East, 2: West, 3: Port). What are the value and meaning of entry m_{2,3}?",
      choices: [
        "6 direct routes from South to West",
        "2 direct routes from Central to East",
        "3 direct routes from Central to Port",
      ],
      correct: 2,
      hint: "Locate row 2 (Central) across first, then move right to column 3 (Port).",
    },
    practice: {
      prompt:
        "A campus bookstore logs stock across 2 branches (rows: Main, Annex) and 3 product lines (columns: Calculators, Notebooks, Pens) in matrix B. What are the dimensions of B, and what does the sum of row 1 represent?",
      choices: [
        "Dimensions 2 × 3; row 1 sum gives total items stocked at the Main branch",
        "Dimensions 3 × 2; row 1 sum gives total calculators across both branches",
        "Dimensions 2 × 3; row 1 sum gives total calculators across both branches",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Connect each feature of a 3 × 4 regional sales matrix S (rows = 3 stores, columns = 4 quarters) to its exact interpretation.",
      pairs: [
        ["Dimension of matrix S", "3 × 4 (3 stores by 4 quarters)"],
        ["Entry s_{2,4}", "Store 2 sales during Quarter 4"],
        ["Sum of column 3", "Combined Quarter 3 sales across all 3 stores"],
        ["Sum of row 1", "Full-year sales for Store 1 across all 4 quarters"],
      ],
    },
    check: {
      prompt:
        "In a 3-node network, adjacency matrix A = [[0, 1, 1], [1, 0, 0], [0, 1, 0]] sets a_{i,j} = 1 when node i sends directly to node j. Which node receives direct signals from BOTH other nodes?",
      choices: [
        "Node 1, because row 1 contains two ones",
        "Node 2, because column 2 contains two ones",
        "Node 3, because entry a_{3,2} equals 1",
      ],
      correct: 1,
    },
    reteach:
      "Lock in 'Row first, Column second' with the shorthand RC: sweep across to pick your row, then drop down to pick your column. Notice the difference between row sums and column sums in a directed network: row i counts arrows leaving node i, while column j counts arrows arriving at node j. Labeling row and column headers beside every matrix keeps every calculation grounded in context.",
    transfer: {
      setting: "In a game-theory payoff table",
      prompt:
        "Payoff matrix P = [[12, -4], [6, 9]] lists Player A's pricing strategies as rows (Row 1: High, Row 2: Low) and Player B's responses as columns (Col 1: Match, Col 2: Discount), showing Player A's profit in thousands of dollars. What is Player A's outcome if A chooses High and B chooses Discount?",
      choices: [
        "+$6,000 profit (entry p_{2,1})",
        "+$12,000 profit (entry p_{1,1})",
        "-$4,000 loss (entry p_{1,2})",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Fiber-optic matrix C = [[0, 2, 1], [2, 0, 3], [1, 3, 0]] counts two-way cables linking Hubs 1, 2, and 3. Why is C symmetric with zeros on its main diagonal, and how many total cables connect to Hub 3?",
      choices: [
        "Symmetric because links are two-way, zeros mean no self-loops, and Hub 3 has 4 cables",
        "Symmetric because every hub handles equal traffic, and Hub 3 has 6 cables",
        "Zeros mark disconnected hubs, and Hub 3 has 3 cables",
      ],
      correct: 0,
      rubric: {
        what: "organizing and interpreting relational data, dimensions, indexed entries, and row/column sums in matrices",
        notYet:
          "Reverses row and column indices (reading a_{j,i} instead of a_{i,j}) or states dimensions as columns by rows.",
        partly:
          "Reads individual indexed entries accurately, yet confuses outbound row sums with inbound column sums in network matrices.",
        yes: "Uses row-by-column indexing, dimensions, symmetry, and row/column totals accurately to interpret data and network matrices.",
      },
    },
  },

  "ccss.math.hsn.vm.c.7": {
    materials:
      "scalar-matrix entry-grid boards, pricing-markup worksheets, percent-multiplier cards, and calculators",
    teach:
      "Multiplying a matrix A by a real scalar k multiplies EVERY entry a_{i,j} by k, yielding a new matrix kA with the exact same dimensions as A. Scalar multiplication models any uniform scaling across an entire dataset—such as converting currency rates, applying a 25% discount (0.75P), or scaling recipe quantities for multiple batches. Scalar multiplication also distributes cleanly across matrix sums and differences: k(A + B) = kA + kB.",
    guided: {
      prompt:
        "Compute the scalar multiple 3M for the 2 × 2 matrix M = [[-2, 5], [4, -1]].",
      choices: [
        "[[-6, 15], [12, -3]]",
        "[[-6, 15], [4, -1]]",
        "[[1, 8], [7, 2]]",
      ],
      correct: 0,
      hint: "Multiply all four entries of M by 3, preserving each original sign.",
    },
    practice: {
      prompt:
        "A 2 × 3 store pricing matrix P = [[20, 36, 44], [12, 28, 60]] undergoes a uniform 25% markdown, modeled by 0.75P. What is the updated pricing matrix?",
      choices: [
        "[[5, 9, 11], [3, 7, 15]]",
        "[[15, 27, 33], [9, 21, 45]]",
        "[[15, 27, 33], [12, 28, 60]]",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Pair each scalar expression involving A = [[4, -8], [12, 6]] with its resulting 2 × 2 matrix.",
      pairs: [
        ["0.5A", "[[2, -4], [6, 3]]"],
        ["-2A", "[[-8, 16], [-24, -12]]"],
        ["-1A", "[[-4, 8], [-12, -6]]"],
        ["1.5A", "[[6, -12], [18, 9]]"],
      ],
    },
    check: {
      prompt:
        "Given A = [[3, -1], [2, 5]] and B = [[-2, 4], [1, -3]], compute the linear combination 2A - 3B.",
      choices: [
        "[[0, -14], [1, 1]]",
        "[[12, 10], [7, 1]]",
        "[[12, -14], [1, 19]]",
      ],
      correct: 2,
    },
    reteach:
      "Every single entry in every row and column gets multiplied by the scalar k—never just the first row! For a discount of r%, remember to multiply by the retained fraction (1 - r) rather than by r itself (a 25% discount keeps 75%, or 0.75P). When evaluating 2A - 3B, it helps to compute 2A and (-3)B separately and then add corresponding entries so double negatives stay transparent.",
    transfer: {
      setting: "In a commercial bakery production plan",
      prompt:
        "Matrix R = [[12, 8, 5], [9, 6, 4]] lists kilograms of flour, sugar, and butter per standard batch of cakes (Row 1) and tarts (Row 2). Compute 2.5R to scale ingredients for 2.5 batches of each.",
      choices: [
        "[[30, 20, 12.5], [22.5, 15, 10]]",
        "[[14.5, 10.5, 7.5], [11.5, 8.5, 6.5]]",
        "[[30, 20, 12.5], [9, 6, 4]]",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Supplier cost matrix C = [[40, 80], [60, 100]] receives a 10% price increase (1.1C) followed by a 20% volume rebate on the updated prices, giving 0.8(1.1C). What single scalar multiple applies, and what is the resulting matrix?",
      choices: [
        "0.90C = [[36, 72], [54, 90]]",
        "0.88C = [[35.2, 70.4], [52.8, 88]]",
        "0.80C = [[32, 64], [48, 80]]",
      ],
      correct: 1,
      rubric: {
        what: "multiplying matrices by real scalars, combining scalar multiples, and composing consecutive scale changes accurately",
        notYet:
          "Multiplies only the first row by the scalar, adds the scalar to entries, or adds consecutive percent changes instead of multiplying factors.",
        partly:
          "Scales single matrices cleanly, yet drops negative signs in expressions like 2A - 3B or computes discount amounts instead of final prices.",
        yes: "Applies scalar multipliers and combined linear combinations accurately across all matrix entries and interprets chained percent scalars cleanly.",
      },
    },
  },

  "ccss.math.hsn.vm.c.8": {
    materials:
      "matrix-dimension compatibility dominoes, row-by-column dot-product templates, color-coded strip overlays, and graphing calculators",
    teach:
      "Matrices can be added or subtracted ONLY when they share identical m × n dimensions, combining matching (i, j) positions. Matrix multiplication AB is defined ONLY when the number of columns in A equals the number of rows in B: multiplying an (m × p) matrix by a (p × n) matrix produces an (m × n) matrix. Every entry (AB)_{i,j} is the dot product of row i of A with column j of B—multiply paired entries in order and sum all products.",
    guided: {
      prompt:
        "Compute the matrix product AB for A = [[2, 1], [3, -2]] and B = [[4, -1], [0, 5]].",
      choices: [
        "[[8, -1], [0, -10]]",
        "[[8, 3], [12, -13]]",
        "[[6, 0], [3, 3]]",
      ],
      correct: 1,
      hint: "For entry (1, 2), take Row 1 of A [2, 1] dot Column 2 of B [-1, 5]: 2(-1) + 1(5) = 3.",
    },
    practice: {
      prompt:
        "Matrix P has dimension 2 × 3, matrix Q has dimension 3 × 4, and matrix R has dimension 2 × 4. Which combined operation is defined, and what are its resulting dimensions?",
      choices: [
        "P + R is defined with dimension 2 × 4",
        "QP is defined with dimension 3 × 3",
        "PQ + R is defined with dimension 2 × 4",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Group each matrix-dimension pairing with whether the indicated operation is defined and what output shape it produces.",
      pairs: [
        ["(3 × 2) multiplied by (2 × 5)", "Defined: 3 × 5 product matrix"],
        ["(2 × 3) multiplied by (2 × 3)", "Undefined: inner dimensions 3 and 2 mismatch"],
        ["(2 × 3) added to (2 × 3)", "Defined: 2 × 3 sum matrix"],
        ["(1 × 3) multiplied by (3 × 1)", "Defined: 1 × 1 scalar-entry matrix"],
      ],
    },
    check: {
      prompt:
        "Multiply the 2 × 3 matrix X = [[1, -2, 3], [0, 4, -1]] by the 3 × 2 matrix Y = [[2, 1], [-1, 3], [4, 0]].",
      choices: [
        "[[16, -5], [-8, 12]]",
        "[[12, -5], [0, 12]]",
        "[[16, 7], [-8, -12]]",
      ],
      correct: 0,
    },
    reteach:
      "Always write dimensions side by side as (m × p)(p × n) before multiplying! Check the two inner numbers first: if they match, multiplication is valid and the two outer numbers give the output shape m × n. Never multiply two matrices entry-by-entry as if you were adding them—trace across row i of the first matrix while moving down column j of the second, summing each product pair.",
    transfer: {
      setting: "In a sports-equipment retail ledger",
      prompt:
        "Quantity matrix Q = [[10, 6, 4], [8, 12, 5]] lists rackets, balls, and bags sold at Store 1 (Row 1) and Store 2 (Row 2). Price column P = [[50], [15], [30]] gives unit prices in dollars. Compute QP to find total revenue for each store.",
      choices: [
        "[[690], [710]]",
        "[[710], [730]]",
        "[[500, 90, 120], [400, 180, 150]]",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Given A = [[3, -1], [2, 4]], B = [[1, 2], [-3, 0]], and C = [[2, -5], [1, 3]], evaluate the expression AB - C completely.",
      choices: [
        "[[4, 1], [-11, 1]]",
        "[[8, 1], [-9, 7]]",
        "[[4, 11], [-11, 1]]",
      ],
      correct: 2,
      rubric: {
        what: "verifying matrix dimension compatibility and executing matrix addition, subtraction, and row-by-column multiplication accurately",
        notYet:
          "Multiplies corresponding entries directly like addition, or attempts products whose inner dimensions do not match.",
        partly:
          "Checks dimension compatibility and computes 2 × 2 products accurately, yet drops signs in rectangular products or multi-step expressions like AB - C.",
        yes: "Verifies dimensions reliably and computes sums, differences, and rectangular or square matrix products accurately in abstract and applied contexts.",
      },
    },
  },

  "ccss.math.hsn.vm.c.9": {
    materials:
      "matrix-property proof cards, non-commutativity counterexample pairs, 2D transformation overlays, and graphing calculators",
    teach:
      "Matrix multiplication obeys two core laws from real-number algebra whenever dimensions match: associativity (AB)C = A(BC) and distributivity A(B + C) = AB + AC (plus (B + C)A = BA + CA). Crucially, however, matrix multiplication is NOT commutative in general: AB usually differs from BA, and for rectangular matrices one product can exist while the reversed product is undefined. Because order cannot be swapped freely, expanding (A + B)^2 produces A^2 + AB + BA + B^2 rather than A^2 + 2AB + B^2.",
    guided: {
      prompt:
        "Let A = [[1, 2], [0, 3]] and B = [[2, 0], [1, -1]]. Compute both AB and BA to test whether matrix multiplication commutes here.",
      choices: [
        "AB = BA = [[4, -2], [3, -3]]",
        "AB = [[2, 4], [1, -1]] and BA = [[4, -2], [3, -3]]",
        "AB = [[4, -2], [3, -3]] and BA = [[2, 4], [1, -1]], so AB ≠ BA",
      ],
      correct: 2,
      hint: "Compute Row 1 of A dot Col 1 of B (gives 4) and compare it with Row 1 of B dot Col 1 of A (gives 2).",
    },
    practice: {
      prompt:
        "For general 2 × 2 square matrices A and B, which expansion of (A + B)^2 is always guaranteed without assuming A and B commute?",
      choices: [
        "A^2 + AB + BA + B^2",
        "A^2 + 2AB + B^2",
        "A^2 + B^2",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Classify each matrix algebra property (assuming compatible square dimensions) as universally valid or not generally valid.",
      pairs: [
        ["(AB)C = A(BC)", "Always true (associative property)"],
        ["A(B + C) = AB + AC", "Always true (left distributive property)"],
        ["AB = BA", "Not generally true (order changes the product)"],
        ["If AB = O then A = O or B = O", "Not generally true (nonzero zero-divisors exist)"],
      ],
    },
    check: {
      prompt:
        "Let A = [[1, 0], [2, 1]], B = [[0, 1], [1, 0]], and C = [[2, -1], [0, 3]]. Compare A(B + C) against AB + AC.",
      choices: [
        "A(B + C) = [[2, 0], [5, 3]] while AB + AC = [[2, 2], [3, 5]]",
        "Both A(B + C) and AB + AC equal [[2, 0], [5, 3]], confirming distributivity",
        "Both equal [[2, 1], [5, 3]], confirming commutativity",
      ],
      correct: 1,
    },
    reteach:
      "Think of matrices as sequential actions: putting on socks (B) and then shoes (A) produces a completely different outcome from shoes first and socks second! Regrouping three consecutive actions as (AB)C or A(BC) keeps their left-to-right order untouched, so associativity holds—whereas swapping two adjacent matrices reverses which action runs first and usually changes the result.",
    transfer: {
      setting: "In a 2D animation pipeline",
      prompt:
        "Matrix R = [[0, -1], [1, 0]] rotates a sprite 90° counterclockwise, and S = [[2, 0], [0, 1]] doubles its horizontal coordinates. Compare the composite products SR and RS.",
      choices: [
        "SR = RS = [[0, -2], [2, 0]], so animation order does not matter",
        "SR = [[0, -1], [2, 0]] and RS = [[0, -2], [1, 0]]",
        "SR = [[0, -2], [1, 0]] and RS = [[0, -1], [2, 0]], proving order changes the result",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "For two 2 × 2 matrices M and N, expanding (M - N)(M + N) by distributivity yields M^2 + MN - NM - N^2. Under what exact condition does (M - N)(M + N) equal M^2 - N^2?",
      choices: [
        "Only when MN = NM, so the middle terms MN and -NM cancel",
        "For every pair of 2 × 2 matrices, because subtraction cancels cross terms",
        "Only when both M and N equal the zero matrix",
      ],
      correct: 0,
      rubric: {
        what: "distinguishing associative and distributive properties of matrix multiplication from non-commutativity and applying valid algebraic rearrangements",
        notYet:
          "Assumes AB = BA or applies real-number binomial identities like (A + B)^2 = A^2 + 2AB + B^2 to arbitrary matrices.",
        partly:
          "Computes specific AB ≠ BA counterexamples, yet slips when distributing or explaining the exact condition required for matrix identities to hold.",
        yes: "Applies associativity and distributivity accurately while preserving multiplication order and diagnosing non-commutativity algebraically and geometrically.",
      },
    },
  },

  "ccss.math.hsn.vm.c.10": {
    materials:
      "identity-and-zero matrix cards, determinant-formula tiles, 2 × 2 inverse verification strips, and graphing calculators",
    teach:
      "In square n × n matrix algebra, the zero matrix O (every entry 0) serves as the additive identity (A + O = A), while the identity matrix I (1s along the main diagonal and 0s elsewhere) serves as the multiplicative identity (AI = IA = A). For a 2 × 2 matrix A = [[a, b], [c, d]], the determinant det(A) = ad - bc controls invertibility: A has a multiplicative inverse A^(-1) satisfying A·A^(-1) = A^(-1)·A = I if and only if det(A) ≠ 0, in which case A^(-1) = (1/(ad - bc))[[d, -b], [-c, a]].",
    guided: {
      prompt:
        "Calculate the determinant of A = [[5, 3], [4, 2]] and decide whether A has a multiplicative inverse.",
      choices: [
        "det(A) = -2, so A is invertible",
        "det(A) = 22, so A is invertible",
        "det(A) = -2, so A has no inverse because the determinant is negative",
      ],
      correct: 0,
      hint: "Evaluate ad - bc = 5(2) - 3(4); remember that ANY nonzero determinant guarantees an inverse.",
    },
    practice: {
      prompt:
        "For which value of k is the matrix M = [[6, k], [9, 12]] singular (having no multiplicative inverse)?",
      choices: ["k = 6", "k = 8", "k = 18"],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each 2 × 2 matrix to its algebraic identity role or invertibility status.",
      pairs: [
        ["[[1, 0], [0, 1]]", "Multiplicative identity I (AI = IA = A)"],
        ["[[0, 0], [0, 0]]", "Additive identity O (A + O = A)"],
        ["[[4, 6], [2, 3]]", "Singular matrix (det = 0, no inverse)"],
        ["[[3, 5], [1, 2]]", "Invertible matrix (det = 1, inverse [[2, -5], [-1, 3]])"],
      ],
    },
    check: {
      prompt:
        "Find the multiplicative inverse A^(-1) of A = [[4, 7], [1, 2]] such that A · A^(-1) = I.",
      choices: [
        "[[2, 7], [1, 4]]",
        "[[-2, 7], [1, -4]]",
        "[[2, -7], [-1, 4]]",
      ],
      correct: 2,
    },
    reteach:
      "Look at the determinant sitting in the denominator of A^(-1) = (1 / det(A))[[d, -b], [-c, a]]. Just as dividing by zero is undefined for real numbers, det(A) = 0 makes 1/det(A) impossible—so a zero determinant means no inverse exists. A negative determinant like -2 is completely fine because dividing by -2 works cleanly! Always check your inverse by multiplying A · A^(-1) to confirm you obtain [[1, 0], [0, 1]].",
    transfer: {
      setting: "In a linear-cipher decoding check",
      prompt:
        "A cryptographic encoder uses matrix E = [[3, 2], [4, 3]]. Compute det(E) and the decoding matrix E^(-1) required to recover the original message.",
      choices: [
        "det(E) = 1 and E^(-1) = [[3, -2], [-4, 3]]",
        "det(E) = 17 and E^(-1) = (1/17)[[3, -2], [-4, 3]]",
        "det(E) = 1 and E^(-1) = [[3, 2], [4, 3]]",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Find the exact inverse B^(-1) of B = [[5, 2], [3, 2]] and state the product B · B^(-1).",
      choices: [
        "B^(-1) = [[2, -2], [-3, 5]], giving B · B^(-1) = [[1, 0], [0, 1]]",
        "B^(-1) = [[0.5, -0.5], [-0.75, 1.25]], giving B · B^(-1) = [[1, 0], [0, 1]]",
        "B^(-1) = [[0.5, 0.5], [0.75, 1.25]], giving B · B^(-1) = [[0, 0], [0, 0]]",
      ],
      correct: 1,
      rubric: {
        what: "identifying zero and identity matrices, testing invertibility via nonzero determinants, and computing verified 2 × 2 inverses",
        notYet:
          "Adds ad + bc for the determinant, treats negative determinants as non-invertible, or forgets to divide by det(A).",
        partly:
          "Computes determinants and identifies singular matrices accurately, yet swaps the off-diagonal instead of the main diagonal or drops negative signs in the adjugate.",
        yes: "Distinguishes O and I clearly, links det(A) ≠ 0 to invertibility, and computes and verifies 2 × 2 inverses reliably.",
      },
    },
  },

  "ccss.math.hsn.vm.c.11": {
    materials:
      "basis-vector transformation mats, column-vector multiplication cards, coordinate-plane overlays, and graphing calculators",
    teach:
      "Writing a 2D vector as a 2 × 1 column matrix [[x], [y]] lets any 2 × 2 matrix T = [[a, b], [c, d]] act as a geometric transformation: T·v = [[ax + by], [cx + dy]]. Look directly at the columns of T for instant geometric insight: Column 1 [[a], [c]] is where unit vector e1 = [[1], [0]] lands, and Column 2 [[b], [d]] is where unit vector e2 = [[0], [1]] lands. Thus [[1, 0], [0, -1]] reflects every vector across the x-axis, while [[0, -1], [1, 0]] rotates every vector 90° counterclockwise.",
    guided: {
      prompt:
        "Apply transformation matrix T = [[2, -1], [3, 4]] to the column vector v = [[5], [-2]].",
      choices: ["[[8], [7]]", "[[12], [7]]", "[[12], [23]]"],
      correct: 1,
      hint: "Compute top entry 2(5) + (-1)(-2) and bottom entry 3(5) + 4(-2).",
    },
    practice: {
      prompt:
        "Which 2 × 2 transformation matrix reflects every plane vector [[x], [y]] across the y-axis onto [[-x], [y]]?",
      choices: [
        "[[1, 0], [0, -1]]",
        "[[0, -1], [1, 0]]",
        "[[-1, 0], [0, 1]]",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Associate each 2 × 2 transformation matrix with the geometric motion it performs on plane vectors.",
      pairs: [
        ["[[3, 0], [0, 3]]", "Uniform dilation by factor 3 from the origin"],
        ["[[1, 0], [0, -1]]", "Reflection across the x-axis"],
        ["[[0, 1], [1, 0]]", "Reflection across the line y = x"],
        ["[[0, 1], [-1, 0]]", "90° clockwise rotation around the origin"],
      ],
    },
    check: {
      prompt:
        "A linear transformation M maps basis vector e1 = [[1], [0]] to [[4], [-1]] and e2 = [[0], [1]] to [[2], [3]]. Identify matrix M and compute Mv for v = [[2], [-3]].",
      choices: [
        "M = [[4, 2], [-1, 3]] and Mv = [[2], [-11]]",
        "M = [[4, -1], [2, 3]] and Mv = [[11], [-5]]",
        "M = [[4, 2], [-1, 3]] and Mv = [[14], [-11]]",
      ],
      correct: 0,
    },
    reteach:
      "Read matrix-vector multiplication as a weighted combination of columns: [[a, b], [c, d]][[x], [y]] = x[[a], [c]] + y[[b], [d]]. That column picture explains why building a transformation matrix takes two quick questions: where does [[1], [0]] move (write it vertically as Column 1), and where does [[0], [1]] move (write it vertically as Column 2)? Putting images into columns rather than rows prevents the classic transpose mistake.",
    transfer: {
      setting: "In a typography shear engine",
      prompt:
        "A font renderer italicizes glyphs using horizontal shear matrix H = [[1, 0.5], [0, 1]]. Where does H send the letter corner located at [[4], [6]]?",
      choices: ["[[4], [8]]", "[[7], [6]]", "[[6], [6]]"],
      correct: 1,
    },
    show: {
      prompt:
        "Apply reflection across y = x given by F = [[0, 1], [1, 0]] first, and then apply vertical stretch D = [[1, 0], [0, 3]] to vector p = [[2], [-5]]. Find the composite matrix DF and the final image (DF)p.",
      choices: [
        "FD = [[0, 3], [1, 0]] and image [[-15], [2]]",
        "DF = [[0, 1], [3, 0]] and image [[6], [-5]]",
        "DF = [[0, 1], [3, 0]] and image [[-5], [6]]",
      ],
      correct: 2,
      rubric: {
        what: "multiplying column vectors by 2 × 2 matrices, constructing transformation matrices from basis images, and composing linear transformations",
        notYet:
          "Places basis images into rows instead of columns or reverses matrix order when composing sequential transformations.",
        partly:
          "Multiplies a single matrix by a vector accurately, yet slips on matrix composition order or basis-image construction.",
        yes: "Builds, applies, and composes 2 × 2 vector transformation matrices accurately and checks images step by step.",
      },
    },
  },

  "ccss.math.hsn.vm.c.12": {
    materials:
      "unit-square transformation grids, parallelogram area cutouts, determinant-orientation cards, and graphing calculators",
    teach:
      "Every 2 × 2 matrix A = [[a, b], [c, d]] transforms the unit square (area 1) into a parallelogram spanned by its column vectors [[a], [c]] and [[b], [d]], whose area equals |det(A)| = |ad - bc|. Because linear transformations scale uniformly everywhere, ANY polygon of area K maps to a new figure of area K · |det(A)|. Moreover, the sign of det(A) tracks orientation: det(A) > 0 preserves counterclockwise vertex order, det(A) < 0 reverses orientation (such as a reflection), and det(A) = 0 collapses the 2D plane onto a 1D line or point with area 0.",
    guided: {
      prompt:
        "A triangle with area 12 square units is transformed by matrix A = [[3, 2], [-1, 2]]. What is the area of the transformed triangle?",
      choices: [
        "48 square units",
        "72 square units",
        "96 square units",
      ],
      correct: 2,
      hint: "Compute det(A) = 3(2) - 2(-1) = 8, then multiply the original area 12 by |det(A)|.",
    },
    practice: {
      prompt:
        "The unit square is transformed by B = [[2, 5], [4, 1]]. What is the area of the resulting parallelogram, and what does the sign of det(B) indicate about orientation?",
      choices: [
        "Area 18 square units with orientation reversed",
        "Area -18 square units with orientation preserved",
        "Area 22 square units with orientation preserved",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Pair each 2 × 2 transformation matrix with its exact effect on unit-square area and orientation.",
      pairs: [
        ["[[1, 4], [0, 1]]", "Area stays 1; shear preserves area and orientation"],
        ["[[0, 1], [1, 0]]", "Area stays 1; orientation reverses (det = -1)"],
        ["[[2, 6], [1, 3]]", "Area collapses to 0 onto a line (det = 0)"],
        ["[[4, 0], [0, 2]]", "Area scales by 8; orientation preserved (det = 8)"],
      ],
    },
    check: {
      prompt:
        "Matrix M has det(M) = -3 and matrix N has det(N) = 5. If a polygon of area 10 cm^2 undergoes the composite transformation MN, what are the new area and orientation?",
      choices: [
        "Area 20 cm^2 with orientation preserved",
        "Area 150 cm^2 with orientation reversed",
        "Area 150 cm^2 with orientation preserved",
      ],
      correct: 1,
    },
    reteach:
      "Connect geometry straight back to determinants! A shear like [[1, k], [0, 1]] slides a rectangle's top edge sideways without changing its base or height, so geometry says area stays 1—matching det = 1(1) - k(0) = 1. When one column is a multiple of the other, both unit edges land on the exact same line, squashing every 2D shape flat—which is why det(A) = 0 simultaneously signals zero area and no inverse matrix.",
    transfer: {
      setting: "In a cartographic map projection",
      prompt:
        "A 2.5-hectare agricultural parcel is remapped onto a planar projection grid by P = [[1.5, -0.5], [0.5, 1.5]]. What is the parcel's transformed area under P?",
      choices: ["5.00 hectares", "3.75 hectares", "6.25 hectares"],
      correct: 2,
    },
    show: {
      prompt:
        "Find the area of the parallelogram with vertices (0, 0), (5, 2), (3, 6), and (8, 8) by forming the matrix whose columns are the two edge vectors from the origin, and determine whether orientation is preserved.",
      choices: [
        "Area 24 square units; det(A) = 24 > 0 confirms orientation is preserved",
        "Area 36 square units; det(A) = 36 > 0 confirms orientation is preserved",
        "Area 24 square units; det(A) = -24 < 0 confirms orientation is reversed",
      ],
      correct: 0,
      rubric: {
        what: "interpreting |det(A)| as the 2D area scale factor of a 2 × 2 matrix transformation and the sign of det(A) as orientation",
        notYet:
          "Reports a negative area when det(A) < 0 or adds determinants instead of multiplying them for composite transformations.",
        partly:
          "Computes |det(A)| accurately for single transformations, yet overlooks orientation reversal or slips on composite area scaling.",
        yes: "Accurately relates |det(A)| to area scaling, interprets positive/negative/zero determinants geometrically, and applies multiplicative area scaling to compositions.",
      },
    },
  },
};
