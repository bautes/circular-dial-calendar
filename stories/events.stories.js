import { expect } from 'storybook/test';
import {
  clearPanel, controlBar, dialOf, eventPanel, mountDial, settle, story, visibleRings, yearLabels,
} from './support.js';

const meta = {
  title: 'Events',
  tags: ['autodocs'],
  args: {
    date: '2026-12-07',
    size: 520,
    ringWidth: 42,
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
};

export default meta;

function withPanel(args, { buttons = false, detail = true } = {}) {
  const { host, dial } = mountDial(args);
  const panel = eventPanel(dial, { showDetail: detail });
  const wrap = story(host, panel);
  if (buttons) {
    wrap.append(controlBar(dial, () => clearPanel(panel)));
    const note = document.createElement('p');
    note.className = 'sb-note';
    note.textContent = 'Drag a ring, tap a sector, scroll on one, or use the buttons. '
      + 'Every sector that reaches the marker fires one cc:tick; cc:change fires once '
      + 'the dial settles on a date it has not already committed.';
    wrap.append(note);
  }
  return { wrap, dial, panel };
}

export const LiveCapture = {
  render: (args) => withPanel(args, { buttons: true }).wrap,
};

export const OneTickPerSector = {
  render: (args) => withPanel(args, { detail: false }).wrap,
  play: async ({ canvasElement }) => {
    const dial = dialOf(canvasElement);
    dial.spin('day', { steps: 10 });
    await settle(dial);
    const rows = canvasElement.querySelectorAll('.sb-row-tick');
    expect(dial.getISO()).toBe('2026-12-17');
    expect(canvasElement.querySelector('.sb-ticks').textContent).toBe('10');
    expect(canvasElement.querySelector('.sb-changes').textContent).toBe('1');
    expect(rows.item(0).textContent).toContain('2026-12-17');
    expect(rows.item(9).textContent).toContain('2026-12-08');
  },
};

export const RolloverCarriesTheMonth = {
  render: (args) => withPanel(args, { detail: false }).wrap,
  play: async ({ canvasElement }) => {
    const dial = dialOf(canvasElement);
    dial.setDate('2026-04-30', { animate: false });
    clearPanel(canvasElement.querySelector('.sb-events'));
    dial.spin('day', { steps: 1 });
    await settle(dial);
    expect(dial.getISO()).toBe('2026-05-01');
    expect(canvasElement.querySelector('.sb-ticks').textContent).toBe('1');
    expect(canvasElement.querySelector('.sb-committed').textContent).toBe('2026-05-01');
  },
};

export const EventDetail = {
  render: (args) => withPanel(args).wrap,
  play: async ({ canvasElement }) => {
    const dial = dialOf(canvasElement);
    dial.spin('month', { steps: 1 });
    await settle(dial);
    const detail = canvasElement.querySelector('.sb-events').__last;
    expect(Object.keys(detail).sort()).toEqual(['date', 'iso', 'parts', 'source', 'weekday']);
    expect(detail.source).toBe('month');
    expect(detail.iso).toBe('2027-01-07');
    expect(detail.parts).toEqual({ year: 2027, month: 1, day: 7 });
  },
};

export const ListeningOnDocument = {
  render: (args) => withPanel(args, { detail: false }).wrap,
  play: async ({ canvasElement }) => {
    const seen = [];
    const collect = (event) => seen.push(`${event.type}:${event.detail.iso}`);
    document.addEventListener('cc:tick', collect);
    const dial = dialOf(canvasElement);
    dial.spin('year', { steps: 1 });
    await settle(dial);
    document.removeEventListener('cc:tick', collect);
    expect(seen).toEqual(['cc:tick:2027-12-07']);
  },
};

export const EndlessYears = {
  render: (args) => withPanel(args, { detail: false }).wrap,
  play: async ({ canvasElement }) => {
    const dial = dialOf(canvasElement);
    dial.spin('year', { steps: 17 }); // more than a full turn of a 12-sector ring
    await settle(dial);
    expect(canvasElement.querySelector('.sb-ticks').textContent).toBe('17');
    expect(dial.getISO()).toBe('2043-12-07');
    const labels = yearLabels(canvasElement);
    expect(labels.length).toBe(12);
    expect(labels).toContain('2043'); // the window came with it
    expect(labels).not.toContain('2029'); // and left the years behind
  },
};

export const WithoutWeekdayRing = {
  // the weekday band is derived, so the date model parks it after every sector
  // that reaches the slot: switch it off and the ticks must survive without it
  args: { weekdayRing: false },
  render: (args) => withPanel(args, { detail: false }).wrap,
  play: async ({ canvasElement }) => {
    const dial = dialOf(canvasElement);
    dial.spin('day', { steps: 3 });
    await settle(dial);
    expect(visibleRings(canvasElement)).toEqual(['day', 'month', 'year']);
    expect(canvasElement.querySelector('.sb-ticks').textContent).toBe('3');
    expect(canvasElement.querySelector('.sb-committed').textContent).toBe('2026-12-10');

    // and the band can be brought back on a dial that started without one
    dial.setWeekdayRing(true);
    dial.spin('month', { steps: 1 });
    await settle(dial);
    expect(visibleRings(canvasElement)).toEqual(['day', 'month', 'weekday', 'year']);
    expect(canvasElement.querySelector('.sb-ticks').textContent).toBe('4');
    expect(dial.getISO()).toBe('2027-01-10');
  },
};
