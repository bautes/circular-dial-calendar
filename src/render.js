import { stepAngle } from './geometry.js';
import { monthLabels, weekdayLabels } from './calendar.js';

const GROOVE = 1.1; // degrees of bare dial on each side of a sector
// the sectors fade from a ring's own colour to the dial's face as they go round;
// 35% is what reproduces the ramp this package shipped with, to within 8/255
const TINT_END = 35;

// outermost first: the day ring has the most sectors, so it gets the widest band
export const RING_DEFS = [
  { key: 'day', label: 'Day' },
  { key: 'month', label: 'Month' },
  { key: 'weekday', label: 'Weekday', derived: true },
  // `unwrap`: the year ring is a window of consecutive years that slides along
  // with the dial, so a crossing is a year, not just a sector index
  { key: 'year', label: 'Year', unwrap: true },
];

export { monthLabels, weekdayLabels };

/**
 * The sectors of one ring, as a conic gradient. The angles are geometry and are
 * computed here; the colour is `--cc-ring-color`, which CSS picks per ring, mixed
 * toward the dial's face — so a palette is a set of custom properties and this
 * function never needs to know what colour it is drawing.
 */
export function segmentGradient(count, slotDeg) {
  const step = stepAngle(count);
  const stops = [];
  let cursor = 0;
  for (let i = 0; i < count; i += 1) {
    const from = i * step + GROOVE;
    const to = (i + 1) * step - GROOVE;
    if (from > cursor) stops.push(`transparent ${cursor.toFixed(2)}deg ${from.toFixed(2)}deg`);
    const t = count > 1 ? i / (count - 1) : 0;
    const tint = Math.round(100 - t * (100 - TINT_END));
    stops.push(`color-mix(in oklab, var(--cc-ring-color) ${tint}%, var(--cc-surface)) ${from.toFixed(2)}deg ${to.toFixed(2)}deg`);
    cursor = to;
  }
  if (cursor < 360) stops.push(`transparent ${cursor.toFixed(2)}deg 360deg`);
  return `conic-gradient(from ${slotDeg.toFixed(2)}deg, ${stops.join(', ')})`;
}

/**
 * Width of a label's frame. Labels stay horizontal, so the room one has is the
 * chord between the neighbouring sectors; the text pill inside it is smaller.
 */
export function labelSpan(midRadius, step) {
  const chord = 2 * midRadius * Math.sin((step * Math.PI) / 360) - 4;
  return Math.max(20, Math.min(chord, 76));
}

/**
 * Put a ring at a given depth: its radius, the annulus it paints into and the
 * room its labels have. Also used when a ring is shown or hidden and the rest
 * of the dial re-spreads.
 */
export function placeRing(ring, { size, ringWidth, depth }) {
  const outerR = size / 2 - depth * ringWidth;
  ring.depth = depth;
  ring.outerR = outerR;
  ring.midR = outerR - ringWidth / 2;
  ring.el.style.inset = `${size / 2 - outerR}px`;
  ring.el.style.setProperty('--mid-r', `${ring.midR}px`);
  ring.el.style.setProperty('--hole', `${(outerR - ringWidth) / outerR}`);
  if (ring.step) ring.el.style.setProperty('--w', `${labelSpan(ring.midR, ring.step)}px`);
  return ring;
}

export function buildWheel(host, { size, ringWidth, defs = RING_DEFS }) {
  const stage = document.createElement('div');
  stage.className = 'cc__stage';

  const wheel = document.createElement('div');
  wheel.className = 'cc__wheel';

  const needle = document.createElement('div');
  needle.className = 'cc__needle';
  needle.setAttribute('aria-hidden', 'true');

  const rings = new Map();
  for (const def of defs) {
    const el = document.createElement('div');
    el.className = 'cc__ring';
    el.dataset.ring = def.key;

    const disc = document.createElement('div');
    disc.className = 'cc__disc';

    const items = document.createElement('div');
    items.className = 'cc__items';

    if (def.derived) {
      el.dataset.derived = 'true';
      el.setAttribute('aria-hidden', 'true');
    } else {
      el.tabIndex = 0;
      el.setAttribute('role', 'group');
      el.setAttribute('aria-label', def.label);
    }

    el.append(disc, items);
    wheel.append(el);
    const ring = {
      ...def, el, disc, items,
      labels: [], texts: [], count: 0, step: 0,
    };
    placeRing(ring, { size, ringWidth, depth: rings.size });
    rings.set(def.key, ring);
  }

  stage.append(wheel, needle);
  host.append(stage);
  return { stage, wheel, needle, rings };
}

/** Redraw a ring for a new list of values; called whenever a ring's item count changes. */
export function renderRing(ring, values, { slotDeg }) {
  const count = values.length;
  const step = stepAngle(count);
  ring.el.style.setProperty('--step', `${step}deg`);
  ring.el.style.setProperty('--w', `${labelSpan(ring.midR, step)}px`);
  ring.disc.style.background = segmentGradient(count, slotDeg);

  const frag = document.createDocumentFragment();
  const labels = [];
  const texts = [];
  for (let i = 0; i < count; i += 1) {
    const item = document.createElement('div');
    item.className = 'cc__item';
    item.dataset.index = String(i);
    item.style.setProperty('--i', String(i));

    const label = document.createElement('div');
    label.className = 'cc__label';
    const text = document.createElement('span');
    text.className = 'cc__text';
    text.textContent = values[i];
    label.append(text);
    item.append(label);
    frag.append(item);
    labels.push(label);
    texts.push(text);
  }

  ring.items.replaceChildren(frag);
  ring.labels = labels;
  ring.texts = texts;
  ring.highlighted = null; // fresh nodes, nothing is marked yet
  ring.values = values;
  ring.count = count;
  ring.step = step;
  return labels;
}
