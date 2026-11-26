import { memo, useId } from "react";
import { AURORA_CURTAINS, CARD_STARS, CITY_LIGHTS, CLOUDS, celestial, mixHex, type Sky } from "./sky";
import type { SkyWeather } from "./weather";

// ─── The card's own sky ───────────────────────────────────────────────────────
// A small diorama behind the watch: the time-of-day sky, the sun (or moon)
// glowing as it crosses the card on its arc, drifting clouds by day, stars and
// shooting stars by night, and a skyline whose windows light up after dark.
// With a weather city set it also carries the real weather: an overcast wash,
// a darker storm sky, greyer clouds and fog. The rain, snow and lightning
// themselves are drawn over this by WeatherCanvas.
// Once every habit is done, the aurora the dial shows hangs over the card too.
// Layers shift slightly with the pointer for depth.

// Each curtain's colours (top → hem, in the dial aurora's violet, green and cyan),
// how soft it is, and how it sways; the back one is fainter and more violet.
const CURTAIN_LOOK = [
  {
    stops: [[0, "#A855F7", 0], [0.5, "#A855F7", 0.35], [0.88, "#34D399", 0.6], [1, "#22D3EE", 0]],
    blur: 4,
    sway: "sko-card-aurora 13s ease-in-out -5s infinite reverse",
  },
  {
    stops: [[0, "#A855F7", 0], [0.4, "#A855F7", 0.28], [0.75, "#34D399", 0.7], [0.95, "#6EE7B7", 0.95], [1, "#22D3EE", 0]],
    blur: 2.5,
    sway: "sko-card-aurora 9s ease-in-out infinite",
  },
] as const;

/** The aurora's curtains, rising into place when it appears. Takes no props, so the
 *  card's tick every second never redraws its rays. */
const Aurora = memo(function Aurora() {
  const uid = useId().replace(/:/g, "");
  return (
    <div className="sko-anim absolute inset-0"
      style={{ transformOrigin: "50% 0%", animation: "sko-aurora-rise 2.6s cubic-bezier(0.2,0.8,0.2,1) both" }}>
      {/* The sky glowing green beneath the curtains */}
      <div className="sko-anim absolute inset-0"
        style={{ background: "radial-gradient(60% 42% at 50% 70%, #34D3992e, transparent 70%)", animation: "sko-breathe 7s ease-in-out infinite" }} />
      {AURORA_CURTAINS.map((rays, c) => {
        const look = CURTAIN_LOOK[c];
        return (
          <div key={c} className="sko-anim absolute inset-0"
            style={{ filter: `blur(${look.blur}px)`, transformOrigin: "50% 0%", animation: look.sway }}>
            <svg className="h-full w-full" viewBox="0 0 200 100" preserveAspectRatio="none">
              <defs>
                <linearGradient id={`aur${c}-${uid}`} x1="0" y1="0" x2="0" y2="1">
                  {look.stops.map(([at, color, a]) => <stop key={at} offset={at} stopColor={color} stopOpacity={a} />)}
                </linearGradient>
              </defs>
              <g fill={`url(#aur${c}-${uid})`}>
                {rays.map((r, i) => <rect key={i} x={r.x} y={r.top} width={r.w} height={r.hem - r.top} fillOpacity={r.o} />)}
              </g>
            </svg>
          </div>
        );
      })}
    </div>
  );
});

