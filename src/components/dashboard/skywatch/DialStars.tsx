import { Fragment, memo, useEffect, useId, useMemo, useState } from "react";
import { LUME } from "./sky";
import {
  FIGURES, STARS, altitudeOf, dialPoint, extinction, galacticEquator, galacticToEq, planets, skyFrame,
  starRgb, toLocal, towardWhite, type Local, type Star,
} from "./stars";

// ─── The dial's star chart ────────────────────────────────────────────────────
// The real sky overhead, as an all-sky view: zenith in the middle, horizon at
// the rim, north at the top and east on the left, the same view the dial's sun
// and clouds use. Every star is in its true place for the moment shown, and the
// sky turns about the celestial pole (Polaris, up near the top) as the hours
// pass, with the bright planets among the stars. Each star has its own
// brightness and colour. They come out brightest-first at dusk, dim toward the
// rim where the air is thickest, and twinkle harder there. Faint stick figures
// mark the famous constellations, and the Milky Way and its dark rift appear
// when the sky is dark.

const C = 60;      // dial centre
const R = 53;      // the horizon: the dial's radius

const hash = (i: number, j: number) => {
  const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const r1 = (v: number) => Math.round(v * 100) / 100;
const hex = ([r, g, b]: [number, number, number]) => `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
const colours = new Map<number, string>();
/** A star's colour as the eye sees it: its true tint, softened toward white. */
const colourOf = (bv: number) => {
  const k = Math.round(bv * 20);
  let c = colours.get(k);
  if (!c) { c = hex(towardWhite(starRgb(k / 20), 0.4)); colours.set(k, c); }
  return c;
};

interface Dot { key: number; x: number; y: number; r: number; o: number; color: string; halo: number; twinkle?: string }
type Pt = { x: number; y: number; up: boolean };

/** A polyline through the points that are up, broken wherever the line dips out of sight. */
const pathThrough = (pts: Pt[], closed = false) => {
  let d = "", pen = false;
  for (const p of pts) {
    if (!p.up) { pen = false; continue; }
    d += `${pen ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    pen = true;
  }
  return closed ? `${d}Z` : d;
};

/** Everything the chart draws, for one orientation of the sky. */
function chart(lst: number, lim: number, lume: boolean, halfHour: number) {
  const f = skyFrame(lst);
  const L: Local = { e: 0, n: 0, u: 0 };
  const at = (x: number, y: number, z: number, low = -0.5): Pt => {
    toLocal(x, y, z, f, L);
    const [px, py] = dialPoint(L, C, C, R);
    return { x: px, y: py, up: L.u > low };
  };

  // Stars and planets: size and opacity by how far above the night's limit they shine.
  const dots: Dot[] = [];
  const add = (s: Star, key: number, planet: boolean) => {
    toLocal(s.x, s.y, s.z, f, L);
    if (L.u <= 0) return;
    const alt = altitudeOf(L);
    const above = lim - (s.mag + extinction(alt));
    if (above <= 0) return;
    const [x, y] = dialPoint(L, C, C, R);
    const twinkles = !lume && !planet && above > 2.2;
    dots.push({
      key,
      x: r1(x), y: r1(y),
      r: r1(Math.min(1.4, 0.3 + 0.14 * above) * (planet ? 1.15 : 1)),
      o: r1(Math.min(1, 0.3 + 0.7 * Math.pow(Math.min(1, above / 1), 0.7))),
      color: lume ? LUME : colourOf(s.bv),
      halo: lume ? 0 : r1(0.14 * Math.max(0, Math.min(1, (above - 2.5) / 2.5))),
      // A restless, uneven flicker; harder low down, where the light crosses the most air.
      twinkle: twinkles
        ? `${alt < 30 ? "sko-twk-low" : "sko-twk"} ${(0.9 + 1.3 * hash(key, 1)).toFixed(2)}s linear ${(-3 * hash(key, 2)).toFixed(2)}s infinite`
        : undefined,
    });
  };
  for (let i = 0; i < STARS.length; i++) {
    if (STARS[i].mag > lim) break;   // brightest first: nothing fainter can show
    add(STARS[i], i, false);
  }
  if (!lume) planets(halfHour * 1_800_000).forEach((p, i) => add(p, 9000 + i, true));

  // Constellation stick figures, for any part that's above the horizon.
  const seen = new Map<number, Pt>();
  const star = (i: number) => {
    let p = seen.get(i);
    if (!p) { const s = STARS[i]; p = at(s.x, s.y, s.z, -0.34); seen.set(i, p); }
    return p;
  };
  const risen = (p: Pt) => (p.x - C) ** 2 + (p.y - C) ** 2 <= R * R;   // inside the rim: above the horizon
  const lines: [number, number, number, number][] = [];
  for (const fig of FIGURES) {
    for (let j = 0; j < fig.lines.length; j += 2) {
      const a = star(fig.lines[j]), b = star(fig.lines[j + 1]);
      // Skip a line with an end far below the horizon, or with neither end risen yet.
      if (!a.up || !b.up || (!risen(a) && !risen(b))) continue;
      lines.push([r1(a.x), r1(a.y), r1(b.x), r1(b.y)]);
    }
  }

  // The Milky Way along the galactic equator, its bulge toward Sagittarius, and the Great Rift.
  let band = "", bulge = "", rift = "";
  if (!lume) {
    const eq = galacticEquator(5).map((p) => ({ ...at(p.x, p.y, p.z), l: p.l }));
    const gap = eq.findIndex((p) => !p.up);
    band = gap < 0 ? pathThrough(eq, true) : pathThrough([...eq.slice(gap), ...eq.slice(0, gap)]);
    bulge = pathThrough([...eq.filter((p) => p.l >= 320), ...eq.filter((p) => p.l <= 40)]);
    rift = pathThrough(Array.from({ length: 17 }, (_, i) => at(...galacticToEq(i * 5, 2))));
  }

  // The figures firm up only as their stars come out.
  return { dots, lines, band, bulge, rift, lineOpacity: r1(0.15 + 0.85 * Math.max(0, Math.min(1, (lim - 1.5) / 2.3))) };
}

