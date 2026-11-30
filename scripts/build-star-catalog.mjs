// Builds src/components/dashboard/skywatch/starCatalog.ts — the real stars the
// sky watch draws — from the Yale Bright Star Catalogue, 5th revised edition
// (Hoffleit & Warren 1991; NASA ADC / CDS catalogue V/50). Public domain data.
//
//   curl -O http://tdc-www.harvard.edu/catalogs/bsc5.dat.gz && gunzip bsc5.dat.gz
//   node scripts/build-star-catalog.mjs path/to/bsc5.dat
//
// Keeps every star down to V = LIMIT, merges close doubles into one point of
// light (the eye can't split them at the card's scale), sorts brightest first,
// and packs each star into six base-64 characters. Also resolves the dial's
// constellation stick figures from Bayer names to indices into that list.

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const LIMIT = 5.5;          // faintest V magnitude kept
const MERGE_DEG = 0.06;     // doubles closer than this become one star
const OUT = fileURLToPath(new URL("../src/components/dashboard/skywatch/starCatalog.ts", import.meta.url));
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const RAD = Math.PI / 180;

// Stick figures drawn on the dial: "Greek[digit][.Con]" pairs joined by "-".
// A Bayer letter without a digit picks the brightest star of that letter.
const FIGURES = [
  ["Orion", "Ori", "Alp-Gam Alp-Zet Gam-Del Del-Eps Eps-Zet Zet-Kap Del-Bet Alp-Lam Gam-Lam"],
  ["Ursa Major", "UMa", "Alp-Bet Bet-Gam Gam-Del Del-Alp Del-Eps Eps-Zet Zet-Eta"],
  ["Ursa Minor", "UMi", "Alp-Del Del-Eps Eps-Zet Zet-Bet Bet-Gam Gam-Eta Eta-Zet"],
  ["Cassiopeia", "Cas", "Bet-Alp Alp-Gam Gam-Del Del-Eps"],
  ["Cygnus", "Cyg", "Alp-Gam Gam-Eta Eta-Bet Del-Gam Gam-Eps Eps-Zet"],
  ["Lyra", "Lyr", "Alp-Zet Zet-Bet Bet-Gam Gam-Del Del-Zet"],
  ["Aquila", "Aql", "Gam-Alp Alp-Bet"],
  ["Scorpius", "Sco", "Bet-Del Del-Pi Del-Sig Sig-Alp Alp-Tau Tau-Eps Eps-Mu1 Mu1-Zet2 Zet2-Eta Eta-The The-Iot1 Iot1-Kap Kap-Lam Lam-Ups"],
  ["Sagittarius", "Sgr", "Gam-Del Gam-Eps Del-Eps Del-Phi Phi-Zet Zet-Eps Del-Lam Lam-Phi Phi-Sig Sig-Tau Tau-Zet"],
  ["Leo", "Leo", "Alp-Eta Eta-Gam Gam-Zet Zet-Mu Mu-Eps Gam-Del Del-Bet Bet-The The-Alp"],
  ["Taurus", "Tau", "Gam-Del Del-Eps Eps-Bet Gam-The The-Alp Alp-Zet"],
  ["Canis Major", "CMa", "Bet-Alp Alp-Del Del-Eps Del-Eta"],
  ["Pegasus", "Peg", "Alp-Bet Bet-Alp.And Alp.And-Gam Gam-Alp Alp-Zet Zet-The The-Eps"],
  ["Andromeda", "And", "Alp-Del Del-Bet Bet-Gam"],
  ["Crux", "Cru", "Alp-Gam Bet-Del"],
];

// ICRS/J2000 equatorial → galactic rotation (Hipparcos, vol. 1, §1.5.3).
// Not used in the output: it checks the matrix stars.ts uses against the catalogue's own l, b.
const EQ_TO_GAL = [
  [-0.0548755604, -0.8734370902, -0.4838350155],
  [+0.4941094279, -0.4448296300, +0.7469822445],
  [-0.8676661490, -0.1980763734, +0.4559837762],
];

const path = process.argv[2];
if (!path) {
  console.error("usage: node scripts/build-star-catalog.mjs path/to/bsc5.dat");
  process.exit(1);
}

// ── Parse (byte positions from the catalogue's ReadMe, 1-based there) ────────
const field = (line, from, to) => line.slice(from - 1, to);
const raw = [];
let galErr = 0;
for (const line of readFileSync(path, "latin1").split(/\r?\n/)) {
  if (line.length < 114) continue;
  const rah = field(line, 76, 77), v = field(line, 103, 107);
  if (!rah.trim() || !v.trim()) continue;   // novae and other removed entries are blank
  const ra = (+rah + +field(line, 78, 79) / 60 + +field(line, 80, 83) / 3600) * 15;
  const dec = (field(line, 84, 84) === "-" ? -1 : 1) * (+field(line, 85, 86) + +field(line, 87, 88) / 60 + +field(line, 89, 90) / 3600);
  const bvText = field(line, 110, 114).trim();
  const name = field(line, 5, 14);
  const star = {
    hr: +field(line, 1, 4),
    name: name.trim(),
    greek: name.slice(3, 6).trim(),
    sup: name.slice(6, 7).trim(),
    con: name.slice(7, 10).trim(),
    ra, dec,
    v: +v,
    bv: bvText ? +bvText : 0.5,
  };
  raw.push(star);

  // Sanity check of the galactic rotation, against the catalogue's own galactic coordinates.
  const x = Math.cos(dec * RAD) * Math.cos(ra * RAD), y = Math.cos(dec * RAD) * Math.sin(ra * RAD), z = Math.sin(dec * RAD);
  const g = EQ_TO_GAL.map((r) => r[0] * x + r[1] * y + r[2] * z);
  const l = +field(line, 91, 96), b = +field(line, 97, 102);
  const want = [Math.cos(b * RAD) * Math.cos(l * RAD), Math.cos(b * RAD) * Math.sin(l * RAD), Math.sin(b * RAD)];
  const sep = Math.acos(Math.min(1, g[0] * want[0] + g[1] * want[1] + g[2] * want[2])) / RAD;
  galErr = Math.max(galErr, sep);
}

