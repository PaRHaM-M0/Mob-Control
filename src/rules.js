export const startCrew = stage => 9 + Math.min(stage - 1, 5);
export const stageEnemies = stage => 7 + stage * 4;
export const shotStrength = crew => Math.max(1, Math.floor(crew * 0.14 + 1));
export const applyGate = (crew, choice) => Math.max(0, Math.floor(choice.label.startsWith('×') ? crew * choice.value : crew + choice.value));
export const stageReward = (stage, won, crew) => won ? 12 + stage * 4 : Math.max(3, Math.floor(crew / 3));
export const stageSpeed = stage => 0.115 + Math.min(0.025, stage * 0.002);
export const combatInterval = stage => Math.max(0.08, 0.3 - stage * 0.012);

const gateSchedule = [
  { multiplier: 2, otherLabel: '+12', otherValue: 12 },
  { multiplier: 2, otherLabel: '+18', otherValue: 18 },
  { multiplier: 3, otherLabel: '−15', otherValue: -15 },
  { multiplier: 2, otherLabel: '+24', otherValue: 24 },
  { multiplier: 2, otherLabel: '−8', otherValue: -8 },
  { multiplier: 3, otherLabel: '+10', otherValue: 10 },
  { multiplier: 2, otherLabel: '+30', otherValue: 30 },
  { multiplier: 2, otherLabel: '−12', otherValue: -12 }
];

export function stageGateChoices(stage) {
  const { multiplier, otherLabel, otherValue } = gateSchedule[(stage - 1) % gateSchedule.length];
  const boost = { label: `×${multiplier}`, value: multiplier };
  const alternate = { label: otherLabel, value: otherValue };
  const first = stage % 2 === 1 ? [boost, alternate] : [alternate, boost];
  const second = stage % 3 === 0
    ? [{ label: '×3', value: 3 }, { label: '−10', value: -10 }]
    : [{ label: '+20', value: 20 }, { label: '−10', value: -10 }];
  return [first, second];
}
