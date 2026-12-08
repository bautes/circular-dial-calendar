import {
  clampDay, daysInMonth, longLabel, toDate, toISO, toParts, weekdayIndex,
} from './calendar.js';
import {
  alignedIndex, crossedIndices, crossedPositions, detentAngle, fitDial, mod, position, stepAngle, yearWindow,
} from './geometry.js';
import {
  buildWheel, monthLabels, placeRing, renderRing, RING_DEFS, weekdayLabels,
} from './render.js';
import { Dial } from './ring.js';

export const SLOTS = { top: 0, right: 90, bottom: 180, left: 270 };
export const EVENTS = ['tick', 'change'];

const DEFAULTS = {
  date: null,
  size: 600, // the largest the dial gets; with `fit` it shrinks to the width of its host
  ringWidth: 44,
  slot: 'left',
  readout: true,
  locale: undefined,
  eventPrefix: 'cc',
  readOnly: false,
  fit: true,
  minSize: 340,
  yearSectors: 12, // how many years the year ring carries at once
  weekdayRing: true,
  onTick: null,
  onChange: null,
};

// what the readout column adds to the box's own width: 26px margin beside the dial + 2px grid gap
const READOUT_GUTTER = 28;

/** The window is centred on the slot, so the ring needs an even number of sectors. */
function evenSectors(value) {
  const count = Math.round(Number(value));
  if (!Number.isInteger(count) || count < 4) {
    throw new RangeError(`yearSectors needs an integer of 4 or more, got ${value}`);
  }
  return count - (count % 2);
}

function buildReadout(host) {
  const readout = document.createElement('div');
  readout.className = 'cc__readout';
  const refs = {};
  for (const key of ['weekday', 'day', 'month', 'year']) {
    refs[key] = document.createElement('div');
    refs[key].className = `cc__readout-${key}`;
    readout.append(refs[key]);
  }
  refs.long = document.createElement('div');
  refs.long.className = 'cc__readout-long';
  readout.append(refs.long);
  host.append(readout);
  return { readout, ...refs };
}

/**
 * Concentric day / month / weekday / year rings that turn like a safe dial, the
 * day ring outside and the years innermost. The sector sitting in the slot — at
 * the readout box, unless `readout: false` left it out — is the current date, and
 * every sector that reaches it dispatches a `<prefix>:tick` event. The dial is
 * scaled to the width of the element it is mounted on, so a narrow container gets
 * a small dial instead of a scrollbar.
 */
export class CircularCalendar {
  constructor(target, options = {}) {
    const opts = { ...DEFAULTS, ...options };
    if (!(opts.slot in SLOTS)) throw new RangeError(`slot must be one of ${Object.keys(SLOTS)}`);
    const el = typeof target === 'string' ? document.querySelector(target) : target;
    if (!el?.nodeType) throw new TypeError('CircularCalendar needs an element or a selector');

    this.el = el;
    this.opts = opts;
    this.slotDeg = SLOTS[opts.slot];
    this.paintOpts = { slotDeg: this.slotDeg };
    this.locale = opts.locale;
    this.monthNames = monthLabels(opts.locale);
    this.weekdayNames = weekdayLabels(opts.locale);

    const start = toParts(opts.date);
    this.yearSectors = evenSectors(opts.yearSectors);
    this.parts = { ...start, day: clampDay(start.year, start.month, start.day) };
    this.yearOrigin = start.year; // the year the ring's rotation reads as position 0

    el.classList.add('cc');
    el.dataset.slot = opts.slot;
    el.style.setProperty('--cc-slot', `${this.slotDeg}deg`);

    this.authored = { size: opts.size, ringWidth: opts.ringWidth };
    this.geom = { size: opts.size, ringWidth: opts.ringWidth, stacked: false };
    this.fitted = null;

    this.readout = buildReadout(el);
    this.dom = { ...buildWheel(el, this.geom), ...this.readout };
    this.rings = this.dom.rings;
    // the weekday band is always built and only hidden, so a dial that starts
    // without one can still be given it — and `reached()` can always park it
    this.rings.get('weekday').el.hidden = !opts.weekdayRing;
    this.applyReadout(opts.readout);
    this.measure(); // the rings are placed for real once the host has been measured

    if (opts.fit && typeof ResizeObserver === 'function') {
      this.observer = new ResizeObserver(() => this.measure());
      this.observer.observe(el);
    }

    for (const ring of this.rings.values()) {
      ring.values = this.valuesFor(ring.key);
      ring.rotation = 0;
      renderRing(ring, ring.values, this.paintOpts);
    }

    this.dials = [];
    for (const ring of this.rings.values()) {
      if (ring.derived) continue;
      const dial = new Dial(ring.el, {
        count: ring.count,
        step: ring.step,
        enabled: !opts.readOnly,
        getRotation: () => ring.rotation,
        setRotation: (rotation, emit) => this.setRotation(ring, rotation, emit),
        onStart: () => this.startLoop(),
        onSettle: () => this.settle(),
      });
      ring.dial = dial;
      this.dials.push(dial);
    }

    this.frame = this.frame.bind(this);
    this.raf = 0;
    this.lastFrame = 0;
    this.committed = toISO(this.parts);

    this.sync({ animate: false });
  }

