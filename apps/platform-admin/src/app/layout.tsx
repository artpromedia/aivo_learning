import type { Metadata } from "next";
import "./globals.css";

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
    <html lang="en">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
