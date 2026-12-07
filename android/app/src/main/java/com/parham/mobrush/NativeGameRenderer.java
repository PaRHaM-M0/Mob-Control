package com.parham.mobrush;

import android.opengl.GLES20;
import android.opengl.GLSurfaceView;
import android.opengl.Matrix;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
import javax.microedition.khronos.egl.EGLConfig;
import javax.microedition.khronos.opengles.GL10;

/** Native OpenGL ES 2.0 crowd-runner. The gameplay and 3D scene run directly on Android. */
public final class NativeGameRenderer implements GLSurfaceView.Renderer {
    private static final String VERTEX = "attribute vec3 aPosition; uniform mat4 uMvp; varying float vShade; void main(){ gl_Position=uMvp*vec4(aPosition,1.0); vShade=0.82+0.18*max(aPosition.y,0.0); }";
    private static final String FRAGMENT = "precision mediump float; uniform vec4 uColor; varying float vShade; void main(){ gl_FragColor=vec4(uColor.rgb*vShade,uColor.a); }";
    private static final float[][] WAVES = {
        {NativeGameRules.BOSS_DISTANCE[0],NativeGameRules.BOSS_HP[0],NativeGameRules.HORDE_SIZE[0]},
        {NativeGameRules.BOSS_DISTANCE[1],NativeGameRules.BOSS_HP[1],NativeGameRules.HORDE_SIZE[1]},
        {NativeGameRules.BOSS_DISTANCE[2],NativeGameRules.BOSS_HP[2],NativeGameRules.HORDE_SIZE[2]},
        {NativeGameRules.BOSS_DISTANCE[3],NativeGameRules.BOSS_HP[3],NativeGameRules.HORDE_SIZE[3]}
    };
    private final float[] projection = new float[16], view = new float[16], vp = new float[16];
    private final float[] model = new float[16], mvp = new float[16];
    private int program, positionHandle, mvpHandle, colorHandle;
    private Mesh cube, sphere;
    private long lastFrame;
    private volatile String mode = "ready";
    private volatile int crew = 3, wave = 1, bossHp = 100, countdown = 3;
    private float runDistance, playerX, targetX, waveHp, runClock, gateHandled = -1, crewWear;
    private int bossGateHandled = -1;
    private int waveIndex;
    private long countdownStart;

