// Reads requests to change something the user already has. Returns null when the
// text is not one, so that "finish line photos" can still become a new task.
import { dayKey } from "@/lib/dates";
import { parseLocalDate } from "@/lib/parseLocalDate";
import { matchProject } from "@/lib/parseQuickAdd";
import { editDistance, pickThing } from "./match";
import { capital, taskPlan } from "./save";
import { allHabits, allNotes, habitDone, nextEvents, openTasks, thingsOn, type Thing } from "./things";
import type { Change, ChangePlan, Option, SmartContext, SmartPlan, UnclearPlan } from "./types";
import { addDays, atTime, clock, dayText, minutesOf, readAmount, readWhen, whenText } from "./when";

const refOf = ({ kind, id, title }: Thing) => ({ kind, id, title });
const one = (change: Change): ChangePlan => ({ kind: "change", changes: [change] });

export const saveAsNew = (text: string, ctx: SmartContext): Option => ({ label: "Save as a task", plan: taskPlan(text, ctx) });

function ask(title: string, options: Option[], over: Partial<UnclearPlan> = {}): UnclearPlan {
  return { kind: "unclear", title, lines: [], options, askAi: false, ...over };
}

/** The words clearly ask for a change, but nothing here has that name. */
function notFound(name: string, text: string, ctx: SmartContext): UnclearPlan {
  return ask(`I couldn't find “${name}”`, [saveAsNew(text, ctx)], {
    lines: ["Check the name, or save it as something new."],
    askAi: true,
  });
}

/** Up to three buttons, told apart by day when the names are the same. */
function which(items: Thing[], toPlan: (item: Thing) => ChangePlan, ctx: SmartContext, extra: Option[] = []): UnclearPlan {
  const shown = items.slice(0, 3);
  const options = shown.map((item): Option => {
    const twin = shown.some((other) => other !== item && other.title.toLowerCase() === item.title.toLowerCase());
    const when = whenText(item.at, ctx.now) || "no date";
    return { label: twin ? `${item.title}, ${item.kind === "habit" ? "habit" : when}` : item.title, plan: toPlan(item) };
  });
  return ask(items.length > 1 ? "Which one do you mean?" : `Do you mean ${items[0].title}?`, options.concat(extra));
}

const LOCKS = {
  "read-only": "This calendar can only be read, not changed.",
  invited: "Someone else made this event, so only they can change it.",
  google: "Google made this event, so it can only be changed there.",
};

function locked(item: Thing): UnclearPlan | null {
  const lock = item.event?.lock;
  return lock ? ask(`I can't change ${item.title}`, [], { lines: [LOCKS[lock]] }) : null;
}

/** Turns the item, or the few it could be, into a plan. `sure` is false when the words could mean something new. */
function decide(
  name: string,
  items: Thing[],
  toPlan: (item: Thing) => ChangePlan,
  text: string,
  ctx: SmartContext,
  { sure, orNew }: { sure: boolean; orNew: boolean }
): SmartPlan | null {
  const pick = pickThing(name, items);
  if (pick.kind === "none") return orNew ? null : notFound(name, text, ctx);
  const extra = orNew ? [saveAsNew(text, ctx)] : [];
  if (pick.kind === "some") return which(pick.items, toPlan, ctx, extra);
  if (!sure && !pick.whole) return which([pick.item], toPlan, ctx, extra);
  return locked(pick.item) ?? toPlan(pick.item);
}

// ── Several at once ──────────────────────────────────────────────────

