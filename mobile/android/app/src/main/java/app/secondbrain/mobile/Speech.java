package app.secondbrain.mobile;

import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;
import java.util.ArrayList;
import java.util.Locale;

/** Speech to text and reading aloud, with what Android has built in. Everything here runs on the main thread. */
final class Speech {

    /** How long it may be quiet before listening stops. */
    private static final int PAUSE_MS = 2500;

    private final Context c;
    private final Handler main = new Handler(Looper.getMainLooper());

    private PluginCall listenCall;
    private SpeechRecognizer recognizer;
    private String heard = "";

    private PluginCall speakCall;
    private TextToSpeech voice;
    private boolean voiceReady;
    private int utterance;

    Speech(Context c) {
        this.c = c;
    }

    static boolean canListen(Context c) {
        return SpeechRecognizer.isRecognitionAvailable(c) || onDevice(c);
    }

    private static boolean onDevice(Context c) {
        return Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(c);
    }

    void listen(PluginCall call) {
        main.post(() -> {
            if (listenCall != null) {
                call.reject("Already listening.", "busy");
                return;
            }
            if (!canListen(c)) {
                call.reject("This phone has no speech to text. Install or turn on \"Speech Recognition & Synthesis\" by Google.", "missing");
                return;
            }
            listenCall = call;
            begin(onDevice(c));
        });
    }

    /** Stop recording and use what was said so far. */
    void stopListening() {
        main.post(() -> {
            if (recognizer != null) recognizer.stopListening();
        });
    }

    /** The app went to the background, where the microphone is not allowed. */
    void cancelListening() {
        main.post(() -> finish(heard));
    }

    private void begin(boolean onDevice) {
        heard = "";
        recognizer = onDevice && Build.VERSION.SDK_INT >= 31
            ? SpeechRecognizer.createOnDeviceSpeechRecognizer(c)
            : SpeechRecognizer.createSpeechRecognizer(c);
        recognizer.setRecognitionListener(new Listener(onDevice));
        recognizer.startListening(
            new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault().toLanguageTag())
                .putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, c.getPackageName())
                .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                // People pause between two things. Not every recognizer listens to this.
                .putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, PAUSE_MS)
                .putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, PAUSE_MS)
        );
    }

    private void release() {
        if (recognizer != null) recognizer.destroy();
        recognizer = null;
    }

    private void finish(String text) {
        release();
        PluginCall call = listenCall;
        listenCall = null;
        if (call != null) call.resolve(new JSObject().put("text", text));
    }

    private void fail(String message, String code) {
        release();
        PluginCall call = listenCall;
        listenCall = null;
        if (call != null) call.reject(message, code);
    }

    private final class Listener implements RecognitionListener {

        private final boolean onDevice;

        Listener(boolean onDevice) {
            this.onDevice = onDevice;
        }

        @Override
        public void onResults(Bundle results) {
            String text = best(results);
            finish(text.isEmpty() ? heard : text);
        }

        @Override
        public void onPartialResults(Bundle results) {
            String text = best(results);
            if (!text.isEmpty()) heard = text;
        }

        @Override
        public void onError(int error) {
            if (listenCall == null) return;
            if (!heard.isEmpty()) {
                finish(heard);
                return;
            }
            boolean nobodySpoke = error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT;
            boolean micProblem = error == SpeechRecognizer.ERROR_AUDIO || error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS;
            if (onDevice && !nobodySpoke && !micProblem && SpeechRecognizer.isRecognitionAvailable(c)) {
                // Usually the offline language pack is missing. The online recognizer can still do it.
                release();
                begin(false);
                return;
            }
            switch (error) {
                case SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT ->
                    fail("I didn't hear anything. Try again a little closer to the phone.", "nothing-heard");
                case SpeechRecognizer.ERROR_AUDIO -> fail("The microphone is in use by another app.", "microphone");
                case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS ->
                    fail("Speech to text isn't allowed to use the microphone. Allow it in Settings.", "microphone");
                case SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT, SpeechRecognizer.ERROR_SERVER ->
                    fail("Speech to text needs the internet for your language.", "offline");
                case SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED, SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE ->
                    fail("Speech to text doesn't have your phone's language yet.", "language");
                default -> fail("Speech to text stopped working. Try again.", "failed");
            }
        }

        private String best(Bundle results) {
            ArrayList<String> all = results == null ? null : results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
            return all == null || all.isEmpty() || all.get(0) == null ? "" : all.get(0).trim();
        }

        @Override
        public void onReadyForSpeech(Bundle params) {}

        @Override
        public void onBeginningOfSpeech() {}

        @Override
        public void onRmsChanged(float rms) {}

        @Override
        public void onBufferReceived(byte[] buffer) {}

        @Override
        public void onEndOfSpeech() {}

        @Override
        public void onEvent(int type, Bundle params) {}
    }

    /** Answers when the phone has finished speaking. An empty text stops it. */
    void speak(PluginCall call, String text) {
        main.post(() -> {
            spoken();
            if (voice != null) voice.stop();
            if (text.isEmpty()) {
                call.resolve();
                return;
            }
            speakCall = call;
            if (voiceReady) {
                say(text);
            } else {
                if (voice != null) voice.shutdown();
                voice = new TextToSpeech(c, status -> main.post(() -> {
                    if (speakCall != call) return;
                    voiceReady = status == TextToSpeech.SUCCESS;
                    if (voiceReady) say(text);
                    else failSpeaking();
                }));
            }
        });
    }

    private void say(String text) {
        int found = voice.setLanguage(Locale.getDefault());
        if (found == TextToSpeech.LANG_MISSING_DATA || found == TextToSpeech.LANG_NOT_SUPPORTED) voice.setLanguage(Locale.US);
        String id = String.valueOf(++utterance);
        voice.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override
            public void onStart(String started) {}

            @Override
            public void onDone(String ended) {
                end(ended);
            }

            @Override
            public void onStop(String ended, boolean interrupted) {
                end(ended);
            }

            @Override
            @SuppressWarnings("deprecation")
            public void onError(String ended) {
                end(ended);
            }

            private void end(String ended) {
                main.post(() -> {
                    if (ended.equals(String.valueOf(utterance))) spoken();
                });
            }
        });
        String fits = text.substring(0, Math.min(text.length(), TextToSpeech.getMaxSpeechInputLength()));
        if (voice.speak(fits, TextToSpeech.QUEUE_FLUSH, null, id) != TextToSpeech.SUCCESS) failSpeaking();
    }

    private void spoken() {
        PluginCall call = speakCall;
        speakCall = null;
        if (call != null) call.resolve();
    }

    private void failSpeaking() {
        PluginCall call = speakCall;
        speakCall = null;
        if (call != null) call.reject("This phone can't read text aloud.", "missing");
    }

    void close() {
        main.post(() -> {
            finish("");
            spoken();
            if (voice != null) voice.shutdown();
            voice = null;
            voiceReady = false;
        });
    }
}
