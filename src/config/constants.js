// All tunable numbers live here so balancing never touches logic.

export const GAME_STATES = Object.freeze({
  DAY_START: 'Day_Start',
  CUSTOMER_ACTIVE: 'Customer_Active',
  CRAFTING: 'Crafting',
  ORDER_COMPLETE: 'Order_Complete',
  DAY_END: 'Day_End',
});

export const EVENTS = Object.freeze({
  STATE_CHANGED: 'state:changed',
  STAMINA_CHANGED: 'stamina:changed',
  HUD_WARNING: 'hud:warning',
  DRAG_START: 'drag:start',
  DRAG_END: 'drag:end',
  HAMMER_SWING: 'hammer:swing',
  HAMMER_HIT: 'hammer:hit',
  ANVIL_DONE: 'anvil:done',
  TEMPLATE_SELECTED: 'template:selected',
  DEMAND_CHANGED: 'demand:changed',
  STATION_ENTER: 'station:enter',
  STATION_EXIT: 'station:exit',
  ORDER_STARTED: 'order:started',
  ORDER_COMPLETED: 'order:completed',
  GOLD_CHANGED: 'gold:changed',
  DAY_CHANGED: 'day:changed',
  OBJECT_SPAWNED: 'object:spawned',
  OBJECT_REMOVED: 'object:removed',
  OBJECT_STOLEN: 'object:stolen',
  DELIVERY_ARRIVED: 'delivery:arrived',
  PROMPT: 'hud:prompt',
  UPGRADE_CHANGED: 'upgrade:changed',
  HAMMER_EQUIPPED: 'hammer:equipped',
  BELLOWS_PUMPED: 'bellows:pumped',
  SMELT_ADDED: 'smelt:added',
  SMELT_DONE: 'smelt:done',
});

export const PHYSICS = {
  gravity: -20,           // a bit stronger than real life: things feel heavy
  fixedStep: 1 / 60,
  maxSubSteps: 4,
  linearDamping: 0.8,      // doubles as sliding friction: 12 m/s launch slides ~7 m
  angularDamping: 0.6,
  floorFriction: 0.7,
  restitution: 0.05,
};

export const SHOP_OBJECT_DEFAULTS = {
  ore:       { mass: 60, size: [0.9, 0.7, 0.9], color: 0x7a6f66 },
  equipment: { mass: 90, size: [1.4, 0.4, 0.5], color: 0x8a9aa8 },
  tool:      { mass: 45, size: [1.0, 0.3, 0.3], color: 0x9c7a4a },
  bar:       { mass: 40, size: [1.1, 0.22, 0.34], color: 0x9aa0a6 },
};

export const DRAG = {
  // Skyrim-style carry: the object floats at the crosshair, pulled by velocity.
  maxSpeed: 1.2,          // m/s cap for a 60kg object at full stamina
  refMass: 60,            // heavier than this => proportionally slower
  holdGain: 10,           // 1/s: how hard it chases the hold point
  minHoldDist: 1.0,
  maxHoldDist: 2.8,
  breakDistance: 4.0,     // if it lags this far behind, you lose your grip
  carrySpeedScale: 0.5,   // player walks slower while carrying
  staminaCostPerSec: 12,
  grabCost: 3,
};

export const STAMINA = {
  max: 100,
  regenPerSec: 8,
  regenDelaySec: 1.2,     // pause after last drain before regen starts
  lowThreshold: 0.25,     // fraction of max considered "low"
  exhaustedFactor: 0.15,  // drag strength multiplier at 0 stamina
};

export const WARNINGS = {
  hammerHint: 'The hammer is more effective for this.',
  repeatedDragWindowSec: 20,
  repeatedDragCount: 4,
  cooldownSec: 4,
  displaySec: 2.5,
};

export const CAMERA = {
  fov: 72,
  near: 0.05,
  eyeHeight: 1.7,
};

export const PLAYER = {
  radius: 0.45,
  mass: 70,
  speed: 4.5,
  lookSens: 0.0022,       // rad per pixel
  reach: 3.2,             // grab distance
  spawn: [0, 2],          // x, z
};

// Where the hammer head hangs when held (camera space, metres) and how swings behave.
export const HAND = {
  restRight: 0.3,
  restDown: 0.12,
  restForward: 0.65,
  windupBack: 0.18,       // head pulls back toward the player...
  windupUp: 0.32,         // ...and up before a strike
  reachMaxDist: 2.1,      // how far the slow "held out" poke can extend
  reachSpeed: 1.4,        // m/s: as slow as walking-with-a-load pushes
  aimRange: 3.0,          // aim point when the crosshair hits nothing
  clickHoldSec: 0.2,      // click shorter than this = swing, longer = grab (on objects)
  minHitSpeed: 3,         // m/s below this a strike does not throw anything
  hitCooldownSec: 0.35,   // per target
};

// Collision groups: the player walks through loose objects (so you never
// bulldoze ore by accident) but not through walls and furniture.
// PLAYER_WALL blocks only the player: it keeps you inside the shop while loose
// objects (and the hammer) can still fly out of the open front.
export const COLLISION = { STATIC: 1, PLAYER: 2, DYNAMIC: 4, PLAYER_WALL: 8 };

export const SHOP = {
  width: 22,
  depth: 14,
  wallHeight: 4,
  backDoor: [4.5, 10.5],  // x range of the open loading bay in the south wall
};
