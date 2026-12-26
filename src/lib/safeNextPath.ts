/**
 * Where to go after signing in. `next` comes from the address bar, so only a
 * plain path on this site is accepted; anything else goes to the home page.
 */
export function safeNextPath(next: string | null, origin: string): string {
  // "//host" and "/\host" are other sites, and browsers drop tabs and line breaks
  // before reading an address.
  if (!next || !/^\/(?!\/)/.test(next) || /[\\\u0000-\u001f\u007f]/.test(next)) return "/";
  try {
    const url = new URL(next, origin);
    // "/.//host" only turns into "//host" once it has been read.
    if (url.origin !== new URL(origin).origin || url.pathname.startsWith("//")) return "/";
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return "/";
  }
}
