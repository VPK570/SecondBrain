package app.secondbrain.mobile;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.Locale;

/** The pause. A normal screen and not an overlay, so Home, Back and incoming calls work as usual. */
public class PauseActivity extends Activity {

    private final Handler main = new Handler(Looper.getMainLooper());
    private PauseRules rules;
    private String pkg = "";
    private String app = "";
    private boolean wasHidden;

    static Intent intent(Context c, String pkg) {
        return new Intent(c, PauseActivity.class)
            .putExtra("pkg", pkg)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION);
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::goBack);
        }
        begin();
    }

    @Override
    protected void onNewIntent(Intent next) {
        super.onNewIntent(next);
        if (pkg.equals(next.getStringExtra("pkg")) && !wasHidden) return;
        setIntent(next);
        begin();
    }

    @Override
    protected void onStop() {
        super.onStop();
        wasHidden = true;
    }

    @Override
    protected void onDestroy() {
        main.removeCallbacksAndMessages(null);
        super.onDestroy();
    }

    /** Only called before Android 13. Newer versions use the callback registered in onCreate. */
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        goBack();
    }

    private void begin() {
        main.removeCallbacksAndMessages(null);
        wasHidden = false;
        rules = PauseRules.load(this);
        pkg = String.valueOf(getIntent().getStringExtra("pkg"));
        app = rules.apps.get(pkg);
        if (app == null) {
            // Taken off the list while the pause was opening.
            finish();
            return;
        }
        setContentView(build());
    }

    private void goBack() {
        PauseService.left(pkg);
        startActivity(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        finish();
    }

    private void allow() {
        PauseService.opened(pkg, rules.allowMinutes * 60_000L);
        finish();
    }

    private View build() {
        Typeface loud = font("anton.ttf");
        Typeface pixel = font("jersey20.ttf");
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(0xFF121212);
        root.setPadding(dp(26), dp(48), dp(26), dp(56));

        root.addView(new RingView(this, rules.seconds * 1000L), new LinearLayout.LayoutParams(dp(210), dp(210)));
        TextView question = text("OPEN " + app.toUpperCase(Locale.getDefault()) + "?", loud, 40, 0xFFFFFFFF, 20);
        question.setMaxLines(2);
        root.addView(question);
        String hint = NowLine.hint(this);
        if (hint != null) root.addView(text(hint, pixel, 23, 0xFFFFC42E, 10));
        root.addView(text("Do you still want it?", pixel, 21, 0xFFBDBDBD, 4));

        Button back = button("Go back", 0xFFFFC42E, 0xFF161616, 0xFFFFFFFF, pixel);
        back.setOnClickListener(v -> goBack());
        root.addView(back);
        if (PauseRules.YOUTUBE.equals(pkg)) {
            // Useful videos are not the problem, so this one does not make you wait.
            Button specific = button("I came for something specific", 0xFF2B2B2B, 0xFFFFFFFF, 0xFF79A2FF, pixel);
            specific.setOnClickListener(v -> allow());
            root.addView(specific);
        }
        Button open = button("", 0xFF2B2B2B, 0xFFFFFFFF, 0xFF666666, pixel);
        open.setOnClickListener(v -> allow());
        open.setEnabled(false);
        open.setAlpha(0.55f);
        root.addView(open);
        count(open, rules.seconds);
        return root;
    }

    private void count(Button open, int left) {
        if (left > 0) {
            open.setText("Open " + app + " in " + left);
            main.postDelayed(() -> count(open, left - 1), 1000);
            return;
        }
        open.setText("Open " + app + " for " + rules.allowMinutes + (rules.allowMinutes == 1 ? " minute" : " minutes"));
        open.setEnabled(true);
        open.setAlpha(1f);
    }

    private int dp(float v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private Typeface font(String file) {
        try {
            return Typeface.createFromAsset(getAssets(), "font/" + file);
        } catch (RuntimeException e) {
            return Typeface.DEFAULT_BOLD;
        }
    }

    private Button button(String label, int fill, int ink, int edge, Typeface face) {
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(fill);
        bg.setStroke(dp(3), edge);
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTypeface(face);
        b.setTextSize(22);
        b.setTextColor(ink);
        b.setBackground(bg);
        b.setStateListAnimator(null);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(58));
        lp.topMargin = dp(12);
        b.setLayoutParams(lp);
        return b;
    }

    private TextView text(String s, Typeface face, int size, int color, int top) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTypeface(face);
        t.setTextSize(size);
        t.setTextColor(color);
        t.setGravity(Gravity.CENTER);
        t.setPadding(0, dp(top), 0, 0);
        return t;
    }
}