  // --- internals -----------------------------------------------------------

  valuesFor(key) {
    const { year, month } = this.parts;
    if (key === 'year') return yearWindow(year, this.yearSectors, this.indexFor('year'));
    if (key === 'month') return this.monthNames;
    if (key === 'weekday') return this.weekdayNames;
    const values = [];
    for (let day = 1; day <= daysInMonth(year, month); day += 1) values.push(String(day));
    return values;
  }

  indexFor(key) {
    const { year, month, day } = this.parts;
    if (key === 'year') return mod(year - this.yearOrigin, this.yearSectors);
    if (key === 'month') return month - 1;
    if (key === 'day') return day - 1;
    return weekdayIndex(year, month, day);
  }

  rotationFor(ring) {
    return detentAngle(this.indexFor(ring.key), ring.step, ring.rotation);
  }

  setRotation(ring, rotation, emit = true) {
    const from = position(ring.rotation, ring.step);
    ring.rotation = rotation;
    ring.el.style.setProperty('--rot', `${rotation.toFixed(2)}deg`);
    if (!emit) return;
    const to = position(rotation, ring.step);
    // the year ring carries a sliding window, so a crossing is a year rather
    // than a sector index: the revolution it happened in is part of the value
    const crossed = ring.unwrap
      ? crossedPositions(from, to)
      : crossedIndices(from, to, ring.count);
    for (const value of crossed) this.reached(ring, mod(value, ring.count), value);
  }

  /** Move a ring onto its value without spinning through the sectors in between. */
  park(ring) {
    const rotation = this.rotationFor(ring);
    if (ring.unwrap) {
      // the ring only holds `yearSectors` years, so its revolution is relative:
      // re-anchor it and the window slides to wherever the dial ended up
      this.yearOrigin = this.parts.year - Math.round(position(rotation, ring.step));
    }
    this.setRotation(ring, rotation, false);
  }

  /** The day ring has as many sectors as the shown month, so it is rebuilt on demand. */
  reconcileDayRing() {
    const ring = this.rings.get('day');
    const count = daysInMonth(this.parts.year, this.parts.month);
    ring.values = this.valuesFor('day');
    if (count === ring.count) return false;

    // scaling the rotation by the step ratio keeps the same sector in the slot
    const scale = stepAngle(count) / ring.step;
    renderRing(ring, ring.values, this.paintOpts);
    ring.dial?.update({ count, step: ring.step, scale });
    if (this.parts.day > count) this.parts.day = count;
    this.setRotation(ring, ring.rotation * scale, false);
    return true;
  }

  highlight(ring, index) {
    if (ring.highlighted === index) return;
    if (ring.highlighted != null) ring.labels[ring.highlighted]?.removeAttribute('data-aligned');
    ring.labels[index]?.setAttribute('data-aligned', 'true');
    ring.highlighted = index;
  }

  paint() {
    this.relabelYears();
    for (const ring of this.rings.values()) {
      this.highlight(ring, alignedIndex(ring.rotation, ring.step, ring.count));
    }
    const { year, month, day } = this.parts;
    const long = longLabel(this.parts, this.locale);
    this.dom.weekday.textContent = this.weekdayNames[weekdayIndex(year, month, day)];
    this.dom.day.textContent = String(day).padStart(2, '0');
    this.dom.month.textContent = this.monthNames[month - 1];
    this.dom.year.textContent = String(year);
    this.dom.long.textContent = long;
    this.el.dataset.iso = toISO(this.parts);
    this.el.setAttribute('aria-label', `Date dial showing ${long}`);
  }

