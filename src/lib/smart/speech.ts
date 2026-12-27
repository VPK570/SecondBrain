// How people really talk: "umm call mom at 5, no wait, 6".

/** "um 5" stays: that is how other languages say "at 5". */
const FILLERS = /(^|[\s,.])(?:u+m+(?!\s+\d)|u+h+m*|e+r+m+|h+m{2,})(?:\s*(?:,|\.{2,}|…))*(?=[\s.!?]|$)/gi;

/** Takes out the umms. A text that is nothing else stays as it is. */
export function withoutFillers(text: string): string {
  const rest = text
    .replace(FILLERS, "$1")
    .replace(/[^\S\n]{2,}/g, " ")
    .replace(/^[\s,.]+/, "")
    .trim();
  return rest || text;
}

const WHEN = "(?:\\d[\\d:.]*(?:\\s*[ap]\\.?m\\b\\.?)?|today|tonight|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day|morning|afternoon|evening|night)";
const CHANGED_MIND = [
  /\b(?:no,? wait|wait,? no|oh wait|i mean|or rather|scratch that|never mind|on second thoughts?|changed my mind)\b/i,
  /\bi don['’]?t need (?:that|it)\b/i,
  // "I actually need to …" takes nothing back.
  /\S{2,},?\s+actually\b/i,
  // "at 5 no 6", but not "flat no 6".
  new RegExp(`\\b${WHEN},?\\s+(?:no|sorry|not)\\b,?\\s+(?:(?:at|on)\\s+)?${WHEN}`, "i"),
  new RegExp(`\\S\\s+(?:no,?\\s+)?make (?:it|that)\\s+(?:(?:at|on)\\s+)?${WHEN}`, "i"),
];

/** They took something back, and only what they settled on counts. No pattern can sort that out. */
export const changedMind = (text: string): boolean => CHANGED_MIND.some((pattern) => pattern.test(text));
