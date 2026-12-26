import { motion } from "@/lib/motion";
import { cn } from "@/lib/utils";

/**
 * Where everything tappable lives, pinned under the child's thumbs.
 *
 * A tablet held in two hands reaches the bottom edge easily and the top
 * corners hardly at all, so the top of each screen is for reading — points,
 * combo, coins — and this bar is for doing. Three columns, so a middle button
 * stays centred whatever sits either side of it.
 *
 * The game screen splits it five ways instead: menu, lifeline, pets, lifeline,
 * read aloud, so the pet sits in a cluster like a controller's centre.
 *
 * Styled as the twin of the HUD panel — a floating frosted dock the same width
 * — so the screen is framed by one instrument above and one below.
 */
export function BottomBar({
  children,
  className,
  rail = false,
}: {
  children: React.ReactNode;
  /** Overrides the column layout; three equal columns by default. */
  className?: string;
  /** On a phone held sideways, stand along the right edge instead of the bottom. */
  rail?: boolean;
}) {
  return (
    <motion.nav
      initial={{ y: 90, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 260, damping: 24, delay: 0.1 }}
      // Floats clear of the edge, and of the iOS home indicator below it.
      className={cn(
        "pointer-events-none fixed inset-x-0 bottom-0 z-40 px-4 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]",
        rail && "flat:inset-y-0 flat:left-auto flat:py-2 flat:pl-0 flat:pr-[calc(env(safe-area-inset-right)+0.5rem)]",
      )}
    >
      <div
        className={cn(
          "pointer-events-auto relative mx-auto grid w-full max-w-136 grid-cols-3 items-center gap-3 rounded-xl border border-border/70 bg-card/85 px-3 py-2 shadow-[0_-4px_32px_-14px_oklch(0.4_0.16_295/0.45)] backdrop-blur-md",
          className,
          rail && "flat:flex flat:h-full flat:w-16 flat:flex-col flat:justify-between flat:gap-1 flat:px-1 flat:py-1.5",
        )}
      >
        <span
          className="pointer-events-none absolute inset-x-6 top-0 h-px bg-linear-to-r from-transparent via-primary/50 to-transparent"
          aria-hidden
        />
        {children}
      </div>
    </motion.nav>
  );
}

/** The small round icon buttons in the dock's side tray. One look for all of them. */
export const dockIconClass =
  "flex size-11 items-center justify-center rounded-full text-muted-foreground transition-[color,background-color,transform] duration-150 hover:bg-card hover:text-foreground active:scale-90 focus-visible:ring-4 focus-visible:ring-ring focus-visible:outline-none";
