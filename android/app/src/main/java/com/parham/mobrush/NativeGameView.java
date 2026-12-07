package com.parham.mobrush;

import android.content.Context;
import android.opengl.GLSurfaceView;
import android.view.MotionEvent;

public final class NativeGameView extends GLSurfaceView {
    private final NativeGameRenderer gameRenderer;
    private float lastX;
    private boolean dragging;
    public NativeGameView(Context context) {
        super(context);
        setEGLContextClientVersion(2);
        setPreserveEGLContextOnPause(true);
        gameRenderer = new NativeGameRenderer();
        setRenderer(gameRenderer);
        setRenderMode(GLSurfaceView.RENDERMODE_CONTINUOUSLY);
    }
    public NativeGameRenderer renderer() { return gameRenderer; }
    public void startRun() { queueEvent(gameRenderer::startRun); }
    @Override public boolean onTouchEvent(MotionEvent event) {
        if (event.getAction() == MotionEvent.ACTION_DOWN) { lastX = event.getX(); dragging = true; return true; }
        if (event.getAction() == MotionEvent.ACTION_MOVE && dragging) {
            float dx = (event.getX() - lastX) / Math.max(1f, getWidth());
            lastX = event.getX();
            queueEvent(() -> gameRenderer.steer(dx));
            return true;
        }
        if (event.getAction() == MotionEvent.ACTION_UP || event.getAction() == MotionEvent.ACTION_CANCEL) { dragging = false; return true; }
        return true;
    }
}
