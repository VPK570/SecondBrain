package app.secondbrain.mobile;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;

/** Buttons pressed in notifications, kept until the web screens fetch them. Each is handed over once. */
final class Actions {

    private static final int MAX = 200;

    private Actions() {}

    static void add(Context c, String action, String kind, String id) {
        synchronized (Store.LOCK) {
            JSONArray list = Store.list(c, Store.ACTIONS);
            list.put(Store.of("action", action, "kind", kind, "id", id, "at", System.currentTimeMillis()));
            while (list.length() > MAX) list.remove(0);
            Store.save(c, Store.ACTIONS, list);
        }
        PhoneToolsPlugin.tellActions();
    }

    static JSONArray take(Context c) {
        synchronized (Store.LOCK) {
            JSONArray list = Store.list(c, Store.ACTIONS);
            if (list.length() > 0) {
                SharedPreferences.Editor edit = Store.prefs(c).edit();
                // Written at once: handing the same press over twice would finish a repeating task twice.
                edit.remove(Store.ACTIONS).commit();
            }
            return list;
        }
    }

    /** Whether this press is still waiting for the web screens. */
    static boolean waiting(Context c, String action, String kind, String id) {
        JSONArray list = Store.list(c, Store.ACTIONS);
        for (int i = 0; i < list.length(); i++) {
            JSONObject a = list.optJSONObject(i);
            if (a != null && action.equals(a.optString("action")) && kind.equals(a.optString("kind")) && id.equals(a.optString("id"))) return true;
        }
        return false;
    }
}
