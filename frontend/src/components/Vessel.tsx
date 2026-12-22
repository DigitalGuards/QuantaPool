import { useId } from "react";
import { cn } from "@/utils/cn";

/** The droplet of the logo, ten times its size in a 480 x 520 picture. */
const DROP =
  "M240 40c80 105 140 178 140 254 0 92-63 156-140 156s-140-64-140-156c0-76 60-149 140-254z";
const TOP = 40;
const BOTTOM = 450;
/** One wave of 280, drawn over three lengths so it can slide by one. */
const WAVE =
  "M-280 0c47-16 93-16 140 0s93 16 140 0 93-16 140 0 93 16 140 0 93-16 140 0 93 16 140 0v460h-840z";

interface VesselProps {
  /** How full the droplet is, from 0 to 1. */
  level: number;
  /** Small drops fall in from above. */
  drops?: boolean;
  label: string;
  className?: string;
}

/**
 * The pool as a glass droplet: the liquid stands at `level`, the validator
 * circles it. All movement is CSS and stops under prefers-reduced-motion.
 */
export function Vessel({
  level,
  drops = false,
  label,
  className,
}: VesselProps) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const full = Math.min(1, Math.max(0, level));
  const surface = BOTTOM - full * (BOTTOM - TOP - 40);
  const url = (name: string) => `url(#${id}${name})`;

  return (
    <svg
      viewBox="0 0 480 540"
      role="img"
      aria-label={label}
      className={cn("vessel", className)}
    >
      <defs>
        <clipPath id={`${id}drop`}>
          <path d={DROP} />
        </clipPath>
        <clipPath id={`${id}back`}>
          <rect x="-260" y="-160" width="520" height="160" />
        </clipPath>
        <clipPath id={`${id}front`}>
          <rect x="-260" y="0" width="520" height="160" />
        </clipPath>
        <linearGradient id={`${id}liquid`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--liquid-1)" />
          <stop offset="0.45" stopColor="var(--liquid-2)" />
          <stop offset="1" stopColor="var(--liquid-3)" />
        </linearGradient>
        <linearGradient id={`${id}rim`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--liquid-1)" />
          <stop offset="1" stopColor="var(--liquid-3)" />
        </linearGradient>
        <linearGradient id={`${id}orbit`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="var(--orbit-1)" />
          <stop offset="1" stopColor="var(--orbit-2)" />
        </linearGradient>
        <radialGradient id={`${id}core`} cx="0.36" cy="0.32" r="0.8">
          <stop offset="0" stopColor="var(--core-1)" />
          <stop offset="1" stopColor="var(--orbit-2)" />
        </radialGradient>
        <radialGradient id={`${id}glass`} cx="0.35" cy="0.45" r="0.75">
          <stop offset="0" stopColor="var(--glass-1)" />
          <stop offset="1" stopColor="var(--glass-2)" />
        </radialGradient>
      </defs>

      {/* The water under the droplet */}
      <g fill="none" stroke="var(--orbit-1)">
        <ellipse
          className="ripple"
          cx="240"
          cy="494"
          rx="92"
          ry="13"
          strokeWidth="2.5"
        />
        <ellipse
          className="ripple ripple-2"
          cx="240"
          cy="494"
          rx="150"
          ry="22"
          strokeWidth="2"
        />
        <ellipse
          className="ripple ripple-3"
          cx="240"
          cy="494"
          rx="212"
          ry="32"
          strokeWidth="1.5"
        />
      </g>

      {drops && (
        <g fill={url("rim")}>
          <path
            className="fall"
            d="M240-4c6 8 9 12 9 17a9 9 0 0 1-18 0c0-5 3-9 9-17z"
          />
          <path
            className="fall fall-2"
            d="M226-4c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"
          />
          <path
            className="fall fall-3"
            d="M254-4c3 4 4 6 4 8a4 4 0 0 1-8 0c0-2 1-4 4-8z"
          />
        </g>
      )}

      {/* Orbit, the half that runs behind the glass */}
      <g transform="translate(240 300) rotate(-18)">
        <g clipPath={url("back")}>
          <ellipse
            rx="196"
            ry="70"
            fill="none"
            stroke={url("orbit")}
            strokeWidth="9"
            opacity="0.55"
          />
          <circle
            className="electron"
            r="17"
            fill={url("core")}
            stroke="var(--electron-ring)"
            strokeWidth="4"
          />
        </g>
      </g>

      <path d={DROP} fill={url("glass")} />
      <g clipPath={url("drop")}>
        <g
          className="level"
          style={{ transform: `translateY(${surface.toString()}px)` }}
        >
          <path className="wave wave-back" d={WAVE} fill="var(--liquid-1)" />
          <path className="wave" d={WAVE} fill={url("liquid")} />
          <g className="bubbles" fill="var(--bubble)">
            <circle cx="196" cy="150" r="5" />
            <circle cx="262" cy="190" r="3.5" />
            <circle cx="292" cy="120" r="4.5" />
            <circle cx="228" cy="230" r="3" />
          </g>
        </g>
        {/* Light on the glass */}
        <path
          d="M150 214c-20 30-32 58-30 88 1 26 10 50 26 70"
          fill="none"
          stroke="var(--sheen)"
          strokeWidth="13"
          strokeLinecap="round"
        />
        <circle cx="166" cy="190" r="6.5" fill="var(--sheen)" />
      </g>
      <path
        d={DROP}
        fill="none"
        stroke={url("rim")}
        strokeWidth="13"
        strokeLinejoin="round"
      />

      {/* Orbit, the half in front */}
      <g transform="translate(240 300) rotate(-18)">
        <g clipPath={url("front")}>
          <ellipse
            rx="196"
            ry="70"
            fill="none"
            stroke={url("orbit")}
            strokeWidth="10"
          />
          <circle
            className="electron"
            r="17"
            fill={url("core")}
            stroke="var(--electron-ring)"
            strokeWidth="4"
          />
        </g>
      </g>
    </svg>
  );
}
