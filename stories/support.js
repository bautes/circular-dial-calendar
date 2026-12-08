import { CircularCalendar } from '../src/index.js';

export function optionsFrom(args) {
  return {
    date: args.date,
    size: Number(args.size),
    ringWidth: Number(args.ringWidth),
    slot: args.slot,
    readout: args.readout !== false,
    locale: args.locale === 'browser' ? undefined : args.locale,
    readOnly: Boolean(args.readOnly),
    eventPrefix: args.eventPrefix,
    fit: args.fit !== false,
    minSize: Number(args.minSize),
    yearSectors: Number(args.yearSectors),
    weekdayRing: Boolean(args.weekdayRing),
  };
}

/** A host element for the dial: the component takes over the element it mounts on. */
export function mountDial(args) {
  const host = document.createElement('div');
  const dial = new CircularCalendar(host, optionsFrom(args));
  host.__dial = dial;
  return { host, dial };
}

/**
 * The dial inside a container of a known width — the dial fits the width of its
 * host, and a bare `<div>` in a story is sized by its own content.
 */
export function fittedDial(args, px) {
  const box = el('div', 'sb-fit');
  box.style.width = `${px}px`;
  const { host, dial } = mountDial(args);
  box.append(host);
  return { box, host, dial };
}

/** Story container: the component owns the display of its host, so it needs a parent. */
export function story(...nodes) {
  const wrap = document.createElement('div');
  wrap.className = 'sb-story';
  wrap.append(...nodes);
  return wrap;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

/**
 * Live capture of the `cc:tick` / `cc:change` stream: counters, the last events,
 * and the raw `detail` object of the most recent one.
 */
export function eventPanel(dial, { limit = 40, showDetail = true } = {}) {
  const panel = el('div', 'sb-events');
  const counts = el('div', 'sb-counts');
  const ticks = el('b', 'sb-ticks', '0');
  const changes = el('b', 'sb-changes', '0');
  const committed = el('span', 'sb-committed', dial.getISO());
  counts.append(el('span', null, 'ticks '), ticks, el('span', null, ' · changes '), changes,
    el('span', null, ' · committed '), committed);

  const list = el('ul', 'sb-list');
  panel.append(counts, list);

  let detail = null;
  if (showDetail) {
    detail = el('pre', 'sb-detail');
    panel.append(detail);
  }

  const count = { ticks: 0, changes: 0 };
  panel.__count = count;
  panel.__last = null;
  dial.on('tick', (event) => {
    count.ticks += 1;
    panel.__last = event.detail;
    ticks.textContent = String(count.ticks);
    const { source, iso, weekday } = event.detail;
    list.prepend(el('li', 'sb-row sb-row-tick', `${source.padEnd(8, ' ')} ${weekday} ${iso}`));
    if (showDetail) detail.textContent = JSON.stringify(event.detail, dateReplacer, 2);
    while (list.childElementCount > limit) list.lastElementChild.remove();
  });
  dial.on('change', (event) => {
    count.changes += 1;
    changes.textContent = String(count.changes);
    committed.textContent = event.detail.iso;
    list.prepend(el('li', 'sb-row sb-row-change', `change   ${event.detail.previous} → ${event.detail.iso}`));
    while (list.childElementCount > limit) list.lastElementChild.remove();
  });
  return panel;
}

function dateReplacer(key, value) {
  return value instanceof Date ? value.toDateString() : value;
}

/** Buttons that drive the dial through its public API, so events can be provoked on demand. */
export function controlBar(dial, onClear) {
  const bar = el('div', 'sb-bar');
  const buttons = [
    ['day −1', () => dial.spin('day', { steps: -1 })],
    ['day +1', () => dial.spin('day', { steps: 1 })],
    ['month +1', () => dial.spin('month', { steps: 1 })],
    ['year, one turn +1', () => dial.spin('year', { turns: 1, steps: 1 })],
    ['year +25', () => dial.spin('year', { steps: 25 })],
    ['day ×37', () => dial.spin('day', { steps: 37 })],
    ['setDate 2024-02-29', () => dial.setDate('2024-02-29')],
    ['setDate 2026-12-31', () => dial.setDate('2026-12-31')],
    ['today', () => dial.today()],
    ['toggle weekday ring', () => dial.setWeekdayRing(!dial.opts.weekdayRing)],
    ['toggle readout', () => dial.setReadout(!dial.opts.readout)],
    ['clear log', onClear],
  ];
  for (const [label, run] of buttons) {
    const button = el('button', null, label);
    button.type = 'button';
    button.addEventListener('click', run);
    bar.append(button);
  }
  return bar;
}

export function clearPanel(panel) {
  panel.querySelector('.sb-list').replaceChildren();
  if (panel.__count) Object.assign(panel.__count, { ticks: 0, changes: 0 });
  panel.querySelector('.sb-ticks').textContent = '0';
  panel.querySelector('.sb-changes').textContent = '0';
}

/** Wait for every ring to come to rest, so a play function can assert on the result. */
export async function settle(dial, timeout = 6000) {
  const started = Date.now();
  while (dial.dials.some((d) => d.moving) && Date.now() - started < timeout) {
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  await new Promise((resolve) => setTimeout(resolve, 80));
  return dial;
}

export function dialOf(canvasElement) {
  return canvasElement.querySelector('.cc').__dial;
}

/** The rings that take up space on the dial, outermost first. */
export function visibleRings(canvasElement) {
  return [...canvasElement.querySelectorAll('.cc__ring:not([hidden])')].map((ring) => ring.dataset.ring);
}

/** The years the year ring is carrying right now, in sector order. */
export function yearLabels(canvasElement) {
  return [...canvasElement.querySelectorAll('.cc__ring[data-ring="year"] .cc__text')]
    .map((text) => text.textContent);
}

const PIXEL = document.createElement('canvas');
PIXEL.width = 1;
PIXEL.height = 1;

/**
 * A colour as it is actually painted. `getComputedStyle` hands a custom property
 * back as the unevaluated string CSS was given, so asserting on those strings
 * proves what the stylesheet said rather than what the dial looks like.
 */
export function toRgb(color) {
  const ctx = PIXEL.getContext('2d');
  ctx.fillStyle = '#ff00ff'; // sentinel: an invalid colour leaves the previous fill
  ctx.fillRect(0, 0, 1, 1);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1, 1);
  const [red, green, blue] = ctx.getImageData(0, 0, 1, 1).data;
  if (red === 255 && green === 0 && blue === 255) throw new TypeError(`not a colour: ${color}`);
  return [red, green, blue];
}

/** WCAG contrast ratio between two rgb triples. */
export function contrast(a, b) {
  const channel = (v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  const luminance = (rgb) => rgb.map(channel).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const COLOR_STOP = /oklab\([^)]*\)|oklch\([^)]*\)|color\([^)]*\)|rgba?\([^)]*\)/g;

