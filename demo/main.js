import { CircularCalendar } from '../src/index.js';

// `size` is the ceiling: the dial fills the host it is mounted on, so a narrow
// screen gets a small dial rather than a scrollbar.
const dial = new CircularCalendar('#dial', {
  date: new Date(),
  size: 600,
  ringWidth: 44,
  locale: navigator.language || 'en-US',
  eventPrefix: 'cc',
  yearSectors: 12,
});

const log = document.querySelector('#log');
const input = document.querySelector('#date-input');
const heading = document.querySelector('.feed h2');
const MAX_LINES = 40;
let ticks = 0;
let changes = 0;

function line(kind, text) {
  const row = document.createElement('li');
  row.className = `log-row log-${kind}`;
  const tag = document.createElement('b');
  tag.textContent = kind;
  const time = document.createElement('i');
  time.textContent = new Date().toLocaleTimeString(undefined, { hour12: false });
  const body = document.createElement('span');
  body.textContent = text;
  row.append(tag, time, body);
  log.prepend(row);
  while (log.childElementCount > MAX_LINES) log.lastElementChild.remove();
}

function onTick(event) {
  ticks += 1;
  const { iso, weekday, source } = event.detail;
  line('tick', `${source} ring → ${weekday} ${iso}  (#${ticks})`);
}

function onChange(event) {
  changes += 1;
  const { iso, previous, date } = event.detail;
  line('change', `${previous} → ${iso} · ${date.toDateString()}  (${changes} committed)`);
  input.value = iso;
}

// The events bubble, so a listener on document also sees them.
function bind(target) {
  for (const node of [dial.el, document]) {
    node.removeEventListener('cc:tick', onTick);
    node.removeEventListener('cc:change', onChange);
  }
  target.addEventListener('cc:tick', onTick);
  target.addEventListener('cc:change', onChange);
  heading.textContent = `Event stream · listening on ${target === document ? 'document' : '#dial'}`;
}

document.querySelector('#listen-document').addEventListener('change', (event) => {
  bind(event.target.checked ? document : dial.el);
});

document.querySelector('#apply').addEventListener('click', () => {
  if (input.value) dial.setDate(input.value);
});

document.querySelector('#today').addEventListener('click', () => dial.today());

document.querySelector('#nudge-day').addEventListener('click', () => {
  dial.spin('day', { steps: 1 });
});

document.querySelector('#spin-year').addEventListener('click', () => {
  dial.spin('year', { steps: 2, turns: -1 });
});

document.querySelector('#readonly').addEventListener('change', (event) => {
  dial.setReadOnly(event.target.checked);
});

document.querySelector('#weekday-ring').addEventListener('change', (event) => {
  dial.setWeekdayRing(event.target.checked);
});

document.querySelector('#readout').addEventListener('change', (event) => {
  dial.setReadout(event.target.checked);
});

input.value = dial.getISO();
bind(document);
window.dial = dial; // handy for poking at it from the console
line('ready', 'drag a ring, tap a sector, scroll on it, or focus a ring and press the arrow keys');
