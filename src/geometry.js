// Pure dial geometry: no DOM, so it can be unit tested in Node.
//
// Convention used across the package:
//   * angles are degrees, clockwise, 0 = pointing at 12 o'clock
//   * `rot` is the rotation applied to a ring; item `i` is drawn at local
//     angle `i * step`, so it lands in the readout slot when `rot = -i * step`
//   * `position = -rot / step` is the continuous dial position; its rounded
//     value (modulo the item count) is the item currently in the slot

export const TURN = 360;

export function mod(value, n) {
  return ((value % n) + n) % n;
}

export function stepAngle(count) {
  if (!Number.isInteger(count) || count < 1) {
    throw new RangeError(`stepAngle: count must be a positive integer, got ${count}`);
  }
  return TURN / count;
}

/** Rotation that parks `index` in the slot, in the revolution closest to `near`. */
export function detentAngle(index, step, near = 0) {
  const base = -index * step;
  const turns = Math.round((near - base) / TURN);
  return base + turns * TURN;
}

/** Continuous position of a rotation. */
export function position(rotation, step) {
  return -rotation / step;
}

export function alignedIndex(rotation, step, count) {
  return mod(Math.round(position(rotation, step)), count);
}

/** Rotation of the detent nearest to `rotation` (used when snapping after a flick). */
export function nearestDetent(rotation, step) {
  return Math.round(rotation / step) * step;
}

/**
 * Shortest signed difference `to - from`, folded into [-180, 180).
 * Needed because a pointer can travel across the 0/360 seam while dragging.
 */
export function signedDelta(from, to) {
  return mod(to - from + TURN / 2, TURN) - TURN / 2;
}

/**
 * Positions that arrive in the slot while the dial moves from `from` to `to`.
 * Boundaries sit at half-integers: crossing `k + 0.5` puts item `k` in the slot.
 * These are unwrapped, so a ring that re-labels its sectors as it turns can
 * read the revolution out of them too.
 */
export function crossedPositions(from, to, limit = 256) {
  const first = Math.floor(from + 0.5);
  const last = Math.floor(to + 0.5);
  if (first === last) return [];
  const dir = last > first ? 1 : -1;
  const crossed = [];
  for (let boundary = first + dir; ; boundary += dir) {
    crossed.push(boundary);
    if (boundary === last || crossed.length >= limit) break;
  }
  return crossed;
}

/** The same crossings as sector indices, folded into the ring. */
export function crossedIndices(from, to, count, limit = 256) {
  return crossedPositions(from, to, limit).map((value) => mod(value, count));
}

/**
 * Fit a dial into `room` pixels of container: the diameter, the band width it
 * implies, and whether the readout box has to move out of the way to get it.
 * `size` and `ringWidth` are the authored pair — `size` is the largest the dial
 * ever gets, and bands keep their ratio to it. `box` is what the box eats of
 * `room` when it sits beside the dial. Below `minSize` the dial stops shrinking
 * and the page scrolls, because that is where four-digit years stop fitting.
 */
export function fitDial({ room, size, ringWidth, minSize = 340, minRingWidth = 14, box = 0 }) {
  let chosen = size;
  let stacked = false;
  if (room > 0 && room < size + box) { // no room for the dial and the box side by side
    const side = room - box;
    stacked = box > 0 && side < minSize;
    chosen = stacked ? Math.max(minSize, Math.min(size, room)) : Math.max(minSize, Math.min(size, side));
  }
  return {
    size: chosen,
    ringWidth: Math.max(minRingWidth, Math.round((ringWidth * chosen) / size)),
    stacked,
  };
}

/**
 * The labels of an endless year ring: `sectors` consecutive years, `year` in the
 * sector `slotIndex` (the one sitting in the slot). The window is centred on the
 * slot, which puts the seam opposite the needle — so one detent of travel
 * re-labels exactly one sector, and it is the sector nobody is looking at.
 */
export function yearWindow(year, sectors, slotIndex = mod(year, sectors)) {
  const half = sectors / 2;
  const values = [];
  for (let i = 0; i < sectors; i += 1) {
    values.push(String(year + mod(i - slotIndex + half, sectors) - half));
  }
  return values;
}
