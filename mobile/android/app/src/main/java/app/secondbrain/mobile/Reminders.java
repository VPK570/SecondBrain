package app.secondbrain.mobile;

import android.app.Notification;
import android.content.Context;
import android.net.Uri;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * On-time reminders that work with the app closed and offline.
 *
 * REMINDERS holds what has not rung yet, oldest first. LIVE holds what rang and was not answered, or
 * was snoozed. "next" is when a live one rings again, or 0 for never.
 */
final class Reminders {

    /** Android allows 500 alarms per app. The rest are added as earlier ones ring or the app opens. */
    private static final int AHEAD = 60;
    private static final int MAX_STORED = 1000;
    static final long SNOOZE_MS = 10 * 60_000L;
    private static final long REPEAT_MS = 5 * 60_000L;
    private static final int REPEATS = 6;
    /** A reminder missed by more than this, such as while the phone was off, is not shown any more. */
    private static final long LATE_MS = 60 * 60_000L;
    private static final long FORGET_MS = 24 * 60 * 60_000L;
    private static final int NOTICE = 2;

    private static final String TASK = "task";
    private static final String EVENT = "event";
    private static final String HABIT = "habit";
    /** The id of the one reminder that stands for several habits. It can't be ticked off as one. */
    static final String ALL_HABITS = "habits";

    private Reminders() {}

    /**
     * Replaces the whole set. An item whose time has passed never rings, but it says that the item is
     * still open, so its notification, repeats and snooze stay. Anything missing from the list goes.
     */
    static void sync(Context c, JSONArray incoming) {
        synchronized (Store.LOCK) {
            long now = System.currentTimeMillis();
            Set<String> notRungYet = new HashSet<>();
            for (JSONObject r : objects(Store.list(c, Store.REMINDERS))) notRungYet.add(address(r));

            List<JSONObject> next = new ArrayList<>();
            Set<String> open = new HashSet<>();
            Set<String> seen = new HashSet<>();
            for (JSONObject raw : objects(incoming)) {
                JSONObject r = clean(raw);
                if (r == null || !seen.add(address(r))) continue;
                if (TASK.equals(kind(r)) && Actions.waiting(c, "done", kind(r), id(r))) continue;
                if (at(r) <= now) open.add(key(r));
                // One that is due this very moment may still be on its way from the alarm clock.
                if (at(r) > now || (at(r) > now - LATE_MS && notRungYet.contains(address(r)))) next.add(r);
            }
            Collections.sort(next, Comparator.comparingLong(Reminders::at));
            if (next.size() > MAX_STORED) next = next.subList(0, MAX_STORED);

            JSONObject live = Store.map(c, Store.LIVE);
            for (String key : keys(live)) {
                JSONObject r = live.optJSONObject(key);
                boolean keep = r != null
                    && at(r) > now - FORGET_MS
                    && (open.contains(key) || Actions.waiting(c, "snooze", kind(r), id(r)));
                if (keep) continue;
                live.remove(key);
                Notices.manager(c).cancel(key, NOTICE);
            }
            Store.save(c, Store.LIVE, live);
            Store.save(c, Store.REMINDERS, new JSONArray(next));
            Store.prefs(c).edit().putString(Store.ZONE, TimeZone.getDefault().getID()).apply();
            arm(c);
        }
    }

    /** Sets the next alarms and removes the ones that are no longer wanted. */
    static void arm(Context c) {
        synchronized (Store.LOCK) {
            Map<String, Long> wanted = new HashMap<>();
            JSONObject live = Store.map(c, Store.LIVE);
            for (String key : keys(live)) {
                JSONObject r = live.optJSONObject(key);
                long next = r == null ? 0 : r.optLong("next");
                if (next > 0) wanted.put(Notices.uri("again", kind(r), id(r)).toString(), next);
            }
            int room = AHEAD;
            for (JSONObject r : objects(Store.list(c, Store.REMINDERS))) {
                if (room-- <= 0) break;
                wanted.put(address(r), at(r));
            }
            JSONArray before = Store.list(c, Store.ARMED);
            for (int i = 0; i < before.length(); i++) {
                String old = before.optString(i);
                if (!wanted.containsKey(old)) Notices.cancelAlarm(c, Uri.parse(old));
            }
            Store.save(c, Store.ARMED, new JSONArray(wanted.keySet()));
            for (Map.Entry<String, Long> e : wanted.entrySet()) Notices.alarm(c, Uri.parse(e.getKey()), e.getValue());
        }
    }

