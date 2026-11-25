import { drawnAt, type PileWorld } from "./pileWorld";

// Tomatoes are drawn once per look onto a small canvas, then stamped into the
// pile each frame, rotated as they roll and squashed when they land.

const PALETTES = [
  { base: "#F24A3A", light: "#FF8D74", dark: "#B4271A" },   // ripe red
  { base: "#FF7B30", light: "#FFB078", dark: "#C9540F" },   // orange
  { base: "#FFB72A", light: "#FFDB85", dark: "#D48A08" },   // golden
];
const SET_PALETTE = { base: "#E5352A", light: "#FF8068", dark: "#9E1B12" };
const LEAF = "#3DB34A";
const LEAF_DARK = "#26803A";
const INK = "#4A140D";
const BLUSH = "rgba(255, 92, 122, 0.4)";

const SMALL_RADIUS = 48;   // sprite px; sharp up to ~16 CSS px at 3× pixel density
const BIG_RADIUS = 96;
const PAD = 1.25;          // sprite half-size ÷ tomato radius: room for the stem

type Face = "smile" | "oh" | "sleepy" | "content" | "joy";
const FACES: Face[] = ["smile", "oh", "sleepy", "content"];

interface Sprite { canvas: HTMLCanvasElement; radius: number }
const cache = new Map<string, Sprite>();

/** The look for a tomato: mostly red, some orange, the odd golden one; four faces. A set is always a big happy red one. */
function lookOf(look: number, big: boolean) {
  if (big) return { palette: SET_PALETTE, face: "joy" as Face };
  const roll = look % 10;
  return { palette: PALETTES[roll < 6 ? 0 : roll < 9 ? 1 : 2], face: FACES[(look >>> 12) % FACES.length] };
}

