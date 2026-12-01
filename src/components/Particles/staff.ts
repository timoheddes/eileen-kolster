// A faint musical staff drifting across the backdrop. Particles that wander
// near it settle onto its lines and spaces, so they read as notes on a staff
// while they keep sliding along with their own drift.

const SPACING = 13; // px between staff lines
const LINES = 5;
const POSITION = 0.7; // vertical centre, as a fraction of the canvas height
const WAVE_AMPLITUDE = 22; // px
const WAVE_LENGTH = 1400; // px
const WAVE_SPEED = 0.00012; // radians per ms
const LINE_OPACITY = 0.09;
const CAPTURE_RANGE = SPACING * 4; // how far from the centre particles are pulled in
const SETTLE_RATE = 0.03; // share of the remaining distance moved per frame

/** Vertical centre of the staff (its middle line) at x. */
export const staffCentre = (x: number, height: number, time: number) =>
  height * POSITION +
  Math.sin((x / WAVE_LENGTH) * Math.PI * 2 + time * WAVE_SPEED) *
    WAVE_AMPLITUDE;

/**
 * A random height inside the staff band at x, on a line or space or just
 * between them, for particles that should start out on the staff.
 */
export const startOnStaff = (x: number, height: number, time: number) =>
  staffCentre(x, height, time) + (Math.random() * 2 - 1) * SPACING * 2.5;

/** Draws the staff lines, fading out towards both edges. */
export const drawStaff = (
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  time: number,
  brightness = 0,
) => {
  const alpha = LINE_OPACITY + brightness * 0.06;
  const gradient = ctx.createLinearGradient(0, 0, width, 0);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 0)');
  gradient.addColorStop(0.2, `rgba(255, 255, 255, ${alpha})`);
  gradient.addColorStop(0.8, `rgba(255, 255, 255, ${alpha})`);
  gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');

  ctx.save();
  ctx.strokeStyle = gradient;
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  const step = 24;
  for (let line = 0; line < LINES; line++) {
    const offset = (line - (LINES - 1) / 2) * SPACING;
    for (let x = 0; x <= width + step; x += step) {
      const y = staffCentre(x, height, time) + offset;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  }
  ctx.stroke();
  ctx.restore();
};

/**
 * Where a particle at (x, y) should rest: the nearest line or space, or null
 * when it is too far from the staff to be pulled in. Positions run one step
 * past the outer lines, where a note would sit just above or below the staff.
 * `pull` (0-1) is how strongly to settle: full on the staff, fading to zero at
 * the edge of the capture range, so particles drift in and out smoothly.
 */
export const staffTarget = (
  x: number,
  y: number,
  height: number,
  time: number,
) => {
  const centre = staffCentre(x, height, time);
  const offset = y - centre;
  if (Math.abs(offset) > CAPTURE_RANGE) return null;
  const half = SPACING / 2;
  const maxStep = LINES; // 4 half-steps to the outer line, plus one beyond
  const step = Math.max(-maxStep, Math.min(maxStep, Math.round(offset / half)));
  const pull = Math.min(1, 1.5 * (1 - Math.abs(offset) / CAPTURE_RANGE));
  return { y: centre + step * half, pull: pull * SETTLE_RATE };
};
