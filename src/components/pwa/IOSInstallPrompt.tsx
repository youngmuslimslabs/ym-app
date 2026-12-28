"use client";

import { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import { X, Share, PlusSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

/**
 * iOS Safari "Add to Home Screen" Install Prompt
 */

export function IOSInstallPrompt() {
  const [showPrompt, setShowPrompt] = useState(false);
  const pathname = usePathname();
  // Not on the doorway screens: there it covers the sign-in button, and a
  // member who is not in yet has no reason to install.
  const doorway = /^\/(login|onboarding|legal-lol)(\/|$)/.test(pathname ?? "") || pathname === "/";

  useEffect(() => {
    // Only run on client
    if (typeof window === "undefined") return;

    // Check if already dismissed
    const dismissed = localStorage.getItem("ios-install-prompt-dismissed");
    if (dismissed) return;

    // Detect iOS Safari (not in standalone mode)
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    const isStandalone = window.matchMedia("(display-mode: standalone)").matches
      || (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    const isSafari = /Safari/.test(navigator.userAgent) && !/Chrome|CriOS|FxiOS/.test(navigator.userAgent);

    if (isIOS && isSafari && !isStandalone) {
      // Small delay so it doesn't flash immediately on load
      const timer = setTimeout(() => setShowPrompt(true), 2000);
      return () => clearTimeout(timer);
    }
  }, []);

  const handleDismiss = () => {
    setShowPrompt(false);
    localStorage.setItem("ios-install-prompt-dismissed", "true");
  };

  if (!showPrompt || doorway) return null;

  return (
    // Above the bottom bar on a phone. An overlay, so it has the one overlay shadow.
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 px-4 pb-3 md:bottom-3">
      <div
        role="region"
        aria-label="Add the app to your Home Screen"
        className="pointer-events-auto mx-auto flex max-w-md items-start justify-between gap-3 border border-foreground/15 bg-card py-3 pl-4 pr-2 shadow-[0_10px_30px_-6px_oklch(var(--foreground)/0.35)]"
      >
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-card-foreground">Add YM to your Home Screen</p>
          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-muted-foreground">
            <span>Tap</span>
            <Icon icon={Share} size="sm" label="Share" />
            <span>then</span>
            <Icon icon={PlusSquare} size="sm" />
            <span>Add to Home Screen.</span>
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="shrink-0"
          onClick={handleDismiss}
          aria-label="Close"
        >
          <Icon icon={X} size="sm" />
        </Button>
      </div>
    </div>
  );
}
