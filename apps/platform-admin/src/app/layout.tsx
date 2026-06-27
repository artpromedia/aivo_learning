import type { Metadata } from "next";
import { Fredoka, Nunito } from "next/font/google";
import "./globals.css";

/**
 * Self-hosted AIVO Design System fonts. next/font/google rewrites these to
 * `/_next/static/media/*.woff2` so they load from the same origin as the app
 * \u2014 required to satisfy the `font-src 'self'` directive in the strict CSP
 * applied by `middleware.ts`.
 */
const fredoka = Fredoka({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-fredoka",
  display: "swap",
});

const nunito = Nunito({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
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
