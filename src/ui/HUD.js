import { EVENTS, GAME_STATES } from '../config/constants.js';

/** DOM overlay. Purely reactive: it subscribes to bus events and never touches game systems. */
export class HUD {
  constructor(bus, { onAdvance } = {}) {
    const $ = (s) => document.querySelector(s);
    this.left = $('#hud-top-left');
    this.right = $('#hud-top-right');
    this.order = $('#hud-order');
    this.fill = $('#hud-stamina .fill');
    this.warning = $('#hud-warning');
    this._warnTimer = null;
    this.gold = 0;
    this.day = 1;
    this.state = '';

    $('#btn-advance').addEventListener('click', () => onAdvance?.());

    bus.on(EVENTS.STAMINA_CHANGED, ({ fraction, low }) => {
      this.fill.style.width = `${fraction * 100}%`;
      this.fill.classList.toggle('low', low);
    });
    this.prompt = $('#hud-prompt');
    bus.on(EVENTS.PROMPT, ({ text }) => {
      this.prompt.textContent = text ?? '';
      this.prompt.style.display = text ? 'block' : 'none';
    });
    bus.on(EVENTS.HUD_WARNING, ({ text, durationSec }) => this._showWarning(text, durationSec));
    bus.on(EVENTS.GOLD_CHANGED, ({ gold }) => { this.gold = gold; this._render(); });
    bus.on(EVENTS.DAY_CHANGED, ({ day }) => { this.day = day; this._render(); });
    bus.on(EVENTS.STATE_CHANGED, ({ to }) => {
      this.state = to;
      if (to === GAME_STATES.DAY_START || to === GAME_STATES.DAY_END) this.order.style.display = 'none';
      this._render();
    });
    bus.on(EVENTS.ORDER_STARTED, ({ order }) => {
      this.order.style.display = 'block';
      this.order.innerHTML = `<b>${order.customer}</b> (${order.type})<br/>${order.item}<br/>Base pay: ${order.basePay}g`;
    });
    bus.on(EVENTS.ORDER_COMPLETED, ({ pay, quality }) => {
      this.order.innerHTML += `<br/><i>Paid ${pay}g (quality ${(quality * 100).toFixed(0)}%)</i>`;
    });
    this._render();
  }

  _render() {
    this.left.innerHTML = `Day ${this.day}<br/>${this.state.replace(/_/g, ' ')}`;
    this.right.innerHTML = `Gold: ${this.gold}g`;
  }

  _showWarning(text, sec) {
    this.warning.textContent = text;
    this.warning.classList.add('show');
    clearTimeout(this._warnTimer);
    this._warnTimer = setTimeout(() => this.warning.classList.remove('show'), sec * 1000);
  }
}
