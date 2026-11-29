import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "cn";

// A native <select> with Cubby's own chevron, inset from the edge. The
// browser's built-in arrow sits flush against the border and differs per
// browser, so it's hidden (appearance-none) and drawn here instead.
// `wrapperClassName` sizes the control (e.g. w-full); `className` styles
// the select itself.
function NativeSelect({
  className,
  wrapperClassName,
  ...props
}: React.ComponentProps<"select"> & { wrapperClassName?: string }) {
  return (
    <span className={cn("relative inline-flex", wrapperClassName)}>
      <select
        data-slot="native-select"
        className={cn(
          "bg-background text-foreground focus-visible:border-ring focus-visible:ring-ring/50 h-8 w-full appearance-none rounded-md border py-1 pr-8 pl-2.5 text-sm shadow-xs outline-none focus-visible:ring-3",
          className,
        )}
        {...props}
      />
      <ChevronDown
        className="text-muted-foreground pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2"
        aria-hidden
      />
    </span>
  );
}

export { NativeSelect };
