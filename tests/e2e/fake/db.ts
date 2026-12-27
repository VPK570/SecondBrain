/**
 * A small stand-in for Supabase's REST API. It understands the filters the app
 * uses and keeps rows in memory, so the browser tests never reach a real project.
 */
export type Row = Record<string, unknown>;

export interface DbRequest {
  method: string;
  url: URL;
  headers: Record<string, string>;
  body: unknown;
}

export interface DbAnswer {
  status: number;
  body: unknown;
  headers?: Record<string, string>;
}

const DEFAULTS: Record<string, () => Row> = {
  tasks: () => ({ status: "todo", priority: null, due_date: null, project_id: null, is_unsure: false, checklist: [] }),
  projects: () => ({ status: "active", notes: null }),
  inbox_items: () => ({ state: "inbox", source: "typed", suggested_type: null, extracted_data: {}, converted_task_id: null, processed_at: null }),
  notes: () => ({ title: "", body: "", pinned: false, found_again: false, source_inbox_id: null }),
  habits: () => ({ icon: "", frequency: "daily", target_count: 1, archived_at: null }),
  habit_logs: () => ({ count: 1, notes: null }),
  focus_sessions: () => ({ task_id: null, ended_at: null }),
};

const NOT_FILTERS = ["select", "order", "limit", "offset", "on_conflict", "columns"];
const DAY = /^\d{4}-\d\d-\d\d/;

/** Splits "a,and(b,c),d" at the commas that aren't inside brackets. */
function split(list: string): string[] {
  const parts = [""];
  let depth = 0;
  for (const char of list) {
    if (char === "(") depth++;
    if (char === ")") depth--;
    if (char === "," && depth === 0) parts.push("");
    else parts[parts.length - 1] += char;
  }
  return parts;
}

function compare(a: unknown, b: string): number {
  if (typeof a === "number") return a - Number(b);
  const text = String(a);
  if (DAY.test(text) && DAY.test(b)) return Date.parse(text) - Date.parse(b);
  return text < b ? -1 : text > b ? 1 : 0;
}

function matches(value: unknown, test: string): boolean {
  if (test.startsWith("not.")) return !matches(value, test.slice(4));
  const dot = test.indexOf(".");
  const [how, wanted] = [test.slice(0, dot), test.slice(dot + 1)];
  if (how === "is") return String(value ?? null) === wanted;
  // As in SQL, nothing can be said about a missing value.
  if (value === null || value === undefined) return false;
  switch (how) {
    case "eq":
      return compare(value, wanted) === 0;
    case "neq":
      return compare(value, wanted) !== 0;
    case "gt":
      return compare(value, wanted) > 0;
    case "gte":
      return compare(value, wanted) >= 0;
    case "lt":
      return compare(value, wanted) < 0;
    case "lte":
      return compare(value, wanted) <= 0;
    case "in":
      return split(wanted.slice(1, -1)).some((item) => item.replace(/^"|"$/g, "") === String(value));
    case "ilike": {
      const pattern = wanted.replace(/[.+^${}()|[\]]/g, "\\$&").replace(/(?<!\\)[%*]/g, ".*").replace(/(?<!\\)_/g, ".");
      return new RegExp(`^${pattern}$`, "is").test(String(value));
    }
    default:
      throw new Error(`The fake database doesn't know the filter "${test}"`);
  }
}

/** One part of an or=() or and=() list. */
function matchesPart(row: Row, part: string): boolean {
  const group = part.match(/^(and|or)\((.*)\)$/);
  if (group) return group[1] === "and" ? split(group[2]).every((p) => matchesPart(row, p)) : split(group[2]).some((p) => matchesPart(row, p));
  const dot = part.indexOf(".");
  return matches(row[part.slice(0, dot)], part.slice(dot + 1));
}

export class FakeDb {
  private made = 0;
  /** Tables that answer with an error, as when a migration is missing or the server is down. */
  broken: Record<string, { status: number; code: string; message: string }> = {};

  constructor(
    public tables: Record<string, Row[]>,
    private now: () => string
  ) {}

  private newId(): string {
    return `00000000-0000-4000-9000-${String(++this.made).padStart(12, "0")}`;
  }

