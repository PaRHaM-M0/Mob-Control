import { describe, expect, it } from 'vitest';
import { applyGate, shotStrength, stageEnemies, stageGateChoices, stageReward, startCrew } from './rules.js';

describe('stage rules', () => {
  it('ramps the starting crew and caps the bonus', () => {
    expect(Array.from({ length: 10 }, (_, i) => startCrew(i + 1))).toEqual([9, 10, 11, 12, 13, 14, 14, 14, 14, 14]);
  });
  it('adds four rivals per stage', () => {
    expect([1, 5, 10].map(stageEnemies)).toEqual([11, 27, 47]);
  });
  it('applies additive, multiplier, and non-negative floor gate math', () => {
    expect(applyGate(12, { label: '×2', value: 2 })).toBe(24);
    expect(applyGate(12, { label: '+18', value: 18 })).toBe(30);
    expect(applyGate(12, { label: '−15', value: -15 })).toBe(0);
  });
  it('alternates the multiplier side and scales the second gate on every third stage', () => {
    expect(stageGateChoices(1)[0].map(choice => choice.label)).toEqual(['×2', '+12']);
    expect(stageGateChoices(2)[0].map(choice => choice.label)).toEqual(['+18', '×2']);
    expect(stageGateChoices(3)[1].map(choice => choice.label)).toEqual(['×3', '−10']);
    expect(stageGateChoices(6)[0].map(choice => choice.label)).toEqual(['+10', '×3']);
  });
  it('never deals less than one rival damage', () => {
    expect(shotStrength(0)).toBe(1);
    expect(shotStrength(10)).toBe(2);
    expect(shotStrength(100)).toBe(15);
  });
  it('pays different rewards for wins and losses', () => {
    expect(stageReward(1, true, 12)).toBe(16);
    expect(stageReward(3, false, 11)).toBe(3);
  });
});
