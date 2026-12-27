"use client";

import { useState, type CSSProperties } from "react";
import clsx from "clsx";
import { kinds, Mon } from "@/components/retro";
import { dayLine, dayTags, sky, starSpot, TAG_MAX_WIDTH, type Box, type Tag } from "@/lib/glance";
import { clock } from "@/lib/taskWhen";
import type { AgendaItem, Day } from "@/lib/timeline";
import { useWidth } from "@/lib/useWidth";
import { NowButtons, useNowInfo, type NowInfo, type NowProps } from "./now";

/** Room for half of whoever is standing at the edge of the line. */
const EDGE = 58;
/** From the creature to its speech bubble. */
const GAP = 74;
const TAG_HEIGHT = 25;

const percent = (part: number) => `${(part * 100).toFixed(3)}%`;
const nearNow = (part: number) => `clamp(${EDGE}px, ${percent(part)}, calc(100% - ${EDGE}px))`;

export interface WorldProps extends NowProps {
  /** The whole day. `day` is without the thing in the bubble. */
  whole: Day;
  /** Opens the full-screen focus page. */
  onFocus: () => void;
}

/**
 * The top of the laptop's home page: the day as a strip of land. Everything with
 * a time is a box standing at that time, the creature stands at the present, and
 * the sun or the moon is above it.
 */
export function World(props: WorldProps) {
  const { now, whole, hop, onOpen } = props;
  const info = useNowInfo(props);
  const [ref, width] = useWidth<HTMLDivElement>(1040);
  const { night, height } = sky(now);
  const line = dayLine(whole, now);
  const tags = dayTags(line.boxes, width);
  const rows = tags.reduce((most, tag) => Math.max(most, tag.row + 1), 1);

  // The bubble goes where there is more of the day, and the clock where neither the sun nor the bubble is.
  const early = line.now < 0.5;
  const clockRight = line.now < 0.3 || (!early && line.now < 0.7);
  const { mon, monName } = kinds[info.kind];

  return (
    // At night it is dark there, on the light theme too.
    <div data-theme={night ? "dark" : undefined} className="flex flex-[1.2_0_0%] flex-col bg-bg text-ink">
      <div ref={ref} className="relative min-h-[344px] flex-1 overflow-hidden xl:min-h-[296px]">
        <Sky night={night} height={height} x={nearNow(line.now)} flip={early} fraction={info.fraction} />

        <div className={clsx("absolute top-4", clockRight ? "right-6 text-right" : "left-6")}>
          <p className="font-title text-[clamp(46px,5.4vw,76px)] leading-none">{clock(now).split(" ")[0]}</p>
          <p className="mt-1.5 bg-bg font-pixel text-[19px] leading-[1.2]">
            {now.toLocaleDateString("en-GB", { weekday: "long" })}
            <br />
            {now.toLocaleDateString("en-GB", { day: "numeric", month: "long" })}
          </p>
        </div>

        <ul aria-label="Your day">
          {line.boxes.map((box) => (
            <li key={box.item.key}>
              <DayBox box={box} onOpen={onOpen} />
            </li>
          ))}
        </ul>

        <Creature name={mon} label={`Say hello to ${monName}`} x={nearNow(line.now)} hop={hop} onPoke={info.poke} />
        <Bubble {...props} info={info} x={nearNow(line.now)} right={early} />
      </div>

      <Ground line={line} tags={tags} rows={rows} onOpen={onOpen} />
    </div>
  );
}

// ── Sky ──────────────────────────────────────────────────────────────

const SUN = "M4 0h5v1h2v1h1v2h1v5h-1v2h-1v1h-2v1h-5v-1h-2v-1h-1v-2h-1v-5h1v-2h1v-1h2z";
const MOON =
  "M4 0h5v1h-5zM2 1h5v1h-5zM1 2h5v1h-5zM1 3h4v1h-4zM0 4h5v1h-5zM0 5h5v1h-5zM0 6h5v1h-5zM0 7h6v1h-6zM0 8h7v1h-7zM11 8h1v1h-1zM1 9h11v1h-11zM1 10h11v1h-11zM2 11h9v1h-9zM4 12h5v1h-5z";
const MARKS = Array.from({ length: 24 }, (_, i) => i);

