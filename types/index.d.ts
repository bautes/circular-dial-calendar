export type SlotSide = 'left' | 'right' | 'top' | 'bottom';

export interface DateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
}

export interface TickDetail {
  /** ring key that moved: 'year' | 'month' | 'day', or 'change' / 'init' for API calls */
  source: string;
  iso: string;
  date: Date;
  parts: DateParts;
  /** short weekday label, as shown on the weekday ring */
  weekday: string;
}

export interface ChangeDetail extends TickDetail {
  /** ISO date that was committed before this one */
  previous: string;
}

/**
 * Options for the dial. Colour is not one of them: `src/styles.css` exposes it as `--cc-*`
 * custom properties, to be set on the element the dial is mounted on.
 */
export interface CircularCalendarOptions {
  /** Date, ISO string or { year, month, day }. Defaults to today. */
  date?: Date | string | DateParts | null;
  /** Largest diameter of the dial in px; the ceiling it fits itself into when `fit` is on. */
  size?: number;
  /** Width of one ring in px, at `size`. Bands scale down with the dial. */
  ringWidth?: number;
  /** Scale the dial to the width of its host element and re-fit on resize. Defaults to true. */
  fit?: boolean;
  /** Smallest diameter the dial shrinks to; below that the page scrolls. Defaults to 340. */
  minSize?: number;
  /** Which side the readout box sits on, and therefore where sectors are read. */
  slot?: SlotSide;
  /** Draw the readout box beside the dial; off, the dial takes its width. Defaults to true. */
  readout?: boolean;
  /** Locale used for month and weekday labels via Intl. */
  locale?: string;
  /** Prefix for the dispatched CustomEvents. */
  eventPrefix?: string;
  readOnly?: boolean;
  /** How many years the year ring carries at once; even, 4 or more. Defaults to 12. */
  yearSectors?: number;
  /** Draw the weekday ring between the months and the years. Defaults to true. */
  weekdayRing?: boolean;
  onTick?: (detail: TickDetail, dial: CircularCalendar) => void;
  onChange?: (detail: ChangeDetail, dial: CircularCalendar) => void;
}

export type DialRingKey = 'year' | 'month' | 'weekday' | 'day';

/**
 * Concentric day / month / weekday / year rings that turn like a safe dial, the
 * day ring outside and the years innermost. The sector sitting in the slot is the
 * current date; every sector that reaches the slot fires `<prefix>:tick`, and
 * settling on a new date fires `<prefix>:change`. Both events bubble from the host
 * element. The year ring is a window of `yearSectors` consecutive years that slides
 * along as the dial turns, so the years are never a fixed list. The dial is scaled
 * to the width of its host element, and the readout box moves above it when there
 * is no room beside it. `readout: false` leaves the box out and gives its width
 * to the dial.
 */
export declare class CircularCalendar {
  readonly el: HTMLElement;
  parts: DateParts;
  /** The years the ring carries at once. */
  yearSectors: number;

  constructor(target: string | Element, options?: CircularCalendarOptions);

  getDate(): Date;
  getISO(): string;
  getParts(): DateParts;
  setDate(value: Date | string | DateParts, options?: { animate?: boolean }): this;
  today(options?: { animate?: boolean }): this;
  /** Turn a ring from code, optionally winding past whole revolutions. */
  spin(ring: DialRingKey, options?: { steps?: number; turns?: number }): this;
  setReadOnly(readOnly: boolean): this;
  /** Show or hide the weekday ring; the other rings spread over the dial. */
  setWeekdayRing(visible: boolean): this;
  /** Show or hide the readout box; the dial takes the width it frees. */
  setReadout(visible: boolean): this;
  /** `type` may be 'tick', 'change', or a fully qualified 'cc:tick'. */
  on(type: string, listener: EventListenerOrEventListenerObject, options?: AddEventListenerOptions): this;
  off(type: string, listener: EventListenerOrEventListenerObject, options?: EventListenerOptions): this;
  destroy(): void;
}

export declare const SLOTS: Record<SlotSide, number>;
export declare const EVENTS: string[];

export default CircularCalendar;
