// Upgrade catalogue for the bulletin board. `levels` lists the price of each level.
// Effects are applied by systems/UpgradeSystem.js (see `apply`).

export const UPGRADE_CATEGORIES = [
  { id: 'hammers', label: 'Hammers' },
  { id: 'shop', label: 'Shop' },
  { id: 'marketing', label: 'Marketing' },
];

export const UPGRADES = [
  { id: 'hammer_heavy', cat: 'hammers', name: 'Journeyman Sledge', desc: 'A heavier head. Throws things much harder, but swings slower.', levels: [150], hammer: 'heavy' },
  { id: 'hammer_master', cat: 'hammers', name: 'Masterwork Maul', desc: 'A huge two-handed maul. Launches almost anything across the shop.', levels: [500], hammer: 'master' },

  { id: 'bellows', cat: 'shop', name: 'Bigger Bellows', desc: '+25% heat per pump, for both furnaces.', levels: [120, 200, 320] },
  { id: 'lining', cat: 'shop', name: 'Furnace Lining', desc: 'Furnaces lose heat 20% slower.', levels: [100, 180, 300] },
  { id: 'tonic', cat: 'shop', name: 'Stamina Tonic', desc: '+25 stamina and faster recovery.', levels: [80, 140] },

  { id: 'sign', cat: 'marketing', name: 'Painted Sign', desc: '+10% payment on every order.', levels: [120, 240, 400] },
  { id: 'crier', cat: 'marketing', name: 'Town Crier', desc: 'Spreads your name through the city: +15% payment.', levels: [200, 450] },
];
