import { EVENTS, STAMINA } from '../config/constants.js';

/** Player stamina pool. Pure state + events; knows nothing about dragging. */
export class StaminaSystem {
  constructor(bus) {
    this.bus = bus;
    this.bonus = 0;       // extra max stamina (upgrades)
    this.regenMult = 1;   // regen speed multiplier (upgrades)
    this.value = STAMINA.max;
    this._sinceDrain = Infinity;
    this._lastEmitted = -1;
  }

  get max() { return STAMINA.max + this.bonus; }
  get fraction() { return this.value / this.max; }
  get isLow() { return this.fraction <= STAMINA.lowThreshold; }

  /** 1 at full stamina, down to `exhaustedFactor` at zero. Scales drag strength. */
  get effectiveness() {
    return STAMINA.exhaustedFactor + (1 - STAMINA.exhaustedFactor) * Math.min(1, this.fraction * 2);
  }

  drain(amount) {
    this.value = Math.max(0, this.value - amount);
    this._sinceDrain = 0;
  }

  update(dt) {
    this._sinceDrain += dt;
    if (this._sinceDrain > STAMINA.regenDelaySec) {
      this.value = Math.min(this.max, this.value + STAMINA.regenPerSec * this.regenMult * dt);
    }
    if (Math.abs(this.value - this._lastEmitted) > 0.1) {
      this._lastEmitted = this.value;
      this.bus.emit(EVENTS.STAMINA_CHANGED, { value: this.value, fraction: this.fraction, low: this.isLow });
    }
  }
}
