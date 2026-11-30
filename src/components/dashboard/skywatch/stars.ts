// ─── The real night sky, for the sky watch ───────────────────────────────────
// Where every naked-eye star stands at any moment and how it looks through the
// air. The stars are the Yale Bright Star Catalogue (starCatalog.ts), turned by
// the local sidereal time over the watch's latitude. Also here: how much the
// atmosphere dims them low down, their colour from B−V, the faintest star the
// twilight, moonlight and the city's glow still let through, how hard each one
// twinkles, the Milky Way along the galactic plane, and the four bright planets
// from JPL's Keplerian elements. Pure (no React) so it can be unit-tested.

import { FIGURES, STAR_DATA } from "./starCatalog";
import { LATITUDE } from "./sky";

export { FIGURES };

const RAD = Math.PI / 180;
const mod = (n: number, m: number) => ((n % m) + m) % m;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

// ── The catalogue ────────────────────────────────────────────────────────────

export interface Star {
  /** Unit vector toward the star, J2000 equatorial: x toward RA 0h, z toward the north celestial pole. */
  x: number; y: number; z: number;
  mag: number;   // V magnitude (smaller is brighter)
  bv: number;    // B−V colour index (negative blue-white … 2 orange-red)
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** Unpack the catalogue: six base-64 characters a star (see starCatalog.ts). */
export function decodeStars(data: string): Star[] {
  const val = new Int8Array(128);
  for (let i = 0; i < 64; i++) val[B64.charCodeAt(i)] = i;
  const two = (i: number) => (val[data.charCodeAt(i)] << 6) | val[data.charCodeAt(i + 1)];
  const out: Star[] = [];
  for (let i = 0; i + 6 <= data.length; i += 6) {
    const ra = (two(i) / 4096) * 2 * Math.PI;
    const dec = ((two(i + 2) / 4095) * 180 - 90) * RAD;
    const w = two(i + 4);
    out.push({
      x: Math.cos(dec) * Math.cos(ra),
      y: Math.cos(dec) * Math.sin(ra),
      z: Math.sin(dec),
      mag: -1.5 + (w >> 5) * 0.06,
      bv: -0.4 + (w & 31) * 0.08,
    });
  }
  return out;
}

/** Every star to magnitude 5.5, brightest first. */
export const STARS = decodeStars(STAR_DATA);

// ── Turning the sky ──────────────────────────────────────────────────────────

/** Greenwich mean sidereal time at a moment (unix ms), in degrees. */
export function gmstDeg(ms: number) {
  const d = ms / 86_400_000 + 2440587.5 - 2451545.0;   // days since J2000.0
  const T = d / 36525;
  return mod(280.46061837 + 360.98564736629 * d + 0.000387933 * T * T, 360);
}

/** Local sidereal time (degrees) at a longitude (degrees east). */
export const localSiderealDeg = (ms: number, lonDeg: number) => mod(gmstDeg(ms) + lonDeg, 360);

/** The central meridian of the device's time zone at that date, in degrees east. The
 *  watch's sun keeps clock time (noon at 12:00), so the stars use the same meridian. */
export const zoneLongitude = (d: Date) => -d.getTimezoneOffset() / 4;

/** The sky's orientation over the observer at one moment. */
export interface Frame { st: number; ct: number; sp: number; cp: number }

export function skyFrame(lstDeg: number, latDeg = LATITUDE): Frame {
  return { st: Math.sin(lstDeg * RAD), ct: Math.cos(lstDeg * RAD), sp: Math.sin(latDeg * RAD), cp: Math.cos(latDeg * RAD) };
}

/** A direction in the observer's sky: east, north and up components of a unit vector. */
export interface Local { e: number; n: number; u: number }

/** Where an equatorial direction stands in the local sky (writes into `out`, so hot loops don't allocate). */
export function toLocal(x: number, y: number, z: number, f: Frame, out: Local): Local {
  const ch = x * f.ct + y * f.st;    // cos δ · cos H   (H = LST − RA, the hour angle)
  const sh = x * f.st - y * f.ct;    // cos δ · sin H
  out.e = -sh;
  out.n = z * f.cp - ch * f.sp;
  out.u = z * f.sp + ch * f.cp;
  return out;
}

export const altitudeOf = (l: Local) => Math.asin(Math.max(-1, Math.min(1, l.u))) / RAD;

// ── Through the air ──────────────────────────────────────────────────────────

/** Air mass toward an altitude (Kasten & Young 1989): 1 overhead, ~38 at the horizon. */
export const airmass = (altDeg: number) => {
  const h = Math.max(-0.5, altDeg);
  return 1 / (Math.sin(h * RAD) + 0.50572 * Math.pow(h + 6.07995, -1.6364));
};

/** How many magnitudes the atmosphere dims a star at that altitude, compared with overhead. */
export const extinction = (altDeg: number) => 0.25 * (airmass(altDeg) - 1);

// Faintest star visible overhead by the sun's altitude, through twilight into full night.
const TWILIGHT: [number, number][] = [
  [3, -5], [0, -3.2], [-2, -1.2], [-4, 0.5], [-6, 1.8], [-9, 3.2], [-12, 4.4], [-15, 5.2], [-18, 5.8],
];

/** How far into the night it is, 0 (sun up to −4°) … 1 (−14° and below): when the city's
 *  glow and the Milky Way begin to matter, and moonlight takes over from twilight. */
export const nightDepth = (sunAlt: number) => clamp01((-sunAlt - 4) / 10);

/** Moon's lit fraction from its phase (0 new, 0.5 full). */
export const moonLight = (phase: number) => (1 - Math.cos(phase * 2 * Math.PI)) / 2;

/** The limiting magnitude overhead: the faintest star the sky still lets through. Twilight sets it,
 *  and moonlight washes out the faint stars (a full moon by about a magnitude and a half). */
export function limitingMag(sunAlt: number, moonPhase: number) {
  let base = TWILIGHT[TWILIGHT.length - 1][1];
  if (sunAlt >= TWILIGHT[0][0]) base = TWILIGHT[0][1];
  else {
    for (let i = 0; i < TWILIGHT.length - 1; i++) {
      const [a0, m0] = TWILIGHT[i], [a1, m1] = TWILIGHT[i + 1];
      if (sunAlt <= a0 && sunAlt >= a1) { base = m0 + ((sunAlt - a0) / (a1 - a0)) * (m1 - m0); break; }
    }
  }
  const moonUp = clamp01((-sunAlt - 6) / 8);    // in bright twilight the twilight dominates
  return base - 1.5 * Math.pow(moonLight(moonPhase), 1.5) * moonUp;
}

/** How much the city's light dome lowers the limit at an altitude (magnitudes, deep in the night). */
export const cityGlow = (altDeg: number) => 1.4 * Math.exp(-Math.max(0, altDeg) / 10);

/** Scintillation: how strongly a star at that altitude twinkles (a share of its brightness).
 *  It grows with the air the light crosses, so stars low down flicker and the zenith is steady. */
export const scintillation = (altDeg: number) => Math.min(0.75, 0.07 * Math.pow(airmass(altDeg), 1.05));

// ── Colour ───────────────────────────────────────────────────────────────────

/** A star's colour (sRGB 0–255) from B−V: its temperature (Ballesteros 2012) as a blackbody (Helland's fit). */
export function starRgb(bv: number): [number, number, number] {
  const kelvin = 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));
  const t = kelvin / 100;
  const c = (v: number) => Math.round(Math.max(0, Math.min(255, v)));
  const r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592);
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492);
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  return [c(r), c(g), c(b)];
}