function sprite(look: number, big: boolean): Sprite {
  const { palette, face } = lookOf(look, big);
  const key = `${palette.base}-${face}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const R = big ? BIG_RADIUS : SMALL_RADIUS;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.ceil(R * PAD * 2);
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.translate(canvas.width / 2, canvas.height / 2);
    drawTomato(ctx, R, palette, face);
  }
  const s = { canvas, radius: R };
  cache.set(key, s);
  return s;
}

function drawTomato(ctx: CanvasRenderingContext2D, R: number, p: typeof SET_PALETTE, face: Face) {
  // Body: a little wider than tall, lit from the top left.
  const body = ctx.createRadialGradient(-0.35 * R, -0.4 * R, 0.05 * R, 0, 0, 1.12 * R);
  body.addColorStop(0, p.light);
  body.addColorStop(0.5, p.base);
  body.addColorStop(1, p.dark);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, 0.03 * R, 1.04 * R, 0.96 * R, 0, 0, Math.PI * 2);
  ctx.fill();

  // Faint ribs from the stem.
  ctx.strokeStyle = "rgba(0, 0, 0, 0.09)";
  ctx.lineWidth = 0.05 * R;
  ctx.lineCap = "round";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 0.1 * R, -0.78 * R);
    ctx.quadraticCurveTo(side * 0.62 * R, -0.45 * R, side * 0.55 * R, 0.25 * R);
    ctx.stroke();
  }

  // Shine.
  ctx.save();
  ctx.translate(-0.42 * R, -0.44 * R);
  ctx.rotate(-0.7);
  ctx.fillStyle = "rgba(255, 255, 255, 0.5)";
  ctx.beginPath();
  ctx.ellipse(0, 0, 0.22 * R, 0.12 * R, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Calyx: a five-leaf star lying on top, and a curly stem.
  ctx.save();
  ctx.translate(0, -0.8 * R);
  ctx.scale(1, 0.55);
  ctx.fillStyle = LEAF;
  ctx.strokeStyle = LEAF_DARK;
  ctx.lineWidth = 0.04 * R;
  for (let k = 0; k < 5; k++) {
    ctx.save();
    ctx.rotate((k / 5) * Math.PI * 2 + 0.3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(0.16 * R, -0.22 * R, 0, -0.5 * R);
    ctx.quadraticCurveTo(-0.16 * R, -0.22 * R, 0, 0);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
  ctx.strokeStyle = LEAF_DARK;
  ctx.lineWidth = 0.1 * R;
  ctx.beginPath();
  ctx.moveTo(0, -0.8 * R);
  ctx.quadraticCurveTo(0.03 * R, -1.0 * R, 0.14 * R, -1.08 * R);
  ctx.stroke();

  drawFace(ctx, R, face);
}

function drawFace(ctx: CanvasRenderingContext2D, R: number, face: Face) {
  const eyeY = 0.08 * R, eyeX = 0.27 * R;
  ctx.fillStyle = INK;
  ctx.strokeStyle = INK;
  ctx.lineCap = "round";
  ctx.lineWidth = 0.055 * R;

  const dot = (x: number) => {
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(x, eyeY, 0.075 * R, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(x + 0.025 * R, eyeY - 0.028 * R, 0.025 * R, 0, Math.PI * 2);
    ctx.fill();
  };
  const arcEye = (x: number, up: boolean) => {   // ^ (happy) or ‿ (asleep)
    ctx.beginPath();
    if (up) ctx.arc(x, eyeY + 0.04 * R, 0.08 * R, Math.PI * 1.1, Math.PI * 1.9);
    else ctx.arc(x, eyeY - 0.03 * R, 0.08 * R, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  };
  const blush = () => {
    ctx.fillStyle = BLUSH;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(s * 0.5 * R, 0.24 * R, 0.13 * R, 0.08 * R, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  const smile = (w: number, y: number) => {
    ctx.beginPath();
    ctx.arc(0, y, w, Math.PI * 0.18, Math.PI * 0.82);
    ctx.stroke();
  };

  switch (face) {
    case "smile":
      dot(-eyeX); dot(eyeX); smile(0.15 * R, 0.14 * R); blush();
      break;
    case "oh":
      dot(-eyeX); dot(eyeX);
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.ellipse(0, 0.3 * R, 0.065 * R, 0.08 * R, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    case "sleepy":
      arcEye(-eyeX, false); arcEye(eyeX, false); smile(0.09 * R, 0.2 * R);
      break;
    case "content":
      dot(-eyeX); dot(eyeX); smile(0.1 * R, 0.2 * R); blush();
      break;
    case "joy":
      arcEye(-eyeX, true); arcEye(eyeX, true);
      ctx.fillStyle = INK;   // open, laughing mouth
      ctx.beginPath();
      ctx.arc(0, 0.2 * R, 0.17 * R, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#FF7A8A";
      ctx.beginPath();
      ctx.ellipse(0, 0.31 * R, 0.08 * R, 0.045 * R, 0, 0, Math.PI * 2);
      ctx.fill();
      blush();
      break;
  }
}

let shadowCanvas: HTMLCanvasElement | null = null;

/** A soft dark blob, stretched into an ellipse under each tomato. */
function shadowSprite() {
  if (shadowCanvas) return shadowCanvas;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(0, 0, 0, 0.55)");
    g.addColorStop(0.55, "rgba(0, 0, 0, 0.22)");
    g.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  shadowCanvas = c;
  return c;
}

/** Paint the world. `ctx` is sized in device pixels; drawing happens in CSS pixels. */
export function drawPile(ctx: CanvasRenderingContext2D, world: PileWorld, dpr: number) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, world.w, world.h);

  // Landing squash happens along gravity, whatever way the tomato has rolled.
  const g = Math.hypot(world.gx, world.gy);
  const down = g > 0.05 ? Math.atan2(-world.gx / g, world.gy / g) : 0;

  const blend = world.blend;

  // Soft contact shadows first, cast the way gravity pulls, so the tomatoes sit on something.
  const shade = shadowSprite();
  const ux = g > 0.05 ? world.gx / g : 0, uy = g > 0.05 ? world.gy / g : 1;
  for (const b of world.bodies) {
    const at = drawnAt(b, blend);
    ctx.save();
    ctx.globalAlpha = 0.55 * b.alpha;
    ctx.translate(at.x + ux * b.r * 0.82, at.y + uy * b.r * 0.82);
    ctx.rotate(down);
    ctx.drawImage(shade, -b.r * 1.05, -b.r * 0.34, b.r * 2.1, b.r * 0.68);
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  for (const b of world.bodies) {
    const { canvas, radius } = sprite(b.look, b.size > 1);
    const k = b.r / radius;
    const at = drawnAt(b, blend);
    ctx.save();
    ctx.globalAlpha = b.alpha;
    ctx.translate(at.x, at.y);
    if (b.squash > 0.005) {
      ctx.rotate(down);
      ctx.scale(1 + b.squash * 0.6, 1 - b.squash);
      ctx.rotate(at.angle - down);
    } else {
      ctx.rotate(at.angle);
    }
    ctx.drawImage(canvas, (-canvas.width / 2) * k, (-canvas.height / 2) * k, canvas.width * k, canvas.height * k);
    ctx.restore();
  }

  for (const s of world.sparks) {
    ctx.globalAlpha = Math.max(0, s.life);
    ctx.fillStyle = s.gold ? "#FFC83D" : "#FF6B4A";
    ctx.beginPath();
    ctx.arc(s.x, s.y, 1.2 + 1.8 * s.life, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
