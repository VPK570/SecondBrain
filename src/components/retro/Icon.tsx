import clsx from "clsx";

const paths = {
  sun: "M12 8a4 4 0 100 8 4 4 0 000-8M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M19 5l-1.4 1.4M6.4 17.6L5 19",
  calendar: "M6 5h12a3 3 0 013 3v10a3 3 0 01-3 3H6a3 3 0 01-3-3V8a3 3 0 013-3zM3 10h18M8 3v4M16 3v4",
  plus: "M12 5v14M5 12h14",
  note: "M5 3h14v12l-6 6H5zM13 21v-6h6",
  more: "M4 7h16M4 12h16M4 17h10",
  search: "M11 4a7 7 0 100 14 7 7 0 000-14M20 20l-4-4",
  check: "M5 13l4 4L19 7",
  mic: "M12 3a3 3 0 013 3v5a3 3 0 01-6 0V6a3 3 0 013-3M5 11a7 7 0 0014 0M12 18v3",
  up: "M12 19V5M6 11l6-6 6 6",
  pin: "M9 3h6l-1 6 4 4H6l4-4zM12 13v8",
  x: "M6 6l12 12M18 6L6 18",
  left: "M15 5l-7 7 7 7",
  right: "M9 5l7 7-7 7",
  down: "M5 9l7 7 7-7",
  grip: "M5 9h14M5 15h14",
  play: "M7 4l13 8-13 8z",
  stop: "M6 6h12v12H6z",
  list: "M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01",
  folder: "M3 6h6l2 3h10v11H3z",
  loop: "M4 12a8 8 0 0114-5l2 2M20 4v5h-5M20 12a8 8 0 01-14 5l-2-2M4 20v-5h5",
  book: "M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zM12 6v14",
  cog: "M12 9a3 3 0 100 6 3 3 0 000-6M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M18.4 5.6l-2.2 2.2M7.8 16.2l-2.2 2.2",
  inbox: "M6 4h12l3 9v7H3v-7zM3 13h5l2 3h4l2-3h5",
  help: "M8 8c0-6 9-5 8 0-.4 2.5-4 3-4 6M12 19h.01",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13",
  edit: "M4 20v-4L16 4l4 4L8 20zM13 7l4 4",
  clock: "M12 3a9 9 0 100 18 9 9 0 000-18M12 7v5l3 3",
  bell: "M6 17V10a6 6 0 0112 0v7l2 1H4zM10 21h4",
  link: "M10 14l10-10M14 4h6v6M18 13v7H4V6h7",
};

export type IconName = keyof typeof paths;

interface IconProps {
  name: IconName;
  size?: number;
  /** Line thickness. Smaller icons need more. */
  weight?: number;
  /** Fill it with its own colour, as for a pinned pin. */
  filled?: boolean;
  className?: string;
}

/** Square-ended line icons. Decoration only: the button or link around it needs a name. */
export function Icon({ name, size = 24, weight = 2.4, filled, className }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={weight}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className={clsx("shrink-0", className)}
    >
      <path d={paths[name]} />
    </svg>
  );
}
