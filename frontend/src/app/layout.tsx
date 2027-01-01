import type { Metadata } from "next";
import { Familjen_Grotesk } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/layout/Providers";
import { AppShell } from "@/components/layout/AppShell";

const grotesk = Familjen_Grotesk({
  variable: "--font-grotesk",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

// Render every page dynamically from the live API rather than a build-time cache,
// so momentum/leaderboards reflect the latest 6-hourly data (no stale ISR snapshot).
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  // Absolute base for share-image URLs. Vercel provides the production domain
  // when NEXT_PUBLIC_SITE_URL isn't set.
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ??
      (process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
        : "http://localhost:2326"),
  ),
  title: {
    default: "FirstLight",
    template: "%s, FirstLight",
  },
  description:
    "See open source early. FirstLight tracks trending GitHub repositories, explains why they are growing, and calls breakouts before they hit the top lists.",
  keywords: ["github", "trending", "open source", "ai", "developer tools", "repositories"],
  openGraph: { type: "website", siteName: "FirstLight" },
  alternates: { types: { "application/rss+xml": "/rss.xml" } },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={grotesk.variable}>
      <body suppressHydrationWarning>
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
