// Canyon Mail Run — the red-rock world: a turquoise river winding through a
// sunset canyon, layered mesas, an oasis town, a suspension bridge, a
// waterfall, hot-air balloons and a dirt runway on the plateau.
// Everything is procedural and deterministic: the same seed of maths gives
// the same canyon on every machine, with no assets and no network.

export const WORLD = {
  name: "Canyon Mail Run",
  riverLevel: 4,
  plateau: 238,
  runway: { x: 980, z0: -1650, z1: -760, halfWidth: 34, y: 288, heading: 0 },
  town: { x: 640, z: 4380, radius: 330, y: 252 },
  bridge: { z: 3050, deckY: 238 },
  waterfall: { z: 5180 },
  dropTarget: { x: 640, z: 4380, radius: 120 },
  photoLandmark: { z: 5180, range: 900 },
};

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function smoothstep(a, b, v) {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// Deterministic value noise from integer lattice hashing.
function lattice(ix, iz) {
  let n = (ix * 374761393 + iz * 668265263) | 0;
  n = (n ^ (n >> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}
export function valueNoise(x, z, scale) {
  const gx = x / scale, gz = z / scale;
  const ix = Math.floor(gx), iz = Math.floor(gz);
  const fx = gx - ix, fz = gz - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = lattice(ix, iz), b = lattice(ix + 1, iz);
  const c = lattice(ix, iz + 1), d = lattice(ix + 1, iz + 1);
  return lerp(lerp(a, b, sx), lerp(c, d, sx), sz);
}
export function fbm(x, z) {
  return valueNoise(x, z, 900) * 0.55
    + valueNoise(x + 5000, z - 3000, 420) * 0.3
    + valueNoise(x - 9000, z + 7000, 190) * 0.15;
}

// The river's centre line: a lazy S-curve running north through the canyon.
export function riverX(z) {
  return 270 * Math.sin(z * 0.00085) + 130 * Math.sin(z * 0.0021 + 1.7);
}
export function riverDistance(x, z) { return Math.abs(x - riverX(z)); }

// Terraced mesa height: broad steps so the plateau reads as layered rock.
function mesaHeight(x, z) {
  const broad = fbm(x, z);
  const steps = Math.floor(broad * 5) / 5;
  const blend = smoothstep(0.72, 0.98, (broad * 5) % 1);
  const terraced = lerp(steps, steps + 0.2, blend);
  return WORLD.plateau + terraced * 128 + valueNoise(x, z, 260) * 26;
}

function flattenToward(h, targetY, amount) { return lerp(h, targetY, amount); }

// Ground height everywhere: canyon walls fall to the river, the plateau is
// terraced mesa, and the runway strip and oasis town sit on level pads.
export function groundHeight(x, z) {
  const d = riverDistance(x, z);
  const wall = smoothstep(95, 920, d);
  let h = lerp(WORLD.riverLevel + 3, mesaHeight(x, z), Math.pow(wall, 1.25));
  // Benches on the canyon wall, like real sedimentary ledges.
  if (wall > 0.04 && wall < 0.96) {
    const bench = Math.sin(h * 0.055 + valueNoise(x, z, 300) * 2.2) * 7;
    h += bench * Math.sin(wall * Math.PI);
  }
  // Oasis town pad.
  const td = Math.hypot(x - WORLD.town.x, z - WORLD.town.z);
  h = flattenToward(h, WORLD.town.y, smoothstep(WORLD.town.radius, WORLD.town.radius * 0.45, td) * 0.96);
  // Runway pad on the plateau.
  const r = WORLD.runway;
  const rdx = Math.abs(x - r.x);
  const rdz = z < r.z0 ? r.z0 - z : z > r.z1 ? z - r.z1 : 0;
  const rd = Math.hypot(Math.max(0, rdx - 90), rdz);
  h = flattenToward(h, r.y, smoothstep(420, 60, rd) * 0.98);
  return h;
}

export function isOnRunway(x, z) {
  const r = WORLD.runway;
  return Math.abs(x - r.x) <= r.halfWidth && z >= r.z0 && z <= r.z1;
}

// Strata palette: deep rust at the river, cream caps on the mesa tops.
const STRATA = [
  [0, [122, 66, 44]], [26, [146, 72, 42]], [70, [168, 82, 46]],
  [120, [188, 96, 52]], [175, [205, 116, 62]], [235, [221, 142, 80]],
  [310, [233, 172, 106]], [400, [242, 201, 143]], [520, [248, 220, 172]],
];
export function strataColor(h, slope, seed) {
  let i = 0;
  while (i < STRATA.length - 2 && h > STRATA[i + 1][0]) i++;
  const [h0, c0] = STRATA[i], [h1, c1] = STRATA[i + 1];
  const t = clamp((h - h0) / Math.max(1, h1 - h0), 0, 1);
  const band = 0.885 + 0.19 * (0.5 + 0.5 * Math.sin(h * 0.10 + seed * 1.6));
  const shade = clamp(1.03 - slope * 0.07, 0.92, 1.06) * band;
  return [
    clamp(lerp(c0[0], c1[0], t) * shade, 0, 255),
    clamp(lerp(c0[1], c1[1], t) * shade, 0, 255),
    clamp(lerp(c0[2], c1[2], t) * shade, 0, 255),
  ];
}

// The five golden mail rings, strung along the river north of the runway.
export const RINGS = [-150, 760, 1680, 2620, 3560].map((z, i) => ({
  x: riverX(z), y: 196 + (i % 2) * 46, z, radius: 88, id: i,
}));

// Oasis town buildings: adobe houses with flat roofs around a plaza,
// a water tower, a mission bell tower and palm trees by the spring.
export const BUILDINGS = (() => {
  const list = [];
  const t = WORLD.town;
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 42; i++) {
    const a = rnd() * Math.PI * 2;
    const rr = 60 + rnd() * 230;
    const x = t.x + Math.cos(a) * rr, z = t.z + Math.sin(a) * rr * 0.8;
    if (Math.hypot(x - t.x, z - t.z) < 52) continue;
    list.push({
      x, z, w: 26 + rnd() * 30, d: 24 + rnd() * 28, h: 16 + rnd() * 30,
      tone: rnd(), roof: rnd(),
    });
  }
  return list;
})();

export const PALMS = (() => {
  const list = [];
  let seed = 31;
  const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 46; i++) {
    const z = -1800 + rnd() * 7800;
    const side = rnd() > 0.5 ? 1 : -1;
    list.push({ x: riverX(z) + side * (86 + rnd() * 60), z, s: 0.8 + rnd() * 0.7, lean: rnd() * 0.5 - 0.25 });
  }
  for (let i = 0; i < 18; i++) {
    const a = rnd() * Math.PI * 2, rr = 90 + rnd() * 210;
    list.push({ x: WORLD.town.x + Math.cos(a) * rr, z: WORLD.town.z + Math.sin(a) * rr, s: 0.9 + rnd() * 0.6, lean: rnd() * 0.4 - 0.2 });
  }
  return list;
})();

export const BALLOONS = [
  { x: -1250, y: 620, z: 1900, hue: "#c94f38", drift: 0.011 },
  { x: 1500, y: 700, z: 3300, hue: "#2e7f86", drift: -0.008 },
  { x: -900, y: 560, z: 4700, hue: "#e0a83c", drift: 0.009 },
];

export const MISSION_STEPS = [
  { id: "takeoff", label: "Take off from the plateau strip", hint: "Throttle up, ease back at 55 kt" },
  { id: "rings", label: "Thread the five golden rings", hint: "Follow the river north" },
  { id: "drop", label: "Drop the mail crate on the oasis plaza", hint: "Space releases the crate" },
  { id: "photo", label: "Photograph the waterfall", hint: "P when it fills the frame" },
  { id: "land", label: "Land back on the plateau strip", hint: "Gear down, flaps, gentle sink" },
];
