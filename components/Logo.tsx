/** The MonthBasket mark, a basket with the shopping ticked off. Same drawing as public/logo.svg. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" aria-hidden="true" className={className}>
      <rect width="512" height="512" rx="116" fill="#f77e2d" />
      <path d="M152 214 216 106M360 214 296 106" fill="none" stroke="#fff" strokeWidth="34" strokeLinecap="round" />
      <rect x="68" y="188" width="376" height="66" rx="24" fill="#fff" />
      <path d="M98 274h316l-29 122a42 42 0 0 1-41 32H168a42 42 0 0 1-41-32Z" fill="#fff" />
      <path
        d="m196 346 42 42 80-82"
        fill="none"
        stroke="#f77e2d"
        strokeWidth="36"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return <span className={`font-extrabold tracking-tight ${className ?? ""}`}>MonthBasket</span>;
}
