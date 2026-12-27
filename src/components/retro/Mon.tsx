import clsx from "clsx";

// The crew: original creatures, drawn on a 16 by 16 grid. Rows of eight are
// mirrored. Tikk does tasks, Tock keeps time, Potto grows habits, Scribb holds notes.
// k outline, a body, b shade, c cheek, w white, g leaf, f flower.

interface Drawing {
  a: string;
  b: string;
  c: string;
  rows: string[];
}

const POTTO = { a: "#5be08a", b: "#2fae5e", c: "#ff9ad5" };
const FIRE = { a: "#ff6a4d", b: "#7a4a2a", c: "#ffc42e" };

const drawings = {
  tikk: {
    a: "#ffc42e",
    b: "#d9930f",
    c: "#ff6a4d",
    rows: ["..k.....", ".kwk....", ".kwkkkkk", ".kaaaaaa", "kaaaaaaa", "kaaaaaaa", "kaakkaaa", "kaakwaaa", "kaakkaaa", "kaccaakk", "kaccaakw", "kbaaaaak", ".kbaaaaa", ".kbbaaaa", ".kbkkkkk", ".kkk...."],
  },
  tock: {
    a: "#79a2ff",
    b: "#4a6fd0",
    c: "#ff9ad5",
    rows: ["...kk...", "..kaak..", "..kaakkk", "...kkaaa", "..kaawww", ".kaawwww", ".kawwwww", ".kawkkww", ".kawkkww", ".kaccwww", ".kawwwkk", ".kaawwww", "..kaawww", "...kkaaa", "..kbkkkk", "..kkk..."],
  },
  potto0: {
    ...POTTO,
    rows: ["........", "........", "........", "......kk", ".....kgg", "......kg", "kkkkkkkk", "kaaaaaaa", "kbbbbbbb", ".kaakkaa", ".kaakkaa", ".kccaaaa", ".kaaaakk", "..kaaaaa", "..kbbbbb", "..kkkkkk"],
  },
  potto1: {
    ...POTTO,
    rows: ["........", ".kkk....", ".kggkk..", ".kgggggk", "..kggggg", "...kkkkg", "kkkkkkkk", "kaaaaaaa", "kbbbbbbb", ".kaakkaa", ".kaakkaa", ".kccaaaa", ".kaaaakk", "..kaaaaa", "..kbbbbb", "..kkkkkk"],
  },
  potto2: {
    ...POTTO,
    rows: [".....kkk", "....kfff", "....kffw", ".kkkkfff", ".kggkkkk", "..kggggg", "kkkkkkkk", "kaaaaaaa", "kbbbbbbb", ".kaakkaa", ".kaakkaa", ".kccaaaa", ".kaaaakk", "..kaaaaa", "..kbbbbb", "..kkkkkk"],
  },
  // Tikk with closed eyes, resting by the fire while you focus.
  tikkRest: {
    a: "#ffc42e",
    b: "#d9930f",
    c: "#ff6a4d",
    rows: ["..k.....", ".kwk....", ".kwkkkkk", ".kaaaaaa", "kaaaaaaa", "kaaaaaaa", "kaaaaaaa", "kakkkaaa", "kaaaaaaa", "kaccaaaa", "kaccaakk", "kbaaaaaa", ".kbaaaaa", ".kbbaaaa", ".kbkkkkk", ".kkk...."],
  },
  // The campfire, from embers to a blaze. Here a is flame, b wood, c the hot middle.
  fire1: {
    ...FIRE,
    b: "#5b3822",
    rows: ["................", "................", "................", "................", "................", "................", "................", "................", "................", ".......a........", "......aaa.......", ".....aaccaa.....", ".....accwca.....", "bbbabbbaabbbabbb", ".bbb.babbab.bbb.", "bbb...bbbb...bbb"],
  },
  fire2: {
    ...FIRE,
    rows: ["................", "................", "................", "................", ".......a........", ".......aa..a....", "....a.aaa.aa....", "....aaaaaaa.....", "...aaaccaaaaa...", "...aaccccacaa...", "...aaccwccccaa..", "...aacwwwwcca...", "....aaccwccaa...", "bbbbbbbbbbbbbbbb", ".bbb.bbbbbb.bbb.", "bbb...bbbb...bbb"],
  },
  fire3: {
    ...FIRE,
    rows: ["......a.........", "......aa....a...", "..a..aaa...aa...", "..aa.aaaa..a....", "..aaaacaaaaa.a..", "...aaccaaaaaaa..", "..aaacccaacaaa..", ".aaaccccccccaaa.", ".aaccwcccwccaaa.", ".aaccwwcwwwccaa.", ".aaacwwwwwwccaa.", "..aaccwwwwccaa..", "...aaccwwccaa...", "bbbbbbbbbbbbbbbb", ".bbb.bbbbbb.bbb.", "bbb...bbbb...bbb"],
  },
  scribb: {
    a: "#ff9ad5",
    b: "#d565a6",
    c: "#ff6a4d",
    rows: ["..kkkkkkkkk.....", "..kaaaaaaakk....", "..kaaaaaaakwk...", "..kaaaaaaakwwk..", "..kaaaaaaakkkkk.", "..kaaaaaaaaaaak.", "..kakkaaaakkaak.", "..kakkaaaakkaak.", "..kccaaaaaaccak.", "..kaaaakkaaaaak.", "..kaaaaaaaaaaak.", "..kabbbbbbbbaak.", "..kaaaaaaaaaaak.", "..kabbbbbaaaaak.", "..kkkkkkkkkkkkk.", "...kkk....kkk..."],
  },
};

export type MonName = keyof typeof drawings;

interface Bar {
  x: number;
  y: number;
  width: number;
  fill: string;
}

/** Joins neighbouring pixels of one colour into bars, so there is less to draw. */
function toBars({ a, b, c, rows }: Drawing): Bar[] {
  const colors: Record<string, string> = { k: "#161616", a, b, c, w: "#ffffff", g: "#1f9d55", f: "#ff9ad5" };
  const bars: Bar[] = [];
  rows.forEach((half, y) => {
    const row = half.length === 8 ? half + half.split("").reverse().join("") : half;
    let x = 0;
    while (x < 16) {
      let end = x + 1;
      while (end < 16 && row[end] === row[x]) end++;
      const fill = colors[row[x]];
      if (fill) bars.push({ x, y, width: end - x, fill });
      x = end;
    }
  });
  return bars;
}

const cache: Partial<Record<MonName, Bar[]>> = {};

interface MonProps {
  name: MonName;
  /** Width and height in pixels. */
  size?: number;
  /** For movement: animate-bob, animate-hop, animate-hop-once. */
  className?: string;
}

/** A pixel creature. Always decoration: say the same thing in text next to it. */
export function Mon({ name, size = 42, className }: MonProps) {
  const bars = cache[name] ?? (cache[name] = toBars(drawings[name]));
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={clsx("block shrink-0", className)}
    >
      {bars.map((bar) => (
        <rect key={`${bar.x}-${bar.y}`} x={bar.x} y={bar.y} width={bar.width} height={1} fill={bar.fill} />
      ))}
    </svg>
  );
}

/** The Potto for a habit's streak: it sprouts at 4 days and flowers at 21. */
export function pottoFor(days: number): MonName {
  if (days >= 21) return "potto2";
  return days >= 4 ? "potto1" : "potto0";
}
