import { EVENTS } from '../config/constants.js';

/**
 * Generic, data-driven state machine.
 *   states: { [name]: { enter?(ctx, from), update?(ctx, dt), exit?(ctx, to), next?: string[] } }
 * `next` whitelists legal transitions; omit it to allow any.
 */
export class StateMachine {
  constructor(states, ctx, bus) {
    this.states = states;
    this.ctx = ctx;
    this.bus = bus;
    this.current = null;
  }

  transition(to) {
    const def = this.states[to];
    if (!def) throw new Error(`Unknown state: ${to}`);
    const from = this.current;
    if (from) {
      const allowed = this.states[from].next;
      if (allowed && !allowed.includes(to)) {
        throw new Error(`Illegal transition ${from} -> ${to}`);
      }
      this.states[from].exit?.(this.ctx, to);
    }
    this.current = to;
    def.enter?.(this.ctx, from);
    this.bus.emit(EVENTS.STATE_CHANGED, { from, to });
  }

  update(dt) {
    if (this.current) this.states[this.current].update?.(this.ctx, dt);
  }
}
