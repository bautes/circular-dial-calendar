# circular-dial-calendar

Concentric CSS date wheels you turn like the dial of a safe. A rebuild of
[yuezk's "A Circular Date Picker" gist](https://gist.github.com/yuezk/215867271e9c564ea4ab)
(the CodePen is [here](http://codepen.io/yuezk/pen/pvbGrX)) as a dependency-free npm package.

![Flick the day ring; momentum carries it, then the spring parks the nearest sector](https://raw.githubusercontent.com/bautes/circular-dial-calendar/HEAD/docs/preview-day-flick.gif)

Same four rings as the original, read from the outside in — **day · month · weekday · year** — so the
31-sector day dial gets the widest band and the years sit innermost. Four things are different:

| the gist | this package |
| --- | --- |
| static sectors, one click = one `alert()` | each ring rotates by drag, flick, scroll wheel or arrow keys, and magnetically parks the nearest sector in the slot |
| the chosen date appeared in an `alert()` | a box on the **left** of the dial always shows the date sitting under the marker |
| no output other than that alert | a `<prefix>:tick` event fires for **every sector that crosses into the box**, plus `<prefix>:change` when the dial settles |
| a fixed list of years baked into the markup | the year ring is a sliding window: it keeps counting years as you turn, forward or back, and the weekday band can be switched off |

No framework, no jQuery, no Sass/Compass build, no runtime dependencies. Geometry that the gist
computed at compile time with `tan()` and `sin()` is computed at runtime and handed to CSS as
custom properties.

## Install

```sh
npm install circular-dial-calendar
```

```js
import { CircularCalendar } from 'circular-dial-calendar';
import 'circular-dial-calendar/styles.css';

const dial = new CircularCalendar('#date-picker', {
  date: '2026-12-07',
  yearSectors: 16, // how many years the inner ring carries at once
  locale: 'en-GB',
});
```

Or run the demo from a checkout:

```sh
git clone git@github.com:bautes/circular-dial-calendar.git && cd circular-dial-calendar
npm ci
npm run demo      # → http://localhost:5173/
npm test          # 33 unit tests: geometry, the date model, the sector ramp
```

`npm run publish:npm` ships `src`, `types`, README and LICENSE to the registry; `prepublishOnly` runs
`check` and `test` first, so a failing suite cannot publish.

## Storybook

```sh
npm run storybook         # → http://localhost:6006
npm run build-storybook   # static site in storybook-static/
```

`stories/dial.stories.js` shows the dial with every option as a live control. `stories/events.stories.js`
is the event capture: a panel under the dial counts `cc:tick` / `cc:change` as they fire, lists each one
(`source`, weekday, ISO) and prints the raw `detail` of the last; the buttons below it drive the rings
through the public API. `stories/styles.stories.js` is [theming](#theming): one story per brand palette,
the four together for comparison, and one that sets the tokens from colour pickers. A decorator pipes the
same two events into Storybook's **Actions** panel, so the stream is readable there too. Seventeen stories
have `play()` functions that spin a ring, wait for the springs to come to rest and assert what happened —
opening the story runs those checks. `Dial → Ring Order` and `Dial → No Weekday Ring` pin the outside-in
order and the band flag; `Dial → Fit` puts the dial in three containers of known width and checks it
shrank, and stacked, into the narrow one; `Dial → No Readout` shows the same two containers with and
without the box, which is where the box's column goes; `Dial → Default` checks the day band still opens on
the colour this dial shipped with, now that the colour comes from a token; `Styles → Palettes` reads the
painted colour out of each ring's gradient, checks the four bands are still distinguishable and the ink
still readable, and flips one card's `data-theme` to prove CSS alone repaints it; `Events → Endless Years`
turns the year dial further than one revolution and checks the window slid with it; `Events → Without
Weekday Ring` ticks with the weekday band switched off, then switches it back on and ticks again.

## The events

Both events are `CustomEvent`s dispatched on the host element with `bubbles: true`, so you can
listen on the dial or anywhere above it — including `document`.

```js
// every date that passes the box
dial.el.addEventListener('cc:tick', (event) => {
  const { source, iso, weekday, parts } = event.detail;
  console.log(`${source} ring brought ${weekday} ${iso} to the box`, parts);
});

// once the dial comes to rest on a new date
dial.el.addEventListener('cc:change', (event) => {
  console.log(event.detail.previous, '→', event.detail.iso);
});
```

`cc:tick` fires once per sector entering the slot. A hard flick of the day ring can therefore
emit a dozen ticks in a second — that clicking-through-the-numbers stream *is* the safe-dial
feedback. Tick events also fire for programmatic `setDate()` and `spin()` moves, so a log stays
truthful no matter how the dial got there.

| detail field | meaning |
| --- | --- |
| `source` | which ring moved (`'year'`, `'month'`, `'day'`), or `'change'` for the committed event |
| `iso` | `YYYY-MM-DD` currently in the box |
| `date` | a local `Date` at midnight |
| `parts` | `{ year, month, day }`, month 1-based |
| `weekday` | short label of the weekday ring, e.g. `Mon` |
| `previous` | (`cc:change` only) the ISO date committed before this one |

## Options

| option | default | notes |
| --- | --- | --- |
| `date` | today | `Date`, ISO string, or `{ year, month, day }` |
| `size` | `600` | the largest the dial gets, in px — see [Fitting the container](#fitting-the-container) |
| `ringWidth` | `44` | width of one ring in px, at `size`; bands scale down with the dial |
| `fit` | `true` | scale the dial to the width of its host element, and re-fit when that changes |
| `minSize` | `340` | the smallest the dial shrinks; below it the page scrolls rather than the labels |
| `slot` | `'left'` | side the readout box sits on: `left` / `right` / `top` / `bottom` |
| `readout` | `true` | draw the date box; off, the dial takes its column and never stacks |
| `yearSectors` | `12` | how many years the year ring shows at once; even, 4 or more |
| `weekdayRing` | `true` | draw the weekday band; off, the other three rings spread into it |
| `locale` | — | Intl locale for month/weekday labels |
| `eventPrefix` | `'cc'` | yields `cc:tick` / `cc:change` |
| `readOnly` | `false` | rings stop responding to input |
| `onTick`, `onChange` | — | callback shortcuts for the same events |

## API

```js
dial.getDate();                          // Date
dial.getISO();                           // '2026-12-07'
dial.getParts();                         // { year, month, day }
dial.setDate('2024-02-29');              // spins there, ticking on the way
dial.setDate(new Date(), { animate: false }); // jumps without the animation
dial.today();
dial.spin('year', { steps: 2, turns: -1 });   // wind the year dial back a turn
dial.setReadOnly(true);
dial.setWeekdayRing(false);              // hide the weekday band
dial.setReadout(false);                  // hide the box; the dial takes its width
dial.on('tick', fn).off('tick', fn);          // prefix-qualified names work too
dial.destroy();
```

## Interaction

* **Drag** a ring — it follows the pointer exactly, no detents while your finger is down.
* **Release** — momentum carries it, then a damped spring pulls the nearest sector into the slot.
  It overshoots a hair, which is what makes the stop feel like a notch.
* **Tap a sector** — the ring turns to it by the shortest way round, ticking everything in between.
* **Scroll wheel** over a ring — one sector per notch.
* **Focus a ring** and use `←` `→` (or `↑` `↓`), `PageUp` / `PageDown`, `Home` / `End`.

![Tap a sector and the ring turns to it by the shortest way round, ticking everything in between](https://raw.githubusercontent.com/bautes/circular-dial-calendar/HEAD/docs/preview-tap-sector.gif)

The weekday ring is derived: it is never turned by hand, it follows the date and is the only ring
with a CSS transition. `weekdayRing: false` (or `dial.setWeekdayRing(false)`) takes it out and the
day, month and year bands spread to fill the dial.

## The endless year ring

The year ring does not hold a list of years. It holds `yearSectors` sectors carrying `yearSectors`
consecutive years, centred on the one in the slot, so the seam where the sequence wraps sits opposite
the needle. Turn one detent and the year in the box changes by one, exactly one sector is re-labelled,
and that sector is the one nobody is looking at:

```
sectors 0 … 11, slot on sector 5      2032 2033 2034 2035 2036 [2037] 2038 2039 2040 2041 2042 | 2031
                                                                                              ^ seam, far side
```

Because the ring's revolution is part of the value, `crossedPositions()` reports unwrapped positions
where `crossedIndices()` reports sector indices; the year ring reads the former, so a spin of 17 sectors
counts 17 years rather than cycling through the same dozen. Nothing stops at an edge any more: the day
dial rolls out of December into next year, and the year dial rolls out of the window into a new one.
`setDate()` jumps to any year, near or far, and the window slides with it.

![Wind the year dial a full turn back and three sectors on: it keeps counting past its own seam](https://raw.githubusercontent.com/bautes/circular-dial-calendar/HEAD/docs/preview-year-window.gif)

## How the wheel is built

The gist drew each sector with a zero-height element and a giant transparent border triangle. That
works, but it needs one `:nth-child()` rule per sector baked in at compile time, and the labels are
upside-down on the far side of the wheel. Here:

* one `conic-gradient` per ring paints all its sectors, with a `1.1°` gap between them for the dial
  grooves — one string, however many sectors the ring has;
* `mask: radial-gradient(circle closest-side, transparent …, #000 …)` punches the middle out of each
  disc, leaving the annulus;
* every label gets `transform: rotate(θ) … rotate(-θ)`, so it rides the ring's radius but the text
  stays horizontal while the dial turns. The counter-rotation is pure `calc()` over inherited custom
  properties, so animating a ring is **one** style write per frame instead of one per sector;
* `--rot` is the only thing the animation loop touches.

A ring is a square box, and a `mask` does not affect hit testing, so the box takes no pointer itself:
its disc carries `clip-path: circle(…)` — the one band a grab belongs to — and the text pill carries
`pointer-events: auto`. That keeps the innermost ring from swallowing the pointer over the rings
outside it, and lets a label stick out of its band without being cut. `labelSpan()` in `src/render.js`
sizes a label to the chord between its neighbours, and `overflow: clip` on the wheel stops the
rotated corners of those square boxes from widening the page.

Rotation is stored as degrees, and `-index * step` is the rotation that parks `index` in the slot.
`src/geometry.js` is DOM-free and holds that math — including `crossedIndices()`, which reports the
sectors that arrived in the slot between two rotations. That is what turns a continuous drag into a
discrete stream of date events, and it is the part worth reading if you want to change the feel.

When the month changes, the day ring is rebuilt with the new number of sectors. Its rotation is
scaled by the ratio of the old and new step, so the sector currently in the slot stays there instead
of jumping.

## Layout

```
[ readout box ] [ needle ] [  day / month / weekday / year rings, outside in  ]
```

The box is a grid item before the dial, so it takes the left column; `slot: 'right'` swaps them and
re-points the needle. `readout: false` (or `dial.setReadout(false)`) leaves the box out altogether: the
dial takes the whole host width and centres itself in it, and the needle and the highlighted sector are
what tell you the date.

## Fitting the container

The dial is a square whose diameter is the width of the element it is mounted on, capped at `size`.
A `ResizeObserver` re-measures whenever that width changes, and one pure function — `fitDial()` in
`src/geometry.js` — decides the diameter, the band it implies (`ringWidth` keeps its ratio to `size`)
and the label chords and text that follow from both. Below `minSize`, where four-digit years stop
fitting the innermost band, the dial stops shrinking and the page scrolls.

Box and dial side by side want about `minSize + 180` px of host width. Below that the box moves
**above** the dial and the dial takes the full width; the marker stays on the side `slot` asked for,
so nothing about the date moves when the container does. With `readout: false` nothing is reserved for
a box — `fitDial()` is handed `box: 0`, the one case that cannot stack — so the dial keeps the host's
whole width at every size.

The element you mount on is the component root: `styles.css` lays it out with `display: grid`, so a
page rule that also targets it (`.host { display: flex }`) will move the box around the dial. Wrap it
instead of styling it. And because the dial reads that element's width, the width has to come from the
page — `width: auto` on a block element, or an explicit one. A shrink-wrapped host (`width:
max-content`, or a flex item sized by its content) is handed the dial's own size back, so the dial
just keeps the size it was given.

## Theming

`src/styles.css` keeps its colours in ten custom properties on `.cc`, inside `@layer cc-tokens` so that
any rule you write wins over the defaults without `!important`:

| token | default | what it paints |
| --- | --- | --- |
| `--cc-ink` | `#2b2340` | label text, and the shadows the dial mixes from it |
| `--cc-accent` | `rgb(147 112 219)` | the needle, the pill the current date sits in, `--cc-hairline` |
| `--cc-on-accent` | `#fff` | text on that pill — 10.5–13px, so give it 4.5:1 against `--cc-accent` |
| `--cc-surface` | `#fff` | the dial face, and what each band fades toward |
| `--cc-panel`, `--cc-panel-deep` | `#f6f2ff`, `#efe8fb` | the readout box and its gradient |
| `--cc-sector-day`, `--cc-sector-month`, `--cc-sector-weekday`, `--cc-sector-year` | four `hsl()` purples | the saturated end of each band, outermost in |

Set them on the **dial element**, never on an ancestor:

```css
.card .cc { --cc-accent: #0f766e; }   /* works */
.card { --cc-accent: #0f766e; }       /* loses to the declaration on .cc */
```

A custom property declared on `.cc` beats anything inherited into it, whichever layer either declaration
is in. `stories/themes.css` is the worked example — Apple, Windows, Chrome and Firefox palettes, each ten
declarations on the `.cc` inside a card — and the **Styles** section in Storybook shows them, one per
palette and four side by side. The `data-theme` attribute those cards carry is story chrome; the package
has no theme names and no API for them.

![Re-declaring the ten tokens repaints every band; no ring is rebuilt](https://raw.githubusercontent.com/bautes/circular-dial-calendar/HEAD/docs/preview-themes.gif)

Because the colours are CSS, the sector gradient that `src/render.js` writes as an inline style names no
colour of its own: every stop is `color-mix(in oklab, var(--cc-ring-color) N%, var(--cc-surface))`, and
CSS resolves it per band — `--cc-ring-color` comes from the matching `--cc-sector-*` through a
`[data-ring]` rule, falling back to `--cc-accent`. Nothing in `src/*.js` contains a hex or an `hsl()`
any more, and re-declaring a token repaints the wheel without a ring being rebuilt. The cost is
`color-mix()`: Chrome and Edge 111, Firefox 113, Safari 16.4. Without it the dial still lays out, with
flat bands and no ramp.

## Files

```
src/geometry.js   dial math: steps, detents, crossed sectors, fitting   (pure, tested)
src/calendar.js   date model: month lengths, weekday, labels, ISO   (pure, tested)
src/render.js     DOM + conic gradients + sector geometry
src/ring.js       one ring: pointer drag, momentum, detent spring
src/index.js      CircularCalendar: state, events, public API
src/styles.css    the look; every size and colour comes from a custom property
demo/             the page from `npm run demo`
docs/             the four README previews, as GIFs
stories/          Storybook stories: option controls, event capture, brand palettes
stories/themes.css  the palettes — the tokens overridden, the way a consumer does it
.storybook/       Storybook config, and the styles for the story chrome
scripts/serve.js  dependency-free static server
```

## Browser support

Chrome 111+, Edge 111+, Firefox 113+, Safari 16.4+. Needs CSS custom properties, `conic-gradient`,
`mask`, `PointerEvent`, and `Element.animate` (the needle pulse degrades silently without it). The colours
are mixed with `color-mix()`, which sets the floor: without it the dial still lays out, with flat bands.

## Notes

* Published on npm as `circular-dial-calendar`, unscoped; `src/` is the whole runtime and there is
  nothing to build before it works.
* The `docs/` previews are screen captures of `npm run demo`. The grey halo is a cursor marker added
  for the capture — the live page draws no pointer overlay — and the weekday band steps instead of
  gliding, because the capture stream catches its composited layer out of step with the wheel.
* Dates are handled in local time throughout; no UTC shifting, no timezone surprises at midnight.
* MIT, like the gist it came from.
