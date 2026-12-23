/**
 * The MonthBasket mark: a basket whose front is a month grid with one day ticked.
 * Same drawing as public/logo.svg, but it follows the theme's accent colour.
 */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" aria-hidden="true" className={className}>
      <rect width="512" height="512" rx="116" className="fill-accent" />
      <path d="M158 218 214 112M354 218 298 112" fill="none" stroke="#fff" strokeWidth="30" strokeLinecap="round" />
      <path d="M96 196h320a20 20 0 0 1 20 20v18a20 20 0 0 1-20 20H96a20 20 0 0 1-20-20v-18a20 20 0 0 1 20-20Z" fill="#fff" />
      <path d="M108 270h296l-27 122a36 36 0 0 1-35 28H170a36 36 0 0 1-35-28Z" fill="#fff" />
      <g className="fill-accent">
        <rect x="162" y="298" width="36" height="32" rx="8" />
        <rect x="217" y="298" width="36" height="32" rx="8" />
        <rect x="168" y="354" width="36" height="32" rx="8" />
        <rect x="217" y="354" width="36" height="32" rx="8" />
      </g>
      <path d="m276 342 26 28 48-60" fill="none" className="stroke-[#ffb020] dark:stroke-black" strokeWidth="26" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return <span className={`font-extrabold tracking-tight ${className ?? ""}`}>MonthBasket</span>;
}