/** [angle, half width, colour], from the sun at 0, 0. */
const rays: [number, number, string][] = [
  [-92, 5, "fill-white"],
  [-66, 4, "fill-task"],
  [-38, 5, "fill-coral"],
  // The clock is on this side at times, so the colours pass above and below it.
  [-11, 6, "fill-ray"],
  [18, 5, "fill-event"],
  [46, 5, "fill-task"],
  [76, 6, "fill-ray-2"],
  [106, 7, "fill-ray"],
  [138, 7, "fill-ray-2"],
  [168, 7, "fill-ray"],
  [198, 7, "fill-ray-2"],
  [-134, 6, "fill-ray"],
  [-114, 3, "fill-coral"],
];

const rayShapes = rays.map(([angle, half, className]) => {
  const point = (radius: number, offset: number) => {
    const t = ((angle + offset) * Math.PI) / 180;
    return `${(radius * Math.cos(t)).toFixed(0)} ${(radius * Math.sin(t)).toFixed(0)}`;
  };
  return { className, d: `M${point(84, -half)}L${point(2600, -half)}L${point(2600, half)}L${point(84, half)}z` };
});

const stars = Array.from({ length: 34 }, (_, i) => ({ ...starSpot(i), bright: i % 3 === 0 }));

interface SkyProps {
  night: boolean;
  height: number;
  x: string;
  /** Turns the coloured rays to the left. */
  flip: boolean;
  /** How much of what is on now is left: marks around the sun go out. */
  fraction: number;
}

function Sky({ night, height, x, flip, fraction }: SkyProps) {
  const lit = Math.ceil(Math.min(1, Math.max(0, fraction)) * MARKS.length);
  // Low at the ends of the day, but never behind the creature under it.
  const spot: CSSProperties = { left: x, top: `calc(72px + (100% - 240px) * ${(1 - height).toFixed(3)})` };
  return (
    <div aria-hidden="true" className="absolute inset-0">
      {night ? (
        stars.map((star) => (
          <i
            key={star.left}
            className={clsx("absolute h-1 w-1 bg-ink", !star.bright && "opacity-50")}
            style={{ left: `${star.left}%`, top: `${star.top * 0.75}%` }}
          />
        ))
      ) : (
        <svg width={1} height={1} className="absolute overflow-visible" style={spot}>
          <g transform={flip ? "scale(-1 1)" : undefined}>
            {rayShapes.map((ray) => (
              <path key={ray.d} d={ray.d} className={ray.className} />
            ))}
          </g>
        </svg>
      )}
      <svg width={128} height={128} viewBox="-64 -64 128 128" className="absolute -translate-x-1/2 -translate-y-1/2" style={spot}>
        {MARKS.map((i) => (
          <rect
            key={i}
            x={-5}
            y={-62}
            width={10}
            height={12}
            transform={`rotate(${i * 15})`}
            className={i < lit ? "fill-task" : "fill-rule"}
          />
        ))}
        <svg x={-39} y={-39} width={78} height={78} viewBox="0 0 13 13" shapeRendering="crispEdges">
          <path d={night ? MOON : SUN} className={night ? "fill-white" : "fill-task"} />
        </svg>
      </svg>
    </div>
  );
}

// ── On the ground ────────────────────────────────────────────────────

const boxText = (item: AgendaItem) => (item.start === null ? item.title : `${item.title}, ${clock(new Date(item.start))}`);
const boxKind = (item: AgendaItem) => kinds[item.source === "event" ? "event" : "task"].className;

function DayBox({ box, onOpen }: { box: Box; onOpen: (item: AgendaItem) => void }) {
  const { item, left, width, level, state } = box;
  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      title={boxText(item)}
      aria-label={`${boxText(item)}${state === "late" ? ", late" : state === "over" ? ", over" : state === "now" ? ", on now" : ""}`}
      className={clsx(
        boxKind(item),
        "absolute h-[36px] border-3 border-edge outline-offset-0",
        state === "late" ? "bg-coral" : "bg-kind",
        state === "over" && "opacity-40"
      )}
      style={{ left: percent(left), width: percent(width), bottom: level * 34 }}
    >
      {/* The tape on the box. */}
      <span aria-hidden="true" className="absolute inset-x-0 top-[9px] h-1 bg-black/25" />
    </button>
  );
}

function Creature({ name, label, x, hop, onPoke }: { name: NowMon; label: string; x: string; hop: number; onPoke: () => void }) {
  const [pokes, setPokes] = useState(0);
  const jumps = hop + pokes;
  return (
    <button
      type="button"
      aria-label={label}
      onClick={() => {
        setPokes((n) => n + 1);
        onPoke();
      }}
      className="absolute bottom-0 -translate-x-1/2"
      style={{ left: x }}
    >
      {/* A new key restarts the animation. */}
      <Mon key={jumps} name={name} size={92} className={jumps ? "animate-hop" : "animate-bob"} />
    </button>
  );
}
type NowMon = (typeof kinds)["task"]["mon"];

