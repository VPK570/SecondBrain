"use client";

import { useState, type ReactNode } from "react";
import clsx from "clsx";
import { Mon, type MonName } from "./Mon";

// The sun sits behind the time ring: 92px from the right edge, 128px down.
const SUN_X = 320;
const SUN_Y = 128;

/** [angle, half width, colour] */
const rays: [number, number, string][] = [
  [-92, 7, "#ffffff"],
  [-66, 5, "#ffc42e"],
  [-38, 7, "#ff6a4d"],
  [-8, 8, "#ffffff"],
  [22, 6, "#79a2ff"],
  [50, 6, "#ffc42e"],
  [80, 6, "#2a2a2a"],
  [108, 7, "#232323"],
  [138, 7, "#2a2a2a"],
  [168, 7, "#202020"],
  [198, 7, "#262626"],
  [-134, 6, "#2a2a2a"],
  [-114, 4, "#ff6a4d"],
];

function rayPath(angle: number, width: number): string {
  const point = (radius: number, offset: number) => {
    const t = ((angle + offset) * Math.PI) / 180;
    return [SUN_X + radius * Math.cos(t), SUN_Y + radius * Math.sin(t)];
  };
  // Each edge runs from the ring outwards, then on in the same line so it also fills wide screens.
  const edge = (side: number) => {
    const near = point(84, (side * width) / 1.6);
    const far = point(620, side * width);
    return [near, [near[0] + (far[0] - near[0]) * 3, near[1] + (far[1] - near[1]) * 3]];
  };
  const [a, b] = edge(-1);
  const [d, c] = edge(1);
  return `M${[a, b, c, d].map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join("L")}z`;
}

const rayPaths = rays.map(([angle, width, fill]) => ({ d: rayPath(angle, width), fill }));

/** Sun rays from behind the time ring. The parent needs `relative overflow-hidden`. */
export function Rays({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 412 420"
      width={412}
      height={420}
      aria-hidden="true"
      className={clsx("pointer-events-none absolute right-0 top-0 max-w-none overflow-visible", className)}
    >
      {rayPaths.map((ray) => (
        <path key={ray.d} d={ray.d} fill={ray.fill} />
      ))}
    </svg>
  );
}

/** The dark box with rays at the top of Today. It stays dark on the light theme, buttons included. */
export function Hero({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className="border-b-3 border-line">
      <div
        data-theme="dark"
        className="relative overflow-hidden bg-bg text-ink [--line:102_102_102] [--panel:43_43_43]"
      >
        <Rays />
        <div className={clsx("relative px-[18px] pb-[18px] pt-2.5", className)}>{children}</div>
      </div>
    </div>
  );
}

const TICKS = Array.from({ length: 24 }, (_, i) => i);

export interface TimeRingProps {
  /** How much is left, from 1 (all of it) to 0. */
  fraction: number;
  mon: MonName;
  /** Change this number to make the creature hop. */
  hop?: number;
  /** Makes it a button. The creature hops by itself when tapped. */
  onPoke?: () => void;
  /** Name of the button, such as "Say hello to Tikk". */
  label?: string;
  size?: number;
}

/** A creature inside 24 marks that go out as time runs out. */
export function TimeRing({ fraction, mon, hop = 0, onPoke, label = "Say hello", size = 148 }: TimeRingProps) {
  const [pokes, setPokes] = useState(0);
  const lit = Math.ceil(Math.min(1, Math.max(0, fraction)) * 24);
  const jumps = hop + pokes;
  const content = (
    <>
      <svg viewBox="0 0 148 148" aria-hidden="true" className="absolute inset-0 h-full w-full">
        <circle cx="74" cy="74" r="74" className="fill-bg" />
        <circle cx="74" cy="74" r="53" className="fill-white" />
        {TICKS.map((i) => (
          <rect
            key={i}
            x="69"
            y="4"
            width="10"
            height="13"
            transform={`rotate(${i * 15} 74 74)`}
            className={i < lit ? "fill-task" : "fill-rule"}
          />
        ))}
      </svg>
      {/* A new key restarts the animation. */}
      <Mon
        key={jumps}
        name={mon}
        size={Math.round(size * 0.5676)}
        className={clsx("relative", jumps ? "animate-hop" : "animate-bob")}
      />
    </>
  );
  const box = { className: "relative grid shrink-0 place-items-center", style: { width: size, height: size } };

  if (!onPoke) {
    return (
      <div data-theme="dark" {...box}>
        {content}
      </div>
    );
  }
  return (
    <button
      type="button"
      data-theme="dark"
      aria-label={label}
      onClick={() => {
        setPokes((n) => n + 1);
        onPoke();
      }}
      {...box}
    >
      {content}
    </button>
  );
}