    /** After a restart, an app update, or a change of the clock or the time zone. */
    static void restore(Context c) {
        synchronized (Store.LOCK) {
            long now = System.currentTimeMillis();
            String oldId = Store.prefs(c).getString(Store.ZONE, null);
            TimeZone zone = TimeZone.getDefault();
            boolean moved = oldId != null && !oldId.equals(zone.getID());
            TimeZone old = moved ? TimeZone.getTimeZone(oldId) : zone;

            List<JSONObject> next = new ArrayList<>();
            for (JSONObject r : objects(Store.list(c, Store.REMINDERS))) {
                // A habit belongs to a time on the clock, so 20:00 stays 20:00 in the new time zone.
                if (moved && HABIT.equals(kind(r))) Store.put(r, "at", at(r) + old.getOffset(at(r)) - zone.getOffset(at(r)));
                if (at(r) > now - LATE_MS) next.add(r);
            }
            Collections.sort(next, Comparator.comparingLong(Reminders::at));
            Store.save(c, Store.REMINDERS, new JSONArray(next));
            Store.prefs(c).edit().putString(Store.ZONE, zone.getID()).apply();
            arm(c);
        }
    }

    static void clear(Context c) {
        synchronized (Store.LOCK) {
            for (String key : keys(Store.map(c, Store.LIVE))) Notices.manager(c).cancel(key, NOTICE);
            Store.prefs(c).edit().remove(Store.LIVE).remove(Store.REMINDERS).apply();
            arm(c);
        }
    }

    /** The alarm for a reminder went off. */
    static void ring(Context c, Uri uri) {
        synchronized (Store.LOCK) {
            JSONObject rang = null;
            JSONArray rest = new JSONArray();
            for (JSONObject r : objects(Store.list(c, Store.REMINDERS))) {
                if (rang == null && address(r).equals(uri.toString())) rang = r;
                else rest.put(r);
            }
            if (rang != null) {
                Store.save(c, Store.REMINDERS, rest);
                boolean important = rang.optBoolean("important");
                Store.put(rang, "left", important ? REPEATS : 0);
                Store.put(rang, "next", important ? System.currentTimeMillis() + REPEAT_MS : 0L);
                keep(c, rang);
                show(c, rang, false);
            }
            arm(c);
        }
    }

    /** An important one was not answered yet, or a snooze is over. */
    static void ringAgain(Context c, String key) {
        synchronized (Store.LOCK) {
            JSONObject r = Store.map(c, Store.LIVE).optJSONObject(key);
            if (r != null && r.optLong("next") > 0) {
                boolean snoozed = r.optBoolean("snoozed");
                int left = snoozed ? (r.optBoolean("important") ? REPEATS : 0) : r.optInt("left") - 1;
                Store.put(r, "snoozed", false);
                Store.put(r, "left", left);
                Store.put(r, "next", left > 0 ? System.currentTimeMillis() + REPEAT_MS : 0L);
                keep(c, r);
                show(c, r, !snoozed);
            }
            arm(c);
        }
    }

    static void done(Context c, String key) {
        synchronized (Store.LOCK) {
            JSONObject r = answered(c, key);
            if (r == null) return;
            if (TASK.equals(kind(r))) {
                NowLine.remove(c, id(r));
                forgetTask(c, id(r));
            } else {
                arm(c);
            }
            Actions.add(c, "done", kind(r), id(r));
        }
    }

    /** A finished task has nothing left to say. */
    static void forgetTask(Context c, String taskId) {
        synchronized (Store.LOCK) {
            String key = TASK + "/" + taskId;
            answered(c, key);
            JSONArray rest = new JSONArray();
            for (JSONObject r : objects(Store.list(c, Store.REMINDERS))) if (!key(r).equals(key)) rest.put(r);
            Store.save(c, Store.REMINDERS, rest);
            arm(c);
        }
    }

    static void snooze(Context c, String key) {
        synchronized (Store.LOCK) {
            JSONObject r = answered(c, key);
            if (r == null) return;
            Store.put(r, "snoozed", true);
            Store.put(r, "next", System.currentTimeMillis() + SNOOZE_MS);
            keep(c, r);
            arm(c);
            Actions.add(c, "snooze", kind(r), id(r));
        }
    }

