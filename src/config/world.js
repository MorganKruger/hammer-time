// Street layout and crowd tuning. The shop's open front faces NORTH (-z).
//
//   z = -7        shop front line (counter behind it)
//   -10 .. -7     near sidewalk / porch
//   -17 .. -10    road
//   -20 .. -17    far sidewalk, then the tall buildings across the street
//
// Buildings flank the shop east and west; city walls with gates close both
// ends of the street at x = +-64.

export const STREET = {
  frontZ: -7,
  nearWalk: [-10, -7],
  road: [-17, -10],
  farWalk: [-20, -17],
  wallX: 64,
  limitX: 72,              // crowd wraps around at +-limitX
  counterStandX: -1.2,     // where an order customer stands
  browseStandX: 1.6,       // where a passer-by who stops in stands
  standZ: -6.45,
};

// One entry per lane of foot traffic. `dir` is +1 (east) or -1 (west).
export const LANES = [
  { z: -8.5,  dir:  1, speed: 1.00, count: 6,  zone: 'near' },
  { z: -9.4,  dir: -1, speed: 1.10, count: 6,  zone: 'near' },
  { z: -11.2, dir:  1, speed: 1.55, count: 11, zone: 'road' },
  { z: -12.4, dir:  1, speed: 1.25, count: 10, zone: 'road' },
  { z: -14.6, dir: -1, speed: 1.30, count: 10, zone: 'road' },
  { z: -15.8, dir: -1, speed: 1.60, count: 10, zone: 'road' },
  { z: -18.0, dir:  1, speed: 0.95, count: 5,  zone: 'far' },
  { z: -19.0, dir: -1, speed: 1.05, count: 6,  zone: 'far' },
];

export const CROWD = {
  browseEverySec: [16, 32],  // how often a passer-by considers stopping in
  browseWaitSec: [12, 22],
  cartChance: 0.12,
};

// The alley behind the shop. The back door opens onto it.
export const ALLEY = {
  z0: 7.5,
  z1: 14,
  laneZ: 10.9,
  doorX: 7.5,
  entryX: 58,              // where delivery people appear / leave (by the city wall)
};

// Ore deliveries: only when the shop is nearly out.
export const DELIVERY = {
  lowOreCount: 2,          // ore left inside the shop at or below this triggers a delivery
  arriveDelaySec: [6, 12],
  cooldownSec: 30,
  oreCount: [5, 6],
  walkSpeed: 1.5,
  unloadIntervalSec: 0.5,
};

// Anything that leaves the shop is as good as gone. Street NPCs may snatch it;
// whatever nobody takes vanishes after a while so objects never pile up.
export const THEFT = {
  settleSpeed: 2,          // m/s: only grab things that have mostly stopped
  firstCheckSec: 1.5,
  checkEverySec: 5,
  chance: 0.65,            // per check
  maxDistance: 30,         // how far along the street a thief can come from
  runMultiplier: 2.4,      // sprint speed vs normal walking
  despawnAfterSec: 60,
};
