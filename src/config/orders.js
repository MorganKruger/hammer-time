// Fixed order arrays per day. Placeholder content only.

export const ORDER_TYPES = Object.freeze({
  CREATION: 'creation',         // template -> ore -> smelter -> forge -> shape
  MODIFICATION: 'modification', // upgrade / fix a customer's existing item
});

export const DAYS = [
  {
    day: 1,
    orders: [
      { id: 'd1o1', icon: 'plowshare', type: ORDER_TYPES.CREATION,     customer: 'Farmer Joss', item: 'Iron Plowshare', basePay: 40, runes: [] },
      { id: 'd1o2', icon: 'helm', type: ORDER_TYPES.MODIFICATION, customer: 'Guard Brenna', item: 'Dented Helm (repair)', basePay: 30, runes: [] },
      { id: 'd1o3', icon: 'cleaver', type: ORDER_TYPES.CREATION,     customer: 'Mara the Cook', item: 'Iron Cleaver', basePay: 55, runes: ['reinforce'] },
    ],
  },
  {
    day: 2,
    orders: [
      { id: 'd2o1', icon: 'sword', type: ORDER_TYPES.CREATION,     customer: 'Sir Aldric', item: 'Longsword', basePay: 90, runes: ['flame'] },
      { id: 'd2o2', icon: 'dagger', type: ORDER_TYPES.MODIFICATION, customer: 'Pip', item: 'Rusty Dagger (upgrade)', basePay: 60, runes: [] },
    ],
  },
];

// Which catalog pieces satisfy an order's icon (the first is the one that gets the star on the template wall).
export const ICON_ITEMS = {
  plowshare: ['plowshare'], helm: ['greathelm'], cleaver: ['cleaver'],
  sword: ['longsword', 'broadsword'], dagger: ['dagger'],
};
