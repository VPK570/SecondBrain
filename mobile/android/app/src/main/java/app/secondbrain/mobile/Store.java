package app.secondbrain.mobile;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** What the phone side remembers between runs. It stays on the phone. */
final class Store {

    /** Alarms, buttons and the web screens arrive on different threads. One lock covers all changes. */
    static final Object LOCK = new Object();

    static final String REMINDERS = "reminders";
    static final String LIVE = "live";
    static final String ARMED = "armed";
    static final String ZONE = "zone";
    static final String ACTIONS = "actions";
    static final String NOW = "now";
    static final String NOW_HIDDEN = "nowHidden";
    static final String HABITS = "habits";
    static final String PAUSE = "pause";

    private Store() {}

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("phone_tools", Context.MODE_PRIVATE);
    }

    static JSONArray list(Context c, String key) {
        try {
            return new JSONArray(prefs(c).getString(key, "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    static JSONObject map(Context c, String key) {
        try {
            return new JSONObject(prefs(c).getString(key, "{}"));
        } catch (JSONException e) {
            return new JSONObject();
        }
    }

    static void save(Context c, String key, Object json) {
        prefs(c).edit().putString(key, json.toString()).apply();
    }

    /** Builds an object from key, value, key, value… Null values are left out. */
    static JSONObject of(Object... pairs) {
        JSONObject o = new JSONObject();
        for (int i = 0; i + 1 < pairs.length; i += 2) put(o, (String) pairs[i], pairs[i + 1]);
        return o;
    }

    static void put(JSONObject o, String key, Object value) {
        try {
            o.put(key, value);
        } catch (JSONException e) {
            // Only thrown for NaN and infinity, which are never stored here.
            throw new IllegalArgumentException(e);
        }
    }

    /** Text without surrounding spaces, or null when there is none. */
    static String text(JSONObject o, String key) {
        if (o == null || o.isNull(key)) return null;
        String s = o.optString(key, "").trim();
        return s.isEmpty() ? null : s;
    }
}
