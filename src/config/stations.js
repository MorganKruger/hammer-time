// Spatial zones (XZ footprint, centered at `position`). Objects entering a zone
// trigger STATION_ENTER events that later systems (smelting, forging) listen to.
// Layout: customer counter on the north wall (z = -5.5); player spawns facing it.

export const STATIONS = {
  pile:    { id: 'pile',    label: 'Ore Pile', position: [ 7.5, 0, 4.5], size: [5, 4], color: 0x6b5d50 },
  smelter: { id: 'smelter', label: 'Smelter',  position: [ 8, 0, -3], size: [3, 3], color: 0xd9531e },
  anvil:   { id: 'anvil',   label: 'Anvil',    position: [-6, 0,  0], size: [3, 3], color: 0x5f7a8c },
};
