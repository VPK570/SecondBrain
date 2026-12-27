import { Icon } from "@/components/retro";
import { isNative } from "@/lib/native";

/**
 * Starts the Google Calendar connection. Only the website can ask Google, so
 * the Android app opens it in the browser, which signs people in first.
 */
export function ConnectCalendar({ children }: { children: string }) {
  const native = isNative();
  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/+$/, "");
  return (
    <a
      href={`${native ? site : ""}/api/google-calendar/auth`}
      target={native ? "_blank" : undefined}
      rel={native ? "noopener noreferrer" : undefined}
      className="pixel-box inline-flex min-h-[44px] items-center gap-2 bg-event px-3.5 font-pixel text-pixel text-on-fill active:translate-y-[3px]"
    >
      <Icon name="link" size={19} />
      {children}
    </a>
  );
}