  /**
   * Slide the year window. One detent of travel changes a single label, and it
   * is the sector on the far side of the dial, so the ring can count years
   * forever without ever running out of sectors.
   */
  relabelYears() {
    const ring = this.rings.get('year');
    const values = this.valuesFor('year');
    if (values.join() === ring.values.join()) return;
    ring.values = values;
    for (let i = 0; i < values.length; i += 1) ring.texts[i].textContent = values[i];
  }

  /** Re-space the rings, e.g. after the weekday ring has been shown or hidden. */
  layout() {
    const { size, ringWidth } = this.geom;
    this.visibleDefs().forEach((def, depth) => {
      placeRing(this.rings.get(def.key), { size, ringWidth, depth });
    });
  }

  /**
   * The box is always built and only hidden, so `paint()` keeps writing into it
   * and `setReadout(true)` has something current to show. `data-readout` is what
   * the CSS uses to give the freed column back to the dial.
   */
  applyReadout(visible) {
    this.readout.readout.hidden = !visible;
    if (visible) delete this.el.dataset.readout;
    else this.el.dataset.readout = 'off';
  }

  /**
   * Fit the dial to the width of its host: the diameter, the band it implies, and
   * whether the readout box still has room to sit beside it. Called on resize, so
   * the geometry is always the one the CSS is drawing.
   */
  measure() {
    const room = this.opts.fit ? this.el.clientWidth : 0;
    const side = this.opts.slot === 'left' || this.opts.slot === 'right';
    // the option, not `offsetWidth`: a hidden box reports 0 and would still be
    // charged the gutter, which is the whole point of leaving it out
    const box = side && this.opts.readout ? this.readout.readout.offsetWidth + READOUT_GUTTER : 0;
    const geom = fitDial({ room, box, ...this.authored, minSize: this.opts.minSize });
    if (this.fitted?.size === geom.size && this.fitted.stacked === geom.stacked) return this;

    this.fitted = { size: geom.size, stacked: geom.stacked };
    this.geom = geom;
    this.el.style.setProperty('--cc-size', `${geom.size}px`);
    this.el.style.setProperty('--cc-ring-width', `${geom.ringWidth}px`);
    if (geom.stacked) this.el.dataset.stacked = 'true';
    else delete this.el.dataset.stacked;
    this.layout();
    return this;
  }

  /** The rings that get a band of their own; a hidden weekday ring keeps no space. */
  visibleDefs() {
    return RING_DEFS.filter((def) => def.key !== 'weekday' || this.opts.weekdayRing);
  }

  /** A sector arrived in the slot: adopt it, repaint, tell the outside world. */
  reached(ring, index, value = index) {
    if (index < 0 || index >= ring.count) return;
    this.highlight(ring, index);
    this.applyIndex(ring, this.indexFor(ring.key), index, value);
    this.reconcileDayRing();
    this.park(this.rings.get('weekday'));

    const detail = this.detail(ring.key);
    this.paint();
    this.dispatch('tick', detail);
    this.opts.onTick?.(detail, this);
    this.pulse();
  }

  /**
   * Move a ring's field onto `index`. Rolling a dial past the end of its range
   * carries the field outside it, the way a real calendar does: the day dial
   * past the last day of a month moves the month, the month dial past December
   * moves the year. The year ring carries nothing, since it has no end.
   */
  applyIndex(ring, previous, index, value) {
    const { key } = ring;

    if (key === 'year') {
      this.parts.year = this.yearOrigin + value;
      return;
    }

    if (key === 'month') {
      const carry = previous === 11 && index === 0 ? 1 : previous === 0 && index === 11 ? -1 : 0;
      if (carry) {
        this.parts.year += carry;
        this.park(this.rings.get('year'));
      }
      this.parts.month = index + 1;
      return;
    }

    const last = daysInMonth(this.parts.year, this.parts.month);
    const carry = previous === last - 1 && index === 0 ? 1 : previous === 0 && index === last - 1 ? -1 : 0;
    if (!carry) {
      this.parts.day = index + 1;
      return;
    }
    const rolled = new Date(this.parts.year, this.parts.month - 1, this.parts.day + carry);
    this.parts = {
      year: rolled.getFullYear(),
      month: rolled.getMonth() + 1,
      day: rolled.getDate(),
    };
    this.reconcileDayRing();
    this.park(this.rings.get('month'));
    this.park(this.rings.get('year'));
  }

  sync({ animate = true } = {}) {
    this.reconcileDayRing();
    for (const ring of this.rings.values()) {
      if (animate && ring.dial) ring.dial.spinToIndex(this.indexFor(ring.key));
      else this.park(ring);
    }
    this.paint();
    if (animate) this.startLoop();
    else this.commit();
  }

