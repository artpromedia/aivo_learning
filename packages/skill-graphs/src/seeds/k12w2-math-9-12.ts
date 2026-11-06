import type { SkillGraph } from "../types.js";

/**
 * K12-2 Wave 2: high-school mathematics.
 * Provenance: ai_drafted. Reviewer: null. Human SME review is pending.
 * The universe places these HS-band codes at grade 9 pending sequencing;
 * that inventory placement is not a recommendation to teach all of them in grade 9.
 * Aivo-scope calculus and AP Statistics are included for grades 11–12.
 * All response construction may use accessible graphing tools, equation tiles,
 * annotated diagrams, selection, speech, sign or AAC as appropriate to the task.
 * No task imposes timed pressure.
 */
export const k12w2Math9To12: SkillGraph = {
  id: "k12w2-math-9-12",
  title: "Mathematics: K12-2 Wave 2, grades 9-12",
  version: "0.1.0",
  // Promoted draft → reviewed on 2026-11-06 at the project owner's direction
  // ("banks/graphs are all approved"): the content review is recorded
  // upstream; this flips only the serving gate (isServableGraph).
  status: "reviewed",
  source: "K12-2 Wave 2 — authored against data/k12-universe/math.json; ai_drafted, reviewer null",
  framework: "CCSS-Math",
  subject: "math",
  gradeBand: "9",
  skills: [
    // graph_local_entry_point: Unit rates, coordinate axes and conversions are prior K–8 work in other graphs; this is a graph-local entry point.
    {
      id: "ccss-math.HSN.Q.A.1",
      title: "Keep units consistent through a model",
      description: "I can use the units in a situation to organize calculations and make a graph readable.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSN-Q.A.1"
        }
      ],
      prerequisites: [],
      subDomain: "number-quantity-hs",
      universeRefs: [
        "u.math.ccss-m.hsn-q-a-1"
      ],
      evidenceStatements: [
        "For a multistep measurement problem, labels each quantity with its unit, converts incompatible units and checks that the final unit answers the question.",
        "Chooses an axis unit, scale and starting value for a given data range and identifies what a plotted distance represents in the situation."
      ],
      entryPoint: true
    },
    {
      id: "ccss-math.HSN.Q.A.2",
      title: "Decide what a model should measure",
      description: "I can turn a broad question into quantities that can be measured and compared.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSN-Q.A.2"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.Q.A.1"
      ],
      subDomain: "number-quantity-hs",
      universeRefs: [
        "u.math.ccss-m.hsn-q-a-2"
      ],
      evidenceStatements: [
        "For a comparison such as water use in differently sized buildings, defines a relevant quantity, its unit and a defensible comparison measure such as liters per occupant.",
        "Identifies the measurements needed for the chosen quantity and distinguishes a total from a rate when those would answer different questions."
      ]
    },
    {
      id: "ccss-math.HSN.Q.A.3",
      title: "Report only supported precision",
      description: "I can choose a sensible amount of detail for a result when the measurements are approximate.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSN-Q.A.3"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.Q.A.1"
      ],
      subDomain: "number-quantity-hs",
      universeRefs: [
        "u.math.ccss-m.hsn-q-a-3"
      ],
      evidenceStatements: [
        "Given measurements and their stated resolution or uncertainty, reports a computed length, area or rate with precision supported by the inputs.",
        "Compares two rounded reports and selects the one that avoids implying finer measurement than the instrument provides, supporting the choice with a marked scale or selected reason."
      ]
    },
    // graph_local_entry_point: Integer-exponent properties and roots are prior K–8 work in other graphs; this is a graph-local entry point.
    // scope_conflict: Rationale remainder for the attested conversion-only skill; positive bases avoid ambiguous real-valued fractional-power conventions.
    {
      id: "ccss-math.HSN.RN.A.1.laws",
      title: "Make fractional powers fit exponent rules",
      description: "I can show why a fractional power must act like a root if exponent rules are to keep working.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSN-RN.A.1"
        }
      ],
      prerequisites: [],
      subDomain: "number-quantity-hs",
      universeRefs: [
        "u.math.ccss-m.hsn-rn-a-1"
      ],
      evidenceStatements: [
        "For a positive base a and positive integer n, completes or arranges the chain (a^(1/n))^n = a to connect a^(1/n) with the positive nth root.",
        "Uses the power-of-a-power rule to justify a^(m/n) as the mth power of the nth root for a positive a, and checks the claim on a numerical example."
      ],
      entryPoint: true
    },
    {
      id: "ccss-math.HSN.RN.A.2",
      title: "Simplify expressions with fractional powers",
      description: "I can move between root notation and power notation to make a calculation easier.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSN-RN.A.2"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.RN.A.1.laws"
      ],
      subDomain: "number-quantity-hs",
      universeRefs: [
        "u.math.ccss-m.hsn-rn-a-2"
      ],
      evidenceStatements: [
        "Combines products, quotients and powers with rational exponents using stated positive bases, and expresses the answer in a requested equivalent notation.",
        "Simplifies a radical expression and checks an equivalent power form while preserving any stated domain restrictions."
      ]
    },
    {
      id: "ccss-math.HSN.RN.B.3",
      title: "Test which operations keep numbers rational",
      description: "I can use fractions and counterexamples to decide whether a result must be rational.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSN-RN.B.3"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.RN.A.2"
      ],
      subDomain: "number-quantity-hs",
      universeRefs: [
        "u.math.ccss-m.hsn-rn-b-3"
      ],
      evidenceStatements: [
        "Starting with fractions a/b and c/d with nonzero denominators, completes algebraic arguments showing that their sum and product remain fractions of integers.",
        "Uses a contradiction argument or a sequence of selected reasons to show that rational plus irrational is irrational and that nonzero rational times irrational is irrational.",
        "Distinguishes these guarantees from operations on two irrational numbers by supplying examples with rational and irrational outcomes, including the zero-multiplier exception."
      ]
    },
    {
      id: "ccss-math.HSN.CN.A.1",
      title: "Work with the number whose square is negative one",
      description: "I can keep track of a real part and an imaginary part when a square root goes beyond the real numbers.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSN-CN.A.1"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.RN.A.2"
      ],
      subDomain: "number-quantity-hs",
      universeRefs: [
        "u.math.ccss-m.hsn-cn-a-1"
      ],
      evidenceStatements: [
        "Identifies the real and imaginary coefficients of a + bi, including purely real and purely imaginary cases, and uses i^2 = -1 to simplify powers of i.",
        "Expresses a square root of a negative real number in terms of i and checks it by squaring."
      ]
    },
    {
      id: "ccss-math.HSN.CN.A.2",
      title: "Calculate with real and imaginary parts",
      description: "I can combine complex numbers without losing the sign change caused by squaring i.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSN-CN.A.2"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.CN.A.1"
      ],
      subDomain: "number-quantity-hs",
      universeRefs: [
        "u.math.ccss-m.hsn-cn-a-2"
      ],
      evidenceStatements: [
        "Adds and subtracts two complex numbers by combining their real and imaginary parts separately.",
        "Expands a product of complex numbers, replaces i^2 with -1 and collects the result in a + bi form."
      ]
    },
    {
      id: "ccss-math.HSN.CN.A.3",
      title: "Use conjugates to simplify complex calculations",
      description: "I can pair a complex number with its mirror to find its size or remove i from a denominator.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSN-CN.A.3"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.CN.A.2"
      ],
      subDomain: "number-quantity-hs",
      universeRefs: [
        "u.math.ccss-m.hsn-cn-a-3"
      ],
      evidenceStatements: [
        "Finds the conjugate of a + bi and uses their product to obtain the nonnegative modulus sqrt(a^2 + b^2).",
        "Divides by a nonzero complex number by multiplying numerator and denominator by its conjugate, then checks the quotient by multiplication."
      ]
    },
    {
      id: "ccss-math.HSN.CN.B.4",
      title: "Locate a complex number in two coordinate systems",
      description: "I can describe the same point by its horizontal and vertical parts or by its distance and angle.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSN-CN.B.4"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.CN.A.1",
        "ccss-math.HSF.TF.A.2"
      ],
      subDomain: "number-quantity-hs",
      universeRefs: [
        "u.math.ccss-m.hsn-cn-b-4"
      ],
      evidenceStatements: [
        "Plots a complex number and converts between a + bi and r(cos(theta) + i sin(theta)), using r >= 0 and an angle consistent with the point’s quadrant.",
        "Shows that both representations produce the same coordinates, including points on the real and imaginary axes and the special case that zero has no unique direction."
      ]
    },
    {
      id: "ccss-math.HSN.CN.B.5",
      title: "See complex arithmetic as movement in a plane",
      description: "I can predict how a complex calculation moves a point, turns it, or changes its distance from zero.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSN-CN.B.5"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.CN.B.4",
        "ccss-math.HSN.CN.A.2"
      ],
      subDomain: "number-quantity-hs",
      universeRefs: [
        "u.math.ccss-m.hsn-cn-b-5"
      ],
      evidenceStatements: [
        "Matches addition and subtraction to vector movements and conjugation to reflection across the real axis, checking each resulting point algebraically.",
        "For nonzero complex factors, combines their lengths and angles to predict a product and verifies the result in rectangular form."
      ]
    },
    {
      id: "ccss-math.HSN.CN.B.6",
      title: "Measure between points on the complex plane",
      description: "I can find the separation and halfway point of two complex numbers.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSN-CN.B.6"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.CN.B.4",
        "ccss-math.HSN.CN.A.3"
      ],
      subDomain: "number-quantity-hs",
      universeRefs: [
        "u.math.ccss-m.hsn-cn-b-6"
      ],
      evidenceStatements: [
        "Computes the distance between z and w as the nonnegative modulus of z - w and checks it against the coordinate distance.",
        "Calculates (z + w)/2 and verifies on a diagram or by equal displacements that it lies halfway between the two endpoints."
      ]
    },
    {
      id: "ccss-math.HSN.CN.C.7",
      title: "Find quadratic roots outside the real line",
      description: "I can find the complex pair that makes a real-coefficient quadratic equal zero.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSN-CN.C.7"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.CN.A.2",
        "ccss-math.HSA.REI.B.4a"
      ],
      subDomain: "number-quantity-hs",
      universeRefs: [
        "u.math.ccss-m.hsn-cn-c-7"
      ],
      evidenceStatements: [
        "Solves a real-coefficient quadratic with negative discriminant and records both conjugate roots in a + bi form.",
        "Checks the roots by substitution or reconstructs the real quadratic from its conjugate linear factors, retaining the leading coefficient."
      ]
    },
    {
      id: "ccss-math.HSN.CN.C.8",
      title: "Factor polynomials using imaginary numbers",
      description: "I can use i to keep an algebraic identity working when real-number factors run out.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSN-CN.C.8"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.CN.A.2",
        "ccss-math.HSA.APR.C.4"
      ],
      subDomain: "number-quantity-hs",
      universeRefs: [
        "u.math.ccss-m.hsn-cn-c-8"
      ],
      evidenceStatements: [
        "Rewrites a sum of two squares as conjugate complex factors and multiplies them to recover the original polynomial.",
        "Applies a familiar polynomial identity with complex inputs and verifies the result by distribution and i^2 = -1."
      ]
    },
    {
      id: "ccss-math.HSN.CN.C.9",
      title: "Count complex roots with multiplicity",
      description: "I can check why a quadratic has two complex roots when repeated roots are counted.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSN-CN.C.9"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.CN.C.7",
        "ccss-math.HSN.CN.C.8"
      ],
      subDomain: "number-quantity-hs",
      universeRefs: [
        "u.math.ccss-m.hsn-cn-c-9"
      ],
      evidenceStatements: [
        "Uses the discriminant cases to show that a nonconstant quadratic has two roots over the complex numbers, counting a repeated real root twice.",
        "Uses the Fundamental Theorem of Algebra to state the root count of a given nonconstant degree-n polynomial over the complex numbers and distinguishes that count from the number of distinct real roots."
      ]
    },
    // graph_local_entry_point: Coordinate positions, lengths and directed motion are prior K–8 work in other graphs; this is a graph-local entry point.
    {
      id: "ccss-math.HSN.VM.A.1",
      title: "Describe a quantity with an arrow",
      description: "I can use an arrow to show both how large a movement is and where it is headed.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSN-VM.A.1"
        }
      ],
      prerequisites: [],
      subDomain: "number-quantity-hs",
      universeRefs: [
        "u.math.ccss-m.hsn-vm-a-1"
      ],
      evidenceStatements: [
        "Distinguishes scalar quantities from directed quantities and represents a given displacement or velocity by an arrow with a stated scale.",
        "Labels a vector and its nonnegative magnitude separately and recognizes equivalent vectors after a translation that preserves length and direction."
      ],
      entryPoint: true
    },
    {
      id: "ccss-math.HSN.VM.A.2",
      title: "Recover a vector from its endpoints",
      description: "I can turn the start and finish of an arrow into horizontal and vertical changes.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSN-VM.A.2"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.VM.A.1"
      ],
      subDomain: "number-quantity-hs",
      universeRefs: [
        "u.math.ccss-m.hsn-vm-a-2"
      ],
      evidenceStatements: [
        "Subtracts initial coordinates from terminal coordinates to obtain a vector’s components, keeping the signs associated with direction.",
        "Uses a start point and vector components to recover the end point and checks that translating the arrow does not alter the components."
      ]
    },
    {
      id: "ccss-math.HSN.VM.B.4a",
      title: "Combine arrows in matching ways",
      description: "I can join two arrows or combine their components and arrive at the same result.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSN-VM.B.4"
        },
        {
          framework: "CCSS-Math",
          code: "HSN-VM.B.4a"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.VM.A.2"
      ],
      subDomain: "number-quantity-hs",
      universeRefs: [
        "u.math.ccss-m.hsn-vm-b-4",
        "u.math.ccss-m.hsn-vm-b-4a"
      ],
      evidenceStatements: [
        "Constructs a sum by placing vectors head to tail and also by completing a parallelogram from a common start.",
        "Adds corresponding components and checks that the calculated endpoint agrees with both constructions; distinguishes the resultant length from the sum of the two lengths."
      ]
    },
    {
      id: "ccss-math.HSN.VM.B.4b",
      title: "Combine vectors given by length and bearing",
      description: "I can find the single arrow that replaces two arrows described by their lengths and directions.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSN-VM.B.4"
        },
        {
          framework: "CCSS-Math",
          code: "HSN-VM.B.4b"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.VM.B.4a",
        "ccss-math.HSG.SRT.C.8"
      ],
      subDomain: "number-quantity-hs",
      universeRefs: [
        "u.math.ccss-m.hsn-vm-b-4",
        "u.math.ccss-m.hsn-vm-b-4b"
      ],
      evidenceStatements: [
        "Resolves each magnitude-direction vector into components using a stated angle convention, sums the components and computes the resultant magnitude.",
        "Determines the resultant direction in the correct quadrant using a diagram or suitable technology; identifies a zero resultant as having no unique direction."
      ]
    },
    {
      id: "ccss-math.HSN.VM.B.4c",
      title: "Subtract an arrow by reversing it",
      description: "I can find a vector difference by adding the arrow that points the other way.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSN-VM.B.4"
        },
        {
          framework: "CCSS-Math",
          code: "HSN-VM.B.4c"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.VM.B.4a"
      ],
      subDomain: "number-quantity-hs",
      universeRefs: [
        "u.math.ccss-m.hsn-vm-b-4",
        "u.math.ccss-m.hsn-vm-b-4c"
      ],
      evidenceStatements: [
        "Constructs -v with the same magnitude as v and the opposite direction, then forms u - v as u + (-v).",
        "Calculates the component difference and identifies the arrow from the endpoint of v to the endpoint of u when both start at the same point."
      ]
    },
    {
      id: "ccss-math.HSN.VM.B.5a",
      title: "Scale a vector on a diagram and in coordinates",
      description: "I can stretch, shrink, or reverse an arrow by multiplying both of its components.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSN-VM.B.5"
        },
        {
          framework: "CCSS-Math",
          code: "HSN-VM.B.5a"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.VM.A.2"
      ],
      subDomain: "number-quantity-hs",
      universeRefs: [
        "u.math.ccss-m.hsn-vm-b-5",
        "u.math.ccss-m.hsn-vm-b-5a"
      ],
      evidenceStatements: [
        "Multiplies every component of a vector by a stated real scalar and constructs the corresponding arrow on a scaled diagram.",
        "Checks positive, negative and zero scalar cases against the diagram without treating a negative magnitude as a length."
      ]
    },
    {
      id: "ccss-math.HSN.VM.B.5b",
      title: "Predict the size and direction of a scaled vector",
      description: "I can tell what a multiplier does to an arrow before drawing the result.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSN-VM.B.5"
        },
        {
          framework: "CCSS-Math",
          code: "HSN-VM.B.5b"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.VM.B.5a"
      ],
      subDomain: "number-quantity-hs",
      universeRefs: [
        "u.math.ccss-m.hsn-vm-b-5",
        "u.math.ccss-m.hsn-vm-b-5b"
      ],
      evidenceStatements: [
        "Computes the new magnitude as the absolute value of the scalar times the original magnitude and states whether the direction is preserved or reversed.",
        "Handles a zero scalar or zero vector separately by identifying zero magnitude and no unique direction."
      ]
    },
    {
      id: "ccss-math.HSN.VM.A.3",
      title: "Combine directed quantities in a situation",
      description: "I can account for several directed effects to predict a resulting motion or force.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSN-VM.A.3"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.VM.B.4b",
        "ccss-math.HSN.VM.B.5b",
        "ccss-math.HSN.Q.A.1"
      ],
      subDomain: "number-quantity-hs",
      universeRefs: [
        "u.math.ccss-m.hsn-vm-a-3"
      ],
      evidenceStatements: [
        "Models a velocity or force situation with consistently scaled vectors, combines the relevant components and interprets the resultant with units and direction.",
        "For a moving-object and moving-medium example, distinguishes the velocity relative to the medium from the velocity relative to the ground and checks the chosen vector sum."
      ]
    },
    {
      id: "ccss-math.HSN.VM.C.6",
      title: "Organize relationships in a matrix",
      description: "I can arrange related numbers in rows and columns so each position has a clear meaning.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSN-VM.C.6"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.Q.A.2"
      ],
      subDomain: "number-quantity-hs",
      universeRefs: [
        "u.math.ccss-m.hsn-vm-c-6"
      ],
      evidenceStatements: [
        "Builds a labeled matrix from a small network or payoff table and interprets selected entries using the row and column labels.",
        "Updates entries after a stated change and uses the matrix to answer a question about the represented relationships without confusing the labels."
      ]
    },
    {
      id: "ccss-math.HSN.VM.C.7",
      title: "Apply one multiplier to a whole matrix",
      description: "I can update every value in a matrix when the same scale change applies to all of them.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSN-VM.C.7"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.VM.C.6"
      ],
      subDomain: "number-quantity-hs",
      universeRefs: [
        "u.math.ccss-m.hsn-vm-c-7"
      ],
      evidenceStatements: [
        "Multiplies every entry of a matrix by a given scalar, retaining its dimensions and row-column meaning.",
        "Interprets scalar multiplication in a data context and distinguishes it from adding the scalar to every entry."
      ]
    },
    {
      id: "ccss-math.HSN.VM.C.8",
      title: "Calculate with compatible matrices",
      description: "I can check matrix sizes before combining entries or forming row-by-column products.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSN-VM.C.8"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.VM.C.7"
      ],
      subDomain: "number-quantity-hs",
      universeRefs: [
        "u.math.ccss-m.hsn-vm-c-8"
      ],
      evidenceStatements: [
        "Determines whether a requested sum, difference or product is defined and states the dimensions of a valid result.",
        "Adds or subtracts matching entries and computes a matrix product with row-by-column dot products, including a rectangular example."
      ]
    },
    {
      id: "ccss-math.HSN.VM.C.9",
      title: "Check which multiplication rules matrices obey",
      description: "I can rearrange a matrix calculation only when a valid algebra rule allows it.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSN-VM.C.9"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.VM.C.8"
      ],
      subDomain: "number-quantity-hs",
      universeRefs: [
        "u.math.ccss-m.hsn-vm-c-9"
      ],
      evidenceStatements: [
        "Gives compatible square matrices for which AB and BA differ, showing why reversing factors is unsafe.",
        "Verifies associative and distributive regrouping with compatible matrices and selects a valid simplification while keeping factor order intact."
      ]
    },
    {
      id: "ccss-math.HSN.VM.C.10",
      title: "Recognize matrix identities and invertibility",
      description: "I can test whether a square matrix has an undoing operation and identify the matrices that leave a result unchanged.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSN-VM.C.10"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.VM.C.8"
      ],
      subDomain: "number-quantity-hs",
      universeRefs: [
        "u.math.ccss-m.hsn-vm-c-10"
      ],
      evidenceStatements: [
        "Uses correctly sized zero and identity matrices to check addition and multiplication identities.",
        "Computes a 2-by-2 determinant and uses the zero-versus-nonzero test to predict whether an inverse exists. Applies the same criterion to a square matrix of a different size when its determinant is supplied."
      ]
    },
    {
      id: "ccss-math.HSN.VM.C.11",
      title: "Transform a vector with a matrix",
      description: "I can use a matrix to send an input arrow to a new arrow.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSN-VM.C.11"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.VM.C.8",
        "ccss-math.HSN.VM.A.2"
      ],
      subDomain: "number-quantity-hs",
      universeRefs: [
        "u.math.ccss-m.hsn-vm-c-11"
      ],
      evidenceStatements: [
        "Treats vector coordinates as a column matrix, checks dimension compatibility and computes the output of a given matrix.",
        "Plots the images of two basis vectors and uses them to predict or check the image of another vector under the same transformation."
      ]
    },
    {
      id: "ccss-math.HSN.VM.C.12",
      title: "Connect a determinant with area change",
      description: "I can predict how a plane transformation changes area by examining its matrix.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSN-VM.C.12"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.VM.C.11",
        "ccss-math.HSN.VM.C.10",
        "ccss-math.HSG.GPE.B.7"
      ],
      subDomain: "number-quantity-hs",
      universeRefs: [
        "u.math.ccss-m.hsn-vm-c-12"
      ],
      evidenceStatements: [
        "Applies a 2-by-2 matrix to the vertices of a unit square or another polygon and compares the image area with the original area.",
        "Verifies that the area scale factor is the absolute determinant, distinguishing an orientation reversal from a negative area and recognizing collapse when the determinant is zero."
      ]
    },
    {
      id: "ccss-math.HSA.SSE.A.1a",
      title: "Connect expression parts to a situation",
      description: "I can tell what each number and variable is doing in a formula for a situation.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSA-SSE.A.1"
        },
        {
          framework: "CCSS-Math",
          code: "HSA-SSE.A.1a"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.Q.A.2"
      ],
      subDomain: "algebra-hs",
      universeRefs: [
        "u.math.ccss-m.hsa-sse-a-1",
        "u.math.ccss-m.hsa-sse-a-1a"
      ],
      evidenceStatements: [
        "Given an expression with defined quantities, labels terms, coefficients and factors with their contextual meanings and units.",
        "Uses those meanings to distinguish a fixed contribution from a contribution that changes with the input, then checks the interpretation at a chosen input."
      ]
    },
    {
      id: "ccss-math.HSA.SSE.A.1b",
      title: "Treat a useful group as one quantity",
      description: "I can set aside the small details of a long expression and reason with a useful chunk.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSA-SSE.A.1"
        },
        {
          framework: "CCSS-Math",
          code: "HSA-SSE.A.1b"
        }
      ],
      prerequisites: [
        "ccss-math.HSA.SSE.A.1a"
      ],
      subDomain: "algebra-hs",
      universeRefs: [
        "u.math.ccss-m.hsa-sse-a-1",
        "u.math.ccss-m.hsa-sse-a-1b"
      ],
      evidenceStatements: [
        "Marks a grouped quantity in a context expression, assigns it a meaningful temporary symbol and uses that symbol to describe the larger calculation.",
        "Restores the original group after reasoning with it and checks that the interpretation and numerical value have not changed."
      ]
    },
    // scope_conflict: Exponential remainder omitted by the attested quadratic-only HSA-SSE.B.3 description.
    {
      id: "ccss-math.HSA.SSE.B.3c",
      title: "Reveal a different growth interval",
      description: "I can regroup an exponential factor to see what happens over a different length of time.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSA-SSE.B.3"
        },
        {
          framework: "CCSS-Math",
          code: "HSA-SSE.B.3c"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.RN.A.2"
      ],
      subDomain: "algebra-hs",
      universeRefs: [
        "u.math.ccss-m.hsa-sse-b-3",
        "u.math.ccss-m.hsa-sse-b-3c"
      ],
      evidenceStatements: [
        "Rewrites a positive-base expression such as q^(12t) as (q^12)^t and identifies the growth factor for the new interval.",
        "Uses a rational exponent to express the factor for a shorter interval and verifies that repeated shorter-interval factors recover the original factor."
      ]
    },
    {
      id: "ccss-math.HSA.SSE.B.4",
      title: "Build a finite geometric-sum formula",
      description: "I can cancel a shifted copy of a repeating-factor sum to find a shorter way to calculate it.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSA-SSE.B.4"
        }
      ],
      prerequisites: [
        "ccss-math.HSF.BF.A.2",
        "ccss-math.HSA.SSE.A.1b"
      ],
      subDomain: "algebra-hs",
      universeRefs: [
        "u.math.ccss-m.hsa-sse-b-4"
      ],
      evidenceStatements: [
        "Forms S and rS for a finite geometric sum, subtracts them in an equation chain and obtains the sum formula when r is not 1.",
        "Applies the formula to a finite accumulation with clearly defined first term and term count, and handles r = 1 by adding equal terms instead of dividing by zero."
      ]
    },
    {
      id: "ccss-math.HSA.APR.B.2",
      title: "Connect a polynomial value with a remainder",
      description: "I can use the value of a polynomial at one input to test a proposed linear factor.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSA-APR.B.2"
        }
      ],
      prerequisites: [
        "ccss-math.HSF.IF.A.2",
        "ccss-math.HSA.SSE.A.1b"
      ],
      subDomain: "algebra-hs",
      universeRefs: [
        "u.math.ccss-m.hsa-apr-b-2"
      ],
      evidenceStatements: [
        "Evaluates p(c) and identifies it as the remainder on division by x - c, checking with one polynomial-division example.",
        "Determines whether x - c is a factor from whether p(c) is zero and supplies an equation-chain or selected-reason justification using p(x) = (x - c)q(x) + r."
      ]
    },
    {
      id: "ccss-math.HSA.APR.C.4",
      title: "Establish a polynomial identity",
      description: "I can show that two algebraic forms agree for every allowed input and use that fact to explain a number pattern.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSA-APR.C.4"
        }
      ],
      prerequisites: [
        "ccss-math.HSA.SSE.A.1b",
        "ccss-math.HSN.RN.A.2"
      ],
      subDomain: "algebra-hs",
      universeRefs: [
        "u.math.ccss-m.hsa-apr-c-4"
      ],
      evidenceStatements: [
        "Expands and regroups one side of a proposed polynomial identity to match the other side, marking the algebra rules rather than relying only on numerical checks.",
        "Substitutes suitable numerical quantities into the proved identity to establish a relationship such as a difference of squares or a generated Pythagorean triple."
      ]
    },
    {
      id: "ccss-math.HSA.APR.C.5",
      title: "Expand a binomial raised to a whole-number power",
      description: "I can predict the terms of a repeated binomial product without multiplying every copy separately.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSA-APR.C.5"
        }
      ],
      prerequisites: [
        "ccss-math.HSA.APR.C.4"
      ],
      subDomain: "algebra-hs",
      universeRefs: [
        "u.math.ccss-m.hsa-apr-c-5"
      ],
      evidenceStatements: [
        "Obtains binomial coefficients from Pascal’s triangle or combinations and pairs them with the correct descending and ascending powers.",
        "Expands a positive-integer power of a two-term expression, including a negative second term, and checks selected coefficients against a smaller repeated-product case."
      ]
    },
    {
      id: "ccss-math.HSA.APR.D.6",
      title: "Separate a rational expression into quotient and remainder",
      description: "I can divide polynomials and show what part is left over.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSA-APR.D.6"
        }
      ],
      prerequisites: [
        "ccss-math.HSA.APR.B.2"
      ],
      subDomain: "algebra-hs",
      universeRefs: [
        "u.math.ccss-m.hsa-apr-d-6"
      ],
      evidenceStatements: [
        "Uses long division, a suitable mental method or technology to express a polynomial quotient as a polynomial plus a remainder over the divisor.",
        "Checks that the remainder degree is smaller than the divisor degree and reconstructs the dividend, retaining excluded values from the original denominator."
      ]
    },
    {
      id: "ccss-math.HSA.APR.D.7",
      title: "Combine rational expressions without losing restrictions",
      description: "I can calculate with fractions made from polynomials and keep track of inputs that are not allowed.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSA-APR.D.7"
        }
      ],
      prerequisites: [
        "ccss-math.HSA.APR.D.6"
      ],
      subDomain: "algebra-hs",
      universeRefs: [
        "u.math.ccss-m.hsa-apr-d-7"
      ],
      evidenceStatements: [
        "Adds and subtracts rational expressions using common denominators and multiplies or divides them using valid factor cancellation.",
        "States all denominator and division-by-zero restrictions from the original expressions and shows why a defined result is still a quotient of polynomials."
      ]
    },
    {
      id: "ccss-math.HSA.REI.A.1",
      title: "Explain why an equation-solving step is valid",
      description: "I can connect each change in an equation to a reason that keeps its solutions.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSA-REI.A.1"
        }
      ],
      prerequisites: [
        "ccss-math.HSA.SSE.A.1a"
      ],
      subDomain: "algebra-hs",
      universeRefs: [
        "u.math.ccss-m.hsa-rei-a-1"
      ],
      evidenceStatements: [
        "Completes or arranges a solution chain for a simple equation, matching each step with an equality property or valid inverse operation.",
        "Identifies a step that can change the solution set, such as dividing by a quantity that may be zero, and repairs the step or separates the zero case."
      ]
    },
    {
      id: "ccss-math.HSA.REI.B.3",
      title: "Solve linear equations and inequalities with parameters",
      description: "I can isolate a variable while keeping track of signs and exceptional coefficient values.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSA-REI.B.3"
        }
      ],
      prerequisites: [
        "ccss-math.HSA.REI.A.1"
      ],
      subDomain: "algebra-hs",
      universeRefs: [
        "u.math.ccss-m.hsa-rei-b-3"
      ],
      evidenceStatements: [
        "Solves a one-variable linear equation with numerical or literal coefficients and identifies parameter cases that produce one solution, none or every value.",
        "Solves and represents a linear inequality, reversing its direction after division by a negative coefficient and separating cases when a literal coefficient’s sign is unspecified."
      ]
    },
    {
      id: "ccss-math.HSA.CED.A.1",
      title: "Build an equation for an unknown quantity",
      description: "I can turn the conditions in a problem into a one-variable equation or inequality that I can solve.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSA-CED.A.1"
        }
      ],
      prerequisites: [
        "ccss-math.HSA.SSE.A.1a",
        "ccss-math.HSA.REI.B.3"
      ],
      subDomain: "algebra-hs",
      universeRefs: [
        "u.math.ccss-m.hsa-ced-a-1"
      ],
      evidenceStatements: [
        "Defines the unknown and constructs an equation or inequality from a context, including a linear, quadratic, simple rational or exponential example as appropriate.",
        "Solves the resulting relation using a suitable available method and checks candidate answers against the original conditions and units."
      ]
    },
    {
      id: "ccss-math.HSA.CED.A.2",
      title: "Express a relationship on labeled axes",
      description: "I can give related quantities a shared rule and show how their values fit together.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSA-CED.A.2"
        }
      ],
      prerequisites: [
        "ccss-math.HSF.IF.A.2",
        "ccss-math.HSN.Q.A.1"
      ],
      subDomain: "algebra-hs",
      universeRefs: [
        "u.math.ccss-m.hsa-ced-a-2"
      ],
      evidenceStatements: [
        "Defines two or more variables and constructs an equation representing a stated relationship, with consistent units.",
        "For a two-variable relationship, produces a graph with suitable scales and labels and verifies selected plotted pairs in the equation."
      ]
    },
    {
      id: "ccss-math.HSA.REI.D.10",
      title: "Read a graph as a set of solutions",
      description: "I can test whether a point belongs on a graph by putting its coordinates into the equation.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSA-REI.D.10"
        }
      ],
      prerequisites: [
        "ccss-math.HSA.CED.A.2"
      ],
      subDomain: "algebra-hs",
      universeRefs: [
        "u.math.ccss-m.hsa-rei-d-10"
      ],
      evidenceStatements: [
        "Checks whether given ordered pairs satisfy a two-variable equation and includes precisely the satisfying pairs on the proposed graph.",
        "Uses an equation and a marked graph to connect each on-curve point with a solution and gives an off-curve counterexample."
      ]
    },
    {
      id: "ccss-math.HSA.REI.D.12",
      title: "Find the region satisfying several inequalities",
      description: "I can show all the points that meet a set of linear conditions at once.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSA-REI.D.12"
        }
      ],
      prerequisites: [
        "ccss-math.HSA.REI.D.10",
        "ccss-math.HSA.REI.B.3"
      ],
      subDomain: "algebra-hs",
      universeRefs: [
        "u.math.ccss-m.hsa-rei-d-12"
      ],
      evidenceStatements: [
        "Graphs a linear inequality using a correctly solid or dashed boundary and a test point to choose the valid half-plane.",
        "Intersects the half-planes for a system, checks an interior and an exterior point, and handles a system whose common region is empty."
      ]
    },
    {
      id: "ccss-math.HSA.CED.A.3",
      title: "Check whether a mathematical answer is feasible",
      description: "I can use all of a situation’s limits to decide which algebraic answers are usable.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSA-CED.A.3"
        }
      ],
      prerequisites: [
        "ccss-math.HSA.CED.A.1",
        "ccss-math.HSA.REI.D.12"
      ],
      subDomain: "algebra-hs",
      universeRefs: [
        "u.math.ccss-m.hsa-ced-a-3"
      ],
      evidenceStatements: [
        "Translates simultaneous resource or design limits into equations or inequalities and identifies their common feasible set.",
        "Tests candidate solutions against every mathematical constraint and contextual restriction, including nonnegativity or whole-number requirements where the situation requires them."
      ]
    },
    {
      id: "ccss-math.HSA.CED.A.4",
      title: "Rearrange a formula for the needed quantity",
      description: "I can change the subject of a formula without changing the relationship it describes.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSA-CED.A.4"
        }
      ],
      prerequisites: [
        "ccss-math.HSA.REI.B.3",
        "ccss-math.HSN.Q.A.1"
      ],
      subDomain: "algebra-hs",
      universeRefs: [
        "u.math.ccss-m.hsa-ced-a-4"
      ],
      evidenceStatements: [
        "Isolates a specified variable in a formula using reversible algebraic steps and states any conditions needed for division or taking roots.",
        "Substitutes consistent values into the original and rearranged formulas to check that they describe the same relationship."
      ]
    },
    {
      id: "ccss-math.HSA.REI.A.2",
      title: "Check solutions after clearing fractions or roots",
      description: "I can solve an equation with a denominator or radical and reject answers created by the solving steps.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSA-REI.A.2"
        }
      ],
      prerequisites: [
        "ccss-math.HSA.APR.D.7",
        "ccss-math.HSN.RN.A.2"
      ],
      subDomain: "algebra-hs",
      universeRefs: [
        "u.math.ccss-m.hsa-rei-a-2"
      ],
      evidenceStatements: [
        "States original denominator or real-radical restrictions, solves a simple rational or radical equation and checks every candidate in the original equation.",
        "Identifies why a rejected candidate arose after multiplication or squaring, using a marked substitution or an AAC-supported chain of reasons."
      ]
    },
    {
      id: "ccss-math.HSA.REI.B.4a",
      title: "Build the quadratic formula by completing a square",
      description: "I can make a quadratic into a squared expression and follow that same process to a general solution rule.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSA-REI.B.4a"
        }
      ],
      prerequisites: [
        "ccss-math.HSA.REI.B.3",
        "ccss-math.HSN.RN.A.2"
      ],
      subDomain: "algebra-hs",
      universeRefs: [
        "u.math.ccss-m.hsa-rei-b-4a"
      ],
      evidenceStatements: [
        "For a quadratic with nonzero leading coefficient, divides as needed and completes the square while maintaining equality on both sides.",
        "Carries out or assembles the symbolic steps from ax^2 + bx + c = 0 to the quadratic formula, retaining both square-root branches and the condition a is not zero."
      ]
    },
    // scope_conflict: Direct inspection and square-root-method remainder beyond the three methods named in the attested quadratic solver.
    {
      id: "ccss-math.HSA.REI.B.4b.roots",
      title: "Finish a squared equation directly",
      description: "I can work backward from a squared quantity to find every real value that could produce it.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSA-REI.B.4"
        },
        {
          framework: "CCSS-Math",
          code: "HSA-REI.B.4b"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.RN.A.2"
      ],
      subDomain: "algebra-hs",
      universeRefs: [
        "u.math.ccss-m.hsa-rei-b-4",
        "u.math.ccss-m.hsa-rei-b-4b"
      ],
      evidenceStatements: [
        "Solves a quadratic already in squared form by inspection or square roots, retaining both signs for a positive square value and only one result when it is zero.",
        "Isolates a shifted square in an equation such as 2(x - 5)^2 = 18, obtains both solutions and checks them in the original equation."
      ]
    },
    {
      id: "ccss-math.HSA.REI.C.5",
      title: "Show why elimination preserves a system",
      description: "I can justify combining equations by showing how to recover the original pair.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSA-REI.C.5"
        }
      ],
      prerequisites: [
        "ccss-math.HSA.REI.B.3",
        "ccss-math.HSA.REI.A.1"
      ],
      subDomain: "algebra-hs",
      universeRefs: [
        "u.math.ccss-m.hsa-rei-c-5"
      ],
      evidenceStatements: [
        "Replaces one equation with itself plus a multiple of the other while retaining the other equation, then shows that any original solution satisfies the new pair.",
        "Reverses the replacement to recover the original system and uses the two directions to justify preservation of the solution set."
      ]
    },
    {
      id: "ccss-math.HSA.REI.C.7",
      title: "Find where a line meets a quadratic curve",
      description: "I can combine a line and a quadratic relationship to locate their shared points.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSA-REI.C.7"
        }
      ],
      prerequisites: [
        "ccss-math.HSA.CED.A.2",
        "ccss-math.HSA.REI.B.4a"
      ],
      subDomain: "algebra-hs",
      universeRefs: [
        "u.math.ccss-m.hsa-rei-c-7"
      ],
      evidenceStatements: [
        "For a line paired with a circle or parabola, replaces one variable using the line, solves the resulting single-variable equation and checks every real point in both original equations.",
        "Matches the algebraic result to a graph, accounting for no intersection, tangency or two intersections."
      ]
    },
    {
      id: "ccss-math.HSA.REI.C.8",
      title: "Package a linear system as a matrix equation",
      description: "I can arrange a system’s coefficients so one matrix equation expresses all of its equations.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSA-REI.C.8"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.VM.C.6",
        "ccss-math.HSA.CED.A.2"
      ],
      subDomain: "algebra-hs",
      universeRefs: [
        "u.math.ccss-m.hsa-rei-c-8"
      ],
      evidenceStatements: [
        "Uses a fixed variable order to construct the coefficient matrix, variable column and constant column for a linear system, including zero coefficients.",
        "Expands the matrix equation back into scalar equations and checks that no coefficient or sign changed position."
      ]
    },
    {
      id: "ccss-math.HSA.REI.C.9",
      title: "Solve a linear system with an inverse matrix",
      description: "I can undo a coefficient matrix to recover the unknown values when its inverse exists.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSA-REI.C.9"
        }
      ],
      prerequisites: [
        "ccss-math.HSA.REI.C.8",
        "ccss-math.HSN.VM.C.10"
      ],
      subDomain: "algebra-hs",
      universeRefs: [
        "u.math.ccss-m.hsa-rei-c-9"
      ],
      evidenceStatements: [
        "Checks that a square coefficient matrix is invertible, computes or uses its inverse and obtains the unknown column by multiplying on the correct side.",
        "Verifies the result in the original system and recognizes that a singular coefficient matrix prevents this inverse method without assuming whether the system has zero or many solutions."
      ]
    },
    // scope_conflict: Reasoning remainder for the attested graph/table approximation procedure; the old grade-12 placement is unchanged.
    {
      id: "ccss-math.HSA.REI.D.11.intersection",
      title: "Connect a shared graph point to an equation",
      description: "I can show why the input at a crossing makes two function rules agree.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSA-REI.D.11"
        }
      ],
      prerequisites: [
        "ccss-math.HSA.REI.D.10",
        "ccss-math.HSF.IF.A.2"
      ],
      subDomain: "algebra-hs",
      universeRefs: [
        "u.math.ccss-m.hsa-rei-d-11"
      ],
      evidenceStatements: [
        "For a point (a, b) on both graphs, completes or selects the linked equalities f(a) = b and g(a) = b and concludes that a solves f(x) = g(x).",
        "Distinguishes the solution input a from the full intersection point and uses a second intersection or a nonintersection to check the reasoning."
      ]
    },
    // graph_local_entry_point: Relations and coordinate pairs are prior grade-8 work in other graphs; this is a graph-local entry point.
    {
      id: "ccss-math.HSF.IF.A.1",
      title: "Decide whether a rule gives one output",
      description: "I can check that every allowed input has exactly one assigned output and connect those pairs to a graph.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-IF.A.1"
        }
      ],
      prerequisites: [],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-if-a-1"
      ],
      evidenceStatements: [
        "Tests a mapping, table or graph for the one-output-per-input requirement, allowing different inputs to share an output.",
        "Identifies the domain and produced range, interprets f(a) and locates the corresponding point (a, f(a)) on y = f(x)."
      ],
      entryPoint: true
    },
    {
      id: "ccss-math.HSF.IF.A.2",
      title: "Read function notation in a situation",
      description: "I can use a function rule to answer a question about an allowed input and describe what the result means.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-IF.A.2"
        }
      ],
      prerequisites: [
        "ccss-math.HSF.IF.A.1",
        "ccss-math.HSA.SSE.A.1a"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-if-a-2"
      ],
      evidenceStatements: [
        "Evaluates a function at an input in its domain, including a negative input or a simple expression, and distinguishes f(a) from a product f times a.",
        "Interprets a statement such as h(4) = 18 using the named input quantity, output quantity and units from a context."
      ]
    },
    {
      id: "ccss-math.HSF.IF.A.3",
      title: "Treat a sequence as a function",
      description: "I can use a term’s position as its input, even when the next value depends on earlier values.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-IF.A.3"
        }
      ],
      prerequisites: [
        "ccss-math.HSF.IF.A.2"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-if-a-3"
      ],
      evidenceStatements: [
        "Identifies the integer input set for a sequence and plots separate term-position pairs without adding unsupported values between positions.",
        "Generates terms from a recursive rule and its required initial values, then matches selected positions to function-notation statements."
      ]
    },
    // scope_conflict: Completes the table/context/sketch and sign/symmetry/periodicity scope absent from the attested graph-reading description.
    {
      id: "ccss-math.HSF.IF.B.4.sketch",
      title: "Sketch how a quantity changes",
      description: "I can turn a story or table into a graph that shows where a quantity changes direction, crosses zero, or repeats.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-IF.B.4"
        }
      ],
      prerequisites: [
        "ccss-math.HSF.IF.A.2",
        "ccss-math.HSA.REI.D.10"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-if-b-4"
      ],
      evidenceStatements: [
        "Builds or selects a graph matching a verbal or tabular description, with labeled quantities and correctly located zeros, turning points and increasing or decreasing intervals.",
        "Marks positive and negative intervals and interprets them in context; for a symmetric or repeating relationship, supports the marked symmetry or period with corresponding input-output pairs, an annotated sketch or AAC."
      ]
    },
    {
      id: "ccss-math.HSF.IF.B.5",
      title: "Choose a function’s meaningful inputs",
      description: "I can decide which inputs a function allows and which ones make sense for its situation.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-IF.B.5"
        }
      ],
      prerequisites: [
        "ccss-math.HSF.IF.A.1",
        "ccss-math.HSN.Q.A.2"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-if-b-5"
      ],
      evidenceStatements: [
        "Finds algebraic restrictions such as a zero denominator or a negative even-root radicand and shows the resulting domain on a graph or interval display.",
        "Narrows the domain to contextual possibilities, distinguishing whole counts from continuous measurements and marking any included or excluded endpoints."
      ]
    },
    {
      id: "ccss-math.HSF.IF.B.6",
      title: "Measure change over an interval",
      description: "I can describe how much an output changes per input unit between two chosen points.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-IF.B.6"
        }
      ],
      prerequisites: [
        "ccss-math.HSF.IF.A.2",
        "ccss-math.HSN.Q.A.1"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-if-b-6"
      ],
      evidenceStatements: [
        "Computes a difference quotient from a rule or table over a specified interval and interprets its sign and units in the situation.",
        "Estimates the same rate from a graph using two endpoint readings and distinguishes the interval’s average change from change at a single point."
      ]
    },
    // scope_conflict: The attested context-to-function wording is not stretched to certify all recursive or multistep representations.
    {
      id: "ccss-math.HSF.BF.A.1a",
      title: "Choose a rule or process from a context",
      description: "I can build either a direct rule or a repeatable calculation process for related quantities.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-BF.A.1"
        },
        {
          framework: "CCSS-Math",
          code: "HSF-BF.A.1a"
        }
      ],
      prerequisites: [
        "ccss-math.HSF.IF.A.2"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-bf-a-1",
        "u.math.ccss-m.hsf-bf-a-1a"
      ],
      evidenceStatements: [
        "From a context, gives an explicit expression or a recursive process with starting values and demonstrates how it produces specified outputs.",
        "When a calculation has several steps, orders the steps with defined inputs and checks that they represent the contextual relationship."
      ]
    },
    {
      id: "ccss-math.HSF.BF.A.1b",
      title: "Build a model from existing functions",
      description: "I can combine useful function rules to describe a total, a difference, or another related quantity.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-BF.A.1"
        },
        {
          framework: "CCSS-Math",
          code: "HSF-BF.A.1b"
        }
      ],
      prerequisites: [
        "ccss-math.HSF.IF.A.2",
        "ccss-math.HSF.IF.B.5"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-bf-a-1",
        "u.math.ccss-m.hsf-bf-a-1b"
      ],
      evidenceStatements: [
        "Constructs a sum, difference, product or quotient of given functions to answer a contextual question and states the new input restrictions.",
        "Checks the combined rule at a valid input and interprets the calculation with units, rejecting a combination that does not fit the question."
      ]
    },
    {
      id: "ccss-math.HSF.BF.A.1c",
      title: "Feed one function’s result into another",
      description: "I can link two processes so the first result becomes the next input.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-BF.A.1"
        },
        {
          framework: "CCSS-Math",
          code: "HSF-BF.A.1c"
        }
      ],
      prerequisites: [
        "ccss-math.HSF.IF.A.2",
        "ccss-math.HSF.IF.B.5"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-bf-a-1",
        "u.math.ccss-m.hsf-bf-a-1c"
      ],
      evidenceStatements: [
        "Constructs and evaluates a composition in the order required by a situation and checks that the inner output is allowed by the outer function.",
        "Compares f(g(x)) with g(f(x)) on a simple example and explains or selects a contextual reason for why the required order matters."
      ]
    },
    {
      id: "ccss-math.HSF.BF.A.2",
      title: "Connect sequence rules with repeated change",
      description: "I can switch between finding a term directly and finding it from the term before it.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-BF.A.2"
        }
      ],
      prerequisites: [
        "ccss-math.HSF.IF.A.3",
        "ccss-math.HSF.BF.A.1a"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-bf-a-2"
      ],
      evidenceStatements: [
        "Creates explicit and recursive rules for arithmetic and geometric sequences from a situation, with the first-term index and starting value stated.",
        "Translates between the two forms and checks a noninitial term against the situation, including negative differences or positive decay factors where appropriate."
      ]
    },
    {
      id: "ccss-math.HSF.BF.B.3",
      title: "Predict graph changes from a changed rule",
      description: "I can track how points move when a function’s input or output is shifted, scaled, or reversed.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-BF.B.3"
        }
      ],
      prerequisites: [
        "ccss-math.HSA.REI.D.10",
        "ccss-math.HSF.IF.A.2"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-bf-b-3"
      ],
      evidenceStatements: [
        "Moves a labeled graph point under input shifts or output shifts by positive and negative amounts, then uses a nonzero multiplier to compare input scaling with output scaling. Given a stated transformation type and two graphs that determine a unique parameter, recovers that parameter from their landmarks.",
        "Checks a predicted transformation with selected plotted values or technology, distinguishing changes to inputs from changes to outputs.",
        "Tests f(-x) against f(x) and -f(x) and connects an even or odd result to the corresponding graph symmetry."
      ]
    },
    // scope_conflict: Display-reading remainder for the attested algebraic inverse-and-verification lesson.
    {
      id: "ccss-math.HSF.BF.B.4c",
      title: "Recover inverse values from a display",
      description: "I can find the original input when a one-to-one function’s output is known.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-BF.B.4"
        },
        {
          framework: "CCSS-Math",
          code: "HSF-BF.B.4c"
        }
      ],
      prerequisites: [
        "ccss-math.HSF.IF.A.2",
        "ccss-math.HSF.IF.B.5"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-bf-b-4",
        "u.math.ccss-m.hsf-bf-b-4c"
      ],
      evidenceStatements: [
        "Reads an inverse value from a one-to-one table or graph by locating the original input associated with a specified output.",
        "Swaps the coordinates of a displayed pair to locate its inverse pair and identifies the inverse’s domain and range from the original display."
      ]
    },
    // scope_conflict: Domain-selection remainder, distinct from finding an inverse after a suitable domain has already been supplied.
    {
      id: "ccss-math.HSF.BF.B.4d",
      title: "Restrict a rule so it can be undone",
      description: "I can choose an input interval that gives each output just one way back.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-BF.B.4"
        },
        {
          framework: "CCSS-Math",
          code: "HSF-BF.B.4d"
        }
      ],
      prerequisites: [
        "ccss-math.HSF.BF.B.4c"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-bf-b-4",
        "u.math.ccss-m.hsf-bf-b-4d"
      ],
      evidenceStatements: [
        "Identifies where a displayed function fails to be one-to-one and chooses a domain restriction that retains a specified branch.",
        "Constructs the inverse on that branch, states both domains and checks a value that would have been ambiguous without the restriction."
      ]
    },
    {
      id: "ccss-math.HSF.BF.B.5",
      title: "Undo exponential operations with logarithms",
      description: "I can move between a power and the exponent needed to produce its value.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-BF.B.5"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.RN.A.2",
        "ccss-math.HSF.BF.B.4c"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-bf-b-5"
      ],
      evidenceStatements: [
        "Converts between b^x = y and log_b(y) = x with b > 0, b not equal to 1 and y > 0, checking one form in the other.",
        "Uses the inverse relationship to solve an exponential or logarithmic equation and rejects values outside the logarithm’s domain."
      ]
    },
    // scope_conflict: The attested parent carries the piecewise portion of 7b; this lesson supplies the two root-function families.
    {
      id: "ccss-math.HSF.IF.C.7b.roots",
      title: "Place square-root and cube-root graphs",
      description: "I can build a root-function graph from a few useful points and its allowed inputs.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-IF.C.7"
        },
        {
          framework: "CCSS-Math",
          code: "HSF-IF.C.7b"
        }
      ],
      prerequisites: [
        "ccss-math.HSF.IF.B.5",
        "ccss-math.HSN.RN.A.2"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-if-c-7",
        "u.math.ccss-m.hsf-if-c-7b"
      ],
      evidenceStatements: [
        "Graphs a square-root rule from its starting point and domain, using perfect-square inputs or transformed benchmark points to check its shape.",
        "Graphs a cube-root rule on negative and positive inputs and distinguishes its two-sided domain from the square-root case."
      ]
    },
    {
      id: "ccss-math.HSF.IF.C.7c",
      title: "Shape a polynomial graph from its factors",
      description: "I can use a polynomial’s factors and leading term to place its crossings and overall direction.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-IF.C.7"
        },
        {
          framework: "CCSS-Math",
          code: "HSF-IF.C.7c"
        }
      ],
      prerequisites: [
        "ccss-math.HSA.APR.B.2",
        "ccss-math.HSA.REI.D.10"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-if-c-7",
        "u.math.ccss-m.hsf-if-c-7c"
      ],
      evidenceStatements: [
        "For a polynomial with a supplied or accessible factorization, locates real zeros and distinguishes a crossing from a touch using multiplicity.",
        "Uses degree, leading coefficient and interval check points to sketch a graph with consistent end behavior and intercepts, checking a complex example with technology."
      ]
    },
    {
      id: "ccss-math.HSF.IF.C.7d",
      title: "Sketch a rational function around its restrictions",
      description: "I can use factors to separate zeros, holes, and asymptotes in a rational-function graph.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-IF.C.7"
        },
        {
          framework: "CCSS-Math",
          code: "HSF-IF.C.7d"
        }
      ],
      prerequisites: [
        "ccss-math.HSA.APR.D.7",
        "ccss-math.HSF.IF.B.5"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-if-c-7",
        "u.math.ccss-m.hsf-if-c-7d"
      ],
      evidenceStatements: [
        "For a suitably factored rational function, identifies zeros, excluded inputs, removable holes and vertical asymptotes without restoring cancelled inputs to the domain.",
        "Finds horizontal or polynomial end behavior by degrees or division and sketches the branches with intercepts and check points; uses technology to verify a more complicated case."
      ]
    },
    // scope_conflict: Logarithmic portion of 7e; the attested parent retains exponentials and a separate draft lesson handles trigonometric graphs.
    {
      id: "ccss-math.HSF.IF.C.7e.logarithms",
      title: "Sketch a logarithmic graph",
      description: "I can locate a logarithmic curve by matching its rule with allowed inputs and useful output values.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-IF.C.7"
        },
        {
          framework: "CCSS-Math",
          code: "HSF-IF.C.7e"
        }
      ],
      prerequisites: [
        "ccss-math.HSF.BF.B.5",
        "ccss-math.HSF.IF.B.5"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-if-c-7",
        "u.math.ccss-m.hsf-if-c-7e"
      ],
      evidenceStatements: [
        "Graphs a logarithmic function using its domain, vertical asymptote, available intercepts and selected points obtained from equivalent exponential statements.",
        "Marks the trend near the vertical boundary and along the unbounded end of the allowed input interval, accounting for the base and any stated reflection or shift."
      ]
    },
    {
      id: "ccss-math.HSF.IF.C.7e.trigonometric",
      title: "Place the key features of a trigonometric graph",
      description: "I can turn a trigonometric rule into a repeating graph with correctly placed landmarks.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-IF.C.7"
        },
        {
          framework: "CCSS-Math",
          code: "HSF-IF.C.7e"
        }
      ],
      prerequisites: [
        "ccss-math.HSF.TF.A.4",
        "ccss-math.HSF.BF.B.3"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-if-c-7",
        "u.math.ccss-m.hsf-if-c-7e"
      ],
      evidenceStatements: [
        "Graphs a sine or cosine rule with a stated scale and shift, labeling period, midline, amplitude and one complete cycle of benchmark points.",
        "Checks the continuation of the graph over another cycle and verifies values with technology where the parameters make hand calculation impractical.",
        "For a basic transformed tangent rule, marks its period, zeros and vertical asymptotes and recognizes that it has no finite amplitude."
      ]
    },
    // code_match_content_mismatch: Quadratic half of a full draft replacement for the mislabeled attested HSF-IF.C.8, whose comparison description teaches C.9 instead of equivalent-form reasoning.
    {
      id: "ccss-math.HSF.IF.C.8a",
      title: "Choose a quadratic form that answers the question",
      description: "I can change a quadratic rule so the feature I need is visible in its structure.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-IF.C.8"
        },
        {
          framework: "CCSS-Math",
          code: "HSF-IF.C.8a"
        }
      ],
      prerequisites: [
        "ccss-math.HSA.REI.B.4a",
        "ccss-math.HSA.SSE.A.1b"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-if-c-8",
        "u.math.ccss-m.hsf-if-c-8a"
      ],
      evidenceStatements: [
        "Rewrites a context quadratic in factored form to obtain its zeros or in vertex form to obtain its extremum and symmetry line.",
        "Interprets the revealed feature in the context and checks that the changed form expands to the original rule."
      ]
    },
    // code_match_content_mismatch: Exponential half of the full draft replacement for HSF-IF.C.8; the unrelated attested comparison skill is untouched.
    {
      id: "ccss-math.HSF.IF.C.8b",
      title: "Read percent change from an exponential rule",
      description: "I can rewrite an exponential rule to reveal the factor and percent change for the interval I care about.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-IF.C.8"
        },
        {
          framework: "CCSS-Math",
          code: "HSF-IF.C.8b"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.RN.A.2",
        "ccss-math.HSA.SSE.B.3c"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-if-c-8",
        "u.math.ccss-m.hsf-if-c-8b"
      ],
      evidenceStatements: [
        "Uses exponent laws to express an exponential model as a per-interval factor raised to the interval count, including a change of time unit.",
        "Converts the factor to a percent increase or decrease and checks the interpretation against values one interval apart."
      ]
    },
    {
      id: "ccss-math.HSF.IF.C.9",
      title: "Compare functions shown in different ways",
      description: "I can put information from a rule, table, graph, or story on common terms to compare two functions.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-IF.C.9"
        }
      ],
      prerequisites: [
        "ccss-math.HSF.IF.B.6",
        "ccss-math.HSF.IF.B.5",
        "ccss-math.HSF.IF.B.4.sketch"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-if-c-9"
      ],
      evidenceStatements: [
        "Extracts the same named feature from two different representations, such as a vertex from a quadratic rule and a maximum from a graph, then makes a justified comparison.",
        "Checks that the compared inputs, domains and units match and supports a rate or output comparison with calculated or selected evidence."
      ]
    },
    // scope_conflict: A proof lesson is added rather than widening the attested recognition-only HSF-LE.A.1.
    {
      id: "ccss-math.HSF.LE.A.1a",
      title: "Establish constant differences and ratios",
      description: "I can show why equal input steps produce a fixed difference in one model and a fixed factor in another.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-LE.A.1"
        },
        {
          framework: "CCSS-Math",
          code: "HSF-LE.A.1a"
        }
      ],
      prerequisites: [
        "ccss-math.HSF.BF.A.2"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-le-a-1",
        "u.math.ccss-m.hsf-le-a-1a"
      ],
      evidenceStatements: [
        "Uses f(x) = mx + b to establish that f(x + h) - f(x) = mh for a fixed input step h.",
        "For f(x) = ab^x with a nonzero and b positive, establishes f(x + h)/f(x) = b^h and links the equation chain to equal-step rows in a table."
      ]
    },
    // scope_conflict: Decreasing-case remainder for the attested wording that only describes situations that grow.
    {
      id: "ccss-math.HSF.LE.A.1.decrease",
      title: "Distinguish fixed losses from percent decay",
      description: "I can tell whether a shrinking quantity loses the same amount or the same fraction each interval.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-LE.A.1"
        },
        {
          framework: "CCSS-Math",
          code: "HSF-LE.A.1b"
        },
        {
          framework: "CCSS-Math",
          code: "HSF-LE.A.1c"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.RN.A.2",
        "ccss-math.HSF.IF.A.2"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-le-a-1",
        "u.math.ccss-m.hsf-le-a-1b",
        "u.math.ccss-m.hsf-le-a-1c"
      ],
      evidenceStatements: [
        "Distinguishes a constant decrease from decay by a constant positive factor below 1 using differences, ratios or a selected context explanation.",
        "Connects a percent decrease to its factor, checks multiple intervals and identifies when a linear decrease must stop because the context cannot admit negative quantities."
      ]
    },
    {
      id: "ccss-math.HSF.LE.A.2",
      title: "Build a linear or exponential rule from evidence",
      description: "I can recover a model’s starting value and change pattern from a few stated values.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-LE.A.2"
        }
      ],
      prerequisites: [
        "ccss-math.HSF.IF.A.2",
        "ccss-math.HSF.LE.A.1a"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-le-a-2"
      ],
      evidenceStatements: [
        "Constructs a linear or exponential function from a description, graph or two input-output pairs, using the input spacing to recover the rate or factor.",
        "Checks both known pairs and gives the corresponding arithmetic or geometric sequence rule when the input is an integer term index."
      ]
    },
    {
      id: "ccss-math.HSF.LE.A.3",
      title: "Compare growth beyond the first few inputs",
      description: "I can extend a comparison to see an exponential growth pattern overtake a polynomial one.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-LE.A.3"
        }
      ],
      prerequisites: [
        "ccss-math.HSF.LE.A.2",
        "ccss-math.HSF.IF.C.7c"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-le-a-3"
      ],
      evidenceStatements: [
        "Uses tables or graphs to compare a positive exponential model with base greater than 1 against specified increasing linear, quadratic and higher-degree polynomial models over enlarging input windows.",
        "Identifies why the first few values can suggest a misleading winner and distinguishes the eventual-growth observation from a claim about exponential decay or every finite interval."
      ]
    },
    {
      id: "ccss-math.HSF.LE.A.4",
      title: "Find when an exponential model reaches a target",
      description: "I can use logarithms to find the input needed for an exponential model to hit a specified value.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-LE.A.4"
        }
      ],
      prerequisites: [
        "ccss-math.HSF.BF.B.5",
        "ccss-math.HSA.CED.A.4"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-le-a-4"
      ],
      evidenceStatements: [
        "For a valid equation ab^(ct) = d with base 2, 10 or e and nonzero c, isolates the power and expresses t using logarithms, checking that d/a is positive.",
        "Evaluates the logarithmic expression with technology, reports an appropriate precision and verifies the target in the original model."
      ]
    },
    {
      id: "ccss-math.HSF.LE.B.5",
      title: "Explain the numbers inside a model",
      description: "I can connect a model’s coefficients and factors to starting amounts and changes in its situation.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-LE.B.5"
        }
      ],
      prerequisites: [
        "ccss-math.HSF.LE.A.2",
        "ccss-math.HSN.Q.A.2"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-le-b-5"
      ],
      evidenceStatements: [
        "Interprets the slope and intercept of a context linear rule with their units and distinguishes a meaningful starting value from an intercept outside the useful domain.",
        "Interprets an exponential initial value and repeated factor, converting the factor to a percent change over the stated input interval."
      ]
    },
    {
      id: "ccss-math.HSF.TF.A.1",
      title: "Measure a turn with a unit-circle arc",
      description: "I can use the distance traveled around a unit circle to describe an angle.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-TF.A.1"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.CO.A.1",
        "ccss-math.HSN.Q.A.1"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-tf-a-1"
      ],
      evidenceStatements: [
        "Relates a directed arc on a unit circle to its radian angle and locates familiar fractions of a full turn without confusing radians with arc-length units.",
        "Converts between degree and radian measures by using one full turn as 360 degrees or 2π radians, including a turn beyond one revolution."
      ]
    },
    {
      id: "ccss-math.HSF.TF.A.2",
      title: "Extend trigonometric values around the unit circle",
      description: "I can follow a turn around a circle to find sine and cosine even beyond an acute angle.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-TF.A.2"
        }
      ],
      prerequisites: [
        "ccss-math.HSF.TF.A.1",
        "ccss-math.HSG.SRT.C.6"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-tf-a-2"
      ],
      evidenceStatements: [
        "Uses the point reached after a signed radian turn on the unit circle to identify cosine as the horizontal coordinate and sine as the vertical coordinate.",
        "Handles negative turns and extra revolutions and obtains tangent as the coordinate ratio where cosine is nonzero, identifying its undefined angles."
      ]
    },
    {
      id: "ccss-math.HSF.TF.A.3",
      title: "Find exact values with special triangles and symmetry",
      description: "I can reuse a few special triangles to work out exact trigonometric values around the circle.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-TF.A.3"
        }
      ],
      prerequisites: [
        "ccss-math.HSF.TF.A.2",
        "ccss-math.HSG.SRT.C.8"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-tf-a-3"
      ],
      evidenceStatements: [
        "Derives sine, cosine and tangent at π/6, π/4 and π/3 from right-triangle side lengths rather than decimal approximation.",
        "Uses unit-circle locations to obtain values at π + x and 2π - x from those at x, with the correct signs and any tangent restrictions."
      ]
    },
    {
      id: "ccss-math.HSF.TF.A.4",
      title: "Explain repeated and reflected trigonometric values",
      description: "I can use matching circle positions to justify the patterns in trigonometric graphs.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-TF.A.4"
        }
      ],
      prerequisites: [
        "ccss-math.HSF.TF.A.2"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-tf-a-4"
      ],
      evidenceStatements: [
        "Uses a marked unit circle or an AAC-supported sequence of coordinate correspondences to establish the evenness of cosine and oddness of sine and tangent.",
        "Shows why sine and cosine repeat after 2π and tangent after π on its domain, distinguishing a repeat from a reflection."
      ]
    },
    {
      id: "ccss-math.HSF.TF.B.5",
      title: "Build a model for a repeating phenomenon",
      description: "I can adjust a sine or cosine rule to match a cycle’s height, center, and timing.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-TF.B.5"
        }
      ],
      prerequisites: [
        "ccss-math.HSF.TF.A.4",
        "ccss-math.HSN.Q.A.1"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-tf-b-5"
      ],
      evidenceStatements: [
        "Obtains amplitude, midline and period from a supplied periodic situation or data display and chooses a sine or cosine model with an appropriate phase.",
        "Relates frequency to period, checks the model at a peak, trough and intermediate time and interprets its parameters in the situation’s units."
      ]
    },
    {
      id: "ccss-math.HSF.TF.B.6",
      title: "Choose a branch for an inverse trigonometric function",
      description: "I can limit a trigonometric graph so each height leads back to just one angle.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-TF.B.6"
        }
      ],
      prerequisites: [
        "ccss-math.HSF.TF.A.4",
        "ccss-math.HSF.BF.B.4d"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-tf-b-6"
      ],
      evidenceStatements: [
        "Identifies an interval on which a sine, cosine or tangent function is strictly monotone and therefore one-to-one, with appropriate included or excluded endpoints.",
        "Uses the chosen branch to construct or read the inverse and identifies why an unrestricted periodic graph would give multiple angles for the same value."
      ]
    },
    {
      id: "ccss-math.HSF.TF.B.7",
      title: "Find all relevant times in a trigonometric model",
      description: "I can use an inverse trigonometric value and the cycle pattern to find when a modeled event happens.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-TF.B.7"
        }
      ],
      prerequisites: [
        "ccss-math.HSF.TF.B.6",
        "ccss-math.HSF.TF.B.5"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-tf-b-7"
      ],
      evidenceStatements: [
        "Solves a context trigonometric equation using an inverse function and technology, interpreting the angle units correctly.",
        "Finds any additional branches and period shifts within the stated time or angle interval and checks every retained answer against the model and context."
      ]
    },
    {
      id: "ccss-math.HSF.TF.C.8",
      title: "Use the unit circle to link trigonometric ratios",
      description: "I can use a point’s distance from the origin to connect its trigonometric values.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-TF.C.8"
        }
      ],
      prerequisites: [
        "ccss-math.HSF.TF.A.2",
        "ccss-math.HSG.SRT.C.8"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-tf-c-8"
      ],
      evidenceStatements: [
        "Completes a unit-circle argument for sin^2(theta) + cos^2(theta) = 1 using the coordinate distance relation.",
        "Finds a missing sine, cosine or tangent value from a given ratio and quadrant, choosing the correct sign and retaining restrictions on division."
      ]
    },
    {
      id: "ccss-math.HSF.TF.C.9",
      title: "Build and use angle-combination identities",
      description: "I can relate trigonometric values for a combined angle to values I already know.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSF-TF.C.9"
        }
      ],
      prerequisites: [
        "ccss-math.HSF.TF.A.3",
        "ccss-math.HSG.SRT.D.10",
        "ccss-math.HSF.TF.C.8"
      ],
      subDomain: "functions-hs",
      universeRefs: [
        "u.math.ccss-m.hsf-tf-c-9"
      ],
      evidenceStatements: [
        "Completes a unit-circle, rotation or triangle argument for a cosine addition or subtraction identity and obtains the related sine identities with linked reasons.",
        "Derives the tangent addition and subtraction identities from sine and cosine ratios, identifying denominator restrictions.",
        "Uses an appropriate identity to calculate an exact value or solve a supplied problem and checks the angle signs."
      ]
    },
    // graph_local_entry_point: Points, lines, lengths and elementary angle measures are prior K–8 work in other graphs; this is a graph-local entry point.
    {
      id: "ccss-math.HSG.CO.A.1",
      title: "Use precise geometric definitions",
      description: "I can decide whether a figure fits a definition by checking its required relationships.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-CO.A.1"
        }
      ],
      prerequisites: [],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-co-a-1"
      ],
      evidenceStatements: [
        "Identifies examples and nonexamples of an angle, circle, line segment, parallel lines and perpendicular lines using distance, incidence and angle conditions.",
        "Completes a precise definition or selects the missing condition that rules out a misleading diagram, without relying on the picture’s appearance alone."
      ],
      entryPoint: true
    },
    {
      id: "ccss-math.HSG.CO.A.4",
      title: "Specify the rule for a rigid motion",
      description: "I can describe a slide, turn, or flip precisely enough to locate the image of any point.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-CO.A.4"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.CO.A.1"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-co-a-4"
      ],
      evidenceStatements: [
        "Defines a translation by a directed displacement, a rotation by a center and signed angle, and a reflection by a line with perpendicular, equidistant point-image pairs.",
        "Uses the defining information to locate an image point and identifies missing information in an incomplete motion description."
      ]
    },
    {
      id: "ccss-math.HSG.CO.A.2",
      title: "Compare transformations by what they preserve",
      description: "I can treat a transformation as a point rule and test what it changes or keeps.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-CO.A.2"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.CO.A.4"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-co-a-2"
      ],
      evidenceStatements: [
        "Represents a plane transformation with coordinate pairs, a rule or a construction and determines the image of selected points.",
        "Compares a distance-and-angle-preserving motion with a nonrigid change using calculated or marked lengths and angles, identifying preserved properties rather than relying on a visual guess."
      ]
    },
    {
      id: "ccss-math.HSG.CO.A.3",
      title: "Find a polygon’s symmetry motions",
      description: "I can identify the turns and flips that make a polygon fit exactly onto itself.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-CO.A.3"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.CO.A.2"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-co-a-3"
      ],
      evidenceStatements: [
        "Finds reflection axes and rotational angles for a specified polygon and verifies the correspondence of its vertices.",
        "Distinguishes a genuine symmetry from a motion that matches only part of the figure, including a nonregular polygon example."
      ]
    },
    {
      id: "ccss-math.HSG.CO.A.5",
      title: "Map a figure with a sequence of motions",
      description: "I can plan a sequence of slides, turns, and flips that carries one figure to another.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-CO.A.5"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.CO.A.4"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-co-a-5"
      ],
      evidenceStatements: [
        "Constructs an image under a specified sequence of rigid motions using a grid, tracing, geometry software or accessible step selection.",
        "Supplies a sequence with enough defining information to map a given figure to a congruent target and checks the resulting vertex correspondence."
      ]
    },
    {
      id: "ccss-math.HSG.CO.B.6",
      title: "Test congruence by moving a figure",
      description: "I can decide whether two figures match exactly by trying motions that preserve their size and shape.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-CO.B.6"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.CO.A.5"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-co-b-6"
      ],
      evidenceStatements: [
        "Predicts the image of a figure under a rigid motion and verifies that corresponding distances and angles are preserved.",
        "Establishes congruence with a valid rigid-motion sequence or rejects it using a distance or angle mismatch that no rigid motion can remove."
      ]
    },
    // code_match_content_mismatch: Full draft replacement: the old B.7 description only applies named triangle tests and does not teach the rigid-motion equivalence required by this entry.
    {
      id: "ccss-math.HSG.CO.B.7.rigid",
      title: "Connect triangle congruence with all corresponding parts",
      description: "I can show why an exact triangle match gives equal corresponding parts and why matching parts allow that match.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-CO.B.7"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.CO.B.6"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-co-b-7"
      ],
      evidenceStatements: [
        "From a rigid-motion correspondence, identifies all three equal side pairs and all three equal angle pairs in the two triangles.",
        "Uses a labeled motion sequence or linked diagram reasons to align triangles with matching corresponding sides and angles, establishing the reverse direction as well."
      ]
    },
    {
      id: "ccss-math.HSG.CO.B.8",
      title: "Explain why triangle congruence tests work",
      description: "I can use a motion argument to show why a small set of triangle measurements determines the whole triangle.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-CO.B.8"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.CO.B.7.rigid"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-co-b-8"
      ],
      evidenceStatements: [
        "Aligns a side and the required included angles or sides to justify ASA and SAS with rigid motions, using an annotated construction or ordered reasons.",
        "Justifies SSS by locating the third vertex from two fixed distances, accounting for a reflected placement that is still congruent."
      ]
    },
    {
      id: "ccss-math.HSG.CO.C.9",
      title: "Prove relationships among lines and angles",
      description: "I can build a chain of geometric reasons instead of trusting how lines look in a drawing.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-CO.C.9"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.CO.A.1",
        "ccss-math.HSG.CO.B.8"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-co-c-9"
      ],
      evidenceStatements: [
        "Uses supplementary-angle relationships to establish equality of vertical angles and uses parallel-line angle relationships to prove a requested angle claim.",
        "Establishes both directions of the perpendicular-bisector property using congruent triangles or distance reasoning: points on it are equidistant from the endpoints, and equidistant points lie on it."
      ]
    },
    {
      id: "ccss-math.HSG.CO.C.10",
      title: "Establish familiar triangle theorems",
      description: "I can connect a triangle diagram to reasons for its angle and segment relationships.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-CO.C.10"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.CO.C.9",
        "ccss-math.HSG.CO.B.8",
        "ccss-math.HSG.SRT.A.3"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-co-c-10"
      ],
      evidenceStatements: [
        "Builds or completes an argument for the triangle angle sum using a parallel line, and justifies equal base angles in an isosceles triangle with congruence.",
        "Establishes that a triangle midsegment is parallel to the third side and has half its length using a diagram with linked reasons.",
        "Uses a coordinate, vector or geometric argument to show that the three medians meet, identifying the common point rather than inferring concurrency from a sketch."
      ]
    },
    {
      id: "ccss-math.HSG.CO.C.11",
      title: "Prove parallelogram properties and a rectangle test",
      description: "I can use a diagonal or a triangle argument to establish what must be true in a parallelogram.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-CO.C.11"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.CO.C.10"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-co-c-11"
      ],
      evidenceStatements: [
        "Uses congruent triangles formed by a diagonal to establish opposite-side and opposite-angle relationships in a parallelogram.",
        "Proves that a parallelogram’s diagonals bisect one another using correspondence or coordinate reasoning.",
        "Shows that a rectangle has congruent diagonals and that a parallelogram with congruent diagonals is a rectangle, keeping the parallelogram condition in the converse."
      ]
    },
    {
      id: "ccss-math.HSG.CO.D.12",
      title: "Make and justify basic constructions",
      description: "I can build an exact geometric relationship with tools or a sequence of justified construction steps.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-CO.D.12"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.CO.A.1",
        "ccss-math.HSG.CO.B.8"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-co-d-12"
      ],
      evidenceStatements: [
        "Copies a segment or angle and constructs a segment or angle bisector with compass-and-straightedge methods, geometry software or accessible construction-step selection.",
        "Constructs a perpendicular through a point and a parallel through an off-line point, checking the defining equal-distance or equal-angle relationships."
      ]
    },
    {
      id: "ccss-math.HSG.CO.D.13",
      title: "Place regular polygons inside a circle",
      description: "I can use equal chords and perpendicular diameters to build familiar regular polygons on a circle.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-CO.D.13"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.CO.D.12",
        "ccss-math.HSG.CO.C.10"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-co-d-13"
      ],
      evidenceStatements: [
        "Constructs an inscribed regular hexagon by stepping the radius around a circle and obtains an equilateral triangle from alternate vertices.",
        "Constructs an inscribed square using perpendicular diameters and verifies the equal sides and right angles with geometric reasons rather than approximate measurement alone."
      ]
    },
    {
      id: "ccss-math.HSG.SRT.A.1a",
      title: "Track lines under a dilation",
      description: "I can predict whether a dilated line stays on itself or moves to a parallel line.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-SRT.A.1"
        },
        {
          framework: "CCSS-Math",
          code: "HSG-SRT.A.1a"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.CO.A.2"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-srt-a-1",
        "u.math.ccss-m.hsg-srt-a-1a"
      ],
      evidenceStatements: [
        "For a positive scale factor and stated center, constructs images of points on a line not through the center and verifies that the image line is parallel to it.",
        "Checks a line through the center and distinguishes the line remaining the same set from its individual points generally moving along it."
      ]
    },
    {
      id: "ccss-math.HSG.SRT.A.1b",
      title: "Track lengths under a dilation",
      description: "I can use a dilation’s scale factor to predict every image segment’s length.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-SRT.A.1"
        },
        {
          framework: "CCSS-Math",
          code: "HSG-SRT.A.1b"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.CO.A.2"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-srt-a-1",
        "u.math.ccss-m.hsg-srt-a-1b"
      ],
      evidenceStatements: [
        "Constructs a dilation with stated center and positive factor and measures or calculates corresponding segment lengths.",
        "Verifies the same length ratio for several segments, including a segment not passing through the center, and distinguishes enlargement from reduction."
      ]
    },
    {
      id: "ccss-math.HSG.SRT.A.2",
      title: "Show similarity through a transformation sequence",
      description: "I can account for both shape and scale when I decide whether two figures are similar.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-SRT.A.2"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.SRT.A.1a",
        "ccss-math.HSG.SRT.A.1b",
        "ccss-math.HSG.CO.B.6"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-srt-a-2"
      ],
      evidenceStatements: [
        "Constructs or specifies rigid motions and a dilation that map one figure to another, with a consistent vertex correspondence.",
        "Connects the mapping to equal corresponding angles and a common side-length ratio, or rejects similarity with a conflicting angle or ratio."
      ]
    },
    {
      id: "ccss-math.HSG.SRT.A.3",
      title: "Derive the two-angle similarity test",
      description: "I can show how matching two angles lets one triangle be resized to match the other.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-SRT.A.3"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.SRT.A.2",
        "ccss-math.HSG.CO.B.8"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-srt-a-3"
      ],
      evidenceStatements: [
        "Dilates one of two triangles with two corresponding equal angles until a chosen pair of corresponding sides agrees.",
        "Uses angle sum and a congruence argument to align the resized triangles, then concludes that the original triangles are similar."
      ]
    },
    {
      id: "ccss-math.HSG.SRT.B.4",
      title: "Prove triangle relationships with similarity",
      description: "I can use matching smaller triangles to justify proportional lengths and the right-triangle square rule.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-SRT.B.4"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.SRT.A.3",
        "ccss-math.HSG.CO.C.10"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-srt-b-4"
      ],
      evidenceStatements: [
        "Proves that a line parallel to one triangle side divides the other sides proportionally and establishes the converse with a diagram and linked reasons.",
        "Drops an altitude to a right triangle’s hypotenuse and uses the resulting similar triangles to derive the Pythagorean relationship."
      ]
    },
    {
      id: "ccss-math.HSG.SRT.C.6",
      title: "Define trigonometric ratios through similar triangles",
      description: "I can see why a right triangle’s shape fixes its side ratios even when its size changes.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-SRT.C.6"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.SRT.A.3"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-srt-c-6"
      ],
      evidenceStatements: [
        "Uses AA similarity to show that right triangles sharing an acute angle have the same ratios of corresponding sides.",
        "Labels opposite, adjacent and hypotenuse relative to the chosen angle and assigns the correct sine, cosine and tangent ratios."
      ]
    },
    {
      id: "ccss-math.HSG.SRT.C.7",
      title: "Connect sine and cosine of complementary angles",
      description: "I can switch between the two acute angles of a right triangle to relate sine and cosine.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-SRT.C.7"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.SRT.C.6"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-srt-c-7"
      ],
      evidenceStatements: [
        "Uses the same triangle to show that the side opposite one acute angle is adjacent to its complement.",
        "Obtains sin(theta) = cos(90 degrees - theta) and its cosine counterpart from the side ratios, then applies the relationship to a missing ratio or angle."
      ]
    },
    {
      id: "ccss-math.HSG.SRT.C.8",
      title: "Recover missing measurements in a right triangle",
      description: "I can choose a side ratio or the right-triangle square rule to find a needed measurement.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-SRT.C.8"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.SRT.C.7",
        "ccss-math.HSN.Q.A.1"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-srt-c-8"
      ],
      evidenceStatements: [
        "Uses sine, cosine, tangent or the Pythagorean relationship to obtain missing sides or acute angles, keeping the angle reference and units consistent.",
        "Models a right-triangle context, checks whether the answer is geometrically possible and reports a justified measurement precision."
      ]
    },
    {
      id: "ccss-math.HSG.C.A.1",
      title: "Show why circles have the same shape",
      description: "I can move and resize any circle so it fits another one.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-C.A.1"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.SRT.A.2",
        "ccss-math.HSG.CO.A.1"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-c-a-1"
      ],
      evidenceStatements: [
        "Translates one center to the other and chooses the positive ratio of radii as a dilation factor.",
        "Uses the distance-from-center definition to show that every point on one circle maps to a point on the other and that the inverse transformation returns the whole circle."
      ]
    },
    {
      id: "ccss-math.HSG.C.A.2",
      title: "Relate angles and segments in a circle",
      description: "I can use a circle’s center and intercepted arcs to work out connected angles and lengths.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-C.A.2"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.CO.C.10"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-c-a-2"
      ],
      evidenceStatements: [
        "Relates a central angle and an inscribed angle intercepting the same arc, including the right angle subtended by a diameter.",
        "Uses the perpendicular radius at a tangent point and the relationship between a two-tangent angle and the intercepted arcs to determine a missing angle.",
        "Uses equal radii and chord relationships to justify a missing length or angle with a labeled diagram or selected linked reasons."
      ]
    },
    {
      id: "ccss-math.HSG.C.A.3",
      title: "Construct triangle circles and reason about cyclic quadrilaterals",
      description: "I can locate a circle from a triangle’s bisectors and use arcs to check an inscribed quadrilateral.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-C.A.3"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.CO.D.12",
        "ccss-math.HSG.C.A.2"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-c-a-3"
      ],
      evidenceStatements: [
        "Constructs a triangle’s incircle from angle bisectors and its circumcircle from perpendicular bisectors, verifying the required equal distances.",
        "Uses the arcs intercepted by opposite angles of an inscribed quadrilateral to establish that those angles sum to a straight angle."
      ]
    },
    {
      id: "ccss-math.HSG.C.A.4",
      title: "Construct tangents from an outside point",
      description: "I can locate the touching points for lines drawn from outside a circle without guessing their slopes.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-C.A.4"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.C.A.2",
        "ccss-math.HSG.CO.D.12"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-c-a-4"
      ],
      evidenceStatements: [
        "Constructs the circle with diameter joining the given external point to the original center and uses its intersections with the original circle as tangent points.",
        "Connects the external point to those intersections and verifies tangency through the right angles between the constructed lines and the corresponding radii."
      ]
    },
    {
      id: "ccss-math.HSG.C.B.5",
      title: "Connect an angle with arc length and sector area",
      description: "I can use the fraction of a turn to calculate the curved edge and area of a sector.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-C.B.5"
        }
      ],
      prerequisites: [
        "ccss-math.HSF.TF.A.1",
        "ccss-math.HSG.SRT.A.1b"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-c-b-5"
      ],
      evidenceStatements: [
        "Uses dilation or equal-turn reasoning to show that an intercepted arc scales with radius and obtains the radian relation theta = s/r.",
        "Derives sector area from the same fraction of a full circle and applies A = r^2 theta/2 with theta in radians, checking length and area units."
      ]
    },
    {
      id: "ccss-math.HSG.GMD.A.1",
      title: "Explain familiar circle and solid formulas",
      description: "I can connect a measurement formula to pieces, layers, or limiting shapes that account for its structure.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-GMD.A.1"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.C.A.1",
        "ccss-math.HSG.C.B.5"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-gmd-a-1"
      ],
      evidenceStatements: [
        "Uses circle similarity, polygon approximations or rearranged sectors to justify the circumference and area formulas, identifying what each factor measures.",
        "Uses equal-area layers to justify cylinder volume and a dissection or cross-section argument to account for the one-third factor in pyramid and cone volume."
      ]
    },
    {
      id: "ccss-math.HSG.GMD.A.2",
      title: "Compare solid volumes by their slices",
      description: "I can use equal cross-sections to justify a volume formula without adding every thin layer separately.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-GMD.A.2"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.GMD.A.1"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-gmd-a-2"
      ],
      evidenceStatements: [
        "Applies Cavalieri’s principle to solids of equal height with equal cross-sectional areas at every corresponding level and identifies why one matching slice is insufficient.",
        "Compares a hemisphere of radius r with a radius-r, height-r cylinder minus a cone whose section at height z has area πz^2; uses the shared area π(r^2 - z^2) to obtain the sphere volume."
      ]
    },
    {
      id: "ccss-math.HSG.GMD.B.4",
      title: "Connect flat sections and rotated solids",
      description: "I can picture the flat shape left by a slice and the solid swept out by a rotation.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-GMD.B.4"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.CO.A.1"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-gmd-b-4"
      ],
      evidenceStatements: [
        "Identifies cross-sectional shapes from the specified cutting-plane orientation in a diagram or accessible three-dimensional model, distinguishing different cuts of the same solid.",
        "Matches a rectangle, right triangle or semicircle rotated about a stated side or diameter with the resulting cylinder, cone or sphere and identifies the relevant dimensions."
      ]
    },
    {
      id: "ccss-math.HSG.GPE.A.1",
      title: "Build a circle equation from distance",
      description: "I can describe every point at a fixed distance from a center with one equation.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-GPE.A.1"
        }
      ],
      prerequisites: [
        "ccss-math.HSA.REI.B.4a",
        "ccss-math.HSG.SRT.C.8"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-gpe-a-1"
      ],
      evidenceStatements: [
        "Uses the Pythagorean relationship to obtain (x - h)^2 + (y - k)^2 = r^2 from a center and positive radius.",
        "Completes squares in a suitable expanded equation to identify the center and radius and checks whether the radius-squared value permits a nondegenerate real circle."
      ]
    },
    {
      id: "ccss-math.HSG.GPE.A.2",
      title: "Build a parabola from equal distances",
      description: "I can find the curve whose points are equally far from a fixed point and a fixed line.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-GPE.A.2"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.GPE.A.1",
        "ccss-math.HSA.CED.A.4"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-gpe-a-2"
      ],
      evidenceStatements: [
        "For a supplied focus and horizontal or vertical directrix, equates the two distance expressions and simplifies to a parabola equation.",
        "Locates the vertex and axis from the focus-directrix relationship and checks a point against both the equation and the equal-distance condition."
      ]
    },
    {
      id: "ccss-math.HSG.GPE.A.3",
      title: "Build conic equations from two distances",
      description: "I can turn a fixed sum or difference of distances into an equation for a two-focus curve.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-GPE.A.3"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.GPE.A.1",
        "ccss-math.HSA.SSE.A.1b"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-gpe-a-3"
      ],
      evidenceStatements: [
        "Given two axis-aligned foci and a valid constant distance sum, uses distance equations and algebra to derive an ellipse equation.",
        "Given two axis-aligned foci and a valid constant absolute distance difference, derives a hyperbola equation and checks that its points satisfy the original distance condition.",
        "Identifies the additional distance constant needed beyond the foci and checks the resulting center, axis direction and parameter restrictions."
      ]
    },
    {
      id: "ccss-math.HSG.GPE.B.7",
      title: "Measure coordinate polygons",
      description: "I can use coordinates to recover a polygon’s boundary lengths and enclosed area.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-GPE.B.7"
        }
      ],
      prerequisites: [
        "ccss-math.HSA.REI.D.10",
        "ccss-math.HSG.SRT.C.8"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-gpe-b-7"
      ],
      evidenceStatements: [
        "Computes side lengths with the distance formula and sums the complete boundary to obtain a polygon perimeter.",
        "Finds a triangle or rectangle area, or a polygon area by decomposition, using a genuinely perpendicular height and appropriate square units."
      ]
    },
    {
      id: "ccss-math.HSG.GPE.B.4",
      title: "Turn coordinate calculations into a proof",
      description: "I can use calculated relationships to establish a geometric claim or find the point where it fails.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-GPE.B.4"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.GPE.B.7",
        "ccss-math.HSG.CO.C.11",
        "ccss-math.HSG.GPE.A.1"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-gpe-b-4"
      ],
      evidenceStatements: [
        "For specified vertices, links slope, distance or midpoint calculations to a valid proof or refutation of a claimed triangle or quadrilateral property.",
        "Verifies a claimed point-on-circle relationship by substituting its coordinates into the distance equation and connects the calculation to a labeled geometric conclusion."
      ]
    },
    {
      id: "ccss-math.HSG.GPE.B.5",
      title: "Justify slope tests for line directions",
      description: "I can connect a pair of line slopes to whether the lines run together or meet at a right angle.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-GPE.B.5"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.CO.C.9",
        "ccss-math.HSA.REI.D.10"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-gpe-b-5"
      ],
      evidenceStatements: [
        "Uses similar right triangles or a coordinate argument to justify equal slopes for nonvertical parallel lines and a slope product of -1 for nonvertical perpendicular lines.",
        "Constructs a line through a specified point that is parallel or perpendicular to another line, handling horizontal-vertical pairs separately from finite reciprocal slopes."
      ]
    },
    {
      id: "ccss-math.HSG.GPE.B.6",
      title: "Place a point at a specified segment ratio",
      description: "I can move a chosen fraction of the way from one endpoint to another.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-GPE.B.6"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.VM.A.2",
        "ccss-math.HSN.VM.B.5a"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-gpe-b-6"
      ],
      evidenceStatements: [
        "For a positive ratio m:n along a directed segment from P to Q, calculates P + m/(m + n)(Q - P).",
        "Checks the resulting point’s order and the two segment lengths, distinguishing the stated direction and ratio from the reversed one."
      ]
    },
    {
      id: "ccss-math.HSG.MG.A.1",
      title: "Choose geometric shapes for a real object",
      description: "I can simplify an object into shapes whose measurements help answer a question.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-MG.A.1"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.CO.A.1",
        "ccss-math.HSN.Q.A.2"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-mg-a-1"
      ],
      evidenceStatements: [
        "Selects a useful two- or three-dimensional shape or combination of shapes for a pictured object and identifies the dimensions the question requires.",
        "Uses the chosen model to estimate a relevant measure and states a specific feature omitted by the simplification."
      ]
    },
    {
      id: "ccss-math.HSG.MG.A.2",
      title: "Use density with area or volume",
      description: "I can connect a total amount with how tightly it is spread over an area or packed into a volume.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-MG.A.2"
        }
      ],
      prerequisites: [
        "ccss-math.HSN.Q.A.1",
        "ccss-math.HSG.GMD.A.1"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-mg-a-2"
      ],
      evidenceStatements: [
        "Uses an area-based density such as people per square kilometer or a volume-based density such as grams per cubic centimeter to find a missing amount or measure.",
        "Chooses area or volume from the density units, converts units consistently and checks whether the model assumes a uniform distribution."
      ]
    },
    {
      id: "ccss-math.HSG.MG.A.3",
      title: "Compare geometric designs under constraints",
      description: "I can use measurements and stated limits to choose and justify a workable design.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-MG.A.3"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.MG.A.1",
        "ccss-math.HSG.MG.A.2",
        "ccss-math.HSA.CED.A.3"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-mg-a-3"
      ],
      evidenceStatements: [
        "Creates or selects at least two geometric designs satisfying stated size, material, access or capacity constraints and computes the measures needed to compare them.",
        "Uses those calculations to support a feasible design choice and distinguishes an improvement over the compared options from a claim of global optimality."
      ]
    },
    {
      id: "ccss-math.HSG.SRT.D.9",
      title: "Derive triangle area from two sides and their angle",
      description: "I can replace a triangle’s missing height with a trigonometric expression.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-SRT.D.9"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.SRT.C.8",
        "ccss-math.HSF.TF.A.2"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-srt-d-9"
      ],
      evidenceStatements: [
        "Draws a suitable altitude and obtains the height from a side and the sine of the included angle, accounting for an altitude outside an obtuse triangle.",
        "Substitutes that height into the base-height area formula to obtain one-half ab sin(C) and applies it with correctly paired sides and included angle."
      ]
    },
    {
      id: "ccss-math.HSG.SRT.D.10",
      title: "Establish the laws for nonright triangles",
      description: "I can derive relationships that let trigonometry work in triangles without a right angle.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-SRT.D.10"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.SRT.D.9",
        "ccss-math.HSG.SRT.C.8"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-srt-d-10"
      ],
      evidenceStatements: [
        "Equates area expressions for one triangle to establish the Law of Sines through an equation chain or annotated diagram.",
        "Uses an altitude, coordinate projection or distance argument to establish the Law of Cosines, accounting for the sign of the included angle’s cosine.",
        "Applies each derived relationship to a suitable triangle and checks that the computed measurement is compatible with the figure."
      ]
    },
    {
      id: "ccss-math.HSG.SRT.D.11",
      title: "Solve nonright-triangle measurement problems",
      description: "I can choose a sine or cosine relationship to recover a triangle’s unknown measurements in a situation.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSG-SRT.D.11"
        }
      ],
      prerequisites: [
        "ccss-math.HSG.SRT.D.10"
      ],
      subDomain: "geometry-hs",
      universeRefs: [
        "u.math.ccss-m.hsg-srt-d-11"
      ],
      evidenceStatements: [
        "Selects the Law of Sines or Cosines from the supplied information, solves the triangle and reports lengths or angles in the context’s units.",
        "In a side-side-angle case, checks whether there are zero, one or two possible triangles and retains only solutions consistent with the angle sum and the context."
      ]
    },
    // graph_local_entry_point: Middle-grade data displays, ordering and summary measures belong to other graphs; this is a graph-local entry point.
    {
      id: "ccss-math.HSS.ID.A.1",
      title: "Display a quantitative distribution",
      description: "I can choose and build a display that preserves the values and pattern of a data set.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSS-ID.A.1"
        }
      ],
      prerequisites: [],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-id-a-1"
      ],
      evidenceStatements: [
        "Places all observations on a dot plot with a labeled numerical scale, preserving repeated values.",
        "Builds a histogram with stated nonoverlapping equal-width bins and correct frequencies.",
        "Constructs a box plot from a consistently defined five-number summary, using any supplied outlier convention and labeling the measured units."
      ],
      entryPoint: true
    },
    {
      id: "ccss-math.HSS.ID.A.3",
      title: "Interpret distribution differences and unusual values",
      description: "I can connect differences between two data patterns to their context and check the influence of an extreme value.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSS-ID.A.3"
        }
      ],
      prerequisites: [
        "ccss-math.HSS.ID.A.1"
      ],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-id-a-3"
      ],
      evidenceStatements: [
        "Uses the shapes, centers and spreads of two labeled distributions to make a contextual comparison supported by values or marked features.",
        "Examines the comparison with and without a specified outlier and identifies which summaries or conclusions are sensitive to it without silently discarding the observation."
      ]
    },
    {
      id: "ccss-math.HSS.ID.A.4",
      title: "Use a normal model when the data support it",
      description: "I can check whether a bell-shaped model is useful and estimate how much of a distribution lies in an interval.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSS-ID.A.4"
        }
      ],
      prerequisites: [
        "ccss-math.HSS.ID.A.1",
        "ccss-math.HSA.REI.B.3"
      ],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-id-a-4"
      ],
      evidenceStatements: [
        "Assesses a normal-model fit using a data display and stated context, recognizing conspicuous skew, multiple modes or extreme points that make the model questionable.",
        "Uses the data mean and standard deviation with a calculator, spreadsheet or normal table to estimate a requested population percentage and labels it as a model-based estimate."
      ]
    },
    // graph_local_entry_point: Middle-grade chance models and set-like sorting belong to other graphs; this is a graph-local entry point.
    {
      id: "ccss-math.HSS.CP.A.1",
      title: "Build events from a sample space",
      description: "I can organize possible outcomes into events that mean either, both, or neither.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSS-CP.A.1"
        }
      ],
      prerequisites: [],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-cp-a-1"
      ],
      evidenceStatements: [
        "Defines a sample space for a specified chance process and identifies an event as a subset using a stated outcome property.",
        "Represents a union, intersection or complement with listed outcomes, a tree or a marked set diagram, interpreting inclusive or correctly."
      ],
      entryPoint: true
    },
    {
      id: "ccss-math.HSS.ID.B.5",
      title: "Read frequencies in a two-way table",
      description: "I can compare two categories by tracking the whole group and the relevant subgroups.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSS-ID.B.5"
        }
      ],
      prerequisites: [
        "ccss-math.HSS.CP.A.1"
      ],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-id-b-5"
      ],
      evidenceStatements: [
        "Constructs a two-way frequency table with correct totals and computes joint and marginal relative frequencies using the whole-group denominator.",
        "Computes conditional relative frequencies using the named row or column subgroup and uses the comparison to describe a possible association in context."
      ]
    },
    {
      id: "ccss-math.HSS.ID.B.6a",
      title: "Choose a function for paired data",
      description: "I can turn paired measurements into a scatter plot and use its pattern to choose a useful model.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSS-ID.B.6"
        },
        {
          framework: "CCSS-Math",
          code: "HSS-ID.B.6a"
        }
      ],
      prerequisites: [
        "ccss-math.HSS.ID.A.1",
        "ccss-math.HSF.LE.A.2"
      ],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-id-b-6",
        "u.math.ccss-m.hss-id-b-6a"
      ],
      evidenceStatements: [
        "Plots paired quantitative observations on labeled axes and describes the direction, form and unusual points of their association.",
        "Selects or fits a context-appropriate linear, quadratic or exponential function and uses it to answer a question within a defensible input range."
      ]
    },
    {
      id: "ccss-math.HSS.ID.B.6b",
      title: "Check a model with its residuals",
      description: "I can inspect the gaps between observations and predictions to see what a model misses.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSS-ID.B.6"
        },
        {
          framework: "CCSS-Math",
          code: "HSS-ID.B.6b"
        }
      ],
      prerequisites: [
        "ccss-math.HSS.ID.B.6a"
      ],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-id-b-6",
        "u.math.ccss-m.hss-id-b-6b"
      ],
      evidenceStatements: [
        "Computes residuals as observed minus predicted values and plots them against the input or fitted value with a labeled zero reference.",
        "Distinguishes an evident residual pattern or extreme residual from roughly patternless scatter and connects that observation to a model limitation without treating small residuals as proof of causation."
      ]
    },
    {
      id: "ccss-math.HSS.ID.B.6c",
      title: "Fit a straight line to a linear association",
      description: "I can place a line that represents the overall trend of paired measurements.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSS-ID.B.6"
        },
        {
          framework: "CCSS-Math",
          code: "HSS-ID.B.6c"
        }
      ],
      prerequisites: [
        "ccss-math.HSS.ID.B.6a"
      ],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-id-b-6",
        "u.math.ccss-m.hss-id-b-6c"
      ],
      evidenceStatements: [
        "Fits a reasonable line by hand or obtains a least-squares line with technology for data whose scatter plot suggests a linear association.",
        "Checks the fitted line against the observations and uses it for a clearly labeled prediction, distinguishing interpolation from extrapolation."
      ]
    },
    {
      id: "ccss-math.HSS.ID.C.7",
      title: "Interpret a fitted line in the data’s units",
      description: "I can explain what a fitted line predicts about change and about an input of zero.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSS-ID.C.7"
        }
      ],
      prerequisites: [
        "ccss-math.HSS.ID.B.6c",
        "ccss-math.HSF.LE.B.5"
      ],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-id-c-7"
      ],
      evidenceStatements: [
        "Interprets a fitted slope as predicted output-unit change for one input unit, with the correct sign and both units.",
        "Interprets the intercept as the fitted output at input zero and identifies when that input lies outside the useful data range or context."
      ]
    },
    {
      id: "ccss-math.HSS.ID.C.8",
      title: "Calculate and interpret linear correlation",
      description: "I can use a correlation value together with a scatter plot to describe a linear relationship.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSS-ID.C.8"
        }
      ],
      prerequisites: [
        "ccss-math.HSS.ID.B.6c",
        "ccss-math.HSS.ID.A.3"
      ],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-id-c-8"
      ],
      evidenceStatements: [
        "Computes Pearson’s correlation coefficient with technology and interprets its sign and magnitude as direction and strength of linear association.",
        "Checks the scatter plot for influential points or nonlinear structure and recognizes that a value near zero need not mean no relationship."
      ]
    },
    {
      id: "ccss-math.HSS.IC.A.1",
      title: "Connect a random sample to a population question",
      description: "I can use a sample summary as an estimate while keeping the sampled group and target population distinct.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSS-IC.A.1"
        }
      ],
      prerequisites: [
        "ccss-math.HSS.ID.A.1"
      ],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-ic-a-1"
      ],
      evidenceStatements: [
        "Identifies the population, random sample, sample statistic and target population parameter in a described investigation.",
        "Uses variation among repeated random samples to explain or select why one estimate need not equal the population value, and identifies a selection problem in a nonrandom sample."
      ]
    },
    {
      id: "ccss-math.HSS.IC.A.2",
      title: "Compare an observed result with a chance model",
      description: "I can simulate what a model predicts and judge whether an observation would be surprising under it.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSS-IC.A.2"
        }
      ],
      prerequisites: [
        "ccss-math.HSS.CP.A.1",
        "ccss-math.HSS.IC.A.1"
      ],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-ic-a-2"
      ],
      evidenceStatements: [
        "Runs or interprets repeated simulations that match a stated chance model and trial design, recording the chosen outcome statistic.",
        "Compares the observed statistic with the simulated distribution using a supplied decision criterion and distinguishes evidence against a model from proof that a rare result is impossible."
      ]
    },
    {
      id: "ccss-math.HSS.IC.B.3",
      title: "Match a study design to its possible conclusions",
      description: "I can tell what sampling and treatment assignment allow an investigation to claim.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSS-IC.B.3"
        }
      ],
      prerequisites: [
        "ccss-math.HSS.IC.A.1"
      ],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-ic-b-3"
      ],
      evidenceStatements: [
        "Distinguishes a sample survey, observational investigation and randomized experiment from how data and treatments were obtained.",
        "Separates random sampling from random assignment and connects them to population generalization and treatment comparison respectively, noting limits imposed by the actual design."
      ]
    },
    {
      id: "ccss-math.HSS.ID.C.9",
      title: "Separate association from a causal claim",
      description: "I can identify what more would be needed before an observed pattern supports a cause-and-effect explanation.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSS-ID.C.9"
        }
      ],
      prerequisites: [
        "ccss-math.HSS.IC.B.3",
        "ccss-math.HSS.ID.B.6a"
      ],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-id-c-9"
      ],
      evidenceStatements: [
        "Identifies an association in supplied data and gives or selects a plausible confounding or reverse-direction explanation that the data alone do not rule out.",
        "Uses the described investigation design to distinguish an observational association from evidence from a well-conducted randomized treatment comparison, keeping the conclusion within that design."
      ]
    },
    // scope_conflict: Simulation-based margin-of-error remainder; the attested skill retains calculation of a survey estimate and interpretation of supplied uncertainty.
    {
      id: "ccss-math.HSS.IC.B.4.simulation",
      title: "Build a margin of error from repeated sampling",
      description: "I can use simulated sampling variation to place an uncertainty range around a survey estimate.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSS-IC.B.4"
        }
      ],
      prerequisites: [
        "ccss-math.HSS.IC.A.2",
        "ccss-math.HSS.IC.B.3"
      ],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-ic-b-4"
      ],
      evidenceStatements: [
        "For a stated population model, generates or interprets equal-size random samples and records sample means or proportions together with their errors relative to the model parameter.",
        "Under a supplied sampling model, finds an absolute-error cutoff that contains the stated share of simulated errors, constructs a symmetric range around the observed estimate and explains what repeated-sample coverage the model predicts."
      ]
    },
    {
      id: "ccss-math.HSS.IC.B.5",
      title: "Judge a treatment difference with randomization",
      description: "I can compare a treatment result with differences that random assignment alone could produce.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSS-IC.B.5"
        }
      ],
      prerequisites: [
        "ccss-math.HSS.IC.B.3",
        "ccss-math.HSS.IC.A.2"
      ],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-ic-b-5"
      ],
      evidenceStatements: [
        "Computes the observed group difference from a randomized experiment and simulates the no-treatment-effect model by reassigning labels while preserving group sizes.",
        "Locates the observed difference in the simulated reference distribution, uses a stated one- or two-sided criterion and distinguishes statistical evidence from a claim about practical importance."
      ]
    },
    {
      id: "ccss-math.HSS.IC.B.6",
      title: "Evaluate a report’s statistical claims",
      description: "I can trace a data-based claim back to the collection method, numerical evidence, and uncertainty.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSS-IC.B.6"
        }
      ],
      prerequisites: [
        "ccss-math.HSS.IC.B.3",
        "ccss-math.HSS.IC.B.4.simulation",
        "ccss-math.HSS.ID.C.9"
      ],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-ic-b-6"
      ],
      evidenceStatements: [
        "Checks a supplied report’s population, selection method, summary or display and uncertainty information against its stated conclusion.",
        "Identifies a specific unsupported generalization, causal claim or numerical presentation and proposes a narrower conclusion supported by the available data, using marked evidence, text or AAC."
      ]
    },
    {
      id: "ccss-math.HSS.CP.A.2",
      title: "Test independence with a joint probability",
      description: "I can check whether two events occur together as often as an independence model predicts.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSS-CP.A.2"
        }
      ],
      prerequisites: [
        "ccss-math.HSS.CP.A.1"
      ],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-cp-a-2"
      ],
      evidenceStatements: [
        "Compares a supplied joint probability with the product of the two marginal probabilities and uses equality to determine independence in the stated model.",
        "Distinguishes independence from mutual exclusivity, including an example with two positive-probability disjoint events that cannot be independent."
      ]
    },
    {
      id: "ccss-math.HSS.CP.A.3",
      title: "Understand probability after a condition is known",
      description: "I can revise the relevant group when new information narrows the possible outcomes.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSS-CP.A.3"
        }
      ],
      prerequisites: [
        "ccss-math.HSS.CP.A.2"
      ],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-cp-a-3"
      ],
      evidenceStatements: [
        "Derives or interprets P(A given B) as P(A and B)/P(B) for P(B) greater than zero using a marked sample-space representation.",
        "Where the conditioning probabilities are positive, checks whether conditioning changes either event’s chance and connects unchanged probabilities to independence."
      ]
    },
    {
      id: "ccss-math.HSS.CP.A.4",
      title: "Use a table to investigate conditional chances",
      description: "I can use category counts to compare the chance of an event inside different groups.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSS-CP.A.4"
        }
      ],
      prerequisites: [
        "ccss-math.HSS.CP.A.3",
        "ccss-math.HSS.ID.B.5"
      ],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-cp-a-4"
      ],
      evidenceStatements: [
        "Constructs or interprets a two-way count table and obtains conditional probabilities from the correct subgroup totals.",
        "Compares conditional and marginal probabilities to assess independence in a table-defined model, describing population probabilities as estimates when the table comes from a sample."
      ]
    },
    {
      id: "ccss-math.HSS.CP.A.5",
      title: "Explain how a condition changes a chance",
      description: "I can describe which group a probability refers to and whether extra information changes the chance.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSS-CP.A.5"
        }
      ],
      prerequisites: [
        "ccss-math.HSS.CP.A.4"
      ],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-cp-a-5"
      ],
      evidenceStatements: [
        "Matches everyday conditional statements to their correct reference groups and distinguishes A given B from B given A using a concrete table or diagram.",
        "Constructs or selects a plain-language, signed or AAC-supported explanation of independence as unchanged chance under the stated condition, supported by the model’s probabilities."
      ]
    },
    {
      id: "ccss-math.HSS.CP.B.6",
      title: "Calculate a chance within a restricted group",
      description: "I can focus on the outcomes that meet a condition and find how many also meet the question.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSS-CP.B.6"
        }
      ],
      prerequisites: [
        "ccss-math.HSS.CP.A.3"
      ],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-cp-b-6"
      ],
      evidenceStatements: [
        "In a finite equally likely model, restricts attention to the given event and forms the fraction of its outcomes that also satisfy the target event.",
        "Interprets the conditional result in context and, when outcomes have supplied unequal weights, uses probability totals instead of assuming equal counts."
      ]
    },
    {
      id: "ccss-math.HSS.CP.B.7",
      title: "Count overlapping events only once",
      description: "I can find the chance that at least one of two events happens without double-counting their overlap.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSS-CP.B.7"
        }
      ],
      prerequisites: [
        "ccss-math.HSS.CP.A.1"
      ],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-cp-b-7"
      ],
      evidenceStatements: [
        "Obtains the probability of an inclusive union by adding the two event probabilities and subtracting their intersection.",
        "Connects each term to a marked diagram or context and checks the disjoint-event and overlapping-event cases."
      ]
    },
    {
      id: "ccss-math.HSS.CP.B.8",
      title: "Combine chances when the second depends on the first",
      description: "I can calculate a joint chance without assuming that the two events are independent.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSS-CP.B.8"
        }
      ],
      prerequisites: [
        "ccss-math.HSS.CP.A.3"
      ],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-cp-b-8"
      ],
      evidenceStatements: [
        "Uses P(A) times P(B given A) or the reverse-order conditional product to obtain a joint probability in a stated finite model.",
        "Checks both orders against a tree or table and uses a without-replacement example to show why the second probability can change."
      ]
    },
    {
      id: "ccss-math.HSS.CP.B.9",
      title: "Count outcomes before finding a probability",
      description: "I can decide whether order matters and use that decision to count a compound event.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSS-CP.B.9"
        }
      ],
      prerequisites: [
        "ccss-math.HSS.CP.B.8"
      ],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-cp-b-9"
      ],
      evidenceStatements: [
        "Selects permutations or combinations for a described selection process and counts favorable and total outcomes consistently.",
        "Forms a probability for an event in the specified equally likely model and checks that ordered and unordered counts have not been mixed."
      ]
    },
    {
      id: "ccss-math.HSS.MD.A.1",
      title: "Turn chance outcomes into a numerical variable",
      description: "I can assign a number to each possible outcome and display the chance of each resulting value.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSS-MD.A.1"
        }
      ],
      prerequisites: [
        "ccss-math.HSS.CP.A.1"
      ],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-md-a-1"
      ],
      evidenceStatements: [
        "Defines a discrete random variable on a finite sample space and groups all outcomes that produce the same value.",
        "Builds and graphs its probability distribution, checking that probabilities are nonnegative and sum to one."
      ]
    },
    {
      id: "ccss-math.HSS.MD.A.2",
      title: "Interpret an expected value",
      description: "I can find the probability-weighted average of a chance outcome and describe what that average means.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSS-MD.A.2"
        }
      ],
      prerequisites: [
        "ccss-math.HSS.MD.A.1"
      ],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-md-a-2"
      ],
      evidenceStatements: [
        "Calculates the sum of each random-variable value times its probability from a valid finite distribution.",
        "Interprets the result as a long-run average over comparable repetitions, distinguishing it from a guaranteed result or a value that must be possible in a single trial."
      ]
    },
    {
      id: "ccss-math.HSS.MD.A.3",
      title: "Build a theoretical distribution",
      description: "I can work from a specified chance process to calculate its possible numerical outcomes and average.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSS-MD.A.3"
        }
      ],
      prerequisites: [
        "ccss-math.HSS.MD.A.2",
        "ccss-math.HSS.CP.B.9"
      ],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-md-a-3"
      ],
      evidenceStatements: [
        "Derives a random-variable distribution from an explicit chance model using enumeration, a tree or counting methods, retaining any given dependence assumptions.",
        "Checks the probability total and calculates the expected value, explaining it through a weighted table, selected reasons or AAC."
      ]
    },
    {
      id: "ccss-math.HSS.MD.A.4",
      title: "Estimate a distribution from observed frequencies",
      description: "I can use recorded outcomes to estimate the chance and average value of future comparable outcomes.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSS-MD.A.4"
        }
      ],
      prerequisites: [
        "ccss-math.HSS.MD.A.2",
        "ccss-math.HSS.ID.B.5"
      ],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-md-a-4"
      ],
      evidenceStatements: [
        "Converts supplied observed frequencies into empirical probabilities for a defined random variable and checks the total.",
        "Calculates the empirical expected value and distinguishes it from a known population value, stating the assumption that future cases are comparable to the recorded cases."
      ]
    },
    {
      id: "ccss-math.HSS.MD.B.5a",
      title: "Calculate a game’s expected net payoff",
      description: "I can account for every possible score and any entry cost before judging a chance game’s average payoff.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSS-MD.B.5"
        },
        {
          framework: "CCSS-Math",
          code: "HSS-MD.B.5a"
        }
      ],
      prerequisites: [
        "ccss-math.HSS.MD.A.3",
        "ccss-math.HSS.MD.A.4"
      ],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-md-b-5",
        "u.math.ccss-m.hss-md-b-5a"
      ],
      evidenceStatements: [
        "Builds a probability-payoff table for a fictional points game, subtracts any fixed entry cost and calculates the expected net payoff.",
        "Interprets the sign and size of the expected payoff over repeated play while distinguishing that average from an individual outcome."
      ]
    },
    {
      id: "ccss-math.HSS.MD.B.5b",
      title: "Compare strategies by expected payoff",
      description: "I can compare the average outcomes of two strategies under the same stated assumptions.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSS-MD.B.5"
        },
        {
          framework: "CCSS-Math",
          code: "HSS-MD.B.5b"
        }
      ],
      prerequisites: [
        "ccss-math.HSS.MD.B.5a"
      ],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-md-b-5",
        "u.math.ccss-m.hss-md-b-5b"
      ],
      evidenceStatements: [
        "Calculates expected payoffs for two strategies using the supplied event probabilities and costs and identifies which better meets a stated average-payoff objective.",
        "Checks how a changed probability or cost can alter the comparison and recognizes that equal expected values can hide different spreads or downside outcomes."
      ]
    },
    {
      id: "ccss-math.HSS.MD.B.6",
      title: "Design an equal-chance decision method",
      description: "I can check whether a random selection procedure gives each eligible option the intended chance.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSS-MD.B.6"
        }
      ],
      prerequisites: [
        "ccss-math.HSS.CP.A.1",
        "ccss-math.HSS.CP.B.9"
      ],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-md-b-6"
      ],
      evidenceStatements: [
        "Designs a lottery, random-number assignment or equivalent procedure with a specified fairness criterion and computes each option’s chance from the model.",
        "Detects and repairs an unequal assignment, such as unequal numbers of equally likely labels, and separates theoretical fairness from variation in a short run of trials."
      ]
    },
    {
      id: "ccss-math.HSS.MD.B.7",
      title: "Use probability to evaluate a decision rule",
      description: "I can compare a decision rule’s likely successes and mistakes before choosing it for a stated purpose.",
      subject: "math",
      gradeBand: "9",
      frameworkRefs: [
        {
          framework: "CCSS-Math",
          code: "HSS-MD.B.7"
        }
      ],
      prerequisites: [
        "ccss-math.HSS.MD.B.5b",
        "ccss-math.HSS.CP.A.5"
      ],
      subDomain: "statistics-probability-hs",
      universeRefs: [
        "u.math.ccss-m.hss-md-b-7"
      ],
      evidenceStatements: [
        "Uses supplied conditional probabilities and base rates in a product-inspection or similar model to obtain the expected proportions of correct and incorrect decisions.",
        "Compares alternative rules against a stated objective, supports the choice with the calculated consequences and identifies the assumptions on which the conclusion depends."
      ]
    },
    {
      id: "aivo.math.11.estimate-limits",
      title: "Read what nearby values approach",
      description: "I can tell whether the two sides of a graph are heading to the same height.",
      subject: "math",
      gradeBand: "11",
      frameworkRefs: [],
      prerequisites: [
        "ccss-math.HSF.IF.B.6"
      ],
      subDomain: "calculus",
      universeRefs: [
        "u.math.aivo.calculus.11.estimate-limits"
      ],
      evidenceStatements: [
        "Estimates a finite two-sided limit from a table or labeled graph features and distinguishes nearby outputs from the value at the target input.",
        "Uses data from the left and right to estimate the two one-sided limits and decides whether a finite two-sided limit exists, marking the supporting values or linking reasons."
      ]
    },
    {
      id: "aivo.math.11.classify-discontinuities",
      title: "Diagnose a break in a graph",
      description: "I can read a break in a curve and tell what would have to change to join the pieces.",
      subject: "math",
      gradeBand: "11",
      frameworkRefs: [],
      prerequisites: [
        "aivo.math.11.estimate-limits",
        "ccss-math.HSF.IF.C.7d"
      ],
      subDomain: "calculus",
      universeRefs: [
        "u.math.aivo.calculus.11.classify-discontinuities"
      ],
      evidenceStatements: [
        "Checks continuity at a marked interior input by comparing the function value and the shared approach, identifying a removable break when a single point repair suffices.",
        "Uses graph features to distinguish removable, jump and infinite discontinuities and marks a different diagnostic feature for each kind."
      ]
    },
    {
      id: "aivo.math.11.derivative-as-limit",
      title: "Find a rate at one input",
      description: "I can shrink the gap between two inputs and use the resulting slopes to estimate the slope at one point.",
      subject: "math",
      gradeBand: "11",
      frameworkRefs: [],
      prerequisites: [
        "aivo.math.11.estimate-limits",
        "ccss-math.HSF.IF.B.6"
      ],
      subDomain: "calculus",
      universeRefs: [
        "u.math.aivo.calculus.11.derivative-as-limit"
      ],
      evidenceStatements: [
        "Computes secant slopes for two or more smaller nonzero steps toward a target input and estimates a shared instantaneous rate, with units when supplied.",
        "Simplifies a polynomial difference quotient for nonzero steps, finds its limit as the step tends to zero and interprets the resulting point rate."
      ]
    },
    {
      id: "aivo.math.11.basic-derivative-rules",
      title: "Differentiate one term at a time",
      description: "I can find the slope rule of a polynomial or a sine-and-cosine sum by working with its terms.",
      subject: "math",
      gradeBand: "11",
      frameworkRefs: [],
      prerequisites: [
        "aivo.math.11.derivative-as-limit",
        "ccss-math.HSF.TF.A.2"
      ],
      subDomain: "calculus",
      universeRefs: [
        "u.math.aivo.calculus.11.basic-derivative-rules"
      ],
      evidenceStatements: [
        "Differentiates a polynomial term by term using its coefficients and powers, including a constant term, and evaluates the derivative if a point is supplied.",
        "Differentiates a sum or constant multiple of sine and cosine with input in radians and checks the resulting slope at a given input or against a supplied sign claim."
      ]
    },
    {
      id: "aivo.math.11.product-quotient-chain",
      title: "Differentiate linked function rules",
      description: "I can choose a derivative rule by looking at how the parts of a formula fit together.",
      subject: "math",
      gradeBand: "11",
      frameworkRefs: [],
      prerequisites: [
        "aivo.math.11.basic-derivative-rules",
        "ccss-math.HSF.BF.A.1c"
      ],
      subDomain: "calculus",
      universeRefs: [
        "u.math.aivo.calculus.11.product-quotient-chain"
      ],
      evidenceStatements: [
        "Differentiates a product and a quotient using the original factors and their derivatives, preserving the quotient's allowed inputs.",
        "Identifies the layers of a composite function and multiplies their derivative factors in order, combining the chain rule with another rule when needed."
      ]
    },
    {
      id: "aivo.math.11.tangent-line-equation",
      title: "Build a tangent line",
      description: "I can pin a straight line to a point on a curve and give it the curve's slope there.",
      subject: "math",
      gradeBand: "11",
      frameworkRefs: [],
      prerequisites: [
        "aivo.math.11.derivative-as-limit",
        "aivo.math.11.basic-derivative-rules"
      ],
      subDomain: "calculus",
      universeRefs: [
        "u.math.aivo.calculus.11.tangent-line-equation"
      ],
      evidenceStatements: [
        "Finds or reads the curve's value and derivative at a named input, then constructs a tangent-line equation using that point and slope.",
        "Checks that a proposed line passes through the named point and has the local derivative as its slope, repairing either error and checking any prediction requested."
      ]
    },
    {
      id: "aivo.math.11.describe-distributions",
      title: "Read a data display as a whole",
      description: "I can back up a claim about what is typical or unusual by tracing the pattern in a graph.",
      subject: "math",
      gradeBand: "11",
      frameworkRefs: [],
      prerequisites: [
        "ccss-math.HSS.ID.A.1"
      ],
      subDomain: "ap-statistics",
      universeRefs: [
        "u.math.aivo.ap-statistics.11.describe-distributions"
      ],
      evidenceStatements: [
        "Uses a dot plot or histogram to support a description of shape, a typical value and spread, identifying an isolated value or explaining why the display cannot resolve one.",
        "Reads center, middle-half spread and any flagged points from a box plot, distinguishing what the plot shows from hidden features such as the number of peaks."
      ]
    },
    {
      id: "aivo.math.11.compare-with-boxplots",
      title: "Compare groups from aligned box plots",
      description: "I can use the middle halves of two box plots to decide which group tends higher and which group varies more.",
      subject: "math",
      gradeBand: "11",
      frameworkRefs: [],
      prerequisites: [
        "aivo.math.11.describe-distributions",
        "ccss-math.HSS.ID.A.3"
      ],
      subDomain: "ap-statistics",
      universeRefs: [
        "u.math.aivo.ap-statistics.11.compare-with-boxplots"
      ],
      evidenceStatements: [
        "Uses two aligned box plots or their labeled coordinates to compare medians and compute both interquartile ranges in the measured units.",
        "Uses box locations and overlap to check a contextual claim about two groups, separating a difference in summaries from a claim about every observation."
      ]
    },
    {
      id: "aivo.math.11.conditional-probability",
      title: "Choose the group a chance is based on",
      description: "I can trace the group named in a probability question and show how reversing that condition changes the calculation.",
      subject: "math",
      gradeBand: "11",
      frameworkRefs: [],
      prerequisites: [
        "ccss-math.HSS.CP.B.6",
        "ccss-math.HSS.CP.A.4"
      ],
      subDomain: "ap-statistics",
      universeRefs: [
        "u.math.aivo.ap-statistics.11.conditional-probability"
      ],
      evidenceStatements: [
        "Calculates and labels both directions of a conditional probability from a two-way table, using the appropriate total for each condition.",
        "Follows or builds branches of a probability tree to find a joint chance, then adds the relevant paths and uses their total to reverse a condition."
      ]
    },
    {
      id: "aivo.math.11.design-random-samples",
      title: "Build a fair selection or assignment plan",
      description: "I can set up a fair draw for a survey or experiment and show what that draw lets me claim.",
      subject: "math",
      gradeBand: "11",
      frameworkRefs: [],
      prerequisites: [
        "ccss-math.HSS.IC.B.3"
      ],
      subDomain: "ap-statistics",
      universeRefs: [
        "u.math.aivo.ap-statistics.11.design-random-samples"
      ],
      evidenceStatements: [
        "Designs a simple random sample from a defined list without replacement and identifies a selection or response problem that random drawing would or would not address.",
        "Designs a randomized experiment with units, treatments, assignment and an outcome, then shows how chance assignment tends to balance prior differences without making the units representative."
      ]
    },
    {
      id: "aivo.math.11.discrete-random-variables",
      title: "Find a chance model’s typical result and spread",
      description: "I can use the chances of possible outcomes to predict a long-run average and describe how far results tend to vary.",
      subject: "math",
      gradeBand: "11",
      frameworkRefs: [],
      prerequisites: [
        "ccss-math.HSS.MD.A.2"
      ],
      subDomain: "ap-statistics",
      universeRefs: [
        "u.math.aivo.ap-statistics.11.discrete-random-variables"
      ],
      evidenceStatements: [
        "Uses a finite probability table to compute a probability-weighted mean and link it to the long-run average in the stated units.",
        "Computes standard deviation from weighted squared distances or an equivalent method and interprets it as a measure of spread around the model mean."
      ]
    },
    {
      id: "aivo.math.11.fit-regression-line",
      title: "Fit and explain a least-squares model",
      description: "I can fit a trend line from paired records and show what its numbers tell me about the measured relationship.",
      subject: "math",
      gradeBand: "11",
      frameworkRefs: [],
      prerequisites: [
        "ccss-math.HSS.ID.B.6c",
        "ccss-math.HSS.ID.C.7",
        "ccss-math.HSS.ID.C.8"
      ],
      subDomain: "ap-statistics",
      universeRefs: [
        "u.math.aivo.ap-statistics.11.fit-regression-line"
      ],
      evidenceStatements: [
        "Uses technology on a set of paired measurements to fit a least-squares equation, interprets its slope and fitted intercept in units, and explains whether input zero is useful in context.",
        "Uses technology to compare Pearson correlations with and without a flagged observation, describes how the point changes the linear pattern, and distinguishes sensitivity from a reason to discard data."
      ]
    },
    {
      id: "aivo.math.12.first-derivative-test",
      title: "Find turns from slope signs",
      description: "I can follow the signs of a slope rule to find where a curve turns or keeps going.",
      subject: "math",
      gradeBand: "12",
      frameworkRefs: [],
      prerequisites: [
        "aivo.math.11.basic-derivative-rules",
        "aivo.math.11.classify-discontinuities"
      ],
      subDomain: "calculus",
      universeRefs: [
        "u.math.aivo.calculus.12.first-derivative-test"
      ],
      evidenceStatements: [
        "Finds interior domain points where the derivative is zero or fails to exist and checks derivative signs in the intervals they separate.",
        "Classifies specified critical points of a continuous function using the signs on both sides and recognizes that a stationary point need not be a local extremum."
      ]
    },
    {
      id: "aivo.math.12.motion-derivatives",
      title: "Read direction and acceleration",
      description: "I can turn a position rule into separate rules for how I am moving and how that motion changes.",
      subject: "math",
      gradeBand: "12",
      frameworkRefs: [],
      prerequisites: [
        "aivo.math.11.basic-derivative-rules",
        "aivo.math.11.derivative-as-limit"
      ],
      subDomain: "calculus",
      universeRefs: [
        "u.math.aivo.calculus.12.motion-derivatives"
      ],
      evidenceStatements: [
        "Differentiates a position function once and twice, evaluating velocity and acceleration with correct units at a specified time.",
        "Uses the signs of velocity and acceleration at a time when velocity is nonzero to identify motion direction and whether speed is increasing or decreasing."
      ]
    },
    {
      id: "aivo.math.12.riemann-sum-estimates",
      title: "Estimate area with rectangle strips",
      description: "I can make several area estimates by moving the height marker within each rectangle strip.",
      subject: "math",
      gradeBand: "12",
      frameworkRefs: [],
      prerequisites: [
        "aivo.math.11.estimate-limits"
      ],
      subDomain: "calculus",
      universeRefs: [
        "u.math.aivo.calculus.12.riemann-sum-estimates"
      ],
      evidenceStatements: [
        "Computes left, right and midpoint rectangle sums from a rule or table over a supplied partition, using the stated widths and the correct height samples.",
        "Uses rectangle estimates for a nonnegative monotone function to bracket its area and compares the brackets or estimates when sample points or strip widths change."
      ]
    },
    {
      id: "aivo.math.12.write-antiderivatives",
      title: "Undo a slope rule",
      description: "I can recover a family of curves that all have the same slope rule.",
      subject: "math",
      gradeBand: "12",
      frameworkRefs: [],
      prerequisites: [
        "aivo.math.11.basic-derivative-rules"
      ],
      subDomain: "calculus",
      universeRefs: [
        "u.math.aivo.calculus.12.write-antiderivatives"
      ],
      evidenceStatements: [
        "Builds the general antiderivative of a polynomial, including an arbitrary constant, and checks the result by differentiation.",
        "Builds the general antiderivative for a sine-and-cosine sum in radians, then differentiates to check or uses a given value to choose its constant."
      ]
    },
    {
      id: "aivo.math.12.evaluate-definite-integrals",
      title: "Compute net accumulation over an interval",
      description: "I can use two values of an antiderivative to find what builds up across an interval.",
      subject: "math",
      gradeBand: "12",
      frameworkRefs: [],
      prerequisites: [
        "aivo.math.12.write-antiderivatives",
        "aivo.math.12.riemann-sum-estimates"
      ],
      subDomain: "calculus",
      universeRefs: [
        "u.math.aivo.calculus.12.evaluate-definite-integrals"
      ],
      evidenceStatements: [
        "Evaluates a polynomial's definite integral using an antiderivative and correctly ordered endpoint substitution.",
        "Interprets a polynomial rate's definite integral as a signed net change with units and distinguishes it from total magnitude when the rate reverses sign."
      ]
    },
    {
      id: "aivo.math.12.solve-optimization",
      title: "Choose the best feasible design",
      description: "I can turn a design choice into a function and check where it gives the best allowed result.",
      subject: "math",
      gradeBand: "12",
      frameworkRefs: [],
      prerequisites: [
        "aivo.math.12.first-derivative-test",
        "ccss-math.HSF.BF.A.1a"
      ],
      subDomain: "calculus",
      universeRefs: [
        "u.math.aivo.calculus.12.solve-optimization"
      ],
      evidenceStatements: [
        "Uses a stated constraint to express a design goal with one variable, gives the feasible domain and uses the derivative to locate possible interior optima.",
        "Uses the derivative and any included endpoints to compare feasible candidates, identifies a global optimum and states the result in context with units."
      ]
    },
    {
      id: "aivo.math.12.sampling-distributions-clt",
      title: "Predict what repeated samples would show",
      description: "I can tell how averages or shares would vary across fresh samples and decide when a bell-shaped model is useful.",
      subject: "math",
      gradeBand: "12",
      frameworkRefs: [],
      prerequisites: [
        "aivo.math.11.design-random-samples",
        "aivo.math.11.discrete-random-variables",
        "ccss-math.HSS.ID.A.4"
      ],
      subDomain: "ap-statistics",
      universeRefs: [
        "u.math.aivo.ap-statistics.12.sampling-distributions-clt"
      ],
      evidenceStatements: [
        "For repeated samples, checks independence within each sample, finds the center and standard error of a sample mean, and uses a normal approximation when justified.",
        "For repeated samples, checks independence within each sample and expected success and failure counts, finds the center and standard error of a sample proportion, and uses a normal approximation when justified."
      ]
    },
    {
      id: "aivo.math.12.construct-confidence-intervals",
      title: "Put an uncertainty range around an estimate",
      description: "I can give a plausible range for a population value and show how the sample supports it.",
      subject: "math",
      gradeBand: "12",
      frameworkRefs: [],
      prerequisites: [
        "aivo.math.12.sampling-distributions-clt"
      ],
      subDomain: "ap-statistics",
      universeRefs: [
        "u.math.aivo.ap-statistics.12.construct-confidence-intervals"
      ],
      evidenceStatements: [
        "Checks design and count conditions for a one-proportion z interval, computes its endpoints, and interprets the interval for the population proportion.",
        "Checks design and shape or size conditions for a one-mean t interval, computes its endpoints, and interprets the interval for the population mean."
      ]
    },
    {
      id: "aivo.math.12.run-significance-tests",
      title: "Check a population claim against sample evidence",
      description: "I can judge whether a sample result would be hard to get by chance if the starting claim held.",
      subject: "math",
      gradeBand: "12",
      frameworkRefs: [],
      prerequisites: [
        "aivo.math.12.sampling-distributions-clt",
        "ccss-math.HSS.IC.A.2"
      ],
      subDomain: "ap-statistics",
      universeRefs: [
        "u.math.aivo.ap-statistics.12.run-significance-tests"
      ],
      evidenceStatements: [
        "Sets up and carries out a one-proportion z test from counts, checking conditions under the null and connecting the p-value to the chosen decision rule and context.",
        "Sets up and carries out a one-mean t test from sample summaries, checking design and shape or size, and gives the p-value and a contextual decision."
      ]
    },
    {
      id: "aivo.math.12.errors-and-power",
      title: "Track wrong decisions and chances to detect a change",
      description: "I can match each test mistake to what is really true and decide how a change in the test plan affects what it can detect.",
      subject: "math",
      gradeBand: "12",
      frameworkRefs: [],
      prerequisites: [
        "aivo.math.12.run-significance-tests"
      ],
      subDomain: "ap-statistics",
      universeRefs: [
        "u.math.aivo.ap-statistics.12.errors-and-power"
      ],
      evidenceStatements: [
        "Maps rejecting or not rejecting a null claim against the two possible states of that claim, and identifies both test errors in the given setting.",
        "Compares the power of test plans at a stated alternative by reasoning about sample size or significance level while holding other design features fixed."
      ]
    },
    {
      id: "aivo.math.12.two-sample-inference",
      title: "Estimate or test a gap between independent groups",
      description: "I can use separate samples to check how much two groups might differ while allowing for chance variation.",
      subject: "math",
      gradeBand: "12",
      frameworkRefs: [],
      prerequisites: [
        "aivo.math.12.construct-confidence-intervals",
        "aivo.math.12.run-significance-tests"
      ],
      subDomain: "ap-statistics",
      universeRefs: [
        "u.math.aivo.ap-statistics.12.two-sample-inference"
      ],
      evidenceStatements: [
        "Checks conditions and uses a two-proportion interval or test to compare two independent groups, reporting the group order and a conclusion about the population proportions.",
        "Checks conditions and uses a two-mean interval or test with independent samples, reporting the group order and a conclusion about the population means."
      ]
    },
    {
      id: "aivo.math.12.chi-square-association",
      title: "Test for a link between two categories",
      description: "I can compare the counts in a table with what I would expect if the two labels were unrelated.",
      subject: "math",
      gradeBand: "12",
      frameworkRefs: [],
      prerequisites: [
        "aivo.math.11.conditional-probability",
        "aivo.math.12.run-significance-tests"
      ],
      subDomain: "ap-statistics",
      universeRefs: [
        "u.math.aivo.ap-statistics.12.chi-square-association"
      ],
      evidenceStatements: [
        "Uses marginal totals to find expected counts under independence and checks whether the sampling design and expected counts support a chi-square test.",
        "Uses a two-way count table to compute a chi-square statistic and p-value with the correct degrees of freedom, and states whether the data support association in context."
      ]
    },
  ],
};
