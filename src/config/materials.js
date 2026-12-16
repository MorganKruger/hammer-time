// Materials and the heat model. Temperatures are in game degrees on a 0..HEAT.max gauge.
//
// SMELTING: ore melts into a bar while the smelter is at or above `melt`.
//   melt .. melt+sweetTol   perfect heat (full quality)
//   above melt+burnTol      burning the metal (poor quality, slower)
// FORGING: bars glow toward the forge temperature; `forge` is the workable window
// (used by the forge gauge and, later, by shaping).

export const MATERIALS = {
  copper: { id: 'copper', label: 'Copper', short: 'Cu', melt: 500,  forge: [450, 650],  oreColor: 0x9a6040, barColor: 0xc77b4a, weight: 0.45, gauge: '#d9843f' },
  gold:   { id: 'gold',   label: 'Gold',   short: 'Au', melt: 700,  forge: [650, 850],  oreColor: 0xd9a93a, barColor: 0xe6c04a, weight: 0.20, gauge: '#f0d060' },
  iron:   { id: 'iron',   label: 'Iron',   short: 'Fe', melt: 900, forge: [800, 1050], oreColor: 0x6f6a66, barColor: 0x9aa0a6, weight: 0.35, gauge: '#9fb0c0' },
};

export function randomMaterial(rng) {
  let r = rng();
  for (const m of Object.values(MATERIALS)) { if ((r -= m.weight) <= 0) return m.id; }
  return 'iron';
}

export const HEAT = {
  ambient: 20,
  max: 1600,
  hitGain: 110,            // degrees added by a full-power hit on the bellows
  minHitPower: 0.3,       // weakest counted hit (fraction of full power)
  coolBase: 6,            // degrees/s lost regardless
  coolPerDeg: 0.025,      // ...plus this fraction of (temp - ambient) per second
  smeltSeconds: 5,        // seconds of good heat per bar
  sweetTol: 140,
  burnTol: 320,
  forgeHeatRate: 0.5,     // 1/s: how fast a bar in the forge approaches forge temperature
  forgeCoolRate: 0.08,    // 1/s: how fast a bar cools outside
};
