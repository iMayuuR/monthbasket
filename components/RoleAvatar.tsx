import { Role } from "@/hooks/useRole";
import { cn } from "@/lib/utils";

const INK = "#1c1712";

/** A smiling notepad for the List Maker, a smiling full basket for the Shopper. */
export default function RoleAvatar({ role, className }: { role: Role; className?: string }) {
  return (
    <svg
      viewBox="0 0 200 200"
      aria-hidden="true"
      className={cn(role === "maker" ? "text-accent" : "text-[#7c5cd6]", className)}
    >
      <rect width="200" height="200" fill="currentColor" />
      {role === "maker" ? <Notepad /> : <Basket />}
    </svg>
  );
}

function Face({ y }: { y: number }) {
  return (
    <>
      <circle cx="80" cy={y} r="7.5" fill={INK} />
      <circle cx="120" cy={y} r="7.5" fill={INK} />
      <path d={`M82 ${y + 17}q18 17 36 0`} fill="none" stroke={INK} strokeWidth="6.5" strokeLinecap="round" />
    </>
  );
}

function Notepad() {
  return (
    <>
      <rect x="48" y="42" width="104" height="126" rx="14" fill="#fff" />
      <path d="M74 32v20M100 32v20M126 32v20" stroke={INK} strokeWidth="8" strokeLinecap="round" />
      <Face y={84} />
      <path d="M66 130h48M66 148h32" stroke="currentColor" strokeWidth="8" strokeLinecap="round" />
      <g transform="rotate(38 146 132)">
        <path d="M136 86h20v70l-10 18-10-18Z" fill="#ffd45c" />
        <path d="M136 86h20v14h-20Z" fill="#ff8fa0" />
        <path d="m142.500 167.700 3.500 6.300 3.500-6.300Z" fill={INK} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      </g>
    </>
  );
}

function Basket() {
  return (
    <>
      <path d="M66 92 52 44l18 8 8-20 12 20 16-10-6 50Z" fill="#7ed492" />
      <circle cx="126" cy="74" r="24" fill="#ff7a5c" />
      <path d="M126 52q2-12 12-15" fill="none" stroke={INK} strokeWidth="6" strokeLinecap="round" />
      <rect x="30" y="82" width="140" height="24" rx="10" fill="#fff" />
      <path d="M42 112h116l-11 46a16 16 0 0 1-16 12H69a16 16 0 0 1-16-12Z" fill="#fff" />
      <Face y={130} />
    </>
  );
}