/** Mix a colour toward white: the eye sees star colours only faintly, and only in the bright ones. */
export const towardWhite = ([r, g, b]: [number, number, number], k: number): [number, number, number] =>
  [Math.round(r + (255 - r) * k), Math.round(g + (255 - g) * k), Math.round(b + (255 - b) * k)];

// ── The Milky Way ────────────────────────────────────────────────────────────

/** Galactic longitude/latitude (degrees) → J2000 equatorial unit vector (Hipparcos vol. 1, §1.5.3). */
export function galacticToEq(lDeg: number, bDeg: number): [number, number, number] {
  const l = lDeg * RAD, b = bDeg * RAD;
  const gx = Math.cos(b) * Math.cos(l), gy = Math.cos(b) * Math.sin(l), gz = Math.sin(b);
  return [
    -0.0548755604 * gx + 0.4941094279 * gy - 0.867666149 * gz,
    -0.8734370902 * gx - 0.44482963 * gy - 0.1980763734 * gz,
    -0.4838350155 * gx + 0.7469822445 * gy + 0.4559837762 * gz,
  ];
}

/** A soft patch of the Milky Way's light: direction, angular radius (degrees) and strength 0..1. */
export interface Patch { x: number; y: number; z: number; r: number; a: number }

const signedL = (l: number) => mod(l + 180, 360) - 180;
const bump = (l: number, at: number, w: number) => Math.exp(-((signedL(l - at) / w) ** 2));

