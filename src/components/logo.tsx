import { BRAND } from "@/lib/brand";

/**
 * Product mark: a "W" whose second half is a rising check mark in the accent color,
 * the way from lead to won. The same shape is in src/app/favicon.ico and apple-icon.png.
 */
export function LogoMark({ className = "h-7 w-auto" }: { className?: string }) {
  return (
    <svg viewBox="0 0 99.8 100" className={className} aria-hidden focusable="false">
      <path d="M0 34H21L40.8 100H19.8Z" fill="currentColor" />
      <path d="M29 34H50L59.3 65L78.8 0H99.8L69.8 100H48.8Z" fill="var(--accent)" />
    </svg>
  );
}

/** Wordmark in drawn letters, no font needed. Takes the surrounding text color. */
export function Wordmark({ className = "h-4 w-auto" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 655.5 100"
      className={className}
      role="img"
      aria-label={BRAND.name}
      fill="none"
      stroke="currentColor"
      strokeWidth="15"
    >
      {/* L, E */}
      <path d="M7.5 0V92.5H56" />
      <path d="M73 7.5H131M73 50H119M73 92.5H131" />
      {/* A */}
      <path
        transform="translate(144)"
        d="M0 100L34 0H50L84 100H67.5L42 21L16.5 100Z"
        fill="currentColor"
        stroke="none"
      />
      {/* D */}
      <path transform="translate(243)" d="M7.5 7.5H36A42.5 42.5 0 0 1 36 92.5H7.5Z" />
      {/* W */}
      <path
        transform="translate(334.5)"
        d="M0 0H16.5L32 72L49 10H63L80 72L95.5 0H112L89 100H72.5L56 38L39.5 100H23Z"
        fill="currentColor"
        stroke="none"
      />
      {/* O */}
      <circle cx="508.5" cy="50" r="42.5" />
      {/* N */}
      <path
        transform="translate(577.5)"
        d="M0 100V0H17L63 74V0H78V100H61L15 26V100Z"
        fill="currentColor"
        stroke="none"
      />
    </svg>
  );
}

/** Mark, wordmark and the small "by Adovation" line. */
export function Logo({ className = "", size = "md" }: { className?: string; size?: "md" | "lg" }) {
  const lg = size === "lg";
  return (
    <span className={`inline-flex items-center ${lg ? "gap-4" : "gap-3"} ${className}`}>
      <LogoMark className={`w-auto shrink-0 ${lg ? "h-11" : "h-8"}`} />
      <span className="flex flex-col items-start">
        <Wordmark className={`w-auto ${lg ? "h-[21px]" : "h-[15px]"}`} />
        <span
          className={`leading-none whitespace-nowrap opacity-65 ${lg ? "mt-2 text-[13px]" : "mt-1.5 text-[11px]"}`}
        >
          {BRAND.byline}
        </span>
      </span>
    </span>
  );
}