/**
 * What each visible ring paints, outermost first — pulled out of the conic gradient
 * the component writes as an inline style, which is the only place a `--cc-*` token
 * is read by JavaScript rather than by CSS. `color` is the saturated end of the ramp,
 * the sector sitting in the slot; `rgbs` is every distinct stop it fades through.
 */
export function ringColors(host) {
  return [...host.querySelectorAll('.cc__ring:not([hidden])')].map((ring) => {
    const image = getComputedStyle(ring.querySelector('.cc__disc')).backgroundImage;
    const stops = [...new Set((image.match(COLOR_STOP) ?? []).filter((stop) => stop !== 'rgba(0, 0, 0, 0)'))];
    const rgbs = stops.map(toRgb);
    return { ring: ring.dataset.ring, image, color: stops[0] ?? null, rgb: rgbs[0] ?? null, rgbs };
  });
}

/** Chips for the tokens a palette set, read back off the mounted dial. */
export function swatchRow(host, tokens) {
  const computed = getComputedStyle(host);
  const row = document.createElement('div');
  row.className = 'sb-swatches';
  for (const token of tokens) {
    const chip = document.createElement('span');
    chip.className = 'sb-swatch';
    const dot = document.createElement('i');
    const value = computed.getPropertyValue(token).trim();
    dot.style.background = value;
    chip.append(dot, document.createTextNode(value));
    chip.dataset.token = token;
    row.append(chip);
  }
  return row;
}
