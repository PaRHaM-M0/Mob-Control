package com.parham.mobrush;

/** Standalone rules shared by the native renderer and JVM unit tests. */
public final class NativeGameRules {
    public static final int MAX_CREW = 99_999;
    public static final float[] BOSS_DISTANCE = {55f, 122f, 194f, 274f};
    public static final int[] BOSS_HP = {150, 1000, 186, 124};
    public static final int[] HORDE_SIZE = {1000, 1000, 742, 405};

    private NativeGameRules() {}

    public static int regularGateResult(int crew, boolean chooseRight) {
        return Math.min(MAX_CREW, crew + (chooseRight ? 99 : 1));
    }

    public static int bossGateResult(int crew, int waveIndex, boolean chooseRight) {
        if (waveIndex < 0 || waveIndex >= BOSS_HP.length) return crew;
        if (chooseRight) {
            int addition = waveIndex == 2 ? 742 : (waveIndex == 3 ? 405 : 1000);
            return Math.min(MAX_CREW, crew + addition);
        }
        long multiplier = waveIndex == 3 ? 99_999L : 99L;
        return (int)Math.min(MAX_CREW, (long)crew * multiplier);
    }

    public static float bossDamageRate(int crew) {
        return 12f + 1.55f * (float)Math.sqrt(Math.max(0, crew));
    }

    public static float crewWearRate(int crew) {
        return bossDamageRate(crew) * .018f;
    }
}
