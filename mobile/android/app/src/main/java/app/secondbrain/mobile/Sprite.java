package app.secondbrain.mobile;

import android.graphics.Bitmap;
import android.graphics.Color;

/** The same 16 by 16 pixel creatures as the web screens. Each row is half a picture, mirrored. */
final class Sprite {

    /** Colours for a (body), b (shade) and c (cheeks). */
    private static final int[] YELLOW = { 0xFFFFC42E, 0xFFD9930F, 0xFFFF6A4D };
    private static final int[] GREEN = { 0xFF5BE08A, 0xFF2FAE5E, 0xFFFF9AD5 };

    private static final String[] TIKK = {
        "..k.....", ".kwk....", ".kwkkkkk", ".kaaaaaa", "kaaaaaaa", "kaaaaaaa", "kaakkaaa", "kaakwaaa",
        "kaakkaaa", "kaccaakk", "kaccaakw", "kbaaaaak", ".kbaaaaa", ".kbbaaaa", ".kbkkkkk", ".kkk....",
    };

    /** What grows out of Potto's pot: a sprout, leaves, a flower. */
    private static final String[][] PLANT = {
        { "........", "........", "........", "......kk", ".....kgg", "......kg" },
        { "........", ".kkk....", ".kggkk..", ".kgggggk", "..kggggg", "...kkkkg" },
        { ".....kkk", "....kfff", "....kffw", ".kkkkfff", ".kggkkkk", "..kggggg" },
    };
    private static final String[] POT = {
        "kkkkkkkk", "kaaaaaaa", "kbbbbbbb", ".kaakkaa", ".kaakkaa", ".kccaaaa", ".kaaaakk", "..kaaaaa", "..kbbbbb", "..kkkkkk",
    };

    private Sprite() {}

    /** Tikk, scaled up by a whole number so the pixels stay sharp. */
    static Bitmap tikk(int scale) {
        return draw(TIKK, YELLOW, scale);
    }

    /** Potto at growth 0, 1 or 2. */
    static Bitmap potto(int growth, int scale) {
        String[] rows = new String[16];
        System.arraycopy(PLANT[growth], 0, rows, 0, 6);
        System.arraycopy(POT, 0, rows, 6, 10);
        return draw(rows, GREEN, scale);
    }

    private static Bitmap draw(String[] rows, int[] body, int scale) {
        Bitmap small = Bitmap.createBitmap(16, 16, Bitmap.Config.ARGB_8888);
        for (int y = 0; y < 16; y++) {
            for (int x = 0; x < 16; x++) small.setPixel(x, y, color(rows[y].charAt(x < 8 ? x : 15 - x), body));
        }
        return Bitmap.createScaledBitmap(small, 16 * scale, 16 * scale, false);
    }

    private static int color(char c, int[] body) {
        return switch (c) {
            case 'k' -> 0xFF161616;
            case 'a' -> body[0];
            case 'b' -> body[1];
            case 'c' -> body[2];
            case 'g' -> 0xFF1F9D55;
            case 'f' -> 0xFFFF9AD5;
            case 'w' -> Color.WHITE;
            default -> Color.TRANSPARENT;
        };
    }
}
