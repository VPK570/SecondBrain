// Finds the separate things in one breath: "submit the form then call mom at 5
// and also buy milk". Speech comes without commas, so it goes by the words.
import * as chrono from "chrono-node";

/** Where one thing can end and the next begin. The words in between belong to neither. */
const JOINT = /(?:\s*[;\n]+\s*|[.!?]+\s+|\s*,\s*|\s+(?:and|then|also|plus|after that|next)\s+)(?:(?:and|then|also|plus|after that)\s+)*/gi;

/** Things to do start with a verb. Words that are as often a noun need more to go on. */
const VERBS =
  "apply|arrange|ask|attend|bring|build|buy|call|cancel|change|charge|check|clean|close|collect|complete|confirm|contact|cook|create|decide|delete|discuss|do|download|draft|drink|drop|eat|email|enrol|enroll|fill|find|finish|fix|get|give|go|hand in|help|install|invite|join|learn|leave|lock|mail|make|meet|message|move|organi[sz]e|pack|pay|phone|pick|practi[cs]e|prepare|print|push|put|read|recharge|refill|remove|renew|repair|replace|reply|reschedule|research|return|revise|ring|scan|schedule|sell|send|set|share|sign|solve|sort|start|stretch|study|submit|switch|take|talk|tell|text|throw|tidy|transfer|try|turn|update|upload|visit|wake|wash|whatsapp|withdraw|work on|write";
const NEW_THING = new RegExp(
  `^(?:(?:please|also|then)\\s+)*(?:(?:${VERBS})|book (?:an?|the|my|tickets?|flights?)|order (?:an?|the|some|my)|plan (?:an?|the|my)|water (?:the|my)|remind me|remember|don['’]?t (?:let me )?forget|make sure|note(?: that|:)|add|i(?:['’]ve| have)? (?:need|have|got|must|should|gotta|want))\\s+\\S`,
  "i"
);

const words = (text: string) => text.trim().split(/\s+/).filter(Boolean);
const datesIn = (text: string, now: Date) => chrono.parse(text, now, { forwardDate: true });
const hasDay = (date: chrono.ParsedResult) => date.start.isCertain("day") || date.start.isCertain("weekday");

const withoutDates = (text: string, now: Date) =>
  words(datesIn(text, now).reduce((left, date) => left.replace(date.text, " "), text)).join(" ");

/** A name and its own time: "dentist at 5". "Tuesday at 9" has no name, so it belongs to what came before. */
const isDated = (text: string, now: Date) =>
  datesIn(text, now).length > 0 && /[\w\u00c0-\uffff]/.test(withoutDates(text, now).replace(/\b(?:at|on|by|from|to|till|until|in|the|for)\b/gi, " "));

/** "Remind me tomorrow" is still waiting for what to do. */
const OPEN = /^(?:please\s+)?(?:remind me|remember|don['’]?t (?:let me )?forget|make sure|i(?:['’]ve| have)? (?:need|have|got|must|should|gotta|want))(?: to)?$/i;

/** Places where one thing may end: a joining word, or a day or time with a new thing right behind it. */
function borders(text: string, now: Date): { start: number; end: number; joined: boolean }[] {
  const joints = Array.from(text.matchAll(JOINT)).map((m) => ({ start: m.index, end: m.index + m[0].length, joined: true }));
  const dates = datesIn(text, now).map(({ index, text: date }) => {
    const start = index + date.length;
    return { start, end: start + (text.slice(start).match(/^\s*/)?.[0].length ?? 0), joined: false };
  });
  return joints.concat(dates).sort((a, b) => a.start - b.start);
}

/** The parts, in the order they were said. One part when it is a single thing. */
export function splitThings(text: string, now: Date): string[] {
  const parts: string[] = [];
  let from = 0;
  const cut = (to: number, next: number) => {
    parts.push(text.slice(from, to).trim());
    from = next;
  };
  for (const { start, end, joined } of borders(text, now)) {
    if (start <= from) continue;
    const before = text.slice(from, start).trim();
    // Up to the next place it could end, so a later date isn't taken for this one's.
    const after = text.slice(end).split(JOINT)[0] ?? "";
    // "Read and review chapter 3" is one thing: "read" alone says nothing.
    if (words(before).length < 2) continue;
    const dated = isDated(before, now);
    if (joined ? NEW_THING.test(after) || (dated && isDated(after, now)) : dated && !OPEN.test(withoutDates(before, now)) && NEW_THING.test(after)) cut(start, end);
  }
  cut(text.length, text.length);
  return shareDay(parts.filter(Boolean), now);
}

/** "Tomorrow call mom and buy milk": a day said first counts for all of it, unless a part names its own. */
function shareDay(parts: string[], now: Date): string[] {
  if (parts.length < 2) return parts;
  const [first] = parts;
  const lead = datesIn(first, now)[0];
  if (!lead || lead.index > 0 || !hasDay(lead) || lead.start.isCertain("hour")) return parts;
  const rest = first.slice(lead.text.length).replace(/^[\s,]+/, "");
  if (!rest) return parts;
  // Only the day: "tomorrow morning go to the bank and call mom at 5" doesn't mean 5 am.
  const day = lead.text.toLowerCase().replace(/\s+(?:morning|afternoon|evening|night)$/, "");
  const withDay = (part: string, words: string) => (datesIn(part, now).some(hasDay) ? part : `${part} ${words}`);
  return [withDay(rest, lead.text.toLowerCase()), ...parts.slice(1).map((part) => withDay(part, day))];
}
