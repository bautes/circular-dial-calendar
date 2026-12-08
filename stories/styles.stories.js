import { expect } from 'storybook/test';
import './themes.css';
import { contrast, mountDial, ringColors, story, swatchRow, toRgb } from './support.js';

const PALETTES = [
  { key: 'apple', name: 'Apple', note: 'system greys and one blue: lightness alone separates the four bands' },
  { key: 'windows', name: 'Windows', note: 'Fluent blues: one hue, so the ramp out to the face carries the order' },
  { key: 'chrome', name: 'Chrome', note: 'four brand colours, outer red inward like the logo' },
  { key: 'firefox', name: 'Firefox', note: 'orange through red into violet: the violet end is the hardest on ink' },
];

/** The tokens a palette is expected to set; `--cc-hairline` is derived, not authored. */
const TOKENS = [
  '--cc-ink', '--cc-accent', '--cc-on-accent', '--cc-surface', '--cc-panel', '--cc-panel-deep',
  '--cc-sector-day', '--cc-sector-month', '--cc-sector-weekday', '--cc-sector-year',
];

const meta = {
  title: 'Styles',
  tags: ['autodocs'],
  args: {
    date: '2026-12-07',
    size: 520,
    ringWidth: 40,
    slot: 'left',
    readout: true,
    locale: 'en-US',
    readOnly: false,
    eventPrefix: 'cc',
    yearSectors: 12,
    weekdayRing: true,
    fit: false,
    minSize: 340,
    palette: 'apple',
  },
  argTypes: {
    palette: { control: 'select', options: PALETTES.map((p) => p.key), description: 'The `data-theme` the card carries.' },
  },
};

export default meta;

/**
 * A card per palette. `data-theme` sits on the card so its chrome follows the
 * colour, while themes.css puts the `--cc-*` tokens on the `.cc` inside it — the
 * only element whose declarations are sure to beat the library defaults.
 */
function paletteCard(args, palette = PALETTES.find((p) => p.key === args.palette) ?? PALETTES[0]) {
  const card = document.createElement('figure');
  card.className = 'sb-palette';
  card.dataset.theme = palette.key;
  const caption = document.createElement('figcaption');
  const note = document.createElement('small');
  note.textContent = palette.note;
  caption.append(palette.name, note);
  card.append(caption, mountDial(args).host);
  return card;
}

/**
 * Chips for what the palette actually set. They have to be built in `play`, from a
 * mounted dial: `getComputedStyle` on a detached element resolves nothing.
 */
async function withSwatches(canvasElement) {
  for (const card of canvasElement.querySelectorAll('.sb-palette')) {
    if (card.querySelector('.sb-swatches')) continue;
    card.insertBefore(swatchRow(card.querySelector('.cc'), TOKENS), card.querySelector('.cc'));
  }
}

/** Largest per-channel difference between two colours. */
const apart = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));

const settled = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

/**
 * What a palette has to deliver, checked on the painted colours rather than on the
 * CSS text: every ring resolves, the bands stay tellable apart, and the ink over the
 * ramp and the pill over the accent hold their contrast.
 */
async function expectPalette(canvasElement) {
  const hosts = [...canvasElement.querySelectorAll('.cc')];
  expect(hosts.length, 'a dial mounted').toBeGreaterThan(0);
  for (const host of hosts) {
    const theme = host.closest('.sb-palette')?.dataset.theme ?? 'default';
    const rings = ringColors(host);
    expect(rings.map((r) => r.ring).join(','), `${theme}: rings`).toBe('day,month,weekday,year');
    for (const one of rings) {
      const where = `${theme}/${one.ring}`;
      expect(one.image, `${where}: the gradient is painted`).not.toBe('none');
      expect(one.image.includes('var('), `${where}: a token never resolved, so the band paints nothing`).toBe(false);
      expect(one.rgbs.length, `${where}: the ramp has stops to fade through`).toBeGreaterThan(1);
    }
    for (let i = 0; i < rings.length; i += 1) {
      for (let j = i + 1; j < rings.length; j += 1) {
        expect(apart(rings[i].rgb, rings[j].rgb), `${theme}: ${rings[i].ring} and ${rings[j].ring} are the same colour`)
          .toBeGreaterThan(12);
      }
    }
    const ink = toRgb(getComputedStyle(host).getPropertyValue('--cc-ink'));
    for (const one of rings) {
      const ramp = one.rgbs.map((rgb) => contrast(ink, rgb)).sort((a, b) => a - b);
      // the saturated end is where the slot puts the current date, and it is the worst
      // case of the ramp: 3:1 there, 4.5:1 by the time the band has faded toward the face
      expect(ramp[0], `${theme}/${one.ring}: ink on ${one.color}`).toBeGreaterThanOrEqual(3);
      expect(ramp[ramp.length >> 1], `${theme}/${one.ring}: ink mid-ramp`).toBeGreaterThanOrEqual(4.5);
    }
    const pill = contrast(
      toRgb(getComputedStyle(host).getPropertyValue('--cc-on-accent')),
      toRgb(getComputedStyle(host).getPropertyValue('--cc-accent')),
    );
    expect(pill, `${theme}: the aligned date sits on --cc-accent at 10.5–13px`).toBeGreaterThanOrEqual(4.5);
  }
}

