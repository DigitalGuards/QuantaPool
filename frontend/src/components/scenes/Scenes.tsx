import { useId } from "react";

/*
 * The four pictures of the explanation. They share the droplet, the orbit and
 * the water of the logo. Amounts in them are examples and say so in the text.
 */

function useIds() {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  return {
    name: (part: string) => `${id}${part}`,
    url: (part: string) => `url(#${id}${part})`,
  };
}

function Defs({ name }: { name: (part: string) => string }) {
  return (
    <defs>
      <linearGradient id={name("d")} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="var(--liquid-1)" />
        <stop offset="0.5" stopColor="var(--liquid-2)" />
        <stop offset="1" stopColor="var(--liquid-3)" />
      </linearGradient>
      <linearGradient id={name("o")} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="var(--orbit-1)" />
        <stop offset="1" stopColor="var(--orbit-2)" />
      </linearGradient>
      <linearGradient id={name("w")} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="var(--orbit-1)" />
        <stop offset="1" stopColor="var(--orbit-2)" />
      </linearGradient>
    </defs>
  );
}

/** A droplet with its point at the top, `r` wide from the middle. */
function drop(x: number, y: number, r: number): string {
  const n = (value: number) => value.toFixed(1);
  return `M${n(x)} ${n(y - r * 1.95)}c${n(r * 0.58)} ${n(r * 0.78)} ${n(r)} ${n(r * 1.32)} ${n(r)} ${n(r * 1.95)}a${n(r)} ${n(r)} 0 0 1 ${n(-2 * r)} 0c0-${n(r * 0.63)} ${n(r * 0.42)}-${n(r * 1.17)} ${n(r)}-${n(r * 1.95)}z`;
}

function Drop({
  x,
  y,
  r,
  fill,
  className,
}: {
  x: number;
  y: number;
  r: number;
  fill: string;
  className?: string;
}) {
  return (
    <g className={className}>
      <path d={drop(x, y, r)} fill={fill} />
      <path
        d={`M${(x - r * 0.55).toFixed(1)} ${(y + r * 0.1).toFixed(1)}a${(r * 0.62).toFixed(1)} ${(r * 0.62).toFixed(1)} 0 0 1 ${(r * 0.18).toFixed(1)}-${(r * 0.62).toFixed(1)}`}
        fill="none"
        stroke="#fff"
        strokeOpacity="0.8"
        strokeWidth={Math.max(2, r * 0.16)}
        strokeLinecap="round"
      />
    </g>
  );
}

function Amount({
  x,
  y,
  children,
}: {
  x: number;
  y: number;
  children: string;
}) {
  return (
    <text
      x={x}
      y={y}
      textAnchor="middle"
      className="font-numeric"
      fontSize="17"
      fontWeight="600"
      fill="hsl(var(--foreground))"
    >
      {children}
    </text>
  );
}

/** Large and small deposits run into one pool. */
export function PoolingScene({ className }: { className?: string }) {
  const { name, url } = useIds();
  return (
    <svg viewBox="0 4 520 240" aria-hidden className={className}>
      <Defs name={name} />
      <Drop x={112} y={112} r={40} fill={url("d")} />
      <Amount x={112} y={24}>
        10,000
      </Amount>
      <Drop x={222} y={132} r={29} fill={url("d")} />
      <Amount x={222} y={64}>
        5,000
      </Amount>
      <Drop x={306} y={106} r={17} fill={url("d")} />
      <Amount x={306} y={62}>
        900
      </Amount>
      <Drop x={366} y={146} r={12} fill={url("d")} />
      <Amount x={366} y={112}>
        250
      </Amount>
      <Drop x={424} y={112} r={8} fill={url("d")} />
      <Amount x={424} y={86}>
        25
      </Amount>
      <path
        d="M0 196c43-14 87-14 130 0s87 14 130 0 87-14 130 0 87 14 130 0v64H0z"
        fill={url("w")}
        opacity="0.45"
      />
      <path
        d="M0 210c43 13 87 13 130 0s87-13 130 0 87 13 130 0 87-13 130 0v50H0z"
        fill={url("w")}
      />
    </svg>
  );
}

