/**
 * Collects 0..1 scores from physical tasks during an order and converts them
 * into a payout multiplier. Phase 1: accounting only. Smelting, forging and
 * stamping will call `record()` in later phases.
 */
export class QualitySystem {
  constructor() {
    this.reset();
  }

  reset() {
    this.scores = {}; // taskName -> number[]
  }

  record(task, score) {
    (this.scores[task] ??= []).push(Math.max(0, Math.min(1, score)));
  }

  /** Average per task, then average across tasks. 1 when nothing recorded. */
  get overall() {
    const tasks = Object.values(this.scores);
    if (!tasks.length) return 1;
    const avgs = tasks.map((a) => a.reduce((x, y) => x + y, 0) / a.length);
    return avgs.reduce((x, y) => x + y, 0) / avgs.length;
  }

  /** 0.5x at worst quality up to 1.5x at perfect. */
  get multiplier() {
    return 0.5 + this.overall;
  }

  payout(basePay) {
    return Math.round(basePay * this.multiplier);
  }
}
