import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { pushConfigured, sendToUser } from "@/lib/push/send";

/** POST /api/push/test → sends a test notification to all of the user's devices. */
export async function POST() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!pushConfigured()) return NextResponse.json({ error: "Push is not configured on the server" }, { status: 503 });

  try {
    const delivered = await sendToUser(supabase, user.id, {
      title: "Second Brain",
      body: "Notifications are working.",
      url: "/today",
      tag: "test",
    });
    if (!delivered) return NextResponse.json({ error: "No device accepted the notification" }, { status: 404 });
    return NextResponse.json({ delivered });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