/** Relative surface brightness along the plane: brightest toward the centre in Sagittarius,
 *  bright through Cygnus and Carina, faint toward the anticentre in Auriga. */
const mwBrightness = (l: number) =>
  0.28 + 0.72 * bump(l, 0, 38) + 0.4 * bump(l, 75, 20) + 0.3 * bump(l, 290, 26) + 0.15 * bump(l, 125, 30);
/** Width (degrees) of the band: the central bulge is thick, the disc thinner. */
const mwWidth = (l: number) => 6 + 7 * bump(l, 0, 26);

function milkyWay() {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const glow: Patch[] = [];
  const rift: Patch[] = [];
  const add = (into: Patch[], l: number, b: number, r: number, a: number) => {
    const [x, y, z] = galacticToEq(l, b);
    into.push({ x, y, z, r, a });
  };
  for (let l = 0; l < 360; l += 2.5) {
    const ll = l + (rnd() - 0.5) * 2;
    const w = mwWidth(ll), lit = mwBrightness(ll);
    const clump = 0.65 + 0.7 * rnd();               // star clouds and gaps along the band
    add(glow, ll, (rnd() - 0.5) * 2, w * (0.85 + 0.3 * rnd()), lit * clump);
    add(glow, ll, w * (0.35 + 0.2 * rnd()), w * 0.6, lit * 0.45 * (0.6 + 0.8 * rnd()));
    add(glow, ll, -w * (0.35 + 0.2 * rnd()), w * 0.6, lit * 0.45 * (0.6 + 0.8 * rnd()));
    // Small knots of light scattered across the band, so it reads as massed stars, not a smooth haze.
    for (let c = 0; c < 2; c++) add(glow, ll + (rnd() - 0.5) * 2.5, (rnd() - 0.5) * w * 0.9, w * (0.18 + 0.2 * rnd()), lit * (0.3 + 0.9 * rnd()));
  }
  // The bright star clouds: Sagittarius, Scutum, Cygnus, Carina, Norma.
  for (const [l, b, r, a] of [[2, -4, 6, 1], [27, -3, 4, 0.8], [75, 1, 5, 0.7], [287, -1, 5, 0.6], [330, -2, 5, 0.55]]) add(glow, l, b, r, a);
  // The Great Rift: dust lanes splitting the band from Cygnus down to Sagittarius,
  // widest through Aquila and thinning out at both ends.
  for (let l = -6; l <= 88; l += 2.5) {
    const ends = Math.min(1, (l + 6) / 14, (88 - l) / 20);
    add(rift, l + (rnd() - 0.5), 1.2 + 1.4 * Math.sin(l * 0.07) + (rnd() - 0.5) * 1.2, 1.6 + 1.4 * bump(l, 25, 22) + 0.6 * rnd(), 0.7 * ends * (0.6 + 0.4 * rnd()));
  }
  return { glow, rift };
}

export const MILKY_WAY = milkyWay();

/** Points along the galactic equator (every `step` degrees of longitude), with how bright and
 *  thick the band is there — for drawing it as a line, as the dial does. */
export const galacticEquator = (step = 5) =>
  Array.from({ length: Math.round(360 / step) }, (_, i) => {
    const l = i * step;
    const [x, y, z] = galacticToEq(l, 0);
    return { l, x, y, z, lit: mwBrightness(l), w: mwWidth(l) };
  });

// ── The planets (JPL "Keplerian Elements for Approximate Positions", Table 1, 1800–2050) ──

