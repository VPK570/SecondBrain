package app.secondbrain.mobile;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.os.Build;

/** Notification channels, taps and alarms shared by the reminders, the Now line and the time check. */
final class Notices {

    static final String CH_REMIND = "reminders";
    static final String CH_IMPORTANT = "important";
    static final String CH_NOW = "now";
    static final String CH_TIME = "time";

    static final int YELLOW = 0xFFFFC42E;

    private Notices() {}

    static NotificationManager manager(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(CH_REMIND, "Reminders", NotificationManager.IMPORTANCE_HIGH));
        nm.createNotificationChannel(new NotificationChannel(CH_IMPORTANT, "Important reminders", NotificationManager.IMPORTANCE_HIGH));
        nm.createNotificationChannel(new NotificationChannel(CH_TIME, "Time check", NotificationManager.IMPORTANCE_HIGH));
        NotificationChannel now = new NotificationChannel(CH_NOW, "Now and next", NotificationManager.IMPORTANCE_LOW);
        now.setShowBadge(false);
        nm.createNotificationChannel(now);
        return nm;
    }

    static Notification.Builder builder(Context c, String channel) {
        return new Notification.Builder(c, channel).setSmallIcon(R.drawable.ic_stat_tikk).setColor(YELLOW);
    }

    /**
     * An address such as sb://done/task/42. Android treats two pending intents as the same one when
     * their addresses match, so using the address as the identity can't collide the way numbers can.
     */
    static Uri uri(String what, String... parts) {
        Uri.Builder b = new Uri.Builder().scheme("sb").authority(what);
        for (String p : parts) b.appendPath(p);
        return b.build();
    }

    /** A button or alarm that is handled without opening the app. */
    static PendingIntent press(Context c, Uri uri) {
        return PendingIntent.getBroadcast(c, 0, receiver(c, uri), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** A tap that opens the app. Android 12 and up only allow this directly, not from a receiver. */
    static PendingIntent open(Context c, Uri uri) {
        Intent i = new Intent(c, MainActivity.class).setAction(MainActivity.OPEN).setData(uri);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static Notification.Action button(Context c, String label, PendingIntent pi) {
        return new Notification.Action.Builder(Icon.createWithResource(c, R.drawable.ic_stat_tikk), label, pi).build();
    }

    static boolean canBeExact(Context c) {
        return Build.VERSION.SDK_INT < 31 || c.getSystemService(AlarmManager.class).canScheduleExactAlarms();
    }

    static void alarm(Context c, Uri uri, long at) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        PendingIntent pi = press(c, uri);
        if (canBeExact(c)) {
            try {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
                return;
            } catch (SecurityException e) {
                // The permission was taken away a moment ago: a reminder that is a little late beats none.
            }
        }
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
    }

    static void cancelAlarm(Context c, Uri uri) {
        PendingIntent pi = PendingIntent.getBroadcast(c, 0, receiver(c, uri), PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
        if (pi == null) return;
        c.getSystemService(AlarmManager.class).cancel(pi);
        pi.cancel();
    }

    private static Intent receiver(Context c, Uri uri) {
        return new Intent(c, PhoneReceiver.class).setAction(PhoneReceiver.PRESS).setData(uri);
    }
}
