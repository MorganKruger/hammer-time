// Hammer definitions (data only). Upgrades/reinforcements in later phases
// produce modified copies of these stat blocks.
//
// The hammer is a real dynamic body (gravity applies) carried by a force-limited
// "hand" motor. Three ways it moves things:
//   - carried / held out (RMB): slow, like the player's own body. No throw.
//   - struck (click): whipped at the crosshair at strikeSpeed. The hit throws
//     the target with  impulse = target.mass * launchSpeed * (speed/swingSpeed)^2
//     so force grows with the SQUARE of hammer speed, and is proportional to the
//     target's mass (a 90kg anvil-sized item leaves as fast as a 45kg tool).

export const HAMMERS = {
  basic: {
    id: 'basic',
    name: 'Apprentice Hammer',
    mass: 25,
    // Visual dimensions of the head (x: thickness, y: height, z: length along the strike).
    headSize: [0.12, 0.12, 0.26],
    handleLength: 0.42,
    colliderRadius: 0.16,
    holdAccel: 90,         // max motor acceleration while carrying (gravity is 20)
    windupTime: 0.09,      // s: pull back
    strikeTime: 0.22,      // s: max duration of the whip
    recoverTime: 0.25,     // s: return to rest before the next swing
    strikeSpeed: 14,       // m/s the head is driven at during the whip
    strikeAccel: 3000,
    swingSpeed: 12,        // m/s that counts as a full-power hit
    launchSpeed: 12,       // m/s given to any hit object at full power
    price: 0,
  },
  heavy: {
    id: 'heavy',
    name: 'Journeyman Sledge',
    mass: 45,
    headSize: [0.18, 0.18, 0.4],
    handleLength: 0.55,
    colliderRadius: 0.22,
    holdAccel: 80,
    windupTime: 0.12,
    strikeTime: 0.26,
    recoverTime: 0.35,
    strikeSpeed: 12,
    strikeAccel: 3000,
    swingSpeed: 11,
    launchSpeed: 17,
    price: 250,
  },
  master: {
    id: 'master',
    name: 'Masterwork Maul',
    mass: 70,
    headSize: [0.26, 0.26, 0.55],
    handleLength: 0.7,
    colliderRadius: 0.3,
    holdAccel: 70,
    windupTime: 0.16,
    strikeTime: 0.32,
    recoverTime: 0.5,
    strikeSpeed: 10.5,
    strikeAccel: 3500,
    swingSpeed: 9.5,
    launchSpeed: 22,
    price: 500,
  },
};
