import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Suspense } from "react";
import { AuthProviderWrapper } from "@/components/providers/AuthProviderWrapper";
import { ServiceWorkerRegistration } from "@/components/providers/ServiceWorkerRegistration";
import { IOSInstallPrompt } from "@/components/pwa/IOSInstallPrompt";
import { Toaster } from "@/components/ui/sonner";
import { PostHogPageView } from "@/components/PostHogPageView";
import { boldonse, figtree } from "@/lib/brand-fonts";
import { PHProvider } from "./providers";
import "./globals.css";

const geistSans = localFont({
  src: "../fonts/GeistVF.woff2",
  variable: "--font-geist-sans",
  weight: "100 900",
});

const geistMono = localFont({
  src: "../fonts/GeistMonoVF.woff2",
  variable: "--font-geist-mono",
  weight: "100 900",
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
    <html lang="en" className={`${figtree.variable} ${boldonse.variable}`}>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <PHProvider>
          <Suspense>
            <PostHogPageView />
          </Suspense>
          <AuthProviderWrapper>
            <ServiceWorkerRegistration />
            <IOSInstallPrompt />
            {children}
            <Toaster />
          </AuthProviderWrapper>
        </PHProvider>
      </body>
    </html>
  );
}
