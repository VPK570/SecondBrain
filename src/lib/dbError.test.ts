import { readdirSync, readFileSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { describeDbError, migrationFor, toLoadError } from "./dbError";

const MIGRATIONS = path.resolve(__dirname, "../../docs/migrations");

describe("toLoadError", () => {
  it.each([
    ["42703", "column tasks.recurrence_rule does not exist", "011_recurrence.sql"],
    ["42703", 'column "client_id" of relation "tasks" does not exist', "016_capture_client_id.sql"],
    ["42703", "column projects_1.notes does not exist", "003_add_missing_columns.sql"],
    ["PGRST204", "Could not find the 'calendar_ids' column of 'user_settings' in the schema cache", "013_calendar_read.sql"],
    ["42P01", 'relation "public.habit_logs" does not exist', "005_habits.sql"],
    ["PGRST205", "Could not find the table 'public.notes' in the schema cache", "017_notes.sql"],
    ["PGRST205", "Could not find the table 'public.focus_sessions' in the schema cache", "018_focus_sessions.sql"],
    ["PGRST202", "Could not find the function public.consume_ai_quota(p_limit) in the schema cache", "012_ai_usage.sql"],
    ["42501", "permission denied for table tasks", "019_grants.sql"],
  ])("%s: %s", (code, message, migration) => {
    expect(toLoadError({ code, message })).toEqual({
      kind: "needs-migration",
      migration,
      message: `Your database needs an update: run docs/migrations/${migration} in the Supabase SQL Editor.`,
    });
  });

  it("still says the database is behind when the column is new to us", () => {
    const e = toLoadError({ code: "42703", message: "column gadgets.size does not exist" });
    expect(e.kind).toBe("needs-migration");
    expect(e.migration).toBeUndefined();
    expect(e.message).toContain("gadgets.size");
  });

  it("does not mistake a refused row for missing grants", () => {
    const e = toLoadError({ code: "42501", message: 'new row violates row-level security policy for table "tasks"' });
    expect(e.kind).toBe("unknown");
  });

  it("recognizes a dead connection and a dead sign-in", () => {
    expect(toLoadError({ code: "", message: "TypeError: Failed to fetch" }).kind).toBe("offline");
    expect(toLoadError(new TypeError("Load failed")).kind).toBe("offline");
    expect(toLoadError({ code: "PGRST303", message: "JWT expired" }).kind).toBe("signed-out");
  });

  it("never shows an empty or HTML message", () => {
    expect(toLoadError(null).message).toBe("The server didn't answer properly. Try again in a minute.");
    expect(toLoadError({ message: "<html><body>502</body></html>" }).message).not.toContain("<");
  });
});

describe("describeDbError", () => {
  it("keeps the database's own words for anything unusual", () => {
    expect(describeDbError({ code: "23514", message: "violates check constraint" })).toBe("violates check constraint");
    expect(describeDbError({ code: "42703", message: "column tasks.recurrence_rule does not exist" })).toContain("011_recurrence.sql");
  });
});

describe("the migration map", () => {
  // Written later by other work; the names are reserved.
  const planned = ["017_notes.sql", "018_focus_sessions.sql"];
  const files = readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql"));
  const strip = (sql: string) => sql.replace(/--.*$/gm, "");

  it("names a file for every column and table the migrations add, and that file adds it", () => {
    let checked = 0;
    files.forEach((file) => {
      const sql = strip(readFileSync(path.join(MIGRATIONS, file), "utf8"));
      const statements = sql.match(/alter table (\w+)\s+add column if not exists (\w+)/gi) ?? [];
      statements.forEach((statement) => {
        const [, table, column] = statement.match(/alter table (\w+)\s+add column if not exists (\w+)/i)!;
        const named = migrationFor(`column ${table}.${column} does not exist`);
        expect(named, `${table}.${column}`).toBeDefined();
        const source = strip(readFileSync(path.join(MIGRATIONS, named!), "utf8"));
        expect(source, `${named} adds ${table}.${column}`).toMatch(new RegExp(`alter table ${table}\\s+add column if not exists ${column}\\b`, "i"));
        checked++;
      });
      (sql.match(/create table (?:if not exists )?(\w+)/gi) ?? []).forEach((statement) => {
        const table = statement.split(/\s+/).pop()!;
        if (table === "inbox_dumps") return; // the old inbox, no longer read
        const named = migrationFor(`relation "public.${table}" does not exist`);
        expect(named === file || planned.indexOf(file) !== -1, `${table} is created in ${file}, not ${named}`).toBe(true);
        checked++;
      });
    });
    expect(checked).toBeGreaterThan(30);
  });
});
