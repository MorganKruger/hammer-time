import { EVENTS, GAME_STATES as S } from '../config/constants.js';
import { StateMachine } from '../core/StateMachine.js';

/**
 * Runs the day cycle on top of the generic StateMachine:
 *   Day_Start -> Customer_Active -> Crafting -> Order_Complete -> (Customer_Active | Day_End)
 *   Day_End -> Day_Start (next day)
 *
 * Phase 1 leaves "when is the order finished?" to `advance()` (debug button).
 * Later phases call advance() / completeOrder() from crafting systems.
 */
// Seconds the game rests in each state before moving on by itself, so there is
// always another customer on the way (short down time between orders).
const AUTO_ADVANCE = { [S.DAY_START]: 1.5, [S.ORDER_COMPLETE]: 7, [S.DAY_END]: 5 };

export class DayManager {
  constructor({ bus, days, quality }) {
    this.bus = bus;
    this.days = days;
    this.quality = quality;
    this.dayIndex = 0;
    this.orderIndex = 0;
    this.gold = 150;          // starting purse
    this.payMultiplier = 1;   // marketing upgrades

    this._restT = 0;
    bus.on(EVENTS.STATE_CHANGED, () => { this._restT = 0; });

    this.fsm = new StateMachine({
      [S.DAY_START]: {
        next: [S.CUSTOMER_ACTIVE],
        enter: (c) => {
          c.orderIndex = 0;
          c.bus.emit(EVENTS.DAY_CHANGED, { day: c.day.day });
          c.bus.emit(EVENTS.GOLD_CHANGED, { gold: c.gold });
        },
      },
      [S.CUSTOMER_ACTIVE]: {
        next: [S.CRAFTING],
        enter: (c) => c.bus.emit(EVENTS.ORDER_STARTED, { order: c.order }),
      },
      [S.CRAFTING]: {
        next: [S.ORDER_COMPLETE],
        enter: (c) => c.quality.reset(),
      },
      [S.ORDER_COMPLETE]: {
        next: [S.CUSTOMER_ACTIVE, S.DAY_END],
        enter: (c) => {
          const pay = Math.round(c.quality.payout(c.order.basePay) * c.payMultiplier);
          c.gold += pay;
          c.bus.emit(EVENTS.ORDER_COMPLETED, { order: c.order, pay, quality: c.quality.overall });
          c.bus.emit(EVENTS.GOLD_CHANGED, { gold: c.gold });
        },
      },
      [S.DAY_END]: { next: [S.DAY_START] },
    }, this, bus);
  }

  get day() { return this.days[this.dayIndex % this.days.length]; }
  get order() { return this.day.orders[this.orderIndex]; }
  get state() { return this.fsm.current; }

  /** Gold from a sale that is not part of an order. */
  earn(amount) {
    this.gold += amount;
    this.bus.emit(EVENTS.GOLD_CHANGED, { gold: this.gold });
  }

  /** Spend gold if there is enough. Returns whether it worked. */
  spend(amount) {
    if (this.gold < amount) return false;
    this.gold -= amount;
    this.bus.emit(EVENTS.GOLD_CHANGED, { gold: this.gold });
    return true;
  }

  start() { this.fsm.transition(S.DAY_START); }

  /** Move to the next logical state. Single entry point for progression. */
  advance() {
    switch (this.state) {
      case S.DAY_START:       return this.fsm.transition(S.CUSTOMER_ACTIVE);
      case S.CUSTOMER_ACTIVE: return this.fsm.transition(S.CRAFTING);
      case S.CRAFTING:        return this.fsm.transition(S.ORDER_COMPLETE);
      case S.ORDER_COMPLETE:
        this.orderIndex++;
        return this.orderIndex < this.day.orders.length
          ? this.fsm.transition(S.CUSTOMER_ACTIVE)
          : this.fsm.transition(S.DAY_END);
      case S.DAY_END:
        this.dayIndex++;
        return this.fsm.transition(S.DAY_START);
    }
  }

  update(dt) {
    this.fsm.update(dt);
    const rest = AUTO_ADVANCE[this.state];
    if (rest !== undefined && (this._restT += dt) >= rest) this.advance();
  }
}
