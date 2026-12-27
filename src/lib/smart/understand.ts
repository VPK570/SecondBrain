// Works out what someone wants from the words they typed or said. Runs on the
// device, needs no network and changes nothing: it only returns a plan.
import * as chrono from "chrono-node";
import { answerQuestion, isQuestion } from "./answer";
import { readChange, saveAsNew, startsLikeChange } from "./change";
import { capital, notePlan, taskPlan } from "./save";
import { changedMind, withoutFillers } from "./speech";
import { splitThings } from "./split";
import type { NewThing, SavePlan, SmartContext, SmartPlan, UnclearPlan } from "./types";
import { prepare } from "./when";

/** Anything longer was pasted, and is something to keep rather than something to do. */
const LONG_TEXT = 1200;

const POLITE = /^(?:(?:hey|hi|hello|ok|okay|yo)\b[,!]?\s+)?(?:tikk\b[,:!]?\s*)?(?:(?:can|could|would|will) you\s+(?:please\s+)?|please\s+|pls\s+|plz\s+)?/i;
const THANKS = /[,\s]+(?:please|pls|plz|thanks|thank you|thx)[.!]*$/i;

/** Takes off "hey Tikk, can you please …". `asked`: it was put as a favour, so its "?" means nothing. */
function plainWords(input: string): { text: string; asked: boolean } {
  const text = input.length > LONG_TEXT ? input : withoutFillers(input);
  const start = text.match(POLITE)?.[0] ?? "";
  const asked = /\b(?:can|could|would|will) you\b/i.test(start);
  let rest = text.slice(start.length).replace(THANKS, "").trim();
  if (asked) rest = rest.replace(/\s*\?+$/, "");
  return rest ? { text: rest, asked } : { text, asked: false };
}

/** Two dates, several sentences or several lines: more than one thing in one go. */
function isSeveral(text: string, ctx: SmartContext): boolean {
  const lines = text.split("\n").filter((l) => l.trim());
  if (lines.length > 1 || text.length > 180) return true;
  if ((text.match(/[a-z\u00c0-\uffff]{2,}[.!?](?=\s+\S)/gi) ?? []).length > 1) return true;
  if (!/[,;]|\b(?:and|then|also)\b/i.test(text)) return false;
  return chrono.parse(prepare(text, ctx.now), ctx.now, { forwardDate: true }).length > 1;
}

const SEVERAL = "That sounds like more than one thing";
const THINKING: UnclearPlan = { kind: "unclear", title: "I'm not sure what you mean", lines: [], options: [], askAi: true };

/** "note: …", "idea …", "task: …", "event: …" */
function readPrefix(text: string, ctx: SmartContext): SmartPlan | null {
  const m = text.match(/^(note to self|note down|make a note(?: that| of)?|take a note|new note|note|idea|task|to-?do|new task|add (?:a )?task|event|new event)(?:\s*[:\-–]\s*|\s*,\s*|\s+)([\s\S]+)$/i);
  if (!m) return null;
  const word = m[1].toLowerCase();
  const marked = /^\S+(?: \S+)*?\s*[:\-–,]/.test(text.slice(0, m[0].length - m[2].length + 1).trim()) || /[:\-–,]\s*$/.test(text.slice(0, text.length - m[2].length));
  if (word === "note" && !marked && /^(?:taking|pads?|books?|cards?)\b/i.test(m[2])) return null;
  if (/note/.test(word)) return notePlan(m[2].replace(/^that\s+/i, ""));
  // "idea generation for the club" isn't an idea yet.
  if (word === "idea") return marked || /^(?:for|about|to|a|an|the|that)\b/i.test(m[2]) ? notePlan(m[2], "idea") : null;
  if (/event/.test(word)) return marked || word === "new event" ? taskPlan(m[2], ctx, { asEvent: true }) : null;
  // "task force meeting" is a name, "task: …" is an instruction.
  return marked || /\s/.test(word) ? taskPlan(m[2].replace(/^to\s+/i, ""), ctx) : null;
}

/** "remind me to …", "I need to …", "remember that …" */
function readWish(text: string, ctx: SmartContext): SmartPlan | null {
  const later = text.match(/^remind me\s+(.*?)\s*\bto\s+(.+)$/i);
  if (later) return taskPlan(`${later[2]} ${later[1]}`.trim(), ctx);
  const about = text.match(/^remind me\s+(?:about|of)\s+(.+)$/i);
  if (about) return taskPlan(about[1], ctx);
  const todo = text.match(/^(?:remember to|don['’]?t (?:let me )?forget to|(?:i )?(?:need|have|got|want) to|i(?:['’]ve)? (?:must|gotta|got to|should)|gotta|have got to|add)\s+(.+)$/i);
  if (todo && !/^add\b/i.test(text)) return taskPlan(todo[1], ctx);
  const added = text.match(/^(?:add|put|schedule)\s+(.+?)\s+(?:to|on|in)\s+(?:my |the )?(calendar|tasks?|list|task list|to-?do(?: list)?|to-?dos)\b\s*(.*)$/i);
  if (added) return taskPlan(`${added[1]} ${added[3]}`.trim(), ctx, { asEvent: /calendar/i.test(added[2]) });
  const keep = text.match(/^remember\s+(?:that\s+)?(.+)$/i);
  return keep ? notePlan(keep[1]) : null;
}

