import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { ToastProvider } from "@/components/ui/toast";
import { EnglishIntl } from "@/components/ui/english-intl";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700", "800"],
});

/** Site URL when known at build time (Vercel); CI builds without env leave it unset. */
const SITE = URL.canParse(process.env.NEXT_PUBLIC_SITE_URL ?? "")
  ? new URL(process.env.NEXT_PUBLIC_SITE_URL as string)
  : undefined;

export const metadata: Metadata = {
  // Absolute base for social images (Open Graph / Twitter) on every page.
  metadataBase: SITE,
  title: { default: "Serbi", template: "%s · Serbi" },
  description: "Serbi — QR menus and ordering for cafés.",
  // Icons come from src/app/icon.png + apple-icon.png (Next.js file conventions).
  openGraph: { images: ["/brand/serbi-logo.jpg"] },
  // Home Screen app on iPhone (needed there for push notifications).
  appleWebApp: { capable: true, title: "Serbi", statusBarStyle: "default" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${jakarta.variable} h-full`}>
      <head>
        {/* Icon font (Material Symbols). next/font does not support icon fonts. */}
        {/* display=block avoids showing icon names as text while the font loads. */}
        {/* Only the variation we render (size 24, weight 400, grade 0, outlined or filled): about
            450 KB instead of 3.9 MB for every axis. Keep in sync with Icon / .material-symbols-outlined. */}
        {/* eslint-disable-next-line @next/next/no-page-custom-font, @next/next/google-font-display */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,400,0..1,0&display=block"
        />
      </head>
      <body className="flex min-h-full flex-col">
        {/* English by default (admin console); owner layouts nest their own language (OwnerIntl). */}
        <EnglishIntl>
          <ToastProvider>{children}</ToastProvider>
        </EnglishIntl>
        {/* Vercel Web Analytics (visits, no cookies) + Speed Insights (real loading speed). */}
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
