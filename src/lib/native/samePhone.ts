// Which web push subscriptions belong to the phone the app runs on. The website in
// Chrome and the app don't share anything, so their browser names are all there is.

const isAndroidPhone = (agent: string) => /\bAndroid\b/.test(agent) && /\bMobile\b/.test(agent);

/** "SM-S921B" from "…; Android 16; SM-S921B Build/…)". Chrome writes "K" for every phone, which says nothing. */
function model(agent: string): string | null {
  const found = /Android [\d.]+; (?:SAMSUNG )?([^;)]+?)(?: Build\/[^;)]*)?[;)]/.exec(agent)?.[1].trim();
  return found && found !== "K" && !/^(Mobile|wv|rv:)/.test(found) ? found : null;
}

/** True if a browser with the name `theirs` can be on the phone whose app has the name `mine`. */
export function maybeSamePhone(theirs: string | null, mine: string): boolean {
  if (!theirs || !isAndroidPhone(theirs)) return false;
  const a = model(theirs);
  const b = model(mine);
  return a === null || b === null || a === b;
}
