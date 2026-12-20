import { cn } from "@/lib/utils";

/** One of the four viewpoints: a comet circling the person in the middle. */
const ARM = "M24 3.5A20.5 20.5 0 0 1 43.2 16.8A4 4 0 0 1 35.8 19.8A17 17 0 0 0 24 3.5Z";

/**
 * Self, manager, peer and subordinate circling one person: a 360° review.
 * The arms take the text colour, so the mark works on light and dark.
 * Keep src/app/icon.svg the same shape.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden className={cn("w-8 h-8 shrink-0", className)}>
      {[0, 90, 180, 270].map((turn) => (
        <path key={turn} d={ARM} fill="currentColor" transform={`rotate(${turn} 24 24)`} />
      ))}
      <path d="M24 14.5Q25.4 22.6 33.5 24Q25.4 25.4 24 33.5Q22.6 25.4 14.5 24Q22.6 22.6 24 14.5Z" className="fill-gold-500" />
    </svg>
  );
}
