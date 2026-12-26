package app.secondbrain.mobile;

import android.app.AppOpsManager;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.os.Build;
import android.os.Process;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/**
 * Time spent in each app between two moments, counted from "this screen opened" and "this screen
 * closed" events. Android's ready-made daily totals are quicker, but they don't fit a chosen range.
 */
final class Usage {

    /** How far back to look for the start of something that was already open. */
    private static final long LOOK_BACK_MS = 3 * 60 * 60_000L;

    /** Milliseconds per package. */
    final Map<String, Long> spent = new HashMap<>();
    /** Packages on the screen at the end of the range. */
    final Set<String> onScreen = new HashSet<>();

    private final long from;
    private final Map<String, Long> openSince = new HashMap<>();
    /** "package/screen" for each open one. An app is on the screen while any of its screens is. */
    private final Set<String> openScreens = new HashSet<>();
    private final Map<String, Integer> pausedNotStopped = new HashMap<>();

    private Usage(long from) {
        this.from = from;
    }

    @SuppressWarnings("deprecation")
    static boolean granted(Context c) {
        AppOpsManager ops = c.getSystemService(AppOpsManager.class);
        int mode = Build.VERSION.SDK_INT >= 29
            ? ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), c.getPackageName())
            : ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), c.getPackageName());
        return mode == AppOpsManager.MODE_ALLOWED;
    }

    static Usage read(Context c, long from, long to) {
        Usage u = new Usage(from);
        long end = Math.min(to, System.currentTimeMillis());
        if (end <= from) return u;
        UsageEvents events = c.getSystemService(UsageStatsManager.class).queryEvents(from - LOOK_BACK_MS, end);
        UsageEvents.Event e = new UsageEvents.Event();
        // Null while the phone is still locked after a restart.
        while (events != null && events.hasNextEvent()) {
            events.getNextEvent(e);
            u.add(e.getEventType(), e.getPackageName(), e.getClassName(), e.getTimeStamp());
        }
        for (String pkg : u.openSince.keySet()) {
            u.onScreen.add(pkg);
            u.count(pkg, end);
        }
        return u;
    }

    private void add(int type, String pkg, String screen, long at) {
        String key = pkg + "/" + screen;
        switch (type) {
            case UsageEvents.Event.ACTIVITY_RESUMED -> {
                openScreens.add(key);
                openSince.putIfAbsent(pkg, at);
            }
            case UsageEvents.Event.ACTIVITY_PAUSED -> {
                pausedNotStopped.merge(key, 1, Integer::sum);
                close(pkg, key, at);
            }
            case UsageEvents.Event.ACTIVITY_STOPPED -> {
                // Normally the end of a screen that was paused before. If a new copy of the same
                // screen opened in between, that one is still on.
                int paused = pausedNotStopped.getOrDefault(key, 0);
                if (paused > 0) pausedNotStopped.put(key, paused - 1);
                else close(pkg, key, at);
            }
            case UsageEvents.Event.SCREEN_NON_INTERACTIVE, UsageEvents.Event.DEVICE_SHUTDOWN -> {
                for (String open : openSince.keySet()) count(open, at);
                openSince.clear();
                openScreens.clear();
            }
            default -> { }
        }
    }

    private void close(String pkg, String key, long at) {
        openScreens.remove(key);
        for (String other : openScreens) if (other.startsWith(pkg + "/")) return;
        if (!openSince.containsKey(pkg)) return;
        count(pkg, at);
        openSince.remove(pkg);
    }

    private void count(String pkg, long until) {
        Long since = openSince.get(pkg);
        if (since == null) return;
        long ms = until - Math.max(since, from);
        if (ms > 0) spent.merge(pkg, ms, Long::sum);
    }
}
