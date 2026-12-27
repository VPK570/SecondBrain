package app.secondbrain.mobile;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.os.SystemClock;
import android.view.View;

/** Tikk inside a 24-step ring that empties as the pause runs out. */
final class RingView extends View {

    private static final int STEPS = 24;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final long start = SystemClock.uptimeMillis();
    private final long length;
    private Bitmap tikk;

    RingView(Context c, long lengthMs) {
        super(c);
        length = lengthMs;
    }

    @Override
    protected void onSizeChanged(int w, int h, int oldW, int oldH) {
        tikk = Sprite.tikk(Math.max(1, Math.round(Math.min(w, h) * 0.5f / 16)));
    }

    @Override
    protected void onDraw(Canvas canvas) {
        if (tikk == null) return;
        long gone = SystemClock.uptimeMillis() - start;
        float size = Math.min(getWidth(), getHeight());
        float cx = getWidth() / 2f;
        float cy = getHeight() / 2f;
        int lit = (int) Math.ceil(STEPS * Math.max(0, 1 - gone / (double) length));
        for (int i = 0; i < STEPS; i++) {
            canvas.save();
            canvas.rotate(i * 360f / STEPS, cx, cy);
            paint.setColor(i < lit ? 0xFFFFC42E : 0xFF454545);
            canvas.drawRect(cx - size * 0.032f, cy - size * 0.48f, cx + size * 0.032f, cy - size * 0.39f, paint);
            canvas.restore();
        }
        paint.setColor(0xFFFFFFFF);
        canvas.drawCircle(cx, cy, size * 0.35f, paint);
        float bob = (gone / 550) % 2 == 0 ? 0 : -size * 0.025f;
        canvas.drawBitmap(tikk, cx - tikk.getWidth() / 2f, cy - tikk.getHeight() / 2f + bob, null);
        postInvalidateDelayed(40);
    }
}
