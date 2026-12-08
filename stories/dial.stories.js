import { expect } from 'storybook/test';
import { fittedDial, mountDial, ringColors, story, visibleRings } from './support.js';

const meta = {
  title: 'Dial',
  tags: ['autodocs'],
  args: {
    date: '2026-12-07',
    size: 560,
    ringWidth: 44,
    slot: 'left',
    readout: true,
    locale: 'en-US',
    readOnly: false,
    eventPrefix: 'cc',
    yearSectors: 12,
    weekdayRing: true,
    fit: true,
    minSize: 340,
  },
  argTypes: {
    date: { control: 'text', description: 'ISO string the dial opens on.' },
    size: {
      control: { type: 'range', min: 360, max: 720, step: 20 },
      description: 'The largest the dial gets, in px. With `fit` on, a narrower host makes it smaller.',
    },
    ringWidth: { control: { type: 'range', min: 28, max: 64, step: 2 }, description: 'Thickness of one ring band, at `size`.' },
    yearSectors: {
      control: { type: 'range', min: 4, max: 24, step: 2 },
      description: 'How many years the inner ring carries at once. The window slides, so the list is never fixed.',
    },
    weekdayRing: { control: 'boolean', description: 'Show the weekday band; hidden, the other rings spread into it.' },
    fit: { control: 'boolean', description: 'Scale the dial — and with it every band and label — to the width of its host.' },
    minSize: {
      control: { type: 'range', min: 240, max: 480, step: 20 },
      description: 'The smallest the dial shrinks; below it the page scrolls instead.',
    },
    slot: { control: 'select', options: ['left', 'right', 'top', 'bottom'], description: 'Side the readout box sits on.' },
    readout: {
      control: 'boolean',
      description: 'Draw the date box; off, the dial takes its column and never stacks.',
    },
    locale: { control: 'select', options: ['browser', 'en-US', 'de-DE', 'fr-FR', 'ja-JP', 'ru-RU'] },
    readOnly: { control: 'boolean', description: 'Turns the dials off; the page can still scroll over them.' },
    eventPrefix: { control: 'text', description: 'Events arrive as `<prefix>:tick` and `<prefix>:change`.' },
  },
};

export default meta;

export const Default = {
  render: (args) => story(mountDial(args).host),
  play: async ({ canvasElement }) => {
    // The anchor for moving colour out of JavaScript: the day ring's first sector is its
    // own token unmixed, and hsl(254 58% 72%) is what this dial shipped with as an
    // `hsl()` ramp. If the token mix drifts, the default look has changed.
    const [day] = ringColors(canvasElement.querySelector('.cc'));
    expect(day.ring).toBe('day');
    const drift = Math.max(...day.rgb.map((v, i) => Math.abs(v - [162, 142, 225][i])));
    expect(drift, `the day ring opens on rgb(${day.rgb}) not rgb(162, 142, 225)`).toBeLessThanOrEqual(3);
  },
};

export const ReadOnly = {
  args: { readOnly: true },
  render: (args) => story(mountDial(args).host),
};

export const Compact = {
  args: { size: 400, ringWidth: 32 },
  render: (args) => story(mountDial(args).host),
};

export const WideBands = {
  args: { size: 680, ringWidth: 58 },
  render: (args) => story(mountDial(args).host),
};

export const Slots = {
  // the year ring is innermost now, so a gallery dial has to stay big enough for a
  // four-digit year: 400px with 30px bands leaves 45px of chord for the label.
  // `fit: false` because these compare slots, and stacking would make left and
  // right indistinguishable
  render: (args) => {
    const gallery = document.createElement('div');
    gallery.className = 'sb-gallery';
    for (const slot of ['left', 'right', 'top', 'bottom']) {
      const figure = document.createElement('figure');
      const caption = document.createElement('figcaption');
      caption.textContent = `slot: '${slot}'`;
      figure.append(caption, mountDial({ ...args, slot, size: 400, ringWidth: 30, fit: false }).host);
      gallery.append(figure);
    }
    return story(gallery);
  },
};