export const Apple = {
  args: { palette: 'apple' },
  render: (args) => story(paletteCard(args)),
  play: async ({ canvasElement }) => {
    await withSwatches(canvasElement);
    await expectPalette(canvasElement);
  },
};

export const Windows = {
  args: { palette: 'windows' },
  render: (args) => story(paletteCard(args)),
  play: async ({ canvasElement }) => {
    await withSwatches(canvasElement);
    await expectPalette(canvasElement);
  },
};

export const Chrome = {
  args: { palette: 'chrome' },
  render: (args) => story(paletteCard(args)),
  play: async ({ canvasElement }) => {
    await withSwatches(canvasElement);
    await expectPalette(canvasElement);
  },
};

export const Firefox = {
  args: { palette: 'firefox' },
  render: (args) => story(paletteCard(args)),
  play: async ({ canvasElement }) => {
    await withSwatches(canvasElement);
    await expectPalette(canvasElement);
  },
};

export const Palettes = {
  // all four side by side, so the same date can be compared across them. Smaller than
  // a single-palette story, because two cards have to fit one row: 420px with 34px bands
  // still leaves the year ring room for four digits.
  render: (args) => {
    const grid = document.createElement('div');
    grid.className = 'sb-palettes';
    for (const palette of PALETTES) grid.append(paletteCard({ ...args, size: 420, ringWidth: 34 }, palette));
    return story(grid);
  },
  play: async ({ canvasElement }) => {
    await withSwatches(canvasElement);
    await expectPalette(canvasElement);
    const days = [...canvasElement.querySelectorAll('.cc')].map((host) => ringColors(host)[0].rgb);
    for (let i = 0; i < days.length; i += 1) {
      for (let j = i + 1; j < days.length; j += 1) {
        expect(apart(days[i], days[j]), `palettes ${i} and ${j} open on the same colour`).toBeGreaterThan(25);
      }
    }
    // a theme flip is CSS alone: the inline gradient is untouched, so no ring had to be
    // rebuilt for the new palette to take
    const card = canvasElement.querySelector('.sb-palette');
    const disc = card.querySelector('.cc__ring[data-ring="day"] .cc__disc');
    const before = { wrote: disc.style.background, rgb: ringColors(card.querySelector('.cc'))[0].rgb };
    card.dataset.theme = 'firefox';
    await settled();
    const after = ringColors(card.querySelector('.cc'))[0].rgb;
    expect(disc.style.background, 'the component rewrote the gradient; CSS did not resolve it').toBe(before.wrote);
    expect(apart(before.rgb, after), 'the day band kept its colour when the theme changed').toBeGreaterThan(25);
    card.dataset.theme = 'apple';
  },
};

export const CustomTokens = {
  // the path a consumer takes: set the tokens yourself, on the dial, and read them back
  render: (args) => {
    const { host } = mountDial(args);
    const bar = document.createElement('div');
    bar.className = 'sb-bar';
    for (const [token, value, label] of [
      ['--cc-ink', '#14312b', 'ink'],
      ['--cc-accent', '#0f766e', 'accent'],
      ['--cc-sector-day', '#f59e0b', 'day band'],
      ['--cc-sector-year', '#7c3aed', 'year band'],
    ]) {
      host.style.setProperty(token, value); // an inline token beats every rule, layer or not
      const chip = document.createElement('label');
      chip.textContent = label;
      const input = document.createElement('input');
      input.type = 'color';
      input.value = value;
      input.dataset.token = token;
      input.addEventListener('input', () => host.style.setProperty(token, input.value));
      chip.prepend(input);
      bar.append(chip);
    }
    return story(host, bar);
  },
  play: async ({ canvasElement }) => {
    const host = canvasElement.querySelector('.cc');
    expect(apart(ringColors(host)[0].rgb, toRgb('#f59e0b')), 'the dial did not open on the picked band').toBeLessThan(4);
    // `--cc-hairline` is derived, so authoring the accent moves the card border with it
    expect(getComputedStyle(host).getPropertyValue('--cc-hairline')).toContain('#0f766e');
    const repaint = (token, hex) => {
      const input = canvasElement.querySelector(`[data-token="${token}"]`);
      input.value = hex;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };
    repaint('--cc-sector-day', '#00806a');
    await settled();
    expect(apart(ringColors(host)[0].rgb, toRgb('#00806a')), 'the day band did not follow its token').toBeLessThan(4);
    repaint('--cc-accent', '#00806a');
    await settled();
    const needle = getComputedStyle(host.querySelector('.cc__needle')).borderLeftColor;
    expect(needle, 'the needle did not follow the accent').toBe('rgb(0, 128, 106)');
    expect(getComputedStyle(host).getPropertyValue('--cc-hairline'), 'the hairline is not derived from --cc-accent')
      .toContain('#00806a');
  },
};
