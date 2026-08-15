import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

/**
 * Self-hosted AIVO Design System fonts, vendored in ./fonts (latin-subset
 * variable WOFF2 \u2014 see fonts/README.md). next/font/local serves them from
 * `/_next/static/media/*.woff2` on the app's own origin \u2014 required by the
 * `font-src 'self'` directive in the strict CSP applied by `middleware.ts` \u2014
 * and, unlike next/font/google, never fetches from fonts.gstatic.com at
 * build time (a network dependency that intermittently failed the Docker
 * image build in CI).
 */
const fredoka = localFont({
  src: "./fonts/fredoka.woff2",
  weight: "300 700",
  variable: "--font-fredoka",
  display: "swap",
});

const nunito = localFont({
  src: "./fonts/nunito.woff2",
  weight: "200 1000",
  variable: "--font-nunito",
  display: "swap",
});

/**
 * Root layout. Metadata pins noindex at the document level too (defense-in-depth
 * with middleware X-Robots-Tag, next.config headers, and robots.ts).
 */
export const metadata: Metadata = {
  title: "AIVO Platform Admin",
  description: "Internal control plane.",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${fredoka.variable} ${nunito.variable}`}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
