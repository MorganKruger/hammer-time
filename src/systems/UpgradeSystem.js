import { EVENTS } from '../config/constants.js';
import { HAMMERS } from '../config/hammers.js';
import { UPGRADES } from '../config/upgrades.js';

/**
 * Owns what the player has bought and applies it. Other systems read the
 * shared `mods` object (furnaces) or are pushed to (stamina, pay, hammer).
 */
export class UpgradeSystem {
  constructor({ bus, days, stamina, hammer }) {
    this.bus = bus; this.days = days; this.stamina = stamina; this.hammer = hammer;
    this.levels = {};                      // upgrade id -> level bought
    this.ownedHammers = new Set(['basic']);
    this.equipped = 'basic';
    this.mods = { heatGain: 1, coolMult: 1 };
    this._apply();
  }

  level(id) { return this.levels[id] ?? 0; }
  find(id) { return UPGRADES.find((u) => u.id === id); }

  /** Price of the next level, or null when maxed / owned. */
  nextPrice(u) { return u.levels[this.level(u.id)] ?? null; }

  buy(id) {
    const u = this.find(id);
    const price = u && this.nextPrice(u);
    if (price == null) return false;
    if (!this.days.spend(price)) return false;
    this.levels[id] = this.level(id) + 1;
    if (u.hammer) { this.ownedHammers.add(u.hammer); this.equip(u.hammer); }
    this._apply();
    this.bus.emit(EVENTS.UPGRADE_CHANGED, { id });
    return true;
  }

  equip(hammerId) {
    if (!this.ownedHammers.has(hammerId)) return false;
    this.equipped = hammerId;
    this.hammer.setStats(HAMMERS[hammerId]);
    this.bus.emit(EVENTS.HAMMER_EQUIPPED, { id: hammerId });
    this.bus.emit(EVENTS.UPGRADE_CHANGED, { id: hammerId });
    return true;
  }

  _apply() {
    const L = (id) => this.level(id);
    this.mods.heatGain = 1 + 0.25 * L('bellows');
    this.mods.coolMult = Math.pow(0.8, L('lining'));
    this.stamina.bonus = 25 * L('tonic');
    this.stamina.regenMult = 1 + 0.3 * L('tonic');
    this.days.payMultiplier = 1 + 0.10 * L('sign') + 0.15 * L('crier');
  }
}
