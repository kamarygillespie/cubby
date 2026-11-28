"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { WIDE_VIEW_COOKIE } from "@/lib/wide-view";

// Wide view (KAM-110): on desktop, drop the page's width cap so the item
// grid fits as many cards as the window holds (more as you zoom out).
// Remembered in a cookie so the server renders the right width first.

const WideViewContext = createContext<{
  wide: boolean;
  toggle: () => void;
} | null>(null);

export function WideViewProvider({
  initialWide,
  className,
  children,
}: {
  initialWide: boolean;
  className?: string;
  children: ReactNode;
}) {
  const [wide, setWide] = useState(initialWide);
  const toggle = () => {
    const next = !wide;
    setWide(next);
    document.cookie = next
      ? `${WIDE_VIEW_COOKIE}=1; path=/; max-age=31536000; samesite=lax`
      : `${WIDE_VIEW_COOKIE}=; path=/; max-age=0; samesite=lax`;
  };
  return (
    <WideViewContext.Provider value={{ wide, toggle }}>
      <div className={cn(className, "max-w-5xl", wide && "lg:max-w-none")}>
        {children}
      </div>
    </WideViewContext.Provider>
  );
}

export function WideViewToggle() {
  const ctx = useContext(WideViewContext);
  if (!ctx) return null;
  return (
    <Button
      type="button"
      size="icon-sm"
      variant="ghost"
      className="max-lg:hidden"
      aria-label="Wide view"
      aria-pressed={ctx.wide}
      title={ctx.wide ? "Normal width" : "Wide view"}
      onClick={ctx.toggle}
    >
      {ctx.wide ? <Minimize2 /> : <Maximize2 />}
    </Button>
  );
}
