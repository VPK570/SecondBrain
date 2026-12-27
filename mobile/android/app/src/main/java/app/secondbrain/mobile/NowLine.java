package app.secondbrain.mobile;

import android.app.Notification;
import android.app.NotificationManager;
import android.content.Context;
import android.net.Uri;
import android.text.format.DateFormat;
import java.util.Date;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * The always-visible "Now / Next" line, in the notifications and on the widget.
 *
 * It holds the current block and the ones after it, so it moves on by itself while the app is closed.
 * A block is {title, taskId?, next?, startsAt?, endsAt?, timer?}, with times in milliseconds.
 */
final class NowLine {

    private static final int NOTICE = 1;
    private static final int MAX_BLOCKS = 40;
    /** The address of the alarm at the next start or end. */
    private static final String TURN = "now-turn";

    private NowLine() {}

    static void set(Context c, JSONArray blocks) {
        synchronized (Store.LOCK) {
            JSONArray clean = new JSONArray();
            for (int i = 0; i < blocks.length() && clean.length() < MAX_BLOCKS; i++) {
                JSONObject b = blocks.optJSONObject(i);
                String title = Store.text(b, "title");
                if (title == null) continue;
                clean.put(Store.of(
                    "title", title,
                    "taskId", Store.text(b, "taskId"),
                    "next", Store.text(b, "next"),
                    "startsAt", b.optLong("startsAt"),
                    "endsAt", b.optLong("endsAt"),
                    "timer", b.optBoolean("timer")
                ));
            }
            Store.save(c, Store.NOW, clean);
            render(c);
        }
    }

    /** Counts up from now. The blocks after it stay, so the line knows what comes next. */
    static void start(Context c, String taskId, String title) {
        synchronized (Store.LOCK) {
            JSONArray rest = without(Store.list(c, Store.NOW), taskId);
            JSONArray blocks = new JSONArray();
            JSONObject after = firstOpen(rest);
            blocks.put(Store.of(
                "title", title,
                "taskId", taskId,
                "next", after == null ? null : after.optString("title"),
                "startsAt", System.currentTimeMillis(),
                "endsAt", 0L,
                "timer", true
            ));
            for (int i = 0; i < rest.length(); i++) if (!rest.optJSONObject(i).optBoolean("timer")) blocks.put(rest.opt(i));
            Store.save(c, Store.NOW, blocks);
            render(c);
        }
    }

    /** Takes a task off the line, because it is done or its timer stopped. */
    static void remove(Context c, String taskId) {
        synchronized (Store.LOCK) {
            Store.save(c, Store.NOW, without(Store.list(c, Store.NOW), taskId));
            render(c);
        }
    }

    /** A button on the line: "done", "start" or "stop". */
    static void press(Context c, String what, String taskId) {
        synchronized (Store.LOCK) {
            JSONObject now = current(c);
            if (now == null || !taskId.equals(Store.text(now, "taskId"))) return;
            if ("start".equals(what)) start(c, taskId, now.optString("title"));
            else remove(c, taskId);
            if ("done".equals(what)) Reminders.forgetTask(c, taskId);
            Actions.add(c, what, "task", taskId);
        }
    }

    /** Swiped away, which Android 14 and up allow. It stays away until the block changes. */
    static void hide(Context c) {
        synchronized (Store.LOCK) {
            JSONObject now = current(c);
            if (now != null) Store.prefs(c).edit().putString(Store.NOW_HIDDEN, identity(now)).apply();
        }
    }

    /** The block that is on, or else the next one. Null when there is nothing left. */
    static JSONObject current(Context c) {
        return firstOpen(Store.list(c, Store.NOW));
    }

    static boolean upcoming(JSONObject block) {
        return !block.optBoolean("timer") && block.optLong("startsAt") > System.currentTimeMillis();
    }

    /** What to do instead of scrolling: "Now: Gym" or "Next: Gym", or null. */
    static String hint(Context c) {
        JSONObject now = current(c);
        if (now == null) return null;
        return (upcoming(now) ? "Next: " : "Now: ") + now.optString("title");
    }

    /** What the clock on the line shows: the moment it counts to or from, or 0 for no clock. */
    static long clock(JSONObject block) {
        if (block.optBoolean("timer") || upcoming(block)) return block.optLong("startsAt");
        return block.optLong("endsAt");
    }

    static String second(Context c, JSONObject block) {
        if (upcoming(block)) return "Starts at " + DateFormat.getTimeFormat(c).format(new Date(block.optLong("startsAt")));
        String next = Store.text(block, "next");
        return next == null ? null : "Next: " + next;
    }

    static void render(Context c) {
        synchronized (Store.LOCK) {
            NotificationManager nm = Notices.manager(c);
            JSONObject now = current(c);
            Uri turn = Notices.uri(TURN);
            if (now == null) {
                nm.cancel(NOTICE);
                Notices.cancelAlarm(c, turn);
                Store.prefs(c).edit().remove(Store.NOW).remove(Store.NOW_HIDDEN).apply();
            } else {
                long clock = clock(now);
                // The line changes when the block starts or ends. A running timer only ends by hand.
                if (clock > 0 && !now.optBoolean("timer")) Notices.alarm(c, turn, clock);
                else Notices.cancelAlarm(c, turn);
                if (!identity(now).equals(Store.prefs(c).getString(Store.NOW_HIDDEN, null))) nm.notify(NOTICE, build(c, now, clock));
            }
            NowWidget.refresh(c);
        }
    }

    private static Notification build(Context c, JSONObject now, long clock) {
        boolean timer = now.optBoolean("timer");
        String taskId = Store.text(now, "taskId");
        Notification.Builder b = Notices.builder(c, Notices.CH_NOW)
            .setLargeIcon(Sprite.tikk(12))
            .setContentTitle((upcoming(now) ? "Next: " : timer ? "Doing: " : "Now: ") + now.optString("title"))
            .setContentText(second(c, now))
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setContentIntent(Notices.open(c, Notices.uri("open", "now")))
            .setDeleteIntent(Notices.press(c, Notices.uri("now-hide")));
        if (clock > 0) b.setShowWhen(true).setWhen(clock).setUsesChronometer(true).setChronometerCountDown(!timer);
        else b.setShowWhen(false);
        if (taskId != null) {
            b.addAction(Notices.button(c, "Done", Notices.press(c, Notices.uri("now-done", taskId))));
            String other = timer ? "stop" : "start";
            b.addAction(Notices.button(c, timer ? "Stop" : "Start", Notices.press(c, Notices.uri("now-" + other, taskId))));
        }
        return b.build();
    }

    private static String identity(JSONObject block) {
        return block.optString("title") + "|" + block.optLong("startsAt") + "|" + block.optBoolean("timer");
    }

    private static JSONObject firstOpen(JSONArray blocks) {
        long now = System.currentTimeMillis();
        for (int i = 0; i < blocks.length(); i++) {
            JSONObject b = blocks.optJSONObject(i);
            if (b == null) continue;
            long end = b.optLong("endsAt");
            if (b.optBoolean("timer") || end == 0 || end > now) return b;
        }
        return null;
    }

    private static JSONArray without(JSONArray blocks, String taskId) {
        JSONArray rest = new JSONArray();
        for (int i = 0; i < blocks.length(); i++) {
            JSONObject b = blocks.optJSONObject(i);
            if (b != null && !taskId.equals(Store.text(b, "taskId"))) rest.put(b);
        }
        return rest;
    }
}
