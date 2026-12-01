import { startOnStaff } from './staff';

// Tuning for how present the stars are. Kept low so they sit behind the
// content instead of speckling the text.
const MAX_EXTRA_SIZE = 1.4; // added to the 0.5px base size
const OPACITY_SCALE = 0.7;
const TWINKLE_STRENGTH = 0.12;
// Share of particles that start inside the staff band, so the staff has notes
// on it soon after the page loads instead of waiting for them to drift there.
const STAFF_START_SHARE = 0.3;
// How much a beat pulse swells the particles (size in px, opacity 0-1).
// Nearer particles swell more, which keeps the depth of the field.
const PULSE_SIZE = 1.1;
const PULSE_OPACITY = 0.22;

// A few of the nearer particles are drawn as small note glyphs instead of
// dots. Only "near" particles (bigger, brighter) qualify, so the notes read
// as part of the same field rather than as decoration on top of it.
const GLYPH_CHANCE = 0.22; // of the particles that pass the depth check
const GLYPH_MIN_DEPTH = 0.55;
const GLYPH_OPACITY = 0.75; // glyphs cover more pixels than dots, so dim them
type Glyph = 'crotchet' | 'quaver' | 'beamed';
const GLYPHS: Glyph[] = ['crotchet', 'quaver', 'quaver', 'beamed'];

export class Particle {
  // Position and size
  x: number;
  y: number;
  size: number;

  // Base speed (before any audio influence)
  baseSpeedX: number;
  baseSpeedY: number;

  // Current speed (after audio influence)
  speedX: number;
  speedY: number;

  // Opacity (0-1)
  opacity: number;

  // Canvas dimensions
  canvasWidth: number;
  canvasHeight: number;

  // Twinkle offset (for twinkling effect)
  twinkleOffset: number;

  // Punch speed (for drum hits)
  punchSpeedX: number;
  punchSpeedY: number;

  // Color (optional)
  color?: string;

  // Creation time
  creationTime: number;

  // Fade in delay
  fadeInDelay: number;
  // Fade in duration
  fadeInDuration: number;

  // Target opacity (final base opacity after fading in)
  targetOpacity: number;
  // Current opacity (opacity on the current frame)
  currentOpacity: number;

  supportMouseDown?: boolean;
  gravityWell?: boolean;

  // Note glyph drawn instead of a dot (null for regular particles)
  glyph: Glyph | null;
  // Phase of the slow sway a glyph rotates through
  swayOffset: number;

  constructor(canvasWidth: number, canvasHeight: number, gravityWell: boolean) {
    this.canvasWidth = canvasWidth;
    this.canvasHeight = canvasHeight;

    // Support mouse down
    this.supportMouseDown = false;
    this.gravityWell = gravityWell;

    // Size, speed, and opacity
    const depth = Math.random();
    this.size = depth * MAX_EXTRA_SIZE + 0.5;
    this.baseSpeedX = (Math.random() - 0.5) * depth * 0.1;
    this.baseSpeedY = (Math.random() - 0.5) * depth * 0.1;
    this.speedX = this.baseSpeedX;
    this.speedY = this.baseSpeedY;
    this.opacity = (depth * 0.5 + 0.1) * OPACITY_SCALE;

    this.glyph =
      depth > GLYPH_MIN_DEPTH && Math.random() < GLYPH_CHANCE
        ? GLYPHS[Math.floor(Math.random() * GLYPHS.length)]
        : null;
    this.swayOffset = Math.random() * Math.PI * 2;

    // Position
    this.x = Math.random() * canvasWidth;
    this.y =
      Math.random() < STAFF_START_SHARE
        ? startOnStaff(this.x, canvasHeight, Date.now())
        : Math.random() * canvasHeight;

    // Twinkle offset
    this.twinkleOffset = Math.random() * Math.PI * 2;

    // Color
    this.color = '255, 255, 255';

    // Punch speed
    this.punchSpeedX = 0;
    this.punchSpeedY = 0;

    // Creation time
    this.creationTime = Date.now();

    // Fade in delay and duration
    // Each particle waits for a random time before starting to fade in (e.g., up to 2 seconds)
    this.fadeInDelay = Math.random() * 10000;
    // Each particle takes a random amount of time to complete its fade-in (e.g., 1 to 3 seconds)
    this.fadeInDuration = 1000 + Math.random() * 2000;
    // Store the final opacity we want to reach
    this.targetOpacity = (depth * 0.5 + 0.1) * OPACITY_SCALE;
    // Start completely transparent
    this.currentOpacity = 0;
  }

