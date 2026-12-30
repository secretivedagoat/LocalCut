import type { SVGProps } from "react";

/** Four-point concave star mark from the VesperCut brand reference. */
export function VesperCutLogo({ size = 28, ...props }: { size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      {...props}
    >
      <path
        d="M24 2.6 C26.35 15.4 32.6 21.65 45.4 24 C32.6 26.35 26.35 32.6 24 45.4 C21.65 32.6 15.4 26.35 2.6 24 C15.4 21.65 21.65 15.4 24 2.6 Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.4"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function VesperCutWordmark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="brand-lockup" aria-label="VesperCut">
      <VesperCutLogo size={compact ? 24 : 30} />
      <span className="brand-word">VesperCut</span>
    </span>
  );
}

/** Small decorative 4-point star used on the landing page. */
export function Sparkle({ size = 22, filled = true, ...props }: { size?: number; filled?: boolean } & SVGProps<SVGSVGElement>) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true" {...props}>
      <path
        d="M24 2.6 C26.35 15.4 32.6 21.65 45.4 24 C32.6 26.35 26.35 32.6 24 45.4 C21.65 32.6 15.4 26.35 2.6 24 C15.4 21.65 21.65 15.4 24 2.6 Z"
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth={filled ? 0 : 3.2}
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PlayIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M8 5.2v13.6c0 .8.9 1.3 1.6.9l10.5-6.8c.6-.4.6-1.3 0-1.7L9.6 4.3C8.9 3.9 8 4.4 8 5.2Z" />
    </svg>
  );
}

export function ArrowRight({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 12h15M13 6l6 6-6 6" />
    </svg>
  );
}