  /**
   * Turn a ring by hand from code. `steps` moves that many sectors into the slot,
   * `turns` adds whole revolutions before it lands, so the dial winds past
   * everything in between and fires a tick for each one.
   */
  spin(ringKey, { steps = 0, turns = 0 } = {}) {
    const ring = this.rings.get(ringKey);
    if (!ring?.dial) return this;
    const parked = detentAngle(this.indexFor(ringKey), ring.step, ring.rotation);
    // one sector of travel is one step of rotation, so the dial winds past every
    // sector in between instead of taking a shortcut through a full revolution
    ring.dial.spinTo(parked - (steps + turns * ring.count) * ring.step, 0);
    this.startLoop();
    return this;
  }

  startLoop() {
    if (this.raf) return;
    this.lastFrame = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  frame(ts) {
    const dt = Math.max(0, (ts - this.lastFrame) / 1000);
    this.lastFrame = ts;
    let moving = false;
    for (const dial of this.dials) moving = dial.tick(dt) || moving;
    if (moving) this.raf = requestAnimationFrame(this.frame);
    else this.raf = 0;
  }

  settle() {
    for (const ring of this.rings.values()) {
      if (ring.dial?.moving) continue; // a different ring is still spinning
      this.park(ring);
    }
    this.paint();
    this.commit();
  }

  commit() {
    const iso = toISO(this.parts);
    if (iso === this.committed) return;
    const previous = this.committed;
    this.committed = iso;
    const detail = this.detail('change', { previous });
    this.dispatch('change', detail);
    this.opts.onChange?.(detail, this);
  }

  dispatch(suffix, detail) {
    this.el.dispatchEvent(
      new CustomEvent(`${this.opts.eventPrefix}:${suffix}`, { detail, bubbles: true }),
    );
  }

  pulse() {
    this.dom.needle?.animate?.(
      [{ transform: 'scale(1)' }, { transform: 'scale(1.3)' }, { transform: 'scale(1)' }],
      { duration: 120, easing: 'ease-out' },
    );
  }

  // --- public API ----------------------------------------------------------

  detail(source, extra = {}) {
    return {
      source,
      iso: toISO(this.parts),
      date: toDate(this.parts),
      parts: { ...this.parts },
      weekday: this.weekdayNames[this.indexFor('weekday')],
      ...extra,
    };
  }

  getDate() {
    return toDate(this.parts);
  }

  getISO() {
    return toISO(this.parts);
  }

  getParts() {
    return { ...this.parts };
  }

  setDate(value, { animate = true } = {}) {
    const parts = toParts(value);
    this.parts = {
      year: parts.year,
      month: parts.month,
      day: clampDay(parts.year, parts.month, parts.day),
    };
    this.sync({ animate });
    return this;
  }

  today(options) {
    return this.setDate(new Date(), options);
  }

  /** Show or hide the weekday ring; the rings that remain spread over the dial. */
  setWeekdayRing(visible) {
    this.opts.weekdayRing = Boolean(visible);
    this.rings.get('weekday').el.hidden = !this.opts.weekdayRing;
    this.layout();
    this.paint();
    return this;
  }

  /** Show or hide the readout box; the dial takes the width it frees. */
  setReadout(visible) {
    this.opts.readout = Boolean(visible);
    this.applyReadout(this.opts.readout);
    this.measure();
    return this;
  }

  setReadOnly(readOnly) {
    this.opts.readOnly = readOnly;
    for (const dial of this.dials) dial.setEnabled(!readOnly);
    return this;
  }

  on(type, listener, options) {
    return this.bind(type, listener, options, 'addEventListener');
  }

  off(type, listener, options) {
    return this.bind(type, listener, options, 'removeEventListener');
  }

  bind(type, listener, options, method) {
    const name = type.includes(':') ? type : `${this.opts.eventPrefix}:${type}`;
    this.el[method](name, listener, options);
    return this;
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.observer?.disconnect();
    this.observer = null;
    for (const dial of this.dials) dial.destroy();
    this.dials = [];
    this.dom.stage.remove();
    this.readout.readout.remove();
    this.el.classList.remove('cc');
    delete this.el.dataset.slot;
    delete this.el.dataset.iso;
    delete this.el.dataset.stacked;
    delete this.el.dataset.readout;
    this.el.removeAttribute('aria-label');
    for (const prop of ['--cc-size', '--cc-ring-width', '--cc-slot']) {
      this.el.style.removeProperty(prop);
    }
  }
}

export default CircularCalendar;