export const DialStars = memo(function DialStars({ lst, lim, lume, halfHour, milkyWay }: {
  lst: number;        // local sidereal time, degrees (rounded by the caller, so this redraws only as the sky moves)
  lim: number;        // faintest magnitude shown
  lume: boolean;      // glow-in-the-dark dial: just the bright stars, painted in lume
  halfHour: number;   // the moment shown, in half hours since 1970 (the planets move slowly)
  milkyWay: number;   // 0..1, how strongly the Milky Way shows
}) {
  const uid = useId().replace(/:/g, "");
  const sky = useMemo(() => chart(lst, lim, lume, halfHour), [lst, lim, lume, halfHour]);
  return (
    <g>
      <defs>
        {/* The band, blurred, then mottled into star clouds by noise */}
        <filter id={`dmw-${uid}`} filterUnits="userSpaceOnUse" x={-10} y={-10} width={140} height={140} colorInterpolationFilters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation={2.2} result="soft" />
          <feTurbulence type="fractalNoise" baseFrequency="0.12" numOctaves={3} seed={4} result="noise" />
          <feColorMatrix in="noise" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  2 0 0 0 -0.55" result="clumps" />
          <feComposite in="soft" in2="clumps" operator="arithmetic" k1={1} k2={0.4} k3={0} k4={0} />
        </filter>
        <filter id={`drift-${uid}`} filterUnits="userSpaceOnUse" x={-10} y={-10} width={140} height={140}>
          <feGaussianBlur stdDeviation={0.9} />
        </filter>
      </defs>

      {milkyWay > 0.01 && sky.band && (
        <g opacity={milkyWay}>
          <g filter={`url(#dmw-${uid})`} fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d={sky.band} stroke="#DCE4FF" strokeOpacity={0.5} strokeWidth={8} />
            {sky.bulge && <path d={sky.bulge} stroke="#FFF1DE" strokeOpacity={0.45} strokeWidth={12} />}
          </g>
          {sky.rift && (
            <path d={sky.rift} fill="none" stroke="#000" strokeOpacity={0.5} strokeWidth={2.2} strokeLinecap="round"
              filter={`url(#drift-${uid})`} />
          )}
        </g>
      )}

      <g opacity={sky.lineOpacity} stroke={lume ? LUME : "#fff"} strokeOpacity={0.16} strokeWidth={0.3}>
        {sky.lines.map(([x1, y1, x2, y2], i) => <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} />)}
      </g>

      {sky.dots.map((d) => (
        <Fragment key={d.key}>
          {d.halo > 0 && <circle cx={d.x} cy={d.y} r={r1(d.r * 2.4)} fill={d.color} fillOpacity={d.halo} />}
          {/* Brightness is the fill; the twinkle animates opacity on top of it */}
          <circle cx={d.x} cy={d.y} r={d.r} fill={d.color} fillOpacity={d.o}
            className={d.twinkle ? "sko-anim" : undefined} style={d.twinkle ? { animation: d.twinkle } : undefined} />
        </Fragment>
      ))}
    </g>
  );
});

/** Now and then, at random, a meteor streaks across the dial: never twice in the same place. */
export function DialMeteors({ on }: { on: boolean }) {
  const uid = useId().replace(/:/g, "");
  const [m, setM] = useState<{ key: number; x: number; y: number; angle: number; len: number; dur: number } | null>(null);
  useEffect(() => {
    if (!on || (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false)) return;
    let id = 0;
    const next = (wait: number) => {
      id = window.setTimeout(() => {
        setM({
          key: Date.now(),
          x: 22 + Math.random() * 76, y: 18 + Math.random() * 64,
          angle: 20 + Math.random() * 140,              // mostly falling, either way
          len: 7 + Math.random() * 9,
          dur: 0.45 + Math.random() * 0.5,
        });
        next(4000 - Math.log(1 - Math.random()) * 9000);   // ~13 s apart on average, at random
      }, wait);
    };
    next(2000 + Math.random() * 6000);
    return () => { window.clearTimeout(id); setM(null); };
  }, [on]);
  if (!on || !m) return null;
  return (
    <g key={m.key} transform={`translate(${m.x.toFixed(1)} ${m.y.toFixed(1)}) rotate(${m.angle.toFixed(0)})`}>
      <defs>
        <linearGradient id={`met-${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#fff" stopOpacity={0} />
          <stop offset="100%" stopColor="#fff" stopOpacity={1} />
        </linearGradient>
      </defs>
      {/* A tapering streak, its bright head leading */}
      <polygon points={`${(-m.len).toFixed(1)},0 0,-0.32 0.4,0 0,0.32`} fill={`url(#met-${uid})`}
        className="sko-anim" style={{ animation: `sko-meteor ${m.dur.toFixed(2)}s ease-in forwards`, opacity: 0 }} />
    </g>
  );
}