  // The update method accepts an object with all our audio data
  // subBass (20-60 Hz), bass (60-250 Hz), mids (250-2000 Hz), highMids (2000-20000 Hz), presence (6000-20000 Hz), punch
  update(
    audio: {
      subBass: number;
      bass: number;
      mids: number;
      highMids: number;
      presence: number;
      punch: number;
    },
    mouse: {
      x: number;
      y: number;
      lastClickTime: number;
      isDown: boolean;
    },
    supernova: {
      active: boolean;
      progress: number; // A value from 1 (full strength) down to 0
    },
  ) {
    const timeSinceCreation = Date.now() - this.creationTime;
    if (timeSinceCreation > this.fadeInDelay) {
      const fadeInElapsedTime = timeSinceCreation - this.fadeInDelay;
      const fadeInProgress = Math.min(
        fadeInElapsedTime / this.fadeInDuration,
        1,
      );
      this.currentOpacity = fadeInProgress * this.targetOpacity;
    }

    // --- PUNCH: A sudden burst of speed on drum hits ---
    // We give the particle a strong, random nudge if punch is detected
    if (audio.punch > 0.15) {
      // Use a threshold to avoid reacting to noise
      const angle = Math.random() * Math.PI * 2;
      // The force of the punch is scaled by the punch value itself
      const force = audio.punch * 3;
      this.punchSpeedX = Math.cos(angle) * force;
      this.punchSpeedY = Math.sin(angle) * force;
    }

    // Apply heavy friction to the punch speed so it fades out instantly
    this.punchSpeedX *= 0.9;
    this.punchSpeedY *= 0.9;

    // --- SUSTAINED MOVEMENT ---
    // Reset to base speed for the constant drift
    this.speedX = this.baseSpeedX;
    this.speedY = this.baseSpeedY;

    // BASS: The main driver for sustained movement
    this.speedX += this.baseSpeedX * audio.bass * 10;
    this.speedY += this.baseSpeedY * audio.bass * 10;

    // HIGH-MIDS: A sharper, faster nudge to the velocity
    this.speedX += this.speedX * audio.highMids * 2.0;
    this.speedY += this.speedY * audio.highMids * 2.0;

    const dx = this.x - mouse.x;
    const dy = this.y - mouse.y;
    const dist = Math.sqrt(dx * dx + dy * dy);

    if (mouse.isDown && this.supportMouseDown) {
      document.body.style.cursor = 'grabbing';
      // --- ATTRACT FORCE (when mouse is held down) ---
      const attractRadius = 300;
      const attractStrength = 2.5;

      if (dist < attractRadius) {
        // The force gets stronger as the particle is closer to the center
        const force = 1 - dist / attractRadius;

        // The force direction is TOWARDS the mouse (the opposite of repel)
        const forceDirectionX = dx / dist;
        const forceDirectionY = dy / dist;

        // Apply a gentle pull
        this.speedX -= forceDirectionX * force * attractStrength;
        this.speedY -= forceDirectionY * force * attractStrength;
      }
    } else {
      // --- REPEL FORCE (on click burst) & HOVER (gentle push) ---
      // This runs only when the mouse button is NOT held down.

      // Repel Burst
      const clickTimeDelta = Date.now() - mouse.lastClickTime;
      const clickEffectDuration = 500;
      if (clickTimeDelta < clickEffectDuration) {
        const clickRadius = 250;
        if (dist < clickRadius) {
          const force = 1 - dist / clickRadius;
          const timeFalloff = 1 - clickTimeDelta / clickEffectDuration;
          const forceDirectionX = dx / dist;
          const forceDirectionY = dy / dist;
          const repelStrength = 30;

          this.speedX += forceDirectionX * force * timeFalloff * repelStrength;
          this.speedY += forceDirectionY * force * timeFalloff * repelStrength;
        }
      }
    }

    // --- HOVER FORCE ---
    // A gentle push towards the mouse when the particle is close
    if (dist < 150) {
      const forceDirectionX = dx / dist;
      const forceDirectionY = dy / dist;
      const force = (150 - dist) / 150;
      this.speedX += forceDirectionX * force * this.size * 0.5;
      this.speedY += forceDirectionY * force * this.size * 0.5;
    }

    // --- GRAVITY ---
    // The particle is pulled towards the center of the canvas
    if (this.gravityWell) {
      const dxToCenter = this.canvasWidth / 2 - this.x;
      const dyToCenter = this.canvasHeight / 2 - this.y;
      const distFromCenter = Math.sqrt(
        dxToCenter * dxToCenter + dyToCenter * dyToCenter,
      );

      const maxGravityRadius = this.canvasWidth; // The "gravity well" starts at 1/2 of the canvas width
      const maxGravityStrength = 0.05; // The maximum force at the very center

      let gravityForce = 0;

      // Only apply gravity if the particle is inside the well
      if (distFromCenter < maxGravityRadius) {
        // Calculate strength (from 0 to 1). 1 at the center, 0 at the edge of the radius.
        const strength = 1 - distFromCenter / maxGravityRadius;

        // The force is the strength squared (for a more dramatic falloff) multiplied by the max strength
        gravityForce = Math.pow(strength, 2) * maxGravityStrength;
      }

      // Apply the calculated force towards the center
      if (distFromCenter > 0) {
        // Avoid division by zero at the exact center
        this.speedX += (dxToCenter / distFromCenter) * gravityForce;
        this.speedY += (dyToCenter / distFromCenter) * gravityForce;
      }

      if (supernova.active) {
        const distFromCenter = Math.sqrt(
          dxToCenter * dxToCenter + dyToCenter * dyToCenter,
        );
        // The force is strongest near the center and weakens with distance
        const forceFalloff = Math.max(
          0,
          1 - distFromCenter / (this.canvasWidth / 2),
        );

        // The force direction is away from the center
        const forceDirectionX = -dxToCenter / (distFromCenter || 1);
        const forceDirectionY = -dyToCenter / (distFromCenter || 1);

        const repelStrength = 5;

        // Apply the force, scaled by the supernova's fading progress
        this.speedX +=
          forceDirectionX * forceFalloff * supernova.progress * repelStrength;
        this.speedY +=
          forceDirectionY * forceFalloff * supernova.progress * repelStrength;
      }
    }

    // --- FINAL POSITION UPDATE ---
    // Combine the sustained speed with the fading punch speed
    this.x += this.speedX + this.punchSpeedX;
    this.y += this.speedY + this.punchSpeedY;

    // --- BOUNDARY CHECKS ---
    if (this.y <= this.size) {
      this.y = this.canvasHeight - this.size * 2;
    } else if (this.y >= this.canvasHeight - this.size) {
      this.y = 0 + this.size;
    } else if (this.x <= this.size) {
      this.x = this.canvasWidth - this.size;
    } else if (this.x >= this.canvasWidth - this.size) {
      this.x = 0 + this.size;
    }
  }