export function CardSky({ sky, minute, par, weather, aurora }: {
  sky: Sky;
  minute: number;
  par: { x: number; y: number };
  weather: SkyWeather | null;
  aurora: boolean;           // every habit done today
}) {
  const c = celestial(minute);
  const left = 6 + c.p * 88;                        // % across the card
  const top = 80 - Math.sin(Math.PI * c.p) * 64;    // % down the card (an arc)
  const glowColor = c.isSun ? sky.sun : "#E0E7FF";
  const cover = weather?.cloud ?? 0;
  const night = sky.stars;
  const glowAmt = (c.isSun ? sky.glow : 0.45) * (1 - 0.7 * cover);
  const clouds = weather ? Math.max(sky.clouds, cover) * (0.9 - 0.5 * night) : sky.clouds * 0.9;
  const cloudTint = weather ? mixHex("#FFFFFF", "#3A4252", Math.max(night, (weather.rain + (weather.storm ? 0.4 : 0)) * 0.6)) : null;
  const gloom = weather ? Math.min(0.75, cover * cover * 0.45 + weather.rain * 0.25 + (weather.storm ? 0.2 : 0)) : 0;
  const ceiling = weather ? Math.min(1, weather.rain * 0.7 + (weather.storm ? 0.5 : 0)) : 0;   // heavy cloud base overhead
  const shift = (d: number) => ({
    transform: `translate(${par.x * d}px, ${par.y * d * 0.5}px)`,
    transition: "transform 400ms ease-out",
  });

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <div className="absolute inset-0 transition-[background] duration-1000" style={{ background: sky.cardBg }} />

      {/* Sun / moon glow on its arc across the card */}
      <div
        className="absolute h-48 w-48 -translate-x-1/2 -translate-y-1/2 rounded-full transition-[left,top,opacity] duration-1000"
        style={{
          left: `${left}%`, top: `${top}%`, opacity: glowAmt * 0.75,
          background: `radial-gradient(circle, ${glowColor}66 0%, ${glowColor}22 35%, transparent 70%)`,
        }}
      />

      {/* Stars */}
      <div className="absolute inset-0" style={{ ...shift(-3), opacity: sky.stars * (1 - 0.85 * cover) }}>
        {CARD_STARS.map((s, i) => (
          <span key={i} className="sko-anim absolute rounded-full bg-white"
            style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.s, height: s.s, animation: `sko-twinkle 2.6s ease-in-out ${s.d}s infinite` }} />
        ))}
      </div>
      {sky.dark && cover < 0.6 && (
        <span className="sko-anim absolute right-[12%] top-[10%] h-px w-16"
          style={{ background: "linear-gradient(90deg, #fff, transparent)", animation: "sko-card-shoot 11s ease-out 4s infinite" }} />
      )}

      {/* Overcast wash */}
      {gloom > 0.01 && (
        <div className="absolute inset-0 transition-opacity duration-1000"
          style={{ background: mixHex("#6E7887", "#0A0E16", night), opacity: gloom * 0.6 }} />
      )}

      {/* Clouds, tinted by the light of the hour (and greyed by the weather) */}
      <div className="absolute inset-0" style={{ ...shift(-6), opacity: clouds }}>
        {CLOUDS.map((cl, i) => (
          <span key={i} className="sko-anim absolute inset-x-0" style={{ top: cl.top, animation: `sko-cloud ${cl.dur}s linear ${cl.delay}s infinite` }}>
            <span className="absolute left-1/2 rounded-full blur-xl"
              style={{ width: cl.w, height: cl.h, background: cloudTint ?? `color-mix(in srgb, ${sky.light} 30%, white)`, opacity: 0.45 }} />
          </span>
        ))}
      </div>

      {/* Rain and storms: a dark, heavy cloud base overhead */}
      {ceiling > 0.01 && (
        <div className="absolute inset-0 transition-opacity duration-1000"
          style={{ background: "linear-gradient(180deg, rgba(8,11,18,0.6) 0%, rgba(8,11,18,0.25) 40%, transparent 70%)", opacity: ceiling }} />
      )}

      {/* Fog */}
      {weather && weather.fog > 0 && (
        <div className="absolute inset-0" style={{ background: mixHex("#D5DBE3", "#2A3140", night), opacity: weather.fog * 0.3 }} />
      )}

      {/* Aurora over the skyline, as on the dial: brightest at night, paler by day.
          Wider than the card so its sway never shows an edge. */}
      {aurora && (
        <div className="absolute -inset-x-[10%] top-0 h-[74%]"
          style={{ ...shift(-3), opacity: 0.65 + 0.35 * night, transition: "transform 400ms ease-out, opacity 1s ease" }}>
          <Aurora />
        </div>
      )}

      {/* Skyline */}
      <svg className="absolute -left-[5%] bottom-0 h-14 w-[110%]" viewBox="0 0 220 40" preserveAspectRatio="none">
        <path d="M0 26 C 30 14, 55 22, 80 18 S 130 8, 160 16 S 200 22, 220 14 L 220 40 L 0 40 Z"
          fill={sky.deep} fillOpacity={0.35} style={shift(-3)} />
        <g style={shift(-7)}>
          <path d="M0 32 C 25 24, 50 30, 75 27 S 120 20, 150 26 S 195 32, 220 26 L 220 40 L 0 40 Z"
            fill="hsl(var(--card))" fillOpacity={0.55} />
          {/* Windows light up after dark (the group fades; each window twinkles inside it) */}
          <g opacity={sky.stars * 0.9}>
            {CITY_LIGHTS.map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r={0.55} fill="#FDE68A"
                className="sko-anim" style={{ animation: `sko-twinkle ${2 + (i % 4) * 0.7}s ease-in-out ${i * 0.3}s infinite` }} />
            ))}
          </g>
        </g>
      </svg>
    </div>
  );
}
