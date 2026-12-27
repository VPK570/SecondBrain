// Builds the web screens as plain files for the Android app, into mobile/www.
//
//   npm run mobile:web          (from the project root, after "npm ci")
//
// Needs these variables, from the environment or from .env.local:
//   NEXT_PUBLIC_SUPABASE_URL
//   NEXT_PUBLIC_SUPABASE_ANON_KEY
//   NEXT_PUBLIC_SITE_URL        the website whose /api the app calls, with https://
//
// Next.js can't export a project that has API routes or middleware. So this builds
// a copy without them and never touches your files, even if you stop it halfway.
// The copy sits inside the project, because that way it finds node_modules by itself.

import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const mobile = dirname(fileURLToPath(import.meta.url));
const root = dirname(mobile);
const work = join(mobile, ".web-build");
const www = join(mobile, "www");

const COPY = [
  "src",
  "public",
  "package.json",
  "tsconfig.json",
  "next.config.mjs",
  "postcss.config.mjs",
  "tailwind.config.ts",
];

/** Parts that need a server, and the website's service worker. */
const LEAVE_OUT = [
  /^src\/app\/api$/,
  /^src\/app\/auth\/callback$/,
  /^src\/middleware\.ts$/,
  /^src\/worker$/,
  /\.test\.tsx?$/,
  /^public\/(sw|workbox-.*|worker-.*|swe-worker-.*)\.js(\.map)?$/,
  /^public\/offline\.html$/,
];

const NEEDED = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "NEXT_PUBLIC_SITE_URL"];

function stop(message) {
  console.error(`\nmobile:web: ${message}`);
  process.exit(1);
}

/** Only the public values. The other lines of .env.local are server secrets. */
function publicSettings() {
  const file = join(root, ".env.local");
  const saved = existsSync(file) ? parseEnv(readFileSync(file, "utf8")) : {};
  const settings = {};
  for (const name of NEEDED) settings[name] = (process.env[name] || saved[name] || "").trim();
  const missing = NEEDED.filter((name) => !settings[name]);
  if (missing.length) stop(`set ${missing.join(", ")} first (see mobile/README.md).`);
  // Android blocks plain http from the app's https pages.
  if (!settings.NEXT_PUBLIC_SITE_URL.startsWith("https://")) stop("NEXT_PUBLIC_SITE_URL has to start with https://");
  settings.NEXT_PUBLIC_SITE_URL = settings.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "");
  return settings;
}

function copyProject() {
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });
  for (const name of COPY) {
    cpSync(join(root, name), join(work, name), {
      recursive: true,
      filter: (from) => {
        const path = relative(root, from).split(sep).join("/");
        return !LEAVE_OUT.some((rule) => rule.test(path));
      },
    });
  }
}

function build(settings) {
  const next = createRequire(join(root, "package.json")).resolve("next/dist/bin/next");
  const child = spawn(process.execPath, [next, "build"], {
    cwd: work,
    stdio: "inherit",
    env: { ...process.env, ...settings, NODE_ENV: "production", BUILD_FOR_PHONE: "1", NEXT_TELEMETRY_DISABLED: "1" },
  });
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => child.kill(signal));
  return new Promise((done, failed) => {
    child.on("error", failed);
    child.on("exit", (code, signal) => (code === 0 ? done() : failed(new Error(`next build ended with ${signal ?? code}`))));
  });
}

const settings = publicSettings();
let problem = null;
try {
  copyProject();
  await build(settings);
  const out = join(work, "out");
  if (!existsSync(join(out, "index.html"))) throw new Error("the build made no index.html");
  rmSync(www, { recursive: true, force: true });
  renameSync(out, www);
  const pages = readdirSync(www).filter((name) => name.endsWith(".html"));
  console.log(`\nmobile/www is ready: ${pages.length} pages. Next: cd mobile && npx cap sync android`);
} catch (error) {
  problem = error;
} finally {
  rmSync(work, { recursive: true, force: true });
}
if (problem) stop(problem.message);