const GROUP = /^(?:(?:everything|all|every|the rest|rest|(?:my |the )?(?:overdue|late))\b|(?:my |the )?(?:today|tonight|tomorrow)'?s? (?:tasks?|things|stuff)\b)/i;

/** "everything after 6", "all overdue tasks", "today's tasks". Null when some word doesn't fit. */
export function readGroup(text: string, ctx: SmartContext): { items: Thing[]; label: string } | null {
  if (!GROUP.test(text)) return null;
  const today = dayKey(ctx.now);
  let rest = ` ${text.toLowerCase().replace(/['’]s\b/g, "").replace(/that(?: i|’|')?s /g, "")} `;
  const take = (pattern: RegExp) => {
    const m = rest.match(pattern);
    if (m) rest = rest.replace(m[0], " ");
    return m;
  };

  const overdue = Boolean(take(/\b(?:overdue|late)\b/));
  const limit = take(/\b(after|from|before|until) ((?:\d{1,2})(?::\d\d)?\s*(?:am|pm)?|noon)(?: on(?:wards)?)?\b/);
  const part = take(/\b(?:this |in the )?(morning|afternoon|evening|tonight)\b/);
  const dayWord = take(/\b(?:on |for |due )?(today|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/);
  rest = rest.replace(/\b(?:everything|every|all|rest|of|the|my|me|open|left|undone|due|is|are|tasks?|things?|stuff|ones|to-?dos?|else)\b/g, " ");
  if (/\S/.test(rest)) return null;

  const day = dayWord ? readWhen(dayWord[1], ctx.now)?.day : null;
  if (dayWord && !day) return null;
  const limitAt = limit ? readWhen(limit[2] === "noon" ? "12pm" : limit[2], ctx.now)?.minutes : null;
  if (limit && limitAt == null) return null;

  const [from, to] = limitAt != null
    ? /after|from/.test(limit![1]) ? [limitAt, 1440] : [0, limitAt]
    : part ? { morning: [0, 720], afternoon: [720, 1020], evening: [1020, 1440], tonight: [1080, 1440] }[part[1]]! : [0, 1440];
  const timed = Boolean(limit || part);
  const planned = thingsOn(ctx, day ?? today).filter((t) => t.kind === "task");
  const late = openTasks(ctx).filter((t) => t.at.day !== null && t.at.day < today);

  const items = overdue ? late
    : timed ? planned.filter((t) => t.at.minutes !== null && t.at.minutes >= from && t.at.minutes < to)
    : day ? planned
    : late.concat(planned);
  const label = overdue ? "overdue"
    : [limitAt != null ? `${limit![1]} ${clock(limitAt)}` : part ? part[1] : "", dayText(day ?? today, ctx.now)].filter(Boolean).join(" ");
  return { items, label };
}

function groupPlan(group: { items: Thing[]; label: string }, toChange: (item: Thing) => Change): SmartPlan {
  if (!group.items.length) return { kind: "answer", title: `No tasks ${group.label}`, lines: ["There is nothing to change."] };
  return { kind: "change", changes: group.items.map(toChange) };
}

// ── One kind of change each ──────────────────────────────────────────

const movable = (ctx: SmartContext) => openTasks(ctx).concat(nextEvents(ctx));

/** "move gym to Friday", "push everything after 6 to tomorrow", "set essay for 5pm" */
function readMove(text: string, ctx: SmartContext): SmartPlan | null {
  const m = text.match(/^(move|reschedule|postpone|shift|push|delay|bump|change|set|put)\s+(.+)$/i);
  if (!m) return null;
  const strong = /^(?:move|reschedule|postpone|shift)$/i.test(m[1]);
  const body = m[2];
  const joints = /\s+(to|until|till|for|on|in)\s+/gi;
  const splits: { at: number; end: number; word: string }[] = [];
  for (let j = joints.exec(body); j; j = joints.exec(body)) {
    splits.push({ at: j.index, end: j.index + j[0].length, word: j[1].toLowerCase() });
    joints.lastIndex = j.index + 1;
  }

  for (let i = 0; i < splits.length; i++) {
    const { at, end, word } = splits[i];
    const name = body.slice(0, at);
    const goal = body.slice(end);
    // "move house on Friday" is something new, "put gym on Friday" may not be.
    if (/^(?:for|on|in)$/.test(word) && !/^(?:set|put)$/i.test(m[1])) continue;
    const to = readWhen(goal, ctx.now);
    if (to) {
      const move = (item: Thing): Change => ({ action: "move", item: refOf(item), to });
      const group = readGroup(name, ctx);
      if (group) return groupPlan(group, move);
      return decide(name, movable(ctx), (item) => one(move(item)), text, ctx, { sure: strong || word === "to", orNew: !strong });
    }
    const project = /^(?:move|put)$/i.test(m[1]) && matchProject(goal.replace(/^(?:the )?#?|\s+project$/gi, ""), ctx.projects);
    if (project && GROUP.test(name)) return ask("I can only move those to another day", [saveAsNew(text, ctx)]);
    if (project) {
      const pick = pickThing(name, openTasks(ctx));
      if (pick.kind === "one" && pick.whole) return one({ action: "edit", item: refOf(pick.item), edit: { project_id: project.id } });
    }
  }
  return null;
}

/** "push gym by an hour", "move the call 30 min later" */
function readShift(text: string, ctx: SmartContext): SmartPlan | null {
  const m = text.match(
    /^(move|reschedule|postpone|shift|push|delay|bump|bring)\s+(.+?)\s+((?:back|forward|on)\s+)?(by\s+)?((?:half an?|an?|one|two|three|four|\d+(?:\.\d+)?)[ -]?(?:minutes?|mins?|m|hours?|hrs?|h|days?|weeks?))(\s+(?:later|earlier|sooner|back|forward))?$/i
  );
  if (!m) return null;
  const [, verb, name, before, by, length, after] = m;
  if (!before && !by && !after && !/^(?:push|delay|postpone|bump)$/i.test(verb)) return null;
  const amount = readAmount(length)!;
  const words = `${before ?? ""}${after ?? ""}`;
  const sign = /earlier|sooner/i.test(words) || (/forward/i.test(words) && !/^push$/i.test(verb)) ? -1 : 1;
  const { now } = ctx;

  const later = (item: Thing): SmartPlan => {
    const { day, minutes } = item.at;
    const today = dayKey(now);
    if (amount.unit === "day") {
      const from = parseLocalDate(day && day > today ? day : today);
      const to = addDays(from, sign * amount.n);
      return one({ action: "move", item: refOf(item), to: { day: dayKey(to < parseLocalDate(today) ? parseLocalDate(today) : to), minutes: null } });
    }
    if (minutes === null || !day) return ask(`When should ${item.title} be?`, [], { lines: ["It has no time yet, so say one, such as “move it to 6 pm”."] });
    const shifted = atTime(day, minutes + sign * amount.n);
    // Half an hour later than something long gone is still in the past, so count from now.
    const at = shifted > now ? shifted : new Date(now.getTime() + (sign > 0 ? amount.n : 0) * 60_000);
    return one({ action: "move", item: refOf(item), to: { day: dayKey(at), minutes: minutesOf(at) } });
  };

  const pick = pickThing(name, movable(ctx));
  if (pick.kind === "none") return /^(?:move|reschedule|postpone|shift)$/i.test(verb) ? notFound(name, text, ctx) : null;
  if (pick.kind === "one") return locked(pick.item) ?? later(pick.item);
  const plans = pick.items.map((item) => ({ item, plan: later(item) })).filter(({ plan }) => plan.kind === "change");
  return plans.length ? which(plans.map(({ item }) => item), (item) => later(item) as ChangePlan, ctx) : notFound(name, text, ctx);
}

/** "postpone dentist": it doesn't say to when. */
function readOpenMove(text: string, ctx: SmartContext): SmartPlan | null {
  const m = text.match(/^(?:reschedule|postpone|move|push|delay)\s+(.+)$/i);
  if (!m) return null;
  const pick = pickThing(m[1], movable(ctx));
  if (pick.kind !== "one" || !pick.whole) return null;
  const { item } = pick;
  const to = (days: number): ChangePlan => one({ action: "move", item: refOf(item), to: { day: dayKey(addDays(ctx.now, days)), minutes: null } });
  const toMonday = ((8 - ctx.now.getDay()) % 7) || 7;
  const options = [{ label: "Tomorrow", plan: to(1) }].concat(toMonday > 1 ? [{ label: "Monday", plan: to(toMonday) }] : []);
  return locked(item) ?? ask(`When should ${item.title} be?`, options, { lines: ["Pick a day, or say it with one, such as “to Friday 5pm”."] });
}

/** "snooze gym for an hour", "snooze essay until tomorrow" */
function readSnooze(text: string, ctx: SmartContext): SmartPlan | null {
  const m = text.match(/^snooze\s+(.+?)(?:\s+(?:for|until|till|to|by)\s+(.+))?$/i);
  if (!m) return null;
  const { now } = ctx;
  let until: Date | null = new Date(now.getTime() + 60 * 60_000);
  if (m[2]) {
    const amount = readAmount(m[2]);
    const to = amount ? null : readWhen(m[2], now);
    if (amount) until = amount.unit === "day" ? addDays(now, amount.n) : new Date(now.getTime() + amount.n * 60_000);
    else if (!to) return null;
    else until = atTime(to.day ?? dayKey(now), to.minutes ?? 0);
    if (to && !to.day && until <= now) until = atTime(dayKey(addDays(now, 1)), to.minutes!);
    if (until <= now) return null;
  }
  const at = until.toISOString();
  return decide(m[1], openTasks(ctx), (item) => one({ action: "snooze", item: refOf(item), until: at }), text, ctx, { sure: true, orNew: true });
}

/** "rename gym to swimming", "make essay high priority" */
function readEdit(text: string, ctx: SmartContext): SmartPlan | null {
  const named = text.match(/^rename\s+(.+?)\s+(?:to|as)\s+(.+)$/i);
  if (named) {
    const title = capital(named[2].trim());
    return decide(named[1], movable(ctx), (item) => one({ action: "edit", item: refOf(item), edit: { title } }), text, ctx, { sure: true, orNew: false });
  }
  const changed = text.match(/^change\s+(.+?)\s+to\s+(.+)$/i);
  const pick = changed && !readWhen(changed[2], ctx.now) ? pickThing(changed[1], openTasks(ctx)) : null;
  if (pick?.kind === "one" && pick.whole) {
    const title = capital(changed![2].trim());
    return ask(`Rename ${pick.item.title}, or save something new?`, [
      { label: `Rename to ${title}`, plan: one({ action: "edit", item: refOf(pick.item), edit: { title } }) },
      saveAsNew(text, ctx),
    ]);
  }
  const ranked = text.match(/^(?:make|set|mark)\s+(.+?)\s+(?:as\s+|to\s+)?(?:(high|medium|low)(?: priority)?|(urgent|important))$/i);
  if (!ranked) return null;
  const priority = (ranked[2]?.toLowerCase() ?? "high") as "low" | "medium" | "high";
  return decide(ranked[1], openTasks(ctx), (item) => one({ action: "edit", item: refOf(item), edit: { priority } }), text, ctx, { sure: true, orNew: true });
}

/** "make gym 7pm" or "finish essay by Friday" could be a new plan or the one that is there, so it asks. */
function readMake(text: string, ctx: SmartContext): SmartPlan | null {
  const m = text.match(/^(?:make|do|finish|complete)\s+(.+)$/i);
  if (!m) return null;
  const words = m[1].split(" ");
  for (let i = 1; i < words.length; i++) {
    const to = readWhen(words.slice(i).join(" "), ctx.now);
    if (!to) continue;
    const pick = pickThing(words.slice(0, i).join(" "), movable(ctx));
    if (pick.kind !== "one" || !pick.whole) return null;
    return ask(`Move ${pick.item.title}, or save something new?`, [
      { label: `Move to ${whenText(to, ctx.now)}`, plan: one({ action: "move", item: refOf(pick.item), to }) },
      saveAsNew(text, ctx),
    ]);
  }
  return null;
}

/** "delete the essay", "cancel gym". The box always asks before it deletes. */
function readDelete(text: string, ctx: SmartContext): SmartPlan | null {
  const m = text.match(/^(delete|trash|scrap|get rid of|remove|cancel|drop)\s+(.+)$/i);
  if (!m) return null;
  const [, verb, name] = m;
  const remove = (item: Thing): Change => ({ action: "delete", item: refOf(item) });
  const orNew = /^(?:remove|cancel|drop)$/i.test(verb);

  const note = name.match(/^(?:the |my )?notes? (?:about |on |called |titled |with )?(.+)$/i);
  if (note) return decide(note[1], allNotes(ctx), (item) => one(remove(item)), text, ctx, { sure: true, orNew });
  const some = readGroup(name, ctx);
  if (some && /\b(?:overdue|late|after|before|today|tomorrow|\w+day)\b/i.test(name)) return groupPlan(some, remove);
  if (some) return ask("That is a lot to delete at once", [], { lines: ["Name the ones you mean, or say “delete overdue tasks”."] });
  return decide(name, movable(ctx), (item) => one(remove(item)), text, ctx, { sure: true, orNew });
}

/** "finished the maths sheet", "gym done", "finish essay" */
function readFinish(text: string, ctx: SmartContext): SmartPlan | null {
  const said = text.match(/^(?:i(?:'ve|’ve| have)?\s+)?(?:(?:just|already|finally)\s+)*(?:finished|completed|did|done)\s+(?:with\s+)?(.+)$/i);
  const marked = text.match(/^(?:mark|tick|check)\s+(?:off\s+(.+)|(.+?)\s+(?:off|(?:as\s+)?(?:done|complete|completed|finished)))$/i) ?? text.match(/^tick\s+(.+)$/i);
  const trailing = /^(?:get|be|when|until|if|after|before|not)\b/i.test(text) ? null : text.match(/^(.+?)\s+(?:is\s+|are\s+|was\s+)?(?:done|finished|completed)$/i);
  const order = text.match(/^(?:finish|complete)\s+(?:off\s+)?(.+)$/i);
  const name = said?.[1] ?? marked?.[1] ?? marked?.[2] ?? trailing?.[1] ?? order?.[1];
  if (!name) return null;

  // "Finish" is also how people start a new task. The other forms can only mean one thing.
  const orNew = !said && !marked && !trailing;
  const finish = (item: Thing): Change => ({ action: "finish", item: refOf(item) });
  const some = /\s/.test(name) || /^everything$/i.test(name) ? readGroup(name, ctx) : null;
  if (some) return groupPlan(some, finish);

  const bare = orNew ? name : name.replace(/\s+(?:today|now|already|finally|just now)$/i, "");
  const plan = decide(bare, openTasks(ctx).concat(allHabits(ctx)), (item) => one(finish(item)), text, ctx, { sure: !orNew, orNew });
  if (plan?.kind === "change" && plan.changes[0].item.kind === "habit") {
    const habit = ctx.habits.filter((h) => h.id === plan.changes[0].item.id)[0];
    if (habitDone(ctx, habit, dayKey(ctx.now))) return { kind: "answer", title: `${habit.name} is already done today`, lines: [] };
  }
  return plan;
}

const VERBS = ["move", "reschedule", "postpone", "shift", "push", "delay", "snooze", "rename", "delete", "remove", "cancel", "finish", "finished", "complete", "completed", "mark"];

export const startsLikeChange = (text: string) => VERBS.indexOf(text.toLowerCase().split(" ")[0]) !== -1;

/** "finsh the essay": the same text with the first word spelled right, or null if it isn't a slip. */
function fixVerb(text: string): string | null {
  const [first] = text.toLowerCase().split(" ");
  if (first.length < 4 || VERBS.indexOf(first) !== -1) return null;
  const letters = (w: string) => w.split("").sort().join("");
  const verb = VERBS.filter((v) => editDistance(first, v) === 1 && (v.length >= 6 || letters(v) === letters(first)))[0];
  return verb ? verb + text.slice(first.length) : null;
}

/** Any of the above. `maybe`: it ended in a question mark, so offer it instead of doing it. */
export function readChange(text: string, ctx: SmartContext, maybe = false): SmartPlan | null {
  const fixed = fixVerb(text);
  const plan = fixed ? readAny(fixed, ctx) : readAny(text, ctx);
  // With a slip in the first word, only a name that is there proves what was meant.
  if (fixed && plan?.kind === "unclear" && plan.askAi) return null;
  if (!maybe || plan?.kind !== "change") return plan;
  return ask("Shall I do that?", [{ label: "Yes, do it", plan }]);
}

function readAny(text: string, ctx: SmartContext): SmartPlan | null {
  return (
    readSnooze(text, ctx) ??
    readEdit(text, ctx) ??
    readShift(text, ctx) ??
    readMove(text, ctx) ??
    readOpenMove(text, ctx) ??
    readMake(text, ctx) ??
    readDelete(text, ctx) ??
    readFinish(text, ctx)
  );
}