/** "The wifi password is …" is something to know, not something to do. */
const isFact = (text: string) => /^(?:the|my|our|his|her|their|\S+['’]s)\s+(?:\S+\s+){1,5}?(?:is|are|was|were|=)\s+\S/i.test(text);

/** Null for an empty box. */
export function understand(input: string, ctx: SmartContext): SmartPlan | null {
  const whole = input.trim();
  if (!whole) return null;
  const { text, asked } = plainWords(whole);

  const prefixed = readPrefix(text, ctx);
  // A note is kept in their own words.
  const verbatim = prefixed?.kind === "save" && ["note", "idea"].includes(prefixed.things[0].type);
  // Before anything is saved or changed: "move gym to 6, no wait, 7" isn't 6.
  if (!verbatim && whole.length <= LONG_TEXT && changedMind(text)) {
    return { ...THINKING, title: "You changed your mind halfway", question: !asked && isQuestion(text) };
  }
  if (prefixed) return prefixed;
  if (whole.length > LONG_TEXT) return notePlan(whole);
  const talk = whole.match(/^(?:(hi|hey|hello|yo|hii+)|(thanks|thank you|thx|ty|nice|great|cool|ok|okay|bye))(?:\s+(?:tikk|there))?[\s!.]*$/i);
  if (talk) return { kind: "answer", title: talk[1] ? "Hey! What's on your mind?" : "Any time", lines: [] };
  if (/^[^\w\u00c0-\uffff]+$/.test(whole)) return { ...THINKING, title: "I need a few words", askAi: false };

  const wish = readWish(text, ctx);
  const bare = text.replace(/\s*[?]+$/, "").replace(/[.!]+$/, "");
  const maybe = bare !== text && /\?$/.test(text);
  const asking = !asked && !wish && isQuestion(text);

  // Before anything is changed: "finish the sheet and call mom" is more than finishing the sheet.
  if (!asking && !isQuestion(bare) && splitThings(text, ctx.now).length > 1) return { ...THINKING, title: SEVERAL };

  const mayChange = !wish && !isQuestion(bare);
  if (mayChange && !ctx.ready.tasks && startsLikeChange(bare)) {
    return { ...THINKING, title: "I can't see your tasks yet", lines: ["They haven't loaded, so I can't change them. Try again in a moment."], options: [saveAsNew(text, ctx)], askAi: false };
  }
  const change = mayChange ? readChange(bare, ctx, maybe) : null;
  if (change) {
    // "… and also …" and "… except …" need more care than a pattern can give.
    if (/\b(?:except|instead|unless|but not|and (?:move|delete|finish|push|cancel|mark))\b/i.test(bare)) return { ...THINKING, options: [saveAsNew(text, ctx)] };
    return change;
  }

  if (asking) {
    return (
      answerQuestion(text, ctx) ?? { ...THINKING, title: "I don't know that one", lines: ["Ask me about your day, your tasks, your free time or your notes."], question: true }
    );
  }
  if (isSeveral(text, ctx) && !wish) return { ...THINKING, title: SEVERAL };
  if (wish) return wish;

  const plan = taskPlan(text, ctx);
  const [thing] = plan.things;
  if (!/\s/.test(text) && !thing.due_date) {
    return {
      kind: "unclear",
      title: `Is “${text.length > 40 ? `${text.slice(0, 40)}…` : text}” a task or a note?`,
      lines: ["Only unclear things ask you."],
      options: [{ label: "Task", plan }, { label: "Note", plan: notePlan(text) }],
      askAi: false,
    };
  }
  if (isFact(text) && !thing.due_date) return notePlan(capital(text));
  return plan;
}

/**
 * Several new things without help from the AI. Null when it is one thing, or when
 * a part isn't something new: changing things on half an understanding is worse than asking.
 */
export function splitPlan(input: string, ctx: SmartContext): SavePlan | null {
  const { text } = plainWords(input.trim());
  const parts = changedMind(text) ? [] : splitThings(text, ctx.now);
  if (parts.length < 2) return null;
  const things: NewThing[] = [];
  for (const part of parts) {
    const plan = understand(part, ctx);
    if (plan?.kind !== "save") return null;
    things.push(...plan.things);
  }
  return { kind: "save", things };
}

/** What to keep the words as when the user, not the box, decides. */
export function planAs(type: "task" | "note", input: string, ctx: SmartContext): SmartPlan {
  const { text } = plainWords(input.trim());
  const bare = text.replace(/^(?:note|idea|task|to-?do)\s*[:\-–,]\s*/i, "");
  return type === "note" ? notePlan(bare) : taskPlan(bare, ctx);
}
