package app.secondbrain.mobile;

import android.content.Context;
import java.util.LinkedHashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** Which apps get a pause, and for how long. */
final class PauseRules {

    static final String YOUTUBE = "com.google.android.youtube";
    static final String INSTAGRAM = "com.instagram.android";
    private static final int MAX_APPS = 100;

    /** Package name to the name people know. */
    final Map<String, String> apps = new LinkedHashMap<>();
    final int seconds;
    final int allowMinutes;
    /** 0 means no time check. */
    final int nudgeMinutes;

    private PauseRules(JSONObject o) {
        JSONArray list = o.optJSONArray("apps");
        if (list == null) {
            apps.put(INSTAGRAM, "Instagram");
            apps.put(YOUTUBE, "YouTube");
        }
        for (int i = 0; list != null && i < list.length() && apps.size() < MAX_APPS; i++) {
            JSONObject a = list.optJSONObject(i);
            String pkg = Store.text(a, "pkg");
            String label = Store.text(a, "label");
            if (pkg != null) apps.put(pkg, label == null ? pkg : label);
        }
        seconds = between(o.optInt("seconds", 5), 1, 60);
        allowMinutes = between(o.optInt("allowMinutes", 5), 1, 240);
        nudgeMinutes = between(o.optInt("nudgeMinutes", 15), 0, 240);
    }

    static PauseRules load(Context c) {
        return new PauseRules(Store.map(c, Store.PAUSE));
    }

    /** Keeps only valid values, and tells the running service about them. */
    static void save(Context c, JSONObject o) {
        Store.save(c, Store.PAUSE, new PauseRules(o).toJson());
        PauseService.rulesChanged();
    }

    JSONObject toJson() {
        JSONArray list = new JSONArray();
        for (Map.Entry<String, String> a : apps.entrySet()) list.put(Store.of("pkg", a.getKey(), "label", a.getValue()));
        return Store.of("apps", list, "seconds", seconds, "allowMinutes", allowMinutes, "nudgeMinutes", nudgeMinutes);
    }

    private static int between(int n, int min, int max) {
        return Math.max(min, Math.min(max, n));
    }
}