/** A full pool starts a validator, which adds blocks to the chain. */
export function ValidatorScene({ className }: { className?: string }) {
  const { name, url } = useIds();
  return (
    <svg viewBox="0 0 520 330" aria-hidden className={className}>
      <Defs name={name} />
      <defs>
        <clipPath id={name("b")}>
          <rect x="-160" y="-80" width="320" height="80" />
        </clipPath>
        <clipPath id={name("f")}>
          <rect x="-160" y="0" width="320" height="80" />
        </clipPath>
      </defs>
      <path d="M250 196h280" stroke="var(--orbit-1)" strokeWidth="7" />
      {[338, 430, 522].map((x, index) => (
        <g key={x}>
          <rect
            x={x - 34}
            y="162"
            width="68"
            height="68"
            rx="18"
            fill={index === 0 ? url("w") : "hsl(var(--card))"}
            stroke={index === 0 ? "none" : "var(--orbit-1)"}
            strokeWidth="4"
          />
          <path
            d={`M${(x - 14).toString()} 197l10 10 18-21`}
            fill="none"
            stroke={index === 0 ? "#fff" : "hsl(var(--primary))"}
            strokeWidth="6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      ))}
      <g transform="translate(152 200) rotate(-18)">
        <ellipse
          rx="122"
          ry="43"
          fill="none"
          stroke={url("o")}
          strokeWidth="7"
          opacity="0.55"
          clipPath={url("b")}
        />
      </g>
      <Drop x={152} y={196} r={80} fill={url("d")} />
      <g transform="translate(152 200) rotate(-18)">
        <ellipse
          rx="122"
          ry="43"
          fill="none"
          stroke={url("o")}
          strokeWidth="8.5"
          clipPath={url("f")}
        />
        <circle
          cx="70"
          cy="35"
          r="13"
          fill="var(--orbit-2)"
          stroke="#fff"
          strokeWidth="5"
        />
      </g>
    </svg>
  );
}

/** The same stake over time, with a growing part of rewards on top. */
export function RewardsScene({ className }: { className?: string }) {
  const { name, url } = useIds();
  // One step down: a loss comes out of the rewards first.
  const bars = [0, 24, 52, 34, 66, 97];
  return (
    <svg viewBox="0 0 520 268" aria-hidden className={className}>
      <Defs name={name} />
      {bars.map((reward, index) => {
        const x = 40 + index * 76;
        return (
          <g key={x}>
            {reward > 0 && (
              <rect
                x={x}
                y={121 - reward}
                width="60"
                height={reward}
                rx="10"
                fill={url("d")}
              />
            )}
            <rect
              x={x}
              y="125"
              width="60"
              height="160"
              rx="12"
              fill={url("w")}
            />
          </g>
        );
      })}
    </svg>
  );
}

/** Requests stand in line; the first one in line is paid first. */
export function QueueScene({ className }: { className?: string }) {
  const { name, url } = useIds();
  const people = [
    { x: 214, label: "You", you: true },
    { x: 322, label: "2nd", you: false },
    { x: 430, label: "3rd", you: false },
  ];
  return (
    <svg viewBox="16 40 488 180" aria-hidden className={className}>
      <Defs name={name} />
      <path
        d="M18 216h484"
        stroke="hsl(var(--border))"
        strokeWidth="4"
        strokeLinecap="round"
      />
      {/* The way out: a wallet */}
      <rect x="30" y="112" width="118" height="86" rx="18" fill={url("w")} />
      <path
        d="M30 138h118"
        stroke="#fff"
        strokeOpacity="0.35"
        strokeWidth="5"
      />
      <rect
        x="108"
        y="146"
        width="52"
        height="34"
        rx="12"
        fill="hsl(var(--card))"
        stroke="var(--orbit-2)"
        strokeWidth="5"
      />
      <circle cx="126" cy="163" r="5" fill="var(--orbit-2)" />
      <Drop x={88} y={84} r={15} fill={url("d")} />
      {people.map(({ x, label, you }) => (
        <g key={label}>
          <rect
            x={x - 38}
            y="104"
            width="84"
            height="94"
            rx="18"
            fill="hsl(var(--card))"
            stroke={you ? "var(--liquid-2)" : "hsl(var(--input))"}
            strokeWidth={you ? 5 : 3}
          />
          <Drop
            x={x + 4}
            y={146}
            r={14}
            fill={you ? url("d") : "hsl(var(--input))"}
          />
          <Amount x={x + 4} y={184}>
            {label}
          </Amount>
        </g>
      ))}
    </svg>
  );
}
