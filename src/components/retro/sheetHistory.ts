// Lets the phone's Back button close a sheet instead of leaving the page.
//
// Every open sheet has one extra entry in the browser's history, at the same
// address. The entry stores how many sheets deep it is, and settle() makes that
// number match the sheets that are really open:
//
// - Back was pressed: the entry is gone, so close the sheet it stood for.
// - A sheet closed by itself: its entry is left over, so step back over it.
//
// Stepping back is done by the browser a moment later, so nothing else may
// touch the history until it has finished (`moving`). It also waits a little, so
// a sheet that closes and then opens a page doesn't pull that page away again.
// Next.js never sees these steps: a "back" event would cancel a page it is loading.

interface OpenSheet {
  close: () => void;
  href: string;
}

const KEY = "sbSheet";
const WAIT_MS = 300;

const sheets: OpenSheet[] = [];
let moving = false;
let movingFrom = "";
let movingTimer: ReturnType<typeof setTimeout> | undefined;
let settleTimer: ReturnType<typeof setTimeout> | undefined;

const depth = () => Number(window.history.state?.[KEY]) || 0;

function settle() {
  clearTimeout(settleTimer);
  if (moving) return;
  const extra = depth() - sheets.length;
  if (extra > 0) {
    moving = true;
    movingFrom = window.location.href;
    // In case the browser refuses to move.
    movingTimer = setTimeout(() => {
      moving = false;
    }, 1000);
    window.history.go(-extra);
  } else {
    for (let d = depth() + 1; d <= sheets.length; d++) {
      window.history.pushState({ ...window.history.state, [KEY]: d }, "");
    }
  }
}

function settleSoon() {
  clearTimeout(settleTimer);
  settleTimer = setTimeout(settle, WAIT_MS);
}

function onPopState(event: PopStateEvent) {
  if (moving) {
    moving = false;
    clearTimeout(movingTimer);
    if (window.location.href === movingFrom) event.stopImmediatePropagation();
    settle();
    return;
  }
  const now = depth();
  if (now < sheets.length) {
    const closing = sheets.slice(now).reverse();
    if (closing[0].href === window.location.href) event.stopImmediatePropagation();
    closing.forEach((sheet) => sheet.close());
    // Puts the entry back if a sheet chose to stay open.
    settleSoon();
  } else if (now > sheets.length) {
    // Came back from another page onto a leftover entry.
    settle();
  }
}

if (typeof window !== "undefined") {
  // Capture, so this runs before Next.js's own listener.
  window.addEventListener("popstate", onPopState, true);
}

/** Call when a sheet opens. `close` runs when Back is pressed. */
export function registerSheet(close: () => void) {
  const sheet: OpenSheet = { close, href: window.location.href };
  sheets.push(sheet);
  settle();
  return {
    /** Only the top sheet listens to Escape and Tab. */
    isTop: () => sheets[sheets.length - 1] === sheet,
    release: () => {
      const i = sheets.indexOf(sheet);
      if (i >= 0) sheets.splice(i, 1);
      settleSoon();
    },
  };
}
