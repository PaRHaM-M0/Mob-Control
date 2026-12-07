export const VIDEO_WAVES = [
  { at: 14, hp: 150, army: 1000, sideGate: 1000, multiplier: 99, giant: 1.0 },
  { at: 34, hp: 1000, army: 1000, sideGate: 1000, multiplier: 99, giant: 1.08 },
  { at: 54, hp: 186, army: 742, sideGate: 742, multiplier: 99, giant: 1.14 },
  { at: 74, hp: 124, army: 405, sideGate: 405, multiplier: 99999, giant: 1.2, final: true }
];

export const GATE_STEP = 1.35;
export const GATE_HEADSTART = 6;
export const STARTING_CREW = 3;
export const MAX_CREW = 9_999_999;
export const sideGateResult = (crew, side) => Math.min(MAX_CREW, crew + (side === 'left' ? 1 : 99));
export const bossGateResult = (crew, side, waveIndex) => {
  const wave = VIDEO_WAVES[waveIndex];
  if (side === 'left') return Math.min(MAX_CREW, Math.floor(crew * wave.multiplier));
  return Math.min(MAX_CREW, crew + wave.sideGate);
};
export const bossDamageRate = crew => 12 + Math.sqrt(Math.max(0, crew)) * 1.55;