  private find(table: string, params: URLSearchParams): Row[] {
    let rows = this.tables[table].slice();
    params.forEach((value, column) => {
      if (NOT_FILTERS.includes(column)) return;
      if (column === "or" || column === "and") rows = rows.filter((row) => matchesPart(row, `${column}${value}`));
      else rows = rows.filter((row) => matches(row[column], value));
    });
    return rows;
  }

  private withProject(table: string, params: URLSearchParams, rows: Row[]): Row[] {
    if (table !== "tasks" || !params.get("select")?.includes("projects")) return rows;
    return rows.map((row) => {
      const project = this.tables.projects.find((p) => p.id === row.project_id);
      return { ...row, projects: project ? { id: project.id, title: project.title } : null };
    });
  }

  private insert(table: string, incoming: Row[], params: URLSearchParams, prefer: string): Row[] | DbAnswer {
    const onConflict = (params.get("on_conflict") ?? "id").split(",");
    const saved: Row[] = [];
    for (const values of incoming) {
      const now = this.now();
      const row: Row = { id: this.newId(), created_at: now, updated_at: now, ...DEFAULTS[table]?.(), ...values };
      const known = this.tables[table].find((r) => onConflict.every((column) => r[column] === row[column]));
      if (!known) {
        this.tables[table].push(row);
        saved.push(row);
      } else if (prefer.includes("merge-duplicates")) {
        saved.push(Object.assign(known, values));
      } else if (!prefer.includes("ignore-duplicates")) {
        return { status: 409, body: { code: "23505", message: "duplicate key value violates unique constraint" } };
      }
    }
    return saved;
  }

  handle({ method, url, headers, body }: DbRequest): DbAnswer {
    const table = url.pathname.split("/").pop() ?? "";
    const broken = this.broken[table];
    if (broken) return { status: broken.status, body: { code: broken.code, message: broken.message } };
    if (url.pathname.includes("/rpc/")) return { status: 200, body: 1 };
    if (!this.tables[table]) return { status: 404, body: { code: "PGRST205", message: `Could not find the table 'public.${table}'` } };

    const params = url.searchParams;
    const prefer = headers.prefer ?? "";
    let rows: Row[];
    if (method === "POST") {
      const result = this.insert(table, ([] as Row[]).concat(body as Row | Row[]), params, prefer);
      if (!Array.isArray(result)) return result;
      rows = result;
    } else {
      rows = this.find(table, params);
      if (method === "PATCH") rows.forEach((row) => Object.assign(row, { updated_at: this.now() }, body as Row));
      if (method === "DELETE") this.tables[table] = this.tables[table].filter((row) => !rows.includes(row));
    }

    if (method === "GET" || method === "HEAD") {
      const total = rows.length;
      const order = (params.get("order") ?? "").split(",").filter(Boolean).map((part) => part.split("."));
      rows.sort((a, b) => {
        for (const [column, direction] of order) {
          const [x, y] = [a[column] ?? null, b[column] ?? null];
          if (x === y) continue;
          const result = x === null ? 1 : y === null ? -1 : compare(x, String(y));
          if (result) return direction === "desc" ? -result : result;
        }
        return 0;
      });
      const from = Number(params.get("offset") ?? 0);
      rows = rows.slice(from, params.has("limit") ? from + Number(params.get("limit")) : undefined);
      return this.reply(this.withProject(table, params, rows), headers, 200, { "content-range": `${from}-${from + rows.length}/${total}` });
    }
    if (!prefer.includes("return=representation")) return { status: method === "POST" ? 201 : 204, body: null };
    return this.reply(this.withProject(table, params, rows), headers, method === "POST" ? 201 : 200);
  }

  /** .single() asks for one object instead of a list. */
  private reply(rows: Row[], headers: Record<string, string>, status: number, extra?: Record<string, string>): DbAnswer {
    if (!(headers.accept ?? "").includes("vnd.pgrst.object")) return { status, body: rows, headers: extra };
    if (rows.length === 1) return { status, body: rows[0], headers: extra };
    return { status: 406, body: { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned" } };
  }
}