export const Locales = {
  render: (args) => {
    const gallery = document.createElement('div');
    gallery.className = 'sb-gallery';
    for (const locale of ['en-US', 'de-DE', 'fr-FR', 'ja-JP']) {
      const figure = document.createElement('figure');
      const caption = document.createElement('figcaption');
      caption.textContent = `locale: '${locale}'`;
      figure.append(caption, mountDial({ ...args, locale, size: 400, ringWidth: 30, fit: false }).host);
      gallery.append(figure);
    }
    return story(gallery);
  },
};

export const Fit = {
  // the same dial in three containers: too narrow for box and dial side by side,
  // narrow enough to shrink, and wide enough for the authored size. Drag a box's
  // corner to resize it.
  render: (args) => {
    const stack = document.createElement('div');
    stack.className = 'sb-fit-stack';
    for (const px of [420, 560, 900]) {
      const row = document.createElement('div');
      row.className = 'sb-fit-row';
      const caption = document.createElement('span');
      caption.textContent = `${px}px container`;
      row.append(caption, fittedDial(args, px).box);
      stack.append(row);
    }
    return story(stack);
  },
  play: async ({ canvasElement }) => {
    // the dial is fitted by a ResizeObserver, which reports after the story mounts
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const read = (host) => ({
      size: Number(host.style.getPropertyValue('--cc-size').replace('px', '')),
      room: host.clientWidth,
      stacked: host.dataset.stacked === 'true',
    });
    const hosts = [...canvasElement.querySelectorAll('.cc')];
    const [narrow, middle, wide] = hosts.map(read);
    expect(narrow.stacked).toBe(true); // the box moved above the dial
    expect(middle.stacked).toBe(false); // room for both, but not for the full dial
    expect(wide.stacked).toBe(false);
    expect(wide.size).toBe(hosts[2].__dial.authored.size); // never bigger than asked
    expect(middle.size).toBeLessThan(wide.size);
    for (const { size, room } of [narrow, middle, wide]) expect(size).toBeLessThanOrEqual(room);
  },
};

export const NoReadout = {
  // the box is 152px plus its gutter, and the dial fits itself into whatever is
  // left: two widths, each with the box and without it
  args: { readout: false },
  render: (args) => {
    const stack = document.createElement('div');
    stack.className = 'sb-fit-stack';
    for (const px of [560, 420]) {
      const row = document.createElement('div');
      row.className = 'sb-fit-row';
      const caption = document.createElement('span');
      caption.textContent = `${px}px container`;
      row.append(caption, fittedDial({ ...args, readout: true }, px).box, fittedDial(args, px).box);
      stack.append(row);
    }
    return story(stack);
  },
  play: async ({ canvasElement }) => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const read = (host) => ({
      size: Number(host.style.getPropertyValue('--cc-size').replace('px', '')),
      room: host.clientWidth,
      stacked: host.dataset.stacked === 'true',
      hidden: host.querySelector('.cc__readout').hidden,
    });
    const [boxed, off, boxedNarrow, offNarrow] = [...canvasElement.querySelectorAll('.cc')].map(read);
    expect(boxed.hidden).toBe(false);
    expect(off.hidden && offNarrow.hidden).toBe(true);
    expect(off.size).toBe(off.room); // the freed column goes to the dial
    expect(off.size).toBeGreaterThan(boxed.size + 100);
    expect(boxedNarrow.stacked).toBe(true); // the box has to move above the dial
    expect(offNarrow.stacked).toBe(false); // without it, it never does
    expect(offNarrow.size).toBe(offNarrow.room);
  },
};

export const NoWeekdayRing = {
  args: { weekdayRing: false },
  render: (args) => story(mountDial(args).host),
  play: async ({ canvasElement }) => {
    expect(visibleRings(canvasElement)).toEqual(['day', 'month', 'year']);
  },
};

export const RingOrder = {
  render: (args) => story(mountDial(args).host),
  play: async ({ canvasElement }) => {
    expect(visibleRings(canvasElement)).toEqual(['day', 'month', 'weekday', 'year']);
    // `inset` is how far a band sits from the edge of the wheel, so it grows outward in
    const depth = [...canvasElement.querySelectorAll('.cc__ring')]
      .map((ring) => parseFloat(ring.style.inset));
    expect(depth).toEqual([...depth].sort((a, b) => a - b));
  },
};
