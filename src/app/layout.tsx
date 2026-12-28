import type { Metadata, Viewport } from "next";
import { Boldonse, Figtree } from "next/font/google";
import { Suspense } from "react";
import { AuthProviderWrapper } from "@/components/providers/AuthProviderWrapper";
import { ServiceWorkerRegistration } from "@/components/providers/ServiceWorkerRegistration";
import { IOSInstallPrompt } from "@/components/pwa/IOSInstallPrompt";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PostHogPageView } from "@/components/PostHogPageView";
import { PHProvider } from "./providers";
import "./globals.css";

// Self-hosted at build time by next/font: no request to Google at runtime.
const figtree = Figtree({
  subsets: ["latin", "latin-ext"],
  variable: "--font-figtree",
  display: "swap",
});

// Display face. Few screens use it, so it is not preloaded.
const boldonse = Boldonse({
  subsets: ["latin", "latin-ext"],
  weight: "400",
  variable: "--font-boldonse",
  display: "swap",
  preload: false,
  // next/font has no fallback metrics for Boldonse, and warns without this.
  adjustFontFallback: false,
});

// No maximumScale: locking zoom stops people pinch-zooming to read (WCAG
// 1.4.4). iOS's zoom-on-focus is avoided instead by keeping every text field
// at 16px or more on phones (Input, Textarea and CommandInput are text-base
// below md).
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "Young Muslims App",
  description: "Young Muslims Official App",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "YM App",
  },
  icons: {
    icon: [
      { url: "/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${figtree.variable} ${boldonse.variable} antialiased`}
      >
        <PHProvider>
          <Suspense>
            <PostHogPageView />
          </Suspense>
          <AuthProviderWrapper>
            <ServiceWorkerRegistration />
            <IOSInstallPrompt />
            <TooltipProvider delayDuration={600} skipDelayDuration={300}>{children}</TooltipProvider>
            <Toaster />
          </AuthProviderWrapper>
        </PHProvider>
      </body>
    </html>
  );
}