    @Override public void onSurfaceCreated(GL10 gl, EGLConfig config) {
        GLES20.glClearColor(.57f, .76f, .91f, 1f);
        GLES20.glEnable(GLES20.GL_DEPTH_TEST);
        GLES20.glEnable(GLES20.GL_CULL_FACE);
        GLES20.glCullFace(GLES20.GL_BACK);
        program = linkProgram(VERTEX, FRAGMENT);
        positionHandle = GLES20.glGetAttribLocation(program, "aPosition");
        mvpHandle = GLES20.glGetUniformLocation(program, "uMvp");
        colorHandle = GLES20.glGetUniformLocation(program, "uColor");
        cube = new Mesh(makeCube()); sphere = new Mesh(makeSphere(10, 14));
        lastFrame = System.nanoTime();
    }
    @Override public void onSurfaceChanged(GL10 gl, int width, int height) {
        GLES20.glViewport(0, 0, width, height);
        Matrix.perspectiveM(projection, 0, 48f, (float) width / Math.max(1, height), .1f, 180f);
    }
    @Override public void onDrawFrame(GL10 gl) {
        long now = System.nanoTime(); float dt = Math.min(.05f, (now - lastFrame) / 1_000_000_000f); lastFrame = now;
        tick(dt);
        GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT | GLES20.GL_DEPTH_BUFFER_BIT);
        GLES20.glUseProgram(program);
        Matrix.setLookAtM(view, 0, playerX * .12f, 9.2f, 11f, playerX * .05f, 0f, -9f, 0f, 1f, 0f);
        Matrix.multiplyMM(vp, 0, projection, 0, view, 0);
        drawWorld();
    }
    private void tick(float dt) {
        if (mode.equals("countdown")) {
            long elapsed = (System.nanoTime() - countdownStart) / 1_000_000_000L;
            countdown = Math.max(0, 3 - (int) elapsed);
            if (elapsed >= 3) { mode = "playing"; runClock = 0; }
            return;
        }
        if (!mode.equals("playing")) return;
        runClock += dt;
        playerX += (targetX - playerX) * Math.min(1f, dt * 7f);
        int gateIndex = Math.max(0, (int) ((runDistance - 9f) / 18f));
        float nextGate = 9f + gateIndex * 18f;
        if (runDistance >= nextGate && gateHandled < gateIndex) {
            crew = NativeGameRules.regularGateResult(crew, playerX >= 0); gateHandled = gateIndex;
        }
        float bossAt = WAVES[waveIndex][0];
        if (runDistance >= bossAt - 9f && bossGateHandled < waveIndex) {
            crew = NativeGameRules.bossGateResult(crew, waveIndex, playerX >= 0);
            bossGateHandled = waveIndex;
        }
        boolean atBoss = runDistance >= bossAt - 2.2f;
        runDistance += (atBoss ? .35f : 8.0f) * dt;
        if (atBoss) {
            float maxHp = WAVES[waveIndex][1];
            float damageRate = NativeGameRules.bossDamageRate(crew);
            waveHp = Math.max(0, waveHp - damageRate * dt);
            bossHp = Math.max(0, Math.round(100 * waveHp / maxHp));
            crewWear += NativeGameRules.crewWearRate(crew) * dt;
            int lostCrew = (int)crewWear;
            if (lostCrew > 0) { crew = Math.max(0, crew - lostCrew); crewWear -= lostCrew; }
            if (waveHp <= 0) {
                waveIndex++;
                if (waveIndex >= WAVES.length) { mode = "won"; return; }
                wave = waveIndex + 1; waveHp = WAVES[waveIndex][1]; bossHp = 100;
            }
            if (crew <= 0) mode = "lost";
        } else {
            wave = Math.min(4, waveIndex + 1);
            bossHp = 100;
        }
    }
    public void startRun() {
        if (mode.equals("playing") || mode.equals("countdown")) return;
        crew = 3; wave = 1; bossHp = 100; waveIndex = 0; runDistance = 0; runClock = 0; crewWear = 0;
        playerX = 0; targetX = 0; gateHandled = -1; bossGateHandled = -1; waveHp = WAVES[0][1]; countdown = 3;
        countdownStart = System.nanoTime(); mode = "countdown";
    }
    public void steer(float delta) { if (mode.equals("playing") || mode.equals("countdown")) targetX = clamp(targetX + delta * 8f, -2.35f, 2.35f); }
    public String getMode() { return mode; }
    public int getCrew() { return crew; }
    public int getWave() { return wave; }
    public int getBossHp() { return bossHp; }
    public int getCountdown() { return countdown; }

    private void drawWorld() {
        // A broad countryside floor and textured-looking, raised road shoulders.
        box(0, -.42f, -31f, 42f, .28f, 100f, new float[]{.39f,.53f,.34f,1});
        box(0, -.12f, -31f, 7.2f, .3f, 100f, new float[]{.48f,.43f,.37f,1});
        box(-3.87f, .02f, -31f, .28f, .42f, 100f, new float[]{.29f,.34f,.35f,1});
        box(3.87f, .02f, -31f, .28f, .42f, 100f, new float[]{.29f,.34f,.35f,1});
        for (int i = 0; i < 18; i++) {
            float z = -((i * 6f - (runDistance % 6f)) + 2f);
            box(0, .045f, z, .1f, .03f, 2.2f, new float[]{.95f,.88f,.69f,1});
        }
        drawLandscape();
        drawGates();
        drawEnemiesAndBoss();
        drawPlayerCrew();
    }
    private void drawLandscape() {
        for (int i=0;i<17;i++) {
            float z = -((i*7.1f - (runDistance % 7.1f)) + 5f);
            for (int side=-1; side<=1; side+=2) {
                float x=side*(5.2f+(i%3)*1.15f);
                box(x,.22f,z,.2f,.9f,.22f,new float[]{.35f,.24f,.16f,1});
                sphere(x,.95f,z,.72f,1.25f,.7f, new float[]{.17f,.40f,.22f,1});
                sphere(x-.22f,1.34f,z-.04f,.53f,.83f,.51f,new float[]{.24f,.48f,.26f,1});
            }
        }
    }
    private void drawGates() {
        for (int i=0;i<4;i++) {
            float d = 9f + i*18f - runDistance;
            if (d < -3f || d > 78f) continue;
            float z = -d;
            gatePanel(-1.8f,z,new float[]{.08f,.48f,.94f,1},"+1");
            gatePanel(1.8f,z,new float[]{1f,.64f,.08f,1},"+99");
        }
        for (int i=waveIndex;i<WAVES.length;i++) {
            float d=WAVES[i][0]-runDistance;
            if (d < -4f || d > 100f) continue;
            float z=-d;
            String right = i == 2 ? "+742" : (i == 3 ? "+405" : "+1000");
            String left = i == WAVES.length-1 ? "x99999" : "x99";
            gatePanel(-1.8f,z,new float[]{.08f,.48f,.94f,1},left);
            gatePanel(1.8f,z,new float[]{1f,.64f,.08f,1},right);
        }
    }
    private void gatePanel(float x,float z,float[] color,String label) {
        box(x,1.25f,z,2.35f,1.2f,.18f,color);
        box(x-.94f,.57f,z,.14f,1.18f,.24f,new float[]{.96f,.82f,.33f,1});
        box(x+.94f,.57f,z,.14f,1.18f,.24f,new float[]{.96f,.82f,.33f,1});
        drawDigits(label,x,1.25f,z+.13f);
    }
    private void drawDigits(String text,float centerX,float centerY,float faceZ) {
        float advance=.31f, start=centerX-(text.length()-1)*advance*.5f;
        for(int i=0;i<text.length();i++) {
            char ch=text.charAt(i);float x=start+i*advance;
            if(ch=='+') { box(x,centerY,faceZ,.105f,.027f,.035f,new float[]{1,1,1,1});box(x,centerY,faceZ,.027f,.105f,.035f,new float[]{1,1,1,1}); }
            else if(ch=='x'||ch=='X') { rotatedBox(x,centerY,faceZ,.15f,.025f,.035f,45,new float[]{1,1,1,1});rotatedBox(x,centerY,faceZ,.15f,.025f,.035f,-45,new float[]{1,1,1,1}); }
            else drawSevenSegment(ch,x,centerY,faceZ);
        }
    }
    private void drawSevenSegment(char digit,float x,float y,float z) {
        String segments;
        switch(digit) { case '0':segments="abcdef";break;case '1':segments="bc";break;case '2':segments="abged";break;case '3':segments="abgcd";break;case '4':segments="fgbc";break;case '5':segments="afgcd";break;case '6':segments="afgecd";break;case '7':segments="abc";break;case '8':segments="abcdefg";break;case '9':segments="abfgcd";break;default:return; }
        float[] white={1f,1f,1f,1f};
        if(segments.contains("a")) box(x,y+.18f,z,.095f,.022f,.035f,white);
        if(segments.contains("g")) box(x,y,z,.095f,.022f,.035f,white);
        if(segments.contains("d")) box(x,y-.18f,z,.095f,.022f,.035f,white);
        if(segments.contains("f")) box(x-.09f,y+.09f,z,.022f,.09f,.035f,white);
        if(segments.contains("b")) box(x+.09f,y+.09f,z,.022f,.09f,.035f,white);
        if(segments.contains("e")) box(x-.09f,y-.09f,z,.022f,.09f,.035f,white);
        if(segments.contains("c")) box(x+.09f,y-.09f,z,.022f,.09f,.035f,white);
    }
    private void drawEnemiesAndBoss() {
        for (int i=waveIndex;i<WAVES.length;i++) {
            float d=WAVES[i][0]-runDistance;
            if (d < -5f || d > 95f) continue;
            float x=i==1?-0.5f:(i==2?.45f:0f); float z=-d-2f;
            int number = i==waveIndex ? Math.min(72, Math.max(18, (int)(crew*.46f))) : 34;
            if (d < 32f) drawCrowd(number,x,z,1.08f,new float[]{.78f,.10f,.12f,1});
            sphere(x,2.55f,z-2f,1.23f,2.05f,.95f,new float[]{.65f,.09f,.12f,1});
            sphere(x-.53f,3.48f,z-2.1f,.12f,.14f,.08f,new float[]{1f,.86f,.20f,1});
            sphere(x+.53f,3.48f,z-2.1f,.12f,.14f,.08f,new float[]{1f,.86f,.20f,1});
            if (i==waveIndex && d<20f) {
                box(x,4.05f,z-2f,2.6f,.16f,.12f,new float[]{.18f,.15f,.14f,1});
                float ratio=Math.max(.02f,waveHp/Math.max(1,WAVES[i][1]));
                box(x-1.3f*(1-ratio),4.06f,z-1.91f,2.55f*ratio,.09f,.08f,new float[]{.27f,.95f,.30f,1});
            }
        }
    }
    private void drawPlayerCrew() {
        int number=Math.min(64,Math.max(3,crew));
        drawCrowd(number,playerX,-.2f,.86f,new float[]{.06f,.38f,.92f,1});
        box(playerX,.08f,1.05f,2.3f,.08f,1.35f,new float[]{.08f,.68f,.95f,1});
    }
    private void drawCrowd(int count,float centerX,float z,float spacing,float[] color) {
        int cols=8;
        for (int i=0;i<count;i++) {
            int row=i/cols, col=i%cols;
            float x=centerX+(col-(Math.min(count,cols)-1)*.5f)*.33f;
            float zz=z+row*.38f;
            box(x,.29f,zz,.22f,.55f,.18f,color);
            sphere(x,.66f,zz,.18f,.18f,.18f,new float[]{.94f,.72f,.56f,1});
        }
    }
    private void box(float x,float y,float z,float sx,float sy,float sz,float[] color) { draw(cube,x,y,z,sx,sy,sz,0,color); }
    private void rotatedBox(float x,float y,float z,float sx,float sy,float sz,float angle,float[] color) { draw(cube,x,y,z,sx,sy,sz,angle,color); }
    private void sphere(float x,float y,float z,float sx,float sy,float sz,float[] color) { draw(sphere,x,y,z,sx,sy,sz,0,color); }
    private void draw(Mesh mesh,float x,float y,float z,float sx,float sy,float sz,float angle,float[] color) {
        Matrix.setIdentityM(model,0); Matrix.translateM(model,0,x,y,z); Matrix.rotateM(model,0,angle,0,0,1); Matrix.scaleM(model,0,sx*.5f,sy*.5f,sz*.5f);
        Matrix.multiplyMM(mvp,0,vp,0,model,0);
        GLES20.glUniformMatrix4fv(mvpHandle,1,false,mvp,0); GLES20.glUniform4fv(colorHandle,1,color,0);
        GLES20.glEnableVertexAttribArray(positionHandle);
        GLES20.glVertexAttribPointer(positionHandle,3,GLES20.GL_FLOAT,false,0,mesh.vertices);
        GLES20.glDrawArrays(GLES20.GL_TRIANGLES,0,mesh.count);
    }
    private static float[] makeCube() {
        float[] v={
            -1,-1,1, 1,-1,1, 1,1,1, -1,-1,1, 1,1,1, -1,1,1,
            1,-1,-1, -1,-1,-1, -1,1,-1, 1,-1,-1, -1,1,-1, 1,1,-1,
            -1,-1,-1, -1,-1,1, -1,1,1, -1,-1,-1, -1,1,1, -1,1,-1,
            1,-1,1, 1,-1,-1, 1,1,-1, 1,-1,1, 1,1,-1, 1,1,1,
            -1,1,1, 1,1,1, 1,1,-1, -1,1,1, 1,1,-1, -1,1,-1,
            -1,-1,-1, 1,-1,-1, 1,-1,1, -1,-1,-1, 1,-1,1, -1,-1,1};
        return v;
    }
    private static float[] makeSphere(int lat,int lon) {
        float[] out=new float[lat*lon*6*3]; int n=0;
        for(int i=0;i<lat;i++) { float a=(float)Math.PI*i/lat,b=(float)Math.PI*(i+1)/lat;
            for(int j=0;j<lon;j++) { float c=(float)(2*Math.PI*j/lon),d=(float)(2*Math.PI*(j+1)/lon);
                float[] p1=point(a,c),p2=point(b,c),p3=point(b,d),p4=point(a,d);
                for(float[] p:new float[][]{p1,p3,p2,p1,p4,p3}) { out[n++]=p[0];out[n++]=p[1];out[n++]=p[2]; }
            }
        } return out;
    }
    private static float[] point(float a,float b) { return new float[]{(float)(Math.sin(a)*Math.cos(b)),(float)Math.cos(a),(float)(Math.sin(a)*Math.sin(b))}; }
    private static int linkProgram(String vertex,String fragment) {
        int vs=compile(GLES20.GL_VERTEX_SHADER,vertex), fs=compile(GLES20.GL_FRAGMENT_SHADER,fragment);
        int p=GLES20.glCreateProgram(); GLES20.glAttachShader(p,vs); GLES20.glAttachShader(p,fs); GLES20.glLinkProgram(p);
        int[] status=new int[1];GLES20.glGetProgramiv(p,GLES20.GL_LINK_STATUS,status,0);
        if(status[0]==0) throw new RuntimeException("OpenGL program link failed: "+GLES20.glGetProgramInfoLog(p));
        return p;
    }
    private static int compile(int type,String source) {
        int shader=GLES20.glCreateShader(type);GLES20.glShaderSource(shader,source);GLES20.glCompileShader(shader);
        int[] status=new int[1];GLES20.glGetShaderiv(shader,GLES20.GL_COMPILE_STATUS,status,0);
        if(status[0]==0) throw new RuntimeException("OpenGL shader compile failed: "+GLES20.glGetShaderInfoLog(shader));
        return shader;
    }
    private static float clamp(float value,float min,float max) { return Math.max(min,Math.min(max,value)); }
    private static final class Mesh {
        final FloatBuffer vertices; final int count;
        Mesh(float[] data) { ByteBuffer b=ByteBuffer.allocateDirect(data.length*4).order(ByteOrder.nativeOrder());vertices=b.asFloatBuffer();vertices.put(data).position(0);count=data.length/3; }
    }
}
