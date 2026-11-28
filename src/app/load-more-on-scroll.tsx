"use client";

import { useEffect, useRef, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";

// Loads the next batch of cards when the end of the list nears the screen,
// like Pinterest (KAM-109). `replace` keeps each batch out of the back
// button's history. The link is the fallback if the observer can't run.
export function LoadMoreOnScroll({
  href,
  label,
}: {
  href: string;
  label: string;
}) {
  const router = useRouter();
  const [loading, startLoading] = useTransition();
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = sentinel.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    let fired = false; // once per href; the next batch remounts with a new one
    const observer = new IntersectionObserver(
      (entries) => {
        if (fired || !entries.some((e) => e.isIntersecting)) return;
        fired = true;
        startLoading(() => router.replace(href, { scroll: false }));
      },
      { rootMargin: "600px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [href, router]);

  return (
    <div ref={sentinel} className="flex justify-center py-2">
      {loading ? (
        <p role="status" className="text-muted-foreground text-sm">
          Loading more…
        </p>
      ) : (
        <Link
          href={href}
          replace
          scroll={false}
          className={buttonVariants({ variant: "ghost", size: "sm" })}
        >
          {label}
        </Link>
      )}
    </div>
  );
}
