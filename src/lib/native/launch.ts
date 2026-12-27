// Where the app should go for a widget, a notification or shared text. Pure.

export type LaunchMove =
  | { do: "nothing" }
  /** Open the capture sheet on top of whatever is on screen. */
  | { do: "capture" }
  /** Pages follow their address, so this also works for the page that is open. */
  | { do: "push"; path: string };

const TODAY = "/today";
const page = (pathname: string) => (pathname === "/" ? TODAY : pathname);

export function launchMove(path: string | undefined, pathname: string): LaunchMove {
  // Only our own pages. "//host" and "/\host" are other sites.
  if (!path || !/^\/(?![/\\])/.test(path)) return { do: "nothing" };
  const url = new URL(path, "https://localhost");
  if (url.searchParams.get("capture") === "1") return { do: "capture" };
  const isOpen = page(url.pathname) === page(pathname);
  return isOpen && !url.search ? { do: "nothing" } : { do: "push", path };
}
