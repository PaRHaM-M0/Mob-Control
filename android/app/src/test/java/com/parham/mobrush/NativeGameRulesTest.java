package com.parham.mobrush;

import static org.junit.Assert.assertEquals;
import org.junit.Test;

public class NativeGameRulesTest {
    @Test public void regularGatesAddOneOrNinetyNine() {
        assertEquals(4, NativeGameRules.regularGateResult(3, false));
        assertEquals(102, NativeGameRules.regularGateResult(3, true));
    }

    @Test public void laterBossGateValuesMatchVisibleWaves() {
        assertEquals(1003, NativeGameRules.bossGateResult(3, 0, true));
        assertEquals(745, NativeGameRules.bossGateResult(3, 2, true));
        assertEquals(408, NativeGameRules.bossGateResult(3, 3, true));
    }

    @Test public void multiplicationGatesAreCappedSafely() {
        assertEquals(297, NativeGameRules.bossGateResult(3, 0, false));
        assertEquals(NativeGameRules.MAX_CREW, NativeGameRules.bossGateResult(2, 3, false));
        assertEquals(NativeGameRules.MAX_CREW, NativeGameRules.regularGateResult(99_990, true));
    }

    @Test public void damageScalesWithCrewAndRemainsPositive() {
        assertEquals(12f, NativeGameRules.bossDamageRate(0), .001f);
        assertEquals(13.55f, NativeGameRules.bossDamageRate(1), .001f);
        assertEquals(0f, NativeGameRules.crewWearRate(0) - .216f, .001f);
    }
}
