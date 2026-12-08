import { alignedIndex, detentAngle, mod, nearestDetent, signedDelta } from './geometry.js';

const FRICTION = 6.5;      // flick travel = velocity / FRICTION, in degrees
const STIFFNESS = 210;
const DAMPING = 25;        // slightly underdamped: the detent is approached with a hint of give
const MAX_FLING = 3600;    // deg/s
const SAMPLE_MS = 110;     // window used to measure release velocity
const TAP_SLOP = 6;        // px of movement still counted as a tap
const TAP_MS = 450;
const MAX_DT = 1 / 30;

/**
 * One rotatable ring: pointer drag, release momentum and a spring that parks
 * the nearest sector in the slot. Rotation is stored by the owner; this class
 * only reads and writes it through getRotation/setRotation.
 */
export class Dial {
  constructor(el, options) {
    this.el = el;
    this.count = options.count;
    this.step = options.step;
    this.getRotation = options.getRotation;
    this.setRotation = options.setRotation;
    this.onSettle = options.onSettle;
    this.onStart = options.onStart;
    this.enabled = options.enabled !== false;

    this.mode = 'idle'; // idle | drag | spring
    this.target = this.getRotation();
    this.velocity = 0; // deg/s
    this.pointerAngle = 0;
    this.samples = [];
    this.activePointer = null;

    this.onPointerDown = this.onPointerDown.bind(this);
    this.onPointerMove = this.onPointerMove.bind(this);
    this.onPointerUp = this.onPointerUp.bind(this);
    this.onKeyDown = this.onKeyDown.bind(this);
    this.onWheel = this.onWheel.bind(this);

    el.addEventListener('pointerdown', this.onPointerDown);
    el.addEventListener('wheel', this.onWheel, { passive: false });
    el.addEventListener('keydown', this.onKeyDown);
  }

  get moving() {
    return this.mode !== 'idle';
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    this.el.style.touchAction = enabled ? 'none' : 'auto';
    if (!enabled) this.stop();
  }

  /**
   * The item count changed, so the step did too. Rotations scale by `scale`
   * (new step / old step), which keeps the sector distance of a queued spin.
   */
  update({ count, step, scale = 1 }) {
    this.count = count;
    this.step = step;
    if (this.mode === 'spring') this.target = nearestDetent(this.target * scale, step);
  }

  angleOf(event) {
    const rect = this.el.getBoundingClientRect();
    return Math.atan2(event.clientY - (rect.top + rect.height / 2),
      event.clientX - (rect.left + rect.width / 2)) * (180 / Math.PI);
  }

  onPointerDown(event) {
    if (!this.enabled || (event.button != null && event.button !== 0)) return;
    if (this.activePointer !== null) return;
    this.activePointer = event.pointerId;
    this.mode = 'drag';
    this.velocity = 0;
    this.pointerAngle = this.angleOf(event);
    this.startXY = [event.clientX, event.clientY];
    this.startAt = performance.now();
    this.dragged = false;
    // pointer capture retargets later events at this.el, so note the sector now
    this.hitIndex = Number(event.target?.closest?.('.cc__item')?.dataset.index ?? NaN);
    this.samples = [[this.startAt, this.getRotation()]];
    this.onStart?.();

    this.el.setPointerCapture?.(event.pointerId);
    this.el.addEventListener('pointermove', this.onPointerMove);
    this.el.addEventListener('pointerup', this.onPointerUp);
    this.el.addEventListener('pointercancel', this.onPointerUp);
    event.preventDefault();
    this.el.focus?.({ preventScroll: true });
  }

  onPointerMove(event) {
    if (this.mode !== 'drag' || event.pointerId !== this.activePointer) return;
    const angle = this.angleOf(event);
    const delta = signedDelta(this.pointerAngle, angle);
    this.pointerAngle = angle;

    const now = performance.now();
    this.setRotation(this.getRotation() + delta, true);
    this.samples.push([now, this.getRotation()]);
    while (this.samples.length > 2 && now - this.samples[0][0] > SAMPLE_MS) this.samples.shift();

    if (!this.dragged) {
      const [x, y] = this.startXY;
      this.dragged = Math.hypot(event.clientX - x, event.clientY - y) > TAP_SLOP;
    }
  }

