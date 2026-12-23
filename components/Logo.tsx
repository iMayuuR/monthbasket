/** The MonthBasket mark: a basket whose front is a month grid with one day ticked. */
export function Logo({ className }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/logo.svg" alt="" className={className} />;
}

export function Wordmark({ className }: { className?: string }) {
  return <span className={`font-extrabold tracking-tight ${className ?? ""}`}>MonthBasket</span>;
}