    /** "Start" opens the app, and the clock is already running by the time it is there. */
    static void start(Context c, String key) {
        synchronized (Store.LOCK) {
            JSONObject r = answered(c, key);
            if (r == null) return;
            arm(c);
            NowLine.start(c, id(r), r.optString("title"));
            Actions.add(c, "start", kind(r), id(r));
        }
    }

    /** Tapped, or "Got it". That is an answer, so an important one stops repeating. */
    static void seen(Context c, String key) {
        synchronized (Store.LOCK) {
            if (answered(c, key) != null) arm(c);
        }
    }

    /** Swiped away. An important one comes back until it gets a real answer. */
    static void swiped(Context c, String key) {
        synchronized (Store.LOCK) {
            JSONObject r = Store.map(c, Store.LIVE).optJSONObject(key);
            if (r != null && r.optLong("next") == 0) answered(c, key);
        }
    }

    private static JSONObject answered(Context c, String key) {
        JSONObject live = Store.map(c, Store.LIVE);
        JSONObject r = live.optJSONObject(key);
        Notices.manager(c).cancel(key, NOTICE);
        if (r == null) return null;
        live.remove(key);
        Store.save(c, Store.LIVE, live);
        return r;
    }

    private static void keep(Context c, JSONObject r) {
        JSONObject live = Store.map(c, Store.LIVE);
        Store.put(live, key(r), r);
        Store.save(c, Store.LIVE, live);
    }

    private static void show(Context c, JSONObject r, boolean repeat) {
        String kind = kind(r);
        String id = id(r);
        String text = EVENT.equals(kind) ? "Coming up." : HABIT.equals(kind) ? "Still open today." : "It is time.";
        if (repeat) text = "Still waiting for your answer.";
        Notification.Builder b = Notices.builder(c, r.optBoolean("important") ? Notices.CH_IMPORTANT : Notices.CH_REMIND)
            .setLargeIcon(HABIT.equals(kind) ? Sprite.potto(1, 12) : Sprite.tikk(12))
            .setContentTitle(r.optString("title"))
            .setContentText(text)
            .setCategory(Notification.CATEGORY_REMINDER)
            .setShowWhen(true)
            .setWhen(at(r))
            .setContentIntent(Notices.open(c, Notices.uri("open", kind, id)))
            .setDeleteIntent(Notices.press(c, Notices.uri("swiped", kind, id)));
        if (EVENT.equals(kind)) b.addAction(Notices.button(c, "Got it", Notices.press(c, Notices.uri("seen", kind, id))));
        else if (!ALL_HABITS.equals(id)) b.addAction(Notices.button(c, "Done", Notices.press(c, Notices.uri("done", kind, id))));
        b.addAction(Notices.button(c, "Snooze 10 min", Notices.press(c, Notices.uri("snooze", kind, id))));
        if (TASK.equals(kind)) b.addAction(Notices.button(c, "Start", Notices.open(c, Notices.uri("start", kind, id))));
        Notices.manager(c).notify(key(r), NOTICE, b.build());
    }

    /** A copy with only the fields we use, or null if it can't be a reminder. */
    private static JSONObject clean(JSONObject raw) {
        String id = Store.text(raw, "id");
        String title = Store.text(raw, "title");
        long at = raw.optLong("at");
        if (id == null || title == null || at <= 0) return null;
        String kind = raw.optString("kind");
        if (!EVENT.equals(kind) && !HABIT.equals(kind)) kind = TASK;
        return Store.of("id", id, "kind", kind, "title", title, "at", at, "important", raw.optBoolean("important"));
    }

    private static String id(JSONObject r) {
        return r.optString("id");
    }

    private static String kind(JSONObject r) {
        return r.optString("kind");
    }

    private static long at(JSONObject r) {
        return r.optLong("at");
    }

    /** One entry per task, event or habit. */
    private static String key(JSONObject r) {
        return kind(r) + "/" + id(r);
    }

    /** One per ring: the same habit rings on many days. */
    private static String address(JSONObject r) {
        return Notices.uri("ring", kind(r), id(r), String.valueOf(at(r))).toString();
    }

    private static List<JSONObject> objects(JSONArray a) {
        List<JSONObject> out = new ArrayList<>();
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (o != null) out.add(o);
        }
        return out;
    }

    private static List<String> keys(JSONObject o) {
        List<String> out = new ArrayList<>();
        for (Iterator<String> it = o.keys(); it.hasNext();) out.add(it.next());
        return out;
    }
}