  // Presence affects the brightness of the particle
  // Mids affect the size of the particle
  draw(
    ctx: CanvasRenderingContext2D,
    audio: {
      subBass: number;
      bass: number;
      mids: number;
      highMids: number;
      presence: number;
      punch: number;
    },
    densityFactor: number,
    pulse = 0,
  ) {
    // Nearness 0-1, from the particle's size
    const near = (this.size - 0.5) / MAX_EXTRA_SIZE;

    // --- SIZE ---
    // The "body" of the sound (mids) subtly increases the particle's size,
    // and each beat swells it briefly
    const finalSize =
      this.size + audio.mids * 2.0 + pulse * PULSE_SIZE * (0.3 + near);

    // --- OPACITY ---
    const twinkle =
      Math.abs(Math.sin(this.twinkleOffset + Date.now() * 0.0005)) *
      TWINKLE_STRENGTH;
    // The "sparkle" of the sound (presence) affects the glow
    const finalOpacity =
      this.currentOpacity +
      twinkle +
      audio.presence * this.size * 0.5 +
      // Only particles that have faded in join the pulse
      pulse * PULSE_OPACITY * (this.currentOpacity / this.targetOpacity);

    // --- VIBRATION ---
    // The particle vibrates when it's near the center of the canvas
    const vibrationRadius = 250;
    const maxVibrationStrength = 3;

    const dxToCenter = this.canvasWidth / 2 - this.x;
    const dyToCenter = this.canvasHeight / 2 - this.y;
    const distFromCenter = Math.sqrt(
      dxToCenter * dxToCenter + dyToCenter * dyToCenter,
    );

    let vibrationX = 0;
    let vibrationY = 0;

    if (distFromCenter < vibrationRadius) {
      const distanceStrength = 1 - distFromCenter / vibrationRadius;

      // The final strength is a combination of its distance from the center
      // AND the overall density of the core.
      const finalVibrationStrength =
        maxVibrationStrength * distanceStrength * densityFactor;

      vibrationX = (Math.random() - 0.5) * finalVibrationStrength;
      vibrationY = (Math.random() - 0.5) * finalVibrationStrength;
    }

    const finalX = this.x + vibrationX;
    const finalY = this.y + vibrationY;

    if (this.glyph) {
      this.drawGlyph(
        ctx,
        finalX,
        finalY,
        finalSize,
        Math.min(finalOpacity * GLYPH_OPACITY, 1.0),
      );
      return;
    }

    ctx.beginPath();
    ctx.fillStyle = `rgba(${this.color}, ${Math.min(finalOpacity, 1.0)})`;
    ctx.arc(finalX, finalY, finalSize, 0, Math.PI * 2);
    ctx.fill();
  }

