import { describe, expect, it } from 'vitest';
import { VIDEO_WAVES, GATE_HEADSTART, GATE_STEP, MAX_CREW, STARTING_CREW, bossDamageRate, bossGateResult, sideGateResult } from './rules.js';

describe('video-based lane and wave rules', () => {
  it('starts at the short countdown with three starter units', () => {
    expect(STARTING_CREW).toBe(3);
  });

  it('keeps a recurring +1 lane and a high-yield +99 lane', () => {
    expect(sideGateResult(3, 'left')).toBe(4);
    expect(sideGateResult(3, 'right')).toBe(102);
    expect(GATE_HEADSTART).toBe(6);
    expect(GATE_STEP).toBe(1.35);
  });

  it('uses the visible boss and horde figures from the supplied ad', () => {
    expect(VIDEO_WAVES.map(({ hp }) => hp)).toEqual([150, 1000, 186, 124]);
    expect(VIDEO_WAVES.map(({ army }) => army)).toEqual([1000, 1000, 742, 405]);
  });

  it('applies the displayed x99 and +1000 choices, then the x99999 finale', () => {
    expect(bossGateResult(3, 'left', 0)).toBe(297);
    expect(bossGateResult(3, 'right', 0)).toBe(1003);
    expect(bossGateResult(2, 'left', 3)).toBe(199998);
    expect(bossGateResult(200, 'left', 3)).toBe(MAX_CREW);
    expect(bossGateResult(3, 'right', 3)).toBe(408);
  });

  it('keeps a minimum boss attack and scales damage with a larger crowd', () => {
    expect(bossDamageRate(0)).toBe(12);
    expect(bossDamageRate(1000)).toBeGreaterThan(bossDamageRate(100));
  });
});
