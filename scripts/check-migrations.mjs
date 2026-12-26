import { readFileSync, readdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { parse } from "dotenv";

const probes = {
  "001": "projects.id",
  "002": "tasks.priority",
  "003": "tasks.updated_at",
  "005": "habits.id",
  "006": "user_settings.user_id",
  "007": "subjects.id",
  "008": "tasks.scheduled_for",
  "009": "tasks.checklist",
  "010": "user_secrets.user_id",
  "011": "tasks.recurrence_rule",
  "012": "ai_usage.user_id",
  "013": "user_settings.calendar_ids",
  "014": "daily_briefs.user_id",
  "015": "push_subscriptions.id",
  "016": "tasks.client_id",
};

async function probe(url, key, field, request) {
  const [table, column] = field.split(".");
  const endpoint = new URL(`/rest/v1/${table}`, url);
  endpoint.searchParams.set("select", column);
  endpoint.searchParams.set("limit", "0");
  try {
    const response = await request(endpoint, {
      method: "GET",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    });
    if (response.ok) return "present";
    if ([401, 403].includes(response.status)) return "permission denied";
    const { code } = await response.json();
    if (code === "42501") return "permission denied";
    if (["42703", "42P01", "PGRST204", "PGRST205"].includes(code)) return "missing";
  } catch {
    // Avoid logging response bodies, connection details or credentials.
  }
  return "check failed";
}

export async function check(files, url, key, request = fetch, log = console.log) {
  let failed = false;
  for (const file of [...files].sort()) {
    const id = file.split("_")[0];
    if (id === "004") {
      log(`${file}: check Realtime publication manually`);
      continue;
    }
    const field = probes[id];
    const status = field ? await probe(url, key, field, request) : "unknown migration";
    log(`${file}: ${status}`);
    if (status !== "present") failed = true;
  }
  return failed ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const settings = parse(readFileSync(".env.local"));
    const url = new URL(settings.NEXT_PUBLIC_SUPABASE_URL);
    const key = settings.SUPABASE_SERVICE_ROLE_KEY;
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (!key || !(url.protocol === "https:" || (local && url.protocol === "http:"))) {
      throw new Error();
    }
    const files = readdirSync("docs/migrations").filter(name => name.endsWith(".sql"));
    if (!files.length) throw new Error();
    process.exitCode = await check(files, url, key);
  } catch {
    console.error("Check .env.local settings and the docs/migrations directory.");
    process.exitCode = 1;
  }
}