  // Draws a small note centred on its notehead, built from paths so it looks
  // the same everywhere (no font or emoji fallback surprises). `size` is the
  // dot radius the particle would otherwise have; the notehead scales with it.
  drawGlyph(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    size: number,
    opacity: number,
  ) {
    const head = 1.6 + size * 0.9; // notehead half-width in px
    const stem = head * 3.6;
    const sway = Math.sin(this.swayOffset + Date.now() * 0.0004) * 0.18;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(sway);
    ctx.fillStyle = `rgba(${this.color}, ${opacity})`;
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = Math.max(0.8, head * 0.28);
    ctx.lineCap = 'round';

    const noteAt = (nx: number, ny: number) => {
      // Tilted oval notehead
      ctx.beginPath();
      ctx.ellipse(nx, ny, head, head * 0.7, -0.35, 0, Math.PI * 2);
      ctx.fill();
      // Stem up from the right edge of the head
      ctx.beginPath();
      ctx.moveTo(nx + head * 0.9, ny - head * 0.25);
      ctx.lineTo(nx + head * 0.9, ny - stem);
      ctx.stroke();
    };

    if (this.glyph === 'beamed') {
      const gap = head * 3.2;
      const left = -gap / 2;
      const right = gap / 2;
      noteAt(left, head * 0.4);
      noteAt(right, -head * 0.4);
      // Beam joining the two stems, slanting with the melody
      ctx.lineWidth = Math.max(1.1, head * 0.55);
      ctx.beginPath();
      ctx.moveTo(left + head * 0.9, head * 0.4 - stem);
      ctx.lineTo(right + head * 0.9, -head * 0.4 - stem);
      ctx.stroke();
    } else {
      noteAt(0, 0);
      if (this.glyph === 'quaver') {
        // Flag curling down from the top of the stem
        const sx = head * 0.9;
        ctx.beginPath();
        ctx.moveTo(sx, -stem);
        ctx.quadraticCurveTo(
          sx + head * 1.9,
          -stem + head * 1.3,
          sx + head * 1.1,
          -stem + head * 2.6,
        );
        ctx.stroke();
      }
    }

    ctx.restore();
  }
}