  onPointerUp(event) {
    if (event.pointerId !== this.activePointer) return;
    this.el.removeEventListener('pointermove', this.onPointerMove);
    this.el.removeEventListener('pointerup', this.onPointerUp);
    this.el.removeEventListener('pointercancel', this.onPointerUp);
    this.el.releasePointerCapture?.(event.pointerId);
    this.activePointer = null;
    if (this.mode !== 'drag') return;

    const tapped = !this.dragged && performance.now() - this.startAt < TAP_MS;
    this.mode = 'idle';

    if (tapped && Number.isInteger(this.hitIndex)) this.spinToIndex(this.hitIndex, { linear: true });
    else this.fling(this.releaseVelocity());
  }

  releaseVelocity() {
    const last = this.samples.at(-1);
    const first = this.samples[0];
    const elapsed = (last[0] - first[0]) / 1000;
    if (elapsed < 0.005 || performance.now() - last[0] > SAMPLE_MS * 2) return 0;
    return Math.max(-MAX_FLING, Math.min(MAX_FLING, (last[1] - first[1]) / elapsed));
  }

  fling(degPerSecond) {
    if (Math.abs(degPerSecond) < 12) {
      this.snap();
      return;
    }
    // exponential decay covers velocity / FRICTION degrees before stopping
    const projected = this.getRotation() + degPerSecond / FRICTION;
    this.spinTo(projected, degPerSecond);
  }

  snap() {
    this.spinTo(nearestDetent(this.getRotation(), this.step), 0);
  }

  /**
   * Spring to an absolute rotation, rounded onto its nearest detent. Used for
   * momentum and for programmatic travel, where the distance is the point.
   */
  spinTo(wanted, velocity = 0) {
    this.target = nearestDetent(wanted, this.step);
    this.velocity = velocity;
    this.mode = 'spring';
    this.onStart?.();
  }

  /**
   * Bring `index` to the slot. `linear` refuses the shortcut that crosses the
   * seam between the last and first sector, so tapping a day label always
   * selects that day of this month instead of rolling into the next one.
   */
  spinToIndex(index, { linear = false } = {}) {
    const current = this.getRotation();
    if (linear) {
      const here = mod(Math.round(-current / this.step), this.count);
      this.spinTo(detentAngle(here, this.step, current) - (index - here) * this.step);
      return;
    }
    this.spinTo(detentAngle(mod(index, this.count), this.step, current));
  }

  nudge(steps) {
    const from = this.mode === 'spring'
      ? mod(Math.round(-this.target / this.step), this.count)
      : alignedIndex(this.getRotation(), this.step, this.count);
    this.spinToIndex(from + steps);
  }

  onKeyDown(event) {
    if (!this.enabled) return;
    const keys = {
      ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1,
      PageUp: 3, PageDown: -3,
    };
    if (event.key in keys) {
      this.nudge(keys[event.key]);
    } else if (event.key === 'Home') {
      this.spinToIndex(0);
    } else if (event.key === 'End') {
      this.spinToIndex(this.count - 1);
    } else {
      return;
    }
    event.preventDefault();
  }

  onWheel(event) {
    if (!this.enabled) return;
    event.preventDefault();
    this.nudge(Math.sign(event.deltaY || event.deltaX) || 1);
  }

  stop() {
    this.mode = 'idle';
    this.velocity = 0;
  }

  /** Advance the spring by `dt` seconds. Returns true while still moving. */
  tick(dt) {
    if (this.mode === 'drag') return true;
    if (this.mode !== 'spring') return false;
    dt = Math.min(dt, MAX_DT);
    const x = this.getRotation();
    const accel = -STIFFNESS * (x - this.target) - DAMPING * this.velocity;
    this.velocity += accel * dt;
    const next = x + this.velocity * dt;
    this.setRotation(next, true);
    if (Math.abs(next - this.target) < 0.02 && Math.abs(this.velocity) < 0.6) {
      this.setRotation(this.target, true);
      this.mode = 'idle';
      this.velocity = 0;
      this.onSettle?.();
      return false;
    }
    return true;
  }

  destroy() {
    this.stop();
    if (this.activePointer !== null) {
      this.el.removeEventListener('pointermove', this.onPointerMove);
      this.el.removeEventListener('pointerup', this.onPointerUp);
      this.el.removeEventListener('pointercancel', this.onPointerUp);
    }
    this.el.removeEventListener('pointerdown', this.onPointerDown);
    this.el.removeEventListener('wheel', this.onWheel);
    this.el.removeEventListener('keydown', this.onKeyDown);
  }
}
