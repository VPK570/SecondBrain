import { NextResponse, type NextRequest } from "next/server";

/** The Android app's own screens are served from here, inside the phone. */
const APP_ORIGIN = "https://localhost";

/** Supabase's session cookie, which may be split into numbered parts. */
const SESSION_COOKIE = /^sb-.+-auth-token(\.\d+)?$/;

/**
 * API routes answer for themselves: each one checks the user and returns 401.
 * Here we only let the Android app's origin read the answers. It signs in with
 * a bearer token, so cookies are never allowed across origins.
 */
function api(request: NextRequest) {
  const fromApp = request.headers.get("origin") === APP_ORIGIN;
  const preflight = request.method === "OPTIONS" && request.headers.has("access-control-request-method");
  const response = fromApp && preflight ? new NextResponse(null, { status: 204 }) : NextResponse.next();

  response.headers.append("Vary", "Origin");
  if (!fromApp) return response;
  response.headers.set("Access-Control-Allow-Origin", APP_ORIGIN);
  if (preflight) {
    response.headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
    response.headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
    response.headers.set("Access-Control-Max-Age", "7200");
  } else {
    response.headers.set("Access-Control-Expose-Headers", "Content-Disposition");
  }
  return response;
}

function redirect(request: NextRequest, path: string) {
  return NextResponse.redirect(new URL(path, request.url));
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname.startsWith("/api/")) return api(request);

  // Project pages used to be /projects/<id>.
  const project = pathname.match(/^\/projects\/([^/]+)$/);
  if (project) return redirect(request, `/project?id=${project[1]}`);
  // Analytics became the Done page.
  if (pathname === "/analytics") return redirect(request, "/done");

  // Pages hold no data, so this is only a shortcut that saves signed-out
  // visitors a blank screen. SessionGate and Row Level Security do the real
  // check. Never redirect away from /login here: with an expired cookie the
  // two would send the visitor back and forth.
  const open = pathname === "/login" || pathname.startsWith("/auth");
  if (open || process.env.NODE_ENV === "development") return NextResponse.next();
  const hasSession = request.cookies.getAll().some((cookie) => SESSION_COOKIE.test(cookie.name));
  return hasSession ? NextResponse.next() : redirect(request, "/login");
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.json|offline.html|robots.txt|sw.js|worker-.*\\.js|api/push/tick|workbox-.*\\.js|swe-worker-.*\\.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
