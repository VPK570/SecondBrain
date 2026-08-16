"use client";

import { useRouter } from "next/navigation";
import { User, Bell, Palette, Link, LogOut, ChevronRight } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

const sections = [
  {
    title: "Account",
    items: [
      { icon: User, label: "Profile", description: "Manage your account details" },
      { icon: Bell, label: "Notifications", description: "Configure alert preferences" },
      { icon: Palette, label: "Appearance", description: "Theme and display settings" },
    ],
  },
  {
    title: "Integrations",
    items: [
      { icon: Link, label: "Google Calendar", description: "Sync deadlines and meetings", connected: true },
      { icon: Link, label: "Slack", description: "Import messages and threads", connected: false },
      { icon: Link, label: "Gemini AI", description: "AI brain dump processing", connected: true },
    ],
  },
];

export default function SettingsPage() {
  const router = useRouter();
  const supabase = createClient();

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.push("/login");
  }

  return (
    <div className="w-full max-w-[1200px] mx-auto px-margin-mobile md:px-margin-desktop py-md">
      {/* Header */}
      <div className="mb-lg">
        <h2 className="font-headline-lg text-headline-lg text-foreground tracking-tight mb-xs">
          Settings
        </h2>
        <p className="font-body-md text-body-md text-muted-foreground">
          Configure your Second Brain experience.
        </p>
      </div>

      {/* Settings Sections */}
      <div className="flex flex-col gap-gutter max-w-2xl">
        {sections.map((section) => (
          <div key={section.title} className="surface-1 rounded-lg overflow-hidden">
            <div className="px-md py-sm border-b border-outline-variant bg-surface-container-low">
              <h3 className="font-headline-md text-headline-md text-foreground font-medium">
                {section.title}
              </h3>
            </div>
            <div className="flex flex-col">
              {section.items.map((item) => (
                <button
                  key={item.label}
                  className="flex items-center gap-md px-md py-sm hover:bg-surface-container-high transition-colors text-left border-b border-outline-variant/50 last:border-b-0"
                >
                  <item.icon className="w-5 h-5 text-muted-foreground shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="font-body-md text-body-md text-foreground">
                      {item.label}
                    </p>
                    <p className="font-label-md text-label-md text-muted-foreground">
                      {item.description}
                    </p>
                  </div>
                  {"connected" in item && (
                    <span
                      className={`font-label-md text-label-md px-xs py-[2px] rounded ${
                        item.connected
                          ? "bg-primary-container/10 text-primary"
                          : "bg-surface-container-high text-muted-foreground"
                      }`}
                    >
                      {item.connected ? "Connected" : "Not connected"}
                    </span>
                  )}
                  <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                </button>
              ))}
            </div>
          </div>
        ))}

        {/* Danger Zone */}
        <div className="surface-1 rounded-lg overflow-hidden border-destructive/30">
          <div className="px-md py-sm border-b border-outline-variant bg-surface-container-low">
            <h3 className="font-headline-md text-headline-md text-destructive font-medium">
              Danger Zone
            </h3>
          </div>
          <button
            onClick={handleSignOut}
            className="flex items-center gap-md px-md py-sm hover:bg-destructive/10 transition-colors text-left w-full"
          >
            <LogOut className="w-5 h-5 text-destructive shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="font-body-md text-body-md text-foreground">Sign Out</p>
              <p className="font-label-md text-label-md text-muted-foreground">
                Log out of your account
              </p>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}
