export const STUDENT_BANDS = ["preschool", "early-primary", "elementary", "middle", "high-school"] as const;
export type StudentBand = typeof STUDENT_BANDS[number];

export interface ReferenceAsset {
  key: string;
  band: StudentBand | null;
  use: string;
  path: string;
  width: number;
  height: number;
  alt: string;
  sha256: string;
}

// Student metadata and hashes: reference/asset-manifest.csv in the approved handoff.
// SVG dimensions and descriptions: the source viewBox and accessible label.
export const FAMILY_ASSETS = [
  {
    "key": "preschool-640",
    "band": "preschool",
    "use": "Homepage stage selector",
    "path": "/assets/family/preschool-640.webp",
    "width": 640,
    "height": 427,
    "alt": "A preschooler sorting large wooden shapes at a low table.",
    "sha256": "eb150f7e620abf911310b72feb94de43230f24df737282e28b49b19967da4a7a"
  },
  {
    "key": "preschool-1000",
    "band": "preschool",
    "use": "Homepage stage selector",
    "path": "/assets/family/preschool-1000.webp",
    "width": 1000,
    "height": 667,
    "alt": "A preschooler sorting large wooden shapes at a low table.",
    "sha256": "4690389cd5f3bc8d9a2647442f4b2036e2adfb5bab89f1f67a512131cb95369c"
  },
  {
    "key": "preschool-1440",
    "band": "preschool",
    "use": "Homepage stage selector",
    "path": "/assets/family/preschool-1440.webp",
    "width": 1440,
    "height": 960,
    "alt": "A preschooler sorting large wooden shapes at a low table.",
    "sha256": "8975ac5001b327c3baa2068f63470393694b2bce68c03724d30fa66a690bcb0e"
  },
  {
    "key": "early-primary-640",
    "band": "early-primary",
    "use": "Homepage stage selector and Discovery section",
    "path": "/assets/family/early-primary-640.webp",
    "width": 640,
    "height": 427,
    "alt": "A young reader with blue glasses exploring an illustrated bird book.",
    "sha256": "771e3b6ad25a15d92dcee1ad000977a1f2fef6dbde340a456a58e59745d081f4"
  },
  {
    "key": "early-primary-1000",
    "band": "early-primary",
    "use": "Homepage stage selector and Discovery section",
    "path": "/assets/family/early-primary-1000.webp",
    "width": 1000,
    "height": 667,
    "alt": "A young reader with blue glasses exploring an illustrated bird book.",
    "sha256": "a7604a49ed9c498ead4289c5379195ade848f59b74f8728a9337e7327dcaf9a6"
  },
  {
    "key": "early-primary-1440",
    "band": "early-primary",
    "use": "Homepage stage selector and Discovery section",
    "path": "/assets/family/early-primary-1440.webp",
    "width": 1440,
    "height": 960,
    "alt": "A young reader with blue glasses exploring an illustrated bird book.",
    "sha256": "39de9784c1bf6ff6e1409e6e8ff7756313569d5f578d40066c1a1a854d8f1e9d"
  },
  {
    "key": "elementary-640",
    "band": "elementary",
    "use": "Homepage hero and stage selector",
    "path": "/assets/family/elementary-640.webp",
    "width": 640,
    "height": 427,
    "alt": "An elementary student writing in a notebook beside a tablet.",
    "sha256": "0881d64f6dc306cea1ce9baa07f043a3132e4a03d8dd6e44a09e37b48d702dd4"
  },
  {
    "key": "elementary-1000",
    "band": "elementary",
    "use": "Homepage hero and stage selector",
    "path": "/assets/family/elementary-1000.webp",
    "width": 1000,
    "height": 667,
    "alt": "An elementary student writing in a notebook beside a tablet.",
    "sha256": "cb47224ddabf58ded3e062dd4eec355c0e9cf842f322548032e767f5e8aa87c1"
  },
  {
    "key": "elementary-1440",
    "band": "elementary",
    "use": "Homepage hero and stage selector",
    "path": "/assets/family/elementary-1440.webp",
    "width": 1440,
    "height": 960,
    "alt": "An elementary student writing in a notebook beside a tablet.",
    "sha256": "e136fdf23f30faff8ba78f6f2017a2124a99af6cf6f835b7acb8c56daaf30455"
  },
  {
    "key": "middle-640",
    "band": "middle",
    "use": "Homepage stage selector and care-team section",
    "path": "/assets/family/middle-640.webp",
    "width": 640,
    "height": 427,
    "alt": "A middle-school student comparing colored tiles on a desk.",
    "sha256": "21e5f95ab43a16ce56a8eacae8e2ac5004df1f9f97506e3c13c55bbb939b3963"
  },
  {
    "key": "middle-1000",
    "band": "middle",
    "use": "Homepage stage selector and care-team section",
    "path": "/assets/family/middle-1000.webp",
    "width": 1000,
    "height": 667,
    "alt": "A middle-school student comparing colored tiles on a desk.",
    "sha256": "da893a028362a4a7d0c7f11e23ef49709122bde322535732715eb9db5b6f06e4"
  },
  {
    "key": "middle-1440",
    "band": "middle",
    "use": "Homepage stage selector and care-team section",
    "path": "/assets/family/middle-1440.webp",
    "width": 1440,
    "height": 960,
    "alt": "A middle-school student comparing colored tiles on a desk.",
    "sha256": "24b60eed8fb2b7fa8186446086af8376fedc1f1ab4aa3794ece7867d64636f7f"
  },
  {
    "key": "high-school-640",
    "band": "high-school",
    "use": "Homepage stage selector and educator hero",
    "path": "/assets/family/high-school-640.webp",
    "width": 640,
    "height": 427,
    "alt": "A high-school student studying a wooden bridge model.",
    "sha256": "1832cbb992513928af701cafe1127ce2fe209059e819a2dcccf4cfdc0758abaf"
  },
  {
    "key": "high-school-1000",
    "band": "high-school",
    "use": "Homepage stage selector and educator hero",
    "path": "/assets/family/high-school-1000.webp",
    "width": 1000,
    "height": 667,
    "alt": "A high-school student studying a wooden bridge model.",
    "sha256": "8a6b8c6e3fcc761ecd1a36bd15b133d9d690200d370c8e0d2ba19ab7d28e9947"
  },
  {
    "key": "high-school-1440",
    "band": "high-school",
    "use": "Homepage stage selector and educator hero",
    "path": "/assets/family/high-school-1440.webp",
    "width": 1440,
    "height": 960,
    "alt": "A high-school student studying a wooden bridge model.",
    "sha256": "f2b5e19ba78df611fc3ea9a112ec0513b6c9bba4fbfddd6dbe029cc525e18d95"
  },
  {
    "key": "Illustrative_domain_comparison",
    "band": null,
    "use": "Illustrative family reporting chart",
    "path": "/assets/family/Illustrative_domain_comparison.svg",
    "width": 583.849375,
    "height": 275.225781,
    "alt": "Illustrative comparison of learning domains; not measured learner outcomes.",
    "sha256": "c5184b4ab4db26104dc80bf940a27c4b96ce0654beb8c4888012129e3715d1b1"
  },
  {
    "key": "Illustrative_weekly_reporting",
    "band": null,
    "use": "Illustrative family reporting chart",
    "path": "/assets/family/Illustrative_weekly_reporting.svg",
    "width": 442.105,
    "height": 308.313781,
    "alt": "Illustrative weekly family progress reporting; not measured learner outcomes.",
    "sha256": "60afdd013c10f111bb99a05128613de24d87e443f7780585d17f4ac58fba400a"
  },
  {
    "key": "cake",
    "band": null,
    "use": "Illustrative fraction learning diagram",
    "path": "/assets/family/fractions/cake.svg",
    "width": 404,
    "height": 100,
    "alt": "Four same-size cakes, each split into four equal quarters",
    "sha256": "385d33d146fe97be8f43eefc8f7222a88284393b99e9f10136c6b69069af5019"
  },
  {
    "key": "compare-quarters-twelfths",
    "band": null,
    "use": "Illustrative fraction learning diagram",
    "path": "/assets/family/fractions/compare-quarters-twelfths.svg",
    "width": 100,
    "height": 100,
    "alt": "3 of 4 equal pizza slices included, shown in twelfths",
    "sha256": "d32c3c27c8936992a238765b437c00ef5196ad05fd27c73348ccc43c6314c5e9"
  },
  {
    "key": "compare-quarters",
    "band": null,
    "use": "Illustrative fraction learning diagram",
    "path": "/assets/family/fractions/compare-quarters.svg",
    "width": 100,
    "height": 100,
    "alt": "3 of 4 equal pizza slices included",
    "sha256": "357fff58db414778d24b8b11cfb1f9e92dd6e0037ce5ed49518802f049b0f3e5"
  },
  {
    "key": "compare-thirds-twelfths",
    "band": null,
    "use": "Illustrative fraction learning diagram",
    "path": "/assets/family/fractions/compare-thirds-twelfths.svg",
    "width": 100,
    "height": 100,
    "alt": "2 of 3 equal pizza slices included, shown in twelfths",
    "sha256": "e2b4e68395bbf45c4f86dcebaa6ee2ae19505e7b640e62741535d89c409272c4"
  },
  {
    "key": "compare-thirds",
    "band": null,
    "use": "Illustrative fraction learning diagram",
    "path": "/assets/family/fractions/compare-thirds.svg",
    "width": 100,
    "height": 100,
    "alt": "2 of 3 equal pizza slices included",
    "sha256": "f36198651fb7530aab5f18110b477725e17468ccac2b0f603114444a7d6cb896"
  },
  {
    "key": "pizza",
    "band": null,
    "use": "Illustrative fraction learning diagram",
    "path": "/assets/family/fractions/pizza.svg",
    "width": 100,
    "height": 100,
    "alt": "One pizza divided into 8 equal parts",
    "sha256": "4ff62132a6a97cf3ffa64ff10ca1076526ae469c56b190cf5604708c493d6f9f"
  },
  {
    "key": "relational-fractions",
    "band": null,
    "use": "Illustrative fraction learning diagram",
    "path": "/assets/family/fractions/relational-fractions.svg",
    "width": 1200,
    "height": 902,
    "alt": "Fractions illustrated with a pizza, a triangle, quartered cakes and a same-whole comparison.",
    "sha256": "1697fad6d594caaea3a45d33f3dcc681d7b4ad7cb91bec112e3f958bd37f3f3f"
  },
  {
    "key": "triangle",
    "band": null,
    "use": "Illustrative fraction learning diagram",
    "path": "/assets/family/fractions/triangle.svg",
    "width": 100,
    "height": 100,
    "alt": "One triangle divided into 3 equal parts",
    "sha256": "878ab604f56715c368e2a1b043ffbd15c12b0f296f41278aa14bf8d0f70c6662"
  }
] as const satisfies readonly ReferenceAsset[];

export function studentAssets(band: StudentBand) {
  return FAMILY_ASSETS.filter((asset) => asset.band === band);
}