// a (au), e, I, L, long. perihelion, long. node (degrees), then each one's rate per century.
const ORBITS: Record<"venus" | "earth" | "mars" | "jupiter" | "saturn", number[]> = {
  venus: [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255,
    0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418],
  earth: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0,
    0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0],
  mars: [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891,
    0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
  jupiter: [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909,
    -0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
  saturn: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448,
    -0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
};

/** Heliocentric position (au) in the J2000 ecliptic, T centuries after J2000. */
function heliocentric(el: number[], T: number): [number, number, number] {
  const [a, e, I, L, peri, node] = el.slice(0, 6).map((v, i) => v + el[i + 6] * T);
  const w = (peri - node) * RAD;
  const M = (mod(L - peri + 180, 360) - 180) * RAD;
  let E = M + e * Math.sin(M);
  for (let k = 0; k < 6; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const xp = a * (Math.cos(E) - e), yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const cw = Math.cos(w), sw = Math.sin(w), cn = Math.cos(node * RAD), sn = Math.sin(node * RAD), ci = Math.cos(I * RAD), si = Math.sin(I * RAD);
  return [
    (cw * cn - sw * sn * ci) * xp + (-sw * cn - cw * sn * ci) * yp,
    (cw * sn + sw * cn * ci) * xp + (-sw * sn + cw * cn * ci) * yp,
    sw * si * xp + cw * si * yp,
  ];
}

export interface Planet extends Star {
  name: string;
  elongation: number;   // degrees from the sun
}

// Visual magnitude from the distances (au) and phase angle i (degrees), and B−V (Meeus ch. 41).
const LOOKS: { name: string; key: "venus" | "mars" | "jupiter" | "saturn"; mag: (rd: number, i: number) => number; bv: number }[] = [
  { name: "Venus", key: "venus", mag: (rd, i) => -4.4 + 5 * Math.log10(rd) + 0.0009 * i + 0.000239 * i * i - 0.00000065 * i ** 3, bv: 0.82 },
  { name: "Mars", key: "mars", mag: (rd, i) => -1.52 + 5 * Math.log10(rd) + 0.016 * i, bv: 1.36 },
  { name: "Jupiter", key: "jupiter", mag: (rd, i) => -9.4 + 5 * Math.log10(rd) + 0.005 * i, bv: 0.83 },
  { name: "Saturn", key: "saturn", mag: (rd) => -8.88 + 5 * Math.log10(rd), bv: 1.04 },
];
const OBLIQUITY = 23.43928 * RAD;

/** The naked-eye planets at a moment: where they are (J2000 equatorial), how bright, and their colour. */
export function planets(ms: number): Planet[] {
  const T = (ms / 86_400_000 + 2440587.5 - 2451545.0) / 36525;
  const earth = heliocentric(ORBITS.earth, T);
  const R = Math.hypot(...earth);
  return LOOKS.map(({ name, key, mag, bv }) => {
    const p = heliocentric(ORBITS[key], T);
    const g = [p[0] - earth[0], p[1] - earth[1], p[2] - earth[2]];
    const r = Math.hypot(...p), delta = Math.hypot(...g);
    const phase = Math.acos(Math.max(-1, Math.min(1, (r * r + delta * delta - R * R) / (2 * r * delta)))) / RAD;
    const toSun = Math.acos(Math.max(-1, Math.min(1, -(g[0] * earth[0] + g[1] * earth[1] + g[2] * earth[2]) / (delta * R)))) / RAD;
    // Ecliptic → equatorial.
    const x = g[0] / delta;
    const y = (Math.cos(OBLIQUITY) * g[1] - Math.sin(OBLIQUITY) * g[2]) / delta;
    const z = (Math.sin(OBLIQUITY) * g[1] + Math.cos(OBLIQUITY) * g[2]) / delta;
    return { name, x, y, z, mag: mag(r * delta, phase), bv, elongation: toSun };
  });
}

// ── Projections ──────────────────────────────────────────────────────────────

/** The card's view: looking south over the skyline, east on the left and west on the right, as the
 *  sun crosses it. Stereographic (centred on the south point of the horizon), so constellations keep
 *  their shapes across the wide view and the horizon stays a straight line at y = 0. Plane units: the
 *  zenith is at y = 2. Null for directions too far behind the viewer to land anywhere near the card. */
export function cardPlane(l: Local): { x: number; y: number } | null {
  const d = 1 - l.n;            // 1 + (component toward the south)
  if (d < 0.08) return null;
  return { x: (-2 * l.e) / d, y: (2 * l.u) / d };
}

/** The dial's all-sky view, looking straight up: zenith at the centre, horizon at radius R,
 *  north at the top and east on the left (as `atmosphere` places the sun). */
export function dialPoint(l: Local, cx: number, cy: number, R: number): [number, number] {
  const alt = Math.asin(Math.max(-1, Math.min(1, l.u)));
  const r = (1 - alt / (Math.PI / 2)) * R;
  const h = Math.hypot(l.e, l.n) || 1;
  return [cx - (l.e / h) * r, cy - (l.n / h) * r];
}