function Bubble({ info, x, right, ...props }: WorldProps & { info: NowInfo; x: string; right: boolean }) {
  const { label, title, detail, item, kind } = info;
  const titleText = <span className="line-clamp-2 break-words">{title}</span>;
  // Beside a detail such as "38 min left" the names on the ground already say what is next.
  const line = !detail || info.poked ? info.line : null;
  return (
    <div
      data-theme="light"
      className={clsx(kinds[kind].className, "pixel-box absolute bottom-[50px] w-[min(424px,calc(50%-92px))] bg-white px-[18px] pb-4 pt-3 text-on-fill [--b:rgb(var(--c))]")}
      style={right ? { left: `calc(${x} + ${GAP}px)` } : { right: `calc(100% - ${x} + ${GAP}px)` }}
    >
      <p className="font-pixel text-[19px] leading-[1.2]">{label}</p>
      <h1 className="mt-0.5 font-title text-[clamp(26px,2.6vw,34px)] leading-[1.08]">
        {item ? (
          <button type="button" onClick={() => props.onOpen(item)} className="block w-full text-left uppercase">
            {titleText}
          </button>
        ) : (
          titleText
        )}
      </h1>
      {detail && <p className="mt-1 font-pixel text-pixel-lg">{detail}</p>}
      {line && <p className="mt-1 line-clamp-2 break-words font-pixel text-[19px] leading-[1.25]">{line}</p>}
      <div className="mx-[3px] mt-3 flex flex-wrap gap-2.5 empty:hidden [&_button]:px-3">
        <NowButtons {...props} info={info} />
      </div>
      {/* The point, towards whoever is talking. */}
      <span
        aria-hidden="true"
        className={clsx(
          "absolute bottom-2.5 h-[18px] w-3 bg-white",
          right
            ? "-left-3 [box-shadow:0_-3px_0_var(--b),0_3px_0_var(--b),-3px_0_0_var(--b)]"
            : "-right-3 [box-shadow:0_-3px_0_var(--b),0_3px_0_var(--b),3px_0_0_var(--b)]"
        )}
      />
    </div>
  );
}

interface GroundProps {
  line: ReturnType<typeof dayLine>;
  tags: Tag[];
  rows: number;
  onOpen: (item: AgendaItem) => void;
}

/** The hours, and under them the names of what is still ahead. */
function Ground({ line, tags, rows, onOpen }: GroundProps) {
  return (
    <div className="relative shrink-0 bg-ground pb-2.5 pt-2">
      {/* The grass is green where the day is still ahead. */}
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1.5 bg-habit" />
      <span aria-hidden="true" className="absolute left-0 top-0 h-1.5 bg-line" style={{ width: percent(line.now) }} />
      <div aria-hidden="true" className="relative h-[25px] overflow-hidden font-pixel text-pixel-sm">
        {line.hours.map((hour) => (
          <span key={hour.label} className="absolute top-1 -translate-x-1/2 whitespace-nowrap" style={{ left: percent(hour.left) }}>
            {hour.label}
          </span>
        ))}
      </div>
      {/* The boxes above carry the same names for screen readers and the keyboard. */}
      <div aria-hidden="true" className="relative mt-1.5" style={{ height: rows * TAG_HEIGHT }}>
        {tags.map(({ box, row, flip }) => (
          <button
            key={box.item.key}
            type="button"
            tabIndex={-1}
            onClick={() => onOpen(box.item)}
            className={clsx(
              boxKind(box.item),
              "absolute flex h-[21px] items-center gap-1.5 whitespace-nowrap border-kind text-[15px] font-semibold leading-none",
              flip ? "flex-row-reverse border-r-3 pr-2" : "border-l-3 pl-2"
            )}
            style={{
              top: row * TAG_HEIGHT,
              maxWidth: TAG_MAX_WIDTH,
              ...(flip ? { right: percent(1 - box.left) } : { left: percent(box.left) }),
            }}
          >
            <span className="font-pixel text-pixel-sm font-normal">{clock(new Date(box.item.start!)).split(" ")[0]}</span>
            <span className="truncate">{box.item.title}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