// ── Keep the naked-eye stars; merge close doubles into one point of light ───
const kept = raw.filter((s) => s.v <= LIMIT + 1.5);   // faint companions can still add to a pair
const vec = (s) => [Math.cos(s.dec * RAD) * Math.cos(s.ra * RAD), Math.cos(s.dec * RAD) * Math.sin(s.ra * RAD), Math.sin(s.dec * RAD)];
const cosMerge = Math.cos(MERGE_DEG * RAD);
kept.sort((a, b) => a.v - b.v);
const groups = [];          // brightest member first
const groupOf = new Map();  // raw star → group
for (const s of kept) {
  const p = vec(s);
  let home = null;
  for (const g of groups) {
    const q = g.p;
    if (p[0] * q[0] + p[1] * q[1] + p[2] * q[2] >= cosMerge) { home = g; break; }
  }
  if (home) { home.members.push(s); home.flux += 10 ** (-0.4 * s.v); }
  else { home = { p, members: [s], flux: 10 ** (-0.4 * s.v) }; groups.push(home); }
  groupOf.set(s, home);
}
const stars = groups
  .map((g) => ({ ...g.members[0], v: -2.5 * Math.log10(g.flux), group: g, merged: g.members.length }))
  .filter((s) => s.v <= LIMIT)
  .sort((a, b) => a.v - b.v);
const indexOfGroup = new Map(stars.map((s, i) => [s.group, i]));

// ── Encode: RA (12 bits) · Dec (12 bits) · V (7 bits) | B−V (5 bits) ─────────
const V0 = -1.5, VSTEP = 0.06, BV0 = -0.4, BVSTEP = 0.08;
const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v)));
const two = (n) => B64[(n >> 6) & 63] + B64[n & 63];
let packed = "";
for (const s of stars) {
  const ra = clampInt((s.ra / 360) * 4096, 0, 4096) % 4096;
  const dec = clampInt(((s.dec + 90) / 180) * 4095, 0, 4095);
  const v = clampInt((s.v - V0) / VSTEP, 0, 127);
  const bv = clampInt((s.bv - BV0) / BVSTEP, 0, 31);
  packed += two(ra) + two(dec) + two((v << 5) | bv);
}

// ── Stick figures → index pairs ──────────────────────────────────────────────
function find(token, con) {
  const m = /^([A-Z][a-z]{1,2})(\d?)(?:\.([A-Za-z]{3}))?$/.exec(token);
  if (!m) throw new Error(`Bad star token "${token}"`);
  const [, greek, sup, other] = m;
  const want = other ?? con;
  const hits = raw.filter((s) => s.greek === greek && s.con === want && (!sup || s.sup === sup));
  if (!hits.length) throw new Error(`No star ${greek}${sup} ${want}`);
  hits.sort((a, b) => a.v - b.v);
  const g = groupOf.get(hits[0]);
  const i = g ? indexOfGroup.get(g) : undefined;
  if (i === undefined) throw new Error(`${greek}${sup} ${want} (V ${hits[0].v}) is fainter than the catalogue limit`);
  return i;
}
const figures = FIGURES.map(([name, con, spec]) => ({
  name,
  lines: spec.split(" ").flatMap((pair) => pair.split("-").map((t) => find(t, con))),
}));

// ── Report, then write ───────────────────────────────────────────────────────
console.log(`${stars.length} stars to V ${LIMIT} (${kept.length} raw entries considered, ${stars.filter((s) => s.merged > 1).length} merged doubles)`);
console.log(`galactic rotation check: max error ${(galErr * 60).toFixed(2)} arcmin`);
for (const f of figures) {
  const names = [...new Set(f.lines)].map((i) => `${stars[i].name}(${stars[i].v.toFixed(2)})`);
  console.log(`  ${f.name}: ${names.join(", ")}`);
}

const rows = packed.match(/.{1,96}/g).map((r) => `  "${r}"`).join(" +\n");
const ts = `// GENERATED by scripts/build-star-catalog.mjs — do not edit by hand.
// The real stars of the sky watch, from the Yale Bright Star Catalogue, 5th revised
// edition (Hoffleit & Warren 1991; NASA ADC / CDS catalogue V/50).
// Every star down to V ${LIMIT}, close doubles merged, brightest first, J2000 positions.
// Each star is six base-64 characters: RA (12 bits, 0–360°), Dec (12 bits, −90…+90°),
// then V (7 bits: ${V0} + n × ${VSTEP}) and B−V colour (5 bits: ${BV0} + n × ${BVSTEP}).
// Decoded by \`decodeStars\` in stars.ts.

export const STAR_COUNT = ${stars.length};

export const STAR_DATA =
${rows};

/** Constellation stick figures for the dial: each pair of indices into the decoded stars is one line. */
export const FIGURES: { name: string; lines: number[] }[] = [
${figures.map((f) => `  { name: ${JSON.stringify(f.name)}, lines: [${f.lines.join(", ")}] },`).join("\n")}
];
`;
writeFileSync(OUT, ts);
console.log(`wrote ${OUT}`);
