package com.parham.mobrush;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Bundle;
import android.os.Handler;
import android.view.Gravity;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.TextView;

public class MainActivity extends Activity {
    private NativeGameView game;
    private TextView crewLabel, waveLabel, bossLabel, prompt, startButton;
    private final Handler handler = new Handler();
    private final Runnable refreshHud = new Runnable() {
        @Override public void run() {
            if (game == null) return;
            NativeGameRenderer r = game.renderer();
            crewLabel.setText("👥  " + r.getCrew());
            waveLabel.setText("WAVE  " + r.getWave() + " / 4");
            bossLabel.setText(r.getMode().equals("playing") ? ("BOSS  " + r.getBossHp() + "%") : "SWIPE TO STEER");
            String mode = r.getMode();
            if (mode.equals("ready")) {
                prompt.setText("A HUGE HORDE IS COMING");
                prompt.setVisibility(View.VISIBLE);
                startButton.setVisibility(View.VISIBLE);
            } else if (mode.equals("countdown")) {
                prompt.setText(r.getCountdown() > 0 ? String.valueOf(r.getCountdown()) : "GO!");
                prompt.setTextSize(r.getCountdown() > 0 ? 70 : 54);
                prompt.setVisibility(View.VISIBLE);
                startButton.setVisibility(View.GONE);
            } else if (mode.equals("playing")) {
                prompt.setVisibility(View.GONE);
                startButton.setVisibility(View.GONE);
            } else {
                prompt.setText(mode.equals("won") ? "MOB WINS!" : "HORDE WIPED OUT");
                prompt.setTextSize(34);
                prompt.setVisibility(View.VISIBLE);
                startButton.setText("PLAY AGAIN");
                startButton.setVisibility(View.VISIBLE);
            }
            handler.postDelayed(this, 120);
        }
    };

    @Override public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN, WindowManager.LayoutParams.FLAG_FULLSCREEN);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        FrameLayout root = new FrameLayout(this);
        game = new NativeGameView(this);
        root.addView(game, new FrameLayout.LayoutParams(-1, -1));
        crewLabel = pill("👥  3", 19, Gravity.TOP | Gravity.START);
        waveLabel = pill("WAVE  1 / 4", 14, Gravity.TOP | Gravity.END);
        bossLabel = pill("SWIPE TO STEER", 13, Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
        prompt = new TextView(this);
        prompt.setTextColor(Color.WHITE); prompt.setTextSize(28); prompt.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        prompt.setGravity(Gravity.CENTER); prompt.setShadowLayer(12, 0, 3, Color.BLACK);
        FrameLayout.LayoutParams pp = new FrameLayout.LayoutParams(-1, -2, Gravity.CENTER);
        pp.setMargins(24, 0, 24, 90); root.addView(prompt, pp);
        startButton = new TextView(this);
        startButton.setText("START RUN"); startButton.setTextColor(Color.rgb(25, 37, 45));
        startButton.setTextSize(19); startButton.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        startButton.setGravity(Gravity.CENTER); startButton.setBackgroundColor(Color.rgb(255, 203, 49));
        startButton.setElevation(12);
        FrameLayout.LayoutParams bp = new FrameLayout.LayoutParams(-1, 60, Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
        bp.setMargins(38, 0, 38, 52); root.addView(startButton, bp);
        startButton.setOnClickListener(v -> game.startRun());
        root.addView(crewLabel, badgeParams(Gravity.TOP | Gravity.START));
        root.addView(waveLabel, badgeParams(Gravity.TOP | Gravity.END));
        root.addView(bossLabel, badgeParams(Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL));
        setContentView(root);
    }

    private TextView pill(String text, int size, int gravity) {
        TextView v = new TextView(this); v.setText(text); v.setTextColor(Color.WHITE); v.setTextSize(size);
        v.setTypeface(Typeface.DEFAULT, Typeface.BOLD); v.setGravity(Gravity.CENTER);
        v.setBackgroundColor(Color.argb(190, 23, 40, 53)); v.setElevation(8); return v;
    }
    private FrameLayout.LayoutParams badgeParams(int gravity) {
        FrameLayout.LayoutParams p = new FrameLayout.LayoutParams(-2, 42, gravity);
        p.setMargins(16, gravity == (Gravity.TOP | Gravity.START) || gravity == (Gravity.TOP | Gravity.END) ? 28 : 0,
                16, gravity == (Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL) ? 22 : 0);
        return p;
    }
    @Override protected void onResume() { super.onResume(); if (game != null) { game.onResume(); handler.removeCallbacks(refreshHud); handler.post(refreshHud); } }
    @Override protected void onPause() { handler.removeCallbacks(refreshHud); if (game != null) game.onPause(); super.onPause(); }
    @Override protected void onDestroy() { handler.removeCallbacks(refreshHud); super.onDestroy(); }
}
